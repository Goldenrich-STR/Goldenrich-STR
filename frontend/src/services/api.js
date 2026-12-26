import axios from 'axios';

const configuredBackendUrl = (process.env.REACT_APP_BACKEND_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
const isBrowser = typeof window !== 'undefined';
const localHostnames = ['localhost', '127.0.0.1', '10.0.2.2'];
const isLocalPage = isBrowser && localHostnames.includes(window.location.hostname);
const pointsToLocalBackend = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(configuredBackendUrl);
const productionBackendUrl = isBrowser && ['x-space360.in', 'www.x-space360.in'].includes(window.location.hostname)
  ? 'https://api.x-space360.in'
  : '';
const sameOriginBackendUrl = isBrowser ? window.location.origin : '';
const emulatorBackendUrl = isBrowser && window.location.hostname === '10.0.2.2'
  ? 'http://10.0.2.2:8001'
  : '';
const defaultBackendUrl = process.env.NODE_ENV === 'development'
  ? (emulatorBackendUrl || 'http://localhost:8001')
  : (productionBackendUrl || sameOriginBackendUrl);
const BACKEND_URL = isBrowser && window.location.hostname === '10.0.2.2'
  ? 'http://10.0.2.2:8001'
  : (configuredBackendUrl && !(isBrowser && !isLocalPage && pointsToLocalBackend)
      ? configuredBackendUrl
      : defaultBackendUrl);

const apiClient = axios.create({
  baseURL: BACKEND_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// The FastAPI application exposes its routers below `/api`.  Keep the base
// URL as the server origin because a few legacy calls already include `/api`,
// then normalize every other request here.  Without this, calls such as
// `/properties/search` go to `http://localhost:8001/properties/search` and
// receive a 404 even though the data exists at `/api/properties/search`.
apiClient.interceptors.request.use((config) => {
  const url = config.url || '';
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('/api/')) {
    config.url = `/api${url}`;
  }
  return config;
});

export const getApiErrorMessage = (error, fallback = 'Something went wrong') => {
  if (error?.code === 'ECONNABORTED') {
    return 'Request timed out. Please try again.';
  }
  const detail = error?.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : item?.loc;
        return [field, item?.msg].filter(Boolean).join(': ') || fallback;
      })
      .join(' | ');
  }
  if (detail && typeof detail === 'object') {
    return detail.msg || detail.message || JSON.stringify(detail);
  }
  return detail || error?.message || fallback;
};

export { apiClient };

export const PROPERTY_IMAGE_PLACEHOLDER =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"%3E%3Cdefs%3E%3ClinearGradient id="g" x1="0" y1="0" x2="0" y2="1"%3E%3Cstop offset="0" stop-color="%23f8fafc"/%3E%3Cstop offset="1" stop-color="%23e5e7eb"/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width="1200" height="800" fill="url(%23g)"/%3E%3Crect x="430" y="300" width="340" height="200" rx="24" fill="%23ffffff" stroke="%23d1d5db" stroke-width="4"/%3E%3Ccircle cx="520" cy="370" r="34" fill="%23d1d5db"/%3E%3Cpath d="M460 470l120-105 80 70 50-45 120 80H460z" fill="%23cbd5e1"/%3E%3Ctext x="600" y="570" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="%236b7280"%3EProperty photo unavailable%3C/text%3E%3C/svg%3E';

export const loadRazorpaySdk = () => {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(false), 12000);
    const existing = document.querySelector('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => {
        window.clearTimeout(timer);
        finish(!!window.Razorpay);
      }, { once: true });
      existing.addEventListener('error', () => {
        window.clearTimeout(timer);
        finish(false);
      }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => {
      window.clearTimeout(timer);
      finish(!!window.Razorpay);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      finish(false);
    };
    document.body.appendChild(script);
  });
};

