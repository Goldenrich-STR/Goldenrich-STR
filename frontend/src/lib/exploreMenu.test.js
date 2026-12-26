import { buildExploreTabs, weekendPlaces, isInPlace, orderByListings } from './exploreMenu';

const item = (property_type, city, state = 'Maharashtra', locality = '', category = 'residential', price = 9000) => (
  { property_type, category, city, state, locality, price_per_night: price }
);
const listings = [
  item('villa', 'Nashik'), item('villa', 'Nashik'), item('villa', 'Pune', 'Maharashtra', 'Lonavala'),
  item('farmhouse', 'Satara'), item('apartment', 'Nashik'), item('villa', 'Goa', 'Goa'),
];

test('tabs follow the home page collections, grouped by state then place', () => {
  const tabs = buildExploreTabs([
    ...listings,
    item('villa', 'Karjat', 'Maharashtra', '', 'residential', 58000),
    item('rooftop', 'Pune', 'Maharashtra', '', 'event_venue'),
    item('private_office', 'Nashik', 'Maharashtra', '', 'commercial'),
  ]);
  expect(tabs.map((t) => t.label)).toEqual(['Villas', 'X-Space Series', 'Banquet Halls', 'Homestays', 'Coworking Spaces']);
  expect(tabs[0].states.map((s) => s.state)).toEqual(['Maharashtra', 'Goa']);
  expect(tabs[0].states[0].items[0]).toEqual({
    label: 'Villas in Nashik',
    params: { category: 'residential', property_type: 'villa,farmhouse', city: 'Nashik' },
  });
  expect(tabs[1].states[0].items).toEqual([{ label: 'X-Space Series in Karjat', params: { signature: 'true', city: 'Karjat' } }]);
});

test('a collection with no listings gets no tab', () => {
  expect(buildExploreTabs(listings).map((t) => t.label)).toEqual(['Villas', 'Homestays']);
});

test('weekend tabs show only the main places that have listings, in a fixed order', () => {
  expect(weekendPlaces(listings)).toEqual(['Nashik', 'Pune', 'Lonavala', 'Goa']);
});

test('a listing belongs to its town and its district', () => {
  const lonavala = item('villa', 'Pune', 'Maharashtra', 'Lonavala');
  expect(isInPlace(lonavala, 'lonavala')).toBe(true);
  expect(isInPlace(lonavala, 'Pune')).toBe(true);
  expect(isInPlace(lonavala, 'Nashik')).toBe(false);
});

test('destinations with more listings come first, the others keep their order', () => {
  const order = orderByListings([{ name: 'Matheran' }, { name: 'Pune' }, { name: 'Kashid' }, { name: 'Nashik' }], listings);
  expect(order.map((d) => d.name)).toEqual(['Nashik', 'Pune', 'Matheran', 'Kashid']);
});
