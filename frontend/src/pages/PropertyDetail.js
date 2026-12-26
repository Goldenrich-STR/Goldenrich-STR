import AdminBookingCustomerDialog from '../components/admin/AdminBookingCustomerDialog';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { propertyAPI, calendarAPI, bookingAPI, reviewAPI, getImageUrl, apiClient, couponAPI, PROPERTY_IMAGE_PLACEHOLDER } from '../services/api';
import SEO from '../components/SEO';
import { SeriesRibbon } from '../components/PropertyBadges';
import { ShowcaseCard } from './LandingPage';
import { UnitCards, getPropertyUnits } from '../components/PropertyUnits';
import LegalLinks from '../components/LegalLinks';
import DateRangePicker from '../components/ui/DateRangePicker';
import { buildStaySummary } from '../lib/staySummary';
import { previewQuoteDates, eventVenuePricePerUnit } from '../utils/propertyPreviewPricing';
import { formatCategoryLabel, formatPropertyTypeLabel, formatDisplayLabel, formatReadableText, formatPropertyDescription, formatAmenityLabel, getAmenityIcon, formatAddress } from '../lib/displayLabels';
import { saveRecentlyVisitedProperty } from '../lib/recentlyVisitedProperties';
import ShareDropdown from '../components/ShareDropdown';
import { getPropertySlug, extractPropertyId, getPropertyUrl } from '../lib/propertySlug';
import { getSeoUrlForFilters } from '../lib/seoRoutes';
import {
  Crown,
  Building2,
  MapPin,
  Star,
  Wifi,
  Wind,
  Car,
  Utensils,
  ChefHat,
  Waves,
  Dumbbell,
  Tv,
  Flame,
  Coffee,
  Printer,
  Shield,
  ShieldCheck,
  CheckCircle2,
  Calendar as CalendarIcon,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CreditCard,
  Zap,
  Users,
  Grid,
  X,
  Camera,
  Sparkles,
  Tag,
  Lock,
  Minus,
  Plus,
  Heart,
  Share2,
  Phone,
  Percent,
  Search,
  Bath,
  BadgeCheck,
  PawPrint,
  Baby,
  Mountain,
  Laptop,
  PartyPopper,
  UtensilsCrossed,
} from 'lucide-react';

const PROPERTY_IMAGE_FALLBACK = PROPERTY_IMAGE_PLACEHOLDER;



const SITE_URL = 'https://x-space360.in';

const formatListingTime = (value) => {
  if (!value) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw;
  const hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutes} ${suffix}`;
};

const timeToMinutes = (value) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 24 || minutes < 0 || minutes > 59 || (hours === 24 && minutes !== 0)) return null;
  return (hours * 60) + minutes;
};

const minutesToTime = (minutes) => {
  const boundedMinutes = Math.max(0, Math.min(24 * 60, minutes));
  const hours = Math.floor(boundedMinutes / 60);
  const mins = boundedMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
};

const HOURLY_START_OPTIONS = Array.from({ length: 24 }, (_, hour) => minutesToTime(hour * 60));
const HOURLY_END_OPTIONS = Array.from({ length: 24 }, (_, index) => minutesToTime((index + 1) * 60));

const formatHourlyOption = (time) => {
  if (time === '24:00') return '12:00 AM';
  const minutes = timeToMinutes(time);
  if (minutes === null) return time;
  const hours = Math.floor(minutes / 60);
  const displayHour = hours % 12 || 12;
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${String(displayHour).padStart(2, '0')}:00 ${suffix}`;
};

const getHourlyPeriod = (time) => {
  const minutes = timeToMinutes(time);
  const hours = minutes === 24 * 60 ? 0 : Math.floor((minutes || 0) / 60);
  if (hours >= 5 && hours < 12) return 'Morning';
  if (hours >= 12 && hours < 17) return 'Afternoon';
  if (hours >= 17 && hours < 21) return 'Evening';
  return 'Night';
};

const HourlyTimeDropdown = ({ label, value, options, open, align = 'left', onToggle, onChange, onClose }) => (
  <div className="relative min-w-0">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={`w-full rounded-xl border bg-white px-3 py-2.5 text-left transition-all ${open ? 'border-terracotta ring-2 ring-terracotta/10' : 'border-gray-200 hover:border-terracotta/50'}`}
    >
      <span className="mb-1 block text-[8px] font-bold uppercase tracking-widest text-charcoal-muted">{label}</span>
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold text-charcoal">{formatHourlyOption(value)}</span>
          <span className="block text-[8px] font-bold uppercase tracking-wider text-terracotta">{getHourlyPeriod(value)}</span>
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-charcoal-muted transition-transform ${open ? 'rotate-180 text-terracotta' : ''}`} />
      </span>
    </button>
    {open && (
      <>
        <button type="button" aria-label="Close time selector" className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
        <div className={`absolute top-full z-50 mt-2 w-56 rounded-2xl border border-gray-100 bg-white p-2 shadow-[0_18px_45px_rgba(15,23,42,0.18)] ${align === 'right' ? 'right-0' : 'left-0'}`}>
          <div className="mb-2 flex items-center justify-between px-2 pt-1">
            <span className="text-[9px] font-bold uppercase tracking-widest text-charcoal-muted">{label}</span>
            <span className="text-[9px] font-bold text-terracotta">{options.length} options</span>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {['Morning', 'Afternoon', 'Evening', 'Night'].map((period) => {
              const periodOptions = options.filter((time) => getHourlyPeriod(time) === period);
              if (periodOptions.length === 0) return null;
              return (
                <div key={period}>
                  <div className="sticky top-0 z-10 mb-1 rounded-md bg-stone px-2 py-1 text-[8px] font-bold uppercase tracking-[0.16em] text-charcoal-muted">
                    {period}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {periodOptions.map((time) => {
                      const selected = value === time;
                      return (
                        <button
                          key={time}
                          type="button"
                          onClick={() => onChange(time)}
                          className={`rounded-lg px-2.5 py-2 text-left text-[11px] font-bold transition-colors ${selected ? 'bg-charcoal text-white shadow-sm' : 'text-charcoal hover:bg-stone'}`}
                        >
                          {formatHourlyOption(time)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    )}
  </div>
);

const formatExtraPersonPrice = (value) => {
  const amount = Number(value || 0);
  if (!amount) return null;
  const displayAmount = amount >= 500 ? Math.round(amount / 100) * 100 : Math.round(amount);
  return `Rs ${displayAmount.toLocaleString('en-IN')}`;
};

const normalizeListedExtraGuestPrice = (value) => {
  const amount = Number(value || 0);
  if (!amount) return 0;
  return amount >= 500 ? Math.round(amount / 100) * 100 : Math.round(amount);
};

const toAbsoluteSiteUrl = (value) => {
  if (!value) return null;
  const cleanValue = String(value).split('#')[0].trim();
  if (!cleanValue) return null;
  if (/^https?:\/\//i.test(cleanValue)) return cleanValue;
  if (cleanValue.startsWith('/api/')) return `${SITE_URL}${cleanValue}`;
  if (cleanValue.startsWith('api/')) return `${SITE_URL}/${cleanValue}`;
  if (cleanValue.startsWith('/uploads/')) return `${SITE_URL}/api${cleanValue}`;
  if (cleanValue.startsWith('uploads/')) return `${SITE_URL}/api/${cleanValue}`;
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(cleanValue)) {
    return `${SITE_URL}/api/uploads/${cleanValue.replace(/^\/+/, '')}`;
  }
  return `${SITE_URL}/${cleanValue.replace(/^\/+/, '')}`;
};

const getBhkTypeLabel = (category, bhkType, maxGuests) => {
  if (!bhkType) return null;
  if (category === 'commercial') {
    switch (bhkType.toLowerCase()) {
      case 'small': return 'Small (under 500 sqft)';
      case 'medium': return 'Medium (500-2000 sqft)';
      case 'large': return 'Large (2000-5000 sqft)';
      case 'extra_large': return 'Extra Large (5000+ sqft)';
      case 'custom': return 'Custom Size';
      default: return formatDisplayLabel(bhkType);
    }
  }
  if (category === 'event_venue') {
    const configuredGuests = Number(maxGuests);
    const guestsText = configuredGuests > 0 ? `up to ${configuredGuests} guests` : null;
    switch (bhkType.toLowerCase()) {
      case 'small_event': return `Mini (${guestsText || 'up to 50 guests'})`;
      case 'medium_event': return `Standard (${guestsText || '50-200 guests'})`;
      case 'large_event': return `Grand (${guestsText || '200-500 guests'})`;
      case 'mega_event': return `Mega (${guestsText || '500+ guests'})`;
      default: return formatDisplayLabel(bhkType);
    }
  }
  return formatDisplayLabel(bhkType);
};

const MONTH_NAMES_LOCALIZED = {
  en: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ],
  hi: [
    'जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
    'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'
  ],
  mr: [
    'जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून',
    'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'
  ]
};

const WEEKDAYS_LOCALIZED = {
  en: ['SUN','MON','TUE','WED','THU','FRI','SAT'],
  hi: ['रवि','सोम','मंगल','बुध','गुरु','शुक्र','शनि'],
  mr: ['रवि','सोम','मंगळ','बुध','गुरु','शुक्र','शनि']
};

const formatVenuePolicyValue = (key, val) => {
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (val === null || val === undefined) return '';

  const value = String(val).trim();
  if (!value) return '';

  if (['taxes', 'advance'].includes(key)) {
    return value.endsWith('%') ? value : `${value}%`;
  }

  return val;
};

const readPercent = (value, fallback) => {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const parsed = Number(String(value).replace('%', '').trim());
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return fallback;
  return parsed;
};


const TRANSLATIONS = {
  en: {
    back: 'Back',
    signOut: 'Sign Out',
    loadingProperty: 'Loading property…',
    propertyNotFound: 'Property not found',
    instant: 'Instant',
    reviewsCount: 'Reviews',
    photos: 'Photos',
    showAllPhotos: 'Show all photos',
    hostedBy: 'Hosted by {name}',
    superhost: 'Superhost',
    joined: 'Joined {year}',
    contactHost: 'Contact Host',
    type: 'Type',
    area: 'Area',
    config: 'Config',
    status: 'Status',
    verified: 'Verified',
    aboutThisSpace: 'About this space',
    essentialAmenities: 'Essential Amenities',
    availability: 'Availability',
    available: 'Available',
    unavailable: 'Unavailable',
    selected: 'Selected',
    reviews: 'Guest Reviews',
    similarProperties: 'Similar Properties in {city}',
    overallRating: 'Overall Rating',
    noReviews: 'No reviews yet. Be the first to share your stay.',
    verifiedGuest: 'Verified Guest',
    hour: 'hr',
    week: 'week',
    month: 'month',
    day: 'day',
    night: 'night',
    rapidBook: 'Instant Booking',
    instant: 'Instant Booking',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    totalGuests: 'Total Guests',
    maxGuests: 'Max {count}',
    holdingSpot: 'HOLDING SPOT...',
    reserveNow: 'BOOK NOW',
    requestBooking: 'REQUEST BOOKING',
    totalAmount: 'TOTAL AMOUNT',
    securedByProtection: 'Secured booking. You won\'t be charged until the host accepts your request.',
    photoTour: 'Photo Tour',
    inLabel: 'In',
    outLabel: 'Out',
    cleanliness: 'Cleanliness',
    communication: 'Communication',
    value: 'Value',
    accuracy: 'Accuracy',
    premiumServiceFee: 'Premium Service Fee',
    taxesGST: 'Taxes & GST',
  },
  hi: {
    back: 'वापस',
    signOut: 'साइन आउट',
    loadingProperty: 'संपत्ति लोड हो रही है…',
    propertyNotFound: 'संपत्ति नहीं मिली',
    instant: 'त्वरित',
    reviewsCount: 'समीक्षाएं',
    photos: 'तस्वीरें',
    showAllPhotos: 'सभी तस्वीरें दिखाएं',
    hostedBy: '{name} द्वारा होस्ट किया गया',
    superhost: 'सुपरहोस्ट',
    joined: 'जुड़े {year}',
    contactHost: 'होस्ट से संपर्क करें',
    type: 'प्रकार',
    area: 'क्षेत्रफल',
    config: 'कॉन्फ़िगरेशन',
    status: 'स्थिति',
    verified: 'सत्यापित',
    aboutThisSpace: 'इस स्थान के बारे में',
    essentialAmenities: 'आवश्यक सुविधाएं',
    availability: 'उपलब्धता',
    available: 'उपलब्ध',
    unavailable: 'अनुपलब्ध',
    selected: 'चयनित',
    reviews: 'अतिथि समीक्षाएं',
    similarProperties: '{city} में समान संपत्तियां',
    overallRating: 'कुल रेटिंग',
    noReviews: 'अभी तक कोई समीक्षा नहीं है। रहने का अनुभव साझा करने वाले पहले व्यक्ति बनें।',
    verifiedGuest: 'सत्यापित अतिथि',
    hour: 'घंटा',
    week: 'सप्ताह',
    month: 'महीना',
    day: 'दिन',
    night: 'रात',
    rapidBook: 'तत्काळ बुकिंग',
    instant: 'तत्काळ बुकिंग',
    checkIn: 'चेक-इन',
    checkOut: 'चेक-out',
    totalGuests: 'कुल अतिथि',
    maxGuests: 'अधिकतम {count}',
    holdingSpot: 'स्थान आरक्षित किया जा रहा है...',
    reserveNow: 'अभी बुक करें',
    requestBooking: 'बुकिंग का अनुरोध करें',
    totalAmount: 'कुल राशि',
    securedByProtection: 'सुरक्षित बुकिंग। होस्ट द्वारा आपका अनुरोध स्वीकार करने तक आपसे कोई शुल्क नहीं लिया जाएगा।',
    photoTour: 'फोटो टूर',
    inLabel: 'चेक इन',
    outLabel: 'चेक आउट',
    cleanliness: 'स्वच्छता',
    communication: 'संवाद',
    value: 'मूल्य',
    accuracy: 'अचूकता',
    premiumServiceFee: 'प्रीमियम सेवा शुल्क',
    taxesGST: 'कर और जीएसटी',
  },
  mr: {
    back: 'मागे',
    signOut: 'साइन आउट',
    loadingProperty: 'जागा लोड होत आहे…',
    propertyNotFound: 'जागा सापडली नाही',
    instant: 'झटपट',
    reviewsCount: 'पुनरावलोकने',
    photos: 'फोटो',
    showAllPhotos: 'सर्व फोटो दाखवा',
    hostedBy: '{name} द्वारे होस्ट केलेले',
    superhost: 'सुपरहोस्ट',
    joined: 'नोंदणी {year}',
    contactHost: 'होस्टशी संपर्क साधा',
    type: 'प्रकार',
    area: 'क्षेत्रफळ',
    config: 'कॉन्फिग्रेशन',
    status: 'स्थिती',
    verified: 'व्हेरिफाईड',
    aboutThisSpace: 'या जागेबद्दल',
    essentialAmenities: 'आवश्यक सोयी-सुविधा',
    availability: 'उपलब्धता',
    available: 'उपलब्ध',
    unavailable: 'अनुपलब्ध',
    selected: 'निवडलेले',
    reviews: 'अतिथी पुनरावलोकने',
    similarProperties: '{city} मधील तत्सम जागा',
    overallRating: 'एकूण रेटिंग',
    noReviews: 'अद्याप पुनरावलोकने नाहीत. पुनरावलोकन लिहिणारे पहिले व्हा.',
    verifiedGuest: 'व्हेरिफाईड अतिथी',
    hour: 'तास',
    week: 'आठवडा',
    month: 'महिना',
    day: 'दिवस',
    night: 'रात्र',
    rapidBook: 'झटपट बुकिंग',
    instant: 'झटपट बुकिंग',
    checkIn: 'चेक-इन',
    checkOut: 'चेक-out',
    totalGuests: 'एकूण अतिथी',
    maxGuests: 'कमाल {count}',
    holdingSpot: 'आरक्षित होत आहे...',
    reserveNow: 'आताच बुक करा',
    requestBooking: 'बुकिंगसाठी विनंती करा',
    totalAmount: 'एकूण रक्कम',
    securedByProtection: 'सुरक्षित बुकिंग. होस्टने तुमची विनंती स्वीकारेपर्यंत तुमच्याकडून कोणतेही शुल्क आकारले जाणार नाही.',
    photoTour: 'फोटो टूर',
    inLabel: 'चेक इन',
    outLabel: 'चेक आउट',
    cleanliness: 'स्वच्छता',
    communication: 'संपर्क',
    value: 'किंमत',
    accuracy: 'अचूकता',
    premiumServiceFee: 'प्रीमियम सेवा शुल्क',
    taxesGST: 'कर आणि जीएसटी',
  }
};

function toISO(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildMonthMatrix(year, month) {
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const startWeekDay = firstDay.getDay();
  const daysInMonth = lastDay.getDate();
  const cells = [];
  for (let i = 0; i < startWeekDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month - 1, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function dateInRange(iso, startISO, endISO) {
  return iso >= startISO && iso <= endISO;
}

const ReviewForm = ({ user, propertyId, t, setProperty, onSuccess }) => {
  const [subRatings, setSubRatings] = useState({
    cleanliness: 0,
    communication: 0,
    check_in: 0,
    accuracy: 0,
    location: 0,
    value: 0
  });
  const [reviewComment, setReviewComment] = useState('');

  const submitReview = async () => {
    if (!user) return alert('Please login to submit a review');
    try {
      const vals = Object.values(subRatings);
      const avgRating = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (avgRating === 0) return alert('Please select a rating before submitting');
      const res = await apiClient.post(`/properties/${propertyId}/reviews`, { rating: avgRating, comment: reviewComment });
      setProperty(prev => ({...prev, rating: res.data.new_rating, review_count: res.data.review_count}));
      alert('Review submitted successfully!');
      setReviewComment('');
      if (onSuccess) onSuccess();
    } catch (e) {
      alert(e.response?.data?.detail || 'Failed to submit review');
    }
  };

  if (!user || user.role !== 'guest') return null;

  return (
    <div className="mb-12 bg-white p-8 md:p-10 rounded-3xl border border-gray-100 shadow-premium animate-fade-in relative overflow-hidden">
      <div className="absolute top-0 right-0 w-64 h-64 bg-terracotta/5 rounded-full blur-3xl -mr-20 -mt-20"></div>
      <h3 className="text-2xl font-bold tracking-tight text-charcoal mb-8 tracking-tight relative z-10">Leave a Review</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6 mb-10 relative z-10">
        {Object.entries(subRatings).map(([key, val]) => (
          <div key={key} className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-stone/80 p-4 sm:p-5 rounded-2xl border border-sand-100 hover:border-terracotta/30 transition-all duration-300 hover:shadow-sm gap-2 sm:gap-0">
            <span className="text-xs font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">{t(key) || key.replace('_', ' ')}</span>
            <div className="flex space-x-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star 
                  key={n} 
                  onClick={() => setSubRatings(prev => ({ ...prev, [key]: n }))}
                  className={`w-5 h-5 cursor-pointer transform hover:scale-[1.03] active:scale-95 transition-transform ${n <= val ? 'fill-amber-400 text-amber-400 drop-shadow-sm' : 'text-sand-200 hover:text-sand-300'}`} 
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <textarea 
        value={reviewComment}
        onChange={(e) => setReviewComment(e.target.value)}
        placeholder="Share details of your own experience at this property..."
        className="w-full p-6 bg-stone/80 border border-gray-100 rounded-3xl mb-8 text-sm font-medium text-charcoal focus:outline-none focus:border-terracotta focus:ring-2 focus:ring-terracotta/20 transition-all shadow-sm relative z-10 placeholder:text-sand-400"
        rows={4}
      />
      <div className="flex justify-end relative z-10">
        <button onClick={submitReview} className="btn-primary py-4 px-10 text-sm font-bold tracking-tight tracking-widest shadow-premium hover:shadow-premium hover:-translate-y-1 transition-all duration-300">
          Submit Review
        </button>
      </div>
    </div>
  );
};

const getYouTubeEmbedUrl = (url) => {
  if (!url) return '';
  let match = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/);
  if (match) {
    return `https://www.youtube.com/embed/${match[1]}`;
  }
  match = url.match(/v=([a-zA-Z0-9_-]+)/);
  if (match) {
    return `https://www.youtube.com/embed/${match[1]}`;
  }
  match = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (match) {
    return `https://www.youtube.com/embed/${match[1]}`;
  }
  if (url.includes('youtube.com/embed/')) {
    return url;
  }
  return '';
};

