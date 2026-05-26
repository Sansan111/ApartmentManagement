import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';

class StatusBadge extends StatelessWidget {
  final String status;

  const StatusBadge(this.status, {super.key});

  @override
  Widget build(BuildContext context) {
    final (label, color) = _resolve(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(9999),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(
            fontSize: 11, fontWeight: FontWeight.w600, color: color),
      ),
    );
  }

  (String, Color) _resolve(String s) {
    switch (s) {
      case 'published':
        return ('Unpaid', AppTheme.warning);
      case 'paid':
        return ('Paid', AppTheme.success);
      case 'pending_verification':
        return ('Pending', AppTheme.accent);
      case 'draft':
        return ('Draft', AppTheme.neutral);
      case 'void':
        return ('Void', AppTheme.error);
      case 'open':
        return ('Open', AppTheme.warning);
      case 'in_progress':
        return ('In Progress', AppTheme.accent);
      case 'resolved':
        return ('Resolved', AppTheme.success);
      case 'awaiting_pickup':
        return ('Awaiting Pickup', AppTheme.warning);
      case 'collected':
        return ('Collected', AppTheme.success);
      default:
        return (s, AppTheme.neutral);
    }
  }
}
