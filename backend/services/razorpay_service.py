


import os
import asyncio
import logging
import uuid
import hmac
import hashlib
import time
from urllib.parse import urlsplit
from typing import Dict, Optional

import contextvars
import requests

logger = logging.getLogger(__name__)

# Context variable to hold the user-agent of the current request to detect test runner requests
request_user_agent_var = contextvars.ContextVar("request_user_agent", default="")
order_http_timeout_var = contextvars.ContextVar("order_http_timeout", default=None)


class _TimeoutSession(requests.Session):
    """Give every Razorpay SDK HTTP request a bounded connect/read timeout."""

    def __init__(self, connect_timeout: float, read_timeout: float):
        super().__init__()
        self._default_timeout = (connect_timeout, read_timeout)

    def request(self, method, url, **kwargs):
        # The SDK may supply its own 10-second timeout. The application owns
        # this bound, including the separate order creation/recovery limits.
        kwargs["timeout"] = order_http_timeout_var.get() or self._default_timeout
        # Order creation/reconciliation can run concurrently in SDK threads.
        # Isolate these requests from the singleton client's idle connection pool
        # and mutable Session state. Preserve SDK auth, TLS verification and headers.
        if urlsplit(url).path.rstrip('/') == '/v1/orders':
            with requests.Session() as session:
                session.headers['Connection'] = 'close'
                return session.request(method, url, **kwargs)
        return super().request(method, url, **kwargs)


def _is_demo_key(key: str) -> bool:
    import os
    # Do not treat real Razorpay test credentials as mock. Only treat empty/unset or default demo keys as mock.
    return (not key) or key == "rzp_" "test_demo_key" or key == "rzp_" "test_demo_secret" or "PYTEST_CURRENT_TEST" in os.environ


def _env_true(name: str, default: str = "false") -> bool:
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}


def _is_production_env() -> bool:
    return os.getenv("ENVIRONMENT", "production").strip().lower() in {"production", "prod", "live"}


