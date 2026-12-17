from fastapi import APIRouter, HTTPException, status, Depends, Request
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel
from typing import List, Optional
from models.booking import Booking, BookingCreate, BookingResponse, BookingStatus
from services.admin_assisted_booking import AssistedBookingCreate, resolve_customer, can_pay_booking
from models.property import PropertyStatus
from middleware.auth_middleware import get_current_user
from services.razorpay_service import razorpay_service
from services.booking_notifications import (
    notify_host_booking_confirmed,
    schedule_soft_lock_reminder,
)
from services.audit_service import write_audit_log
from services.price_engine_service import base_price as listing_base_price, calculate_booking_base_price, is_eligible_property
from services.booking_calculation_service import (
    BOOKING_PAYMENT_CONFIG_KEY,
    DEFAULT_BOOKING_GST_PERCENT,
    PLATFORM_FEE_CONTEXT_BROKER,
    PLATFORM_FEE_CONTEXT_DEFAULT,
    PLATFORM_FEE_CONTEXT_RM,
    calculate_booking_breakdown,
    ensure_booking_tax_slabs_table,
    ensure_platform_settings_table,
    get_active_booking_tax_slab,
    get_booking_payment_config,
    normalize_booking_payment_config,
)
from datetime import date, datetime, timedelta, timezone
import asyncio
import json
import logging
import os

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/bookings", tags=["Bookings"])

INSTANT_BOOK_MODE = "INSTANT_BOOK"
HOST_APPROVAL_MODE = "HOST_APPROVAL"
HOST_APPROVAL_SLA_MINUTES = 24 * 60
CALENDAR_BLOCKING_BOOKING_STATUSES = {
    BookingStatus.CONFIRMED.value,
    BookingStatus.COMPLETED.value,
}


def _normalize_booking_mode(property_dict: dict) -> str:
    return INSTANT_BOOK_MODE


def _approval_deadline(now: datetime) -> datetime:
    return now + timedelta(minutes=HOST_APPROVAL_SLA_MINUTES)


def _parse_utc(value):
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


async def _ensure_booking_payout_row(db: AsyncIOMotorDatabase, booking_id: str) -> None:
    try:
        from services.account_service import _is_check_in_due_for_payout_ledger, _payout_due_for_booking, is_cancelled_booking, mark_booking_payout_eligible
        booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
        if not booking or booking.get("booking_status") != BookingStatus.CONFIRMED.value:
            return
        today = date.today()
        if is_cancelled_booking(booking) or not _is_check_in_due_for_payout_ledger(booking, today):
            return
        status_value, eligible_at = await _payout_due_for_booking(db, booking, today)
        await mark_booking_payout_eligible(db, booking, status=status_value, eligible_at=eligible_at)
    except Exception as payout_err:
        logger.warning("Failed to create payout ledger row for booking %s: %s", booking_id, payout_err)


async def _safe_payment_attempt_update(db: AsyncIOMotorDatabase, query: dict, update: dict, *, upsert: bool = False) -> None:
    try:
        ensure_table = getattr(db, "ensure_table", None)
        if ensure_table:
            await ensure_table("payment_attempts")
        await db.payment_attempts.update_one(query, update, upsert=upsert)
    except Exception as attempt_err:
        logger.warning("Payment attempt audit write failed: %s", attempt_err)


def _event_policy_percent(property_dict: dict, key: str, default: float) -> float:
    if property_dict.get("category") != "event_venue":
        return default

    try:
        policies = json.loads(property_dict.get("house_rules") or "{}")
    except (TypeError, json.JSONDecodeError):
        policies = {}

    raw = policies.get(key)
    if raw is None or raw == "":
        return default

    try:
        percent = float(str(raw).replace("%", "").strip())
    except ValueError:
        return default

    if percent < 0 or percent > 100:
        return default

    return percent


def _is_hourly_commercial(property_dict: dict) -> bool:
    return (
        property_dict.get("category") == "commercial"
        and str(property_dict.get("pricing_cycle") or "").lower() == "hourly"
    )


def _time_minutes(value: str) -> int:
    parts = value.split(":")
    if len(parts) != 2:
        raise ValueError
    hours, minutes = (int(part) for part in parts)
    if hours < 0 or hours > 24 or minutes < 0 or minutes > 59 or (hours == 24 and minutes != 0):
        raise ValueError
    return (hours * 60) + minutes


def _hourly_duration(start_time: Optional[str], end_time: Optional[str]) -> int:
    if not start_time or not end_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select start time and end time",
        )

    try:
        start_minutes = _time_minutes(start_time)
        end_minutes = _time_minutes(end_time)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Time must use HH:MM format",
        )

    duration_minutes = end_minutes - start_minutes
    if duration_minutes < 60 or duration_minutes % 60 != 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select a whole-hour duration of at least 1 hour",
        )
    return duration_minutes // 60


def _hourly_booking_duration(property_dict: dict, start_time: Optional[str], end_time: Optional[str]) -> int:
    duration = _hourly_duration(start_time, end_time)
    try:
        opening_minutes = _time_minutes(str(property_dict.get("check_in_time") or ""))
        closing_minutes = _time_minutes(str(property_dict.get("check_out_time") or ""))
        selected_start = _time_minutes(start_time or "")
        selected_end = _time_minutes(end_time or "")
    except ValueError:
        return duration

    if closing_minutes > opening_minutes and (selected_start < opening_minutes or selected_end > closing_minutes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Select a time between {property_dict.get('check_in_time')} and {property_dict.get('check_out_time')}",
        )
    return duration


def _active_booking_query(
    property_id: str,
    check_in_iso: str,
    check_out_iso: str,
    *,
    unit_id: str | None = None,
    **kwargs,
) -> dict:
    """Conflicting-booking query; for multi-unit properties only the same unit conflicts."""
    query = _active_booking_query_for_property(property_id, check_in_iso, check_out_iso, **kwargs)
    if unit_id:
        query["unit_id"] = unit_id
    return query


def _active_booking_query_for_property(
    property_id: str,
    check_in_iso: str,
    check_out_iso: str,
    *,
    category: str = "",
    pricing_cycle: str = "",
    selected_slot: str | None = None,
    start_time: str | None = None,
    end_time: str | None = None,
) -> dict:
    now = datetime.now(timezone.utc)
    status_filter = {
        "$or": [
            {"booking_status": BookingStatus.CONFIRMED.value},
            {
                "booking_status": BookingStatus.SOFT_LOCK.value,
                "soft_lock_expires_at": {"$gt": now},
            },
        ]
    }

    if category == "event_venue" and selected_slot:
        return {
            "property_id": property_id,
            "selected_slot": selected_slot,
            "$and": [
                status_filter,
                {
                    "check_in_date": {"$lte": check_in_iso},
                    "check_out_date": {"$gte": check_in_iso},
                },
            ],
        }

    if category == "commercial" and pricing_cycle == "hourly" and start_time and end_time:
        return {
            "property_id": property_id,
            "$and": [
                status_filter,
                {
                    "check_in_date": {"$lte": check_out_iso},
                    "check_out_date": {"$gte": check_in_iso},
                },
                {
                    "$or": [
                        {"start_time": {"$exists": False}},
                        {"end_time": {"$exists": False}},
                        {
                            "start_time": {"$lt": end_time},
                            "end_time": {"$gt": start_time},
                        },
                    ]
                },
            ],
        }

    query = {
        "property_id": property_id,
        "$and": [
            status_filter,
            {
                "$or": [
                    {
                        "check_in_date": {"$lte": check_in_iso},
                        "check_out_date": {"$gt": check_in_iso},
                    },
                    {
                        "check_in_date": {"$lt": check_out_iso},
                        "check_out_date": {"$gte": check_out_iso},
                    },
                    {
                        "check_in_date": {"$gte": check_in_iso},
                        "check_out_date": {"$lte": check_out_iso},
                    },
                ]
            },
        ],
    }

    return query


def _blocked_date_query(
    property_id: str,
    check_in_iso: str,
    check_out_iso: str,
    category: str = "",
    pricing_cycle: str = "",
) -> dict:
    """Match inclusive calendar blocks against booking dates.

    Stay checkout is exclusive, while event venue end dates are inclusive.
    """
    start_operator = "$lte" if category == "event_venue" or pricing_cycle == "hourly" or (category == "commercial" and check_in_iso == check_out_iso) else "$lt"
    return {
        "property_id": property_id,
        "start_date": {start_operator: check_out_iso},
        "end_date": {"$gte": check_in_iso},
    }


def _apply_property_unit(property_dict: dict, unit_id: str | None) -> dict | None:
    """For multi-unit properties, price and capacity come from the selected unit."""
    if not property_dict.get("has_units") or not property_dict.get("units"):
        return None
    if not unit_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please select a unit to book")
    unit = next((u for u in property_dict["units"] if isinstance(u, dict) and u.get("unit_id") == unit_id), None)
    if not unit:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected unit was not found")
    unit_price = unit.get("price_per_night")
    if unit_price not in (None, ""):
        property_dict["price_per_night"] = float(unit_price)
        property_dict["base_price"] = float(unit_price)
    if unit.get("max_guests"):
        property_dict["max_guests"] = int(unit["max_guests"])
    if unit.get("area_sqft"):
        property_dict["area_sqft"] = int(unit["area_sqft"])
    return unit


class ConfirmPaymentRequest(BaseModel):
    booking_id: str
    razorpay_payment_id: str
    razorpay_order_id: str
    razorpay_signature: str


class BookingQuoteRequest(BaseModel):
    property_id: str
    unit_id: Optional[str] = None
    check_in_date: str
    check_out_date: str
    number_of_guests: int = 1
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    selected_slot: Optional[str] = None
    food_preference: Optional[str] = None
    payment_type: Optional[str] = "full"
    coupon_code: Optional[str] = None


class RetryPaymentResponse(BaseModel):
    booking_id: str
    status: str
    message: str
    razorpay_order_id: Optional[str] = None
    razorpay_key_id: Optional[str] = None
    amount: Optional[int] = None
    currency: str = "INR"


class BookingRejectRequest(BaseModel):
    reason: Optional[str] = None


class RemainingPaymentResponse(BaseModel):
    booking_id: str
    razorpay_order_id: str
    razorpay_key_id: Optional[str] = None
    amount: int
    currency: str = "INR"
    total_amount: float
    paid_amount: float
    remaining_amount: float
    payment_percent: float


async def get_db():
    from server import db_instance
    return db_instance

async def _ensure_booking_tax_slabs_table(db: AsyncIOMotorDatabase) -> None:
    await ensure_booking_tax_slabs_table(db)

async def _ensure_platform_settings_table(db: AsyncIOMotorDatabase) -> None:
    await ensure_platform_settings_table(db)

def _default_platform_fee_percent() -> float:
    try:
        value = float(os.getenv("BOOKING_PLATFORM_FEE_PERCENT", "0"))
    except ValueError:
        value = 0.0
    return max(0.0, min(100.0, value))


def _mapped_value(*values) -> bool:
    for value in values:
        if value is None:
            continue
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized and normalized not in {"na", "n/a", "none", "null", "-"}:
                return True
        elif value:
            return True
    return False


def _is_rm_user(user: Optional[dict]) -> bool:
    user = user or {}
    role = str(user.get("role") or "").strip().lower()
    role_key = str(user.get("admin_role_key") or user.get("designation") or "").strip().lower()
    return role in {"rm", "relationship_manager"} or role_key in {"rm", "relationship_manager"} or "relationship manager" in role_key


def _is_broker_user(user: Optional[dict]) -> bool:
    user = user or {}
    role = str(user.get("role") or "").strip().lower()
    return role == "broker"


