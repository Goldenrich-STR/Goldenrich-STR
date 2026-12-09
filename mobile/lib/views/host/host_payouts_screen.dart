import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'dart:io';

import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:provider/provider.dart';

import '../../providers/account_provider.dart';
import '../../theme.dart';
import '../../utils/currency_formatter.dart';

class HostPayoutsScreen extends StatefulWidget {
  const HostPayoutsScreen({super.key});

  @override
  State<HostPayoutsScreen> createState() => _HostPayoutsScreenState();
}

class _HostPayoutsScreenState extends State<HostPayoutsScreen>
    with SingleTickerProviderStateMixin {
  String _cycle = 'daily'; // kept as set on the website (daily / weekly / monthly)

  late final TabController _tabController;
  final _prefFormKey = GlobalKey<FormState>();
  final _upiIdController = TextEditingController();
  final _bankNameController = TextEditingController();
  final _accNumController = TextEditingController();
  final _accHolderController = TextEditingController();
  final _ifscController = TextEditingController();

  String _preferred = 'upi';
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 6, vsync: this);
    _loadData();
  }

  @override
  void dispose() {
    _tabController.dispose();
    _upiIdController.dispose();
    _bankNameController.dispose();
    _accNumController.dispose();
    _accHolderController.dispose();
    _ifscController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    final accountProvider =
        Provider.of<AccountProvider>(context, listen: false);
    await accountProvider.getHostPayoutPreference();
    await accountProvider.getHostPayouts();
    final pref = accountProvider.payoutPreference;
    if (!mounted) return;
    setState(() {
      _preferred = (pref['preferred'] ?? 'upi').toString();
      _cycle = (pref['payout_cycle'] ?? 'daily').toString();
      _upiIdController.text = (pref['upi_vpa'] ?? '').toString();
      _bankNameController.text = (pref['bank_name'] ?? '').toString();
      _accNumController.text = (pref['bank_account_number'] ?? '').toString();
      _accHolderController.text =
          (pref['bank_account_holder'] ?? '').toString();
      _ifscController.text = (pref['bank_ifsc'] ?? '').toString();
      _loading = false;
    });
  }

  int _paise(dynamic value) {
    if (value is num) return value.round();
    return int.tryParse(value?.toString() ?? '') ?? 0;
  }

  String _moneyFromPaise(dynamic value) =>
      CurrencyFormatter.formatPaise(_paise(value));

  List<dynamic> _payouts(BuildContext context) =>
      Provider.of<AccountProvider>(context).payouts;

  // ---- the same figures as the website's hostPayoutSummary ----
  static const _paidStatuses = {'paid', 'processed', 'completed'};
  static const _upcomingStatuses = {
    'pending', 'eligible', 'processing', 'needs_destination'
  };

  String _status(dynamic p) => (p['status'] ?? '').toString().toLowerCase();

  bool _isHeld(dynamic p) =>
      p['settlement_hold'] == true ||
      (p['booking'] is Map && p['booking']['settlement_hold'] == true) ||
      (p['booking'] is Map &&
          p['booking']['cancellation_status'] == 'requested') ||
      {'hold', 'on_hold'}.contains(_status(p));

  bool _isCancelled(dynamic p) => [
        p['status'],
        p['booking_status'],
        p['booking'] is Map ? p['booking']['booking_status'] : null,
      ].any((v) => {'cancelled', 'canceled', 'refunded'}
          .contains((v ?? '').toString().toLowerCase()));

  Map<String, dynamic> _summary(List<dynamic> payouts) {
    final review = payouts.where((p) => p['financial_review_required'] == true);
    final rows = payouts
        .where((p) => !_isCancelled(p) && p['financial_review_required'] != true)
        .toList();
    final paid = rows.where((p) => _paidStatuses.contains(_status(p))).toList();
    final upcoming = rows
        .where((p) =>
            !_paidStatuses.contains(_status(p)) &&
            !_isHeld(p) &&
            _upcomingStatuses.contains(_status(p)))
        .toList();
    final held = rows
        .where((p) => !_paidStatuses.contains(_status(p)) && _isHeld(p))
        .toList();
    final attention = rows
        .where((p) =>
            !paid.contains(p) && !upcoming.contains(p) && !held.contains(p))
        .toList();
    int sum(Iterable<dynamic> items, String key) =>
        items.fold<int>(0, (t, p) => t + _paise(p[key]));
    DateTime? firstDate(Iterable<dynamic> items, List<String> keys,
        {bool latest = false}) {
      final dates = <DateTime>[
        for (final p in items)
          for (final k in keys)
            if (DateTime.tryParse('${p[k] ?? ''}') != null)
              DateTime.parse('${p[k]}')
      ];
      if (dates.isEmpty) return null;
      dates.sort();
      return latest ? dates.last : dates.first;
    }

    final gross = rows.fold<int>(
        0, (t, p) => t + _paise(p['host_actual_value_amount'] ?? p['gross_amount']));
    final net = sum(rows, 'net_amount');
    final tds = sum(rows, 'tds_amount');
    return {
      'rows': rows,
      'gross': gross,
      'net': net,
      'tds': tds,
      'other': gross - tds - net,
      'paid': sum(paid, 'net_amount'),
      'upcoming': sum(upcoming, 'net_amount'),
      'held': sum(held, 'net_amount'),
      'attention': sum(attention, 'net_amount'),
      'upcomingCount': upcoming.length,
      'reviewCount': review.length,
      'latestPaid': firstDate(paid, ['processed_at', 'updated_at', 'eligible_at'],
          latest: true),
      'nextEligible': firstDate(upcoming, ['eligible_at', 'settlement_due_at']),
    };
  }

  int _cycleDays() => _cycle == 'weekly'
      ? 7
      : _cycle == 'monthly'
          ? 30
          : 1;

  String _cap(String v) =>
      v.isEmpty ? v : '${v[0].toUpperCase()}${v.substring(1)}';

  /// Last 6 settlement dates with their net amount.
  List<MapEntry<String, int>> _trend(List<dynamic> rows) {
    final buckets = <String, int>{};
    for (final p in rows) {
      final d = DateTime.tryParse(
          '${p['processed_at'] ?? p['eligible_at'] ?? p['created_at'] ?? ''}');
      if (d == null) continue;
      final key = DateFormat('yyyy-MM-dd').format(d.toUtc());
      buckets[key] = (buckets[key] ?? 0) + _paise(p['net_amount']);
    }
    final keys = buckets.keys.toList()..sort();
    return [
      for (final k in keys.length > 6 ? keys.sublist(keys.length - 6) : keys)
        MapEntry(DateFormat('dd MMM').format(DateTime.parse(k)), buckets[k]!)
    ];
  }

  /// CSV statement, the same columns as the website, shared as a file.
  Future<void> _downloadStatement() async {
    String q(dynamic v) => '"${'${v ?? ''}'.replaceAll('"', '""')}"';
    final lines = <String>[
      [
        'Payout ID', 'Payout Date', 'Booking ID', 'Property',
        'Host Value INR', 'TDS INR', 'Net INR', 'Status'
      ].map(q).join(','),
      for (final p in _payouts(context))
        [
          p['payout_id'],
          _date(p['processed_at'] ?? p['eligible_at']),
          p['booking_id'],
          p['property'] is Map ? p['property']['title'] : p['property_id'],
          (_paise(p['gross_amount']) / 100).toStringAsFixed(2),
          (_paise(p['tds_amount']) / 100).toStringAsFixed(2),
          (_paise(p['net_amount']) / 100).toStringAsFixed(2),
          p['status'],
        ].map(q).join(','),
    ];
    try {
      final dir = await getTemporaryDirectory();
      final name =
          'host_payout_statement_${DateFormat('yyyy-MM-dd').format(DateTime.now())}.csv';
      final file = File('${dir.path}/$name');
      await file.writeAsString(lines.join('\n'));
      await Share.shareXFiles([XFile(file.path, mimeType: 'text/csv')],
          subject: name);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not create the statement. Please try again.')),
      );
    }
  }

  String _destinationLabel(Map<String, dynamic> pref) {
    final preferred = (pref['preferred'] ?? _preferred).toString();
    if (preferred == 'bank') {
      final masked = pref['bank_account_number_masked'] ??
          _maskAccount(_accNumController.text);
      return masked.toString().isEmpty ? 'Bank not added' : 'Bank $masked';
    }
    final upi = (pref['upi_vpa'] ?? _upiIdController.text).toString();
    return upi.isEmpty ? 'UPI not added' : upi;
  }

  String _maskAccount(String value) {
    final clean = value.trim();
    if (clean.length <= 4) return clean;
    return '${'*' * (clean.length - 4)}${clean.substring(clean.length - 4)}';
  }

  Future<void> _savePreferences() async {
    if (!_prefFormKey.currentState!.validate()) return;
    final payload = <String, dynamic>{
      'preferred': _preferred,
      'payout_cycle': _cycle,
    };
    if (_preferred == 'upi') {
      payload['upi_vpa'] = _upiIdController.text.trim();
      payload['bank_account_holder'] = '';
      payload['bank_account_number'] = '';
      payload['bank_ifsc'] = '';
    } else {
      payload['upi_vpa'] = '';
      payload['bank_name'] = _bankNameController.text.trim();
      payload['bank_account_holder'] = _accHolderController.text.trim();
      payload['bank_account_number'] = _accNumController.text.trim();
      payload['bank_ifsc'] = _ifscController.text.trim().toUpperCase();
    }

    setState(() => _loading = true);
    final success = await Provider.of<AccountProvider>(context, listen: false)
        .updateHostPayoutPreference(payload);
    await _loadData();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(success
            ? 'Payout preference saved'
            : 'Failed to update payout preference'),
      ),
    );
  }

  Widget _statCard({
    required String label,
    required String value,
    required IconData icon,
    required Color color,
    String? sub,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.22)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label,
                    style: GoogleFonts.inter(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.charcoalMuted)),
                const SizedBox(height: 8),
                Text(value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: GoogleFonts.inter(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.charcoal)),
                if (sub != null) ...[
                  const SizedBox(height: 3),
                  Text(sub,
                      style: GoogleFonts.inter(
                          fontSize: 10, color: AppTheme.charcoalLight)),
                ],
              ],
            ),
          ),
          CircleAvatar(
            radius: 17,
            backgroundColor: color.withValues(alpha: 0.14),
            child: Icon(icon, size: 17, color: color),
          ),
        ],
      ),
    );
  }

  Widget _overview() {
    final payouts = _payouts(context);
    final pref = Provider.of<AccountProvider>(context).payoutPreference;
    final summary = _summary(payouts);
    final trend = _trend(summary['rows'] as List);
    final maxNet = trend.fold<int>(1, (a, e) => e.value > a ? e.value : a);
    final latestPaid = summary['latestPaid'] as DateTime?;
    final nextEligible = summary['nextEligible'] as DateTime?;
    String d(DateTime x) => DateFormat('dd MMM yyyy').format(x.toLocal());
    final isBank = (pref['preferred'] ?? _preferred).toString() == 'bank';

    return RefreshIndicator(
      color: AppTheme.primary,
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              SizedBox(
                width: 160,
                child: _statCard(
                  label: 'Total Earnings',
                  value: _moneyFromPaise(summary['gross']),
                  icon: Icons.account_balance_wallet_outlined,
                  color: Colors.blue,
                  sub: 'Recorded host settlement value',
                ),
              ),
              SizedBox(
                width: 160,
                child: _statCard(
                  label: 'Net Payout',
                  value: _moneyFromPaise(summary['paid']),
                  icon: Icons.payments_outlined,
                  color: Colors.green,
                  sub: latestPaid != null
                      ? 'Paid out ${d(latestPaid)}'
                      : 'No paid payouts yet',
                ),
              ),
              SizedBox(
                width: 160,
                child: _statCard(
                  label: 'Upcoming Payout',
                  value: _moneyFromPaise(summary['upcoming']),
                  icon: Icons.calendar_month_outlined,
                  color: AppTheme.primary,
                  sub: nextEligible != null
                      ? 'Due ${d(nextEligible)}'
                      : (summary['upcomingCount'] as int) > 0
                          ? 'Awaiting settlement'
                          : 'No pending payout',
                ),
              ),
              SizedBox(
                width: 160,
                child: _statCard(
                  label: 'Payout Frequency',
                  value: _cap(_cycle),
                  icon: Icons.schedule,
                  color: Colors.deepPurple,
                  sub: 'After ${_cycleDays()} day cycle',
                ),
              ),
              SizedBox(
                width: 160,
                child: _statCard(
                  label: 'Payout Account',
                  value: isBank ? 'Bank Account' : 'UPI / VPA',
                  icon: Icons.account_balance_outlined,
                  color: Colors.lightBlue,
                  sub: _destinationLabel(pref),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          _sectionCard(
            title: 'Earnings Overview',
            child: Column(
              children: [
                _amountRow('Host Booking Value', summary['gross']),
                _amountRow('TDS on settlements', -(summary['tds'] as int)),
                if (summary['other'] != 0)
                  _amountRow('Other recorded adjustments',
                      -(summary['other'] as int)),
                const Divider(height: 20),
                _amountRow('Total Net Earnings', summary['net'], bold: true),
                _amountRow('Paid Payout Received', summary['paid']),
                _amountRow('Pending / Upcoming Payout', summary['upcoming']),
                if ((summary['held'] as int) > 0)
                  _amountRow('On hold', summary['held']),
                if ((summary['attention'] as int) > 0)
                  _amountRow('Needs attention', summary['attention']),
              ],
            ),
          ),
          const SizedBox(height: 14),
          _sectionCard(
            title: 'Net Settlement Amounts',
            trailing: Text('Last ${trend.isEmpty ? 1 : trend.length} settlement dates',
                style: GoogleFonts.inter(
                    fontSize: 11, color: AppTheme.charcoalMuted)),
            child: trend.isEmpty
                ? const _EmptyBox(text: 'No payout trend yet')
                : SizedBox(
                    height: 150,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: trend.map((e) {
                        final height = 18 + (110 * (e.value / maxNet));
                        return Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 4),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                Container(
                                  height: height,
                                  decoration: BoxDecoration(
                                    color: AppTheme.primary,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(e.key,
                                    style: const TextStyle(fontSize: 9)),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
          ),
          const SizedBox(height: 14),
          _sectionCard(
            title: 'Payout Destination',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Your payout is based on the recorded host settlement and applicable deductions.',
                  style: GoogleFonts.inter(
                      fontSize: 11, color: AppTheme.charcoalMuted),
                ),
                const SizedBox(height: 10),
                Text(_destinationLabel(pref),
                    style: GoogleFonts.inter(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.charcoal)),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: () => _tabController.animateTo(5),
                  icon: const Icon(Icons.edit_outlined),
                  label: const Text('Edit payout destination'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          _sectionCard(
            title: 'Payout Information',
            child: const Column(
              children: [
                _InfoLine('Payouts are released by admin from Account > Payouts.'),
                _InfoLine(
                    'Host earnings use booking settlement values, excluding customer GST and customer-side fees.'),
                _InfoLine('Eligible payouts depend on your selected payout cycle.'),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _actionTile(
                  'Download Reports',
                  'Download Report',
                  Icons.download_outlined,
                  _downloadStatement,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _actionTile(
                  'Tax Information',
                  'View Tax Documents',
                  Icons.description_outlined,
                  () => _tabController.animateTo(4),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// Statements / Invoices / Tax Documents tabs (same as the website).
  Widget _documentTab(String title, String text, IconData icon) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 36),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppTheme.border),
          ),
          child: Column(
            children: [
              CircleAvatar(
                radius: 28,
                backgroundColor: AppTheme.primary.withValues(alpha: 0.10),
                child: Icon(icon, size: 28, color: AppTheme.primary),
              ),
              const SizedBox(height: 16),
              Text(title,
                  style: GoogleFonts.inter(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.charcoal)),
              const SizedBox(height: 8),
              Text(text,
                  textAlign: TextAlign.center,
                  style: GoogleFonts.inter(
                      fontSize: 13, color: AppTheme.charcoalMuted)),
              const SizedBox(height: 20),
              ElevatedButton.icon(
                onPressed: _downloadStatement,
                icon: const Icon(Icons.download_outlined, size: 18),
                label: const Text('Download Statement'),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _preferenceForm() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Form(
        key: _prefFormKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _sectionCard(
              title: 'Choose Payout Destination',
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(child: _methodChip('upi', 'UPI / VPA')),
                      const SizedBox(width: 10),
                      Expanded(child: _methodChip('bank', 'Bank')),
                    ],
                  ),
                  const SizedBox(height: 14),
                  if (_preferred == 'upi')
                    TextFormField(
                      controller: _upiIdController,
                      decoration: const InputDecoration(
                        labelText: 'UPI ID (e.g. mobile@upi)',
                        prefixIcon: Icon(Icons.qr_code),
                        border: OutlineInputBorder(),
                      ),
                      validator: (v) {
                        if (v == null || v.trim().isEmpty) {
                          return 'UPI ID required';
                        }
                        if (!v.contains('@')) return 'Invalid UPI ID format';
                        return null;
                      },
                    )
                  else ...[
                    TextFormField(
                      controller: _accHolderController,
                      decoration: const InputDecoration(
                        labelText: 'Account holder name',
                        prefixIcon: Icon(Icons.person_outline),
                        border: OutlineInputBorder(),
                      ),
                      validator: (v) => v == null || v.trim().isEmpty
                          ? 'Account holder name required'
                          : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _bankNameController,
                      decoration: const InputDecoration(
                        labelText: 'Bank name',
                        prefixIcon: Icon(Icons.account_balance_outlined),
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _accNumController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Account number',
                        prefixIcon: Icon(Icons.credit_card_outlined),
                        border: OutlineInputBorder(),
                      ),
                      validator: (v) => v == null || v.trim().isEmpty
                          ? 'Account number required'
                          : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _ifscController,
                      textCapitalization: TextCapitalization.characters,
                      decoration: const InputDecoration(
                        labelText: 'IFSC code',
                        prefixIcon: Icon(Icons.code),
                        border: OutlineInputBorder(),
                      ),
                      validator: (v) {
                        if (v == null || v.trim().isEmpty) {
                          return 'IFSC code required';
                        }
                        if (v.trim().length != 11) {
                          return 'IFSC code must be 11 characters';
                        }
                        return null;
                      },
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),
            _sectionCard(
              title: 'Payout Cycle',
              child: Row(
                children: [
                  const Icon(Icons.schedule, color: AppTheme.primary),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Weekly payout after 7 day settlement cycle',
                      style: GoogleFonts.inter(fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: _savePreferences,
              child: Text('Save Preference',
                  style: GoogleFonts.inter(
                      color: Colors.white, fontWeight: FontWeight.w700)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _history() {
    final payouts = _payouts(context);
    if (payouts.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: _EmptyBox(
            text:
                'Payouts will appear here after completed paid bookings become eligible.'),
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: payouts.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, index) {
        final payout = payouts[index];
        final status = (payout['status'] ?? 'pending').toString();
        final booking = payout['booking'] is Map ? payout['booking'] : const {};
        final from = booking['check_in_date'] ?? payout['eligible_at'];
        final to = booking['check_out_date'] ?? payout['eligible_at'];
        return _sectionCard(
          title: payout['property']?['title']?.toString() ?? 'Payout',
          trailing: _statusBadge(status),
          child: Column(
            children: [
              _infoRow('Payout Date',
                  _date(payout['processed_at'] ?? payout['eligible_at'])),
              _infoRow('For Period', '${_date(from)} - ${_date(to)}'),
              const Divider(height: 18),
              if (payout['financial_review_required'] == true)
                _infoRow('Amount', 'Needs review', bold: true)
              else
                _amountRow('Amount', payout['net_amount'], bold: true),
              const SizedBox(height: 8),
              _infoRow('Reference No.',
                  '${payout['razorpay_payout_id'] ?? payout['booking_id'] ?? ''}'),
              _infoRow('Payout ID', payout['payout_id']?.toString() ?? ''),
            ],
          ),
        );
      },
    );
  }

  Widget _infoRow(String label, String value, {bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            flex: 2,
            child: Text(label,
                style: GoogleFonts.inter(
                    fontSize: 12, color: AppTheme.charcoalMuted)),
          ),
          Expanded(
            flex: 3,
            child: Text(value,
                textAlign: TextAlign.end,
                style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
                    color: AppTheme.charcoal)),
          ),
        ],
      ),
    );
  }

  Widget _methodChip(String value, String label) {
    final selected = _preferred == value;
    return InkWell(
      onTap: () => setState(() => _preferred = value),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: selected ? AppTheme.primary.withValues(alpha: 0.12) : null,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: selected ? AppTheme.primary : AppTheme.border,
            width: selected ? 1.4 : 1,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (selected)
              const Padding(
                padding: EdgeInsets.only(right: 6),
                child: Icon(Icons.check, size: 15, color: AppTheme.primary),
              ),
            Text(label,
                style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color:
                        selected ? AppTheme.primary : AppTheme.charcoalLight)),
          ],
        ),
      ),
    );
  }

  Widget _sectionCard({
    required String title,
    required Widget child,
    Widget? trailing,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(title,
                    style: GoogleFonts.inter(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.charcoal)),
              ),
              if (trailing != null) trailing,
            ],
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }

  Widget _amountRow(String label, dynamic paise, {bool bold = false}) {
    final negative = _paise(paise) < 0;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(
            child: Text(label,
                style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: bold ? FontWeight.w700 : FontWeight.w700,
                    color: AppTheme.charcoalLight)),
          ),
          Text('${negative ? '-' : ''}${_moneyFromPaise(_paise(paise).abs())}',
              style: GoogleFonts.inter(
                  fontSize: 12,
                  fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
                  color: bold ? AppTheme.primary : AppTheme.charcoal)),
        ],
      ),
    );
  }

  Widget _actionTile(
      String title, String buttonLabel, IconData icon, VoidCallback onTap) {
    return _sectionCard(
      title: title,
      child: OutlinedButton.icon(
        onPressed: onTap,
        icon: Icon(icon, size: 16),
        label: Text(buttonLabel),
      ),
    );
  }

  Widget _statusBadge(String status) {
    final lower = status.toLowerCase();
    final color = lower == 'paid'
        ? Colors.green
        : lower == 'failed'
            ? Colors.red
            : Colors.orange;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(lower.toUpperCase(),
          style: TextStyle(
              fontSize: 9, fontWeight: FontWeight.w700, color: color)),
    );
  }

  String _date(dynamic value) {
    if (value == null) return 'Pending';
    final parsed = DateTime.tryParse(value.toString());
    if (parsed == null) return value.toString();
    return DateFormat('dd MMM yyyy').format(parsed.toLocal());
  }

  String _shortDate(dynamic value) {
    final parsed = DateTime.tryParse(value?.toString() ?? '');
    if (parsed == null) return '-';
    return DateFormat('dd MMM').format(parsed.toLocal());
  }

  @override
  Widget build(BuildContext context) {
    final payouts = _payouts(context);
    final summary = _summary(payouts);
    final reviewCount = summary['reviewCount'] as int;

    return Scaffold(
      backgroundColor: const Color(0xFFF7F8FA),
      appBar: AppBar(
        title: Text('Payouts',
            style: GoogleFonts.inter(
                fontWeight: FontWeight.w600,
                fontSize: 22,
                color: AppTheme.charcoal)),
        backgroundColor: Colors.white,
        elevation: 0.5,
        actions: [
          IconButton(
            tooltip: 'Download statement',
            onPressed: _downloadStatement,
            icon: const Icon(Icons.download_outlined),
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          labelColor: AppTheme.primary,
          unselectedLabelColor: AppTheme.charcoalLight,
          indicatorColor: AppTheme.primary,
          isScrollable: true,
          tabAlignment: TabAlignment.start,
          tabs: const [
            Tab(text: 'Overview'),
            Tab(text: 'Payout History'),
            Tab(text: 'Statements'),
            Tab(text: 'Invoices'),
            Tab(text: 'Tax Documents'),
            Tab(text: 'Preferences'),
          ],
        ),
      ),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.primary))
          : Column(
              children: [
                Container(
                  width: double.infinity,
                  color: Colors.white,
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('TOTAL PAID OUT',
                                style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.bold,
                                    color: AppTheme.charcoalLight)),
                            const SizedBox(height: 4),
                            Text(_moneyFromPaise(summary['paid']),
                                style: GoogleFonts.inter(
                                    fontSize: 24,
                                    fontWeight: FontWeight.w600,
                                    color: AppTheme.primary)),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: Colors.green.shade50,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: Colors.green.shade200),
                        ),
                        child: Row(
                          children: [
                            Icon(Icons.verified,
                                color: Colors.green.shade700, size: 15),
                            const SizedBox(width: 5),
                            Text('VERIFIED HOST',
                                style: TextStyle(
                                    fontSize: 9,
                                    fontWeight: FontWeight.w700,
                                    color: Colors.green.shade800)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                if (reviewCount > 0)
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.amber.shade50,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: Colors.amber.shade200),
                    ),
                    child: Text(
                      '$reviewCount settlement(s) need financial review and are excluded from the totals until verified.',
                      style: GoogleFonts.inter(fontSize: 12),
                    ),
                  ),
                Expanded(
                  child: TabBarView(
                    controller: _tabController,
                    children: [
                      _overview(),
                      _history(),
                      _documentTab('Statements',
                          'Generate a CSV statement for all payout records.',
                          Icons.receipt_long_outlined),
                      _documentTab('Invoices',
                          'Payout invoices are generated from paid payout ledger entries.',
                          Icons.description_outlined),
                      _documentTab('Tax Documents',
                          'TDS and tax documents will appear here once issued by admin.',
                          Icons.shield_outlined),
                      _preferenceForm(),
                    ],
                  ),
                ),
              ],
            ),
    );
  }
}

class _InfoLine extends StatelessWidget {
  final String text;
  const _InfoLine(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 5),
            child: Icon(Icons.circle, size: 5, color: AppTheme.primary),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(text,
                style: GoogleFonts.inter(
                    fontSize: 12, color: AppTheme.charcoalLight)),
          ),
        ],
      ),
    );
  }
}

class _EmptyBox extends StatelessWidget {
  final String text;
  const _EmptyBox({required this.text});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 140,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        border: Border.all(color: AppTheme.border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(text,
          style: GoogleFonts.inter(
              color: AppTheme.charcoalMuted, fontWeight: FontWeight.w700)),
    );
  }
}