export const getImageUrl = (url) => {
  if (!url) return null;
  if (typeof url !== 'string') return null;
  const cleanUrl = url.trim().split('#')[0].trim();
  if (!cleanUrl) return null;
  if (
    cleanUrl.startsWith('/data/') ||
    cleanUrl.includes('/data/user/') ||
    cleanUrl.includes('/cache/') ||
    cleanUrl.startsWith('content://') ||
    cleanUrl.startsWith('file://') ||
    cleanUrl.startsWith('blob:')
  ) {
    return null;
  }
  url = cleanUrl;
  if (url.startsWith('http')) {
    try {
      const parsed = new URL(url);
      const isUploadUrl = parsed.pathname.startsWith('/api/uploads/');
      if (isUploadUrl) {
        return BACKEND_URL
          ? `${BACKEND_URL}${parsed.pathname}${parsed.search}`
          : `${parsed.pathname}${parsed.search}`;
      }
    } catch (e) {
      return url;
    }
    return url;
  }
  if (url.startsWith('/api/')) return `${BACKEND_URL}${url}`;
  if (url.startsWith('api/uploads/')) return `${BACKEND_URL}/${url}`;
  if (url.startsWith('uploads/')) return `${BACKEND_URL}/api/${url}`;
  if (/^[^/?#]+\.(png|jpe?g|webp|gif)(?:[?#].*)?$/i.test(url)) {
    return `${BACKEND_URL}/api/uploads/${url}`;
  }
  return url;
};

// formats the server accepts as they are; anything else (AVIF, BMP, TIFF, HEIC...) is converted to JPEG here first
const SERVER_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

const compressImageForUpload = (file) => {
  if (!file) return Promise.resolve(file);
  const extension = String(file.name || '').split('.').pop().toLowerCase();
  const needsConversion = !SERVER_IMAGE_EXTENSIONS.includes(extension);
  const looksLikeImage = file.type?.startsWith('image/') || needsConversion;
  if (!looksLikeImage || (file.type === 'image/gif' && !needsConversion)) {
    return Promise.resolve(file);
  }

  const maxBytes = 3.5 * 1024 * 1024;
  const maxDimension = 2400;
  if (file.size <= maxBytes && !needsConversion) {
    return Promise.resolve(file);
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(file);
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => resolve(file);
      image.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(image, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const safeName = file.name.replace(/\.[^.]+$/, '.jpg');
            resolve(new File([blob], safeName, { type: 'image/jpeg', lastModified: Date.now() }));
          },
          'image/jpeg',
          0.9
        );
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
};


// Add auth token to requests
apiClient.interceptors.request.use((config) => {
  if (config.url && config.url.startsWith('/') && !config.url.startsWith('/api/')) {
    config.url = `/api${config.url}`;
  }

  const token = localStorage.getItem('propnest_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle token expiration. Do not log the user out for ordinary 403/404
// resource errors such as pincode/location lookup misses.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthAttempt = error.config?.url?.startsWith('/api/auth/');
    const isSilentAuth = error.config?._silentAuth;
    const status = error.response?.status;
    if ([401, 403, 404].includes(status) && isSilentAuth) {
      localStorage.removeItem('propnest_token');
      localStorage.removeItem('propnest_user');
    } else if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem('propnest_token');
      localStorage.removeItem('propnest_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  sendOTP: (phone, purpose = 'registration') =>
    apiClient.post('/api/auth/send-otp', { phone, purpose }),
  
  verifyOTP: (phone, otp, purpose = 'registration') =>
    apiClient.post('/api/auth/verify-otp', { phone, otp, purpose }),
  
  register: (userData) =>
    apiClient.post('/api/auth/register', userData),
  
  login: (email, password) =>
    apiClient.post('/api/auth/login', { email, password }),

  adminLogin: (email, password) =>
    apiClient.post('/api/auth/admin-login', { email, password }),

  forgotPassword: (email) =>
    apiClient.post('/api/auth/forgot-password', { email }),

  resetPassword: (token, password) =>
    apiClient.post('/api/auth/reset-password', { token, password }),
};

// Holidays (festivals for the date pickers)
export const holidayAPI = {
  get: (year) => apiClient.get(`/holidays/${year}`),
};

// Property API
export const propertyAPI = {
  getPublicStats: () =>
    apiClient.get('/properties/public-stats'),

  searchProperties: (params) =>
    apiClient.get('/api/properties/search', { params }),
  
  fetchEnglishLocation: (params) =>
    apiClient.get('/properties/english-location', { params }),

  getProperty: (propertyId) =>
    apiClient.get(`/properties/${propertyId}`),

  generateDescription: (data) =>
    apiClient.post('/properties/generate-description', data),
  
  generateTitle: (data) =>
    apiClient.post('/properties/generate-title', data),
  
  createProperty: (propertyData) =>
    apiClient.post('/properties/', propertyData),

  fetchPincodeDetails: (pincode) =>
    apiClient.get(`/properties/pincode/${pincode}`),
  
  updateProperty: (propertyId, updates) =>
    apiClient.patch(`/properties/${propertyId}`, updates),

  deleteProperty: (propertyId, reason) =>
    apiClient.post(`/properties/${propertyId}/delete`, { reason }),
  
  getHostProperties: () =>
    apiClient.get('/properties/host/my-properties'),
  
  submitForVerification: (propertyId) =>
    apiClient.post(`/properties/${propertyId}/submit-verification`),

  getNearbyPlaces: (lat, lng) =>
    apiClient.get('/properties/nearby-places', { params: { latitude: lat, longitude: lng } }),

  expandUrl: (url) =>
    apiClient.get('/properties/expand-url', { params: { url } }),
};

// Subscription API
export const subscriptionAPI = {
  getListingPolicy: () => apiClient.get('/subscriptions/listing-policy'),
  getPlans: (params = {}) =>
    apiClient.get('/subscriptions/plans', { params: typeof params === 'string' ? { plan_type: params } : params }),

  createRegistrationFeeOrder: () =>
    apiClient.post('/subscriptions/registration-fee'),

  confirmRegistrationFee: (data) =>
    apiClient.post('/subscriptions/confirm-registration-fee', data),

  mockPayRegistrationFee: (orderId) =>
    apiClient.post('/subscriptions/registration-fee/mock-pay', null, {
      params: { razorpay_order_id: orderId },
    }),

  subscribe: (data) =>
    apiClient.post('/subscriptions/subscribe', data),

  confirmSubscription: (data) =>
    apiClient.post('/subscriptions/confirm-subscription', null, { params: data }),

  confirmSubscriptionUpi: (data) =>
    apiClient.post('/subscriptions/confirm-subscription-upi', data),

  mockPaySubscription: (subscriptionId, orderId) =>
    apiClient.post('/subscriptions/subscribe/mock-pay', null, {
      params: { subscription_id: subscriptionId, razorpay_order_id: orderId },
    }),

  getUserSubscriptions: () =>
    apiClient.get('/subscriptions/my-subscriptions'),

  getPaymentConfig: () =>
    apiClient.get('/bookings/payment/config'),

  updatePaymentConfig: (data) =>
    apiClient.put('/bookings/admin/payment/config', data),

  // Admin
  createPlan: (planData) =>
    apiClient.post('/subscriptions/admin/plans', null, { params: planData }),

  updatePlan: (planId, planData) =>
    apiClient.put(`/subscriptions/admin/plans/${planId}`, null, { params: planData }),

  deletePlan: (planId) =>
    apiClient.delete(`/subscriptions/admin/plans/${planId}`),

  getAdminPlans: () =>
    apiClient.get('/subscriptions/admin/plans'),

  togglePlanStatus: (planId) =>
    apiClient.patch(`/subscriptions/admin/plans/${planId}/toggle`),
};

// Upload API
export const uploadAPI = {
  uploadCMSImage: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/upload/cms-image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return {
      ...res.data,
      url: getImageUrl(res.data.url),
    };
  },
  uploadImage: async (file) => {
    const uploadFile = await compressImageForUpload(file);
    const formData = new FormData();
    formData.append('file', uploadFile);
    const res = await apiClient.post('/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return {
      ...res.data,
      url: getImageUrl(res.data.url),
    };
  },
  uploadImageFromUrl: async (url) => {
    const res = await apiClient.post('/upload/image-from-url', { url });
    return {
      ...res.data,
      url: getImageUrl(res.data.url),
    };
  },
  uploadDocument: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/upload/document', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return {
      ...res.data,
      url: getImageUrl(res.data.url),
    };
  },
  uploadVideo: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/upload/video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return {
      ...res.data,
      url: getImageUrl(res.data.url),
    };
  },
};