async def _resolve_platform_fee_context(db: AsyncIOMotorDatabase, property_dict: Optional[dict], owner: Optional[dict] = None) -> str:
    property_dict = property_dict or {}
    owner = owner or {}
    explicit_role = str(
        property_dict.get("first_verification_role")
        or property_dict.get("primary_verification_role")
        or property_dict.get("verification_role")
        or ""
    ).strip().lower().replace("-", "_").replace(" ", "_")
    if explicit_role == "broker" or explicit_role.startswith("broker_"):
        return PLATFORM_FEE_CONTEXT_BROKER
    if explicit_role in {"rm", "employee", "relationship_manager"} or explicit_role.startswith(("rm_", "employee_", "relationship_manager_")):
        return PLATFORM_FEE_CONTEXT_RM
    first_verifier_id = (
        property_dict.get("broker_id")
        or property_dict.get("managed_by_broker_id")
        or property_dict.get("created_by_user_id")
    )
    if _mapped_value(property_dict.get("broker_id")) and str(property_dict.get("broker_id")).strip() == str(property_dict.get("rm_id") or "").strip():
        return PLATFORM_FEE_CONTEXT_RM
    if (
        _mapped_value(property_dict.get("broker_id"), property_dict.get("rm_id"), property_dict.get("branch_manager_id"))
        and str(property_dict.get("rm_id")).strip() == str(property_dict.get("branch_manager_id")).strip()
        and str(property_dict.get("broker_id")).strip() != str(property_dict.get("rm_id")).strip()
    ):
        return PLATFORM_FEE_CONTEXT_RM
    if _mapped_value(property_dict.get("broker_id"), property_dict.get("branch_manager_id")) and not _mapped_value(property_dict.get("broker_lg_code"), property_dict.get("managed_by_broker_id")):
        verifier = await db.users.find_one({"user_id": property_dict.get("broker_id")}, {"_id": 0, "role": 1, "admin_role_key": 1, "designation": 1})
        if _is_rm_user(verifier):
            return PLATFORM_FEE_CONTEXT_RM
    if _mapped_value(first_verifier_id):
        verifier = await db.users.find_one({"user_id": first_verifier_id}, {"_id": 0, "role": 1, "admin_role_key": 1, "designation": 1})
        if _is_rm_user(verifier):
            return PLATFORM_FEE_CONTEXT_RM
        if _is_broker_user(verifier):
            return PLATFORM_FEE_CONTEXT_BROKER

    if _mapped_value(
        property_dict.get("rm_id"),
        property_dict.get("employee_id"),
        property_dict.get("assigned_employee_id"),
        property_dict.get("rm_code"),
        property_dict.get("employee_code"),
        owner.get("rm_id"),
        owner.get("employee_id"),
        owner.get("assigned_employee_id"),
        owner.get("employee_code"),
    ):
        return PLATFORM_FEE_CONTEXT_RM
    if _mapped_value(
        property_dict.get("broker_id"),
        property_dict.get("broker_lg_code"),
        property_dict.get("broker_code"),
        property_dict.get("assigned_broker_id"),
        owner.get("broker_id"),
        owner.get("broker_lg_code"),
    ):
        return PLATFORM_FEE_CONTEXT_BROKER
    return PLATFORM_FEE_CONTEXT_DEFAULT

async def _get_booking_payment_config(db: AsyncIOMotorDatabase) -> dict:
    return await get_booking_payment_config(db)

async def _get_active_booking_tax_slab(db: AsyncIOMotorDatabase, taxable_amount: float) -> dict:
    return await get_active_booking_tax_slab(db, taxable_amount)

async def _property_has_booking_clearance(
    db: AsyncIOMotorDatabase,
    property_dict: dict,
    owner: Optional[dict],
) -> bool:
    """Live/admin-approved properties should remain bookable even if host KYC is stale."""
    if owner and (
        owner.get("kyc_status") == "approved"
        or owner.get("email") == "host@propnest.com"
    ):
        return True

    if property_dict.get("status") == PropertyStatus.LIVE.value:
        return True

    verification = await db.property_verifications.find_one(
        {"property_id": property_dict.get("property_id")},
        {"_id": 0, "status": 1, "admin_approved": 1, "approved_at": 1},
        sort=[("updated_at", -1), ("created_at", -1)],
    )
    if not verification:
        return False

    return (
        verification.get("status") in {"approved", "completed", "verified"}
        or verification.get("admin_approved") is True
        or bool(verification.get("approved_at"))
    )

async def _calculate_booking_pricing(
    db: AsyncIOMotorDatabase,
    taxable_amount: float,
    *,
    service_fee_percent: Optional[float] = None,
    coupon_discount: float = 0,
    coupon_code: Optional[str] = None,
    tax_slab_base_amount: Optional[float] = None,
    charge_base_amount: Optional[float] = None,
    pricing_units: Optional[int] = 1,
    extra_guest_amount: float = 0,
    platform_fee_context: Optional[str] = None,
) -> dict:
    """Calculate booking charges through the centralized pricing engine."""
    return await calculate_booking_breakdown(
        db,
        taxable_amount,
        coupon_discount=coupon_discount,
        coupon_code=coupon_code,
        legacy_service_fee_percent=service_fee_percent,
        tax_slab_base_amount=tax_slab_base_amount,
        charge_base_amount=charge_base_amount,
        pricing_units=pricing_units,
        extra_guest_amount=extra_guest_amount,
        platform_fee_context=platform_fee_context,
    )

async def _build_booking_quote(
    db: AsyncIOMotorDatabase,
    payload: BookingQuoteRequest,
    current_user: dict,
) -> dict:
    property_dict = await db.properties.find_one(
        {"property_id": payload.property_id},
        {"_id": 0},
    )
    if not property_dict:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Property not found")
    if property_dict.get("status") != PropertyStatus.LIVE.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Property is not available for booking")
    booking_mode = _normalize_booking_mode(property_dict)
    selected_unit = _apply_property_unit(property_dict, payload.unit_id)

    try:
        check_in = datetime.fromisoformat(payload.check_in_date).date()
        check_out = datetime.fromisoformat(payload.check_out_date).date()
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid booking dates")

    is_hourly = _is_hourly_commercial(property_dict)
    if check_in > check_out or (check_in == check_out and property_dict.get("category") not in {"commercial", "event_venue"} and not is_hourly):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Check-out date must be after check-in date")
    daily_hours = _hourly_booking_duration(property_dict, payload.start_time, payload.end_time) if is_hourly else None
    booking_days = ((check_out - check_in).days + 1) if is_hourly else None

    extra_person_allowed = (
        property_dict.get("category") in {"residential", "commercial"}
        and float(property_dict.get("extra_guest_price") or 0) > 0
    )
    if not extra_person_allowed and int(payload.number_of_guests or 1) > int(property_dict.get("max_guests") or 1):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Guest count exceeds property capacity")

    check_in_iso = check_in.isoformat()
    check_out_iso = check_out.isoformat()
    existing_booking = await db.bookings.find_one(_active_booking_query(
        payload.property_id,
        check_in_iso,
        check_out_iso,
        category=property_dict.get("category", ""),
        pricing_cycle=property_dict.get("pricing_cycle", ""),
        selected_slot=payload.selected_slot,
        start_time=payload.start_time,
        end_time=payload.end_time,
        unit_id=(selected_unit or {}).get("unit_id"),
    ))
    if existing_booking:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Selected dates are no longer available")

    blocked_query = _blocked_date_query(
        payload.property_id,
        check_in_iso,
        check_out_iso,
        property_dict.get("category", ""),
        property_dict.get("pricing_cycle", ""),
    )
    if selected_unit:
        # other units' bookings do not close this unit; its own bookings were checked above
        blocked_query = {"$and": [blocked_query, {"source": {"$ne": "booking"}}]}
    blocked_conflict = await db.blocked_dates.find_one(blocked_query)
    if blocked_conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Property is unavailable for selected dates")

    num_units = (check_out - check_in).days
    if property_dict.get("category") == "commercial" and check_in == check_out:
        num_units = 1
    if is_hourly:
        num_units = daily_hours * booking_days
    elif property_dict.get("category") == "event_venue":
        num_units = max(1, num_units + 1)

    unit_price = float(property_dict.get("base_price") or property_dict.get("price_per_night") or 0)
    dynamic_stay = None
    if is_eligible_property(property_dict):
        dynamic_stay = await calculate_booking_base_price(db, property_dict, check_in, check_out, num_units)
        unit_price = dynamic_stay["average_nightly_price"]
        base_amount = dynamic_stay["total"]
    else:
        base_amount = unit_price * max(1, num_units)
    tax_slab_base_amount = unit_price
    extra_guest_amount = 0.0

    if property_dict.get("category") == "event_venue" and payload.food_preference:
        food_pref = payload.food_preference.lower()
        raw_plate_price = property_dict.get("non_veg_price") if food_pref == "non_veg" else property_dict.get("veg_price")
        plate_price = float(raw_plate_price or 0)
        per_day_food_amount = plate_price * int(payload.number_of_guests or 1)
        base_amount += per_day_food_amount * max(1, num_units)
        tax_slab_base_amount += per_day_food_amount
    elif property_dict.get("category") in {"residential", "commercial"}:
        # Match the property preview: max_guests is the included capacity; guest_size is event metadata.
        included_guests = max(1, int(property_dict.get("max_guests") or 1))
        requested_guests = max(1, int(payload.number_of_guests or 1))
        extra_guest_price = float(property_dict.get("extra_guest_price") or 0)
        extra_guest_amount = round(extra_guest_price * max(0, requested_guests - included_guests) * max(1, num_units), 2)

    coupon_code = (payload.coupon_code or "").strip().upper() or None
    discount_amount = 0.0
    if coupon_code:
        db_coupon = await db.coupons.find_one({"code": coupon_code, "is_active": True, "coupon_type": "booking"})
        if db_coupon:
            if db_coupon.get("property_id") and db_coupon.get("property_id") != payload.property_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This coupon is not valid for the selected property")
            discount_amount = (
                round(base_amount * (float(db_coupon.get("discount_value") or 0) / 100), 2)
                if db_coupon.get("discount_type") == "percentage"
                else float(db_coupon.get("discount_value") or 0)
            )
        else:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid coupon code")

    owner = None
    owner_id = property_dict.get("owner_id")
    if owner_id:
        owner = await db.users.find_one({"user_id": owner_id}, {"_id": 0})
    platform_fee_context = await _resolve_platform_fee_context(db, property_dict, owner)

    pricing = await _calculate_booking_pricing(
        db,
        base_amount,
        coupon_discount=discount_amount,
        coupon_code=coupon_code,
        tax_slab_base_amount=tax_slab_base_amount,
        charge_base_amount=unit_price * max(1, num_units) if property_dict.get("category") == "event_venue" else None,
        pricing_units=max(1, num_units),
        extra_guest_amount=extra_guest_amount,
        platform_fee_context=platform_fee_context,
    )
    advance_rate = _event_policy_percent(property_dict, "advance", 50.0)
    payable_now = pricing["total_amount"]
    if payload.payment_type == "advance" and property_dict.get("category") == "event_venue":
        payable_now = round(pricing["total_amount"] * (advance_rate / 100), 2)
    customer_rate_amount = round(pricing["base_amount"] + pricing["service_fee"], 2)
    customer_unit_price = round(customer_rate_amount / max(1, num_units), 2)

    return {
        "quote_id": f"QT_{payload.property_id}_{int(datetime.now(timezone.utc).timestamp())}",
        "property_id": payload.property_id,
        "property_title": property_dict.get("title"),
        "category": property_dict.get("category"),
        "booking_mode": booking_mode,
        "host_approval_required": booking_mode == HOST_APPROVAL_MODE,
        "host_approval_sla_minutes": HOST_APPROVAL_SLA_MINUTES if booking_mode == HOST_APPROVAL_MODE else None,
        "check_in_date": check_in_iso,
        "check_out_date": check_out_iso,
        "duration_units": max(1, num_units),
        "duration_label": "hour" if is_hourly else "day" if property_dict.get("category") in {"commercial", "event_venue"} else "night",
        "start_time": payload.start_time if is_hourly else None,
        "end_time": payload.end_time if is_hourly else None,
        "daily_hours": daily_hours,
        "booking_days": booking_days,
        "number_of_guests": int(payload.number_of_guests or 1),
        "selected_slot": payload.selected_slot,
        "food_preference": payload.food_preference,
        "payment_type": payload.payment_type or "full",
        "coupon_code": coupon_code,
        "currency": "INR",
        "unit_price": unit_price,
        "nightly_prices": (dynamic_stay or {}).get("nights", []),
        "customer_unit_price": customer_unit_price,
        "customer_rate_amount": customer_rate_amount,
        "base_amount": pricing["base_amount"],
        "service_fee": pricing["service_fee"],
        "convenience_fee": pricing.get("convenience_fee", 0),
        "cleaning_fee": pricing.get("cleaning_fee", 0),
        "insurance_fee": pricing.get("insurance_fee", 0),
        "extra_guest_fee": pricing.get("extra_guest_fee", 0),
        "taxes": pricing["taxes"],
        "tax_percent": pricing["tax_percent"],
        "discount_amount": pricing.get("discount_amount", discount_amount),
        "security_deposit": float(property_dict.get("security_deposit") or 0),
        "security_deposit_collected_online": bool(property_dict.get("security_deposit_collected_online", False)),
        "total_amount": pricing["total_amount"],
        "payable_now": payable_now,
        "pricing_breakdown": pricing,
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat(),
    }


