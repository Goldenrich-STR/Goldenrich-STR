import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock
import pytest
from fastapi import HTTPException
from models.coupon import CouponCreate
import routes.coupon_routes as routes
from services.razorpay_service import _TimeoutSession, order_http_timeout_var
import requests

ADMIN={'role':'admin','user_id':'a1'}
def data(**kw):
    return CouponCreate(**(dict(code='SAVE', discount_type='fixed', discount_value=50, coupon_type='booking')|kw))

def test_edit_keeps_identity_and_does_not_touch_bookings():
    coupons=SimpleNamespace(find_one=AsyncMock(side_effect=[{'coupon_id':'c1'},None]),update_one=AsyncMock(return_value=SimpleNamespace(matched_count=1)))
    asyncio.run(routes.update_coupon('c1',data(),ADMIN,SimpleNamespace(coupons=coupons)))
    query,update=coupons.update_one.call_args.args
    assert query['coupon_id']=='c1'
    assert 'coupon_id' not in update['$set']
    assert 'is_active' not in update['$set']
    assert update['$set']['discount_value']==50

@pytest.mark.parametrize('value',[101, float('inf'), -1, 0])
def test_invalid_percentage_rejected(value):
    with pytest.raises(HTTPException): routes._validate_coupon(data(discount_type='percentage',discount_value=value))

def test_delete_archives_instead_of_removing_history():
    coupons=SimpleNamespace(update_one=AsyncMock(return_value=SimpleNamespace(matched_count=1)))
    asyncio.run(routes.delete_coupon('c1',ADMIN,SimpleNamespace(coupons=coupons)))
    values=coupons.update_one.call_args.args[1]['$set']
    assert values['is_archived'] is True and values['is_active'] is False

def test_non_admin_cannot_edit():
    with pytest.raises(HTTPException) as error:
        asyncio.run(routes.update_coupon('c1',data(),{'role':'guest'},None))
    assert error.value.status_code==403

def test_order_timeout_overrides_sdk_default(monkeypatch):
    captured={}
    def request(self,method,url,**kw): captured.update(kw)
    monkeypatch.setattr(requests.Session,'request',request)
    token=order_http_timeout_var.set((3.05,20))
    try: _TimeoutSession(3.05,10).request('POST','https://example.invalid',timeout=10)
    finally: order_http_timeout_var.reset(token)
    assert captured['timeout']==(3.05,20)
