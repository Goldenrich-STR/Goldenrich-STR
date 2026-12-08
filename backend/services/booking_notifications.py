"""Booking-specific notification triggers and the soft-lock reminder scheduler."""
import asyncio
import html
import logging
import os
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorDatabase

from models.notification import NotificationChannel, NotificationType
from services.notification_service import send_multi_channel_notification
from services.email_service import email_service

logger = logging.getLogger(__name__)


async def _booking_message_data(db: AsyncIOMotorDatabase, booking: dict) -> tuple[dict, dict, dict]:
    guest = await db.users.find_one({"user_id": booking.get("guest_id")}, {"_id": 0}) or {}
    host = await db.users.find_one({"user_id": booking.get("host_id")}, {"_id": 0}) or {}
    prop = await db.properties.find_one({"property_id": booking.get("property_id")}, {"_id": 0}) or {}
    data = {
        "booking_id": booking.get("booking_id"),
        "property_id": booking.get("property_id"),
        "property_title": prop.get("title") or "Your property",
        "guest_name": booking.get("customer_name") or guest.get("full_name") or "Guest",
        "host_name": host.get("full_name") or "Host",
        "check_in_date": booking.get("check_in_date") or "",
        "check_out_date": booking.get("check_out_date") or "",
        "number_of_guests": booking.get("number_of_guests") or "",
        "total_amount": booking.get("total_amount") or "",
        "amount": booking.get("notification_amount") or booking.get("remaining_amount") or booking.get("total_amount") or "",
        "reason": booking.get("cancellation_reason") or booking.get("rejection_reason") or "Booking cancelled",
    }
    return guest, host, data


async def notify_booking_cancelled(db: AsyncIOMotorDatabase, booking: dict, reason: str = "Booking cancelled") -> None:
    guest, host, data = await _booking_message_data(db, booking)
    data["reason"] = reason or data["reason"]
    if guest:
        await send_multi_channel_notification(
            db=db,
            user_id=guest["user_id"],
            notification_type=NotificationType.GUEST_BOOKING_CANCELLED,
            title="Booking cancelled",
            message=f"Your booking {booking.get('booking_id')} has been cancelled.",
            channels=[NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.WHATSAPP],
            data=data,
        )
    if host:
        await send_multi_channel_notification(
            db=db,
            user_id=host["user_id"],
            notification_type=NotificationType.HOST_BOOKING_CANCELLED,
            title="Booking cancelled",
            message=f"Booking {booking.get('booking_id')} has been cancelled.",
            channels=[NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.WHATSAPP],
            data=data,
        )


async def notify_guest_payment_failed(db: AsyncIOMotorDatabase, booking: dict, payment_id: str = "") -> None:
    guest, _host, data = await _booking_message_data(db, booking)
    if not guest:
        return
    data["payment_id"] = payment_id
    await send_multi_channel_notification(
        db=db,
        user_id=guest["user_id"],
        notification_type=NotificationType.GUEST_PAYMENT_FAILED,
        title="Payment failed",
        message=f"Payment failed for booking {booking.get('booking_id')}.",
        channels=[NotificationChannel.IN_APP, NotificationChannel.EMAIL, NotificationChannel.WHATSAPP],
        data=data,
    )


def _money_from_paise(value) -> str:
    try:
        return f"Rs. {float(value or 0) / 100:,.2f}"
    except (TypeError, ValueError):
        return "Rs. 0.00"


def _safe(value, fallback: str = "NA") -> str:
    if value is None or value == "":
        value = fallback
    return html.escape(str(value))


def _date(value) -> str:
    if not value:
        return "NA"
    if isinstance(value, datetime):
        return value.strftime("%d-%m-%Y")
    text = str(value)
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).strftime("%d-%m-%Y")
    except ValueError:
        return text[:10]


