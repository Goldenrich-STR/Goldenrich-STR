/** Tap-only deep conversation: project questions and questions about one property. */
import bank from '../data/novaQuestions.json';
import { priceOfListing, typeLabel, unitOf, cityOf } from './chatGuide';

export const topicsReply = (text = 'Pick a topic. Every answer leads to more questions.') => ({
  text,
  followUps: [
    ...bank.categories.map((c) => ({ label: `${c.title} (${c.questions.length})`, topic: { c: c.id, asked: [] } })),
    { label: 'Find a space', guide: {} },
  ],
});

export const topicReply = ({ c, q, asked = [] }) => {
  const cat = bank.categories.find((x) => x.id === c);
  if (!cat) return topicsReply();
  const done = q === undefined ? asked : [...asked, q];
  const rest = cat.questions.map((item, i) => [item, i]).filter(([, i]) => !done.includes(i));
  return {
    text: q === undefined ? `**${cat.title}**: what would you like to know?` : cat.questions[q].a,
    followUps: [
      ...rest.map(([item, i]) => ({ label: item.q, topic: { c, q: i, asked: done } })),
      { label: 'Other topics', topics: true },
      { label: 'Find a space', guide: {} },
    ],
  };
};

const money = (n) => `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;
const list = (v) => (Array.isArray(v) ? v : [])
  .map((a) => typeLabel(typeof a === 'string' ? a : a?.name || ''))
  .filter(Boolean);
const yes = (v, a, b) => (v ? a : b);

/** Each answer comes only from that listing's own data; a question with no data is not offered. */
const PROPERTY_QUESTIONS = [
  ['What is the price?', (p) => (priceOfListing(p) ? `${p.has_units ? 'From ' : ''}**${money(priceOfListing(p))}** per ${unitOf(p)}. Taxes and charges are shown before you pay.` : null)],
  ['How many people can come?', (p) => (p.max_guests ? `Up to **${p.max_guests}** people.` : null)],
  ['Where is it?', (p) => [p.city && cityOf(p), p.state].filter(Boolean).join(', ') || null],
  ['What type of space is it?', (p) => (p.property_type ? `${typeLabel(p.property_type)}${p.bhk_type ? `, ${String(p.bhk_type).toUpperCase()}` : ''}.` : null)],
  ['Which amenities does it have?', (p) => (list(p.amenities).length ? list(p.amenities).join(', ') : null)],
  ['Which rooms or units are there?', (p) => (p.units?.length ? p.units.map((u) => `* ${u.name}: ${u.max_guests} people, ${money(u.price_per_night)}`).join('\n') : null)],
  ['Is it instant booking?', (p) => yes(p.instant_booking || p.booking_mode === 'INSTANT_BOOK', 'Yes, you pay and it is confirmed at once.', 'No. You send a request and pay after the host approves.')],
  ['Check-in and check-out time?', (p) => (p.check_in_time && p.check_out_time ? `Check-in **${p.check_in_time}**, check-out **${p.check_out_time}**.` : null)],
  ['Is there a minimum stay?', (p) => (p.minimum_stay_days ? `Minimum **${p.minimum_stay_days}** ${unitOf(p)}${p.minimum_stay_days > 1 ? 's' : ''}.` : null)],
  ['Are pets allowed?', (p) => (typeof p.pet_friendly === 'boolean' ? yes(p.pet_friendly, 'Yes, pets are allowed.', 'No, pets are not allowed.') : null)],
  ['Is smoking allowed?', (p) => (typeof p.smoking_allowed === 'boolean' ? yes(p.smoking_allowed, 'Yes.', 'No.') : null)],
  ['Is a cook available?', (p) => (p.cook_price ? `Yes, ${money(p.cook_price)} per day.` : null)],
  ['Charge for an extra person?', (p) => (p.extra_guest_price ? `${money(p.extra_guest_price)} per extra person.` : null)],
  ['What is the rating?', (p) => (Number(p.rating) > 0 ? `**${Number(p.rating).toFixed(1)}** from ${p.review_count || 0} reviews.` : 'No reviews yet.')],
  ['Tell me about it', (p) => (p.description ? String(p.description).slice(0, 600) : null)],
];

export const propertyReply = (property, { q, asked = [] }, link) => {
  const done = q === undefined ? asked : [...asked, q];
  const rest = PROPERTY_QUESTIONS.map(([question, answer], i) => ({ question, i, has: answer(property) }))
    .filter((x) => x.has && !done.includes(x.i));
  const id = property.property_id || property.id;
  return {
    text: q === undefined ? `**${property.title}**: what would you like to know?` : PROPERTY_QUESTIONS[q][1](property),
    links: [{ label: 'Open and book', href: link }],
    followUps: [
      ...rest.map((x) => ({ label: x.question, about: { id, q: x.i, asked: done } })),
      ...(property.city ? [{ label: `More in ${cityOf(property)}`, guide: { city: cityOf(property) } }] : []),
      { label: 'Booking help', topic: { c: 'booking', asked: [] } },
      { label: 'Start over', guide: {} },
    ],
  };
};
