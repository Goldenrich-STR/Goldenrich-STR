import asyncio
import copy
from types import SimpleNamespace
from unittest.mock import AsyncMock
import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from services.admin_assisted_booking import AssistedGuest, AssistedBookingCreate, can_pay_booking, choose_customer, resolve_customer
import services.admin_assisted_booking as identity
import routes.booking_routes as routes

ADMIN={'user_id':'admin1','role':'admin','full_name':'Operator'}
GUEST={'user_id':'guest1','role':'guest','full_name':'Existing Name','email':'customer@example.com','phone':'9876543210','is_active':True}
CONTACT=dict(full_name='Customer Name',email='customer@example.com',phone='+91 98765 43210')

@pytest.mark.parametrize('field,value',[('email','bad'),('phone','123'),('full_name',' '),('full_name','A\nB')])
def test_invalid_contact(field,value):
    with pytest.raises(ValidationError):AssistedGuest(**(CONTACT|{field:value}))

def test_normalizes_phone_and_reuses_existing_without_overwriting():
    details=AssistedGuest(**CONTACT);before=copy.deepcopy(GUEST)
    assert details.phone=='+919876543210'
    assert choose_customer([GUEST],details)==GUEST
    assert GUEST==before

@pytest.mark.parametrize('rows',[[GUEST|{'phone':'9123456789'}],[GUEST|{'email':'other@example.com'}],[GUEST,GUEST|{'user_id':'other'}],[GUEST|{'is_active':False}],[GUEST|{'role':'host'}],[GUEST|{'is_deleted':True}]])
def test_conflicts_fail_closed(rows):
    with pytest.raises(HTTPException) as e:choose_customer(rows,AssistedGuest(**CONTACT))
    assert e.value.status_code==409

@pytest.mark.parametrize('user,expected',[(ADMIN,True),(GUEST,True),({'user_id':'other','role':'admin'},False),({'user_id':'admin1','role':'host'},False),({'user_id':'other','role':'guest'},False)])
def test_payment_access_limited_to_customer_or_creating_admin(user,expected):
    booking={'guest_id':'guest1','booking_source':'admin_assisted','created_by_admin_id':'admin1'}
    assert can_pay_booking(user,booking)==expected
    assert not can_pay_booking(ADMIN,{'guest_id':'guest1'})

class Cursor:
    def __init__(self,rows):self.rows=rows
    async def to_list(self,length=None):return copy.deepcopy(self.rows)
class Collection:
    def __init__(self,rows=None):self.rows=rows or []
    async def find_one(self,q,projection=None,**kw):
        for r in self.rows:
            if all(r.get(k)==v for k,v in q.items() if not isinstance(v,dict)):
                return copy.deepcopy(r)
        return None
    def find(self,q,projection=None):return Cursor(self.rows)
    async def insert_one(self,row):self.rows.append(copy.deepcopy(row))
    async def update_one(self,q,update,**kw):
        for row in self.rows:
            if all(row.get(k)==v for k,v in q.items()):row.update(update.get('$set',{}))
        return SimpleNamespace(modified_count=1)
    async def delete_one(self,q):self.rows=[r for r in self.rows if not all(r.get(k)==v for k,v in q.items())]

def database(users=None):
    return SimpleNamespace(users=Collection(users),properties=Collection([{'property_id':'p1','owner_id':'host1','title':'A villa','status':'live','property_type':'villa','category':'residential','price_per_night':1000,'max_guests':4}]),bookings=Collection(),blocked_dates=Collection(),audit_logs=Collection(),payment_attempts=Collection(),property_price_rules=Collection())

def test_new_guest_has_no_admin_privileges_or_fake_verifications(monkeypatch):
    monkeypatch.setattr(identity,'hash_password',lambda secret:'hashed:'+str(len(secret)))
    db=database();out=asyncio.run(resolve_customer(db,AssistedGuest(**CONTACT),ADMIN))
    assert out['role']=='guest' and out['created_by_admin_id']=='admin1'
    assert out['password_hash'].startswith('hashed:')
    assert not out['is_email_verified'] and not out['is_phone_verified'] and not out['terms_accepted']
    assert out['phone']=='+919876543210' and 'password' not in out


def test_assisted_route_denies_non_admin_before_any_write():
    payload=AssistedBookingCreate(property_id='p1',check_in_date='2030-01-01',check_out_date='2030-01-02',number_of_guests=1,customer=CONTACT)
    with pytest.raises(HTTPException) as e:asyncio.run(routes.create_assisted_booking(payload,GUEST,None))
    assert e.value.status_code==403


