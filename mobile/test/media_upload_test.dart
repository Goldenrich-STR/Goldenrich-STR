import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/services/media_upload.dart';
import 'package:image_picker/image_picker.dart';

class _Server implements HttpClientAdapter {
  _Server(this.status, this.body);
  final int status;
  final Map<String, dynamic> body;
  String? path;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    path = options.path;
    await requestStream?.drain<void>();
    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

XFile _file(String name) =>
    XFile.fromData(Uint8List.fromList([1, 2, 3]), name: name, path: name);

void main() {
  test(
    'uploads a video and returns a public URL, not the device path',
    () async {
      final server = _Server(200, {'url': '/api/uploads/properties/a.mp4'});
      final dio = Dio()..httpClientAdapter = server;
      final url = await uploadMedia(dio, _file('clip.mp4'), video: true);
      expect(server.path, '/upload/video');
      expect(url, startsWith('https://'));
      expect(url, endsWith('a.mp4'));
      expect(isDeviceOnlyPath(url), isFalse);
    },
  );

  test('shows the server message when an upload is rejected', () async {
    final dio = Dio()
      ..httpClientAdapter = _Server(413, {'detail': 'File too large'});
    expect(
      uploadMedia(dio, _file('a.jpg'), video: false),
      throwsA(
        isA<MediaUploadException>().having(
          (e) => e.message,
          'message',
          'File too large',
        ),
      ),
    );
  });

  test('rejects an unsupported format before sending', () async {
    final server = _Server(200, {});
    final dio = Dio()..httpClientAdapter = server;
    await expectLater(
      uploadMedia(dio, _file('a.heic'), video: false),
      throwsA(isA<MediaUploadException>()),
    );
    expect(server.path, isNull);
  });

  test('recognises paths that only exist on the device', () {
    expect(isDeviceOnlyPath('/data/user/0/app/cache/a.jpg#Bedroom'), isTrue);
    expect(isDeviceOnlyPath('blob:http://localhost/1'), isTrue);
    expect(isDeviceOnlyPath('https://api.x-space360.in/a.jpg'), isFalse);
    expect(isDeviceOnlyPath('/api/uploads/properties/a.jpg'), isFalse);
  });
}
