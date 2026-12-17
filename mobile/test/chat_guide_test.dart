import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/models/property_model.dart';
import 'package:goldenrich_str_mobile/views/guest/chat_guide.dart';

PropertyModel _p(int i, String city, String type, int guests, int price) =>
    PropertyModel.fromJson({
      'property_id': 'p$i',
      'title': 'Space $i',
      'city': city,
      'property_type': type,
      'category': 'residential',
      'max_guests': guests,
      'price_per_night': price,
      'customer_price_per_night': price,
    });

void main() {
  final list = [
    for (var i = 0; i < 20; i++)
      _p(i, i.isEven ? 'Nashik ' : 'PUNE', i % 3 == 0 ? 'villa' : 'apartment',
          2 + i, 1000 + i * 500),
  ];

  test('every offered option leads to at least one space', () {
    var state = <String, dynamic>{};
    for (var step = 0; step < 8; step++) {
      final reply = guideReply(state, list);
      if (reply.properties.isNotEmpty) break;
      for (final o in reply.options) {
        expect(guideReply(o.state, list).text, isNot(contains('could not')));
      }
      state = reply.options.first.state;
    }
    expect(guideReply(state, list).properties, isNotEmpty);
  });

  test('messy city names are merged and all results can be paged through', () {
    final first = guideReply(const {}, list);
    expect(first.options.map((o) => o.label),
        containsAll(['Nashik (10)', 'Pune (10)']));
    var reply = guideReply(const {'show': true}, list);
    final seen = <String>{...reply.properties.map((p) => p.propertyId)};
    while (reply.options.first.label.startsWith('Show more')) {
      reply = guideReply(reply.options.first.state, list);
      seen.addAll(reply.properties.map((p) => p.propertyId));
    }
    expect(seen.length, list.length);
  });
}
