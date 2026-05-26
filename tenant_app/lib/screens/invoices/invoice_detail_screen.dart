import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../core/api/invoices_api.dart';
import '../../core/models/invoice.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/status_badge.dart';
import '../../widgets/error_view.dart';
import 'pay_invoice_screen.dart';

class InvoiceDetailScreen extends StatefulWidget {
  final String invoiceId;
  const InvoiceDetailScreen({super.key, required this.invoiceId});

  @override
  State<InvoiceDetailScreen> createState() => _InvoiceDetailScreenState();
}

class _InvoiceDetailScreenState extends State<InvoiceDetailScreen> {
  late Future<Invoice> _future;

  @override
  void initState() {
    super.initState();
    _future = InvoicesApi.get(widget.invoiceId);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Invoice Details')),
      body: FutureBuilder<Invoice>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return const ErrorView(message: 'Could not load invoice');
          }
          return _InvoiceDetailBody(invoice: snap.data!);
        },
      ),
    );
  }
}

class _InvoiceDetailBody extends StatelessWidget {
  final Invoice invoice;
  const _InvoiceDetailBody({required this.invoice});

  @override
  Widget build(BuildContext context) {
    final fmt = NumberFormat('#,##0.00');
    final month = invoice.billingMonth != null
        ? DateFormat('MMMM yyyy').format(DateTime.parse(invoice.billingMonth!))
        : 'Move-in';

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      invoice.type == 'move_in'
                          ? 'Move-in Invoice'
                          : 'Invoice',
                      style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textPrimary),
                    ),
                    StatusBadge(invoice.isPendingVerification
                        ? 'pending_verification'
                        : invoice.status),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  '$month · Unit ${invoice.unitName}',
                  style: const TextStyle(
                      color: AppTheme.textSecondary, fontSize: 13),
                ),
                const Divider(height: 24),
                _LineRow('Rent', invoice.rentAmount ?? 0, fmt),
                if ((invoice.waterAmount ?? 0) > 0)
                  _LineRow('Water', invoice.waterAmount!, fmt),
                if ((invoice.electricityAmount ?? 0) > 0)
                  _LineRow('Electricity', invoice.electricityAmount!, fmt),
                if ((invoice.depositAmount ?? 0) > 0)
                  _LineRow('Deposit', invoice.depositAmount!, fmt),
                for (final item in invoice.lineItems)
                  _LineRow(item.description, item.amount, fmt),
                const Divider(height: 20),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Total',
                        style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 16,
                            color: AppTheme.textPrimary)),
                    Text(
                      '฿${fmt.format(invoice.totalAmount)}',
                      style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 20,
                          color: AppTheme.primary),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),

        if (invoice.payment != null) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Payment',
                      style: TextStyle(
                          fontWeight: FontWeight.w600,
                          fontSize: 15,
                          color: AppTheme.textPrimary)),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        (invoice.payment!['method'] as String?) ==
                                'bank_transfer'
                            ? 'Bank Transfer'
                            : 'Cash',
                        style: const TextStyle(
                            color: AppTheme.textSecondary),
                      ),
                      StatusBadge(
                          invoice.payment!['status'] as String? ?? ''),
                    ],
                  ),
                  if (invoice.payment!['rejected_reason'] != null &&
                      (invoice.payment!['rejected_reason'] as String)
                          .isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Rejected: ${invoice.payment!['rejected_reason']}',
                      style: const TextStyle(
                          color: AppTheme.error, fontSize: 12),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],

        if (invoice.receipt != null) ...[
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.success.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(12),
              border:
                  Border.all(color: AppTheme.success.withValues(alpha: 0.3)),
            ),
            child: const Row(
              children: [
                Icon(Icons.check_circle_outline, color: AppTheme.success),
                SizedBox(width: 10),
                Text('Receipt issued — payment confirmed',
                    style: TextStyle(
                        color: AppTheme.success,
                        fontWeight: FontWeight.w500)),
              ],
            ),
          ),
        ],

        if (invoice.canPay) ...[
          const SizedBox(height: 20),
          SizedBox(
            height: 48,
            child: FilledButton.icon(
              icon: const Icon(Icons.upload_outlined),
              label: const Text('Pay with Bank Transfer'),
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(
                    builder: (_) => PayInvoiceScreen(invoice: invoice)),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _LineRow extends StatelessWidget {
  final String label;
  final double amount;
  final NumberFormat fmt;
  const _LineRow(this.label, this.amount, this.fmt);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: const TextStyle(
                  color: AppTheme.textSecondary, fontSize: 13)),
          Text('฿${fmt.format(amount)}',
              style: const TextStyle(
                  fontSize: 13, color: AppTheme.textPrimary)),
        ],
      ),
    );
  }
}
