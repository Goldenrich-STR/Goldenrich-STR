"""Admin-assisted bookings retain the customer's identity and normal payment checks."""
import json
import re
import secrets
from datetime import datetime, timezone
from uuid import uuid4
import phonenumbers
from fastapi import HTTPException
from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Literal
from models.booking import BookingCreate
from models.user import User, UserRole
from utils.auth import hash_password

class AssistedGuest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=8, max_length=30)

    @field_validator('full_name')
    @classmethod
    def valid_name(cls, value):
        value = value.strip()
        if len(value) < 2 or any(ord(c) < 32 for c in value):
            raise ValueError('Enter a valid customer name')
        return value

    @field_validator('phone')
    @classmethod
    def valid_phone(cls, value):
        try:
            parsed = phonenumbers.parse(value.strip(), 'IN')
            if not phonenumbers.is_valid_number(parsed): raise ValueError()
            return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
        except (ValueError, phonenumbers.NumberParseException):
            raise ValueError('Enter a valid mobile number with country code')

class AssistedBookingCreate(BookingCreate):
    customer: AssistedGuest
    number_of_guests: int = Field(ge=1)
    payment_type: Literal['full', 'advance'] = 'full'


def can_pay_booking(user, booking):
    uid = user.get('user_id')
    return bool(uid and (booking.get('guest_id') == uid or (
        user.get('role') == 'admin' and booking.get('created_by_admin_id') == uid
        and booking.get('booking_source') == 'admin_assisted'
    )))


def choose_customer(records, details):
    if not records: return None
    unique = {r.get('user_id'): r for r in records}
    if len(unique) != 1:
        raise HTTPException(409, 'Email and mobile match different or duplicate accounts. Correct the customer details before booking.')
    user = next(iter(unique.values()))
    try: phone = AssistedGuest.valid_phone(user.get('phone', ''))
    except ValueError: phone = ''
    if str(user.get('email', '')).strip().lower() != str(details.email).lower() or phone != details.phone:
        raise HTTPException(409, 'An account already uses this email or mobile. Enter both details from the same customer account; existing accounts are not overwritten.')
    if user.get('role') != 'guest' or not user.get('is_active', True) or user.get('is_deleted') or user.get('deleted_at'):
        raise HTTPException(409, 'This customer account is not an active guest account.')
    return user


def new_customer(details, actor):
    now = datetime.now(timezone.utc)
    user = User(user_id='user_'+uuid4().hex[:18], full_name=details.full_name,
                email=str(details.email).lower(), phone=details.phone,
                password_hash=hash_password(secrets.token_urlsafe(48)), role=UserRole.GUEST)
    data = user.model_dump(mode='json')
    data.update(created_by_admin_id=actor['user_id'], registration_source='admin_assisted_booking', updated_at=now.isoformat())
    # No generated password is disclosed and no verification/terms flags are bypassed.
    return data


async def resolve_customer(db, details, actor):
    if actor.get('role') != 'admin': raise HTTPException(403, 'Only admins can book for a customer')
    digits = re.sub(r'\D', '', details.phone)
    variants = [digits]
    if details.phone.startswith('+91'): variants.extend([digits[2:], '0'+digits[2:]])
    from utils.pg_adapter import PGCollection
    if isinstance(db.users, PGCollection):
        async with db.users.pool.acquire() as c:
            async with c.transaction():
                for key in sorted(['assisted-email:'+str(details.email).lower(), 'assisted-phone:'+digits]):
                    await c.execute('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', key)
                rows = await c.fetch("SELECT data FROM users WHERE lower(btrim(data->>'email'))=$1 OR regexp_replace(coalesce(data->>'phone',''), '[^0-9]', '', 'g') = ANY($2::text[])", str(details.email).lower(), variants)
                records = [json.loads(r['data']) if isinstance(r['data'], str) else r['data'] for r in rows]
                existing = choose_customer(records, details)
                if existing: return existing
                created = new_customer(details, actor)
                await c.execute('INSERT INTO users (data) VALUES ($1)', json.dumps(created))
                return created
    # Mongo/test adapter fallback; PostgreSQL is the deployed UAT adapter.
    phone_pattern = '^(?:'+'|'.join(r'\D*'.join(v) for v in variants)+')$'
    records = await db.users.find({'$or': [
        {'email': {'$regex': '^'+re.escape(str(details.email))+'$', '$options':'i'}},
        {'phone': {'$regex': r'^\D*'+phone_pattern[1:-1]+r'\D*$'}},
    ]}, {'_id':0}).to_list(length=None)
    existing = choose_customer(records, details)
    if existing: return existing
    created = new_customer(details, actor)
    await db.users.insert_one(created)
    return created
