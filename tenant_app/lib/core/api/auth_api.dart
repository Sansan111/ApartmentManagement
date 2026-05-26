import 'api_client.dart';

class AuthApi {
  static Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) async {
    final resp = await ApiClient.instance.post('/auth/login', data: {
      'email': email,
      'password': password,
      'portal': 'mobile',
    });
    return resp.data as Map<String, dynamic>;
  }

  static Future<Map<String, dynamic>> getMe() async {
    final resp = await ApiClient.instance.get('/auth/me');
    return resp.data as Map<String, dynamic>;
  }

  static Future<void> logout(String refreshToken) async {
    await ApiClient.instance.post('/auth/logout', data: {'refresh_token': refreshToken});
  }
}
