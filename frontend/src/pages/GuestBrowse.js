import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { setOptions, importLibrary } from '@googlemaps/js-api-loader';
import { useAuth } from '../contexts/AuthContext';
import { propertyAPI, getImageUrl, PROPERTY_IMAGE_PLACEHOLDER } from '../services/api';
import LanguageSelector from '../components/LanguageSelector';
import SEO from '../components/SEO';
import ShareDropdown from '../components/ShareDropdown';
import DateRangePicker from '../components/ui/DateRangePicker';
import { MobileSearchSheet, MobileFiltersSheet } from '../components/MobileSearch';
import DownloadAppButton from '../components/ui/DownloadAppButton';
import CustomSelect from '../components/ui/CustomSelect';
import { formatCategoryLabel, formatPropertyTypeLabel, formatAmenityLabel, getAmenityIcon, formatAddress } from '../lib/displayLabels';
import { getPropertySlug, getPropertyUrl as buildPropertyUrl } from '../lib/propertySlug';
import { getSeoRoutePreset, getSeoUrlForFilters } from '../lib/seoRoutes';
import { SeriesRibbon, CardBadges, RatingCorner, BestRatedTag } from '../components/PropertyBadges';
import PropertyPhotoSlider from '../components/PropertyPhotoSlider';
import {
  Crown,
  Building2,
  Search,
  MapPin,
  SlidersHorizontal,
  X,
  LayoutGrid,
  Map as MapIcon,
  Columns,
  ZapOff,
  Zap,
  Star,
  Heart,
  Share2,
  Menu,
  Calendar,
  User,
  Compass,
  Trees,
  Waves,
  Hotel,
  Sunset,
  Home,
  Briefcase,
  PartyPopper,
  Phone,
  ChevronLeft,
  Pencil,
} from 'lucide-react';

const PROPERTY_TYPES = [
  { value: '', label: 'Any type' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'villa', label: 'Villa' },
  { value: 'bungalow', label: 'Bungalow' },
  { value: 'studio', label: 'Studio' },
  { value: 'independent_house', label: 'Private House' },
  { value: 'homestay', label: 'Homestay' },
  { value: 'private_office', label: 'Private Office' },
  { value: 'co_working', label: 'Co-working' },
  { value: 'meeting_room', label: 'Meeting Room' },
  { value: 'conference_room', label: 'Conference Room' },
  { value: 'banquet_hall', label: 'Banquet Hall' },
  { value: 'wedding_venue', label: 'Wedding Venue' },
  { value: 'farmhouse', label: 'Farmhouse' },
  { value: 'hotel_ballroom', label: 'Hotel Ballroom' },
];

const BHK_TYPES = [
  { value: '', label: 'Any size' },
  { value: 'studio', label: 'Studio' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: '3bhk', label: '3 BHK' },
  { value: '4bhk', label: '4 BHK' },
];

const COMMERCIAL_SIZE_TYPES = new Set(['private_office', 'co_working', 'meeting_room', 'conference_room']);

const SIZE_TYPES = [
  { value: '', label: 'Any size' },
  { value: 'small', label: 'Small (under 500 sqft)' },
  { value: 'medium', label: 'Medium (500-2000 sqft)' },
  { value: 'large', label: 'Large (2000-5000 sqft)' },
  { value: 'extra_large', label: 'Extra Large (5000+ sqft)' },
  { value: 'custom', label: 'Custom Size' },
];

const AMENITY_OPTIONS = [
  'wifi', 'ac', 'parking', 'kitchen', 'gym', 'tv',
  'fireplace', 'rooftop', 'bar', 'av_system', 'stage', 'catering',
  'coffee', 'printer', 'restrooms', 'live_music', 'food_court',
  'birthday_celebration', 'indoor_games',
];

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest' },
];

const PAGE_SIZE = 20;
const SIGNATURE_MIN_NIGHTLY_PRICE = 50000;

const VIEW_MODES = {
  GRID: 'grid',
  SPLIT: 'split',
  MAP: 'map',
};

// Custom price-pin icon factory
function priceIcon(price, active) {
  const html = `
    <div style="
      background:${active ? '#006437' : '#fff'};
      color:${active ? '#fff' : '#2C2C2C'};
      border:2px solid #006437;
      padding:4px 10px;
      border-radius:999px;
      font-weight:700;
      font-size:12px;
      white-space:nowrap;
      box-shadow:0 2px 8px rgba(0,0,0,0.15);
      font-family:'Inter','Plus Jakarta Sans',sans-serif;
    ">₹${price}</div>
  `;
  return {
    html,
    className: 'price-pin',
    iconSize: [60, 28],
    iconAnchor: [30, 14],
  };
}

function getCustomerNightlyPrice(property) {
    return Math.round(Number(
      property?.display_price_per_night
      ?? property?.customer_price_per_night
      ?? property?.price_per_night
      ?? property?.price
      ?? 0
    ));
}

function isSignatureProperty(property) {
  return (
    String(property?.property_type || '').trim().toLowerCase() === 'villa' &&
    getCustomerNightlyPrice(property) >= SIGNATURE_MIN_NIGHTLY_PRICE
  );
}

let googleMapsLibraryPromise;
let googleMarkerLibraryPromise;

const loadGoogleMapsLibrary = () => {
  const apiKey = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
  if (!apiKey) return Promise.resolve(null);

  if (!googleMapsLibraryPromise) {
    setOptions({ key: apiKey, v: 'weekly', language: 'en', region: 'IN' });
    googleMapsLibraryPromise = importLibrary('maps').catch((error) => {
      console.error('Unable to load Google Maps.', error);
      return null;
    });
    googleMarkerLibraryPromise = importLibrary('marker').catch((error) => {
      console.error('Unable to load Google Maps markers.', error);
      return null;
    });
  }
  return googleMapsLibraryPromise;
};

function GooglePropertyMap({ properties, getPropertyUrl, t, navigate }) {
  const mapElementRef = useRef(null);
  const mapRef = useRef(null);
  const mapsRef = useRef(null);
  const markersRef = useRef([]);
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [previewPlacement, setPreviewPlacement] = useState({ horizontal: 'left-5', vertical: 'bottom-5' });

  useEffect(() => {
    let cancelled = false;
    const initialiseMap = async () => {
      const mapsLibrary = await loadGoogleMapsLibrary();
      if (cancelled) return;
      if (!mapsLibrary?.Map || !mapElementRef.current) {
        setMapError('Google Maps is unavailable. Please check the Maps API key and reload.');
        return;
      }

      mapsRef.current = window.google?.maps;
      mapRef.current = new mapsLibrary.Map(mapElementRef.current, {
        center: { lat: 19.9975, lng: 73.7898 },
        zoom: 10,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        gestureHandling: 'greedy',
        mapTypeId: 'roadmap',
        mapId: 'DEMO_MAP_ID',
      });
      setMapReady(true);
    };
    initialiseMap();
    return () => {
      cancelled = true;
      markersRef.current.forEach((marker) => { marker.map = null; });
      markersRef.current = [];
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const renderMarkers = async () => {
      const map = mapRef.current;
      const maps = mapsRef.current;
      if (!map || !maps) return;

      markersRef.current.forEach((marker) => { marker.map = null; });
      markersRef.current = [];
      const mappableProperties = properties.filter((property) => Number.isFinite(Number(property.latitude)) && Number.isFinite(Number(property.longitude)));
      if (!mappableProperties.length) return;

      const bounds = new maps.LatLngBounds();
      const latitudes = [];
      const longitudes = [];
      mappableProperties.forEach((property) => {
        const lat = Number(property.latitude);
        const lng = Number(property.longitude);
        latitudes.push(lat);
        longitudes.push(lng);
        bounds.extend({ lat, lng });
      });
      const isWideSearchArea = Math.max(...latitudes) - Math.min(...latitudes) > 3 || Math.max(...longitudes) - Math.min(...longitudes) > 3;
      if (isWideSearchArea) {
        map.setCenter({ lat: 19.9975, lng: 73.7898 });
        map.setZoom(8);
      } else if (mappableProperties.length === 1) {
        map.setCenter(bounds.getCenter());
        map.setZoom(11);
      } else {
        map.fitBounds(bounds, 58);
      }

      const markerLibrary = googleMarkerLibraryPromise ? await googleMarkerLibraryPromise : null;
      if (cancelled || !markerLibrary?.AdvancedMarkerElement) return;

      markersRef.current = mappableProperties.map((property) => {
        const priceMarker = document.createElement('button');
        priceMarker.type = 'button';
        priceMarker.className = 'rounded-full border border-black/20 bg-white px-3 py-1.5 text-xs font-extrabold text-charcoal shadow-lg transition hover:-translate-y-0.5 hover:bg-charcoal hover:text-white focus:outline-none';
        priceMarker.textContent = `₹${getCustomerNightlyPrice(property).toLocaleString('en-IN')}`;
        priceMarker.setAttribute('aria-label', `View ${property.title}`);
        priceMarker.addEventListener('click', () => {
          const mapBounds = map.getBounds();
          const northEast = mapBounds?.getNorthEast();
          const southWest = mapBounds?.getSouthWest();
          const lngRatio = northEast && southWest
            ? (Number(property.longitude) - southWest.lng()) / (northEast.lng() - southWest.lng())
            : 0.5;
          const latRatio = northEast && southWest
            ? (Number(property.latitude) - southWest.lat()) / (northEast.lat() - southWest.lat())
            : 0.5;

          setPreviewPlacement({
            horizontal: lngRatio > 0.5 ? 'left-5' : 'right-5',
            vertical: latRatio > 0.52 ? 'bottom-5' : 'top-5',
          });
          setSelectedProperty(property);
        });

        return new markerLibrary.AdvancedMarkerElement({
          map,
          position: { lat: Number(property.latitude), lng: Number(property.longitude) },
          title: property.title,
          content: priceMarker,
        });
      });
    };
    renderMarkers();
    return () => { cancelled = true; };
  }, [properties, mapReady]);

  return (
    <div className="relative isolate h-full min-h-[400px] overflow-hidden rounded-3xl bg-slate-100">
      <div ref={mapElementRef} className="h-full min-h-[400px] w-full" />
      {mapError && <div className="absolute inset-0 grid place-items-center bg-slate-100 p-6 text-center text-sm font-semibold text-slate-600">{mapError}</div>}
      {selectedProperty && (
        <article className={`absolute ${previewPlacement.vertical} ${previewPlacement.horizontal} z-10 w-[calc(100%-2.5rem)] max-w-[340px] overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10 animate-slide-up`}>
          <button type="button" onClick={() => setSelectedProperty(null)} className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/95 text-slate-800 shadow-md" aria-label="Close property preview"><X className="h-4 w-4" /></button>
          <button type="button" onClick={() => navigate(getPropertyUrl(selectedProperty))} className="block w-full text-left">
            <img src={getImageUrl(selectedProperty.images?.[0]) || PROPERTY_IMAGE_PLACEHOLDER} className="h-36 w-full object-cover" alt={selectedProperty.title} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = PROPERTY_IMAGE_PLACEHOLDER; }} />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3"><h4 className="line-clamp-1 text-base font-bold text-charcoal">{selectedProperty.title}</h4><span className="flex shrink-0 items-center gap-1 text-sm font-bold text-charcoal"><Star className="h-3.5 w-3.5 fill-[#F4C430] text-[#F4C430]" />{selectedProperty.rating || selectedProperty.average_rating || 'New'}</span></div>
              <p className="mt-1 flex items-center gap-1 text-xs text-charcoal-muted"><MapPin className="h-3.5 w-3.5" />{selectedProperty.city || 'Nashik'}, Maharashtra</p>
              <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-3"><p className="text-lg font-extrabold text-charcoal">₹{getCustomerNightlyPrice(selectedProperty).toLocaleString('en-IN')}<span className="ml-1 text-[10px] font-bold uppercase text-charcoal-muted">/ {t('night')}</span></p><span className="text-xs font-bold text-charcoal">View stay →</span></div>
            </div>
          </button>
        </article>
      )}
    </div>
  );
}

