import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/booking_provider.dart';
import '../../utils/currency_formatter.dart';

/// Asks for a reason (3+ characters). Returns null if the user backs out.
Future<String?> askReason(
  BuildContext context, {
  required String title,
  required String message,
}) {
  var reason = '';
  return showDialog<String>(
    context: context,
    builder: (context) => StatefulBuilder(
      builder: (context, setState) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(message),
              const SizedBox(height: 12),
              TextField(
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Reason',
                  border: OutlineInputBorder(),
                ),
                onChanged: (value) => setState(() => reason = value.trim()),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Back'),
          ),
          TextButton(
            onPressed: reason.length < 3
                ? null
                : () => Navigator.pop(context, reason),
            child: const Text('Submit'),
          ),
        ],
      ),
    ),
  );
}

/// Shows the refund estimate and a reason box before a guest cancels.
/// Returns the reason, or null if the guest backs out.
Future<String?> askGuestCancellation(BuildContext context, String bookingId) {
  final preview = context.read<BookingProvider>().cancellationPreview(
    bookingId,
  );
  var reason = '';
  return showDialog<String>(
    context: context,
    builder: (context) => StatefulBuilder(
      builder: (context, setState) => FutureBuilder<Map<String, dynamic>>(
        future: preview,
        builder: (context, snapshot) {
          final data = snapshot.data;
          final blocked = data == null || data['cancellation_allowed'] == false;
          return AlertDialog(
            title: const Text('Request cancellation?'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (snapshot.hasError)
                    Text(
                      '${snapshot.error}',
                      style: const TextStyle(color: Colors.red),
                    )
                  else if (data == null)
                    const Text('Loading refund estimate...')
                  else ...[
                    Text(
                      'Eligible booking value: ${_money(data['refundable_base_amount'])}',
                    ),
                    Text(
                      'Non-refundable charges retained: ${_money(data['non_refundable_amount'])}',
                    ),
                    Text(
                      'Estimated refund: ${_money(data['refund_amount'])} (${data['refund_percent'] ?? 0}%)',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Subject to admin confirmation. Eligibility is calculated when you submit. Non-refundable charges are excluded in every case.',
                      style: TextStyle(fontSize: 12),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Cancellation reason',
                      border: OutlineInputBorder(),
                    ),
                    onChanged: (value) => setState(() => reason = value.trim()),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Keep booking'),
              ),
              TextButton(
                onPressed: blocked || reason.length < 3
                    ? null
                    : () => Navigator.pop(context, reason),
                child: const Text(
                  'Submit request',
                  style: TextStyle(color: Colors.red),
                ),
              ),
            ],
          );
        },
      ),
    ),
  );
}

/// The API sends money in paise.
String _money(dynamic paise) =>
    CurrencyFormatter.format(((paise as num?) ?? 0) / 100);
