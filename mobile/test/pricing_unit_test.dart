import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/models/property_model.dart';
import 'package:goldenrich_str_mobile/utils/address_privacy.dart';
import 'package:goldenrich_str_mobile/utils/currency_formatter.dart';

PropertyModel _property(String category, String cycle, [int minimum = 1]) =>
    PropertyModel.fromJson({
      'category': category,
      'pricing_cycle': cycle,
      'minimum_stay_days': minimum,
    });

void main() {
  test('street address only for a signed-in guest', () {
    final p = PropertyModel.fromJson({
      'category': 'commercial',
      'address': '12 MG Road',
      'city': 'Nashik',
      'state': 'Maharashtra',
    });
    expect(visibleAddress(p, loggedIn: false), 'Nashik, Maharashtra');
    expect(visibleAddress(p, loggedIn: true), '12 MG Road, Nashik, Maharashtra');
  });

  test('guest prices are whole rupees; payments keep their paise', () {
    expect(CurrencyFormatter.whole(2171.16), '₹2,171');
    expect(CurrencyFormatter.whole(2171.5), '₹2,172');
    expect(CurrencyFormatter.whole(-199.4), '-₹199');
    expect(CurrencyFormatter.whole(null), '₹0');
    expect(CurrencyFormatter.format(2171.16), '₹2,171.16');
  });

  test('price unit follows category and pricing cycle', () {
    expect(_property('residential', 'day').pricingUnitLabel, 'night');
    expect(_property('commercial', 'day').pricingUnitLabel, 'day');
    expect(_property('commercial', 'hourly').pricingUnitLabel, 'hour');
    expect(_property('commercial', 'weekly').pricingUnitLabel, 'week');
    expect(_property('commercial', 'monthly').pricingUnitLabel, 'month');
    expect(_property('event_venue', 'day').pricingUnitLabel, 'day');
  });

  test('minimum stay uses the same unit', () {
    expect(_property('residential', 'day').minimumStayLabel, '1 night');
    expect(_property('commercial', 'monthly', 3).minimumStayLabel, '3 months');
  });
}
