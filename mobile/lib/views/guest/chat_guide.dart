/// Tap-only guided search for Nova, the same questions as the website
/// (frontend/src/lib/chatGuide.js). Options come from the live listings, show
/// how many match, and never lead to an empty result.
library;

import '../../models/property_model.dart';

const _shown = 8;
const _groups = {
  'residential': 'Stay (villa, apartment...)',
  'commercial': 'Work space (office, meeting room...)',
  'event_venue': 'Event venue (hall, wedding...)',
};

class GuideOption {
  final String label;
  final Map<String, dynamic> state;
  const GuideOption(this.label, this.state);
}

class GuideReply {
  final String text;
  final List<GuideOption> options;
  final List<PropertyModel> properties;
  const GuideReply(this.text,
      {this.options = const [], this.properties = const []});
}

String _titleCase(String s) => s
    .split(' ')
    .where((w) => w.isNotEmpty)
    .map((w) => '${w[0].toUpperCase()}${w.substring(1)}')
    .join(' ');

String _cityOf(PropertyModel p) => _titleCase(p.city.trim().toLowerCase());
String _typeLabel(String t) => _titleCase(t.replaceAll('_', ' '));
String _groupOf(PropertyModel p) => p.isEventVenue
    ? 'event_venue'
    : p.isCommercial
        ? 'commercial'
        : 'residential';

String _money(int n) {
  final s = n.toString();
  if (s.length <= 3) return '₹$s';
  var head = s.substring(0, s.length - 3);
  final parts = <String>[];
  while (head.length > 2) {
    parts.insert(0, head.substring(head.length - 2));
    head = head.substring(0, head.length - 2);
  }
  parts.insert(0, head);
  return '₹${parts.join(',')},${s.substring(s.length - 3)}';
}

bool _matches(PropertyModel p, Map<String, dynamic> s) =>
    (s['group'] == null || _groupOf(p) == s['group']) &&
    (s['city'] == null || _cityOf(p) == s['city']) &&
    (s['type'] == null || p.propertyType == s['type']) &&
    (s['guests'] == null || p.maxGuests >= (s['guests'] as int)) &&
    (s['budget'] == null || p.customerDisplayPrice.round() <= (s['budget'] as int));

List<MapEntry<String, int>> _countBy(
    List<PropertyModel> list, String Function(PropertyModel) key) {
  final map = <String, int>{};
  for (final p in list) {
    final k = key(p);
    if (k.isNotEmpty) map[k] = (map[k] ?? 0) + 1;
  }
  return map.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
}

String _summary(Map<String, dynamic> s) => [
      if (s['type'] != null)
        _typeLabel(s['type'] as String)
      else if (s['group'] != null)
        _groups[s['group']]!.split(' (').first,
      if (s['city'] != null) 'in ${s['city']}',
      if (s['guests'] != null) 'for ${s['guests']}+ people',
      if (s['budget'] != null) 'up to ${_money(s['budget'] as int)}',
    ].join(' ');

