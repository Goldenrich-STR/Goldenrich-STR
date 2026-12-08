import ast
import asyncio
import copy
from pathlib import Path
from types import SimpleNamespace
import pytest

class Denied(Exception):
    def __init__(self, **kwargs): self.status_code=kwargs['status_code']

class Cursor:
    async def to_list(self, length=None):
        assert length is None, 'Live campaign property list must not silently truncate'
        return copy.deepcopy(ROWS)

class Properties:
    def find(self, query, projection):
        assert query == {'status':'live'}
        return Cursor()

ROWS=[{'property_id':f'p{i}','title':f'Property {i}','city':'Nashik','price_per_night':1000,'status':'live'} for i in range(250)]

def endpoint():
    tree=ast.parse((Path(__file__).resolve().parents[1]/'routes/pricing_routes.py').read_text(encoding='utf-8'))
    fn=next(n for n in tree.body if isinstance(n,ast.AsyncFunctionDef) and n.name=='get_pricing_properties')
    fn.decorator_list=[];fn.args.defaults=[ast.Constant(None),ast.Constant(None)]
    for arg in fn.args.args:arg.annotation=None
    ns={'UserRole':SimpleNamespace(ADMIN=SimpleNamespace(value='admin')),'HTTPException':Denied,'status':SimpleNamespace(HTTP_403_FORBIDDEN=403)}
    exec(compile(ast.fix_missing_locations(ast.Module(body=[fn],type_ignores=[])),'property-listing','exec'),ns)
    return ns['get_pricing_properties']

def test_all_live_properties_returned_without_mutating_prices():
    before=copy.deepcopy(ROWS)
    result=asyncio.run(endpoint()(current_user={'role':'admin'},db=SimpleNamespace(properties=Properties())))
    assert len(result)==250
    assert result[-1]['property_id']=='p249'
    assert all(p['price_per_night']==1000 and p['new_price']==1000 for p in result)
    assert ROWS==before

def test_non_admin_access_still_denied():
    with pytest.raises(Denied) as e:asyncio.run(endpoint()(current_user={'role':'host'},db=None))
    assert e.value.status_code==403