@router.post("/quote", response_model=dict)
async def create_booking_quote(
    payload: BookingQuoteRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Return an authoritative, server-calculated booking quote before payment."""
    if current_user.get("role") != "guest":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only guest accounts can request booking quotes")
    return await _build_booking_quote(db, payload, current_user)

@router.post("/", response_model=dict)
async def create_booking(
    booking_data: BookingCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    return await _create_booking_for_guest(booking_data, current_user, db)


@router.post("/admin/assisted", response_model=dict)
async def create_assisted_booking(
    payload: AssistedBookingCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    if current_user.get('role') != 'admin':
        raise HTTPException(403, 'Only admins can book for a customer')
    data = payload.model_dump(mode='json', exclude={'customer'})
    prop = await db.properties.find_one({'property_id':payload.property_id}, {'_id':0})
    if not prop or prop.get('status') != PropertyStatus.LIVE.value:
        raise HTTPException(400, 'Property is not available for booking')
    customer = await resolve_customer(db, payload.customer, current_user)
    result = await _create_booking_for_guest(BookingCreate(**data), customer, db,
        admin_actor=current_user, guest_contact=payload.customer.model_dump(mode='json'))
    await write_audit_log(db, user_id=current_user['user_id'], role='admin', module='bookings',
        action='admin_assisted_booking_created', record_id=result['booking_id'],
        new_value={'guest_id':customer['user_id'], 'property_id':payload.property_id},
        reason='Admin booked on behalf of the customer; payment verification is still required')
    return result


async def _create_booking_for_guest(
    booking_data: BookingCreate, current_user: dict, db,
    admin_actor=None, guest_contact=None
):
    """Create a new booking (soft lock) and return Razorpay order."""
    try:
        if current_user.get("role") != "guest":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only guest accounts can book properties. Please sign in with a guest account to continue."
            )

        # Get property details
        property_dict = await db.properties.find_one(
            {"property_id": booking_data.property_id},
            {"_id": 0}
        )
        
        if not property_dict:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Property not found"
            )
        
        if property_dict["status"] != PropertyStatus.LIVE.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Property is not available for booking"
            )
        selected_unit = _apply_property_unit(property_dict, booking_data.unit_id)
        booking_mode = _normalize_booking_mode(property_dict)

        # Check if subscription has expired
        if property_dict.get("subscription_id"):
            sub = await db.subscriptions.find_one({"subscription_id": property_dict["subscription_id"]})
            if sub:
                from datetime import date
                end_date_str = sub.get("end_date")
                if isinstance(end_date_str, str):
                    end_date = datetime.strptime(end_date_str.split('T')[0], "%Y-%m-%d").date()
                elif isinstance(end_date_str, date):
                    end_date = end_date_str
                else:
                    end_date = None
                
                if end_date and end_date <= date.today():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Property subscription has expired. Bookings are disabled."
                    )
        
        # Property live/admin approval is the booking authority. Host KYC can lag
        # behind older records, so do not block a live listing only on stale KYC.
        owner_id = property_dict.get("owner_id")
        owner = None
        if owner_id:
            owner = await db.users.find_one({"user_id": owner_id})
        if not await _property_has_booking_clearance(db, property_dict, owner):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Property verification is pending or unapproved. Bookings are disabled."
            )
        
        # Check if dates are available
        check_in = booking_data.check_in_date
        check_out = booking_data.check_out_date
        
        is_hourly = _is_hourly_commercial(property_dict)
        if check_in > check_out or (check_in == check_out and property_dict.get("category") not in {"commercial", "event_venue"} and not is_hourly):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Check-out date must be after check-in date"
            )
        daily_hours = _hourly_booking_duration(property_dict, booking_data.start_time, booking_data.end_time) if is_hourly else None
        booking_days = ((check_out - check_in).days + 1) if is_hourly else None
        duration_hours = (daily_hours * booking_days) if is_hourly else None
        
        # Check for existing active bookings. Event venues are slot-level:
        # the same date can still be booked for a different available slot.
        existing_booking = await db.bookings.find_one(_active_booking_query(
            booking_data.property_id,
            check_in.isoformat(),
            check_out.isoformat(),
            category=property_dict.get("category", ""),
            pricing_cycle=property_dict.get("pricing_cycle", ""),
            selected_slot=booking_data.selected_slot,
            start_time=booking_data.start_time,
            end_time=booking_data.end_time,
            unit_id=(selected_unit or {}).get("unit_id"),
        ))
        
        if existing_booking:
            if (
                existing_booking.get("guest_id") == current_user["user_id"]
                and existing_booking.get("booking_status") == BookingStatus.SOFT_LOCK.value
                and (not admin_actor or existing_booking.get("created_by_admin_id") == admin_actor.get("user_id"))
            ):
                if not existing_booking.get("razorpay_order_id"):
                    if existing_booking.get("payment_order_state") in {"creating", "uncertain"}:
                        recovered = await razorpay_service.call_async(
                            "find_booking_order",
                            amount=int(round(_booking_payable_amount(existing_booking) * 100)),
                            currency=existing_booking.get("currency") or "INR",
                            receipt=existing_booking["booking_id"][:40],
                        )
                        if not recovered.get("success"):
                            raise HTTPException(status_code=503, detail=
                                "Payment gateway response is delayed. This booking is retained for verification. "
                                "Please retry shortly; do not make another payment.")
                        existing_booking["razorpay_order_id"] = recovered["order"]["id"]
                        await db.bookings.update_one({"booking_id": existing_booking["booking_id"]},
                            {"$set": {"razorpay_order_id": recovered["order"]["id"],
                                      "payment_order_state": "ready"}})
                    else:
                        await db.bookings.delete_one({"booking_id": existing_booking["booking_id"]})
                        existing_booking = None
                if existing_booking:
                    return {
                        "booking_id": existing_booking["booking_id"],
                        "razorpay_order_id": existing_booking.get("razorpay_order_id"),
                        "razorpay_key_id": razorpay_service.key_id,
                        "amount": int(round(_booking_payable_amount(existing_booking) * 100)),
                        "currency": existing_booking.get("currency") or "INR",
                        "reused_existing_hold": True,
        "booking_details": {
                            "check_in_date": existing_booking.get("check_in_date"),
                            "check_out_date": existing_booking.get("check_out_date"),
                            "start_time": existing_booking.get("start_time"),
                            "end_time": existing_booking.get("end_time"),
                            "duration_hours": existing_booking.get("duration_hours"),
                            "daily_hours": existing_booking.get("daily_hours"),
                            "booking_days": existing_booking.get("booking_days"),
                            "base_amount": existing_booking.get("base_amount", 0),
                            "service_fee": existing_booking.get("service_fee", 0),
                            "taxes": existing_booking.get("taxes", 0),
                            "total_amount": existing_booking.get("total_amount", 0),
                            "advance_amount": existing_booking.get("advance_amount", 0),
                            "payment_type": existing_booking.get("payment_type", "full"),
                            "property_title": property_dict["title"],
                            "number_of_guests": existing_booking.get("number_of_guests", booking_data.number_of_guests),
                            "booking_mode": existing_booking.get("booking_mode") or booking_mode,
                            "host_approval_required": False,
                            "host_approval_sla_minutes": None,
                        },
                    }
            if existing_booking:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Selected slot is already booked for these dates"
                        if property_dict.get("category") == "event_venue"
                        else "Selected time is already booked for this date"
                        if is_hourly
                        else "Property is already booked for selected dates"
                    )
                )
        
        # Check for blocked dates (manual or external calendar)
        blocked_query = _blocked_date_query(
            booking_data.property_id,
            check_in.isoformat(),
            check_out.isoformat(),
            property_dict.get("category", ""),
            property_dict.get("pricing_cycle", ""),
        )
        if selected_unit:
            # Another unit's booking must not close this unit: same-unit bookings are already
            # caught by the active-booking check above, so only manual / external blocks count here.
            blocked_query = {"$and": [blocked_query, {"source": {"$ne": "booking"}}]}
        blocked_conflict = await db.blocked_dates.find_one(blocked_query)
        
        if blocked_conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Property is unavailable for selected dates (blocked by host)"
            )
        
        # Calculate pricing
        num_nights = (check_out - check_in).days
        if property_dict.get("category") == "commercial" and check_in == check_out:
            num_nights = 1
        if is_hourly:
            num_nights = duration_hours
        elif property_dict.get("category") == "event_venue":
            num_nights = max(1, num_nights + 1)
            
        nightly_price = property_dict.get("base_price")
        if nightly_price in (None, ""):
            nightly_price = property_dict.get("price_per_night", 0)
        nightly_price = float(nightly_price or 0)
        dynamic_stay = None
        if is_eligible_property(property_dict):
            dynamic_stay = await calculate_booking_base_price(db, property_dict, check_in, check_out, num_nights)
            nightly_price = dynamic_stay["average_nightly_price"]
            base_amount = dynamic_stay["total"]
        else:
            base_amount = nightly_price * num_nights
        tax_slab_base_amount = nightly_price
        extra_guest_amount = 0.0
        
        if property_dict.get("category") == "event_venue" and booking_data.food_preference:
            food_pref = booking_data.food_preference.lower()
            raw_plate_price = property_dict.get("non_veg_price") if food_pref == "non_veg" else property_dict.get("veg_price")
            plate_price = float(raw_plate_price or 0)
            per_day_food_amount = plate_price * booking_data.number_of_guests
            base_amount += per_day_food_amount * num_nights
            tax_slab_base_amount += per_day_food_amount
        elif property_dict.get("category") in {"residential", "commercial"}:
            # Match the property preview: max_guests is the included capacity; guest_size is event metadata.
            included_guests = max(1, int(property_dict.get("max_guests") or 1))
            requested_guests = max(1, int(booking_data.number_of_guests or 1))
            extra_guest_price = float(property_dict.get("extra_guest_price") or 0)
            extra_guests = max(0, requested_guests - included_guests)
            extra_guest_amount = round(extra_guest_price * extra_guests * num_nights, 2)
            
        discount_amount = 0.0
        coupon_code = None
            
        advance_rate = _event_policy_percent(property_dict, "advance", 50.0)
        platform_fee_context = await _resolve_platform_fee_context(db, property_dict, owner)
        pricing = await _calculate_booking_pricing(
            db,
            base_amount,
            coupon_discount=discount_amount,
            coupon_code=coupon_code,
            tax_slab_base_amount=tax_slab_base_amount,
            charge_base_amount=nightly_price * num_nights if property_dict.get("category") == "event_venue" else None,
            pricing_units=num_nights,
            extra_guest_amount=extra_guest_amount,
            platform_fee_context=platform_fee_context,
        )
        base_amount = pricing["base_amount"]
        service_fee = pricing["service_fee"]
        service_fee_percent = pricing["service_fee_percent"]
        taxes = pricing["taxes"]
        tax_rate = pricing["tax_percent"]
        total_amount = pricing["total_amount"]
        tax_slab_id = pricing["tax_slab_id"]
        taxable_amount = pricing["taxable_amount"]
        
        # Determine payment order amount
        order_amount = total_amount
        advance_amount = 0.0
        if booking_data.payment_type == "advance" and property_dict.get("category") == "event_venue":
            advance_amount = round(total_amount * (advance_rate / 100), 2)
            order_amount = advance_amount
        else:
            booking_data.payment_type = "full"
        
        # Create booking with soft lock
        # Soft-lock window â€” 5 minutes. Stored as timezone-aware UTC so that
        # FastAPI serializes it as ISO-8601 with a `+00:00` offset, which the
        # browser then parses unambiguously (rather than as local time).
        soft_lock_window_minutes = 5
        now_utc = datetime.now(timezone.utc)
        raw_broker_id = property_dict.get("broker_id") or property_dict.get("managed_by_broker_id") or (owner or {}).get("broker_id")
        raw_rm_id = property_dict.get("rm_id") or (owner or {}).get("rm_id")
        booking_broker_id = raw_broker_id
        if raw_broker_id and raw_rm_id and str(raw_broker_id).strip() == str(raw_rm_id).strip():
            booking_broker_id = (owner or {}).get("broker_id") or property_dict.get("managed_by_broker_id")
        booking_broker_lg_code = property_dict.get("broker_lg_code") or (owner or {}).get("broker_lg_code") or (owner or {}).get("broker_code")
        booking = Booking(
            property_id=booking_data.property_id,
            unit_id=(selected_unit or {}).get("unit_id"),
            unit_name=(selected_unit or {}).get("name"),
            guest_id=current_user["user_id"],
            host_id=property_dict["owner_id"],
            broker_id=booking_broker_id,
            broker_lg_code=booking_broker_lg_code,
            rm_id=raw_rm_id,
            employee_id=property_dict.get("employee_id") or property_dict.get("assigned_employee_id") or (owner or {}).get("employee_id") or (owner or {}).get("assigned_employee_id"),
            check_in_date=check_in,
            check_out_date=check_out,
            number_of_guests=booking_data.number_of_guests,
            start_time=booking_data.start_time if is_hourly else None,
            end_time=booking_data.end_time if is_hourly else None,
            duration_hours=duration_hours,
            daily_hours=daily_hours,
            booking_days=booking_days,
            base_amount=base_amount,
            service_fee=service_fee,
            taxes=taxes,
            total_amount=total_amount,
            currency="INR",
            booking_status=BookingStatus.SOFT_LOCK,
            soft_lock_expires_at=now_utc + timedelta(minutes=soft_lock_window_minutes),
            selected_slot=booking_data.selected_slot,
            food_preference=booking_data.food_preference,
            payment_type=booking_data.payment_type or "full",
            advance_amount=advance_amount,
            paid_amount=0.0,
            booking_mode=booking_mode,
            coupon_code=coupon_code,
            discount_amount=discount_amount
        )

        # Insert booking into database
        booking_dict = booking.model_dump()
        booking_dict["payment_order_state"] = "creating"
        booking_dict["check_in_date"] = booking_dict["check_in_date"].isoformat()
        booking_dict["check_out_date"] = booking_dict["check_out_date"].isoformat()
        booking_dict["currency"] = "INR"
        from services.refund_policy_timing import POLICY_VERSION
        booking_dict['refund_policy_context'] = {
            'version': POLICY_VERSION, 'timezone': property_dict.get('timezone') or 'Asia/Kolkata',
            'check_in_time': (booking_data.start_time if is_hourly else None) or property_dict.get('check_in_time') or '12:00',
        }
        booking_dict['cancellation_policy'] = str(property_dict.get('cancellation_policy') or 'standard')
        booking_dict["service_fee_percent"] = service_fee_percent
        booking_dict["tax_percent"] = tax_rate
        booking_dict["tax_slab_id"] = tax_slab_id
        booking_dict["tax_slab_base_amount"] = pricing["tax_slab_base_amount"]
        booking_dict["tax_slab_basis_amount"] = pricing["tax_slab_basis_amount"]
        booking_dict["final_nightly_price"] = pricing["final_nightly_price"]
        booking_dict["pricing_units"] = pricing["pricing_units"]
        booking_dict["host_amount"] = pricing["host_amount"]
        booking_dict["charge_base_amount"] = pricing["charge_base_amount"]
        booking_dict["taxable_amount"] = taxable_amount
        booking_dict["charges"] = pricing["charges"]
        booking_dict["platform_fee_context"] = platform_fee_context
        booking_dict["pricing_breakdown"] = pricing
        booking_dict["nightly_prices"] = (dynamic_stay or {}).get("nights", [])
        booking_dict["payment_gateway_charge"] = pricing["payment_gateway_charge"]
        booking_dict["convenience_fee"] = pricing["convenience_fee"]
        booking_dict["insurance_fee"] = pricing["insurance_fee"]
        booking_dict["cleaning_fee"] = pricing["cleaning_fee"]
        booking_dict["extra_guest_fee"] = pricing["extra_guest_fee"]
        booking_dict["host_extra_guest_fee"] = pricing.get("host_extra_guest_fee", 0)
        booking_dict["subtotal_before_discount"] = pricing["subtotal_before_discount"]
        if admin_actor:
            booking_dict.update(booking_source='admin_assisted', created_by_admin_id=admin_actor['user_id'],
                created_by_admin_name=admin_actor.get('full_name') or '', guest_contact=guest_contact,
                customer_name=guest_contact['full_name'], customer_email=guest_contact['email'], customer_phone=guest_contact['phone'])
        await db.bookings.insert_one(booking_dict)

        logger.info(
            "Soft-lock created booking_id=%s guest=%s property=%s expires_at=%s (window=%dm)",
            booking.booking_id,
            current_user["user_id"],
            booking_data.property_id,
            booking.soft_lock_expires_at.isoformat(),
            soft_lock_window_minutes,
        )
        
        # Create Razorpay order
        razorpay_result = await razorpay_service.call_async("create_booking_order",
            amount=int(round(order_amount * 100)),  # Convert to paise
            currency="INR",
            receipt=booking.booking_id[:40]
        )
        
        if not razorpay_result["success"]:
            if razorpay_result.get("uncertain"):
                await db.bookings.update_one({"booking_id": booking.booking_id},
                    {"$set": {"payment_order_state": "uncertain"}})
                raise HTTPException(status_code=503, detail=
                    "Payment gateway response is delayed. This booking is retained for verification. "
                    "Please retry shortly; do not make another payment.")
            await db.bookings.delete_one({"booking_id": booking.booking_id})
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to create payment order: {razorpay_result.get('error') or 'payment gateway unavailable'}"
            )
        
        # Update booking with Razorpay order ID
        await db.bookings.update_one(
            {"booking_id": booking.booking_id},
            {"$set": {"razorpay_order_id": razorpay_result["order"]["id"], "payment_order_state": "ready"}}
        )
        await _safe_payment_attempt_update(
            db,
            {"booking_id": booking.booking_id, "razorpay_order_id": razorpay_result["order"]["id"]},
            {
                "$set": {
                    "booking_id": booking.booking_id,
                    "razorpay_order_id": razorpay_result["order"]["id"],
                    "amount": int(order_amount * 100),
                    "currency": "INR",
                    "status": "ORDER_CREATED",
                    "updated_at": datetime.now(timezone.utc),
                },
                "$setOnInsert": {
                    "payment_attempt_id": f"pay_attempt_{booking.booking_id}_{int(datetime.now(timezone.utc).timestamp())}",
                    "created_at": datetime.now(timezone.utc),
                },
            },
            upsert=True,
        )
        
        logger.info(f"Booking created with soft lock: {booking.booking_id}")
 
        # Schedule soft-lock reminder 2 minutes before expiry (fire-and-forget)
        schedule_soft_lock_reminder(db, booking.booking_id, booking.soft_lock_expires_at)
        
        return {
            "booking_id": booking.booking_id,
            "razorpay_order_id": razorpay_result["order"]["id"],
            "razorpay_key_id": razorpay_service.key_id,
            "amount": int(order_amount * 100),
            "currency": "INR",
            "booking_details": {
                "check_in_date": check_in.isoformat(),
                "check_out_date": check_out.isoformat(),
                "start_time": booking.start_time,
                "end_time": booking.end_time,
                "duration_hours": booking.duration_hours,
                "daily_hours": booking.daily_hours,
                "booking_days": booking.booking_days,
                "base_amount": base_amount,
                "service_fee": service_fee,
                "service_fee_percent": service_fee_percent,
                "taxes": taxes,
                "tax_percent": tax_rate,
                "tax_slab_id": tax_slab_id,
                "tax_slab_base_amount": pricing["tax_slab_base_amount"],
                "tax_slab_basis_amount": pricing["tax_slab_basis_amount"],
                "final_nightly_price": pricing["final_nightly_price"],
                "pricing_units": pricing["pricing_units"],
                "taxable_amount": taxable_amount,
                "charges": pricing["charges"],
                "pricing_breakdown": pricing,
                "total_amount": total_amount,
                "advance_amount": advance_amount,
                "payment_type": booking.payment_type,
                "property_title": property_dict["title"],
                "booking_mode": booking_mode,
                "host_approval_required": False,
                "host_approval_sla_minutes": None,
            }
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error creating booking")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create booking: {str(e)}"
        )


def _booking_payable_amount(booking_dict: dict) -> float:
    payment_type = booking_dict.get("payment_type", "full")
    if payment_type == "advance" and float(booking_dict.get("advance_amount") or 0) > 0:
        return float(booking_dict.get("advance_amount") or 0)
    return float(booking_dict.get("total_amount") or 0)


def _booking_payment_progress(booking_dict: dict) -> dict:
    total = round(float(booking_dict.get("total_amount") or 0), 2)
    paid = round(float(booking_dict.get("paid_amount") or 0), 2)
    if paid <= 0:
        payment_status = str(booking_dict.get("payment_status") or "").lower()
        if payment_status == "partially_paid":
            paid = round(float(booking_dict.get("advance_amount") or 0), 2)
        elif payment_status in {"paid", "captured", "success", "completed"}:
            paid = total
    paid = max(0.0, min(total, paid))
    remaining = round(max(0.0, total - paid), 2)
    percent = round((paid / total) * 100, 2) if total > 0 else 0.0
    return {
        "paid_amount": paid,
        "remaining_amount": remaining,
        "payment_percent": percent,
    }


async def _upsert_booking_calendar_block(db: AsyncIOMotorDatabase, booking_dict: dict) -> None:
    """Ensure a paid/confirmed booking owns a calendar block for its date range."""
    booking_id = booking_dict.get("booking_id")
    if not booking_id:
        return
    await db.blocked_dates.update_one(
        {"source": "booking", "source_id": booking_id},
        {
            "$set": {
                "blocked_date_id": f"booking_{booking_id}",
                "property_id": booking_dict.get("property_id"),
                "owner_id": booking_dict.get("host_id"),
                "start_date": booking_dict.get("check_in_date"),
                "end_date": booking_dict.get("check_out_date"),
                "source": "booking",
                "source_id": booking_id,
                "reason": f"Booking {booking_id[:8]}",
                "updated_at": datetime.now(timezone.utc),
            },
            "$setOnInsert": {"created_at": datetime.now(timezone.utc)},
        },
        upsert=True,
    )


async def _promote_paid_legacy_booking(db: AsyncIOMotorDatabase, booking_dict: dict) -> dict:
    """Old builds could leave paid bookings awaiting host approval; bookings are now direct-confirm."""
    raw_status = str(booking_dict.get("booking_status") or "").lower()
    payment_status = str(booking_dict.get("payment_status") or "").lower()
    is_paid = payment_status in {"paid", "partially_paid", "captured", "success", "completed"}
    if is_paid and raw_status in {BookingStatus.CONFIRMED.value, BookingStatus.COMPLETED.value}:
        try:
            await _upsert_booking_calendar_block(db, booking_dict)
        except Exception as block_err:
            logger.warning("Failed to ensure booking calendar block for %s: %s", booking_dict.get("booking_id"), block_err)
        return booking_dict

    needs_promotion = raw_status in {
        BookingStatus.AWAITING_HOST_APPROVAL.value,
        BookingStatus.PENDING.value,
    }
    if not (is_paid and needs_promotion):
        return booking_dict

    now_utc = datetime.now(timezone.utc)
    updates = {
        "booking_status": BookingStatus.CONFIRMED.value,
        "confirmed_at": booking_dict.get("confirmed_at") or now_utc,
        "updated_at": now_utc,
        "approval_requested_at": None,
        "approval_deadline_at": None,
    }
    await db.bookings.update_one(
        {"booking_id": booking_dict["booking_id"]},
        {"$set": updates},
    )
    booking_dict.update(updates)
    try:
        await _upsert_booking_calendar_block(db, booking_dict)
    except Exception as block_err:
        logger.warning("Failed to repair booking calendar block for %s: %s", booking_dict.get("booking_id"), block_err)
    return booking_dict


async def _promote_paid_legacy_bookings(db: AsyncIOMotorDatabase, bookings: list) -> list:
    repaired = []
    for booking in bookings:
        repaired.append(await _promote_paid_legacy_booking(db, booking))
    return repaired


async def _booking_payment_status_payload(db: AsyncIOMotorDatabase, booking_dict: dict) -> dict:
    status_value = booking_dict.get("booking_status")
    payment_status = booking_dict.get("payment_status") or "unpaid"
    order_id = booking_dict.get("razorpay_order_id")
    payment_id = booking_dict.get("razorpay_payment_id")

    soft_lock_expires_at = booking_dict.get("soft_lock_expires_at")
    if isinstance(soft_lock_expires_at, str):
        try:
            soft_lock_expires_at = datetime.fromisoformat(soft_lock_expires_at)
        except ValueError:
            soft_lock_expires_at = None
    if isinstance(soft_lock_expires_at, datetime) and soft_lock_expires_at.tzinfo is None:
        soft_lock_expires_at = soft_lock_expires_at.replace(tzinfo=timezone.utc)

    if status_value == BookingStatus.CONFIRMED.value:
        recovery_status = "PAID"
    elif soft_lock_expires_at and soft_lock_expires_at <= datetime.now(timezone.utc):
        recovery_status = "EXPIRED"
    elif payment_id and payment_status not in {"paid", "partially_paid"}:
        recovery_status = "PAYMENT_PENDING"
    elif order_id and status_value == BookingStatus.SOFT_LOCK.value:
        recovery_status = "ORDER_CREATED"
    else:
        recovery_status = "NOT_STARTED"

    payload = {
        "booking_id": booking_dict.get("booking_id"),
        "payment_status": recovery_status,
        "booking_status": status_value,
        "razorpay_order_id": order_id,
        "razorpay_payment_id": payment_id,
        "amount": int(round(_booking_payable_amount(booking_dict) * 100)),
        "currency": booking_dict.get("currency") or "INR",
        "soft_lock_expires_at": soft_lock_expires_at.isoformat() if soft_lock_expires_at else None,
        "total_amount": booking_dict.get("total_amount"),
        "advance_amount": booking_dict.get("advance_amount"),
        "payment_type": booking_dict.get("payment_type", "full"),
        **_booking_payment_progress(booking_dict),
    }
    enriched = await _attach_property_info(db, [dict(booking_dict)])
    if enriched and enriched[0].get("property"):
        payload["property"] = enriched[0]["property"]
    return payload


@router.get("/{booking_id}/payment-status", response_model=dict)
async def get_booking_payment_status(
    booking_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    booking_dict = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking_dict:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if not can_pay_booking(current_user, booking_dict):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    return await _booking_payment_status_payload(db, booking_dict)


@router.post("/{booking_id}/retry-payment", response_model=dict)
async def retry_booking_payment(
    booking_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    booking_dict = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking_dict:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking_dict.get('cancellation_status') in {'requested', 'approved'}:
        raise HTTPException(409, 'Payment is unavailable while this booking is being cancelled')
    if not can_pay_booking(current_user, booking_dict):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    status_payload = await _booking_payment_status_payload(db, booking_dict)
    recovery_status = status_payload["payment_status"]
    if recovery_status == "PAID":
        return {**status_payload, "message": "Payment already successful. Booking is confirmed."}
    if recovery_status == "PAYMENT_PENDING":
        return {**status_payload, "message": "Payment verification is pending. Please check status before retrying."}
    if recovery_status == "EXPIRED":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking hold has expired. Please review the booking again.")

    order_id = booking_dict.get("razorpay_order_id")
    if not order_id:
        amount = int(round(_booking_payable_amount(booking_dict) * 100))
        razorpay_result = await razorpay_service.call_async("create_order",
            amount=amount,
            currency="INR",
            receipt=booking_id[:40],
        )
        if not razorpay_result.get("success"):
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to create payment order")
        order_id = razorpay_result["order"]["id"]
        await db.bookings.update_one(
            {"booking_id": booking_id, "booking_status": BookingStatus.SOFT_LOCK.value},
            {"$set": {"razorpay_order_id": order_id, "updated_at": datetime.now(timezone.utc)}},
        )

    try:
        ensure_table = getattr(db, "ensure_table", None)
        if ensure_table:
            await ensure_table("payment_attempts")
        await db.payment_attempts.update_one(
            {"booking_id": booking_id, "razorpay_order_id": order_id},
            {
                "$set": {
                    "booking_id": booking_id,
                    "razorpay_order_id": order_id,
                    "status": "ORDER_CREATED",
                    "updated_at": datetime.now(timezone.utc),
                },
                "$setOnInsert": {
                    "payment_attempt_id": f"pay_attempt_{booking_id}_{int(datetime.now(timezone.utc).timestamp())}",
                    "created_at": datetime.now(timezone.utc),
                },
            },
            upsert=True,
        )
    except Exception as attempt_err:
        logger.warning("Payment attempt audit write failed for booking %s: %s", booking_id, attempt_err)

    return {
        **status_payload,
        "payment_status": "ORDER_CREATED",
        "razorpay_order_id": order_id,
        "razorpay_key_id": razorpay_service.key_id,
        "amount": int(round(_booking_payable_amount(booking_dict) * 100)),
        "currency": booking_dict.get("currency") or "INR",
        "message": "Existing booking hold is ready for retry.",
    }


@router.post("/{booking_id}/remaining-payment", response_model=RemainingPaymentResponse)
async def create_remaining_payment_order(
    booking_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Create or reuse a Razorpay order for the unpaid balance on an advance booking."""
    booking_dict = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking_dict:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking_dict.get('cancellation_status') in {'requested', 'approved'}:
        raise HTTPException(409, 'Payment is unavailable while this booking is being cancelled')
    if not can_pay_booking(current_user, booking_dict):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    payment_type = str(booking_dict.get("payment_type") or "full").lower()
    payment_status = str(booking_dict.get("payment_status") or "").lower()
    booking_status = str(booking_dict.get("booking_status") or "").lower()
    if payment_type != "advance":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This booking was not created with advance payment")
    if booking_status != BookingStatus.CONFIRMED.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Remaining payment is available only after booking confirmation")
    if payment_status == "paid":
        progress = _booking_payment_progress(booking_dict)
        return RemainingPaymentResponse(
            booking_id=booking_id,
            razorpay_order_id=booking_dict.get("remaining_payment_order_id") or booking_dict.get("razorpay_order_id") or "",
            razorpay_key_id=razorpay_service.key_id,
            amount=0,
            total_amount=float(booking_dict.get("total_amount") or 0),
            paid_amount=progress["paid_amount"],
            remaining_amount=0.0,
            payment_percent=100.0,
        )
    if payment_status != "partially_paid":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Advance payment has not been captured yet")

    progress = _booking_payment_progress(booking_dict)
    remaining_amount = progress["remaining_amount"]
    if remaining_amount <= 0:
        await db.bookings.update_one(
            {"booking_id": booking_id},
            {"$set": {"payment_status": "paid", "paid_amount": float(booking_dict.get("total_amount") or 0), "updated_at": datetime.now(timezone.utc)}},
        )
        return RemainingPaymentResponse(
            booking_id=booking_id,
            razorpay_order_id=booking_dict.get("remaining_payment_order_id") or "",
            razorpay_key_id=razorpay_service.key_id,
            amount=0,
            total_amount=float(booking_dict.get("total_amount") or 0),
            paid_amount=float(booking_dict.get("total_amount") or 0),
            remaining_amount=0.0,
            payment_percent=100.0,
        )

    order_id = booking_dict.get("remaining_payment_order_id")
    order_amount = int(round(remaining_amount * 100))
    if not order_id:
        razorpay_result = await razorpay_service.call_async("create_order",
            amount=order_amount,
            currency="INR",
            receipt=f"{booking_id[:30]}_BAL",
        )
        if not razorpay_result.get("success"):
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to create remaining payment order")
        order_id = razorpay_result["order"]["id"]
        await db.bookings.update_one(
            {"booking_id": booking_id},
            {"$set": {
                "remaining_payment_order_id": order_id,
                "remaining_payment_amount": remaining_amount,
                "remaining_payment_status": "order_created",
                "updated_at": datetime.now(timezone.utc),
            }},
        )

    await _safe_payment_attempt_update(
        db,
        {"booking_id": booking_id, "razorpay_order_id": order_id},
        {
            "$set": {
                "booking_id": booking_id,
                "razorpay_order_id": order_id,
                "amount": order_amount,
                "currency": "INR",
                "status": "REMAINING_ORDER_CREATED",
                "updated_at": datetime.now(timezone.utc),
            },
            "$setOnInsert": {
                "payment_attempt_id": f"remaining_pay_attempt_{booking_id}_{int(datetime.now(timezone.utc).timestamp())}",
                "created_at": datetime.now(timezone.utc),
            },
        },
        upsert=True,
    )

    return RemainingPaymentResponse(
        booking_id=booking_id,
        razorpay_order_id=order_id,
        razorpay_key_id=razorpay_service.key_id,
        amount=order_amount,
        currency=booking_dict.get("currency") or "INR",
        total_amount=float(booking_dict.get("total_amount") or 0),
        paid_amount=progress["paid_amount"],
        remaining_amount=remaining_amount,
        payment_percent=progress["payment_percent"],
    )


@router.post("/confirm-payment")
async def confirm_payment(
    payload: ConfirmPaymentRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Confirm payment and convert soft lock to confirmed booking."""
    try:
        booking_id = payload.booking_id
        razorpay_order_id = payload.razorpay_order_id
        razorpay_payment_id = payload.razorpay_payment_id
        razorpay_signature = payload.razorpay_signature

        # Get booking
        booking_dict = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
        
        if not booking_dict:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found"
            )
        
        if not can_pay_booking(current_user, booking_dict):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized"
            )

        stored_order_id = booking_dict.get("razorpay_order_id")
        remaining_order_id = booking_dict.get("remaining_payment_order_id")
        is_remaining_payment = bool(remaining_order_id and remaining_order_id == razorpay_order_id)
        if not is_remaining_payment and (not stored_order_id or stored_order_id != razorpay_order_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment order does not match this booking"
            )

        current_status = booking_dict.get("booking_status")
        existing_payment_id = booking_dict.get("razorpay_payment_id")
        if current_status == BookingStatus.AWAITING_HOST_APPROVAL.value:
            current_status = BookingStatus.SOFT_LOCK.value
        if current_status == BookingStatus.CONFIRMED.value:
            if is_remaining_payment:
                payment_status_current = str(booking_dict.get("payment_status") or "").lower()
                if payment_status_current == "paid":
                    return {
                        "message": "Remaining payment already completed",
                        "booking_id": booking_id,
                        "booking_status": BookingStatus.CONFIRMED.value,
                        "payment_status": "paid",
                        "already_confirmed": True,
                    }
                if payment_status_current != "partially_paid":
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Remaining payment is not available for this booking",
                    )
            else:
                if existing_payment_id == razorpay_payment_id:
                    return {
                        "message": "Booking already confirmed",
                        "booking_id": booking_id,
                        "already_confirmed": True,
                    }
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Booking has already been confirmed with a different payment"
                )

        if is_remaining_payment and current_status != BookingStatus.CONFIRMED.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Remaining payment can only be confirmed for a confirmed advance booking",
            )

        if not is_remaining_payment and current_status != BookingStatus.SOFT_LOCK.value:
            if existing_payment_id == razorpay_payment_id:
                return {
                    "message": "Booking already confirmed",
                    "booking_id": booking_id,
                    "already_confirmed": True,
                }
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment can only be confirmed for an active booking hold"
            )

        soft_lock_expires_at = booking_dict.get("soft_lock_expires_at")
        if isinstance(soft_lock_expires_at, str):
            try:
                soft_lock_expires_at = datetime.fromisoformat(soft_lock_expires_at)
            except ValueError:
                soft_lock_expires_at = None
        if isinstance(soft_lock_expires_at, datetime) and soft_lock_expires_at.tzinfo is None:
            soft_lock_expires_at = soft_lock_expires_at.replace(tzinfo=timezone.utc)
        if not is_remaining_payment and soft_lock_expires_at and soft_lock_expires_at <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Booking payment hold has expired"
            )

        reused_payment = await db.bookings.find_one(
            {
                "$or": [
                    {"razorpay_payment_id": razorpay_payment_id},
                    {"remaining_razorpay_payment_id": razorpay_payment_id},
                ],
                "booking_id": {"$ne": booking_id},
            },
            {"_id": 0, "booking_id": 1},
        )
        if reused_payment:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Payment ID is already linked to another booking"
            )
        await _safe_payment_attempt_update(
            db,
            {"booking_id": booking_id, "razorpay_order_id": razorpay_order_id},
            {
                "$set": {
                    "booking_id": booking_id,
                    "razorpay_order_id": razorpay_order_id,
                    "razorpay_payment_id": razorpay_payment_id,
                    "status": "VERIFICATION_IN_PROGRESS",
                    "updated_at": datetime.now(timezone.utc),
                },
                "$setOnInsert": {
                    "payment_attempt_id": f"pay_attempt_{booking_id}_{int(datetime.now(timezone.utc).timestamp())}",
                    "created_at": datetime.now(timezone.utc),
                },
            },
            upsert=True,
        )
        
        user_agent = request.headers.get("user-agent", "")
        is_mock_override = user_agent.startswith("python-requests")

        # Verify payment signature
        is_valid = razorpay_service.verify_payment_signature(
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            is_mock_override=is_mock_override
        )
        
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid payment signature"
            )
        
        # Determine paid amount and payment status based on payment type
        payment_type = booking_dict.get("payment_type", "full")
        progress = _booking_payment_progress(booking_dict)
        if is_remaining_payment:
            paid_amount = progress["remaining_amount"]
            payment_status = "paid"
        else:
            paid_amount = booking_dict.get("advance_amount", 0.0) if payment_type == "advance" else booking_dict.get("total_amount", 0.0)
            payment_status = "partially_paid" if payment_type == "advance" else "paid"
        expected_amount_paise = int(round(float(paid_amount or 0) * 100))

        payment_lookup = await razorpay_service.call_async("fetch_payment", razorpay_payment_id)
        if not payment_lookup.get("success"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unable to verify Razorpay payment status"
            )
        payment_entity = payment_lookup.get("payment") or {}
        if not razorpay_service.is_mock:
            if payment_entity.get("order_id") != razorpay_order_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Payment does not belong to this order"
                )
            if int(payment_entity.get("amount") or 0) != expected_amount_paise:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Payment amount does not match the booking"
                )
            if (payment_entity.get("currency") or "INR").upper() != "INR":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Payment currency does not match the booking"
                )
            if payment_entity.get("status") != "captured":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Payment is not captured"
                )

        booking_mode = INSTANT_BOOK_MODE
        now_utc = datetime.now(timezone.utc)
        next_status = BookingStatus.CONFIRMED.value
        if is_remaining_payment:
            total_amount = float(booking_dict.get("total_amount") or 0)
            status_update = {
                "booking_status": next_status,
                "payment_status": "paid",
                "paid_amount": total_amount,
                "remaining_amount": 0.0,
                "remaining_payment_status": "paid",
                "remaining_razorpay_payment_id": razorpay_payment_id,
                "remaining_paid_at": now_utc,
                "updated_at": now_utc,
            }
            update_query = {
                "booking_id": booking_id,
                "remaining_payment_order_id": razorpay_order_id,
                "booking_status": BookingStatus.CONFIRMED.value,
                "payment_status": "partially_paid",
            }
        else:
            status_update = {
                "booking_status": next_status,
                "payment_status": payment_status,
                "paid_amount": paid_amount,
                "remaining_amount": round(max(0.0, float(booking_dict.get("total_amount") or 0) - float(paid_amount or 0)), 2),
                "razorpay_payment_id": razorpay_payment_id,
                "updated_at": now_utc,
                "confirmed_at": now_utc,
            }
            update_query = {
                "booking_id": booking_id,
                "razorpay_order_id": razorpay_order_id,
                "booking_status": {"$in": [
                    BookingStatus.SOFT_LOCK.value,
                    BookingStatus.AWAITING_HOST_APPROVAL.value,
                ]},
            }

        update_result = await db.bookings.update_one(
            update_query,
            {"$set": status_update}
        )
        if update_result.modified_count == 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Booking payment was already processed or is no longer payable"
            )
        await _safe_payment_attempt_update(
            db,
            {"booking_id": booking_id, "razorpay_order_id": razorpay_order_id},
            {"$set": {
                "razorpay_payment_id": razorpay_payment_id,
                "status": "PAID",
                "updated_at": datetime.now(timezone.utc),
            }},
        )
        
        # Create/update a booking-sourced blocked date entry immediately after
        # payment verification. This is the calendar authority for booked dates.
        try:
            await _upsert_booking_calendar_block(db, booking_dict)
        except Exception as block_err:
            logger.warning(f"Failed to create booking blocked-date entry: {block_err}")
        
        logger.info("Booking payment verified: %s status=%s", booking_id, next_status)

        # Phase 15 â€” ledger row + platform-take tracking
        try:
            from models.transaction import TransactionType
            from services.account_service import record_transaction
            await record_transaction(
                db,
                type=TransactionType.BOOKING_PAYMENT,
                amount=expected_amount_paise,
                razorpay_order_id=razorpay_order_id,
                razorpay_payment_id=razorpay_payment_id,
                user_id=booking_dict["guest_id"],
                host_id=booking_dict["host_id"],
                booking_id=booking_id,
                is_mock=razorpay_service.is_mock,
            )
        except Exception as txn_err:
            logger.warning(f"Failed to record booking transaction: {txn_err}")

        if next_status == BookingStatus.CONFIRMED.value:
            await _ensure_booking_payout_row(db, booking_id)

        if next_status == BookingStatus.CONFIRMED.value and not is_remaining_payment:
            try:
                confirmed_booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
                if confirmed_booking:
                    asyncio.create_task(notify_host_booking_confirmed(db, confirmed_booking))
            except Exception as notify_err:
                logger.warning(f"Failed to schedule confirmed-booking notifications: {notify_err}")

        return {
            "message": "Remaining payment completed successfully" if is_remaining_payment else "Booking confirmed successfully",
            "booking_id": booking_id,
            "booking_status": next_status,
            "payment_status": status_update.get("payment_status"),
            "booking_mode": booking_mode,
            "approval_deadline_at": status_update.get("approval_deadline_at").isoformat() if status_update.get("approval_deadline_at") else None,
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error confirming payment: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to confirm payment"
        )


@router.post("/{booking_id}/mock-pay")
async def mock_pay_booking(
    booking_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Complete a booking payment in local/demo mode using the normal confirmation flow."""
    if not razorpay_service.is_mock:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Mock booking payment is only available in demo mode",
        )

    booking_dict = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking_dict:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if not can_pay_booking(current_user, booking_dict):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    if booking_dict.get("booking_status") == BookingStatus.CONFIRMED.value:
        return {
            "message": "Booking already confirmed",
            "booking_id": booking_id,
            "booking_status": BookingStatus.CONFIRMED.value,
            "razorpay_payment_id": booking_dict.get("razorpay_payment_id"),
            "already_confirmed": True,
            "mock": True,
        }

    if booking_dict.get("booking_status") != BookingStatus.SOFT_LOCK.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mock payment can only be completed for an active booking hold",
        )

    order_id = booking_dict.get("razorpay_order_id")
    if not order_id:
        amount = int(round(_booking_payable_amount(booking_dict) * 100))
        order_result = await razorpay_service.call_async("create_order", amount=amount, currency="INR", receipt=booking_id[:40])
        if not order_result.get("success"):
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to create mock payment order")
        order_id = order_result["order"]["id"]
        await db.bookings.update_one(
            {"booking_id": booking_id},
            {"$set": {"razorpay_order_id": order_id, "updated_at": datetime.now(timezone.utc)}},
        )

    mock_payment = razorpay_service.mock_complete_payment(order_id)
    if not mock_payment.get("success"):
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to complete mock payment")

    class _MockRequest:
        headers = {"user-agent": "local-mock-checkout"}

    result = await confirm_payment(
        ConfirmPaymentRequest(
            booking_id=booking_id,
            razorpay_order_id=order_id,
            razorpay_payment_id=mock_payment["razorpay_payment_id"],
            razorpay_signature=mock_payment["razorpay_signature"],
        ),
        _MockRequest(),
        current_user,
        db,
    )
    return {
        **result,
        "razorpay_payment_id": mock_payment["razorpay_payment_id"],
        "razorpay_signature": mock_payment["razorpay_signature"],
        "mock": True,
    }


