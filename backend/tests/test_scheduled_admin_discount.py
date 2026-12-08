from copy import deepcopy
from datetime import date
from services.price_engine_service import calculate_price


def test_discount_dates_expire_without_mutating_base_or_saved_booking():
    prop = {'property_id': 'p1', 'price_per_night': 10000}
    original = deepcopy(prop)
    rule = {'rule_id':'discount', 'rule_name':'Christmas', 'rule_type':'CUSTOM', 'is_active':True, 'start_date':'2026-12-01', 'end_date':'2026-12-31', 'adjustment_type':'DECREASE', 'adjustment_percentage':20}
    for day, expected in [('2026-11-30',10000),('2026-12-01',8000),('2026-12-15',8000),('2026-12-31',8000),('2027-01-01',10000)]:
        assert calculate_price(prop, day, [rule])['final_price'] == expected
    assert prop == original
    rule['is_active'] = False
    assert calculate_price(prop, '2026-12-15', [rule])['final_price'] == 10000


def test_discount_scope_and_mixed_stay_use_existing_date_engine():
    import asyncio
    from types import SimpleNamespace
    from services.price_engine_service import calculate_stay_price
    rule = {'rule_id':'sale', 'property_id':'selected', 'rule_name':'Sale', 'rule_type':'CUSTOM', 'is_active':True, 'start_date':'2026-12-01', 'end_date':'2026-12-31', 'adjustment_type':'DECREASE', 'adjustment_percentage':20}
    class Cursor:
        def __init__(self, rows): self.rows = rows
        async def to_list(self, length=None): return self.rows
    class Rules:
        def find(self, query, projection=None):
            return Cursor([rule] if query['property_id'] == 'selected' else [])
    db = SimpleNamespace(property_price_rules=Rules())
    selected = {'property_id':'selected', 'price_per_night':10000}
    other = {'property_id':'other', 'price_per_night':10000}
    assert asyncio.run(calculate_stay_price(db, selected, '2026-12-31', '2027-01-02'))['total'] == 18000
    assert asyncio.run(calculate_stay_price(db, other, '2026-12-31', '2027-01-02'))['total'] == 20000
