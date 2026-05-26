class Announcement {
  final String id;
  final String title;
  final String body;
  final String targetType;
  final String sentAt;

  const Announcement({
    required this.id,
    required this.title,
    required this.body,
    required this.targetType,
    required this.sentAt,
  });

  factory Announcement.fromJson(Map<String, dynamic> j) => Announcement(
        id: j['id'] as String,
        title: j['title'] as String,
        body: j['body'] as String,
        targetType: j['target_type'] as String,
        sentAt: j['sent_at'] as String,
      );
}
