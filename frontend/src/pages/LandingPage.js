import CampaignOfferStrip, { useCampaignOffer } from '../components/CampaignOfferStrip';
import CampaignOfferPopup from '../components/CampaignOfferPopup';
import { useChristmas, SnowFall, SantaHat, GiftsBackdrop } from '../components/ChristmasTheme';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { setOptions, importLibrary } from '@googlemaps/js-api-loader';
import { Crown, Building2, MapPin, Calendar, Star, Zap, Search, User, LogOut, CheckCircle2, ShieldCheck, ClipboardList, Sparkles, X, CreditCard, ArrowRight, Home, Briefcase, PartyPopper, Facebook, Instagram, Youtube, Heart, Share2, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Menu, Compass, Trees, Waves, Hotel, Sunset, UserCheck, ChefHat, ConciergeBell, Gamepad2, Mail, Phone, Headphones, IndianRupee, Smartphone } from 'lucide-react';
import apiClient, { propertyAPI, getImageUrl, PROPERTY_IMAGE_PLACEHOLDER } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import SEO from '../components/SEO';
import ShareDropdown from '../components/ShareDropdown';
import ChatbotWidget from '../components/ChatbotWidget';
import LanguageSelector from '../components/LanguageSelector';
import { MobileSearchPill, MobileSearchSheet } from '../components/MobileSearch';
import { formatCategoryLabel, formatPropertyTypeLabel, formatAddress } from '../lib/displayLabels';
import { getPropertySlug, getPropertyUrl } from '../lib/propertySlug';
import { RatingPill, RatingCorner, TypeRibbon, SeriesRibbon, CardBadges, BestRatedTag } from '../components/PropertyBadges';
import { getSeoUrlForFilters } from '../lib/seoRoutes';
import { getRecentlyVisitedProperties, resolveRecentPropertyPrices, prepareRecentPropertyPrices, cacheRecentPropertyPrices, RECENTLY_VISITED_PROPERTIES_EVENT } from '../lib/recentlyVisitedProperties';
import { organizationSchema, websiteSchema } from '../lib/seoSchemas';
import LegalDocument from '../components/LegalDocument';
import ScrollReveal from '../components/ui/ScrollReveal';
import DateRangePicker from '../components/ui/DateRangePicker';
import { storeUrlForDevice } from '../lib/appLinks';
import DownloadAppButton from '../components/ui/DownloadAppButton';
import AppPromoSection from '../components/ui/AppPromoSection';
import { formatContentWithBullets, markdownComponents } from '../lib/formatContent';
import Footer from '../components/Footer';

let googlePlacesLibraryPromise;

const loadGooglePlacesLibrary = () => {
  const apiKey = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
  if (!apiKey) return Promise.resolve(null);

  if (!googlePlacesLibraryPromise) {
    setOptions({ key: apiKey, v: 'weekly', language: 'en', region: 'IN' });
    googlePlacesLibraryPromise = importLibrary('places').catch((error) => {
      googlePlacesLibraryPromise = null;
      throw error;
    });
  }

  return googlePlacesLibraryPromise;
};

const FALLBACK_BLOG_IMAGES = [
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&q=80&w=1200',
  'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1531415080290-bc98528c165a?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&q=80&w=800',
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=80&w=800'
];

const PROPERTY_IMAGE_FALLBACK = PROPERTY_IMAGE_PLACEHOLDER;

const NASHIK_PARTNER_STRIPS = [
  {
    name: 'Radisson Blu',
    logo: '/assets/partners/radisson-blu.jpg',
    headline: 'Radisson Blu for polished Nashik city breaks',
    subline: 'A familiar address for refined rooms, business travel and special celebrations.',
    search: 'Radisson Blu',
    surface: 'bg-[#24252a]',
    text: 'text-white',
    muted: 'text-white/65',
    button: 'border-white/50 text-white hover:bg-white hover:text-[#24252a]',
    logoBlend: 'mix-blend-screen',
    logoScale: 'scale-100',
  },
  {
    name: 'SSK Solitaire',
    logo: '/assets/partners/ssk-solitaire.png',
    headline: 'SSK Solitaire for easy stays and beautiful celebrations',
    subline: 'A Nashik hotel and banqueting destination for family functions and get-togethers.',
    search: 'SSK Solitaire',
    surface: 'bg-[#f7efd9]',
    text: 'text-[#42241e]',
    muted: 'text-[#42241e]/65',
    button: 'border-[#42241e]/50 text-[#42241e] hover:bg-[#42241e] hover:text-white',
    logoBlend: 'mix-blend-multiply',
    logoScale: 'scale-[1.85]',
  },
  {
    name: 'Bon Vivant',
    logo: '/assets/partners/bon-vivant.jpg',
    headline: 'Bon Vivant makes dining an occasion',
    subline: 'A warm choice for leisurely meals, close celebrations and memorable evenings.',
    search: 'Bon Vivant',
    surface: 'bg-[#1d1b1d]',
    text: 'text-white',
    muted: 'text-white/65',
    button: 'border-white/50 text-white hover:bg-white hover:text-[#1d1b1d]',
    logoBlend: 'mix-blend-screen',
    logoScale: 'scale-100',
  },
  {
    name: 'Enrise by Sayaji',
    logo: '/assets/partners/enrise-sayaji.jpg',
    headline: 'Enrise by Sayaji offers a relaxed Nashik welcome',
    subline: 'Thoughtful rooms and event-ready spaces for effortless work trips and weekends.',
    search: 'Enrise',
    surface: 'bg-[#edf1eb]',
    text: 'text-[#3f4542]',
    muted: 'text-[#3f4542]/65',
    button: 'border-[#3f4542]/45 text-[#3f4542] hover:bg-[#3f4542] hover:text-white',
    logoBlend: 'mix-blend-multiply',
    logoScale: 'scale-[1.7]',
  },
  {
    name: 'Pegasus',
    logo: '/assets/partners/pegasus.jpg',
    headline: 'Pegasus brings global cuisine to good company',
    subline: 'A distinctive spot in Nashik for dinner plans, celebrations and shared tables.',
    search: 'Pegasus',
    surface: 'bg-[#211d1e]',
    text: 'text-white',
    muted: 'text-white/65',
    button: 'border-white/50 text-white hover:bg-white hover:text-[#211d1e]',
    logoBlend: 'mix-blend-screen',
    logoScale: 'scale-100',
  },
];

const getPropertyCardImage = (item) => {
  const fromImages = getImageUrl(item?.images?.[0]);
  if (fromImages) return fromImages;
  if (!item?.property_id) {
    return getImageUrl(item?.img || item?.image_url) || PROPERTY_IMAGE_FALLBACK;
  }
  return PROPERTY_IMAGE_FALLBACK;
};

const getPropertyCardImages = (item) => {
  const rawImages = Array.isArray(item?.images) ? item.images : [];
  const imageUrls = rawImages
    .map((image) => getImageUrl(typeof image === 'string' ? image : image?.url || image?.image_url))
    .filter(Boolean);
  const fallbackImage = getPropertyCardImage(item);
  return [...new Set([...imageUrls, fallbackImage].filter(Boolean))];
};

const MORE_THAN_STAY_SLIDES = [
  { image: '/assets/experiences/billiards.webp', label: 'Games & Recreation' },
  { image: '/assets/experiences/shared-dining.webp', label: 'Shared Dining' },
  { image: '/assets/experiences/cycling-trail.webp', label: 'Explore Outdoors' },
  { image: '/assets/experiences/sunset-terrace.webp', label: 'Sunset Evenings' },
  { image: '/assets/experiences/garden-picnic.webp', label: 'Garden Picnics' },
  { image: '/assets/experiences/lakeside-picnic.webp', label: 'Lakeside Moments' },
  { image: '/assets/experiences/barbecue-evening.webp', label: 'Barbeque Nights' },
];

const MORE_THAN_STAY_FEATURES = [
  { label: 'Private Pool', position: '0% 0%' },
  { label: 'Chef Service', position: '33.333% 0%' },
  { label: 'Stay Support', position: '66.667% 0%' },
  { label: 'Local Trails', position: '100% 0%' },
  { label: 'Games & Fun', position: '0% 100%' },
  { label: 'Open Spaces', position: '33.333% 100%' },
  { label: 'Celebrations', position: '66.667% 100%' },
  { label: 'Barbeque Nights', position: '100% 100%' },
];

function MoreThanStaySlider() {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setCurrentIndex((index) => (index + 1) % MORE_THAN_STAY_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(interval);
  }, []);

  const showNext = () => {
    setCurrentIndex((index) => (index + 1) % MORE_THAN_STAY_SLIDES.length);
  };

  return (
    <section className="relative left-1/2 my-8 w-screen -translate-x-1/2 bg-[#F5F2EB] py-7 md:my-10 md:py-9">
      <div className="mx-auto w-full max-w-[1216px] px-4 md:px-8">
        <div className="relative h-[420px] overflow-hidden rounded-2xl md:h-[520px]">
          {MORE_THAN_STAY_SLIDES.map((slide, index) => (
            <img
              key={slide.image}
              src={slide.image}
              alt={slide.label}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${index === currentIndex ? 'opacity-100' : 'opacity-0'}`}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/25 to-black/10" />
          <button
            type="button"
            onClick={showNext}
            className="absolute right-4 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-black/25 text-white backdrop-blur-sm transition hover:bg-white hover:text-charcoal md:right-6"
            aria-label="Next experience image"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-10 left-5 z-10 w-[min(500px,calc(100%-88px))] p-3 text-left text-white md:bottom-14 md:left-7 md:p-4">
            <h3 className="font-megafield whitespace-nowrap text-[27px] font-normal leading-none tracking-tight text-white md:text-[34px]">More Than a Stay</h3>
            <p className="font-apple mt-3 max-w-[365px] text-[12px] leading-relaxed text-white/90 md:text-[13px]">Thoughtful comforts, local moments and space to make your stay your own.</p>
            <div className="mt-3 grid grid-cols-4 gap-x-4 gap-y-4">
              {MORE_THAN_STAY_FEATURES.map(({ label, position }) => (
                <div key={label} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                  <span className="h-14 w-14 bg-[length:400%_200%] bg-no-repeat" style={{ backgroundImage: "url('/assets/experiences/xspace-feature-icons-source.webp')", backgroundPosition: position }} />
                  <span className="font-apple text-[10px] font-medium leading-tight text-white/95">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PropertyImageCarousel({ item, className = '', imageClassName = '', children }) {
  const images = useMemo(() => getPropertyCardImages(item), [item]);
  const [activeImage, setActiveImage] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const imageIndex = Math.min(activeImage, Math.max(images.length - 1, 0));
  const hasMultipleImages = images.length > 1;
  // At most 5 dots: a window that follows the active photo.
  const dotStart = Math.max(0, Math.min(imageIndex - 2, images.length - 5));
  const dotIndexes = images.slice(dotStart, dotStart + 5).map((_, i) => dotStart + i);

  const changeImage = (event, direction) => {
    event.preventDefault();
    event.stopPropagation();
    setActiveImage((index) => (index + direction + images.length) % images.length);
  };

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <img
        src={images[imageIndex] || PROPERTY_IMAGE_FALLBACK}
        alt={item.title}
        loading="lazy"
        decoding="async"
        onError={({ currentTarget }) => {
          currentTarget.onerror = null;
          currentTarget.src = PROPERTY_IMAGE_FALLBACK;
        }}
        className={`h-full w-full object-cover transition-transform duration-700 ${imageClassName}`}
      />
      {hasMultipleImages && (
        <>
          <button
            type="button"
            onClick={(event) => changeImage(event, -1)}
            className={`absolute left-3 top-1/2 z-20 -mt-5 grid h-10 w-10 !transform-none place-items-center rounded-full bg-white/90 text-charcoal shadow-md transition ${isHovered ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            aria-label="Previous property photo"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(event) => changeImage(event, 1)}
            className={`absolute right-3 top-1/2 z-20 -mt-5 grid h-10 w-10 !transform-none place-items-center rounded-full bg-white/90 text-charcoal shadow-md transition ${isHovered ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            aria-label="Next property photo"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center" aria-label={`Photo ${imageIndex + 1} of ${images.length}`}>
            <div className="flex items-center gap-1.5 rounded-full bg-black/25 px-2 py-1 backdrop-blur-sm">
              {dotIndexes.map((dot) => (
                <span
                  key={dot}
                  className={`block h-1.5 rounded-full transition-all duration-300 ${dot === imageIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
                />
              ))}
            </div>
          </div>
        </>
      )}
      {children}
    </div>
  );
}

const RecentlyVisitedCard = ({ item, index, navigate, wishlist, handleWishlistToggle, badgeLabel }) => {
  return (
    <article
      key={item.property_id || index}
      role="link"
      tabIndex={0}
      onClick={() => navigate(getPropertyUrl(item))}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          navigate(getPropertyUrl(item));
        }
      }}
      className="recently-visited-card group/card relative bg-transparent cursor-pointer text-left snap-start outline-none"
    >
      {!badgeLabel && (item.property_type || item.type) && (
        <CardBadges type={item.property_type || item.type} />
      )}
      <PropertyImageCarousel
        item={item}
        className="aspect-[16/10] rounded-xl bg-sand-200"
        imageClassName="group-hover/card:scale-[1.025]"
      >
        {!badgeLabel && <RatingCorner rating={item.rating} />}
        <button
          type="button"
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); handleWishlistToggle(item.property_id); }}
          className="absolute right-3 top-3 z-20 rounded-full p-1.5 text-white drop-shadow-md transition hover:scale-105"
          aria-label="Toggle wishlist"
        >
          <Heart className={`h-5 w-5 ${wishlist.includes(item.property_id) ? 'fill-red-500 text-red-500' : ''}`} />
        </button>

      </PropertyImageCarousel>

      <div className="pt-3">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-sans text-[15px] font-semibold leading-snug text-charcoal line-clamp-2 group-hover/card:text-terracotta transition-colors">{item.title}</h3>
          {item.rating > 0 && item.review_count > 0 && (
            <span className="flex shrink-0 items-center pt-0.5 text-sm font-semibold text-charcoal"><Star className="mr-1 h-4 w-4 fill-current text-[#eab308]" />{Number(item.rating).toFixed(1)}</span>
          )}
        </div>
        <p className="mt-1.5 flex items-center gap-1 text-[12px] text-charcoal-muted"><MapPin className="h-3.5 w-3.5 shrink-0" />{item.city || 'Maharashtra'}{item.state ? `, ${item.state}` : ''}</p>
        <p className="mt-3 text-[15px] font-semibold text-charcoal">{item.has_units && <span className="mr-1 text-[11px] font-normal text-charcoal-muted">Starting from</span>}₹{Math.round(Number(item.display_price_per_night ?? item.customer_price_per_night ?? item.price_per_night ?? item.price ?? 0)).toLocaleString('en-IN')}<span className="ml-1 text-[11px] font-normal text-charcoal-muted">/ {cardPriceUnit(item)}</span></p>
      </div>
    </article>
  );
};

// The word after a price: residential is per night; commercial and event venues are rented by the day (or hour/week/month).
const cardPriceUnit = (item) => {
  if (!item || !item.category || item.category === 'residential') return 'night';
  if (item.category === 'event_venue') return 'day';
  const cycle = String(item.pricing_cycle || '').toLowerCase();
  if (cycle === 'hourly' || cycle === 'hour') return 'hour';
  if (cycle === 'weekly' || cycle === 'week') return 'week';
  if (cycle === 'monthly' || cycle === 'month') return 'month';
  return 'day';
};

// Only real values: a missing bedroom/bathroom count is left out instead of defaulting to "1 Room / 1 Bath".
const cardFacts = (item) => {
  const count = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
  const isRes = !item.category || item.category === 'residential';
  const rooms = count(item.bedrooms);
  const baths = count(item.bathrooms);
  const facts = [`Upto ${item.max_guests || item.guests || 4} ${item.category === 'commercial' ? 'Staff' : 'Guests'}`];
  if (rooms) facts.push(plural(rooms, isRes ? 'Bedroom' : item.category === 'commercial' ? 'Cabin' : 'Green room'));
  if (baths) facts.push(plural(baths, isRes ? 'Bathroom' : 'Washroom'));
  return facts;
};

export const ShowcaseCard = ({ item, navigate, wishlist, handleWishlistToggle, badgeLabel }) => {
  const price = Math.round(Number(
    item.display_price_per_night ??
    item.customer_price_per_night ??
    item.price_per_night ??
    item.price ??
    0
  ));
  const rating = Number(item.rating || 0);
  const hasRating = rating > 0;
  const isBestRated = rating >= 4.5;
  const openProperty = () => navigate(getPropertyUrl(item));

  return (
    <div className="relative w-[250px] min-w-[250px] shrink-0 snap-start md:w-[285px] md:min-w-[285px]">
    <article
      role="link"
      tabIndex={0}
      onClick={openProperty}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openProperty();
        }
      }}
      className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl bg-white text-left shadow-md outline-none transition-shadow duration-300 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-charcoal/30"
    >
      <PropertyImageCarousel
        item={item}
        className="aspect-[16/10]"
        imageClassName="group-hover:scale-[1.04]"
      >
        <button
          type="button"
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); handleWishlistToggle(item.property_id); }}
          className="absolute right-3 top-3 z-20 rounded-full p-1.5 text-white drop-shadow-md transition hover:scale-105"
          aria-label="Toggle wishlist"
        >
          <Heart className={`h-5 w-5 ${wishlist.includes(item.property_id) ? 'fill-red-500 text-red-500' : ''}`} />
        </button>
        <RatingCorner rating={rating} />
      </PropertyImageCarousel>

      <div className="flex flex-1 flex-col p-[14px]">
        <h3 className="line-clamp-1 font-sans text-[17px] font-semibold leading-tight text-charcoal">{item.title}</h3>
        <p className="mt-2.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-600">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-700" />
          <span className="truncate">{item.city || 'Maharashtra'}{item.state ? `, ${item.state}` : ''}</span>
        </p>
        <p className="mt-2.5 truncate text-[12px] text-slate-700 sm:text-[13px]">
          {cardFacts(item).map((fact, i) => (
            <React.Fragment key={fact}>
              {i > 0 && <span className="mx-1.5 text-slate-800">✦</span>}
              {fact}
            </React.Fragment>
          ))}
        </p>
        <div className="flex-1" />
        <div className="mt-3.5 border-t border-slate-100 pt-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              {item.has_units && <p className="mb-0.5 text-[11px] font-medium text-slate-500">Starting from</p>}
              <p className="text-[21px] font-semibold leading-none tracking-tight text-charcoal">₹{price.toLocaleString('en-IN')}</p>
              <p className="mt-2 text-[12px] font-medium text-slate-500">For Per {cardPriceUnit(item).charAt(0).toUpperCase() + cardPriceUnit(item).slice(1)} + Taxes</p>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-charcoal transition-transform duration-300 group-hover:translate-x-1" />
          </div>
        </div>
      </div>
    </article>
    {badgeLabel ? <SeriesRibbon label={badgeLabel} /> : <CardBadges type={item.property_type || item.type} />}
    {isBestRated && <BestRatedTag />}
    </div>
  );
};

const FooterExploreSection = ({ properties, listings, navigate }) => {
  const [activeCategory, setActiveCategory] = useState('all');
  const [showAllLinks, setShowAllLinks] = useState(false);
  const FOOTER_LINKS_PREVIEW = 10;
  const categories = [
    { id: 'all', label: 'All Spaces' },
    { id: 'residential', label: 'Residential' },
    { id: 'commercial', label: 'Commercial' },
    { id: 'event_venue', label: 'Event Venues' },
  ];

  const links = useMemo(() => {
    // Prefer the full live listing (so every city and type that exists shows up); fall back to the home samples.
    const sources = listings && listings.length
      ? listings.filter((item) => activeCategory === 'all' || item.category === activeCategory)
      : activeCategory === 'all'
        ? Object.entries(properties || {}).flatMap(([category, items]) => (items || []).map((item) => ({ ...item, category: item.category || category })))
        : (properties?.[activeCategory] || []).map((item) => ({ ...item, category: item.category || activeCategory }));

    const dynamicLinks = sources.reduce((result, property) => {
      const city = String(property.city || '').trim();
      const propertyType = String(property.property_type || property.type || '').trim();
      if (!city || !propertyType) return result;

      const key = `${property.category}-${propertyType}-${city}`.toLowerCase();
      const existing = result.find((item) => item.key === key);
      if (existing) { existing.count += 1; return result; }

      result.push({
        key,
        count: 1,
        label: `${formatPropertyTypeLabel(propertyType)} in ${city}`,
        filters: { category: property.category, property_type: propertyType, city },
      });
      return result;
    }, []).sort((a, b) => b.count - a.count);

    const staticLinks = {
      all: [
        ['Villas in Nashik', 'residential', 'Nashik'], ['Homestays in Nashik', 'residential', 'Nashik'], ['Apartments in Pune', 'residential', 'Pune'],
        ['Villas in Igatpuri', 'residential', 'Igatpuri'], ['Villas in Alibaug', 'residential', 'Alibaug'], ['Private houses in Lonavala', 'residential', 'Lonavala'],
        ['Event venues in Nashik', 'event_venue', 'Nashik'], ['Banquet halls in Nashik', 'event_venue', 'Nashik'], ['Wedding venues in Pune', 'event_venue', 'Pune'],
        ['Co-working spaces in Nashik', 'commercial', 'Nashik'], ['Private offices in Pune', 'commercial', 'Pune'], ['Meeting rooms in Nashik', 'commercial', 'Nashik'],
      ],
      residential: [
        ['Villas in Nashik', 'residential', 'Nashik'], ['Homestays in Nashik', 'residential', 'Nashik'], ['Villas in Igatpuri', 'residential', 'Igatpuri'],
        ['Villas in Alibaug', 'residential', 'Alibaug'], ['Private houses in Lonavala', 'residential', 'Lonavala'], ['Apartments in Pune', 'residential', 'Pune'],
      ],
      commercial: [
        ['Co-working spaces in Nashik', 'commercial', 'Nashik'], ['Private offices in Nashik', 'commercial', 'Nashik'], ['Meeting rooms in Nashik', 'commercial', 'Nashik'],
        ['Co-working spaces in Pune', 'commercial', 'Pune'], ['Private offices in Pune', 'commercial', 'Pune'], ['Conference rooms in Pune', 'commercial', 'Pune'],
      ],
      event_venue: [
        ['Event venues in Nashik', 'event_venue', 'Nashik'], ['Banquet halls in Nashik', 'event_venue', 'Nashik'], ['Wedding venues in Nashik', 'event_venue', 'Nashik'],
        ['Event venues in Pune', 'event_venue', 'Pune'], ['Banquet halls in Pune', 'event_venue', 'Pune'], ['Garden venues in Nashik', 'event_venue', 'Nashik'],
      ],
    };

    const fallbackLinks = (staticLinks[activeCategory] || []).map(([label, category, city]) => ({
      key: `static-${category}-${label}`.toLowerCase(),
      label,
      filters: { category, city },
    }));

    // Only fall back to the fixed links when no live listing is available at all, so a link never points to a
    // city or type that has nothing in it.
    if (dynamicLinks.length) return dynamicLinks.slice(0, 60);
    return fallbackLinks.slice(0, 12);
  }, [activeCategory, properties, listings]);

  if (!links.length) return null;
  const visibleLinks = showAllLinks ? links : links.slice(0, FOOTER_LINKS_PREVIEW);

  return (
    <section className="border-y border-slate-100 bg-white py-7 md:py-11">
      <div className="mx-auto w-full max-w-[1216px] px-4 md:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Browse locally</p>
            <h2 className="mt-1 font-serif-hero text-[21px] font-semibold text-[#1E1E1E] md:text-[27px]">Find the right space near you</h2>
          </div>
          <button type="button" onClick={() => navigate('/guest/browse')} className="w-fit text-sm font-semibold text-charcoal transition hover:text-terracotta">View all spaces <span aria-hidden="true">→</span></button>
        </div>

        <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:gap-x-5 md:gap-y-2 md:overflow-visible md:border-b md:border-slate-200 md:px-0 md:pb-3">
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={`relative shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-medium transition md:rounded-none md:px-0 md:py-0 md:pb-1 md:text-sm ${activeCategory === category.id ? 'bg-charcoal text-white md:bg-transparent md:text-charcoal' : 'bg-slate-100 text-slate-600 hover:text-charcoal md:bg-transparent md:text-slate-500'}`}
            >
              {category.label}
              {activeCategory === category.id ? <span className="absolute inset-x-0 -bottom-[13px] hidden h-[2px] bg-charcoal md:block" /> : null}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 sm:mt-5 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:gap-y-3 lg:grid-cols-4 xl:grid-cols-5">
          {visibleLinks.map((link, index) => (
            <button
              key={link.key}
              type="button"
              onClick={() => navigate(getSeoUrlForFilters(link.filters))}
              className={`w-fit rounded-full border border-slate-200 bg-white px-3.5 py-2 text-left text-[13px] font-medium text-slate-600 transition hover:text-charcoal sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:hover:underline `}
            >
              {link.label}
            </button>
          ))}
        </div>
        {links.length > FOOTER_LINKS_PREVIEW && (
          <button type="button" onClick={() => setShowAllLinks((open) => !open)} className="mt-5 rounded-full border border-slate-200 px-5 py-2 text-[13px] font-semibold text-charcoal transition hover:border-charcoal">
            {showAllLinks ? 'Show less' : `Show more (${links.length - FOOTER_LINKS_PREVIEW})`}
          </button>
        )}
      </div>
    </section>
  );
};

/** One row of the phone menu: icon, label and an optional trailing element. */
const DrawerRow = ({ icon: Icon, label, onClick, trailing = null, bare = false }) => (
  <button type="button" onClick={onClick} className={`flex w-full items-center gap-3 py-3.5 text-left text-[16px] font-medium text-charcoal ${bare ? '' : 'border-b border-gray-100'}`}>
    <Icon className="h-5 w-5 shrink-0" />
    <span className="flex-1">{label}</span>
    {trailing}
  </button>
);

const homeSchema = {
  "@context": "https://schema.org",
  "@graph": [
    organizationSchema,
    websiteSchema,
    {
      "@type": "WebPage",
      "@id": "https://x-space360.in/#webpage",
      url: "https://x-space360.in/",
      name: "Book Stays, Workspaces and Event Venues | X-Space360",
      description:
        "Discover and book villas, farmhouses, commercial workspaces and event venues across India.",
      isPartOf: {
        "@id": "https://x-space360.in/#website",
      },
      about: {
        "@id": "https://x-space360.in/#organization",
      },
      inLanguage: "en-IN",
    },
  ],
};

const DEFAULT_HERO_SLIDES = [
  {
    src: '/assets/hero/workamp-stay.avif',
    mobilePosition: 'center center',
    title: 'Workspaces for Every Workday',
    subtitle: 'Find practical spaces for meetings, teams and focused work.'
  },
  {
    src: '/assets/hero/vineyard-retreat.webp',
    mobilePosition: 'center center',
    title: 'Vineyard Stays near Nashik',
    subtitle: 'Comfortable villas for weekends, families and small groups.'
  },
  {
    src: '/assets/hero/lakeside-retreat.webp',
    mobilePosition: 'center center',
    title: 'Lakeside Stays for a Quiet Break',
    subtitle: 'Choose a stay with open views, fresh air and room to unwind.'
  },
  {
    src: '/assets/hero/group-stay.webp',
    mobilePosition: 'center center',
    title: 'Get Together, Stay Together',
    subtitle: 'Spacious homes for friends, families and celebrations.'
  },
  {
    src: '/assets/hero/heritage-homestay.webp',
    mobilePosition: 'center center',
    title: 'Homestays with a Personal Touch',
    subtitle: 'Comfortable homes for relaxed family stays and longer visits.'
  },
  {
    src: '/assets/hero/courtyard-villa.webp',
    mobilePosition: 'center center',
    title: 'Courtyard Villas with Old-World Charm',
    subtitle: 'Quiet courtyards, tall pillars and rooms that open to the garden.'
  },
  {
    src: '/assets/hero/garden-gate-bungalow.webp',
    mobilePosition: 'center center',
    title: 'Heritage Homes Behind Garden Gates',
    subtitle: 'Step through the arch into a calm, tree-lined bungalow.'
  },
  {
    src: '/assets/hero/game-room-villa.webp',
    mobilePosition: 'center center',
    title: 'Game Rooms for Every Get-Together',
    subtitle: 'Pool tables, music and a pool view for friends and families.'
  },
  {
    src: '/assets/hero/sunset-garden-villa.webp',
    mobilePosition: 'center center',
    title: 'Garden Sunsets near the Hills',
    subtitle: 'Stone paths, flower beds and golden evenings away from the city.'
  },
  {
    src: '/assets/hero/heritage-hall-stay.webp',
    mobilePosition: 'center center',
    title: 'Rustic Heritage Stays with Hill Views',
    subtitle: 'Brick walls, wooden beams and a long verandah to sit back on.'
  }
];

