import 'package:dio/dio.dart';
import '../models/chat_message.dart';
import 'api_client.dart';

class ChatApi {
  static Future<ChatThread> getOrCreateThread() async {
    final resp = await ApiClient.instance.get('/chat/threads');
    final list = resp.data as List;
    return ChatThread.fromJson(list.first as Map<String, dynamic>);
  }

  static Future<List<ChatMessage>> getMessages(String threadId) async {
    final resp = await ApiClient.instance.get('/chat/threads/$threadId/messages');
    return (resp.data as List)
        .map((e) => ChatMessage.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<ChatMessage> sendMessage(String threadId, String content) async {
    final resp = await ApiClient.instance.post(
      '/chat/threads/$threadId/messages',
      data: {'content': content},
    );
    return ChatMessage.fromJson(resp.data as Map<String, dynamic>);
  }

  static Future<String> uploadImage(String threadId, String filePath, String fileName) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(filePath, filename: fileName),
    });
    final resp = await ApiClient.instance.post(
      '/chat/threads/$threadId/images',
      data: formData,
    );
    return (resp.data as Map<String, dynamic>)['url'] as String;
  }
}
