import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../models/property_model.dart';
import '../../theme.dart';
import '../../utils/currency_formatter.dart';

/// Booking rules and choices, the same as the website's property page.

/// An event venue keeps its policies as JSON inside `house_rules`.
Map<String, dynamic> venuePolicies(PropertyModel p) {
  if (!p.isEventVenue) return const {};
  try {
    final data = jsonDecode(p.houseRules ?? '');
    return data is Map ? Map<String, dynamic>.from(data) : const {};
  } catch (_) {
    return const {};
  }
}

const _slotNames = {
  'morning': 'Morning Slot',
  'afternoon': 'Afternoon Slot',
  'evening': 'Evening Slot',
};

/// The host's own timings; the website's three default slots when none are set.
Map<String, String> eventSlots(PropertyModel p) {
  final policies = venuePolicies(p);
  final slots = <String, String>{};
  for (final entry in _slotNames.entries) {
    final start = '${policies['timings_${entry.key}_start'] ?? ''}';
    final end = '${policies['timings_${entry.key}_end'] ?? ''}';
    if (start.isNotEmpty && end.isNotEmpty) {
      slots[entry.key] = '${entry.value} ($start to $end)';
    }
  }
  if (slots.isNotEmpty) return slots;
  return const {
    'morning': 'Morning Slot (07:00 AM to 02:00 PM)',
    'afternoon': 'Afternoon Slot (03:00 PM to 10:00 PM)',
    'evening': 'Evening Slot (06:00 PM to midnight)',
  };
}

/// "Venue Policies" cards on the property page.
List<MapEntry<String, String>> venuePolicyRows(PropertyModel p) {
  final policies = venuePolicies(p);
  final rows = <MapEntry<String, String>>[];
  final used = <String>{};
  for (final entry in _slotNames.entries) {
    final startKey = 'timings_${entry.key}_start';
    final endKey = 'timings_${entry.key}_end';
    final start = '${policies[startKey] ?? ''}';
    final end = '${policies[endKey] ?? ''}';
    if (start.isNotEmpty && end.isNotEmpty) {
      rows.add(MapEntry(entry.value, '$start to $end'));
      used.addAll([startKey, endKey]);
    }
  }
  policies.forEach((key, value) {
    if (used.contains(key) || value == null || value == false) return;
    var text = value == true ? 'Yes' : '$value'.trim();
    if (text.isEmpty || text == '0') return;
    if ((key == 'taxes' || key == 'advance') && !text.endsWith('%')) {
      text = '$text%';
    }
    final label = key
        .split('_')
        .where((w) => w.isNotEmpty)
        .map((w) => '${w[0].toUpperCase()}${w.substring(1)}')
        .join(' ');
    rows.add(MapEntry(label, text));
  });
  return rows;
}

double advancePercent(PropertyModel p) {
  final raw = '${venuePolicies(p)['advance'] ?? ''}'.replaceAll('%', '').trim();
  final value = double.tryParse(raw);
  return value == null || value < 0 || value > 100 ? 50 : value;
}

String percentLabel(double v) => v == v.roundToDouble() ? '${v.round()}' : '$v';

/// Food the venue really serves, with the price per plate.
Map<String, double> foodChoices(PropertyModel p) {
  final type = p.foodType ?? '';
  bool serves(String kind) => type.isEmpty || type == 'both' || type == kind;
  return {
    if ((p.vegPrice ?? 0) > 0 && serves('veg')) 'veg': p.vegPrice!,
    if ((p.nonVegPrice ?? 0) > 0 && serves('non_veg'))
      'non_veg': p.nonVegPrice!,
  };
}

String defaultFood(PropertyModel p) {
  if (p.foodType == 'veg' || p.foodType == 'non_veg') return p.foodType!;
  if ((p.vegPrice ?? 0) > 0) return 'veg';
  if ((p.nonVegPrice ?? 0) > 0) return 'non_veg';
  return '';
}

String foodName(String key) =>
    key == 'non_veg' ? 'Non Vegetarian' : 'Vegetarian';

/// Event dates are inclusive (one day = same start and end); stays count nights.
int stayUnits(PropertyModel p, DateTime from, DateTime to) {
  final days = DateTime.utc(
    to.year,
    to.month,
    to.day,
  ).difference(DateTime.utc(from.year, from.month, from.day)).inDays;
  return p.isEventVenue ? days + 1 : days;
}

String? minimumStayError(PropertyModel p, DateTime? from, DateTime? to) {
  if (p.isHourly || from == null || to == null) return null;
  final minimum = p.minimumStayDays < 1 ? 1 : p.minimumStayDays;
  if (stayUnits(p, from, to) >= minimum) return null;
  return p.isCommercial || p.isEventVenue
      ? 'Minimum booking duration is $minimum day(s)'
      : 'Minimum stay is $minimum night(s)';
}

