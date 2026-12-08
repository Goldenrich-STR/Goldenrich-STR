from fastapi import FastAPI, Depends, Request, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, StreamingResponse
from starlette.concurrency import run_in_threadpool
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
import os
import re
import logging
import asyncio
import mimetypes
from pathlib import Path
from create_missing_users import create_missing_users
from collections import defaultdict, deque
import time

# Reload triggered for environment development configurations
# Load environment variables
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Database connection
db_type = os.environ.get('DATABASE_TYPE', 'mongo')
if db_type == 'postgres':
    from utils.pg_adapter import PGAdapter
    db_instance = PGAdapter(os.environ['POSTGRES_URL'])
    client = None
else:
    mongo_url = os.environ['MONGO_URL']
    client = AsyncIOMotorClient(mongo_url, tz_aware=True)
    db_instance = client[os.environ['DB_NAME']]

# Create the main app
app = FastAPI(
    title="X-Space360 STR API",
    description="Short Term Renting Platform API",
    version="1.0.0"
)

# Dependency to get database
async def get_db() -> AsyncIOMotorDatabase:
    return db_instance

# Import routes
from routes.auth_routes import router as auth_router
from routes.property_routes import router as property_router
from routes.booking_routes import router as booking_router
from routes.admin_routes import router as admin_router
from routes.cms_routes import router as cms_router
from routes.subscription_routes import router as subscription_router
from routes.broker_routes import router as broker_router
from routes.employee_routes import router as employee_router
from routes.notification_routes import router as notification_router
from routes.calendar_routes import router as calendar_router
from routes.upload_routes import router as upload_router
from routes.admin_account_routes import router as admin_account_router
from routes.host_account_routes import router as host_account_router
from routes.review_routes import router as review_router
from routes.webhook_routes import router as webhook_router
from routes.deylaxy_routes import router as deylaxy_router
from routes.coupon_routes import router as coupon_router
from routes.ai_agent_routes import router as ai_agent_router
from routes.support_ticket_routes import router as support_ticket_router
from routes.admin_core_routes import router as admin_core_router
from routes.pricing_routes import router as pricing_router
from routes.verification_case_routes import router as verification_case_router
from routes.price_engine_routes import router as price_engine_router
from routes.lodgify_routes import router as lodgify_router
from routes.holiday_routes import router as holiday_router

