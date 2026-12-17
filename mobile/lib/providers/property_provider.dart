import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/property_model.dart';
import '../services/api_service.dart';

class PropertyProvider with ChangeNotifier {
  PropertyProvider() {
    _restoreWishlist();
  }

  final ApiService _apiService = ApiService();
  List<PropertyModel> _properties = [];
  List<PropertyModel> _landingResidential = [];
  List<PropertyModel> _landingCommercial = [];
  List<PropertyModel> _landingEvents = [];
  List<PropertyModel> _hostProperties = [];
  PropertyModel? _currentProperty;
  bool _isLoading = false;

  List<PropertyModel> get properties => _properties;
  List<PropertyModel> get landingResidential => _landingResidential;
  List<PropertyModel> get landingCommercial => _landingCommercial;
  List<PropertyModel> get landingEvents => _landingEvents;
  List<PropertyModel> get hostProperties => _hostProperties;
  PropertyModel? get currentProperty => _currentProperty;
  bool get isLoading => _isLoading;

  Future<List<PropertyModel>> fetchLivePropertiesForBrowse({
    int limit = 200,
  }) async {
    try {
      return await _fetchSearchList({'limit': limit});
    } catch (_) {
      return [];
    }
  }

  /// Live listings that match what a guest typed in the assistant.
  /// How many live listings match a search text in each category. A search
  /// that names a hotel or host must not be limited to one category.
  Future<Map<String, int>> searchCategoryCounts(String text) async {
    final found = await _fetchSearchList({'search': text, 'limit': 100});
    final counts = <String, int>{};
    for (final p in found) {
      final c = p.isEventVenue
          ? 'event_venue'
          : p.isCommercial
              ? 'commercial'
              : 'residential';
      counts[c] = (counts[c] ?? 0) + 1;
    }
    return counts;
  }

  /// Every live listing, page by page, for Nova's guided search.
  Future<List<PropertyModel>> fetchAllListings() async {
    final all = <String, PropertyModel>{};
    for (var skip = 0; skip < 5000; skip += 100) {
      final page = await _fetchSearchList({'limit': 100, 'skip': skip});
      final before = all.length;
      for (final p in page) {
        all[p.propertyId] = p;
      }
      if (page.isEmpty || all.length == before) break;
    }
    return all.values.toList();
  }

  Future<List<PropertyModel>> searchForAssistant(
      Map<String, dynamic> query) async {
    final list = await _fetchSearchList(query);
    final max = query['max_price'];
    if (max is num) {
      return list.where((p) => p.customerDisplayPrice <= max).take(3).toList();
    }
    return list.take(3).toList();
  }

