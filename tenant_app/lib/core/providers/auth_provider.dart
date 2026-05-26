import 'package:flutter/foundation.dart';
import '../api/auth_api.dart';
import '../models/user.dart';
import '../storage/secure_storage.dart';

enum AuthState { loading, authenticated, unauthenticated }

class AuthProvider extends ChangeNotifier {
  AuthState _state = AuthState.loading;
  User? _user;
  String? _error;

  AuthState get state => _state;
  User? get user => _user;
  String? get error => _error;
  bool get isLoading => _state == AuthState.loading;

  Future<void> init() async {
    final token = await SecureStorage.getAccessToken();
    final userJson = await SecureStorage.getUser();
    if (token != null && userJson != null) {
      _user = User.fromJsonString(userJson);
      _state = AuthState.authenticated;
    } else {
      _state = AuthState.unauthenticated;
    }
    notifyListeners();
  }

  Future<bool> login(String email, String password) async {
    _error = null;
    notifyListeners();
    try {
      final data = await AuthApi.login(email: email, password: password);
      await SecureStorage.saveTokens(
        accessToken: data['access_token'] as String,
        refreshToken: data['refresh_token'] as String,
      );
      final user = User.fromJson(data['user'] as Map<String, dynamic>);
      await SecureStorage.saveUser(user.toJsonString());
      _user = user;
      _state = AuthState.authenticated;
      notifyListeners();
      return true;
    } catch (e) {
      _error = _parseError(e);
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    final refreshToken = await SecureStorage.getRefreshToken();
    if (refreshToken != null) {
      try {
        await AuthApi.logout(refreshToken);
      } catch (_) {}
    }
    await SecureStorage.clear();
    _user = null;
    _state = AuthState.unauthenticated;
    notifyListeners();
  }

  String _parseError(Object e) {
    if (e.toString().contains('403')) return 'Tenant accounts must use the mobile app';
    if (e.toString().contains('401')) return 'Invalid email or password';
    return 'Network error. Please try again.';
  }
}