# Include routers with /api prefix
app.include_router(auth_router, prefix="/api")
app.include_router(property_router, prefix="/api")
app.include_router(booking_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(cms_router, prefix="/api")
app.include_router(subscription_router, prefix="/api")
app.include_router(broker_router, prefix="/api")
app.include_router(employee_router, prefix="/api")
app.include_router(notification_router, prefix="/api")
app.include_router(calendar_router, prefix="/api")
app.include_router(upload_router, prefix="/api")
app.include_router(admin_account_router, prefix="/api")
app.include_router(host_account_router, prefix="/api")
app.include_router(review_router, prefix="/api")
app.include_router(webhook_router, prefix="/api")
app.include_router(deylaxy_router, prefix="/api")
app.include_router(coupon_router, prefix="/api")
app.include_router(ai_agent_router, prefix="/api")
app.include_router(support_ticket_router, prefix="/api")
app.include_router(admin_core_router, prefix="/api")
app.include_router(pricing_router, prefix="/api")
app.include_router(verification_case_router, prefix="/api")
app.include_router(price_engine_router, prefix="/api")
from routes.discount_campaign_routes import router as discount_campaign_router
app.include_router(discount_campaign_router, prefix="/api/v1/price-engine")
app.include_router(lodgify_router, prefix="/api")
app.include_router(holiday_router, prefix="/api")
from routes.seo_routes import router as seo_router
app.include_router(seo_router)

# Backward-compatible auth aliases. Some deployed/cached frontend bundles may
# still call /auth/*; keep those working while the canonical API remains /api/auth/*.
app.include_router(auth_router)

# Custom StaticFiles subclass to enforce browser caching headers dynamically
class DynamicCacheStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        filename = path.lower()
        if filename.endswith(('.css', '.js')):
            response.headers["Cache-Control"] = "public, max-age=2592000"  # 30 Days
        elif filename.endswith(('.webp', '.jpg', '.jpeg', '.png', '.svg', '.gif', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.mp4', '.webm')):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # 1 Year
        else:
            response.headers["Cache-Control"] = "public, max-age=86400"  # 1 Day default
        return response

# Uploaded files: keep legacy local URLs working and use private S3 when enabled.
_uploads_dir = ROOT_DIR / "uploads"
_uploads_dir.mkdir(parents=True, exist_ok=True)

UPLOAD_MEDIA_TYPES = {
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".pdf": "application/pdf",
}


def _upload_media_type(object_path: str, stored_content_type: str | None = None) -> str:
    suffix = Path(object_path).suffix.lower()
    guessed = UPLOAD_MEDIA_TYPES.get(suffix) or mimetypes.guess_type(object_path)[0]
    if guessed:
        return guessed
    if stored_content_type and stored_content_type.lower() not in {"text/plain", "binary/octet-stream"}:
        return stored_content_type
    return "application/octet-stream"

@app.get("/api/uploads/{object_path:path}", include_in_schema=False)
async def serve_upload(object_path: str):
    from services.object_storage import open_s3_object

    filename = Path(object_path).name
    if not filename or filename in {".", ".."}:
        raise HTTPException(status_code=404, detail="Upload not found")

    local_file = _uploads_dir / filename
    if local_file.is_file():
        return FileResponse(
            local_file,
            media_type=_upload_media_type(filename),
            headers={"Cache-Control": "public,max-age=31536000,immutable"},
        )

    try:
        s3_object = await run_in_threadpool(open_s3_object, object_path)
    except ValueError:
        raise HTTPException(status_code=404, detail="Upload not found")
    except Exception:
        logging.exception("Unable to serve upload %s from S3", object_path)
        raise HTTPException(status_code=503, detail="Upload storage unavailable")

    if not s3_object:
        raise HTTPException(status_code=404, detail="Upload not found")

    body = s3_object["Body"]

    def stream_body():
        if isinstance(body, (bytes, bytearray)):
            yield bytes(body)
            return
        try:
            yield from body.iter_chunks(chunk_size=64 * 1024)
        finally:
            body.close()

    headers = {
        "Cache-Control": s3_object.get(
            "CacheControl",
            "public,max-age=31536000,immutable",
        )
    }
    if s3_object.get("ContentLength") is not None:
        headers["Content-Length"] = str(s3_object["ContentLength"])

    return StreamingResponse(
        stream_body(),
        media_type=_upload_media_type(object_path, s3_object.get("ContentType")),
        headers=headers,
    )

@app.get("/download-apk")
async def download_apk():
    release_apk = r"d:\FinalSTR\Goldenrich-STR\mobile\build\app\outputs\flutter-apk\app-release.apk"
    debug_apk = r"d:\FinalSTR\Goldenrich-STR\mobile\build\app\outputs\flutter-apk\app-debug.apk"
    
    selected_apk = release_apk if os.path.exists(release_apk) else debug_apk
    
    if os.path.exists(selected_apk):
        return FileResponse(
            selected_apk,
            media_type="application/vnd.android.package-archive",
            filename="GoldenrichSTR.apk"
        )
    return {"error": "APK file not found. Please build the mobile application first."}

# CORS middleware
_cors_origins = os.environ.get('CORS_ORIGINS', '*').split(',')
if "*" in _cors_origins:
    # Browsers block '*' origins when allow_credentials=True.
    # For development, we allow common local origins.
    _cors_origins = [
        "https://x-space360.in",
        "https://www.x-space360.in",
        "https://api.x-space360.in",
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:3005",
        "http://127.0.0.1:3005",
        "http://10.0.2.2:3000",
        "http://10.0.2.2:3001",
        "http://localhost:8001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:8001",
    ]
else:
    # Keep local development usable when the frontend runs on a non-default
    # CRA/CRACO port (this project uses 3005 locally).  Without this entry the
    # backend still logs a 200 response, but the browser blocks it by CORS and
    # the landing-page property sliders remain empty.
    for _local_origin in ("http://localhost:3005", "http://127.0.0.1:3005"):
        if _local_origin not in _cors_origins:
            _cors_origins.append(_local_origin)


# Local development only: Flutter web (and other dev servers) run on a random localhost port.
_LOCAL_ORIGIN_REGEX = (
    r"https?://(localhost|127\.0\.0\.1)(:\d+)?"
    if os.environ.get("ENVIRONMENT", "development").lower() != "production"
    else None
)


# Local development only: Flutter web (and other dev servers) run on a random localhost port.
_LOCAL_ORIGIN_REGEX = (
    r"https?://(localhost|127\.0\.0\.1)(:\d+)?"
    if os.environ.get("ENVIRONMENT", "development").lower() != "production"
    else None
)


def _cors_headers_for_origin(origin: str | None) -> dict[str, str]:
    if not origin:
        return {}
    if _LOCAL_ORIGIN_REGEX and re.fullmatch(_LOCAL_ORIGIN_REGEX, origin):
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        }
    if "*" in _cors_origins or origin in _cors_origins:
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        }
    return {}


app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=_LOCAL_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from services.razorpay_service import request_user_agent_var

_rate_buckets = defaultdict(deque)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",", 1)[0].strip()
    return request.client.host if request.client else "unknown"