/// The next thing worth asking, skipping questions with only one answer.
(String, String, List<(String, int, Map<String, dynamic>)>)? _nextQuestion(
    Map<String, dynamic> s, List<PropertyModel> list, List<String> done) {
  if (s['group'] == null && !done.contains('group')) {
    final opts = _countBy(list, _groupOf);
    if (opts.length > 1) {
      return ('group', 'What are you looking for?', [
        for (final o in opts) (_groups[o.key]!, o.value, {'group': o.key})
      ]);
    }
  }
  if (s['city'] == null && !done.contains('city')) {
    final opts = _countBy(list, _cityOf);
    if (opts.length > 1) {
      return ('city', 'Which city or area?', [
        for (final o in opts) (o.key, o.value, {'city': o.key})
      ]);
    }
  }
  if (s['type'] == null && !done.contains('type')) {
    final opts = _countBy(list, (p) => p.propertyType);
    if (opts.length > 1) {
      return ('type', 'What type of space?', [
        for (final o in opts) (_typeLabel(o.key), o.value, {'type': o.key})
      ]);
    }
  }
  if (s['guests'] == null && !done.contains('guests') && list.length > _shown) {
    final opts = <(String, int, Map<String, dynamic>)>[];
    var last = -1;
    for (final v in const [2, 4, 6, 10, 20, 50, 100, 300]) {
      final n = list.where((p) => p.maxGuests >= v).length;
      if (n > 0 && n < list.length && n != last) {
        opts.add(('$v+ people', n, {'guests': v}));
        last = n;
      }
    }
    if (opts.isNotEmpty) return ('guests', 'How many people?', opts);
  }
  if (s['budget'] == null && !done.contains('budget') && list.length > _shown) {
    final prices = list
        .map((p) => p.customerDisplayPrice.round())
        .where((n) => n > 0)
        .toList()
      ..sort();
    final opts = <(String, int, Map<String, dynamic>)>[];
    final used = <int>{};
    for (final q in const [0.25, 0.5, 0.75]) {
      if (prices.isEmpty) break;
      final v = (prices[(prices.length * q).floor()] / 500).ceil() * 500;
      final n = prices.where((x) => x <= v).length;
      if (v > 0 && n < prices.length && used.add(v)) {
        opts.add(('Up to ${_money(v)}', n, {'budget': v}));
      }
    }
    if (opts.isNotEmpty) return ('budget', 'What is your budget?', opts);
  }
  return null;
}

/// Builds Nova's reply for one point in the conversation.
GuideReply guideReply(Map<String, dynamic> state, List<PropertyModel> listings) {
  final s = Map<String, dynamic>.from(state);
  final done = List<String>.from(s['done'] as List? ?? const []);
  const startOver = GuideOption('Start over', {});
  final list = listings.where((p) => _matches(p, s)).toList();
  if (list.isEmpty) {
    return const GuideReply('I could not find a live space for that yet.',
        options: [startOver]);
  }
  final summary = _summary(s);

  final question = s['show'] == true ? null : _nextQuestion(s, list, done);
  if (question != null) {
    final (key, text, options) = question;
    final lead = summary.isEmpty
        ? 'I have **${list.length} live spaces**.'
        : '**$summary**: ${list.length} spaces.';
    return GuideReply('$lead\n\n$text', options: [
      for (final (label, n, patch) in options)
        GuideOption('$label ($n)', {...s, ...patch}),
      GuideOption('Any / skip', {...s, 'done': [...done, key]}),
      GuideOption('Show all ${list.length} now', {...s, 'show': true}),
      if (summary.isNotEmpty) startOver,
    ]);
  }

  final sorted = [...list];
  final sort = s['sort'];
  if (sort == 'low') {
    sorted.sort((a, b) => a.customerDisplayPrice.compareTo(b.customerDisplayPrice));
  } else if (sort == 'high') {
    sorted.sort((a, b) => b.customerDisplayPrice.compareTo(a.customerDisplayPrice));
  }
  final from = s['from'] as int? ?? 0;
  final page = sorted.skip(from).take(_shown).toList();
  final left = sorted.length - from - page.length;
  final base = <String, dynamic>{...s, 'show': true, 'from': 0};
  Map<String, dynamic> reopen(String key) => {
        ...s,
        key: null,
        'show': false,
        'from': 0,
        'done': done.where((k) => k != key).toList(),
      };
  return GuideReply(
    'Showing **${from + 1}–${from + page.length} of ${sorted.length}**${summary.isEmpty ? '' : ' · $summary'}.',
    properties: page,
    options: [
      if (left > 0)
        GuideOption('Show more ($left left)',
            {...s, 'show': true, 'from': from + page.length}),
      if (sorted.length > 1 && sort != 'low')
        GuideOption('Lowest price first', {...base, 'sort': 'low'}),
      if (sorted.length > 1 && sort != 'high')
        GuideOption('Premium first', {...base, 'sort': 'high'}),
      if (s['city'] != null) GuideOption('Change city', reopen('city')),
      if (s['budget'] != null) GuideOption('Change budget', reopen('budget')),
      startOver,
    ],
  );
}