def _credit_note_html(refund: dict) -> str:
    company = """
      <strong style="font-size:18px;">X-SPACE360</strong><br>
      (Golden Rich Financial &amp; Real Estate Solutions Pvt. Ltd.)<br>
      Office No-804, Royal Avaan Avenue, Opp. Bhosla School Gate,<br>
      Jehan Circle, Gangapur Road Nashik-422013<br>
      GSTIN/UIN: 27AAKCG1285C1ZP<br>
      State Name : Maharashtra, Code : 27<br>
      Contact : 9225586001<br>
      Mail-finance.director@goldenrichproperties.com
    """
    stay = refund.get("stay_nights") or "1"
    rows = [
        ("Check-in", _safe(refund.get("check_in_date"))),
        ("Check-out", _safe(refund.get("check_out_date"))),
        ("Stay", f"{_safe(stay)} Night(s)"),
        ("No of Guest", _safe(refund.get("guest_count"))),
        ("Payment Mode / Status", f"{_safe(refund.get('payment_mode'), 'Online Payment')} / {_safe(refund.get('payment_status'), 'Paid')}"),
    ]
    price_rows = [
        (f"Accommodation / Property Booking - {_safe(refund.get('property_name'))}<br>Stay: {_safe(stay)} Night | Room: {_safe(refund.get('room_type'))}", _money_from_paise(refund.get("gross_amount"))),
        ("Cancellation Charges As per Refund Policy", _money_from_paise(refund.get("cancellation_charges"))),
        ("Taxable Value", _money_from_paise(refund.get("net_taxable_value_credited"))),
        ("CGST", _money_from_paise(refund.get("cgst_refund_amount"))),
        ("SGST", _money_from_paise(refund.get("sgst_refund_amount"))),
        ("Total Price", _money_from_paise(refund.get("refund_amount"))),
    ]
    body_rows = "".join(
        f"<tr><td style='border:1px solid #111;padding:7px;font-weight:bold;'>{label}</td>"
        f"<td style='border:1px solid #111;padding:7px;'>{value}</td></tr>"
        for label, value in rows
    )
    price_body = "".join(
        f"<tr><td style='border:1px solid #111;padding:7px;'>{label}</td>"
        f"<td style='border:1px solid #111;padding:7px;'>{value}</td></tr>"
        for label, value in price_rows
    )
    return f"""
      <div style="margin-top:22px;font-family:Arial,sans-serif;color:#111;">
        <h2 style="text-align:center;margin:0 0 14px;font-size:22px;">CREDIT NOTE</h2>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <tr>
            <td style="border:1px solid #111;padding:7px;vertical-align:top;width:50%;">
              <strong>Guest Name:</strong><br>{_safe(refund.get('customer_name'))}<br>
              Contact No. {_safe(refund.get('customer_phone'))}<br>
              Email: {_safe(refund.get('customer_email'))}<br>
              GSTIN: {_safe(refund.get('customer_gstin'), 'NA')} [Optional]<br>
              Property / Hotel- {_safe(refund.get('property_name'))}<br>
              Booking Status - Booking Confirmed<br>
              Room Type - {_safe(refund.get('room_type'))}
            </td>
            <td style="border:1px solid #111;padding:7px;vertical-align:top;">
              Credit Note No.: {_safe(refund.get('credit_note_no'))}<br>
              Credit Note Date: {_date(refund.get('credit_note_date'))}<br><br>
              Original Invoice No - {_safe(refund.get('original_invoice_no'))}<br>
              Original Invoice Date- {_date(refund.get('original_invoice_date'))}<br><br>
              <strong>Booking Refund</strong><br>
              Booking ID: {_safe(refund.get('booking_id'))}<br>
              Payment Ref.: {_safe(refund.get('payment_ref'))}<br>
              Booked on - {_date(refund.get('booking_date'))}
            </td>
          </tr>
          <tr><td colspan="2" style="border:1px solid #111;padding:9px;font-weight:bold;">DETAILS</td></tr>
          <tr>
            <td style="border:1px solid #111;padding:7px;vertical-align:top;">
              <strong>Property Owner Details:</strong><br>
              {_safe(refund.get('property_owner_name'))}<br>
              Property: {_safe(refund.get('property_name'))}<br>
              {_safe(refund.get('property_address'))}<br>
              Contact No. {_safe(refund.get('property_owner_contact'))}
            </td>
            <td style="border:1px solid #111;padding:7px;vertical-align:top;">{company}</td>
          </tr>
          {body_rows}
          <tr><td colspan="2" style="border:1px solid #111;padding:9px;font-weight:bold;">Price Summary</td></tr>
          <tr><td style="border:1px solid #111;padding:7px;font-weight:bold;">Description</td><td style="border:1px solid #111;padding:7px;font-weight:bold;">Amount (Rs.)</td></tr>
          {price_body}
          <tr><td colspan="2" style="border:1px solid #111;padding:9px;"><strong>Amount Paid by Online Payment:</strong> {_money_from_paise(refund.get('refund_amount'))}</td></tr>
        </table>
      </div>
    """


# ----------------- Email templates -----------------