def _rate_limit_for_path(path: str) -> tuple[int, int]:
    if path.startswith("/api/auth"):
        return 30, 60
    if path.startswith("/api/upload"):
        return 20, 60
    return 240, 60


@app.middleware("http")
async def security_headers_and_rate_limit(request: Request, call_next):
    path = request.url.path
    is_public_upload_read = (
        path.startswith("/api/uploads/")
        and request.method.upper() in {"GET", "HEAD", "OPTIONS"}
    )
    if path.startswith("/api") and not is_public_upload_read:
        content_length = request.headers.get("content-length")
        max_upload_mb = int(os.getenv("MAX_IMAGE_UPLOAD_MB", "25"))
        if content_length and int(content_length) > max_upload_mb * 1024 * 1024:
            from fastapi.responses import JSONResponse
            return JSONResponse(
                {"detail": f"Request body too large (max {max_upload_mb} MB)"},
                status_code=413,
                headers={
                    "Retry-After": "60",
                    **_cors_headers_for_origin(request.headers.get("origin")),
                },
            )

        limit, window = _rate_limit_for_path(path)
        key = (_client_ip(request), path.split("/", 3)[1:3][1] if len(path.split("/", 3)) > 2 else path)
        now = time.monotonic()
        bucket = _rate_buckets[key]
        while bucket and bucket[0] <= now - window:
            bucket.popleft()
        if len(bucket) >= limit:
            from fastapi.responses import JSONResponse
            return JSONResponse(
                {"detail": "Too many requests"},
                status_code=429,
                headers={
                    "Retry-After": str(window),
                    **_cors_headers_for_origin(request.headers.get("origin")),
                },
            )
        bucket.append(now)

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("X-XSS-Protection", "1; mode=block")
    response.headers.setdefault("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https: http:; connect-src 'self' https: http:;")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(self), payment=(self)")
    response.headers.setdefault("Cross-Origin-Resource-Policy", "same-site")
    if request.url.scheme == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


