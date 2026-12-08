import asyncio
from copy import deepcopy
from types import SimpleNamespace
import pytest
from services import host_payout_reporting as reporting


def run(value): return asyncio.run(value)


def test_unpaid_host_view_uses_admin_calculator_without_writing(monkeypatch):
    original = {'payout_id': 'P', 'booking_id': 'B', 'host_id': 'HOST', 'status': 'needs_destination', 'net_amount': 600000}
    saved = deepcopy(original)
    async def calculate(db, booking):
        assert booking['host_id'] == 'HOST' and booking['payout_id'] == 'P'
        assert booking['base_amount'] == 8000
        return {'gross_amount': 800000, 'host_actual_value_amount': 800000, 'net_amount': 800000, 'tds_amount': 0,
                'customer_charge_breakdown': {'platform_fee': 80000},
                'tds_breakdown': {'rate_percent': 0, 'tds_base_amount': 8000, 'threshold_crossed': False}}
    monkeypatch.setattr(reporting, 'calculate_host_payout_breakdown', calculate)
    row = run(reporting.host_payout_projection(object(), original, {'booking_id': 'B', 'host_id': 'HOST', 'base_amount': 8000}))
    assert row['gross_amount'] == row['net_amount'] == 800000
    assert row['tds_amount'] == row['tds_rate_percent'] == 0
    assert row['customer_charge_breakdown']['platform_fee'] == 80000
    assert row['status'] == 'needs_destination'
    assert original == saved


@pytest.mark.parametrize('status', ['paid', 'processing'])
def test_paid_and_processing_values_are_frozen(monkeypatch, status):
    async def forbidden(*args, **kwargs): raise AssertionError('Must not reprice sent payouts')
    monkeypatch.setattr(reporting, 'calculate_host_payout_breakdown', forbidden)
    row = run(reporting.host_payout_projection(object(), {'status': status, 'gross_amount': 800000, 'net_amount': 799900, 'tds_amount': 100}, {'base_amount': 9000}))
    assert row['gross_amount'] == 800000 and row['net_amount'] == 799900 and row['tds_amount'] == 100


def test_cancellation_hold_is_exposed_without_changing_status():
    row = run(reporting.host_payout_projection(object(), {'status': 'processing', 'net_amount': 800000}, {'cancellation_status': 'requested'}))
    assert row['settlement_hold'] is True and row['status'] == 'processing'


def test_host_endpoint_is_owner_scoped_and_returns_all_records(monkeypatch):
    from routes import host_account_routes as routes
    class Cursor:
        def sort(self, *args): return self
        async def to_list(self, length=None):
            assert length is None
            return [{'payout_id': 'P', 'property_id': 'PROP', 'booking_id': 'B', 'host_id': 'HOST', 'status': 'pending'}]
    class Payouts:
        def find(self, query, projection):
            assert query == {'host_id': 'HOST'}
            return Cursor()
    class Bookings:
        async def find_one(self, query, projection):
            return {'booking_id': 'B', 'host_id': 'HOST', 'base_amount': 8000, 'booking_status': 'confirmed', 'payment_status': 'paid'}
    class Properties:
        async def find_one(self, *args): return {'title': 'Test property'}
    async def sweep(db): return 0
    async def projection(db, payout, booking):
        assert booking['base_amount'] == 8000
        return {**payout, 'gross_amount': 800000, 'net_amount': 800000, 'tds_amount': 0}
    monkeypatch.setattr(routes, 'sweep_payout_eligibility', sweep)
    monkeypatch.setattr(routes, 'host_payout_projection', projection)
    db = SimpleNamespace(payouts=Payouts(), bookings=Bookings(), properties=Properties())
    result = run(routes.list_my_payouts(current_user={'user_id': 'HOST'}, db=db))
    assert result['total'] == 1 and result['payouts'][0]['net_amount'] == 800000
    assert 'base_amount' not in result['payouts'][0]['booking']