def _host_booking_html(payload: dict) -> str:
    return f"""
    <!DOCTYPE html><html><body style="font-family:Manrope,Arial,sans-serif;background:#FDFCF8;">
      <div style="max-width:560px;margin:0 auto;background:#fff;padding:24px;border-radius:12px;">
        <div style="background:#788574;color:#fff;padding:18px;border-radius:10px 10px 0 0;text-align:center;">
          <h2 style="margin:0;">New booking received!</h2>
        </div>
        <div style="padding:18px;">
          <p>Hi {payload.get('host_name', 'there')},</p>
          <p><strong>{payload.get('guest_name', 'A guest')}</strong> just booked your property
            <strong>{payload.get('property_title', '')}</strong>.</p>
          <div style="background:#F5F5F0;padding:12px;border-radius:8px;margin:14px 0;">
            <p style="margin:4px 0;"><strong>Booking ID:</strong> {payload.get('booking_id')}</p>
            <p style="margin:4px 0;"><strong>Check-in:</strong> {payload.get('check_in_date')}</p>
            <p style="margin:4px 0;"><strong>Check-out:</strong> {payload.get('check_out_date')}</p>
            <p style="margin:4px 0;"><strong>Guests:</strong> {payload.get('number_of_guests')}</p>
            <p style="margin:4px 0;"><strong>Payout (estimated):</strong> ₹{payload.get('payout_amount', 0):,.0f}</p>
          </div>
          <p>Get the property ready and welcome them warmly. Payment has been received and held with X-Space360.</p>
        </div>
        <div style="text-align:center;color:#8C8C8C;font-size:12px;padding-top:14px;">
          &copy; 2026 X-Space360 STR
        </div>
      </div>
    </body></html>
    """


def _soft_lock_reminder_html(payload: dict) -> str:
    return f"""
    <!DOCTYPE html><html><body style="font-family:Manrope,Arial,sans-serif;background:#FDFCF8;">
      <div style="max-width:560px;margin:0 auto;background:#fff;padding:24px;border-radius:12px;">
        <div style="background:#C05C4F;color:#fff;padding:18px;border-radius:10px 10px 0 0;text-align:center;">
          <h2 style="margin:0;">Your reservation is about to expire</h2>
        </div>
        <div style="padding:18px;">
          <p>Hi {payload.get('guest_name', 'there')},</p>
          <p>Your hold on <strong>{payload.get('property_title', '')}</strong> expires in
            <strong>2 minutes</strong>. Complete your payment now to lock in these dates.</p>
          <div style="background:#FEF3C7;border-left:4px solid #F59E0B;padding:12px;margin:14px 0;border-radius:6px;">
            <strong>Booking ID:</strong> {payload.get('booking_id')}<br/>
            {payload.get('check_in_date')} &rarr; {payload.get('check_out_date')} &middot;
            ₹{payload.get('total_amount', 0):,.0f}
          </div>
          <p style="text-align:center;">
            <a href="{payload.get('continue_url', '#')}"
               style="background:#C05C4F;color:#fff;padding:12px 24px;text-decoration:none;border-radius:8px;display:inline-block;">
              Complete payment
            </a>
          </p>
        </div>
      </div>
    </body></html>
    """


# Patch email_service with the two new templates (in-place; idempotent).
def _send_host_booking_email(to_email: str, payload: dict):
    html = _host_booking_html(payload)
    return email_service.send_email(
        to_email,
        f"New booking · {payload.get('property_title', 'Your property')}",
        html,
    )


def _send_soft_lock_reminder_email(to_email: str, payload: dict):
    html = _soft_lock_reminder_html(payload)
    return email_service.send_email(
        to_email,
        f"Hold expiring soon · {payload.get('property_title', 'X-Space360')}",
        html,
    )


# ----------------- Triggers -----------------