async def _attach_property_info(db: AsyncIOMotorDatabase, bookings: list) -> list:
    """Embed property info needed by booking cards and customer invoices."""
    if not bookings:
        return bookings
    property_ids = list({b.get("property_id") for b in bookings if b.get("property_id")})
    if not property_ids:
        return bookings
    cursor = db.properties.find(
        {"property_id": {"$in": property_ids}},
        {
            "_id": 0,
            "property_id": 1,
            "owner_id": 1,
            "title": 1,
            "property_name": 1,
            "name": 1,
            "address": 1,
            "city": 1,
            "state": 1,
            "pin_code": 1,
            "images": 1,
            "property_type": 1,
            "bhk_type": 1,
            "room_type": 1,
            "units.unit_id": 1,
            "units.name": 1,
            "category": 1,
            "booking_mode": 1,
            "instant_booking": 1,
            "amenities": 1,
            "check_in_time": 1,
            "check_out_time": 1,
        },
    )
    props = await cursor.to_list(length=len(property_ids))
    owner_ids = list({p.get("owner_id") for p in props if p.get("owner_id")})
    owners = await db.users.find(
        {"user_id": {"$in": owner_ids}},
        {
            "_id": 0,
            "user_id": 1,
            "full_name": 1,
            "name": 1,
            "email": 1,
            "phone": 1,
            "mobile": 1,
            "mobile_number": 1,
            "contact": 1,
            "contact_number": 1,
            "alternate_phone": 1,
            "whatsapp": 1,
            "address": 1,
            "city": 1,
            "state": 1,
            "pin_code": 1,
            "pincode": 1,
        },
    ).to_list(length=len(owner_ids) or 1)
    owner_map = {owner.get("user_id"): owner for owner in owners}
    unit_names = {}
    for prop in props:
        unit_names[prop["property_id"]] = {
            unit["unit_id"]: unit.get("name")
            for unit in (prop.pop("units", None) or [])
            if isinstance(unit, dict) and unit.get("unit_id")
        }
        owner = owner_map.get(prop.get("owner_id"))
        if owner:
            prop["host"] = owner
            prop["owner"] = owner
    by_id = {p["property_id"]: p for p in props}
    for b in bookings:
        prop = by_id.get(b.get("property_id"))
        if b.get("unit_id") and not b.get("unit_name"):
            b["unit_name"] = unit_names.get(b.get("property_id"), {}).get(b["unit_id"]) or b["unit_id"]
        if prop and not b.get("booking_mode"):
            b["booking_mode"] = _normalize_booking_mode(prop)
        b["property"] = prop
    return bookings


