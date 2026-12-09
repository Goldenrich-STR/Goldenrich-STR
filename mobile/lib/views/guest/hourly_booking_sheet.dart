// Date and time choice for hourly commercial spaces, following the website's
// booking card: Single Day / Multiple Days, then whole-hour start and end times
// inside the property's opening hours.
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../models/property_model.dart';
import '../../theme.dart';

int? _minutes(String? value) {
  final match = RegExp(r'^(\d{1,2}):(\d{2})$').firstMatch(value ?? '');
  if (match == null) return null;
  final total =
      int.parse(match.group(1)!) * 60 + int.parse(match.group(2)!);
  return total <= 24 * 60 && int.parse(match.group(2)!) < 60 ? total : null;
}

String _time(int minutes) =>
    '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';

/// "13:00" -> "01:00 PM"; "24:00" is midnight.
String formatHour(String time) {
  final minutes = _minutes(time);
  if (minutes == null) return time;
  final hour = (minutes ~/ 60) % 24;
  final shown = hour % 12 == 0 ? 12 : hour % 12;
  return '${shown.toString().padLeft(2, '0')}:${time.split(':').last} ${hour >= 12 ? 'PM' : 'AM'}';
}

/// The hours a guest may pick from.
({int opening, int closing}) _window(PropertyModel property) {
  final start = _minutes(property.checkInTime);
  final end = _minutes(property.checkOutTime);
  final opening = start != null && start < 24 * 60 ? start : 0;
  return (
    opening: opening,
    closing: end != null && end > opening ? end : 24 * 60
  );
}

List<String> hourlyStartOptions(PropertyModel property) {
  final window = _window(property);
  return [
    for (var m = 0; m < 24 * 60; m += 60)
      if (m >= window.opening && m < window.closing) _time(m)
  ];
}

List<String> hourlyEndOptions(PropertyModel property, String start) {
  final closing = _window(property).closing;
  final from = _minutes(start) ?? 0;
  return [
    for (var m = 60; m <= 24 * 60; m += 60)
      if (m > from && m <= closing && (m - from) % 60 == 0) _time(m)
  ];
}

class HourlySelection {
  final DateTime from;
  final DateTime to;
  final String start;
  final String end;

  const HourlySelection(this.from, this.to, this.start, this.end);

  int get hours => ((_minutes(end) ?? 0) - (_minutes(start) ?? 0)) ~/ 60;

  int get days =>
      DateTime.utc(to.year, to.month, to.day)
          .difference(DateTime.utc(from.year, from.month, from.day))
          .inDays +
      1;

  String get billableLabel => days > 1
      ? '$days Days × $hours Hrs'
      : '$hours Hour${hours == 1 ? '' : 's'}';

  String get timeLabel => '${formatHour(start)} - ${formatHour(end)}';

  String get dateLabel {
    final format = DateFormat('d MMM');
    return days > 1
        ? '${format.format(from)} to ${format.format(to)}'
        : format.format(from);
  }
}

Future<HourlySelection?> showHourlyBookingSheet(
  BuildContext context,
  PropertyModel property, {
  HourlySelection? initial,
  DateTime? initialDate,
}) =>
    showModalBottomSheet<HourlySelection>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => HourlyBookingSheet(
          property: property, initial: initial, initialDate: initialDate),
    );

class HourlyBookingSheet extends StatefulWidget {
  final PropertyModel property;
  final HourlySelection? initial;
  final DateTime? initialDate;

  const HourlyBookingSheet(
      {super.key, required this.property, this.initial, this.initialDate});

  @override
  State<HourlyBookingSheet> createState() => _HourlyBookingSheetState();
}

