import asyncio
import copy
import json
from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from services.discount_campaigns import legacy_campaigns, check_timeline, visible_campaigns, save_campaign
from routes.discount_campaign_routes import CampaignInput, public_campaigns, require_admin
from pydantic import ValidationError

RULE={'rule_id':'old1','property_id':'p1','rule_type':'CUSTOM','rule_name':'Winter','start_date':'2026-12-01','end_date':'2026-12-31','adjustment_type':'DECREASE','adjustment_unit':'PERCENTAGE','adjustment_percentage':20,'is_active':True}


def test_legacy_rows_group_without_data_mutation():
    rows=[copy.deepcopy(RULE),{**RULE,'rule_id':'old2','property_id':'p2'}];before=copy.deepcopy(rows)
    group=legacy_campaigns(rows)
    assert len(group)==1 and group[0]['property_ids']==['p1','p2']
    assert rows==before


def test_overlap_for_all_properties_disabled_groups_and_boundaries():
    a={'campaign_id':'a','start_date':'2026-12-01','end_date':'2026-12-31','enabled':False}
    for start,end in [('2026-12-31','2027-01-02'),('2026-11-01','2026-12-01')]:
        with pytest.raises(HTTPException) as e:check_timeline({'campaign_id':'b','start_date':start,'end_date':end},[a])
        assert e.value.status_code==409
    check_timeline(a,[a]);check_timeline({'campaign_id':'b','start_date':'2027-01-01','end_date':'2027-02-01'},[a])


def test_visibility_upcoming_expiry_and_disabled():
    a={'campaign_id':'a','start_date':'2026-12-01','end_date':'2026-12-31','enabled':True}
    assert visible_campaigns([a],'2026-11-23')==[a]
    assert visible_campaigns([a],'2026-12-31')==[a]
    assert not visible_campaigns([a],'2027-01-01')
    assert not visible_campaigns([{**a,'enabled':False}],'2026-12-15')

@pytest.mark.parametrize('changes',[{'discount_percent':101},{'discount_percent':0},{'end_date':'2026-11-30'},{'property_ids':[]},{'terms':' '},{'name':' '}])
def test_invalid_campaign(changes):
    data=dict(name='Sale',start_date='2026-12-01',end_date='2026-12-31',discount_percent=20,property_ids=['p1'],terms='Terms')
    with pytest.raises(ValidationError):CampaignInput(**(data|changes))


def test_non_admin_cannot_edit():
    with pytest.raises(HTTPException):require_admin({'role':'host'})

class Cursor:
    def __init__(self, rows):self.rows=rows
    async def to_list(self,length=None):return copy.deepcopy(self.rows)
class Props:
    def find(self,q,p=None):
        rows=[{'property_id':'p1','property_type':'villa','status':'live','title':'A','owner_id':'PRIVATE','email':'PRIVATE'},{'property_id':'p2','property_type':'villa','status':'draft','title':'B'}]
        if 'property_id' in q: rows=[p for p in rows if p['property_id'] in q['property_id']['$in']]
        if 'status' in q: rows=[p for p in rows if p['status']==q['status']]
        return Cursor(rows)
class Transaction:
    def __init__(self,c):self.c=c
    async def __aenter__(self):self.before=copy.deepcopy(self.c.state)
    async def __aexit__(self,t,v,tb):
        if t:self.c.state=self.before
class Connection:
    def __init__(self):self.state={'rules':[copy.deepcopy(RULE)],'doc':None,'history':[]};self.fail=False
    def transaction(self):return Transaction(self)
    async def fetchval(self,*a):return json.dumps(self.state['doc']) if self.state['doc'] else None
    async def fetch(self,*a):return [{'data':json.dumps(r)} for r in self.state['rules']]
    async def execute(self,sql,*args):
        if 'advisory' in sql:return
        if sql.startswith('DELETE'):self.state['rules']=[r for r in self.state['rules'] if r['rule_id']!=args[0]]
        elif 'INSERT INTO property_price_rules' in sql:
            if self.fail:raise RuntimeError('injected failure')
            self.state['rules'].append(json.loads(args[0]))
        elif 'platform_settings' in sql:self.state['doc']=json.loads(args[0])
        elif 'price_history' in sql:self.state['history'].append(json.loads(args[0]))
class Acquire:
    def __init__(self,c):self.c=c
    async def __aenter__(self):return self.c
    async def __aexit__(self,*a):pass
class Pool:
    def __init__(self,c):self.c=c
    def acquire(self):return Acquire(self.c)

def fake_db():
    from utils.pg_adapter import PGCollection
    c=Connection();db=SimpleNamespace(platform_settings=PGCollection('platform_settings',Pool(c)),properties=Props())
    return db,c

def test_legacy_edit_adds_members_updates_price_rules_atomically():
    db,c=fake_db();cid=legacy_campaigns(c.state['rules'])[0]['campaign_id']
    payload=dict(name='New name',start_date='2026-12-02',end_date='2026-12-30',discount_percent=25,property_ids=['p1','p2'],enabled=True,terms='Configured terms')
    out=asyncio.run(save_campaign(db,payload,{'user_id':'admin'},cid))
    assert out['campaign_id']==cid and len(c.state['rules'])==2
    assert all(r['adjustment_percentage']==25 and r['campaign_id']==cid for r in c.state['rules'])
    assert len(c.state['history'])==1 and len(c.state['doc']['campaigns'])==1

def test_failure_rolls_back_removed_rules_and_metadata():
    db,c=fake_db();before=copy.deepcopy(c.state);c.fail=True;cid=legacy_campaigns(c.state['rules'])[0]['campaign_id']
    with pytest.raises(RuntimeError):asyncio.run(save_campaign(db,dict(name='Sale',start_date='2026-12-01',end_date='2026-12-31',discount_percent=20,property_ids=['p1'],enabled=True,terms='Terms'),{},cid))
    assert c.state==before

def test_public_campaign_returns_only_live_members_without_private_fields(monkeypatch):
    import routes.discount_campaign_routes as routes
    group=legacy_campaigns([RULE,{**RULE,'rule_id':'old2','property_id':'p2'}])[0];group['end_date']='2099-12-31'
    async def load(db):return [group],[RULE,{**RULE,'rule_id':'old2','property_id':'p2'}]
    monkeypatch.setattr(routes,'load_campaigns',load)
    out=asyncio.run(public_campaigns(SimpleNamespace(properties=Props())))
    assert [p['property_id'] for p in out[0]['properties']]==['p1']
    assert 'owner_id' not in out[0]['properties'][0] and 'email' not in out[0]['properties'][0]