// Booking API
export const bookingAPI = {
  createAssistedBooking: (bookingData) => apiClient.post('/bookings/admin/assisted', bookingData),
  createBooking: (bookingData) =>
    apiClient.post('/bookings/', bookingData),
  
  confirmPayment: (data) =>
    apiClient.post('/bookings/confirm-payment', data),
  
  mockPay: (bookingId) =>
    apiClient.post(`/bookings/${bookingId}/mock-pay`),

  applyCoupon: (bookingId, couponCode) =>
    apiClient.post(`/bookings/${bookingId}/apply-coupon`, { coupon_code: couponCode }),

  getPaymentConfig: () =>
    apiClient.get('/bookings/payment/config'),

  getPricingQuote: (payload) =>
    apiClient.post('/bookings/pricing/quote', payload),

  getBookingTaxSlab: (amount = 0) =>
    apiClient.get('/bookings/tax/slab', { params: { amount } }),

  getGuestBookings: () =>
    apiClient.get('/bookings/guest/my-bookings'),
  
  getHostBookings: () =>
    apiClient.get('/bookings/host/my-bookings'),
  
  getBookingDetails: (bookingId) =>
    apiClient.get(`/bookings/${bookingId}`),

  cancelBooking: (bookingId, reason) =>
    apiClient.post(`/bookings/${bookingId}/cancel`, { reason: reason || 'Guest cancellation' }),
  cancellationPreview: (bookingId) => apiClient.get(`/bookings/${bookingId}/cancellation-preview`),
  hostCancelBooking: (bookingId, reason) => apiClient.post(`/bookings/${bookingId}/host-cancel`, { reason }),
  requestRefundReview: (bookingId, reason) => apiClient.post(`/bookings/${bookingId}/refund-review`, { reason }),

  adminGetBookings: (params = {}) =>
    apiClient.get('/admin/bookings', { params }),
};

