import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../core/api/parcels_api.dart';
import '../../core/models/parcel.dart';
import '../../core/api/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/status_badge.dart';
import '../../widgets/error_view.dart';

class ParcelsScreen extends StatefulWidget {
  const ParcelsScreen({super.key});

  @override
  State<ParcelsScreen> createState() => _ParcelsScreenState();
}

class _ParcelsScreenState extends State<ParcelsScreen> {
  late Future<List<Parcel>> _future;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _future = ParcelsApi.list();
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      color: AppTheme.primary,
      onRefresh: () async {
        setState(_load);
        await _future;
      },
      child: FutureBuilder<List<Parcel>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return ErrorView(
              message: 'Could not load parcels',
              onRetry: () => setState(_load),
            );
          }
          final parcels = snap.data ?? [];
          if (parcels.isEmpty) {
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
                    child: const Icon(Icons.inventory_2_outlined,
                        color: AppTheme.neutral, size: 28),
                  ),
                  const SizedBox(height: 12),
                  const Text('No parcels',
                      style: TextStyle(
                          color: AppTheme.textSecondary, fontSize: 14)),
                ],
              ),
            );
          }
          return ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: parcels.length,
            itemBuilder: (ctx, i) => _ParcelCard(parcel: parcels[i]),
          );
        },
      ),
    );
  }
}

class _ParcelCard extends StatelessWidget {
  final Parcel parcel;
  const _ParcelCard({required this.parcel});

  @override
  Widget build(BuildContext context) {
    final date = DateFormat('d MMM yyyy')
        .format(DateTime.parse(parcel.createdAt).toLocal());

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: parcel.photoUrl != null
                  ? Image.network(
                      '$kBaseUrl${parcel.photoUrl}',
                      width: 60,
                      height: 60,
                      fit: BoxFit.cover,
                      errorBuilder: (_, e, s) => const _Placeholder(),
                    )
                  : const _Placeholder(),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Arrived $date',
                        style: const TextStyle(
                            fontWeight: FontWeight.w600,
                            fontSize: 14,
                            color: AppTheme.textPrimary),
                      ),
                      StatusBadge(parcel.status),
                    ],
                  ),
                  if (parcel.note != null && parcel.note!.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(parcel.note!,
                        style: const TextStyle(
                            color: AppTheme.textSecondary, fontSize: 13)),
                  ],
                  if (parcel.isAwaiting) ...[
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppTheme.warning.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(9999),
                      ),
                      child: const Text(
                        'Please collect at reception',
                        style: TextStyle(
                            color: AppTheme.warning,
                            fontSize: 11,
                            fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Placeholder extends StatelessWidget {
  const _Placeholder();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 60,
      height: 60,
      decoration: BoxDecoration(
        color: AppTheme.surfaceRaised,
        borderRadius: BorderRadius.circular(8),
      ),
      child: const Icon(Icons.inventory_2_outlined,
          color: AppTheme.neutral, size: 28),
    );
  }
}
