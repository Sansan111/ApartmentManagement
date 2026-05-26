import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../core/api/maintenance_api.dart';
import '../../core/models/maintenance_job.dart';
import '../../core/api/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/status_badge.dart';
import '../../widgets/error_view.dart';

class MaintenanceDetailScreen extends StatelessWidget {
  final String jobId;
  const MaintenanceDetailScreen({super.key, required this.jobId});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Maintenance Request')),
      body: FutureBuilder<MaintenanceJob>(
        future: MaintenanceApi.get(jobId),
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return const ErrorView(message: 'Could not load request');
          }
          return _Body(job: snap.data!);
        },
      ),
    );
  }
}

class _Body extends StatelessWidget {
  final MaintenanceJob job;
  const _Body({required this.job});

  @override
  Widget build(BuildContext context) {
    final date = DateFormat('d MMM yyyy, HH:mm')
        .format(DateTime.parse(job.createdAt));

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Status',
                        style: TextStyle(
                            color: AppTheme.textSecondary, fontSize: 12)),
                    StatusBadge(job.status),
                  ],
                ),
                const SizedBox(height: 16),
                _DetailField(label: 'Location', value: job.locationLabel),
                const SizedBox(height: 12),
                _DetailField(label: 'Description', value: job.description),
                const SizedBox(height: 12),
                _DetailField(label: 'Reported', value: date),
                if (job.resolvedAt != null) ...[
                  const SizedBox(height: 12),
                  _DetailField(
                    label: 'Resolved',
                    value: DateFormat('d MMM yyyy, HH:mm')
                        .format(DateTime.parse(job.resolvedAt!)),
                  ),
                ],
              ],
            ),
          ),
        ),
        if (job.photos.isNotEmpty) ...[
          const SizedBox(height: 16),
          const Text('Photos',
              style: TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 15,
                  color: AppTheme.textPrimary)),
          const SizedBox(height: 8),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3,
              crossAxisSpacing: 6,
              mainAxisSpacing: 6,
            ),
            itemCount: job.photos.length,
            itemBuilder: (ctx, i) {
              final url = '$kBaseUrl${job.photos[i]['url']}';
              return ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: Image.network(url, fit: BoxFit.cover),
              );
            },
          ),
        ],
      ],
    );
  }
}

class _DetailField extends StatelessWidget {
  final String label;
  final String value;
  const _DetailField({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label,
            style: const TextStyle(
                color: AppTheme.textSecondary,
                fontSize: 12,
                fontWeight: FontWeight.w600)),
        const SizedBox(height: 2),
        Text(value,
            style: const TextStyle(
                fontSize: 14, color: AppTheme.textPrimary)),
      ],
    );
  }
}