// Translation Dictionary
const TRANSLATIONS = {
  en: {
    discover: 'Discover',
    howItWorks: 'How it works',
    signIn: 'Sign In',
    getStarted: 'Get Started',
    signOut: 'Sign Out',
    whereToNext: 'Where to next?',
    searchDestinations: 'Search destinations',
    selectDates: 'Select Dates',
    addDates: 'Add dates',
    checkIn: 'Check In',
    checkOut: 'Check Out',
    confirmDates: 'Confirm Dates',
    whosComing: "Who's coming?",
    guests: 'guests',
    search: 'Search',
    adults: 'Adults',
    children: 'Children',
    infants: 'Infants',
    ages18: 'Ages 18+',
    ages617: 'Ages 6-17',
    under5: 'Under 5',
    clear: 'Clear',
    applySearch: 'Apply & Search',
    featuredCollections: 'Featured Collections',
    featuredSub: 'Hand-picked properties that redefine luxury and comfort.',
    viewAll: 'View All Properties',
    residential: 'Residential Collection',
    residentialSub: 'Luxury homes, apartments, and private stays.',
    commercial: 'Commercial Spaces',
    commercialSub: 'Premium offices, co-working spaces, and retail.',
    eventVenue: 'Events & Functions',
    eventVenueSub: 'Banquet halls, garden lawns, and celebration venues.',
    comingSoon: 'New {category} coming soon!',
    topRated: 'Top Rated',
    night: 'night',
    day: 'day',
    hour: 'hr',
    week: 'week',
    month: 'month',
    readyToHost: 'Ready to <span class="text-terracotta underline decoration-sage decoration-4 underline-offset-8">Host</span> with Us?',
    ctaParagraph: "Join India's most exclusive short-term rental network and turn your premium space into a high-yielding asset.",
    listProperty: 'List Your Property',
    learnFees: 'Learn about our fees →',
    guestStories: 'Guest Stories',
    lovedByGuests: 'Loved by Guests & Hosts',
    testimonialsSub: 'Hear from our community members about their experience with X-Space360.',
    ourJournal: 'Our Journal',
    latestBlog: 'Latest from the Blog',
    blogSub: 'Insights and tips on property hosting, travel destinations, and short-term rental trends.',
    readArticle: 'Read Article →',
    footerSub: 'Redefining short-term rentals in India through curation, technology, and superior service.',
    forGuests: 'For Guests',
    browseCollections: 'Browse Collections',
    safetyProtocols: 'Safety Protocols',
    guestSupport: 'Guest Support',
    forHosts: 'For Hosts',
    listSpace: 'List Your Space',
    hostingStandards: 'Hosting Standards',
    payoutSystem: 'Payout System',
    contact: 'Contact',
    mumbaiHQ: 'Nashik, Maharashtra',
    privacy: 'Privacy',
    terms: 'Terms',
    cookies: 'Cookies',
    precision: '© 2026 X-Space360. Owned & Operated by Golden Rich Financial Solutions & Real Estate Solutions Pvt Ltd.',
    modalJourney: 'Host Onboarding Flow',
    modalTitle: 'How Hosting Works',
    modalDesc: 'A simple step-by-step flow for onboarding your property on X-Space360, from account setup to going live.',
    activeStage: 'Step {stage} of 5',
    rmInspection: 'RM Inspection Scheduled',
    auditProgress: 'Audit In-Progress',
    planTrial: 'Trial Enabled',
    selectedPlan: 'Selected',
    netPayout: 'Net Payout:',
    settled: 'Settled',
    onboardingGuidelines: 'Verification Standards',
    guidelineText: 'Every property goes through document checks, listing review, and location verification before it is published on the platform.',
    guidelineBullet1: 'Keep KYC documents, property photos, and address details ready before you begin.',
    guidelineBullet2: 'Any address, ownership, or map mismatch may delay approval until corrected.',
    securePayments: 'Bookings & Payouts',
    paymentsText: 'Once your property is live, bookings and host settlements follow a clear and secure workflow:',
    paymentsBullet1: 'Confirmed bookings are recorded instantly with calendar blocking.',
    paymentsBullet2: 'Guests pay through the platform using secure online payment methods.',
    paymentsBullet3: 'Payouts are released to the verified host account as per platform settlement timelines.',
    startHostingNow: 'Start Hosting Now',
    goHostDashboard: 'Go to Host Dashboard',
    step: 'Step',
    hostAccountSetup: 'Host Account Setup',
    awaitingVerification: 'Awaiting Verification',
    aadhaarId: 'Government Aadhaar ID',
    uploaded: 'Uploaded',
    smsAuth: 'SMS Mobile Auth',
    verified: 'Verified',
    activePlans: 'Active Plans',
    trialEnabled: 'Trial Enabled',
    standardPlan: 'Standard Host Plan',
    threeMosFree: '/ 3 Mos Free',
    selected: 'Selected',
    dynamicListingBuilder: 'Dynamic Listing Builder',
    rmInspectionScheduled: 'RM Inspection Scheduled',
    rmInspectorName: 'RM: Sameer K. (Bandra Zone)',
    coordSync: 'Coord Sync: 19.076N, 72.877E',
    auditInProgress: 'Audit In-Progress',
    payoutSummary: 'Payout Summary',
    bookingId: 'Booking ID: #7890',
    gstRemittance: 'GST Remittance:',
    registrationShort: 'Account',
    registrationHeading: 'Create Your Host Account',
    registrationSubtitle: 'Start with basic details',
    registrationParagraph: 'Register as a host with your name, mobile number, email address, and business basics so the onboarding process can begin smoothly.',
    registrationBullet1: 'Sign up using your active mobile number and email address.',
    registrationBullet2: 'Choose host mode and complete your account profile.',
    registrationBullet3: 'You can continue onboarding from your dashboard anytime.',
    subscriptionShort: 'KYC & Docs',
    subscriptionHeading: 'Complete KYC & Verification',
    subscriptionSubtitle: 'Submit the required documents',
    subscriptionParagraph: 'Select a subscription plan that fits your business model. Each plan starts with an extensive 3-Month Free Trial. Host registration fee is ₹500 (fully refundable during trial evaluation).',
    subscriptionBullet1: 'Standard Plan: Perfect for single property hosts (basic statistics and ticketer support).',
    subscriptionBullet2: 'Growth Plan: Best for multiple properties (adds priorities and WhatsApp notifications).',
    subscriptionBullet3: 'Elite Plan: Dedicated Relationship Manager (RM), featured ranking, and custom contracts.',
    listingShort: 'Listing Builder',
    listingHeading: 'Dynamic Property Creator',
    listingSubtitle: 'Showcase every rich highlight of your space',
    listingParagraph: 'Input comprehensive amenities, check-in instructions, custom rules, daily or hourly renting cycles, and upload high-resolution images of your listing.',
    listingBullet1: 'Raw Image Uploads with instant drag-and-drop thumbnail previews.',
    listingBullet2: 'Dynamic Daily / Hourly pricing configurations based on regional demand.',
    listingBullet3: 'Precise Leaflet map geo-location parameter pinning.',
    auditShort: 'Audit Visit',
    auditHeading: 'On-Site Verification Audit',
    auditSubtitle: 'Mandatory geographical and quality mapping',
    auditParagraph: 'To maintain absolute physical validation and trust in the STR market, a Relationship Manager (RM) physically visits the site to audit exact coordinates and quality checks.',
    auditBullet1: 'Real-time GPS coordinate logging and leaf mapping to prevent ghost listings.',
    auditBullet2: 'Official physical standards audit checklist validation.',
    auditBullet3: 'Secure green trust badge activation on successful audit.',
    earningsShort: 'Live Earnings',
    earningsHeading: 'Live Operations & Secured Payouts',
    earningsSubtitle: 'Accept guest stays and withdraw seamlessly',
    earningsParagraph: 'Your property enters our verified discover index instantly. Take advantage of dynamic checkouts with Razorpay secure signature double locks.',
    earningsBullet1: 'Secure UPI / Card checkouts with instant calendar blocking.',
    earningsBullet2: '10-minute calendar lock protects against concurrent bookings.',
    earningsBullet3: 'Automated bank payouts with professional tax-compliant invoice logs.',
    modalJourney: 'Host Onboarding Flow',
    modalTitle: 'How Hosting Works',
    modalDesc: 'A simple step-by-step flow for onboarding your property on X-Space360, from account setup to going live.',
    activeStage: 'Step {stage} of 5',
    onboardingGuidelines: 'Verification Standards',
    guidelineText: 'Every property goes through document checks, listing review, and location verification before it is published on the platform.',
    guidelineBullet1: 'Keep KYC documents, property photos, and address details ready before you begin.',
    guidelineBullet2: 'Any address, ownership, or map mismatch may delay approval until corrected.',
    securePayments: 'Bookings & Payouts',
    paymentsText: 'Once your property is live, bookings and host settlements follow a clear and secure workflow:',
    paymentsBullet1: 'Confirmed bookings are recorded instantly with calendar blocking.',
    paymentsBullet2: 'Guests pay through the platform using secure online payment methods.',
    paymentsBullet3: 'Payouts are released to the verified host account as per platform settlement timelines.',
    registrationShort: 'Account',
    registrationHeading: 'Create Your Host Account',
    registrationSubtitle: 'Start with basic details',
    registrationParagraph: 'Register as a host with your name, mobile number, email address, and business basics so the onboarding process can begin smoothly.',
    registrationBullet1: 'Sign up using your active mobile number and email address.',
    registrationBullet2: 'Choose host mode and complete your account profile.',
    registrationBullet3: 'You can continue onboarding from your dashboard anytime.',
    subscriptionShort: 'KYC & Docs',
    subscriptionHeading: 'Complete KYC & Verification',
    subscriptionSubtitle: 'Submit the required documents',
    subscriptionParagraph: 'Upload your KYC and business documents for review so your host profile can be verified before listing goes live.',
    subscriptionBullet1: 'Add Aadhaar, PAN, address proof, and host account details.',
    subscriptionBullet2: 'Upload clear and matching documents to avoid delays.',
    subscriptionBullet3: 'The verification team reviews submitted details before approval.',
    listingShort: 'Add Property',
    listingHeading: 'Build Your Property Listing',
    listingSubtitle: 'Show your space clearly',
    listingParagraph: 'Add category, location, pricing, amenities, house rules, and high-quality images so guests get a complete view of the property.',
    listingBullet1: 'Select the right property type and destination.',
    listingBullet2: 'Add pricing, capacity, amenities, and check-in details.',
    listingBullet3: 'Upload strong cover images and complete gallery photos.',
    auditShort: 'Review',
    auditHeading: 'Internal Review & Quality Check',
    auditSubtitle: 'Approval before publishing',
    auditParagraph: 'Our team reviews your property details, documents, and map accuracy to ensure the listing meets platform quality and trust standards.',
    auditBullet1: 'Listing content and media are checked for clarity and accuracy.',
    auditBullet2: 'Map location, ownership details, and category fit are reviewed.',
    auditBullet3: 'Any corrections needed are shared before the property is approved.',
    earningsShort: 'Go Live',
    earningsHeading: 'Go Live & Start Receiving Bookings',
    earningsSubtitle: 'Your listing is now guest-ready',
    earningsParagraph: 'Once approved, your property becomes visible on the platform and you can start receiving bookings, calendar blocks, and host payouts.',
    earningsBullet1: 'Approved listings are published on the discover flow.',
    earningsBullet2: 'Bookings automatically update availability and guest details.',
    earningsBullet3: 'Host payouts are processed to the verified bank account.',
    activePlans: 'Verification Status',
    trialEnabled: 'In Review',
    standardPlan: 'Host Documents',
    threeMosFree: '/ profile check',
    selected: 'Submitted',
    dynamicListingBuilder: 'Property Details',
    rmInspectionScheduled: 'Review Queue',
    rmInspectorName: 'Quality & content review',
    coordSync: 'Location and listing details check',
    auditInProgress: 'Under Review',
    payoutSummary: 'Live Host Status',
    bookingId: 'Listing Visibility',
    gstRemittance: 'Bookings & calendar',
    netPayout: 'Payout setup',
    heroSubTag: 'Short-Term Rentals · India',
    heroTitle: 'Elevated <br /> <span class="text-terracotta italic font-serif">Living</span> & <span class="text-sage font-serif italic">Working</span> Spaces.',
    heroSubtitle: 'Curated residential, commercial, and event venues designed for those who value aesthetics and seamless experiences.',
    heroRating: '4.9/5 Average',
    heroTrusted: 'Trusted by 10k+ guests across Maharashtra & Bangalore.',
    catResidential: 'Residential',
    catCommercial: 'Commercial',
    catEvent: 'Event Venue',
  },
  hi: {
    discover: 'खोजें',
    howItWorks: 'यह कैसे काम करता है',
    signIn: 'लॉगिन करें',
    getStarted: 'शुरू करें',
    signOut: 'साइन आउट',
    whereToNext: 'आगे कहाँ जाना है?',
    searchDestinations: 'गंतव्य खोजें',
    selectDates: 'तारीख चुनें',
    addDates: 'तारीख जोड़ें',
    checkIn: 'चेक इन',
    checkOut: 'चेक आउट',
    confirmDates: 'तारीख की पुष्टि करें',
    whosComing: 'कौन आ रहा है?',
    guests: 'मेहमान',
    search: 'खोजें',
    adults: 'वयस्क',
    children: 'बच्चे',
    infants: 'शिशु',
    ages18: 'उम्र १८+',
    ages617: 'उम्र ६-१७',
    under5: '५ साल से कम',
    clear: 'साफ करें',
    applySearch: 'लागू करें और खोजें',
    featuredCollections: 'चुनिंदा कलेक्शन्स',
    featuredSub: 'लक्जरी और आराम को फिर से परिभाषित करने वाली चुनिंदा संपत्तियां।',
    viewAll: 'सभी संपत्तियां देखें',
    residential: 'आवासीय कलेक्शन',
    residentialSub: 'लक्जरी घर, अपार्टमेंट और निजी आवास।',
    commercial: 'व्यावसायिक स्थान',
    commercialSub: 'प्रीमियम ऑफिस, को-वर्किंग और रिटेल स्थान।',
    eventVenue: 'आयोजन और कार्यक्रम',
    eventVenueSub: 'बैंक्वेट हॉल, रूफटॉप और उत्सव स्थल।',
    comingSoon: 'नया {category} जल्द ही आ रहा है!',
    topRated: 'टॉप रेटेड',
    night: 'रात',
    day: 'दिन',
    hour: 'घंटा',
    week: 'सप्ताह',
    month: 'महीना',
    readyToHost: 'हमारे साथ <span class="text-terracotta underline decoration-sage decoration-4 underline-offset-8">होस्ट</span> करने के लिए तैयार हैं?',
    ctaParagraph: 'भारत के सबसे विशिष्ट शॉर्ट-टर्म रेंटल नेटवर्क में शामिल हों और अपने प्रीमियम स्थान को उच्च-उपज वाली संपत्ति में बदलें।',
    listProperty: 'अपनी संपत्ति सूचीबद्ध करें',
    learnFees: 'हमारी फीस के बारे में जानें →',
    guestStories: 'मेहमानों की कहानियाँ',
    lovedByGuests: 'मेहमानों और मेजबानों का पसंदीदा',
    testimonialsSub: 'गोल्डन रिच स्टे के साथ अनुभव के बारे में हमारे समुदाय के सदस्यों से सुनें।',
    ourJournal: 'हमारा जर्नल',
    latestBlog: 'ब्लॉग से नवीनतम',
    blogSub: 'संपत्ति की मेजबानी, यात्रा स्थलों और शॉर्ट-टर्म रेंटल ट्रेंड पर अंतर्दृष्टि और सुझाव।',
    readArticle: 'लेख पढ़ें →',
    footerSub: 'क्यूरेशन, तकनीक और बेहतर सेवा के माध्यम से भारत में शॉर्ट-टर्म रेंटल को फिर से परिभाषित करना।',
    forGuests: 'मेहमानों के लिए',
    browseCollections: 'कलेक्शन ब्राउज़ करें',
    safetyProtocols: 'सुरक्षा नियम',
    guestSupport: 'ग्राहक सेवा',
    forHosts: 'मेजबानों के लिए',
    listSpace: 'अपना स्थान सूचीबद्ध करें',
    hostingStandards: 'मेजबानी के मानक',
    payoutSystem: 'पेआउट प्रणाली',
    contact: 'संपर्क',
    mumbaiHQ: 'नाशिक, महाराष्ट्र',
    privacy: 'गोपनीयता',
    terms: 'नियम और शर्तें',
    cookies: 'कुकीज़',
    precision: '© 2026 X-Space360. Owned & Operated by Golden Rich Financial Solutions & Real Estate Solutions Pvt Ltd.',
    modalJourney: 'इंटरएक्टिव होस्ट ऑनबोर्डिंग यात्रा',
    modalTitle: 'यह कैसे काम करता है: चरण-दर-चरण',
    modalDesc: 'गोल्डन रिच स्टे एक पूर्णतः एकीकृत, प्रीमियम, भौतिक रूप से सत्यापित शॉर्ट-टर्म रेंटल प्रणाली प्रदान करता है। हमारे इंटरएक्टिव होस्ट पाइपलाइन का पता लगाने के लिए नीचे दिए गए चरणों पर क्लिक करें।',
    activeStage: 'सक्रिय चरण {stage} का ५',
    rmInspection: 'आरएम निरीक्षण निर्धारित',
    auditProgress: 'ऑडिट प्रगति पर',
    planTrial: 'ट्रायल सक्रिय',
    selectedPlan: 'चयनित',
    netPayout: 'शुद्ध भुगतान:',
    settled: 'भुगतान संपन्न',
    onboardingGuidelines: 'इंटरएक्टिव सत्यापन दिशानिर्देश',
    guidelineText: 'प्रीमियम रेंटल के लिए अधिकतम विश्वास सुनिश्चित करने के लिए, प्रत्येक सूचीबद्ध स्थान समन्वय पार्सिंग और लीफलेट जियोफेंसिंग सत्यापन से गुजरता है। जब कोई मेजबान संपत्ति जमा करता है, तो सत्यापन सेवा एक फील्ड निरीक्षक नियुक्त करती है।',
    guidelineBullet1: 'मैनुअल जीपीएस सत्यापन लिस्टिंग को क्लोन धोखाधड़ी से बचाता है।',
    guidelineBullet2: 'एलीट बैज डिस्कवर पेज विजिबिलिटी में २.५ गुना बढ़ोतरी करता है।',
    securePayments: 'सुरक्षित भुगतान और गारंटी',
    paymentsText: 'हम स्वचालित चेकआउट लॉक का उपयोग करके मेजबान भुगतानों को सुरक्षित करते हैं। जब मेहमान भुगतान शुरू करता है:',
    paymentsBullet1: '१०-मिनट का लॉक कैलेंडर डबल बुकिंग से बचाता है।',
    paymentsBullet2: 'डायनेमिक सिग्नेचर की सत्यापन सुरक्षित ट्रांसफर प्रोटोकॉल की गारंटी देता है।',
    paymentsBullet3: 'सीधा बैंक निपटान आपके खाते में निर्बाध रूप से धनराशि स्थानांतरित करता है।',
    startHostingNow: 'अभी होस्टिंग शुरू करें',
    goHostDashboard: 'मेजबान डैशबोर्ड पर जाएं',
    step: 'चरण',
    hostAccountSetup: 'मेजबान खाता सेटअप',
    awaitingVerification: 'सत्यापन की प्रतीक्षा में',
    aadhaarId: 'सरकारी आधार आईडी',
    uploaded: 'अपलोड किया गया',
    smsAuth: 'एसएमएस मोबाइल प्रमाणीकरण',
    verified: 'सत्यापित',
    activePlans: 'सक्रिय योजनाएं',
    trialEnabled: 'ट्रायल सक्रिय',
    standardPlan: 'मानक मेजबान योजना',
    threeMosFree: '/ ३ महीने मुफ्त',
    selected: 'चयनित',
    dynamicListingBuilder: 'गतिशील लिस्टिंग निर्माता',
    rmInspectionScheduled: 'आरएम निरीक्षण निर्धारित',
    rmInspectorName: 'आरएम: समीर के. (बांद्रा जोन)',
    coordSync: 'समन्वय सिंक: 19.076N, 72.877E',
    auditInProgress: 'ऑडिट प्रगति पर',
    payoutSummary: 'भुगतान सारांश',
    bookingId: 'बुकिंग आईडी: #7890',
    gstRemittance: 'जीएसटी प्रेषण:',
    registrationShort: 'पंजीकरण',
    registrationHeading: 'मेजबान पंजीकरण और पहचान सत्यापन',
    registrationSubtitle: 'पूर्ण सुरक्षा और विश्वास स्थापित करें',
    registrationParagraph: 'अतिथि सुरक्षा बनाए रखने के लिए प्रत्येक मेजबान प्रोफाइल को सुरक्षित क्रेडेंशियल्स के माध्यम से सत्यापित किया जाता है। सत्यापन प्रक्रिया पूरी तरह से स्वचालित है और इसमें 5 मिनट से कम समय लगता है।',
    registrationBullet1: 'सरकारी केवाईसी और आधार आईडी सत्यापन सहायता।',
    registrationBullet2: 'वास्तविक समय में एसएमएस और व्हाट्सएप ऑनबोर्डिंग पुष्टिकरण।',
    registrationBullet3: 'एक क्लिक में अतिथि और मेजबान मोड के बीच निर्बाध खाता स्विचिंग।',
    subscriptionShort: 'सदस्यता',
    subscriptionHeading: 'लचीली सदस्यता श्रेणियां',
    subscriptionSubtitle: 'आपके किराये के पोर्टफोलियो के साथ स्केल करने के लिए डिज़ाइन किया गया',
    subscriptionParagraph: 'एक सदस्यता योजना चुनें जो आपके व्यावसायिक मॉडल के अनुकूल हो। प्रत्येक योजना एक विस्तृत 3-महीने के मुफ्त परीक्षण के साथ शुरू होती है। मेजबान पंजीकरण शुल्क ₹500 है (मूल्यांकन के दौरान पूरी तरह से वापसी योग्य)।',
    subscriptionBullet1: 'मानक योजना: एकल संपत्ति मेजबानों के लिए बिल्कुल सही (बुनियादी सांख्यिकी और टिकट सहायता)।',
    subscriptionBullet2: 'विकास योजना: कई संपत्तियों के लिए सर्वश्रेष्ठ (प्राथमिकताएं और व्हाट्सएप सूचनाएं जोड़ता है)।',
    subscriptionBullet3: 'एलीट योजना: समर्पित संबंध प्रबंधक (आरएम), चुनिंदा रैंकिंग और कस्टम अनुबंध।',
    listingShort: 'लिस्टिंग बिल्डर',
    listingHeading: 'गतिशील संपत्ति निर्माता',
    listingSubtitle: 'अपने स्थान की हर समृद्ध विशेषता को प्रदर्शित करें',
    listingParagraph: 'व्यापक सुविधाएं, चेक-इन निर्देश, कस्टम नियम, दैनिक या प्रति घंटा किराये के चक्र दर्ज करें और अपनी लिस्टिंग की उच्च-रिज़ॉल्यूशन छवियां अपलोड करें।',
    listingBullet1: 'त्वरित ड्रैग-एंड-ड्रॉप थंबनेल पूर्वावलोकन के साथ कच्ची छवियां अपलोड।',
    listingBullet2: 'क्षेत्रीय मांग के आधार पर गतिशील दैनिक / प्रति घंटा मूल्य निर्धारण कॉन्फ़िगरेशन।',
    listingBullet3: 'सटीक लीफलेट मानचित्र भू-स्थान पिनिंग।',
    auditShort: 'ऑडिट विजिट',
    auditHeading: 'ऑन-साइट सत्यापन ऑडिट',
    auditSubtitle: 'अनिवार्य भौगोलिक और गुणवत्ता मानचित्रण',
    auditParagraph: 'शॉर्ट-टर्म रेंटल बाजार में पूर्ण भौतिक सत्यापन और विश्वास बनाए रखने के लिए, एक संबंध प्रबंधक (आरएम) सटीक निर्देशांक और गुणवत्ता जांच के लिए साइट का दौरा करता है।',
    auditBullet1: 'घोस्ट लिस्टिंग को रोकने के लिए वास्तविक समय जीपीएस निर्देशांक लॉगिंग और मैपिंग।',
    auditBullet2: 'आधिकारिक भौतिक मानक ऑडिट चेकलिस्ट सत्यापन।',
    auditBullet3: 'सफल ऑडिट पर सुरक्षित ग्रीन ट्रस्ट बैज सक्रियण।',
    earningsShort: 'लाइव कमाई',
    earningsHeading: 'लाइव संचालन और सुरक्षित भुगतान',
    earningsSubtitle: 'अतिथि आवास स्वीकार करें और निर्बाध रूप से वापस लें',
    earningsParagraph: 'आपकी संपत्ति तुरंत हमारे सत्यापित खोज इंडेक्स में प्रवेश करती है। रेज़रपे सुरक्षित हस्ताक्षर डबल लॉक के साथ गतिशील चेकआउट का लाभ उठाएं।',
    earningsBullet1: 'त्वरित कैलेंडर ब्लॉकिंग के साथ सुरक्षित यूपीआई / कार्ड चेकआउट।',
    earningsBullet2: '10 मिनट का कैलेंडर लॉक समवर्ती बुकिंग से बचाता है।',
    earningsBullet3: 'पेशेवर टैक्स-अनुपालन चालान लॉग के साथ स्वचालित बैंक भुगतान।',
    heroSubTag: 'शॉर्ट-टर्म रेंटल · भारत',
    heroTitle: 'उन्नत <br /> <span class="text-terracotta italic font-serif">रहने</span> और <span class="text-sage font-serif italic">काम करने</span> के स्थान।',
    heroSubtitle: 'सौंदर्यशास्त्र और निर्बाध अनुभवों को महत्व देने वालों के लिए डिज़ाइन किए गए आवासीय, व्यावसायिक और आयोजन स्थल।',
    heroRating: '4.9/5 औसत',
    heroTrusted: 'महाराष्ट्र और बैंगलोर में 10k+ मेहमानों द्वारा विश्वसनीय।',
    catResidential: 'आवासीय',
    catCommercial: 'व्यावसायिक',
    catEvent: 'आयोजन स्थल',
  },
  mr: {
    discover: 'शोधा',
    howItWorks: 'हे कसे कार्य करते',
    signIn: 'लॉगिन करा',
    getStarted: 'सुरू करा',
    signOut: 'साइन आउट',
    whereToNext: 'पुढे कुठे जायचे?',
    searchDestinations: 'ठिकाण शोधा',
    selectDates: 'तारीख निवडा',
    addDates: 'तारीख जोडा',
    checkIn: 'चेक इन',
    checkOut: 'चेक आउट',
    confirmDates: 'तारीख निश्चित करा',
    whosComing: 'कोण येत आहे?',
    guests: 'पाहुणे',
    search: 'शोधा',
    adults: 'प्रौढ',
    children: 'मुले',
    infants: 'लहान मुले',
    ages18: 'वय १८+',
    ages617: 'वय ६-१७',
    under5: '५ वर्षांखालील',
    clear: 'क्लियर करा',
    applySearch: 'लागू करा आणि शोधा',
    featuredCollections: 'वैशिष्ट्यीकृत कलेक्शन',
    featuredSub: 'लक्झरी आणि सोयीची व्याख्या बदलणाऱ्या निवडक प्रॉपर्टीज.',
    viewAll: 'सर्व प्रॉपर्टीज पहा',
    residential: 'निवासी कलेक्शन',
    residentialSub: 'लक्झरी घरे, अपार्टमेंट्स आणि खाजगी जागा.',
    commercial: 'व्यावसायिक जागा',
    commercialSub: 'प्रीमियम ऑफिस, को-वर्किंग आणि रिटेल जागा.',
    eventVenue: 'इव्हेंट्स आणि फंक्शन्स',
    eventVenueSub: 'बँक्वेट हॉल, रूफटॉप आणि सेलिब्रेशनच्या जागा.',
    comingSoon: 'नवीन {category} लवकरच येत आहे!',
    topRated: 'Top Rated',
    night: 'रात्र',
    day: 'दिवस',
    hour: 'तास',
    week: 'आठवडा',
    month: 'महिना',
    readyToHost: 'आमच्यासोबत <span class="text-terracotta underline decoration-sage decoration-4 underline-offset-8">होस्ट</span> बनण्यास तयार आहात का?',
    ctaParagraph: 'भारतातील सर्वात अनन्य शॉर्ट-टर्म रेंटल नेटवर्कमध्ये सामील व्हा आणि तुमच्या प्रीमियम जागेला अधिक उत्पन्न मिळवून देणाऱ्या मालमत्तेत बदला.',
    listProperty: 'तुमची प्रॉपर्टी लिस्ट करा',
    learnFees: 'आमच्या शुल्काबद्दल जाणून घ्या →',
    guestStories: 'पाहुण्यांचे अनुभव',
    lovedByGuests: 'पाहुणे आणि होस्ट दोघांचे आवडते',
    testimonialsSub: 'आमच्या कम्युनिटी सदस्यांकडून त्यांच्या X-Space360 सोबतच्या अनुभवांबद्दल जाणून घ्या.',
    ourJournal: 'आमचे जर्नल',
    latestBlog: 'ब्लॉगवरील नवीनतम लेख',
    blogSub: 'प्रॉपर्टी होस्टिंग, प्रवासाची ठिकाणे आणि शॉर्ट-टर्म रेंटल ट्रेंड्सबद्दल माहिती आणि टिप्स.',
    readArticle: 'लेख वाचा →',
    footerSub: 'क्यूरेशन, तंत्रज्ञान आणि उत्कृष्ट सेवेद्वारे भारतातील शॉर्ट-टर्म रेंटल्सची नव्याने व्याख्या करत आहोत.',
    forGuests: 'पाहुण्यांसाठी',
    browseCollections: 'कलेक्शन्स ब्राउझ करा',
    safetyProtocols: 'सुरक्षा नियम',
    guestSupport: 'ग्राहक सेवा',
    forHosts: 'होस्टसाठी',
    listSpace: 'तुमची जागा लिस्ट करा',
    hostingStandards: 'होस्टिंगचे निकष',
    payoutSystem: 'पेऑउट प्रणाली',
    contact: 'संपर्क',
    mumbaiHQ: 'नाशिक, महाराष्ट्र',
    privacy: 'गोपनीयता',
    terms: 'अटी आणि शर्ती',
    cookies: 'कुकीज',
    precision: '© 2026 X-Space360. Owned & Operated by Golden Rich Financial Solutions & Real Estate Solutions Pvt Ltd.',
    modalJourney: 'इंटरएक्टिव्ह होस्ट ऑनबोर्डिंग प्रवास',
    modalTitle: 'हे कसे कार्य करते: पायरी-दर-पायरी',
    modalDesc: 'X-Space360 एक पूर्णतः एकात्मिक, premium, प्रत्यक्ष सत्यापित शॉर्ट-टर्म रेंटिंग प्रणाली प्रदान करते. आमच्या परस्परसंवादी होस्ट पाइपलाइनचा शोध घेण्यासाठी खालील पायऱ्यांवर क्लिक करा.',
    activeStage: 'सक्रिय टप्पा {stage} पैकी ५',
    rmInspection: 'आरएम तपासणी नियोजित',
    auditProgress: 'तपासणी सुरू आहे',
    planTrial: 'चाचणी सुरू',
    selectedPlan: 'निवडलेले',
    netPayout: 'निव्वळ पेआउट:',
    settled: 'पेमेंट जमा झाले',
    onboardingGuidelines: 'परस्परसंवादी पडताळणी मार्गदर्शक तत्त्वे',
    guidelineText: 'प्रीमियम भाड्यासाठी जास्तीत जास्त विश्वास सुनिश्चित करण्यासाठी, प्रत्येक सूचीबद्ध जागा समन्वय पार्सिंग आणि लीफलेट जिओफेन्सिंग पडताळणीमधून जाते. जेव्हा एखादा होस्ट मालमत्ता सबमिट करतो, तेव्हा पडताळणी सेवा फील्ड निरीक्षक नियुक्त करते.',
    guidelineBullet1: 'मॅन्युअल जीपीएस पडताळणी क्लोन फसवणुकीपासून लिस्टिंगचे संरक्षण करते.',
    guidelineBullet2: 'एलीट बॅज शोध पृष्ठावरील दृश्यमानतेमध्ये २.५ पट वाढ करतो.',
    securePayments: 'सुरक्षित पेमेंट आणि हमी',
    paymentsText: 'आम्ही स्वयंचलित चेकआउट लॉक वापरून होस्ट पेमेंट सुरक्षित करतो. जेव्हा अतिथी पेमेंट सुरू करतो:',
    paymentsBullet1: '१०-मिनिटांचा लॉक कॅलेंडर डबल बुकिंगपासून संरक्षण करतो.',
    paymentsBullet2: 'डायनेमिक स्वाक्षरी की पडताळणी सुरक्षित हस्तांतरण प्रोटोकॉल की हमी देते.',
    paymentsBullet3: 'थेट बँक सेटलमेंट आपल्या खात्यात अखंडपणे निधी हस्तांतरित करते.',
    startHostingNow: 'आता होस्टिंग सुरू करा',
    goHostDashboard: 'होस्ट डॅशबोर्डवर जा',
    step: 'पायरी',
    hostAccountSetup: 'होस्ट खाते सेटअप',
    awaitingVerification: 'पडताळणीची प्रतीक्षा',
    aadhaarId: 'सरकारी आधार आयडी',
    uploaded: 'अपलोड केले',
    smsAuth: 'एसएमएस मोबाईल प्रमाणीकरण',
    verified: 'सत्यापित',
    activePlans: 'सक्रिय योजना',
    trialEnabled: 'चाचणी सुरू',
    standardPlan: 'स्टँडर्ड होस्ट प्लॅन',
    threeMosFree: '/ ३ महिने मोफत',
    selected: 'निवडलेले',
    dynamicListingBuilder: 'डायनॅमिक लिस्टिंग बिल्डर',
    rmInspectionScheduled: 'आरएम तपासणी नियोजित',
    rmInspectorName: 'RM: समीर के. (वांद्रे झोन)',
    coordSync: 'समन्वय सिंक: 19.076N, 72.877E',
    auditInProgress: 'तपासणी सुरू आहे',
    payoutSummary: 'पेआउट सारांश',
    bookingId: 'बुकिंग आयडी: #७८९०',
    gstRemittance: 'जीएसटी भरणा:',
    registrationShort: 'नोंदणी',
    registrationHeading: 'होस्ट नोंदणी आणि आयडी पडताळणी',
    registrationSubtitle: 'पूर्ण सुरक्षा आणि विश्वास स्थापित करा',
    registrationParagraph: 'अतिथी सुरक्षितता राखण्यासाठी प्रत्येक होस्ट प्रोफाइल सुरक्षित क्रेडेंशियल्सद्वारे सत्यापित केले जाते. पडताळणी प्रक्रिया पूर्णपणे स्वयंचलित आहे आणि याला ५ मिनिटांपेक्षा कमी वेळ लागतो.',
    registrationBullet1: 'सरकारी केवायसी आणि आधार आयडी पडताळणी सपोर्ट.',
    registrationBullet2: 'रिअल-टाइम एसएमएस आणि व्हॉट्सॲप ऑनबोर्डिंग पुष्टीकरण.',
    registrationBullet3: 'एका क्लिकवर गेस्ट आणि होस्ट मोडमध्ये अखंड खाते स्विचिंग.',
    subscriptionShort: 'सदस्यत्व',
    subscriptionHeading: 'लवचिक सदस्यत्व स्तर',
    subscriptionSubtitle: 'तुमच्या रेंटिंग पोर्टफोलिओनुसार वाढवण्यासाठी डिझाइन केलेले',
    subscriptionParagraph: 'तुमच्या बिझनेस मॉडेलला अनुकूल असलेली सदस्यत्व योजना निवडा. प्रत्येक योजना ३ महिन्यांच्या मोफत चाचणीने सुरू होते. होस्ट नोंदणी फी ₹५०० आहे (चाचणी मूल्यांकनादरम्यान पूर्णपणे परतावायोग्य).',
    subscriptionBullet1: 'स्टँडर्ड प्लॅन: एकाच प्रॉपर्टीच्या होस्टसाठी योग्य (बेसिक आकडेवारी आणि तिकीट सपोर्ट).',
    subscriptionBullet2: 'ग्रोथ प्लॅन: एकाधिक प्रॉपर्टीसाठी सर्वोत्तम (प्राधान्य आणि व्हॉट्सॲप सूचना जोडते).',
    subscriptionBullet3: 'एलीट प्लॅन: समर्पित रिलेशनशिप मॅनेजर (RM), वैशिष्ट्यीकृत रँकिंग आणि सानुकूल करार.',
    listingShort: 'लिस्टिंग बिल्डर',
    listingHeading: 'डायनॅमिक प्रॉपर्टी क्रिएटर',
    listingSubtitle: 'तुमच्या जागेचे प्रत्येक वैशिष्ट्य प्रदर्शित करा',
    listingParagraph: 'सर्वसमावेशक सुविधा, चेक-इन सूचना, सानुकूल नियम, दैनिक किंवा तासांचे भाडे चक्र प्रविष्ट करा आणि तुमच्या लिस्टिंगचे उच्च-रिझॉल्यूशन फोटो अपलोड करा.',
    listingBullet1: 'झटपट ड्रॅग-अँड-ड्रॉप थंबनेल पूर्वावलोकनासह फोटो अपलोड.',
    listingBullet2: 'प्रादेशिक मागणीच्या आधारे दर कॉन्फिग्रेशन.',
    listingBullet3: 'अचूक लीफलेट नकाशा भौगोलिक-स्थान पिनिंग.',
    auditShort: 'तпасणी भेट',
    auditHeading: 'ऑन-साइट पडताळणी ऑडिट',
    auditSubtitle: 'अनिवार्य भौगोलिक आणि गुणवत्ता मॅपिंग',
    auditParagraph: 'शॉर्ट-टर्म रेंटल मार्केटमध्ये पूर्ण भौतिक पडताळणी आणि विश्वास राखण्यासाठी, एक रिलेशनशिप मॅनेजर (RM) अचूक समन्वय आणि गुणवत्ता तपासणीसाठी प्रत्यक्ष भेट देतो.',
    auditBullet1: 'खोट्या लिस्टिंग रोखण्यासाठी रिअल-टाइम जीपीएस समन्वय लॉगिंग आणि मॅपिंग.',
    auditBullet2: 'अधिकृत भौतिक मानक ऑडिट चेकलिस्ट पडताळणी.',
    auditBullet3: 'यशस्वी ऑडिटवर सुरक्षित ग्रीन ट्रस्ट बॅज सक्रिय करणे.',
    earningsShort: 'लाइव कमाई',
    earningsHeading: 'लाइव्ह ऑपरेशन्स आणि सुरक्षित पेआउट्स',
    earningsSubtitle: 'अतिथींचे बुकिंग स्वीकारा आणि अखंडपणे पैसे काढा',
    earningsParagraph: 'तुमची प्रॉपर्टी लगेच आमच्या सत्यापित शोध इंडेक्समध्ये समाविष्ट होते. रेझरपे सुरक्षित स्वाक्षरी डबल लॉकसह डायनॅमिक चेकआउटचा लाभ घ्या.',
    earningsBullet1: 'झटपट कॅलेंडर ब्लॉकिंगसह सुरक्षित यूपीआई / कार्ड चेकआउट.',
    earningsBullet2: '१०-मिनिटांचा कॅलेंडर लॉक एकाच वेळी होणाऱ्या बुकिंगपासून संरक्षण करतो.',
    earningsBullet3: 'व्यावसायिक कर-सुसंगत इनव्हॉइस लॉगसह स्वयंचलित बँक पेआउट्स.',
    heroSubTag: 'शॉर्ट-टर्म रेंटल्स · भारत',
    heroTitle: 'प्रगत <br /> <span class="text-terracotta italic font-serif">राहण्याच्या</span> आणि <span class="text-sage font-serif italic">काम करण्याच्या</span> जागा.',
    heroSubtitle: 'सौंदर्यशास्त्र आणि सुलभ अनुभवांना महत्त्व देणाऱ्यांसाठी डिझाइन केलेले निवडक निवासी, व्यावसायिक आणि इव्हेंट वेन्यू.',
    heroRating: '४.९/५ सरासरी',
    heroTrusted: 'महाराष्ट्र आणि बंगलोरमधील १० हजार+ पाहुण्यांचा विश्वास.',
    catResidential: 'निवासी',
    catCommercial: 'व्यावसायिक',
    catEvent: 'इव्हेंट वेन्यू',
  }
};

