import 'dart:convert';
import 'dart:typed_data';

import 'package:goldenrich_str_mobile/models/property_model.dart';
import 'package:goldenrich_str_mobile/providers/auth_provider.dart';
import 'package:goldenrich_str_mobile/providers/property_provider.dart';
import 'package:goldenrich_str_mobile/services/api_service.dart';
import 'package:goldenrich_str_mobile/views/host/host_list_property_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Server implements HttpClientAdapter {
  Map<String, dynamic>? saved;
  final calls = <String>[];
  final planTypes = <Object?>{};
  Object? aiGuests;

  @override
  Future<ResponseBody> fetch(RequestOptions options,
      Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    if (options.method == 'PATCH') {
      saved = jsonDecode(jsonEncode(options.data)) as Map<String, dynamic>;
    }
    calls.add('${options.method} ${options.path}');
    var status = 200;
    var body = '{"enabled": true, "properties": []}';
    if (options.path.endsWith('/subscriptions/plans')) {
      planTypes.add(options.queryParameters['plan_type']);
      body = '{"plans": [{"plan_id": "pl1", "plan_name": "Venue Plan", '
          '"plan_type": "${options.queryParameters['plan_type']}", '
          '"price_monthly": 1000, "platform_fee": 0, "tax_percent": 18}]}';
    }
    if (options.path.endsWith('/coupons/subscription')) {
      body = '{"coupons": [{"code": "HALF", "discount_type": "percentage", '
          '"discount_value": 50}]}';
    }
    if (options.path.contains('/pincode/')) {
      body = '{"state": "Maharashtra", "city": "Nashik", '
          '"localities": ["Gangapur Road"]}';
    }
    if (options.path.contains('generate-description')) {
      aiGuests = (options.data as Map)['max_guests'];
      status = 500;
      body = '{"detail": "AI is not available"}';
    }
    return ResponseBody.fromString(body, status,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType]
        });
  }

  @override
  void close({bool force = false}) {}
}

Map<String, dynamic> _listing(Map<String, dynamic> extra) => {
      'property_id': 'p1',
      'owner_id': 'h1',
      'status': 'draft',
      'title': 'A lovely test property',
      'description': 'A long enough description of the test property here.',
      'address': '1 Test Road',
      'city': 'Nashik',
      'state': 'Maharashtra',
      'pin_code': '422001',
      'area_sqft': 900,
      'max_guests': 8,
      'price_per_night': 3500,
      'images': <String>[],
      ...extra,
    };

Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 10; i++) {
    await tester.pump(const Duration(milliseconds: 300));
  }
}

Future<_Server> _open(WidgetTester tester, Map<String, dynamic> json) async {
  SharedPreferences.setMockInitialValues({});
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      const MethodChannel('plugins.it_nomads.com/flutter_secure_storage'),
      (call) async => null);
  final server = _Server();
  ApiService().dio.httpClientAdapter = server;
  tester.view.physicalSize = const Size(1200, 6000);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MultiProvider(
    providers: [
      ChangeNotifierProvider(create: (_) => AuthProvider()),
      ChangeNotifierProvider(create: (_) => PropertyProvider()),
    ],
    child: MaterialApp(
        home: HostListPropertyScreen(property: PropertyModel.fromJson(json))),
  ));
  await _settle(tester);
  return server;
}

Future<Map<String, dynamic>> _save(WidgetTester tester, _Server server) async {
  await tester.tap(find.text('SAVE DRAFT'));
  await _settle(tester);
  return server.saved!;
}

Future<Map<String, dynamic>> _saveDraft(
        WidgetTester tester, Map<String, dynamic> json) async =>
    _save(tester, await _open(tester, json));

