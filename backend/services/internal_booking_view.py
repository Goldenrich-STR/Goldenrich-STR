"""Opt-in internal booking display. No receipt records or calculations are changed."""
import json
from utils.pg_adapter import PGCursor

def decode(v):
    return json.loads(v) if isinstance(v,str) else v

async def list_internal_booking_view(db, query, *, limit, skip):
    where, args = PGCursor('transactions',query,None,db.pool)._build_where(query)
    # A booking must explicitly opt in. Never group ordinary bookings, failed
    # payments, refunds or subscriptions. Group before pagination.
    cte=f"""WITH matching AS (
      SELECT data,id FROM transactions {where}
    ), keyed AS (
      SELECT data, CASE WHEN data->>'type'='booking_payment'
        AND data->>'status'='success' AND EXISTS (
          SELECT 1 FROM bookings b WHERE b.data->>'booking_id'=matching.data->>'booking_id'
          AND b.data#>>'{{finance_display_policy,group_receipts}}'='true'
        ) THEN 'internal:' || (data->>'booking_id')
        ELSE 'receipt:' || id::text END AS group_key
      FROM matching
    ), summaries AS (
      SELECT group_key,
        (array_agg(data ORDER BY (nullif(data->>'razorpay_payment_id','') IS NOT NULL) DESC,
            data->>'created_at',data->>'transaction_id'))[1] AS primary_receipt,
        sum(coalesce((data->>'amount')::bigint,0)) AS receipt_total,
        jsonb_agg(jsonb_build_object('transaction_id',data->>'transaction_id',
          'amount_paise',(data->>'amount')::bigint,'razorpay_payment_id',data->>'razorpay_payment_id',
          'payment_method',data->>'payment_method') ORDER BY data->>'created_at',data->>'transaction_id') AS receipts,
        max(data->>'created_at') AS latest
      FROM keyed GROUP BY group_key
    )"""
    n=len(args)
    async with db.pool.acquire() as c:
        total=await c.fetchval(cte+' SELECT count(*) FROM summaries',*args)
        rows=await c.fetch(cte+f' SELECT * FROM summaries ORDER BY latest DESC,group_key LIMIT ${n+1} OFFSET ${n+2}',*args,limit,skip)
    result=[]
    for row in rows:
        item=dict(decode(row['primary_receipt']))
        if row['group_key'].startswith('internal:'):
            item.update({'original_receipt_amount_paise':item.get('amount',0),
                'amount':int(row['receipt_total']),'collection_total_paise':int(row['receipt_total']),
                'receipt_components':decode(row['receipts']),'internal_collection_summary':True})
            item['receipt_count']=len(item['receipt_components'])
        result.append(item)
    return result,int(total or 0)