async def notify_host_booking_confirmed(db: AsyncIOMotorDatabase, booking: dict) -> None:
    """Send WhatsApp + Email + In-App to host when a booking is confirmed."""
    try:
        host = await db.users.find_one({"user_id": booking["host_id"]}, {"_id": 0})
        guest = await db.users.find_one({"user_id": booking["guest_id"]}, {"_id": 0})
        prop = await db.properties.find_one({"property_id": booking["property_id"]}, {"_id": 0})
        if not host:
            logger.warning(f"Host not found for booking {booking.get('booking_id')}")
            return

        property_title = (prop or {}).get("title", "your property")
        guest_name = booking.get("customer_name") or (guest or {}).get("full_name", "A guest")
        host_name = host.get("full_name", "there")
        payout = (booking.get("base_amount", 0) or 0) - (booking.get("service_fee", 0) or 0)

        message = (
            f"X-Space360: New booking by {guest_name} for {property_title} "
            f"({booking.get('check_in_date')} → {booking.get('check_out_date')}). "
            f"Booking ID {booking.get('booking_id')}."
        )

        prop_details = prop or {}
        address = prop_details.get("address") or ""
        city = prop_details.get("city") or ""
        state = prop_details.get("state") or ""
        pin_code = prop_details.get("pin_code") or ""
        full_address = f"{address}, {city}, {state} - {pin_code}".strip(", -")
        check_in_time = booking.get("start_time") or prop_details.get("check_in_time") or "12:00 PM"
        check_out_time = booking.get("end_time") or prop_details.get("check_out_time") or "11:00 AM"
        host_phone = host.get("phone") or host.get("mobile") or "N/A"
        check_in_instructions = prop_details.get("check_in_instructions") or "Please contact the host upon arrival."
        payment_id = (
            booking.get("razorpay_payment_id")
            or booking.get("payment_id")
            or booking.get("razorpay_order_id")
            or ""
        )

        frontend_url = os.getenv("PUBLIC_FRONTEND_URL", "https://x-space360.in").rstrip("/")
        guest_booking_url = f"{frontend_url}/guest/bookings?booking_id={booking.get('booking_id')}"
        guest_confirmation_url = f"{frontend_url}/guest/booking-confirmation?booking_id={booking.get('booking_id')}"
        host_booking_url = f"{frontend_url}/host/bookings?booking_id={booking.get('booking_id')}"

        data = {
            "booking_id": booking.get("booking_id"),
            "property_id": booking.get("property_id"),
            "property_title": property_title,
            "property_address": full_address,
            "property_image": next(iter(prop_details.get("images") or []), None),
            "guest_name": guest_name,
            "customer_name": guest_name,
            "host_name": host_name,
            "host_mobile": host_phone,
            "check_in_date": booking.get("check_in_date"),
            "check_out_date": booking.get("check_out_date"),
            "check_in_time": check_in_time,
            "check_out_time": check_out_time,
            "number_of_guests": booking.get("number_of_guests"),
            "guests": booking.get("number_of_guests"),
            "guest_count": booking.get("number_of_guests"),
            "total_amount": booking.get("total_amount"),
            "amount": booking.get("total_amount"),
            "payout_amount": payout,
            "check_in_instructions": check_in_instructions,
            "transaction_id": payment_id,
            "payment_id": payment_id,
            "razorpay_payment_id": booking.get("razorpay_payment_id") or "",
            "razorpay_order_id": booking.get("razorpay_order_id") or "",
            "payment_method": booking.get("payment_method") or "Razorpay",
            "action_url": guest_booking_url,
            "cancellation_policy_url": (
                frontend_url + "/?footer=safety-privacy"
            ),
        }
        host_data = {**data, "action_url": host_booking_url}

        # Use the standard path for every host channel so the configured
        # MSG91 NEW_BOOKING template receives the same booking variables.
        host_notification_result = await send_multi_channel_notification(
            db=db,
            user_id=host["user_id"],
            notification_type=NotificationType.NEW_BOOKING_RECEIVED,
            title="New booking received",
            message=message,
            channels=[
                NotificationChannel.IN_APP,
                NotificationChannel.EMAIL,
                NotificationChannel.WHATSAPP,
                NotificationChannel.SMS,
            ],
            data=host_data,
        )
        logger.info(
            "Host booking notification result: booking_id=%s result=%s",
            booking.get("booking_id"),
            host_notification_result,
        )

        # Send booking confirmation and a separate payment receipt to the guest.
        if guest:
            guest_msg = (
                f"X-Space360: Your booking for {property_title} is confirmed! "
                f"{booking.get('check_in_date')} → {booking.get('check_out_date')}."
            )
            await send_multi_channel_notification(
                db=db,
                user_id=guest["user_id"],
                notification_type=NotificationType.BOOKING_CONFIRMED,
                title="Booking confirmed",
                message=guest_msg,
                channels=[NotificationChannel.IN_APP, NotificationChannel.EMAIL],
                data={
                    **data,
                    "property_title": property_title,
                },
            )
            await send_multi_channel_notification(
                db=db,
                user_id=guest["user_id"],
                notification_type=NotificationType.PAYMENT_CONFIRMED,
                title="Payment confirmed",
                message=f"Payment for booking {booking.get('booking_id')} has been confirmed.",
                channels=[NotificationChannel.EMAIL],
                data={
                    **data,
                    "property_title": property_title,
                    "payment_date": (
                        booking.get("confirmed_at")
                        or booking.get("updated_at")
                        or datetime.now(timezone.utc)
                    ),
                    "action_url": guest_confirmation_url,
                },
            )

            # Send WhatsApp notification to guest with property location and contact details
            prop_details = prop or {}
            address = prop_details.get("address", "")
            city = prop_details.get("city", "")
            state = prop_details.get("state", "")
            pin_code = prop_details.get("pin_code", "")
            google_maps_url = prop_details.get("google_maps_url")

            location_str = f"{address}, {city}, {state} - {pin_code}"
            if google_maps_url:
                location_str += f"\nMaps: {google_maps_url}"

            host_name = host.get("full_name", "Host")
            host_phone = host.get("phone", "N/A")

            guest_whatsapp_msg = (
                f"X-Space360: Your booking for {property_title} is confirmed!\n"
                f"Booking ID: {booking.get('booking_id')}\n"
                f"Check-in: {booking.get('check_in_date')}\n"
                f"Check-out: {booking.get('check_out_date')}\n\n"
                f"Property Location Details:\n"
                f"Address: {location_str}\n\n"
                f"Contact Person (Host) Details:\n"
                f"Name: {host_name}\n"
                f"Contact No: {host_phone}"
            )

            guest_whatsapp_result = await send_multi_channel_notification(
                db=db,
                user_id=guest["user_id"],
                notification_type=NotificationType.BOOKING_CONFIRMED,
                title="Booking Confirmation & Details",
                message=guest_whatsapp_msg,
                channels=[NotificationChannel.WHATSAPP],
                data={
                    **data,
                    "property_title": property_title,
                },
            )
            logger.info(
                "Guest booking WhatsApp result: booking_id=%s result=%s",
                booking.get("booking_id"),
                guest_whatsapp_result,
            )

            # Trigger AI Voice Call Agent Simulation
            try:
                from services.ai_agent_service import AIAgentService
                asyncio.create_task(AIAgentService.trigger_ai_booking_call(db, booking))
                logger.info(f"AI voice call trigger queued for booking {booking.get('booking_id')}")
            except Exception as call_err:
                logger.error(f"Failed to queue AI call: {call_err}")


    except Exception as e:
        logger.error(f"notify_host_booking_confirmed failed: {e}")