// Calendar API
export const calendarAPI = {
  getUnitAvailability: (propertyId, params = {}) =>
    apiClient.get(`/calendar/properties/${propertyId}/unit-availability`, { params }),

  getBlockedDates: (propertyId, params = {}) =>
    apiClient.get(`/calendar/properties/${propertyId}/blocked-dates`, { params }),

  blockDates: (propertyId, payload) =>
    apiClient.post(`/calendar/properties/${propertyId}/block-dates`, payload),

  unblockDates: (blockedDateId) =>
    apiClient.delete(`/calendar/blocked-dates/${blockedDateId}`),

  getUnifiedView: (propertyId, month, year) =>
    apiClient.get(`/calendar/properties/${propertyId}/unified-view`, {
      params: { month, year },
    }),

  getPublicNightlyPrices: (propertyId, month, unitId) =>
    apiClient.get(`/v1/price-engine/public-calendar/${propertyId}`, { params: { month, ...(unitId ? { unit_id: unitId } : {}) } }),

  listExternalCalendars: (propertyId) =>
    apiClient.get(`/calendar/properties/${propertyId}/external-calendars`),

  listAllExternalCalendars: (params = {}) =>
    apiClient.get('/calendar/external-calendars/all', { params }),

  listExternalReservations: (params = {}) =>
    apiClient.get('/calendar/external-reservations', { params }),

  addExternalCalendar: (propertyId, payload) =>
    apiClient.post(`/calendar/properties/${propertyId}/external-calendars`, payload),

  syncExternalCalendar: (calendarId) =>
    apiClient.post(`/calendar/external-calendars/${calendarId}/sync`),

  removeExternalCalendar: (calendarId) =>
    apiClient.delete(`/calendar/external-calendars/${calendarId}`),

  getICalExportUrl: (propertyId) => {
    const token = localStorage.getItem('propnest_token');
    return {
      url: `${BACKEND_URL}/api/calendar/properties/${propertyId}/ical-export`,
      token,
    };
  },

  getICalFeedUrl: (propertyId) =>
    apiClient.get(`/calendar/properties/${propertyId}/ical-feed-url`),

  getICalFeedUrls: (propertyIds) =>
    apiClient.post('/calendar/properties/ical-feed-urls', { property_ids: propertyIds }),

  rotateICalFeedUrl: (propertyId) =>
    apiClient.post(`/calendar/properties/${propertyId}/ical-feed-url/rotate`),

  downloadICal: async (propertyId) => {
    const response = await apiClient.get(
      `/calendar/properties/${propertyId}/ical-export`,
      { responseType: 'blob' }
    );
    return response;
  },
};

