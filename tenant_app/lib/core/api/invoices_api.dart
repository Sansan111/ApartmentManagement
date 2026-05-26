import '../models/invoice.dart';
import 'api_client.dart';

class InvoicesApi {
  static Future<List<Invoice>> list({String? status}) async {
    final resp = await ApiClient.instance.get('/invoices',
        queryParameters: {'status': ?status});
    return (resp.data as List).map((e) => Invoice.fromJson(e as Map<String, dynamic>)).toList();
  }

  static Future<Invoice> get(String id) async {
    final resp = await ApiClient.instance.get('/invoices/$id');
    return Invoice.fromJson(resp.data as Map<String, dynamic>);
  }
}
