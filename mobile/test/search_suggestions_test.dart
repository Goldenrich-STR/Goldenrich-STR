import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/models/property_model.dart';
import 'package:goldenrich_str_mobile/views/guest/search_suggestions.dart';

PropertyModel _p(String title, String category, String type, String city) =>
    PropertyModel.fromJson({
      'property_id': title,
      'title': title,
      'category': category,
      'property_type': type,
      'city': city,
      'address': '12 Main Road',
    });

void main() {
  final all = [
    _p('Univate Conference Hall', 'commercial', 'conference_room', 'Nashik'),
    _p('Sula Lawn', 'event_venue', 'wedding_lawn', 'Nashik'),
    _p('Pine Villa', 'residential', 'villa', 'Igatpuri'),
  ];

  test('city, category and our own properties are suggested', () {
    final nas = buildSuggestions('nas', all);
    expect(nas.cities, ['Nashik']);

    final conf = buildSuggestions('conference', all);
    expect(conf.categories.map((e) => e.key), ['Commercial']);
    expect(conf.properties.map((p) => p.title), ['Univate Conference Hall']);

    final villa = buildSuggestions('villa', all);
    expect(villa.categories.map((e) => e.key), ['Residential']);
    expect(villa.properties.map((p) => p.title), ['Pine Villa']);

    final wedding = buildSuggestions('wedd', all);
    expect(wedding.categories.map((e) => e.key), ['Event Venue']);
    expect(wedding.properties.map((p) => p.title), ['Sula Lawn']);
  });

  test('an empty box suggests nothing; a city of ours comes from the data', () {
    expect(buildSuggestions('', all).isEmpty, isTrue);
    expect(buildSuggestions('igat', all).cities, ['Igatpuri']);
    expect(buildSuggestions('zzzz', all).isEmpty, isTrue);
  });
}