// Verification Workflow API — Phase 14
// Centralized so every dashboard sends JSON bodies (never query strings).
// State machine:
//   draft -> pending_verification (host submitForVerification)
//   pending_verification -> under_review (broker submitVisit)
//   under_review (rm_approved=true) -> live (admin approve)
//   under_review -> rejected (admin reject) | draft (rm reject -> resubmit)
export const verificationAPI = {
  dashboardSummary: () =>
    apiClient.get('/verification-cases/dashboard-summary'),

  listCases: (stage) =>
    apiClient.get('/verification-cases', { params: stage ? { stage } : {} }),

  myLeads: () =>
    apiClient.get('/verification-cases/my-leads'),

  listDocumentQueue: (stage) =>
    apiClient.get('/verification-cases/document-queue', { params: stage ? { stage } : {} }),

  getCase: (verificationId) =>
    apiClient.get(`/verification-cases/${verificationId}`),

  scheduleCase: (payload) =>
    apiClient.post('/verification-cases/schedule', payload),

  startCase: (verificationId) =>
    apiClient.post(`/verification-cases/${verificationId}/start`),

  saveCallOutcome: (verificationId, payload) =>
    apiClient.post(`/verification-cases/${verificationId}/call`, payload),

  saveHostLeadCallOutcome: (hostId, payload) =>
    apiClient.post(`/verification-cases/host-leads/${hostId}/call`, payload),

  startLocalAdbCall: (payload) =>
    apiClient.post('/verification-cases/local-adb/dial', payload),

  getCaseActivity: (verificationId) =>
    apiClient.get(`/verification-cases/${verificationId}/activity`),

  startVideoRecording: (verificationId, payload) =>
    apiClient.post(`/verification-cases/${verificationId}/recording/start`, payload),

  stopVideoRecording: (verificationId) =>
    apiClient.post(`/verification-cases/${verificationId}/recording/stop`),

  resetVideoRecording: (verificationId) =>
    apiClient.post(`/verification-cases/${verificationId}/recording/reset`),

  saveTelecallerChecklist: (verificationId, payload) =>
    apiClient.patch(`/verification-cases/${verificationId}/telecaller-checklist`, payload),

  telecallerDecision: (verificationId, payload) =>
    apiClient.post(`/verification-cases/${verificationId}/telecaller-decision`, payload),

  saveBmChecklist: (verificationId, payload) =>
    apiClient.patch(`/verification-cases/${verificationId}/bm-checklist`, payload),

  bmDecision: (verificationId, payload) =>
    apiClient.post(`/verification-cases/${verificationId}/bm-decision`, payload),

  adminDecision: (verificationId, payload) =>
    apiClient.post(`/verification-cases/${verificationId}/admin-decision`, payload),

  reviewHostDocument: (hostId, documentType, payload) =>
    apiClient.post(`/verification-cases/document-queue/${hostId}/documents/${documentType}/decision`, payload),
  uploadReplacementHostDocument: (hostId, documentType, payload) =>
    apiClient.post(`/verification-cases/document-queue/${hostId}/documents/${documentType}/replacement`, payload),

  submitHostDocumentVerification: (hostId, payload) =>
    apiClient.post(`/verification-cases/document-queue/${hostId}/submit`, payload),

  // Broker
  listBrokerTasks: (status_filter) =>
    apiClient.get('/broker/verifications', {
      params: status_filter ? { status_filter } : {},
    }),

  submitVisit: (propertyId, payload) =>
    apiClient.post(`/broker/verifications/${propertyId}/submit`, payload),

  // Employee (RM)
  listPendingReviews: () => apiClient.get('/employee/verifications/pending'),

  listReviewHistory: () => apiClient.get('/employee/verifications/history'),

  getVerificationDetails: (verificationId) =>
    apiClient.get(`/employee/verifications/${verificationId}`),

  rmApprove: (verificationId, remarks = '') =>
    apiClient.post(`/employee/verifications/${verificationId}/approve`, { remarks }),

  rmReject: (verificationId, reason) =>
    apiClient.post(`/employee/verifications/${verificationId}/reject`, { reason }),

  exportVerificationReport: (verificationId) =>
    apiClient.get(`/employee/verifications/${verificationId}/export-report`, {
      responseType: 'blob'
    }),

  // Admin (final approval)
  listAwaitingFinalApproval: () =>
    apiClient.get('/admin/properties/awaiting-final-approval'),

  listPendingForAdmin: () => apiClient.get('/admin/properties/pending-verification'),

  adminApprove: (propertyId, payload) =>
    apiClient.post(`/admin/properties/${propertyId}/approve`, payload),

  adminReject: (propertyId, reason) =>
    apiClient.post(`/admin/properties/${propertyId}/reject`, { reason }),
};