const TRANSLATIONS = {
  en: {
    destination: 'Destination',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    type: 'Type',
    anyCategory: 'Any Category',
    residential: 'Residential',
    commercial: 'Commercial',
    eventVenue: 'Event Venue',
    filters: 'Filters',
    findSpaces: 'Find Spaces',
    propertyType: 'Property Type',
    bhkConfig: 'BHK / Configuration',
    priceRange: 'Price Range (₹)',
    essentialAmenities: 'Essential Amenities',
    instantBooking: 'Instant Booking',
    petFriendly: 'Pet Friendly',
    clearAll: 'Clear All',
    applyFilters: 'Apply Filters',
    searching: 'Searching...',
    spaceFound: 'Space found',
    spacesFound: 'Spaces found',
    curatedResults: 'Curated results for {city}',
    discoverExclusive: 'Discover the most exclusive properties in India',
    sortBy: 'Sort by:',
    recommended: 'Recommended',
    price_asc: 'Price: Low to High',
    price_desc: 'Price: High to Low',
    newest: 'Newest',
    curatingSpaces: 'Curating Spaces...',
    noMatches: 'No Matches Found',
    noMatchesSub: "We couldn't find any properties matching your current criteria. Try adjusting your filters or search area.",
    myBookings: 'My Bookings',
    signOut: 'Sign Out',
    signIn: 'Sign In',
    details: 'Details',
    hour: 'hr',
    day: 'day',
    week: 'week',
    month: 'month',
    night: 'night',
    hi: 'Hi',
  },
  hi: {
    destination: 'गंतव्य',
    checkIn: 'चेक इन',
    checkOut: 'चेक आउट',
    type: 'प्रकार',
    anyCategory: 'सभी श्रेणियां',
    residential: 'आवासीय',
    commercial: 'व्यावसायिक',
    eventVenue: 'आयोजन स्थल',
    filters: 'फ़िल्टर',
    findSpaces: 'स्थान खोजें',
    propertyType: 'संपत्ति का प्रकार',
    bhkConfig: 'बीएचके / कॉन्फ़िगरेशन',
    priceRange: 'मूल्य सीमा (₹/रात)',
    essentialAmenities: 'आवश्यक सुविधाएं',
    instantBooking: 'त्वरित बुकिंग',
    petFriendly: 'पालतू जानवरों के अनुकूल',
    clearAll: 'सभी साफ करें',
    applyFilters: 'फ़िल्टर लागू करें',
    searching: 'खोज रहे हैं...',
    spaceFound: 'संपत्ति मिली',
    spacesFound: 'संपत्तियां मिलीं',
    curatedResults: '{city} के लिए चुनिंदा परिणाम',
    discoverExclusive: 'भारत में सबसे विशिष्ट संपत्तियों की खोज करें',
    sortBy: 'इसके अनुसार क्रमबद्ध करें:',
    recommended: 'अनुशंसित',
    price_asc: 'कीमत: कम से अधिक',
    price_desc: 'कीमत: अधिक से कम',
    newest: 'नवीनतम',
    curatingSpaces: 'संपत्तियां खोजी जा रही हैं...',
    noMatches: 'कोई परिणाम नहीं मिला',
    noMatchesSub: 'हमें आपकी वर्तमान मानदंडों से मेल खाने वाली कोई भी संपत्ति नहीं मिली। फ़िल्टर या खोज क्षेत्र बदलने का प्रयास करें।',
    myBookings: 'मेरी बुकिंग',
    signOut: 'साइन आउट',
    signIn: 'लॉगिन करें',
    details: 'विवरण',
    hour: 'घंटा',
    day: 'दिन',
    week: 'सप्ताह',
    month: 'महीना',
    night: 'रात',
    hi: 'नमस्ते',
  },
  mr: {
    destination: 'ठिकाण',
    checkIn: 'चेक इन',
    checkOut: 'चेक आउट',
    type: 'प्रकार',
    anyCategory: 'सर्व कॅटेगरी',
    residential: 'निवासी',
    commercial: 'व्यावसायिक',
    eventVenue: 'इव्हेंट वेन्यू',
    filters: 'फिल्टर्स',
    findSpaces: 'जागा शोधा',
    propertyType: 'प्रॉपर्टीचा प्रकार',
    bhkConfig: 'BHK / कॉन्फिग्रेशन',
    priceRange: 'किंमत श्रेणी (₹/रात्र)',
    essentialAmenities: 'अत्यावश्यक सोयी-सुविधा',
    instantBooking: 'झटपट बुकिंग',
    petFriendly: 'प्राण्यांसाठी अनुकूल',
    clearAll: 'सर्व साफ करा',
    applyFilters: 'फिल्टर्स लागू करा',
    searching: 'शोधत आहे...',
    spaceFound: 'जागा सापडली',
    spacesFound: 'जागा सापडल्या',
    curatedResults: '{city} साठी निवडक परिणाम',
    discoverExclusive: 'भारतातील सर्वात अनन्य मालमत्ता शोधा',
    sortBy: 'क्रमवारी लावा:',
    recommended: 'शिफारस केलेले',
    price_asc: 'किंमत: कमी ते जास्त',
    price_desc: 'किंमत: जास्त ते कमी',
    newest: 'नवीनतम',
    curatingSpaces: 'जागा शोधत आहे...',
    noMatches: 'काहीही सापडले नाही',
    noMatchesSub: 'तुमच्या निकषांशी जुळणारी कोणतीही जागा आम्हाला सापडली नाही. कृपया तुमचे फिल्टर किंवा शोध क्षेत्र बदला.',
    myBookings: 'माझ्या बुकिंग्ज',
    signOut: 'साइन आउट',
    signIn: 'लॉगिन करा',
    details: 'तपशील',
    hour: 'तास',
    day: 'दिवस',
    week: 'आठवडा',
    month: 'महिना',
    night: 'रात्र',
    hi: 'नमस्कार',
  }
};

const SUGGESTED_DESTINATIONS = [
  { city: "Pune", state: "Maharashtra", desc: "Oxford of the East & Heritage Forts", icon: Hotel },
  { city: "Lonavala", state: "Maharashtra", desc: "Karla Caves & Scenic Valleys", icon: Trees },
  { city: "Mumbai", state: "Maharashtra", desc: "The Financial Hub & Gateway of India", icon: Building2 },
  { city: "North Goa", state: "Goa", desc: "Sandy Beaches & Vibrant Nightlife", icon: Waves },
  { city: "Nashik", state: "Maharashtra", desc: "Wine Capital of India & Temples", icon: Compass },
  { city: "Karjat", state: "Maharashtra", desc: "Waterfalls & Trekking Trails", icon: Home },
  { city: "Mahabaleshwar", state: "Maharashtra", desc: "Strawberry Capital & Hill Station", icon: Sunset },
  { city: "Alibaug", state: "Maharashtra", desc: "Pristine Beaches & Sea Forts", icon: Waves },
  { city: "Igatpuri", state: "Maharashtra", desc: "Foggy Peaks & Waterfalls", icon: Compass }
];

