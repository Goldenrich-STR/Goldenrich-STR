from fastapi import APIRouter, HTTPException, status, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import List, Optional
from models.coupon import Coupon, CouponCreate, CouponType
from middleware.auth_middleware import get_current_user
import logging
import re
import math
from datetime import datetime, timezone

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/coupons", tags=["Coupons"])

async def get_db():
    from server import db_instance
    return db_instance

def _validate_coupon(data):
    if not data.code.strip():
        raise HTTPException(status_code=400, detail="Coupon code is required")
    if not math.isfinite(data.discount_value) or data.discount_value <= 0:
        raise HTTPException(status_code=400, detail="Discount value must be greater than zero")
    if data.discount_type == "percentage" and data.discount_value > 100:
        raise HTTPException(status_code=400, detail="Percentage cannot exceed 100")
    if data.discount_type == "target_taxable" and data.coupon_type != "subscription":
        raise HTTPException(status_code=400, detail="Final taxable amount coupons are only supported for subscriptions")

@router.put("/admin/{coupon_id}", response_model=dict)
async def update_coupon(coupon_id: str, coupon_data: CouponCreate,
                        current_user: dict = Depends(get_current_user),
                        db: AsyncIOMotorDatabase = Depends(get_db)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can edit coupons")
    _validate_coupon(coupon_data)
    coupon = await db.coupons.find_one({"coupon_id": coupon_id})
    if not coupon or coupon.get("is_archived"):
        raise HTTPException(status_code=404, detail="Active coupon record not found")
    code = coupon_data.code.strip().upper()
    duplicate = await db.coupons.find_one({"code": code, "coupon_id": {"$ne": coupon_id}})
    if duplicate:
        raise HTTPException(status_code=400, detail="Coupon code already exists")
    values = coupon_data.model_dump()
    values.update(code=code, updated_at=datetime.now(timezone.utc), updated_by=current_user.get("user_id"))
    result = await db.coupons.update_one(
        {"coupon_id": coupon_id, "is_archived": {"$ne": True}}, {"$set": values})
    if not result.matched_count:
        raise HTTPException(status_code=409, detail="Coupon changed; refresh and try again")
    return {"message": "Coupon updated; existing booking prices remain saved"}


def _normalize(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    text = value.strip().lower()
    if not text or text in {"all", "global", "all_properties", "all properties", "all subscription plans"}:
        return None
    return re.sub(r"[^a-z0-9]+", "", text)

def _sqft_matches(range_text: Optional[str], area_sqft: Optional[float]) -> bool:
    if not range_text or area_sqft is None:
        return True

    text = range_text.strip().lower().replace("sqft", "").replace("sq.ft", "").replace(",", "")
    text = text.replace(" ", "")
    aliases = {
        "small": "<500",
        "medium": "500-2000",
        "large": "2000-5000",
        "extra_large": "5000+",
        "extralarge": "5000+",
    }
    text = aliases.get(text, text)
    try:
        if text.startswith("<="):
            return area_sqft <= float(text[2:])
        if text.startswith(">="):
            return area_sqft >= float(text[2:])
        if text.startswith("<"):
            return area_sqft < float(text[1:])
        if text.startswith(">"):
            return area_sqft > float(text[1:])
        if text.endswith("+"):
            return area_sqft >= float(text[:-1])
        if "-" in text:
            start, end = text.split("-", 1)
            return float(start) <= area_sqft <= float(end)
    except ValueError:
        return True

    return True

def _target_matches(
    item: dict,
    *,
    plan_type: Optional[str] = None,
    property_category: Optional[str] = None,
    property_type: Optional[str] = None,
    bhk_type: Optional[str] = None,
    area_sqft: Optional[float] = None,
) -> bool:
    requested_plan_type = _normalize(plan_type)
    requested_category = _normalize(property_category)
    requested_property_type = _normalize(property_type)
    requested_bhk = _normalize(bhk_type)

    item_plan_type = _normalize(item.get("plan_type"))
    item_category = _normalize(item.get("property_category"))
    item_property_type = _normalize(item.get("property_type"))
    item_bhk = _normalize(item.get("bhk_type"))

    if requested_plan_type and item_plan_type and requested_plan_type not in item_plan_type and item_plan_type not in requested_plan_type:
        return False
    if requested_category and item_category and requested_category not in item_category and item_category not in requested_category:
        return False
    if requested_property_type and item_property_type and requested_property_type not in item_property_type and item_property_type not in requested_property_type:
        return False
    if requested_bhk and item_bhk and requested_bhk not in item_bhk and item_bhk not in requested_bhk:
        return False
    return _sqft_matches(item.get("sqft_range"), area_sqft)

def _is_live_property(property_doc: dict) -> bool:
    return (property_doc.get("status") or "").strip().lower() == "live"

def _coupon_discount_label(coupon: dict) -> str:
    value = float(coupon.get("discount_value") or 0)
    if coupon.get("discount_type") == "percentage":
        return f"{value:g}% off"
    return f"₹{value:g} off"

def _property_offer_item(property_doc: dict, coupon: dict) -> dict:
    return {
        "coupon": coupon,
        "coupon_code": coupon.get("code"),
        "discount_label": _coupon_discount_label(coupon),
        "property": {
            "property_id": property_doc.get("property_id"),
            "title": property_doc.get("title"),
            "category": property_doc.get("category"),
            "property_type": property_doc.get("property_type"),
            "bhk_type": property_doc.get("bhk_type"),
            "city": property_doc.get("city"),
            "state": property_doc.get("state"),
            "address": property_doc.get("address"),
            "price_per_night": property_doc.get("price_per_night", 0),
            "customer_price_per_night": property_doc.get("customer_price_per_night"),
            "display_price_per_night": property_doc.get("display_price_per_night"),
            "max_guests": property_doc.get("max_guests"),
            "images": property_doc.get("images", []),
            "rating": property_doc.get("rating"),
            "rating_avg": property_doc.get("rating_avg"),
            "review_count": property_doc.get("review_count"),
            "rating_count": property_doc.get("rating_count"),
            "status": property_doc.get("status"),
            "area_sqft": property_doc.get("area_sqft"),
            "latitude": property_doc.get("latitude"),
            "longitude": property_doc.get("longitude"),
            "amenities": property_doc.get("amenities", []),
        },
    }

@router.post("/", response_model=dict)
async def create_coupon(
    coupon_data: CouponCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Create a new coupon (Admin only)"""
    try:
        if current_user.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only admins can create coupons"
            )
            
        _validate_coupon(coupon_data)
        code = coupon_data.code.strip().upper()
        if coupon_data.discount_type == "target_taxable" and coupon_data.coupon_type != "subscription":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Final taxable amount coupons are only supported for subscriptions"
            )
        
        # Check if code already exists
        existing = await db.coupons.find_one({"code": code})
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Coupon code already exists"
            )
            
        coupon = Coupon(
            code=code,
            discount_type=coupon_data.discount_type,
            discount_value=coupon_data.discount_value,
            coupon_type=coupon_data.coupon_type,
            property_id=coupon_data.property_id,
            plan_type=coupon_data.plan_type,
            property_category=coupon_data.property_category,
            property_type=coupon_data.property_type,
            bhk_type=coupon_data.bhk_type,
            sqft_range=coupon_data.sqft_range,
        )
        
        await db.coupons.insert_one(coupon.model_dump())
        
        return {"message": "Coupon created successfully", "coupon_id": coupon.coupon_id}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating coupon: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create coupon"
        )

@router.get("/", response_model=dict)
async def list_coupons(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """List all coupons (Admin only)"""
    try:
        if current_user.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only admins can view all coupons"
            )
            
        cursor = db.coupons.find({}, {"_id": 0}).sort("created_at", -1)
        coupons = await cursor.to_list(length=100)
        
        return {"coupons": coupons}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error listing coupons: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list coupons"
        )

@router.get("/offers", response_model=dict)
async def list_booking_offers(
    limit: int = 50,
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """List active booking offers with the live properties they apply to."""
    try:
        safe_limit = max(1, min(limit, 100))
        cursor = db.coupons.find({
            "is_active": True,
            "coupon_type": "booking",
        }, {"_id": 0}).sort("created_at", -1)
        coupons = await cursor.to_list(length=100)
        offers = []
        seen = set()

        for coupon in coupons:
            property_id = (coupon.get("property_id") or "").strip()
            if property_id:
                property_doc = await db.properties.find_one(
                    {"property_id": property_id},
                    {"_id": 0},
                )
                if property_doc and _is_live_property(property_doc) and (property_id, coupon.get("code")) not in seen:
                    offers.append(_property_offer_item(property_doc, coupon))
                    seen.add((property_id, coupon.get("code")))
                if len(offers) >= safe_limit:
                    break
                continue

            property_cursor = db.properties.find({}, {"_id": 0}).sort("created_at", -1)
            properties = await property_cursor.to_list(length=100)
            for property_doc in properties:
                if not _is_live_property(property_doc):
                    continue
                if not _target_matches(
                    coupon,
                    property_category=property_doc.get("category"),
                    property_type=property_doc.get("property_type"),
                    bhk_type=property_doc.get("bhk_type"),
                    area_sqft=property_doc.get("area_sqft"),
                ):
                    continue
                key = (property_doc.get("property_id"), coupon.get("code"))
                if key in seen:
                    continue
                offers.append(_property_offer_item(property_doc, coupon))
                seen.add(key)
                if len(offers) >= safe_limit:
                    break
            if len(offers) >= safe_limit:
                break

        return {"offers": offers[:safe_limit]}
    except Exception as e:
        logger.error(f"Error fetching booking offers: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch booking offers"
        )

@router.get("/property/{property_id}", response_model=dict)
async def get_property_coupons(
    property_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Get active booking coupons for a specific property (Public)"""
    try:
        # Find active booking coupons specifically for this property
        # Also could include global booking coupons (property_id=None), but requirement specifies "for a specific property"
        cursor = db.coupons.find({
            "is_active": True,
            "coupon_type": "booking",
            "$or": [
                {"property_id": property_id},
                {"property_id": None},
                {"property_id": ""},
                {"property_id": "all"},
                {"property_id": "global"},
                {"property_id": "all_properties"},
                {"property_id": {"$exists": False}}
            ]
        }, {"_id": 0})
        
        coupons = await cursor.to_list(length=20)
        
        return {"coupons": coupons}
        
    except Exception as e:
        logger.error(f"Error fetching property coupons: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch property coupons"
        )

@router.get("/subscription", response_model=dict)
async def get_subscription_coupons(
    plan_type: Optional[str] = None,
    property_category: Optional[str] = None,
    property_type: Optional[str] = None,
    bhk_type: Optional[str] = None,
    area_sqft: Optional[float] = None,
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Get active subscription coupons (Public)"""
    try:
        cursor = db.coupons.find({
            "is_active": True,
            "coupon_type": "subscription"
        }, {"_id": 0})
        coupons = await cursor.to_list(length=20)
        coupons = [
            coupon for coupon in coupons
            if _target_matches(
                coupon,
                plan_type=plan_type,
                property_category=property_category,
                property_type=property_type,
                bhk_type=bhk_type,
                area_sqft=area_sqft,
            )
        ]
        return {"coupons": coupons}
    except Exception as e:
        logger.error(f"Error fetching subscription coupons: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch subscription coupons"
        )

@router.patch("/admin/{coupon_id}/toggle", response_model=dict)
async def toggle_coupon_status(
    coupon_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Toggle coupon active status (Admin only)"""
    try:
        if current_user.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only admins can toggle coupon status"
            )
            
        coupon = await db.coupons.find_one({"coupon_id": coupon_id})
        if not coupon:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Coupon not found"
            )
            
        if coupon.get("is_archived"):
            raise HTTPException(status_code=400, detail="Deleted coupons cannot be activated")
        new_status = not coupon.get("is_active", True)
        await db.coupons.update_one(
            {"coupon_id": coupon_id},
            {"$set": {"is_active": new_status}}
        )
        
        logger.info(f"Coupon status toggled to {new_status} for: {coupon_id}")
        return {"message": f"Coupon status updated to {'active' if new_status else 'inactive'}", "is_active": new_status}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error toggling coupon status: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to toggle coupon status"
        )

@router.delete("/admin/{coupon_id}", response_model=dict)
async def delete_coupon(
    coupon_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Delete a coupon (Admin only)"""
    try:
        if current_user.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only admins can delete coupons"
            )

        result = await db.coupons.update_one({"coupon_id": coupon_id}, {"$set": {
            "is_active": False, "is_archived": True,
            "archived_at": datetime.now(timezone.utc), "archived_by": current_user.get("user_id")}})
        if result.matched_count == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Coupon not found"
            )

        logger.info(f"Coupon deleted: {coupon_id}")
        return {"message": "Coupon deleted successfully"}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting coupon: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete coupon"
        )

