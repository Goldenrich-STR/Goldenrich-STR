import 'package:dio/dio.dart';

import '../models/nearby_property_model.dart';
import 'api_service.dart';

class NearbyPropertyRepository {
  final ApiService _apiService;

  NearbyPropertyRepository({ApiService? apiService})
      : _apiService = apiService ?? ApiService();

  Future<Response<dynamic>> _get(Map<String, dynamic> query) =>
      _apiService.dio.get(
        '/properties/nearby',
        queryParameters: query,
        // a refused request (HTTP 4xx) is handled below, not thrown
        options: Options(validateStatus: (code) => code != null && code < 500),
      );

  Future<List<NearbyPropertyModel>> fetchNearby({
    required double latitude,
    required double longitude,
    int radiusMeters = 5000,
    int? guests,
    String? category,
    String? propertyType,
    double? minPrice,
    double? maxPrice,
    bool? instantBook,
    String? checkIn,
    String? checkOut,
  }) async {
    Map<String, dynamic> query(int radius) => {
          'lat': latitude,
          'lng': longitude,
          'radius': radius,
          if (guests != null) 'guests': guests,
          if (category != null && category.isNotEmpty) 'category': category,
          if (propertyType != null && propertyType.isNotEmpty)
            'propertyType': propertyType,
          if (minPrice != null) 'minPrice': minPrice,
          if (maxPrice != null) 'maxPrice': maxPrice,
          if (instantBook != null) 'instantBook': instantBook,
          if (checkIn != null) 'checkIn': checkIn,
          if (checkOut != null) 'checkOut': checkOut,
        };

    var response = await _get(query(radiusMeters));
    // A server that is not updated yet refuses more than 20 km: show 20 km
    // instead of an error.
    if (response.statusCode != 200 && radiusMeters > 20000) {
      response = await _get(query(20000));
    }
    if (response.statusCode != 200) {
      throw DioException(
          requestOptions: response.requestOptions, response: response);
    }
    final list = response.data is Map
        ? (response.data['properties'] as List? ?? [])
        : <dynamic>[];
    return list
        .whereType<Map>()
        .map((item) => NearbyPropertyModel.fromJson(
              Map<String, dynamic>.from(item),
            ))
        .where((item) => item.propertyId.isNotEmpty)
        .toList();
  }
}
