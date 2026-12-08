"""UAT SQL integration check using temporary tables, always rolled back."""
import asyncio,json,os
from types import SimpleNamespace
import asyncpg
from services.internal_booking_view import list_internal_booking_view
class Pool:
 def __init__(self,c):self.c=c
 def acquire(self):return self
 async def __aenter__(self):return self.c
 async def __aexit__(self,*a):return False
async def main():
 if not os.getenv('POSTGRES_URL'):
  from dotenv import load_dotenv
  load_dotenv('.env')
 c=await asyncpg.connect(os.environ['POSTGRES_URL'])
 tx=c.transaction();await tx.start()
 try:
  await c.execute("SET LOCAL statement_timeout='10s'")
  await c.execute('SET LOCAL search_path TO pg_temp,public')
  await c.execute('CREATE TEMP TABLE bookings (id bigserial PRIMARY KEY,data jsonb) ON COMMIT DROP')
  await c.execute('CREATE TEMP TABLE transactions (id bigserial PRIMARY KEY,data jsonb) ON COMMIT DROP')
  for b in [{'booking_id':'fixture_marked','finance_display_policy':{'group_receipts':True,'suppress_customer_fees':True}},{'booking_id':'fixture_normal'}]:
   await c.execute('INSERT INTO pg_temp.bookings (data) VALUES ($1::jsonb)',json.dumps(b))
  fixtures=[('online','fixture_marked',1062000,'pay_fixture'),('manual1','fixture_marked',138000,None),('manual2','fixture_marked',216000,None),('normal1','fixture_normal',10000,None),('normal2','fixture_normal',20000,None)]
  for i,(tid,bid,amount,payment) in enumerate(fixtures):
   record={'transaction_id':tid,'booking_id':bid,'type':'booking_payment','status':'success','amount':amount,'razorpay_payment_id':payment,'created_at':f'2026-11-30T00:00:0{i}+00:00'}
   await c.execute('INSERT INTO pg_temp.transactions (data) VALUES ($1::jsonb)',json.dumps(record))
  db=SimpleNamespace(pool=Pool(c));rows,count=await list_internal_booking_view(db,{},limit=10,skip=0)
  assert count==3 and len(rows)==3
  marked=[r for r in rows if r.get('internal_collection_summary')]
  assert len(marked)==1 and marked[0]['amount']==1416000 and marked[0]['receipt_count']==3
  normal=[r for r in rows if not r.get('internal_collection_summary')]
  assert sorted(r['amount'] for r in normal)==[10000,20000]
  seen=[]
  for skip in range(3):
   page,total=await list_internal_booking_view(db,{},limit=1,skip=skip)
   assert total==3 and len(page)==1;seen.append(page[0]['transaction_id'])
  assert len(set(seen))==3
  assert await c.fetchval('SELECT count(*) FROM pg_temp.transactions')==5
  print('PASS: one marked booking summary, two normal receipts unchanged, exact collections, no duplicate pages. Temporary fixtures only.')
 finally:
  await tx.rollback();await c.close()
 print('Temporary fixtures rolled back; persistent application records unchanged.')
asyncio.run(main())