void main() {
  testWidgets('residential listing keeps the website fields', (tester) async {
    final saved = await _saveDraft(
        tester,
        _listing({
          'category': 'residential',
          'property_type': 'homestay',
          'bhk_type': '3bhk',
          'per_person_price': 700,
          'extra_guest_price': 500,
          'amenities': ['wifi', 'live_music'],
        }));
    expect(saved['property_type'], 'homestay');
    expect(saved['max_guests'], 8);
    expect(saved.containsKey('guest_size'), isFalse);
    expect(saved['per_person_price'], 700);
    expect(saved['extra_guest_price'], 500);
    expect(saved['latitude'], isNot(19.0760));
    expect(saved['house_rules'], isNull);
    expect(saved['amenities'], ['wifi', 'live_music']);
  });

  testWidgets('old app amenity names become website names', (tester) async {
    final saved = await _saveDraft(
        tester,
        _listing({
          'category': 'commercial',
          'property_type': 'private_office',
          'bhk_type': 'custom',
          'pricing_cycle': 'monthly',
          'amenities': ['enterprise_wifi', 'central_ac'],
        }));
    expect(saved['amenities'], ['wifi', 'ac']);
    expect(saved['bhk_type'], 'custom');
    expect(saved['pricing_cycle'], 'monthly');
  });

  testWidgets('editing does not reset saved settings', (tester) async {
    final saved = await _saveDraft(
        tester,
        _listing({
          'category': 'event_venue',
          'property_type': 'banquet_hall',
          'bhk_type': 'medium_event',
          'minimum_stay_days': 3,
          'smoking_allowed': true,
          'google_maps_url': 'https://maps.google.com/?q=20,73',
          'food_type': 'veg',
        'amenities': ['stage'],
          'veg_price': 450,
          'packages': [
            {
              'type': 'veg',
              'items': {'Soups': '2', 'Paan Counter': '1'}
            }
          ],
        }));
    expect(saved['minimum_stay_days'], 3);
    expect(saved['smoking_allowed'], isTrue);
    expect(saved['google_maps_url'], 'https://maps.google.com/?q=20,73');
    final items = saved['packages'][0]['items'] as Map<String, dynamic>;
    expect(items['Soups'], '2');
    expect(items['Paan Counter'], '1');
  });

  testWidgets('veg-only venue sends no non-veg price or package',
      (tester) async {
    final saved = await _saveDraft(
        tester,
        _listing({
          'category': 'event_venue',
          'property_type': 'banquet_hall',
          'bhk_type': 'medium_event',
          'food_type': 'veg',
        'amenities': ['stage'],
          'veg_price': 450,
          'amenities': ['stage'],
        }));
    expect(saved['food_type'], 'veg');
    expect(saved['veg_price'], 450);
    expect(saved['non_veg_price'], isNull);
    expect((saved['packages'] as List).map((p) => p['type']), ['veg']);
    expect(saved['extra_guest_price'], isNull);
    expect(saved['has_cook'], isFalse);
  });

  testWidgets('every field survives open and save', (tester) async {
    final original = _listing({
      'category': 'residential',
      'property_type': 'villa',
      'bhk_type': '4bhk',
      'latitude': 20.01,
      'longitude': 73.79,
      'google_maps_url': 'https://maps.google.com/?q=20,73',
      'nearby_places': ['Sula Vineyards'],
      'guest_size': 4,
      'per_person_price': 700,
      'extra_guest_price': 500,
      'pricing_cycle': 'day',
      'minimum_stay_days': 2,
      'amenities': ['wifi', 'parking'],
      'images': [
        'https://api.x-space360.in/uploads/a.jpg#Exterior',
        'https://api.x-space360.in/uploads/b.jpg#Bedroom'
      ],
      'video_url': 'https://api.x-space360.in/uploads/v.mp4',
      'youtube_short_url': 'https://youtube.com/shorts/abc',
      'youtube_long_url': 'https://youtu.be/abc',
      'house_rules': 'No loud music',
      'pet_friendly': true,
      'smoking_allowed': true,
      'instant_booking': true,
      'booking_mode': 'INSTANT_BOOK',
      'check_in_time': '14:00',
      'check_out_time': '10:00',
      'has_cook': true,
      'cook_price': 800,
      'has_self_cook': true,
      'has_taxi': true,
      'veg_price': 300,
      'non_veg_price': 400,
    });
    final saved = await _saveDraft(tester, original);
    final different = <String>[
      for (final key in original.keys)
        if (!['property_id', 'owner_id', 'status'].contains(key) &&
            jsonEncode(saved[key]) != jsonEncode(original[key]) &&
            !(original[key] is num && saved[key] == original[key]))
          '$key: ${original[key]} -> ${saved[key]}'
    ];
    expect(different, isEmpty, reason: different.join(' | '));
  });

  testWidgets('units survive open and save', (tester) async {
    final unit = {
      'unit_id': 'u1',
      'name': 'Room 101',
      'area_sqft': 200,
      'max_guests': 3,
      'bhk_type': '1bhk',
      'tier': 'deluxe',
      'images': ['https://api.x-space360.in/uploads/u.jpg'],
      'price_per_night': 2500,
    };
    final saved = await _saveDraft(
        tester,
        _listing({
          'category': 'residential',
          'property_type': 'homestay',
          'bhk_type': '1bhk',
          'has_units': true,
          'units': [unit],
        }));
    expect(saved['has_units'], isTrue);
    expect(saved['units'], [unit]);
  });

  testWidgets('venue policies survive open and save', (tester) async {
    final policies = {
      'timings_morning_start': '09:00',
      'rooms_available': true,
      'rooms_count': '5',
      'room_price': '2000',
      'alcohol_allowed': true,
      'parking_space': '200 cars',
      'taxes': '12',
      'advance': '30',
    };
    final saved = await _saveDraft(
        tester,
        _listing({
          'category': 'event_venue',
          'property_type': 'wedding_venue',
          'bhk_type': 'large_event',
          'house_rules': jsonEncode(policies),
        }));
    final stored = jsonDecode(saved['house_rules']) as Map<String, dynamic>;
    for (final entry in policies.entries) {
      expect(stored[entry.key], entry.value, reason: entry.key);
    }
  });

  final home = {
    'category': 'residential',
    'property_type': 'villa',
    'bhk_type': '2bhk',
  };

  testWidgets('pincode fills city, state and locality', (tester) async {
    final server = await _open(tester,
        _listing({...home, 'city': 'x', 'state': 'y', 'pin_code': ''}));
    await tester.tap(find.text('NEXT'));
    await _settle(tester);
    await tester.enterText(find.byKey(const Key('location-pincode')), '422005');
    await _settle(tester);
    await tester.tap(find.byKey(const Key('location-locality')));
    await _settle(tester);
    await tester.tap(find.text('Gangapur Road').last);
    await _settle(tester);
    final saved = await _save(tester, server);
    expect(saved['city'], 'Nashik');
    expect(saved['state'], 'Maharashtra');
    expect(saved['address'], 'Gangapur Road');
  });

  testWidgets('latitude and longitude can be typed', (tester) async {
    final server = await _open(tester, _listing(home));
    await tester.tap(find.text('NEXT'));
    await _settle(tester);
    await tester.enterText(find.byKey(const Key('location-lat')), '20.01');
    await tester.enterText(find.byKey(const Key('location-lng')), '73.79');
    await _settle(tester);
    final saved = await _save(tester, server);
    expect(saved['latitude'], 20.01);
    expect(saved['longitude'], 73.79);
  });

  testWidgets('no location stays empty', (tester) async {
    final saved = await _saveDraft(tester, _listing(home));
    expect(saved['latitude'], isNull);
    expect(saved['longitude'], isNull);
  });

  testWidgets('failed AI request keeps the host description', (tester) async {
    final server = await _open(tester, _listing(home));
    await tester.tap(find.text('Generate with AI'));
    await _settle(tester);
    expect(find.text('Failed to generate AI description'), findsOneWidget);
    await tester.pump(const Duration(seconds: 6));
    await _settle(tester);
    final saved = await _save(tester, server);
    expect(saved['description'],
        'A long enough description of the test property here.');
  });

  Map<String, dynamic> venue(String status) => _listing({
        'status': status,
        'category': 'event_venue',
        'property_type': 'banquet_hall',
        'bhk_type': 'medium_event',
        'area_sqft': 1500,
        'veg_price': 450,
        'food_type': 'veg',
        'amenities': ['stage'],
        'images': [
          for (final n in [1, 2, 3])
            'https://api.x-space360.in/uploads/$n.jpg#Exterior'
        ],
      });

  // tests have no network, so photo thumbnails cannot load
  void Function(FlutterErrorDetails)? ignorePhotoErrors() {
    final original = FlutterError.onError;
    FlutterError.onError = (details) {
      if (details.library != 'image resource service') original!(details);
    };
    return original;
  }

  Future<void> next(WidgetTester tester) async {
    await tester.tap(find.text('NEXT'));
    await _settle(tester);
  }

  testWidgets('venue plan, coupon total and review before payment',
      (tester) async {
    final onError = ignorePhotoErrors();
    final server = await _open(tester, venue('draft'));
    for (var i = 0; i < 5; i++) {
      await next(tester);
    }
    expect(server.planTypes, {'event_venue'});
    expect(find.text('₹1180'), findsOneWidget); // 1000 + 18%
    await tester.ensureVisible(find.text('HALF (50% Off)'));
    await tester.tap(find.text('HALF (50% Off)'));
    await _settle(tester);
    expect(find.text('₹590'), findsOneWidget); // half, then 18%
    await next(tester);
    expect(find.text('Review & Submit'), findsOneWidget);
    expect(find.text('SUBMIT LISTING'), findsOneWidget);
    expect(server.calls.where((c) => c.contains('/subscribe')), isEmpty);
    FlutterError.onError = onError;
  });

  testWidgets('saving a live listing never pays or resubmits', (tester) async {
    final onError = ignorePhotoErrors();
    final server = await _open(tester, venue('live'));
    for (var i = 0; i < 6; i++) {
      await next(tester);
    }
    await tester.tap(find.text('SAVE CHANGES'));
    await _settle(tester);
    expect(server.calls.where((c) => c.startsWith('PATCH')), hasLength(1));
    expect(
        server.calls.where((c) =>
            c.contains('/subscribe') || c.contains('submit-verification')),
        isEmpty);
    FlutterError.onError = onError;
  });

  Map<String, dynamic> flat(String description) => _listing({
        'category': 'residential',
        'property_type': 'villa',
        'bhk_type': '2bhk',
        'max_guests': 2,
        'description': description,
      });

  testWidgets('description cannot claim another guest capacity',
      (tester) async {
    await _open(tester,
        flat('A calm villa that comfortably accommodates up to 6 guests.'));
    await tester.tap(find.text('NEXT'));
    await _settle(tester);
    expect(
        find.text(
            'Description says 6 guests, but guest capacity is 2. Please make them match.'),
        findsOneWidget);
    expect(find.text('Where is it?'), findsNothing);
  });

  testWidgets('matching guest number and guest rooms are fine', (tester) async {
    await _open(tester,
        flat('A villa for 2 guests with 3 guest rooms, Rs 500 per guest.'));
    await tester.tap(find.text('NEXT'));
    await _settle(tester);
    expect(find.text('Where is it?'), findsOneWidget);
  });

  testWidgets('AI description gets the units capacity', (tester) async {
    final server = await _open(
        tester,
        _listing({
          'category': 'residential',
          'property_type': 'homestay',
          'bhk_type': '1bhk',
          'max_guests': 6, // the untouched form default
          'has_units': true,
          'units': [
            {'unit_id': 'u1', 'name': 'A', 'max_guests': 3},
          ],
        }));
    await tester.tap(find.text('Generate with AI'));
    await _settle(tester);
    expect(server.aiGuests, 3);
  });
}
