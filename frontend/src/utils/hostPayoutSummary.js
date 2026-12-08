export const PAID_PAYOUT_STATUSES = ['paid', 'processed', 'completed'];
export const UPCOMING_PAYOUT_STATUSES = ['pending', 'eligible', 'processing', 'needs_destination'];
const statusOf = row => String(row?.status || '').toLowerCase();
const isHeld = row => Boolean(row?.settlement_hold || row?.booking?.settlement_hold || row?.booking?.cancellation_status === 'requested' || ['hold', 'on_hold'].includes(statusOf(row)));
const amount = value => Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
const cancelled = row => [row.status, row.booking_status, row.booking?.booking_status].some(value => ['cancelled', 'canceled', 'refunded'].includes(String(value || '').toLowerCase()));
export const hostPayoutSummary = (payouts = []) => {
  const review = payouts.filter(row => row.financial_review_required);
  const rows = payouts.filter(row => !cancelled(row) && !row.financial_review_required);
  const paid = rows.filter(row => PAID_PAYOUT_STATUSES.includes(statusOf(row)));
  const upcoming = rows.filter(row => !PAID_PAYOUT_STATUSES.includes(statusOf(row)) && !isHeld(row) && UPCOMING_PAYOUT_STATUSES.includes(statusOf(row)));
  const held = rows.filter(row => !PAID_PAYOUT_STATUSES.includes(statusOf(row)) && isHeld(row));
  const attention = rows.filter(row => !paid.includes(row) && !upcoming.includes(row) && !held.includes(row));
  const sum = (items, key) => items.reduce((total, row) => total + amount(row[key]), 0);
  const dates = (items, keys) => items.map(row => keys.map(key => row[key]).find(Boolean)).filter(value => value && Number.isFinite(Date.parse(value)));
  const gross = rows.reduce((total, row) => total + amount(row.host_actual_value_amount ?? row.gross_amount), 0);
  const totalNet = sum(rows, 'net_amount');
  const totalTds = sum(rows, 'tds_amount');
  const latestPaid = dates(paid, ['processed_at', 'updated_at', 'eligible_at']).sort((a,b) => Date.parse(b)-Date.parse(a))[0];
  const nextEligible = dates(upcoming, ['eligible_at', 'settlement_due_at']).sort((a,b) => Date.parse(a)-Date.parse(b))[0];
  return { rows, paid, upcoming, totalGross: gross, totalNet, totalTds,
    otherDeductions: gross - totalTds - totalNet, paidNet: sum(paid, 'net_amount'),
    upcomingNet: sum(upcoming, 'net_amount'), heldNet: sum(held, 'net_amount'), attentionNet: sum(attention, 'net_amount'),
    upcomingCount: upcoming.length, reviewCount: review.length, latestPaid, nextEligible };
};
export const hostPayoutTrend = payouts => {
  const { rows } = hostPayoutSummary(payouts);
  const buckets = new Map();
  for (const row of rows) {
    const raw = row.processed_at || row.eligible_at || row.created_at;
    const date = raw ? new Date(raw) : null;
    if (!date || Number.isNaN(date.getTime())) continue;
    const key = date.toISOString().slice(0,10);
    buckets.set(key, (buckets.get(key) || 0) + amount(row.net_amount));
  }
  const data = [...buckets.entries()].sort(([a],[b]) => a.localeCompare(b)).slice(-6);
  const maximum = Math.max(1, ...data.map(([,value]) => value));
  return data.map(([date,value]) => ({ label: new Date(date+'T00:00:00Z').toLocaleDateString('en-IN',{day:'2-digit',month:'short',timeZone:'UTC'}), amount: value, height: Math.max(12,Math.round(value/maximum*118)) }));
};
