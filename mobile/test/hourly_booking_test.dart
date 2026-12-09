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
import 'package:goldenrich_str_mobile/views/guest/hourly_booking_sheet.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

PropertyModel _office([String open = '09:00', String close = '18:00']) =>
    PropertyModel.fromJson({
      'property_id': 'p1',
      'title': 'Meeting room',
      'category': 'commercial',
      'pricing_cycle': 'hourly',
      'check_in_time': open,
      'check_out_time': close,
      'max_guests': 8,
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
        '{"coupons": [], "duration_units": 6, "duration_label": "hour", '
        '"total_amount": 3000, "payable_now": 3000}',
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType]
        });
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test('times stay inside opening hours, whole hours only', () {
    final office = _office();
    expect(office.isHourly, isTrue);
    expect(hourlyStartOptions(office).first, '09:00');
    expect(hourlyStartOptions(office).last, '17:00');
    expect(hourlyEndOptions(office, '16:00'), ['17:00', '18:00']);
    // closing before opening means the whole rest of the day, as on the website
    expect(hourlyEndOptions(_office('12:00', '11:00'), '22:00'),
        ['23:00', '24:00']);
  });

  test('hours and days are counted like the server', () {
    final picked = HourlySelection(
        DateTime(2027, 1, 10), DateTime(2027, 1, 12), '10:00', '13:00');
    expect(picked.hours, 3);
    expect(picked.days, 3);
    expect(picked.billableLabel, '3 Days × 3 Hrs');
    expect(picked.timeLabel, '10:00 AM - 01:00 PM');
  });

  testWidgets('hourly booking sends start and end time', (tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        const MethodChannel('plugins.it_nomads.com/flutter_secure_storage'),
        (call) async => null);
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        const MethodChannel('razorpay_flutter'), (call) async => null);
    final server = _Server();
    ApiService().dio.httpClientAdapter = server;
    tester.view.physicalSize = const Size(1200, 5000);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final day = DateTime(2027, 1, 10);
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProvider(create: (_) => BookingProvider()),
      ],
      child: MaterialApp(
          home: BookingFlowScreen(
        property: _office(),
        initialCheckInDate: day,
        initialCheckOutDate: day,
        hourly: HourlySelection(day, day, '10:00', '16:00'),
      )),
    ));
    for (var i = 0; i < 8; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
    expect(server.quoted!['start_time'], '10:00');
    expect(server.quoted!['end_time'], '16:00');
    expect(server.quoted!['check_in_date'], '2027-01-10');
    expect(server.quoted!['check_out_date'], '2027-01-10');
    expect(find.text('DAILY HOURS'), findsOneWidget);
    expect(find.text('6 Hours'), findsOneWidget);
  });

  testWidgets('sheet returns the opening hours for one date', (tester) async {
    HourlySelection? result;
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => TextButton(
          onPressed: () async => result = await showHourlyBookingSheet(
              context, _office(),
              initialDate: DateTime(2027, 1, 10)),
          child: const Text('open'),
        ),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('Single Day'), findsOneWidget);
    await tester.tap(find.text('Done'));
    await tester.pumpAndSettle();
    expect(result!.start, '09:00');
    expect(result!.end, '18:00');
    expect(result!.days, 1);
  });
}