@app.middleware("http")
async def set_user_agent_context(request: Request, call_next):
    user_agent = request.headers.get("user-agent", "")
    token = request_user_agent_var.set(user_agent)
    try:
        response = await call_next(request)
        return response
    finally:
        request_user_agent_var.reset(token)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler(str(ROOT_DIR.parent / "backend_server.log"), encoding="utf-8")
    ]
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_sequence():
    """Consolidated startup sequence to ensure correct order of initialization."""
    # 1. Initialize database connection and tables
    if os.environ.get('DATABASE_TYPE') == 'postgres':
        await db_instance.connect()
        tables = [
            "users", "properties", "bookings", "blocked_dates", 
            "external_calendars", "property_verifications", 
            "transactions", "payouts", "host_payouts", "refunds", "reviews", 
            "notifications", "subscription_plans", "subscriptions", "cms_content", "leads", "coupons",
            "deleted_properties", "search_logs", "ai_calls", "ai_agents", "calendar_sync_logs",
            "contact_messages", "support_tickets", "account_deletion_requests", "commissions", "payment_attempts", "password_reset_tokens", "platform_settings",
            "booking_tax_slabs", "tds_configurations", "host_tax_profiles",
            "host_financial_year_summaries", "host_payout_ledger", "partner_settlement_decisions",
            "payout_job_runs", "admin_roles", "roles", "permissions", "role_permissions", "user_permissions", "departments",
            "business_divisions", "branches", "franchises", "teams", "reporting_relations",
            "reporting_history", "escalation_rules", "sla_policies", "escalation_instances", "notification_rules",
            "property_status_history", "audit_logs", "crm_leads", "pricing_rules", "property_price_rules", "price_history"
        ]
        for table in tables:
            await db_instance.ensure_table(table)
        logger.info("PostgreSQL tables ensured")
    
    try:
        # 2. Create indexes (Mocked for PG, real for Mongo)
        await db_instance.bookings.create_index("booking_id", unique=True)
        await db_instance.properties.create_index("property_id", unique=True)
        await db_instance.properties.create_index([("status", 1), ("latitude", 1), ("longitude", 1)])
        await db_instance.users.create_index("user_id", unique=True)
        await db_instance.users.create_index("email", unique=True)
        await db_instance.blocked_dates.create_index("blocked_date_id", unique=True)
        await db_instance.external_calendars.create_index("calendar_id", unique=True)
        await db_instance.property_verifications.create_index("verification_id", unique=True)
        await db_instance.property_verifications.create_index("property_id")
        await db_instance.transactions.create_index("transaction_id", unique=True)
        await db_instance.transactions.create_index([("type", 1), ("created_at", -1)])
        await db_instance.transactions.create_index("booking_id")
        await db_instance.transactions.create_index("host_id")
        await db_instance.payouts.create_index("payout_id", unique=True)
        await db_instance.payouts.create_index("booking_id", unique=True)
        await db_instance.payouts.create_index([("status", 1), ("eligible_at", -1)])
        await db_instance.payout_job_runs.create_index([("ran_at", -1)])
        await db_instance.refunds.create_index("refund_id", unique=True)
        await db_instance.refunds.create_index("booking_id")
        await db_instance.reviews.create_index("review_id", unique=True)
        await db_instance.reviews.create_index("booking_id", unique=True)
        await db_instance.reviews.create_index([("property_id", 1), ("created_at", -1)])
        await db_instance.reviews.create_index("host_id")
        await db_instance.reviews.create_index("guest_id")
        await db_instance.password_reset_tokens.create_index("token", unique=True)
        await db_instance.password_reset_tokens.create_index("expires_at")
        await db_instance.bookings.create_index([("property_id", 1), ("check_in_date", 1), ("check_out_date", 1)])
        await db_instance.blocked_dates.create_index([("property_id", 1), ("start_date", 1), ("end_date", 1)])
        await db_instance.blocked_dates.create_index([("property_id", 1), ("source_id", 1), ("external_uid", 1)])
        await db_instance.calendar_sync_logs.create_index([("property_id", 1), ("synced_at", -1)])
        await db_instance.bookings.create_index([("booking_status", 1), ("soft_lock_expires_at", 1)])
        await db_instance.ai_agents.create_index("agent_id", unique=True)
        await db_instance.roles.create_index("role_key", unique=True)
        await db_instance.permissions.create_index("permission_key", unique=True)
        await db_instance.reporting_relations.create_index("relation_id", unique=True)
        await db_instance.escalation_rules.create_index("rule_id", unique=True)
        await db_instance.audit_logs.create_index([("created_at", -1)])
        from services.permission_service import ensure_default_permissions
        await ensure_default_permissions(db_instance)
        
        # 3. Ensure demo users exist
        await create_missing_users(db_instance)
        
        db_type_log = "PostgreSQL" if os.environ.get('DATABASE_TYPE') == 'postgres' else "MongoDB"
        logger.info(f"{db_type_log} indexes ensured and demo users seeded")
    except Exception as e:
        logger.error(f"Failed to create indexes or seed users: {e}")

    # 4. Start background jobs
    try:
        from services.notification_service import log_whatsapp_configuration
        log_whatsapp_configuration()
    except Exception as e:
        logger.error(f"Failed to validate MSG91 WhatsApp configuration: {e}")

    try:
        from services.soft_lock_reaper import (
            start_soft_lock_reaper,
            recover_pending_reminders,
        )
        await recover_pending_reminders(db_instance)
        reaper_interval = int(os.environ.get("SOFT_LOCK_REAPER_INTERVAL", "30"))
        start_soft_lock_reaper(db_instance, interval_seconds=reaper_interval)
    except Exception as e:
        logger.error(f"Failed to start soft-lock reaper: {e}")

    # 5. Start upcoming-booking reminders
    try:
        from services.booking_reminder import start_booking_reminder
        start_booking_reminder(db_instance)
    except Exception as e:
        logger.error(f"Failed to start booking reminder: {e}")

    # 6. Start review reminders
    try:
        from services.review_reminder import start_review_reminder
        start_review_reminder(db_instance)
    except Exception as e:
        logger.error(f"Failed to start review reminder: {e}")

    # 7. Start iCal scheduler
    try:
        from services.calendar_scheduler import start_calendar_scheduler

        start_calendar_scheduler(db_instance)
    except Exception as e:
        logger.error(f"Failed to start calendar scheduler: {e}")

    # 8. Start automatic payout engine
    try:
        from services.account_service import (
            process_auto_eligible_payouts,
            sweep_payout_eligibility,
        )
        payout_interval = int(os.environ.get("PAYOUT_SWEEP_INTERVAL", "3600"))
        auto_payout_enabled = os.environ.get("AUTO_PAYOUT_ENABLED", "true").strip().lower() in {"1", "true", "yes", "on"}
        auto_payout_limit = int(os.environ.get("AUTO_PAYOUT_BATCH_LIMIT", "100"))
        async def _payout_loop():
            await asyncio.sleep(10)
            while True:
                try:
                    marked = await sweep_payout_eligibility(db_instance)
                    summary = {"total": 0, "processed": 0, "failed": 0, "skipped": 0}
                    if auto_payout_enabled:
                        summary = await process_auto_eligible_payouts(
                            db_instance,
                            admin_id="system_auto_payout",
                            limit=auto_payout_limit,
                        )
                    try:
                        await db_instance.payout_job_runs.insert_one({
                            "job": "auto_payout",
                            "marked_eligible": marked,
                            "auto_payout_enabled": auto_payout_enabled,
                            "processed": summary.get("processed", 0),
                            "failed": summary.get("failed", 0),
                            "skipped": summary.get("skipped", 0),
                            "total": summary.get("total", 0),
                            "ran_at": __import__("datetime").datetime.utcnow(),
                        })
                    except Exception as audit_err:
                        logger.warning(f"failed to write payout job run log: {audit_err}")
                except Exception as e:
                    logger.warning(f"auto payout engine failed: {e}")
                await asyncio.sleep(payout_interval)
        asyncio.create_task(_payout_loop())
        logger.info(
            "Automatic payout engine started (interval=%ss, auto_process=%s, batch_limit=%s)",
            payout_interval,
            auto_payout_enabled,
            auto_payout_limit,
        )
    except Exception as e:
        logger.error(f"Failed to start automatic payout engine: {e}")

    # 8. Start subscription status sweeper
    try:
        from services.subscription_sweep import start_subscription_sweeper
        sweep_interval = int(os.environ.get("SUBSCRIPTION_SWEEP_INTERVAL", "86400")) # Default once a day
        await start_subscription_sweeper(db_instance, interval_seconds=sweep_interval)
    except Exception as e:
        logger.error(f"Failed to start subscription status sweeper: {e}")

    # 9. Start Pricing Scheduler
    try:
        from services.pricing_scheduler import register_pricing_scheduler
        register_pricing_scheduler(db_instance)
        logger.info("Dynamic pricing scheduler task registered successfully")
    except Exception as e:
        logger.error(f"Failed to start pricing scheduler: {e}")