class _HourlyBookingSheetState extends State<HourlyBookingSheet> {
  bool _multi = false;
  DateTime? _from;
  DateTime? _to;
  late String _start;
  late String _end;

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    _from = initial?.from ?? widget.initialDate;
    _to = initial?.to;
    _multi = (initial?.days ?? 1) > 1;
    // website default: the property's full opening hours
    final open = _minutes(widget.property.checkInTime);
    final close = _minutes(widget.property.checkOutTime);
    final start = open != null && open < 24 * 60 ? open : 9 * 60;
    final end = close != null && close > start
        ? close
        : (start + 60).clamp(0, 24 * 60);
    _start = initial?.start ?? _time(start);
    _end = initial?.end ?? _time(end);
  }

  HourlySelection? get _selection {
    final to = _multi ? _to : _from;
    if (_from == null || to == null) return null;
    final selection = HourlySelection(_from!, to, _start, _end);
    return selection.hours >= 1 && selection.days >= 1 ? selection : null;
  }

  Future<void> _pick({required bool end}) async {
    final today = DateUtils.dateOnly(DateTime.now());
    final first = end ? (_from ?? today) : today;
    final picked = await showDatePicker(
      context: context,
      initialDate: (end ? _to : _from) ?? first,
      firstDate: first,
      lastDate: today.add(const Duration(days: 365)),
    );
    if (picked == null || !mounted) return;
    setState(() {
      if (end) {
        _to = picked;
      } else {
        _from = picked;
        if (_to != null && _to!.isBefore(picked)) _to = null;
      }
    });
  }

  Widget _dateBox(String label, DateTime? value, VoidCallback onTap) =>
      Expanded(
        child: InkWell(
          onTap: onTap,
          child: InputDecorator(
            decoration: InputDecoration(
                labelText: label, border: const OutlineInputBorder()),
            child: Text(value == null
                ? 'Select Date'
                : DateFormat('d MMM yyyy').format(value)),
          ),
        ),
      );

  Widget _timeBox(String label, String value, List<String> options,
          ValueChanged<String> onChanged) =>
      Expanded(
        child: DropdownButtonFormField<String>(
          key: ValueKey('$label-$value'),
          initialValue: options.contains(value) ? value : null,
          isExpanded: true,
          decoration: InputDecoration(
              labelText: label, border: const OutlineInputBorder()),
          items: [
            for (final option in options)
              DropdownMenuItem(value: option, child: Text(formatHour(option))),
          ],
          onChanged: (v) {
            if (v != null) onChanged(v);
          },
        ),
      );

  @override
  Widget build(BuildContext context) {
    final selection = _selection;
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
            20, 20, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: 8,
              children: [
                for (final multi in [false, true])
                  ChoiceChip(
                    label: Text(multi ? 'Multiple Days' : 'Single Day'),
                    selected: _multi == multi,
                    onSelected: (_) => setState(() => _multi = multi),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
                _multi
                    ? 'Book the same hours on every date in the range.'
                    : 'Book hours for one date.',
                style: const TextStyle(color: AppTheme.charcoalLight)),
            const SizedBox(height: 14),
            Row(
              children: [
                _dateBox(_multi ? 'Start Date' : 'Booking Date', _from,
                    () => _pick(end: false)),
                if (_multi) ...[
                  const SizedBox(width: 10),
                  _dateBox('End Date', _to, () => _pick(end: true)),
                ],
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                _timeBox('Start Time', _start,
                    hourlyStartOptions(widget.property), (v) {
                  setState(() {
                    _start = v;
                    if ((_minutes(_end) ?? 0) <= _minutes(v)!) {
                      _end = _time((_minutes(v)! + 60).clamp(0, 24 * 60));
                    }
                  });
                }),
                const SizedBox(width: 10),
                _timeBox(
                    'End Time',
                    _end,
                    hourlyEndOptions(widget.property, _start),
                    (v) => setState(() => _end = v)),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              selection == null
                  ? 'Choose a date and a valid time'
                  : '${selection.timeLabel} · ${selection.billableLabel}',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: ElevatedButton(
                onPressed: selection == null
                    ? null
                    : () => Navigator.pop(context, selection),
                child: const Text('Done'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