const DEFAULT_FOOTER_DATA = {
  brand_description: 'Redefining short-term rentals in India through curation, technology, and superior service.',
  location: 'Nashik, Maharashtra',
  email: 'customer.support@x-space360.in',
  phone: '+91 9225586010',
  facebook_link: 'https://facebook.com',
  instagram_link: 'https://instagram.com',
  youtube_link: 'https://youtube.com',
  footer_sections: [
    { heading: 'For Guests', items: [
      { label: 'Browse Space', action_type: 'link', link: '/guest/browse', text: '' },
      { label: 'All Destinations', action_type: 'link', link: '/guest/browse', text: '' },
      { label: 'Short-term Stays', action_type: 'link', link: '/property/residential', text: '' }
    ] },
    { heading: 'For Hosts', items: [
      { label: 'List Your Space', action_type: 'link', link: '/list-your-property', text: '' },
      { label: 'Become a Host', action_type: 'link', link: '/register/host', text: '' }
    ] },
    { heading: 'Company', items: [
      { label: 'About Us', action_type: 'link', link: '/about-us', text: '' },
      { label: 'Blog', action_type: 'link', link: '/blog', text: '' }
    ] },
    { heading: 'Support', items: [
      { label: 'Help Center', action_type: 'link', link: '/support', text: '' },
      { label: 'Check-In Instructions', action_type: 'text', link: '', text: 'Standard check-in time starts at 2:00 PM. Please present your valid Government ID upon arrival.' },
      { label: 'Safety & Privacy', action_type: 'text', link: '', text: 'X-Space360 respects your privacy. We collect only the information needed to manage accounts, property listings, bookings, support, verification, and secure platform operations.' },
      { label: 'Contact Us', action_type: 'link', link: '/support', text: '' }
    ] }
  ],
  privacy_label: 'Privacy Policy',
  privacy_text: 'X-Space360 respects your privacy. We collect only the information needed to manage accounts, property listings, bookings, support, verification, and secure platform operations.',
  terms_label: 'Terms & Conditions',
  terms_text: 'By using X-Space360, users agree to follow booking, listing, verification, payment, cancellation, and platform conduct rules published by X-Space360.',
  checkin_label: 'Check-in Instructions',
  checkin_text: 'Standard check-in time starts at 2:00 PM. Please present your valid Government ID upon arrival. Quiet hours are from 10:00 PM to 7:00 AM.'
};

