import '../../utils/booking_invoice.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:intl/intl.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import '../../models/booking_model.dart';
import '../../providers/booking_provider.dart';
import '../../providers/ai_call_provider.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_service.dart';
import '../../theme.dart';
import '../../utils/currency_formatter.dart';
import '../shared/cancellation_dialogs.dart';
import '../shared/property_image.dart';
import 'ai_call_log_dialog.dart';
import 'write_review_sheet.dart';

class GuestBookingsScreen extends StatefulWidget {
  const GuestBookingsScreen({super.key});

  @override
  State<GuestBookingsScreen> createState() => _GuestBookingsScreenState();
}

class _GuestBookingsScreenState extends State<GuestBookingsScreen> {
  String _activeTab = 'upcoming';
  late final Razorpay _razorpay;
  BookingModel? _remainingPaymentBooking;
  String? _remainingPaymentOrderId;
  bool _openingRemainingPayment = false;

  @override
  void initState() {
    super.initState();
    _razorpay = Razorpay();
    _razorpay.on(
      Razorpay.EVENT_PAYMENT_SUCCESS,
      _handleRemainingPaymentSuccess,
    );
    _razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, _handleRemainingPaymentError);
    _razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, _handleExternalWallet);
    _loadReviewed();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      Provider.of<BookingProvider>(context, listen: false).getGuestBookings();
      Provider.of<AICallProvider>(context, listen: false).getMyCalls();
    });
  }

  @override
  void dispose() {
    _razorpay.clear();
    super.dispose();
  }

  bool _hasPendingBalance(BookingModel booking) {
    return (booking.paymentType ?? '').toLowerCase() == 'advance' &&
        (booking.paymentStatus ?? '').toLowerCase() == 'partially_paid' &&
        booking.remainingAmount > 0;
  }

  double _displayPaidAmount(BookingModel booking) {
    if (booking.paidAmount > 0) return booking.paidAmount;
    if ((booking.paymentStatus ?? '').toLowerCase() == 'partially_paid') {
      return booking.advanceAmount ?? 0;
    }
    return booking.totalAmount;
  }

  double _displayRemainingAmount(BookingModel booking) {
    if (booking.remainingAmount > 0) return booking.remainingAmount;
    final remaining = booking.totalAmount - _displayPaidAmount(booking);
    return remaining > 0 ? remaining : 0;
  }

  double _displayPaymentPercent(BookingModel booking) {
    if (booking.paymentPercent > 0) return booking.paymentPercent;
    if (booking.totalAmount <= 0) return 0;
    return (_displayPaidAmount(booking) / booking.totalAmount) * 100;
  }

  Future<void> _payRemaining(BookingModel booking) async {
    if (_openingRemainingPayment) return;
    setState(() => _openingRemainingPayment = true);
    final provider = Provider.of<BookingProvider>(context, listen: false);
    final order = await provider.createRemainingPaymentOrder(booking.bookingId);
    if (!mounted) return;
    setState(() => _openingRemainingPayment = false);
    if (order == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            provider.lastError ?? 'Unable to start remaining payment.',
          ),
          backgroundColor: Colors.red.shade700,
        ),
      );
      return;
    }
    final amount = (order['amount'] as num?)?.toInt() ?? 0;
    if (amount <= 0) {
      await provider.getGuestBookings();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Remaining payment is already complete.')),
      );
      return;
    }
    final orderId = order['razorpay_order_id']?.toString() ?? '';
    final keyId = order['razorpay_key_id']?.toString() ?? '';
    if (orderId.isEmpty || keyId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Payment gateway is temporarily unavailable.'),
        ),
      );
      return;
    }

    _remainingPaymentBooking = booking;
    _remainingPaymentOrderId = orderId;
    final auth = Provider.of<AuthProvider>(context, listen: false);
    try {
      _razorpay.open({
        'key': keyId,
        'amount': amount,
        'currency': order['currency']?.toString() ?? booking.currency ?? 'INR',
        'name': 'X-Space360',
        'description':
            '${booking.propertyTitle ?? 'Booking'} - Remaining payment',
        'order_id': orderId,
        'prefill': {
          'name': auth.currentUser?.fullName ?? '',
          'email': auth.currentUser?.email ?? booking.guestEmail ?? '',
          'contact': auth.currentUser?.phone ?? booking.guestPhone ?? '',
        },
        'theme': {'color': '#C05C4F'},
      });
    } catch (_) {
      _remainingPaymentBooking = null;
      _remainingPaymentOrderId = null;
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Unable to open secure payment. Please try again.'),
        ),
      );
    }
  }

  Future<void> _handleRemainingPaymentSuccess(
    PaymentSuccessResponse response,
  ) async {
    final booking = _remainingPaymentBooking;
    final orderId = response.orderId ?? _remainingPaymentOrderId;
    if (booking == null || orderId == null || orderId.isEmpty) return;
    final provider = Provider.of<BookingProvider>(context, listen: false);
    final ok = await provider.confirmPayment({
      'booking_id': booking.bookingId,
      'razorpay_payment_id': response.paymentId,
      'razorpay_order_id': orderId,
      'razorpay_signature': response.signature,
    });
    _remainingPaymentBooking = null;
    _remainingPaymentOrderId = null;
    await provider.getGuestBookings();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Remaining payment completed successfully.'
              : provider.lastError ?? 'Payment verification is pending.',
        ),
        backgroundColor: ok ? Colors.green.shade700 : AppTheme.primary,
      ),
    );
  }

  void _handleRemainingPaymentError(PaymentFailureResponse response) {
    _remainingPaymentBooking = null;
    _remainingPaymentOrderId = null;
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          response.message?.isNotEmpty == true
              ? response.message!
              : 'Remaining payment was not completed.',
        ),
        backgroundColor: Colors.red.shade700,
      ),
    );
  }

  void _handleExternalWallet(ExternalWalletResponse response) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'External wallet selected: ${response.walletName ?? 'wallet'}',
        ),
      ),
    );
  }

  Widget _buildTabButton(
    String label,
    int count,
    bool isActive,
    VoidCallback onTap,
  ) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(
              color: isActive ? AppTheme.primary : Colors.transparent,
              width: 3,
            ),
          ),
        ),
        child: Row(
          children: [
            Text(
              label,
              style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: isActive ? AppTheme.primary : AppTheme.charcoalLight,
                letterSpacing: 0,
              ),
            ),
            const SizedBox(width: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                color: isActive
                    ? AppTheme.primary.withValues(alpha: 0.1)
                    : AppTheme.border,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '$count',
                style: GoogleFonts.inter(
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                  color: isActive ? AppTheme.primary : AppTheme.charcoalLight,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Set<String> _reviewedIds = {};

  Future<void> _loadReviewed() async {
    try {
      final response = await ApiService().dio.get('/guest/my-reviews');
      final rows = response.data['reviews'] as List? ?? const [];
      if (!mounted) return;
      setState(() => _reviewedIds =
          rows.map((r) => '${(r as Map)['booking_id']}').toSet());
    } catch (_) {
      // Non-blocking: the button simply stays visible.
    }
  }

  Future<void> _cancel(BookingModel booking) async {
    final reason = await askGuestCancellation(context, booking.bookingId);
    if (reason == null || !mounted) return;
    final provider = context.read<BookingProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await provider.cancelBooking(booking.bookingId, reason);
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Cancellation requested. X-Space360 will confirm within 24-48 working hours.'
              : provider.lastError ?? 'Failed to request cancellation',
        ),
      ),
    );
  }

  Future<void> _reviewRefund(BookingModel booking) async {
    final reason = await askReason(
      context,
      title: 'Refund review',
      message:
          'Explain why you want this refund decision reviewed (within 7 days of cancellation).',
    );
    if (reason == null || !mounted) return;
    final provider = context.read<BookingProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await provider.requestRefundReview(booking.bookingId, reason);
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Refund review requested.'
              : provider.lastError ?? 'Could not request refund review',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bookingProvider = Provider.of<BookingProvider>(context);
    final aiCallProvider = Provider.of<AICallProvider>(context);

    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);

    final cancelled = bookingProvider.guestBookings
        .where((bk) => bk.statusUi.isCancelledGroup)
        .toList();

    final past = bookingProvider.guestBookings.where((bk) {
      if (bk.statusUi.isCancelledGroup) return false;
      if (bk.statusUi.isCompletedGroup) return true;
      try {
        final checkOut = DateTime.parse(bk.checkOutDate);
        return checkOut.isBefore(today);
      } catch (_) {
        return false;
      }
    }).toList();

    final upcoming = bookingProvider.guestBookings.where((bk) {
      if (bk.statusUi.isCancelledGroup || bk.statusUi.isCompletedGroup) {
        return false;
      }
      try {
        final checkOut = DateTime.parse(bk.checkOutDate);
        return !checkOut.isBefore(today);
      } catch (_) {
        return true;
      }
    }).toList();

    final listToDisplay = _activeTab == 'upcoming'
        ? upcoming
        : _activeTab == 'past'
        ? past
        : cancelled;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        title: Text(
          'My Bookings',
          style: GoogleFonts.playfairDisplay(
            fontWeight: FontWeight.w600,
            fontSize: 24,
            color: AppTheme.primary,
          ),
        ),
        backgroundColor: Colors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(48),
          child: Container(
            decoration: const BoxDecoration(
              border: Border(
                bottom: BorderSide(color: AppTheme.border, width: 1),
              ),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _buildTabButton(
                  'UPCOMING',
                  upcoming.length,
                  _activeTab == 'upcoming',
                  () {
                    setState(() => _activeTab = 'upcoming');
                  },
                ),
                _buildTabButton('PAST', past.length, _activeTab == 'past', () {
                  setState(() => _activeTab = 'past');
                }),
                _buildTabButton(
                  'CANCELLED',
                  cancelled.length,
                  _activeTab == 'cancelled',
                  () {
                    setState(() => _activeTab = 'cancelled');
                  },
                ),
              ],
            ),
          ),
        ),
      ),
      body: bookingProvider.isLoading || aiCallProvider.isLoading
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.primary),
            )
          : listToDisplay.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(
                    Icons.bookmark_outline,
                    size: 48,
                    color: AppTheme.charcoalMuted,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'You have no bookings yet.',
                    style: GoogleFonts.inter(
                      fontSize: 14,
                      color: AppTheme.charcoalMuted,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            )
          : ListView.builder(
              itemCount: listToDisplay.length,
              padding: const EdgeInsets.all(16.0),
              itemBuilder: (context, index) {
                final bk = listToDisplay[index];
                final statusUi = bk.statusUi;

                // Match AI Calls
                final matchingCall = aiCallProvider.myCalls.firstWhere(
                  (c) => c['booking_id'] == bk.bookingId,
                  orElse: () => null,
                );

                return Card(
                  margin: const EdgeInsets.only(bottom: 16.0),
                  elevation: 0,
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                    side: const BorderSide(color: AppTheme.border, width: 1),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // TOP SECTION: Image & Main Details
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            // Property Image
                            PropertyImage(
                              imageUrl:
                                  (bk.propertyImages != null &&
                                      bk.propertyImages!.isNotEmpty)
                                  ? bk.propertyImages![0]
                                  : null,
                              width: 100,
                              height: 100,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            const SizedBox(width: 16),

                            // Text Details
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  // Location Tag & Status Badge
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(
                                        child: Text(
                                          (bk.propertyCity != null &&
                                                  bk.propertyState != null)
                                              ? '${bk.propertyCity!.toUpperCase()}, ${bk.propertyState!.toUpperCase()}'
                                              : (bk.propertyCategory ?? 'STAY')
                                                    .toUpperCase(),
                                          style: TextStyle(
                                            fontSize: 9,
                                            fontWeight: FontWeight.w600,
                                            color: Colors.orange.shade800,
                                            letterSpacing: 0,
                                          ),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 4,
                                        ),
                                        decoration: BoxDecoration(
                                          color: statusUi.color.withValues(
                                            alpha: 0.10,
                                          ),
                                          borderRadius: BorderRadius.circular(
                                            12,
                                          ),
                                          border: Border.all(
                                            color: statusUi.color.withValues(
                                              alpha: 0.35,
                                            ),
                                            width: 0.5,
                                          ),
                                        ),
                                        child: Text(
                                          statusUi.label,
                                          style: TextStyle(
                                            color: statusUi.color,
                                            fontWeight: FontWeight.bold,
                                            fontSize: 8,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 6),

                                  // Property Title
                                  Text(
                                    bk.propertyTitle ?? 'Property Rental',
                                    style: GoogleFonts.inter(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w600,
                                      color: AppTheme.charcoal,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  const SizedBox(height: 8),
                                  _bookingModeChip(bk),
                                  const SizedBox(height: 8),

                                  // Dates & Guest Count
                                  Row(
                                    children: [
                                      const Icon(
                                        Icons.calendar_today_outlined,
                                        size: 12,
                                        color: AppTheme.charcoalLight,
                                      ),
                                      const SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          '${bk.checkInDate} - ${bk.checkOutDate}${bk.hoursLabel.isEmpty ? '' : ', ${bk.hoursLabel}'}  |  ${bk.numberOfGuests} Guest${bk.numberOfGuests > 1 ? 's' : ''}',
                                          style: GoogleFonts.inter(
                                            fontSize: 11,
                                            color: AppTheme.charcoalLight,
                                            fontWeight: FontWeight.w500,
                                          ),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),

                                  // Booking ID
                                  Text(
                                    'BOOKING ID: ${bk.bookingId}',
                                    style: GoogleFonts.inter(
                                      fontSize: 9,
                                      color: AppTheme.charcoalMuted,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  const SizedBox(height: 6),

                                  // Booked On Badge
                                  if (bk.createdAt.isNotEmpty) ...[
                                    Builder(
                                      builder: (context) {
                                        String formattedBookedOn = '';
                                        try {
                                          final parsedDate = DateTime.parse(
                                            bk.createdAt,
                                          ).toLocal();
                                          formattedBookedOn = DateFormat(
                                            'dd MMM yyyy, hh:mm a',
                                          ).format(parsedDate);
                                        } catch (_) {
                                          formattedBookedOn = bk.createdAt;
                                        }
                                        return Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 6,
                                            vertical: 3,
                                          ),
                                          decoration: BoxDecoration(
                                            color: Colors.red.shade50
                                                .withValues(alpha: 0.5),
                                            borderRadius: BorderRadius.circular(
                                              4,
                                            ),
                                          ),
                                          child: Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Icon(
                                                Icons.access_time,
                                                size: 10,
                                                color: Colors.red.shade700,
                                              ),
                                              const SizedBox(width: 4),
                                              Text(
                                                'BOOKED ON: $formattedBookedOn',
                                                style: TextStyle(
                                                  fontSize: 8,
                                                  color: Colors.red.shade700,
                                                  fontWeight: FontWeight.w600,
                                                ),
                                              ),
                                            ],
                                          ),
                                        );
                                      },
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ],
                        ),

                        // AI Voice Call Log Button
                        if (matchingCall != null) ...[
                          const SizedBox(height: 12),
                          SizedBox(
                            width: double.infinity,
                            child: OutlinedButton.icon(
                              onPressed: () {
                                showDialog(
                                  context: context,
                                  builder: (context) => AICallLogDialog(
                                    call: Map<String, dynamic>.from(
                                      matchingCall,
                                    ),
                                  ),
                                );
                              },
                              icon: const Icon(
                                Icons.phone_in_talk,
                                size: 14,
                                color: Colors.green,
                              ),
                              label: const Text(
                                'AI VOICE CALL LOG 📞',
                                style: TextStyle(
                                  color: Colors.green,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 11,
                                ),
                              ),
                              style: OutlinedButton.styleFrom(
                                side: BorderSide(color: Colors.green.shade200),
                                backgroundColor: Colors.green.shade50
                                    .withValues(alpha: 0.3),
                                padding: const EdgeInsets.symmetric(
                                  vertical: 10,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                              ),
                            ),
                          ),
                        ],

                        if (_hasPendingBalance(bk)) ...[
                          const SizedBox(height: 12),
                          _AdvancePaymentPanel(
                            paidAmount: _displayPaidAmount(bk),
                            remainingAmount: _displayRemainingAmount(bk),
                            totalAmount: bk.totalAmount,
                            paymentPercent: _displayPaymentPercent(bk),
                            onPayRemaining: () => _payRemaining(bk),
                            isLoading: _openingRemainingPayment,
                          ),
                        ],

                        const SizedBox(height: 12),
                        const Divider(color: AppTheme.border, height: 1),
                        const SizedBox(height: 12),

                        // BOTTOM SECTION: Price & Action Buttons
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            // Price Details
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'TOTAL PAID',
                                  style: GoogleFonts.inter(
                                    fontSize: 9,
                                    color: AppTheme.charcoalMuted,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  CurrencyFormatter.whole(
                                    _displayPaidAmount(bk),
                                  ),
                                  style: GoogleFonts.inter(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w600,
                                    color: AppTheme.charcoal,
                                  ),
                                ),
                              ],
                            ),

                            // Buttons Row
                            Row(
                              children: [
                                // Invoice (same condition as the website)
                if ((bk.paymentStatus ?? '').toLowerCase() == 'paid' ||
                    bk.bookingStatus.toLowerCase() == 'confirmed' ||
                    bk.lifecycleStatus == 'completed')
                  TextButton.icon(
                    onPressed: () async {
                      try {
                        await BookingInvoice.share(bk.raw);
                      } catch (_) {
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                              content: Text('Could not create the invoice. Please try again.')),
                        );
                      }
                    },
                    icon: const Icon(Icons.description_outlined, size: 16),
                    label: Text(
                      'INVOICE',
                      style: GoogleFonts.inter(
                          fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                    style: TextButton.styleFrom(
                        foregroundColor: AppTheme.primary),
                  ),

                // View Details Button
                                TextButton(
                                  onPressed: () {
                                    showDialog(
                                      context: context,
                                      builder: (context) =>
                                          _BookingDetailsDialog(booking: bk),
                                    );
                                  },
                                  child: Text(
                                    'VIEW DETAILS',
                                    style: GoogleFonts.inter(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: AppTheme.charcoalLight,
                                    ),
                                  ),
                                ),

                                if (!_reviewedIds.contains(bk.bookingId) &&
                                    !bk.statusUi.isCancelledGroup &&
                                    (DateTime.tryParse(
                                          bk.checkOutDate,
                                        )?.isBefore(DateTime.now()) ??
                                        false))
                                  TextButton(
                                    onPressed: () async {
                                      await showWriteReviewSheet(
                                          context,
                                          bk.bookingId,
                                          bk.propertyTitle ?? 'Your stay');
                                      await _loadReviewed();
                                    },
                                    child: Text(
                                      'RATE STAY',
                                      style: GoogleFonts.inter(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: AppTheme.primary,
                                      ),
                                    ),
                                  ),

                                // Cancel Button
                                if (!bk.statusUi.isCancelledGroup &&
                                    bk.cancellationStatus != 'requested') ...[
                                  const SizedBox(width: 8),
                                  TextButton(
                                    onPressed: () => _cancel(bk),
                                    child: Text(
                                      'CANCEL',
                                      style: GoogleFonts.inter(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: Colors.red.shade700,
                                      ),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            if (bk.cancellationStatus == 'requested')
                              const Text(
                                'Cancellation requested. Awaiting confirmation.',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Colors.orange,
                                ),
                              ),
                            if (!bk.statusUi.isCancelledGroup &&
                                (bk.cancellationStatus == 'rejected' ||
                                    bk.refundStatus == 'rejected'))
                              const Text(
                                'Cancellation request rejected. Booking remains active.',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Colors.red,
                                ),
                              ),
                            if (bk.hasRefund &&
                                bk.cancellationStatus != 'requested')
                              TextButton(
                                onPressed: () => _reviewRefund(bk),
                                child: const Text('Request refund review'),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }

  Widget _bookingModeChip(bk) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppTheme.primary.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppTheme.primary.withValues(alpha: 0.25)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.flash_on_rounded, size: 12, color: AppTheme.primary),
          const SizedBox(width: 4),
          Text(
            'Instant Book',
            style: GoogleFonts.inter(
              fontSize: 10,
              fontWeight: FontWeight.w600,
              color: AppTheme.primary,
            ),
          ),
        ],
      ),
    );
  }
}

class _BookingDetailsDialog extends StatelessWidget {
  final BookingModel booking;

  const _BookingDetailsDialog({required this.booking});

  @override
  Widget build(BuildContext context) {
    final statusUi = booking.statusUi;
    final coupon = booking.couponCode?.trim();
    final hasDiscount = booking.discountAmount > 0;
    final screen = MediaQuery.sizeOf(context);
    final paidAmount = booking.paidAmount > 0
        ? booking.paidAmount
        : ((booking.paymentStatus ?? '').toLowerCase() == 'partially_paid'
              ? booking.advanceAmount ?? 0
              : booking.totalAmount);
    final remainingAmount = booking.remainingAmount > 0
        ? booking.remainingAmount
        : (booking.totalAmount - paidAmount).clamp(0, booking.totalAmount);
    final paymentPercent = booking.totalAmount > 0
        ? ((paidAmount / booking.totalAmount) * 100)
        : 0;

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 24),
      backgroundColor: Colors.transparent,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 420,
          maxHeight: screen.height * 0.82,
        ),
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(28),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.18),
                blurRadius: 32,
                offset: const Offset(0, 18),
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(18, 18, 12, 16),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Color(0xFFFAFAFA), Color(0xFFF1F1F1)],
                  ),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    CircleAvatar(
                      radius: 24,
                      backgroundColor: AppTheme.primary.withValues(alpha: 0.14),
                      child: const Icon(
                        Icons.receipt_long_rounded,
                        color: AppTheme.primary,
                        size: 25,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            booking.propertyTitle ?? 'Booking Details',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.playfairDisplay(
                              fontSize: 19,
                              height: 1.15,
                              fontWeight: FontWeight.w600,
                              color: AppTheme.charcoal,
                            ),
                          ),
                          const SizedBox(height: 7),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            children: [
                              _DetailStatusChip(
                                label: statusUi.label,
                                color: statusUi.color,
                              ),
                              _DetailStatusChip(
                                label: _paymentLabel(booking.paymentType),
                                color: AppTheme.primary,
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(18, 16, 18, 4),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _DetailSection(
                        title: 'Trip Details',
                        children: [
                          _DetailRow(
                            icon: Icons.confirmation_number_outlined,
                            label: 'Booking ID',
                            value: booking.bookingId,
                          ),
                          _DetailRow(
                            icon: Icons.login_rounded,
                            label: 'Check-in',
                            value: _formatDate(booking.checkInDate),
                          ),
                          _DetailRow(
                            icon: Icons.logout_rounded,
                            label: 'Check-out',
                            value: booking.hoursLabel.isEmpty
                                ? _formatDate(booking.checkOutDate)
                                : '${_formatDate(booking.checkOutDate)}\n${booking.hoursLabel}',
                          ),
                          _DetailRow(
                            icon: Icons.group_outlined,
                            label: 'Guests',
                            value: '${booking.numberOfGuests}',
                          ),
                          if (statusUi.description.trim().isNotEmpty)
                            _DetailNote(text: statusUi.description),
                        ],
                      ),
                      const SizedBox(height: 12),
                      _DetailSection(
                        title: 'Payment Summary',
                        children: [
                          _AmountRow(
                            label: 'Base amount',
                            value: CurrencyFormatter.whole(booking.baseAmount),
                          ),
                          if (coupon != null && coupon.isNotEmpty)
                            _AmountRow(label: 'Coupon', value: coupon),
                          if (hasDiscount)
                            _AmountRow(
                              label: 'Discount',
                              value:
                                  '-${CurrencyFormatter.whole(booking.discountAmount)}',
                              valueColor: Colors.green.shade700,
                            ),
                          const Divider(height: 22, color: AppTheme.border),
                          if ((booking.paymentType ?? '').toLowerCase() ==
                              'advance') ...[
                            _AmountRow(
                              label: 'Paid (${paymentPercent.round()}%)',
                              value: CurrencyFormatter.whole(
                                paidAmount,
                                currencyCode: booking.currency,
                              ),
                            ),
                            _AmountRow(
                              label: 'Remaining',
                              value: CurrencyFormatter.whole(
                                remainingAmount,
                                currencyCode: booking.currency,
                              ),
                              valueColor: remainingAmount > 0
                                  ? AppTheme.primary
                                  : Colors.green.shade700,
                            ),
                            const Divider(height: 22, color: AppTheme.border),
                          ],
                          _AmountRow(
                            label: 'Total booking cost',
                            value: CurrencyFormatter.whole(
                              booking.totalAmount,
                              currencyCode: booking.currency,
                            ),
                            isTotal: true,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
                child: SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton(
                    onPressed: () => Navigator.pop(context),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF07142F),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                    child: Text(
                      'Close',
                      style: GoogleFonts.inter(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  static String _paymentLabel(String? value) {
    return value == 'advance' ? 'Advance Payment' : 'Full Payment';
  }

  static String _formatDate(String value) {
    final parsed = DateTime.tryParse(value);
    if (parsed == null) return value;
    return DateFormat('dd MMM yyyy').format(parsed);
  }
}

class _AdvancePaymentPanel extends StatelessWidget {
  final double paidAmount;
  final double remainingAmount;
  final double totalAmount;
  final double paymentPercent;
  final VoidCallback onPayRemaining;
  final bool isLoading;

  const _AdvancePaymentPanel({
    required this.paidAmount,
    required this.remainingAmount,
    required this.totalAmount,
    required this.paymentPercent,
    required this.onPayRemaining,
    required this.isLoading,
  });

  @override
  Widget build(BuildContext context) {
    final percent = paymentPercent.clamp(0, 100).round();
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFF6F6F6),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.primary.withValues(alpha: 0.22)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppTheme.primary.withValues(alpha: 0.13),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.payments_outlined,
                  color: AppTheme.primary,
                  size: 18,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '$percent% advance paid',
                      style: GoogleFonts.inter(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.charcoal,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${CurrencyFormatter.whole(paidAmount)} paid of ${CurrencyFormatter.whole(totalAmount)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.inter(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.charcoalMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              minHeight: 7,
              value: percent / 100,
              color: AppTheme.primary,
              backgroundColor: AppTheme.primary.withValues(alpha: 0.12),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  'Remaining ${CurrencyFormatter.whole(remainingAmount)}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppTheme.charcoal,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              SizedBox(
                height: 36,
                child: ElevatedButton(
                  onPressed: isLoading ? null : onPayRemaining,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF07142F),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: isLoading
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(
                          'Pay Remaining',
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _DetailSection extends StatelessWidget {
  final String title;
  final List<Widget> children;

  const _DetailSection({required this.title, required this.children});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFF7F7F7),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: GoogleFonts.inter(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppTheme.charcoal,
            ),
          ),
          const SizedBox(height: 10),
          ...children,
        ],
      ),
    );
  }
}

class _DetailStatusChip extends StatelessWidget {
  final String label;
  final Color color;

  const _DetailStatusChip({required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.11),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.22)),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: GoogleFonts.inter(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _DetailRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 17, color: AppTheme.primary),
          const SizedBox(width: 9),
          Expanded(
            child: Text(
              label,
              style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppTheme.charcoalMuted,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Flexible(
            flex: 2,
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: GoogleFonts.inter(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: AppTheme.charcoal,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DetailNote extends StatelessWidget {
  final String text;

  const _DetailNote({required this.text});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 3),
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.border),
      ),
      child: Text(
        text,
        style: GoogleFonts.inter(
          fontSize: 12,
          height: 1.35,
          fontWeight: FontWeight.w600,
          color: AppTheme.charcoalMuted,
        ),
      ),
    );
  }
}

class _AmountRow extends StatelessWidget {
  final String label;
  final String value;
  final bool isTotal;
  final Color? valueColor;

  const _AmountRow({
    required this.label,
    required this.value,
    this.isTotal = false,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: GoogleFonts.inter(
                fontSize: isTotal ? 14 : 12.5,
                fontWeight: isTotal ? FontWeight.w700 : FontWeight.w700,
                color: isTotal ? AppTheme.charcoal : AppTheme.charcoalMuted,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Flexible(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerRight,
              child: Text(
                value,
                style: GoogleFonts.inter(
                  fontSize: isTotal ? 17 : 13,
                  fontWeight: FontWeight.w700,
                  color: valueColor ?? AppTheme.charcoal,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
