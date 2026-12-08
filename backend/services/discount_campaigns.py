"""Grouped scheduled discounts. Base prices and bookings are never rewritten."""
import hashlib
import json
from datetime import datetime, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from services.price_engine_service import overlapping_date_rules, is_eligible_property

KEY = 'scheduled_discount_campaigns'


def legacy_campaigns(rules):
    groups = {}
    for r in rules:
        if r.get('campaign_id') or r.get('rule_type') != 'CUSTOM' or r.get('adjustment_type') != 'DECREASE' or r.get('adjustment_unit', 'PERCENTAGE') != 'PERCENTAGE':
            continue
        identity = [r.get(k) for k in ['rule_name', 'start_date', 'end_date', 'adjustment_percentage']]
        cid = 'legacy_' + hashlib.sha256(json.dumps(identity).encode()).hexdigest()[:20]
        item = groups.setdefault(cid, dict(campaign_id=cid, name=r.get('rule_name'), start_date=r.get('start_date'), end_date=r.get('end_date'), discount_percent=r.get('adjustment_percentage'), property_ids=[], rule_ids=[], enabled=False, terms='Discount applies to the property rate for the displayed stay/event dates. Additional charges and taxes follow the checkout breakdown. Availability and the cancellation policy apply.'))
        item['property_ids'].append(r['property_id']); item['rule_ids'].append(r['rule_id'])
        item['enabled'] = item['enabled'] or r.get('is_active', True)
    return list(groups.values())


async def load_campaigns(db):
    saved = await db.platform_settings.find_one({'key': KEY}) or {}
    rules = await db.property_price_rules.find({}, {'_id': 0}).to_list(length=None)
    return saved.get('campaigns', []) + legacy_campaigns(rules), rules


def check_timeline(candidate, campaigns):
    for other in campaigns:
        if other['campaign_id'] == candidate['campaign_id']:
            continue
        if candidate['start_date'] <= other['end_date'] and candidate['end_date'] >= other['start_date']:
            raise HTTPException(409, 'A campaign already exists for overlapping dates. Edit that campaign instead.')


async def save_campaign(db, payload, user, campaign_id=None):
    # PostgreSQL is the deployed adapter. One transaction protects metadata and
    # every property's rule; an advisory lock serializes competing group edits.
    from utils.pg_adapter import PGCollection
    if not isinstance(db.platform_settings, PGCollection):
        raise HTTPException(503, 'Campaign editing requires the PostgreSQL adapter.')
    async with db.platform_settings.pool.acquire() as c:
        async with c.transaction():
            await c.execute("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", KEY)
            raw = await c.fetchval("SELECT data FROM platform_settings WHERE data->>'key'=$1 LIMIT 1", KEY)
            saved = json.loads(raw) if isinstance(raw, str) else raw or {}
            rows = await c.fetch('SELECT data FROM property_price_rules')
            rules = [json.loads(r['data']) if isinstance(r['data'], str) else r['data'] for r in rows]
            campaigns = saved.get('campaigns', []) + legacy_campaigns(rules)
            old = next((x for x in campaigns if x['campaign_id'] == campaign_id), None)
            if campaign_id and not old:
                raise HTTPException(404, 'Campaign not found. Refresh the list.')
            cid = campaign_id or 'campaign_' + uuid4().hex
            item = {**payload, 'campaign_id': cid}
            check_timeline(item, campaigns)
            ids = list(dict.fromkeys(item['property_ids']))
            properties = await db.properties.find({'property_id': {'$in': ids}}, {'_id': 0}).to_list(length=None)
            if len(properties) != len(ids) or any(not is_eligible_property(p) for p in properties):
                raise HTTPException(400, 'One or more selected properties are unavailable for pricing.')
            old_ids = set((old or {}).get('rule_ids', []))
            now = datetime.now(timezone.utc).isoformat()
            new_rules = []
            for pid in ids:
                rule = dict(rule_id='pr_' + uuid4().hex, campaign_id=cid, property_id=pid, rule_type='CUSTOM', rule_name=item['name'], start_date=item['start_date'], end_date=item['end_date'], adjustment_type='DECREASE', adjustment_unit='PERCENTAGE', adjustment_percentage=item['discount_percent'], is_active=item['enabled'], priority=100, created_by=user.get('user_id'), created_at=now, updated_at=now)
                existing = [r for r in rules if r.get('property_id') == pid and r.get('rule_id') not in old_ids]
                if overlapping_date_rules(rule, existing):
                    raise HTTPException(409, 'A selected property has an overlapping date rule. Resolve that rule first.')
                new_rules.append(rule)
            for rid in old_ids:
                await c.execute("DELETE FROM property_price_rules WHERE data->>'rule_id'=$1", rid)
            for rule in new_rules:
                await c.execute('INSERT INTO property_price_rules (data) VALUES ($1)', json.dumps(rule))
            item.update(property_ids=ids, rule_ids=[r['rule_id'] for r in new_rules], updated_at=now)
            # Save legacy groups only when edited; unedited groups continue to be derived.
            stored = [x for x in saved.get('campaigns', []) if x['campaign_id'] != cid] + [item]
            doc = json.dumps({'key': KEY, 'campaigns': stored})
            if raw:
                await c.execute("UPDATE platform_settings SET data=$1 WHERE data->>'key'=$2", doc, KEY)
            else:
                await c.execute('INSERT INTO platform_settings (data) VALUES ($1)', doc)
            await c.execute('INSERT INTO price_history (data) VALUES ($1)', json.dumps({'history_id':'hist_'+uuid4().hex, 'campaign_id':cid, 'reason':'Scheduled discount campaign updated' if old else 'Scheduled discount campaign created', 'updated_by':user.get('user_id'), 'created_at':now, 'before':old, 'after':item}))
            return item


def visible_campaigns(campaigns, today=None):
    today = today or datetime.now(ZoneInfo('Asia/Kolkata')).date().isoformat()
    return sorted([c for c in campaigns if c.get('enabled') and c.get('end_date', '') >= today], key=lambda c: c['start_date'])