// Account / Ledger / Payouts / Refunds — Phase 15
export const accountAPI = {
  // Admin
  overview: () => apiClient.get('/admin/account/overview'),
  mrrChart: (months = 6) =>
    apiClient.get('/admin/account/mrr-chart', { params: { months } }),
  topHosts: (limit = 10) =>
    apiClient.get('/admin/account/top-hosts', { params: { limit } }),
  listTransactions: (params = {}) =>
    apiClient.get('/admin/account/transactions', { params }),
  shareInvoice: (transactionId, channel) =>
    apiClient.post(`/admin/account/transactions/${transactionId}/share-invoice`, { channel }),
  exportTransactionsCsvUrl: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return `${BACKEND_URL}/api/admin/account/transactions/export-csv${qs ? `?${qs}` : ''}`;
  },
  downloadTransactionsCsv: async (params = {}) => {
    const res = await apiClient.get('/admin/account/transactions/export-csv', {
      params,
      responseType: 'blob',
    });
    return res;
  },
  listPayouts: (params = {}) =>
    apiClient.get('/admin/account/payouts', { params }),
  processPayout: (payoutId) =>
    apiClient.post(`/admin/account/payouts/${payoutId}/process`, {}),
  processAllEligible: () =>
    apiClient.post('/admin/account/payouts/process-eligible'),
  sweepEligibility: () =>
    apiClient.post('/admin/account/payouts/sweep-eligibility'),
  runAutoPayout: () =>
    apiClient.post('/admin/account/payouts/run-auto'),
  autoPayoutStatus: () =>
    apiClient.get('/admin/account/payouts/auto-status'),
  listRefunds: (params = {}) =>
    apiClient.get('/admin/account/refunds', { params }),
  initiateRefund: (bookingId, payload) =>
    apiClient.post(`/admin/account/refunds/${bookingId}`, payload),
  refundPolicyPreview: (checkInDate, totalAmount) =>
    apiClient.get('/admin/account/refunds/policy-preview', {
      params: { check_in_date: checkInDate, total_amount: totalAmount },
    }),

  // Host
  getHostPayoutPreference: () => apiClient.get('/host/payout-preference'),
  updateHostPayoutPreference: (payload) =>
    apiClient.put('/host/payout-preference', payload),
  listMyPayouts: (payoutStatus) =>
    apiClient.get('/host/payouts', {
      params: payoutStatus ? { payout_status: payoutStatus } : {},
    }),
  submitHostVerification: (payload) =>
    apiClient.post('/host/submit-verification', payload),
  saveDraftDocument: (payload) =>
    apiClient.patch('/host/kyc/documents/draft', payload),
  deleteRejectedDraftDocument: (documentType) =>
    apiClient.delete(`/host/kyc/documents/draft/${documentType}`),
  saveDraftAgreement: (payload) =>
    apiClient.patch('/host/kyc/agreement/draft', payload),

  // Broker-Owner KYC Management
  getOwnerKYC: (ownerId) =>
    apiClient.get(`/broker/owner/${ownerId}/kyc`),
  saveOwnerDraftDocument: (ownerId, payload) =>
    apiClient.patch(`/broker/owner/${ownerId}/kyc/documents/draft`, payload),
  deleteOwnerRejectedDraftDocument: (ownerId, documentType) =>
    apiClient.delete(`/broker/owner/${ownerId}/kyc/documents/draft/${documentType}`),
  saveOwnerDraftAgreement: (ownerId, payload) =>
    apiClient.patch(`/broker/owner/${ownerId}/kyc/agreement/draft`, payload),
  submitOwnerVerification: (ownerId, payload) =>
    apiClient.post(`/broker/owner/${ownerId}/submit-verification`, payload),
};

// Reviews & Ratings — Phase 18
export const reviewAPI = {
  listForProperty: (propertyId, params = {}) =>
    apiClient.get(`/properties/${propertyId}/reviews`, { params }),
  eligibility: (bookingId) =>
    apiClient.get(`/bookings/${bookingId}/review-eligibility`),
  submit: (bookingId, payload) =>
    apiClient.post(`/bookings/${bookingId}/review`, payload),
  hostRespond: (reviewId, response) =>
    apiClient.post(`/reviews/${reviewId}/host-response`, { response }),
  listHostReviews: () => apiClient.get('/host/reviews'),
  listMyReviews: () => apiClient.get('/guest/my-reviews'),
};