/// A home with an extra-guest charge takes more guests than its capacity.
bool extraGuestsAllowed(PropertyModel p) =>
    !p.isEventVenue && (p.extraGuestPrice ?? 0) > 0;

/// Wording for the extra-person charge: staff in offices, guests in homes.
String extraWord(PropertyModel p) => p.isCommercial ? 'staff' : 'guest';
String extraUnitWord(PropertyModel p) =>
    p.isHourly ? 'hour' : (p.isCommercial ? 'day' : 'night');

/// "Rs 800": the host's extra-guest price, rounded like the website does.
String extraGuestPriceLabel(PropertyModel p) {
  final a = p.extraGuestPrice ?? 0;
  final v = a >= 500 ? (a / 100).round() * 100 : a.round();
  return 'Rs $v';
}

int guestLimit(PropertyModel p, int capacity) =>
    extraGuestsAllowed(p) ? 1000 : capacity;

int capacityOf(PropertyModel p, String? unitId) {
  for (final u in p.units) {
    if (u.unitId == unitId) return u.maxGuests;
  }
  return p.maxGuests;
}

/// The server's quote refuses more guests than the capacity, although booking
/// them is allowed with the extra charge. So ask for the capacity and add the
/// extra charge here; the real total is confirmed again before payment.
Future<Map<String, dynamic>?> quoteWithExtraGuests(
  Future<Map<String, dynamic>?> Function(Map<String, dynamic>) createQuote,
  Map<String, dynamic> payload,
  PropertyModel p,
) async {
  final capacity = capacityOf(p, payload['unit_id'] as String?);
  final guests = (payload['number_of_guests'] as num?)?.toInt() ?? 1;
  if (guests <= capacity || !extraGuestsAllowed(p)) return createQuote(payload);
  final quote = await createQuote({...payload, 'number_of_guests': capacity});
  if (quote == null) return null;
  num read(String key) => (quote[key] as num?) ?? 0;
  final units = (quote['duration_units'] as num?) ?? 1;
  final fee = p.extraGuestPrice! * (guests - capacity) * units;
  final tax =
      fee *
      (((quote['tax_percent'] ?? quote['gst_percent']) as num?) ?? 0) /
      100;
  return {
    ...quote,
    'extra_guest_fee': read('extra_guest_fee') + fee,
    'taxes': read('taxes') + tax,
    'total_amount': read('total_amount') + fee + tax,
    'payable_now': read('payable_now') + fee + tax,
    'estimated': true,
  };
}

/// "Venue Rent" and "Food Charges" lines, worded like the website.
List<MapEntry<String, String>> eventPriceLines(
  PropertyModel p,
  Map<String, dynamic> quote,
  String food,
  int guests,
  int days,
) {
  final dayWord = days == 1 ? 'day' : 'days';
  final plate = foodChoices(p)[food] ?? 0;
  final foodTotal = plate * guests * days;
  num read(String key) => (quote[key] as num?) ?? 0;
  final rent =
      (quote['customer_rate_amount'] as num?) ??
      (read('base_amount') + read('service_fee'));
  final venue = rent - foodTotal;
  final money = CurrencyFormatter.format;
  return [
    MapEntry(
      'Venue Rent: ${money(days > 0 ? venue / days : venue)} × $days $dayWord =',
      money(venue),
    ),
    if (foodTotal > 0)
      MapEntry(
        'Food Charges: ${money(plate)} × $guests Guests × $days $dayWord =',
        money(foodTotal),
      ),
  ];
}

/// The website's wording when more guests than the capacity are chosen.
String guestCapacityMessage(PropertyModel p, int max) => p.isCommercial
    ? 'Total staff count cannot exceed the maximum capacity of $max staff'
    : 'Guest count cannot exceed the maximum capacity of $max guests';

const eventGuestOptions = {
  100: 'Less than 100',
  200: '100-200',
  300: '200-300',
  400: '300-400',
  500: '400-500',
};

/// The website starts at "Less than 100"; a smaller venue starts at its capacity.
int defaultEventGuests(int capacity) =>
    capacity >= 100 || capacity < 1 ? 100 : capacity;

Widget _heading(String text) => Padding(
  padding: const EdgeInsets.only(bottom: 10, top: 6),
  child: Text(
    text,
    style: GoogleFonts.inter(
      fontSize: 15,
      fontWeight: FontWeight.w600,
      color: AppTheme.charcoal,
    ),
  ),
);

