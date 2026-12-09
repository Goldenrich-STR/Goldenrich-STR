import '../../models/property_model.dart';

/// What the search box suggests: cities, categories and X-Space's own properties.
class SearchSuggestions {
  final List<String> cities;
  final List<MapEntry<String, String>> categories; // label -> short line
  final List<PropertyModel> properties;

  const SearchSuggestions(this.cities, this.categories, this.properties);

  bool get isEmpty => cities.isEmpty && categories.isEmpty && properties.isEmpty;
}

const defaultCities = [
  'Nashik', 'Pune', 'Mumbai', 'Igatpuri', 'Trimbakeshwar', 'Alibaug',
  'Karjat', 'Lonavala', 'Bhandardara', 'Goa',
];

const _categories = {
  'Residential': [
    'Villas, homestays and apartments',
    'residential stay stays villa villas homestay home apartment resort bungalow farmhouse flat room',
  ],
  'Commercial': [
    'Offices, co-working and meeting rooms',
    'commercial office offices cowork co-working work workspace conference meeting seminar desk cabin shop',
  ],
  'Event Venue': [
    'Weddings, parties and events',
    'event events venue venues wedding party banquet hall lawn function celebration',
  ],
};

String _clean(String v) => v.trim().toLowerCase().replaceAll('_', ' ');

SearchSuggestions buildSuggestions(
    String rawQuery, List<PropertyModel> properties) {
  final query = _clean(rawQuery);
  if (query.isEmpty) return const SearchSuggestions([], [], []);

  final cityNames = <String>{
    ...defaultCities,
    for (final p in properties)
      if (p.city.trim().isNotEmpty) p.city.trim(),
  };
  final cities =
      cityNames.where((c) => c.toLowerCase().contains(query)).take(6).toList();

  final categories = <MapEntry<String, String>>[
    for (final e in _categories.entries)
      if (e.key.toLowerCase().contains(query) ||
          e.value[1].split(' ').any((w) => w.startsWith(query)))
        MapEntry(e.key, e.value[0]),
  ];

  final matched = query.length < 2
      ? <PropertyModel>[]
      : properties.where((p) {
          return [p.title, p.city, p.address, p.propertyType, p.category]
              .any((v) => _clean(v).contains(query));
        }).take(5).toList();

  return SearchSuggestions(cities, categories, matched);
}

String niceLabel(String value) => value
    .replaceAll('_', ' ')
    .split(' ')
    .where((w) => w.isNotEmpty)
    .map((w) => '${w[0].toUpperCase()}${w.substring(1)}')
    .join(' ');