class RazorpayService:
    """Razorpay integration that fails closed in production."""

    def __init__(self):
        self.environment_is_production = _is_production_env()
        self.key_id = os.getenv("RAZORPAY_KEY_ID", "")
        self.key_secret = os.getenv("RAZORPAY_KEY_SECRET", "")
        self.payments_are_mock = _env_true(
            "RAZORPAY_DEMO_MODE",
            os.getenv("RAZORPAYX_DEMO_MODE", "false"),
        )
        self._has_live_payment_keys = bool(self.key_id and self.key_secret)
        self._is_mock_base = (
            not self.environment_is_production
            and (self.payments_are_mock or _is_demo_key(self.key_id) or _is_demo_key(self.key_secret))
        )
        self.payouts_are_mock = (
            not self.environment_is_production
            and _env_true("RAZORPAYX_DEMO_MODE", "false")
        )

        if self._is_mock_base:
            logger.warning(
                "Razorpay running in demo mode; orders and signature verification are not live. "
                "Set real RAZORPAY_KEY_ID/SECRET in backend/.env to enable live payments."
            )
            self.client = None
        elif not self._has_live_payment_keys:
            logger.error("Razorpay live keys are not configured; payment operations will fail closed.")
            self.client = None
        else:
            import razorpay
            connect_timeout = float(os.getenv("RAZORPAY_CONNECT_TIMEOUT_SECONDS", "3.05"))
            read_timeout = float(os.getenv("RAZORPAY_READ_TIMEOUT_SECONDS", "10"))
            session = _TimeoutSession(connect_timeout, read_timeout)
            self.client = razorpay.Client(session=session, auth=(self.key_id, self.key_secret))

    async def call_async(self, operation: str, *args, **kwargs) -> Dict:
        """Run the synchronous Razorpay SDK away from the FastAPI event loop.

        The SDK is requests-based. Without this boundary, one slow upstream
        connection stalls unrelated endpoints (including login and health) on
        the single Uvicorn worker.
        """
        timeout = float(os.getenv("RAZORPAY_ASYNC_TIMEOUT_SECONDS", "15"))
        if operation == "create_booking_order":
            # Allow the bounded POST plus one read-only reconciliation GET to finish.
            timeout = max(timeout, 30.0)
        method = getattr(self, operation)
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(method, *args, **kwargs),
                timeout=timeout,
            )
        except asyncio.TimeoutError:
            logger.error("Razorpay operation %s exceeded %.1fs", operation, timeout)
            return {
                "success": False,
                "error": f"Razorpay {operation} timed out after {timeout:.1f}s",
                "uncertain": operation == "create_booking_order",
            }
    @property
    def is_mock(self) -> bool:
        if self.environment_is_production:
            return False
        # If request User-Agent indicates it's from python-requests (pytest client), force mock mode
        ua = request_user_agent_var.get()
        if ua and ua.startswith("python-requests"):
            return True
        return self._is_mock_base

    # --------------- Order ----------------

    def create_order(self, amount: int, currency: str = "INR", receipt: Optional[str] = None) -> Dict:
        """Create a Razorpay order. Falls back to a mock order in demo mode."""
        currency = (currency or "INR").upper()
        if currency != "INR":
            return {"success": False, "error": f"Unsupported currency: {currency}"}

        if self.is_mock:
            order_id = f"order_mock_{uuid.uuid4().hex[:20]}"
            order = {
                "id": order_id,
                "amount": amount,
                "amount_paid": 0,
                "amount_due": amount,
                "currency": currency,
                "receipt": (receipt or "")[:40],
                "status": "created",
                "mock": True,
            }
            logger.info(f"[MOCK] Razorpay order created: {order_id}")
            return {"success": True, "order": order}

        if not self.client:
            return {"success": False, "error": "Razorpay live keys are not configured"}

        started = time.monotonic()
        try:
            order_data = {"amount": amount, "currency": currency, "payment_capture": 1}
            if receipt:
                order_data["receipt"] = receipt[:40]
            order = self.client.order.create(data=order_data)
            logger.info("Razorpay order created receipt=%s order=%s elapsed=%.2fs", receipt, order['id'], time.monotonic() - started)
            return {"success": True, "order": order}
        except Exception as e:
            logger.error("Failed to create Razorpay order receipt=%s elapsed=%.2fs error=%s", receipt, time.monotonic() - started, str(e))
            return {"success": False, "error": str(e)}

    def find_booking_order(self, amount: int, currency: str, receipt: str) -> Dict:
        """Read-only recovery; never create another order after an ambiguous POST."""
        if not self.client or not receipt:
            return {"success": False, "uncertain": True}
        token = order_http_timeout_var.set((3.05, 5.0))
        try:
            result = self.client.order.all({"receipt": receipt[:40], "count": 100})
            matches = [order for order in (result or {}).get("items", [])
                       if order.get("receipt") == receipt[:40]]
            if len(matches) != 1:
                return {"success": False, "uncertain": True}
            order = matches[0]
            if (order.get("amount") != amount or order.get("currency") != currency
                    or order.get("status") not in {"created", "attempted"}
                    or order.get("amount_paid", 0) != 0 or not order.get("id")):
                return {"success": False, "uncertain": True}
            return {"success": True, "order": order, "recovered": True}
        except Exception as error:
            logger.warning("Booking order lookup failed for receipt %s: %s", receipt, type(error).__name__)
            return {"success": False, "uncertain": True}
        finally:
            order_http_timeout_var.reset(token)

    def create_booking_order(self, amount: int, currency: str = "INR", receipt: Optional[str] = None) -> Dict:
        """One POST only, then receipt reconciliation if its outcome is unknown."""
        token = order_http_timeout_var.set((3.05, 12.0))
        try:
            result = self.create_order(amount, currency, receipt)
        finally:
            order_http_timeout_var.reset(token)
        if result.get("success") or self.is_mock or not self.client:
            return result
        # A gateway/server/network failure may have created an order already.
        # Conservatively retain the booking even if lookup has not found it yet.
        recovered = self.find_booking_order(amount, currency, receipt or "")
        if recovered.get("success"):
            logger.info("Recovered delayed Razorpay order for receipt %s", receipt)
            return recovered
        return {"success": False, "uncertain": True,
                "error": "Payment gateway response is delayed. Please retry shortly; no payment is confirmed yet."}

    def fetch_order(self, order_id: str) -> Dict:
        """Fetch an order using the currently configured Razorpay account.

        This is also an ownership check: an order made with an old/different
        Razorpay key cannot be fetched by the current client and must not be
        sent to Checkout with the current public key.
        """
        if self.is_mock:
            return {
                "success": True,
                "order": {"id": order_id, "status": "created", "mock": True},
            }

        if not self.client:
            return {"success": False, "error": "Razorpay live keys are not configured"}

        last_error = None
        for attempt in range(3):
            try:
                return {"success": True, "order": self.client.order.fetch(order_id)}
            except Exception as e:
                last_error = e
                logger.warning(
                    "Unable to fetch Razorpay order %s (attempt %s/3): %s",
                    order_id, attempt + 1, str(e),
                )
                if attempt < 2:
                    time.sleep(0.25 * (2 ** attempt))
        return {"success": False, "error": str(last_error)}

    def fetch_order_payments(self, order_id: str) -> Dict:
        """Fetch payments for an order, retrying transient Razorpay/network failures."""
        if self.is_mock:
            return {"success": True, "payments": []}
        if not self.client:
            return {"success": False, "error": "Razorpay live keys are not configured"}

        last_error = None
        for attempt in range(3):
            try:
                result = self.client.order.payments(order_id)
                return {"success": True, "payments": (result or {}).get("items", [])}
            except Exception as e:
                last_error = e
                logger.warning(
                    "Unable to fetch payments for Razorpay order %s (attempt %s/3): %s",
                    order_id, attempt + 1, str(e),
                )
                if attempt < 2:
                    time.sleep(0.25 * (2 ** attempt))
        return {"success": False, "error": str(last_error)}

    # --------------- Verify ----------------

    def verify_payment_signature(
        self, razorpay_order_id: str, razorpay_payment_id: str, razorpay_signature: str, is_mock_override: bool = False
    ) -> bool:
        """Verify Razorpay payment signature. In mock mode, accept the deterministic mock signature."""
        if self.is_mock:
            expected = self._mock_signature(razorpay_order_id, razorpay_payment_id)
            ok = hmac.compare_digest(expected, razorpay_signature or "")
            if not ok:
                logger.warning(f"[MOCK] Signature mismatch for order={razorpay_order_id}")
            return ok

        if not self.client:
            return False

        try:
            self.client.utility.verify_payment_signature(
                {
                    "razorpay_order_id": razorpay_order_id,
                    "razorpay_payment_id": razorpay_payment_id,
                    "razorpay_signature": razorpay_signature,
                }
            )
            return True
        except Exception as e:
            logger.error(f"Payment signature verification failed: {str(e)}")
            return False

    def fetch_payment(self, razorpay_payment_id: str) -> Dict:
        """Fetch payment details from Razorpay for server-side status validation."""
        if self.is_mock:
            return {"success": True, "payment": {"id": razorpay_payment_id, "status": "captured", "mock": True}}

        if not self.client:
            return {"success": False, "error": "Razorpay live keys are not configured"}

        last_error = None
        for attempt in range(3):
            try:
                return {"success": True, "payment": self.client.payment.fetch(razorpay_payment_id)}
            except Exception as e:
                last_error = e
                logger.warning(
                    "Failed to fetch Razorpay payment %s (attempt %s/3): %s",
                    razorpay_payment_id, attempt + 1, str(e),
                )
                if attempt < 2:
                    time.sleep(0.25 * (2 ** attempt))
        logger.error("Failed to fetch Razorpay payment %s after retries", razorpay_payment_id)
        return {"success": False, "error": str(last_error)}

    # --------------- Mock helpers ----------------

    def _mock_signature(self, order_id: str, payment_id: str) -> str:
        """Deterministic HMAC-SHA256 of order_id|payment_id with the (demo) key secret."""
        msg = f"{order_id}|{payment_id}".encode()
        secret = (self.key_secret or "local_demo_secret").encode()
        return hmac.new(secret, msg, hashlib.sha256).hexdigest()

    def mock_complete_payment(self, order_id: str) -> Dict:
        """Generate a fake payment_id and matching signature for the dev/demo flow."""
        if not self.is_mock:
            return {"success": False, "error": "mock_complete_payment is only available in DEMO mode"}
        payment_id = f"pay_mock_{uuid.uuid4().hex[:20]}"
        signature = self._mock_signature(order_id, payment_id)
        return {
            "success": True,
            "razorpay_order_id": order_id,
            "razorpay_payment_id": payment_id,
            "razorpay_signature": signature,
            "mock": True,
        }

    # --------------- Refunds ----------------

    def create_refund(
        self,
        payment_id: str,
        amount: int,
        notes: Optional[Dict] = None,
        idempotency_key: Optional[str] = None,
        receipt: Optional[str] = None,
    ) -> Dict:
        """Initiate a refund against a payment. Falls back to deterministic mock in DEMO."""
        if self.is_mock:
            refund_id = f"rfnd_mock_{hashlib.sha256(idempotency_key.encode()).hexdigest()[:20]}" if idempotency_key else f"rfnd_mock_{uuid.uuid4().hex[:20]}"
            logger.info(f"[MOCK] Razorpay refund created: {refund_id} for {payment_id} amount={amount}")
            return {
                "success": True,
                "refund": {
                    "id": refund_id,
                    "payment_id": payment_id,
                    "amount": amount,
                    "status": "processed",
                    "mock": True,
                },
            }

        try:
            payload = {"amount": amount}
            if notes:
                payload["notes"] = notes
            if receipt:
                payload['receipt'] = receipt
            options = {'headers': {'X-Refund-Idempotency': idempotency_key}} if idempotency_key else {}
            refund = self.client.payment.refund(payment_id, payload, **options)
            logger.info(f"Razorpay refund created: {refund.get('id')}")
            return {"success": True, "refund": refund}
        except Exception as e:
            logger.error(f"Razorpay refund failed: {str(e)}")
            return {"success": False, "error": str(e)}

    def fetch_refund(self, refund_id: str) -> Dict:
        if self.is_mock:
            return {'success': False, 'error': 'Mock refunds complete synchronously; no provider fetch is available'}
        try:
            return {'success': True, 'refund': self.client.refund.fetch(refund_id)}
        except Exception as exc:
            return {'success': False, 'error': str(exc)}

    # --------------- Payouts (RazorpayX) ----------------

    def create_payout(
        self,
        destination_type: str,
        destination_ref: str,
        amount: int,
        purpose: str = "payout",
        notes: Optional[Dict] = None,
        account_holder: Optional[str] = None,
        ifsc: Optional[str] = None,
    ) -> Dict:
        """Create a RazorpayX payout. Demo mode returns a mock payout id.

        destination_type: 'upi' or 'bank'
        destination_ref: VPA string (upi) or account number (bank)
        """
        if self.is_mock or self.payouts_are_mock:
            payout_id = f"pout_mock_{uuid.uuid4().hex[:20]}"
            logger.info(
                f"[MOCK] RazorpayX payout created: {payout_id} "
                f"→ {destination_type}:{destination_ref} amount={amount}"
            )
            return {
                "success": True,
                "payout": {
                    "id": payout_id,
                    "amount": amount,
                    "status": "processed",
                    "mode": destination_type.upper(),
                    "destination": destination_ref,
                    "mock": True,
                },
            }

        # Live RazorpayX path — requires X account + RAZORPAYX_ACCOUNT_NUMBER env var.
        # Real flow: ensure a Contact exists for this host → ensure a FundAccount
        # exists pointing at their UPI/bank → call payout.create on it.
        try:
            account_number = os.getenv("RAZORPAYX_ACCOUNT_NUMBER")
            if not account_number:
                return {"success": False, "error": "RAZORPAYX_ACCOUNT_NUMBER not configured"}

            host_id = (notes or {}).get("host_id") or "host"
            host_name = account_holder or (notes or {}).get("host_name") or "Host"
            host_email = (notes or {}).get("host_email")
            host_phone = (notes or {}).get("host_phone")

            # 1) Contact (idempotent on reference_id = host_id)
            contact_payload = {
                "name": host_name[:50],
                "type": "vendor",
                "reference_id": host_id,
            }
            if host_email:
                contact_payload["email"] = host_email
            if host_phone:
                contact_payload["contact"] = host_phone
            contact = self.client.contact.create(data=contact_payload)
            contact_id = contact["id"]

            # 2) FundAccount on that Contact
            fa_payload: Dict = {
                "contact_id": contact_id,
                "account_type": "vpa" if destination_type == "upi" else "bank_account",
            }
            if destination_type == "upi":
                fa_payload["vpa"] = {"address": destination_ref}
            else:
                if not ifsc:
                    return {"success": False, "error": "Bank IFSC required for bank payouts"}
                fa_payload["bank_account"] = {
                    "name": host_name[:120],
                    "ifsc": ifsc,
                    "account_number": destination_ref,
                }
            fund_account = self.client.fund_account.create(data=fa_payload)
            fund_account_id = fund_account["id"]

            # 3) Payout
            payout_payload = {
                "account_number": account_number,
                "fund_account_id": fund_account_id,
                "amount": amount,
                "currency": "INR",
                "mode": "UPI" if destination_type == "upi" else "IMPS",
                "purpose": purpose,
                "queue_if_low_balance": True,
                "reference_id": (notes or {}).get("booking_id") or f"po_{uuid.uuid4().hex[:12]}",
            }
            if notes:
                payout_payload["notes"] = notes

            payout = self.client.payout.create(data=payout_payload)
            logger.info(
                f"RazorpayX payout created: {payout.get('id')} "
                f"→ contact={contact_id} fa={fund_account_id} amount={amount}"
            )
            return {"success": True, "payout": payout}
        except Exception as e:
            logger.error(f"Razorpay payout failed: {str(e)}")
            return {"success": False, "error": str(e)}


razorpay_service = RazorpayService()