async def _soft_lock_reminder_task(db: AsyncIOMotorDatabase, booking_id: str, delay_seconds: int):
    """Scheduled task: after `delay_seconds`, if booking is still soft_lock, ping the guest."""
    try:
        await asyncio.sleep(delay_seconds)

        # Atomic claim: only proceed if reminder hasn't been sent yet
        claim = await db.bookings.find_one_and_update(
            {
                "booking_id": booking_id,
                "booking_status": "soft_lock",
                "soft_lock_expires_at": {"$gt": datetime.now(timezone.utc)},
                "$or": [
                    {"soft_lock_reminder_sent": {"$exists": False}},
                    {"soft_lock_reminder_sent": False},
                ],
            },
            {"$set": {"soft_lock_reminder_sent": True, "soft_lock_reminder_sent_at": datetime.now(timezone.utc)}},
            projection={"_id": 0},
        )
        if not claim:
            return  # already paid, cancelled, expired, or another worker fired it

        booking = claim
        guest = await db.users.find_one({"user_id": booking["guest_id"]}, {"_id": 0})
        prop = await db.properties.find_one({"property_id": booking["property_id"]}, {"_id": 0})
        if not guest:
            return

        property_title = (prop or {}).get("title", "your selected property")
        message = (
            f"X-Space360: Your hold on {property_title} expires in 2 minutes. "
            f"Complete payment now to lock in {booking['check_in_date']} → {booking['check_out_date']}. "
            f"Booking {booking_id}."
        )

        data = {
            "booking_id": booking_id,
            "property_id": booking["property_id"],
            "property_title": property_title,
            "guest_name": guest.get("full_name", "there"),
            "check_in_date": booking["check_in_date"],
            "check_out_date": booking["check_out_date"],
            "total_amount": booking.get("total_amount"),
            "continue_url": f"/guest/booking-confirmation?booking_id={booking_id}",
        }

        await send_multi_channel_notification(
            db=db,
            user_id=guest["user_id"],
            notification_type=NotificationType.BOOKING_PENDING_PAYMENT,
            title="Your reservation is expiring",
            message=message,
            channels=[
                NotificationChannel.IN_APP,
                NotificationChannel.WHATSAPP,
                NotificationChannel.SMS,
            ],
            data=data,
        )

        if guest.get("email"):
            _send_soft_lock_reminder_email(guest["email"], data)

        logger.info(f"Soft-lock reminder sent for booking {booking_id}")

    except asyncio.CancelledError:
        logger.info(f"Soft-lock reminder cancelled for booking {booking_id}")
    except Exception as e:
        logger.error(f"_soft_lock_reminder_task failed for {booking_id}: {e}")