// Custom Stateful & Interactive How It Works Modal Component
const HowItWorksModal = ({ isOpen, onClose, user, navigate, steps, t }) => {
  const [activeStep, setActiveStep] = useState(1);
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement;

    const timer = setTimeout(() => {
      const closeBtn = modalRef.current?.querySelector('button[title="Close modal"]') || modalRef.current?.querySelector('button');
      closeBtn?.focus();
    }, 50);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const stepsData = steps || [
    {
      id: 1,
      icon: User,
      shortTitle: 'Registration',
      heading: 'Host Registration & ID Verification',
      subtitle: 'Establish absolute safety and trust',
      paragraph: 'Every host profile is verified through secured credentials to maintain guest safety. The verification process is completely automated and takes less than 5 minutes.',
      bullets: [
        'Government KYC & Aadhaar ID verification support.',
        'Real-time SMS & WhatsApp onboarding confirmations.',
        'Seamless account switching between Guest and Host mode in one click.'
      ]
    },
    {
      id: 2,
      icon: CreditCard,
      shortTitle: 'Subscription',
      heading: 'Flexible Subscription Tiers',
      subtitle: 'Designed to scale with your renting portfolio',
      paragraph: 'Select a subscription plan that fits your business model. Each plan starts with an extensive 3-Month Free Trial. Host registration fee is ₹500 (fully refundable during trial evaluation).',
      bullets: [
        'Standard Plan: Perfect for single property hosts (basic statistics and ticketer support).',
        'Growth Plan: Best for multiple properties (adds priorities and WhatsApp notifications).',
        'Elite Plan: Dedicated Relationship Manager (RM), featured ranking, and custom contracts.'
      ]
    },
    {
      id: 3,
      icon: Building2,
      shortTitle: 'Listing Builder',
      heading: 'Dynamic Property Creator',
      subtitle: 'Showcase every rich highlight of your space',
      paragraph: 'Input comprehensive amenities, check-in instructions, custom rules, daily or hourly renting cycles, and upload high-resolution images of your listing.',
      bullets: [
        'Raw Image Uploads with instant drag-and-drop thumbnail previews.',
        'Dynamic Daily / Hourly pricing configurations based on regional demand.',
        'Precise Leaflet map geo-location parameter pinning.'
      ]
    },
    {
      id: 4,
      icon: MapPin,
      shortTitle: 'Audit Visit',
      heading: 'On-Site Verification Audit',
      subtitle: 'Mandatory geographical and quality mapping',
      paragraph: 'To maintain absolute physical validation and trust in the STR market, a Relationship Manager (RM) physically visits the site to audit exact coordinates and quality checks.',
      bullets: [
        'Real-time GPS coordinate logging and leaf mapping to prevent ghost listings.',
        'Official physical standards audit checklist validation.',
        'Secure green trust badge activation on successful audit.'
      ]
    },
    {
      id: 5,
      icon: Sparkles,
      shortTitle: 'Live Earnings',
      heading: 'Live Operations & Secured Payouts',
      subtitle: 'Accept guest stays and withdraw seamlessly',
      paragraph: 'Your property enters our verified discover index instantly. Take advantage of dynamic checkouts with Razorpay secure signature double locks.',
      bullets: [
        'Secure UPI / Card checkouts with instant calendar blocking.',
        '10-minute calendar lock protects against concurrent bookings.',
        'Automated bank payouts with professional tax-compliant invoice logs.'
      ]
    }
  ];

  const currentStepData = stepsData.find(s => s.id === activeStep) || stepsData[0];

  return (
    <div 
      className="fixed inset-0 bg-charcoal/60 backdrop-blur-md flex items-center justify-center z-[99999] p-4 md:p-6 transition-all duration-300 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-it-works-modal-title"
    >
      <div ref={modalRef} className="bg-white rounded-3xl max-w-5xl w-full max-h-[85vh] overflow-hidden shadow-elevated border border-gray-100 flex flex-col relative animate-scale-up">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 z-10 w-10 h-10 rounded-full bg-gray-50 hover:bg-terracotta hover:text-white flex items-center justify-center transition-all text-charcoal shadow-sm hover:scale-[1.02] active:scale-95"
          title="Close modal"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="overflow-y-auto p-6 md:p-10 custom-scrollbar w-full h-full">
          {/* Modal Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <span className="inline-block px-4 py-1.5 rounded-full bg-terracotta/10 text-terracotta font-semibold text-[10px] uppercase tracking-[0.2em] mb-4 animate-pulse">
            {t('modalJourney')}
          </span>
          <h3 id="how-it-works-modal-title" className="text-3xl md:text-5xl font-bold tracking-tight text-charcoal mb-4">
            {t('modalTitle')}
          </h3>
          <p className="text-charcoal-light font-medium text-base md:text-lg leading-relaxed">
            {t('modalDesc')}
          </p>
        </div>

        {/* Interactive Timeline Progress */}
        <div className="relative mb-12 max-w-4xl mx-auto w-full px-4">
          {/* Timeline background line for desktop */}
          <div className="hidden md:block absolute top-[32px] left-[10%] right-[10%] h-[4px] bg-sand-200 z-0 rounded-full"></div>
          
          {/* Active Progress Bar */}
          <div 
            className="hidden md:block absolute top-[32px] left-[10%] h-[4px] bg-gradient-to-r from-terracotta to-sage z-0 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${(activeStep - 1) * 20}%` }}
          ></div>

          <div className="flex overflow-x-auto no-scrollbar md:grid md:grid-cols-5 relative z-10 justify-between gap-3 md:gap-3 pb-2">
            {stepsData.map((step) => {
              const isActive = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  onClick={() => setActiveStep(step.id)}
                  className={`rounded-2xl border p-4 text-left transition flex-shrink-0 w-[152px] md:w-auto ${
                    isActive
                      ? 'border-terracotta/30 bg-terracotta/[0.08] shadow-sm'
                      : 'border-gray-100 bg-white hover:border-terracotta/20 hover:bg-stone/40'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold ${
                      isActive ? 'bg-terracotta text-white' : 'bg-stone text-charcoal'
                    }`}
                  >
                    {step.id}
                  </div>
                  <span className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.22em] text-charcoal-muted">
                    {t('step')} {step.id}
                  </span>
                  <span className="mt-1 block text-sm font-semibold leading-5 text-charcoal">
                    {step.shortTitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Step Details Panel with dynamic transitions */}
        <div className="bg-stone/70 border border-gray-100/80 rounded-2xl p-6 md:p-8 mb-8 grid md:grid-cols-12 gap-8 items-center min-h-[320px] transition-all duration-500 transform">
          
          {/* Left Column: Descriptions */}
          <div className="md:col-span-7 space-y-4 animate-slide-up">
            <span className="inline-block px-3 py-1 rounded-full bg-sage/10 text-sage font-semibold text-[9px] uppercase tracking-widest">
              {t('activeStage').replace('{stage}', activeStep)}
            </span>
            <h4 className="text-2xl md:text-3xl font-bold tracking-tight text-charcoal transition-all duration-300">
              {currentStepData.heading}
            </h4>
            <p className="text-sm font-semibold tracking-tight text-terracotta italic font-serif">
              {currentStepData.subtitle}
            </p>
            <p className="text-charcoal-light text-sm font-semibold leading-relaxed">
              {currentStepData.paragraph}
            </p>
            
            <div className="space-y-2 pt-2">
              {currentStepData.bullets.map((bullet, idx) => (
                <div key={idx} className="flex items-start space-x-3 text-xs font-bold text-charcoal-muted">
                  <span className="text-terracotta font-bold tracking-tight mt-0.5">•</span>
                  <span>{bullet}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Visual Dashboard Mockup Card */}
          <div className="md:col-span-5 flex justify-center animate-fade-in">
            <div className="bg-white border border-gray-100/80 rounded-2xl p-6 shadow-subtle w-full max-w-[280px] transform hover:rotate-1 hover:scale-[1.02] transition-all duration-300">
              {activeStep === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center space-x-3 border-b border-sand-100 pb-3">
                    <div className="w-10 h-10 rounded-full bg-sage/20 flex items-center justify-center text-sage font-bold tracking-tight">
                      U
                    </div>
                    <div>
                      <h6 className="text-xs font-bold tracking-tight text-charcoal">{t('hostAccountSetup')}</h6>
                      <p className="text-[9px] text-sage font-bold uppercase tracking-wider">{t('awaitingVerification')}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="h-6 bg-stone rounded border border-sand-100 flex items-center justify-between px-2.5">
                      <span className="text-[9px] text-charcoal-muted font-bold">{t('aadhaarId')}</span>
                      <span className="text-[8px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold tracking-tight">{t('uploaded')}</span>
                    </div>
                    <div className="h-6 bg-stone rounded border border-sand-100 flex items-center justify-between px-2.5">
                      <span className="text-[9px] text-charcoal-muted font-bold">{t('smsAuth')}</span>
                      <span className="text-[8px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold tracking-tight">{t('verified')}</span>
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center border-b border-sand-100 pb-3">
                    <h6 className="text-xs font-bold tracking-tight text-charcoal">{t('activePlans')}</h6>
                    <span className="text-[8px] bg-terracotta/10 text-terracotta px-1.5 py-0.5 rounded-full font-bold tracking-tight">{t('trialEnabled')}</span>
                  </div>
                  <div className="border border-terracotta bg-terracotta/5 rounded-xl p-3 text-center space-y-1">
                    <p className="text-[9px] text-charcoal-muted font-bold tracking-tight uppercase tracking-wider">{t('standardPlan')}</p>
                    <p className="text-lg font-bold tracking-tight text-terracotta">₹500 <span className="text-[10px] text-charcoal-muted font-medium">{t('threeMosFree')}</span></p>
                    <div className="w-full bg-terracotta text-white py-1 rounded text-[8px] font-bold tracking-tight uppercase tracking-widest mt-2">{t('selected')}</div>
                  </div>
                </div>
              )}

              {activeStep === 3 && (
                <div className="space-y-4">
                  <h6 className="text-xs font-bold tracking-tight text-charcoal border-b border-sand-100 pb-3">{t('dynamicListingBuilder')}</h6>
                  <div className="space-y-2">
                    <div className="h-3 bg-gray-50 rounded w-3/4"></div>
                    <div className="h-3 bg-gray-50 rounded w-1/2"></div>
                    <div className="grid grid-cols-3 gap-2 pt-2">
                      <div className="aspect-square bg-gray-50 rounded border border-gray-100 flex items-center justify-center text-[10px] text-charcoal-muted font-bold tracking-tight">🏠</div>
                      <div className="aspect-square bg-gray-50 rounded border border-gray-100 flex items-center justify-center text-[10px] text-charcoal-muted font-bold tracking-tight">📍</div>
                      <div className="aspect-square bg-gray-50 rounded border border-gray-100 flex items-center justify-center text-[10px] text-charcoal-muted font-bold tracking-tight">📸</div>
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 4 && (
                <div className="space-y-4">
                  <div className="flex items-center space-x-2 border-b border-sand-100 pb-3">
                    <div className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping"></div>
                    <h6 className="text-xs font-bold tracking-tight text-charcoal">{t('rmInspectionScheduled')}</h6>
                  </div>
                  <div className="bg-stone rounded-xl p-3 border border-sand-100 text-center space-y-1">
                    <p className="text-[9px] text-charcoal font-bold tracking-tight">{t('rmInspectorName')}</p>
                    <p className="text-[8px] text-charcoal-muted font-bold">{t('coordSync')}</p>
                    <div className="text-[8px] bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-bold tracking-tight inline-block mt-2">{t('auditInProgress')}</div>
                  </div>
                </div>
              )}

              {activeStep === 5 && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center border-b border-sand-100 pb-3">
                    <h6 className="text-xs font-bold tracking-tight text-charcoal">{t('payoutSummary')}</h6>
                    <span className="text-[8px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-bold tracking-tight">{t('settled')}</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-[9px] font-bold">
                      <span className="text-charcoal-muted">{t('bookingId')}</span>
                      <span className="text-charcoal">₹18,500</span>
                    </div>
                    <div className="flex justify-between text-[9px] font-bold">
                      <span className="text-charcoal-muted">{t('gstRemittance')}</span>
                      <span className="text-charcoal">₹2,820</span>
                    </div>
                    <div className="border-t border-dashed border-gray-100 pt-2 flex justify-between text-xs font-bold tracking-tight text-sage">
                      <span>{t('netPayout')}</span>
                      <span>₹15,680</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Interactive Guidelines Panel */}
        <div className="grid md:grid-cols-2 gap-8 bg-stone rounded-3xl p-6 md:p-8 mb-8 border border-gray-100">
          <div>
            <h4 className="font-bold text-charcoal uppercase tracking-wider text-xs mb-4 flex items-center space-x-2">
              <ClipboardList className="w-4 h-4 text-terracotta" />
              <span>{t('onboardingGuidelines')}</span>
            </h4>
            <p className="text-charcoal-light text-sm font-semibold mb-4 leading-relaxed">
              {t('guidelineText')}
            </p>
            <div className="space-y-3">
              <div className="flex items-start space-x-2.5">
                <CheckCircle2 className="w-4 h-4 text-sage mt-0.5" />
                <span className="text-xs font-bold text-charcoal-light">{t('guidelineBullet1')}</span>
              </div>
              <div className="flex items-start space-x-2.5">
                <CheckCircle2 className="w-4 h-4 text-sage mt-0.5" />
                <span className="text-xs font-bold text-charcoal-light">{t('guidelineBullet2')}</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-charcoal uppercase tracking-wider text-xs mb-4 flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-sage" />
              <span>{t('securePayments')}</span>
            </h4>
            <p className="text-charcoal-light text-sm font-semibold mb-4 leading-relaxed">
              {t('paymentsText')}
            </p>
            <ul className="space-y-3 text-xs font-bold text-charcoal-light">
              <li className="flex items-start space-x-2">
                <span className="text-terracotta">•</span>
                <span>{t('paymentsBullet1')}</span>
              </li>
              <li className="flex items-start space-x-2">
                <span className="text-terracotta">•</span>
                <span>{t('paymentsBullet2')}</span>
              </li>
              <li className="flex items-start space-x-2">
                <span className="text-terracotta">•</span>
                <span>{t('paymentsBullet3')}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* CTA action button inside modal */}
        <div className="flex justify-center mt-4">
          <button
            onClick={() => {
              onClose();
              navigate(user ? '/dashboard' : '/register/host');
            }}
            className="btn-premium px-12 py-4 text-base shadow-premium hover:scale-[1.02] active:scale-95 transition-transform duration-300"
          >
            {user ? t('goHostDashboard') : t('startHostingNow')}
          </button>
        </div>

        </div>
      </div>
    </div>
  );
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

const DESTINATION_CONFIGS = {
  'Nashik': { iconName: 'temple_hindu' },
  'Igatpuri': { iconName: 'waves' },
  'Trimbakeshwar': { iconName: 'temple_hindu' },
  'Bhandardara': { iconName: 'sailing' },
  'Saputara': { iconName: 'tram' },
  'Vaitarna': { iconName: 'water' },
  'Jawhar': { iconName: 'castle' },
  'Wada': { iconName: 'fort' },
  'Lonavala': { iconName: 'landscape' },
  'Mahabaleshwar': { iconName: 'nutrition' },
  'Panchgani': { iconName: 'terrain' },
  'Alibaug': { iconName: 'lighthouse' },
  'Karjat': { iconName: 'hiking' },
  'Pune': { iconName: 'fort' },
  'Mumbai': { iconName: 'location_city' },
  'Goa': { iconName: 'beach_access' }
};

const DESTINATION_SHORTCUTS = [
  'Nashik',
  'Igatpuri',
  'Trimbakeshwar',
  'Bhandardara',
  'Saputara',
  'Vaitarna',
  'Jawhar',
  'Wada',
  'Lonavala',
  'Mahabaleshwar',
  'Panchgani',
  'Alibaug',
  'Karjat',
  'Pune',
  'Mumbai',
  'Goa'
];

const NEARBY_DESTINATION_GROUPS = {
  Nashik: [
    'Nashik',
    'Sula Vineyards',
    'Trimbakeshwar',
    'Igatpuri',
    'Bhandardara',
    'Vaitarna',
    'Saputara',
    'Shirdi',
    'Gangapur Dam',
    'Anjaneri',
    'Harihar Fort',
    'Pandav Leni',
    'Jawhar',
    'Wada',
    'Lonavala',
    'Pune'
  ],
  Mumbai: [
    'Mumbai',
    'Lonavala',
    'Alibaug',
    'Karjat',
    'Wada',
    'Igatpuri',
    'Pune',
    'Nashik',
    'Matheran',
    'Khandala',
    'Vaitarna',
    'Jawhar',
    'Mahabaleshwar',
    'Panchgani',
    'Goa',
    'Bhandardara'
  ],
  Pune: [
    'Pune',
    'Lonavala',
    'Khandala',
    'Panchgani',
    'Mahabaleshwar',
    'Karjat',
    'Alibaug',
    'Mumbai',
    'Nashik',
    'Igatpuri',
    'Bhandardara',
    'Goa',
    'Saputara',
    'Trimbakeshwar',
    'Vaitarna',
    'Wada'
  ],
  Goa: [
    'Goa',
    'North Goa',
    'South Goa',
    'Panjim',
    'Calangute',
    'Baga',
    'Anjuna',
    'Vagator',
    'Candolim',
    'Morjim',
    'Assagao',
    'Arambol',
    'Colva',
    'Palolem',
    'Mumbai',
    'Pune'
  ]
};

const createExploreItem = (label, params) => ({ label, params });

const EXPLORE_MENU_TABS = [
  {
    key: 'nashik',
    label: 'Nashik Destinations',
    columns: [
      [
        createExploreItem('Villas in Nashik', { category: 'residential', property_type: 'villa', city: 'Nashik' }),
        createExploreItem('Luxury Villas in Nashik', { category: 'residential', property_type: 'villa', city: 'Nashik', min_price: '50000' }),
        createExploreItem('Homestays in Nashik', { category: 'residential', city: 'Nashik' }),
        createExploreItem('Apartments in Nashik', { category: 'residential', property_type: 'apartment', city: 'Nashik' }),
        createExploreItem('Farmhouses in Nashik', { category: 'residential', property_type: 'farmhouse', city: 'Nashik' }),
      ],
      [
        createExploreItem('Wedding Venues in Nashik', { path: '/property/wedding-venues' }),
        createExploreItem('Banquet Halls in Nashik', { path: '/property/banquet-halls' }),
        createExploreItem('Event Lawns in Nashik', { path: '/event-venues/event-lawns-in-nashik/' }),
        createExploreItem('Corporate Events in Nashik', { path: '/event-venues/corporate-event-venues-in-nashik/' }),
      ],
      [
        createExploreItem('Workspaces in Nashik', { path: '/property/workspaces-in-nashik' }),
        createExploreItem('Private Offices in Nashik', { path: '/property/private-offices-in-nashik' }),
        createExploreItem('Team Spaces in Nashik', { path: '/property/team-spaces-in-nashik/' }),
        createExploreItem('Premium Offices in Nashik', { path: '/property/private-offices' }),
        createExploreItem('Co-working in Nashik', { path: '/property/coworking-desk' }),
        createExploreItem('Meeting Rooms in Nashik', { path: '/property/meeting-rooms-in-nashik/' }),
      ]
    ]
  },
  {
    key: 'trimbak',
    label: 'Trimbakeshwar Stays',
    columns: [
      [
        createExploreItem('Villas in Trimbak', { category: 'residential', property_type: 'villa', city: 'Trimbakeshwar' }),
        createExploreItem('Pool Villas in Trimbak', { path: '/property/pool-villas-in-trimbakeshwar' }),
        createExploreItem('Family Stays in Trimbak', { path: '/property/residential/family-stay-in-trimbak' }),
      ],
      [
        createExploreItem('Apartments in Trimbak', { path: '/property/residential/apartment-in-trimbak' }),
        createExploreItem('Resorts & Lawns in Trimbak', { path: '/event-venues/resorts-and-lawns-in-trimbakeshwar/' }),
        createExploreItem('Office Suites in Trimbak', { category: 'commercial', city: 'Trimbakeshwar' }),
      ]
    ]
  },
  {
    key: 'igatpuri_bhandardara',
    label: 'Igatpuri & Bhandardara',
    columns: [
      [
        createExploreItem('Villas in Igatpuri', { category: 'residential', property_type: 'villa', city: 'Igatpuri' }),
        createExploreItem('Weekend Villas in Igatpuri', { path: '/property/weekend-villas-in-igatpuri' }),
        createExploreItem('Homestays in Igatpuri', { path: '/property/residential/homestay-in-igatpuri' }),
        createExploreItem('Holiday Homes in Igatpuri', { path: '/property/residential/holiday-homes-in-igatpuri' }),
        createExploreItem('Celebration Venues in Igatpuri', { path: '/event-venues/celebration-venues-in-igatpuri/' }),
        createExploreItem('Wedding Venues in Igatpuri', { path: '/event-venues/wedding-venues-in-igatpuri/' }),
        createExploreItem('Corporate Spaces in Igatpuri', { category: 'commercial', city: 'Igatpuri' }),
      ],
      [
        createExploreItem('Villas in Bhandardara', { category: 'residential', property_type: 'villa', city: 'Bhandardara' }),
        createExploreItem('Scenic Villas in Bhandardara', { path: '/property/scenic-villas-in-bhandardara' }),
        createExploreItem('Nature Stays in Bhandardara', { path: '/property/residential/nature-stay-in-bhandardara' }),
        createExploreItem('Resorts in Bhandardara', { path: '/event-venues/resorts-in-bhandardara/' }),
      ]
    ]
  },
  {
    key: 'places',
    label: 'Places & Attractions',
    columns: [
      [
        createExploreItem('Sula Vineyards', { path: '/places/sula-vineyards/' }),
        createExploreItem('Trimbakeshwar', { path: '/places/trimbakeshwar-temple/' }),
        createExploreItem('Pandav Leni', { path: '/places/pandav-leni/' }),
        createExploreItem('Gangapur Dam', { path: '/places/gangapur-dam/' }),
      ],
      [
        createExploreItem('Anjaneri', { path: '/places/anjaneri/' }),
        createExploreItem('Harihar Fort', { path: '/places/harihar-fort/' }),
        createExploreItem('Bhandardara', { path: '/places/bhandardara/' }),
        createExploreItem('Igatpuri', { path: '/places/igatpuri/' }),
      ]
    ]
  }
];

// ---- Dynamic Explore menu -------------------------------------------------
// Tabs and links are built from the live listings, so a new city or property type shows up on its own and a
// type nobody has listed yet never appears. The hub cities below are searched by area (their villas are often
// saved under a nearby city), everything else is grouped by the listing's own city.
const EXPLORE_HUB_CITIES = ['Trimbakeshwar', 'Igatpuri', 'Bhandardara'];
const EXPLORE_TYPE_LABELS = {
  villa: 'Villas', bungalow: 'Bungalows', apartment: 'Apartments', studio: 'Studios',
  independent_house: 'Private Houses', farmhouse: 'Farmhouses', homestay: 'Homestays',
  private_office: 'Private Offices', co_working: 'Co-working Spaces', meeting_room: 'Meeting Rooms',
  conference_room: 'Conference Rooms', banquet_hall: 'Banquet Halls', hotel_ballroom: 'Hotel Ballrooms',
  wedding_venue: 'Wedding Venues',
};
const exploreTypeLabel = (type, category) => {
  if (EXPLORE_TYPE_LABELS[type]) return EXPLORE_TYPE_LABELS[type];
  if (type) return String(type).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return ({ residential: 'Stays', commercial: 'Workspaces', event_venue: 'Event Venues' })[category] || 'Spaces';
};

const buildExploreCityTab = (city, listings) => {
  if (!listings.length) return null;
  const groups = new Map();
  listings.forEach((item) => {
    const category = item.category || '';
    const type = item.property_type || item.type || '';
    const key = `${category}|${type}`;
    const current = groups.get(key) || { category, type, count: 0 };
    current.count += 1;
    groups.set(key, current);
  });
  const items = [...groups.values()]
    .sort((a, b) => b.count - a.count)
    .map((g) => createExploreItem(`${exploreTypeLabel(g.type, g.category)} in ${city}`, {
      category: g.category, property_type: g.type, city,
    }));
  items.unshift(createExploreItem(`All stays in ${city}`, { city }));
  // Spread the links evenly over 1 to 5 columns, so a small city doesn't look empty.
  const total = items.length;
  const columnCount = total <= 4 ? 1 : total <= 8 ? 2 : total <= 15 ? 3 : Math.min(5, Math.ceil(total / 5));
  const perColumn = Math.ceil(total / columnCount);
  const columns = [];
  for (let i = 0; i < total; i += perColumn) columns.push(items.slice(i, i + perColumn));
  return {
    key: `city-${city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    label: `${city} Stays`,
    count: listings.length,
    columns: columns.slice(0, 5),
  };
};

const buildDynamicExploreTabs = (allListings, hubListings) => {
  const byCity = new Map();
  (allListings || []).forEach((item) => {
    const city = String(item.city || '').trim();
    if (!city) return;
    const key = city.toLowerCase();
    if (!byCity.has(key)) byCity.set(key, { city, items: [] });
    byCity.get(key).items.push(item);
  });
  const hubKeys = new Set(EXPLORE_HUB_CITIES.map((c) => c.toLowerCase()));
  const hubTabs = EXPLORE_HUB_CITIES
    .map((city) => buildExploreCityTab(city, (hubListings && hubListings[city]) || []))
    .filter(Boolean);
  const cityTabs = [...byCity.entries()]
    .filter(([key]) => !hubKeys.has(key))
    .sort((a, b) => b[1].items.length - a[1].items.length)
    .map(([, value]) => buildExploreCityTab(value.city, value.items))
    .filter(Boolean);
  const [first, ...rest] = cityTabs;
  const places = EXPLORE_MENU_TABS.find((tab) => tab.key === 'places');
  return [first, ...hubTabs, ...rest].filter(Boolean).slice(0, 9).concat(places ? [places] : []);
};

const DESTINATION_SPOT_CATALOG = [
  { name: 'Pune', hub: 'Pune', latitude: 18.5204, longitude: 73.8567, type: 'city' },
  { name: 'Shaniwar Wada', hub: 'Pune', latitude: 18.5195, longitude: 73.8553, type: 'historical' },
  { name: 'Dagdusheth Ganpati', hub: 'Pune', latitude: 18.5164, longitude: 73.8561, type: 'spiritual' },
  { name: 'Aga Khan Palace', hub: 'Pune', latitude: 18.5525, longitude: 73.9015, type: 'historical' },
  { name: 'Pataleshwar Caves', hub: 'Pune', latitude: 18.5267, longitude: 73.8495, type: 'spiritual' },
  { name: 'Parvati Hill', hub: 'Pune', latitude: 18.5018, longitude: 73.8493, type: 'spiritual' },
  { name: 'Sinhagad Fort', hub: 'Pune', latitude: 18.3663, longitude: 73.7559, type: 'historical' },
  { name: 'Khadakwasla Dam', hub: 'Pune', latitude: 18.4392, longitude: 73.7680, type: 'tourist' },
  { name: 'Alandi', hub: 'Pune', latitude: 18.6777, longitude: 73.8987, type: 'spiritual' },
  { name: 'Dehu', hub: 'Pune', latitude: 18.7185, longitude: 73.7663, type: 'spiritual' },
  { name: 'Jejuri', hub: 'Pune', latitude: 18.2766, longitude: 74.1600, type: 'spiritual' },
  { name: 'Purandar Fort', hub: 'Pune', latitude: 18.2793, longitude: 73.9793, type: 'historical' },
  { name: 'Prati Balaji', hub: 'Pune', latitude: 18.4543, longitude: 73.8535, type: 'spiritual' },
  { name: 'Baneshwar Temple', hub: 'Pune', latitude: 18.3298, longitude: 73.8567, type: 'spiritual' },
  { name: 'Mulshi Dam', hub: 'Pune', latitude: 18.5258, longitude: 73.5130, type: 'tourist' },
  { name: 'Rajmachi Fort', hub: 'Pune', latitude: 18.8266, longitude: 73.3947, type: 'historical' },
  { name: 'Lonavala', hub: 'Pune', latitude: 18.7546, longitude: 73.4062, type: 'tourist' },

  { name: 'Nashik', hub: 'Nashik', latitude: 19.9975, longitude: 73.7898, type: 'city' },
  { name: 'Sula Vineyards', hub: 'Nashik', latitude: 20.0059, longitude: 73.6889, type: 'tourist' },
  { name: 'Trimbakeshwar', hub: 'Nashik', latitude: 19.9323, longitude: 73.5305, type: 'spiritual' },
  { name: 'Pandav Leni', hub: 'Nashik', latitude: 19.9460, longitude: 73.7486, type: 'historical' },
  { name: 'Gangapur Dam', hub: 'Nashik', latitude: 20.0081, longitude: 73.6846, type: 'tourist' },
  { name: 'Anjaneri', hub: 'Nashik', latitude: 19.9176, longitude: 73.5790, type: 'spiritual' },
  { name: 'Igatpuri', hub: 'Nashik', latitude: 19.6952, longitude: 73.5626, type: 'tourist' },
  { name: 'Vaitarna', hub: 'Nashik', latitude: 19.7800, longitude: 73.4720, type: 'tourist' },

  { name: 'Mumbai', hub: 'Mumbai', latitude: 19.0760, longitude: 72.8777, type: 'city' },
  { name: 'Gateway of India', hub: 'Mumbai', latitude: 18.9220, longitude: 72.8347, type: 'historical' },
  { name: 'Siddhivinayak Temple', hub: 'Mumbai', latitude: 19.0169, longitude: 72.8302, type: 'spiritual' },
  { name: 'Elephanta Caves', hub: 'Mumbai', latitude: 18.9633, longitude: 72.9315, type: 'historical' },
  { name: 'Kanheri Caves', hub: 'Mumbai', latitude: 19.2090, longitude: 72.9068, type: 'historical' },
  { name: 'Juhu Beach', hub: 'Mumbai', latitude: 19.0988, longitude: 72.8267, type: 'tourist' },

  { name: 'Goa', hub: 'Goa', latitude: 15.2993, longitude: 74.1240, type: 'city' },
  { name: 'Panjim', hub: 'Goa', latitude: 15.4909, longitude: 73.8278, type: 'tourist' },
  { name: 'Basilica of Bom Jesus', hub: 'Goa', latitude: 15.5009, longitude: 73.9116, type: 'spiritual' },
  { name: 'Fort Aguada', hub: 'Goa', latitude: 15.4922, longitude: 73.7730, type: 'historical' },
  { name: 'Calangute', hub: 'Goa', latitude: 15.5439, longitude: 73.7553, type: 'tourist' },
  { name: 'Baga', hub: 'Goa', latitude: 15.5553, longitude: 73.7517, type: 'tourist' }
];

const DESTINATION_ICON_IMAGE_MAP = {
  'Nashik': '/images/destinations/nashik.webp',
  'Sula Vineyards': '/images/destinations/sula-vineyards.webp',
  'Gangapur Dam': '/images/destinations/gangapur-dam.webp',
  'Anjaneri': '/images/destinations/anjaneri.webp',
  'Trimbakeshwar': '/images/destinations/trimbakeshwar.webp',
  'Igatpuri': '/images/destinations/igatpuri.webp',
  'Harihar Fort': '/images/destinations/harihar-fort.webp',
  'Bhandardara': '/images/destinations/bhandardara.webp',
  'Lonavala': '/images/destinations/lonavala.webp',
  'Karjat': '/images/destinations/karjat.webp',
  'Mahabaleshwar': '/images/destinations/mahabaleshwar.webp',
  'Goa': '/images/destinations/goa.webp',
  'Alibaug': '/images/destinations/alibaug.webp',
  'Kokan': '/images/destinations/kokan.webp',
  'Pune': '/images/destinations/pune.webp',
  'Mumbai': '/images/destinations/mumbai.webp',
};

const CURATED_DESTINATION_ROWS = [
  [
    { name: 'Nashik', type: 'tourist' },
    { name: 'Sula Vineyards', type: 'tourist' },
    { name: 'Trimbakeshwar', type: 'spiritual' },
    { name: 'Gangapur Dam', type: 'tourist' },
    { name: 'Igatpuri', type: 'tourist' },
    { name: 'Anjaneri', type: 'tourist' },
    { name: 'Harihar Fort', type: 'historical' },
    { name: 'Bhandardara', type: 'tourist' },
  ],
];

const NEARBY_LOCATION_CENTERS = [
  { city: 'Nashik', latitude: 19.9975, longitude: 73.7898 },
  { city: 'Mumbai', latitude: 19.0760, longitude: 72.8777 },
  { city: 'Pune', latitude: 18.5204, longitude: 73.8567 },
  { city: 'Goa', latitude: 15.2993, longitude: 74.1240 }
];

const toRadians = (value) => (value * Math.PI) / 180;

const getDistanceKm = (from, to) => {
  const earthRadiusKm = 6371;
  const dLat = toRadians(to.latitude - from.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const findNearestDestinationHub = (coords) => {
  return NEARBY_LOCATION_CENTERS.reduce((nearest, candidate) => {
    const distance = getDistanceKm(coords, candidate);
    return !nearest || distance < nearest.distance ? { ...candidate, distance } : nearest;
  }, null);
};

const normalizeDestinationText = (value = '') => value.trim().toLowerCase();

const findDestinationHubForQuery = (query) => {
  const normalizedQuery = normalizeDestinationText(query);
  if (!normalizedQuery) return null;

  const exactHub = Object.keys(NEARBY_DESTINATION_GROUPS).find(
    (hub) => normalizeDestinationText(hub) === normalizedQuery
  );
  if (exactHub) return exactHub;

  return Object.entries(NEARBY_DESTINATION_GROUPS).find(([, destinations]) =>
    destinations.some((destination) => normalizeDestinationText(destination) === normalizedQuery)
  )?.[0] || null;
};

const getDestinationSpotsForHub = (hub, radiusKm = 50) => {
  const center = NEARBY_LOCATION_CENTERS.find((item) => item.city === hub);
  if (!center) return (NEARBY_DESTINATION_GROUPS[hub] || DESTINATION_SHORTCUTS).map((name) => ({ name }));

  const spots = DESTINATION_SPOT_CATALOG
    .filter((spot) => spot.hub === hub)
    .map((spot) => ({
      ...spot,
      distanceKm: getDistanceKm(center, spot),
    }))
    .filter((spot) => spot.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return spots.length ? spots : (NEARBY_DESTINATION_GROUPS[hub] || DESTINATION_SHORTCUTS).map((name) => ({ name }));
};

const DestinationLineIcon = ({ label, destinationType = 'tourist' }) => {
  const strokeColor = "#232323";
  const blush = "#E8A2B1";
  const sand = "#F4CB98";
  const cream = "#FBF7EF";
  const sizeClass = "h-[70px] w-[70px] md:h-[82px] md:w-[82px]";
  const imageSrc = DESTINATION_ICON_IMAGE_MAP[label];
  const enlargedImageLabels = new Set(['Nashik', 'Sula Vineyards', 'Trimbakeshwar', 'Igatpuri', 'Mumbai']);
  const imageScaleClass = enlargedImageLabels.has(label)
    ? 'scale-[1.24] md:scale-[1.28]'
    : 'scale-100';

  const normalize = (value = '') => value.toLowerCase();

  const resolveVariant = () => {
    const l = normalize(label);
    if (l === 'nashik') return 'grapes';
    if (l === 'pandav leni') return 'caves';
    if (l === 'sula vineyards') return 'wine';
    if (l === 'gangapur dam') return 'dam';
    if (l === 'anjaneri') return 'peak_flag';
    if (l === 'trimbakeshwar') return 'temple_town';
    if (l === 'vaitarna') return 'lake';
    if (l === 'igatpuri') return 'waterfall';
    if (l.includes('vineyard') || l.includes('nashik')) return 'grapes';
    if (l.includes('trimbak') || l.includes('shirdi') || l.includes('temple') || destinationType === 'spiritual') return 'temple';
    if (l.includes('gangapur') || l.includes('vaitarna') || l.includes('dam')) return 'water';
    if (l.includes('igatpuri')) return 'waterfall';
    if (l.includes('pandav') || l.includes('leni')) return 'caves';
    if (l.includes('anjaneri') || l.includes('harihar') || l.includes('trek')) return 'peaks';
    if (l.includes('lonavala') || l.includes('khandala')) return 'hillstation';
    if (l.includes('mahabaleshwar')) return 'strawberry';
    if (l.includes('panchgani')) return 'paraglide';
    if (l.includes('saputara')) return 'sunrise';
    if (l.includes('bhandardara')) return 'lake_mountains';
    if (l.includes('karjat')) return 'forest_camp';
    if (l.includes('goa') || l.includes('calangute') || l.includes('baga') || l.includes('palolem') || l.includes('colva') || l.includes('anjuna') || l.includes('vagator') || l.includes('candolim') || l.includes('morjim')) return 'beach';
    if (l.includes('alibaug')) return 'palm_beach';
    if (l.includes('mumbai')) return 'skyline';
    if (l.includes('pune')) return 'fort';
    if (l.includes('jaipur')) return 'hawa_mahal';
    if (l.includes('udaipur')) return 'palace_lake';
    if (l.includes('panjim')) return 'boat_city';
    if (l.includes('jawhar')) return 'palace';
    if (l.includes('wada')) return 'farmhouse';
    if (l.includes('fort')) return 'fort';
    if (destinationType === 'city') return 'skyline';
    if (destinationType === 'historical') return 'palace';
    return 'landmark';
  };

  const DecorativePillars = () => (
    <>
      <rect x="50" y="8" width="12" height="34" rx="6" fill={sand} />
      <rect x="38" y="8" width="14" height="34" rx="7" fill={blush} />
    </>
  );

  const IconFrame = ({ children }) => (
    <svg viewBox="0 0 72 72" className={sizeClass} fill="none" xmlns="http://www.w3.org/2000/svg">
      <DecorativePillars />
      {children}
    </svg>
  );

  const renderVariant = () => {
    switch (resolveVariant()) {
      case 'grapes':
        return (
          <IconFrame>
            <path d="M27 17C27 17 30 13 34 15" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="23" cy="24" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <circle cx="29" cy="24" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={sand} />
            <circle cx="20" cy="31" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={sand} />
            <circle cx="26" cy="31" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <circle cx="32" cy="31" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={sand} />
            <circle cx="23" cy="38" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <circle cx="29" cy="38" r="4.2" stroke={strokeColor} strokeWidth="1.7" fill={sand} />
          </IconFrame>
        );
      case 'wine':
        return (
          <IconFrame>
            <path d="M21 46V25" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M16 25H26C26 31 23.5 34.5 21 34.5C18.5 34.5 16 31 16 25Z" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M17 46H25" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <rect x="34" y="18" width="10" height="24" rx="2.5" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M39 18V13" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'dam':
        return (
          <IconFrame>
            <path d="M18 24V44" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M24 26V44" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M30 28V44" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M36 24V44" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M14 46C20 43 26 43 32 46C38 49 44 49 50 46" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M15 20H38" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'peak_flag':
        return (
          <IconFrame>
            <path d="M13 46L25 23L36 35L48 18L59 46" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M47 18V28" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M47 18H53L50 22L53 26H47" stroke={strokeColor} strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M13 46H59" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'temple_town':
        return (
          <IconFrame>
            <path d="M16 47H47" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M30 17L20 29H40L30 17Z" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <rect x="23" y="29" width="14" height="18" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M44 24C47 27 49 30 49 34" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="50" cy="18" r="3" stroke={strokeColor} strokeWidth="1.5" fill={cream} />
          </IconFrame>
        );
      case 'lake':
        return (
          <IconFrame>
            <path d="M13 28C19 24 25 24 31 28C37 32 43 32 49 28" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M13 36C19 32 25 32 31 36C37 40 43 40 49 36" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M13 44C19 40 25 40 31 44C37 48 43 48 49 44" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="47" cy="18" r="3.5" fill={sand} />
          </IconFrame>
        );
      case 'temple':
        return (
          <IconFrame>
            <path d="M16 48H46" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M31 16L20 29H42L31 16Z" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <rect x="24" y="29" width="14" height="19" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M31 16V11" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M31 11H36" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="49" cy="18" r="3.5" fill={sand} />
          </IconFrame>
        );
      case 'mountains':
        return (
          <IconFrame>
            <path d="M12 46L25 22L34 35L45 18L58 46" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M12 46H58" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M45 18L48 15L51 18" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M18 19L21 17" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
            <path d="M22 16L24 15" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
          </IconFrame>
        );
      case 'water':
        return (
          <IconFrame>
            <path d="M14 26C20 22 25 22 31 26C37 30 42 30 48 26" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M14 34C20 30 25 30 31 34C37 38 42 38 48 34" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M14 42C20 38 25 38 31 42C37 46 42 46 48 42" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="49" cy="18" r="3.3" fill={sand} />
          </IconFrame>
        );
      case 'hills':
        return (
          <IconFrame>
            <path d="M13 44L25 24L36 36L47 21L59 44" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M14 47C19 44 24 44 29 47C34 50 39 50 44 47C49 44 54 44 58 47" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="48" cy="20" r="3.4" fill={sand} />
          </IconFrame>
        );
      case 'waterfall':
        return (
          <IconFrame>
            <path d="M12 44L24 24L36 36L48 20L58 44" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M46 18V39" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" strokeDasharray="2.5 3" />
            <path d="M14 47C20 44 26 44 32 47C38 50 44 50 50 47" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'caves':
        return (
          <IconFrame>
            <path d="M12 46L25 22L36 35L48 19L59 46" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M27 46C27 40 30 36.5 34.5 36.5C39 36.5 42 40 42 46" stroke={strokeColor} strokeWidth="1.7" />
            <path d="M12 46H59" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'peaks':
        return (
          <IconFrame>
            <path d="M13 45L25 23L36 35L48 18L59 45" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M49 18L52 15L55 18" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M13 45H59" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'hillstation':
        return (
          <IconFrame>
            <path d="M12 45L24 22L35 34L47 19L58 45" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M16 13L18 15" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
            <path d="M20 11L22 13" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="47" cy="21" r="3.6" fill={sand} />
          </IconFrame>
        );
      case 'strawberry':
        return (
          <IconFrame>
            <path d="M29 18C29 15 31 13 34 14" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M31 19C34 20 37 20 39 18" stroke={strokeColor} strokeWidth="1.5" />
            <path d="M24 24C24 17 30 14 35 14C40 14 46 17 46 24C46 34 40 42 35 42C30 42 24 34 24 24Z" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <circle cx="31" cy="26" r="1.2" fill={strokeColor} />
            <circle cx="37" cy="28" r="1.2" fill={strokeColor} />
            <circle cx="34" cy="33" r="1.2" fill={strokeColor} />
            <path d="M12 46C19 42 25 42 31 46" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'paraglide':
        return (
          <IconFrame>
            <path d="M16 45C21 37 27 33 34 33C41 33 47 37 52 45" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M23 23C28 18 33 16 39 16C45 16 49 19 52 23C49 26 45 28 39 29C33 28 28 26 23 23Z" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M39 29V40" stroke={strokeColor} strokeWidth="1.5" />
            <circle cx="50" cy="21" r="3" fill={sand} />
          </IconFrame>
        );
      case 'sunrise':
        return (
          <IconFrame>
            <circle cx="33" cy="24" r="7" fill={sand} />
            <path d="M13 40C18 35 24 34 30 38C36 42 42 42 49 37" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M11 46H58" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M21 15L23 18" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
            <path d="M45 15L43 18" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
          </IconFrame>
        );
      case 'lake_mountains':
        return (
          <IconFrame>
            <path d="M13 39L24 23L35 34L47 21L58 39" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M14 45C20 42 26 42 32 45C38 48 44 48 50 45" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="49" cy="18" r="3.4" fill={sand} />
          </IconFrame>
        );
      case 'forest_camp':
        return (
          <IconFrame>
            <path d="M18 45L27 28L36 45" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M29 45L39 30L49 45" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M13 47C18 44 24 44 30 47C36 50 42 50 49 47" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M14 21L17 18" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
          </IconFrame>
        );
      case 'beach':
        return (
          <IconFrame>
            <path d="M20 19C22 25 21 33 21 41" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M21 22C16 19 12 22 10 25" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M21 21C27 18 32 20 35 24" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M21 27C27 28 30 27 34 24.5" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M10 46C18 43 26 43 36 46" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M31 29L39 33L42 46H26L31 29Z" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <circle cx="11" cy="18" r="4" fill={cream} stroke={strokeColor} strokeWidth="1.7" />
          </IconFrame>
        );
      case 'palm_beach':
        return (
          <IconFrame>
            <path d="M25 18C27 24 26 33 26 41" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M26 21C21 18 17 21 14 24" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M26 20C32 17 37 19 41 23" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M26 27C32 28 36 26 39 23.5" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M12 46C20 43 30 43 42 46" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="15" cy="16" r="4" fill={cream} stroke={strokeColor} strokeWidth="1.7" />
          </IconFrame>
        );
      case 'skyline':
        return (
          <IconFrame>
            <path d="M14 47H58" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <rect x="18" y="31" width="8" height="16" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <rect x="27" y="24" width="10" height="23" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <rect x="38" y="28" width="8" height="19" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M32 18C36 18 39 15 39 12" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" />
          </IconFrame>
        );
      case 'hawa_mahal':
        return (
          <IconFrame>
            <path d="M17 47H49" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M21 47V24L28 18L35 24V47" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M35 47V25L42 20L49 25V47" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <circle cx="26" cy="29" r="1.6" fill={strokeColor} />
            <circle cx="31" cy="29" r="1.6" fill={strokeColor} />
            <circle cx="40" cy="30" r="1.6" fill={strokeColor} />
          </IconFrame>
        );
      case 'palace_lake':
        return (
          <IconFrame>
            <path d="M18 39L25 29L32 39L39 25L46 39" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M16 45C21 42 27 42 33 45C39 48 45 48 50 45" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M40 18C43 21 45 24 45 28" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'boat_city':
        return (
          <IconFrame>
            <path d="M18 42H45L40 47H23L18 42Z" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M31 42V22" stroke={strokeColor} strokeWidth="1.7" />
            <path d="M31 24L42 33H31V24Z" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M12 50C18 47 24 47 30 50C36 53 42 53 48 50" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'palace':
        return (
          <IconFrame>
            <path d="M17 47H50" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M20 47V28H27V47" stroke={strokeColor} strokeWidth="1.7" />
            <path d="M40 47V28H47V47" stroke={strokeColor} strokeWidth="1.7" />
            <rect x="27" y="23" width="13" height="24" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M27 23C27 18 30 14 33.5 14C37 14 40 18 40 23" stroke={strokeColor} strokeWidth="1.7" />
          </IconFrame>
        );
      case 'farmhouse':
        return (
          <IconFrame>
            <path d="M17 47V30L29 21L41 30V47" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M23 47V36H29V47" stroke={strokeColor} strokeWidth="1.5" />
            <path d="M47 20V47" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M43 29H51" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
      case 'heritage':
        return (
          <IconFrame>
            <path d="M14 47C22 43 30 43 40 47C46 49 51 49 57 46" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M18 45V28L25 22L31 28V45" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M31 45V30L38 24L45 30V45" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" fill={cream} />
            <path d="M24 32V45" stroke={strokeColor} strokeWidth="1.5" />
            <path d="M38 34V45" stroke={strokeColor} strokeWidth="1.5" />
            <circle cx="56" cy="16" r="3.2" stroke={strokeColor} strokeWidth="1.5" fill={cream} />
          </IconFrame>
        );
      case 'fort':
        return (
          <IconFrame>
            <path d="M18 46V27H24V46" stroke={strokeColor} strokeWidth="1.7" />
            <path d="M38 46V27H44V46" stroke={strokeColor} strokeWidth="1.7" />
            <rect x="24" y="22" width="14" height="24" stroke={strokeColor} strokeWidth="1.7" fill={cream} />
            <path d="M24 22L31 16L38 22" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M29 33H33V46H29V33Z" stroke={strokeColor} strokeWidth="1.5" />
            <circle cx="49" cy="17" r="3.4" fill={sand} />
          </IconFrame>
        );
      default:
        return (
          <IconFrame>
            <path d="M16 47L28 23L38 36L48 20L58 47" stroke={strokeColor} strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M44 20C46 23 47 26 47 29" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M14 47H58" stroke={strokeColor} strokeWidth="1.7" strokeLinecap="round" />
          </IconFrame>
        );
    }
  };

  if (imageSrc) {
    return (
      <div className="relative flex items-center justify-center h-[94px] w-[94px] md:h-[116px] md:w-[116px] overflow-hidden">
        <img
          src={imageSrc}
          alt={label}
          loading="lazy"
          decoding="async"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
            const fallback = event.currentTarget.nextSibling;
            if (fallback) fallback.style.display = 'flex';
          }}
          className={`h-full w-full object-contain ${imageScaleClass}`}
        />
        <div className="hidden items-center justify-center">
          {renderVariant()}
        </div>
      </div>
    );
  }

  return <div className="relative flex items-center justify-center">{renderVariant()}</div>;
};

const PREMIUM_COLLECTIONS = [
  {
    id: 'luxury-villas',
    label: 'Villas',
    subtitle: 'Private pools, lush lawns & royal stays across India',
    detail: 'From Alibaug to Coorg, our hand-picked villas offer complete privacy, personal caretakers, BBQ setups & breathtaking views. Perfect for family vacations, pre-wedding shoots & weekend escapes.',
    tag: 'Most Booked',
    image: '/videos/Discover our collection/Villas/Bellissimo Villa4 (1).jpg',
    query: 'residential',
    property_type: 'villa,farmhouse'
  },
  {
    id: 'hilltop-retreats',
    label: 'X-Space Series',
    subtitle: 'The ultimate pinnacle of private luxury stays',
    detail: 'A curated portfolio of India’s most exclusive private estates, featuring infinity pools, personalized butler service, master chefs, and unparalleled tranquility.',
    tag: 'X-Space Series',
    image: '/videos/Discover our collection/Signature series/3baaabd56fa442979578b06924b47477.jpg',
    query: 'residential',
    property_type: 'resort'
  },
  {
    id: 'wedding-venues',
    label: 'Banquet Halls',
    subtitle: 'Magical backdrops for your dream celebration',
    detail: 'Say goodbye to Big Fat Weddings, say hello to intimate, curated celebration venues with floral-wrapped courtyards, rooftop terraces & in-house chefs. Available for 50 to 300 guests.',
    tag: 'Trending',
    image: '/videos/Discover our collection/Wedding venues/Pegasus Banquet Hall4 (1).jpg',
    query: 'event_venue',
    property_type: ''
  },
  {
    id: 'residential-stays',
    label: 'Homestays',
    subtitle: 'Fully serviced urban homes with hotel-grade amenities',
    detail: 'Monthly or nightly, our premium residential properties come with AC, WiFi, housekeeping & verified hosts. Ideal for business travelers, relocating professionals & long-term stays in metro cities.',
    tag: 'New Launches',
    image: '/videos/Discover our collection/Residential stay/Vayavia Divine1 (1).jpg',
    query: 'residential',
    property_type: 'not:villa,farmhouse'
  },
  {
    id: 'commercial-spaces',
    label: 'Coworking Spaces',
    subtitle: 'Premium offices and collaborative work studios',
    detail: 'Short-term or long-term rentals for startups, corporate offsites, and growing teams. Our commercial spaces include boardrooms, co-working zones, event halls & plug-and-play setups.',
    tag: 'Offices',
    image: '/videos/Discover our collection/office spaces/a69603cfa2714a9baf245d7b43f2cd26.jpg',
    query: 'commercial',
    property_type: 'co_working'
  }
];

const STANDARD_FEATURES = [
  { label: 'Personalised Celebrations', icon: PartyPopper },
  { label: 'Caretaker Onsite', icon: UserCheck },
  { label: 'In-house Chef', icon: ChefHat },
  { label: 'Local Experiences', icon: Compass },
  { label: 'Butler Service', icon: ConciergeBell },
  { label: 'Games & Recreation', icon: Gamepad2 },
  { label: 'Green Open Spaces', icon: Trees }
];

/* ====================================================================
   CollectionsSection — Full-bleed, edge-to-edge, Saffron Stay-inspired
   ==================================================================== */
const CollectionsSection = ({
  navigate,
  properties,
  wishlist,
  handleWishlistToggle,
  getImageUrl
}) => {
  const sliderRef = React.useRef(null);
  const [activeCity, setActiveCity] = React.useState('All');
  const [activeCategory, setActiveCategory] = React.useState('residential');
  const [activePartnerStrip, setActivePartnerStrip] = React.useState(0);
  const activePartner = NASHIK_PARTNER_STRIPS[activePartnerStrip];

  const scrollSlider = (direction, id) => {
    const container = document.getElementById(id);
    if (container) {
      container.scrollBy({ left: direction === 'left' ? -350 : 350, behavior: 'smooth' });
    }
  };

  const collectionProperties = React.useMemo(() => {
    return [
      ...(properties?.residential || []),
      ...(properties?.commercial || []),
      ...(properties?.event_venue || []),
    ].filter(Boolean);
  }, [properties]);

  const categoryTabs = [
    { id: 'residential', label: 'Residential' },
    { id: 'commercial', label: 'Commercial' },
    { id: 'event_venue', label: 'Event Venues' },
  ];

  const cityTabs = React.useMemo(() => {
    const preferred = ['Nashik', 'Pune', 'Goa', 'Alibaug'];
    const present = preferred.filter((city) => collectionProperties.some((item) => String(item.city || '').trim().toLowerCase() === city.toLowerCase()));
    return ['All', ...present, 'Discover All'];
  }, [collectionProperties]);

  const filteredAvailable = React.useMemo(() => {
    if (activeCity === 'All') return collectionProperties.slice(0, 10);
    return collectionProperties.filter((item) => String(item.city || '').trim().toLowerCase() === activeCity.toLowerCase()).slice(0, 10);
  }, [activeCity, collectionProperties]);

  const filteredCollections = React.useMemo(
    () => (properties?.[activeCategory] || []).slice(0, 8),
    [activeCategory, properties]
  );
  const activeCategoryLabel = categoryTabs.find((tab) => tab.id === activeCategory)?.label || 'Spaces';

  const handleCardClick = (col) => {
    if (!col?.property_id) {
      navigate('/guest/browse');
      return;
    }
    navigate(getPropertyUrl(col));
  };

  const isXmas = useChristmas();

  const scroll = (dir) => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: dir === 'left' ? -360 : 360, behavior: 'smooth' });
    }
  };

  return (
    <section className="relative w-full overflow-hidden bg-white py-10 md:py-12">
      <div className="relative z-10 mx-auto w-full max-w-[1216px] px-4 md:px-8">
        <ScrollReveal duration="duration-[800ms]">
          <div className="relative left-1/2 mb-10 w-screen -translate-x-1/2 overflow-hidden bg-[#F8F3E8] py-10 md:mb-12 md:py-12">
            {isXmas && <GiftsBackdrop />}
            <div className="relative z-10 mx-auto w-full max-w-[1216px] px-4 md:px-8">
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2 className="font-serif-hero text-[20px] md:text-[28px] font-semibold text-[#1E1E1E]">
                Discover Our Collection
              </h2>
              <div className="hidden items-center gap-4 text-charcoal md:flex">
                <button
                  onClick={() => scroll('left')}
                  className="p-1 text-charcoal/45 transition-colors hover:text-charcoal"
                  aria-label="Previous collection"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  onClick={() => scroll('right')}
                  className="p-1 text-charcoal transition-colors hover:text-terracotta"
                  aria-label="Next collection"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="overflow-hidden">
              <div
                ref={sliderRef}
                className="flex snap-x gap-5 overflow-x-auto pb-3 scroll-smooth no-scrollbar"
              >
                {PREMIUM_COLLECTIONS.map((col) => (
                  <div
                    key={col.id}
                    onClick={() => {
                      if (col.id === 'hilltop-retreats') {
                        // Keep this collection distinct from the general villas
                        // catalogue: Signature Series contains only premium villas.
                        navigate('/guest/browse?signature=true');
                        return;
                      }
                      if (col.id === 'commercial-spaces') { navigate('/guest/browse?category=commercial'); return; }
                      navigate(getSeoUrlForFilters({ category: col.query, property_type: col.property_type }));
                    }}
                    className="group relative aspect-[3/4] w-[220px] min-w-[220px] snap-start cursor-pointer overflow-hidden rounded-xl shadow-sm transition-all duration-500 hover:shadow-lg md:w-[250px] md:min-w-[250px] bg-stone-800"
                  >
                    <img
                      src={col.image}
                      alt={col.label}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/5 transition-opacity duration-300 group-hover:from-black/90" />
                    <span className="absolute right-4 top-4 z-10 text-xl leading-none text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">↗</span>
                    <div className="absolute inset-0 z-10 flex flex-col justify-end p-5 md:p-4">
                      <h3 className="font-serif-hero whitespace-nowrap text-[13px] font-semibold leading-none text-white transition-transform duration-300 group-hover:-translate-y-1 md:text-[15px]">
                        {col.label}
                      </h3>
                      <div className="max-h-0 overflow-hidden opacity-0 transition-all duration-300 ease-out group-hover:mt-2 group-hover:max-h-12 group-hover:opacity-100">
                        <p className="text-[10px] font-medium leading-snug text-white/90 md:text-[11px]">
                          {col.subtitle}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          </div>
        </ScrollReveal>

        <ScrollReveal duration="duration-[1000ms]" delay={120}>
          <div>
            <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <h3 className="font-serif-hero text-[20px] md:text-[28px] font-semibold text-[#1E1E1E]">
                  Available This Weekend
                </h3>
                <div className="mt-4 flex flex-wrap items-center gap-5 border-b border-black/10 pb-2 text-sm font-medium text-slate-500">
                  {cityTabs.map((tab) => {
                    const isActive = activeCity === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          if (tab === 'Discover All') {
                            navigate('/guest/browse');
                            return;
                          }
                          setActiveCity(tab);
                        }}
                        className={`relative pb-2 transition-colors ${
                          isActive ? 'text-charcoal' : 'hover:text-charcoal'
                        }`}
                      >
                        {tab}
                        {isActive ? (
                          <span className="absolute inset-x-0 -bottom-[9px] h-[2px] rounded-full bg-charcoal" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Navigation Arrows */}
              <div className="hidden md:flex space-x-2 pb-2">
                <button onClick={() => scrollSlider('left', 'slider-getaway')} className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50 hover:border-gray-300 transition text-gray-500 hover:text-charcoal cursor-pointer shadow-sm bg-white" aria-label="Previous getaway">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button onClick={() => scrollSlider('right', 'slider-getaway')} className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50 hover:border-gray-300 transition text-gray-500 hover:text-charcoal cursor-pointer shadow-sm bg-white" aria-label="Next getaway">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="-ml-2 overflow-hidden">
            <div
              id="slider-getaway"
              className="flex snap-x gap-5 overflow-x-auto pb-5 pl-2 pr-4 scroll-pl-2 scroll-pr-4 scroll-smooth no-scrollbar"
            >
              {filteredAvailable.map((item, index) => {
                const price = Math.round(Number(
                  item.display_price_per_night ??
                  item.customer_price_per_night ??
                  item.price_per_night ??
                  item.price ??
                  0
                ));
                return (
                  <div
                    key={item.property_id || `${item.title}-${index}`}
                    className="relative w-[250px] min-w-[250px] snap-start md:w-[280px] md:min-w-[280px]"
                  >
                  <article
                    className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm transition-shadow duration-500 hover:shadow-lg"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleCardClick(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleCardClick(item);
                        }
                      }}
                      className="flex h-full flex-col text-left"
                    >
                      <PropertyImageCarousel
                        item={item}
                        className="aspect-[16/10]"
                        imageClassName="group-hover:scale-[1.04]"
                      >

                        <div className="absolute right-3 top-3 z-10">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleWishlistToggle(item.property_id);
                            }}
                            className="flex h-8 w-8 items-center justify-center text-white drop-shadow-md transition hover:scale-105 hover:text-red-300"
                            aria-label="Toggle wishlist"
                          >
                            <Heart className={`h-5 w-5 ${wishlist.includes(item.property_id) ? 'fill-red-500 text-red-500' : ''}`} />
                          </button>
                        </div>
                        <RatingCorner rating={item.rating} />
                      </PropertyImageCarousel>
                      <div className="flex flex-1 flex-col p-3.5">
                        <h3 className="font-sans line-clamp-1 text-[16px] font-semibold leading-tight text-charcoal">
                          {item.title}
                        </h3>
                        <p className="mt-2 flex items-center gap-1 text-[12px] font-medium text-slate-600">
                          <MapPin className="h-3.5 w-3.5 text-slate-500" />
                          <span>{item.city || 'Maharashtra'}{item.state ? `, ${item.state}` : ''}</span>
                        </p>
                        <p className="mt-2 text-[11px] text-slate-600">
                          {cardFacts(item).map((fact, i) => (
                            <React.Fragment key={fact}>
                              {i > 0 && <span className="mx-2 text-slate-300">✦</span>}
                              {fact}
                            </React.Fragment>
                          ))}
                        </p>
                        <div className="flex-1" />
                        <div className="mt-3 border-t border-slate-100 pt-3">
                          <div className="flex items-end justify-between gap-3">
                            <div>
                              {item.has_units && <p className="mb-0.5 text-[11px] font-medium text-slate-500">Starting from</p>}
                              <p className="text-[20px] font-bold tracking-tight text-charcoal">
                                ₹{price.toLocaleString('en-IN')}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-500">Per {cardPriceUnit(item).charAt(0).toUpperCase() + cardPriceUnit(item).slice(1)} + Taxes</p>
                            </div>
                            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-charcoal transition-transform duration-300 group-hover:translate-x-1">
                              <ArrowRight className="h-4 w-4" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                  <CardBadges type={item.property_type || item.type || 'stay'} />
                  <BestRatedTag />
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        </ScrollReveal>

        <ScrollReveal duration="duration-[800ms]" delay={80}>
          <div className="my-8 md:my-10">
            <div className={`relative overflow-hidden rounded-2xl px-5 py-5 shadow-sm md:px-8 md:py-4 ${activePartner.surface}`}>
              <div className="relative z-10 grid items-center gap-5 md:grid-cols-[210px_minmax(0,1fr)_auto] md:gap-8">
                <div className="flex h-[58px] items-center justify-center overflow-hidden md:h-[70px]">
                  <img src={activePartner.logo} alt={activePartner.name} className={`h-full max-w-full object-contain transition-transform ${activePartner.logoBlend} ${activePartner.logoScale}`} />
                </div>
                <div className="text-left">
                  <p className={`mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${activePartner.muted}`}>Our partner</p>
                  <p className={`text-[18px] font-semibold leading-tight md:text-[22px] ${activePartner.text}`}>{activePartner.headline}</p>
                  <p className={`mt-1 text-[12px] leading-relaxed md:text-[13px] ${activePartner.muted}`}>{activePartner.subline}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/guest/browse?search=${encodeURIComponent(activePartner.search)}`)}
                  className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-[12px] font-semibold transition md:px-5 ${activePartner.button}`}
                >
                  Explore spaces <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="relative z-10 mt-4 flex items-center justify-center gap-1.5 md:absolute md:bottom-3 md:right-5 md:mt-0">
                {NASHIK_PARTNER_STRIPS.map((partner, index) => (
                  <button
                    key={partner.name}
                    type="button"
                    onClick={() => setActivePartnerStrip(index)}
                    aria-label={`Show ${partner.name}`}
                    className={`h-1.5 rounded-full transition-all ${index === activePartnerStrip ? 'w-5 bg-current opacity-100' : 'w-1.5 bg-current opacity-35 hover:opacity-70'} ${activePartner.text}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal duration="duration-[900ms]" delay={100}>
          <div className="mt-8 md:mt-10">
            <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <h3 className="font-serif-hero text-[20px] font-semibold text-[#1E1E1E] md:text-[28px]">Explore Spaces</h3>
                <div className="mt-4 flex flex-wrap items-center gap-5 border-b border-black/10 pb-2 text-sm font-medium text-slate-500">
                  {categoryTabs.map((tab) => {
                    const isActive = activeCategory === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveCategory(tab.id)}
                        className={`relative pb-2 transition-colors ${isActive ? 'text-charcoal' : 'hover:text-charcoal'}`}
                      >
                        {tab.label}
                        {isActive ? <span className="absolute inset-x-0 -bottom-[9px] h-[2px] rounded-full bg-charcoal" /> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="hidden space-x-2 pb-2 md:flex">
                <button onClick={() => scrollSlider('left', 'slider-explore-spaces')} className="grid h-11 w-11 place-items-center rounded-full border border-gray-200 text-gray-500 transition hover:bg-gray-50 hover:text-charcoal" aria-label="Previous spaces"><ChevronLeft className="h-4 w-4" /></button>
                <button onClick={() => scrollSlider('right', 'slider-explore-spaces')} className="grid h-11 w-11 place-items-center rounded-full border border-gray-200 text-gray-500 transition hover:bg-gray-50 hover:text-charcoal" aria-label="Next spaces"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
            <div id="slider-explore-spaces" className="-ml-2 flex snap-x gap-6 overflow-x-auto pb-4 pl-2 pr-4 scroll-pl-2 scroll-pr-4 scroll-smooth no-scrollbar">
              {filteredCollections.map((item, index) => (
                <ShowcaseCard key={item.property_id || index} item={item} navigate={navigate} wishlist={wishlist} handleWishlistToggle={handleWishlistToggle} />
              ))}
              <div className="flex shrink-0 self-stretch items-center px-1">
                <button
                  type="button"
                  onClick={() => navigate(`/guest/browse?category=${activeCategory}`)}
                  className="rounded-full border border-slate-300/90 bg-transparent px-4 py-2 text-sm font-semibold text-charcoal transition hover:border-charcoal hover:bg-slate-50"
                  aria-label={`View all ${activeCategoryLabel}`}
                >
                  View all <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
            </div>
        </ScrollReveal>
      </div>
    </section>
  );
};

const LandingPage = () => {
  const campaignOffer = useCampaignOffer();
  const isXmas = useChristmas();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const exploreMenuCloseTimerRef = React.useRef(null);
  const moreMenuCloseTimerRef = React.useRef(null);
  const landingSearchRef = React.useRef(null);
  const RECENT_LOCATION_STORAGE_KEY = 'xspace_recent_location_searches';
  const handleSignOut = () => {
    logout();
    navigate('/');
  };
  const [locationQuery, setLocationQuery] = useState('');
  const [recentLocationSearches, setRecentLocationSearches] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('xspace_recent_location_searches') || '[]');
      return Array.isArray(stored) ? stored.slice(0, 5) : [];
    } catch (error) {
      return [];
    }
  });
  const [searchCategory, setSearchCategory] = useState('residential');
  const [isExplicitCategorySelected, setIsExplicitCategorySelected] = useState(false);
  const [nearbyHub, setNearbyHub] = useState('Nashik');
  const [isDetectingNearby, setIsDetectingNearby] = useState(false);
  const [selectedSearchCity, setSelectedSearchCity] = useState('');
  const [selectedSearchProperty, setSelectedSearchProperty] = useState(null);
  const [googlePlaceSuggestions, setGooglePlaceSuggestions] = useState([]);
  const [isGooglePlacesLoading, setIsGooglePlacesLoading] = useState(false);
  const [searchPromptIndex, setSearchPromptIndex] = useState(0);

  const [activeDropdown, setActiveDropdown] = useState(null);
  const [guestCounts, setGuestCounts] = useState({ adults: 2, children: 0, infants: 0 });
  const [dates, setDates] = useState({ checkIn: '', checkOut: '' });
  const [landingCalendarOpen, setLandingCalendarOpen] = useState(false);
  const [landingCalendarAnchor, setLandingCalendarAnchor] = useState('checkIn');

  // only one search popup at a time: opening the location list or the guest picker closes the calendar
  useEffect(() => {
    if (activeDropdown) setLandingCalendarOpen(false);
  }, [activeDropdown]);

  useEffect(() => {
    if (!activeDropdown && !landingCalendarOpen) return undefined;

    const closeOnOutsidePointerDown = (event) => {
      if (landingSearchRef.current?.contains(event.target)) return;
      setActiveDropdown(null);
      setLandingCalendarOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsidePointerDown, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointerDown, true);
  }, [activeDropdown, landingCalendarOpen]);

  const totalGuests = (guestCounts.adults || 0) + (guestCounts.children || 0);

  const handleSearchSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const city = locationQuery.trim();
    const category = searchCategory && searchCategory !== 'all' ? searchCategory : '';
    const cleanUrl = getSeoUrlForFilters({
      city,
      category,
      check_in: dates.checkIn,
      check_out: dates.checkOut,
      guests: String(totalGuests)
    });
    navigate(cleanUrl);
  };

  const nearbyDestinations = React.useMemo(() => {
    return CURATED_DESTINATION_ROWS.flat();
  }, []);

  const openDestinationProperties = (destination) => {
    const destinationName = typeof destination === 'string' ? destination : destination.name;
    const category = isExplicitCategorySelected && searchCategory && searchCategory !== 'all' ? searchCategory : '';
    const cleanUrl = getSeoUrlForFilters({
      city: destinationName,
      category
    });
    navigate(cleanUrl);
  };

  const todayISO = React.useMemo(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);
  const [activeCategory, setActiveCategory] = useState('residential');
  const [properties, setProperties] = useState({
    residential: [],
    commercial: [],
    event_venue: []
  });
  const [signatureProperties, setSignatureProperties] = useState([]);
  const [siteStats, setSiteStats] = useState(null);

  useEffect(() => {
    let cancelled = false;
    propertyAPI.getPublicStats()
      .then((res) => { if (!cancelled) setSiteStats(res.data || null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const minSignaturePrice = useMemo(() => {
    if (!signatureProperties || signatureProperties.length === 0) return 50000;
    const prices = signatureProperties
      .map((p) => Number(p.display_price_per_night ?? p.customer_price_per_night ?? p.price_per_night ?? p.price ?? 0))
      .filter((p) => p > 0);
    return prices.length > 0 ? Math.min(...prices) : 50000;
  }, [signatureProperties]);
  const [loading, setLoading] = useState(true);
  const [showHowItWorksModal, setShowHowItWorksModal] = useState(false);

  const [footerPopup, setFooterPopup] = useState(null);
  const [cmsContent, setCmsContent] = useState(null);
  const [selectedPost, setSelectedPost] = useState(null);
  const [activeVideo, setActiveVideo] = useState(0);
  const [prevVideo, setPrevVideo] = useState(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [activeBlog, setActiveBlog] = useState(0);
  const [recentlyVisitedProperties, setRecentlyVisitedProperties] = useState(() => prepareRecentPropertyPrices(getRecentlyVisitedProperties()));
  const [isNavScrolled, setIsNavScrolled] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [stickyPill, setStickyPill] = useState(false);
  const [isExploreMenuOpen, setIsExploreMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [activeExploreTab, setActiveExploreTab] = useState(EXPLORE_MENU_TABS[0]?.key || 'nashik');
  const [exploreData, setExploreData] = useState(null);
  const [exploreMoreOpen, setExploreMoreOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [allRes, ...hubRes] = await Promise.all([
          propertyAPI.searchProperties({ limit: 1000 }),
          ...EXPLORE_HUB_CITIES.map((city) => propertyAPI.searchProperties({ city, limit: 200 })),
        ]);
        const hubListings = {};
        EXPLORE_HUB_CITIES.forEach((city, index) => { hubListings[city] = hubRes[index]?.data?.properties || []; });
        if (!cancelled) setExploreData({ all: allRes?.data?.properties || [], hubs: hubListings });
      } catch (error) {
        // Keep the built-in menu when the live data can't be loaded.
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const exploreTabs = useMemo(() => {
    if (!exploreData || !exploreData.all.length) return EXPLORE_MENU_TABS;
    const tabs = buildDynamicExploreTabs(exploreData.all, exploreData.hubs);
    return tabs.length > 1 ? tabs : EXPLORE_MENU_TABS;
  }, [exploreData]);
  const [isMobileExploreOpen, setIsMobileExploreOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);

  const scrollToSlide = (containerId, index) => {
    const container = document.getElementById(containerId);
    if (container && container.children[index]) {
      const child = container.children[index];
      const leftOffset = child.offsetLeft - container.offsetLeft - (window.innerWidth < 768 ? 16 : 32);
      container.scrollTo({ left: leftOffset, behavior: 'smooth' });
    }
  };

  const activeExploreMenu = exploreTabs.find((tab) => tab.key === activeExploreTab) || exploreTabs[0];
  const activeMobileExploreMenu = activeExploreMenu;

  const handleExploreNavigate = (params) => {
    if (params && params.path) {
      navigate(params.path);
      setIsExploreMenuOpen(false);
      return;
    }
    const searchParams = new URLSearchParams();
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value) searchParams.set(key, value);
    });
    navigate(`/guest/browse?${searchParams.toString()}`);
    setIsExploreMenuOpen(false);
  };

  const openExploreMenu = () => {
    if (exploreMenuCloseTimerRef.current) {
      clearTimeout(exploreMenuCloseTimerRef.current);
      exploreMenuCloseTimerRef.current = null;
    }
    window.dispatchEvent(new CustomEvent('xs-nav-open', { detail: 'explore' }));
    setIsExploreMenuOpen(true);
  };

  React.useEffect(() => {
    const closeWhenOtherOpens = (event) => {
      if (event.detail === 'explore') return;
      if (exploreMenuCloseTimerRef.current) clearTimeout(exploreMenuCloseTimerRef.current);
      setIsExploreMenuOpen(false);
    };
    window.addEventListener('xs-nav-open', closeWhenOtherOpens);
    return () => window.removeEventListener('xs-nav-open', closeWhenOtherOpens);
  }, []);

  const closeExploreMenuWithDelay = () => {
    if (exploreMenuCloseTimerRef.current) {
      clearTimeout(exploreMenuCloseTimerRef.current);
    }
    exploreMenuCloseTimerRef.current = setTimeout(() => {
      setIsExploreMenuOpen(false);
    }, 260);
  };

  const openMoreMenu = () => {
    if (moreMenuCloseTimerRef.current) {
      clearTimeout(moreMenuCloseTimerRef.current);
      moreMenuCloseTimerRef.current = null;
    }
    window.dispatchEvent(new CustomEvent('xs-nav-open', { detail: 'more' }));
    setIsMoreMenuOpen(true);
  };

  const closeMoreMenuWithDelay = () => {
    if (moreMenuCloseTimerRef.current) clearTimeout(moreMenuCloseTimerRef.current);
    moreMenuCloseTimerRef.current = setTimeout(() => setIsMoreMenuOpen(false), 180);
  };

  useEffect(() => {
    const closeWhenOtherOpens = (event) => {
      if (event.detail === 'more') return;
      if (moreMenuCloseTimerRef.current) clearTimeout(moreMenuCloseTimerRef.current);
      setIsMoreMenuOpen(false);
    };
    window.addEventListener('xs-nav-open', closeWhenOtherOpens);
    return () => {
      window.removeEventListener('xs-nav-open', closeWhenOtherOpens);
      if (moreMenuCloseTimerRef.current) clearTimeout(moreMenuCloseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exploreMenuCloseTimerRef.current) {
        clearTimeout(exploreMenuCloseTimerRef.current);
      }
    };
  }, []);

  const handleSliderScroll = (e, indexSetter) => {
    const container = e.target;
    const children = container.children;
    if (!children || children.length === 0) return;
    
    let closestIndex = 0;
    let minDistance = Infinity;
    const containerLeft = container.scrollLeft + container.offsetLeft;
    
    for (let i = 0; i < children.length; i++) {
      const childLeft = children[i].offsetLeft;
      const distance = Math.abs(childLeft - containerLeft);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = i;
      }
    }
    indexSetter(closestIndex);
  };

  const heroSlides = React.useMemo(() => {
    // The festive first slide is fully built into the page for all of December.
    // Nothing here comes from the admin panel or the offer.
    if (isXmas) {
      return [{
        src: '/assets/hero/christmas-fireside.webp',
        mobilePosition: 'center center',
        duration: 14000,
        title: 'Christmas Stays for the Whole Family',
        subtitle: 'Celebrate Christmas with family at a cosy stay.'
      }, ...DEFAULT_HERO_SLIDES];
    }
    return DEFAULT_HERO_SLIDES;
  }, [isXmas]);

  const [currentHeroSlide, setCurrentHeroSlide] = useState(0);
  const [loadedHeroSlides, setLoadedHeroSlides] = useState(() => new Set([0]));

  React.useEffect(() => {
    setCurrentHeroSlide(0);
    setLoadedHeroSlides(new Set([0]));
  }, [heroSlides]);

  // phones: keep every hero title on one line by shrinking the font only as much as the longest titles need
  const heroTitleRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const el = heroTitleRef.current;
    if (!el) return undefined;
    const fit = () => {
      el.style.fontSize = '';
      if (window.innerWidth >= 768 || el.scrollWidth <= el.clientWidth) return;
      const base = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = `${Math.max(12, (base * el.clientWidth) / el.scrollWidth - 0.3)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [currentHeroSlide]);

  const loadedHeroRef = React.useRef(loadedHeroSlides);
  loadedHeroRef.current = loadedHeroSlides;

  // When the slide list changes (the Christmas slide arrives with the live offer), start again from slide 1.
  React.useEffect(() => {
    setCurrentHeroSlide(0);
    setLoadedHeroSlides(new Set([0]));
    heroElapsedRef.current = 0;
  }, [heroSlides.length]);

  // Every slide stays 5 seconds, unless it asks for longer with `duration` (the Christmas slide does).
  const heroSlidesRef = React.useRef(heroSlides);
  heroSlidesRef.current = heroSlides;
  const heroElapsedRef = React.useRef(0);
  React.useEffect(() => { heroElapsedRef.current = 0; }, [currentHeroSlide]);
  React.useEffect(() => {
    const timer = setInterval(() => {
      heroElapsedRef.current += 500;
      setCurrentHeroSlide((prev) => {
        const wait = heroSlidesRef.current[prev]?.duration || 5000;
        if (heroElapsedRef.current < wait) return prev;
        const next = (prev + 1) % heroSlidesRef.current.length;
        return loadedHeroRef.current.has(next) ? next : prev;
      });
    }, 500);
    return () => clearInterval(timer);
  }, []);

  React.useEffect(() => {
    const nextIndex = (currentHeroSlide + 1) % heroSlides.length;
    if (loadedHeroSlides.has(nextIndex)) return undefined;

    let image;
    const timer = window.setTimeout(() => {
      image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        setLoadedHeroSlides((loaded) => {
          const nextLoaded = new Set(loaded);
          nextLoaded.add(nextIndex);
          return nextLoaded;
        });
      };
      image.src = heroSlides[nextIndex].src;
    }, currentHeroSlide === 0 ? 1200 : 0);

    return () => {
      window.clearTimeout(timer);
      if (image) image.onload = null;
    };
  }, [currentHeroSlide, loadedHeroSlides, heroSlides]);

  const [lang, setLang] = useState(localStorage.getItem('preferredLanguage') || 'en');
  const [currentPromoSlide, setCurrentPromoSlide] = useState(0);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setCurrentPromoSlide((prev) => (prev === 0 ? 1 : 0));
    }, 5500);
    return () => clearInterval(timer);
  }, []);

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
      return updated;
    });
  };

  const handleShareWhatsApp = (property) => {
    const slug = getPropertySlug(property);
    const url = `${window.location.origin}/property/${slug}`;
    const text = `Check out this amazing property *${property.title}* in *${property.city}* on X-Space360:\n${url}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const t = (key) => {
    return TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key;
  };
  const footerData = { ...DEFAULT_FOOTER_DATA, ...(cmsContent?.footer || {}) };
  const legalData = { ...footerData, ...(cmsContent?.legal_terms || {}) };
  
  const expectedFooterHeadings = ['For Guests', 'For Hosts', 'Company', 'Support'];
  const cmsFooterSections = Array.isArray(footerData.footer_sections)
    ? footerData.footer_sections.filter(Boolean)
    : [];
  const hasCompleteFooterStructure = expectedFooterHeadings.every((heading) =>
    cmsFooterSections.some(
      (section) => section?.heading?.trim().toLowerCase() === heading.toLowerCase()
    )
  );
  const rawSections = hasCompleteFooterStructure
    ? cmsFooterSections
    : DEFAULT_FOOTER_DATA.footer_sections;

  const footerSections = expectedFooterHeadings.map((heading, index) => {
    const rawSection = rawSections.find(section => section?.heading?.toLowerCase() === heading.toLowerCase())
      || DEFAULT_FOOTER_DATA.footer_sections[index];
    const section = rawSection || {};
    return {
      ...section,
      heading: (!section.heading || /^Section\s+\d+$/i.test(section.heading))
        ? expectedFooterHeadings[index] || `Section ${index + 1}`
        : section.heading,
      items: Array.isArray(section.items) && section.items.length
        ? section.items.filter(Boolean).map(item => ({
          label: item.label || '',
          action_type: item.action_type || 'link',
          link: item.link || '',
          text: item.text || '',
        }))
        : []
    };
  });

  const footerLegalItems = [
    ...(legalData.privacy_text ? [{ label: legalData.privacy_label || 'Privacy Policy', action_type: 'text', link: '', text: legalData.privacy_text }] : []),
    ...(legalData.terms_text ? [{ label: legalData.terms_label || 'Terms & Conditions', action_type: 'text', link: '', text: legalData.terms_text }] : []),
    ...(legalData.refund_text ? [{ label: legalData.refund_label || 'Cancellation & Refund Policy', action_type: 'text', link: '', text: legalData.refund_text }] : []),
    ...(Array.isArray(legalData.custom_policies)
      ? legalData.custom_policies
          .filter(policy => policy?.status === 'Active' && policy?.text)
          .filter(policy => Array.isArray(policy.placements) ? policy.placements.includes('landing_footer') : true)
          .map(policy => ({ label: policy.label || policy.title || 'Legal Policy', action_type: 'text', link: '', text: policy.text }))
      : []),
  ];
  const defaultLandingBlogPosts = [
    {
      id: 'p1',
      slug: 'what-is-short-term-rental',
      title: 'What Should You Check Before Booking a Short-Term Rental?',
      excerpt: 'Need a place to stay for a few days without booking a hotel? A short-term rental could be the best choice. Learn what to check before booking.',
      date: '19 September 2026',
      author: 'STR Insights Desk',
      img: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&q=80&w=800',
      read_time: '5 min read'
    },
    {
      id: 'p2',
      slug: 'the-future-of-short-term-rentals-in-india',
      title: 'The Future of Short-Term Rentals in India',
      excerpt: 'How shifting preferences and hybrid work models are driving growth in STR spaces.',
      date: '10 June 2026',
      author: 'Amit Sharma',
      img: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=80&w=800',
      read_time: '6 min read'
    },
    {
      id: 'p3',
      slug: 'design-tips-to-maximize-your-property-yield',
      title: 'Design Tips to Maximize Your Property Yield',
      excerpt: 'Curate your space to appeal to high-end travelers with styling and amenity upgrades.',
      date: '05 June 2026',
      author: 'Neha Patel',
      img: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&q=80&w=800',
      read_time: '5 min read'
    },
    {
      id: 'p4',
      slug: 'top-5-weekend-escapes-near-mumbai-and-nashik',
      title: 'Top 5 Weekend Escapes Near Mumbai & Nashik',
      excerpt: 'Explore the most beautiful villa retreats and holiday home collections for your next vacation.',
      date: '28 May 2026',
      author: 'Vikram Singh',
      img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&q=80&w=800',
      read_time: '7 min read'
    }
  ];
  const cmsLandingBlogPosts = Array.isArray(cmsContent?.blog?.posts)
    ? cmsContent.blog.posts
        .filter(post => post?.is_active !== false)
        .slice(0, 4)
        .map((post, idx) => {
          const fallbackImg = FALLBACK_BLOG_IMAGES[idx % FALLBACK_BLOG_IMAGES.length];
          return {
            id: post.id || post.slug || `blog-post-${idx}`,
            slug: post.slug || post.id,
            title: post.title || 'Untitled',
            excerpt: post.excerpt || '',
            content: post.content || '',
            date: post.date || 'June 2026',
            author: post.author || 'X-Space360 Desk',
            img: post.image_url || post.imageUrl || post.img || post.featuredImage || fallbackImg,
            read_time: post.readTime || post.read_time || '5 min read'
          };
        })
    : [];
  const landingBlogPosts = cmsContent?.blog ? cmsLandingBlogPosts : defaultLandingBlogPosts;
  const footerDisplaySections = footerSections;
  const handleFooterLink = (url, fallbackUrl = '/') => {
    const target = url || fallbackUrl;
    if (target.startsWith('#')) {
      const el = document.querySelector(target);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    navigate(target);
  };

  const handleListSpaceClick = () => {
    navigate(user ? (footerData.host_link_1_url || '/host/list-property') : '/list-your-property');
  };

  const handleFooterSectionClick = (section = {}, item = {}) => {
    if (item.action_type === 'link' && item.link) {
      if (item.link === '/host/list-property' || item.link === '/list-your-property') {
        navigate(user ? '/host/list-property' : '/list-your-property');
      } else {
        handleFooterLink(item.link, '/');
      }
      return;
    }
    setFooterPopup({
      title: item.label || section.heading || 'X-Space360',
      text: item.text || 'Details will be updated soon.',
    });
  };

  React.useEffect(() => {
    const footerTarget = new URLSearchParams(window.location.search).get('footer');
    if (footerTarget !== 'safety-privacy') return;

    const safetyItem = footerDisplaySections
      .flatMap(section => section.items || [])
      .find(item => /^safety\s*&\s*privacy$/i.test(item.label || ''));

    if (safetyItem) {
      setFooterPopup({
        title: safetyItem.label,
        text: safetyItem.text || 'Safety and privacy details will be updated soon.',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmsContent]);

  React.useEffect(() => {
    const handleScroll = () => {
      setIsNavScrolled(window.scrollY > 24);
      setStickyPill(window.innerWidth < 1024 && window.scrollY > 330);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    let requestId = 0;
    const refreshRecentlyVisited = async () => {
      const currentRequest = ++requestId;
      const savedItems = getRecentlyVisitedProperties();
      setRecentlyVisitedProperties(prepareRecentPropertyPrices(savedItems));
      if (!savedItems.length) return;
      try {
        const response = await propertyAPI.searchProperties({ limit: 1000 });
        const refreshedItems = resolveRecentPropertyPrices(savedItems, response.data?.properties || []);
        if (!cancelled && currentRequest === requestId) {
          cacheRecentPropertyPrices(refreshedItems);
          setRecentlyVisitedProperties(refreshedItems);
        }
      } catch (error) {
        if (!cancelled && currentRequest === requestId) {
          setRecentlyVisitedProperties(prepareRecentPropertyPrices(savedItems));
        }
      }
    };
    refreshRecentlyVisited();
    window.addEventListener('storage', refreshRecentlyVisited);
    window.addEventListener(RECENTLY_VISITED_PROPERTIES_EVENT, refreshRecentlyVisited);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', refreshRecentlyVisited);
      window.removeEventListener(RECENTLY_VISITED_PROPERTIES_EVENT, refreshRecentlyVisited);
    };
  }, []);

  React.useEffect(() => {
    const fetchCMS = async () => {
      try {
        const response = await apiClient.get('/cms/landing-page');
        setCmsContent(response.data);
      } catch (err) {
        console.error("Failed to fetch CMS content:", err);
      }
    };
    fetchCMS();
  }, []);

  React.useEffect(() => {
    const fetchAllFeatured = async () => {
      setLoading(true);
      try {
        const cacheBust = Date.now();
        const [resRes, resComm, resEvent, resSig] = await Promise.all([
          propertyAPI.searchProperties({ category: 'residential', limit: 10, _t: cacheBust }),
          propertyAPI.searchProperties({ category: 'commercial', limit: 10, _t: cacheBust }),
          propertyAPI.searchProperties({ category: 'event_venue', limit: 10, _t: cacheBust }),
          propertyAPI.searchProperties({ property_type: 'villa', min_price: 50000, limit: 10, _t: cacheBust })
        ]);

        setProperties({
          residential: resRes.data.properties || [],
          commercial: resComm.data.properties || [],
          event_venue: resEvent.data.properties || []
        });
        setSignatureProperties(resSig.data.properties || []);
      } catch (err) {
        console.error("Failed to fetch featured properties:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchAllFeatured();
  }, []);

  const searchableProperties = useMemo(
    () => [...properties.residential, ...properties.commercial, ...properties.event_venue].filter(Boolean),
    [properties]
  );

  const locationCitySuggestions = useMemo(() => {
    const defaults = ['Nashik', 'Pune', 'Igatpuri', 'Trimbakeshwar', 'Alibaug', 'Karjat', 'Lonavala', 'Bhandardara', 'Goa'];
    const propertyCities = searchableProperties.map((property) => String(property.city || '').trim()).filter(Boolean);
    const query = locationQuery.trim().toLowerCase();
    return [...new Set([...defaults, ...propertyCities])]
      .filter((city) => !query || city.toLowerCase().includes(query))
      .slice(0, 6);
  }, [locationQuery, searchableProperties]);

  const localPropertySuggestions = useMemo(() => {
    const query = locationQuery.trim().toLowerCase();
    if (query.length < 2) return [];
    return searchableProperties
      .filter((property) => [property.title, property.city, property.address, property.locality]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)))
      .slice(0, 5);
  }, [locationQuery, searchableProperties]);

  const searchPrompts = useMemo(() => {
    const residentialCities = properties.residential.map((property) => String(property.city || '').trim()).filter(Boolean);
    const commercialCities = properties.commercial.map((property) => String(property.city || '').trim()).filter(Boolean);
    const eventCities = properties.event_venue.map((property) => String(property.city || '').trim()).filter(Boolean);
    const firstResidentialCity = residentialCities[0] || 'Nashik';
    const secondResidentialCity = residentialCities.find((city) => city !== firstResidentialCity) || 'Igatpuri';
    const firstCommercialCity = commercialCities[0] || 'Pune';
    const firstEventCity = eventCities[0] || 'Nashik';

    return [
      `Villas in ${firstResidentialCity}`,
      `Homestays in ${secondResidentialCity}`,
      `Event venues in ${firstEventCity}`,
      `Workspaces in ${firstCommercialCity}`,
      `Weekend stays near ${nearbyHub || 'Nashik'}`,
    ];
  }, [nearbyHub, properties]);

  const activeSearchPrompt = searchPrompts[searchPromptIndex % searchPrompts.length] || 'properties, villas and destinations';

  useEffect(() => {
    if (locationQuery.trim()) return undefined;
    const timer = window.setInterval(() => {
      setSearchPromptIndex((current) => (current + 1) % searchPrompts.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [locationQuery, searchPrompts.length]);

  useEffect(() => {
    const query = locationQuery.trim();
    if (activeDropdown !== 'location' || query.length < 2) {
      setGooglePlaceSuggestions([]);
      setIsGooglePlacesLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsGooglePlacesLoading(true);
      try {
        const placesLibrary = await loadGooglePlacesLibrary();
        if (!placesLibrary || cancelled) return;

        if (placesLibrary.AutocompleteSuggestion) {
          const response = await placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: query,
            includedRegionCodes: ['in'],
          });
          if (!cancelled) {
            setGooglePlaceSuggestions((response.suggestions || [])
              .map((suggestion) => suggestion.placePrediction)
              .filter(Boolean)
              .slice(0, 4)
              .map((place) => ({
                placeId: place.placeId,
                description: place.text?.toString?.() || place.mainText?.toString?.() || '',
                secondaryText: place.secondaryText?.toString?.() || 'Google Maps place',
              }))
              .filter((place) => place.description));
          }
        } else if (placesLibrary.AutocompleteService) {
          const service = new placesLibrary.AutocompleteService();
          service.getPlacePredictions(
            { input: query, componentRestrictions: { country: 'in' } },
            (predictions) => {
              if (!cancelled) {
                setGooglePlaceSuggestions((predictions || []).slice(0, 4).map((place) => ({
                  placeId: place.place_id,
                  description: place.description,
                  secondaryText: place.structured_formatting?.secondary_text || 'Google Maps place',
                })));
              }
            }
          );
        }
      } catch (error) {
        // Local cities and properties remain available if Maps is unavailable.
        if (!cancelled) setGooglePlaceSuggestions([]);
      } finally {
        if (!cancelled) setIsGooglePlacesLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeDropdown, locationQuery]);

  const handleSearch = () => {
    setActiveDropdown(null);
    setLandingCalendarOpen(false);
    if (selectedSearchProperty) {
      navigate(getPropertyUrl(selectedSearchProperty));
      return;
    }

    const totalGuests = guestCounts.adults + guestCounts.children;
    const typedLocation = locationQuery.trim();
    const city = selectedSearchCity || '';
    const recentSearch = city || typedLocation;
    if (recentSearch) {
      setRecentLocationSearches((current) => {
        const next = [recentSearch, ...current.filter((item) => item !== recentSearch)].slice(0, 5);
        localStorage.setItem(RECENT_LOCATION_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }
    const searchParams = new URLSearchParams();
    if (city) searchParams.set('city', city);
    else if (typedLocation) searchParams.set('search', typedLocation);
    if (searchCategory && searchCategory !== 'all') searchParams.set('category', searchCategory);
    if (dates.checkIn) searchParams.set('checkIn', dates.checkIn);
    if (dates.checkOut) searchParams.set('checkOut', dates.checkOut);
    searchParams.set('guests', totalGuests ? String(totalGuests) : '2');
    navigate(`/guest/browse?${searchParams.toString()}`);
  };

  const saveRecentLocation = React.useCallback((value) => {
    const cleaned = String(value || '').trim();
    if (!cleaned) return;
    setRecentLocationSearches((current) => {
      const next = [cleaned, ...current.filter((item) => item !== cleaned)].slice(0, 5);
      localStorage.setItem(RECENT_LOCATION_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const recentSearchItems = recentLocationSearches.length ? recentLocationSearches : ['Nashik', 'Igatpuri', 'Pune'];
  const openRecentSearch = (value) => {
    const query = String(value || '').trim();
    if (!query) return;
    const cityMatch = query.match(/\sin\s(.+)$/i);
    const city = cityMatch?.[1]?.trim() || query;
    const normalized = query.toLowerCase();
    const category = /villa|homestay|apartment|private house|residential/.test(normalized)
      ? 'residential'
      : /office|co-working|conference|commercial/.test(normalized)
        ? 'commercial'
        : /venue|banquet|wedding|rooftop|garden|event/.test(normalized)
          ? 'event_venue'
          : '';
    setActiveDropdown(null);
    setLandingCalendarOpen(false);
    if (['explore', 'property types', 'residential', 'commercial', 'event venues'].includes(normalized)) {
      const params = new URLSearchParams({ guests: String(totalGuests || 2) });
      if (category) params.set('category', category);
      navigate(`/guest/browse?${params.toString()}`);
      return;
    }
    setLocationQuery(city);
    setSelectedSearchCity(city);
    setSelectedSearchProperty(null);
    const params = new URLSearchParams({ city, guests: String(totalGuests || 2) });
    if (category) params.set('category', category);
    navigate(`/guest/browse?${params.toString()}`);
  };

  React.useEffect(() => {
    const rememberBrowseShortcut = (event) => {
      const target = event.target.closest('a, button');
      const label = target?.textContent?.replace(/\s+/g, ' ').trim() || '';
      const isBrowseLabel = /^(villas?|homestays?|apartments?|residential|commercial|event venues?|explore|property types|.+\sin\s.+)$/i.test(label);
      if (isBrowseLabel && label.length <= 48) saveRecentLocation(label);
    };

    document.addEventListener('click', rememberBrowseShortcut, true);
    return () => document.removeEventListener('click', rememberBrowseShortcut, true);
  }, [saveRecentLocation]);

  const handleShowNearbyLocations = () => {
    setActiveDropdown(null);
    // Nearby results should include every property category around the detected hub.
    setSearchCategory('all');
    setIsExplicitCategorySelected(false);

    const typedHub = findDestinationHubForQuery(locationQuery);
    if (typedHub) {
      setNearbyHub(typedHub);
      setLocationQuery(typedHub);
      setSelectedSearchCity(typedHub);
      saveRecentLocation(typedHub);
      return;
    }

    if (!navigator.geolocation) {
      setNearbyHub('Nashik');
      setLocationQuery('Nashik');
      setSelectedSearchCity('Nashik');
      saveRecentLocation('Nashik');
      return;
    }

    setIsDetectingNearby(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nearest = findNearestDestinationHub({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        const hub = nearest?.city || 'Nashik';
        setNearbyHub(hub);
        setLocationQuery(hub);
        setSelectedSearchCity(hub);
        saveRecentLocation(hub);
        setIsDetectingNearby(false);
      },
      () => {
        setNearbyHub('Nashik');
        setLocationQuery('Nashik');
        setSelectedSearchCity('Nashik');
        saveRecentLocation('Nashik');
        setIsDetectingNearby(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const LOCATIONS = [
    { name: 'Goa', img: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=100' },
    { name: 'Delhi', img: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=100' },
    { name: 'Nainital', img: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=100' },
    { name: 'Gurugram', img: 'https://images.unsplash.com/photo-1616843413587-9e3a37f7bbd8?w=100' },
    { name: 'Bengaluru', img: 'https://images.unsplash.com/photo-1596761303554-17ec789178d5?w=100' },
  ];

  const scrollSlider = (direction, id) => {
    const container = document.getElementById(id);
    if (container) {
      container.scrollBy({ left: direction === 'left' ? -350 : 350, behavior: 'smooth' });
    }
  };
  const renderPropertySlider = (sectionId, title, subtitle, IconComponent, categoryKey, items) => {
    const displayItems = items || [];

    return (
      <div className="relative mb-4 md:mb-6 group">
        {/* Header */}
        <div className="flex items-end justify-between mb-6 max-w-[1216px] mx-auto px-4 md:px-8 w-full">
          <div className="text-left">
            <h3 className="font-serif-hero text-[20px] md:text-[28px] font-semibold text-[#1E1E1E]">
              {title}
            </h3>
            <p className="text-gray-550 text-xs md:text-sm font-medium mt-1">{subtitle}</p>
          </div>
          
          {/* Navigation Arrows */}
          <div className="hidden md:flex space-x-2">
            <button onClick={() => scrollSlider('left', sectionId)} className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50 hover:border-gray-300 transition text-gray-500 hover:text-charcoal cursor-pointer shadow-sm" aria-label="Previous item">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => scrollSlider('right', sectionId)} className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50 hover:border-gray-300 transition text-gray-500 hover:text-charcoal cursor-pointer shadow-sm" aria-label="Next item">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        
        {/* Slider */}
        <div className="w-full max-w-[1216px] mx-auto relative px-4 md:px-8">
          <div id={sectionId} className="flex overflow-x-auto pb-4 pr-4 gap-6 no-scrollbar snap-x scroll-pr-4 scroll-smooth">
            {false && displayItems.map((item, index) => (
              <Link 
                key={item.property_id || index} 
                to={getPropertyUrl(item)}
                className="bg-transparent cursor-pointer transition-all duration-300 min-w-[240px] md:min-w-[280px] w-[240px] md:w-[280px] snap-start flex flex-col group/card flex-shrink-0"
              >
                <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden mb-3 bg-sand-200">
                  <img 
                    src={getPropertyCardImage(item)}
                    alt={item.title} 
                    loading="lazy"
                    decoding="async"
                    onError={({ currentTarget }) => {
                      currentTarget.onerror = null;
                      currentTarget.src = PROPERTY_IMAGE_FALLBACK;
                    }}
                    className="w-full h-full object-cover group-hover/card:scale-[1.03] transition duration-500" 
                  />
                  
                  {/* Right Actions (Wishlist like Airbnb) */}
                  <div className="absolute top-3 right-3 z-20 flex space-x-2">
                    <ShareDropdown property={item} align="right" />
                    <button aria-label="Toggle wishlist"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleWishlistToggle(item.property_id); }}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/95 backdrop-blur-md flex items-center justify-center shadow-sm hover:scale-[1.05] transition cursor-pointer text-charcoal hover:text-red-500"
                    >
                      <Heart className={`w-4 h-4 ${wishlist.includes(item.property_id) ? 'text-red-500 fill-red-500' : ''}`} />
                    </button>
                  </div>

                </div>

                <div className="flex-1 flex flex-col px-0.5">
                  <div className="flex justify-between items-start gap-2 mb-1">
                    <h4 className="font-semibold text-sm md:text-base text-charcoal line-clamp-1 group-hover/card:text-terracotta transition-colors">
                      {item.title}
                    </h4>
                    {item.rating > 0 && item.review_count > 0 && (
                      <span className="flex items-center text-xs font-semibold text-charcoal shrink-0">
                        <Star className="w-3.5 h-3.5 text-[#eab308] fill-current mr-1" />
                        {Number(item.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  
                  <p className="text-gray-550 text-xs font-medium mb-1 truncate" title={`${formatPropertyTypeLabel(item.type || item.property_type)} in ${formatAddress(item.address, item.city)}`}>
                    {formatPropertyTypeLabel(item.type || item.property_type) || 'Property'} in {formatAddress(item.address, item.city)}
                  </p>
                  
                  <div className="mt-auto flex items-baseline">
                    <span className="font-bold text-sm md:text-base text-charcoal">₹{Math.round(Number(item.display_price_per_night ?? item.customer_price_per_night ?? item.price_per_night ?? item.price ?? 0)).toLocaleString('en-IN')}</span>
                    <span className="text-gray-500 text-[10px] md:text-xs ml-1 font-normal">
                      &nbsp;/ {item.category === 'commercial' || item.category === 'event_venue'
                        ? (item.pricing_cycle === 'hourly' ? 'hour' : item.pricing_cycle === 'weekly' ? 'week' : item.pricing_cycle === 'monthly' ? 'month' : 'day')
                        : 'night'}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
            {displayItems.map((item, index) => (
              <RecentlyVisitedCard
                key={item.property_id || index}
                item={item}
                index={index}
                navigate={navigate}
                wishlist={wishlist}
                handleWishlistToggle={handleWishlistToggle}
              />
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="landing-page-container min-h-screen bg-white font-sans text-[#2A2A2A] overflow-x-hidden selection:bg-terracotta/20">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[99999] focus:bg-[#1A1A1A] focus:text-white focus:px-5 focus:py-3 focus:rounded-xl focus:shadow-elevated focus:font-bold focus:outline-none"
      >
        Skip to content
      </a>
      <SEO
        title="Short-Term Stays, Event Venues & Workspaces in Nashik"
        description="Discover villas, stays, event venues and workspaces in Nashik, Igatpuri, Trimbakeshwar and Bhandardara with X-Space360."
        path="/"
        appendSiteName={false}
        keywords={[
          "villa booking",
          "farmhouse booking",
          "workspace booking",
          "event venue booking",
          "X-Space360",
        ]}
        type="home"
        schema={homeSchema}
        breadcrumbs={[{ name: "Home", url: "/" }]}
      />
      {/* Navbar */}
      <nav
        className={`font-sans fixed top-0 left-0 right-0 w-full z-50 h-20 md:h-24 transition-[box-shadow,transform] duration-300 ${stickyPill ? 'max-lg:-translate-y-full' : ''} ${
          isNavScrolled
            ? 'bg-white/95 text-charcoal shadow-subtle backdrop-blur-xl'
            : 'text-white drop-shadow-sm'
        }`}
      >
        {/* the dark top fade follows the boxed hero width, so wide screens do not get a dark band over the white margins */}
        {!isNavScrolled && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-full max-w-[1600px] -translate-x-1/2 bg-gradient-to-b from-black/70 via-black/30 to-transparent" />
        )}
        <div className="max-w-[1440px] mx-auto w-full h-full relative z-10 flex justify-between items-center px-4 md:px-8">
          {/* Left Logo */}
          <div className="relative flex items-center cursor-pointer" onClick={() => navigate('/')}>
            {isXmas && <SantaHat />}
            <img
              src={isNavScrolled ? "/logo.png" : "/logo-white-text.png"}
              alt="X-Space360 Logo"
              className="h-8 md:h-10 w-auto object-contain transition-all duration-300"
            />
          </div>

          {/* Center Menu Links (Flat Style) */}
          <div className={`hidden lg:flex items-center space-x-1 font-sans font-medium text-[16px] tracking-normal transition-colors duration-300 ${isNavScrolled ? 'text-charcoal' : 'text-white/90'}`}>
            <Link
              to="/guest/browse"
              className="rounded-xl px-2.5 py-2.5 leading-[21px] hover:text-terracotta transition-colors duration-200"
            >
              Discover
            </Link>
            <div
              className="relative"
              onMouseEnter={openExploreMenu}
              onMouseLeave={closeExploreMenuWithDelay}
            >
              <button
                type="button"
                onClick={() => {
                  if (isExploreMenuOpen) {
                    setIsExploreMenuOpen(false);
                  } else {
                    openExploreMenu();
                  }
                }}
                className="flex items-center gap-1 rounded-xl px-2.5 py-2.5 leading-[21px] hover:text-terracotta transition-colors duration-200"
              >
                <span>Explore</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExploreMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isExploreMenuOpen && (
                <div
                  className="fixed left-1/2 -translate-x-1/2 top-[76px] before:absolute before:inset-x-0 before:-top-5 before:h-5 before:content-[''] w-[min(1120px,calc(100vw-32px))] rounded-[28px] bg-white border border-gray-200 shadow-elevated ring-1 ring-black/5 px-6 py-5 z-[999] text-gray-900"
                  onMouseEnter={openExploreMenu}
                  onMouseLeave={closeExploreMenuWithDelay}
                >
                  {(() => {
                    // One neat row: the first few cities, then "More" for the rest, then Places & Attractions.
                    const MAX_INLINE_TABS = 6;
                    const placesTab = exploreTabs.find((tab) => tab.key === 'places');
                    const cityTabs = exploreTabs.filter((tab) => tab.key !== 'places');
                    const inlineTabs = cityTabs.slice(0, MAX_INLINE_TABS);
                    const moreTabs = cityTabs.slice(MAX_INLINE_TABS);
                    const activeInMore = moreTabs.some((tab) => tab.key === activeExploreMenu?.key);
                    const tabClass = (isActive) => `relative whitespace-nowrap pb-3 text-[15px] font-medium transition-colors duration-200 ${isActive ? 'text-terracotta font-semibold' : 'text-gray-500 hover:text-terracotta'}`;
                    const renderTab = (tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onMouseEnter={() => setActiveExploreTab(tab.key)}
                        onClick={() => { openExploreMenu(); setActiveExploreTab(tab.key); }}
                        className={tabClass(activeExploreMenu?.key === tab.key)}
                      >
                        {tab.label}
                        {activeExploreMenu?.key === tab.key && <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-terracotta" />}
                      </button>
                    );
                    return (
                      <div className="border-b border-gray-200 px-3">
                        <div className="flex items-center justify-between gap-6">
                          {inlineTabs.map(renderTab)}
                          {moreTabs.length > 0 && (
                            <button type="button" onClick={() => setExploreMoreOpen((open) => !open)} className={`${tabClass(activeInMore || exploreMoreOpen)} inline-flex items-center gap-1`}>
                              More
                              <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${exploreMoreOpen || activeInMore ? 'rotate-180' : ''}`} />
                              {activeInMore && <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-terracotta" />}
                            </button>
                          )}
                          {placesTab && renderTab(placesTab)}
                        </div>
                        {moreTabs.length > 0 && (exploreMoreOpen || activeInMore) && (
                          <div className="flex flex-wrap gap-2 pb-4 pt-1">
                            {moreTabs.map((tab) => (
                              <button
                                key={tab.key}
                                type="button"
                                onMouseEnter={() => setActiveExploreTab(tab.key)}
                                onClick={() => { openExploreMenu(); setActiveExploreTab(tab.key); }}
                                className={`rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${activeExploreMenu?.key === tab.key ? 'border-terracotta bg-terracotta/10 text-terracotta' : 'border-gray-200 text-gray-600 hover:border-terracotta hover:text-terracotta'}`}
                              >
                                {tab.label.replace(/ Stays$/, '')}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="grid gap-0 pt-5" style={{ gridTemplateColumns: `repeat(${Math.max(3, activeExploreMenu?.columns?.length || 3)}, minmax(0, 1fr))` }}>
                    {activeExploreMenu?.columns?.map((column, columnIndex) => (
                      <div
                        key={`${activeExploreMenu.key}-column-${columnIndex}`}
                        className="px-4 first:pl-2 last:pr-2 border-r border-gray-100 last:border-r-0"
                      >
                        <div className="flex flex-col space-y-3">
                          {column.map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => handleExploreNavigate(item.params)}
                              className="text-left text-[15px] text-gray-500 hover:text-terracotta transition-colors duration-200"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <LanguageSelector showPropertyTypes />
            <div className="relative" onMouseEnter={openMoreMenu} onMouseLeave={closeMoreMenuWithDelay}>
              <button
                type="button"
                onClick={() => isMoreMenuOpen ? setIsMoreMenuOpen(false) : openMoreMenu()}
                className="flex items-center gap-1 rounded-xl px-2.5 py-2.5 leading-[21px] hover:text-terracotta transition-colors duration-200"
                aria-haspopup="menu"
                aria-expanded={isMoreMenuOpen}
              >
                <span>More</span>
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isMoreMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {isMoreMenuOpen && (
              <div className="absolute left-1/2 top-full z-[999] mt-3 w-52 -translate-x-1/2 rounded-2xl border border-gray-200 bg-white p-2 text-gray-900 shadow-elevated ring-1 ring-black/5 animate-scale-up before:absolute before:inset-x-0 before:-top-4 before:h-4 before:content-['']" onMouseEnter={openMoreMenu} onMouseLeave={closeMoreMenuWithDelay}>
                <Link to={user ? '/host/list-property' : '/list-your-property'} className="block rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 transition hover:bg-[#faf7f2] hover:text-terracotta">List Your Property</Link>
                <Link to="/blog" className="block rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 transition hover:bg-[#faf7f2] hover:text-terracotta">Blogs</Link>
                <Link to="/about-us" className="block rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 transition hover:bg-[#faf7f2] hover:text-terracotta">About Us</Link>
                <Link to="/support" className="block rounded-xl px-3 py-2.5 text-[15px] font-medium text-gray-700 transition hover:bg-[#faf7f2] hover:text-terracotta">Help &amp; Support</Link>
              </div>
              )}
            </div>
          </div>

          {/* Right Side Options */}
          <div className="hidden lg:flex items-center space-x-6">
            {/* Download App Button with APP badge and QR Scanner Popup */}
            <DownloadAppButton isNavScrolled={isNavScrolled} />

            {/* User/Profile Button */}
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigate('/dashboard')}
                  className={`w-10 h-10 rounded-full flex items-center justify-center border transition shadow-subtle ${
                    isNavScrolled
                      ? 'bg-gray-50 hover:bg-gray-100 text-charcoal border-gray-200'
                      : 'bg-white/25 hover:bg-white/35 text-white border-white/30'
                  }`}
                  title="Dashboard"
                >
                  <User className="w-4.5 h-4.5" />
                </button>
                <button
                  onClick={handleSignOut}
                  className="bg-terracotta hover:bg-terracotta/90 text-white font-sans font-semibold text-[14px] tracking-tight px-5 py-2.5 rounded-full transition shadow-premium"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigate('/login')}
                className={`w-10 h-10 rounded-full flex items-center justify-center border transition shadow-subtle ${
                  isNavScrolled
                    ? 'bg-gray-50 hover:bg-gray-100 text-charcoal border-gray-200'
                    : 'bg-white/25 hover:bg-white/35 text-white border-white/30'
                }`}
                title="Sign In"
              >
                <User className="w-4.5 h-4.5" />
              </button>
            )}
          </div>

          {/* Mobile Hamburger Icon */}
          <div className="lg:hidden flex items-center">
            <button aria-label="Open navigation menu" onClick={() => setIsMobileMenuOpen(true)} className={`${isNavScrolled ? 'text-charcoal' : 'text-white'} hover:text-terracotta transition p-2`}>
              <Menu className="w-8 h-8 drop-shadow-subtle" />
            </button>
          </div>
        </div>
      </nav>

      {/* Phones: once the hero is scrolled away, the search pill stays pinned at the top */}
      {stickyPill && (
        <div className="fixed inset-x-0 top-0 z-[60] bg-white/95 px-4 py-2.5 shadow-[0_6px_20px_rgba(20,20,20,0.08)] backdrop-blur animate-fade-in lg:hidden">
          <MobileSearchPill
            onOpen={() => setMobileSearchOpen(true)}
            value={{ query: locationQuery, checkIn: dates.checkIn, checkOut: dates.checkOut, guests: guestCounts.adults + guestCounts.children }}
          />
        </div>
      )}

      {/* Mobile menu: a drawer from the right, with an icon for every row */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end bg-black/45 animate-fade-in lg:hidden" onClick={() => setIsMobileMenuOpen(false)}>
          <aside className="flex h-full w-[86%] max-w-[360px] flex-col overflow-y-auto bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="bg-[#1f1f1f] px-5 pb-7 pt-5 text-white">
              <div className="flex justify-end">
                <button type="button" onClick={() => setIsMobileMenuOpen(false)} aria-label="Close menu" className="text-white/70 transition hover:text-white"><X className="h-6 w-6" /></button>
              </div>
              <div className="mt-3 flex items-center gap-4">
                <div className="grid h-12 w-12 place-items-center rounded-full bg-white text-charcoal"><User className="h-6 w-6" /></div>
                {!user ? (
                  <button type="button" onClick={() => { setIsMobileMenuOpen(false); navigate('/login'); }} className="rounded-xl border border-white/80 px-4 py-2 text-[14px] font-semibold">Login/Sign up</button>
                ) : (
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{user.full_name || user.name || 'Welcome'}</p>
                    <button type="button" onClick={() => { setIsMobileMenuOpen(false); navigate(user.role === 'guest' ? '/guest/bookings' : '/dashboard'); }} className="mt-1.5 rounded-xl border border-white/80 px-3.5 py-1.5 text-[13px] font-semibold">{user.role === 'guest' ? 'My Bookings' : 'Open Dashboard'}</button>
                  </div>
                )}
              </div>
            </div>

            <nav className="flex-1 px-5 py-1 text-charcoal">
              <DrawerRow icon={Compass} label="Discover" onClick={() => { setIsMobileMenuOpen(false); navigate('/guest/browse'); }} />

              <div className="border-b border-gray-100">
                <DrawerRow icon={MapPin} label="Explore" bare trailing={<ChevronDown className={`h-5 w-5 text-gray-500 transition-transform duration-200 ${isMobileExploreOpen ? 'rotate-180' : ''}`} />} onClick={() => setIsMobileExploreOpen((prev) => !prev)} />
                {isMobileExploreOpen && (
                  <div className="mb-3 space-y-4 rounded-[18px] border border-[#eee6d8] bg-[#faf7f2] px-4 py-4">
                    <div className="no-scrollbar flex gap-4 overflow-x-auto border-b border-[#e9dfcf] pb-3">
                      {exploreTabs.map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveExploreTab(tab.key)}
                          className={`whitespace-nowrap text-[15px] font-semibold transition ${activeExploreMenu?.key === tab.key ? 'text-charcoal underline underline-offset-8' : 'text-charcoal-muted'}`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="max-h-[300px] space-y-3 overflow-y-auto pr-1">
                      {activeMobileExploreMenu?.columns?.flat().map((item) => (
                        <button
                          key={`${activeMobileExploreMenu.key}-${item.label}`}
                          type="button"
                          onClick={() => { setIsMobileMenuOpen(false); setIsMobileExploreOpen(false); handleExploreNavigate(item.params); }}
                          className="block w-full text-left text-[15px] text-charcoal transition hover:text-terracotta"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 border-b border-gray-100 py-3.5">
                <Home className="h-5 w-5 shrink-0 text-charcoal" />
                <div className="min-w-0 flex-1"><LanguageSelector mode="inline" showPropertyTypes /></div>
              </div>

              <div className="border-b border-gray-100">
                <DrawerRow icon={Menu} label="More" bare trailing={<ChevronDown className={`h-5 w-5 text-gray-500 transition-transform duration-200 ${isMobileMoreOpen ? 'rotate-180' : ''}`} />} onClick={() => setIsMobileMoreOpen((prev) => !prev)} />
                {isMobileMoreOpen && (
                  <div className="mb-3 space-y-1 rounded-[18px] border border-[#eee6d8] bg-[#faf7f2] p-2">
                    <DrawerRow icon={Building2} label="List Your Property" onClick={() => { setIsMobileMenuOpen(false); setIsMobileMoreOpen(false); navigate(user ? '/host/list-property' : '/list-your-property'); }} />
                    <DrawerRow icon={ClipboardList} label="Blogs" onClick={() => { setIsMobileMenuOpen(false); setIsMobileMoreOpen(false); navigate('/blog'); }} />
                    <DrawerRow icon={UserCheck} label="About Us" onClick={() => { setIsMobileMenuOpen(false); setIsMobileMoreOpen(false); navigate('/about-us'); }} />
                    <DrawerRow icon={Headphones} label="Help & Support" onClick={() => { setIsMobileMenuOpen(false); setIsMobileMoreOpen(false); navigate('/support'); }} />
                  </div>
                )}
              </div>

              <a
                href={storeUrlForDevice()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-3 border-b border-gray-100 py-3.5 text-[16px] font-medium text-charcoal"
              >
                <Smartphone className="h-5 w-5 shrink-0" />
                <span className="flex-1">Download App</span>
                <span className="rounded-sm bg-[#ff4e6d] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">App</span>
              </a>

              {user ? (
                <>
                  {user.role === 'guest' ? (
                    <>
                      <DrawerRow icon={Calendar} label="My Bookings" onClick={() => { setIsMobileMenuOpen(false); navigate(user.role === 'host' ? '/host/bookings' : user.role === 'guest' ? '/guest/bookings' : '/dashboard'); }} />
                      <DrawerRow icon={Heart} label="Wishlist" onClick={() => { setIsMobileMenuOpen(false); navigate('/guest/browse?wishlist=1'); }} />
                      <DrawerRow icon={Headphones} label="Help & Support" onClick={() => { setIsMobileMenuOpen(false); navigate('/support'); }} />
                    </>
                  ) : (
                    <DrawerRow icon={User} label="Dashboard" onClick={() => { setIsMobileMenuOpen(false); navigate('/dashboard'); }} />
                  )}
                  <button type="button" onClick={() => { setIsMobileMenuOpen(false); handleSignOut(); }} className="mt-5 w-full rounded-xl bg-[#1f1f1f] py-3.5 text-center text-[15px] font-semibold text-white">Sign Out</button>
                </>
              ) : (
                <button type="button" onClick={() => { setIsMobileMenuOpen(false); navigate('/register/host'); }} className="mt-5 w-full rounded-xl bg-[#d9b233] py-3.5 text-center text-[15px] font-semibold text-white transition hover:bg-[#cda62b]">Become a Host</button>
              )}
            </nav>
          </aside>
        </div>
      )}

      {/* ===== PREMIUM SLIDING IMAGE HERO ===== */}
      <section className="relative w-full z-30 bg-white px-0 pt-0 pb-12 lg:pb-[84px]">
      <div className="relative mx-auto h-[360px] min-h-[360px] md:h-[580px] md:min-h-[580px] w-full max-w-[1600px] z-30 overflow-visible rounded-b-[28px] md:rounded-b-[36px]">
        
        {/* ── Background Sliding/Fading Images (Clipped with bottom rounded corners) ── */}
        <div className="absolute inset-0 z-0 h-full w-full transform-gpu overflow-hidden rounded-b-[28px] bg-[#181818] md:rounded-b-[36px]">
          {heroSlides.map((slide, index) => (
            <div 
              key={index}
              className="absolute inset-0 w-full h-full transition-opacity duration-1000 ease-in-out z-0"
              style={{
                backgroundImage: index === currentHeroSlide || loadedHeroSlides.has(index)
                  ? `url(${slide.src})`
                  : 'none',
                backgroundSize: 'cover',
                backgroundPosition: slide.mobilePosition || 'center',
                opacity: index === currentHeroSlide ? 1 : 0
              }}
            />
          ))}

          {/* ── 35% dark overlay ── */}
          <div className="absolute inset-0 bg-black/35 z-10 transition-opacity duration-1000" />
          {isXmas && <SnowFall count={55} />}

        </div>

        {/* ── Hero Slide Navigation Arrows (Floating Left & Right) ── */}
        <button
          type="button"
          onClick={() => setCurrentHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
          className="absolute left-2.5 md:left-6 top-[48%] md:top-1/2 -translate-y-1/2 z-30 hidden w-10 h-10 min-w-[40px] min-h-[40px] items-center justify-center rounded-full border border-white/40 bg-black/30 text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-white/20 md:flex md:h-11 md:w-11 cursor-pointer"
          aria-label="Previous hero slide"
        >
          <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
        </button>

        <button
          type="button"
          onClick={() => setCurrentHeroSlide((prev) => (prev + 1) % heroSlides.length)}
          className="absolute right-2.5 md:right-6 top-[48%] md:top-1/2 -translate-y-1/2 z-30 hidden w-10 h-10 min-w-[40px] min-h-[40px] items-center justify-center rounded-full border border-white/40 bg-black/30 text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-white/20 md:flex md:h-11 md:w-11 cursor-pointer"
          aria-label="Next hero slide"
        >
          <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
        </button>

        {/* Phones: a compact search pill that opens the step-by-step search screens */}
        <div className="absolute inset-x-4 -bottom-7 z-50 lg:hidden">
          <MobileSearchPill
            onOpen={() => setMobileSearchOpen(true)}
            value={{ query: locationQuery, checkIn: dates.checkIn, checkOut: dates.checkOut, guests: guestCounts.adults + guestCounts.children }}
          />
        </div>
        <MobileSearchSheet
          open={mobileSearchOpen}
          onClose={() => setMobileSearchOpen(false)}
          value={{ query: locationQuery, checkIn: dates.checkIn, checkOut: dates.checkOut, adults: guestCounts.adults, children: guestCounts.children }}
          minDate={todayISO}
          onNearMe={handleShowNearbyLocations}
          onSearch={(v) => {
            setLocationQuery(v.query || '');
            setDates({ checkIn: v.checkIn || '', checkOut: v.checkOut || '' });
            setGuestCounts({ adults: v.adults, children: v.children });
            const searchParams = new URLSearchParams();
            if (v.city) searchParams.set('city', v.city);
            else if (v.query) searchParams.set('search', v.query);
            if (v.checkIn) searchParams.set('checkIn', v.checkIn);
            if (v.checkOut) searchParams.set('checkOut', v.checkOut);
            searchParams.set('guests', String(v.guests || 2));
            navigate(`/guest/browse?${searchParams.toString()}`);
          }}
        />

        {/* phones: a soft dark fade under the text so it reads clearly on busy photos */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[62%] rounded-b-[28px] bg-gradient-to-t from-black/70 via-black/35 to-transparent md:hidden" />

        {/* ── Hero Content (Centered with Spacing & font-lufga) ── */}
        <div className={`campaign-offer-hero-content ${campaignOffer ? 'has-campaign-offer' : ''} relative z-20 max-w-6xl mx-auto px-4 md:px-12 h-full flex flex-col justify-end md:justify-center items-center text-center pt-20 md:pt-24 pb-14 md:pb-24`}>
          {(() => {
            const activeHero = heroSlides[currentHeroSlide] || heroSlides[0] || DEFAULT_HERO_SLIDES[0];
            return (
              <div className="flex flex-col items-center space-y-3 md:space-y-4 w-full max-w-4xl mx-auto">
                 <div className="w-full px-2 text-center animate-fade-in md:w-screen" key={`title-${currentHeroSlide}`}>
                   <h1 ref={heroTitleRef} className="font-megafield whitespace-nowrap text-[clamp(14px,4.5vw,18px)] md:text-[clamp(26px,3.1vw,42px)] font-normal leading-[1.14] md:leading-[1.08] text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.55)] text-center mx-auto">
                     {activeHero.title}
                   </h1>
                 </div>
                 <p className="font-apple mx-auto w-full max-w-[320px] px-2 text-center text-[12px] leading-snug md:max-w-2xl md:px-4 md:text-[18px] md:leading-relaxed font-normal text-white drop-shadow-md animate-fade-in" key={`subtitle-${currentHeroSlide}`}>
                   {activeHero.subtitle}
                 </p>
                 <div className="absolute left-1/2 top-[95%] z-50 hidden lg:block w-[calc(100vw-2rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 text-left">
                    <CampaignOfferStrip campaign={campaignOffer} />
                    {/* Capsule Search Bar */}
                    <div ref={landingSearchRef} className="font-sans relative z-50 overflow-visible rounded-[28px] bg-white px-3 pt-3 pb-0">
                      <div className="grid grid-cols-2 lg:flex lg:flex-row items-stretch lg:items-center gap-2 lg:gap-3 w-full relative overflow-visible">
                        
                        {/* Search Input */}
                        <div className="relative col-span-2 flex-1 lg:flex-none lg:w-[34%] w-full min-w-0 z-10">
                          <div 
                            onClick={() => {
                              const el = document.getElementById('landing-search-query');
                              setActiveDropdown('location');
                              if (el) el.focus();
                            }}
                            className="flex min-h-[46px] lg:min-h-[58px] items-center px-3 lg:px-4 py-2 lg:py-2.5 w-full cursor-pointer group rounded-2xl bg-[#f6f6f6] hover:bg-slate-100 transition duration-200"
                          >
                            <Search className="w-4 h-4 text-gray-500 mr-2.5 group-hover:text-terracotta transition-colors shrink-0" />
                            <div className="w-full min-w-0 pr-2 text-left">
                              <label htmlFor="landing-search-query" className="sr-only">Search properties and destinations</label>
                              <p className="text-[12px] text-slate-600 font-normal leading-none">Search</p>
                              <input
                                id="landing-search-query"
                                name="search"
                                type="text"
                                value={locationQuery}
                                onChange={(e) => {
                                  setLocationQuery(e.target.value);
                                  setSelectedSearchCity('');
                                  setSelectedSearchProperty(null);
                                  setActiveDropdown('location');
                                }}
                                onFocus={() => setActiveDropdown('location')}
                                placeholder={`Search “${activeSearchPrompt}”`}
                                aria-label="Search properties and destinations"
                                className="font-sans bg-transparent border-none outline-none text-charcoal w-full placeholder-slate-500 font-light text-[14px] focus:ring-0 focus:outline-none p-0 mt-1"
                              />
                            </div>
                            {activeDropdown === 'location' && (
                              <div className="relative z-[70] mt-2 max-h-[300px] w-full lg:absolute lg:left-0 lg:top-[calc(100%+10px)] lg:mt-0 lg:max-h-[360px] lg:min-w-[320px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_18px_42px_rgba(15,23,42,0.18)]">
                                {!locationQuery.trim() && (
                                  <>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleShowNearbyLocations();
                                  }}
                                  disabled={isDetectingNearby}
                                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-slate-50 disabled:cursor-wait"
                                >
                                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-charcoal"><MapPin className="h-4 w-4" /></span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-[11px] font-medium text-slate-500">Use current location</span>
                                    <span className="block text-sm font-semibold text-charcoal">{isDetectingNearby ? 'Finding nearby stays…' : `Near Me · ${nearbyHub}`}</span>
                                  </span>
                                </button>

                                <div className="mx-2 border-t border-slate-200" />
                                  </>
                                )}

                                {locationCitySuggestions.length > 0 && (
                                  <div className="py-1">
                                    <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Cities</p>
                                    {locationCitySuggestions.map((city) => (
                                      <button
                                        key={city}
                                        type="button"
                                        onClick={() => {
                                          setLocationQuery(city);
                                          setSelectedSearchCity(city);
                                          setSelectedSearchProperty(null);
                                          setSearchCategory('all');
                                          setIsExplicitCategorySelected(false);
                                          setActiveDropdown(null);
                                        }}
                                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50"
                                      >
                                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500"><MapPin className="h-4 w-4" /></span>
                                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-charcoal">{city}</span>
                                        <span className="text-[11px] text-slate-400">City</span>
                                      </button>
                                    ))}
                                  </div>
                                )}

                                {localPropertySuggestions.length > 0 && (
                                  <div className="border-t border-slate-100 py-1">
                                    <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Properties on X-Space</p>
                                    {localPropertySuggestions.map((property) => (
                                      <button
                                        key={property.property_id}
                                        type="button"
                                        onClick={() => {
                                          setLocationQuery(property.title);
                                          setSelectedSearchProperty(property);
                                          setSelectedSearchCity('');
                                          setActiveDropdown(null);
                                        }}
                                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50"
                                      >
                                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500"><Home className="h-4 w-4" /></span>
                                        <span className="min-w-0 flex-1">
                                          <span className="block truncate text-sm font-semibold text-charcoal">{property.title}</span>
                                          <span className="block truncate text-[11px] text-slate-500">{property.city || 'Maharashtra'}</span>
                                        </span>
                                        <span className="text-[11px] text-slate-400">Property</span>
                                      </button>
                                    ))}
                                  </div>
                                )}

                                {(googlePlaceSuggestions.length > 0 || isGooglePlacesLoading) && (
                                  <div className="border-t border-slate-100 py-1">
                                    <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Google Maps</p>
                                    {isGooglePlacesLoading ? <p className="px-3 py-2 text-xs text-slate-500">Searching places…</p> : googlePlaceSuggestions.map((place) => (
                                      <button
                                        key={place.placeId}
                                        type="button"
                                        onClick={() => {
                                          setLocationQuery(place.description);
                                          setSelectedSearchCity('');
                                          setSelectedSearchProperty(null);
                                          setSearchCategory('all');
                                          setIsExplicitCategorySelected(false);
                                          setActiveDropdown(null);
                                        }}
                                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50"
                                      >
                                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500"><MapPin className="h-4 w-4" /></span>
                                        <span className="min-w-0 flex-1">
                                          <span className="block truncate text-sm font-medium text-charcoal">{place.description}</span>
                                          <span className="block truncate text-[11px] text-slate-500">{place.secondaryText}</span>
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        
                        <div className={`relative col-span-2 flex flex-row items-stretch lg:items-center shrink-0 w-full lg:w-[34%] rounded-2xl bg-[#f6f6f6] ${landingCalendarOpen ? 'z-[60]' : 'z-[1]'}`}>
                          {/* Check-in */}
                          <div className="relative flex-1 flex min-h-[46px] lg:min-h-[58px] items-center px-3 lg:px-4 py-2 lg:py-2.5 hover:bg-slate-100 rounded-2xl  transition duration-200 group shrink-0">
                            <Calendar className="w-4 h-4 text-gray-500 mr-2 group-hover:text-terracotta transition-colors z-0 shrink-0" />
                            <button
                              type="button"
                              onClick={() => {
                                setLandingCalendarAnchor('checkIn');
                                setActiveDropdown(null);
                                setLandingCalendarOpen(true);
                              }}
                              className="w-full text-left"
                            >
                              <p className="text-[12px] text-slate-600 font-normal leading-none">Check-in</p>
                              <p className={`font-light text-[14px] mt-1 leading-none whitespace-nowrap ${dates.checkIn ? 'text-charcoal' : 'text-slate-500'}`}>
                                {dates.checkIn || 'Select Date'}
                              </p>
                            </button>
                          </div>
                          
                          {/* Arrow Separator */}
                          <div className="hidden lg:flex items-center text-gray-300 mx-0.5 shrink-0">
                            <ArrowRight className="w-3.5 h-3.5" />
                          </div>
                          {/* Check-out */}
                          <div className="relative flex-1 flex min-h-[46px] lg:min-h-[58px] items-center px-3 lg:px-4 py-2 lg:py-2.5 hover:bg-slate-100 rounded-2xl  transition duration-200 group shrink-0">
                            <Calendar className="w-4 h-4 text-gray-500 mr-2 group-hover:text-terracotta transition-colors z-0 shrink-0" />
                            <button
                              type="button"
                              onClick={() => {
                                setLandingCalendarAnchor('checkOut');
                                setActiveDropdown(null);
                                setLandingCalendarOpen(true);
                              }}
                              className="w-full text-left"
                            >
                              <p className="text-[12px] text-slate-600 font-normal leading-none">Check-out</p>
                              <p className={`font-light text-[14px] mt-1 leading-none whitespace-nowrap ${dates.checkOut ? 'text-charcoal' : 'text-slate-500'}`}>
                                {dates.checkOut || 'Select Date'}
                              </p>
                            </button>
                          </div>
                        </div>
                        {/* Centered Date Range Picker Popup */}
                        {landingCalendarOpen && (
                          <DateRangePicker
                            open={landingCalendarOpen}
                            anchor={landingCalendarAnchor}
                            checkIn={dates.checkIn}
                            checkOut={dates.checkOut}
                            minDate={todayISO}
                            onChange={setDates}
                            onClose={() => setLandingCalendarOpen(false)}
                          />
                        )}

                        {/* Guests */}
                        <div className={`relative shrink-0 w-full lg:w-[16%] ${activeDropdown === 'guests' ? 'z-[60]' : 'z-[1]'}`}>
                          <div 
                            onClick={() => setActiveDropdown(activeDropdown === 'guests' ? null : 'guests')}
                            className="flex min-h-[46px] lg:min-h-[58px] items-center px-3 lg:px-4 py-2 lg:py-2.5 w-full cursor-pointer bg-[#f6f6f6] hover:bg-[#eeeeee] rounded-2xl transition duration-200 group"
                          >
                            <User className="w-4.5 h-4.5 text-gray-500 mr-3 group-hover:text-terracotta transition-colors shrink-0" />
                            <div className="w-full text-left">
                              <p className="text-[12px] text-slate-600 font-normal leading-none">Guests</p>
                              <p className="text-charcoal font-light text-[14px] mt-1 leading-none whitespace-nowrap">
                                {guestCounts.adults + guestCounts.children} Guest{(guestCounts.adults + guestCounts.children) > 1 ? 's' : ''}
                              </p>
                            </div>
                          </div>
                          
                          {activeDropdown === 'guests' && (
                            <div className="mobile-guest-dropdown absolute right-0 top-full mt-3 w-72 bg-white border border-gray-100 rounded-3xl shadow-elevated z-50 p-6 space-y-5">
                              {/* Adults Row */}
                              <div className="flex items-center justify-between">
                                <div className="text-left">
                                  <p className="text-sm font-bold text-charcoal">Adults</p>
                                  <p className="text-xs text-gray-600 font-semibold mt-0.5">Age 13 or above</p>
                                </div>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setGuestCounts({ ...guestCounts, adults: Math.max(1, guestCounts.adults - 1) })}
                                    className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                                  >
                                    -
                                  </button>
                                  <span className="w-4 text-center text-sm font-bold text-charcoal">{guestCounts.adults}</span>
                                  <button
                                    type="button"
                                    onClick={() => setGuestCounts({ ...guestCounts, adults: guestCounts.adults + 1 })}
                                    className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                              
                              {/* Children Row */}
                              <div className="flex items-center justify-between">
                                <div className="text-left">
                                  <p className="text-sm font-bold text-charcoal">Children</p>
                                  <p className="text-xs text-gray-600 font-semibold mt-0.5">Ages 2–12</p>
                                </div>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setGuestCounts({ ...guestCounts, children: Math.max(0, guestCounts.children - 1) })}
                                    className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                                  >
                                    -
                                  </button>
                                  <span className="w-4 text-center text-sm font-bold text-charcoal">{guestCounts.children}</span>
                                  <button
                                    type="button"
                                    onClick={() => setGuestCounts({ ...guestCounts, children: guestCounts.children + 1 })}
                                    className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center hover:border-gray-400 hover:bg-gray-50 active:scale-95 transition text-charcoal font-bold"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Search Button */}
                        <div className="col-span-2 w-full lg:w-auto p-0 shrink-0 z-[1]">
                          <button
                            onClick={handleSearch}
                            className="font-sans w-full lg:w-[150px] min-h-[46px] lg:min-h-[58px] bg-[#1d2528] hover:bg-[#0e1517] text-white font-semibold text-[15px] tracking-[0.02em] px-4 lg:px-7 py-2 lg:py-3 rounded-2xl transition duration-200 shadow-[0_7px_16px_rgba(0,0,0,0.18)] hover:shadow-[0_10px_22px_rgba(0,0,0,0.26)] cursor-pointer"
                          >
                            SEARCH
                          </button>
                        </div>
                      </div>
                      <div className="-mx-3 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-b-[28px] bg-gradient-to-r from-[#fbf3e1] via-[#f9e6e0] to-[#f8dede] px-7 py-3 text-[13px] text-charcoal">
                        <span className="font-medium">Need help with a booking, a property enquiry or listing your space?</span>
                        <a href="tel:+919225586010" className="inline-flex items-center gap-1.5 font-semibold text-[#8B6512] transition hover:text-[#5F4308] hover:underline">
                          <Phone className="h-3.5 w-3.5" />
                          Call our space team: +91 92255 86010
                        </a>
                      </div>
                    </div>
                  </div>
                 </div>
            );
          })()}
        </div>
      </div>
      </section>

      {/* ── TRUST & QUALITY GUARANTEE BADGES STRIP ── */}
      {/* ── Category Shortcut Strip ── */}
      <section className="relative z-20 w-full bg-white py-2.5 md:py-3">
        <div className="mx-auto w-full max-w-[1216px] px-4 md:px-8">
          {/* Phones: the offer ticket sits under the search pill, outside the hero photo */}
          {campaignOffer && (
            <div className="campaign-strip-inline pb-3 pt-3 lg:hidden">
              <CampaignOfferStrip campaign={campaignOffer} />
            </div>
          )}
          <p className="mb-2 text-[12px] font-semibold text-slate-500">Continue browsing...</p>
          <div className="flex w-full min-w-0 items-center gap-2 overflow-x-auto rounded-full border border-slate-200 bg-[#F8FAFC] p-1.5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] no-scrollbar">
            <div className="flex min-w-0 items-center gap-2 overflow-x-auto no-scrollbar">
              {recentSearchItems.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => openRecentSearch(item)}
                  className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-[#E8ECF1] bg-white py-2 pl-2.5 pr-4 text-left shadow-[0_1px_4px_rgba(15,23,42,0.04)] !transform-none transition-colors hover:!transform-none hover:border-[#D4AF37] hover:bg-[#FFF9EC]"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[#F4F7FC]">
                    <img src="/assets/ui/recent-search-home.webp" alt="" className="h-6 w-6 object-contain" />
                  </span>
                  <span className="text-[13px] font-medium text-charcoal group-hover:text-[#8B6512]">{item}</span>
                </button>
              ))}
            </div>
            <ChevronRight className="mr-1 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
          </div>
        </div>
      </section>

      <ScrollReveal duration="duration-[800ms]">
        <div className="w-full bg-white relative z-20 py-8 md:py-12 border-b border-sand-100">
          <div className="max-w-[1216px] mx-auto px-4 md:px-8">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6 md:mb-8">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h2 className="font-serif-hero text-[20px] md:text-[28px] font-semibold text-[#1E1E1E]">Pick a Destination</h2>
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-charcoal-muted md:hidden">
                  Swipe
                  <ChevronRight className="h-3.5 w-3.5 text-charcoal" />
                </span>
              </div>
              <div className="hidden md:flex items-center gap-3 text-charcoal">
                <ChevronLeft className="w-5 h-5" />
                <ChevronRight className="w-5 h-5" />
              </div>
            </div>

            <div className="space-y-6 md:space-y-8">
              {CURATED_DESTINATION_ROWS.map((row, rowIndex) => (
                <div
                  key={`destination-row-${rowIndex}`}
                  className="flex overflow-x-auto gap-5 pb-2 no-scrollbar md:grid md:grid-cols-4 lg:grid-cols-8 md:gap-x-5 md:gap-y-6 md:overflow-visible md:pb-0"
                >
                  {row.map((destination) => {
                    const label = destination.name;
                    return (
                      <button
                        key={label}
                        onClick={() => openDestinationProperties(destination)}
                        className="group flex flex-col items-center gap-2 cursor-pointer min-w-[112px] md:min-w-0 shrink-0"
                      >
                        <div className="flex h-[104px] md:h-[124px] items-center justify-center transition-transform duration-300 group-hover:-translate-y-1">
                          <DestinationLineIcon label={label} destinationType={destination.type || 'tourist'} />
                        </div>
                        <p className="max-w-[120px] text-charcoal font-medium text-[12px] md:text-[14px] tracking-tight leading-[1.25] text-center">
                          {label}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

          </div>
        </div>
      </ScrollReveal>
      {/* Content Section — full width, overflow guard */}
      <div className="w-full bg-white relative z-20 overflow-x-hidden">

        {recentlyVisitedProperties.some((item) => item.recentPriceStatus === 'ready') && (
          <div className="max-w-[1216px] mx-auto px-4 md:px-8 py-8 md:py-12 border-b border-sand-100">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div className="text-left">
                <h2 className="font-serif-hero text-[20px] md:text-[28px] font-semibold text-[#1E1E1E]">Recently Visited</h2>
                <div className="mt-6 inline-flex flex-col items-start">
                  <span className="text-sm md:text-base font-bold text-charcoal">Properties</span>
                  <span className="mt-2 h-[2px] w-full bg-charcoal" />
                </div>
              </div>
              <div className="hidden md:flex items-center gap-3 text-charcoal">
                <button
                  type="button"
                  onClick={() => scrollSlider('left', 'slider-recently-visited')}
                  className="p-1 hover:text-terracotta transition cursor-pointer"
                  aria-label="Previous recently visited properties"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollSlider('right', 'slider-recently-visited')}
                  className="p-1 hover:text-terracotta transition cursor-pointer"
                  aria-label="Next recently visited properties"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div
              id="slider-recently-visited"
              className="-ml-2 flex overflow-x-auto gap-4 pb-4 pl-2 scroll-pl-2 no-scrollbar snap-x scroll-smooth md:gap-6"
            >
              {recentlyVisitedProperties.filter((item) => item.recentPriceStatus === 'ready').map((item, index) => (
                <ShowcaseCard
                  key={item.property_id || index}
                  item={item}
                  navigate={navigate}
                  wishlist={wishlist}
                  handleWishlistToggle={handleWishlistToggle}
                />
              ))}
            </div>
          </div>
        )}

        {/* ===== Discover Our Collections — Full Width ===== */}
        <CollectionsSection
          navigate={navigate}
          properties={properties}
          wishlist={wishlist}
          handleWishlistToggle={handleWishlistToggle}
          getImageUrl={getImageUrl}
        />

        {/* Property Sliders — also full-width, padded inline */}
        <div className="pb-4 md:pb-16 pt-2 md:pt-4">
          {/* ===== The X-Space360 Standard Banner (Full Width Landscape Slider) ===== */}
          {(() => {
            // Local stateful slider inside an IIFE
            const LegacyStandardSlider = () => {
              const slides = [
                {
                  id: 'standard',
                  image: 'https://images.unsplash.com/photo-1600565193348-f74bd3c7ccdf?auto=format&fit=crop&q=80&w=1600',
                  tag: 'Hospitality Reimagined',
                  title: 'The X-Space360 Standard',
                  subtitle: 'Handpicked signature features that make every stay feel elevated, effortless, and memorable.'
                }
              ];
              const [currentIndex, setCurrentIndex] = useState(0);

              useEffect(() => {
                if (slides.length <= 1) return;
                const interval = setInterval(() => {
                  setCurrentIndex((prev) => (prev + 1) % slides.length);
                }, 7000);
                return () => clearInterval(interval);
              }, [slides.length]);

              const currentSlide = slides[currentIndex];

              return (
                <div className="relative w-full min-h-[420px] md:h-[620px] overflow-hidden my-12 md:my-16 rounded-none">
                  {/* Sliding Background Images */}
                  {slides.map((slide, idx) => (
                    <div
                      key={idx}
                      className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                        idx === currentIndex ? 'opacity-100 z-0' : 'opacity-0 z-[-1]'
                      }`}
                    >
                      <img
                        src={slide.image}
                        alt={slide.tag}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                  
                  {/* Dark overlay */}
                  <div className="absolute inset-0 bg-gradient-to-r from-black/20 via-black/55 to-black/90 z-10" />

                  {/* Slider Dots indicators */}
                  {slides.length > 1 && (
                    <div className="absolute bottom-6 left-8 md:left-12 z-30 flex items-center space-x-2">
                      {slides.map((_, idx) => (
                        <button
                          key={idx}
                          onClick={() => setCurrentIndex(idx)}
                          className={`h-2 rounded-full transition-all duration-300 ${
                            idx === currentIndex 
                              ? 'w-8 bg-amber-400' 
                              : 'w-2 bg-white/40 hover:bg-white/80'
                          }`}
                          aria-label={`Go to slide ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Floating Content Card on the right */}
                  <div className="absolute inset-y-0 right-0 w-full md:w-[500px] lg:w-[580px] flex flex-col justify-center px-6 py-8 md:px-12 text-left text-white z-20">
                    <div className="max-w-[95%] md:max-w-none mb-4 md:mb-6">
                      <span className="text-amber-400 font-extrabold text-[9px] md:text-[10px] uppercase tracking-[0.22em] mb-2 block">
                        {currentSlide.tag}
                      </span>
                      <h3 className="font-lufga text-[1.9rem] leading-[1.1] md:text-4xl font-bold mb-2 md:mb-3 tracking-tight text-white">
                        {currentSlide.title}
                      </h3>
                      <p className="text-white/80 text-[11px] md:text-sm leading-relaxed max-w-[32rem]">
                        {currentSlide.subtitle}
                      </p>
                    </div>

                    {/* Dynamic Content depending on slide */}
                    {currentSlide.id === 'standard' ? (
                      /* Features Grid for Slide 1 */
                      <div className="grid grid-cols-2 gap-y-3 gap-x-3 md:gap-y-5 md:gap-x-4">

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="chefGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#fbd38d" />
                                  <stop offset="100%" stopColor="#dd6b20" />
                                </linearGradient>
                              </defs>
                              <path d="M6 18c0-3.5 2-6.5 5-7.5V9.5C9.5 9 8.5 7.5 8.5 6c0-2.2 1.8-4 4-4s4 1.8 4 4c0 1.5-1 3-2.5 3.5v1c3 1 5 4 5 7.5H6z" fill="url(#chefGrad)" />
                              <rect x="7" y="18" width="10" height="3" rx="1.5" fill="#e2e8f0" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">In-house Chef</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">Gourmet dining on demand</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="butlerGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#ecc94b" />
                                  <stop offset="100%" stopColor="#b7791f" />
                                </linearGradient>
                              </defs>
                              <path d="M4 4h16v16H4z" fill="#2d3748" className="opacity-10" />
                              <path d="M4 4l8 8 8-8v16H4V4z" fill="#1a202c" />
                              <path d="M8 4l4 4 4-4H8z" fill="#edf2f7" />
                              <path d="M10 8h4v1.5h-4z" fill="url(#butlerGrad)" />
                              <circle cx="12" cy="12" r="1.5" fill="url(#butlerGrad)" />
                              <circle cx="12" cy="15" r="1.5" fill="url(#butlerGrad)" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">Butler Service</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">Personalized assistance</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="careGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#f6ad55" />
                                  <stop offset="100%" stopColor="#dd6b20" />
                                </linearGradient>
                              </defs>
                              <circle cx="10" cy="10" r="6" stroke="url(#careGrad)" strokeWidth="3" />
                              <path d="M14.5 14.5L21 21" stroke="url(#careGrad)" strokeWidth="3" strokeLinecap="round" />
                              <path d="M10 6l1 2.5L13.5 9l-2.5 1L10 12.5l-1-2.5-2.5-1 2.5-1z" fill="#ecc94b" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">Caretaker Onsite</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">24/7 guest support</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="compGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#63b3ed" />
                                  <stop offset="100%" stopColor="#3182ce" />
                                </linearGradient>
                              </defs>
                              <circle cx="12" cy="12" r="9" stroke="url(#compGrad)" strokeWidth="2.5" />
                              <path d="M12 3v2M12 19v2M3 12h2M19 12h2" stroke="url(#compGrad)" strokeWidth="1.5" strokeLinecap="round" />
                              <path d="M12 12l3-5-1 4 4 1-6 0z" fill="#e53e3e" />
                              <path d="M12 12l-3 5 1-4-4-1 6 0z" fill="#e2e8f0" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">Local Experiences</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">Curated local guides</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="gameGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#fc8181" />
                                  <stop offset="100%" stopColor="#e53e3e" />
                                </linearGradient>
                              </defs>
                              <rect x="3" y="5" width="11" height="15" rx="1.5" fill="#edf2f7" stroke="#cbd5e0" strokeWidth="1.5" transform="rotate(-10 3 5)" />
                              <rect x="9" y="4" width="11" height="15" rx="1.5" fill="white" stroke="#e2e8f0" strokeWidth="1.5" />
                              <path d="M14.5 10c0-1.5-2.5-3-2.5-3s-2.5 1.5-2.5 3c0 1 1 2 2.5 3.5 1.5-1.5 2.5-2.5 2.5-3.5z" fill="url(#gameGrad)" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">Recreation & Games</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">Indoor & outdoor setups</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="grassGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#68d391" />
                                  <stop offset="100%" stopColor="#2f855a" />
                                </linearGradient>
                              </defs>
                              <path d="M12 22C12 15 8 10 4 8c4 4 6 9 8 14z" fill="url(#grassGrad)" />
                              <path d="M12 22C12 12 17 6 21 3c-2 6-4 13-9 19z" fill="url(#grassGrad)" />
                              <path d="M12 22c0-8 3-14 7-17-2 5-3 10-7 17z" fill="url(#grassGrad)" opacity="0.8" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">Green Open Spaces</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">Lush gardens & lawns</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-7 h-7 md:w-8 md:h-8" fill="none">
                              <defs>
                                <linearGradient id="popGrad" x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#fbb6ce" />
                                  <stop offset="100%" stopColor="#d53f8c" />
                                </linearGradient>
                              </defs>
                              <path d="M5 19l6-6 3 3-6 6H5v-3z" fill="url(#popGrad)" />
                              <path d="M14 11l4-4 2 2-4 4-2-2z" fill="#edf2f7" />
                              <circle cx="16" cy="6" r="1.5" fill="#f6ad55" />
                              <circle cx="19" cy="11" r="1" fill="#ecc94b" />
                              <circle cx="20" cy="5" r="1" fill="#4fd1c5" />
                              <path d="M11 11c3-3 6-3 8-5M12 12c1-3 3-5 5-5" stroke="#ecc94b" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-[12px] md:text-sm text-white leading-tight">Custom Events</h5>
                            <p className="text-white/60 text-[9px] md:text-[10px] mt-0.5">Bespoke celebrations</p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Promise List for Slide 2 */
                      <div className="space-y-3 md:space-y-4">
                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-black/40 border border-amber-400/30 flex items-center justify-center shrink-0 shadow-md">
                            <svg viewBox="0 0 24 24" className="w-5 h-5 md:w-6 md:h-6" fill="none">
                              <path d="M12 2L4 5v6c0 5.55 3.84 10.74 8 12 4.16-1.26 8-5.45 8-12V5l-8-3z" fill="#D4AF37" opacity="0.3" />
                              <path d="M12 2L4 5v6c0 5.55 3.84 10.74 8 12 4.16-1.26 8-5.45 8-12V5l-8-3z" stroke="#FBBF24" strokeWidth="1.5" />
                              <path d="M9 12l2 2 4-4" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-xs md:text-sm text-white leading-snug">Every villa, personally verified</h5>
                            <p className="text-white/70 text-[10px] md:text-xs mt-0.5 leading-relaxed">We visit, assess, and curate. No listing makes it without meeting our standard.</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-black/40 border border-amber-400/30 flex items-center justify-center shrink-0 shadow-md">
                            <svg viewBox="0 0 24 24" className="w-5 h-5 md:w-6 md:h-6" fill="none">
                              <circle cx="12" cy="12" r="9" fill="#DD6B20" opacity="0.3" />
                              <path d="M12 6v6l4 2" stroke="#FBD38D" strokeWidth="2" strokeLinecap="round" />
                              <path d="M7 17c2-1 4-1 5 0s3 1 5 0" stroke="#FBD38D" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-xs md:text-sm text-white leading-snug">In-villa dining & experiences</h5>
                            <p className="text-white/70 text-[10px] md:text-xs mt-0.5 leading-relaxed">Private chefs, bonfire setups, curated celebrations — we handle the memories.</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-black/40 border border-amber-400/30 flex items-center justify-center shrink-0 shadow-md">
                            <svg viewBox="0 0 24 24" className="w-5 h-5 md:w-6 md:h-6" fill="none">
                              <circle cx="12" cy="8" r="4" stroke="#FBBF24" strokeWidth="1.5" fill="#D4AF37" opacity="0.3" />
                              <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-xs md:text-sm text-white leading-snug">A dedicated host, start to finish</h5>
                            <p className="text-white/70 text-[10px] md:text-xs mt-0.5 leading-relaxed">One point of contact from booking to checkout. No call centers, no runarounds.</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-black/40 border border-amber-400/30 flex items-center justify-center shrink-0 shadow-md">
                            <svg viewBox="0 0 24 24" className="w-5 h-5 md:w-6 md:h-6" fill="none">
                              <rect x="5" y="10" width="14" height="10" rx="2" stroke="#34D399" strokeWidth="1.5" fill="#059669" opacity="0.3" />
                              <path d="M8 10V7a4 4 0 118 0v3" stroke="#34D399" strokeWidth="1.5" />
                              <circle cx="12" cy="15" r="1.5" fill="#34D399" />
                            </svg>
                          </div>
                          <div>
                            <h5 className="font-semibold text-xs md:text-sm text-white leading-snug">Transparent pricing, always</h5>
                            <p className="text-white/70 text-[10px] md:text-xs mt-0.5 leading-relaxed">What you see is what you pay. No surprise charges at checkout, ever.</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            };
            const StandardSlider = () => {
              const experienceSlides = [
                { image: '/assets/experiences/billiards.webp', label: 'Games & Recreation', detail: 'Unwind with indoor games and easy evenings.' },
                { image: '/assets/experiences/shared-dining.webp', label: 'Shared Dining', detail: 'Gather around good food and better conversations.' },
                { image: '/assets/experiences/cycling-trail.webp', label: 'Explore Outdoors', detail: 'Slow down and discover the neighbourhood on two wheels.' },
                { image: '/assets/experiences/sunset-terrace.webp', label: 'Sunset Evenings', detail: 'Take in quiet golden-hour views from your stay.' },
                { image: '/assets/experiences/garden-picnic.webp', label: 'Garden Picnics', detail: 'Make the most of open lawns, fresh air and unhurried time.' },
                { image: '/assets/experiences/lakeside-picnic.webp', label: 'Lakeside Moments', detail: 'Spend the day by the water with the people you love.' },
                { image: '/assets/experiences/barbecue-evening.webp', label: 'Barbeque Nights', detail: 'Settle into warm, relaxed evenings under the stars.' },
              ];
              const [currentIndex, setCurrentIndex] = useState(0);

              useEffect(() => {
                const interval = window.setInterval(() => {
                  setCurrentIndex((index) => (index + 1) % experienceSlides.length);
                }, 5000);
                return () => window.clearInterval(interval);
              }, [experienceSlides.length]);

              const showPrevious = () => {
                setCurrentIndex((index) => (index - 1 + experienceSlides.length) % experienceSlides.length);
              };

              const showNext = () => {
                setCurrentIndex((index) => (index + 1) % experienceSlides.length);
              };

              return (
                <section className="relative left-1/2 my-8 w-screen -translate-x-1/2 bg-[#F5F2EB] py-7 md:my-10 md:py-9">
                    <div className="mx-auto w-full max-w-[1216px] px-4 md:px-8">
                    <div className="relative h-[420px] overflow-hidden rounded-2xl md:h-[520px]">
                    {experienceSlides.map((slide, index) => (
                      <img
                        key={slide.image}
                        src={slide.image}
                        alt={slide.label}
                        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${index === currentIndex ? 'opacity-100' : 'opacity-0'}`}
                      />
                    ))}
                    <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/25 to-black/10" />
                    <button
                      type="button"
                      onClick={showPrevious}
                      className="absolute left-4 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-black/25 text-white backdrop-blur-sm transition hover:bg-white hover:text-charcoal md:left-6"
                      aria-label="Previous experience image"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={showNext}
                      className="absolute right-4 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-black/25 text-white backdrop-blur-sm transition hover:bg-white hover:text-charcoal md:right-6"
                      aria-label="Next experience image"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <div className="absolute bottom-10 left-5 z-10 w-[min(500px,calc(100%-88px))] p-3 text-left text-white md:bottom-14 md:left-7 md:p-4">
                      <h3 className="font-megafield whitespace-nowrap text-[27px] font-normal leading-none tracking-tight text-white md:text-[34px]">More Than a Stay</h3>
                      <p className="font-apple mt-3 max-w-[365px] text-[12px] leading-relaxed text-white/90 md:text-[13px]">Thoughtful comforts, local moments and space to make your stay your own.</p>
                      <div className="mt-3 grid grid-cols-4 gap-x-4 gap-y-4">
                        {[
                          { label: 'Private Pool', position: '0% 0%' },
                          { label: 'Chef Service', position: '33.333% 0%' },
                          { label: 'Stay Support', position: '66.667% 0%' },
                          { label: 'Local Trails', position: '100% 0%' },
                          { label: 'Games & Fun', position: '0% 100%' },
                          { label: 'Open Spaces', position: '33.333% 100%' },
                          { label: 'Celebrations', position: '66.667% 100%' },
                          { label: 'Barbeque Nights', position: '100% 100%' },
                        ].map(({ label, position }) => (
                          <div key={label} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                            <span
                              className="h-14 w-14 bg-[length:400%_200%] bg-no-repeat"
                              style={{
                                backgroundImage: "url('/assets/experiences/xspace-feature-icons-source.webp')",
                                backgroundPosition: position,
                              }}
                            />
                            <span className="font-apple text-[10px] font-medium leading-tight text-white/95">{label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 md:bottom-7">
                      {experienceSlides.map((slide, index) => (
                        <button
                          key={slide.label}
                          type="button"
                          onClick={() => setCurrentIndex(index)}
                          className={`h-2 rounded-full transition-all duration-300 ${index === currentIndex ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'}`}
                          aria-label={`Show ${slide.label}`}
                        />
                      ))}
                    </div>
                    </div>
                    </div>
                </section>
              );
            };
            return (
              <ScrollReveal flat duration="duration-[600ms]">
                <MoreThanStaySlider />
              </ScrollReveal>
            );
          })()}

          {/* Post Property Free Banner */}
          {false && (<>
          <ScrollReveal duration="duration-[800ms]">
            <div className="max-w-[1440px] mx-auto px-4 md:px-8 mb-8 md:mb-12">
              <div className="bg-[#FFF9EA] border border-[#FBEFCD] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
                <div className="text-left">
                  <h4 className="text-xl md:text-2xl font-bold text-charcoal flex items-baseline gap-1.5">
                    <span>Post your Property for</span>
                    <span className="font-serif italic text-terracotta text-2xl md:text-3xl leading-none">Free</span>
                  </h4>
                  <p className="text-gray-550 text-xs md:text-sm font-medium mt-1">
                    List it on X-Space360 and get genuine, verified booking leads.
                  </p>
                </div>
                <button 
                  onClick={() => navigate(user ? '/host/list-property' : '/list-your-property')}
                  className="self-start md:self-auto bg-[#FBBF24] hover:bg-[#F59E0B] text-charcoal font-bold px-6 py-3 rounded-full shadow-sm hover:scale-[1.02] active:scale-95 transition-all text-xs md:text-sm flex items-center gap-2 cursor-pointer duration-200"
                >
                  <span>Post Property</span>
                  <span className="bg-white text-[9px] text-[#D97706] font-extrabold uppercase px-1.5 py-0.5 rounded tracking-wider">Free</span>
                </button>
              </div>
            </div>
          </ScrollReveal>

          {/* Ad Campaign Banner (Promo Only) */}
          <ScrollReveal duration="duration-[1000ms]">
            <div className="max-w-[1440px] mx-auto px-4 md:px-8 mb-12 md:mb-24">
              <div className="relative rounded-[2rem] overflow-hidden shadow-premium h-[300px] md:h-[350px] bg-stone">
                <div className="absolute inset-0 flex items-center">
                  <div 
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: `url('/images/premium_banner_bg.png')` }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-charcoal/80 via-charcoal/40 to-transparent" />
                  
                  <div className="relative z-10 w-full px-8 md:px-16 text-left max-w-xl md:max-w-2xl text-white">
                    <h3 className="text-3xl md:text-5xl font-bold tracking-tight mb-3 text-white">
                      Save on your next luxury stay
                    </h3>
                    <p className="text-white/95 text-xs md:text-sm font-semibold leading-relaxed mb-6 max-w-md">
                      We've pulled together some top premium deals, so you can find an amazing residential, commercial, or event space at an even better price.
                    </p>
                    <button 
                      onClick={() => navigate('/guest/browse')}
                      className="bg-white hover:bg-stone text-charcoal font-bold px-8 py-3 rounded-full transition shadow-premium text-xs uppercase tracking-widest hover:scale-[1.02] active:scale-95 duration-200"
                    >
                      See Property Deals
                    </button>
                  </div>

                  {/* Floating Badge */}
                  <div className="hidden md:flex absolute right-24 top-1/2 -translate-y-1/2 z-10 bg-white text-blue-600 px-5 py-3 rounded-2xl shadow-elevated items-center gap-3 border border-sand-200">
                    <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                      <Hotel className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest leading-none">Up to</p>
                      <p className="text-xl font-black text-blue-600 tracking-tight leading-none mt-1">35% off</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
          </>)}{/* end deferred promo banners */}

          {/* ===== Signature Series Split Banner & Carousel Section ===== */}
          {(() => {
            const SignatureSplitBanner = () => {
              const handleArrowClick = (direction) => {
                const slider = document.getElementById('signature-properties-scroll');
                if (slider) {
                  const scrollAmount = direction === 'left' ? -350 : 350;
                  slider.scrollBy({ left: scrollAmount, behavior: 'smooth' });
                }
              };

              return (
                <>
                  <div className="-mt-8 w-full bg-[#F5F2EB] pb-10 pt-6 md:-mt-10 md:pb-12 md:pt-8">
                    <div className="mx-auto w-full max-w-[1216px] px-4 md:px-8">
                    <div className="mb-6 flex items-end justify-between gap-4">
                      <div className="text-left">
                        <div className="flex items-center gap-2.5 md:gap-3">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/80 bg-[#171717] shadow-[0_3px_8px_rgba(125,91,16,0.25)] md:h-8 md:w-8" title="X-Space Series">
                            <Crown className="h-4 w-4 fill-[#D4AF37]/25 text-[#D4AF37] md:h-[18px] md:w-[18px]" />
                          </span>
                          <h3 className="font-serif-hero text-[20px] font-semibold text-[#1E1E1E] md:text-[28px]">X-Space Series</h3>
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-600 md:text-sm">Private villas curated for elevated weekends and unhurried stays.</p>
                      </div>
                      <button type="button" onClick={() => navigate('/guest/browse?signature=true')} className="hidden text-sm font-semibold text-charcoal transition hover:text-terracotta md:block">View all →</button>
                    </div>
                    <div id="signature-properties-scroll" className="-ml-2 flex snap-x gap-6 overflow-x-auto pb-4 pl-2 pr-4 scroll-pl-2 scroll-pr-4 scroll-smooth no-scrollbar">
                      {signatureProperties.slice(0, 10).map((item, index) => (
                        <ShowcaseCard
                          key={item.property_id || index}
                          item={item}
                          navigate={navigate}
                          wishlist={wishlist}
                          handleWishlistToggle={handleWishlistToggle}
                          badgeLabel="X-Space Series"
                        />
                      ))}
                    </div>
                    </div>
                  </div>

                  <section className="w-full bg-white py-12 md:py-16">
                    <div className="mx-auto w-full max-w-[1216px] px-4 md:px-8">
                      <div className="grid items-center gap-10 border-b border-slate-200 pb-10 md:grid-cols-[1.05fr_0.95fr] md:gap-14 md:pb-12">
                        <div className="max-w-[590px] text-left">
                          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-terracotta">Why X-Space360?</p>
                          <h3 className="font-serif-hero text-[30px] font-semibold leading-[1.08] text-[#1E1E1E] md:text-[42px]">One place to find the right space for every plan.</h3>
                          <p className="mt-4 text-sm leading-6 text-slate-600 md:text-[15px]">
                            From quick getaways to workdays and special celebrations, discover spaces that work around your people, plans and pace.
                          </p>
                          <ul className="mt-6 space-y-3.5 text-sm leading-6 text-slate-600 md:text-[15px]">
                            {[
                              'Explore verified stays, workspaces and celebration venues in one place.',
                              'See live properties across nearby destinations before you make a plan.',
                              'Choose dates, guests and the space type that suits your occasion.',
                              'Find villas, apartments, banquets and coworking spaces for every group.',
                              'Book with clear property details, amenities and availability at a glance.',
                            ].map((item) => (
                              <li key={item} className="flex items-start gap-3">
                                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                          <button
                            type="button"
                            onClick={() => navigate('/guest/browse')}
                            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-charcoal transition hover:text-terracotta"
                          >
                            Explore all spaces <span aria-hidden="true">→</span>
                          </button>
                        </div>
                        <div className="relative mx-auto flex w-full max-w-[500px] items-center justify-center">
                          <div className="absolute inset-[10%] rounded-[42%] bg-terracotta/5 blur-3xl" aria-hidden="true" />
                          <img
                            src="/assets/illustrations/mob-booknew.png"
                            alt="Discover and book stays, workspaces and celebration venues with X-Space360"
                            className="relative z-10 h-auto w-full object-contain"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-y-6 pt-7 text-center md:grid-cols-4 md:gap-0 md:pt-8">
                        {[
                          [siteStats ? siteStats.live_properties.toLocaleString('en-IN') : '—', 'live properties'],
                          [siteStats ? siteStats.hosts.toLocaleString('en-IN') : '—', 'hosts with us'],
                          [siteStats ? siteStats.cities.toLocaleString('en-IN') : '—', 'cities covered'],
                          [siteStats ? siteStats.categories.toLocaleString('en-IN') : '—', 'space categories'],
                        ].map(([value, label], index) => (
                          <div key={label} className={`px-3 ${index > 0 ? 'md:border-l md:border-slate-200' : ''}`}>
                            <p className="text-[29px] font-semibold leading-none text-[#1E1E1E] md:text-[36px]">{value}</p>
                            <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </>
              );

              return (
                <div className="w-full bg-[#F5F2EB] py-16 border-t border-b border-sand-200/60 mt-16 mb-24">
                  <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8">
                    <div className="w-full bg-[#E5DFD9] rounded-3xl overflow-hidden shadow-lg flex flex-col md:flex-row h-auto md:h-[380px] mb-16 border border-[#dcd6d0]">
                      <div className="w-full md:w-[45%] p-8 md:p-10 flex flex-col justify-center text-left text-[#3c3732]">
                        <div>
                          <h4 className="font-serif text-xl md:text-2xl font-bold leading-relaxed mb-6">
                            Indulge in India's <span className="italic font-normal">finest</span> ultra-luxury private estates, handpicked for the discerning traveler...
                          </h4>
                          <ul className="space-y-3.5 text-xs font-semibold text-[#5a544e]">
                            <li className="flex items-center gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#8c7b50]" />
                              Handpicked, ultra-luxury private villas & resorts
                            </li>
                            <li className="flex items-center gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#8c7b50]" />
                              Private pools, master chefs & personal butler service
                            </li>
                            <li className="flex items-center gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#8c7b50]" />
                              Complete privacy and verified premium stays
                            </li>
                            <li className="flex items-center gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#8c7b50]" />
                              Seamless and direct bookings
                            </li>
                          </ul>
                        </div>
                      </div>

                    <div className="w-full md:w-[55%] relative h-[280px] md:h-full overflow-hidden">
                      <img
                        src="/videos/Discover our collection/Signature series/3baaabd56fa442979578b06924b47477.jpg"
                        alt="Horizon Block Nashik"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-[#8c7b50]/15 mix-blend-multiply pointer-events-none" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent z-10 pointer-events-none" />

                      <div className="absolute bottom-6 left-6 z-20 text-left text-white">
                        <h5 className="font-serif text-lg font-bold leading-tight text-white">Horizon Block</h5>
                        <p className="text-white/80 text-[10px] uppercase tracking-wider mt-0.5">Nashik, Maharashtra</p>
                      </div>
                    </div>
                  </div>

                  {/* Horizontal Signature Properties list */}
                  <div className="w-full text-left relative mt-16">
                    <div className="flex justify-between items-end mb-6">
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="font-serif-hero text-[20px] md:text-[28px] font-semibold text-[#1E1E1E]">
                            X-Space Series
                          </h3>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black border border-[#D4AF37] text-[9px] font-serif font-bold uppercase tracking-[0.15em] text-[#D4AF37] shadow-lg shrink-0">
                            <Crown className="w-3.5 h-3.5 text-[#D4AF37] fill-[#D4AF37]/20" />
                            X-SPACE SERIES
                          </span>
                        </div>
                        <p className="text-gray-505 text-gray-500 font-medium text-xs md:text-sm mt-1.5">
                          Handpicked, ultra-premium villas starting from ₹{minSignaturePrice.toLocaleString('en-IN')}/night.
                        </p>
                      </div>
                      
                      {/* Nav Arrows */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleArrowClick('left')}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-250 flex items-center justify-center hover:bg-stone-50 transition cursor-pointer animate-scale-in"
                          aria-label="Previous Properties"
                        >
                          <ChevronLeft className="w-5 h-5 text-charcoal-muted" />
                        </button>
                        <button
                          onClick={() => handleArrowClick('right')}
                          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-250 flex items-center justify-center hover:bg-stone-50 transition cursor-pointer animate-scale-in"
                          aria-label="Next Properties"
                        >
                          <ChevronRight className="w-5 h-5 text-charcoal-muted" />
                        </button>
                      </div>
                    </div>

                    {/* Scrollable list */}
                    <div
                      id="signature-properties-scroll"
                      className="-ml-2 flex gap-6 overflow-x-auto pl-2 no-scrollbar pb-4"
                    >
                      {signatureProperties.length > 0 ? (
                        signatureProperties.map((item) => (
                          <ShowcaseCard
                            key={item.property_id}
                            item={item}
                            navigate={navigate}
                            wishlist={wishlist}
                            handleWishlistToggle={handleWishlistToggle}
                            badgeLabel="X-Space Series"
                          />
                        ))
                      ) : (
                        /* Placeholder when database has no 50k+ villas/resorts yet */
                        <div className="min-w-[280px] md:min-w-[310px] max-w-[310px] bg-gray-50 rounded-3xl overflow-hidden border border-dashed border-gray-250 p-6 flex flex-col justify-center items-center text-center text-gray-400 font-medium">
                          <p className="text-xs">No active X-Space Series properties currently available.</p>
                        </div>
                      )}

                      {/* View All Card at the end */}
                      <div
                        onClick={() => navigate('/guest/browse?signature=true')}
                        className="min-w-[280px] md:min-w-[310px] max-w-[310px] bg-[#fbfbfa] hover:bg-[#E5DFD9]/60 rounded-3xl overflow-hidden border-2 border-dashed border-gray-200 flex-shrink-0 flex flex-col justify-center items-center p-8 group cursor-pointer transition-all duration-300"
                      >
                        <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform duration-300 mb-4 border border-gray-100">
                          <ArrowRight className="w-5 h-5 text-[#8c7b50]" />
                        </div>
                        <h4 className="font-bold text-sm text-charcoal mb-1 group-hover:text-[#8c7b50] transition-colors">
                          View All Signature
                        </h4>
                        <p className="text-[9px] font-bold text-charcoal-muted uppercase tracking-wider">
                          Browse all premium properties
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
            };
            return (
              <ScrollReveal duration="duration-[900ms]">
                <SignatureSplitBanner />
              </ScrollReveal>
            );
          })()}

          {/* ===== Official Mobile App Promo Banner (Nestaway style with 3D iPhone 15 Pro, animated view & clickable Play Store QR Scanner) ===== */}
          <ScrollReveal duration="duration-[900ms]">
            <AppPromoSection />
          </ScrollReveal>

          {/* Testimonials (Loved by Guests & Hosts) */}
          {false && <ScrollReveal duration="duration-[900ms]">
            <div className="mb-12 md:mb-20 text-center">
            <span className="text-xs font-bold tracking-[0.2em] text-terracotta uppercase">{t('guestStories')}</span>
            <h3 className="text-3xl md:text-4xl font-bold text-charcoal mt-2 mb-6 tracking-tight">{t('lovedByGuests')}</h3>
            
            <div className="max-w-7xl mx-auto relative px-4 md:px-8">
              <div 
                id="slider-testimonials" 
                onScroll={(e) => handleSliderScroll(e, setActiveTestimonial)}
                className="flex overflow-x-auto pb-10 px-4 md:px-8 gap-6 no-scrollbar snap-x scroll-smooth"
              >
                {(cmsContent?.testimonials?.items?.map(item => ({
                  stars: item.rating || 5,
                  text: item.comment || item.text || "",
                  author: item.name || item.author || "",
                  role: item.role || "",
                  avatar: item.avatar_url || item.avatar || ""
                })) || [
                  {
                    stars: 5,
                    text: "Golden Rich Stay spaces are absolutely stunning. The Wi-Fi is blazing fast and the locations are perfect for work-cations.",
                    author: "Ananya Sen",
                    role: "Consultant & Remote Worker",
                    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100"
                  },
                  {
                    stars: 5,
                    text: "Listing my commercial space was incredibly smooth. The automated payout verification is rock solid.",
                    author: "Rohan Deshmukh",
                    role: "Property Host",
                    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100"
                  },
                  {
                    stars: 5,
                    text: "Booked an event venue for our product launch. The geo-coordinates and Leaflet mapping made it easy for everyone to find.",
                    author: "Priya Nair",
                    role: "Event Organizer",
                    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100"
                  }
                ]).map((item, idx) => (
                  <div key={idx} className="bg-white rounded-2xl p-6 border border-gray-100 text-left flex flex-col justify-between transition-all duration-300 min-w-[260px] sm:min-w-[300px] md:min-w-[320px] snap-center flex-1 relative hover:border-black/10 hover:shadow-md">
                    <span className="hidden absolute top-6 right-8 text-6xl font-serif text-terracotta/15 select-none pointer-events-none">“</span>
                    <div>
                      <div className="flex items-center space-x-1 text-[#d4af37] mb-4">
                        {[...Array(item.stars)].map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-current" />
                        ))}
                      </div>
                      <p className="text-slate-650 text-slate-600 text-sm leading-relaxed mb-6 font-medium">
                        "{item.text}"
                      </p>
                    </div>
                    <div className="flex items-center space-x-3 border-t border-slate-100 pt-4 mt-auto">
                      <img src={item.avatar} alt={item.author} className="w-8 h-8 rounded-full object-cover" />
                      <div>
                        <h4 className="font-bold text-charcoal text-[11px] tracking-tight">{item.author}</h4>
                        <p className="text-slate-450 text-slate-400 text-[9px] font-semibold uppercase tracking-wider mt-0.5">{item.role}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Testimonials Dot indicators ── */}
              <div className="flex justify-center mt-2">
                <div className="bg-slate-900/60 backdrop-blur-md border border-white/10 px-4 py-2.5 rounded-full flex items-center justify-center gap-2.5 shadow-subtle">
                  {(cmsContent?.testimonials?.items || [1, 2, 3]).map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => scrollToSlide('slider-testimonials', idx)}
                      className={`rounded-full transition-all duration-300 ${
                        idx === activeTestimonial
                          ? 'w-2.5 h-2.5 bg-terracotta/60'
                          : 'w-2 h-2 bg-white/30 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
          </ScrollReveal>}
          {/* Blogs & Articles */}
          <ScrollReveal duration="duration-[900ms]">
            <section className="mx-auto mb-5 w-full max-w-[1216px] px-4 text-left md:mb-7 md:px-8">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Stay informed</p>
                  <h3 className="mt-1 font-serif-hero text-[23px] font-semibold text-[#1E1E1E] md:text-[29px]">Top Blogs</h3>
                </div>
                <button type="button" onClick={() => navigate('/blog')} className="hidden text-sm font-semibold text-charcoal transition hover:text-terracotta sm:block">View all <span aria-hidden="true">→</span></button>
              </div>

            <div className="flex snap-x gap-3 overflow-x-auto pb-3 no-scrollbar md:gap-4">
              {landingBlogPosts.map((post, idx) => {
                const slug = post.slug || String(post.title || `post-${idx}`).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                return (
                  <div 
                    key={post.id || idx} 
                    onClick={() => navigate(`/blog/${slug}`)}
                    className="group flex min-w-[300px] snap-start cursor-pointer overflow-hidden rounded-xl border border-slate-100 bg-white text-left shadow-[0_2px_10px_rgba(15,23,42,0.07)] transition hover:-translate-y-0.5 hover:shadow-md sm:min-w-[360px] lg:min-w-0 lg:flex-1"
                  >
                  <div className="h-[124px] w-[118px] shrink-0 overflow-hidden bg-stone sm:w-[132px]">
                    <img 
                      src={post.img} 
                      alt={post.title} 
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  
                  <div className="flex min-w-0 flex-1 flex-col justify-center px-3 py-3">
                  <h4 className="line-clamp-2 text-[14px] font-semibold leading-[1.35] text-charcoal transition-colors group-hover:text-terracotta">
                    {post.title}
                  </h4>
                  <p className="mt-1 text-[11px] font-medium text-slate-500">
                    {post.date} &nbsp;•&nbsp; <span className="text-blue-600 hover:underline">{post.author}</span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-[1.35] text-slate-500">{post.excerpt}</p>
                  </div>
                </div>
              );
            })}
            </div>
            <div className="mt-2 flex justify-center gap-1.5" aria-hidden="true">
              <span className="h-1 w-8 rounded-full bg-slate-300" />
              <span className="h-1 w-8 rounded-full bg-slate-100" />
            </div>
            </section>
          </ScrollReveal>

          {false && (
          <ScrollReveal duration="duration-[950ms]">
            <div className="max-w-7xl mx-auto px-4 md:px-8 mb-8 md:mb-12 mt-12 grid grid-cols-1 lg:grid-cols-12 gap-12 text-left">
              {/* Left Info Panel */}
            <div className="lg:col-span-5 flex flex-col justify-center space-y-4">
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest leading-none">FAQS</span>
              <h3 className="text-3xl md:text-5xl font-black text-charcoal tracking-tight leading-tight">
                Questions people ask before they start.
              </h3>
              <p className="text-gray-505 text-gray-500 font-medium text-sm md:text-base leading-relaxed">
                Still need help? Book a 15-minute call with an advisor — no pressure, no commitment.
              </p>
              <div className="pt-2">
                <button 
                  onClick={() => navigate('/support')}
                  className="bg-black hover:bg-black/90 text-white font-bold px-8 py-3.5 rounded-full transition shadow-premium text-xs uppercase tracking-widest inline-flex items-center gap-2"
                >
                  <span>Contact Advisor</span>
                  <span className="text-xs">↗</span>
                </button>
              </div>
            </div>

            {/* Right Accordion List */}
            <div className="lg:col-span-7 space-y-4">
              {[
                {
                  question: "What is X-Space360 and how does it work?",
                  answer: "X-Space360 is a curated premium short-term rental network. We connect property owners (hosts) with guests seeking high-end residential, commercial, or event spaces. All listed spaces undergo a strict coordinate geofencing and physical RM (Relationship Manager) quality audit before going live."
                },
                {
                  question: "How can I register my property as a Host?",
                  answer: "You can register as a Host from our portal. You need to upload standard verification documents (Aadhaar Card, Property Proof, cancelled cheque, and Shop Act license). Our team will schedule a physical inspection, and once verified, your property gets a green trust badge and goes live."
                },
                {
                  question: "What types of properties can I list?",
                  answer: "You can list three main categories of properties: Residential (apartments, villas, studios, farmhouses), Commercial (private offices, meeting rooms, co-working desks), and Event Venues (banquet halls, garden lawns, rooftops)."
                },
                {
                  question: "How are guest bookings and payments secured?",
                  answer: "We use dynamic checkout locks with secure signatures (via Razorpay double locks). When a guest reserves, a 10-minute lock blocks the calendar to prevent double bookings. Payouts are directly settled to the host's bank account following tax-compliant invoice protocols."
                },
                {
                  question: "Are there any hidden fees or charges for listing?",
                  answer: "No. There are no hidden fees. A refundable registration fee of ₹500 is charged during host document submission, which initiates the physical verification audit. All subscription tiers start with an extensive 3-month free trial."
                }
              ].map((faq, index) => {
                const isOpen = openFaqIndex === index;
                return (
                  <div 
                    key={index} 
                    className="bg-white rounded-2xl border border-sand-200 shadow-sm transition-all duration-300 overflow-hidden"
                  >
                    <button
                      onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                      className="w-full px-6 py-5 flex items-center justify-between text-left font-bold text-sm md:text-base text-charcoal hover:bg-stone/20 transition-colors"
                    >
                      <span>{faq.question}</span>
                      {isOpen ? (
                        <ChevronUp className="w-5 h-5 text-gray-500 shrink-0 ml-4" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-gray-500 shrink-0 ml-4" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-6 text-xs md:text-sm text-gray-500 font-semibold leading-relaxed border-t border-sand-100 pt-4 animate-slide-down">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          </ScrollReveal>
          )}


          
        </div>
      </div>

      <FooterExploreSection properties={properties} listings={exploreData?.all} navigate={navigate} />

      {/* Modern Sleek Dark Footer Section */}
      <Footer cmsContent={cmsContent} />
      <CampaignOfferPopup />



      {/* Premium How It Works: Step-by-Step Host Onboarding Modal Component */}
      {(() => {
        const iconMap = {
          User: User,
          CreditCard: CreditCard,
          Building2: Building2,
          MapPin: MapPin,
          Sparkles: Sparkles
        };
        const defaultSteps = [
          {
            id: 1,
            icon: User,
            shortTitle: t('registrationShort'),
            heading: t('registrationHeading'),
            subtitle: t('registrationSubtitle'),
            paragraph: t('registrationParagraph'),
            bullets: [
              t('registrationBullet1'),
              t('registrationBullet2'),
              t('registrationBullet3')
            ]
          },
          {
            id: 2,
            icon: CreditCard,
            shortTitle: t('subscriptionShort'),
            heading: t('subscriptionHeading'),
            subtitle: t('subscriptionSubtitle'),
            paragraph: t('subscriptionParagraph'),
            bullets: [
              t('subscriptionBullet1'),
              t('subscriptionBullet2'),
              t('subscriptionBullet3')
            ]
          },
          {
            id: 3,
            icon: Building2,
            shortTitle: t('listingShort'),
            heading: t('listingHeading'),
            subtitle: t('listingSubtitle'),
            paragraph: t('listingParagraph'),
            bullets: [
              t('listingBullet1'),
              t('listingBullet2'),
              t('listingBullet3')
            ]
          },
          {
            id: 4,
            icon: MapPin,
            shortTitle: t('auditShort'),
            heading: t('auditHeading'),
            subtitle: t('auditSubtitle'),
            paragraph: t('auditParagraph'),
            bullets: [
              t('auditBullet1'),
              t('auditBullet2'),
              t('auditBullet3')
            ]
          },
          {
            id: 5,
            icon: Sparkles,
            shortTitle: t('earningsShort'),
            heading: t('earningsHeading'),
            subtitle: t('earningsSubtitle'),
            paragraph: t('earningsParagraph'),
            bullets: [
              t('earningsBullet1'),
              t('earningsBullet2'),
              t('earningsBullet3')
            ]
          }
        ];
        const stepsData = lang === 'en' && cmsContent?.how_it_works?.steps ? cmsContent.how_it_works.steps.map(s => ({
          ...s,
          icon: iconMap[s.icon_name] || Sparkles
        })) : defaultSteps;
        return (
          <>
            <HowItWorksModal 
              isOpen={showHowItWorksModal} 
              onClose={() => setShowHowItWorksModal(false)} 
              user={user} 
              navigate={navigate} 
              steps={stepsData}
              t={t}
            />

            {selectedPost && (
              <div 
                className="fixed inset-0 bg-charcoal/70 backdrop-blur-md flex items-center justify-center z-[99999] p-4 md:p-6 transition-all duration-300 animate-fade-in" 
                onClick={() => setSelectedPost(null)}
              >
                <div 
                  className="bg-white rounded-3xl max-w-5xl w-full max-h-[85vh] md:max-h-[80vh] overflow-hidden shadow-elevated border border-gray-100 flex flex-col md:flex-row relative animate-scale-up" 
                  onClick={(e) => e.stopPropagation()}
                >
                  
                  {/* Left Column: Image Banner (Desktop) / Top Banner (Mobile) */}
                  <div className="relative w-full md:w-[42%] h-[240px] md:h-auto overflow-hidden bg-charcoal-deep shrink-0">
                    <img 
                      src={getImageUrl(selectedPost.image_url)} 
                      alt={selectedPost.title} 
                      className="w-full h-full object-cover opacity-90 transition-transform duration-700 hover:scale-[1.02]"
                    />
                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-charcoal-deep/90 via-charcoal-deep/40 to-transparent z-10"></div>
                    
                    {/* Floating Info inside Image Column */}
                    <div className="absolute bottom-6 left-6 right-6 z-20 text-white">
                      <span className="inline-block px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[10px] font-bold uppercase tracking-widest text-white mb-3 shadow-sm">
                        {selectedPost.read_time || '5 min read'}
                      </span>
                      <h4 className="text-lg md:text-xl font-bold tracking-tight font-serif italic text-sand-100 leading-tight">
                        "Curated perspectives on short-term rentals and spaces."
                      </h4>
                    </div>
                  </div>

                  {/* Right Column: Article Details & Content */}
                  <div className="flex-1 flex flex-col min-w-0 relative h-[calc(85vh-240px)] md:h-auto">
                    
                    {/* Header Controls */}
                    <div className="flex items-center justify-between p-6 md:p-8 pb-4 border-b border-sand-100">
                      {/* Date & Tagline */}
                      <div className="flex items-center space-x-2 text-xs font-bold text-terracotta uppercase tracking-[0.2em]">
                        <span>{t('ourJournal')}</span>
                        <span className="text-charcoal-muted font-normal">•</span>
                        <span className="text-charcoal-muted">{selectedPost.date}</span>
                      </div>
                      
                      {/* Close Button inside header controls */}
                      <button
                        onClick={() => setSelectedPost(null)}
                        className="w-10 h-10 rounded-full bg-gray-50 hover:bg-terracotta hover:text-white flex items-center justify-center transition-all text-charcoal shadow-sm hover:scale-[1.02] active:scale-95"
                        title="Close article"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Scrollable Article Text */}
                    <div className="overflow-y-auto px-6 md:px-8 py-6 custom-scrollbar flex-1 space-y-6">
                      
                      {/* Title */}
                      <h3 className="text-2xl md:text-3xl font-bold text-charcoal tracking-tight leading-tight">
                        {selectedPost.title}
                      </h3>

                      {/* Author Info */}
                      <div className="flex items-center space-x-3 bg-stone/70 border border-gray-100 rounded-2xl p-4">
                        <div className="w-10 h-10 rounded-full bg-sage text-white flex items-center justify-center text-sm font-bold tracking-tight shadow-sm shrink-0">
                          {selectedPost.author?.[0] || 'A'}
                        </div>
                        <div>
                          <p className="text-sm font-bold tracking-tight text-charcoal leading-tight">{selectedPost.author}</p>
                          <p className="text-[11px] text-charcoal-muted font-bold uppercase tracking-wider mt-0.5">X-Space360 Editorial Desk</p>
                        </div>
                      </div>

                      {/* Article Paragraphs */}
                      <div className="text-charcoal-light font-semibold text-sm md:text-base leading-relaxed space-y-5">
                        {selectedPost.content ? (
                          <ReactMarkdown>{selectedPost.content}</ReactMarkdown>
                        ) : selectedPost.id === 'p1' ? (
                          <>
                            <p className="first-letter:text-5xl first-letter:font-bold tracking-tight first-letter:text-terracotta first-letter:mr-3 first-letter:float-left">
                              The real estate landscape is undergoing a massive paradigm shift. Traditional long-term leasing, once the gold standard of property investment, is rapidly losing ground to the dynamic world of short-term rentals (STRs). With the rise of hybrid work models, digital nomadism, and a growing consumer preference for unique, home-like experiences over standardized hotel rooms, properties listed on platforms like X-Space360 are seeing unprecedented demand.
                            </p>
                            <p>
                              What makes short-term renting so lucrative? The math is simple but powerful. Instead of locking in a fixed monthly rent for 11 or 24 months, hosts can optimize pricing daily, weekly, or hourly based on real-time market demand. During peak holiday seasons, weekend getaways, or major local conferences, daily rates can surge, enabling hosts to earn up to 3x more monthly revenue compared to traditional tenancy. Even with average occupancy rates around 60-70%, the net income yields are substantially higher.
                            </p>
                            <p className="bg-sage/10 border-l-4 border-sage p-4 rounded-r-xl italic font-serif text-charcoal font-medium my-6">
                              "Short-term renting isn't just about yielding higher returns; it's about retaining absolute control over your asset, choosing when to host, and ensuring top-tier maintenance under our strict verification guidelines."
                            </p>
                            <p>
                              Furthermore, platforms like X-Space360 eliminate the typical headaches associated with property hosting. Through automated calendar syncing (such as iCal feed integrations), verified digital KYC (using Aadhaar and secure mobile OTPs), and secure checkout locks powered by double-signature Razorpay integrations, the risk of payment defaults or double-bookings is reduced to zero. Whether you own a luxury residential villa, a chic co-working space, or an event rooftop, unlocking your property's short-term potential is the ultimate way to build a robust, passive income stream in 2026.
                            </p>
                          </>
                        ) : selectedPost.id === 'p2' ? (
                          <>
                            <p className="first-letter:text-5xl first-letter:font-bold tracking-tight first-letter:text-terracotta first-letter:mr-3 first-letter:float-left">
                              Aesthetics are no longer optional—they are the key driver of your property's daily listing value. In a crowded marketplace, guests browse with their eyes first. If your listing features premium design, curated color palettes, and thoughtful lighting, it immediately commands attention. More importantly, as remote and hybrid work becomes a permanent fixture of modern professional life, integrating a functional, high-end workspace into your rental is one of the highest-ROI improvements you can make.
                            </p>
                            <p>
                              To design a five-star workspace, start with the color psychology. Move away from stark office whites or harsh primary colors. Instead, adopt a curated palette of warm sand, rich terracotta, and calming sage green. These organic tones feel premium, relaxed, and incredibly inviting in photos. Next, invest in an ergonomic chair that combines physical comfort with high-end style, paired with a spacious wooden desk. Position the workspace near natural light, but ensure you install adjustable warm-toned task lighting for late-night productivity sessions.
                            </p>
                            <p className="bg-terracotta/5 border-l-4 border-terracotta p-4 rounded-r-xl italic font-serif text-charcoal font-medium my-6">
                              "In premium lodging, a workspace is no longer a luxury addition; it is an expectations baseline. Seamless integration of ergonomics and high-speed tech justifies up to a 30% daily rate premium."
                            </p>
                            <p>
                              Finally, complement the physical design with seamless technology. A blazing-fast, dedicated Wi-Fi connection is non-negotiable. Provide universal charging docks, clean cable management, and a high-quality secondary monitor if possible. By elevating the workspace from a simple desk-in-a-corner to a dedicated, premium workstation, you transform your property into a prime destination for work-cations, justifying a much higher daily price point and earning glowing five-star reviews from every guest.
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="first-letter:text-5xl first-letter:font-bold tracking-tight first-letter:text-terracotta first-letter:mr-3 first-letter:float-left">
                              {selectedPost.excerpt}
                            </p>
                            <p>
                              Curation, technology, and superior customer service are at the core of X-Space360. By focusing on rich aesthetics, verified properties, and high-speed amenities, we ensure both guests and hosts enjoy a premium, seamless renting experience.
                            </p>
                            <p>
                              We invite you to explore other articles on our journal to stay updated on the latest short-term rental trends, hosting tips, and travel destinations in India.
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            )}
          </>
        );
      })()}
    </div>
  );
};

export default LandingPage;

