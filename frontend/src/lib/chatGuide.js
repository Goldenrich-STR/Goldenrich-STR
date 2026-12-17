/**
 * Tap-only guided search for the assistant. Every option is built from the live
 * listings, shows how many match, and never leads to an empty result.
 */
const GROUPS = {
  residential: 'Stay (villa, apartment...)',
  commercial: 'Work space (office, meeting room...)',
  event_venue: 'Event venue (hall, wedding...)',
};
const PAGE = 100;
const SHOWN = 8;

const idOf = (p) => p.property_id || p.id;
export const cityOf = (p) => String(p.city || '').trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
export const priceOfListing = (p) => Math.round(Number(p?.display_price_per_night ?? p?.customer_price_per_night ?? p?.price_per_night ?? 0));
export const typeLabel = (t) => String(t || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** "/night" only for stays; venues are per day, work spaces follow their cycle. */
export const unitOf = (p) => {
  const cycle = String(p?.pricing_cycle || '').toLowerCase();
  if (cycle.startsWith('hour')) return 'hour';
  if (cycle.startsWith('week')) return 'week';
  if (cycle.startsWith('month')) return 'month';
  return p?.category === 'commercial' || p?.category === 'event_venue' ? 'day' : 'night';
};

/** Reads every live listing, page by page. */
export const fetchAllListings = async (search) => {
  const all = [];
  const seen = new Set();
  for (let skip = 0; skip < 5000; skip += PAGE) {
    const res = await search({ limit: PAGE, skip });
    const page = Array.isArray(res.data) ? res.data : res.data?.properties || [];
    const fresh = page.filter((p) => !seen.has(idOf(p)));
    fresh.forEach((p) => seen.add(idOf(p)));
    all.push(...fresh);
    if (page.length < PAGE || !fresh.length) break;
  }
  return all;
};

const matches = (p, s) => (!s.group || p.category === s.group)
  && (!s.city || cityOf(p) === s.city)
  && (!s.type || p.property_type === s.type)
  && (!s.guests || Number(p.max_guests || 0) >= s.guests)
  && (!s.budget || priceOfListing(p) <= s.budget);

const countBy = (list, key) => {
  const map = new Map();
  list.forEach((p) => { const k = key(p); if (k) map.set(k, (map.get(k) || 0) + 1); });
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
};

const money = (n) => `₹${n.toLocaleString('en-IN')}`;

/** Round price steps taken from the listings themselves. */
const budgetSteps = (list) => {
  const prices = list.map(priceOfListing).filter((n) => n > 0).sort((a, b) => a - b);
  const steps = [0.25, 0.5, 0.75].map((q) => Math.ceil(prices[Math.floor(prices.length * q)] / 500) * 500);
  return [...new Set(steps)]
    .filter((v) => v > 0)
    .map((v) => [v, prices.filter((n) => n <= v).length])
    .filter(([, n]) => n < prices.length);
};

const guestSteps = (list) => [2, 4, 6, 10, 20, 50, 100, 300]
  .map((v) => [v, list.filter((p) => Number(p.max_guests || 0) >= v).length])
  .filter(([, n]) => n > 0 && n < list.length)
  .filter(([, n], i, arr) => i === 0 || n !== arr[i - 1][1]);

/** The next thing worth asking, skipping questions with only one possible answer. */
const nextQuestion = (s, list) => {
  const done = s.done || [];
  const ask = (key, text, options) => ({ key, text, options });
  if (!s.group && !done.includes('group')) {
    const opts = countBy(list, (p) => (GROUPS[p.category] ? p.category : null));
    if (opts.length > 1) return ask('group', 'What are you looking for?', opts.map(([v, n]) => [GROUPS[v], n, { group: v }]));
  }
  if (!s.city && !done.includes('city')) {
    const opts = countBy(list, cityOf);
    if (opts.length > 1) return ask('city', 'Which city or area?', opts.map(([v, n]) => [v, n, { city: v }]));
  }
  if (!s.type && !done.includes('type')) {
    const opts = countBy(list, (p) => p.property_type);
    if (opts.length > 1) return ask('type', 'What type of space?', opts.map(([v, n]) => [typeLabel(v), n, { type: v }]));
  }
  if (!s.guests && !done.includes('guests') && list.length > SHOWN) {
    const opts = guestSteps(list);
    if (opts.length) return ask('guests', 'How many people?', opts.map(([v, n]) => [`${v}+ people`, n, { guests: v }]));
  }
  if (!s.budget && !done.includes('budget') && list.length > SHOWN) {
    const opts = budgetSteps(list);
    const units = new Set(list.map(unitOf));
    const per = units.size === 1 ? ` per ${[...units][0]}` : '';
    if (opts.length) return ask('budget', `What is your budget${per}?`, opts.map(([v, n]) => [`Up to ${money(v)}`, n, { budget: v }]));
  }
  return null;
};

const summary = (s) => [
  s.type ? typeLabel(s.type) : s.group ? GROUPS[s.group].split(' (')[0] : null,
  s.city ? `in ${s.city}` : null,
  s.guests ? `for ${s.guests}+ people` : null,
  s.budget ? `up to ${money(s.budget)}` : null,
].filter(Boolean).join(' ');

const step = (label, state) => ({ label, guide: state });
const startOver = step('Start over', {});

/** Builds the assistant's reply for one point in the conversation. */
export const guideReply = (state, listings) => {
  const s = { done: [], ...state };
  const list = listings.filter((p) => matches(p, s));
  if (!list.length) return { text: 'I could not find a live space for that yet.', followUps: [startOver] };

  const question = s.show ? null : nextQuestion(s, list);
  if (question) {
    return {
      text: `${summary(s) ? `**${summary(s)}**: ${list.length} spaces.\n\n` : `I have **${list.length} live spaces**.\n\n`}${question.text}`,
      followUps: [
        ...question.options.map(([label, n, patch]) => step(`${label} (${n})`, { ...s, ...patch })),
        step('Any / skip', { ...s, done: [...s.done, question.key] }),
        step(`Show all ${list.length} now`, { ...s, show: true }),
        ...(summary(s) ? [startOver] : []),
      ],
    };
  }

  const sorted = [...list].sort((a, b) => {
    if (s.sort === 'low') return priceOfListing(a) - priceOfListing(b);
    if (s.sort === 'high') return priceOfListing(b) - priceOfListing(a);
    if (s.sort === 'rating') return Number(b.rating || 0) - Number(a.rating || 0);
    return 0;
  });
  const from = s.from || 0;
  const page = sorted.slice(from, from + SHOWN);
  const left = sorted.length - from - page.length;
  const base = { ...s, show: true, from: 0 };
  return {
    text: `Showing **${from + 1}–${from + page.length} of ${sorted.length}**${summary(s) ? ` · ${summary(s)}` : ''}.`,
    projects: page,
    followUps: [
      ...(left > 0 ? [step(`Show more (${left} left)`, { ...s, show: true, from: from + page.length })] : []),
      ...(sorted.length > 1 ? [
        ...(s.sort !== 'low' ? [step('Lowest price first', { ...base, sort: 'low' })] : []),
        ...(s.sort !== 'high' ? [step('Premium first', { ...base, sort: 'high' })] : []),
        ...(s.sort !== 'rating' && sorted.some((p) => Number(p.rating) > 0) ? [step('Top rated first', { ...base, sort: 'rating' })] : []),
      ] : []),
      ...(s.city ? [step('Change city', { ...s, city: null, show: false, from: 0, done: s.done.filter((k) => k !== 'city') })] : []),
      ...(s.budget ? [step('Change budget', { ...s, budget: null, show: false, from: 0, done: s.done.filter((k) => k !== 'budget') })] : []),
      { label: 'How do I book?', next: 'how_it_works_guest' },
      startOver,
    ],
  };
};