// CMS API
export const cmsAPI = {
  getLandingPage: () => apiClient.get('/cms/landing-page'),
  getSupportPage: () => apiClient.get('/cms/support-page'),
  submitContactForm: (payload) => apiClient.post('/cms/contact', payload),
  getAdminContent: (page) => apiClient.get('/cms/admin/content', { params: page ? { page } : {} }),
  updateContent: (contentId, payload) => apiClient.patch(`/cms/admin/content/${contentId}`, payload),
  createContent: (payload) => apiClient.post('/cms/admin/content', payload?.content_data || {}, {
    params: {
      page: payload?.page,
      section: payload?.section,
      content_type: payload?.content_type,
    },
  }),
  deleteContent: (contentId) => apiClient.delete(`/cms/admin/content/${contentId}`),
  getContactMessages: (params) => apiClient.get('/cms/admin/contact-messages', { params }),
  updateContactMessage: (id, payload) => apiClient.patch(`/cms/admin/contact-messages/${id}`, payload),
  generateBlog: (payload) => apiClient.post('/cms/admin/generate-blog', payload),
};

export const supportTicketAPI = {
  createTicket: (payload) => apiClient.post('/support-tickets', payload),
  getMyTickets: () => apiClient.get('/support-tickets/my'),
  getAdminTickets: (params = {}) => apiClient.get('/support-tickets/admin', { params }),
  updateTicket: (ticketId, payload) => apiClient.patch(`/support-tickets/admin/${ticketId}`, payload),
};

// Coupon API
export const couponAPI = {
  createCoupon: (data) => apiClient.post('/coupons/', data),
  listCoupons: () => apiClient.get('/coupons/'),
  getPropertyCoupons: (propertyId) => apiClient.get(`/coupons/property/${propertyId}`),
  getSubscriptionCoupons: (params = {}) => apiClient.get('/coupons/subscription', { params }),
  toggleCouponStatus: (couponId) => apiClient.patch(`/coupons/admin/${couponId}/toggle`),
  updateCoupon: (couponId, data) => apiClient.put(`/coupons/admin/${couponId}`, data),
  deleteCoupon: (couponId) => apiClient.delete(`/coupons/admin/${couponId}`),
};

// Admin API
export const adminAPI = {
  getSearchLogs: (params) => apiClient.get('/admin/search-logs', { params }),
  getDeletedProperties: (params = {}) =>
    apiClient.get('/admin/properties/deleted', { params }),
  permanentlyDeleteProperty: (propertyId, confirmation) =>
    apiClient.post(`/admin/properties/deleted/${propertyId}/permanent-delete`, { confirmation }),
  downloadUsersCsv: async (params = {}) => {
    const res = await apiClient.get('/admin/users/export-csv', {
      params,
      responseType: 'blob',
    });
    return res;
  },
};

// AI Voice Calling Agent API
export const aiCallAPI = {
  getMyCalls: () => apiClient.get('/ai-calls/my-calls'),
  getAllCalls: () => apiClient.get('/ai-calls/all-calls'),
  getAgents: () => apiClient.get('/ai-calls/agents'),
  createAgent: (data) => apiClient.post('/ai-calls/agents', data),
  activateAgent: (agentId) => apiClient.patch(`/ai-calls/agents/${agentId}/active`),
  deleteAgent: (agentId) => apiClient.delete(`/ai-calls/agents/${agentId}`),
};

// Pricing API
export const pricingAPI = {
  getRules: () => apiClient.get('/pricing/rules'),
  saveRules: (rules) => apiClient.post('/pricing/rules', rules),
  getProperties: () => apiClient.get('/pricing/properties'),
  previewPricing: (propertyIds, rules, targetTypes) => apiClient.post('/pricing/preview', { property_ids: propertyIds, rules, target_types: targetTypes }),
  applyPricing: (propertyIds, rules, targetTypes) => apiClient.post('/pricing/apply', { property_ids: propertyIds, rules, target_types: targetTypes }),
  toggleRulesStatus: (propertyId, status) => apiClient.post('/pricing/toggle-status', { property_id: propertyId, status }),
  toggleRulesStatusBatch: (propertyIds, status) => apiClient.post('/pricing/toggle-status-batch', { property_ids: propertyIds, status }),
  manualOverride: (propertyId, basePrice) => apiClient.post('/pricing/manual-override', { property_id: propertyId, base_price: basePrice }),
  getHistory: () => apiClient.get('/pricing/history'),
};

export default apiClient;
