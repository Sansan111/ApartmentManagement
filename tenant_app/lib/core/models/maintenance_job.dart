class MaintenanceJob {
  final String id;
  final String? unitId;
  final String? unitName;
  final String? commonAreaName;
  final String description;
  final String status;
  final String createdAt;
  final String? resolvedAt;
  final List<Map<String, dynamic>> photos;

  const MaintenanceJob({
    required this.id,
    this.unitId,
    this.unitName,
    this.commonAreaName,
    required this.description,
    required this.status,
    required this.createdAt,
    this.resolvedAt,
    this.photos = const [],
  });

  factory MaintenanceJob.fromJson(Map<String, dynamic> j) => MaintenanceJob(
        id: j['id'] as String,
        unitId: j['unit_id'] as String?,
        unitName: j['unit_name'] as String?,
        commonAreaName: j['common_area_name'] as String?,
        description: j['description'] as String,
        status: j['status'] as String,
        createdAt: j['created_at'] as String,
        resolvedAt: j['resolved_at'] as String?,
        photos: j['photos'] != null
            ? List<Map<String, dynamic>>.from(j['photos'] as List)
            : [],
      );

  String get locationLabel => unitName ?? commonAreaName ?? 'Unknown';

  String get statusLabel {
    switch (status) {
      case 'open':
        return 'Open';
      case 'in_progress':
        return 'In Progress';
      case 'resolved':
        return 'Resolved';
      default:
        return status;
    }
  }
}