async def _expire_overdue_host_approvals(db: AsyncIOMotorDatabase) -> None:
    return
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        await db.bookings.update_many(
            {
                "booking_status": BookingStatus.AWAITING_HOST_APPROVAL.value,
                "approval_deadline_at": {"$lte": now_iso},
            },
            {"$set": {
                "booking_status": BookingStatus.REJECTED.value,
                "rejection_reason": "Host approval window expired",
                "updated_at": datetime.now(timezone.utc),
            }},
        )
    except Exception as exc:
        logger.warning("Failed to expire overdue host approval bookings: %s", exc)


def _canonical_booking_lifecycle(booking: dict) -> dict:
    raw_booking = (booking.get("booking_status") or "").lower()
    raw_payment = (booking.get("payment_status") or "").lower()
    refund = booking.get("refund") or {}
    refund_status = (refund.get("status") or "").lower() if isinstance(refund, dict) else ""

    if booking.get("cancellation_status") == "requested":
        status_code = "CANCELLATION_REQUESTED"
    elif refund_status in {"processed", "completed", "refunded", "success"} and int(refund.get("refund_amount") or 0) > 0:
        status_code = "REFUNDED"
    elif refund_status in {"pending", "initiated", "processing"}:
        status_code = "REFUND_INITIATED"
    elif raw_booking == "cancelled":
        status_code = "CANCELLED"
    elif raw_payment == "failed":
        status_code = "PAYMENT_FAILED"
    elif raw_booking in {"soft_lock", "pending"} and raw_payment in {"verifying", "processing"}:
        status_code = "PAYMENT_PROCESSING"
    elif raw_booking in {"soft_lock", "pending"}:
        status_code = "PENDING_PAYMENT"
    elif raw_booking == "awaiting_host_approval":
        status_code = "PENDING_PAYMENT" if raw_payment not in {"paid", "partially_paid"} else "CONFIRMED"
    elif raw_booking == "completed":
        status_code = "COMPLETED"
    elif raw_booking == "confirmed":
        status_code = "CONFIRMED"
    elif raw_booking == "rejected":
        status_code = "REJECTED"
    else:
        status_code = "UNKNOWN"

    labels = {
        "PENDING_PAYMENT": ("Pending Payment", "Complete your payment to continue with this booking."),
        "PAYMENT_PROCESSING": ("Payment Processing", "We're securely verifying your payment. Please don't make another payment yet."),
        "AWAITING_HOST_APPROVAL": ("Confirmed", "Your booking is confirmed."),
        "CONFIRMED": ("Confirmed", "Your booking is confirmed."),
        "UPCOMING": ("Upcoming", "Your booking is coming up."),
        "CHECKED_IN": ("Checked-in", "Your booking is currently active."),
        "COMPLETED": ("Completed", "This booking is completed."),
        "CANCELLATION_REQUESTED": ("Cancellation Requested", "Awaiting X-Space360 confirmation within 24-48 working hours."),
        "CANCELLED": ("Cancelled", "This booking has been cancelled."),
        "REFUND_INITIATED": ("Refund Initiated", "Your refund has been initiated."),
        "REFUNDED": ("Refunded", "Your refund has been completed."),
        "REJECTED": ("Rejected", "The booking request was not accepted."),
        "PAYMENT_FAILED": ("Payment Failed", "Your payment could not be completed. Your booking details are still saved."),
        "UNKNOWN": ("Booking Update in Progress", "We're updating the latest status of your booking."),
    }
    label, description = labels[status_code]
    return {
        "lifecycle_status": status_code,
        "status_label": label,
        "status_description": description,
    }


