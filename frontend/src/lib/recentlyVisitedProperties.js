const RECENTLY_VISITED_KEY = 'recently_visited_properties';
const MAX_RECENTLY_VISITED = 10;

const storageAvailable = () => typeof window !== 'undefined' && Boolean(window.localStorage);

export const getRecentlyVisitedProperties = () => {
  if (!storageAvailable()) return [];
  try {
    const items = JSON.parse(window.localStorage.getItem(RECENTLY_VISITED_KEY) || '[]');
    return Array.isArray(items) ? items : [];
  } catch (e) {
    return [];
  }
};

export const saveRecentlyVisitedProperty = (property) => {
  if (!storageAvailable() || !property?.property_id) return [];

  const item = {
    property_id: property.property_id,
    title: property.title,
    city: property.city,
    state: property.state,
    images: property.images || [],
    img: property.img,
    rating: property.rating,
    max_guests: property.max_guests,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    rooms: property.rooms,
    baths: property.baths,
    category: property.category,
    property_type: property.property_type,
    pricing_cycle: property.pricing_cycle,
    price_per_night: property.price_per_night,
    price: property.price,
    display_price_per_night: property.display_price_per_night,
    customer_price_per_night: property.customer_price_per_night,
    has_units: property.has_units,
    visited_at: new Date().toISOString(),
  };

  const next = [
    item,
    ...getRecentlyVisitedProperties().filter((existing) => existing.property_id !== item.property_id),
  ].slice(0, MAX_RECENTLY_VISITED);

  window.localStorage.setItem(RECENTLY_VISITED_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event('recently-visited-properties-updated'));
  return next;
};

export const RECENTLY_VISITED_PROPERTIES_EVENT = 'recently-visited-properties-updated';

// Cached base rates must never be presented as current customer prices.
export const resolveRecentPropertyPrices = (savedItems, liveItems = []) => {
  const liveById = new Map(liveItems.map((item) => [item.property_id, item]));
  return savedItems.map((item) => {
    const latest = liveById.get(item.property_id);
    const value = latest?.display_price_per_night ?? latest?.customer_price_per_night;
    const valid = value !== null && value !== undefined && value !== '' &&
      Number.isFinite(Number(value)) && Number(value) >= 0;
    return {
      ...item, ...latest, visited_at: item.visited_at,
      recentPriceStatus: valid ? 'ready' : 'unavailable',
    };
  });
};

export const prepareRecentPropertyPrices = (items) => items.map((item) => {
  const value = item.display_price_per_night ?? item.customer_price_per_night;
  const verified = value !== null && value !== undefined && value !== '' &&
    Number.isFinite(Number(value)) && Number(value) >= 0;
  return { ...item, recentPriceStatus: verified ? 'ready' : 'loading' };
});

// Refresh the browser cache silently; dispatching our update event here would
// trigger another API refresh. Storage failures must not hide a valid API price.
export const cacheRecentPropertyPrices = (items) => {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(RECENTLY_VISITED_KEY, JSON.stringify(items.map((item) => {
      const { recentPriceStatus, ...saved } = item;
      if (recentPriceStatus !== 'ready') {
        delete saved.display_price_per_night;
        delete saved.customer_price_per_night;
      }
      return saved;
    })));
  } catch (error) {
    // Browsing still works when local storage is full or disabled.
  }
};
