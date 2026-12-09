import 'package:dio/dio.dart';
import 'package:image_picker/image_picker.dart';

import '../config.dart';

/// Limits and formats mirror backend/routes/upload_routes.py.
const _imageTypes = {'png', 'jpg', 'jpeg', 'webp', 'gif'};
const _videoTypes = {'mp4', 'mov', 'avi', 'webm', 'mkv'};
const _maxImageMb = 25;
const _maxVideoMb = 50;

class MediaUploadException implements Exception {
  const MediaUploadException(this.message);
  final String message;

  @override
  String toString() => message;
}

/// True for a file path that only exists on this phone or browser tab. Such a
/// value must never be saved on a listing: nobody else can open it.
bool isDeviceOnlyPath(String value) {
  final path = value.split('#').first.trim();
  if (path.startsWith('blob:') ||
      path.startsWith('file:') ||
      path.startsWith('content:')) {
    return true;
  }
  return path.startsWith('/data/') ||
      path.startsWith('/storage/') ||
      path.startsWith('/var/') ||
      path.startsWith('/private/var/');
}

/// Sends a picked photo or video to the server and returns its public URL.
Future<String> uploadMedia(Dio dio, XFile file, {required bool video}) async {
  final kind = video ? 'video' : 'photo';
  final types = video ? _videoTypes : _imageTypes;
  final maxMb = video ? _maxVideoMb : _maxImageMb;
  final extension = file.name.split('.').last.toLowerCase();
  if (!types.contains(extension)) {
    throw MediaUploadException(
      'This $kind format is not supported. Use ${types.join(', ')}.',
    );
  }
  if (await file.length() > maxMb * 1024 * 1024) {
    throw MediaUploadException('The $kind is too large. Maximum is $maxMb MB.');
  }
  try {
    final response = await dio.post(
      video ? '/upload/video' : '/upload/image',
      data: FormData.fromMap({
        'file': MultipartFile.fromBytes(
          await file.readAsBytes(),
          filename: file.name,
        ),
      }),
      // Large files on mobile data take far longer than a normal request.
      options: Options(
        sendTimeout: const Duration(minutes: 10),
        receiveTimeout: const Duration(minutes: 5),
      ),
    );
    final url = response.data['url']?.toString() ?? '';
    if (url.isEmpty) {
      throw MediaUploadException('The $kind upload failed. Please try again.');
    }
    return AppConfig.resolveImageUrl(url);
  } on DioException catch (error) {
    final data = error.response?.data;
    final detail = data is Map ? data['detail']?.toString() : null;
    throw MediaUploadException(
      detail ?? 'The $kind upload failed. Check your internet and try again.',
    );
  }
}
