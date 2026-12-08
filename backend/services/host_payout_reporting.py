"""Read-only host payout projection using the same calculator as admin settlements."""
from copy import deepcopy
from services.booking_calculation_service import calculate_host_payout_breakdown, money

REFRESHABLE = {'pending', 'eligible', 'needs_destination', 'failed'}

async def host_payout_projection(db, payout, booking):
    row = deepcopy(payout)
    booking = booking or {}
    row['settlement_hold'] = bool(row.get('settlement_hold') or booking.get('settlement_hold') or booking.get('cancellation_status') == 'requested')
    # Never reprice payments already sent or in flight.
    if booking and str(row.get('status', '')).lower() in REFRESHABLE:
        context = {**booking,
            'host_id': booking.get('host_id') or booking.get('owner_id') or booking.get('host_user_id') or row.get('host_id'),
            'payout_id': row.get('payout_id')}
        result = await calculate_host_payout_breakdown(db, booking=context)
        row.update(result)
        tds = result.get('tds_breakdown') or {}
        row['tds_rate_percent'] = tds.get('rate_percent') or 0
        row['tds_base_amount'] = int(money(tds.get('tds_base_amount')) * 100)
        row['tds_threshold_crossed'] = bool(tds.get('threshold_crossed'))
    row['financial_basis'] = 'recorded_host_settlement'
    return row
