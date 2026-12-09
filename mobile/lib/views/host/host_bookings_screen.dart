import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../models/booking_model.dart';
import '../../providers/ai_call_provider.dart';
import '../../providers/booking_provider.dart';
import '../../theme.dart';
import '../../utils/currency_formatter.dart';
import '../guest/ai_call_log_dialog.dart';
import '../shared/cancellation_dialogs.dart';
import '../shared/property_image.dart';

const _ink = Color(0xFF1B1924);
const _muted = Color(0xFF6B7280);
const _line = Color(0xFFE6E6E6);

/// Same page as the website's "Bookings Manager": totals, then every property
/// with its reservations, guest profile and price details.
class HostBookingsScreen extends StatefulWidget {
  const HostBookingsScreen({super.key});

  @override
  State<HostBookingsScreen> createState() => _HostBookingsScreenState();
}

class _HostBookingsScreenState extends State<HostBookingsScreen> {
  String _status = 'all';
  String _search = '';
  final _searchController = TextEditingController();
  final Map<String, bool> _collapsed = {};

  static const _filters = [
    ('all', 'All reservations'),
    ('confirmed', 'Confirmed'),
    ('soft_lock', 'Pending payment'),
    ('cancelled', 'Cancelled / rejected requests'),
    ('completed', 'Completed'),
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BookingProvider>().getHostBookings();
      context.read<AICallProvider>().getMyCalls();
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- helpers
  Map<String, dynamic> _raw(BookingModel b) => b.raw;

  String _statusKey(BookingModel b) {
    final today = DateTime.now().toIso8601String().substring(0, 10);
    final s = b.bookingStatus.toLowerCase();
    if (s == 'confirmed' && b.checkOutDate.compareTo(today) < 0) {
      return 'completed';
    }
    return s == 'pending' ? 'soft_lock' : s;
  }

  bool _rejectedRequest(BookingModel b) {
    final refund = _raw(b)['refund'];
    return b.cancellationStatus == 'rejected' ||
        (refund is Map && refund['status'] == 'rejected');
  }

  DateTime _sortTime(BookingModel b) {
    final raw = _raw(b);
    for (final k in [
      'confirmed_at',
      'updated_at',
      'created_at',
      'check_in_date'
    ]) {
      final d = DateTime.tryParse('${raw[k] ?? ''}');
      if (d != null) return d;
    }
    return DateTime.fromMillisecondsSinceEpoch(0);
  }

  num _num(dynamic v) => v is num ? v : num.tryParse('${v ?? ''}') ?? 0;

  String _money(dynamic v) => CurrencyFormatter.whole(_num(v).toDouble());

  Future<void> _hostCancel(String bookingId) async {
    final reason = await askReason(
      context,
      title: 'Request host cancellation',
      message:
          'Why can you not honour this booking? Cancellation requires admin confirmation. Host recoverable costs are reviewed separately.',
    );
    if (reason == null || reason.trim().length < 3 || !mounted) return;
    final provider = context.read<BookingProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await provider.hostCancelBooking(bookingId, reason);
    messenger.showSnackBar(SnackBar(
      content: Text(ok
          ? 'Cancellation submitted for admin confirmation.'
          : provider.lastError ?? 'Could not request host cancellation'),
    ));
  }

  // ------------------------------------------------------------------ build
  @override
  Widget build(BuildContext context) {
    final provider = context.watch<BookingProvider>();
    final all = provider.hostBookings;

    // totals
    final propertyIds = <String>{};
    var confirmedStays = 0, pending = 0;
    double revenue = 0;
    for (final b in all) {
      final k = _statusKey(b);
      if (b.propertyId.isNotEmpty) propertyIds.add(b.propertyId);
      if (k == 'confirmed' || k == 'completed') {
        confirmedStays++;
        revenue += b.totalAmount;
      } else if (k == 'soft_lock') {
        pending++;
      }
    }

    // group by property, then filter inside each group
    final q = _search.toLowerCase();
    final groups = <String, List<BookingModel>>{};
    for (final b in all) {
      (groups[b.propertyId.isEmpty ? 'unknown' : b.propertyId] ??= []).add(b);
    }
    final shown = <_Group>[];
    for (final entry in groups.entries) {
      final list = entry.value;
      final first = list.first;
      final prop = _raw(first)['property'] is Map
          ? Map<String, dynamic>.from(_raw(first)['property'] as Map)
          : <String, dynamic>{};
      final title =
          '${prop['title'] ?? first.propertyTitle ?? 'Unknown Property'}';
      final city = '${prop['city'] ?? first.propertyCity ?? ''}';
      final filtered = list.where((b) {
        final matches = title.toLowerCase().contains(q) ||
            city.toLowerCase().contains(q) ||
            b.bookingId.toLowerCase().contains(q);
        final k = _statusKey(b);
        final okStatus = _status == 'all' ||
            k == _status ||
            (_status == 'cancelled' && _rejectedRequest(b));
        return matches && okStatus;
      }).toList()
        ..sort((a, b) => _sortTime(b).compareTo(_sortTime(a)));
      if (filtered.isEmpty) continue;
      shown.add(_Group(entry.key, prop, title, city, list, filtered));
    }
    DateTime latest(_Group g) =>
        g.all.map(_sortTime).reduce((x, y) => x.isAfter(y) ? x : y);
    shown.sort((a, b) => latest(b).compareTo(latest(a)));

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: _ink,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        title: Text('Bookings Manager',
            style: GoogleFonts.inter(
                fontSize: 20, fontWeight: FontWeight.w600, color: _ink)),
      ),
      body: provider.isLoading
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.primary))
          : RefreshIndicator(
              color: AppTheme.primary,
              onRefresh: () async {
                await provider.getHostBookings();
                if (context.mounted) {
                  await context.read<AICallProvider>().getMyCalls();
                }
              },
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 40),
                children: [
                  Text(
                      'Track reservations, view guests and monitor earnings per property.',
                      style: GoogleFonts.inter(fontSize: 12.5, color: _muted)),
                  const SizedBox(height: 14),
                  _statsGrid(propertyIds.length, all.length, confirmedStays,
                      pending, revenue),
                  const SizedBox(height: 16),
                  _searchBox(),
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 38,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: _filters.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 8),
                      itemBuilder: (_, i) =>
                          _filterChip(_filters[i].$1, _filters[i].$2),
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (shown.isEmpty)
                    _empty()
                  else
                    for (final g in shown) _propertyGroup(g),
                ],
              ),
            ),
    );
  }

  Widget _statCard(String label, String value, IconData icon, Color tint) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: _line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(label,
                    style: GoogleFonts.inter(fontSize: 11.5, color: _muted)),
              ),
              Container(
                padding: const EdgeInsets.all(7),
                decoration: BoxDecoration(
                  color: tint.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, size: 16, color: tint),
              ),
            ],
          ),
          const SizedBox(height: 10),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(value,
                style: GoogleFonts.inter(
                    fontSize: 22, fontWeight: FontWeight.w700, color: _ink)),
          ),
        ],
      ),
    );
  }

  Widget _statsGrid(int properties, int total, int confirmed, int pending,
      double revenue) {
    return Column(
      children: [
        Row(children: [
          Expanded(
              child: _statCard('Active Properties', '$properties',
                  Icons.apartment_rounded, AppTheme.primary)),
          const SizedBox(width: 12),
          Expanded(
              child: _statCard('Total Bookings', '$total',
                  Icons.event_note_rounded, Colors.indigo)),
        ]),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(
              child: _statCard('Confirmed Stays', '$confirmed',
                  Icons.check_circle_outline_rounded, Colors.green.shade700)),
          const SizedBox(width: 12),
          Expanded(
              child: _statCard('Pending Payments', '$pending',
                  Icons.schedule_rounded, Colors.amber.shade800)),
        ]),
        const SizedBox(height: 12),
        _statCard('Gross Booking Value', CurrencyFormatter.whole(revenue),
            Icons.account_balance_wallet_outlined, Colors.green.shade700),
      ],
    );
  }

  Widget _searchBox() {
    return TextField(
      controller: _searchController,
      onChanged: (v) => setState(() => _search = v.trim()),
      style: GoogleFonts.inter(fontSize: 14, color: _ink),
      decoration: InputDecoration(
        hintText: 'Search by property title, city or Booking ID...',
        hintStyle:
            GoogleFonts.inter(fontSize: 13, color: const Color(0xFF9A9AA5)),
        prefixIcon: const Icon(Icons.search, size: 20),
        suffixIcon: _search.isEmpty
            ? null
            : IconButton(
                icon: const Icon(Icons.clear, size: 18),
                onPressed: () {
                  _searchController.clear();
                  setState(() => _search = '');
                },
              ),
        contentPadding: const EdgeInsets.symmetric(vertical: 0),
        border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: _line)),
        enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: _line)),
      ),
    );
  }

  Widget _filterChip(String key, String label) {
    final active = _status == key;
    return GestureDetector(
      onTap: () => setState(() => _status = key),
      child: Container(
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(
          color: active ? _ink : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: active ? _ink : _line),
        ),
        child: Text(label,
            style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: active ? Colors.white : _ink)),
      ),
    );
  }

  Widget _empty() {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: _line),
      ),
      child: Column(
        children: [
          const Icon(Icons.apartment_rounded, size: 40, color: _muted),
          const SizedBox(height: 12),
          Text('No Bookings Match Criteria',
              style: GoogleFonts.inter(
                  fontSize: 15, fontWeight: FontWeight.w700, color: _ink)),
          const SizedBox(height: 6),
          Text(
              'Adjust your search or filter status to view other properties or bookings.',
              textAlign: TextAlign.center,
              style: GoogleFonts.inter(fontSize: 12.5, color: _muted)),
        ],
      ),
    );
  }

  // --------------------------------------------------------- property group
  Widget _chip(String text, Color tint) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: tint.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: tint.withValues(alpha: 0.35)),
        ),
        child: Text(text,
            style: GoogleFonts.inter(
                fontSize: 10.5, fontWeight: FontWeight.w600, color: tint)),
      );

  Widget _propertyGroup(_Group g) {
    final expanded = !(_collapsed[g.id] ?? false);
    var confirmed = 0, pend = 0, cancelled = 0, completed = 0;
    double earned = 0;
    for (final b in g.all) {
      final k = _statusKey(b);
      if (k == 'confirmed') {
        confirmed++;
        earned += b.totalAmount;
      } else if (k == 'completed') {
        completed++;
        earned += b.totalAmount;
      } else if (k == 'soft_lock') {
        pend++;
      } else if (k == 'cancelled') {
        cancelled++;
      }
    }
    final images = g.prop['images'];
    final image =
        images is List && images.isNotEmpty ? '${images.first}' : null;
    final state = '${g.prop['state'] ?? ''}';

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: _line),
      ),
      child: Column(
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: () => setState(() => _collapsed[g.id] = expanded),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  PropertyImage(
                    imageUrl: image,
                    width: 58,
                    height: 58,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                            [g.city, state]
                                .where((e) => e.trim().isNotEmpty)
                                .join(', ')
                                .toUpperCase(),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.inter(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: const Color(0xFF8A6100))),
                        const SizedBox(height: 2),
                        Text(g.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.inter(
                                fontSize: 15,
                                height: 1.2,
                                fontWeight: FontWeight.w700,
                                color: _ink)),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            _chip(
                                '${g.all.length} Total Reservation${g.all.length == 1 ? '' : 's'}',
                                _ink),
                            if (confirmed > 0)
                              _chip('$confirmed Confirmed',
                                  Colors.green.shade700),
                            if (pend > 0)
                              _chip('$pend Pending', Colors.amber.shade800),
                            if (completed > 0)
                              _chip('$completed Completed', Colors.indigo),
                            if (cancelled > 0)
                              _chip('$cancelled Cancelled',
                                  Colors.red.shade700),
                            if (_status != 'all')
                              _chip('Showing ${g.shown.length} matching',
                                  AppTheme.primary),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text('Total Earned: ${CurrencyFormatter.whole(earned)}',
                            style: GoogleFonts.inter(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: Colors.green.shade700)),
                      ],
                    ),
                  ),
                  Icon(
                      expanded
                          ? Icons.keyboard_arrow_up
                          : Icons.keyboard_arrow_down,
                      color: _muted),
                ],
              ),
            ),
          ),
          if (expanded)
            Container(
              decoration: const BoxDecoration(
                  border: Border(top: BorderSide(color: _line))),
              padding: const EdgeInsets.all(14),
              child: Column(
                children: [
                  for (var i = 0; i < g.shown.length; i++) ...[
                    if (i > 0)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 14),
                        child: Divider(height: 1, color: _line),
                      ),
                    _bookingTile(g.shown[i]),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }

  // ------------------------------------------------------------ one booking
  Widget _infoTile(IconData icon, String label, String value, [String? sub]) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFF7F7F7),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          Icon(icon, size: 18, color: const Color(0xFF8A6100)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label.toUpperCase(),
                    style: GoogleFonts.inter(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w600,
                        color: _muted)),
                Text(value,
                    style: GoogleFonts.inter(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: _ink)),
                if (sub != null)
                  Text(sub,
                      style: GoogleFonts.inter(fontSize: 11, color: _muted)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _priceRow(String label, String value,
      {bool bold = false, Color? color}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Expanded(
            child: Text(label,
                style: GoogleFonts.inter(
                    fontSize: bold ? 13 : 12,
                    fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
                    color: color ?? (bold ? _ink : _muted))),
          ),
          Text(value,
              style: GoogleFonts.inter(
                  fontSize: bold ? 13 : 12,
                  fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
                  color: color ?? _ink)),
        ],
      ),
    );
  }

  Widget _label(String text) => Text(text,
      style: GoogleFonts.inter(
          fontSize: 9.5, fontWeight: FontWeight.w600, color: _muted));

  Widget _bookingTile(BookingModel b) {
    final raw = _raw(b);
    final key = _statusKey(b);
    final (badgeText, badgeColor, badgeIcon) = switch (key) {
      'soft_lock' => ('Pending payment', Colors.amber.shade800, Icons.schedule),
      'cancelled' => ('Cancelled', Colors.red.shade700, Icons.cancel_outlined),
      'completed' =>
        ('Completed', Colors.indigo, Icons.check_circle_outline),
      _ => (
          'Confirmed',
          Colors.green.shade700,
          Icons.check_circle_outline
        ),
    };
    final prop = raw['property'] is Map ? raw['property'] as Map : const {};
    final category = '${prop['category'] ?? b.propertyCategory ?? ''}';
    final inD = DateTime.tryParse(b.checkInDate);
    final outD = DateTime.tryParse(b.checkOutDate);
    final n = inD != null && outD != null
        ? outD.difference(inD).inDays.clamp(1, 9999)
        : 1;
    final unitWord =
        category == 'commercial' || category == 'event_venue' ? 'day' : 'night';
    final guest = raw['guest'] is Map ? raw['guest'] as Map : null;
    final slot = '${raw['selected_slot'] ?? ''}';
    final food = '${raw['food_preference'] ?? ''}';
    final unit = '${raw['unit_name'] ?? raw['unit_id'] ?? ''}';
    final refund = raw['refund'] is Map ? raw['refund'] as Map : const {};
    final matchingCall = context.read<AICallProvider>().myCalls.firstWhere(
          (c) => c['booking_id'] == b.bookingId,
          orElse: () => null,
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                  color: const Color(0xFFF3F3F6),
                  borderRadius: BorderRadius.circular(8)),
              child: Text('ID: ${b.bookingId}',
                  style: GoogleFonts.inter(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      color: _muted)),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: badgeColor.withValues(alpha: 0.10),
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: badgeColor.withValues(alpha: 0.35)),
              ),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(badgeIcon, size: 13, color: badgeColor),
                const SizedBox(width: 4),
                Text(badgeText.toUpperCase(),
                    style: GoogleFonts.inter(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: badgeColor)),
              ]),
            ),
            if (matchingCall != null)
              GestureDetector(
                onTap: () => showDialog(
                  context: context,
                  builder: (_) => AICallLogDialog(
                      call: Map<String, dynamic>.from(matchingCall)),
                ),
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.green.shade50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: Colors.green.shade200),
                  ),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(Icons.phone_in_talk,
                        size: 12, color: Colors.green.shade700),
                    const SizedBox(width: 4),
                    Text('AI CALL LOG',
                        style: GoogleFonts.inter(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: Colors.green.shade700)),
                  ]),
                ),
              ),
          ],
        ),
        if (_rejectedRequest(b)) ...[
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.red.shade50,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.red.shade200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Cancellation request rejected',
                    style: GoogleFonts.inter(
                        fontSize: 13, fontWeight: FontWeight.w700)),
                if (b.bookingStatus.toLowerCase() != 'cancelled')
                  Text('Booking remains active.',
                      style: GoogleFonts.inter(fontSize: 12)),
                if ('${refund['rejection_reason'] ?? ''}'.isNotEmpty)
                  Text('Reason: ${refund['rejection_reason']}',
                      style: GoogleFonts.inter(fontSize: 12)),
              ],
            ),
          ),
        ],
        if (unit.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text('Booked unit: $unit',
              style: GoogleFonts.inter(
                  fontSize: 13, fontWeight: FontWeight.w600, color: _ink)),
        ],
        const SizedBox(height: 10),
        _infoTile(
          Icons.calendar_today_outlined,
          'Duration',
          '${b.checkInDate} to ${b.checkOutDate}${b.hoursLabel.isEmpty ? '' : ', ${b.hoursLabel}'}',
          '($n $unitWord${n == 1 ? '' : 's'})',
        ),
        const SizedBox(height: 8),
        _infoTile(Icons.people_outline, 'Guests',
            '${b.numberOfGuests} Guest${b.numberOfGuests == 1 ? '' : 's'}'),
        if (slot.isNotEmpty || food.isNotEmpty) ...[
          const SizedBox(height: 8),
          _infoTile(
            Icons.restaurant_outlined,
            'Preferences',
            [
              if (slot.isNotEmpty) 'Slot: $slot',
              if (food.isNotEmpty) 'Food: ${food.replaceAll('_', ' ')}',
            ].join(' | '),
          ),
        ],
        const SizedBox(height: 8),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFFF7F7F7),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label('GUEST PROFILE'),
              const SizedBox(height: 6),
              if (guest != null) ...[
                Text('${guest['full_name'] ?? b.guestName ?? 'Guest'}',
                    style: GoogleFonts.inter(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: _ink)),
                const SizedBox(height: 4),
                Row(children: [
                  const Icon(Icons.mail_outline, size: 14, color: _muted),
                  const SizedBox(width: 6),
                  Expanded(
                      child: Text('${guest['email'] ?? ''}',
                          style:
                              GoogleFonts.inter(fontSize: 12, color: _muted))),
                ]),
                const SizedBox(height: 2),
                Row(children: [
                  const Icon(Icons.phone_outlined, size: 14, color: _muted),
                  const SizedBox(width: 6),
                  Text(
                      '${guest['phone'] ?? ''}'.isEmpty
                          ? 'No phone number'
                          : '${guest['phone']}',
                      style: GoogleFonts.inter(fontSize: 12, color: _muted)),
                ]),
              ] else
                Text('Guest details loading or unavailable',
                    style: GoogleFonts.inter(
                        fontSize: 12,
                        fontStyle: FontStyle.italic,
                        color: _muted)),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFFF7F7F7),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            children: [
              _priceRow('Base Price:', _money(raw['base_amount'])),
              _priceRow('Service Fee (10%):', _money(raw['service_fee'])),
              _priceRow('Taxes & GST (${_num(raw['tax_percent'])}%):',
                  _money(raw['taxes'])),
              if (b.discountAmount > 0)
                _priceRow('Coupon Discount:',
                    '-${CurrencyFormatter.whole(b.discountAmount)}',
                    color: Colors.red.shade600),
              const Divider(height: 14, color: _line),
              _priceRow('Total Amount:', CurrencyFormatter.whole(b.totalAmount),
                  bold: true),
              if (b.bookingStatus.toLowerCase() == 'confirmed') ...[
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    onPressed: b.cancellationStatus == 'requested'
                        ? null
                        : () => _hostCancel(b.bookingId),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.red.shade700,
                      side: BorderSide(color: Colors.red.shade200),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12)),
                    ),
                    child: Text(
                      b.cancellationStatus == 'requested'
                          ? 'Cancellation requested. Awaiting admin confirmation.'
                          : 'Request host cancellation',
                      textAlign: TextAlign.center,
                      style: GoogleFonts.inter(
                          fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 8),
              const Divider(height: 1, color: _line),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _label('PAYMENT TYPE'),
                        Text(
                            '${raw['payment_type'] ?? 'Full'}'
                                .replaceAll('_', ' '),
                            style: GoogleFonts.inter(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: _ink)),
                      ],
                    ),
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      _label('PAID AMOUNT'),
                      Text(CurrencyFormatter.whole(b.paidAmount),
                          style: GoogleFonts.inter(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: Colors.green.shade700)),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Group {
  final String id;
  final Map<String, dynamic> prop;
  final String title;
  final String city;
  final List<BookingModel> all;
  final List<BookingModel> shown;

  _Group(this.id, this.prop, this.title, this.city, this.all, this.shown);
}
