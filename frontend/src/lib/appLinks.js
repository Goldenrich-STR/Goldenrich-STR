// Store links for the X-Space360 mobile app (one place, used by every "Download App" button).
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.xspace360.app&pcampaignid=web_share';
// Country-neutral App Store link (opens the user's own country store).
export const APP_STORE_URL = 'https://apps.apple.com/app/x-space360/id6818530783';

export const isIosDevice = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  // iPadOS reports itself as a Mac with touch
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

// The right store for the phone that is opening the site (Android is the default).
export const storeUrlForDevice = () => (isIosDevice() ? APP_STORE_URL : PLAY_STORE_URL);

export const qrCodeFor = (url, size = 180) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}`;
