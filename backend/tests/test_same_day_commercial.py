import asyncio
from unittest.mock import AsyncMock
import pytest
from fastapi import HTTPException
from models.booking import BookingCreate
from test_admin_assisted_booking import database,GUEST
import routes.booking_routes as routes
import services.booking_calculation_service as calc
from services.price_engine_service import calculate_booking_base_price

@pytest.mark.parametrize('category,end,units',[('commercial','2030-01-01',1),('commercial','2030-01-03',2),('event_venue','2030-01-01',1),('event_venue','2030-01-03',3),('residential','2030-01-03',2)])
def test_quote_and_create_agree_on_units(monkeypatch,category,end,units):
 db=database([GUEST]);db.properties.rows[0].update(category=category,pricing_cycle='day',property_type='conference_room' if category=='commercial' else 'banquet_hall' if category=='event_venue' else 'villa')
 monkeypatch.setattr(routes,'_resolve_platform_fee_context',AsyncMock(return_value='rm_mapped'))
 monkeypatch.setattr(routes,'schedule_soft_lock_reminder',lambda *a:None)
 monkeypatch.setattr(calc,'get_booking_payment_config',AsyncMock(return_value=calc.normalize_booking_payment_config({})))
 monkeypatch.setattr(calc,'get_active_booking_tax_slab',AsyncMock(return_value={'slab_id':'test18','gst_percent':18}))
 monkeypatch.setattr(routes.razorpay_service,'call_async',AsyncMock(return_value={'success':True,'order':{'id':'order_test'}}))
 payload=BookingCreate(property_id='p1',check_in_date='2030-01-01',check_out_date=end,number_of_guests=1)
 quote=asyncio.run(routes._build_booking_quote(db,routes.BookingQuoteRequest(**payload.model_dump(mode='json')),GUEST))
 result=asyncio.run(routes.create_booking(payload,GUEST,db))
 saved=db.bookings.rows[0]
 assert saved['pricing_units']==units
 assert saved['total_amount']==quote['total_amount']
 assert result['amount']==round(saved['total_amount']*100)

@pytest.mark.parametrize('category',['residential'])
def test_overnight_still_rejects_same_date(category):
 db=database();payload=BookingCreate(property_id='p1',check_in_date='2030-01-01',check_out_date='2030-01-01',number_of_guests=1)
 with pytest.raises(HTTPException):asyncio.run(routes._build_booking_quote(db,routes.BookingQuoteRequest(**payload.model_dump(mode='json')),GUEST))
 assert not db.bookings.rows

def test_same_day_commercial_checks_calendar_block():
 query=routes._blocked_date_query('p1','2030-01-01','2030-01-01','commercial','day')
 assert query['start_date']=={'$lte':'2030-01-01'}
 assert routes._blocked_date_query('p1','2030-01-01','2030-01-03','commercial','day')['start_date']=={'$lt':'2030-01-03'}
