from pathlib import Path
import requests
import pytest
from services.razorpay_service import _TimeoutSession, order_http_timeout_var

def test_order_requests_use_separate_sessions_and_preserve_security(monkeypatch):
    seen=[]
    original=requests.Session
    class Session:
        def __init__(self): self.headers={};self.closed=False;seen.append(self)
        def __enter__(self):return self
        def __exit__(self,*args):self.closed=True
        def request(self,method,url,**kw):self.kw=kw;self.method=method;return {'ok':True}
    monkeypatch.setattr(requests,'Session',Session)
    transport=_TimeoutSession(3.05,10)
    token=order_http_timeout_var.set((3.05,12))
    try:
        for _ in range(2):transport.request('POST','https://api.razorpay.com/v1/orders',auth=('key','secret'),verify='/sdk/ca.pem',json={'amount':100},headers={'X-Test':'yes'})
    finally:order_http_timeout_var.reset(token)
    assert len(seen)==2 and seen[0] is not seen[1]
    for s in seen:
        assert s.closed and s.headers['Connection']=='close'
        assert s.kw['verify']=='/sdk/ca.pem' and s.kw['auth']==('key','secret')
        assert s.kw['timeout']==(3.05,12) and s.kw['json']=={'amount':100}

def test_other_sdk_requests_keep_existing_transport(monkeypatch):
    called=[]
    monkeypatch.setattr(requests.Session,'request',lambda self,*a,**kw:called.append(kw))
    _TimeoutSession(3.05,10).request('GET','https://api.razorpay.com/v1/payments/p1')
    assert called==[{'timeout':(3.05,10)}]
