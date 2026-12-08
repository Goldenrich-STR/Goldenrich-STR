"""Execute the complete reporting function against read-only in-memory collections."""
import ast
import asyncio
import copy
from datetime import datetime, timezone
from pathlib import Path

class Cursor:
    def __init__(self, rows): self.rows = copy.deepcopy(rows)
    def sort(self, *args): return self
    def limit(self, *args): return self
    async def to_list(self, length=None): return self.rows

class Collection:
    def __init__(self, rows): self.rows = rows
    def find(self, query, projection=None):
        rows = self.rows
        for key, value in query.items():
            if isinstance(value, dict) and '$in' in value:
                rows = [r for r in rows if r.get(key) in value['$in']]
        return Cursor(rows)

class DB:
    def __init__(self, bookings):
        self.bookings = Collection(bookings)
        self.properties = Collection([{'property_id':'property','platform_fee_context':'rm_mapped','rm_id':'rm'}])
        self.users = Collection([])
        self.payouts = Collection([])
        self.transactions = Collection([])
        self.commissions = Collection([])

async def value(result): return result

def run_report(bookings):
    source = (Path(__file__).resolve().parents[1] / 'routes/admin_core_routes.py').read_text(encoding='utf-8')
    tree = ast.parse(source)
    fn = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'finance_tax_commission')
    fn.decorator_list = []
    fn.args.defaults = [ast.Constant(None), ast.Constant(None)]
    for arg in fn.args.args: arg.annotation = None
    fn.returns = None
    module = ast.fix_missing_locations(ast.Module(body=[fn],type_ignores=[]))
    totals = {'gst_paise':0,'revenue_paise':0,'review_count':0,'unclassified_paise':0,'taxable_paise':0}
    ns = {
        'datetime':datetime,'timezone':timezone,
        'subscription_collection_totals':lambda db:value(totals),
        'paid_booking_totals':lambda db:value(totals),
        'get_booking_payment_config':lambda db:value({'commission_rules':{'employee':{'enabled':True,'value':2}}}),
        'get_active_tds_config':lambda db,**kwargs:value({}),
        '_admin_first_present':lambda *xs:next((x for x in xs if x not in (None,'')),None),
        '_resolve_assignee_user':lambda *args:value({'user_id':'rm','employee_code':'RM1','full_name':'Employee'}),
        'extract_booking_pricing_snapshot':lambda booking:{'extra_charges':{'platform_fee':0}},
        '_configured_platform_fee_rupees':lambda config,context,base:base*0.1,
        'api_response':lambda message,data:data,
    }
    exec(compile(module,'reporting-route','exec'),ns)
    return asyncio.run(ns['finance_tax_commission'](current_user={},db=DB(bookings)))

def booking(bid, policy=None):
    row={'booking_id':bid,'property_id':'property','host_id':'host','booking_status':'confirmed','payment_status':'paid','check_in_date':'2026-01-01','platform_fee_context':'rm_mapped','rm_id':'rm','base_amount':15000,'service_fee':0}
    if policy is not None: row['finance_display_policy']=policy
    return row

def test_complete_reporting_response_excludes_internal_waiver_preserves_ordinary():
    normal=booking('normal')
    internal=booking('internal',{'group_receipts':True,'suppress_customer_fees':True})
    baseline=run_report([normal])
    result=run_report([normal,internal])
    assert result == baseline
    assert len(result['employee_commissions']) == 1
    assert result['employee_commissions'][0]['booking_id']=='normal'
    assert result['employee_commissions'][0]['commission_amount']==30
    assert result['employee_commissions'][0]['platform_fee_amount']==1500

def test_one_flag_does_not_change_existing_reporting():
    row=booking('normal',{'group_receipts':True})
    assert len(run_report([row])['employee_commissions'])==1