Widget _option({
  required bool selected,
  required String title,
  String? trailing,
  required VoidCallback onTap,
}) => Padding(
  padding: const EdgeInsets.only(bottom: 8),
  child: InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(12),
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      decoration: BoxDecoration(
        color: selected
            ? AppTheme.primary.withValues(alpha: 0.05)
            : Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: selected ? AppTheme.primary : AppTheme.border,
          width: 1.5,
        ),
      ),
      child: Row(
        children: [
          Icon(
            selected ? Icons.radio_button_checked : Icons.radio_button_off,
            size: 20,
            color: selected ? AppTheme.primary : AppTheme.charcoalMuted,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              title,
              style: GoogleFonts.inter(
                fontSize: 13.5,
                fontWeight: FontWeight.w600,
                color: AppTheme.charcoal,
              ),
            ),
          ),
          if (trailing != null)
            Text(
              trailing,
              style: GoogleFonts.inter(
                fontSize: 13.5,
                fontWeight: FontWeight.w600,
                color: AppTheme.charcoal,
              ),
            ),
        ],
      ),
    ),
  ),
);

/// "Food Preference" and "Select Timing Slot".
class EventChoices extends StatelessWidget {
  final PropertyModel property;
  final String slot;
  final String food;
  final ValueChanged<String> onSlot;
  final ValueChanged<String> onFood;

  const EventChoices({
    super.key,
    required this.property,
    required this.slot,
    required this.food,
    required this.onSlot,
    required this.onFood,
  });

  @override
  Widget build(BuildContext context) {
    final foods = foodChoices(property);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (foods.isNotEmpty) ...[
          _heading('Food Preference'),
          for (final f in foods.entries)
            _option(
              selected: food == f.key,
              title: foodName(f.key),
              trailing: '${CurrencyFormatter.whole(f.value)} /Plate',
              onTap: () => onFood(f.key),
            ),
        ],
        _heading('Select Timing Slot'),
        for (final s in eventSlots(property).entries)
          _option(
            selected: slot == s.key,
            title: s.value,
            onTap: () => onSlot(s.key),
          ),
      ],
    );
  }
}

/// "Advance (X%)" or "Pay Full Amount", with the amounts once they are known.
class PaymentModeChoice extends StatelessWidget {
  final PropertyModel property;
  final String value;
  final double? total;
  final ValueChanged<String> onChanged;

  const PaymentModeChoice({
    super.key,
    required this.property,
    required this.value,
    required this.onChanged,
    this.total,
  });

  @override
  Widget build(BuildContext context) {
    final percent = advancePercent(property);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _heading('Select Payment Mode'),
        _option(
          selected: value == 'advance',
          title: 'Advance (${percentLabel(percent)}%)',
          trailing: total == null
              ? null
              : CurrencyFormatter.whole(total! * percent / 100),
          onTap: () => onChanged('advance'),
        ),
        _option(
          selected: value == 'full',
          title: 'Pay Full Amount',
          trailing: total == null ? null : CurrencyFormatter.whole(total),
          onTap: () => onChanged('full'),
        ),
      ],
    );
  }
}

/// The website's event guest list: five ranges, or "Other" with a number.
class EventGuestPicker extends StatefulWidget {
  final int value;
  final ValueChanged<int> onChanged;

  /// The venue's capacity; more than this shows a message.
  final int? max;
  final String? overMessage;

  const EventGuestPicker({
    super.key,
    required this.value,
    required this.onChanged,
    this.max,
    this.overMessage,
  });

  @override
  State<EventGuestPicker> createState() => _EventGuestPickerState();
}

class _EventGuestPickerState extends State<EventGuestPicker> {
  late bool _other = !eventGuestOptions.containsKey(widget.value);
  late final _count = TextEditingController(
    text: _other && widget.value > 0 ? '${widget.value}' : '',
  );

  @override
  void dispose() {
    _count.dispose();
    super.dispose();
  }

