import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import '../../core/api/payments_api.dart';
import '../../core/models/invoice.dart';
import '../../core/theme/app_theme.dart';

class PayInvoiceScreen extends StatefulWidget {
  final Invoice invoice;
  const PayInvoiceScreen({super.key, required this.invoice});

  @override
  State<PayInvoiceScreen> createState() => _PayInvoiceScreenState();
}

class _PayInvoiceScreenState extends State<PayInvoiceScreen> {
  File? _slip;
  bool _loading = false;

  Future<void> _pickImage() async {
    final picker = ImagePicker();
    final result =
        await picker.pickImage(source: ImageSource.gallery, imageQuality: 80);
    if (result != null) setState(() => _slip = File(result.path));
  }

  Future<void> _submit() async {
    if (_slip == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Please select your transfer slip image')),
      );
      return;
    }
    setState(() => _loading = true);
    try {
      await PaymentsApi.submitBankTransfer(
        invoiceId: widget.invoice.id,
        filePath: _slip!.path,
        fileName: _slip!.path.split('/').last,
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content:
                Text('Transfer slip submitted. Awaiting admin verification.'),
            backgroundColor: AppTheme.success,
          ),
        );
        Navigator.pop(context);
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Submission failed. Please try again.'),
            backgroundColor: AppTheme.error,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final fmt = NumberFormat('#,##0.00');

    return Scaffold(
      appBar: AppBar(title: const Text('Pay Invoice')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Amount Due',
                      style: TextStyle(
                          color: AppTheme.textSecondary,
                          fontSize: 13,
                          fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '฿${fmt.format(widget.invoice.totalAmount)}',
                      style: const TextStyle(
                          fontSize: 32,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.primary),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Unit ${widget.invoice.unitName}',
                      style: const TextStyle(
                          color: AppTheme.textSecondary, fontSize: 13),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 24),
            const Text(
              'Upload Transfer Slip',
              style: TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 15,
                  color: AppTheme.textPrimary),
            ),
            const SizedBox(height: 8),
            GestureDetector(
              onTap: _pickImage,
              child: Container(
                height: 220,
                decoration: BoxDecoration(
                  border: Border.all(
                    color: _slip != null
                        ? AppTheme.primary
                        : AppTheme.border,
                    width: _slip != null ? 1.5 : 1,
                  ),
                  borderRadius: BorderRadius.circular(12),
                  color: AppTheme.surface,
                ),
                child: _slip != null
                    ? ClipRRect(
                        borderRadius: BorderRadius.circular(11),
                        child: Image.file(_slip!,
                            fit: BoxFit.cover, width: double.infinity),
                      )
                    : Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Container(
                            width: 48,
                            height: 48,
                            decoration: BoxDecoration(
                              color: AppTheme.primary.withValues(alpha: 0.1),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: const Icon(Icons.cloud_upload_outlined,
                                color: AppTheme.primary),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Tap to select image',
                            style: TextStyle(
                                color: AppTheme.textSecondary,
                                fontSize: 14,
                                fontWeight: FontWeight.w500),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'PNG, JPG up to 10MB',
                            style: TextStyle(
                                color: AppTheme.neutral, fontSize: 12),
                          ),
                        ],
                      ),
              ),
            ),
            if (_slip != null) ...[
              const SizedBox(height: 8),
              TextButton.icon(
                icon: const Icon(Icons.swap_horiz, size: 16),
                label: const Text('Change image'),
                onPressed: _pickImage,
              ),
            ],
            const SizedBox(height: 24),
            SizedBox(
              height: 48,
              child: FilledButton(
                onPressed: _loading ? null : _submit,
                child: _loading
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Submit Transfer Slip'),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Your slip will be reviewed by the management team. '
              'Your invoice status will update once approved.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                  color: AppTheme.neutral, fontSize: 12),
            ),
          ],
        ),
      ),
    );
  }
}