def schedule_soft_lock_reminder(db: AsyncIOMotorDatabase, booking_id: str, expires_at: datetime) -> None:
    """Fire-and-forget: schedule a guest reminder 2 minutes before soft-lock expiry."""
    try:
        # Normalize to timezone-aware UTC for safe arithmetic. Older naive rows
        # from MongoDB are treated as UTC (BSON convention).
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        delay = (expires_at - datetime.now(timezone.utc)).total_seconds() - 120
        if delay <= 0:
            logger.info(f"Soft-lock reminder skipped (expiry too close) for {booking_id}")
            return
        asyncio.create_task(_soft_lock_reminder_task(db, booking_id, int(delay)))
        logger.info(f"Soft-lock reminder scheduled for {booking_id} in {int(delay)}s")
    except Exception as e:
        logger.error(f"Failed to schedule soft-lock reminder: {e}")


async def notify_guest_refund_processed(db: AsyncIOMotorDatabase, refund_dict: dict) -> None:
    """Send In-App + Email notification to guest when a refund is processed successfully."""
    try:
        guest = await db.users.find_one({"user_id": refund_dict["guest_id"]}, {"_id": 0})
        booking = await db.bookings.find_one({"booking_id": refund_dict["booking_id"]}, {"_id": 0})
        if not guest:
            logger.warning(f"Guest not found for refund notification: {refund_dict.get('refund_id')}")
            return

        refund_amt_inr = refund_dict.get("refund_amount", 0) / 100
        message = (
            f"X-Space360: Your refund of ₹{refund_amt_inr:,.2f} has been processed to your original payment source. Bank credit may take 8-10 business days. "
            f"Booking ID: {refund_dict['booking_id']}."
        )

        property_title = ""
        payment_method = "Razorpay"
        if booking:
            prop = await db.properties.find_one({"property_id": booking["property_id"]}, {"_id": 0})
            if prop:
                property_title = prop.get("title", "")
            payment_method = booking.get("payment_method") or booking.get("payment_status") or "Razorpay"
            if isinstance(payment_method, str) and payment_method.lower() == "paid":
                payment_method = "Razorpay"
        
        refund_amount_val = refund_dict.get("refund_amount", 0)
        refund_amt_inr = refund_amount_val / 100 if refund_amount_val else 0
        refund_date_val = refund_dict.get("created_at") or datetime.now(timezone.utc)
        refund_ref = refund_dict.get("razorpay_refund_id") or refund_dict.get("refund_id") or "N/A"

        channels = [NotificationChannel.IN_APP, NotificationChannel.WHATSAPP]
        if os.getenv("REFUND_EMAIL_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}:
            channels.append(NotificationChannel.EMAIL)

        await send_multi_channel_notification(
            db=db,
            user_id=refund_dict["guest_id"],
            notification_type=NotificationType.REFUND_RECEIVED,
            title="Refund Processed",
            message=message,
            channels=channels,
            data={
                "guest_name": guest.get("full_name") or "Guest",
                "booking_id": refund_dict["booking_id"],
                "refund_id": refund_dict.get("refund_id"),
                "refund_amount": refund_amt_inr,
                "property_name": property_title,
                "property_title": property_title,
                "refund_date": refund_date_val,
                "payment_method": payment_method,
                "refund_reference_number": refund_ref,
                "credit_note_no": refund_dict.get("credit_note_no"),
                "credit_note_date": refund_dict.get("credit_note_date"),
                "original_invoice_no": refund_dict.get("original_invoice_no"),
                "original_invoice_date": refund_dict.get("original_invoice_date"),
                "credit_note_html": _credit_note_html(refund_dict),
            },
        )
        logger.info(f"Refund notification triggered for booking {refund_dict['booking_id']}")
    except Exception as e:
        logger.error(f"notify_guest_refund_processed failed: {e}")

