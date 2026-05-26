import '../models/announcement.dart';
import 'api_client.dart';

class AnnouncementsApi {
  static Future<List<Announcement>> list() async {
    final resp = await ApiClient.instance.get('/announcements');
    return (resp.data as List)
        .map((e) => Announcement.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}
