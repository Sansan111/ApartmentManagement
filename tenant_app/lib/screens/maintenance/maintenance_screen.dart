import 'package:flutter/material.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../../core/api/maintenance_api.dart';
import '../../core/models/maintenance_job.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/status_badge.dart';
import '../../widgets/error_view.dart';
import 'maintenance_detail_screen.dart';
import 'create_maintenance_screen.dart';

class MaintenanceScreen extends StatefulWidget {
  const MaintenanceScreen({super.key});

  @override
  State<MaintenanceScreen> createState() => _MaintenanceScreenState();
}

class _MaintenanceScreenState extends State<MaintenanceScreen> {
  late Future<List<MaintenanceJob>> _future;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _future = MaintenanceApi.list();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      floatingActionButton: FloatingActionButton(
        onPressed: () async {
          await Navigator.push(
            context,
            MaterialPageRoute(
                builder: (_) => const CreateMaintenanceScreen()),
          );
          setState(_load);
        },
        child: const Icon(Icons.add),
      ),
      body: RefreshIndicator(
        color: AppTheme.primary,
        onRefresh: () async {
          setState(_load);
          await _future;
        },
        child: FutureBuilder<List<MaintenanceJob>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snap.hasError) {
              return ErrorView(
                message: 'Could not load maintenance requests',
                onRetry: () => setState(_load),
              );
            }
            final jobs = snap.data ?? [];
            if (jobs.isEmpty) {
              return Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      decoration: BoxDecoration(
                        color: AppTheme.surfaceRaised,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(Icons.build_outlined,
                          color: AppTheme.neutral, size: 28),
                    ),
                    const SizedBox(height: 12),
                    const Text('No maintenance requests',
                        style: TextStyle(
                            color: AppTheme.textSecondary, fontSize: 14)),
                    const SizedBox(height: 4),
                    const Text('Tap + to report an issue',
                        style: TextStyle(
                            color: AppTheme.neutral, fontSize: 12)),
                  ],
                ),
              );
            }
            return ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: jobs.length,
              itemBuilder: (ctx, i) => _JobCard(job: jobs[i]),
            );
          },
        ),
      ),
    );
  }
}

class _JobCard extends StatelessWidget {
  final MaintenanceJob job;
  const _JobCard({required this.job});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute(
              builder: (_) => MaintenanceDetailScreen(jobId: job.id)),
        ),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppTheme.accent.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(Icons.build_outlined,
                    color: AppTheme.warning, size: 22),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      job.description,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontWeight: FontWeight.w500,
                          fontSize: 14,
                          color: AppTheme.textPrimary),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${job.locationLabel} · ${timeago.format(DateTime.parse(job.createdAt))}',
                      style: const TextStyle(
                          color: AppTheme.textSecondary, fontSize: 12),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              StatusBadge(job.status),
            ],
          ),
        ),
      ),
    );
  }
}
