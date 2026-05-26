import 'package:dio/dio.dart';
import '../models/maintenance_job.dart';
import 'api_client.dart';

class MaintenanceApi {
  static Future<List<MaintenanceJob>> list() async {
    final resp = await ApiClient.instance.get('/maintenance');
    return (resp.data as List)
        .map((e) => MaintenanceJob.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<MaintenanceJob> get(String id) async {
    final resp = await ApiClient.instance.get('/maintenance/$id');
    return MaintenanceJob.fromJson(resp.data as Map<String, dynamic>);
  }

  static Future<MaintenanceJob> create({
    required String unitId,
    required String description,
  }) async {
    final resp = await ApiClient.instance.post('/maintenance', data: {
      'unit_id': unitId,
      'description': description,
    });
    return MaintenanceJob.fromJson(resp.data as Map<String, dynamic>);
  }

  static Future<void> uploadPhoto(String jobId, String filePath, String fileName) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(filePath, filename: fileName),
    });
    await ApiClient.instance.post('/maintenance/$jobId/photos', data: formData);
  }
}
