import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/models/property_model.dart';
import 'package:goldenrich_str_mobile/providers/auth_provider.dart';
import 'package:goldenrich_str_mobile/providers/booking_provider.dart';
import 'package:goldenrich_str_mobile/services/api_service.dart';
import 'package:goldenrich_str_mobile/views/guest/booking_flow_screen.dart';
import 'package:goldenrich_str_mobile/views/guest/booking_rules.dart';
import 'package:goldenrich_str_mobile/views/guest/stay_date_picker_page.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

PropertyModel _hall([Map<String, dynamic> extra = const {}]) =>
    PropertyModel.fromJson({
      'property_id': 'e1',
      'title': 'Wedding lawn',
      'category': 'event_venue',
      'max_guests': 800,
      'veg_price': 500,
      'non_veg_price': 700,
      'food_type': 'both',
      'house_rules': jsonEncode({
        'timings_morning_start': '08:00',
        'timings_morning_end': '13:00',
        'timings_evening_start': '18:00',
        'timings_evening_end': '23:00',
        'advance': '30',
      }),
      ...extra,
    });

PropertyModel _home([Map<String, dynamic> extra = const {}]) =>
    PropertyModel.fromJson({
      'property_id': 'h1',
      'title': 'Villa',
      'category': 'residential',
      'max_guests': 4,
      ...extra,
    });

class _Server implements HttpClientAdapter {
  Map<String, dynamic>? quoted;

  @override
  Future<ResponseBody> fetch(RequestOptions options,
      Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    if (options.path.endsWith('/bookings/quote')) {
      quoted = jsonDecode(jsonEncode(options.data)) as Map<String, dynamic>;
    }
    return ResponseBody.fromString(
        '{"coupons": [], "blocked_dates": [], "duration_units": 1, '
        '"total_amount": 90000, "payable_now": 27000}',
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType]
        });
  }

  @override
  void close({bool force = false}) {}
}

_Server _setUp(WidgetTester tester, Size size) {
  SharedPreferences.setMockInitialValues({});
  for (final channel in [
    'plugins.it_nomads.com/flutter_secure_storage',
    'razorpay_flutter',
  ]) {
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        MethodChannel(channel), (call) async => null);
  }
  final server = _Server();
  ApiService().dio.httpClientAdapter = server;
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  return server;
}

void main() {
  test('slots come from the host, with the website defaults otherwise', () {
    expect(eventSlots(_hall()), {
      'morning': 'Morning Slot (08:00 to 13:00)',
      'evening': 'Evening Slot (18:00 to 23:00)',
    });
    expect(eventSlots(_hall({'house_rules': null})).keys,
        ['morning', 'afternoon', 'evening']);
    expect(advancePercent(_hall()), 30);
    expect(advancePercent(_hall({'house_rules': null})), 50);
    expect(venuePolicyRows(_hall()).last.value, '30%');
  });

  test('only the food the venue serves is offered', () {
    expect(foodChoices(_hall()).keys, ['veg', 'non_veg']);
    expect(foodChoices(_hall({'food_type': 'non_veg'})).keys, ['non_veg']);
    expect(defaultFood(_hall({'food_type': 'non_veg'})), 'non_veg');
    expect(
        foodChoices(
            _hall({'veg_price': 0, 'non_veg_price': 0, 'food_type': null})),
        isEmpty);
  });

  test('minimum stay uses nights for homes and days for venues', () {
    final day = DateTime(2027, 1, 10);
    final next = DateTime(2027, 1, 11);
    expect(minimumStayError(_home({'minimum_stay_days': 2}), day, next),
        'Minimum stay is 2 night(s)');
    expect(minimumStayError(_hall({'minimum_stay_days': 2}), day, next), isNull);
    expect(minimumStayError(_hall({'minimum_stay_days': 2}), day, day),
        'Minimum booking duration is 2 day(s)');
    expect(minimumStayError(_hall(), day, day), isNull);
  });

  test('extra guests are allowed and charged only with an extra price',
      () async {
    expect(guestLimit(_home(), 4), 4);
    final paid = _home({'extra_guest_price': 500});
    expect(guestLimit(paid, 4), 1000);
    Map<String, dynamic>? sent;
    final quote = await quoteWithExtraGuests((payload) async {
      sent = payload;
      return {
        'duration_units': 2,
        'tax_percent': 10,
        'taxes': 400,
        'total_amount': 4400,
        'payable_now': 4400,
      };
    }, {'number_of_guests': 6}, paid);
    expect(sent!['number_of_guests'], 4);
    expect(quote!['extra_guest_fee'], 2000);
    expect(quote['total_amount'], 6600);
    expect(quote['estimated'], true);
  });

  testWidgets('an event can be booked for one day', (tester) async {
    _setUp(tester, const Size(780, 1700));
    DateTimeRange? result;
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => TextButton(
          onPressed: () async => result = await Navigator.push<DateTimeRange>(
              context,
              MaterialPageRoute(
                  builder: (_) => const StayDatePickerPage(eventDays: true))),
          child: const Text('open'),
        ),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    final now = DateTime.now();
    final lastDay = DateTime(now.year, now.month + 1, 0).day;
    await tester.tap(find.text('$lastDay').first);
    await tester.pumpAndSettle();
    expect(find.text('1 Day'), findsOneWidget);
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(result!.start, result!.end);
  });

  testWidgets('choices from the property page reach the booking quote',
      (tester) async {
    final server = _setUp(tester, const Size(780, 5000));
    final day = DateTime(2027, 1, 10);
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProvider(create: (_) => BookingProvider()),
      ],
      child: MaterialApp(
          home: BookingFlowScreen(
        property: _hall(),
        initialCheckInDate: day,
        initialCheckOutDate: day,
        initialGuestCount: 300,
        initialSlot: 'evening',
        initialFoodPreference: 'non_veg',
        initialPaymentType: 'advance',
      )),
    ));
    await tester.pumpAndSettle();
    expect(server.quoted!['selected_slot'], 'evening');
    expect(server.quoted!['food_preference'], 'non_veg');
    expect(server.quoted!['payment_type'], 'advance');
    expect(server.quoted!['number_of_guests'], 300);
    expect(find.text('Evening Slot (18:00 to 23:00)'), findsOneWidget);
    expect(find.text('Advance (30%)'), findsOneWidget);

    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(find.text('200-300'), findsOneWidget);
    expect(find.text('Other'), findsOneWidget);
  });
}
