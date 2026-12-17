import asyncio
from unittest.mock import AsyncMock

import pytest
import routes.booking_routes as routes
import services.booking_calculation_service as calculator
from models.booking import BookingCreate
from test_admin_assisted_booking import database, GUEST


@pytest.mark.parametrize('category', ['residential', 'commercial'])
@pytest.mark.parametrize('legacy_guest_size', [None, 1])
def test_quote_and_created_hold_include_property_capacity(monkeypatch, category, legacy_guest_size):
    db = database([GUEST])
    db.properties.rows[0].update(category=category, price_per_night=7150,
                                max_guests=10, guest_size=legacy_guest_size,
                                extra_guest_price=500)
    monkeypatch.setattr(routes, 'is_eligible_property', lambda prop: False)
    monkeypatch.setattr(routes, '_resolve_platform_fee_context', AsyncMock(return_value='rm_mapped'))
    monkeypatch.setattr(routes, 'schedule_soft_lock_reminder', lambda *args: None)
    monkeypatch.setattr(routes.razorpay_service, 'call_async', AsyncMock(
        return_value={'success': True, 'order': {'id': 'order_test'}}))
    config = calculator.normalize_booking_payment_config({'charges': {
        'platform_fee': {'enabled': True, 'charge_type': 'percentage', 'value': 5},
        'payment_gateway_charge': {'enabled': True, 'charge_type': 'percentage', 'value': 2.36},
    }})
    monkeypatch.setattr(calculator, 'get_booking_payment_config', AsyncMock(return_value=config))
    monkeypatch.setattr(calculator, 'get_active_booking_tax_slab', AsyncMock(
        return_value={'slab_id': 'test18', 'gst_percent': 18}))
    request = dict(property_id='p1', check_in_date='2030-01-01',
                   check_out_date='2030-01-03', number_of_guests=10)
    quote = asyncio.run(routes._build_booking_quote(db, routes.BookingQuoteRequest(**request), GUEST))
    created = asyncio.run(routes.create_booking(BookingCreate(**request), GUEST, db))
    saved = db.bookings.rows[0]
    assert saved['host_extra_guest_fee'] == 0
    assert quote['total_amount'] == saved['total_amount']
    assert quote['pricing_breakdown']['host_extra_guest_fee'] == 0
    assert saved['base_amount'] == 14300
    assert created['amount'] == round(saved['total_amount'] * 100)
    # Applying the reported fixed coupon uses the same fee/tax calculation.
    discounted = asyncio.run(calculator.calculate_booking_breakdown(
        db, 14300, coupon_discount=2200, coupon_code='TEST', pricing_units=2,
        tax_slab_base_amount=7150, platform_fee_context='rm_mapped'))
    assert discounted['total_amount'] == 15519.93


def test_extra_guests_above_capacity_still_cost_extra(monkeypatch):
    db = database([GUEST])
    db.properties.rows[0].update(max_guests=4, guest_size=None, extra_guest_price=500)
    monkeypatch.setattr(routes, 'is_eligible_property', lambda prop: False)
    monkeypatch.setattr(routes, '_resolve_platform_fee_context', AsyncMock(return_value='rm_mapped'))
    monkeypatch.setattr(routes, 'schedule_soft_lock_reminder', lambda *args: None)
    monkeypatch.setattr(routes.razorpay_service, 'call_async', AsyncMock(
        return_value={'success': True, 'order': {'id': 'order_test'}}))
    monkeypatch.setattr(calculator, 'get_booking_payment_config', AsyncMock(
        return_value=calculator.normalize_booking_payment_config({})))
    monkeypatch.setattr(calculator, 'get_active_booking_tax_slab', AsyncMock(
        return_value={'slab_id': 'test18', 'gst_percent': 18}))
    asyncio.run(routes.create_booking(BookingCreate(property_id='p1',
        check_in_date='2030-01-01', check_out_date='2030-01-03', number_of_guests=6), GUEST, db))
    assert db.bookings.rows[0]['host_extra_guest_fee'] == 2000


def _prepare_quote(monkeypatch, db):
    monkeypatch.setattr(routes, 'is_eligible_property', lambda prop: False)
    monkeypatch.setattr(routes, '_resolve_platform_fee_context', AsyncMock(return_value='rm_mapped'))
    monkeypatch.setattr(calculator, 'get_booking_payment_config', AsyncMock(
        return_value=calculator.normalize_booking_payment_config({})))
    monkeypatch.setattr(calculator, 'get_active_booking_tax_slab', AsyncMock(
        return_value={'slab_id': 'test18', 'gst_percent': 18}))


@pytest.mark.parametrize('category', ['residential', 'commercial'])
def test_quote_above_capacity_is_allowed_only_with_an_extra_person_price(monkeypatch, category):
    from fastapi import HTTPException
    request = dict(property_id='p1', check_in_date='2030-01-01',
                   check_out_date='2030-01-03', number_of_guests=6)
    with_price = database([GUEST])
    with_price.properties.rows[0].update(category=category, max_guests=4, extra_guest_price=500)
    _prepare_quote(monkeypatch, with_price)
    quote = asyncio.run(routes._build_booking_quote(
        with_price, routes.BookingQuoteRequest(**request), GUEST))
    assert quote['pricing_breakdown']['host_extra_guest_fee'] == 2000  # 500 x 2 extra x 2 days

    without_price = database([GUEST])
    without_price.properties.rows[0].update(category=category, max_guests=4, extra_guest_price=None)
    _prepare_quote(monkeypatch, without_price)
    with pytest.raises(HTTPException) as error:
        asyncio.run(routes._build_booking_quote(
            without_price, routes.BookingQuoteRequest(**request), GUEST))
    assert error.value.status_code == 400
