// Explore menu and city tabs, built from whatever listings are live.
const MAIN_PLACES = ['Nashik', 'Pune', 'Alibaug', 'Karjat', 'Lonavala', 'Goa'];

// The same five collections as "Discover Our Collection" on the home page.
const VILLA_TYPES = ['villa', 'farmhouse'];
const SERIES_MIN_NIGHTLY_PRICE = 50000;
const typeOf = (listing) => listing.property_type || listing.type || '';
const priceOf = (listing) => Number(listing.customer_price_per_night || listing.price_per_night || 0);

const COLLECTIONS = [
  {
    key: 'villas',
    label: 'Villas',
    has: (l) => l.category === 'residential' && VILLA_TYPES.includes(typeOf(l)),
    params: { category: 'residential', property_type: 'villa,farmhouse' },
  },
  {
    key: 'series',
    label: 'X-Space Series',
    has: (l) => typeOf(l) === 'villa' && priceOf(l) >= SERIES_MIN_NIGHTLY_PRICE,
    params: { signature: 'true' },
  },
  {
    key: 'banquet-halls',
    label: 'Banquet Halls',
    has: (l) => l.category === 'event_venue',
    params: { category: 'event_venue' },
  },
  {
    key: 'homestays',
    label: 'Homestays',
    has: (l) => l.category === 'residential' && !VILLA_TYPES.includes(typeOf(l)),
    params: { category: 'residential', property_type: 'not:villa,farmhouse' },
  },
  {
    key: 'coworking',
    label: 'Coworking Spaces',
    has: (l) => l.category === 'commercial',
    params: { category: 'commercial' },
  },
];

const placesOf = (listing) => [...new Set(
  [listing.city, listing.locality].map((name) => String(name || '').trim()).filter(Boolean),
)];

export const isInPlace = (listing, place) => placesOf(listing)
  .some((name) => name.toLowerCase() === place.toLowerCase());

export const weekendPlaces = (listings) => MAIN_PLACES
  .filter((place) => listings.some((listing) => isInPlace(listing, place)));

const tally = (map, key, make) => {
  if (!map.has(key)) map.set(key, { count: 0, ...make() });
  const entry = map.get(key);
  entry.count += 1;
  return entry;
};

const biggestFirst = (map) => [...map.values()].sort((a, b) => b.count - a.count);

const statesFor = (listings, { label, params }) => {
  const states = new Map();
  listings.forEach((listing) => {
    const stateName = String(listing.state || '').trim() || 'Other';
    const state = tally(states, stateName, () => ({ state: stateName, places: new Map() }));
    placesOf(listing).forEach((name) => tally(state.places, name, () => ({ name })));
  });
  return biggestFirst(states).map(({ state, places }) => ({
    state,
    items: biggestFirst(places).map(({ name }) => ({
      label: `${label} in ${name}`,
      params: { ...params, city: name },
    })),
  })).filter((group) => group.items.length);
};

// One tab per collection that has at least one listing.
export const buildExploreTabs = (listings) => COLLECTIONS.map((collection) => ({
  key: collection.key,
  label: collection.label,
  states: statesFor((listings || []).filter(collection.has), collection),
})).filter((tab) => tab.states.length);

// Most listed first. Places nobody lists keep their given order at the end.
export const orderByListings = (destinations, listings) => {
  const count = ({ name, query }) => (listings || [])
    .filter((listing) => isInPlace(listing, name) || (query && isInPlace(listing, query))).length;
  return destinations
    .map((destination) => [destination, count(destination)])
    .sort((a, b) => b[1] - a[1])
    .map(([destination]) => destination);
};
