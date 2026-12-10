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
