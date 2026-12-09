import 'package:dio/dio.dart';

import '../config.dart';

/// A city suggested by Google Maps.
class PlaceSuggestion {
  final String description;
  final String city;
  final String secondary;
  final String placeId;

  const PlaceSuggestion(this.description, this.city, this.secondary,
      [this.placeId = '']);
}

/// City suggestions from Google Maps (Places). Needs `GOOGLE_MAPS_API_KEY`;
/// without it, or when Google is not reachable, there are simply no suggestions.
class PlacesService {
  static final Dio _dio = Dio(BaseOptions(
    connectTimeout: const Duration(seconds: 5),
    receiveTimeout: const Duration(seconds: 5),
  ));

  static bool get available => AppConfig.googleMapsKey.isNotEmpty;

  /// Latitude/longitude of a place picked from the suggestions.
  static Future<({double lat, double lng})?> locate(String placeId) async {
    if (!available || placeId.isEmpty) return null;
    try {
      final res = await _dio.get(
        'https://maps.googleapis.com/maps/api/place/details/json',
        queryParameters: {
          'place_id': placeId,
          'fields': 'geometry',
          'key': AppConfig.googleMapsKey,
        },
      );
      final loc = res.data is Map
          ? (res.data['result']?['geometry']?['location'])
          : null;
      if (loc is! Map) return null;
      return (
        lat: (loc['lat'] as num).toDouble(),
        lng: (loc['lng'] as num).toDouble()
      );
    } catch (_) {
      return null;
    }
  }

  /// Any place in India (areas, landmarks, cities) - used by the map search.
  static Future<List<PlaceSuggestion>> places(String input) =>
      cities(input, anyPlace: true);

  static Future<List<PlaceSuggestion>> cities(String input,
      {bool anyPlace = false}) async {
    final query = input.trim();
    if (!available || query.length < 2) return const [];
    try {
      final res = await _dio.get(
        'https://maps.googleapis.com/maps/api/place/autocomplete/json',
        queryParameters: {
          'input': query,
          if (!anyPlace) 'types': '(cities)',
          'components': 'country:in',
          'key': AppConfig.googleMapsKey,
        },
      );
      final list = res.data is Map ? res.data['predictions'] : null;
      if (list is! List) return const [];
      return [
        for (final p in list.take(4))
          if (p is Map && '${p['description'] ?? ''}'.isNotEmpty)
            PlaceSuggestion(
              '${p['description']}',
              '${(p['structured_formatting'] is Map ? p['structured_formatting']['main_text'] : null) ?? '${p['description']}'.split(',').first}',
              '${(p['structured_formatting'] is Map ? p['structured_formatting']['secondary_text'] : null) ?? 'Google Maps'}',
              '${p['place_id'] ?? ''}',
            ),
      ];
    } catch (_) {
      return const [];
    }
  }
}