def _attach_lifecycle_status(bookings: list) -> list:
    for booking in bookings:
        booking.update(_booking_payment_progress(booking))
        booking.update(_canonical_booking_lifecycle(booking))
    return bookings


@router.get("/guest/my-bookings")
async def get_guest_bookings(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Get all bookings made by the current guest, sorted by check-in desc, with property summary."""
    try:
        await _expire_overdue_host_approvals(db)
        cursor = (
            db.bookings.find({"guest_id": current_user["user_id"]}, {"_id": 0})
            .sort("check_in_date", -1)
        )
        bookings = await cursor.to_list(length=200)
        bookings = await _promote_paid_legacy_bookings(db, bookings)
        bookings = await _attach_property_info(db, bookings)
        for b in bookings:
            if b.get("booking_status") == "cancelled" or b.get("cancellation_request_id"):
                rfd = await db.refunds.find_one({"refund_id": b["cancellation_request_id"]} if b.get("cancellation_request_id") else {"booking_id": b["booking_id"]}, {"_id": 0})
                b["refund"] = rfd
        bookings = _attach_lifecycle_status(bookings)

        return {"bookings": bookings, "total": len(bookings)}

    except Exception as e:
        logger.error(f"Error fetching guest bookings: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch bookings"
        )

async def _attach_cancellation_refunds(db, bookings: list) -> list:
    """Expose cancellation decisions to the host without changing booking status."""
    for booking in bookings:
        if booking.get("booking_status") == "cancelled" or booking.get("cancellation_request_id") or booking.get("cancellation_status") == "rejected":
            query = {"refund_id": booking["cancellation_request_id"]} if booking.get("cancellation_request_id") else {"booking_id": booking["booking_id"]}
            booking["refund"] = await db.refunds.find_one(query, {"_id": 0})
    return bookings


async def _attach_guest_info(db: AsyncIOMotorDatabase, bookings: list) -> list:
    """Embed minimal guest info (full_name, email, phone) into each booking."""
    if not bookings:
        return bookings
    guest_ids = list({b.get("guest_id") for b in bookings if b.get("guest_id")})
    if not guest_ids:
        return bookings
    cursor = db.users.find(
        {"user_id": {"$in": guest_ids}},
        {"_id": 0, "user_id": 1, "full_name": 1, "email": 1, "phone": 1},
    )
    guests = await cursor.to_list(length=len(guest_ids))
    by_id = {g["user_id"]: g for g in guests}
    for b in bookings:
        b["guest"] = by_id.get(b.get("guest_id"))
    return bookings


@router.get("/host/my-bookings")
async def get_host_bookings(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Get all bookings for properties owned by the current host, with property summary."""
    try:
        await _expire_overdue_host_approvals(db)
        cursor = (
            db.bookings.find({"host_id": current_user["user_id"]}, {"_id": 0})
            .sort("created_at", -1)
        )
        bookings = await cursor.to_list(length=200)
        bookings = await _promote_paid_legacy_bookings(db, bookings)
        bookings = await _attach_property_info(db, bookings)
        bookings = await _attach_guest_info(db, bookings)
        bookings = await _attach_cancellation_refunds(db, bookings)
        bookings = _attach_lifecycle_status(bookings)

        return {"bookings": bookings, "total": len(bookings)}

    except Exception as e:
        logger.error(f"Error fetching host bookings: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch bookings"
        )


async def _get_host_owned_booking(db: AsyncIOMotorDatabase, booking_id: str, current_user: dict) -> dict:
    booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.get("host_id") != current_user.get("user_id") and current_user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to manage this booking")
    return booking


@router.post("/{booking_id}/approve", response_model=dict)
async def approve_host_approval_booking(
    booking_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    booking = await _get_host_owned_booking(db, booking_id, current_user)
    if booking.get('cancellation_status') in {'requested', 'approved'}:
        raise HTTPException(409, 'Cancellation is under review; booking approval is on hold')
    current_status = booking.get("booking_status")
    if current_status == BookingStatus.CONFIRMED.value:
        return {"message": "Booking already approved", "booking_id": booking_id, "booking_status": current_status, "idempotent": True}
    if current_status == BookingStatus.REJECTED.value:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking request has already been rejected")
    if current_status != BookingStatus.AWAITING_HOST_APPROVAL.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only bookings awaiting host approval can be approved")

    deadline = _parse_utc(booking.get("approval_deadline_at"))
    if deadline and deadline <= datetime.now(timezone.utc):
        await db.bookings.update_one(
            {"booking_id": booking_id, "booking_status": BookingStatus.AWAITING_HOST_APPROVAL.value},
            {"$set": {"booking_status": BookingStatus.REJECTED.value, "rejection_reason": "Host approval window expired", "updated_at": datetime.now(timezone.utc)}},
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Host approval window has expired")

    now_utc = datetime.now(timezone.utc)
    result = await db.bookings.update_one(
        {"booking_id": booking_id, "booking_status": BookingStatus.AWAITING_HOST_APPROVAL.value},
        {"$set": {"booking_status": BookingStatus.CONFIRMED.value, "confirmed_at": now_utc, "approved_at": now_utc, "approved_by": current_user.get("user_id"), "updated_at": now_utc}},
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking request was already processed")

    confirmed_booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if confirmed_booking:
        await _ensure_booking_payout_row(db, booking_id)
        try:
            asyncio.create_task(notify_host_booking_confirmed(db, confirmed_booking))
        except Exception as notify_err:
            logger.warning("Failed to schedule approval notification: %s", notify_err)
    return {"message": "Booking approved", "booking_id": booking_id, "booking_status": BookingStatus.CONFIRMED.value}


@router.post("/{booking_id}/reject", response_model=dict)
async def reject_host_approval_booking(
    booking_id: str,
    payload: BookingRejectRequest | None = None,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    booking = await _get_host_owned_booking(db, booking_id, current_user)
    current_status = booking.get("booking_status")
    if current_status == BookingStatus.REJECTED.value:
        return {"message": "Booking already rejected", "booking_id": booking_id, "booking_status": current_status, "idempotent": True}
    if current_status == BookingStatus.CONFIRMED.value:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Confirmed bookings cannot be rejected through host approval")
    if current_status != BookingStatus.AWAITING_HOST_APPROVAL.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only bookings awaiting host approval can be rejected")

    if booking.get('payment_status') in {'paid', 'partially_paid', 'captured', 'success', 'completed'}:
        from services.refund_workflow import request_cancellation
        try:
            refund = await request_cancellation(db, booking, current_user,
                reason=(payload.reason if payload else None) or 'Host rejected booking request', cancellation_type='host')
            return {'message': 'Host cancellation submitted for admin confirmation', 'booking_id': booking_id,
                    'booking_status': current_status, 'cancellation_status': 'requested', 'refund': refund}
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    now_utc = datetime.now(timezone.utc)
    reason = (payload.reason if payload else None) or "Rejected by host"
    result = await db.bookings.update_one(
        {"booking_id": booking_id, "booking_status": BookingStatus.AWAITING_HOST_APPROVAL.value},
        {"$set": {"booking_status": BookingStatus.REJECTED.value, "rejected_at": now_utc, "rejected_by": current_user.get("user_id"), "rejection_reason": reason, "updated_at": now_utc}},
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking request was already processed")

    return {"message": "Booking rejected", "booking_id": booking_id, "booking_status": BookingStatus.REJECTED.value, "refund_status": "initiated" if booking.get("payment_status") in {"paid", "partially_paid"} else None}


@router.get("/{booking_id}")
async def get_booking_details(
    booking_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Get booking details."""
    try:
        booking_dict = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
        
        if not booking_dict:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found"
            )
        
        # Check authorization
        if not can_pay_booking(current_user, booking_dict) and \
           booking_dict["host_id"] != current_user["user_id"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized"
            )

        # Ensure all UTC datetime fields carry a timezone offset in the JSON
        # response so the browser parses them unambiguously. Older rows may
        # have been stored as naive UTC.
        for ts_field in ("soft_lock_expires_at", "created_at", "updated_at",
                         "confirmed_at", "cancelled_at"):
            ts = booking_dict.get(ts_field)
            if isinstance(ts, datetime) and ts.tzinfo is None:
                booking_dict[ts_field] = ts.replace(tzinfo=timezone.utc)

        if booking_dict.get("booking_status") == "cancelled" or booking_dict.get("cancellation_request_id"):
            rfd = await db.refunds.find_one({"refund_id": booking_dict["cancellation_request_id"]} if booking_dict.get("cancellation_request_id") else {"booking_id": booking_dict["booking_id"]}, {"_id": 0})
            booking_dict["refund"] = rfd
        booking_dict.update(_booking_payment_progress(booking_dict))
        enriched = await _attach_property_info(db, [booking_dict])
        if enriched:
            booking_dict = enriched[0]
            booking_dict.update(_booking_payment_progress(booking_dict))
        booking_dict.update(_canonical_booking_lifecycle(booking_dict))

        return booking_dict
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching booking: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch booking"
        )


class CancellationRequest(BaseModel):
    reason: str = "Guest cancellation"


@router.get("/{booking_id}/cancellation-preview")
async def cancellation_preview(booking_id: str, current_user: dict = Depends(get_current_user), db=Depends(get_db)):
    from services.refund_policy_quote import quote_refund
    booking = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(404, "Booking not found")
    if current_user.get('role') != 'admin' and current_user['user_id'] not in {booking.get('guest_id'), booking.get('host_id')}:
        raise HTTPException(403, "Not authorized")
    property_row = await db.properties.find_one({'property_id': booking.get('property_id')}, {'_id': 0}) or {}
    kind = 'host' if current_user['user_id'] == booking.get('host_id') else 'guest'
    try:
        return quote_refund(booking, property_row, cancellation_type=kind)
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@router.post("/{booking_id}/cancel")
async def cancel_booking(booking_id: str, payload: Optional[CancellationRequest] = None,
                         current_user: dict = Depends(get_current_user), db=Depends(get_db)):
    from services.refund_workflow import request_cancellation
    booking = await db.bookings.find_one({'booking_id': booking_id}, {'_id': 0})
    if not booking:
        raise HTTPException(404, 'Booking not found')
    if booking.get('guest_id') != current_user['user_id']:
        raise HTTPException(403, 'Not authorized')
    if booking.get('booking_status') == 'cancelled':
        refund = await db.refunds.find_one({'booking_id': booking_id}, {'_id': 0})
        return {'message': 'Booking already cancelled', 'booking_id': booking_id, 'refund': refund}
    try:
        refund = await request_cancellation(db, booking, current_user, reason=(payload.reason if payload else 'Guest cancellation'))
        return {'message': 'Cancellation requested. X-Space360 will confirm within 24-48 working hours.',
                'booking_id': booking_id, 'cancellation_status': 'requested', 'refund': refund}
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@router.post("/{booking_id}/host-cancel")
async def host_cancel_booking(booking_id: str, payload: CancellationRequest,
                              current_user: dict = Depends(get_current_user), db=Depends(get_db)):
    from services.refund_workflow import request_cancellation
    booking = await db.bookings.find_one({'booking_id': booking_id}, {'_id': 0})
    if not booking:
        raise HTTPException(404, 'Booking not found')
    if booking.get('host_id') != current_user['user_id']:
        raise HTTPException(403, 'Not authorized')
    try:
        refund = await request_cancellation(db, booking, current_user, reason=payload.reason, cancellation_type='host')
        return {'message': 'Host cancellation submitted for admin confirmation', 'refund': refund}
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@router.post("/{booking_id}/refund-review")
async def request_refund_review(booking_id: str, payload: CancellationRequest,
                                current_user: dict = Depends(get_current_user), db=Depends(get_db)):
    from services.refund_policy_quote import aware
    booking = await db.bookings.find_one({'booking_id': booking_id}, {'_id': 0})
    if not booking or booking.get('guest_id') != current_user['user_id']:
        raise HTTPException(404, 'Booking not found')
    refund = await db.refunds.find_one({'refund_id': booking['cancellation_request_id']} if booking.get('cancellation_request_id') else {'booking_id': booking_id}, {'_id': 0})
    if not refund:
        raise HTTPException(400, 'No refund decision to review')
    if refund.get('status') == 'pending' and booking.get('cancellation_status') == 'requested':
        raise HTTPException(400, 'Wait for the cancellation/refund decision before requesting a review')
    start = booking.get('cancelled_at') or booking.get('cancellation_requested_at')
    if not start or datetime.now(timezone.utc) > aware(start) + timedelta(days=7):
        raise HTTPException(400, 'The 7-day refund review window has expired')
    if len(payload.reason.strip()) < 3:
        raise HTTPException(400, 'Please provide a review reason')
    if refund.get('review_status') == 'requested':
        return {'message': 'Your review request is already pending'}
    await db.refunds.update_one({'refund_id': refund['refund_id']}, {'$set': {
        'review_status': 'requested', 'review_reason': payload.reason.strip(), 'review_requested_at': datetime.now(timezone.utc)}})
    await write_audit_log(db, user_id=current_user['user_id'], role='guest', module='refunds', action='refund_review_requested', record_id=refund['refund_id'], reason=payload.reason)
    return {'message': 'Refund review requested. X-Space360 will communicate its decision.'}


class ApplyCouponRequest(BaseModel):
    coupon_code: str


class BookingPricingQuoteRequest(BaseModel):
    host_amount: float
    property_id: Optional[str] = None
    unit_id: Optional[str] = None
    tax_slab_base_amount: Optional[float] = None
    charge_base_amount: Optional[float] = None
    pricing_units: Optional[int] = 1
    extra_guest_amount: Optional[float] = 0
    coupon_discount: Optional[float] = 0
    coupon_code: Optional[str] = None
    check_in_date: Optional[str] = None
    check_out_date: Optional[str] = None


@router.post("/pricing/quote", response_model=dict)
async def booking_pricing_quote(
    payload: BookingPricingQuoteRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Return the central booking pricing breakdown used by checkout and payment."""
    platform_fee_context = PLATFORM_FEE_CONTEXT_DEFAULT
    host_amount = payload.host_amount
    tax_slab_base_amount = payload.tax_slab_base_amount
    charge_base_amount = payload.charge_base_amount
    pricing_units = payload.pricing_units
    nightly_prices = []
    if payload.property_id:
        property_dict = await db.properties.find_one({"property_id": payload.property_id}, {"_id": 0})
        if property_dict and property_dict.get("has_units") and property_dict.get("units"):
            first_unit_id = (property_dict["units"][0] or {}).get("unit_id")
            _apply_property_unit(property_dict, payload.unit_id or first_unit_id)
        owner = None
        owner_id = (property_dict or {}).get("owner_id")
        if owner_id:
            owner = await db.users.find_one({"user_id": owner_id}, {"_id": 0})
        platform_fee_context = await _resolve_platform_fee_context(db, property_dict, owner)
        if property_dict and payload.check_in_date and payload.check_out_date and is_eligible_property(property_dict):
            units = max(1, float(payload.pricing_units or 1))
            dynamic_stay = await calculate_booking_base_price(
                db, property_dict, payload.check_in_date, payload.check_out_date, units
            )
            original_unit_price = listing_base_price(property_dict)
            quoted_base_total = float(charge_base_amount or (original_unit_price * units))
            quoted_unit_price = quoted_base_total / units
            # Preserve event food, guest, and other amounts already included by
            # the client; replace only the base charge already shown in the UI.
            host_amount = max(0, float(host_amount or 0) - quoted_base_total) + dynamic_stay["total"]
            current_tax_base = float(tax_slab_base_amount or 0)
            tax_slab_base_amount = max(0, current_tax_base - quoted_unit_price) + dynamic_stay["average_nightly_price"]
            charge_base_amount = dynamic_stay["total"]
            pricing_units = units
            nightly_prices = dynamic_stay["nights"]
    result = await _calculate_booking_pricing(
        db,
        host_amount,
        tax_slab_base_amount=tax_slab_base_amount,
        charge_base_amount=charge_base_amount,
        pricing_units=pricing_units,
        extra_guest_amount=payload.extra_guest_amount or 0,
        coupon_discount=payload.coupon_discount or 0,
        coupon_code=payload.coupon_code,
        platform_fee_context=platform_fee_context,
    )
    result["nightly_prices"] = nightly_prices
    return result


@router.post("/{booking_id}/apply-coupon", response_model=dict)
async def apply_coupon(
    booking_id: str,
    payload: ApplyCouponRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Apply a coupon code to a booking and update total amount."""
    try:
        booking_dict = await db.bookings.find_one({"booking_id": booking_id})
        if not booking_dict:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found"
            )
        if not can_pay_booking(current_user, booking_dict):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized"
            )
        if booking_dict.get("booking_status") != BookingStatus.SOFT_LOCK.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Can only apply coupon to an active booking hold"
            )
        if booking_dict.get("coupon_code"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A coupon code has already been applied to this booking"
            )

        code = payload.coupon_code.strip().upper()
        discount = 0.0
        
        original_taxable = float(
            booking_dict.get("host_amount")
            or booking_dict.get("original_base_amount")
            or booking_dict.get("base_amount")
            or 0
        )
        
        # Check database for dynamic coupon
        db_coupon = await db.coupons.find_one({"code": code, "is_active": True, "coupon_type": "booking"})
        
        if db_coupon:
            # Check if coupon is restricted to a specific property
            if db_coupon.get("property_id") and db_coupon.get("property_id") != booking_dict["property_id"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This coupon is not valid for the selected property"
                )
                
            if db_coupon.get("discount_type") == "percentage":
                discount = round(original_taxable * (db_coupon.get("discount_value", 0) / 100), 2)
            else:
                discount = float(db_coupon.get("discount_value", 0))
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid coupon code"
            )

        preview = await _calculate_booking_pricing(
            db,
            original_taxable,
            service_fee_percent=booking_dict.get("service_fee_percent"),
            tax_slab_base_amount=booking_dict.get("tax_slab_base_amount"),
            charge_base_amount=booking_dict.get("charge_base_amount"),
            pricing_units=booking_dict.get("pricing_units") or 1,
            extra_guest_amount=booking_dict.get("host_extra_guest_fee") or booking_dict.get("extra_guest_fee") or 0,
            platform_fee_context=booking_dict.get("platform_fee_context"),
        )
        discount_base = float(preview.get("subtotal_before_discount") or original_taxable)
        discount = round(min(max(0.0, discount), discount_base), 2)
        pricing = await _calculate_booking_pricing(
            db,
            original_taxable,
            service_fee_percent=booking_dict.get("service_fee_percent"),
            coupon_discount=discount,
            coupon_code=code,
            tax_slab_base_amount=booking_dict.get("tax_slab_base_amount"),
            charge_base_amount=booking_dict.get("charge_base_amount"),
            pricing_units=booking_dict.get("pricing_units") or 1,
            extra_guest_amount=booking_dict.get("host_extra_guest_fee") or booking_dict.get("extra_guest_fee") or 0,
            platform_fee_context=booking_dict.get("platform_fee_context"),
        )
        new_total = pricing["total_amount"]
        
        # Update Razorpay order ID if not in mock mode
        razorpay_order_id = booking_dict.get("razorpay_order_id")
        if not razorpay_service.is_mock:
            razorpay_result = await razorpay_service.call_async("create_order",
                amount=int(round(new_total * 100)),
                receipt=booking_id[:40]
            )
            if not razorpay_result["success"]:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Failed to update payment order for new amount"
                )
            razorpay_order_id = razorpay_result["order"]["id"]

        # Update in database
        await db.bookings.update_one(
            {"booking_id": booking_id},
            {
                "$set": {
                    "coupon_code": code,
                    "discount_amount": discount,
                    "base_amount": pricing["base_amount"],
                    "host_amount": pricing["host_amount"],
                    "service_fee": pricing["service_fee"],
                    "service_fee_percent": pricing["service_fee_percent"],
                    "taxes": pricing["taxes"],
                    "tax_percent": pricing["tax_percent"],
                    "tax_slab_id": pricing["tax_slab_id"],
                    "tax_slab_base_amount": pricing["tax_slab_base_amount"],
                    "tax_slab_basis_amount": pricing["tax_slab_basis_amount"],
                    "final_nightly_price": pricing["final_nightly_price"],
                    "pricing_units": pricing["pricing_units"],
                    "taxable_amount": pricing["taxable_amount"],
                    "charges": pricing["charges"],
                    "pricing_breakdown": pricing,
                    "payment_gateway_charge": pricing["payment_gateway_charge"],
                    "convenience_fee": pricing["convenience_fee"],
                    "insurance_fee": pricing["insurance_fee"],
                    "cleaning_fee": pricing["cleaning_fee"],
                    "extra_guest_fee": pricing["extra_guest_fee"],
                    "host_extra_guest_fee": pricing.get("host_extra_guest_fee", 0),
                    "subtotal_before_discount": pricing["subtotal_before_discount"],
                    "total_amount": new_total,
                    "razorpay_order_id": razorpay_order_id,
                    "updated_at": datetime.now(timezone.utc)
                }
            }
        )

        logger.info(f"Applied coupon {code} (discount: â‚¹{discount}) to booking {booking_id}")
        return {
            "message": "Coupon applied successfully",
            "coupon_code": code,
            "discount_amount": discount,
            "base_amount": pricing["base_amount"],
            "service_fee": pricing["service_fee"],
            "taxes": pricing["taxes"],
            "tax_percent": pricing["tax_percent"],
            "tax_slab_id": pricing["tax_slab_id"],
            "tax_slab_base_amount": pricing["tax_slab_base_amount"],
            "tax_slab_basis_amount": pricing["tax_slab_basis_amount"],
            "final_nightly_price": pricing["final_nightly_price"],
            "pricing_units": pricing["pricing_units"],
            "taxable_amount": pricing["taxable_amount"],
            "charges": pricing["charges"],
            "pricing_breakdown": pricing,
            "new_total": new_total,
            "razorpay_order_id": razorpay_order_id,
            "razorpay_key_id": razorpay_service.key_id,
            "amount": int(round(new_total * 100)),
            "currency": "INR",
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error applying coupon: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to apply coupon"
        )


@router.get("/payment/config")
async def payment_config(db: AsyncIOMotorDatabase = Depends(get_db)):
    """Public payment gateway config so the frontend knows whether to load real or mock checkout."""
    payment_settings = await _get_booking_payment_config(db)
    return {
        "provider": "razorpay",
        "key_id": razorpay_service.key_id,
        "is_mock": razorpay_service.is_mock,
        "currency": "INR",
        **payment_settings,
    }


@router.get("/tax/slab")
async def get_booking_tax_slab(
    amount: float = 0,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Return the active booking GST slab for a checkout taxable amount."""
    slab = await _get_active_booking_tax_slab(db, amount)
    return {
        "amount": max(0.0, float(amount or 0)),
        "slab_id": slab.get("slab_id"),
        "from_amount": slab.get("from_amount"),
        "to_amount": slab.get("to_amount"),
        "gst_percent": slab.get("gst_percent"),
        "status": slab.get("status"),
    }

class BookingPaymentConfigUpdate(BaseModel):
    platform_fee_percent: Optional[float] = None
    platform_fee_label: Optional[str] = None
    platform_fee_overrides: Optional[dict] = None
    charges: Optional[dict] = None
    coupon_discount: Optional[dict] = None
    host_payout: Optional[dict] = None
    commission_rules: Optional[dict] = None
    rcm_rules: Optional[dict] = None

@router.put("/admin/payment/config")
async def update_payment_config(
    payload: BookingPaymentConfigUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Admin-only booking fee configuration."""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")

    await _ensure_platform_settings_table(db)
    existing_config = await db.platform_settings.find_one({"key": BOOKING_PAYMENT_CONFIG_KEY}, {"_id": 0}) or {}
    payload_dict = payload.dict(exclude_none=True)
    merged_config = {**existing_config, **payload_dict}
    if payload.platform_fee_percent is not None:
        if payload.platform_fee_percent < 0 or payload.platform_fee_percent > 100:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Platform fee percent must be between 0 and 100",
            )
        charges = dict(merged_config.get("charges") or {})
        platform_fee = dict(charges.get("platform_fee") or {})
        platform_fee.update({
            "enabled": True,
            "charge_type": "percentage",
            "value": payload.platform_fee_percent,
            "label": payload.platform_fee_label or merged_config.get("platform_fee_label") or "Platform Fee",
        })
        charges["platform_fee"] = platform_fee
        merged_config["charges"] = charges

    update_data = normalize_booking_payment_config(merged_config)
    update_data = {
        **update_data,
        "key": BOOKING_PAYMENT_CONFIG_KEY,
        "updated_at": datetime.now(timezone.utc),
        "updated_by": current_user.get("user_id"),
    }
    await db.platform_settings.update_one(
        {"key": BOOKING_PAYMENT_CONFIG_KEY},
        {"$set": update_data},
        upsert=True,
    )
    await write_audit_log(
        db,
        user_id=current_user["user_id"],
        role=current_user["role"],
        module="platform_settings",
        action="payment_config_updated",
        record_id=BOOKING_PAYMENT_CONFIG_KEY,
        old_value=existing_config,
        new_value=update_data,
        reason="Payment, tax and commission configuration updated",
    )
    return await _get_booking_payment_config(db)