@app.on_event("shutdown")
async def shutdown_db_client():
    try:
        from services.calendar_scheduler import shutdown_calendar_scheduler

        shutdown_calendar_scheduler()
    except Exception as e:
        logger.warning(f"Failed to stop calendar scheduler: {e}")

    if client:
        client.close()
    if hasattr(db_instance, 'pool') and db_instance.pool:
        await db_instance.pool.close()

@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "service": "X-Space360 STR API",
        "version": "1.0.0"
    }

@app.get("/api/")
async def root():
    """Root API endpoint."""
    return {
        "message": "X-Space360 STR API",
        "version": "1.0.0",
        "docs": "/docs"
    }


# Serve the production React build from the same localhost as the API.
_frontend_build_dir = ROOT_DIR.parent / "frontend" / "build"
_frontend_static_dir = _frontend_build_dir / "static"
_frontend_index_file = _frontend_build_dir / "index.html"
if _frontend_static_dir.is_dir():
    app.mount(
        "/static",
        DynamicCacheStaticFiles(directory=str(_frontend_static_dir)),
        name="frontend-static",
    )


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_frontend(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not Found")
    if not _frontend_index_file.is_file():
        raise HTTPException(status_code=404, detail="Frontend build not found")

    requested_file = _frontend_build_dir / full_path
    if requested_file.is_file():
        filename = full_path.lower()
        response = FileResponse(str(requested_file))
        if filename == "index.html" or filename == "service-worker.js":
            response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
            response.headers["Pragma"] = "no-cache"
            response.headers["Expires"] = "0"
        elif filename.endswith(('.webp', '.jpg', '.jpeg', '.png', '.svg', '.ico')):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif filename.endswith(('.js', '.css')):
            response.headers["Cache-Control"] = "public, max-age=2592000"
        return response

    # Determine if path is a valid SPA route or valid property
    clean_path = full_path.strip("/").split("?")[0].split("#")[0]

    VALID_STATIC_ROUTES = {
        "", "login", "register", "forgot-password", "reset-password",
        "admin", "admin/login", "admin/account", "md/login", "md/dashboard",
        "dashboard", "guest/browse", "guest/booking-confirmation", "guest/bookings",
        "host/dashboard", "host/calendar", "host/bookings", "host/payouts",
        "host/performance", "host/list-property", "employee/dashboard",
        "broker/dashboard", "support", "about-us", "blog", "legal", "terms",
        "privacy", "refund-policy", "account-deletion", "sso/goldenrich/callback"
    }

    VALID_PREFIXES = (
        "admin/", "md/", "host/", "broker/", "employee/",
        "legal/", "blog/", "places/", "sso/"
    )

    is_valid_route = clean_path in VALID_STATIC_ROUTES or clean_path.startswith(VALID_PREFIXES)

    if not is_valid_route and clean_path.startswith("property/"):
        prop_parts = clean_path.split("property/", 1)
        prop_id = prop_parts[1].strip("/") if len(prop_parts) > 1 else ""
        if prop_id:
            try:
                prop = await db_instance.properties.find_one({
                    "$or": [
                        {"property_id": prop_id},
                        {"slug": prop_id},
                        {"property_slug": prop_id}
                    ]
                })
                if prop:
                    is_valid_route = True
            except Exception as e:
                logger.warning(f"Error checking property validity for route {clean_path}: {e}")

    status_code = 200 if is_valid_route else 404

    index_response = FileResponse(str(_frontend_index_file), status_code=status_code)
    index_response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    index_response.headers["Pragma"] = "no-cache"
    index_response.headers["Expires"] = "0"
    return index_response
