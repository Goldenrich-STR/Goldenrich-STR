import 'package:dio/dio.dart';

import '../config.dart';

/// Google Maps look for the map, through the official Map Tiles API.
/// Needs `GOOGLE_MAPS_API_KEY` with "Map Tiles API" enabled in Google Cloud.
/// If that is missing (or Google is not reachable) the OpenStreetMap map is used.
class GoogleTiles {
  static Future<String?>? _template;

  /// Tile URL for flutter_map, or null when Google tiles are not available.
  static Future<String?> template() => _template ??= _create();

  static Future<String?> _create() async {
    if (AppConfig.googleMapsKey.isEmpty) return null;
    try {
      final res = await Dio(BaseOptions(
        connectTimeout: const Duration(seconds: 6),
        receiveTimeout: const Duration(seconds: 6),
      )).post(
        'https://tile.googleapis.com/v1/createSession',
        queryParameters: {'key': AppConfig.googleMapsKey},
        data: {'mapType': 'roadmap', 'language': 'en-IN', 'region': 'IN'},
      );
      final session = res.data is Map ? res.data['session'] : null;
      if (session is! String || session.isEmpty) return null;
      return 'https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}'
          '?session=$session&key=${AppConfig.googleMapsKey}';
    } catch (_) {
      _template = null; // try again next time the map opens
      return null;
    }
  }
}