/** Thumbnail with a play button; the video plays right here after one tap. Links that are not YouTube open in a new tab. */
const VideoTour = ({ url, vertical = false }) => {
  const [playing, setPlaying] = useState(false);
  const embed = getYouTubeEmbedUrl(url);
  const videoId = (embed.match(/embed\/([a-zA-Z0-9_-]+)/) || [])[1];
  if (!embed || !videoId) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#fbf1d6] via-[#fcf9ef] to-[#e1efe6] px-6 text-center text-charcoal" style={{ textDecoration: 'none' }}>
        <span className="grid h-12 w-12 place-items-center rounded-full border border-gray-300 bg-white"><Camera className="h-5 w-5" strokeWidth={1.5} /></span>
        <span className="text-[14px] font-semibold">Watch the video tour</span>
        <span className="text-[12px] text-gray-600">Opens in a new tab</span>
      </a>
    );
  }
  if (playing) {
    return (
      <iframe
        src={`${embed}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
        title="Property video"
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="h-full w-full"
      />
    );
  }
  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label="Play video" className="group relative block h-full w-full overflow-hidden !transform-none">
      <img
        src={`https://i.ytimg.com/vi/${videoId}/${vertical ? 'hqdefault' : 'maxresdefault'}.jpg`}
        alt=""
        className={`h-full w-full object-cover transition duration-500 ${vertical ? 'scale-[1.35] group-hover:scale-[1.45]' : 'group-hover:scale-105'}`}
        loading="lazy"
        onError={(event) => {
          if (!event.currentTarget.dataset.fallback) {
            event.currentTarget.dataset.fallback = '1';
            event.currentTarget.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          }
        }}
      />
      <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
      <span className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 shadow-lg transition group-hover:scale-110">
        <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7 text-charcoal" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
      </span>
    </button>
  );
};

const BOOKING_INTENT_KEY = 'xspace360_booking_intent';

/** Amenity shown the way booking sites do: a thin outlined circle with the icon, and the name underneath or beside it. */
const AmenityBadge = ({ icon: Icon, label, stacked = false }) => (
  <div className={stacked ? 'flex w-[78px] shrink-0 flex-col items-center gap-2 text-center' : 'flex items-center gap-3'}>
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-gray-300 bg-white text-charcoal">
      <Icon className="h-5 w-5" strokeWidth={1.5} />
    </span>
    <span className={`text-[13px] font-medium leading-tight text-charcoal ${stacked ? 'line-clamp-2' : ''}`}>{label}</span>
  </div>
);

/** Meals are shown when the venue sells plates (veg / non-veg) or the home has a cook or a kitchen guests can use. */
const propertyHasMeals = (property) => {
  const sellsPlates = (property?.category === 'event_venue' || property?.has_cook) && (Number(property.veg_price) > 0 || Number(property.non_veg_price) > 0);
  return Boolean(sellsPlates || property?.has_cook || property?.has_self_cook);
};

/** Collapsible "Explore Your Stay": the whole property in plain words, from the host's own listing details. */
const ExploreYourStay = ({ summary }) => {
  const [open, setOpen] = useState(false);
  if (!summary || !summary.sections.length) return null;
  return (
    <section aria-labelledby="explore-your-stay" className="border-y border-gray-200">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between py-5 text-left !transform-none">
        <h2 id="explore-your-stay" className="font-serif-hero text-[22px] font-semibold text-charcoal">Explore Your Stay</h2>
        <ChevronDown className={`h-5 w-5 text-gray-600 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="pb-6 text-[14px] leading-relaxed text-gray-700">
          <p>{summary.intro}</p>
          {summary.sections.map((section) => (
            <div key={section.title} className="mt-5">
              <p className="mb-1.5 text-[13px] font-bold uppercase tracking-wide text-charcoal">{section.title}</p>
              <ul className="list-disc space-y-1 pl-5">
                {section.lines.map((line, idx) => <li key={`${section.title}-${idx}`}>{line}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

/**
 * "Great for" cards, worked out from what the host filled in (amenities, capacity, pets, meals, category).
 * Returns at most four, so the row stays tidy.
 */
const getGreatFor = (property) => {
  if (!property) return [];
  const amenities = (property.amenities || []).map((a) => String(a).toLowerCase());
  const text = `${property.title || ''} ${property.description || ''} ${property.property_type || ''}`.toLowerCase();
  const has = (...words) => amenities.some((a) => words.some((w) => a.includes(w))) || words.some((w) => text.includes(w));
  const guests = Number(property.max_guests || property.guests || 0);
  const out = [];
  if (property.category === 'event_venue') out.push({ key: 'celebrations', icon: PartyPopper, title: 'Celebrations', text: 'Weddings, parties and get-togethers' });
  if (property.category === 'commercial') out.push({ key: 'work', icon: Laptop, title: 'Work', text: 'A space to focus and meet' });
  if (has('view', 'lake', 'hill', 'mountain', 'valley', 'sunset', 'garden')) out.push({ key: 'view', icon: Mountain, title: 'View', text: 'Surroundings worth waking up to' });
  if (property.pet_friendly) out.push({ key: 'pets', icon: PawPrint, title: 'Pets', text: 'Your furry friends are welcome' });
  if (has('kids', 'play', 'swing', 'family', 'pool')) out.push({ key: 'kids', icon: Baby, title: 'Kids', text: 'Space for little ones to enjoy' });
  if (guests >= 8) out.push({ key: 'groups', icon: Users, title: 'Groups', text: `Comfortable for up to ${guests} guests` });
  if (has('wifi', 'workspace', 'desk') && property.category !== 'commercial') out.push({ key: 'work', icon: Laptop, title: 'Work', text: 'Fast WiFi for a workation' });
  if (has('design', 'architect', 'heritage', 'luxury', 'bungalow')) out.push({ key: 'design', icon: Building2, title: 'Design', text: "Interiors you'll want to photograph" });
  return out.slice(0, 4);
};

const DETAIL_TABS = [
  { id: 'pd-overview', label: 'Overview' },
  { id: 'pd-units', label: 'Units', needs: 'units' },
  { id: 'pd-policy', label: 'Refund Policy' },
  { id: 'pd-reviews', label: 'Reviews' },
  { id: 'pd-amenities', label: 'Amenities' },
  { id: 'pd-meals', label: 'Meals', needs: 'meals' },
  { id: 'pd-location', label: 'Location' },
  { id: 'property-faq', label: "FAQ's" },
];

const PropertyDetail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: rawId } = useParams();
  const id = useMemo(() => extractPropertyId(rawId), [rawId]);
  const { user, logout } = useAuth();
  const [lang, setLang] = useState(() => localStorage.getItem('preferredLanguage') || 'en');
  const t = (key) => {
    return TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key;
  };

  const [wishlist, setWishlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('guest_wishlist')) || [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    const syncWishlist = () => {
      try {
        setWishlist(JSON.parse(localStorage.getItem('guest_wishlist')) || []);
      } catch (e) {
        setWishlist([]);
      }
    };
    window.addEventListener('focus', syncWishlist);
    window.addEventListener('storage', syncWishlist);
    syncWishlist();
    return () => {
      window.removeEventListener('focus', syncWishlist);
      window.removeEventListener('storage', syncWishlist);
    };
  }, []);

  const handleWishlistToggle = (propertyId) => {
    if (!user) {
      sessionStorage.setItem('pending_wishlist_property', propertyId);
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    setWishlist(prev => {
      let updated;
      if (prev.includes(propertyId)) {
        updated = prev.filter(id => id !== propertyId);
      } else {
        updated = [...prev, propertyId];
      }
      localStorage.setItem('guest_wishlist', JSON.stringify(updated));
      return updated;
    });
  };

  const [baseProperty, setProperty] = useState(null);
  const [selectedUnitId, setSelectedUnitId] = useState(null);
  const [unitNotice, setUnitNotice] = useState(false);
  const [unitAttention, setUnitAttention] = useState(false);
  const propertyUnits = useMemo(() => getPropertyUnits(baseProperty), [baseProperty]);
  const selectedUnit = propertyUnits.find((u) => u.unit_id === selectedUnitId) || null;
  const [unitAvailability, setUnitAvailability] = useState(null);
  const activeUnitId = (selectedUnit || propertyUnits[0])?.unit_id;
  // For multi-unit properties the page shows the selected unit's price/capacity
  // (the first unit until the guest picks one).
  const property = useMemo(() => {
    if (!baseProperty || !propertyUnits.length) return baseProperty;
    const unit = selectedUnit || propertyUnits[0];
    const price = unit.price_per_night;
    const display = unit.display_price_per_night ?? price;
    return {
      ...baseProperty,
      price_per_night: price ?? baseProperty.price_per_night,
      display_price_per_night: display ?? baseProperty.display_price_per_night,
      customer_price_per_night: display ?? baseProperty.customer_price_per_night,
      host_price_per_night: price ?? baseProperty.host_price_per_night,
      max_guests: unit.max_guests || baseProperty.max_guests,
      area_sqft: unit.area_sqft || baseProperty.area_sqft,
      bhk_type: unit.bhk_type || baseProperty.bhk_type,
    };
  }, [baseProperty, propertyUnits, selectedUnit]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [imgIdx, setImgIdx] = useState(0);
  const [showGallery, setShowGallery] = useState(false);

  const [blockedDates, setBlockedDates] = useState([]);
  const today = new Date();
  const [calMonth, setCalMonth] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const checkInParam = params.get('checkIn');
    if (checkInParam) {
      const parts = checkInParam.split('-');
      if (parts.length === 3) {
        return Number(parts[1]);
      }
    }
    return today.getMonth() + 1;
  });
  const [calYear, setCalYear] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const checkInParam = params.get('checkIn');
    if (checkInParam) {
      const parts = checkInParam.split('-');
      if (parts.length === 3) {
        return Number(parts[0]);
      }
    }
    return today.getFullYear();
  });

  const [checkIn, setCheckIn] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('checkIn') || '';
  });
  const [checkOut, setCheckOut] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('checkOut') || '';
  });
  const [bookingCalendarOpen, setBookingCalendarOpen] = useState(false);
  const [bookingCalendarAnchor, setBookingCalendarAnchor] = useState('checkIn');
  const [bookingCalendarPosition, setBookingCalendarPosition] = useState(null);
  const [calendarNightlyPrices, setCalendarNightlyPrices] = useState({});
  const checkInButtonRef = useRef(null);
  const checkOutButtonRef = useRef(null);
  const bookingCardRef = useRef(null);
  const headerSearchRef = useRef(null);
  const restoredHourlyTimeRef = useRef(false);
  const [guests, setGuests] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return Number(params.get('guests')) || 1;
  });
  const [isCustomGuestCount, setIsCustomGuestCount] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return Number(params.get('guests')) > 500;
  });
  const [childrenGuests, setChildrenGuests] = useState(0);
  const [infantGuests, setInfantGuests] = useState(0);
  // phones: guests are asked right after the calendar, before BOOK NOW
  const [mobileGuestsOpen, setMobileGuestsOpen] = useState(false);
  const [guestsConfirmed, setGuestsConfirmed] = useState(false);
  const [showGuestDropdown, setShowGuestDropdown] = useState(false);
  const [showHeaderGuestDropdown, setShowHeaderGuestDropdown] = useState(false);
  const [foodPreference, setFoodPreference] = useState('veg');
  const [booking, setBooking] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [adminCustomerOpen, setAdminCustomerOpen] = useState(false);
  const [adminPaymentType, setAdminPaymentType] = useState('full');
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [activeTab, setActiveTab] = useState('pd-overview');

  // highlight the tab of the section that is currently under the header
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let current = DETAIL_TABS[0].id;
        DETAIL_TABS.forEach((tab) => {
          const el = document.getElementById(tab.id);
          if (el && el.getBoundingClientRect().top <= 190) current = tab.id;
        });
        setActiveTab(current);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); };
  }, []);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [selectedStartTime, setSelectedStartTime] = useState('09:00');
  const [selectedEndTime, setSelectedEndTime] = useState('10:00');
  const [openTimeDropdown, setOpenTimeDropdown] = useState('');
  const [hourlyBookingMode, setHourlyBookingMode] = useState('single');
  const [bookingPaymentType, setBookingPaymentType] = useState('full');
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [quotationPaymentType, setQuotationPaymentType] = useState('full');

  const [reviews, setReviews] = useState([]);
  const [reviewSort, setReviewSort] = useState('recent');
  const [reviewFilter, setReviewFilter] = useState('all');
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [reviewSummary, setReviewSummary] = useState({ rating_avg: 0, rating_count: 0, sub_avgs: {} });

  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [isSameCityRecommendation, setIsSameCityRecommendation] = useState(true);
  const [paymentConfig, setPaymentConfig] = useState({
    platform_fee_percent: 10,
    platform_fee_label: 'Premium Service Fee',
  });
  const [bookingTaxPercent, setBookingTaxPercent] = useState(0);
  const [bookingQuote, setBookingQuote] = useState(null);

  const fetchRecommendations = async (city, currentId, category) => {
    try {
      // 1. Try to search in the same city with the same category
      let res = await propertyAPI.searchProperties({ city, category, limit: 10 });
      let filtered = [];
      if (res.data && res.data.properties) {
        filtered = res.data.properties.filter(p => p.property_id !== currentId);
      }
      
      if (filtered.length > 0) {
        setRecommended(filtered.slice(0, 3));
        setIsSameCityRecommendation(true);
      } else {
        // 2. Fallback: Search across all cities for the same category
        res = await propertyAPI.searchProperties({ category, limit: 10 });
        if (res.data && res.data.properties) {
          filtered = res.data.properties.filter(p => p.property_id !== currentId);
        }
        setRecommended(filtered.slice(0, 3));
        setIsSameCityRecommendation(false);
      }
    } catch (err) {
      console.error('Failed to load recommended properties', err);
    }
  };

  const saveBookingIntent = () => {
    sessionStorage.setItem(BOOKING_INTENT_KEY, JSON.stringify({
      property_id: id,
      path: location.pathname,
      next: `${location.pathname}${location.search || ''}`,
      checkIn,
      checkOut,
      guests: Number(guests) || 1,
      isCustomGuestCount,
      childrenGuests,
      infantGuests,
      selectedSlot,
      selectedStartTime,
      selectedEndTime,
      hourlyBookingMode,
      foodPreference,
      bookingPaymentType,
      savedAt: Date.now(),
    }));
  };

  useEffect(() => {
    setCalendarNightlyPrices({});
    setImgIdx(0);
    setChildrenGuests(0);
    setInfantGuests(0);
    setBookingError('');
    setSelectedSlot('');
    setFoodPreference('veg');
    setShowGuestDropdown(false);
    setOpenTimeDropdown('');
    setHourlyBookingMode('single');

    setSelectedUnitId(null);
    setUnitNotice(false);
    fetchProperty();
    fetchBlockedDates();
    fetchReviews();
    fetchCoupons();
    bookingAPI.getPaymentConfig()
      .then((res) => setPaymentConfig({
        ...res.data,
        platform_fee_percent: res.data.platform_fee_percent ?? 10,
        platform_fee_label: res.data.platform_fee_label || 'Premium Service Fee',
      }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    try {
      const rawIntent = sessionStorage.getItem(BOOKING_INTENT_KEY);
      if (!rawIntent) return;
      const intent = JSON.parse(rawIntent);
      if (intent?.property_id !== id) return;

      if (intent.checkIn) setCheckIn(intent.checkIn);
      if (intent.checkOut) setCheckOut(intent.checkOut);
      if (Number(intent.guests) > 0) {
        setGuests(Number(intent.guests));
        setIsCustomGuestCount(Boolean(intent.isCustomGuestCount) || Number(intent.guests) > 500);
      }
      setChildrenGuests(Math.max(0, Number(intent.childrenGuests) || 0));
      setInfantGuests(Math.max(0, Number(intent.infantGuests) || 0));
      if (intent.selectedSlot) setSelectedSlot(intent.selectedSlot);
      if (intent.selectedStartTime && intent.selectedEndTime) {
        setSelectedStartTime(intent.selectedStartTime);
        setSelectedEndTime(intent.selectedEndTime);
        restoredHourlyTimeRef.current = true;
      }
      if (intent.hourlyBookingMode === 'multi') setHourlyBookingMode('multi');
      if (intent.foodPreference !== undefined) setFoodPreference(intent.foodPreference);
      if (intent.bookingPaymentType) setBookingPaymentType(intent.bookingPaymentType);
      sessionStorage.removeItem(BOOKING_INTENT_KEY);
    } catch (err) {
      sessionStorage.removeItem(BOOKING_INTENT_KEY);
    }
  }, [id]);

  const images = useMemo(() => {
    const raw = Array.isArray(property?.images) && property.images.length > 0 
      ? property.images 
      : (Array.isArray(property?.photos) && property.photos.length > 0 ? property.photos : []);
    
    // Deduplicate by pure URL
    const seen = new Set();
    const unique = [];
    raw.forEach((img) => {
      let pureUrl = '';
      if (typeof img === 'string') {
        pureUrl = img.split('#')[0].split('?')[0].trim();
      } else if (img && typeof img === 'object') {
        const rawUrl = img.url || img.src || img.image || img.photo_url || '';
        pureUrl = typeof rawUrl === 'string' ? rawUrl.split('#')[0].split('?')[0].trim() : '';
      }
      if (pureUrl && !seen.has(pureUrl)) {
        seen.add(pureUrl);
        unique.push(img);
      }
    });
    return unique;
  }, [property?.images, property?.photos]);

  const resolvedImages = useMemo(() => {
    const STANDARD_CATEGORIES = {
      'living area': 'Living area',
      'living_area': 'Living area',
      'living-area': 'Living area',
      'living': 'Living area',
      'bedroom': 'Bedroom',
      'bedrooms': 'Bedroom',
      'kitchen': 'Kitchen',
      'bathroom': 'Bathroom',
      'bathrooms': 'Bathroom',
      'balcony': 'Balcony',
      'exterior': 'Exterior',
      'exteriors': 'Exterior',
      'dining': 'Dining area',
      'dining_area': 'Dining area',
      'dining area': 'Dining area',
      'pool': 'Pool',
      'garden': 'Garden',
      'view': 'View',
      'other': 'Other',
    };

    const getCategoryFromStr = (str) => {
      if (!str || typeof str !== 'string') return '';
      let cleaned = str.trim();
      try {
        cleaned = decodeURIComponent(cleaned);
      } catch (e) {}
      cleaned = cleaned.trim();
      if (!cleaned) return '';
      const lower = cleaned.toLowerCase();
      if (STANDARD_CATEGORIES[lower]) {
        return STANDARD_CATEGORIES[lower];
      }
      return cleaned
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());
    };

    const photoCategoriesMap = property?.photo_categories || property?.image_categories || {};

    return images
      .map((img, idx) => {
        let url = '';
        let cat = '';

        if (typeof img === 'string') {
          const hashSplit = img.split('#');
          url = hashSplit[0];
          if (hashSplit.length > 1 && hashSplit[1].trim()) {
            cat = hashSplit[1].trim();
          }

          if (!cat) {
            try {
              const urlObj = new URL(url.startsWith('http') ? url : `https://dummy.com/${url}`);
              cat = urlObj.searchParams.get('category') || urlObj.searchParams.get('type') || urlObj.searchParams.get('photo_category') || '';
            } catch (e) {}
          }
        } else if (img && typeof img === 'object') {
          url = img.url || img.src || img.image || img.photo_url || '';
          cat = img.category || img.type || img.photo_category || img.tag || img.label || '';

          if (!cat && typeof url === 'string' && url.includes('#')) {
            const hashSplit = url.split('#');
            url = hashSplit[0];
            cat = hashSplit[1] || '';
          }
        }

        if (!cat && photoCategoriesMap) {
          const pureUrl = typeof url === 'string' ? url.split('#')[0].split('?')[0].trim() : '';
          cat = photoCategoriesMap[pureUrl] || photoCategoriesMap[url] || photoCategoriesMap[idx] || '';
        }

        const resolvedCat = getCategoryFromStr(cat) || 'Other';

        return {
          raw: img,
          url,
          category: resolvedCat,
          src: getImageUrl(url) || PROPERTY_IMAGE_FALLBACK,
        };
      })
      .filter((img) => Boolean(img.src));
  }, [images, property?.photo_categories, property?.image_categories]);

  const mainImage = resolvedImages[imgIdx] || resolvedImages[0] || {
    src: PROPERTY_IMAGE_FALLBACK,
    category: 'Other',
  };

  const groupedImages = useMemo(() => {
    const groups = {};
    resolvedImages.forEach(img => {
      if (!groups[img.category]) groups[img.category] = [];
      groups[img.category].push(img.src);
    });
    return groups;
  }, [resolvedImages]);

  useEffect(() => {
    if (!mainImage?.src) return;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = mainImage.src;
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
  }, [mainImage?.src]);

  const allCategories = Object.keys(groupedImages);
  const isHourlyCommercial = property?.category === 'commercial' && property?.pricing_cycle === 'hourly';
  const isHourlySingleDay = isHourlyCommercial && hourlyBookingMode === 'single';
  const configuredHourlyStart = timeToMinutes(property?.check_in_time);
  const configuredHourlyEnd = timeToMinutes(property?.check_out_time);
  const hourlyOpeningMinutes = configuredHourlyStart !== null && configuredHourlyStart < (24 * 60)
    ? configuredHourlyStart
    : 0;
  const hourlyClosingMinutes = configuredHourlyEnd !== null && configuredHourlyEnd > hourlyOpeningMinutes
    ? configuredHourlyEnd
    : 24 * 60;
  const availableHourlyStartOptions = HOURLY_START_OPTIONS.filter((time) => {
    const minutes = timeToMinutes(time);
    return minutes !== null && minutes >= hourlyOpeningMinutes && minutes < hourlyClosingMinutes;
  });
  const maxGuests = Math.max(1, Number(property?.max_guests) || 6);
  const adultGuests = Number(guests) || 1;
  const chargeableGuests = Math.max(1, adultGuests + childrenGuests);
  const listedExtraGuestPrice = normalizeListedExtraGuestPrice(property?.extra_guest_price);
  const hasExtraGuestPrice = listedExtraGuestPrice > 0;
  const guestLimit = property?.category === 'event_venue' || !hasExtraGuestPrice ? maxGuests : 1000;
  const canAddChargeableGuest = chargeableGuests < guestLimit;
  const includedGuests = Math.max(1, Number(property?.max_guests) || 1);
  const extraGuests = property?.category === 'event_venue' ? 0 : Math.max(0, chargeableGuests - includedGuests);
  const pricingDisplayMode = 'per_night';

  const updateAdultGuests = (delta) => {
    setGuests((current) => {
      const currentAdults = Math.max(1, Number(current) || 1);
      if (delta > 0 && currentAdults + childrenGuests >= guestLimit) return currentAdults;
      return Math.max(1, Math.min(guestLimit, currentAdults + delta));
    });
  };

  const updateChildrenGuests = (delta) => {
    setChildrenGuests((current) => {
      const next = Math.max(0, current + delta);
      if (delta > 0 && adultGuests + current >= guestLimit) return current;
      return Math.min(Math.max(0, guestLimit - adultGuests), next);
    });
  };

  const updateInfantGuests = (delta) => {
    setInfantGuests((current) => Math.max(0, Math.min(5, current + delta)));
  };

  useEffect(() => {
    if (!property || hasExtraGuestPrice || property.category === 'event_venue') return;
    if (chargeableGuests <= maxGuests) return;

    setChildrenGuests(0);
    setGuests(Math.max(1, maxGuests));
  }, [property, hasExtraGuestPrice, chargeableGuests, maxGuests]);

  useEffect(() => {
    if (property?.category !== 'event_venue' || isCustomGuestCount) return;

    const eventGuestBuckets = [100, 200, 300, 400, 500];
    if (!eventGuestBuckets.includes(Number(guests))) {
      // The event selector displays "Less than 100" for its default option,
      // so its pricing and booking guest count must use that option's value too.
      setGuests(100);
    }
  }, [property?.category, isCustomGuestCount, guests]);

  useEffect(() => {
    if (!isHourlyCommercial) return;
    if (restoredHourlyTimeRef.current) {
      restoredHourlyTimeRef.current = false;
      return;
    }

    const startMinutes = configuredHourlyStart !== null && configuredHourlyStart < (24 * 60)
      ? configuredHourlyStart
      : 9 * 60;
    const endMinutes = configuredHourlyEnd !== null && configuredHourlyEnd > startMinutes
      ? configuredHourlyEnd
      : Math.min(24 * 60, startMinutes + 60);

    setSelectedStartTime(minutesToTime(startMinutes));
    setSelectedEndTime(minutesToTime(endMinutes));
  }, [isHourlyCommercial, property?.property_id, configuredHourlyStart, configuredHourlyEnd]);

  useEffect(() => {
    if (isHourlySingleDay && checkIn && checkOut !== checkIn) {
      setCheckOut(checkIn);
    }
  }, [isHourlySingleDay, checkIn, checkOut]);

  const fetchReviews = async () => {
    try {
      const res = await reviewAPI.listForProperty(id, { limit: 12 });
      setReviews(res.data.reviews || []);
      setReviewSummary(res.data.summary || { rating_avg: 0, rating_count: 0, sub_avgs: {} });
    } catch {
      // non-blocking
    }
  };

  const fetchProperty = async () => {
    setLoading(true);
    try {
      const res = await propertyAPI.getProperty(id);
      setProperty(res.data);
      if (res.data) {
        saveRecentlyVisitedProperty(res.data);
        const canonicalPath = `/property/${getPropertySlug(res.data)}`;
        if (typeof window !== 'undefined' && window.history && location.pathname !== canonicalPath) {
          window.history.replaceState(null, '', `${canonicalPath}${location.search || ''}`);
        }
        if (res.data.food_type === 'non_veg') {
          setFoodPreference('non_veg');
        } else if (res.data.food_type === 'veg') {
          setFoodPreference('veg');
        } else if (res.data.veg_price && res.data.veg_price > 0) {
          setFoodPreference('veg');
        } else if (res.data.non_veg_price && res.data.non_veg_price > 0) {
          setFoodPreference('non_veg');
        } else {
          setFoodPreference('');
        }
      }
      if (res.data && res.data.city) {
        fetchRecommendations(res.data.city, res.data.property_id, res.data.category);
      }
    } catch (e) {
      const isCategorySlug = 
        id === 'event-venues' || 
        id === 'commercial-spaces' || 
        id === 'villas' || 
        id === 'residential' || 
        id.startsWith('event-venues') || 
        id.startsWith('commercial-spaces') || 
        id.startsWith('villas-in') || 
        id.startsWith('homestay-in') || 
        id.startsWith('apartment-in') || 
        id.startsWith('farmhouse-in') || 
        id.includes('residential') ||
        (!id.startsWith('prop_') && e.response?.status === 404);

      if (isCategorySlug) {
        navigate('/guest/browse', { replace: true });
        return;
      }
      setError(e.response?.status === 404 ? 'Property not found' : 'Failed to load property');
    } finally {
      setLoading(false);
    }
  };

  const fetchCoupons = async () => {
    try {
      const res = await couponAPI.getPropertyCoupons(id);
      setAvailableCoupons(res.data.coupons || []);
    } catch (e) {
      // non-blocking
    }
  };

  // real count of free units for the chosen dates (tonight when no dates are picked)
  useEffect(() => {
    if (!id || !propertyUnits.length) { setUnitAvailability(null); return undefined; }
    let alive = true;
    calendarAPI
      .getUnitAvailability(id, checkIn && checkOut ? { check_in: checkIn, check_out: checkOut } : {})
      .then((res) => { if (alive) setUnitAvailability(res.data); })
      .catch(() => { if (alive) setUnitAvailability(null); });
    return () => { alive = false; };
  }, [id, propertyUnits.length, checkIn, checkOut]);

  const fetchBlockedDates = async () => {
    try {
      // Fetch a wide window so calendar widget shows blocks for any nav month
      const start = toISO(new Date());
      const end = `${new Date().getFullYear() + 2}-12-31`;
      const res = await calendarAPI.getBlockedDates(id, {
        start_date: start,
        end_date: end,
        ...(selectedUnitId ? { unit_id: selectedUnitId } : {}),
      });
      setBlockedDates(res.data.blocked_dates || []);
    } catch (e) {
      console.error('blocked dates load failed', e);
    }
  };

  useEffect(() => {
    if (selectedUnitId) fetchBlockedDates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUnitId]);

  const handleSelectUnit = (unit) => {
    if (unit.unit_id !== selectedUnitId) {
      setSelectedUnitId(unit.unit_id);
      setCalendarNightlyPrices({});
      setCheckIn('');
      setCheckOut('');
    }
    setUnitNotice(false);
  };

  const fetchCalendarNightlyPrices = useCallback(async (months) => {
    const uniqueMonths = [...new Set((months || []).filter(Boolean))];
    if (!id || uniqueMonths.length === 0) return;
    try {
      const results = await Promise.all(uniqueMonths.map((month) => (
        calendarAPI.getPublicNightlyPrices(id, month, activeUnitId)
      )));
      setCalendarNightlyPrices((current) => {
        const next = { ...current };
        results.forEach((result) => {
          (result.data?.days || []).forEach((day) => {
            next[day.date] = day;
          });
        });
        return next;
      });
    } catch (error) {
      // The booking flow remains usable even if the optional calendar-rate display cannot load.
      console.error('calendar nightly prices load failed', error);
    }
  }, [id, activeUnitId]);

  const isBlocked = (iso) =>
    blockedDates.some((b) => {
      if (property?.category === 'event_venue' && b.source === 'booking') {
        return false;
      }
      return dateInRange(iso, b.start_date, b.end_date);
    });

  const getCalendarDateStatus = (iso) => {
    const matches = blockedDates.filter((b) => dateInRange(iso, b.start_date, b.end_date));
    if (matches.some((b) => b.source === 'booking')) return 'booked';
    if (matches.length > 0) return 'blocked';
    return 'available';
  };

  const parsedPolicies = useMemo(() => {
    try {
      if (property?.category === 'event_venue' && property.house_rules) {
        return JSON.parse(property.house_rules);
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  }, [property]);

  const availableSlots = useMemo(() => {
    const slots = [];
    if (parsedPolicies) {
      if (parsedPolicies.timings_morning_start && parsedPolicies.timings_morning_end) {
        slots.push({ key: 'morning', label: `Morning Slot (${parsedPolicies.timings_morning_start} to ${parsedPolicies.timings_morning_end})` });
      }
      if (parsedPolicies.timings_afternoon_start && parsedPolicies.timings_afternoon_end) {
        slots.push({ key: 'afternoon', label: `Afternoon Slot (${parsedPolicies.timings_afternoon_start} to ${parsedPolicies.timings_afternoon_end})` });
      }
      if (parsedPolicies.timings_evening_start && parsedPolicies.timings_evening_end) {
        slots.push({ key: 'evening', label: `Evening Slot (${parsedPolicies.timings_evening_start} to ${parsedPolicies.timings_evening_end})` });
      }
    }
    if (slots.length === 0) {
      slots.push({ key: 'morning', label: 'Morning Slot (07:00 AM to 02:00 PM)' });
      slots.push({ key: 'afternoon', label: 'Afternoon Slot (03:00 PM to 10:00 PM)' });
      slots.push({ key: 'evening', label: 'Evening Slot (06:00 PM to midnight)' });
    }
    return slots;
  }, [parsedPolicies]);

  useEffect(() => {
    if (availableSlots.length > 0 && !selectedSlot) {
      setSelectedSlot(availableSlots[0].key);
    }
  }, [availableSlots, selectedSlot]);

  const cells = useMemo(() => buildMonthMatrix(calYear, calMonth), [calYear, calMonth]);
  const todayISO = toISO(new Date());

  const updateCalendarPosition = () => {
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 0;
    const isHeaderCalendar = bookingCalendarAnchor === 'header';
    const bookingCardNode = isHeaderCalendar
      ? headerSearchRef.current
      : (bookingCardRef.current || checkInButtonRef.current);
    
    if (bookingCardNode && viewportWidth) {
      const cardRect = bookingCardNode.getBoundingClientRect();
      const popupWidth = viewportWidth >= 768
        ? Math.min(600, viewportWidth - 32)
        : Math.min(Math.max(viewportWidth - 24, 280), 360);

      const popupHeight = 450; // Height of joined 2-month DateRangePicker container

      // Center horizontally relative to property price card
      const cardCenterX = cardRect.left + (cardRect.width / 2);
      let left = cardCenterX - (popupWidth / 2);

      if (viewportWidth >= 768) {
        if (left < 16) left = 16;
        if (left + popupWidth > viewportWidth - 16) left = viewportWidth - popupWidth - 16;
      }

      // Header dates open directly under the top search bar; booking-card dates
      // remain vertically centered alongside the card.
      let top = isHeaderCalendar
        ? cardRect.bottom + 12
        : (cardRect.top + (cardRect.height / 2)) - (popupHeight / 2);

      // Clamp vertical top position within viewport margins
      if (top < 70) top = 70;
      if (top + popupHeight > viewportHeight - 20) {
        top = Math.max(70, viewportHeight - popupHeight - 20);
      }

      setBookingCalendarPosition({
        top: Math.round(top),
        left: Math.round(left),
        width: popupWidth,
      });
    } else {
      setBookingCalendarPosition(null);
    }
  };

  useEffect(() => {
    if (bookingCalendarOpen) {
      updateCalendarPosition();
      window.addEventListener('scroll', updateCalendarPosition, { passive: true });
      window.addEventListener('resize', updateCalendarPosition);
      return () => {
        window.removeEventListener('scroll', updateCalendarPosition);
        window.removeEventListener('resize', updateCalendarPosition);
      };
    }
  }, [bookingCalendarOpen, bookingCalendarAnchor]);

  // Guests must pick a unit before dates: scroll to the units and flash them red.
  const requireUnitSelection = () => {
    setUnitNotice(true);
    setUnitAttention(false);
    window.requestAnimationFrame(() => setUnitAttention(true));
    window.setTimeout(() => setUnitAttention(false), 1800);
    document.getElementById('property-units')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const openBookingCalendar = (anchor) => {
    if (propertyUnits.length > 0 && !selectedUnitId) {
      requireUnitSelection();
      return;
    }
    setBookingCalendarAnchor(anchor);
    setBookingCalendarOpen(true);
  };

  const nights = useMemo(() => {
    if (!checkIn || !checkOut) return 0;
    const a = new Date(checkIn);
    const b = new Date(checkOut);
    const diff = Math.round((b - a) / (1000 * 60 * 60 * 24));
    
    if (property?.category === 'event_venue') {
      // For event venues, check-in and check-out are inclusive (1 day means checkIn == checkOut)
      return Math.max(1, diff + 1);
    }
    
    if (property?.category === 'commercial' && diff === 0) return 1;
    return Math.max(0, diff);
  }, [checkIn, checkOut, property?.category]);

  const hourlyDuration = useMemo(() => {
    if (!isHourlyCommercial || !checkIn || !checkOut) return 0;
    const startMinutes = timeToMinutes(selectedStartTime);
    const endMinutes = timeToMinutes(selectedEndTime);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) return 0;
    return (endMinutes - startMinutes) / 60;
  }, [isHourlyCommercial, checkIn, checkOut, selectedStartTime, selectedEndTime]);
  const hourlyDayCount = useMemo(() => {
    if (!isHourlyCommercial || !checkIn || !checkOut) return 0;
    const startDate = new Date(`${checkIn}T00:00:00`);
    const endDate = new Date(`${checkOut}T00:00:00`);
    const difference = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24));
    return difference >= 0 ? difference + 1 : 0;
  }, [isHourlyCommercial, checkIn, checkOut]);
  const bookingUnits = isHourlyCommercial ? hourlyDuration * hourlyDayCount : nights;

  const perPersonTotal = (Number(property?.per_person_price) || 0) * chargeableGuests * bookingUnits;
  const extraGuestTotal = listedExtraGuestPrice * extraGuests * bookingUnits;

  const baseAmount = useMemo(() => {
    let amt = (property?.price_per_night || 0) * bookingUnits;
    if (property?.category === 'event_venue') {
      const platePrice = foodPreference === 'non_veg' 
        ? (property?.non_veg_price || 0) 
        : foodPreference === 'veg' 
        ? (property?.veg_price || 0) 
        : 0;
      const g = Math.max(0, Math.floor(Number(guests) || 0));
      amt += g * platePrice * bookingUnits;
    } else if (property?.category === 'residential' || property?.category === 'commercial') {
      // Extra guest charges are added separately after the final nightly price.
      // Keep the host-entered extra guest value unchanged in its own line item.
    }
    return amt;
  }, [property, bookingUnits, guests, foodPreference]);

  const taxSlabBaseAmount = useMemo(() => {
    let amt = Number(property?.price_per_night || 0);
    if (property?.category === 'event_venue') {
      const platePrice = foodPreference === 'non_veg'
        ? Number(property?.non_veg_price || 0)
        : foodPreference === 'veg'
        ? Number(property?.veg_price || 0)
        : 0;
      const g = Math.max(0, Math.floor(Number(guests) || 0));
      amt += g * platePrice;
    } else if (property?.category === 'residential' || property?.category === 'commercial') {
      // GST slab is selected from the final nightly price, not from the full
      // multi-night booking subtotal. The backend quote adds configured
      // per-night charges before resolving the slab.
    }
    return amt;
  }, [property, guests, foodPreference]);

  useEffect(() => {
    let cancelled = false;
    const hostAmount = Number(baseAmount) || 0;
    
    const { checkIn: effectiveCheckIn, checkOut: effectiveCheckOut } = previewQuoteDates(
      checkIn, checkOut, property?.category
    );

    const effectiveHostAmount = hostAmount > 0
      ? hostAmount
      : checkIn
      ? (Number(property?.price_per_night) || 0) * 1
      : 0;

    if (effectiveHostAmount <= 0) {
      setBookingQuote(null);
      setBookingTaxPercent(0);
      return () => { cancelled = true; };
    }

    bookingAPI.getPricingQuote({
      property_id: property?.property_id || id,
      unit_id: activeUnitId,
      host_amount: effectiveHostAmount,
      tax_slab_base_amount: Number(taxSlabBaseAmount) || effectiveHostAmount,
      charge_base_amount: property?.category === 'event_venue'
        ? (Number(property?.price_per_night) || 0) * Math.max(1, Number(nights) || 1)
        : effectiveHostAmount,
      pricing_units: Math.max(1, Number(bookingUnits) || 1),
      extra_guest_amount: extraGuestTotal,
      check_in_date: effectiveCheckIn,
      check_out_date: effectiveCheckOut,
    })
      .then((res) => {
        if (!cancelled) {
          setBookingQuote(res.data || null);
          setBookingTaxPercent(Number(res.data?.tax_percent ?? res.data?.gst_percent ?? 0));
        }
      })
      .catch(() => {
        bookingAPI.getBookingTaxSlab(Number(taxSlabBaseAmount) || effectiveHostAmount)
          .then((res) => {
            if (!cancelled) {
              setBookingQuote(null);
              setBookingTaxPercent(Number(res.data?.gst_percent ?? 0));
            }
          })
          .catch(() => {
            if (!cancelled) {
              setBookingQuote(null);
              setBookingTaxPercent(0);
            }
          });
      });
    return () => { cancelled = true; };
  }, [baseAmount, taxSlabBaseAmount, bookingUnits, checkIn, checkOut, extraGuestTotal, id, nights, property?.category, property?.price_per_night, property?.property_id, activeUnitId]);

  const quoteNumber = (value, fallback = 0) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const displayPricePerNight = Number(
    property?.display_price_per_night
    ?? property?.customer_price_per_night
    ?? property?.price_per_night
    ?? 0
  );
  const taxPercent = quoteNumber(bookingQuote?.tax_percent ?? bookingQuote?.gst_percent, bookingTaxPercent);
  const advancePercent = property?.category === 'event_venue'
    ? readPercent(parsedPolicies?.advance, 50)
    : 50;
  const finalNightlyPrice = quoteNumber(bookingQuote?.final_nightly_price, displayPricePerNight);
  const selectedDatePriceReady = Boolean(checkIn && bookingQuote);
  const quotedVenueRate = eventVenuePricePerUnit(bookingQuote, displayPricePerNight, nights);
  const shownNightlyPrice = property?.category === 'event_venue'
    ? (selectedDatePriceReady ? quotedVenueRate : displayPricePerNight)
    : (selectedDatePriceReady ? finalNightlyPrice : displayPricePerNight);
  const roundedDisplayPricePerNight = Math.round(shownNightlyPrice || 0);
  const dynamicSummary = property?.dynamic_pricing_summary || {};
  const selectedRuleNights = Array.isArray(bookingQuote?.nightly_prices)
    ? bookingQuote.nightly_prices.filter((night) => night?.rule_type && night.rule_type !== 'BASE')
    : [];
  const selectedAdjustments = selectedRuleNights.map((night) => Number(night.adjustment_percentage || 0));
  const currentPriceRule = property?.active_price_rule;
  
  let pricingBadgeText = '';
  if (checkIn) {
    if (selectedRuleNights.length > 0) {
      const firstRule = selectedRuleNights[0];
      const ruleKind = selectedRuleNights.some((night) => night.rule_type === 'SEASON' || night.rule_type === 'CUSTOM')
        ? 'Seasonal'
        : 'Weekend';
      if (firstRule.adjustment_unit === 'FLAT' || firstRule.value_type === 'FLAT') {
        const amt = Math.abs(Number(firstRule.adjustment_amount || 0));
        const sign = Number(firstRule.adjustment_amount || 0) < 0 ? '-' : '+';
        pricingBadgeText = `${ruleKind} rate applied · ${sign}₹${amt.toLocaleString('en-IN')} adjustment for selected dates`;
      } else {
        const maxAdj = Math.max(...selectedAdjustments);
        pricingBadgeText = `${ruleKind} rate applied · ${maxAdj}% adjustment for selected dates`;
      }
    } else {
      pricingBadgeText = '';
    }
  } else {
    if (currentPriceRule?.rule_type && currentPriceRule.rule_type !== 'BASE') {
      if (currentPriceRule.adjustment_unit === 'FLAT' || currentPriceRule.value_type === 'FLAT') {
        const amt = Math.abs(Number(currentPriceRule.adjustment_amount || currentPriceRule.adjustment_value || 0));
        const isLower = Number(currentPriceRule.adjustment_amount || currentPriceRule.adjustment_value || 0) < 0;
        pricingBadgeText = `${currentPriceRule.rule_type === 'WEEKEND' ? 'Weekend' : 'Seasonal'} rate applied · ₹${amt.toLocaleString('en-IN')} ${isLower ? 'lower' : 'higher'} today`;
      } else {
        pricingBadgeText = `${currentPriceRule.rule_type === 'WEEKEND' ? 'Weekend' : 'Seasonal'} rate applied · ${Math.abs(Number(currentPriceRule.adjustment_percentage || 0))}% ${Number(currentPriceRule.adjustment_percentage || 0) < 0 ? 'lower' : 'higher'} today`;
      }
    } else if (dynamicSummary.has_rules) {
      pricingBadgeText = `${dynamicSummary.has_weekend && dynamicSummary.has_seasonal ? 'Weekend & seasonal' : dynamicSummary.has_weekend ? 'Saturday & Sunday' : 'Seasonal'} rates may ${Number(dynamicSummary.minimum_adjustment) < 0 ? 'vary' : 'increase'} by ${Math.abs(Number(dynamicSummary.minimum_adjustment || 0)) === Math.abs(Number(dynamicSummary.maximum_adjustment || 0)) ? `${Math.abs(Number(dynamicSummary.maximum_adjustment || 0))}%` : `${Math.abs(Number(dynamicSummary.minimum_adjustment || 0))}–${Math.abs(Number(dynamicSummary.maximum_adjustment || 0))}%`}`;
    }
  }
  const roundedPerPersonPrice = Math.round(Number(property?.per_person_price || 0));
  const nightlySubtotal = Math.round(finalNightlyPrice * bookingUnits);
  const eventVenueRate = selectedDatePriceReady ? quotedVenueRate : displayPricePerNight;
  const eventVenueTotal = eventVenueRate * nights;
  const eventGuestCount = Math.max(0, Math.floor(Number(guests) || 0));
  const eventPlatePrice = Number(foodPreference === 'non_veg' ? property?.non_veg_price : property?.veg_price) || 0;
  const eventFoodTotal = eventPlatePrice * eventGuestCount * nights;
  const quotedExtraGuestTotal = quoteNumber(bookingQuote?.host_extra_guest_fee ?? bookingQuote?.extra_guest_fee, extraGuestTotal);
  const eventBaseSubtotal = eventVenueTotal + eventFoodTotal + quotedExtraGuestTotal;
  const bookingSubtotal = quoteNumber(
    bookingQuote?.subtotal_before_discount,
    property?.category === 'event_venue' ? eventBaseSubtotal : nightlySubtotal + quotedExtraGuestTotal
  );
  const taxes = quoteNumber(bookingQuote?.taxes ?? bookingQuote?.gst_amount, bookingSubtotal * (taxPercent / 100));
  const discountAmount = quoteNumber(bookingQuote?.discount_amount, 0);
  const total = quoteNumber(bookingQuote?.total_amount, bookingSubtotal - discountAmount + taxes);
  const advanceAmount = Math.round(total * (advancePercent / 100));
  const amountDueNow = (property?.category === 'event_venue' && bookingPaymentType === 'advance') ? advanceAmount : Math.round(total);
  const effectiveCheckOut = checkOut || (property?.category === 'event_venue' ? checkIn : '');
  const canShowBookingAmount = Boolean(checkIn && effectiveCheckOut && bookingUnits > 0 && amountDueNow > 0);

  const goPrev = () => {
    if (calMonth === 1) {
      setCalMonth(12);
      setCalYear((y) => y - 1);
    } else setCalMonth((m) => m - 1);
  };
  const goNext = () => {
    if (calMonth === 12) {
      setCalMonth(1);
      setCalYear((y) => y + 1);
    } else setCalMonth((m) => m + 1);
  };

  useEffect(() => {
    if (checkIn && isBlocked(checkIn)) {
      const msg = lang === 'mr' 
        ? 'ही तारीख आधीपासूनच बुक केलेली आहे. कृपया दुसरी तारीख निवडा.' 
        : lang === 'hi'
        ? 'यह तारीख पहले से ही बुक है। कृपया दूसरी तारीख चुनें।'
        : 'This date is already booked. Please select another date.';
      setBookingError(msg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkIn, blockedDates, lang]);

  const handleDayClick = (d) => {
    if (!d) return;
    const iso = toISO(d);
    if (iso < todayISO) return;

    if (isBlocked(iso)) {
      const msg = lang === 'mr' 
        ? 'ही तारीख आधीपासूनच बुक केलेली आहे. कृपया दुसरी तारीख निवडा.' 
        : lang === 'hi'
        ? 'यह तारीख पहले से ही बुक है। कृपया दूसरी तारीख चुनें।'
        : 'This date is already booked. Please select another date.';
      alert(msg);
      setBookingError(msg);
      return;
    }

    if (!checkIn || (checkIn && checkOut)) {
      setCheckIn(iso);
      setCheckOut('');
    } else if (iso < checkIn) {
      setCheckIn(iso);
    } else if (iso === checkIn) {
      // Allow confirming single day by clicking same date again
      setCheckOut(iso);
      setBookingError('');
    } else {
      // Verify no blocked dates in between
      let cursor = new Date(checkIn);
      cursor.setDate(cursor.getDate() + 1);
      while (toISO(cursor) <= iso) {
        if (isBlocked(toISO(cursor))) {
          const msg = lang === 'mr' 
            ? 'निवडलेल्या तारखांमध्ये बुक केलेल्या तारखा येत आहेत. कृपया दुसरी तारीख निवडा.' 
            : lang === 'hi'
            ? 'चयनित सीमा में पहले से बुक की गई तिथियां शामिल हैं। कृपया दूसरी तिथि चुनें।'
            : 'Selected range crosses unavailable dates. Please select another range.';
          alert(msg);
          setBookingError(msg);
          setCheckIn(iso);
          setCheckOut('');
          return;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      setCheckOut(iso);
      setBookingError('');
    }
  };

  const handleBookNow = async (e, paymentType = 'full', customer = null) => {
    if (!user) {
      saveBookingIntent();
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`, { state: { backgroundLocation: location } });
      return;
    }
    if (!['guest', 'admin'].includes(user.role)) {
      setBookingError('Only guests or admins booking for a customer can make bookings.');
      return;
    }
    if (propertyUnits.length > 0 && !selectedUnitId) {
      setBookingError('');
      requireUnitSelection();
      return;
    }
    if (property?.category === 'commercial' && !hasExtraGuestPrice && Number(guests) > maxGuests) {
      setBookingError(`Total staff count cannot exceed the maximum capacity of ${maxGuests} staff`);
      return;
    }
    if (property?.category === 'residential' && chargeableGuests > maxGuests && !hasExtraGuestPrice) {
      setBookingError(`Guest count cannot exceed the maximum capacity of ${maxGuests} guests`);
      return;
    }
    if (!checkIn || !checkOut) {
      setBookingError('Please select check-in and check-out dates');
      return;
    }
    if (isHourlyCommercial && hourlyDuration < 1) {
      setBookingError('Please select a valid start and end time of at least 1 hour');
      return;
    }
    if (!isHourlyCommercial && nights < (property?.minimum_stay_days || 1)) {
      setBookingError(
        property?.category === 'commercial' || property?.category === 'event_venue'
          ? `Minimum booking duration is ${property?.minimum_stay_days} day(s)`
          : `Minimum stay is ${property?.minimum_stay_days} night(s)`
      );
      return;
    }
    if (user.role === 'admin' && !customer) {
      setAdminPaymentType(paymentType);
      setBookingError('');
      setAdminCustomerOpen(true);
      return;
    }
    setBooking(true);
    setBookingError('');
    try {
      const createBooking = user.role === 'admin' ? bookingAPI.createAssistedBooking : bookingAPI.createBooking;
      const res = await createBooking({
        ...(user.role === 'admin' ? { customer } : {}),
        property_id: id,
        unit_id: selectedUnitId || undefined,
        check_in_date: checkIn,
        check_out_date: checkOut,
        number_of_guests: property?.category === 'event_venue' ? Number(guests) : chargeableGuests,
        start_time: isHourlyCommercial ? selectedStartTime : undefined,
        end_time: isHourlyCommercial ? selectedEndTime : undefined,
        selected_slot: property?.category === 'event_venue' ? selectedSlot : undefined,
        food_preference: property?.category === 'event_venue' ? foodPreference : undefined,
        payment_type: property?.category === 'event_venue' ? paymentType : 'full',
      });
      // Soft lock created — show confirmation; payment integration is mocked
      navigate(`${user.role === 'admin' ? '/admin/assisted-booking/confirmation' : '/guest/booking-confirmation'}?booking_id=${res.data.booking_id}`);
    } catch (e) {
      const detail = e.response?.data?.detail;
      setBookingError(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(item => item.msg).join('; ') : 'Failed to create booking');
    } finally {
      setBooking(false);
    }
  };

  const handleBookNowWithQuotation = () => {
    handleBookNow(null, quotationPaymentType);
  };

  const handleDownloadQuotation = () => {
    const qtnNo = `QTN-${Math.floor(100000 + Math.random() * 900000)}`;
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Booking Quotation - X-Space360</title>
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1c1c1c; margin: 40px; background: #ffffff; }
          .header { display: flex; justify-content: space-between; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px; }
          .title { font-size: 26px; font-weight: 900; color: #7f1d1d; letter-spacing: -0.5px; }
          .subtitle { font-size: 11px; font-weight: 700; color: #4b5563; text-transform: uppercase; margin-top: 5px; }
          .details-grid { display: grid; grid-template-cols: 1fr 1fr; gap: 20px; background-color: #f9fafb; border: 1px solid #e5e7eb; padding: 20px; border-radius: 16px; margin-top: 30px; }
          .details-title { font-size: 10px; font-weight: 800; color: #6b7280; text-transform: uppercase; margin-bottom: 5px; }
          .details-value { font-weight: 800; font-size: 14px; color: #111827; }
          .details-sub { font-size: 12px; color: #4b5563; margin-top: 2px; }
          .meta-grid { display: grid; grid-template-cols: 1fr 1fr 1fr; gap: 15px; margin-top: 20px; }
          .meta-card { background-color: #f9fafb; padding: 15px; border-radius: 12px; border: 1px solid #e5e7eb; }
          .table { width: 100%; border-collapse: collapse; margin-top: 30px; border-radius: 16px; overflow: hidden; border: 1px solid #e5e7eb; }
          .table th { background-color: #f3f4f6; text-align: left; padding: 12px 20px; font-size: 10px; font-weight: 800; color: #4b5563; text-transform: uppercase; }
          .table td { padding: 15px 20px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #1f2937; }
          .table tr:last-child td { border-bottom: none; }
          .total-row { background-color: #f9fafb; font-weight: 900; }
          .total-price { color: #b45309; font-size: 18px; }
          .footer-note { text-align: center; margin-top: 50px; font-size: 11px; color: #6b7280; font-weight: bold; text-transform: uppercase; }
          @media print {
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div style="max-width: 800px; margin: 0 auto;">
          <div class="header">
            <div>
              <div class="title">X-SPACE360</div>
              <div class="subtitle">Premium Venue Booking & Hospitality</div>
            </div>
            <div style="text-align: right;">
              <div class="subtitle">Quotation No: ${qtnNo}</div>
              <div class="subtitle">Date: ${new Date().toLocaleDateString('en-IN')}</div>
            </div>
          </div>
          
          <div class="details-grid">
            <div>
              <div class="details-title">Venue Details</div>
              <div class="details-value">${property.title}</div>
              <div class="details-sub">${formatAddress(property.address, property.city)}</div>
            </div>
            <div style="text-align: right;">
              <div class="details-title">Guest Details</div>
              <div class="details-value">${user?.full_name || 'Valued Guest'}</div>
              <div class="details-sub">${user?.email || 'N/A'}</div>
            </div>
          </div>

          <div class="meta-grid">
            <div class="meta-card">
              <div class="details-title">Duration</div>
              <div class="details-value" style="font-size: 13px;">${nights} Day${nights > 1 ? 's' : ''}</div>
            </div>
            <div class="meta-card">
              <div class="details-title">Dates</div>
              <div class="details-value" style="font-size: 13px;">${checkIn} to ${checkOut}</div>
            </div>
            <div class="meta-card">
              <div class="details-title">Selected Slot</div>
              <div class="details-value" style="font-size: 13px; text-transform: capitalize;">${selectedSlot || 'N/A'}</div>
            </div>
          </div>

          <table class="table">
            <thead>
              <tr>
                <th colspan="2">Item Description</th>
                <th style="text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colspan="2">Venue Rent: ₹${Math.round(eventVenueRate).toLocaleString('en-IN')} × ${nights} day${nights !== 1 ? 's' : ''} =</td>
                <td style="text-align: right; font-weight: 800;">₹${Math.round(eventVenueTotal).toLocaleString('en-IN')}</td>
              </tr>
              ${property.category === 'event_venue' && foodPreference && (foodPreference === 'non_veg' ? property.non_veg_price : property.veg_price) > 0 ? `
              <tr>
                <td colspan="2">Food Charges: ₹${eventPlatePrice.toLocaleString('en-IN')} × ${eventGuestCount} Guests × ${nights} day${nights !== 1 ? 's' : ''} =</td>
                <td style="text-align: right; font-weight: 800;">₹${eventFoodTotal.toLocaleString('en-IN')}</td>
              </tr>
              ` : ''}
              ${discountAmount > 0 ? `
              <tr>
                <td colspan="2">Coupon Discount${bookingQuote?.coupon_code ? ` (${bookingQuote.coupon_code})` : ''}</td>
                <td style="text-align: right; font-weight: 800; color:#047857;">-Rs.${Math.round(discountAmount).toLocaleString('en-IN')}</td>
              </tr>
              ` : ''}
              <tr>
                <td colspan="2">Taxes & GST (${taxPercent}%)</td>
                <td style="text-align: right; font-weight: 800;">Rs.${Math.round(taxes).toLocaleString('en-IN')}</td>
              </tr>
              <tr class="total-row">
                <td colspan="2" style="font-size: 13px; text-transform: uppercase;">Total Amount</td>
                <td style="text-align: right;" class="total-price">₹${Math.round(total).toLocaleString('en-IN')}</td>
              </tr>
            </tbody>
          </table>

          <div class="footer-note">
            Thank you for choosing X-Space360. Generated dynamically on booking request.
          </div>
          
          <div class="no-print" style="margin-top: 40px; text-align: center;">
            <button onclick="window.print()" style="padding: 12px 30px; background-color: #b45309; color: white; border: none; border-radius: 8px; font-weight: 800; cursor: pointer; text-transform: uppercase; font-size: 12px; letter-spacing: 1px;">Print / Save PDF</button>
          </div>
        </div>
      </body>
      </html>
    `;
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `XSpace360_Quotation_${qtnNo}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-stone flex items-center justify-center">
        <p className="text-charcoal-light">{t('loadingProperty')}</p>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="min-h-screen bg-stone flex items-center justify-center">
        <div className="text-center">
          <Building2 className="w-16 h-16 text-charcoal-light mx-auto mb-4" />
          <p className="text-charcoal mb-4">{error || t('propertyNotFound')}</p>
          <button onClick={() => navigate('/guest/browse')} className="btn-primary">
            {t('back')}
          </button>
        </div>
      </div>
    );
  }


  const propertySlug = property.slug || property.property_slug || property.property_id;
  const propertyPath = `/property/${propertySlug}`;
  const propertyName = property.title || property.name || 'Property';
  const propertyType = formatPropertyTypeLabel(property.property_type || property.propertyType || property.category || 'property');
  const propertyCity = property.city || 'India';
  const bedroomLabel = getBhkTypeLabel(property.category, property.bhk_type || property.bedrooms, property.max_guests);
  const guestCapacity = Number(property.guestCapacity || property.max_guests || property.maxGuests || 0);
  const propertyTypeValue = `${property.property_type || property.propertyType || property.type || ''}`.toLowerCase();
  const isSignatureSeries = Number(property.price_per_night || property.price || 0) >= 50000 && propertyTypeValue === 'villa';
  const seoImages = images
    .map((img) => toAbsoluteSiteUrl(img))
    .filter(Boolean);
  const coverImage = toAbsoluteSiteUrl(property.coverImage || property.cover_image) || seoImages[0];
  const amenitiesForSeo = Array.isArray(property.amenities) ? property.amenities : [];
  const propertySeoDescription = `Book ${propertyName}, a ${propertyType} in ${propertyCity}${bedroomLabel ? ` with ${bedroomLabel}` : ''}, ${guestCapacity ? `${guestCapacity} guest capacity` : 'flexible capacity'} and selected amenities.`;
  const propertyKeywords = [
    `${propertyType} in ${propertyCity}`,
    `${propertyCity} property booking`,
    propertyName,
    ...amenitiesForSeo.slice(0, 6).map((amenity) => `${formatReadableText(amenity)} ${propertyCity}`)
  ].filter(Boolean);
  const propertyFaqs = [
    {
      question: `What type of property is ${propertyName}?`,
      answer: `${propertyName} is a ${propertyType} listed in ${propertyCity} on X-Space360.`
    },
    {
      question: `How many guests can stay at ${propertyName}?`,
      answer: `${propertyName} can host ${guestCapacity || 'the configured number of'} guests. Guests above the included capacity may be charged as per the host pricing rules.`
    },
    {
      question: `What is the starting price for ${propertyName}?`,
      answer: `The starting price for ${propertyName} is Rs ${Number(property.display_price_per_night ?? property.customer_price_per_night ?? property.price_per_night ?? property.price ?? 0).toLocaleString('en-IN')} per ${property.pricing_cycle === 'hourly' ? 'hour' : property.pricing_cycle === 'weekly' ? 'week' : property.pricing_cycle === 'monthly' ? 'month' : property.category === 'commercial' ? 'day' : 'night'}.`
    },
    {
      question: `Where is ${propertyName} located?`,
      answer: `${propertyName} is located in ${formatAddress(property.address, propertyCity, property.state)}.`
    }
  ];
  const propertyEntitySchema = {
    "@type": property.category === "commercial" ? "Place" : "Accommodation",
    "@id": `${SITE_URL}${propertyPath}#property`,
    "name": propertyName,
    "description": formatPropertyDescription(property.description, property) || propertySeoDescription,
    "url": `${SITE_URL}${propertyPath}`,
    "image": seoImages.length ? seoImages : [coverImage].filter(Boolean),
    "address": {
      "@type": "PostalAddress",
      "streetAddress": property.address || "",
      "addressLocality": propertyCity,
      "addressRegion": property.state || "",
      "postalCode": property.pin_code || "",
      "addressCountry": "IN"
    },
    "geo": property.latitude && property.longitude ? {
      "@type": "GeoCoordinates",
      "latitude": Number(property.latitude),
      "longitude": Number(property.longitude)
    } : undefined,
    "amenityFeature": amenitiesForSeo.map((amenity) => ({
      "@type": "LocationFeatureSpecification",
      "name": formatReadableText(amenity),
      "value": true
    })),
    "maximumAttendeeCapacity": guestCapacity || undefined,
    "numberOfRooms": property.bhk_type || property.bedrooms || undefined,
    "offers": {
      "@type": "Offer",
      "price": Number(property.display_price_per_night ?? property.customer_price_per_night ?? property.price_per_night ?? property.price ?? 0),
      "priceCurrency": "INR",
      "availability": property.status === "live" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      "url": `${SITE_URL}${propertyPath}`
    },
    "aggregateRating": (property.rating || reviewSummary.rating_avg) && (property.review_count || reviewSummary.rating_count) ? {
      "@type": "AggregateRating",
      "ratingValue": Number(property.rating || reviewSummary.rating_avg),
      "reviewCount": Number(property.review_count || reviewSummary.rating_count),
      "bestRating": "5",
      "worstRating": "1"
    } : undefined,
    "review": reviews.slice(0, 5).map((review) => ({
      "@type": "Review",
      "author": {
        "@type": "Person",
        "name": review.guest_name || review.user_name || "Guest"
      },
      "datePublished": review.created_at ? String(review.created_at).substring(0, 10) : undefined,
      "reviewBody": review.comment || "",
      "reviewRating": {
        "@type": "Rating",
        "ratingValue": Number(review.rating || 5),
        "bestRating": "5",
        "worstRating": "1"
      }
    }))
  };
  const propertySchema = {
    "@context": "https://schema.org",
    "@graph": [
      propertyEntitySchema,
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}${propertyPath}#faq`,
        "mainEntity": propertyFaqs.map((faq) => ({
          "@type": "Question",
          "name": faq.question,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": faq.answer
          }
        }))
      }
    ]
  };
  const seoBreadcrumbs = [
    { name: "Home", url: "/" },
    { name: property.category === "residential" ? "Residential" : property.category === "commercial" ? "Commercial" : "Event Venues", url: getSeoUrlForFilters({ category: property.category }) },
    { name: property.city, url: getSeoUrlForFilters({ category: property.category, city: property.city }) },
    { name: propertyName, url: propertyPath }
  ];

  return (
    <div className="min-h-screen bg-stone selection:bg-terracotta selection:text-white pb-36 lg:pb-0">
      <SEO
        title={`${propertyName} in ${propertyCity}`}
        description={propertySeoDescription}
        path={propertyPath}
        image={coverImage}
        keywords={propertyKeywords}
        type="property"
        schema={propertySchema}
        breadcrumbs={seoBreadcrumbs}
        seo={property?.seo}
      />
      {/* Header */}
      <header className="glass py-4 sticky top-0 z-50">
        <div className="relative mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 md:px-8">
          {/* Left Logo */}
          <div 
            className="flex items-center space-x-2 sm:space-x-3 cursor-pointer group shrink-0" 
            onClick={() => navigate('/')}
          >
            <img src="/logo.png" alt="X-Space360 Logo" className="h-8 w-auto object-contain" />
          </div>

          <div ref={headerSearchRef} className="absolute left-1/2 hidden h-11 w-[540px] max-w-[48vw] -translate-x-1/2 xl:flex items-center rounded-full border border-gray-200 bg-[#f8f8f8] px-2 shadow-sm">
            <div className="flex min-w-0 flex-1 items-center px-4 text-sm font-medium text-charcoal">
              <span className="truncate">{propertyName}</span>
            </div>
            <button type="button" onClick={() => openBookingCalendar('header')} className="border-l border-gray-300 px-7 text-left text-sm font-medium text-charcoal transition hover:text-terracotta">
              <span className="block whitespace-nowrap">{checkIn && checkOut ? `${new Date(`${checkIn}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date(`${checkOut}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'Select Date'}</span>
            </button>
            <div className="relative border-l border-gray-300 px-7">
              <button type="button" onClick={() => setShowHeaderGuestDropdown((value) => !value)} className="flex text-left text-sm font-medium text-charcoal transition hover:text-terracotta">
                <span className="whitespace-nowrap">{adultGuests} {property.category === 'commercial' ? 'Staff' : adultGuests === 1 ? 'Guest' : 'Guests'}</span>
              </button>
              {showHeaderGuestDropdown && (
                <>
                  <button type="button" aria-label="Close guest picker" className="fixed inset-0 z-40 cursor-default" onClick={() => setShowHeaderGuestDropdown(false)} />
                  <div className="absolute right-0 top-[calc(100%+14px)] z-50 w-64 rounded-2xl border border-gray-100 bg-white p-4 shadow-premium">
                    <p className="text-sm font-bold text-charcoal">{property.category === 'commercial' ? 'Staff' : 'Guests'}</p>
                    <p className="mt-1 text-xs text-charcoal-muted">Choose who will be visiting.</p>
                    <div className="mt-4 flex items-center justify-between">
                      <button type="button" onClick={() => updateAdultGuests(-1)} disabled={adultGuests <= 1} className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-charcoal disabled:opacity-40">−</button>
                      <span className="text-base font-bold text-charcoal">{adultGuests}</span>
                      <button type="button" onClick={() => updateAdultGuests(1)} disabled={!canAddChargeableGuest} className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-charcoal disabled:opacity-40">+</button>
                    </div>
                    <button type="button" onClick={() => setShowHeaderGuestDropdown(false)} className="mt-4 w-full rounded-xl bg-charcoal py-2 text-xs font-bold uppercase tracking-wider text-white">Done</button>
                  </div>
                </>
              )}
            </div>
            <button type="button" onClick={() => openBookingCalendar('header')} className="grid h-9 w-9 place-items-center rounded-full bg-charcoal text-white transition hover:bg-terracotta" aria-label="Search availability">
              <Search className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => user ? navigate('/dashboard') : navigate('/login')}
              className="grid h-10 w-10 place-items-center rounded-full border border-gray-200 bg-white text-charcoal transition hover:border-terracotta hover:text-terracotta"
              aria-label={user ? 'My dashboard' : 'Sign in'}
              title={user ? 'My dashboard' : 'Sign in'}
            >
              <Users className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1216px] px-4 py-8 md:px-8">
        <div className="relative z-30 mb-4 animate-fade-in">
           <nav aria-label="Breadcrumb" className="mb-1 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs font-medium">
             <Link to="/" className="shrink-0 text-terracotta transition-colors hover:text-charcoal">Home</Link>
             <ChevronRight className="h-3.5 w-3.5 shrink-0 text-charcoal-muted/60" />
             <Link to={`/guest/browse?category=${encodeURIComponent(property.category || '')}`} className="shrink-0 text-terracotta transition-colors hover:text-charcoal">
               {formatCategoryLabel(property.category) || 'Spaces'}
             </Link>
             <ChevronRight className="h-3.5 w-3.5 shrink-0 text-charcoal-muted/60" />
             <span className="truncate text-charcoal-muted">{formatPropertyTypeLabel(property.property_type || property.property_subtype || property.category) || 'Space'}</span>
           </nav>
        </div>

        {/* Premium Gallery */}
        <div className="relative group mb-5 animate-slide-up" data-testid="gallery">
          {isSignatureSeries && <SeriesRibbon className="absolute left-0.5 top-5 z-30" />}
          {!isSignatureSeries && propertyType && (
            <span className="pointer-events-none absolute left-0 top-5 z-30 flex items-center gap-1 rounded-r-full bg-gradient-to-b from-[#E9C16A] to-[#D29A35] py-[5px] pl-2.5 pr-2.5 text-[10.5px] font-bold text-white shadow-md">
              <BadgeCheck className="h-3 w-3" />{propertyType}
              <span className="absolute -bottom-1 left-0 h-1 w-1.5 bg-[#8A5F17] [clip-path:polygon(0_0,100%_0,100%_100%)]" />
            </span>
          )}
          <div className="absolute right-3 top-3 z-30 flex items-center gap-2">
            <ShareDropdown
              property={property}
              align="right"
              trigger={
                <button type="button" aria-label="Share" className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-charcoal shadow transition hover:bg-white">
                  <Share2 className="h-[18px] w-[18px]" />
                </button>
              }
            />
            <button type="button" onClick={() => handleWishlistToggle(property.property_id)} aria-label={wishlist.includes(property.property_id) ? 'Remove from wishlist' : 'Save to wishlist'} className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-charcoal shadow transition hover:bg-white">
              <Heart className={`h-[18px] w-[18px] ${wishlist.includes(property.property_id) ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 overflow-hidden rounded-2xl lg:grid-cols-4">
            <div
              className="lg:col-span-2 lg:row-span-2 relative overflow-hidden group/main bg-stone-200 aspect-[4/3] lg:aspect-auto rounded-xl"
              onTouchStart={(e) => { e.currentTarget.dataset.sx = String(e.touches[0].clientX); }}
              onTouchEnd={(e) => {
                const n = resolvedImages.length;
                const dx = e.changedTouches[0].clientX - Number(e.currentTarget.dataset.sx || 0);
                if (n > 1 && Math.abs(dx) > 40) setImgIdx((i) => (dx < 0 ? (i + 1) % n : (i - 1 + n) % n));
              }}
            >
              {/* Skeleton / Placeholder state while image is loading */}
              <div className="absolute inset-0 bg-stone-200 animate-pulse flex items-center justify-center pointer-events-none z-0">
                <Camera className="w-10 h-10 text-stone-400 opacity-40" />
              </div>
              <img
                src={mainImage.src}
                alt={property.title}
                className="relative z-10 w-full h-80 lg:h-[27rem] object-cover transition-transform duration-1000 group-hover/main:scale-105"
                data-testid="gallery-main-image"
                loading="eager"
                decoding="async"
                sizes="(min-width: 1024px) 50vw, 100vw"
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = PROPERTY_IMAGE_FALLBACK;
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover/main:opacity-100 transition-opacity duration-500 z-10"></div>
              
              {resolvedImages.length > 1 && (
                <div className="absolute inset-0 flex items-center justify-between px-6 opacity-0 group-hover/main:opacity-100 transition-opacity duration-300 z-20">
                  <button
                    onClick={() => setImgIdx((i) => (i - 1 + resolvedImages.length) % resolvedImages.length)}
                    className="w-12 h-12 glass flex items-center justify-center rounded-full hover:bg-white transition-all shadow-premium"
                    data-testid="gallery-prev"
                  >
                    <ChevronLeft className="w-6 h-6 text-charcoal" />
                  </button>
                  <button
                    onClick={() => setImgIdx((i) => (i + 1) % resolvedImages.length)}
                    className="w-12 h-12 glass flex items-center justify-center rounded-full hover:bg-white transition-all shadow-premium"
                    data-testid="gallery-next"
                  >
                    <ChevronRight className="w-6 h-6 text-charcoal" />
                  </button>
                </div>
              )}
              
              <div className="absolute bottom-6 right-6 glass px-4 py-2 rounded-full border border-white/30 shadow-premium z-20 hidden">
                 <span className="text-[10px] font-bold tracking-tight text-charcoal uppercase tracking-widest">
                    {imgIdx + 1} / {resolvedImages.length || 1} {t('photos')}
                 </span>
              </div>
            </div>
            {resolvedImages.slice(1, 5).map((img, i) => (
              <button
                key={img.src + i}
                onClick={() => setImgIdx(i + 1)}
                className="hidden lg:block relative overflow-hidden group/thumb bg-stone-200 rounded-xl"
              >
                <div className="absolute inset-0 bg-stone-200 animate-pulse flex items-center justify-center pointer-events-none z-0">
                  <Camera className="w-6 h-6 text-stone-400 opacity-40" />
                </div>
                <img
                  src={img.src}
                  alt=""
                  className="relative z-10 w-full h-[13.25rem] object-cover transition-transform duration-700 group-hover/thumb:scale-110"
                  loading="lazy"
                  decoding="async"
                  sizes="25vw"
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = PROPERTY_IMAGE_FALLBACK;
                  }}
                />
                <div className="absolute inset-0 bg-charcoal/20 opacity-0 group-hover/thumb:opacity-100 transition-opacity z-10"></div>
                {i === 3 && resolvedImages.length > 5 && (
                  <div className="absolute inset-0 z-20 grid place-items-center bg-black/45 text-[18px] font-semibold text-white">+{resolvedImages.length - 5} More</div>
                )}
              </button>
            ))}
            {resolvedImages.length > 1 && (
              <div className="pointer-events-none absolute bottom-5 left-4 z-20 flex items-center gap-1 lg:hidden" data-testid="gallery-dots">
                {resolvedImages.slice(0, 10).map((_, i) => (
                  <span key={i} className={`rounded-full bg-white transition-all ${i === imgIdx ? 'h-[7px] w-[7px]' : 'h-[5px] w-[5px] opacity-60'}`} />
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGallery(true)}
              className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[12px] font-semibold text-charcoal shadow-lg lg:hidden"
            >
              <Grid className="h-3.5 w-3.5" /> View Photos
            </button>
            <button 
              onClick={() => setShowGallery(true)}
              className="absolute bottom-6 right-6 glass px-6 py-3 rounded-2xl border border-white/40 shadow-premium hidden lg:flex items-center space-x-2 hover:bg-white transition-all group/btn z-20"
            >
               <Grid className="w-4 h-4 text-terracotta group-hover/btn:rotate-90 transition-transform" />
               <span className="text-xs font-bold tracking-tight text-charcoal uppercase tracking-widest">{t('showAllPhotos')}</span>
            </button>
          </div>
        </div>

        {/* Section tabs (stay under the header while scrolling) */}
        <div className="sticky top-[72px] z-40 mb-8 overflow-x-auto border-b border-gray-200 bg-[#fafafa]/95 backdrop-blur no-scrollbar">
          <div className="flex min-w-max gap-7">
            {DETAIL_TABS.filter((tab) => (tab.needs === 'units' ? propertyUnits.length > 0 : tab.needs === 'meals' ? propertyHasMeals(property) : true)).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  const el = document.getElementById(tab.id);
                  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' });
                }}
                className={`relative whitespace-nowrap py-3.5 text-[14px] font-medium !transform-none transition-colors ${activeTab === tab.id ? 'text-charcoal' : 'text-gray-500 hover:text-charcoal'}`}
              >
                {tab.label}
                {activeTab === tab.id && <span className="absolute inset-x-0 -bottom-px h-[2px] bg-charcoal" />}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-12 animate-slide-up" style={{ animationDelay: '200ms' }}>
            {/* Title, location, key numbers and the first amenities */}
            <section id="pd-overview" className="scroll-mt-40">
              <h1 className="font-serif-hero text-[32px] font-semibold leading-tight text-charcoal md:text-[38px]" data-testid="property-title">{propertyName}</h1>
              {(() => {
                const cat = property.category;
                const plural = (n, w) => `${n} ${n === 1 ? w : `${w}s`}`;
                const rooms = Number(property.bedrooms) > 0 ? plural(Number(property.bedrooms), cat === 'commercial' ? 'cabin' : cat === 'event_venue' ? 'green room' : 'bedroom') : null;
                const baths = Number(property.bathrooms) > 0 ? plural(Number(property.bathrooms), cat === 'residential' ? 'bathroom' : 'washroom') : null;
                const parts = [
                  guestCapacity > 0 ? plural(guestCapacity, cat === 'commercial' ? 'staff member' : 'guest').replace('staff members', 'staff') : null,
                  rooms,
                  baths,
                  Number(property.area_sqft) > 0 ? `${Number(property.area_sqft).toLocaleString('en-IN')} sq.ft` : null,
                ].filter(Boolean);
                return parts.length ? <p className="mt-2 text-[16px] font-medium text-charcoal" data-testid="property-summary-line">{parts.join(' · ')}</p> : null;
              })()}
              <p className="mt-2 text-[14px] text-gray-500">
                {property.location_unlocked
                  ? formatAddress(property.address, property.city, property.state, property.pin_code)
                  : [property.locality, property.city, property.state].filter(Boolean).join(', ')}
              </p>
              {property.review_count > 0 && (
                <button type="button" onClick={() => { const el = document.getElementById('pd-reviews'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' }); }} className="mt-1 text-[14px] font-medium text-[#2563eb] !transform-none">
                  {property.rating > 0 ? `${Number(property.rating).toFixed(1)} · ` : ''}{property.review_count} {property.review_count === 1 ? 'Review' : 'Reviews'}
                </button>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                {guestCapacity > 0 && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#bfdcf7] bg-[#f3f9ff] px-4 py-2.5 text-[14px] text-charcoal"><Users className="h-[18px] w-[18px]" strokeWidth={1.6} />{property.category === 'commercial' ? 'Up to ' + guestCapacity + ' staff' : 'Up to ' + guestCapacity + ' Guests'}</span>
                )}
                {Number(property.bedrooms || property.rooms) > 0 && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#bfdcf7] bg-[#f3f9ff] px-4 py-2.5 text-[14px] text-charcoal"><Building2 className="h-[18px] w-[18px]" strokeWidth={1.6} />{Number(property.bedrooms || property.rooms)} {(() => { const n = Number(property.bedrooms || property.rooms); const w = property.category === 'commercial' ? 'Cabin' : property.category === 'event_venue' ? 'Green room' : 'Bedroom'; return n === 1 ? w : w + 's'; })()}</span>
                )}
                {Number(property.bathrooms || property.baths) > 0 && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#bfdcf7] bg-[#f3f9ff] px-4 py-2.5 text-[14px] text-charcoal"><Bath className="h-[18px] w-[18px]" strokeWidth={1.6} />{Number(property.bathrooms || property.baths)} {(() => { const n = Number(property.bathrooms || property.baths); const w = property.category === 'residential' ? 'Bathroom' : 'Washroom'; return n === 1 ? w : w + 's'; })()}</span>
                )}
                {property.area_sqft && Number(property.area_sqft) > 0 && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#bfdcf7] bg-[#f3f9ff] px-4 py-2.5 text-[14px] text-charcoal"><Grid className="h-[18px] w-[18px]" strokeWidth={1.6} />{property.area_sqft} sq.ft</span>
                )}
                {property.pet_friendly && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#bfdcf7] bg-[#f3f9ff] px-4 py-2.5 text-[14px] text-charcoal"><PawPrint className="h-[18px] w-[18px]" strokeWidth={1.6} />Pet Friendly</span>
                )}
                {propertyHasMeals(property) && (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#bfdcf7] bg-[#f3f9ff] px-4 py-2.5 text-[14px] text-charcoal"><UtensilsCrossed className="h-[18px] w-[18px]" strokeWidth={1.6} />Meals Available</span>
                )}
              </div>

              {(property.amenities || []).length > 0 && (
                <div className="mt-6 flex flex-wrap items-start gap-x-4 gap-y-4">
                  {(property.amenities || []).slice(0, 5).map((a) => (
                    <AmenityBadge key={a} icon={getAmenityIcon(a)} label={formatAmenityLabel(a)} stacked />
                  ))}
                  {(property.amenities || []).length > 5 && (
                    <button type="button" onClick={() => { setShowAllAmenities(true); const el = document.getElementById('pd-amenities'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' }); }} className="self-center text-[14px] font-medium text-[#2563eb] !transform-none">
                      +{(property.amenities || []).length - 5} Amenities
                    </button>
                  )}
                </div>
              )}

              {getGreatFor(property).length > 0 && (
                <div className="mt-8 border-t border-gray-200 pt-6">
                  <p className="mb-3 text-[14px] font-semibold text-charcoal">Great for:</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {getGreatFor(property).map(({ key, icon: Icon, title, text }) => (
                      <div key={key} className="rounded-2xl border border-gray-200 bg-white px-4 py-3.5">
                        <Icon className="h-5 w-5 text-charcoal" strokeWidth={1.5} />
                        <p className="mt-3 text-[15px] font-medium text-charcoal">{title}</p>
                        <p className="mt-0.5 text-[13px] text-gray-500">{text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Host: photo, name and the number to call */}
            {property.host && (
              <div className="flex flex-col gap-4 rounded-xl bg-[#e6f1fd] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="relative shrink-0">
                    <img
                      src={property.host.profile_image || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(property.host.full_name || 'Host')}`}
                      alt={property.host.full_name}
                      className="h-14 w-14 rounded-full border-2 border-white bg-stone object-cover"
                    />
                    <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-sage text-white shadow-sm"><ShieldCheck className="h-3 w-3" /></span>
                  </div>
                  <div className="min-w-0">
                    <p className="break-words text-[16px] font-semibold leading-tight text-charcoal">{t('hostedBy').replace('{name}', property.host.full_name)}</p>
                    <p className="mt-1 text-[12px] text-gray-600">
                      {(property.host.is_superhost || property.host.superhost) ? `${t('superhost')} · ` : ''}
                      {t('joined').replace('{year}', property.host.created_at ? new Date(property.host.created_at).getFullYear() : '2024')}
                    </p>
                  </div>
                </div>
                {property.host.phone && (
                  <a href={`tel:${property.host.phone}`} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-charcoal px-4 py-2 text-[13px] font-semibold text-white" style={{ textDecoration: 'none' }}>
                    <Phone className="h-4 w-4" />{property.host.phone}
                  </a>
                )}
              </div>
            )}

            <div id="pd-units" className="scroll-mt-40" />
            <UnitCards
              property={baseProperty}
              availability={unitAvailability}
              datesChosen={Boolean(checkIn && checkOut)}
              selectedUnitId={selectedUnitId}
              onSelect={handleSelectUnit}
              attention={unitAttention}
              priceSuffix={property.category === 'commercial' ? (property.pricing_cycle === 'hourly' ? '/ hour' : property.pricing_cycle === 'weekly' ? '/ week' : property.pricing_cycle === 'monthly' ? '/ month' : '/ day') : '/ night'}
              sizeLabel={(bhk) => (bhk ? getBhkTypeLabel(property.category, bhk, null) : null)}
            />

            {/* AEO Quick Facts */}
            <section aria-labelledby="property-quick-facts">
              <h2 id="property-quick-facts" className="font-serif-hero text-[26px] font-semibold text-charcoal mb-2">
                Property details
              </h2>
              <p className="mb-5 text-[13px] text-gray-500">
                {propertyName} is a {propertyType} in {propertyCity} with pricing, guest capacity and booking details shown below.
              </p>
              <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                {[
                  { icon: MapPin, label: 'Location', value: propertyCity ? `${propertyCity}${property.state ? `, ${property.state}` : ''}` : null },
                  { icon: Building2, label: 'Property type', value: propertyType },
                  { icon: Users, label: property.category === 'commercial' ? 'Staff capacity' : 'Guest capacity', value: guestCapacity ? `${guestCapacity} ${property.category === 'commercial' ? 'staff' : 'guests'}` : null },
                  { icon: CalendarIcon, label: isHourlyCommercial ? 'Minimum booking' : 'Minimum stay', value: isHourlyCommercial ? '1 hour' : property.minimum_stay_days ? `${property.minimum_stay_days} ${property.category === 'commercial' || property.category === 'event_venue' ? (Number(property.minimum_stay_days) === 1 ? 'day' : 'days') : (Number(property.minimum_stay_days) === 1 ? 'night' : 'nights')}` : null },
                  ...(property.category === 'event_venue'
                    ? [{ icon: Clock, label: 'Booking slots', value: availableSlots.map((slot) => slot.label).join(' | ') }]
                    : [
                      { icon: Clock, label: 'Check-in time', value: formatListingTime(property.check_in_time) },
                      { icon: Clock, label: 'Check-out time', value: formatListingTime(property.check_out_time) },
                    ]),
                  { icon: CreditCard, label: 'Starting price', value: roundedDisplayPricePerNight > 0 ? `Rs ${roundedDisplayPricePerNight.toLocaleString('en-IN')}` : null },
                  { icon: CheckCircle2, label: 'Extra person price', value: formatExtraPersonPrice(property.extra_guest_price) },
                ].filter(fact => fact.value && fact.value !== 'Not specified').map((fact) => {
                  const Icon = fact.icon;
                  return (
                    <div key={fact.label} className="flex items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-gray-300 bg-white text-charcoal">
                        <Icon className="h-5 w-5" strokeWidth={1.5} />
                      </span>
                      <div>
                        <p className="text-[12px] text-gray-500">{fact.label}</p>
                        <p className="text-[14px] font-semibold text-charcoal">{fact.value}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Description */}
            <div className="prose prose-sand max-w-none">
              <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-4 flex items-center">
                 {t('aboutThisSpace')}
              </h2>
              <p className="text-charcoal-muted font-medium text-lg leading-relaxed whitespace-pre-line">
                {formatPropertyDescription(property.description, property)}
              </p>
            </div>

            {/* Rules & refund policy: the platform refund rules and this property's timings */}
            <section id="pd-policy" className="scroll-mt-40">
              <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-5">Rules &amp; Refund Policy</h2>
              <div className="relative grid grid-cols-3 gap-4">
                <div className="absolute left-4 right-4 top-4 hidden border-t border-dashed border-gray-300 sm:block" />
                {[
                  { tone: 'bg-emerald-100 text-emerald-600', mark: '✓', title: '100% Refund', hint: '7 or more days before check-in' },
                  { tone: 'bg-amber-100 text-amber-600', mark: '◐', title: '50% Refund', hint: '3 to 6 days before check-in' },
                  { tone: 'bg-red-100 text-red-500', mark: '✕', title: 'No Refund', hint: 'Less than 72 hours before check-in' },
                ].map((step) => (
                  <div key={step.title} className="relative">
                    <span className={`relative z-10 grid h-8 w-8 place-items-center rounded-full text-[14px] font-bold ${step.tone}`}>{step.mark}</span>
                    <p className="mt-3 text-[14px] font-semibold text-charcoal">{step.title}</p>
                    <p className="mt-0.5 text-[12px] text-gray-500">{step.hint}</p>
                  </div>
                ))}
              </div>
              <div className="mt-5 space-y-2 text-[13px] text-gray-600">
                <p>{property.category === 'event_venue'
                  ? `Event slots: ${availableSlots.map((slot) => slot.label).join(', ')}`
                  : `Check-in time: ${formatListingTime(property.check_in_time)}, Check-out time: ${formatListingTime(property.check_out_time)}`}</p>
                {property.minimum_stay_days > 1 && <p>Minimum stay: {property.minimum_stay_days} {isHourlyCommercial ? 'hour(s)' : 'nights'}</p>}
                <p>Refunds go back to the original payment method and take 8-10 business days to credit after approval. The platform convenience fee and payment gateway charges are non-refundable.</p>
                <Link to="/refund-policy" className="inline-block font-medium text-[#2563eb] hover:underline">Read the full Cancellation &amp; Refund Policy</Link>
              </div>
            </section>

            {/* Spaces: one card per photo category the host chose when uploading */}
            {(() => {
              const order = ['Exterior', 'Living area', 'Bedroom', 'Kitchen', 'Bathroom', 'Balcony', 'Other'];
              const groups = {};
              resolvedImages.forEach((img) => { (groups[img.category] = groups[img.category] || []).push(img); });
              const names = Object.keys(groups).sort((a, b) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b)));
              if (names.length < 2) return null;
              // amenities that belong to each kind of space, taken from what the host ticked
              const KEYWORDS = {
                Bedroom: ['air', 'ac', 'wifi', 'tv', 'heat', 'wardrobe', 'bed', 'workstation', 'desk'],
                Bathroom: ['geyser', 'hot', 'bath', 'shower', 'toilet', 'towel'],
                Kitchen: ['kitchen', 'fridge', 'microwave', 'cook', 'dining', 'food'],
                'Living area': ['tv', 'wifi', 'sofa', 'game', 'fireplace', 'music', 'ac', 'air'],
                Balcony: ['balcony', 'view', 'terrace', 'garden'],
                Exterior: ['parking', 'pool', 'garden', 'cctv', 'security', 'lawn', 'bonfire', 'bbq'],
              };
              const amenitiesFor = (name) => {
                const keys = KEYWORDS[name] || [];
                return (property.amenities || [])
                  .filter((a) => { const text = String(a).toLowerCase().replace(/^custom_/, '').replace(/_/g, ' '); return keys.some((k) => text.split(' ').some((w) => w === k || (k.length > 3 && w.startsWith(k)))); })
                  .slice(0, 4)
                  .map((a) => formatAmenityLabel(a));
              };
              const openSpace = (name) => {
                setShowGallery(true);
                window.setTimeout(() => document.getElementById(`cat-${name}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
              };
              const scrollSlider = (dir) => { const el = document.getElementById('spaces-slider'); if (el) el.scrollBy({ left: dir * 320, behavior: 'smooth' }); };
              return (
                <section id="pd-spaces" className="scroll-mt-40">
                  <div className="mb-5 flex items-center justify-between">
                    <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal">Spaces</h2>
                    {names.length > 2 && (
                      <div className="hidden gap-2 md:flex">
                        <button type="button" onClick={() => scrollSlider(-1)} aria-label="Previous spaces" className="grid h-9 w-9 place-items-center rounded-full border border-gray-300 bg-white text-charcoal !transform-none transition hover:border-charcoal"><ChevronLeft className="h-5 w-5" /></button>
                        <button type="button" onClick={() => scrollSlider(1)} aria-label="Next spaces" className="grid h-9 w-9 place-items-center rounded-full border border-gray-300 bg-white text-charcoal !transform-none transition hover:border-charcoal"><ChevronRight className="h-5 w-5" /></button>
                      </div>
                    )}
                  </div>
                  <div id="spaces-slider" className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 no-scrollbar md:mx-0 md:px-0">
                    {names.map((name) => {
                      const list = groups[name];
                      const items = amenitiesFor(name);
                      return (
                        <div key={name} className="flex w-[240px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-gray-300 bg-white">
                          <button type="button" onClick={() => openSpace(name)} className="relative block aspect-[16/10] w-full overflow-hidden bg-sand-200 !transform-none" aria-label={`Open ${name} photos`}>
                            <img src={list[0].src} alt={name} className="h-full w-full object-cover" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = PROPERTY_IMAGE_FALLBACK; }} />
                            <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
                            <span className="absolute right-0 top-2.5 rounded-l-md bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white">{list.length} {list.length === 1 ? 'photo' : 'photos'}</span>
                            <span className="absolute bottom-2.5 left-3 text-[14px] font-semibold text-white">{name}</span>
                          </button>
                          <div className="flex flex-1 flex-col px-3.5 py-3">
                            <ul className="space-y-1 text-[12px] leading-snug text-gray-600">
                              <li className="flex gap-2"><span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-gray-400" />{list.length} {list.length === 1 ? 'photo' : 'photos'} of the {String(name).toLowerCase()}.</li>
                              {items.length > 0 && <li className="flex gap-2"><span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-gray-400" />Includes {items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0]}.</li>}
                            </ul>
                            <button type="button" onClick={() => openSpace(name)} className="mt-auto pt-3 text-left text-[12px] font-medium text-[#2563eb] !transform-none hover:underline">
                              {list.length > 1 ? `+${list.length - 1} more ${list.length - 1 === 1 ? 'photo' : 'photos'}` : 'View photo'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* Videos & Virtual Tours Section */}
            {(property.video_url || property.youtube_short_url || property.youtube_long_url) && (
              <div className="space-y-6">
                <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-4 flex items-center">
                   Videos & Virtual Tours
                </h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {property.video_url && (
                    <div className="bg-white rounded-3xl p-4 border border-gray-100 shadow-premium space-y-3">
                      <h3 className="text-xs font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">Walkthrough Video</h3>
                      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black">
                        <video
                          src={getImageUrl(property.video_url)}
                          controls
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  )}

                  {property.youtube_long_url && (
                    <div className="bg-white rounded-3xl p-4 border border-gray-100 shadow-premium space-y-3">
                      <h3 className="text-xs font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">Full YouTube Tour</h3>
                      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black">
                        <VideoTour url={property.youtube_long_url} />
                      </div>
                    </div>
                  )}

                  {property.youtube_short_url && (
                    <div className="bg-white rounded-3xl p-4 border border-gray-100 shadow-premium space-y-3 md:col-span-2 max-w-sm mx-auto w-full">
                      <h3 className="text-xs font-bold tracking-tight text-charcoal-muted uppercase tracking-widest text-center">YouTube Short Tour</h3>
                      <div className="aspect-[9/16] w-full rounded-2xl overflow-hidden bg-black max-h-[500px]">
                        <VideoTour url={property.youtube_short_url} vertical />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Event Details */}
            {property.category === 'event_venue' && (
              <div>
                <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-6 flex items-center">
                   Event Venue Details
                </h2>
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-300 bg-white px-5 py-4">
                  <span className="text-[13px] text-gray-500">Venue rent</span>
                  <span className="text-[20px] font-bold text-charcoal">₹{Number(property.price_per_night || 0).toLocaleString('en-IN')}</span>
                  <span className="text-[12px] text-gray-500">/ day</span>
                </div>
              </div>
            )}

            {/* Venue Policies Section */}
            {property.category === 'event_venue' && property.house_rules && property.house_rules.startsWith('{') && (
              <div className="mb-8">
                <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-6 flex items-center">
                   Venue Policies
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {(() => {
                    try {
                      const policies = JSON.parse(property.house_rules);
                      const groupedPolicies = [];
                      const processedKeys = new Set();

                      if (policies.timings_morning_start && policies.timings_morning_end) {
                        groupedPolicies.push(['Morning Slot', `${policies.timings_morning_start} to ${policies.timings_morning_end}`]);
                        processedKeys.add('timings_morning_start');
                        processedKeys.add('timings_morning_end');
                      }
                      if (policies.timings_afternoon_start && policies.timings_afternoon_end) {
                        groupedPolicies.push(['Afternoon Slot', `${policies.timings_afternoon_start} to ${policies.timings_afternoon_end}`]);
                        processedKeys.add('timings_afternoon_start');
                        processedKeys.add('timings_afternoon_end');
                      }
                      if (policies.timings_evening_start && policies.timings_evening_end) {
                        groupedPolicies.push(['Evening Slot', `${policies.timings_evening_start} to ${policies.timings_evening_end}`]);
                        processedKeys.add('timings_evening_start');
                        processedKeys.add('timings_evening_end');
                      }

                      Object.entries(policies).forEach(([key, val]) => {
                        if (!processedKeys.has(key)) {
                          groupedPolicies.push([key, val]);
                        }
                      });

                      return groupedPolicies.map(([key, val]) => {
                        if (!val) return null;
                        const label = key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                        const displayVal = formatVenuePolicyValue(key, val);
                        if (!displayVal) return null;
                        return (
                          <div key={key} className="bg-white p-4 rounded-2xl border border-gray-100 flex items-center justify-between">
                            <span className="text-sm font-bold text-charcoal-muted truncate mr-2">{label}</span>
                            <span className="text-sm font-bold tracking-tight text-charcoal">{displayVal}</span>
                          </div>
                        );
                      });
                    } catch (e) {
                      return null;
                    }
                  })()}
                </div>
              </div>
            )}

            {/* Non-Event House Rules Section */}
            {property.category !== 'event_venue' && property.house_rules && !property.house_rules.startsWith('{') && (
              <div className="mb-8">
                <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-4 flex items-center">
                   House Rules
                </h2>
                <p className="text-charcoal-muted font-medium text-sm leading-relaxed whitespace-pre-line bg-white p-6 rounded-2xl border border-gray-100">
                  {property.house_rules}
                </p>
              </div>
            )}

            {/* Cook & Taxi Services Section */}
            {property.has_taxi && (
              <div className="mb-8">
                <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-4 flex items-center">
                   {lang === 'mr' ? 'सेवा आणि स्वयंपाक पर्याय' : lang === 'hi' ? 'सेवाएं और रसोई विकल्प' : 'Services & Kitchen'}
                </h2>
                <div className="space-y-5">
                  {property.has_taxi && (
                    <div className="flex items-start gap-4">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-gray-300 bg-white text-charcoal">
                        <Car className="h-5 w-5" strokeWidth={1.5} />
                      </div>
                      <div>
                        <h3 className="mb-0.5 text-[15px] font-semibold text-charcoal">
                          {lang === 'mr' ? 'टॅक्सी सेवा उपलब्ध' : lang === 'hi' ? 'टैक्सी सेवा उपलब्ध' : 'Taxi Service Available'}
                        </h3>
                        <p className="text-[13px] leading-relaxed text-gray-600">
                          {lang === 'mr' ? 'या मालमत्तेवर टॅक्सी किंवा वाहतूक सेवा उपलब्ध आहे (शुल्क लागू असू शकते).' : 
                           lang === 'hi' ? 'इस संपत्ति पर टैक्सी या परिवहन सेवा उपलब्ध है (शुल्क लागू हो सकते हैं)।' : 
                           'Taxi or transportation assistance service is available at this property (charges may apply).'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Amenities Section */}
            <div id="pd-amenities" className="scroll-mt-40">
              <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-6">Amenities</h2>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:gap-x-8 sm:gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                {(property.amenities || []).slice(0, 9).map((a, index) => (
                  // phones show the first 6; larger screens show 9. The rest open in a window.
                  <div key={a} className={index >= 6 ? 'hidden sm:block' : ''}>
                    <AmenityBadge icon={getAmenityIcon(a)} label={formatAmenityLabel(a)} />
                  </div>
                ))}
              </div>
              {(property.amenities || []).length > 6 && (
                <button type="button" onClick={() => setShowAllAmenities(true)} className={`mt-6 rounded-lg border border-gray-300 px-4 py-2 text-[14px] font-medium text-charcoal !transform-none transition hover:bg-gray-50 ${(property.amenities || []).length <= 9 ? 'sm:hidden' : ''}`}>
                  Show all {(property.amenities || []).length} Amenities
                </button>
              )}
              {showAllAmenities && createPortal(
                <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/55 sm:items-center sm:p-6" onClick={() => setShowAllAmenities(false)}>
                  <div className="flex max-h-[88vh] w-full max-w-[640px] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="All amenities">
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 pb-3 pt-5">
                      <h3 className="font-serif-hero text-[24px] font-semibold text-charcoal">All amenities</h3>
                      <button type="button" onClick={() => setShowAllAmenities(false)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-gray-100 text-charcoal transition hover:bg-gray-200"><X className="h-4 w-4" /></button>
                    </div>
                    <div className="overflow-y-auto px-6 py-5">
                      <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                        {(property.amenities || []).map((a) => (
                          <AmenityBadge key={a} icon={getAmenityIcon(a)} label={formatAmenityLabel(a)} />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>,
                document.body
              )}
            </div>

            {/* Meals: veg / non-veg plates for venues, cook and kitchen for homes */}
            {propertyHasMeals(property) && (() => {
              const sellsPlates = property.category === 'event_venue' || Boolean(property.has_cook);
              const vegPrice = Number(property.veg_price) > 0 && sellsPlates ? Number(property.veg_price) : 0;
              const nonVegPrice = Number(property.non_veg_price) > 0 && sellsPlates ? Number(property.non_veg_price) : 0;
              const options = [vegPrice > 0 ? 'veg' : null, nonVegPrice > 0 ? 'non_veg' : null].filter(Boolean);
              const active = options.includes(foodPreference) ? foodPreference : options[0];
              const platePrice = active === 'non_veg' ? nonVegPrice : vegPrice;
              const menu = (property.packages || []).find((pkg) => (pkg.type === 'veg') === (active === 'veg'));
              const menuItems = menu ? Object.entries(menu.items || {}).filter(([, count]) => Number(count) > 0) : [];
              const foodLabel = property.food_type ? (property.food_type === 'both' ? 'Veg & Non-Veg' : property.food_type === 'veg' ? 'Veg only' : 'Non-Veg only') : null;
              return (
                <section id="pd-meals" className="scroll-mt-40">
                  <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-5">Meals</h2>
                  <div className="rounded-2xl border border-gray-300 bg-gradient-to-br from-[#fbf1d6] via-[#fcf9ef] to-[#e1efe6] p-4 sm:p-5">
                    <div className="relative h-[190px] overflow-hidden rounded-xl">
                      <img src="/assets/ui/meals-banner.webp" alt="Freshly cooked Indian meals" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                      <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-3 text-white">
                        <div>
                          <p className="font-serif-hero text-[22px] leading-tight">{options.length > 0 ? 'Choose your menu' : 'Home-style meals'}</p>
                          <p className="text-[13px] text-white/90">{options.length > 0 ? (foodLabel ? `Food option: ${foodLabel}` : 'Veg and non-veg plates') : 'Cooked fresh at the property'}</p>
                        </div>
                        {platePrice > 0 && (
                          <span className="rounded-full bg-white/95 px-4 py-1.5 text-[15px] font-semibold text-charcoal">
                            ₹{platePrice.toLocaleString('en-IN')} <span className="text-[12px] font-normal text-gray-600">/ plate</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {options.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-3" role="radiogroup" aria-label="Meal preference">
                        {options.map((key) => (
                          <button
                            key={key}
                            type="button"
                            role="radio"
                            aria-checked={active === key}
                            onClick={() => setFoodPreference(key)}
                            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-medium !transform-none transition ${active === key ? 'border-charcoal bg-charcoal text-white' : 'border-gray-300 bg-white text-charcoal hover:border-charcoal'}`}
                          >
                            <span className={`grid h-4 w-4 place-items-center rounded-sm border-2 bg-white ${key === 'veg' ? 'border-green-600' : 'border-red-600'}`}>
                              <span className={`h-2 w-2 rounded-full ${key === 'veg' ? 'bg-green-600' : 'bg-red-600'}`} />
                            </span>
                            <span className="leading-none">{key === 'veg' ? 'Veg' : 'Non-Veg'}</span>
                            <span className={`text-[12px] font-semibold leading-none ${active === key ? 'text-white' : 'text-charcoal'}`}>₹{(key === 'veg' ? vegPrice : nonVegPrice).toLocaleString('en-IN')}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {menuItems.length > 0 && (
                      <ul className="mt-4 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
                        {menuItems.map(([item, count]) => (
                          <li key={item} className="flex items-center gap-2.5 text-[14px] text-charcoal">
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-charcoal" strokeWidth={1.5} />
                            <span className="min-w-0 flex-1">{item}</span>
                            <span className="text-[12px] font-medium text-gray-500">x{count}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <ul className="mt-4 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-gray-700">
                      {options.length > 0 && <li>Rates are per plate{property.category === 'event_venue' ? '. The plate price is added to your booking total' : ''}.</li>}
                      {property.category === 'event_venue' && options.length > 0 && <li>Choose Veg or Non-Veg here or in the booking box. Both stay in sync.</li>}
                      {property.has_cook && <li>Personal cook available for home-cooked meals{Number(property.cook_price) > 0 ? `. Cook charge: ₹${Number(property.cook_price).toLocaleString('en-IN')} per day` : ''}.</li>}
                      {property.has_self_cook && <li>Guests can use the kitchen facility to prepare their own meals (free, included).</li>}
                    </ul>
                  </div>
                </section>
              );
            })()}

            {/* Property FAQ Section */}
            <section aria-labelledby="property-faq">
              <h2 id="property-faq" className="scroll-mt-40 font-serif-hero text-[26px] font-semibold text-charcoal mb-2">
                Frequently asked questions
              </h2>
              <p className="mb-3 text-[13px] text-gray-500">
                Direct answers about {propertyName} for guests comparing properties before booking.
              </p>
              <div>
                {propertyFaqs.map((faq) => (
                  <article key={faq.question} className="border-b border-gray-200 py-4">
                    <h3 className="mb-1.5 text-[15px] font-semibold text-charcoal">{faq.question}</h3>
                    <p className="text-[14px] leading-relaxed text-gray-600">{faq.answer}</p>
                  </article>
                ))}
              </div>
            </section>

            <ExploreYourStay summary={buildStaySummary(property, { amenityLabel: formatAmenityLabel, typeLabel: propertyType })} />

            {/* Nearby Famous Places Section */}
            {(
              <div id="pd-location" className="scroll-mt-40 animate-slide-up">
                <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-5">Location</h2>
                {(() => {
                  const unlocked = Boolean(property.location_unlocked);
                  const lat = Number(property.latitude);
                  const lng = Number(property.longitude);
                  const query = Number.isFinite(lat) && Number.isFinite(lng) && lat && lng
                    ? `${lat},${lng}`
                    : encodeURIComponent(formatAddress(property.address, property.city, property.state));
                  // Locked guests still see the area: the API gives a point rounded to ~1 km, shown wide and blurred.
                  const mapSrc = `https://maps.google.com/maps?q=${query}&z=${unlocked ? 15 : 11}&output=embed`;
                  const nearby = property.nearby_places || [];
                  return (
                    <div>
                      <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                        <div className="relative h-[240px] overflow-hidden rounded-2xl border border-gray-200 bg-[#eef2ee]">
                          <iframe
                            title="Property location"
                            src={mapSrc}
                            className={`h-full w-full ${unlocked ? '' : 'pointer-events-none scale-110 blur-[5px]'}`}
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                          />
                          {!unlocked && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/45 px-5 text-center">
                              <span className="grid h-10 w-10 place-items-center rounded-full bg-charcoal text-white"><Lock className="h-[18px] w-[18px]" /></span>
                              <p className="text-[14px] font-semibold text-charcoal">Exact location unlocks after booking</p>
                              <p className="text-[12px] text-gray-700">{user ? 'Once your booking is confirmed, the exact pin appears here.' : 'Log in and confirm a booking to see the exact pin.'}</p>
                              {!user && (
                                <button type="button" onClick={() => navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)} className="rounded-md bg-charcoal px-4 py-1.5 text-[12px] font-semibold text-white !transform-none">Log in</button>
                              )}
                            </div>
                          )}
                        </div>
                        {nearby.length > 0 && (
                          <div>
                            <span className="inline-block rounded-full bg-charcoal px-3 py-1.5 text-[12px] font-semibold text-white">Nearby Attractions</span>
                            <div className="mt-3 max-h-[190px] space-y-2 overflow-y-auto pr-1">
                              {nearby.map((place, idx) => (
                                <div key={idx} className="flex items-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-[14px] text-charcoal">
                                  <MapPin className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.6} />
                                  <span className="min-w-0 flex-1 truncate">{place}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <p className="mt-4 text-[14px] leading-relaxed text-gray-700">
                        <span className="font-semibold text-charcoal">{property.city ? `Around ${property.city}` : 'Around the property'}</span>
                        {unlocked
                          ? ` · ${formatAddress(property.address, property.city, property.state)}`
                          : ` · ${[property.city, property.state].filter(Boolean).join(', ')}. The full address and directions are shared once your booking is confirmed.`}
                      </p>
                      {unlocked && (
                        <a href={`https://www.google.com/maps/search/?api=1&query=${query}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[14px] font-semibold text-[#2563eb]">Open in Google Maps</a>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Interactive Availability Calendar */}
            <div>
              <h2 className="font-serif-hero text-[26px] font-semibold text-charcoal mb-6 flex items-center">
                 {t('availability')}
              </h2>
              <div className="rounded-2xl border border-gray-200 bg-white p-6" data-testid="availability-calendar">
                <div className="flex items-center justify-between mb-8">
                  <button
                    onClick={goPrev}
                    className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-stone transition-colors border border-gray-100"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <span className="text-xl font-bold tracking-tight text-charcoal tracking-tight">
                    {(MONTH_NAMES_LOCALIZED[lang] || MONTH_NAMES_LOCALIZED['en'])[calMonth - 1]} {calYear}
                  </span>
                  <button
                    onClick={goNext}
                    className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-stone transition-colors border border-gray-100"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="grid grid-cols-7 text-center mb-4">
                  {(WEEKDAYS_LOCALIZED[lang] || WEEKDAYS_LOCALIZED['en']).map((d) => (
                    <div key={d} className="text-[10px] font-bold tracking-tight text-charcoal-muted tracking-[0.2em]">{d}</div>
                  ))}
                </div>
                
                <div className="grid grid-cols-7 gap-2">
                  {cells.map((d, idx) => {
                    if (!d) return <div key={idx} className="h-14" />;
                    const iso = toISO(d);
                    const past = iso < todayISO;
                    const blocked = isBlocked(iso);
                    const dateStatus = getCalendarDateStatus(iso);
                    const booked = dateStatus === 'booked';
                    const manuallyBlocked = dateStatus === 'blocked';
                    const isStart = iso === checkIn;
                    const isEnd = iso === checkOut;
                    const inRange = checkIn && checkOut && iso > checkIn && iso < checkOut;
                    const disabled = past;
                    
                    return (
                      <button
                        key={idx}
                        disabled={disabled}
                        onClick={() => handleDayClick(d)}
                        className={`h-14 rounded-2xl text-sm font-bold tracking-tight transition-all relative overflow-hidden group ${
                          past
                            ? 'text-charcoal-muted/30 bg-stone cursor-not-allowed'
                            : booked
                            ? 'text-red-600 bg-red-50/80 hover:bg-red-50 border border-dashed border-red-200 cursor-pointer'
                            : manuallyBlocked
                            ? 'text-gray-600 bg-gray-100/80 hover:bg-gray-100 border border-dashed border-gray-300 cursor-pointer'
                            : isStart || isEnd
                            ? 'bg-charcoal text-white shadow-elevated scale-105 z-10'
                            : inRange
                            ? 'bg-terracotta/10 text-terracotta'
                            : 'hover:bg-gray-50 text-charcoal'
                        }`}
                      >
                        {d.getDate()}
                        {booked && <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-500"></div>}
                        {manuallyBlocked && <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-gray-500"></div>}
                        {isStart && <div className="absolute top-2 left-1/2 -translate-x-1/2 text-[8px] uppercase font-bold tracking-tight opacity-50">{t('inLabel')}</div>}
                        {isEnd && <div className="absolute top-2 left-1/2 -translate-x-1/2 text-[8px] uppercase font-bold tracking-tight opacity-50">{t('outLabel')}</div>}
                      </button>
                    );
                  })}
                </div>
                
                <div className="mt-8 flex flex-wrap gap-6 border-t border-sand-100 pt-6">
                   <div className="flex items-center space-x-2">
                      <div className="w-3 h-3 rounded-full border border-gray-200"></div>
                      <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">{t('available')}</span>
                   </div>
                   <div className="flex items-center space-x-2">
                      <div className="w-3 h-3 rounded-full bg-gray-300 border border-gray-400"></div>
                      <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">Blocked</span>
                   </div>
                   <div className="flex items-center space-x-2">
                      <div className="w-3 h-3 rounded-full bg-red-500"></div>
                      <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">Booked</span>
                   </div>
                   <div className="flex items-center space-x-2">
                      <div className="w-3 h-3 rounded-full bg-charcoal"></div>
                      <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">{t('selected')}</span>
                   </div>
                </div>
              </div>
            </div>

            {/* Reviews Section */}
            <div>
               <h2 id="pd-reviews" className="scroll-mt-40 font-serif-hero text-[26px] font-semibold text-charcoal mb-8 flex items-center">
                 {t('reviews')}
               </h2>
               
               {(() => {
                 const rating = Number(property.rating || 0);
                 const total = Number(property.review_count || reviews.length || 0);
                 const label = rating >= 4.5 ? 'Guest Favourite!' : rating >= 4 ? 'Loved by guests' : rating > 0 ? 'Guest rating' : 'No ratings yet';
                 return (
                   <div className="mb-6 rounded-xl border border-[#e6cf8a] bg-gradient-to-br from-[#fbf1d6] via-[#fcf9ef] to-[#e1efe6] p-4 sm:p-6">
                     <div className="flex flex-col gap-6 sm:flex-row sm:items-stretch">
                       <div className="flex shrink-0 flex-col items-center justify-center rounded-lg bg-white/70 px-8 py-5 text-center sm:min-w-[170px]">
                         <span className="text-[44px] font-bold leading-none tracking-tight text-charcoal">{rating ? rating.toFixed(1) : '0.0'}</span>
                         <div className="mt-2 flex gap-0.5">
                           {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-3 w-3 ${n <= Math.round(rating) ? 'fill-[#c9a227] text-[#c9a227]' : 'text-gray-300'}`} />)}
                         </div>
                         <span className="mt-2 text-[14px] text-charcoal">{label}</span>
                         <span className="mt-1 text-[11px] font-medium text-[#2563eb] underline">{total} {total === 1 ? 'Review' : 'Reviews'}</span>
                       </div>
                       <div className="hidden w-px self-stretch bg-gray-200 sm:block" />
                       <div className="grid flex-1 grid-cols-1 content-center gap-x-8 gap-y-4 sm:grid-cols-2">
                         {reviewSummary?.sub_avgs && Object.entries(reviewSummary.sub_avgs).map(([k, v]) => (
                           <div key={k} className="space-y-1.5">
                             <div className="flex items-center justify-between text-[13px] font-medium text-charcoal">
                               <span>{t(k)}</span>
                               <span>{Number(v).toFixed(1)}</span>
                             </div>
                             <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                               <div className="h-full rounded-full bg-[#c9a227]" style={{ width: `${(Number(v) / 5) * 100}%` }} />
                             </div>
                           </div>
                         ))}
                       </div>
                     </div>
                   </div>
                 );
               })()}

               {/* Add Review Form */}
               <ReviewForm user={user} propertyId={id} t={t} setProperty={setProperty} onSuccess={fetchReviews} />

               {reviews.length > 0 && (
                 <div className="mb-5 mt-8 flex flex-wrap items-center gap-2">
                   <div className="relative">
                     <select value={reviewSort} onChange={(e) => setReviewSort(e.target.value)} className="appearance-none rounded-full bg-charcoal py-2 pl-4 pr-9 text-[13px] font-medium text-white outline-none" aria-label="Sort reviews">
                       <option value="recent">Most recent</option>
                       <option value="high">Highest rated</option>
                       <option value="low">Lowest rated</option>
                     </select>
                     <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white" />
                   </div>
                   <span className="mx-1 hidden h-7 w-px bg-gray-300 sm:block" />
                   {[['all', 'All'], ['5', '5 star'], ['4', '4 star'], ['3', '3 star & below']].map(([value, text]) => (
                     <button key={value} type="button" onClick={() => setReviewFilter(value)} className={`rounded-full border px-4 py-2 text-[13px] font-medium !transform-none transition ${reviewFilter === value ? 'border-charcoal bg-charcoal text-white' : 'border-gray-300 bg-white text-charcoal hover:border-charcoal'}`}>{text}</button>
                   ))}
                 </div>
               )}

               {(() => {
                 const filtered = reviews
                   .filter((r) => reviewFilter === 'all' || (reviewFilter === '3' ? Number(r.overall_rating) <= 3 : Math.round(Number(r.overall_rating)) === Number(reviewFilter)))
                   .sort((a, b) => (reviewSort === 'high' ? b.overall_rating - a.overall_rating : reviewSort === 'low' ? a.overall_rating - b.overall_rating : new Date(b.created_at) - new Date(a.created_at)));
                 const shown = showAllReviews ? filtered : filtered.slice(0, 4);
                 if (reviews.length === 0) {
                   return (
                     <div className="rounded-xl border border-dashed border-gray-300 bg-white py-12 text-center">
                       <p className="text-sm font-medium text-charcoal-muted">{t('noReviews')}</p>
                     </div>
                   );
                 }
                 return (
                   <>
                     <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                       {shown.map((r) => (
                         <div key={r.review_id} className="flex flex-col rounded-xl border border-gray-300 bg-white p-5">
                           <div className="flex items-start justify-between gap-3">
                             <div className="flex min-w-0 items-center gap-3">
                               <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#b9895b] text-[13px] font-semibold uppercase text-white">{(r.guest_display_name || 'G').slice(0, 2)}</span>
                               <div className="min-w-0">
                                 <h4 className="truncate text-[16px] font-semibold text-charcoal">{r.guest_display_name || 'Verified Guest'}</h4>
                                 <span className="text-[12px] text-gray-500">{new Date(r.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span>
                               </div>
                             </div>
                             <span className="flex shrink-0 items-center gap-1 text-[15px] font-semibold text-charcoal">
                               <Star className="h-4 w-4 fill-[#f97316] text-[#f97316]" />{Number(r.overall_rating).toFixed(0)}<span className="text-[12px] font-normal text-gray-400">/5</span>
                             </span>
                           </div>
                           <p className="mt-4 text-[14px] leading-relaxed text-charcoal line-clamp-4">{r.comment || 'An exceptional experience at this wonderful property.'}</p>
                         </div>
                       ))}
                     </div>
                     {filtered.length === 0 && <p className="py-8 text-center text-sm text-gray-500">No reviews match this filter.</p>}
                     {filtered.length > 4 && (
                       <button type="button" onClick={() => setShowAllReviews((v) => !v)} className="mt-6 rounded-lg border border-gray-300 px-4 py-2.5 text-[14px] font-medium text-charcoal !transform-none transition hover:bg-gray-50">
                         {showAllReviews ? 'Show fewer reviews' : `Show all ${filtered.length} Reviews`}
                       </button>
                     )}
                   </>
                 );
               })()}
            </div>
          </div>

          {/* Sticky Booking Widget */}
          <div className="lg:col-span-1">
            <div ref={bookingCardRef} className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto rounded-2xl border border-gray-300 bg-gradient-to-br from-[#fbf1d6] via-[#fcf9ef] to-[#e1efe6] p-6 no-scrollbar animate-slide-up" style={{ animationDelay: '400ms' }}>
              <div className="flex items-baseline justify-between mb-3">
                <div>
                  {property.category === 'event_venue' ? (
                    <>
                      <span className="text-3xl font-bold tracking-tight text-charcoal tracking-tight">
                        ₹{roundedDisplayPricePerNight.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-bold tracking-tight text-charcoal-muted uppercase tracking-widest ml-1">
                        / day venue rent
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-3xl font-bold tracking-tight text-charcoal tracking-tight">
                        ₹{pricingDisplayMode === 'per_person' ? roundedPerPersonPrice.toLocaleString('en-IN') : roundedDisplayPricePerNight.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-bold tracking-tight text-charcoal-muted uppercase tracking-widest ml-1">
                        {pricingDisplayMode === 'per_person'
                          ? ' / person'
                          : property.category === 'commercial' 
                          ? (property.pricing_cycle === 'hourly' ? ` / ${t('hour')}` : property.pricing_cycle === 'weekly' ? ` / ${t('week')}` : property.pricing_cycle === 'monthly' ? ` / ${t('month')}` : ` / ${t('day')}`)
                          : ` / ${t('night')}`}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <p className="-mt-1 mb-4 text-[12px] text-charcoal-muted" data-testid="price-basis">
                {property.category === 'event_venue'
                  ? '(for the venue) Per day + taxes'
                  : pricingDisplayMode === 'per_person'
                  ? '(for 1 person) + taxes'
                  : `(for 1 ${property.category === 'commercial' ? 'unit' : propertyUnits.length > 0 ? 'room' : 'stay'}) Per ${property.category === 'commercial' ? (property.pricing_cycle === 'hourly' ? 'hour' : property.pricing_cycle === 'weekly' ? 'week' : property.pricing_cycle === 'monthly' ? 'month' : 'day') : 'night'} + taxes`}
              </p>
              {['villa', 'homestay', 'home_stay'].includes(String(property.property_type || property.property_subtype || '').toLowerCase()) && pricingBadgeText && (
                <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-emerald-800">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"><Percent className="h-3.5 w-3.5" strokeWidth={3} /></span>
                  <span className="text-[10px] font-bold leading-4 tracking-wide">{pricingBadgeText}</span>
                </div>
              )}

              {propertyUnits.length > 0 && (
                unitNotice && !selectedUnit ? (
                  <div className={`mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 ${unitAttention ? 'unit-attention' : ''}`} role="status">
                    Please select a unit first — then choose your dates.
                  </div>
                ) : selectedUnit ? (
                  <p className="mb-3 text-xs font-semibold text-charcoal-muted">
                    Booking: <span className="text-charcoal">{selectedUnit.name}</span>
                  </p>
                ) : null
              )}

              <div className="bg-stone/80 rounded-2xl border border-gray-100 mb-6">
                {isHourlyCommercial && (
                  <div className="border-b border-gray-100 p-3">
                    <div className="grid grid-cols-2 rounded-xl bg-white p-1 shadow-sm ring-1 ring-gray-100">
                      <button
                        type="button"
                        onClick={() => {
                          setHourlyBookingMode('single');
                          if (checkIn) setCheckOut(checkIn);
                          setOpenTimeDropdown('');
                        }}
                        className={`rounded-lg px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition-all ${hourlyBookingMode === 'single' ? 'bg-charcoal text-white shadow-sm' : 'text-charcoal-muted hover:bg-stone'}`}
                      >
                        Single Day
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHourlyBookingMode('multi');
                          if (checkIn === checkOut) setCheckOut('');
                          setOpenTimeDropdown('');
                        }}
                        className={`rounded-lg px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition-all ${hourlyBookingMode === 'multi' ? 'bg-charcoal text-white shadow-sm' : 'text-charcoal-muted hover:bg-stone'}`}
                      >
                        Multiple Days
                      </button>
                    </div>
                    <p className="mt-2 px-1 text-[9px] font-semibold text-charcoal-muted">
                      {hourlyBookingMode === 'single' ? 'Book hours for one date.' : 'Book the same hours on every date in the range.'}
                    </p>
                  </div>
                )}
                <div className={`${isHourlySingleDay ? 'grid grid-cols-1' : 'grid grid-cols-2 divide-x divide-sand-200'}`}>
                  <button
                    ref={checkInButtonRef}
                    onClick={() => openBookingCalendar('checkIn')}
                    className="p-4 text-left hover:bg-white transition-colors group rounded-tl-2xl"
                  >
                    <label className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1 block group-hover:text-terracotta transition-colors">{isHourlySingleDay ? 'Booking Date' : property.category === 'event_venue' ? 'Event Date' : isHourlyCommercial ? 'Start Date' : t('checkIn')}</label>
                    <div id="cal-trigger" className="w-full text-xs font-bold tracking-tight text-charcoal bg-transparent outline-none cursor-pointer">
                      {checkIn || 'Select Date'}
                    </div>
                  </button>
                  {!isHourlySingleDay && <button
                    ref={checkOutButtonRef}
                    onClick={() => openBookingCalendar('checkOut')}
                    className="p-4 text-left hover:bg-white transition-colors group rounded-tr-2xl"
                  >
                    <label className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1 block group-hover:text-terracotta transition-colors">{isHourlyCommercial || property.category === 'event_venue' ? 'End Date' : t('checkOut')}</label>
                    <div id="cal-trigger-out" className="w-full text-xs font-bold tracking-tight text-charcoal bg-transparent outline-none cursor-pointer">
                      {checkOut || 'Select Date'}
                    </div>
                  </button>}
                </div>
                {isHourlyCommercial && checkIn && checkOut && (
                  <div className="border-t border-gray-100 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-terracotta" />
                        <label className="text-[9px] font-bold uppercase tracking-widest text-charcoal-muted">Select Hours</label>
                      </div>
                      <span className="text-[10px] font-bold text-terracotta">
                        {hourlyDuration > 0 ? (hourlyDayCount > 1 ? `${hourlyDayCount} Days × ${hourlyDuration} Hrs` : `${hourlyDuration} Hour${hourlyDuration !== 1 ? 's' : ''}`) : 'Choose a valid time'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <HourlyTimeDropdown
                        label="Start Time"
                        value={selectedStartTime}
                        options={availableHourlyStartOptions}
                        open={openTimeDropdown === 'start'}
                        onToggle={() => setOpenTimeDropdown((current) => current === 'start' ? '' : 'start')}
                        onClose={() => setOpenTimeDropdown('')}
                        onChange={(nextStart) => {
                            setSelectedStartTime(nextStart);
                            if ((timeToMinutes(selectedEndTime) ?? 0) <= (timeToMinutes(nextStart) ?? 0)) {
                              setSelectedEndTime(minutesToTime(Math.min(24 * 60, (timeToMinutes(nextStart) ?? 0) + 60)));
                            }
                            setOpenTimeDropdown('');
                          }}
                      />
                      <HourlyTimeDropdown
                        label="End Time"
                        value={selectedEndTime}
                        options={HOURLY_END_OPTIONS.filter((time) => {
                          const minutes = timeToMinutes(time) ?? 0;
                          return minutes > (timeToMinutes(selectedStartTime) ?? 0) && minutes <= hourlyClosingMinutes;
                        })}
                        open={openTimeDropdown === 'end'}
                        align="right"
                        onToggle={() => setOpenTimeDropdown((current) => current === 'end' ? '' : 'end')}
                        onClose={() => setOpenTimeDropdown('')}
                        onChange={(nextEnd) => {
                          setSelectedEndTime(nextEnd);
                          setOpenTimeDropdown('');
                        }}
                      />
                    </div>
                    <p className="mt-2 text-[9px] font-semibold text-charcoal-muted">
                      {hourlyDayCount > 1
                        ? `Every day: ${formatHourlyOption(selectedStartTime)} (${getHourlyPeriod(selectedStartTime)}) → ${formatHourlyOption(selectedEndTime)} (${getHourlyPeriod(selectedEndTime)}) · ${bookingUnits} total hours.`
                        : `${formatHourlyOption(selectedStartTime)} (${getHourlyPeriod(selectedStartTime)}) → ${formatHourlyOption(selectedEndTime)} (${getHourlyPeriod(selectedEndTime)}) · ${hourlyDuration} hour${hourlyDuration !== 1 ? 's' : ''}.`}
                    </p>
                  </div>
                )}
                <div className="p-4 border-t border-gray-100 flex flex-col hover:bg-white transition-colors group gap-4 rounded-b-2xl">
                  <div className="flex items-center w-full justify-between">
                    <div className="flex items-center w-full">
                      <Users className="w-4 h-4 text-charcoal-muted mr-3" />
                      <div className="w-full">
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <label className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest block">
                            {property.category === 'commercial' ? 'Total Staff' : t('totalGuests')}
                          </label>
                          {property.category !== 'event_venue' && property.category !== 'commercial' && (
                            <span className="text-[10px] font-bold tracking-tight text-terracotta uppercase tracking-widest shrink-0">
                              {t('maxGuests').replace('{count}', maxGuests)}
                            </span>
                          )}
                        </div>
                        {property.category === 'event_venue' ? (
                          <div className="relative w-full">
                            <button
                              onClick={() => setShowGuestDropdown(!showGuestDropdown)}
                              className="w-full text-left text-xs font-bold tracking-tight text-charcoal bg-transparent outline-none cursor-pointer flex justify-between items-center"
                            >
                               <span>
                                 {isCustomGuestCount ? `Other (${eventGuestCount} Guests)` :
                                  Number(guests) === 100 ? 'Less than 100' :
                                  Number(guests) === 200 ? '100-200' :
                                  Number(guests) === 300 ? '200-300' :
                                  Number(guests) === 400 ? '300-400' :
                                  Number(guests) === 500 ? '400-500' :
                                  'Less than 100'}
                              </span>
                              <ChevronDown className={`w-3 h-3 transition-transform ${showGuestDropdown ? 'rotate-180' : ''}`} />
                            </button>
                            {showGuestDropdown && (
                              <>
                                <div 
                                  className="fixed inset-0 z-40" 
                                  onClick={() => setShowGuestDropdown(false)}
                                ></div>
                                <div className="absolute top-full left-0 mt-2 w-full min-w-[160px] bg-white border border-gray-100 rounded-xl shadow-premium z-50 overflow-hidden py-1 animate-fade-in">
                                  {[
                                    { v: 100, l: 'Less than 100' },
                                    { v: 200, l: '100-200' },
                                     { v: 300, l: '200-300' },
                                     { v: 400, l: '300-400' },
                                     { v: 500, l: '400-500' },
                                     { v: 'other', l: 'Other' }
                                   ].filter(opt => opt.v === 'other' || opt.v === 100 || opt.v - 100 < maxGuests).map(opt => (
                                     <div
                                       key={opt.v}
                                       onClick={() => {
                                         if (opt.v === 'other') {
                                           setIsCustomGuestCount(true);
                                           setGuests(0);
                                         } else {
                                           setIsCustomGuestCount(false);
                                           setGuests(opt.v);
                                         }
                                         setShowGuestDropdown(false);
                                       }}
                                       className={`px-4 py-2.5 text-xs font-bold cursor-pointer hover:bg-stone transition-colors ${(opt.v === 'other' ? isCustomGuestCount : !isCustomGuestCount && Number(guests) === opt.v) ? 'text-terracotta bg-terracotta/5' : 'text-charcoal'}`}
                                     >
                                       {opt.l}
                                     </div>
                                  ))}
                                </div>
                              </>
                             )}
                             {isCustomGuestCount && (
                               <div className="mt-3">
                                 <label htmlFor="custom-event-guests" className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest block mb-1.5">
                                   Enter Guest Count
                                 </label>
                                 <input
                                   id="custom-event-guests"
                                   type="number"
                                   min="0"
                                   step="1"
                                   value={guests}
                                   onFocus={(e) => e.target.select()}
                                   onChange={(e) => {
                                     const normalizedValue = e.target.value.replace(/^0+(?=\d)/, '');
                                     if (normalizedValue === '') {
                                       setGuests('');
                                       return;
                                     }
                                     const nextGuests = Math.max(0, Math.floor(Number(normalizedValue)));
                                     if (Number.isFinite(nextGuests)) setGuests(nextGuests);
                                   }}
                                   onBlur={() => setGuests((current) => Math.max(0, Math.floor(Number(current) || 0)))}
                                   className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold tracking-tight text-charcoal outline-none focus:border-terracotta"
                                   placeholder="e.g. 750"
                                 />
                                 <p className="mt-1 text-[9px] font-semibold text-charcoal-muted">Enter any guest count.</p>
                               </div>
                             )}
                           </div>
                        ) : property.category === 'commercial' ? (
                          <input
                            type="number"
                            min="1"
                            max={guestLimit}
                            value={guests}
                            onChange={(e) => {
                              const nextGuests = Math.max(1, Math.min(guestLimit, Number(e.target.value) || 1));
                              setGuests(nextGuests);
                            }}
                            className="w-16 text-xs font-bold tracking-tight text-charcoal bg-transparent outline-none"
                          />
                        ) : (
                          <div className="mt-3 space-y-4">
                            {[
                              {
                                key: 'adults',
                                title: 'Adults',
                                subtitle: 'Age 13+',
                                value: adultGuests,
                                minusDisabled: adultGuests <= 1,
                                plusDisabled: !canAddChargeableGuest,
                                onMinus: () => updateAdultGuests(-1),
                                onPlus: () => updateAdultGuests(1),
                              },
                              {
                                key: 'children',
                                title: 'Children',
                                subtitle: 'Ages 2-12',
                                value: childrenGuests,
                                minusDisabled: childrenGuests <= 0,
                                plusDisabled: !canAddChargeableGuest,
                                onMinus: () => updateChildrenGuests(-1),
                                onPlus: () => updateChildrenGuests(1),
                              },
                              {
                                key: 'infants',
                                title: 'Infants',
                                subtitle: 'Under 2',
                                value: infantGuests,
                                minusDisabled: infantGuests <= 0,
                                plusDisabled: infantGuests >= 5,
                                onMinus: () => updateInfantGuests(-1),
                                onPlus: () => updateInfantGuests(1),
                              },
                            ].map((item) => (
                              <div key={item.key} className="flex items-center justify-between">
                                <div>
                                  <div className="text-sm font-bold tracking-tight text-charcoal leading-tight">{item.title}</div>
                                  <div className="text-xs font-medium text-charcoal-muted mt-0.5">{item.subtitle}</div>
                                </div>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={item.onMinus}
                                    disabled={item.minusDisabled}
                                    className="w-8 h-8 rounded-full bg-gray-50 text-charcoal-muted flex items-center justify-center transition-colors hover:bg-sand-200 disabled:opacity-40 disabled:hover:bg-gray-50"
                                    aria-label={`Decrease ${item.title}`}
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <span className="w-5 text-center text-sm font-bold text-charcoal">{item.value}</span>
                                  <button
                                    type="button"
                                    onClick={item.onPlus}
                                    disabled={item.plusDisabled}
                                    className="w-8 h-8 rounded-full bg-gray-50 text-charcoal flex items-center justify-center transition-colors hover:bg-sand-200 disabled:opacity-40 disabled:hover:bg-gray-50"
                                    aria-label={`Increase ${item.title}`}
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    {property.category === 'commercial' && (
                      <span className="text-[10px] font-bold tracking-tight text-terracotta uppercase tracking-widest shrink-0 ml-4">
                        {`MAX ${maxGuests} STAFF`}
                      </span>
                    )}
                  </div>

                  {property.category === 'event_venue' && (Number(property.veg_price) > 0 || Number(property.non_veg_price) > 0) && (
                    <div className="w-full mt-2 pt-3 border-t border-sand-100 flex flex-col space-y-3">
                      <label className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest block">Food Preference</label>
                      <div className="flex flex-col space-y-3">
                        {property.veg_price && Number(property.veg_price) > 0 && (property.food_type === 'veg' || property.food_type === 'both' || !property.food_type) ? (
                          <div 
                          onClick={() => setFoodPreference('veg')}
                          className="flex items-center justify-between cursor-pointer group hover:bg-stone p-2 -mx-2 rounded-lg transition-colors"
                        >
                          <div className="flex items-center space-x-3">
                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${foodPreference === 'veg' ? 'border-green-500' : 'border-gray-200'}`}>
                              {foodPreference === 'veg' && <div className="w-2 h-2 rounded-full bg-green-500" />}
                            </div>
                            <span className="text-sm font-semibold text-charcoal">Vegetarian</span>
                          </div>
                          <div className="text-right flex items-center space-x-2">
                            <span className="text-lg font-bold tracking-tight text-charcoal relative">
                              ₹{property.veg_price || 0}
                              {/* Strike-through effect line requested in image */}
                              <div className="absolute top-1/2 left-0 w-full h-[2px] bg-charcoal transform -translate-y-1/2 rotate-[-10deg]"></div>
                            </span>
                            <span className="text-xs text-charcoal-light">/Plate</span>
                          </div>
                          </div>
                        ) : null}
                        {property.non_veg_price && Number(property.non_veg_price) > 0 && (property.food_type === 'non_veg' || property.food_type === 'both' || !property.food_type) ? (
                          <div 
                          onClick={() => setFoodPreference('non_veg')}
                          className="flex items-center justify-between cursor-pointer group hover:bg-stone p-2 -mx-2 rounded-lg transition-colors"
                        >
                          <div className="flex items-center space-x-3">
                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${foodPreference === 'non_veg' ? 'border-red-500' : 'border-gray-200'}`}>
                              {foodPreference === 'non_veg' && <div className="w-2 h-2 rounded-full bg-red-500" />}
                            </div>
                            <span className="text-sm font-semibold text-charcoal">Non Vegetarian</span>
                          </div>
                          <div className="text-right flex items-center space-x-2">
                            <span className="text-lg font-bold tracking-tight text-charcoal relative">
                              ₹{property.non_veg_price || 0}
                              {/* Strike-through effect line requested in image */}
                              <div className="absolute top-1/2 left-0 w-full h-[2px] bg-charcoal transform -translate-y-1/2 rotate-[-10deg]"></div>
                            </span>
                            <span className="text-xs text-charcoal-light">/Plate</span>
                          </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                  {property.category === 'event_venue' && (
                    <div className="w-full mt-2 pt-3 border-t border-sand-100 flex flex-col space-y-3">
                      <label className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest block">Select Timing Slot</label>
                      <div className="flex flex-col space-y-2">
                        {availableSlots.map(slot => (
                          <div 
                            key={slot.key}
                            onClick={() => setSelectedSlot(slot.key)}
                            className={`flex items-center justify-between cursor-pointer hover:bg-stone/50 px-3 py-2.5 rounded-xl border-2 transition-all ${selectedSlot === slot.key ? 'border-terracotta bg-terracotta/5' : 'border-gray-100 bg-white'}`}
                          >
                            <div className="flex items-center space-x-3">
                              <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${selectedSlot === slot.key ? 'border-terracotta' : 'border-gray-200'}`}>
                                {selectedSlot === slot.key && <div className="w-2 h-2 rounded-full bg-terracotta" />}
                              </div>
                              <span className="text-xs font-bold text-charcoal">{slot.label}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {bookingError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold tracking-tight uppercase tracking-widest rounded-xl p-3 mb-4 animate-shake">
                  {bookingError}
                </div>
              )}

              {bookingUnits > 0 && (
                <div className="mt-6 mb-6 space-y-4 animate-fade-in" data-testid="price-breakdown">
                  {property.category === 'event_venue' ? (
                    <>
                       <div className="flex justify-between items-center">
                         <span className="text-xs font-bold text-charcoal-muted underline decoration-sand-300 underline-offset-4">
                           Venue Rent: ₹{Math.round(eventVenueRate).toLocaleString('en-IN')} × {nights} {property.pricing_cycle === 'hourly' ? t('hour') : property.pricing_cycle === 'weekly' ? t('week') : property.pricing_cycle === 'monthly' ? t('month') : t('day')}{nights !== 1 ? 's' : ''} =
                         </span>
                         <span className="text-sm font-bold tracking-tight text-charcoal">₹{Math.round(eventVenueTotal).toLocaleString('en-IN')}</span>
                       </div>
                      {foodPreference && (foodPreference === 'non_veg' ? property.non_veg_price : property.veg_price) > 0 && (
                         <div className="flex justify-between items-center">
                         <span className="text-xs font-bold text-charcoal-muted underline decoration-sand-300 underline-offset-4">
                           Food Charges: ₹{eventPlatePrice.toLocaleString('en-IN')} × {eventGuestCount} Guests × {nights} {property.pricing_cycle === 'hourly' ? t('hour') : property.pricing_cycle === 'weekly' ? t('week') : property.pricing_cycle === 'monthly' ? t('month') : t('day')}{nights !== 1 ? 's' : ''} =
                         </span>
                         <span className="text-sm font-bold tracking-tight text-charcoal">₹{eventFoodTotal.toLocaleString('en-IN')}</span>
                       </div>
                    )}
                    </>
                  ) : (
                    <>
                    {pricingDisplayMode !== 'per_person' && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-charcoal-muted underline decoration-sand-300 underline-offset-4">
                        {isHourlyCommercial
                          ? <>₹{Math.round(finalNightlyPrice).toLocaleString('en-IN')} × {hourlyDayCount} day{hourlyDayCount !== 1 ? 's' : ''} × {hourlyDuration} hr{hourlyDuration !== 1 ? 's' : ''}</>
                          : <>₹{Math.round(finalNightlyPrice).toLocaleString('en-IN')} × {bookingUnits} {property.category === 'commercial' ? (property.pricing_cycle === 'weekly' ? t('week') : property.pricing_cycle === 'monthly' ? t('month') : t('day')) : t('night')}</>}
                      </span>
                      <span className="text-sm font-bold tracking-tight text-charcoal">₹{Math.round(nightlySubtotal).toLocaleString('en-IN')}</span>
                    </div>
                    )}
                    {pricingDisplayMode === 'per_person' && Number(property?.per_person_price || 0) > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-charcoal-muted underline decoration-sand-300 underline-offset-4">
                          ₹{roundedPerPersonPrice.toLocaleString('en-IN')} × {chargeableGuests} {property.category === 'commercial' ? 'staff' : 'guests'} × {bookingUnits} {isHourlyCommercial ? 'hour' : property.category === 'commercial' ? 'day' : 'night'}{bookingUnits !== 1 ? 's' : ''}
                        </span>
                        <span className="text-sm font-bold tracking-tight text-charcoal">₹{perPersonTotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {extraGuests > 0 && listedExtraGuestPrice > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-terracotta underline decoration-sand-300 underline-offset-4">
                          Extra {property.category === 'commercial' ? 'staff' : 'guests'}: ₹{listedExtraGuestPrice.toLocaleString('en-IN')} × {extraGuests} × {bookingUnits} {isHourlyCommercial ? 'hour' : property.category === 'commercial' ? 'day' : 'night'}{bookingUnits !== 1 ? 's' : ''}
                        </span>
                        <span className="text-sm font-bold tracking-tight text-terracotta">₹{quotedExtraGuestTotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    </>
                  )}
                  {discountAmount > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-emerald-700 underline decoration-emerald-200 underline-offset-4">Coupon Discount</span>
                      <span className="text-sm font-bold tracking-tight text-emerald-700">-Rs.{Math.round(discountAmount).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-charcoal-muted underline decoration-sand-300 underline-offset-4">Taxes & GST ({taxPercent}%)</span>
                    <span className="text-sm font-bold tracking-tight text-charcoal">₹{Math.round(taxes).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="border-t-2 border-sand-100 pt-4 flex justify-between items-center">
                    <span className="text-base font-bold tracking-tight text-charcoal uppercase tracking-tighter">{t('totalAmount')}</span>
                    <span className="text-2xl font-bold tracking-tight text-terracotta" data-testid="total-amount">₹{Math.round(total).toLocaleString('en-IN')}</span>
                  </div>
                  {property.category === 'event_venue' && (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setBookingPaymentType('advance')}
                        className={`text-left p-3 rounded-2xl border-2 transition-all ${bookingPaymentType === 'advance' ? 'border-terracotta bg-terracotta/5' : 'border-gray-100 bg-white hover:border-gray-200'}`}
                      >
                        <span className="block text-[9px] font-bold tracking-tight uppercase tracking-widest text-charcoal-muted">Advance ({advancePercent}%)</span>
                        <span className="block text-lg font-bold tracking-tight text-terracotta mt-1">Rs.{advanceAmount.toLocaleString('en-IN')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBookingPaymentType('full')}
                        className={`text-left p-3 rounded-2xl border-2 transition-all ${bookingPaymentType === 'full' ? 'border-terracotta bg-terracotta/5' : 'border-gray-100 bg-white hover:border-gray-200'}`}
                      >
                        <span className="block text-[9px] font-bold tracking-tight uppercase tracking-widest text-charcoal-muted">Pay Full Amount</span>
                        <span className="block text-lg font-bold tracking-tight text-charcoal mt-1">Rs.{Math.round(total).toLocaleString('en-IN')}</span>
                      </button>
                    </div>
                  )}
                  {availableCoupons.length > 0 && (
                    <div className="mt-2 bg-sage/10 p-3 rounded-xl border border-sage/20">
                      <p className="text-xs font-bold text-sage-dark uppercase tracking-widest mb-1 flex items-center">
                        <Tag className="w-3 h-3 mr-1" />
                        Available Coupons
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {availableCoupons.map(coupon => (
                          <span key={coupon.coupon_id} className="inline-flex items-center px-2 py-1 bg-white border border-sage/30 rounded-md text-xs font-bold tracking-tight text-charcoal tracking-wide">
                            {coupon.code}
                            <span className="text-terracotta ml-1">
                              ({coupon.discount_type === 'percentage' ? `${coupon.discount_value}% OFF` : `₹${coupon.discount_value} OFF`})
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={() => handleBookNow(null, bookingPaymentType)}
                disabled={booking || !checkIn || !checkOut || bookingUnits === 0}
                className="hidden lg:block btn-premium w-full py-4 text-sm shadow-premium disabled:opacity-50 disabled:translate-y-0 transition-all"
              >
                {booking ? (
                   <div className="flex items-center justify-center space-x-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>{t('holdingSpot')}</span>
                   </div>
                ) : (
                   canShowBookingAmount
                     ? `${property.instant_booking ? t('reserveNow') : t('requestBooking')} - Rs.${amountDueNow.toLocaleString('en-IN')}`
                     : `${property.instant_booking ? t('reserveNow') : t('requestBooking')}`
                )}
              </button>

              <p className="mt-3 text-[11px] text-charcoal-muted font-semibold leading-relaxed text-center">
                By continuing, you agree to the <LegalLinks className="inline" context="booking" />.
              </p>

              {property.instant_booking && (
                <div className="mt-3 flex items-center justify-center gap-2 rounded-md bg-[#e8f3ec] px-3 py-2.5 text-center text-[12px] font-medium text-[#1f8a4c]">
                  <BadgeCheck className="h-5 w-5 shrink-0 fill-[#22a355] text-white" strokeWidth={2.25} />
                  <span>Instant booking: confirmed on payment, no host approval needed.</span>
                </div>
              )}

              {property.category === 'event_venue' && (
                <button
                  onClick={() => setShowQuotationModal(true)}
                  disabled={!checkIn || !checkOut || nights === 0}
                  className="w-full mt-3 py-3 border-2 border-charcoal text-charcoal hover:bg-charcoal hover:text-white font-bold tracking-tight text-xs uppercase tracking-widest rounded-2xl transition-all disabled:opacity-50"
                >
                  Get Quotation
                </button>
              )}

              <div className="mt-3 flex items-center justify-center gap-2 rounded-md bg-[#e8f3ec] px-3 py-2.5 text-center text-[12px] font-medium text-[#1f8a4c]">
                <BadgeCheck className="h-5 w-5 shrink-0 fill-[#22a355] text-white" strokeWidth={2.25} />
                <span>{t('securedByProtection')}</span>
              </div>
            </div>
            {bookingCalendarOpen && (
              <DateRangePicker
                open={bookingCalendarOpen}
                anchor={bookingCalendarAnchor}
                checkIn={checkIn}
                checkOut={checkOut}
                minDate={todayISO}
                blockedDates={blockedDates}
                nightlyPrices={calendarNightlyPrices}
                defaultNightlyPrice={displayPricePerNight}
                singleDate={isHourlySingleDay}
                desktopPosition={bookingCalendarPosition}
                onVisibleMonthsChange={fetchCalendarNightlyPrices}
                onChange={({ checkIn: nextCheckIn, checkOut: nextCheckOut }) => {
                  setCheckIn(nextCheckIn);
                  setCheckOut(nextCheckOut);
                  setGuestsConfirmed(false);
                }}
                onClose={() => {
                  setBookingCalendarOpen(false);
                  if (window.innerWidth < 1024 && checkIn && checkOut && !guestsConfirmed) setMobileGuestsOpen(true);
                }}
              />
            )}
          </div>
        </div>

        {/* Recommended Properties */}
        {recommended.length > 0 && (
          <div className="mt-16 pt-16 border-t border-gray-100 animate-slide-up">
            <h2 className="font-serif-hero text-[28px] font-semibold text-charcoal mb-8">
              {isSameCityRecommendation 
                ? t('similarProperties').replace('{city}', property.city)
                : lang === 'mr' ? 'तत्सम जागा' : lang === 'hi' ? 'समान संपत्तियां' : 'Similar Properties'}
            </h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {recommended.map((prop) => (
                <ShowcaseCard key={prop.property_id} item={prop} navigate={navigate} wishlist={wishlist} handleWishlistToggle={handleWishlistToggle} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Full Photo Gallery Modal */}
      {showGallery && (
        <div className="fixed inset-0 z-[100] bg-white animate-in slide-in-from-bottom duration-500 overflow-y-auto">
          <div className="sticky top-0 bg-white/80 backdrop-blur-md px-8 py-6 border-b border-sand-100 flex justify-between items-center z-10">
            <div className="flex items-center space-x-4">
              <button 
                onClick={() => setShowGallery(false)}
                className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center hover:bg-sand-200 transition-colors"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <h2 className="text-xl font-bold tracking-tight text-charcoal tracking-tight">{t('photoTour')}</h2>
            </div>
            <div className="flex items-center space-x-4">
               <button className="p-3 rounded-full hover:bg-gray-50 transition-colors"><Star className="w-5 h-5" /></button>
               <button onClick={() => setShowGallery(false)} className="p-3 rounded-full hover:bg-gray-50 transition-colors"><X className="w-6 h-6" /></button>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-8 py-12">
            {/* Category Filter Pills */}
            <div className="flex space-x-3 mb-16 overflow-x-auto pb-4 scrollbar-hide">
              {allCategories.map(cat => (
                <button
                  key={cat}
                  onClick={() => document.getElementById(`cat-${cat}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  className="flex flex-col items-center space-y-3 min-w-[100px] group"
                >
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-transparent group-hover:border-terracotta transition-all shadow-sm">
                    <img
                      src={groupedImages[cat][0]}
                      alt=""
                      className="w-full h-full object-cover"
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = PROPERTY_IMAGE_FALLBACK;
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest group-hover:text-charcoal">{cat}</span>
                </button>
              ))}
            </div>

            {/* Categorized Sections */}
            {allCategories.map(cat => (
              <div key={cat} id={`cat-${cat}`} className="mb-20 animate-slide-up">
                <div className="flex items-center space-x-4 mb-8">
                   <div className="w-10 h-10 rounded-xl bg-terracotta/10 flex items-center justify-center text-terracotta">
                      <Camera className="w-5 h-5" />
                   </div>
                   <h3 className="text-3xl font-bold tracking-tight text-charcoal tracking-tight">{cat}</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {groupedImages[cat].map((url, idx) => (
                    <div key={url + idx} className="rounded-3xl overflow-hidden shadow-premium group/img">
                      <img 
                        src={url} 
                        alt="" 
                        className="w-full h-[30rem] object-cover transition-transform duration-1000 group-hover/img:scale-105" 
                        loading="lazy"
                        decoding="async"
                        sizes="(min-width: 768px) 50vw, 100vw"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = PROPERTY_IMAGE_FALLBACK;
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showQuotationModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-charcoal/60 backdrop-blur-sm p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl overflow-hidden border border-gray-100 shadow-elevated animate-in zoom-in-95 duration-300">
            {/* Header */}
            <div className="px-8 py-6 border-b border-sand-100 flex justify-between items-center bg-stone/50">
              <div className="flex items-center space-x-3">
                <Sparkles className="w-5 h-5 text-terracotta" />
                <h3 className="text-xl font-bold tracking-tight text-charcoal tracking-tight">Booking Quotation</h3>
              </div>
              <button 
                onClick={() => setShowQuotationModal(false)}
                className="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center hover:bg-sand-200 transition-colors"
              >
                <X className="w-5 h-5 text-charcoal" />
              </button>
            </div>
            
            {/* Content (Printable Area) */}
            <div className="p-8 space-y-6">
              {/* Branding Header */}
              <div className="flex justify-between items-start border-b border-sand-100 pb-6">
                <div>
                  <h4 className="text-xl font-bold tracking-tight text-charcoal tracking-tight">X-SPACE360</h4>
                  <p className="text-[10px] font-bold text-charcoal-muted uppercase tracking-wider">Premium Venue Booking & Hospitality</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-charcoal-muted uppercase tracking-wider">Quotation No: QTN-{Math.floor(100000 + Math.random() * 900000)}</p>
                  <p className="text-xs font-bold text-charcoal-muted uppercase tracking-wider">Date: {new Date().toLocaleDateString('en-IN')}</p>
                </div>
              </div>
              
              {/* Event details */}
              <div className="grid grid-cols-2 gap-6 bg-stone/80 p-5 rounded-2xl border border-sand-100 text-sm">
                <div>
                  <p className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1">Venue Details</p>
                  <p className="font-bold tracking-tight text-charcoal">{property.title}</p>
                  <p className="text-xs text-charcoal-muted font-semibold mt-0.5">{formatAddress(property.address, property.city, property.state)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1">Guest Details</p>
                  <p className="font-bold tracking-tight text-charcoal">{user?.full_name || 'Valued Guest'}</p>
                  <p className="text-xs text-charcoal-muted font-semibold mt-0.5">{user?.email || 'N/A'}</p>
                </div>
              </div>

              {/* Slot & Dates */}
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div className="bg-stone/50 p-4 rounded-xl border border-sand-100">
                  <p className="text-[8px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1">Duration</p>
                  <p className="font-bold tracking-tight text-charcoal">{nights} {property.category === 'commercial' || property.category === 'event_venue' ? `Day${nights > 1 ? 's' : ''}` : `Night${nights > 1 ? 's' : ''}`}</p>
                </div>
                <div className="bg-stone/50 p-4 rounded-xl border border-sand-100">
                  <p className="text-[8px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1">Dates</p>
                  <p className="font-bold tracking-tight text-charcoal">{checkIn} to {checkOut}</p>
                </div>
                <div className="bg-stone/50 p-4 rounded-xl border border-sand-100">
                  <p className="text-[8px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest mb-1">Selected Slot</p>
                  <p className="font-bold tracking-tight text-charcoal capitalize">{selectedSlot || 'N/A'}</p>
                </div>
              </div>

              {/* Pricing Table */}
              <div className="border border-gray-100 rounded-2xl overflow-hidden text-sm">
                <div className="bg-stone px-5 py-3 border-b border-gray-100 grid grid-cols-3 font-bold tracking-tight text-[9px] text-charcoal-muted uppercase tracking-widest">
                  <span className="col-span-2">Item Description</span>
                  <span className="text-right">Amount</span>
                </div>
                <div className="divide-y divide-sand-100 px-5 font-semibold text-charcoal">
                   <div className="py-3 grid grid-cols-3">
                     <span className="col-span-2">Venue Rent: ₹{Math.round(eventVenueRate).toLocaleString('en-IN')} × {nights} day{nights !== 1 ? 's' : ''} =</span>
                     <span className="text-right font-bold tracking-tight">₹{Math.round(eventVenueTotal).toLocaleString('en-IN')}</span>
                   </div>
                  {property.category === 'event_venue' && foodPreference && (foodPreference === 'non_veg' ? property.non_veg_price : property.veg_price) > 0 && (
                     <div className="py-3 grid grid-cols-3">
                       <span className="col-span-2">Food Charges: ₹{eventPlatePrice.toLocaleString('en-IN')} × {eventGuestCount} Guests × {nights} day{nights !== 1 ? 's' : ''} =</span>
                       <span className="text-right font-bold tracking-tight">₹{eventFoodTotal.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {discountAmount > 0 && (
                    <div className="py-3 grid grid-cols-3 text-emerald-700">
                      <span className="col-span-2">Coupon Discount</span>
                      <span className="text-right font-bold tracking-tight">-Rs.{Math.round(discountAmount).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="py-3 grid grid-cols-3">
                    <span className="col-span-2">Taxes & GST ({taxPercent}%)</span>
                    <span className="text-right font-bold tracking-tight">₹{Math.round(taxes).toLocaleString('en-IN')}</span>
                  </div>
                </div>
                <div className="bg-stone/80 px-5 py-4 border-t border-gray-100 grid grid-cols-3 font-bold tracking-tight">
                   <span className="col-span-2 text-charcoal uppercase tracking-wider text-xs">Total Amount</span>
                  <span className="text-right text-terracotta text-lg">₹{Math.round(total).toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Payment Type Selection */}
              <div className="bg-stone/40 p-5 rounded-2xl border border-gray-100 space-y-3">
                <p className="text-[10px] font-bold tracking-tight text-charcoal uppercase tracking-widest">Select Payment Mode</p>
                <div className="grid grid-cols-2 gap-4">
                  <div 
                    onClick={() => setQuotationPaymentType('advance')}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${quotationPaymentType === 'advance' ? 'border-terracotta bg-terracotta/5' : 'border-gray-100 hover:bg-stone/50 bg-white'}`}
                  >
                    <span className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">Advance ({advancePercent}%)</span>
                    <span className="text-xl font-bold tracking-tight text-terracotta mt-2">Rs.{advanceAmount.toLocaleString('en-IN')}</span>
                  </div>
                  <div 
                    onClick={() => setQuotationPaymentType('full')}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${quotationPaymentType === 'full' ? 'border-terracotta bg-terracotta/5' : 'border-gray-100 hover:bg-stone/50 bg-white'}`}
                  >
                    <span className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">Pay Full Amount</span>
                    <span className="text-xl font-bold tracking-tight text-charcoal mt-2">₹{Math.round(total).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="px-8 py-6 border-t border-sand-100 bg-stone/50 flex flex-col sm:flex-row gap-3">
              <button 
                onClick={handleDownloadQuotation}
                className="flex-1 py-4 bg-white border-2 border-charcoal text-charcoal font-bold tracking-tight text-xs uppercase tracking-widest rounded-2xl hover:bg-charcoal hover:text-white transition-all flex items-center justify-center space-x-2"
              >
                <span>Download Quotation</span>
              </button>
              <button 
                onClick={() => {
                  setShowQuotationModal(false);
                  handleBookNowWithQuotation();
                }}
                className="flex-1 py-4 bg-terracotta text-white font-bold tracking-tight text-xs uppercase tracking-widest rounded-2xl hover:bg-terracotta-dark shadow-premium hover:shadow-premium transition-all"
              >
                Confirm & Pay ({quotationPaymentType === 'advance' ? `${advancePercent}% Advance` : 'Full'})
              </button>
            </div>
          </div>
        </div>
      )}

      {user?.role === 'admin' && adminCustomerOpen && <AdminBookingCustomerDialog
        propertyTitle={property?.title || ''} busy={booking} error={bookingError}
        onCancel={() => setAdminCustomerOpen(false)}
        onSubmit={customer => handleBookNow(null, adminPaymentType, customer)}
      />}

      {/* Phones: the booking card is not on screen, so show why Book Now did not go through */}
      {bookingError && (
        <div role="alert" className="fixed inset-x-4 bottom-[88px] z-50 flex items-start gap-3 rounded-xl border border-red-200 bg-[#fdecec] px-4 py-3 text-[13px] font-medium leading-snug text-red-700 shadow-lg lg:hidden">
          <span className="flex-1">{bookingError}</span>
          <button type="button" onClick={() => setBookingError('')} aria-label="Dismiss" className="text-[18px] leading-none text-red-700">×</button>
        </div>
      )}

      {/* Mobile Sticky Booking Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-sand-200 px-6 py-4 flex items-center justify-between shadow-[0_-4px_12px_rgba(0,0,0,0.08)]">
        <div>
          <div className="flex items-baseline">
            <span className="text-xl font-bold tracking-tight text-charcoal">
              ₹{canShowBookingAmount ? amountDueNow.toLocaleString('en-IN') : (roundedDisplayPricePerNight.toLocaleString('en-IN'))}
            </span>
            <span className="text-[10px] font-bold text-charcoal-muted uppercase tracking-wider ml-1">
              {canShowBookingAmount ? ` / ${property.category === 'event_venue' && bookingPaymentType === 'advance' ? 'advance' : 'total'}` : (property.category === 'event_venue' ? '/ day' : '/ night')}
            </span>
          </div>
          {checkIn && checkOut && (
            <div 
              onClick={() => openBookingCalendar('checkIn')}
              className="text-[10px] font-bold text-terracotta underline cursor-pointer mt-0.5"
            >
              {`${new Date(checkIn).toLocaleDateString('en-IN', {month: 'short', day: 'numeric'})} - ${new Date(checkOut).toLocaleDateString('en-IN', {month: 'short', day: 'numeric'})}`}
            </div>
          )}
        </div>
        <button
          onClick={() => {
            if (!checkIn || !checkOut) {
              openBookingCalendar('checkIn');
            } else if (!guestsConfirmed && property.category !== 'event_venue') {
              setMobileGuestsOpen(true);
            } else {
              handleBookNow(null, bookingPaymentType);
            }
          }}
          disabled={booking}
          className="btn-premium py-3 px-6 text-xs font-bold tracking-widest uppercase rounded-2xl shadow-premium"
        >
          {booking ? (
             <div className="flex items-center justify-center space-x-2">
                <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                <span>...</span>
             </div>
          ) : (
             checkIn && checkOut ? ((!guestsConfirmed && property.category !== 'event_venue') ? 'Select guests' : (property.instant_booking ? t('reserveNow') : t('requestBooking'))) : 'Select dates'
          )}
        </button>
      </div>

      {/* Guests sheet (phones): asked right after the calendar */}
      {mobileGuestsOpen && (
        <div className="fixed inset-0 z-[120] flex items-end bg-black/50 lg:hidden" onClick={() => setMobileGuestsOpen(false)}>
          <div className="w-full rounded-t-3xl bg-white px-6 pb-8 pt-5" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Total guests">
            <h3 className="text-[20px] font-semibold text-charcoal">Total guests</h3>
            <p className="text-[12px] font-medium text-[#8a6100]">Maximum {property.max_guests || 2} guests</p>
            {[
              { label: 'Adults', sub: 'Age 13+', value: guests, set: setGuests, min: 1, counts: true },
              { label: 'Children', sub: 'Ages 2-12', value: childrenGuests, set: setChildrenGuests, min: 0, counts: true },
              { label: 'Infants', sub: 'Under 2', value: infantGuests, set: setInfantGuests, min: 0, counts: false },
            ].map((row) => {
              const canAdd = !row.counts || (guests + childrenGuests) < Number(property.max_guests || 2);
              return (
                <div key={row.label} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-[16px] font-semibold text-charcoal">{row.label}</p>
                    <p className="text-[12px] text-gray-500">{row.sub}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" disabled={row.value <= row.min} onClick={() => row.set(row.value - 1)} className="grid h-9 w-9 place-items-center rounded-full border border-charcoal text-[18px] leading-none text-charcoal disabled:border-gray-200 disabled:text-gray-300" aria-label={`Fewer ${row.label}`}>−</button>
                    <span className="w-6 text-center text-[16px] font-semibold">{row.value}</span>
                    <button type="button" disabled={!canAdd} onClick={() => row.set(row.value + 1)} className="grid h-9 w-9 place-items-center rounded-full border border-charcoal text-[18px] leading-none text-charcoal disabled:border-gray-200 disabled:text-gray-300" aria-label={`More ${row.label}`}>+</button>
                  </div>
                </div>
              );
            })}
            <button type="button" onClick={() => { setGuestsConfirmed(true); setMobileGuestsOpen(false); }} className="mt-4 w-full rounded-2xl bg-charcoal py-3.5 text-[15px] font-semibold text-white">Done</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PropertyDetail;
