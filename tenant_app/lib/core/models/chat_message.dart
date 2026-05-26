class ChatThread {
  final String id;
  final String tenantId;
  final int tenantUnreadCount;
  final String? lastMessageAt;

  const ChatThread({
    required this.id,
    required this.tenantId,
    required this.tenantUnreadCount,
    this.lastMessageAt,
  });

  factory ChatThread.fromJson(Map<String, dynamic> j) => ChatThread(
        id: j['id'] as String,
        tenantId: j['tenant_id'] as String,
        tenantUnreadCount: (j['tenant_unread_count'] as num?)?.toInt() ?? 0,
        lastMessageAt: j['last_message_at'] as String?,
      );
}

class ChatMessage {
  final String id;
  final String threadId;
  final String senderId;
  final String senderRole;
  final String? senderName;
  final String? content;
  final String? imageUrl;
  final String createdAt;

  const ChatMessage({
    required this.id,
    required this.threadId,
    required this.senderId,
    required this.senderRole,
    this.senderName,
    this.content,
    this.imageUrl,
    required this.createdAt,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> j) => ChatMessage(
        id: j['id'] as String,
        threadId: j['thread_id'] as String,
        senderId: j['sender_id'] as String,
        senderRole: j['sender_role'] as String,
        senderName: j['sender_name'] as String?,
        content: j['content'] as String?,
        imageUrl: j['image_url'] as String?,
        createdAt: j['created_at'] as String,
      );
}
