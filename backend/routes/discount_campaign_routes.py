from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from routes.price_engine_routes import get_db, is_admin
from middleware.auth_middleware import get_current_user
from services.discount_campaigns import load_campaigns, save_campaign, visible_campaigns

router = APIRouter()

class CampaignInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    start_date: date
    end_date: date
    discount_percent: float = Field(gt=0, le=100, allow_inf_nan=False)
    property_ids: list[str] = Field(min_length=1, max_length=500)
    enabled: bool = True
    terms: str = Field(min_length=1, max_length=6000)

    @model_validator(mode='after')
    def valid(self):
        self.name = self.name.strip(); self.terms = self.terms.strip()
        if not self.name or not self.terms or self.end_date < self.start_date:
            raise ValueError('Provide a name, terms and valid date range')
        return self


def require_admin(user):
    if not is_admin(user): raise HTTPException(403, 'Access denied')

@router.get('/campaigns')
async def campaigns(user=Depends(get_current_user), db=Depends(get_db)):
    require_admin(user)
    result, _ = await load_campaigns(db)
    return result

@router.post('/campaigns', status_code=201)
async def create(payload: CampaignInput, user=Depends(get_current_user), db=Depends(get_db)):
    require_admin(user)
    return await save_campaign(db, payload.model_dump(mode='json'), user)

@router.put('/campaigns/{campaign_id}')
async def update(campaign_id: str, payload: CampaignInput, user=Depends(get_current_user), db=Depends(get_db)):
    require_admin(user)
    return await save_campaign(db, payload.model_dump(mode='json'), user, campaign_id)

@router.get('/public-campaigns')
async def public_campaigns(db=Depends(get_db)):
    result, rules = await load_campaigns(db)
    live = await db.properties.find({'status':'live'}, {'_id':0}).to_list(length=None)
    public = []
    for campaign in visible_campaigns(result):
        active_ids = {r['property_id'] for r in rules if r.get('rule_id') in campaign.get('rule_ids', []) and r.get('is_active', True)}
        properties = []
        for p in live:
            if p.get('property_id') not in active_ids: continue
            properties.append({k:p.get(k) for k in ['property_id','title','city','images','property_type']})
        if properties:
            public.append({k:campaign.get(k) for k in ['campaign_id','name','start_date','end_date','discount_percent','terms']} | {'properties':properties})
    return public
