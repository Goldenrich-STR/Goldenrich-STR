import json
import pytest
from services.internal_booking_view import list_internal_booking_view
class C:
 def __init__(self):self.queries=[]
 async def __aenter__(self):return self
 async def __aexit__(self,*a):pass
 async def fetchval(self,q,*a):self.queries.append((q,a));return 2
 async def fetch(self,q,*a):
  self.queries.append((q,a))
  return [dict(primary_receipt=json.dumps({'transaction_id':'online','amount':1062000,'razorpay_payment_id':'pay_original'}),group_key='internal:marked',receipt_total=1416000,receipts=json.dumps([{'amount_paise':1062000},{'amount_paise':138000},{'amount_paise':216000}])),dict(primary_receipt=json.dumps({'transaction_id':'ordinary','amount':12345}),group_key='receipt:2',receipt_total=12345,receipts='[]')]
class Pool:
 def __init__(self,c):self.c=c
 def acquire(self):return self.c
class DB:
 def __init__(self):self.c=C();self.pool=Pool(self.c)
@pytest.mark.asyncio
async def test_marked_summary_preserves_receipts_and_unmarked_row():
 db=DB();items,count=await list_internal_booking_view(db,{},limit=10,skip=0)
 assert count==2
 assert items[0]['amount']==1416000 and items[0]['original_receipt_amount_paise']==1062000
 assert items[0]['razorpay_payment_id']=='pay_original' and items[0]['receipt_count']==3
 assert items[1]=={'transaction_id':'ordinary','amount':12345}
 sql,args=db.c.queries[-1]
 assert 'finance_display_policy,group_receipts' in sql and "data->>'status'='success'" in sql
 assert sql.index('GROUP BY group_key')<sql.index('LIMIT $')
 assert not any(word in sql.upper() for word in ['UPDATE ','DELETE ','INSERT '])
@pytest.mark.asyncio
async def test_filters_are_parameters():
 db=DB();value="test' OR 1=1 --"
 await list_internal_booking_view(db,{'booking_id':value},limit=5,skip=10)
 q,args=db.c.queries[-1]
 assert value not in q and value in args and args[-2:]==(5,10)