def test_assisted_creation_uses_normal_soft_lock_order_and_customer(monkeypatch):
    db=database([GUEST]);payload=AssistedBookingCreate(property_id='p1',check_in_date='2030-01-01',check_out_date='2030-01-02',number_of_guests=1,customer=CONTACT)
    prices=dict(base_amount=1000,service_fee=100,service_fee_percent=10,taxes=198,tax_percent=18,total_amount=1298,tax_slab_id='tax',taxable_amount=1100,tax_slab_base_amount=1000,tax_slab_basis_amount=1000,final_nightly_price=1000,pricing_units=1,host_amount=1000,charge_base_amount=1000,charges=[],payment_gateway_charge=0,convenience_fee=0,insurance_fee=0,cleaning_fee=0,extra_guest_fee=0,subtotal_before_discount=1100)
    pricing=AsyncMock(return_value=prices);monkeypatch.setattr(routes,'_calculate_booking_pricing',pricing)
    monkeypatch.setattr(routes,'_resolve_platform_fee_context',AsyncMock(return_value='default'))
    monkeypatch.setattr(routes,'schedule_soft_lock_reminder',lambda *args:None)
    gateway=AsyncMock(return_value={'success':True,'order':{'id':'order_test'}});monkeypatch.setattr(routes.razorpay_service,'call_async',gateway)
    out=asyncio.run(routes.create_assisted_booking(payload,ADMIN,db))
    booking=db.bookings.rows[0]
    assert booking['guest_id']=='guest1' and booking['created_by_admin_id']=='admin1'
    assert booking['booking_source']=='admin_assisted' and booking['guest_contact']['phone']=='+919876543210'
    assert booking['total_amount']==1298 and booking['booking_status']=='soft_lock' and booking['payment_status']=='pending'
    assert out['amount']==129800 and gateway.call_args.kwargs['amount']==129800
    assert len(db.users.rows)==1 and db.users.rows[0]==GUEST
    assert db.audit_logs.rows[0]['user_id']=='admin1'
    pricing.assert_awaited_once()
    # A different administrator cannot resume this customer's held booking.
    db.bookings.find_one = AsyncMock(return_value=copy.deepcopy(booking))
    with pytest.raises(HTTPException) as e:asyncio.run(routes._create_booking_for_guest(payload,GUEST,db,admin_actor={'user_id':'other','role':'admin'},guest_contact=CONTACT))
    assert e.value.status_code==409


def test_normal_guest_route_still_rejects_admin():
    from models.booking import BookingCreate
    payload=BookingCreate(property_id='p1',check_in_date='2030-01-01',check_out_date='2030-01-02',number_of_guests=1)
    with pytest.raises(HTTPException) as e:asyncio.run(routes.create_booking(payload,ADMIN,None))
    assert e.value.status_code==403


def test_confirmation_notifications_target_customer_not_admin(monkeypatch):
    import services.booking_notifications as notices
    import services.ai_agent_service as ai
    db=database([GUEST,{'user_id':'host1','full_name':'Host','phone':'9123456789'}])
    calls=[]
    async def send(**kwargs):calls.append(kwargs);return {'success':True}
    monkeypatch.setattr(notices,'send_multi_channel_notification',send)
    monkeypatch.setattr(ai.AIAgentService,'trigger_ai_booking_call',AsyncMock())
    asyncio.run(notices.notify_host_booking_confirmed(db,{'booking_id':'BK1','property_id':'p1','guest_id':'guest1','host_id':'host1','created_by_admin_id':'admin1','customer_name':'Customer Name','total_amount':1298,'base_amount':1000,'service_fee':100,'check_in_date':'2030-01-01','check_out_date':'2030-01-02'}))
    assert calls and all(c['user_id']!='admin1' for c in calls)
    guest_calls=[c for c in calls if c['user_id']=='guest1']
    assert any('email' in [str(x.value) for x in c['channels']] for c in guest_calls)
    assert any('whatsapp' in [str(x.value) for x in c['channels']] for c in guest_calls)
    assert all(c['data']['guest_name']=='Customer Name' for c in guest_calls)


def test_admin_still_requires_valid_payment_signature(monkeypatch):
    from datetime import datetime, timedelta, timezone
    db=database();booking={'booking_id':'BK1','guest_id':'guest1','host_id':'host1','property_id':'p1','booking_status':'soft_lock','payment_status':'pending','booking_source':'admin_assisted','created_by_admin_id':'admin1','total_amount':1298,'razorpay_order_id':'order1','soft_lock_expires_at':datetime.now(timezone.utc)+timedelta(minutes=5)}
    db.bookings.find_one=AsyncMock(side_effect=[copy.deepcopy(booking),None])
    monkeypatch.setattr(routes.razorpay_service,'verify_payment_signature',lambda *a,**kw:False)
    gateway=AsyncMock();monkeypatch.setattr(routes.razorpay_service,'call_async',gateway)
    with pytest.raises(HTTPException) as e:
        asyncio.run(routes.confirm_payment(routes.ConfirmPaymentRequest(booking_id='BK1',razorpay_order_id='order1',razorpay_payment_id='pay1',razorpay_signature='invalid'),SimpleNamespace(headers={}),ADMIN,db))
    assert e.value.status_code==400 and e.value.detail=='Invalid payment signature'
    assert booking['payment_status']=='pending'
    gateway.assert_not_awaited()
