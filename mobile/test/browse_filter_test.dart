import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/providers/auth_provider.dart';
import 'package:goldenrich_str_mobile/providers/notification_provider.dart';
import 'package:goldenrich_str_mobile/providers/property_provider.dart';
import 'package:goldenrich_str_mobile/services/api_service.dart';
import 'package:goldenrich_str_mobile/views/guest/guest_browse_screen.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Server implements HttpClientAdapter {
  final searches = <Map<String, dynamic>>[];

  @override
  Future<ResponseBody> fetch(RequestOptions options,
      Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    var category = 'residential';
    if (options.path.endsWith('/properties/search') &&
        options.queryParameters['category'] != null) {
      searches.add(Map.of(options.queryParameters));
      category = '${options.queryParameters['category']}';
    }
    return ResponseBody.fromString(
        '{"properties": [{"property_id": "p1", "title": "Test place", '
        '"category": "$category", "price_per_night": 1000}]}',
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType]
        });
  }

  @override
  void close({bool force = false}) {}
}

Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 8; i++) {
    await tester.pump(const Duration(milliseconds: 300));
  }
}

Future<_Server> _open(WidgetTester tester, Widget screen) async {
  SharedPreferences.setMockInitialValues({});
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      const MethodChannel('plugins.it_nomads.com/flutter_secure_storage'),
      (call) async => null);
  final server = _Server();
  ApiService().dio.httpClientAdapter = server;
  tester.view.physicalSize = const Size(1600, 4000);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MultiProvider(
    providers: [
      ChangeNotifierProvider(create: (_) => AuthProvider()),
      ChangeNotifierProvider(create: (_) => PropertyProvider()),
      ChangeNotifierProvider(create: (_) => NotificationProvider()),
    ],
    child: MaterialApp(home: screen),
  ));
  await _settle(tester);
  return server;
}

void main() {
  testWidgets('switching category drops the collection heading and filters',
      (tester) async {
    final server = await _open(
        tester,
        const GuestBrowseScreen(
            initialCategory: 'residential',
            initialPropertyType: 'villa,farmhouse',
            initialMinPrice: 50000,
            title: 'Villas'));
    expect(find.text('Villas'), findsOneWidget);
    await tester.tap(find.text('Commercial'));
    await _settle(tester);
    expect(find.text('Villas'), findsNothing);
    expect(find.text('Commercial Properties'), findsOneWidget);
    expect(server.searches.last.containsKey('property_type'), isFalse);
    expect(server.searches.last.containsKey('min_price'), isFalse);
    await tester.tap(find.text('Events'));
    await _settle(tester);
    expect(find.text('Event Properties'), findsOneWidget);
    await tester.tap(find.text('Residential'));
    await _settle(tester);
    expect(find.text('Residential Properties'), findsOneWidget);
  });

  testWidgets('dates reach the server and survive Apply', (tester) async {
    final server = await _open(
        tester,
        GuestBrowseScreen(
            initialGuests: 4,
            initialDateRange: DateTimeRange(
                start: DateTime(2027, 1, 10), end: DateTime(2027, 1, 12))));
    expect(server.searches.last['check_in'], '2027-01-10');
    expect(server.searches.last['check_out'], '2027-01-12');
    await tester.tap(find.text('Filter'));
    await _settle(tester);
    await tester.tap(find.textContaining(RegExp('apply', caseSensitive: false)).last);
    await _settle(tester);
    expect(server.searches.last['check_in'], '2027-01-10');
    expect(server.searches.last['guests'], 4);
  });
}