const GuestBrowse = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const routePreset = useMemo(() => getSeoRoutePreset(location.pathname), [location.pathname]);
  const isSignatureCollection = useMemo(
    () => new URLSearchParams(location.search).get('signature') === 'true',
    [location.search],
  );
  const { user, logout } = useAuth();
  const [lang, setLang] = useState(localStorage.getItem('preferredLanguage') || 'en');
  const t = (key) => {
    return TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key;
  };

  const todayISO = useMemo(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const [activeDropdown, setActiveDropdown] = useState(null);
  // StayVista-style header: a compact search pill lives in the sticky header (desktop);
  // clicking it drops the full search bar right under the header over a dimmed page.
  const [searchOpen, setSearchOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);
  const headerRef = useRef(null);
  const [headerH, setHeaderH] = useState(72);

  useEffect(() => {
    const measure = () => {
      if (headerRef.current) setHeaderH(Math.round(headerRef.current.getBoundingClientRect().height));
    };
    measure();
    window.addEventListener('resize', measure);
    // the logo image / fonts load after mount and change the header height
    const observer = typeof ResizeObserver !== 'undefined' && headerRef.current ? new ResizeObserver(measure) : null;
    if (observer) observer.observe(headerRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      if (observer) observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!searchOpen && !showFilters) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setShowFilters(false);
        setActiveDropdown(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, showFilters]);
  const [browseCalendarAnchor, setBrowseCalendarAnchor] = useState('checkIn');
  const [filters, setFilters] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const preset = getSeoRoutePreset(window.location.pathname) || {};
    return {
      search: params.get('search') || preset.search || '',
      category: isSignatureCollection ? 'residential' : (params.get('category') || preset.category || ''),
      city: params.get('city') || preset.city || '',
      check_in: params.get('checkIn') || params.get('check_in') || preset.check_in || '',
      check_out: params.get('checkOut') || params.get('check_out') || preset.check_out || '',
      guests: params.get('guests') || preset.guests || '2',
      property_type: isSignatureCollection ? 'villa' : (params.get('property_type') || preset.property_type || ''),
      bhk_type: params.get('bhk_type') || preset.bhk_type || '',
      min_price: isSignatureCollection ? String(SIGNATURE_MIN_NIGHTLY_PRICE) : (params.get('min_price') || preset.min_price || ''),
      max_price: params.get('max_price') || preset.max_price || '',
      amenities: params.get('amenities') ? params.get('amenities').split(',') : (preset.amenities || []),
      instant_booking: params.get('instant_booking') === 'true' || Boolean(preset.instant_booking),
      pet_friendly: params.get('pet_friendly') === 'true' || Boolean(preset.pet_friendly),
      sort: params.get('sort') || preset.sort || 'recommended',
    };
  });

  const [guestCounts, setGuestCounts] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const initialGuests = parseInt(params.get('guests')) || 2;
    return { adults: Math.max(1, initialGuests), children: 0, infants: 0 };
  });

  useEffect(() => {
    const total = guestCounts.adults + guestCounts.children;
    setFilters(prev => ({ ...prev, guests: String(total) }));
  }, [guestCounts]);

  const [properties, setProperties] = useState([]);
  const [totalProperties, setTotalProperties] = useState(0);
  const [page, setPage] = useState(1);
  const [seoData, setSeoData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [viewMode, setViewMode] = useState(VIEW_MODES.GRID);
  const [hoveredId, setHoveredId] = useState(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // The Signature Series collection is intentionally locked to villas at
      // ₹50,000/night and above. Keep this at request level as well as in the
      // UI so changing other browse filters cannot mix in regular properties.
      const collectionFilters = isSignatureCollection
        ? { ...filters, category: 'residential', property_type: 'villa', min_price: String(SIGNATURE_MIN_NIGHTLY_PRICE) }
        : filters;
      const queryParams = {
        limit: PAGE_SIZE,
        skip: (page - 1) * PAGE_SIZE,
        ...collectionFilters,
        amenities: collectionFilters.amenities && collectionFilters.amenities.length ? collectionFilters.amenities.join(',') : undefined,
      };
      Object.keys(queryParams).forEach(key => {
        if (queryParams[key] === '' || queryParams[key] === null || queryParams[key] === undefined) {
          delete queryParams[key];
        }
      });
      // Commercial spaces (desks, meeting rooms) often seat fewer than the default 2 guests,
      // so the default guest count must not hide them.
      if (collectionFilters.category === 'commercial' && String(collectionFilters.guests) === '2') delete queryParams.guests;
      if (!collectionFilters.instant_booking) delete queryParams.instant_booking;
      if (!collectionFilters.pet_friendly) delete queryParams.pet_friendly;

      const res = await propertyAPI.searchProperties(queryParams);
      const data = res.data;
      if (Array.isArray(data)) {
        const collectionProperties = isSignatureCollection ? data.filter(isSignatureProperty) : data;
        setProperties(collectionProperties);
        setTotalProperties(collectionProperties.length);
      } else if (data && data.properties) {
        const collectionProperties = isSignatureCollection
          ? data.properties.filter(isSignatureProperty)
          : data.properties;
        setProperties(collectionProperties);
        setTotalProperties(isSignatureCollection ? collectionProperties.length : (data.total || data.properties.length));
      } else {
        setProperties([]);
        setTotalProperties(0);
      }
    } catch (err) {
      console.error('Error fetching properties:', err);
      setError('Failed to fetch properties. Please try again.');
      setProperties([]);
    } finally {
      setLoading(false);
    }
  }, [filters, isSignatureCollection, page]);

  useEffect(() => {
    fetchProperties();
    if (filters && !routePreset && !isSignatureCollection) {
      const cleanUrl = getSeoUrlForFilters(filters);
      if (cleanUrl && !cleanUrl.includes('?')) {
        const currentPath = window.location.pathname;
        if (currentPath !== cleanUrl) {
          window.history.replaceState(null, '', cleanUrl);
        }
      }
    }
  }, [fetchProperties, filters, isSignatureCollection, routePreset]);

  const handleSearch = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSearchOpen(false);
    setPage(1);
    fetchProperties();
  };

  const toggleAmenity = (amenity) => {
    setFilters((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((item) => item !== amenity)
        : [...prev.amenities, amenity],
    }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      category: isSignatureCollection ? 'residential' : '',
      city: '',
      check_in: '',
      check_out: '',
      guests: '2',
      property_type: isSignatureCollection ? 'villa' : '',
      bhk_type: '',
      min_price: isSignatureCollection ? String(SIGNATURE_MIN_NIGHTLY_PRICE) : '',
      max_price: '',
      amenities: [],
      instant_booking: false,
      pet_friendly: false,
      sort: 'recommended',
    });
    setGuestCounts({ adults: 2, children: 0, infants: 0 });
    setPage(1);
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
        const stored = JSON.parse(localStorage.getItem('guest_wishlist')) || [];
        setWishlist(stored);
        if (stored.length === 0) {
          setShowWishlistOnly(false);
        }
      } catch (e) {
        setWishlist([]);
        setShowWishlistOnly(false);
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

  const [showWishlistOnly, setShowWishlistOnly] = useState(() => new URLSearchParams(window.location.search).get('wishlist') === '1');

  const handleWishlistToggle = (propertyId) => {
    if (!user) {
      sessionStorage.setItem('pending_wishlist_property', propertyId);
      navigate('/login');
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
      if (updated.length === 0) {
        setShowWishlistOnly(false);
      }
      return updated;
    });
  };

  const handleShareWhatsApp = (property) => {
    const slug = getPropertySlug(property);
    const url = `${window.location.origin}/property/${slug}`;
    const text = `Check out this amazing property *${property.title}* in *${property.city}* on X-Space360:\n${url}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const getPropertyUrl = (propertyOrId) => {
    const params = new URLSearchParams(window.location.search);
    const urlGuests = params.get('guests') || '1';
    const slug = typeof propertyOrId === 'object' ? getPropertySlug(propertyOrId) : propertyOrId;
    return `/property/${slug}?checkIn=${filters.check_in || ''}&checkOut=${filters.check_out || ''}&guests=${urlGuests}`;
  };

  const usesCommercialSizeFilter = useMemo(() => {
    return COMMERCIAL_SIZE_TYPES.has(filters.property_type);
  }, [filters.property_type]);

  const configurationOptions = useMemo(() => {
    return usesCommercialSizeFilter ? SIZE_TYPES : BHK_TYPES;
  }, [usesCommercialSizeFilter]);

  const displayedProperties = useMemo(() => {
    if (showWishlistOnly) {
      return properties.filter(p => wishlist.includes(p.property_id));
    }
    return properties;
  }, [properties, wishlist, showWishlistOnly]);

  const propsWithCoords = useMemo(
    () => displayedProperties.filter((p) => p.latitude && p.longitude),
    [displayedProperties]
  );

  const propsWithoutCoords = useMemo(
    () => displayedProperties.filter((p) => !p.latitude || !p.longitude),
    [displayedProperties]
  );

  const activeSearchDestination = useMemo(() => {
    const raw = (filters.city || filters.search || new URLSearchParams(window.location.search).get('city') || new URLSearchParams(window.location.search).get('search') || '').trim();
    if (!raw) return '';
    return raw.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
  }, [filters.city, filters.search]);

  const seoBreadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Browse", url: "/guest/browse" }
  ];
  if (filters.category) {
    seoBreadcrumbs.push({
      name: filters.category === "residential" ? "Residential" : filters.category === "commercial" ? "Commercial" : "Event Venues",
      url: getSeoUrlForFilters({ category: filters.category })
    });
  }
  if (filters.city) {
    seoBreadcrumbs.push({
      name: filters.city,
      url: getSeoUrlForFilters({ category: filters.category, city: filters.city })
    });
  }

  const indiaCenter = [20.5937, 78.9629];  return (
    <div className="min-h-screen bg-stone flex flex-col selection:bg-terracotta selection:text-white">
      <a 
        href="#main-content" 
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-amber-600 focus:text-white font-bold rounded-md"
      >
        Skip to main content
      </a>
      <SEO
        title={routePreset?.title || (location.pathname === '/guest/browse' ? 'Find & Book Stays, Villas & More | X-Space360' : (filters.city ? `Properties in ${filters.city}` : "Browse Properties"))}
        description={routePreset?.description || (location.pathname === '/guest/browse' ? 'Browse available villas, homestays, apartments, farmhouses and other stays across Nashik and nearby destinations.' : 'Browse luxury villas, premium offices, event spaces, and short-term rentals on X-Space360.')}
        path={location.pathname}
        appendSiteName={false}
        type="listing"
        data={{ properties: displayedProperties }}
        breadcrumbs={seoBreadcrumbs}
        seo={routePreset || location.pathname === '/guest/browse' ? null : seoData}
      />
      {/* Header */}
      <header ref={headerRef} className={`sticky top-0 z-40 glass py-4 border-b border-gray-100 ${searchOpen || showFilters ? '!bg-white !border-transparent' : ''}`} data-testid="guest-header">
        {/* Phones: back, what you searched (tap Edit to change it), call and menu */}
        <div className="flex items-center gap-2.5 px-4 lg:hidden">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Back" className="grid h-9 w-9 shrink-0 place-items-center rounded-full !transform-none hover:bg-gray-100"><ChevronLeft className="h-6 w-6 text-charcoal" /></button>
          <button type="button" onClick={() => setMobileSearchOpen(true)} aria-label="Edit search" className="flex min-w-0 flex-1 items-center rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-left shadow-sm !transform-none">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-charcoal">{filters.city || filters.search || 'All spaces'}</span>
              <span className="block truncate text-[11px] text-gray-500">
                {filters.check_in && filters.check_out
                  ? `${new Date(`${filters.check_in}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} - ${new Date(`${filters.check_out}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                  : 'Add dates'}
                {`, ${String(guestCounts.adults + guestCounts.children).padStart(2, '0')} Guests`}
              </span>
            </span>
            <span className="ml-2 flex shrink-0 flex-col items-center text-[#2563eb]"><Pencil className="h-4 w-4" /><span className="text-[11px] font-semibold leading-none">Edit</span></span>
          </button>
          <a href="tel:+919225586010" aria-label="Call us" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-emerald-600"><Phone className="h-5 w-5" /></a>
          <button type="button" onClick={() => (user ? setIsMobileMenuOpen(true) : navigate('/login', { state: { backgroundLocation: location } }))} aria-label={user ? 'Menu' : 'Login or sign up'} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-charcoal text-white !transform-none"><User className="h-5 w-5" /></button>
        </div>
        <div className="max-lg:hidden relative mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-4 md:px-8">
          {/* Left Logo */}
          <div 
            className="flex items-center cursor-pointer shrink-0" 
            onClick={() => navigate('/')}
          >
            <img src="/logo.png" alt="X-Space360 Logo" className="h-8 md:h-10 w-auto object-contain" />
          </div>

          {/* Compact search pill (opens the full search bar) */}
          <div className="hidden min-w-0 flex-1 justify-center px-6 lg:flex">
          {!searchOpen && (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex w-full max-w-[460px] items-center rounded-full border border-slate-200 bg-white py-1.5 pl-5 pr-1.5 text-left shadow-sm transition hover:shadow-md animate-fade-in"
              aria-label="Open search"
              data-testid="compact-search"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-charcoal">
                {filters.search || 'Search properties, villas and venues'}
              </span>
              <span className="mx-3 h-5 w-px shrink-0 bg-slate-300" />
              <span className="shrink-0 text-sm font-medium text-charcoal">
                {filters.check_in && filters.check_out
                  ? `${new Date(`${filters.check_in}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date(`${filters.check_out}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                  : 'Select Date'}
              </span>
              <span className="mx-3 h-5 w-px shrink-0 bg-slate-300" />
              <span className="shrink-0 text-sm font-medium text-charcoal">{filters.guests || 2} Guests</span>
              <span className="ml-3 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-charcoal text-white">
                <Search className="h-4 w-4" />
              </span>
            </button>
          )}
          </div>

          {/* Right Actions */}
          <div className="hidden shrink-0 lg:flex items-center space-x-6">
            {!user && (
            <Link
              to="/list-your-property"
              className="font-sans font-semibold text-[15px] tracking-tight text-charcoal hover:text-terracotta transition-colors duration-200"
            >
              List your Property
            </Link>
            )}

            <LanguageSelector
              currentLang={lang}
              onLanguageChange={(newLang) => {
                setLang(newLang);
                localStorage.setItem('preferredLanguage', newLang);
              }}
            />

            {/* Download App Button with APP badge and QR Scanner Popup */}
            {!user && <DownloadAppButton isNavScrolled={true} />}

            {user && user.role === 'guest' && wishlist.length > 0 && (
              <button
                onClick={() => setShowWishlistOnly(prev => !prev)}
                className={`text-xs font-bold tracking-tight transition-colors uppercase flex items-center space-x-1 ${
                  showWishlistOnly ? 'text-red-500' : 'text-charcoal-muted hover:text-terracotta'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${showWishlistOnly ? 'fill-red-500 text-red-500' : ''}`} />
                <span>Wishlist</span>
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigate(user.role === 'host' ? '/host/bookings' : user.role === 'guest' ? '/guest/bookings' : '/dashboard')}
                  className="bg-gray-50 hover:bg-gray-100 text-charcoal font-sans font-semibold text-[14px] tracking-tight px-4 py-2 rounded-full border border-gray-200 transition shadow-subtle"
                >
                  {t('myBookings')}
                </button>
                <button
                  onClick={logout}
                  className="bg-terracotta hover:bg-terracotta/90 text-white font-sans font-semibold text-[14px] tracking-tight px-5 py-2 rounded-full transition shadow-premium"
                >
                  {t('signOut')}
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigate('/login')}
                className="w-10 h-10 rounded-full flex items-center justify-center border transition shadow-subtle bg-gray-50 hover:bg-gray-100 text-charcoal border-gray-200"
                title={t('signIn')}
                aria-label={t('signIn')}
              >
                <User className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>

          {/* Mobile Hamburger Icon */}
          <div className="lg:hidden flex items-center">
            <button aria-label="Open navigation menu" onClick={() => setIsMobileMenuOpen(true)} className="text-charcoal hover:text-terracotta transition p-2 min-w-[44px] min-h-[44px] flex items-center justify-center">
              <Menu className="w-7 h-7" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[100] bg-white flex flex-col pt-6 pb-10 px-6 overflow-y-auto animate-fade-in text-charcoal md:hidden">
          <div className="flex justify-between items-center mb-12">
            <div className="cursor-pointer" onClick={() => { setIsMobileMenuOpen(false); navigate('/'); }}>
              <img src="/logo.png" alt="X-Space360 Logo" className="h-8 w-auto object-contain" />
            </div>
            <button aria-label="Close navigation menu" onClick={() => setIsMobileMenuOpen(false)} className="text-charcoal hover:text-terracotta transition p-2 min-w-[44px] min-h-[44px] flex items-center justify-center bg-gray-50 rounded-full">
              <X className="w-6 h-6" />
            </button>
          </div>
          
          <div className="flex flex-col space-y-6 flex-1">
            {user && user.role === 'guest' && wishlist.length > 0 && (
              <button
                onClick={() => { setIsMobileMenuOpen(false); setShowWishlistOnly(prev => !prev); }}
                className="text-left text-2xl font-bold hover:text-terracotta transition flex items-center justify-between py-2 border-b border-gray-100"
              >
                <span>{showWishlistOnly ? 'Show All Spaces' : 'Wishlist'}</span>
                <Heart className={`w-6 h-6 ${showWishlistOnly ? 'text-red-500 fill-red-500' : 'text-charcoal-muted'}`} />
              </button>
            )}
            <div className="py-2 border-b border-gray-100 flex items-center">
              <LanguageSelector
                mode="inline"
                currentLang={lang}
                onLanguageChange={(newLang) => {
                  setLang(newLang);
                  localStorage.setItem('preferredLanguage', newLang);
                }}
              />
            </div>

            {user ? (
              <>
                <button
                  onClick={() => { setIsMobileMenuOpen(false); navigate(user.role === 'host' ? '/host/bookings' : user.role === 'guest' ? '/guest/bookings' : '/dashboard'); }}
                  className="text-left text-2xl font-bold text-terracotta py-2 border-b border-gray-100"
                >
                  {t('myBookings')}
                </button>
                <button
                  onClick={() => { setIsMobileMenuOpen(false); logout(); }}
                  className="mt-8 bg-sand-200 hover:bg-sand-300 text-charcoal font-bold py-4 rounded-xl text-center transition"
                >
                  {t('signOut')}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => { setIsMobileMenuOpen(false); navigate('/login'); }}
                  className="text-left text-2xl font-bold hover:text-terracotta transition py-2 border-b border-gray-100"
                >
                  {t('signIn')}
                </button>
                <button
                  onClick={() => { setIsMobileMenuOpen(false); navigate('/register'); }}
                  className="mt-8 bg-terracotta hover:bg-terracotta-hover text-white font-bold py-4 rounded-xl text-center shadow-premium transition"
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Top Search Bar */}
      {(searchOpen || showFilters) && (
        <div
          className={`fixed inset-0 z-[35] bg-black/40 animate-fade-in ${showFilters ? '' : 'hidden lg:block'}`}
          onClick={() => { setSearchOpen(false); setShowFilters(false); setActiveDropdown(null); }}
          aria-hidden="true"
        />
      )}
      {/* Top Search Bar: inline on mobile, drops under the sticky header on desktop */}
      <div
        id="main-content"
        style={{ '--hh': `${Math.max(headerH - 1, 0)}px` }}
        className={`lg:top-[var(--hh)] bg-white/80 backdrop-blur relative px-4 md:px-8 py-4 border-b border-gray-100 shadow-sm ${showFilters ? 'z-[39] !bg-white' : 'z-30'} ${
          searchOpen
            ? `lg:fixed lg:inset-x-0 lg:z-[39] lg:bg-white lg:shadow-2xl animate-search-drop ${showFilters ? 'lg:max-h-[calc(100vh-72px)] lg:overflow-y-auto' : ''}`
            : 'hidden'
        }`}
      >
        {/* Phones: compact pill that opens the step-by-step search screens */}
        <div className="lg:hidden">
          <MobileFiltersSheet
            open={mobileFiltersOpen}
            onClose={() => setMobileFiltersOpen(false)}
            filters={filters}
            propertyTypes={PROPERTY_TYPES}
            bhkOptions={configurationOptions}
            amenities={AMENITY_OPTIONS.map((value) => ({ value, label: formatAmenityLabel(value) }))}
            lockType={isSignatureCollection}
            onApply={(next) => {
              setFilters((prev) => ({ ...prev, ...next }));
              setPage(1);
            }}
          />
          <MobileSearchSheet
            open={mobileSearchOpen}
            onClose={() => setMobileSearchOpen(false)}
            value={{ query: filters.city || filters.search, city: filters.city, checkIn: filters.check_in, checkOut: filters.check_out, adults: guestCounts.adults, children: guestCounts.children }}
            onSearch={(v) => {
              setFilters((prev) => ({ ...prev, search: v.city ? '' : (v.query || ''), city: v.city || '', check_in: v.checkIn || '', check_out: v.checkOut || '', guests: String(v.guests || 2) }));
              setGuestCounts({ adults: v.adults, children: v.children, infants: 0 });
              setPage(1);
            }}
          />
        </div>

        {/* Transparent overlay to close active dropdowns on clicking outside */}
        {activeDropdown && (
          <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setActiveDropdown(null)} />
        )}

        <div className="hidden w-full max-w-6xl mx-auto lg:relative lg:block z-50">
          <div>
          {/* Capsule Search Bar */}
          <div className="relative z-50 overflow-visible rounded-[34px] lg:rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <form
              onSubmit={handleSearch}
              className="flex flex-col lg:flex-row items-stretch lg:items-center rounded-[28px] lg:rounded-full w-full bg-white p-1 relative overflow-visible z-50"
            >
              {/* Search Input */}
              <div className="relative w-full lg:w-[31%] lg:shrink-0 z-10">
                <div 
                  onClick={() => {
                    const el = document.getElementById('browse-search-query');
                    if (el) el.focus();
                  }}
                  className="flex min-h-[56px] items-center px-3 lg:px-4 py-2 w-full cursor-pointer group rounded-2xl lg:rounded-full bg-transparent hover:bg-slate-100 transition duration-200"
                >
                  <Search className="w-4.5 h-4.5 text-gray-500 mr-3 group-hover:text-terracotta transition-colors shrink-0" />
                  <div className="w-full text-left">
                    <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider leading-none">Search</p>
                    <input
                      aria-label="Search properties, villas and venues"
                      id="browse-search-query"
                      name="search"
                      type="text"
                      value={filters.search}
                      onChange={(e) => {
                        setFilters({ ...filters, search: e.target.value });
                      }}
                      placeholder="Search properties, villas and venues..."
                      className="bg-transparent border-none outline-none text-charcoal w-full placeholder-slate-500 font-semibold text-[14px] focus:ring-0 focus:outline-none p-0 mt-0.5"
                    />
                  </div>
                </div>
              </div>
              <div className="hidden lg:block w-[1px] h-8 bg-slate-200" />
              
              {/* Check-in & Check-out Date Range Section */}
              <div className={`relative flex flex-col lg:flex-row items-stretch lg:items-center w-full lg:w-[31%] lg:shrink-0 rounded-2xl lg:rounded-full bg-transparent ${activeDropdown === 'dates' ? 'z-50' : 'z-10'}`}>
                {/* Check-in */}
                <div className="flex min-h-[56px] items-center px-3 lg:px-4 py-2 w-full lg:w-1/2 border-b border-slate-200 lg:border-none hover:bg-slate-100 transition duration-200 group">
                  <Calendar className="w-4.5 h-4.5 text-gray-500 mr-3 group-hover:text-terracotta transition-colors shrink-0" />
                  <button
                    type="button"
                    onClick={() => {
                      setBrowseCalendarAnchor('checkIn');
                      setActiveDropdown('dates');
                    }}
                    className="w-full text-left outline-none border-none bg-transparent"
                  >
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider leading-none">Check-in</p>
                    <p className={`font-bold text-[15px] mt-0.5 ${filters.check_in ? 'text-charcoal' : 'text-slate-600'}`}>
                      {filters.check_in || 'Check-in'}
                    </p>
                  </button>
                </div>

                <div className="hidden lg:block w-[1px] h-8 bg-slate-200" />

                {/* Check-out */}
                <div className="flex min-h-[56px] items-center px-3 lg:px-4 py-2 w-full lg:w-1/2 border-b border-slate-200 lg:border-none hover:bg-slate-100 transition duration-200 group">
                  <Calendar className="w-4.5 h-4.5 text-gray-500 mr-3 group-hover:text-terracotta transition-colors shrink-0" />
                  <button
                    type="button"
                    onClick={() => {
                      setBrowseCalendarAnchor('checkOut');
                      setActiveDropdown('dates');
                    }}
                    className="w-full text-left outline-none border-none bg-transparent"
                  >
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider leading-none">Check-out</p>
                    <p className={`font-bold text-[15px] mt-0.5 ${filters.check_out ? 'text-charcoal' : 'text-slate-600'}`}>
                      {filters.check_out || 'Check-out'}
                    </p>
                  </button>
                </div>

                {/* Single Centered DateRangePicker Popup */}
                {activeDropdown === 'dates' && (
                  <DateRangePicker
                    open={activeDropdown === 'dates'}
                    anchor={browseCalendarAnchor}
                    checkIn={filters.check_in}
                    checkOut={filters.check_out}
                    minDate={todayISO}
                    onChange={({ checkIn, checkOut }) => {
                      setFilters((prev) => ({
                        ...prev,
                        check_in: checkIn,
                        check_out: checkOut,
                      }));
                    }}
                    onClose={() => setActiveDropdown(null)}
                  />
                )}
              </div>
              <div className="hidden lg:block w-[1px] h-8 bg-slate-200" />
              
              {/* Guests Selector */}
              <div className="relative w-full lg:w-[14%] lg:shrink-0 z-10">
                <div 
                  onClick={() => setActiveDropdown(activeDropdown === 'guests' ? null : 'guests')}
                  className="flex min-h-[56px] items-center px-3 lg:px-4 py-2 w-full cursor-pointer bg-transparent hover:bg-slate-100 transition duration-200 rounded-2xl lg:rounded-full"
                >
                  <User className="w-4.5 h-4.5 text-gray-500 mr-3 shrink-0" />
                  <div className="text-left">
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider leading-none">Guests</p>
                    <p className="text-charcoal font-bold text-[15px] mt-0.5 whitespace-nowrap">
                      {guestCounts.adults + guestCounts.children} Guest{(guestCounts.adults + guestCounts.children) > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                
                {activeDropdown === 'guests' && (
                  <div className="absolute right-0 top-full mt-3 w-72 bg-white border border-gray-100 rounded-3xl shadow-elevated z-50 p-6 space-y-5">
                    {/* Adults Row */}
                    <div className="flex items-center justify-between">
                      <div className="text-left">
                        <p className="text-sm font-bold text-charcoal">Adults</p>
                        <p className="text-xs text-slate-600 font-semibold mt-0.5">Age 13 or above</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button" aria-label="Remove one adult"
                          onClick={() => setGuestCounts({ ...guestCounts, adults: Math.max(1, guestCounts.adults - 1) })}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                        >
                          -
                        </button>
                        <span className="w-4 text-center text-sm font-bold text-charcoal">{guestCounts.adults}</span>
                        <button
                          type="button" aria-label="Add one adult"
                          onClick={() => setGuestCounts({ ...guestCounts, adults: guestCounts.adults + 1 })}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    
                    {/* Children Row */}
                    <div className="flex items-center justify-between">
                      <div className="text-left">
                        <p className="text-sm font-bold text-charcoal">Children</p>
                        <p className="text-xs text-slate-600 font-semibold mt-0.5">Ages 2–12</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button" aria-label="Remove one child"
                          onClick={() => setGuestCounts({ ...guestCounts, children: Math.max(0, guestCounts.children - 1) })}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                        >
                          -
                        </button>
                        <span className="w-4 text-center text-sm font-bold text-charcoal">{guestCounts.children}</span>
                        <button
                          type="button" aria-label="Add one child"
                          onClick={() => setGuestCounts({ ...guestCounts, children: guestCounts.children + 1 })}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="hidden lg:block w-[1px] h-8 bg-slate-200" />
              
              {/* Filter & Search Buttons */}
              <div className="p-1 w-full lg:w-auto flex items-center justify-between lg:justify-end gap-2 shrink-0 z-10 mt-2 lg:mt-0">
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`relative h-12 px-4 rounded-full border font-sans font-semibold text-[13px] tracking-tight transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm ${
                    showFilters || filters.amenities.length > 0
                      ? 'border-terracotta bg-terracotta text-white shadow-subtle'
                      : 'border-gray-200 bg-white hover:bg-gray-50 text-charcoal'
                  }`}
                  title={t('filters')}
                  aria-label={t('filters')}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>{t('filters')}</span>
                  {filters.amenities.length > 0 && (
                    <span className="bg-red-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5 min-w-[18px] text-center leading-none">
                      {filters.amenities.length}
                    </span>
                  )}
                </button>

                <button
                  type="submit"
                  className="h-12 w-full lg:w-[126px] rounded-full bg-[#1D2528] hover:bg-[#0E1517] text-white flex items-center justify-center gap-2 transition-all duration-300 shadow-subtle cursor-pointer"
                  title={t('findSpaces')}
                >
                  <span className="text-[12px] font-semibold tracking-[0.04em]">SEARCH</span>
                </button>
              </div>

          </form>
          </div>
          </div>
        </div>
      {/* Advanced filters drawer */}
      {showFilters && (
        <div className="relative z-[38] border-b border-gray-100 px-4 py-4 md:px-8 animate-slide-up" data-testid="advanced-filters">
          <div className="relative mx-auto w-full max-w-[1216px] rounded-2xl border border-sand-200 bg-white p-5 shadow-premium">
          <button type="button" onClick={() => setShowFilters(false)} className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-charcoal hover:bg-gray-200" aria-label="Close filters"><X className="h-4 w-4" /></button>
          <div className="grid max-h-[64vh] grid-cols-1 gap-5 overflow-y-auto pr-1 md:grid-cols-3">
            <div className="space-y-2">
              <label className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-[0.2em] ml-1">{t('propertyType')}</label>
              <CustomSelect
                value={filters.property_type}
                onChange={(val) => setFilters({ ...filters, property_type: val })}
                options={PROPERTY_TYPES}
                disabled={isSignatureCollection}
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-[0.2em] ml-1">
                {usesCommercialSizeFilter ? 'Size' : t('bhkConfig')}
              </label>
              <CustomSelect
                value={filters.bhk_type}
                onChange={(val) => setFilters({ ...filters, bhk_type: val })}
                options={configurationOptions}
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-[0.2em] ml-1">{t('priceRange')}</label>
              <div className="flex items-center space-x-3">
                 <input
                   type="number"
                   value={filters.min_price}
                   onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
                   placeholder={isSignatureCollection ? "50000" : "Min"}
                   min={isSignatureCollection ? String(SIGNATURE_MIN_NIGHTLY_PRICE) : undefined}
                   disabled={isSignatureCollection}
                   className="w-full bg-white border-gray-200 rounded-xl px-4 py-3 text-sm font-medium outline-none"
                 />
                 <span className="text-sand-400 font-bold">−</span>
                 <input
                   type="number"
                   value={filters.max_price}
                   onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
                   placeholder="Max"
                   className="w-full bg-white border-gray-200 rounded-xl px-4 py-3 text-sm font-medium outline-none"
                 />
              </div>
            </div>

            <div className="md:col-span-3 mt-1">
              <label className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-[0.2em] ml-1 mb-3 block">{t('essentialAmenities')}</label>
              <div className="flex flex-wrap gap-2.5">
                {AMENITY_OPTIONS.map((a) => {
                  const active = filters.amenities.includes(a);
                  const Icon = getAmenityIcon(a);
                  return (
                    <button
                      type="button"
                      key={a}
                      onClick={() => toggleAmenity(a)}
                      className={`text-xs font-bold px-4 py-2 rounded-full border-2 transition-all duration-300 flex items-center gap-1.5 ${
                        active
                          ? 'bg-terracotta border-terracotta text-white shadow-premium scale-105'
                          : 'bg-white border-gray-100 text-charcoal-muted hover:border-sand-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{formatAmenityLabel(a)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-3 pt-5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-center gap-8">
                 <label className="flex items-center space-x-3 group cursor-pointer">
                   <div className={`w-10 h-6 rounded-full p-1 transition-colors ${filters.instant_booking ? 'bg-terracotta' : 'bg-sand-300'}`}>
                      <div className={`w-4 h-4 bg-white rounded-full transition-transform ${filters.instant_booking ? 'translate-x-4' : 'translate-x-0'}`}></div>
                   </div>
                   <input
                     type="checkbox"
                     className="hidden"
                     checked={filters.instant_booking}
                     onChange={(e) => setFilters({ ...filters, instant_booking: e.target.checked })}
                   />
                   <div className="flex flex-col">
                      <div className="flex items-center space-x-1.5">
                         <Zap className={`w-4 h-4 ${filters.instant_booking ? 'text-amber-500' : 'text-charcoal-muted'}`} />
                         <span className="text-sm font-bold text-charcoal tracking-tight">{t('instantBooking')}</span>
                      </div>
                      <span className="text-[10px] font-semibold text-charcoal-muted mt-0.5">Book without waiting for host approval</span>
                   </div>
                 </label>

                 <label className="flex items-center space-x-3 group cursor-pointer">
                   <div className={`w-10 h-6 rounded-full p-1 transition-colors ${filters.pet_friendly ? 'bg-sage' : 'bg-sand-300'}`}>
                      <div className={`w-4 h-4 bg-white rounded-full transition-transform ${filters.pet_friendly ? 'translate-x-4' : 'translate-x-0'}`}></div>
                   </div>
                   <input
                     type="checkbox"
                     className="hidden"
                     checked={filters.pet_friendly}
                     onChange={(e) => setFilters({ ...filters, pet_friendly: e.target.checked })}
                   />
                   <div className="flex items-center space-x-2">
                      <span className="text-sm font-bold text-charcoal tracking-tight">{t('petFriendly')}</span>
                   </div>
                 </label>
              </div>

              <div className="flex items-center space-x-4">
                 <button
                   type="button"
                   onClick={clearFilters}
                   className="text-sm font-bold tracking-tight text-terracotta uppercase tracking-widest hover:underline px-4"
                 >
                   {t('clearAll')}
                 </button>
                 <button
                   type="button"
                   onClick={() => { handleSearch(); setShowFilters(false); }}
                   className="btn-premium px-10"
                 >
                   {t('applyFilters')}
                 </button>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}
      </div>

      {/* Phones: breadcrumb and quick chips (Map, Filter, Sort By, Price) */}
      <div className="contents lg:hidden">
        <nav className="px-4 pb-1 pt-3 text-[13px] text-gray-500" aria-label="Breadcrumb">
          <Link to="/" className="text-[#2563eb]">Home</Link>
          <span className="mx-2">&gt;</span>
          <span className="text-charcoal">{activeSearchDestination ? `Spaces in ${activeSearchDestination}` : 'All spaces'}</span>
        </nav>
        <div className="no-scrollbar sticky z-30 flex gap-2.5 overflow-x-auto border-b border-gray-200 bg-white px-4 py-3" style={{ top: Math.max(headerH - 1, 0) }}>
          {[
            { key: 'map', label: 'Map', icon: MapPin, active: viewMode === VIEW_MODES.MAP, onClick: () => setViewMode(viewMode === VIEW_MODES.MAP ? VIEW_MODES.GRID : VIEW_MODES.MAP) },
            { key: 'filter', label: 'Filter', icon: SlidersHorizontal, active: filters.amenities.length > 0 || Boolean(filters.property_type || filters.bhk_type || filters.instant_booking || filters.pet_friendly), onClick: () => setMobileFiltersOpen(true) },
            { key: 'sort', label: 'Sort By', arrow: true, active: filters.sort !== 'recommended', onClick: () => setMobileSortOpen(true) },
            { key: 'price', label: 'Price', arrow: true, active: Boolean(filters.min_price || filters.max_price), onClick: () => setMobileFiltersOpen(true) },
            { key: 'instant', label: 'Instant Booking', active: Boolean(filters.instant_booking), onClick: () => setFilters((prev) => ({ ...prev, instant_booking: !prev.instant_booking })) },
            { key: 'pet', label: 'Pet Friendly', active: Boolean(filters.pet_friendly), onClick: () => setFilters((prev) => ({ ...prev, pet_friendly: !prev.pet_friendly })) },
          ].map((chip) => {
            const Icon = chip.icon;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClick}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border bg-white px-3.5 py-2 text-[14px] font-medium !transform-none shadow-sm ${chip.active ? 'border-[#3b9cf5] text-[#2563eb]' : 'border-gray-200 text-charcoal'}`}
              >
                {chip.label}
                {Icon && <Icon className="h-4 w-4" />}
                {chip.arrow && <ChevronLeft className="h-4 w-4 -rotate-90" />}
              </button>
            );
          })}
        </div>
      </div>

      {mobileSortOpen && (
        <div className="fixed inset-0 z-[130] flex items-end bg-black/50 lg:hidden" onClick={() => setMobileSortOpen(false)}>
          <div className="w-full rounded-t-3xl bg-white px-5 pb-6 pt-4" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-[18px] font-semibold text-charcoal">Sort By</h3>
              <button type="button" onClick={() => setMobileSortOpen(false)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full bg-gray-100 !transform-none"><X className="h-4 w-4" /></button>
            </div>
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => { setFilters((prev) => ({ ...prev, sort: option.value })); setPage(1); setMobileSortOpen(false); }}
                className="flex w-full items-center justify-between border-b border-gray-100 py-3.5 text-left text-[15px] !transform-none"
              >
                <span className={filters.sort === option.value ? 'font-semibold text-[#2563eb]' : 'text-charcoal'}>{option.label}</span>
                {filters.sort === option.value && <span className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results header */}
      <div className="mx-auto w-full max-w-[1216px] px-4 py-4 md:px-8 md:py-8 flex flex-col sm:flex-row gap-3 sm:gap-6 sm:items-center sm:justify-between">
        <div>
          <h1 className="font-sans text-[22px] md:text-[28px] font-bold tracking-[-0.025em] text-[#1E1E1E]">
             {routePreset?.h1 || (
               isSignatureCollection ? 'Premium Villas on X-Space360' :
               location.pathname === '/guest/browse' ? (
                 // fixed text (no count, no loading state) so the main heading is the same before and after the page loads
                 { residential: 'Browse Stays', commercial: 'Browse Workspaces', event_venue: 'Browse Event Venues' }[filters.category] || 'Browse Spaces'
               ) :
               loading ? t('searching') : (
                 <>
                   {activeSearchDestination ? (
                     `Spaces in ${activeSearchDestination}`
                   ) : (
                     <>{showWishlistOnly ? displayedProperties.length : totalProperties} {(showWishlistOnly ? displayedProperties.length : totalProperties) === 1 ? t('spaceFound') : t('spacesFound')}</>
                   )}
                 </>
               )
             )}
          </h1>
          <p className="text-charcoal-muted font-medium mt-1">
             {isSignatureCollection
                ? "Discover our X-Space Series — exclusive private villas from ₹50,000 per night."
                : activeSearchDestination
                ? `${showWishlistOnly ? displayedProperties.length : totalProperties} ${(showWishlistOnly ? displayedProperties.length : totalProperties) === 1 ? 'space' : 'spaces'} found · ${t('curatedResults').replace('{city}', activeSearchDestination)}`
                : filters.city ? t('curatedResults').replace('{city}', filters.city) : `${totalProperties} curated stays, workspaces and venues ready to explore.`}
          </p>
        </div>

        <div className="hidden items-center gap-4 lg:flex">
          <div className="flex items-center space-x-2 relative">
             <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest">{t('sortBy')}</span>
             <button
               type="button"
               onClick={(e) => {
                 e.stopPropagation();
                 setShowSortMenu((prev) => !prev);
               }}
               className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-full px-4 py-2 text-sm font-bold tracking-tight text-charcoal hover:border-sand-300 hover:text-terracotta transition-colors shadow-sm"
             >
               <span>{t(filters.sort)}</span>
               <svg className={`w-4 h-4 transition-transform ${showSortMenu ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                 <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 011.08 1.04l-4.25 4.51a.75.75 0 01-1.08 0l-4.25-4.51a.75.75 0 01.02-1.06z" clipRule="evenodd" />
               </svg>
             </button>
             {showSortMenu && (
               <div
                 className="absolute right-0 top-full mt-3 w-[240px] rounded-2xl border border-gray-200 bg-white shadow-2xl overflow-hidden z-40"
                 onClick={(e) => e.stopPropagation()}
               >
                 {SORT_OPTIONS.map((option) => {
                   const active = filters.sort === option.value;
                   return (
                     <button
                       key={option.value}
                       type="button"
                       onClick={() => {
                         setFilters({ ...filters, sort: option.value });
                         setShowSortMenu(false);
                       }}
                       className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors ${
                         active ? 'bg-[#FFF8E8] text-charcoal' : 'bg-white text-charcoal hover:bg-stone'
                       }`}
                     >
                       <span className="text-sm font-semibold">{t(option.value)}</span>
                       <span
                         className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                           active ? 'border-[#D4AF37] bg-[#D4AF37]/15' : 'border-gray-300'
                         }`}
                       >
                         <span className={`w-2.5 h-2.5 rounded-full ${active ? 'bg-[#A3C644]' : 'bg-transparent'}`}></span>
                       </span>
                     </button>
                   );
                 })}
               </div>
             )}
          </div>

          <div className="h-6 w-[1px] bg-sand-200"></div>

          <div className="flex bg-gray-50 p-1 rounded-xl" data-testid="view-toggle">
            {[
               { id: VIEW_MODES.GRID, icon: LayoutGrid },
               { id: VIEW_MODES.SPLIT, icon: Columns },
               { id: VIEW_MODES.MAP, icon: MapIcon }
            ].map((v) => (
               <button
                 key={v.id}
                 aria-label={v.id === VIEW_MODES.GRID ? 'Grid view' : v.id === VIEW_MODES.SPLIT ? 'Split list and map view' : 'Map view'}
                 aria-pressed={viewMode === v.id}
                 type="button"
                 onClick={() => setViewMode(v.id)}
                 className={`p-2 rounded-lg transition-all ${
                   viewMode === v.id ? 'bg-white text-terracotta shadow-sm' : 'text-charcoal-muted hover:text-charcoal'
                 }`}
               >
                 <v.icon className="w-4 h-4" />
               </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results body */}
      <div className="flex-1 mx-auto w-full max-w-[1216px] px-4 md:px-8 pb-12">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-4">
             <div className="w-12 h-12 border-4 border-gray-100 border-t-terracotta rounded-full animate-spin"></div>
             <p className="font-bold tracking-tight text-charcoal-muted uppercase tracking-[0.2em] text-xs">{t('curatingSpaces')}</p>
          </div>
        ) : displayedProperties.length === 0 ? (
          <div className="text-center py-24 bg-white rounded-3xl border border-gray-100 shadow-premium">
            <div className="w-20 h-20 bg-stone rounded-full flex items-center justify-center mx-auto mb-6">
               <Building2 className="w-10 h-10 text-sand-300" />
            </div>
            <h3 className="text-2xl font-bold tracking-tight text-charcoal mb-2">{showWishlistOnly ? "No Wishlisted Properties" : t('noMatches')}</h3>
            <p className="text-charcoal-muted font-medium mb-8 max-w-sm mx-auto">
              {showWishlistOnly ? "You haven't added any spaces to your wishlist yet." : t('noMatchesSub')}
            </p>
            {showWishlistOnly ? (
              <button onClick={() => setShowWishlistOnly(false)} className="btn-premium px-10">Browse All</button>
            ) : (
              <button onClick={clearFilters} className="btn-premium px-10">{t('clearAll')}</button>
            )}
          </div>
        ) : (
          <div
            className={
              viewMode === VIEW_MODES.SPLIT
                ? 'grid grid-cols-1 lg:grid-cols-2 gap-8 h-auto lg:h-[calc(100vh-320px)]'
                : viewMode === VIEW_MODES.MAP
                ? 'h-[60vh] lg:h-[calc(100vh-320px)] animate-fade-in'
                : ''
            }
          >
            {/* Cards Grid */}
            {viewMode !== VIEW_MODES.MAP && (
              <div className={viewMode === VIEW_MODES.SPLIT ? 'flex flex-col h-full overflow-hidden' : ''}>
                <div
                  className={
                    viewMode === VIEW_MODES.SPLIT
                      ? 'flex-1 overflow-y-auto pl-2 -ml-2 pr-4 space-y-6 custom-scrollbar'
                      : 'grid grid-cols-1 gap-x-6 gap-y-8 pb-4 sm:grid-cols-2 lg:grid-cols-3 animate-slide-up w-full'
                  }
                >
                  {displayedProperties.map((p, idx) => (
                    <PropertyCard
                      key={p.property_id}
                      property={p}
                      compact={viewMode === VIEW_MODES.SPLIT}
                      onHover={setHoveredId}
                      propertyUrl={getPropertyUrl(p)}
                      style={{ animationDelay: `${idx * 100}ms` }}
                      t={t}
                      isWishlisted={wishlist.includes(p.property_id)}
                      onWishlistToggle={handleWishlistToggle}
                      onShare={handleShareWhatsApp}
                      user={user}
                    />
                  ))}
                </div>

                {/* Premium Pagination Controls */}
                {Math.ceil(totalProperties / PAGE_SIZE) > 1 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-8 pt-6 border-t border-sand-200">
                    <p className="text-xs font-semibold text-charcoal-muted uppercase tracking-wider">
                      Showing {Math.min(totalProperties, (page - 1) * PAGE_SIZE + 1)} - {Math.min(totalProperties, page * PAGE_SIZE)} of {totalProperties} spaces
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (page > 1) {
                            setPage(page - 1);
                            if (viewMode !== VIEW_MODES.SPLIT) {
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }
                          }
                        }}
                        disabled={page === 1}
                        className="px-4 py-2 border border-gray-200 rounded-full text-xs font-bold text-charcoal hover:bg-gray-50 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none"
                      >
                        Previous
                      </button>
                      {[...Array(Math.ceil(totalProperties / PAGE_SIZE))].map((_, i) => {
                        const pageNum = i + 1;
                        return (
                          <button
                            key={pageNum}
                            onClick={() => {
                              setPage(pageNum);
                              if (viewMode !== VIEW_MODES.SPLIT) {
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }
                            }}
                            className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full text-xs font-bold transition-all ${
                              page === pageNum
                                ? 'bg-terracotta text-white shadow-premium'
                                : 'border border-gray-200 text-charcoal hover:bg-gray-50'
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                      <button
                        onClick={() => {
                          if (page < Math.ceil(totalProperties / PAGE_SIZE)) {
                            setPage(page + 1);
                            if (viewMode !== VIEW_MODES.SPLIT) {
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }
                          }
                        }}
                        disabled={page === Math.ceil(totalProperties / PAGE_SIZE)}
                        className="px-4 py-2 border border-gray-200 rounded-full text-xs font-bold text-charcoal hover:bg-gray-50 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Interactive Map */}
            {(viewMode === VIEW_MODES.SPLIT || viewMode === VIEW_MODES.MAP) && (
              <div className="flex flex-col h-full space-y-4">
                <div className="rounded-3xl overflow-hidden border border-gray-100 h-full min-h-[400px] shadow-premium relative group flex-1">
                  {propsWithoutCoords.length > 0 && (
                    <div
                      className="absolute top-4 left-4 right-14 sm:right-auto z-[1000] bg-white/95 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-amber-200 text-amber-900 shadow-premium flex items-center gap-2.5 text-xs font-bold"
                      data-testid="unmapped-properties-notice"
                    >
                      <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Showing {propsWithCoords.length} of {displayedProperties.length} spaces on map ({propsWithoutCoords.length} space{propsWithoutCoords.length > 1 ? 's' : ''} without map coordinates)
                      </span>
                    </div>
                  )}
                  <GooglePropertyMap
                    properties={propsWithCoords}
                    getPropertyUrl={getPropertyUrl}
                    t={t}
                    navigate={navigate}
                  />
                  {false && (<>
                  <MapContainer
                    center={indiaCenter}
                    zoom={5}
                    style={{ height: '100%', width: '100%' }}
                    scrollWheelZoom
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.google.com/maps">Google Maps</a>'
                      url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
                    />
                    <FitBounds properties={propsWithCoords} />
                    {propsWithCoords.map((p) => (
                      <Marker
                        key={p.property_id}
                        position={[p.latitude, p.longitude]}
                        icon={priceIcon(getCustomerNightlyPrice(p).toLocaleString('en-IN'), hoveredId === p.property_id)}
                        eventHandlers={{
                          click: () => navigate(getPropertyUrl(p.property_id)),
                          mouseover: () => setHoveredId(p.property_id),
                          mouseout: () => setHoveredId(null),
                        }}
                      >
                        <Popup className="premium-popup">
                          <div className="p-2" style={{ minWidth: 200 }}>
                            <img 
                              src={getImageUrl(p.images?.[0]) || PROPERTY_IMAGE_PLACEHOLDER} 
                              className="w-full h-24 object-cover rounded-lg mb-3 shadow-sm"
                              alt=""
                              loading="lazy"
                              decoding="async"
                              onError={(event) => {
                                event.currentTarget.onerror = null;
                                event.currentTarget.src = PROPERTY_IMAGE_PLACEHOLDER;
                              }}
                            />
                            <h4 className="font-bold tracking-tight text-charcoal leading-tight mb-1">{p.title}</h4>
                            <div className="flex items-center text-charcoal-muted text-[10px] font-bold uppercase tracking-widest mb-3">
                               <MapPin className="w-3 h-3 mr-1" /> {p.city}
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-sand-100">
                              <div>
                                <span className="text-lg font-bold tracking-tight text-terracotta">₹{getCustomerNightlyPrice(p).toLocaleString('en-IN')}</span>
                                <span className="text-[9px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest ml-1">
                                  {p.category === 'commercial' || p.category === 'event_venue'
                                    ? (p.pricing_cycle === 'hourly' ? `/ ${t('hour')}` : p.pricing_cycle === 'weekly' ? `/ ${t('week')}` : p.pricing_cycle === 'monthly' ? `/ ${t('month')}` : `/ ${t('day')}`)
                                    : `/ ${t('night')}`}
                                </span>
                              </div>
                              <Link
                                to={getPropertyUrl(p.property_id)}
                                className="px-3 py-1 bg-charcoal text-white text-[10px] font-bold tracking-tight uppercase tracking-widest rounded-md inline-block"
                              >
                                {t('details')}
                              </Link>
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    ))}
                  </MapContainer>
                  {/* Map Control Floating Card */}
                  <div className="absolute top-4 right-4 z-[1000] glass px-4 py-2 rounded-xl border border-white/50 shadow-premium pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                     <p className="text-[10px] font-bold tracking-tight text-charcoal uppercase tracking-widest">Interactive Region</p>
                  </div>
                  </>)}
                </div>

                {/* Additional list section in full map mode for properties without coordinates */}
                {viewMode === VIEW_MODES.MAP && propsWithoutCoords.length > 0 && (
                  <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-premium space-y-4 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-charcoal uppercase tracking-wider flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-terracotta" />
                        <span>Spaces without map coordinates ({propsWithoutCoords.length})</span>
                      </h4>
                      <span className="text-xs text-charcoal-muted font-medium">Available for booking</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {propsWithoutCoords.map((p) => (
                        <div
                          key={p.property_id}
                          className="flex items-center justify-between p-3 rounded-2xl border border-gray-100 bg-gray-50/60 hover:bg-white hover:border-gray-200 transition-all cursor-pointer shadow-sm"
                          onClick={() => navigate(getPropertyUrl(p.property_id))}
                        >
                          <div className="min-w-0 pr-3">
                            <p className="font-bold text-xs text-charcoal truncate">{p.title}</p>
                            <p className="text-[10px] text-charcoal-muted font-semibold truncate">{p.city}</p>
                          </div>
                          <span className="text-xs font-bold text-terracotta shrink-0">
                            ₹{getCustomerNightlyPrice(p).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const PropertyCard = ({ property, compact, onHover, onClick, propertyUrl, style, t, isWishlisted, onWishlistToggle, onShare, user }) => {
  const targetUrl = propertyUrl || buildPropertyUrl(property);
  const propertyTypeLabel = formatPropertyTypeLabel(property.property_type) || 'Stay';
  const guestCapacity = property.guests || property.max_guests || property.capacity;
  const compactFacts = [
    propertyTypeLabel,
    guestCapacity
      ? `Up to ${guestCapacity} guests${(() => {
        if (property.category !== 'event_venue' || !property.house_rules) return '';
        try {
          const rules = typeof property.house_rules === 'string' ? JSON.parse(property.house_rules) : property.house_rules;
          const n = ['morning', 'afternoon', 'evening'].filter((k) => rules?.[`timings_${k}_start`] && rules?.[`timings_${k}_end`]).length;
          return n > 0 ? ` · ${n} ${n === 1 ? 'slot' : 'slots'}` : '';
        } catch (e) { return ''; }
      })()}${Number(property.extra_guest_price) > 0 && !['event_venue', 'commercial'].includes(property.category) ? ` (+Rs ${Math.round(Number(property.extra_guest_price))}/extra)` : ''}`
      : null,
    (Number(property.bedrooms) > 0 || Number(property.bathrooms) > 0)
      ? [
        Number(property.bedrooms) > 0 ? `${property.bedrooms} ${property.category === 'commercial' ? 'Cabin' : property.category === 'event_venue' ? 'Green room' : 'Bed'}${Number(property.bedrooms) > 1 && property.category !== 'residential' ? 's' : ''}` : null,
        Number(property.bathrooms) > 0 ? `${property.bathrooms} ${property.category === 'residential' ? 'Bath' : 'Washroom'}${Number(property.bathrooms) > 1 && property.category !== 'residential' ? 's' : ''}` : null,
      ].filter(Boolean).join(' · ')
      : null,
    property.bhk_type || null,
    property.size_sqft ? `${Number(property.size_sqft).toLocaleString('en-IN')} sq ft` : null,
  ].filter(Boolean).slice(0, 3);
  const compactDescription = property.short_description || property.description || (
    property.category === 'event_venue'
      ? 'A thoughtfully curated venue for celebrations and special occasions.'
      : 'A comfortable space with flexible stays and easy booking.'
  );

  return (
    <Link
      to={targetUrl}
      className={`group relative block cursor-pointer shrink-0 snap-start ${compact ? 'card-premium w-full sm:w-auto flex flex-col sm:flex-row min-h-[240px]' : 'w-full flex flex-col bg-transparent'} transition-all duration-500`}
      onClick={(e) => {
        if (onClick && (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey)) {
          onClick(e);
        }
      }}
      onMouseEnter={() => onHover && onHover(property.property_id)}
      onMouseLeave={() => onHover && onHover(null)}
      style={style}
    >
      {isSignatureProperty(property) ? <SeriesRibbon /> : <CardBadges type={property.property_type || 'stay'} />}
      {!compact && Number(property.rating) >= 4.5 && <BestRatedTag />}
      <div className={`relative overflow-hidden bg-sand-200 ${compact ? 'aspect-[4/3] sm:aspect-auto w-full sm:w-1/3 rounded-t-2xl sm:rounded-l-2xl sm:rounded-tr-none h-48 sm:h-auto' : 'aspect-[16/10] rounded-xl'}`}>
        <PropertyPhotoSlider
          images={(property.images || []).map((image) => getImageUrl(typeof image === 'string' ? image : image?.url || image?.image_url)).filter(Boolean)}
          alt={property.title}
          fallback={PROPERTY_IMAGE_PLACEHOLDER}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-charcoal/80 via-transparent to-transparent opacity-60"></div>
        
        {!compact && <RatingCorner rating={property.rating} />}
        {/* Share & Wishlist Buttons overlay */}
        <div className="absolute top-3 right-3 flex space-x-2 z-20">
           <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onWishlistToggle(property.property_id);
              }}
              className="h-8 w-8 rounded-full bg-transparent backdrop-blur-md flex items-center justify-center hover:bg-black/15 transition cursor-pointer"
              title={isWishlisted ? "Remove from Wishlist" : "Add to Wishlist"}
            >
              <Heart className={`w-5 h-5 drop-shadow ${isWishlisted ? 'text-red-500 fill-red-500' : 'text-white hover:text-red-200'}`} />
           </button>
        </div>

      {compact && <div className="absolute bottom-4 left-4 right-4 flex justify-between items-center z-20">
        <div className="flex items-center gap-2">
          {property.rating && property.rating > 0 && property.review_count && property.review_count > 0 ? (
            <div className="flex items-center bg-charcoal/70 backdrop-blur-sm text-white px-2.5 py-1 rounded-full text-xs font-bold gap-1 shadow-sm">
               <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 mr-0.5" />
               <span>{Number(property.rating).toFixed(1)}</span>
               <span className="text-[9px] text-white/80 font-normal ml-0.5">({property.review_count})</span>
            </div>
          ) : null}
        </div>
      </div>}
    </div>
    <div className={`${compact ? 'w-full sm:w-2/3 rounded-b-2xl sm:rounded-r-2xl sm:rounded-bl-none bg-white p-3.5' : 'bg-transparent pt-3 px-0'} flex flex-col justify-between`}>
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[15px] font-bold tracking-tight text-charcoal mb-1 group-hover:text-terracotta transition-colors line-clamp-1">{property.title}</h3>
        </div>
        <div className="flex items-center text-charcoal-muted mb-2 min-w-0">
          <MapPin className="w-3.5 h-3.5 mr-1.5 text-sage shrink-0" />
          <span className="text-xs font-semibold truncate" title={formatAddress(property.address, property.city, property.state)}>
            {formatAddress(property.address, property.city, property.state)}
          </span>
        </div>

        {compact && (
          <>
            <p className="mb-2 line-clamp-2 text-[11px] leading-4 text-charcoal-muted">
              {compactDescription}
            </p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {compactFacts.map((fact) => (
                <span key={fact} className="rounded-md bg-sand-100 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-charcoal-muted">
                  {fact}
                </span>
              ))}
            </div>
          </>
        )}
        
        {/* Additional Property Info */}
        {compact && <div className="flex flex-wrap gap-2 mb-4">
           {property.category === 'event_venue' && property.food_type && (
             <div className="flex items-center space-x-1 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-md text-[10px] font-bold text-amber-800 uppercase">
               <span>Food: {property.food_type === 'both' ? 'Veg & Non-Veg' : property.food_type === 'veg' ? 'Veg Only' : 'Non-Veg Only'}</span>
             </div>
           )}
           {property.guests && (
             <div className="flex items-center space-x-1 bg-stone border border-sand-100 px-2 py-1 rounded-md text-[10px] font-bold text-charcoal-muted">
               <span>{property.guests} Guests</span>
             </div>
           )}
           {property.bhk_type && (
             <div className="flex items-center space-x-1 bg-stone border border-sand-100 px-2 py-1 rounded-md text-[10px] font-bold text-charcoal-muted uppercase">
               <span>{property.bhk_type}</span>
             </div>
           )}
           {property.size_sqft && (
             <div className="flex items-center space-x-1 bg-stone border border-sand-100 px-2 py-1 rounded-md text-[10px] font-bold text-charcoal-muted">
               <span>{property.size_sqft} sqft</span>
             </div>
           )}
           {property.has_cook && (
             <div className="flex items-center space-x-1 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md text-[10px] font-bold text-amber-800">
               <span>Cook: ₹{property.cook_price}/day</span>
             </div>
           )}
           {property.has_cook && property.veg_price && (
             <div className="flex items-center space-x-1 bg-green-50 border border-green-200 px-2 py-1 rounded-md text-[10px] font-bold text-green-700">
               <span>Veg: ₹{property.veg_price}</span>
             </div>
           )}
           {property.has_cook && property.non_veg_price && (
             <div className="flex items-center space-x-1 bg-red-50 border border-red-200 px-2 py-1 rounded-md text-[10px] font-bold text-red-700">
               <span>Non-Veg: ₹{property.non_veg_price}</span>
             </div>
           )}
           {property.amenities?.slice(0, 2).map((a, i) => {
             const Icon = getAmenityIcon(a);
             return (
               <div key={i} className="flex items-center space-x-1 bg-stone border border-sand-100 px-2 py-1 rounded-md text-[10px] font-bold text-charcoal-muted">
                 <Icon className="w-3 h-3 text-terracotta shrink-0" />
                 <span>{formatAmenityLabel(a)}</span>
               </div>
             );
           })}
        </div>}
        {/* Check-in / Check-out time badges */}
        {compact && (property.check_in_time || property.check_out_time) && (
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {property.check_in_time && (
              <div className="flex items-center gap-1 bg-sage/10 border border-sage/20 px-2 py-1 rounded-md">
                <span className="text-[9px] font-bold text-sage-dark uppercase tracking-wider">Check-in</span>
                <span className="text-[10px] font-bold text-charcoal">
                  {(() => {
                    const [h, m] = property.check_in_time.split(':');
                    const hour = parseInt(h);
                    const ampm = hour >= 12 ? 'PM' : 'AM';
                    return `${hour % 12 || 12}:${m} ${ampm}`;
                  })()}
                </span>
              </div>
            )}
            {property.check_out_time && (
              <div className="flex items-center gap-1 bg-terracotta/10 border border-terracotta/20 px-2 py-1 rounded-md">
                <span className="text-[9px] font-bold text-terracotta uppercase tracking-wider">Check-out</span>
                <span className="text-[10px] font-bold text-charcoal">
                  {(() => {
                    const [h, m] = property.check_out_time.split(':');
                    const hour = parseInt(h);
                    const ampm = hour >= 12 ? 'PM' : 'AM';
                    return `${hour % 12 || 12}:${m} ${ampm}`;
                  })()}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      
      <div className={`flex items-center justify-between ${compact ? 'pt-3 border-t border-sand-100' : 'pt-2 border-0'}`}>
        <div>
          {property.has_units && <span className="mr-1.5 text-[10px] font-medium text-charcoal-muted">Starting from</span>}
          <span className={`${compact ? 'text-xl text-terracotta' : 'text-[15px] text-charcoal'} font-bold tracking-tight`}>
            ₹{getCustomerNightlyPrice(property).toLocaleString('en-IN')}
          </span>
          <span className="text-[10px] font-bold tracking-tight text-charcoal-muted uppercase tracking-widest ml-1">
            {property.category === 'commercial' || property.category === 'event_venue'
              ? (property.pricing_cycle === 'hourly' ? `/ ${t('hour')}` : property.pricing_cycle === 'weekly' ? `/ ${t('week')}` : property.pricing_cycle === 'monthly' ? `/ ${t('month')}` : `/ ${t('day')}`)
              : `/ ${t('night')}`}
          </span>
        </div>
        {compact && <div className="w-9 h-9 rounded-full border border-gray-100 flex items-center justify-center group-hover:bg-terracotta group-hover:border-terracotta transition-all duration-300">
           <Search className="w-4 h-4 text-charcoal group-hover:text-white" />
        </div>}
      </div>
    </div>
  </Link>
);
};

export default GuestBrowse;