  /// Villas from 50,000 a night: the website's "X-Space Series".
  Future<List<PropertyModel>> fetchSignatureProperties() async {
    try {
      return await _fetchSearchList({
        'property_type': 'villa',
        'min_price': 50000,
        'limit': 10,
      });
    } catch (_) {
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> fetchBookingOffers(
      {int limit = 50}) async {
    try {
      final response = await _apiService.dio.get(
        '/coupons/offers',
        queryParameters: {'limit': limit},
      );
      if (response.statusCode != 200) return [];
      final List<dynamic> list = response.data['offers'] ?? [];
      return list
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .where((item) => item['property'] is Map)
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<List<PropertyModel>> _fetchSearchList(
    Map<String, dynamic> params,
  ) async {
    final requestedCategory =
        _canonicalCategory((params['category'] ?? '').toString());
    final response = await _apiService.dio.get(
      '/properties/search',
      queryParameters: params,
    );
    if (response.statusCode == 200) {
      final List<dynamic> list = response.data['properties'] ??
          response.data['results'] ??
          (response.data is List ? response.data : []);
      final properties = <PropertyModel>[];
      for (final item in list) {
        try {
          if (item is Map) {
            final property =
                PropertyModel.fromJson(Map<String, dynamic>.from(item));
            properties.add(property);
            _known[property.propertyId] = property;
          }
        } catch (_) {
          continue;
        }
      }
      if (requestedCategory.isNotEmpty) {
        return properties
            .where((property) =>
                _matchesRequestedCategory(property, requestedCategory))
            .toList();
      }
      return properties;
    }
    return [];
  }

  bool _matchesRequestedCategory(PropertyModel property, String category) {
    return _canonicalCategory(property.category) == category;
  }

  String _canonicalCategory(String value) {
    final normalized = value
        .trim()
        .toLowerCase()
        .replaceAll('&', 'and')
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '');
    if (normalized == 'event' ||
        normalized == 'events' ||
        normalized == 'event_venue' ||
        normalized == 'events_venue' ||
        normalized == 'event_venues') {
      return 'event_venue';
    }
    if (normalized == 'commercial' ||
        normalized == 'commercial_space' ||
        normalized == 'commercial_spaces') {
      return 'commercial';
    }
    if (normalized == 'residential' ||
        normalized == 'residential_stay' ||
        normalized == 'residential_stays') {
      return 'residential';
    }
    return normalized;
  }

  Future<List<PropertyModel>> _fetchLandingCategory(String category) async {
    try {
      return await _fetchSearchList({
        'category': category,
        'limit': 12,
        'sort': 'rating_desc',
      });
    } catch (_) {
      return [];
    }
  }

  List<PropertyModel> _filterCategory(
    List<PropertyModel> properties,
    String category,
  ) {
    return properties
        .where(
          (property) => _canonicalCategory(property.category) == category,
        )
        .toList();
  }

  Future<void> searchProperties(Map<String, dynamic> params) async {
    _isLoading = true;
    notifyListeners();
    try {
      _properties = await _fetchSearchList(params);
    } catch (e) {
      _properties = [];
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> loadLandingSections() async {
    _isLoading = true;
    notifyListeners();
    try {
      final results = await Future.wait<List<PropertyModel>>([
        _fetchLandingCategory('residential'),
        _fetchLandingCategory('commercial'),
        _fetchLandingCategory('event_venue'),
        _fetchSearchList({'limit': 60}),
      ]);
      final fallback = results[3];
      _landingResidential = results[0].isNotEmpty
          ? results[0]
          : _filterCategory(fallback, 'residential').take(12).toList();
      _landingCommercial = results[1].isNotEmpty
          ? results[1]
          : _filterCategory(fallback, 'commercial').take(12).toList();
      _landingEvents = results[2].isNotEmpty
          ? results[2]
          : _filterCategory(fallback, 'event_venue').take(12).toList();
      _properties = [
        ..._landingResidential,
        ..._landingCommercial,
        ..._landingEvents,
      ];
    } catch (e) {
      _landingResidential = [];
      _landingCommercial = [];
      _landingEvents = [];
      _properties = [];
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<PropertyModel?> getProperty(String propertyId) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio.get('/properties/$propertyId');
      if (response.statusCode == 200) {
        _currentProperty = PropertyModel.fromJson(response.data);
        return _currentProperty;
      }
      return null;
    } catch (e) {
      return null;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> getHostProperties() async {
    _isLoading = true;
    notifyListeners();
    try {
      final response =
          await _apiService.dio.get('/properties/host/my-properties');
      if (response.statusCode == 200) {
        final List<dynamic> list = response.data is Map
            ? (response.data['properties'] ?? [])
            : (response.data ?? []);
        _hostProperties =
            list.map((item) => PropertyModel.fromJson(item)).toList();
      }
    } catch (e) {
      _hostProperties = [];
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<String?> createProperty(Map<String, dynamic> data) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio.post('/properties/', data: data);
      if (response.statusCode == 200 || response.statusCode == 201) {
        await getHostProperties();
        return response.data['property_id'] ??
            response.data['id']?.toString() ??
            'success';
      }
      return null;
    } catch (e) {
      return null;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<String?> generateDescription(Map<String, dynamic> data) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio
          .post('/properties/generate-description', data: data);
      if (response.statusCode == 200) {
        return response.data['description'];
      }
      return null;
    } catch (e) {
      return null;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> updateProperty(
      String propertyId, Map<String, dynamic> data) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response =
          await _apiService.dio.patch('/properties/$propertyId', data: data);
      if (response.statusCode == 200) {
        await getHostProperties();
        return true;
      }
      return false;
    } catch (e) {
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> submitForVerification(String propertyId) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio
          .post('/properties/$propertyId/submit-verification');
      if (response.statusCode == 200) {
        await getHostProperties();
        return true;
      }
      return false;
    } catch (e) {
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  List<Map<String, dynamic>> _blockedDates = [];
  List<Map<String, dynamic>> get blockedDates => _blockedDates;

  Future<List<Map<String, dynamic>>> getBlockedDates(String propertyId) async {
    try {
      final response = await _apiService.dio
          .get('/calendar/properties/$propertyId/blocked-dates');
      if (response.statusCode == 200) {
        final List<dynamic> list = response.data['blocked_dates'] ?? [];
        _blockedDates = List<Map<String, dynamic>>.from(list);
        notifyListeners();
        return _blockedDates;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Map<String, dynamic>? _currentPropertyReviewsSummary;
  Map<String, dynamic>? get currentPropertyReviewsSummary =>
      _currentPropertyReviewsSummary;

  List<Map<String, dynamic>> _currentPropertyReviews = [];
  List<Map<String, dynamic>> get currentPropertyReviews =>
      _currentPropertyReviews;

  Future<Map<String, dynamic>?> getPropertyReviews(String propertyId) async {
    try {
      final response =
          await _apiService.dio.get('/properties/$propertyId/reviews');
      if (response.statusCode == 200) {
        final List<dynamic> list = response.data['reviews'] ?? [];
        _currentPropertyReviews = List<Map<String, dynamic>>.from(list);
        _currentPropertyReviewsSummary = response.data['summary'];
        notifyListeners();
        return response.data;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  Future<List<dynamic>> getSubscriptionPlans({
    String? planType,
    String? propertyCategory,
    String? propertyType,
    String? bhkType,
    double? areaSqft,
  }) async {
    try {
      final response = await _apiService.dio.get(
        '/subscriptions/plans',
        queryParameters: {
          if (planType != null && planType.isNotEmpty) 'plan_type': planType,
          if (propertyCategory != null && propertyCategory.isNotEmpty)
            'property_category': propertyCategory,
          if (propertyType != null && propertyType.isNotEmpty)
            'property_type': propertyType,
          if (bhkType != null && bhkType.isNotEmpty) 'bhk_type': bhkType,
          if (areaSqft != null) 'area_sqft': areaSqft,
        },
      );
      if (response.statusCode == 200) {
        return response.data['plans'] ?? [];
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<Map<String, dynamic>?> subscribeToPlan(
      String planId, String propertyId,
      {String? couponCode}) async {
    try {
      final Map<String, dynamic> data = {
        'plan_id': planId,
        'property_id': propertyId,
        'billing_cycle': 'monthly'
      };
      if (couponCode != null && couponCode.isNotEmpty) {
        data['coupon_code'] = couponCode;
      }
      final response =
          await _apiService.dio.post('/subscriptions/subscribe', data: data);
      if (response.statusCode == 200 || response.statusCode == 201) {
        return response.data;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  Future<List<dynamic>> getSubscriptionCoupons({
    String? planType,
    String? propertyCategory,
    String? bhkType,
    double? areaSqft,
  }) async {
    try {
      final response = await _apiService.dio.get(
        '/coupons/subscription',
        queryParameters: {
          if (planType != null && planType.isNotEmpty) 'plan_type': planType,
          if (propertyCategory != null && propertyCategory.isNotEmpty)
            'property_category': propertyCategory,
          if (bhkType != null && bhkType.isNotEmpty) 'bhk_type': bhkType,
          if (areaSqft != null) 'area_sqft': areaSqft,
        },
      );
      if (response.statusCode == 200) {
        return response.data['coupons'] ?? [];
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  Future<Map<String, dynamic>?> validateSubscriptionCoupon(
    String code,
    String planId, {
    String? propertyCategory,
    String? propertyType,
    String? bhkType,
    double? areaSqft,
  }) async {
    try {
      final response =
          await _apiService.dio.post('/subscriptions/validate-coupon', data: {
        'code': code,
        'plan_id': planId,
        'billing_cycle': 'monthly',
        if (propertyCategory != null && propertyCategory.isNotEmpty)
          'property_category': propertyCategory,
        if (propertyType != null && propertyType.isNotEmpty)
          'property_type': propertyType,
        if (bhkType != null && bhkType.isNotEmpty) 'bhk_type': bhkType,
        if (areaSqft != null) 'area_sqft': areaSqft,
      });
      if (response.statusCode == 200) {
        return response.data;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  Future<bool> confirmSubscriptionPayment({
    required String subscriptionId,
    required String razorpayPaymentId,
    required String razorpayOrderId,
    required String razorpaySignature,
  }) async {
    try {
      final response = await _apiService.dio.post(
        '/subscriptions/confirm-subscription',
        queryParameters: {
          'subscription_id': subscriptionId,
          'razorpay_payment_id': razorpayPaymentId,
          'razorpay_order_id': razorpayOrderId,
          'razorpay_signature': razorpaySignature,
        },
      );
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Map<String, dynamic> _unifiedCalendar = {};
  Map<String, dynamic> get unifiedCalendar => _unifiedCalendar;

  List<dynamic> _externalCalendars = [];
  List<dynamic> get externalCalendars => _externalCalendars;

  Future<Map<String, dynamic>?> getUnifiedCalendar(
      String propertyId, int month, int year) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio.get(
        '/calendar/properties/$propertyId/unified-view',
        queryParameters: {'month': month, 'year': year},
      );
      if (response.statusCode == 200) {
        _unifiedCalendar = response.data;
        notifyListeners();
        return _unifiedCalendar;
      }
      return null;
    } catch (e) {
      return null;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> blockDates(String propertyId, String startDate, String endDate,
      String reason) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio.post(
        '/calendar/properties/$propertyId/block-dates',
        data: {
          'start_date': startDate,
          'end_date': endDate,
          'reason': reason,
        },
      );
      return response.statusCode == 200;
    } catch (e) {
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> unblockDates(String blockedDateId) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio
          .delete('/calendar/blocked-dates/$blockedDateId');
      return response.statusCode == 200;
    } catch (e) {
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> listExternalCalendars(String propertyId) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio
          .get('/calendar/properties/$propertyId/external-calendars');
      if (response.statusCode == 200) {
        _externalCalendars = response.data['calendars'] ?? [];
      }
    } catch (e) {
      _externalCalendars = [];
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> addExternalCalendar(
      String propertyId, String name, String icalUrl, String color) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio.post(
        '/calendar/properties/$propertyId/external-calendars',
        data: {
          'name': name,
          'ical_url': icalUrl,
          'color': color,
        },
      );
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> syncExternalCalendar(String calendarId) async {
    try {
      final response = await _apiService.dio.post(
          '/calendar/external-calendars/$calendarId/sync',
          // The server downloads the other calendar before it answers.
          options: Options(receiveTimeout: const Duration(minutes: 2)));
      return response.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  Future<bool> removeExternalCalendar(String calendarId) async {
    _isLoading = true;
    notifyListeners();
    try {
      final response = await _apiService.dio
          .delete('/calendar/external-calendars/$calendarId');
      return response.statusCode == 200;
    } catch (e) {
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<String?> getIcalFeedUrl(String propertyId) async {
    try {
      final response = await _apiService.dio
          .get('/calendar/properties/$propertyId/ical-feed-url');
      if (response.statusCode == 200) {
        return response.data['feed_url'];
      }
    } catch (_) {}
    return null;
  }

  Future<String?> rotateIcalFeedUrl(String propertyId) async {
    try {
      final response = await _apiService.dio
          .post('/calendar/properties/$propertyId/ical-feed-url/rotate');
      if (response.statusCode == 200) {
        return response.data['feed_url'];
      }
    } catch (_) {}
    return null;
  }

  // --- WISHLIST MANAGEMENT ---
  // Like the website: the saved property ids are kept on the device ("guest_wishlist").
  static const _wishlistKey = 'guest_wishlist';
  final Set<String> _wishlistIds = {};
  final Map<String, PropertyModel> _known = {};
  Set<String> get wishlistIds => _wishlistIds;

  bool _wishlistRestored = false;
  bool get wishlistRestored => _wishlistRestored;

  Future<void> _restoreWishlist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = jsonDecode(prefs.getString(_wishlistKey) ?? '[]');
      if (saved is List) {
        _wishlistIds.addAll(saved.map((e) => '$e').where((e) => e.isNotEmpty));
        notifyListeners();
        _wishlistRestored = true;
      }
    } catch (_) {}
  }

  Future<void> _saveWishlist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_wishlistKey, jsonEncode(_wishlistIds.toList()));
    } catch (_) {}
  }

  /// Fetches every saved property, whatever list was open when it was saved.
  String _triedFor = '';
  Future<void> refreshWishlist() async {
    final missing =
        _wishlistIds.where((id) => !_known.containsKey(id)).toList()..sort();
    // one try per set of missing ids (a removed listing never appears)
    if (missing.isEmpty || missing.join(',') == _triedFor) return;
    _triedFor = missing.join(',');
    try {
      await _fetchSearchList({'limit': 1000});
    } catch (_) {}
    notifyListeners();
  }

  bool isWishlisted(String propertyId) {
    return _wishlistIds.contains(propertyId);
  }

  void addWishlist(String propertyId) {
    if (propertyId.isEmpty || _wishlistIds.contains(propertyId)) return;
    _wishlistIds.add(propertyId);
    _saveWishlist();
    notifyListeners();
  }

  void toggleWishlist(String propertyId) {
    if (_wishlistIds.contains(propertyId)) {
      _wishlistIds.remove(propertyId);
    } else {
      _wishlistIds.add(propertyId);
    }
    _saveWishlist();
    notifyListeners();
  }

  List<PropertyModel> get wishlistProperties => [
        for (final id in _wishlistIds)
          if (_known[id] != null) _known[id]!,
      ];
}