  Widget _chip(String label, bool selected, VoidCallback onTap) => ChoiceChip(
    label: Text(label),
    selected: selected,
    onSelected: (_) => onTap(),
  );

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final o in eventGuestOptions.entries.where(
              (o) =>
                  widget.max == null ||
                  o.key == 100 ||
                  o.key - 100 < widget.max!,
            ))
              _chip(o.value, !_other && widget.value == o.key, () {
                setState(() => _other = false);
                widget.onChanged(o.key);
              }),
            _chip('Other', _other, () {
              setState(() => _other = true);
              widget.onChanged(int.tryParse(_count.text) ?? 0);
            }),
          ],
        ),
        if (_other)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: TextField(
              controller: _count,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(
                labelText: 'Enter Guest Count',
                border: OutlineInputBorder(),
              ),
              onChanged: (v) => widget.onChanged(int.tryParse(v) ?? 0),
            ),
          ),
        if (widget.max != null && widget.value > widget.max!)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.error_outline, size: 18, color: Colors.red),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    widget.overMessage ??
                        'Guest count cannot exceed the maximum capacity of ${widget.max} guests',
                    style: GoogleFonts.inter(
                      fontSize: 12.5,
                      height: 1.4,
                      color: Colors.red,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// "Booking Quotation" window. Returns 'full' or 'advance' on "Confirm & Pay".
class QuotationSheet extends StatefulWidget {
  final PropertyModel property;
  final Map<String, dynamic> quote;
  final String guestName;
  final String guestEmail;
  final DateTime from;
  final DateTime to;
  final String slot;
  final String food;
  final int guests;
  final String paymentType;
  final void Function(String text) onShare;

  const QuotationSheet({
    super.key,
    required this.property,
    required this.quote,
    required this.guestName,
    required this.guestEmail,
    required this.from,
    required this.to,
    required this.slot,
    required this.food,
    required this.guests,
    required this.paymentType,
    required this.onShare,
  });

  @override
  State<QuotationSheet> createState() => _QuotationSheetState();
}

class _QuotationSheetState extends State<QuotationSheet> {
  late String _mode = widget.paymentType;
  late final String _number =
      'QTN-${100000 + DateTime.now().millisecondsSinceEpoch % 900000}';

  static String _date(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  num _read(String key) => (widget.quote[key] as num?) ?? 0;

  List<MapEntry<String, String>> get _rows {
    final p = widget.property;
    final days = stayUnits(p, widget.from, widget.to);
    final money = CurrencyFormatter.format;
    return [
      ...eventPriceLines(p, widget.quote, widget.food, widget.guests, days),
      if (_read('cleaning_fee') > 0)
        MapEntry('Cleaning fee', money(_read('cleaning_fee'))),
      if (_read('convenience_fee') > 0)
        MapEntry('Convenience fee', money(_read('convenience_fee'))),
      if (_read('discount_amount') > 0)
        MapEntry('Coupon Discount', '-${money(_read('discount_amount'))}'),
      MapEntry('Taxes & GST', money(_read('taxes'))),
      MapEntry('Total Amount', money(_read('total_amount'))),
    ];
  }

  List<MapEntry<String, String>> get _details {
    final p = widget.property;
    final days = stayUnits(p, widget.from, widget.to);
    return [
      MapEntry('Venue Details', '${p.title}, ${p.city}, ${p.state}'),
      MapEntry(
        'Guest Details',
        '${widget.guestName.isEmpty ? 'Valued Guest' : widget.guestName}, ${widget.guestEmail.isEmpty ? 'N/A' : widget.guestEmail}',
      ),
      MapEntry('Duration', '$days Day${days > 1 ? 's' : ''}'),
      MapEntry('Dates', '${_date(widget.from)} to ${_date(widget.to)}'),
      MapEntry('Selected Slot', eventSlots(p)[widget.slot] ?? widget.slot),
    ];
  }

  String get _text => [
    'X-SPACE360 - Booking Quotation',
    'Quotation No: $_number',
    'Date: ${_date(DateTime.now())}',
    '',
    for (final r in _details) '${r.key}: ${r.value}',
    '',
    for (final r in _rows) '${r.key}: ${r.value}',
  ].join('\n');

  Widget _line(String label, String value, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Text(
            label,
            style: GoogleFonts.inter(
              fontSize: 13,
              fontWeight: strong ? FontWeight.w600 : FontWeight.w500,
            ),
          ),
        ),
        const SizedBox(width: 12),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.right,
            style: GoogleFonts.inter(fontSize: 13, fontWeight: FontWeight.w700),
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final rows = _rows;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Booking Quotation',
              style: GoogleFonts.playfairDisplay(
                fontSize: 20,
                fontWeight: FontWeight.w600,
              ),
            ),
            Text(
              'Quotation No: $_number',
              style: GoogleFonts.inter(
                fontSize: 12,
                color: AppTheme.charcoalMuted,
              ),
            ),
            const SizedBox(height: 10),
            for (final r in _details) _line(r.key, r.value),
            const Divider(height: 24),
            for (final r in rows)
              _line(r.key, r.value, strong: r.key == 'Total Amount'),
            const SizedBox(height: 8),
            PaymentModeChoice(
              property: widget.property,
              value: _mode,
              total: _read('total_amount').toDouble(),
              onChanged: (v) => setState(() => _mode = v),
            ),
            const SizedBox(height: 6),
            OutlinedButton(
              onPressed: () => widget.onShare(_text),
              child: const Text('Download Quotation'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pop(context, _mode),
              child: Text(
                'Confirm & Pay (${_mode == 'advance' ? '${percentLabel(advancePercent(widget.property))}% Advance' : 'Full'})',
              ),
            ),
          ],
        ),
      ),
    );
  }
}
