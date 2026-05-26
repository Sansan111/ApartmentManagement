import 'package:dio/dio.dart';
import '../storage/secure_storage.dart';

const String kBaseUrl = 'http://192.168.1.106:3000';

class ApiClient {
  static final Dio _dio = _createDio();

  static Dio get instance => _dio;

  static Dio _createDio() {
    final dio = Dio(BaseOptions(
      baseUrl: kBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 30),
    ));

    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await SecureStorage.getAccessToken();
        if (token != null) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode == 401) {
          final refreshed = await _tryRefresh(dio);
          if (refreshed) {
            final token = await SecureStorage.getAccessToken();
            final opts = error.requestOptions;
            opts.headers['Authorization'] = 'Bearer $token';
            try {
              final retryResp = await dio.fetch(opts);
              handler.resolve(retryResp);
              return;
            } catch (e) {
              // fall through to original error
            }
          }
        }
        handler.next(error);
      },
    ));

    return dio;
  }

  static Future<bool> _tryRefresh(Dio dio) async {
    final refreshToken = await SecureStorage.getRefreshToken();
    if (refreshToken == null) return false;
    try {
      final resp = await Dio(BaseOptions(baseUrl: kBaseUrl)).post(
        '/auth/refresh',
        data: {'refresh_token': refreshToken},
      );
      final data = resp.data as Map<String, dynamic>;
      await SecureStorage.saveTokens(
        accessToken: data['access_token'] as String,
        refreshToken: data['refresh_token'] as String,
      );
      return true;
    } catch (_) {
      await SecureStorage.clear();
      return false;
    }
  }
}
