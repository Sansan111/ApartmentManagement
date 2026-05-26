import '../models/parcel.dart';
import 'api_client.dart';

class ParcelsApi {
  static Future<List<Parcel>> list() async {
    final resp = await ApiClient.instance.get('/parcels');
    return (resp.data as List)
        .map((e) => Parcel.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}
