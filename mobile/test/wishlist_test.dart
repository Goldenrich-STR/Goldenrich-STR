import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/providers/property_provider.dart';
import 'package:goldenrich_str_mobile/services/api_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Server implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s,
      Future<void>? c) async {
    final all = [
      for (final id in ['a', 'b', 'c', 'd'])
        {'property_id': id, 'title': 'Place $id', 'category': 'residential'}
    ];
    return ResponseBody.fromString(jsonEncode({'properties': all}), 200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType]
        });
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('every shortlisted property is kept, also after a restart', () async {
    SharedPreferences.setMockInitialValues({});
    ApiService().dio.httpClientAdapter = _Server();
    final first = PropertyProvider();
    await first.searchProperties({'category': 'residential'});
    for (final id in ['a', 'b', 'c']) {
      first.toggleWishlist(id);
    }
    expect(first.wishlistProperties.map((p) => p.propertyId), ['a', 'b', 'c']);

    // another list is opened: the shortlist does not shrink
    await first.searchProperties({'category': 'commercial'});
    expect(first.wishlistProperties.length, 3);

    // app closed and opened again
    await Future<void>.delayed(const Duration(milliseconds: 50));
    final second = PropertyProvider();
    await Future<void>.delayed(const Duration(milliseconds: 50));
    expect(second.wishlistIds, {'a', 'b', 'c'});
    expect(second.wishlistProperties, isEmpty);
    await second.refreshWishlist();
    expect(second.wishlistProperties.map((p) => p.propertyId), ['a', 'b', 'c']);

    second.toggleWishlist('b');
    expect(second.wishlistIds, {'a', 'c'});
  });
}
