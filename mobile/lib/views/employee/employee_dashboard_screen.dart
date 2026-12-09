import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:provider/provider.dart';
import '../../models/property_model.dart';
import '../../config.dart';
import '../../providers/auth_provider.dart';
import '../../providers/verification_provider.dart';
import '../../theme.dart';
import '../shared/app_shell.dart';
import '../../services/api_service.dart';
import '../auth/login_screen.dart';
import '../shared/app_logo.dart';
import 'verification_report_screen.dart';

class EmployeeDashboardScreen extends StatefulWidget {
  const EmployeeDashboardScreen({super.key});

  @override
  State<EmployeeDashboardScreen> createState() =>
      _EmployeeDashboardScreenState();
}

class _EmployeeDashboardScreenState extends State<EmployeeDashboardScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final _remarksController = TextEditingController();
  final _reasonController = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  // Report state
  String _selectedReportType = 'Properties Not Booked';
  bool _hasGeneratedReport = false;
  String _activeReviewSubTab = 'pending';

  final ApiService _apiService = ApiService();

  String _pricingUnitSuffixFor(Map<String, dynamic> property) {
    final category =
        (property['category'] ?? property['property_category'] ?? '')
            .toString()
            .toLowerCase()
            .trim();
    final unit = PropertyModel.unitFor('${property['pricing_cycle'] ?? ''}',
        residential: category != 'commercial' && category != 'event_venue');
    return ' / $unit';
  }

  String _customerDisplayPriceFor(Map<String, dynamic> property) {
    final amount = (property['price_per_night'] as num?)?.toDouble() ?? 0;
    return (amount * 1.10).toStringAsFixed(0);
  }

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 9, vsync: this);
    _loadAllData();
  }

  @override
  void dispose() {
    _tabController.dispose();
    _remarksController.dispose();
    _reasonController.dispose();
    super.dispose();
  }

  Future<void> _loadAllData() async {
    final prov = Provider.of<VerificationProvider>(context, listen: false);
    await Future.wait([
      prov.getRMStats(),
      prov.getRMOperations(),
      prov.getPendingReviews(),
      prov.getReviewHistory(),
      prov.getBrokers(),
    ]);
  }

  /// Opens a read-only detail sheet for a host / property / booking / broker,
  /// loaded from the same /employee/.../details endpoints the website uses.
  Future<void> _showRecordDetails(String title, String path) async {
    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (ctx) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.85,
        maxChildSize: 0.95,
        builder: (ctx, scroll) => FutureBuilder(
          future: ApiService().dio.get(path),
          builder: (ctx, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(
                  child: CircularProgressIndicator(color: AppTheme.primary));
            }
            if (snap.hasError || snap.data == null) {
              return const Center(child: Text('Could not load details.'));
            }
            final data = snap.data!.data;
            return ListView(
              controller: scroll,
              padding: const EdgeInsets.all(20),
              children: [
                Text(title,
                    style: const TextStyle(
                        fontSize: 20, fontWeight: FontWeight.w600)),
                const SizedBox(height: 12),
                ..._detailRows(data, 0),
              ],
            );
          },
        ),
      ),
    );
  }

  String _prettyKey(String k) => k
      .replaceAll('_', ' ')
      .split(' ')
      .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}')
      .join(' ');

  List<Widget> _detailRows(dynamic data, int depth) {
    final rows = <Widget>[];
    const hidden = {'_id', 'password', 'password_hash', 'images', 'documents'};
    if (data is Map) {
      for (final e in data.entries) {
        final key = e.key.toString();
        if (hidden.contains(key) || e.value == null) continue;
        final v = e.value;
        if (v is Map || v is List) {
          if (v is List && v.isEmpty) continue;
          if (v is Map && v.isEmpty) continue;
          rows.add(Padding(
            padding: EdgeInsets.only(top: 12, left: depth * 8.0),
            child: Text(_prettyKey(key),
                style: const TextStyle(
                    fontSize: 14, fontWeight: FontWeight.w600)),
          ));
          rows.addAll(_detailRows(v, depth + 1));
        } else {
          rows.add(Padding(
            padding: EdgeInsets.only(top: 6, left: depth * 8.0),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                    flex: 4,
                    child: Text(_prettyKey(key),
                        style: const TextStyle(
                            fontSize: 12, color: AppTheme.charcoalMuted))),
                Expanded(
                    flex: 6,
                    child: Text('$v',
                        style: const TextStyle(
                            fontSize: 13, fontWeight: FontWeight.w600))),
              ],
            ),
          ));
        }
      }
    } else if (data is List) {
      for (final item in data) {
        if (item is Map || item is List) {
          rows.add(const Divider(height: 18));
          rows.addAll(_detailRows(item, depth));
        } else {
          rows.add(Padding(
              padding: const EdgeInsets.only(top: 4), child: Text('$item')));
        }
      }
    }
    return rows;
  }

  String _getImageUrl(String? path) {
    return AppConfig.resolveImageUrl(path);
  }

  void _showActionDialog(String verificationId, bool approve) {
    _remarksController.clear();
    _reasonController.clear();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) {
        return Padding(
          padding: EdgeInsets.only(
            bottom: MediaQuery.of(context).viewInsets.bottom,
            top: 24,
            left: 24,
            right: 24,
          ),
          child: Form(
            key: _formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      approve ? 'Approve Verification' : 'Reject Verification',
                      style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.charcoal),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close),
                      onPressed: () => Navigator.pop(context),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  approve
                      ? 'This will approve the broker\'s report and send it to the administrator for final approval.'
                      : 'Provide a reason for rejecting the report. The host will be notified to revise details.',
                  style: const TextStyle(
                      fontSize: 12, color: AppTheme.charcoalLight),
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: approve ? _remarksController : _reasonController,
                  decoration: InputDecoration(
                    labelText:
                        approve ? 'Approval Remarks' : 'Reason for Rejection',
                    hintText: approve
                        ? 'Enter approval comments...'
                        : 'Provide feedback on what needs correction...',
                    filled: true,
                    fillColor: const Color(0xFFF9F9F9),
                    border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10),
                        borderSide: BorderSide.none),
                  ),
                  maxLines: 3,
                  validator: (v) => v == null || v.trim().isEmpty
                      ? 'Please enter some remarks/reasons'
                      : null,
                ),
                const SizedBox(height: 24),
                ElevatedButton(
                  onPressed: () async {
                    if (!_formKey.currentState!.validate()) return;
                    final prov = Provider.of<VerificationProvider>(context,
                        listen: false);
                    final success = approve
                        ? await prov.employeeApprove(
                            verificationId, _remarksController.text.trim())
                        : await prov.employeeReject(
                            verificationId, _reasonController.text.trim());

                    if (success && context.mounted) {
                      Navigator.pop(context);
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(approve
                              ? 'Verification approved and sent to Admin!'
                              : 'Verification rejected successfully.'),
                          backgroundColor: approve
                              ? Colors.green.shade700
                              : AppTheme.primary,
                        ),
                      );
                    }
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor:
                        approve ? const Color(0xFF4CAF50) : AppTheme.primary,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10)),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: Text(
                    approve ? 'Confirm Approval' : 'Confirm Rejection',
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
                const SizedBox(height: 20),
              ],
            ),
          ),
        );
      },
    );
  }

  void _showDetailsSheet(Map<String, dynamic> review) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => VerificationReportScreen(reviewData: review),
      ),
    );
  }

  // --- TAB VIEWS ---

  // Overview Tab View
  Widget _buildOverviewTab(VerificationProvider prov) {
    final stats = prov.rmStats;
    final totalBrokers = stats['brokers']?['total']?.toString() ?? '0';
    final pendingCount =
        stats['verifications']?['pending_review']?.toString() ?? '0';
    final underReview =
        stats['verifications']?['under_review']?.toString() ?? '0';
    final expiringSoon =
        stats['subscriptions']?['expiring_soon']?.toString() ?? '0';

    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Stat Cards Grid
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            childAspectRatio: 1.4,
            children: [
              _buildStatCard(
                  'Total Brokers',
                  totalBrokers,
                  Icons.people_outline,
                  const Color(0xFFF7F7F7),
                  const Color(0xFFC05C4F)),
              _buildStatCard(
                  'Pending Reviews',
                  pendingCount,
                  Icons.assignment_turned_in_outlined,
                  const Color(0xFFF2F6F5),
                  const Color(0xFF788574)),
              _buildStatCard('Under Review', underReview, Icons.error_outline,
                  const Color(0xFFF7F7F7), const Color(0xFFE28A3E)),
              _buildStatCard(
                  'Expiring Subs',
                  expiringSoon,
                  Icons.hourglass_empty_outlined,
                  const Color(0xFFF9FAF2),
                  const Color(0xFFB5BD4D)),
            ],
          ),

          const SizedBox(height: 20),

          // Alert banner card
          if (prov.pendingReviews.isNotEmpty)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: const Color(0xFFF7F7F7),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFF5E4D4)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.info_outline,
                      color: Color(0xFFC05C4F), size: 24),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${prov.pendingReviews.length} Verifications Pending Your Review',
                          style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 13,
                              color: AppTheme.charcoal),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Review broker-submitted verification reports',
                          style: TextStyle(
                              fontSize: 11, color: AppTheme.charcoalLight),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: () => _tabController.animateTo(1),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFC05C4F),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 8),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(8)),
                    ),
                    child: const Text('Review Now',
                        style: TextStyle(
                            fontSize: 11, fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            ),

          const SizedBox(height: 24),

          // Quick Actions
          const Text(
            'Quick Actions',
            style: TextStyle(
                fontWeight: FontWeight.bold,
                fontSize: 15,
                color: AppTheme.charcoal),
          ),
          const SizedBox(height: 12),

          _buildQuickActionRow('Review Verifications',
              Icons.rate_review_outlined, () => _tabController.animateTo(1)),
          const SizedBox(height: 8),
          _buildQuickActionRow('View Brokers', Icons.people_outline,
              () => _tabController.animateTo(2)),
          const SizedBox(height: 8),
          _buildQuickActionRow('Generate Reports', Icons.analytics_outlined,
              () => _tabController.animateTo(3)),
        ],
      ),
    );
  }

  Widget _buildStatCard(String title, String count, IconData icon,
      Color bgColor, Color iconColor) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.stone),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                count,
                style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w600,
                    color: AppTheme.charcoal),
              ),
              Icon(icon, color: iconColor, size: 24),
            ],
          ),
          Text(
            title,
            style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoalLight),
          ),
        ],
      ),
    );
  }

  Widget _buildQuickActionRow(String label, IconData icon, VoidCallback onTap) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppTheme.stone),
        ),
        child: Row(
          children: [
            Icon(icon, color: AppTheme.primary, size: 20),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                label,
                style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                    color: AppTheme.charcoal),
              ),
            ),
            const Icon(Icons.arrow_forward_ios,
                size: 12, color: AppTheme.charcoalMuted),
          ],
        ),
      ),
    );
  }

  // Pending / History Reviews Tab View
  Widget _buildPendingTab(VerificationProvider prov) {
    return Column(
      children: [
        // Custom Segmented Toggle Control
        Padding(
          padding:
              const EdgeInsets.only(top: 20, left: 20, right: 20, bottom: 10),
          child: Row(
            children: [
              Expanded(
                child: GestureDetector(
                  onTap: () => setState(() => _activeReviewSubTab = 'pending'),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    decoration: BoxDecoration(
                      color: _activeReviewSubTab == 'pending'
                          ? AppTheme.primary
                          : Colors.white,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                          color: _activeReviewSubTab == 'pending'
                              ? AppTheme.primary
                              : AppTheme.stone),
                      boxShadow: _activeReviewSubTab == 'pending'
                          ? [
                              BoxShadow(
                                  color: AppTheme.primary.withOpacity(0.15),
                                  blurRadius: 8,
                                  offset: const Offset(0, 4))
                            ]
                          : null,
                    ),
                    child: Center(
                      child: Text(
                        'Awaiting Action (${prov.pendingReviews.length})',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 12,
                          color: _activeReviewSubTab == 'pending'
                              ? Colors.white
                              : AppTheme.charcoalLight,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: GestureDetector(
                  onTap: () => setState(() => _activeReviewSubTab = 'history'),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    decoration: BoxDecoration(
                      color: _activeReviewSubTab == 'history'
                          ? AppTheme.primary
                          : Colors.white,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                          color: _activeReviewSubTab == 'history'
                              ? AppTheme.primary
                              : AppTheme.stone),
                      boxShadow: _activeReviewSubTab == 'history'
                          ? [
                              BoxShadow(
                                  color: AppTheme.primary.withOpacity(0.15),
                                  blurRadius: 8,
                                  offset: const Offset(0, 4))
                            ]
                          : null,
                    ),
                    child: Center(
                      child: Text(
                        'Review History (${prov.reviewHistory.length})',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 12,
                          color: _activeReviewSubTab == 'history'
                              ? Colors.white
                              : AppTheme.charcoalLight,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),

        // List View based on active selection
        Expanded(
          child: _activeReviewSubTab == 'pending'
              ? _buildPendingReviewsList(prov)
              : _buildReviewHistoryList(prov),
        ),
      ],
    );
  }

  Widget _buildPendingReviewsList(VerificationProvider prov) {
    if (prov.pendingReviews.isEmpty) {
      return const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.assignment_turned_in_outlined,
                size: 48, color: AppTheme.charcoalMuted),
            SizedBox(height: 12),
            Text('No pending property reviews.',
                style: TextStyle(
                    color: AppTheme.charcoalMuted,
                    fontWeight: FontWeight.bold)),
          ],
        ),
      );
    }

    return ListView.builder(
      itemCount: prov.pendingReviews.length,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
      itemBuilder: (context, index) {
        final review = prov.pendingReviews[index];
        final prop = review['property_details'] ?? {};
        final broker = review['broker_details'] ?? {};
        final checklist = review['checklist'] ?? {};
        final String verificationId = review['verification_id'];
        final String propTitle = prop['title'] ?? 'Luxury Stay';
        final String propLoc =
            '${prop['city'] ?? 'N/A'} | ${prop['bhk_type'] ?? 'N/A'}';
        final String brokerName = broker['full_name'] ?? 'N/A';
        final int photoCount =
            (review['geo_tagged_photos'] as List?)?.length ?? 0;

        return Card(
          margin: const EdgeInsets.only(bottom: 16),
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: AppTheme.stone),
          ),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Upper section: Image & details
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: Image.network(
                        _getImageUrl((prop['images'] as List?)?.firstOrNull),
                        width: 70,
                        height: 70,
                        fit: BoxFit.cover,
                        errorBuilder: (c, _, __) => Container(
                          width: 70,
                          height: 70,
                          color: AppTheme.stone,
                          child: const Icon(Icons.broken_image,
                              size: 20, color: AppTheme.charcoalMuted),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            propTitle,
                            style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                                color: AppTheme.charcoal),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 2),
                          Text(
                            propLoc,
                            style: const TextStyle(
                                fontSize: 11, color: AppTheme.charcoalLight),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Broker: $brokerName (${broker['lg_code'] ?? ''})',
                            style: const TextStyle(
                                fontSize: 10,
                                color: AppTheme.charcoalMuted,
                                fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: 12),
                const Divider(color: Color(0xFFF2F2F2)),
                const SizedBox(height: 8),

                // Checklist Items Indicators (Grid-like icons)
                Wrap(
                  spacing: 12,
                  runSpacing: 6,
                  children: checklist.entries.map<Widget>((entry) {
                    final keyName =
                        entry.key.replaceAll('_', ' ').toUpperCase();
                    final val = entry.value == true;
                    return Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          val ? Icons.check : Icons.close,
                          color: val ? Colors.green : Colors.red,
                          size: 11,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          keyName,
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.bold,
                            color: val
                                ? AppTheme.charcoalLight
                                : AppTheme.charcoalMuted,
                          ),
                        ),
                      ],
                    );
                  }).toList(),
                ),

                const SizedBox(height: 12),

                // Photo count & Actions Row
                Row(
                  children: [
                    const Icon(Icons.camera_alt_outlined,
                        size: 14, color: AppTheme.charcoalLight),
                    const SizedBox(width: 4),
                    Text(
                      '$photoCount geo-tagged photo${photoCount == 1 ? '' : 's'}',
                      style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.charcoalLight),
                    ),
                  ],
                ),

                const SizedBox(height: 16),

                // Button Bar
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () => _showDetailsSheet(review),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: Color(0xFFE0E0DF)),
                          foregroundColor: AppTheme.charcoal,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(8)),
                        ),
                        child: const Text('View Details',
                            style: TextStyle(
                                fontSize: 12, fontWeight: FontWeight.bold)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: () =>
                            _showActionDialog(verificationId, true),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFE8F5E9),
                          foregroundColor: Colors.green.shade800,
                          elevation: 0,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(8)),
                        ),
                        child: const Text('Approve',
                            style: TextStyle(
                                fontSize: 12, fontWeight: FontWeight.bold)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: () =>
                            _showActionDialog(verificationId, false),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFFFEBEE),
                          foregroundColor: Colors.red.shade800,
                          elevation: 0,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(8)),
                        ),
                        child: const Text('Reject',
                            style: TextStyle(
                                fontSize: 12, fontWeight: FontWeight.bold)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildReviewHistoryList(VerificationProvider prov) {
    if (prov.reviewHistory.isEmpty) {
      return const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.history_outlined,
                size: 48, color: AppTheme.charcoalMuted),
            SizedBox(height: 12),
            Text('No reviewed verifications found.',
                style: TextStyle(
                    color: AppTheme.charcoalMuted,
                    fontWeight: FontWeight.bold)),
          ],
        ),
      );
    }

    return ListView.builder(
      itemCount: prov.reviewHistory.length,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
      itemBuilder: (context, index) {
        final review = prov.reviewHistory[index];
        final prop = review['property_details'] ?? {};
        final broker = review['broker_details'] ?? {};
        final String propTitle = prop['title'] ?? 'Luxury Stay';
        final String propLoc =
            '${prop['city'] ?? 'N/A'} | ${prop['bhk_type'] ?? 'N/A'}';
        final String brokerName = broker['full_name'] ?? 'N/A';
        final String status = review['status'] ?? 'pending';
        final bool rmApproved = review['rm_approved'] == true;

        Color badgeBgColor;
        Color badgeTextColor;
        String badgeText;

        if (status == 'approved') {
          badgeBgColor = const Color(0xFFE8F5E9);
          badgeTextColor = Colors.green.shade800;
          badgeText = 'APPROVED BY ADMIN';
        } else if (status == 'rejected') {
          badgeBgColor = const Color(0xFFFFEBEE);
          badgeTextColor = Colors.red.shade800;
          badgeText = 'REJECTED';
        } else if (rmApproved) {
          badgeBgColor = const Color(0xFFE3F2FD);
          badgeTextColor = Colors.blue.shade800;
          badgeText = 'AWAITING ADMIN';
        } else {
          badgeBgColor = const Color(0xFFFFF3E0);
          badgeTextColor = Colors.orange.shade800;
          badgeText = 'PENDING RM';
        }

        return Card(
          margin: const EdgeInsets.only(bottom: 16),
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: AppTheme.stone),
          ),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Badge indicating status
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: badgeBgColor,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        badgeText,
                        style: TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.bold,
                          color: badgeTextColor,
                          letterSpacing: 0,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),

                // Upper section: Image & details
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: Image.network(
                        _getImageUrl((prop['images'] as List?)?.firstOrNull),
                        width: 70,
                        height: 70,
                        fit: BoxFit.cover,
                        errorBuilder: (c, _, __) => Container(
                          width: 70,
                          height: 70,
                          color: AppTheme.stone,
                          child: const Icon(Icons.broken_image,
                              size: 20, color: AppTheme.charcoalMuted),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            propTitle,
                            style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                                color: AppTheme.charcoal),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 2),
                          Text(
                            propLoc,
                            style: const TextStyle(
                                fontSize: 11, color: AppTheme.charcoalLight),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Broker: $brokerName (${broker['lg_code'] ?? ''})',
                            style: const TextStyle(
                                fontSize: 10,
                                color: AppTheme.charcoalMuted,
                                fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),

                if (review['rm_remarks'] != null &&
                    (review['rm_remarks'] as String).isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Text(
                    'RM Remarks: "${review['rm_remarks']}"',
                    style: const TextStyle(
                        fontSize: 11,
                        fontStyle: FontStyle.italic,
                        color: AppTheme.charcoalLight),
                  ),
                ],
                if (review['admin_remarks'] != null &&
                    (review['admin_remarks'] as String).isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Admin Remarks: "${review['admin_remarks']}"',
                    style: TextStyle(
                        fontSize: 11,
                        fontStyle: FontStyle.italic,
                        color: Colors.red.shade800,
                        fontWeight: FontWeight.bold),
                  ),
                ],

                const SizedBox(height: 16),

                // Button Bar
                OutlinedButton(
                  onPressed: () => _showDetailsSheet(review),
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: Color(0xFFE0E0DF)),
                    foregroundColor: AppTheme.charcoal,
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8)),
                  ),
                  child: const Text('View Details',
                      style:
                          TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  // My Brokers Tab View
  Widget _buildBrokersTab(VerificationProvider prov) {
    if (prov.brokers.isEmpty) {
      return const Center(
        child: Text('No brokers assigned.',
            style: TextStyle(color: AppTheme.charcoalMuted)),
      );
    }

    return ListView.builder(
      itemCount: prov.brokers.length,
      padding: const EdgeInsets.all(20),
      itemBuilder: (context, index) {
        final b = prov.brokers[index];
        final name = b['full_name'] ?? 'N/A';
        final phone = b['phone'] ?? 'N/A';
        final lgCode = b['lg_code'] ?? 'N/A';
        final stats = b['stats'] ?? {};
        final ownersCount = stats['owners']?.toString() ?? '0';
        final propertiesCount = stats['properties']?.toString() ?? '0';
        final pendingCount = stats['pending_verifications']?.toString() ?? '0';

        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: AppTheme.stone),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: () => _showRecordDetails(
                '${b['full_name'] ?? 'Broker'}',
                '/employee/brokers/${b['user_id']}/portfolio'),
            child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: AppTheme.stone,
                      radius: 20,
                      child: Text(
                        name.isNotEmpty ? name[0].toUpperCase() : 'B',
                        style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            color: AppTheme.primary),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            name,
                            style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                                color: AppTheme.charcoal),
                          ),
                          Text(
                            'LG Code: $lgCode  |  Phone: $phone',
                            style: const TextStyle(
                                fontSize: 10, color: AppTheme.charcoalMuted),
                          ),
                        ],
                      ),
                    )
                  ],
                ),

                const SizedBox(height: 16),

                // Stats row
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFAF9F5),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          children: [
                            Text(ownersCount,
                                style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 16,
                                    color: AppTheme.charcoal)),
                            const Text('Owners',
                                style: TextStyle(
                                    fontSize: 9,
                                    color: AppTheme.charcoalMuted)),
                          ],
                        ),
                      ),
                      Container(
                          height: 24, width: 1, color: Colors.grey.shade300),
                      Expanded(
                        child: Column(
                          children: [
                            Text(propertiesCount,
                                style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 16,
                                    color: AppTheme.charcoal)),
                            const Text('Properties',
                                style: TextStyle(
                                    fontSize: 9,
                                    color: AppTheme.charcoalMuted)),
                          ],
                        ),
                      ),
                      Container(
                          height: 24, width: 1, color: Colors.grey.shade300),
                      Expanded(
                        child: Column(
                          children: [
                            Text(pendingCount,
                                style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 16,
                                    color: AppTheme.primary)),
                            const Text('Pending',
                                style: TextStyle(
                                    fontSize: 9,
                                    color: AppTheme.charcoalMuted)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            ),
          ),
        );
      },
    );
  }

  // Reports Tab View
  Widget _buildReportsTab(VerificationProvider prov) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'Select Report',
            style: TextStyle(
                fontWeight: FontWeight.bold,
                fontSize: 13,
                color: AppTheme.charcoal),
          ),
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            value: _selectedReportType,
            style: const TextStyle(fontSize: 13, color: AppTheme.charcoal),
            decoration: InputDecoration(
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: const BorderSide(color: AppTheme.stone),
              ),
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            ),
            items: <String>[
              'Properties Not Booked',
              'Broker Performance',
              'Verification SLA'
            ].map<DropdownMenuItem<String>>((String value) {
              return DropdownMenuItem<String>(
                value: value,
                child: Text(value),
              );
            }).toList(),
            onChanged: (String? newValue) {
              if (newValue != null) {
                setState(() {
                  _selectedReportType = newValue;
                  _hasGeneratedReport = false;
                });
              }
            },
          ),
          const SizedBox(height: 16),
          ElevatedButton(
            onPressed: () async {
              if (_selectedReportType == 'Properties Not Booked') {
                await prov.getPropertiesNotBookedReport();
              }
              setState(() {
                _hasGeneratedReport = true;
              });
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFC05C4F),
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10)),
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            child: const Text('Generate Report',
                style: TextStyle(fontWeight: FontWeight.bold)),
          ),
          const SizedBox(height: 24),
          if (_hasGeneratedReport) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Report Results',
                  style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 14,
                      color: AppTheme.charcoal),
                ),
                if (_selectedReportType == 'Properties Not Booked' &&
                    prov.propertiesNotBooked.isNotEmpty)
                  TextButton.icon(
                    onPressed: () {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                            content: Text('CSV download initiated!')),
                      );
                    },
                    icon: const Icon(Icons.download_outlined,
                        size: 16, color: AppTheme.primary),
                    label: const Text('Export CSV',
                        style: TextStyle(
                            fontSize: 11,
                            color: AppTheme.primary,
                            fontWeight: FontWeight.bold)),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            if (_selectedReportType == 'Properties Not Booked')
              prov.propertiesNotBooked.isEmpty
                  ? Container(
                      padding: const EdgeInsets.all(30),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppTheme.stone),
                      ),
                      child: const Center(
                        child: Text(
                          'No properties found without bookings.',
                          style: TextStyle(
                              fontSize: 12, color: AppTheme.charcoalMuted),
                        ),
                      ),
                    )
                  : ListView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: prov.propertiesNotBooked.length,
                      itemBuilder: (c, idx) {
                        final prop = prov.propertiesNotBooked[idx];
                        return Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: AppTheme.stone),
                          ),
                          child: Row(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(8),
                                child: Image.network(
                                  _getImageUrl(
                                      (prop['images'] as List?)?.firstOrNull),
                                  width: 50,
                                  height: 50,
                                  fit: BoxFit.cover,
                                  errorBuilder: (c, _, __) => Container(
                                    width: 50,
                                    height: 50,
                                    color: AppTheme.stone,
                                    child: const Icon(Icons.broken_image,
                                        size: 16,
                                        color: AppTheme.charcoalMuted),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      prop['title'] ?? 'Property',
                                      style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 12,
                                          color: AppTheme.charcoal),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                    Text(
                                      '${prop['city'] ?? 'N/A'}  |  ${prop['bhk_type'] ?? 'N/A'}  |  ₹${_customerDisplayPriceFor(Map<String, dynamic>.from(prop))}${_pricingUnitSuffixFor(Map<String, dynamic>.from(prop))}',
                                      style: const TextStyle(
                                          fontSize: 9,
                                          color: AppTheme.charcoalLight),
                                    ),
                                    Text(
                                      'Broker: ${prop['broker_name'] ?? 'N/A'}',
                                      style: const TextStyle(
                                          fontSize: 8,
                                          color: AppTheme.charcoalMuted,
                                          fontWeight: FontWeight.bold),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            if (_selectedReportType != 'Properties Not Booked')
              Container(
                padding: const EdgeInsets.all(30),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.stone),
                ),
                child: const Center(
                  child: Text(
                    'No data available for this report type.',
                    style:
                        TextStyle(fontSize: 12, color: AppTheme.charcoalMuted),
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }

  void _showHostDocumentsSheet(
      BuildContext context, Map<String, dynamic> host, bool isEmployee) {
    final docs = host['kyc_documents'] as List? ?? [];
    final name = host['full_name'] ?? 'Host';
    final ownerName = host['agreement_owner_name'] ?? '';
    final ownerAddress = host['agreement_owner_address'] ?? '';
    final signature = host['agreement_signature'] ?? '';

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Container(
              height: MediaQuery.of(context).size.height * 0.85,
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'KYC Documents: $name',
                          style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: AppTheme.charcoal),
                        ),
                        IconButton(
                          icon: const Icon(Icons.close),
                          onPressed: () => Navigator.pop(context),
                        ),
                      ],
                    ),
                  ),
                  const Divider(),
                  Expanded(
                    child: ListView(
                      padding: const EdgeInsets.all(16.0),
                      children: [
                        if (docs.isEmpty)
                          const Center(
                            child: Padding(
                              padding: EdgeInsets.symmetric(vertical: 40.0),
                              child: Text('No documents uploaded yet.'),
                            ),
                          )
                        else
                          ...docs.map((doc) {
                            final type = doc['document_type'] ?? 'unknown';
                            final url = doc['document_url'] ?? '';
                            final val = doc['text_value'] ?? '';
                            final status = doc['status'] ?? 'pending';

                            return Card(
                              margin: const EdgeInsets.only(bottom: 12),
                              child: ListTile(
                                leading: const Icon(Icons.description,
                                    color: AppTheme.primary),
                                title: Text(
                                  type
                                      .toString()
                                      .replaceAll('_', ' ')
                                      .toUpperCase(),
                                  style: const TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 13),
                                ),
                                subtitle: val.toString().isNotEmpty
                                    ? Text('Value: $val',
                                        style: const TextStyle(fontSize: 12))
                                    : url.toString().isNotEmpty
                                        ? InkWell(
                                            onTap: () async {
                                              final docUrl =
                                                  AppConfig.resolveImageUrl(
                                                      url);
                                              final uri = Uri.parse(docUrl);
                                              if (await canLaunchUrl(uri)) {
                                                await launchUrl(uri,
                                                    mode: LaunchMode
                                                        .externalApplication);
                                              } else {
                                                ScaffoldMessenger.of(context)
                                                    .showSnackBar(
                                                  SnackBar(
                                                      content: Text(
                                                          'Could not open document link: $docUrl')),
                                                );
                                              }
                                            },
                                            child: Text(
                                              'View Uploaded File',
                                              style: TextStyle(
                                                  color: Colors.blue.shade700,
                                                  decoration:
                                                      TextDecoration.underline,
                                                  fontSize: 12),
                                            ),
                                          )
                                        : const Text('No attachment/value',
                                            style: TextStyle(fontSize: 12)),
                                trailing: Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 8, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: status == 'approved'
                                        ? Colors.green.withOpacity(0.1)
                                        : Colors.amber.withOpacity(0.1),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    status.toString().toUpperCase(),
                                    style: TextStyle(
                                      color: status == 'approved'
                                          ? Colors.green
                                          : Colors.amber.shade800,
                                      fontSize: 10,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ),
                            );
                          }),
                        const SizedBox(height: 16),
                        const Text(
                          'Host STR Service Agreement',
                          style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 15,
                              color: AppTheme.charcoal),
                        ),
                        const SizedBox(height: 8),
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(16.0),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                    'Agreement Owner Name: ${ownerName.isNotEmpty ? ownerName : "N/A"}'),
                                const SizedBox(height: 6),
                                Text(
                                    'Agreement Owner Address: ${ownerAddress.isNotEmpty ? ownerAddress : "N/A"}'),
                                const SizedBox(height: 6),
                                if (signature.startsWith('http') ||
                                    signature.contains('/api/uploads/')) ...[
                                  const Text('Signature Image:',
                                      style: TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 12)),
                                  const SizedBox(height: 4),
                                  Image.network(
                                    AppConfig.resolveImageUrl(signature),
                                    height: 80,
                                    fit: BoxFit.contain,
                                    errorBuilder: (context, error,
                                            stackTrace) =>
                                        const Text(
                                            '[Error loading signature image]',
                                            style: TextStyle(
                                                color: Colors.red,
                                                fontSize: 12)),
                                  ),
                                ] else ...[
                                  Text(
                                      'Signature Info: ${signature.isNotEmpty ? signature : "N/A"}'),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (host['kyc_status'] != 'approved') ...[
                    const Divider(),
                    Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: Colors.red),
                                padding:
                                    const EdgeInsets.symmetric(vertical: 14),
                              ),
                              onPressed: () async {
                                try {
                                  final res = await ApiService().dio.patch(
                                    '/hosts/${host['user_id']}/kyc',
                                    data: {
                                      'status': 'rejected',
                                      'remarks': 'Rejected via Mobile app'
                                    },
                                  );
                                  if (res.statusCode == 200) {
                                    Navigator.pop(context);
                                    _loadAllData();
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                          content: Text(
                                              'KYC rejected successfully.')),
                                    );
                                  }
                                } catch (e) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                        content:
                                            Text('Error rejecting KYC: $e')),
                                  );
                                }
                              },
                              child: const Text('REJECT KYC',
                                  style: TextStyle(
                                      color: Colors.red,
                                      fontWeight: FontWeight.bold)),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: ElevatedButton(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.green,
                                padding:
                                    const EdgeInsets.symmetric(vertical: 14),
                              ),
                              onPressed: () async {
                                try {
                                  final res = await ApiService().dio.patch(
                                    '/hosts/${host['user_id']}/kyc',
                                    data: {
                                      'status': 'approved',
                                      'remarks': 'Approved via Mobile app'
                                    },
                                  );
                                  if (res.statusCode == 200) {
                                    Navigator.pop(context);
                                    _loadAllData();
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                          content: Text(
                                              'KYC approved successfully.')),
                                    );
                                  }
                                } catch (e) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                        content:
                                            Text('Error approving KYC: $e')),
                                  );
                                }
                              },
                              child: const Text('APPROVE KYC',
                                  style: TextStyle(
                                      color: Colors.white,
                                      fontWeight: FontWeight.bold)),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            );
          },
        );
      },
    );
  }

  // Hosts Tab View
  Widget _buildHostsTab(VerificationProvider prov) {
    final hosts = prov.hosts;
    return Column(
      children: [
        const Padding(
          padding: EdgeInsets.all(16.0),
          child: Text(
            'Host Portfolio Management',
            style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
        ),
        Expanded(
          child: hosts.isEmpty
              ? const Center(child: Text('No hosts found.'))
              : ListView.builder(
                  itemCount: hosts.length,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemBuilder: (context, index) {
                    final host = hosts[index];
                    final isKycApproved = host['kyc_status'] == 'approved';
                    return Card(
                      margin: const EdgeInsets.only(bottom: 16),
                      child: InkWell(
                      onTap: () => _showRecordDetails(
                          "${host['full_name'] ?? 'Host'}",
                          "/employee/hosts/${host['user_id']}/details"),
                      child: Padding(
                        padding: const EdgeInsets.all(16.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  host['full_name'] ?? 'Host',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 16),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 8, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: isKycApproved
                                        ? Colors.green.withOpacity(0.1)
                                        : Colors.amber.withOpacity(0.1),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Text(
                                    'KYC: ${host['kyc_status']?.toString().toUpperCase()}',
                                    style: TextStyle(
                                      color: isKycApproved
                                          ? Colors.green
                                          : Colors.amber.shade800,
                                      fontSize: 10,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text('Email: ${host['email'] ?? 'N/A'}',
                                style: const TextStyle(fontSize: 12)),
                            Text('Phone: ${host['phone'] ?? 'N/A'}',
                                style: const TextStyle(fontSize: 12)),
                            const Divider(height: 24),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                TextButton.icon(
                                  icon: const Icon(Icons.description_outlined,
                                      size: 16),
                                  label: const Text('DOCUMENTS',
                                      style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.bold)),
                                  onPressed: () => _showHostDocumentsSheet(
                                      context, host, true),
                                ),
                                Text(
                                  'Assets: ${host['total_properties'] ?? 0}',
                                  style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.bold),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  // Properties Tab View
  Widget _buildPropertiesTab(VerificationProvider prov) {
    final properties = prov.properties;
    return Column(
      children: [
        const Padding(
          padding: EdgeInsets.all(16.0),
          child: Text(
            'Property Inventory Oversight',
            style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
        ),
        Expanded(
          child: properties.isEmpty
              ? const Center(child: Text('No properties found.'))
              : ListView.builder(
                  itemCount: properties.length,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemBuilder: (context, index) {
                    final prop = properties[index];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: ListTile(
                        onTap: () => _showRecordDetails(
                            '${prop['title'] ?? 'Property'}',
                            '/employee/properties/${prop['property_id']}/details'),
                        leading: Image.network(
                          AppConfig.resolveImageUrl(
                              (prop['images'] as List?)?.firstOrNull),
                          width: 50,
                          height: 50,
                          fit: BoxFit.cover,
                          errorBuilder: (c, e, s) => Container(
                              width: 50, height: 50, color: Colors.grey[200]),
                        ),
                        title: Text(prop['title'] ?? 'Property'),
                        subtitle: Text(
                            '${prop['city'] ?? 'N/A'} | ₹${_customerDisplayPriceFor(Map<String, dynamic>.from(prop))}${_pricingUnitSuffixFor(Map<String, dynamic>.from(prop))}'),
                        trailing: Text(
                            prop['status']?.toString().toUpperCase() ??
                                'DRAFT'),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  // Bookings Tab View
  Widget _buildBookingsTab(VerificationProvider prov) {
    final bookings = prov.bookings;
    return Column(
      children: [
        const Padding(
          padding: EdgeInsets.all(16.0),
          child: Text(
            'Booking Management Control',
            style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
        ),
        Expanded(
          child: bookings.isEmpty
              ? const Center(child: Text('No bookings found.'))
              : ListView.builder(
                  itemCount: bookings.length,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemBuilder: (context, index) {
                    final booking = bookings[index];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: ListTile(
                        onTap: () => _showRecordDetails(
                            'Booking ${booking['booking_id'] ?? ''}',
                            '/employee/bookings/${booking['booking_id']}/details'),
                        title: Text(
                            'Booking ID: ${booking['booking_id'] ?? 'N/A'}'),
                        subtitle: Text(
                            'Guest ID: ${booking['guest_id'] ?? 'N/A'}\nDates: ${booking['check_in_date'] ?? 'N/A'} to ${booking['check_out_date'] ?? 'N/A'}'),
                        trailing: Text(booking['booking_status']
                                ?.toString()
                                .toUpperCase() ??
                            'PENDING'),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  // Tasks Tab View
  Widget _buildTasksTab(VerificationProvider prov) {
    final tasks = prov.tasks;
    return Column(
      children: [
        const Padding(
          padding: EdgeInsets.all(16.0),
          child: Text(
            'Tasks & Escalations SLA Watch',
            style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
        ),
        Expanded(
          child: tasks.isEmpty
              ? const Center(child: Text('No tasks found.'))
              : ListView.builder(
                  itemCount: tasks.length,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemBuilder: (context, index) {
                    final task = tasks[index];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: ListTile(
                        title: Text(task['title'] ?? 'Task'),
                        subtitle: Text(
                            'SLA Status: ${task['sla_status'] ?? 'N/A'} | Age: ${task['age_hours'] ?? 0}h'),
                        trailing: Text(
                            task['status']?.toString().toUpperCase() ??
                                'PENDING'),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  // Audit Tab View
  Widget _buildAuditTab(VerificationProvider prov) {
    final auditLogs = prov.auditActivity;
    return Column(
      children: [
        const Padding(
          padding: EdgeInsets.all(16.0),
          child: Text(
            'Audit Log & System Activity',
            style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
        ),
        Expanded(
          child: auditLogs.isEmpty
              ? const Center(child: Text('No audit logs found.'))
              : ListView.builder(
                  itemCount: auditLogs.length,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemBuilder: (context, index) {
                    final log = auditLogs[index];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      child: ListTile(
                        title: Text(log['action']
                                ?.toString()
                                .replaceAll('_', ' ')
                                .toUpperCase() ??
                            'ACTION'),
                        subtitle: Text(
                            'Module: ${log['module'] ?? 'N/A'}\nTime: ${log['created_at'] ?? 'N/A'}'),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final prov = Provider.of<VerificationProvider>(context);
    final authProvider = Provider.of<AuthProvider>(context);
    final user = authProvider.currentUser;

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(85),
          child: Column(
            children: [
              // Styled Brand Bar
              Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        InkWell(
                          onTap: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => const AppShell(initialIndex: 0),
                              ),
                            );
                          },
                          borderRadius: BorderRadius.circular(12),
                          child: const AppLogo(
                            height: 24,
                            tintColor: Colors.black,
                            framed: false,
                          ),
                        ),
                        Text(
                          'EMPLOYEE (RM) PORTAL',
                          style: TextStyle(
                            fontSize: 8,
                            fontWeight: FontWeight.bold,
                            color: Colors.grey.shade500,
                            letterSpacing: 0,
                          ),
                        ),
                      ],
                    ),
                    Row(
                      children: [
                        Text(
                          'RM: ${user?.fullName.split(' ').first ?? 'User'}',
                          style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: Colors.grey.shade600),
                        ),
                        const SizedBox(width: 12),
                        IconButton(
                          icon: const Icon(Icons.logout,
                              size: 16, color: AppTheme.charcoalMuted),
                          onPressed: () {
                            authProvider.logout();
                            Navigator.pushAndRemoveUntil(
                              context,
                              MaterialPageRoute(
                                  builder: (_) => const LoginScreen()),
                              (route) => false,
                            );
                          },
                        ),
                      ],
                    ),
                  ],
                ),
              ),

              // Custom styled tab header
              TabBar(
                controller: _tabController,
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                indicatorColor: AppTheme.primary,
                labelColor: AppTheme.primary,
                unselectedLabelColor: AppTheme.charcoalLight,
                labelStyle:
                    const TextStyle(fontSize: 10, fontWeight: FontWeight.bold),
                tabs: const [
                  Tab(
                      icon: Icon(Icons.dashboard_outlined, size: 18),
                      text: 'Overview'),
                  Tab(
                      icon: Icon(Icons.rate_review_outlined, size: 18),
                      text: 'Reviews'),
                  Tab(
                      icon: Icon(Icons.people_outline, size: 18),
                      text: 'Brokers'),
                  Tab(
                      icon: Icon(Icons.analytics_outlined, size: 18),
                      text: 'Reports'),
                  Tab(
                      icon: Icon(Icons.business_center_outlined, size: 18),
                      text: 'Hosts'),
                  Tab(
                      icon: Icon(Icons.apartment_outlined, size: 18),
                      text: 'Properties'),
                  Tab(
                      icon: Icon(Icons.receipt_long_outlined, size: 18),
                      text: 'Bookings'),
                  Tab(
                      icon: Icon(Icons.schedule_outlined, size: 18),
                      text: 'Tasks'),
                  Tab(
                      icon: Icon(Icons.shield_outlined, size: 18),
                      text: 'Audit'),
                ],
              ),
            ],
          ),
        ),
      ),
      body: prov.isLoading
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.primary))
          : TabBarView(
              controller: _tabController,
              children: [
                _buildOverviewTab(prov),
                _buildPendingTab(prov),
                _buildBrokersTab(prov),
                _buildReportsTab(prov),
                _buildHostsTab(prov),
                _buildPropertiesTab(prov),
                _buildBookingsTab(prov),
                _buildTasksTab(prov),
                _buildAuditTab(prov),
              ],
            ),
    );
  }
}
