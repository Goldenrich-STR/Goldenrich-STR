/// Tap-only deep conversation: project questions and questions about one
/// property, the same as the website (frontend/src/lib/novaTalk.js). The
/// question bank is the website's file, copied to assets/data.
library;

import '../../models/property_model.dart';
import 'booking_rules.dart' show eventSlots;
import 'chat_guide.dart';

class TalkCategory {
  final String id;
  final String title;
  final List<(String, String)> questions;
  const TalkCategory(this.id, this.title, this.questions);
}

List<TalkCategory> parseBank(Map<String, dynamic> json) => [
      for (final c in json['categories'] as List)
        TalkCategory(c['id'] as String, c['title'] as String, [
          for (final q in c['questions'] as List)
            (q['q'] as String, q['a'] as String)
        ])
    ];

const _find = GuideOption('Find a space', {});
const _topics = GuideOption('Other topics', {'topics': true});

GuideReply topicsReply(List<TalkCategory> bank) => GuideReply(
      'Pick a topic. Every answer leads to more questions.',
      options: [
        for (final c in bank)
          GuideOption('${c.title} (${c.questions.length})',
              {'topic': c.id, 'asked': const <int>[]}),
        _find,
      ],
    );

GuideReply topicReply(List<TalkCategory> bank, Map<String, dynamic> state) {
  final found = bank.where((c) => c.id == state['topic']);
  if (found.isEmpty) return topicsReply(bank);
  final cat = found.first;
  final q = state['q'] as int?;
  final done = [...(state['asked'] as List? ?? const []).cast<int>(), if (q != null) q];
  return GuideReply(
    q == null ? '**${cat.title}**: what would you like to know?' : cat.questions[q].$2,
    options: [
      for (var i = 0; i < cat.questions.length; i++)
        if (!done.contains(i))
          GuideOption(cat.questions[i].$1, {'topic': cat.id, 'q': i, 'asked': done}),
      _topics,
      _find,
    ],
  );
}

String _money(double n) {
  final s = n.round().toString();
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

String _label(String v) => v
    .replaceAll('_', ' ')
    .split(' ')
    .where((w) => w.isNotEmpty)
    .map((w) => '${w[0].toUpperCase()}${w.substring(1)}')
    .join(' ');

/// Each answer comes only from that listing's own data; a question with no
/// data is not offered.
final List<(String, String? Function(PropertyModel))> _propertyQuestions = [
  ('What is the price?', (p) => p.customerDisplayPrice > 0 ? '${p.hasUnits ? 'From ' : ''}**${_money(p.customerDisplayPrice)}** per ${p.pricingUnitLabel}. Taxes and charges are shown before you pay.' : null),
  ('How many people can come?', (p) => p.maxGuests > 0 ? 'Up to **${p.maxGuests}** people.' : null),
  ('Where is it?', (p) => p.city.trim().isEmpty ? null : [p.city.trim(), p.state].where((v) => v.isNotEmpty).join(', ')),
  ('What type of space is it?', (p) => p.propertyType.isEmpty ? null : '${_label(p.propertyType)}${p.bhkType.isEmpty ? '' : ', ${p.bhkType.toUpperCase()}'}.'),
  ('Which amenities does it have?', (p) => p.amenities.isEmpty ? null : p.amenities.map(_label).join(', ')),
  ('Which rooms or units are there?', (p) => p.units.isEmpty ? null : p.units.map((u) => '• ${u.name}: ${u.maxGuests} people, ${_money(u.price)}').join('\n')),
  ('Is it instant booking?', (p) => p.isInstantBook ? 'Yes, you pay and it is confirmed at once.' : 'No. You send a request and pay after the host approves.'),
  ('Check-in and check-out time?', (p) => p.isEventVenue ? 'Events run in slots: ${eventSlots(p).values.join(', ')}.' : p.checkInTime.isEmpty || p.checkOutTime.isEmpty ? null : 'Check-in **${p.checkInTime}**, check-out **${p.checkOutTime}**.'),
  ('Is there a minimum stay?', (p) => p.minimumStayDays > 0 ? 'Minimum **${p.minimumStayLabel}**.' : null),
  ('Are pets allowed?', (p) => p.petFriendly ? 'Yes, pets are allowed.' : 'No, pets are not allowed.'),
  ('Is smoking allowed?', (p) => p.smokingAllowed ? 'Yes.' : 'No.'),
  ('Is a cook available?', (p) => (p.cookPrice ?? 0) > 0 ? 'Yes, ${_money(p.cookPrice!)} per day.' : null),
  ('Charge for an extra person?', (p) => (p.extraGuestPrice ?? 0) > 0 ? '${_money(p.extraGuestPrice!)} per extra person.' : null),
  ('What is the rating?', (p) => (p.rating ?? 0) > 0 ? '**${p.rating!.toStringAsFixed(1)}** from ${p.reviewCount ?? 0} reviews.' : 'No reviews yet.'),
  ('Tell me about it', (p) => p.description.isEmpty ? null : p.description.substring(0, p.description.length > 600 ? 600 : p.description.length)),
];

GuideReply propertyReply(PropertyModel p, Map<String, dynamic> state) {
  final q = state['q'] as int?;
  final done = [...(state['asked'] as List? ?? const []).cast<int>(), if (q != null) q];
  final city = _label(p.city.trim().toLowerCase());
  return GuideReply(
    q == null
        ? '**${p.title}**: what would you like to know?'
        : _propertyQuestions[q].$2(p) ?? 'The host has not added this.',
    properties: q == null ? [p] : const [],
    options: [
      for (var i = 0; i < _propertyQuestions.length; i++)
        if (!done.contains(i) && _propertyQuestions[i].$2(p) != null)
          GuideOption(_propertyQuestions[i].$1, {'about': p.propertyId, 'q': i, 'asked': done}),
      if (city.isNotEmpty) GuideOption('More in $city', {'city': city}),
      const GuideOption('Booking help', {'topic': 'booking', 'asked': <int>[]}),
      const GuideOption('Start over', {}),
    ],
  );
}

/// Adds an "Ask about ..." button for every property shown.
GuideReply withAbout(GuideReply reply) => reply.properties.isEmpty
    ? reply
    : GuideReply(reply.text, properties: reply.properties, options: [
        for (final p in reply.properties)
          GuideOption(
              'Ask about ${p.title.length > 28 ? p.title.substring(0, 28) : p.title}',
              {'about': p.propertyId, 'asked': const <int>[]}),
        ...reply.options,
      ]);
