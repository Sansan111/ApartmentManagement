import 'package:dio/dio.dart';
import 'api_client.dart';

class PaymentsApi {
  static Future<void> submitBankTransfer({
    required String invoiceId,
    required String filePath,
    required String fileName,
  }) async {
    final formData = FormData.fromMap({
      'invoice_id': invoiceId,
      'file': await MultipartFile.fromFile(filePath, filename: fileName),
    });
    await ApiClient.instance.post('/payments/bank-transfer', data: formData);
  }
}
