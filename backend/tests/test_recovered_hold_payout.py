import asyncio
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from services import account_service as service


def recovered(**changes):
    return dict(booking_id="recovered", host_id="host", property_id="property",
                booking_status="confirmed", payment_status="paid",
                razorpay_payment_id="pay_captured", check_in_date="2020-01-01",
                check_out_date="2020-01-02", cancelled_at="2019-12-30T12:00:00Z",
                cancellation_reason="soft_lock_expired") | changes


def test_recovered_paid_hold_keeps_history_and_enters_payout_ledger():
    booking = recovered()
    assert not service.is_cancelled_booking(booking)
    assert booking["cancelled_at"] == "2019-12-30T12:00:00Z"


@pytest.mark.parametrize("changes", [
    {"booking_status": "cancelled"}, {"payment_status": "pending"},
    {"razorpay_payment_id": None}, {"cancellation_reason": "guest_cancelled"},
    {"refund_status": "refunded"}, {"refunded_at": "2020-01-01"},
    {"refund_initiated_at": "2020-01-01"}, {"cancellation_date": "2020-01-01"},
    {"canceled_at": "2020-01-01"}, {"cancellation_status": "requested"},
])
def test_actual_cancellation_and_refund_guards_still_apply(changes):
    assert service.is_cancelled_booking(recovered(**changes))


def test_sweep_creates_only_recovered_hold_and_is_repeat_safe(monkeypatch):
    payouts = []
    bookings = [recovered(), recovered(booking_id="real_cancel", cancellation_reason="guest_cancelled")]

    class Cursor:
        def __init__(self, rows): self.rows = rows
        def __aiter__(self):
            async def rows():
                for row in self.rows: yield row
            return rows()

    class Payouts:
        def find(self, *args): return Cursor([])
        async def distinct(self, field): return [p["booking_id"] for p in payouts]

    class Bookings:
        def find(self, query, *args):
            return Cursor([b for b in bookings if b["booking_id"] not in query["booking_id"]["$nin"]])

    async def mark(db, booking, **kwargs):
        payouts.append({"booking_id": booking["booking_id"]})

    monkeypatch.setattr(service, "mark_booking_payout_eligible", mark)
    monkeypatch.setattr(service, "_payout_due_for_booking", AsyncMock(return_value=(service.PayoutStatus.PENDING, None)))
    db = SimpleNamespace(payouts=Payouts(), bookings=Bookings())
    assert asyncio.run(service.sweep_payout_eligibility(db)) == 1
    assert asyncio.run(service.sweep_payout_eligibility(db)) == 0
    assert payouts == [{"booking_id": "recovered"}]

@pytest.mark.parametrize("changes,visible", [
    ({}, True),
    ({"cancellation_reason": "guest_cancelled"}, False),
    ({"booking_status": "cancelled"}, False),
    ({"refund_status": "refunded"}, False),
])
def test_admin_payout_endpoint_matches_sweep_guard(monkeypatch, changes, visible):
    from copy import deepcopy
    from routes import admin_account_routes as routes
    booking = recovered(base_amount=14300, discount_amount=2200,
                        total_amount=15519.93, **changes)
    payout = {"payout_id": "payout", "booking_id": "recovered",
              "host_id": "host", "property_id": "property",
              "status": "needs_destination", "net_amount": 1210000}

    class Cursor:
        def sort(self, *args): return self
        def skip(self, *args): return self
        def limit(self, *args): return self
        async def to_list(self, **kwargs): return [deepcopy(payout)]

    class Payouts:
        def find(self, *args): return Cursor()
        update_one = AsyncMock()

    class Bookings:
        async def find_one(self, query, projection):
            return {key: value for key, value in booking.items() if projection.get(key)}

    empty = SimpleNamespace(find_one=AsyncMock(return_value={}))
    db = SimpleNamespace(payouts=Payouts(), bookings=Bookings(), users=empty, properties=empty)
    monkeypatch.setattr(routes, "sweep_payout_eligibility", AsyncMock(return_value=0))
    monkeypatch.setattr(routes, "calculate_host_payout_breakdown", AsyncMock(return_value={
        "gross_amount": 1210000, "net_amount": 1210000, "tds_amount": 0}))
    result = asyncio.run(routes.list_payouts(status=None, limit=50, skip=0,
                                            current_user={"role": "admin"}, db=db))
    assert result["total"] == int(visible)
    if visible:
        assert result["payouts"][0]["net_amount"] == 1210000
        assert result["payouts"][0]["booking"]["cancelled_at"] == booking["cancelled_at"]
