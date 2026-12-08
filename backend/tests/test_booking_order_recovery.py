import asyncio
from types import SimpleNamespace
from unittest.mock import Mock, AsyncMock

import pytest
import requests
from fastapi import HTTPException
from services.razorpay_service import RazorpayService, order_http_timeout_var
import routes.booking_routes as routes
import services.booking_calculation_service as calculator
from models.booking import BookingCreate
from test_admin_assisted_booking import database, GUEST


def live_service(monkeypatch):
    service = RazorpayService()
    monkeypatch.setattr(RazorpayService, 'is_mock', property(lambda self: False))
    order = Mock()
    service.client = SimpleNamespace(order=order)
    return service, order


def candidate(**changes):
    return dict(id='order_found', receipt='BK_TEST', amount=1551993,
                currency='INR', status='created', amount_paid=0) | changes


def test_delayed_post_is_recovered_without_second_post(monkeypatch):
    service, order = live_service(monkeypatch)
    order.create.side_effect = requests.ReadTimeout('delayed')
    order.all.return_value = {'items': [candidate()]}
    result = service.create_booking_order(1551993, receipt='BK_TEST')
    assert result['success'] and result['recovered']
    order.create.assert_called_once()
    order.all.assert_called_once_with({'receipt': 'BK_TEST', 'count': 100})
    assert order_http_timeout_var.get() is None


@pytest.mark.parametrize('items', [[], [candidate(amount=1)],
    [candidate(currency='USD')], [candidate(receipt='other')],
    [candidate(status='paid', amount_paid=1551993)], [candidate(), candidate(id='duplicate')]])
def test_missing_or_unsafe_recovery_stays_uncertain(monkeypatch, items):
    service, order = live_service(monkeypatch)
    order.create.side_effect = requests.ConnectionError('connection dropped')
    order.all.return_value = {'items': items}
    result = service.create_booking_order(1551993, receipt='BK_TEST')
    assert not result['success'] and result['uncertain']
    order.create.assert_called_once()


def test_success_does_not_lookup_or_repeat_post(monkeypatch):
    service, order = live_service(monkeypatch)
    order.create.return_value = candidate()
    assert service.create_booking_order(1551993, receipt='BK_TEST')['success']
    order.create.assert_called_once()
    order.all.assert_not_called()


def test_lookup_failure_does_not_repeat_post(monkeypatch):
    service, order = live_service(monkeypatch)
    order.create.side_effect = requests.ReadTimeout()
    order.all.side_effect = requests.ReadTimeout()
    assert service.create_booking_order(1551993, receipt='BK_TEST')['uncertain']
    order.create.assert_called_once()


def test_uncertain_booking_retained_and_retry_is_lookup_only(monkeypatch):
    db = database([GUEST])
    monkeypatch.setattr(routes, 'is_eligible_property', lambda prop: False)
    monkeypatch.setattr(routes, '_resolve_platform_fee_context', AsyncMock(return_value='rm_mapped'))
    monkeypatch.setattr(routes, 'schedule_soft_lock_reminder', lambda *args: None)
    monkeypatch.setattr(calculator, 'get_booking_payment_config', AsyncMock(
        return_value=calculator.normalize_booking_payment_config({})))
    monkeypatch.setattr(calculator, 'get_active_booking_tax_slab', AsyncMock(
        return_value={'slab_id': 'test18', 'gst_percent': 18}))
    gateway = AsyncMock(return_value={'success': False, 'uncertain': True})
    monkeypatch.setattr(routes.razorpay_service, 'call_async', gateway)
    payload = BookingCreate(property_id='p1', check_in_date='2030-01-01',
                            check_out_date='2030-01-02', number_of_guests=1)
    with pytest.raises(HTTPException) as error:
        asyncio.run(routes.create_booking(payload, GUEST, db))
    assert error.value.status_code == 503
    assert len(db.bookings.rows) == 1
    saved = db.bookings.rows[0]
    assert saved['payment_order_state'] == 'uncertain'
    assert saved['payment_status'] == 'pending'
    gateway.assert_awaited_once()
    assert gateway.call_args.args == ('create_booking_order',)
    db.bookings.find_one = AsyncMock(return_value=dict(saved))
    gateway.reset_mock()
    with pytest.raises(HTTPException) as retry_error:
        asyncio.run(routes.create_booking(payload, GUEST, db))
    assert retry_error.value.status_code == 503
    assert len(db.bookings.rows) == 1
    assert gateway.call_args.args == ('find_booking_order',)
    gateway.return_value = {'success': True, 'order': {'id': 'order_recovered'}}
    recovered = asyncio.run(routes.create_booking(payload, GUEST, db))
    assert recovered['booking_id'] == saved['booking_id']
    assert recovered['razorpay_order_id'] == 'order_recovered'
    assert saved['payment_status'] == 'pending'
