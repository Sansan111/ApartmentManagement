class Parcel {
  final String id;
  final String unitName;
  final String tenantName;
  final String status;
  final String? photoUrl;
  final String? note;
  final String createdAt;
  final String? collectedAt;

  const Parcel({
    required this.id,
    required this.unitName,
    required this.tenantName,
    required this.status,
    this.photoUrl,
    this.note,
    required this.createdAt,
    this.collectedAt,
  });

  factory Parcel.fromJson(Map<String, dynamic> j) => Parcel(
        id: j['id'] as String,
        unitName: j['unit_name'] as String? ?? '',
        tenantName: j['tenant_name'] as String? ?? '',
        status: j['status'] as String,
        photoUrl: j['photo_url'] as String?,
        note: j['note'] as String?,
        createdAt: j['created_at'] as String,
        collectedAt: j['collected_at'] as String?,
      );

  bool get isAwaiting => status == 'awaiting_pickup';
}
