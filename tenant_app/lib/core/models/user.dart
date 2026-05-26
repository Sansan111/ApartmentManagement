import 'dart:convert';

class User {
  final String id;
  final String name;
  final String email;
  final String role;
  final String organizationId;

  const User({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.organizationId,
  });

  factory User.fromJson(Map<String, dynamic> json) => User(
        id: json['id'] as String,
        name: json['name'] as String,
        email: json['email'] as String,
        role: json['role'] as String,
        organizationId: json['organization_id'] as String,
      );

  String toJsonString() => jsonEncode({
        'id': id,
        'name': name,
        'email': email,
        'role': role,
        'organization_id': organizationId,
      });

  static User fromJsonString(String s) => User.fromJson(jsonDecode(s) as Map<String, dynamic>);
}
