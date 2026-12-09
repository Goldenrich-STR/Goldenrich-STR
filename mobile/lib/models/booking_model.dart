import '../config.dart';
import 'booking_status_ui.dart';

class BookingModel {
  final String bookingId;
  final String propertyId;
  final String guestId;
  final String checkInDate;
  final String checkOutDate;
  final double totalAmount;
  final double baseAmount;
  final double paidAmount;
  final double remainingAmount;
  final double paymentPercent;
  final double platformFee;
  final double kycVerificationFee;
  final double discountAmount;
  final String bookingStatus;
  final String? paymentStatus;
  final String? lifecycleStatus;
  final String? statusLabel;
  final String? statusDescription;
  final String? razorpayOrderId;
  final String? razorpayKeyId;
  final int? razorpayAmount;
  final String? currency;
  final String? couponCode;
  final String? guestPhone;
  final String? guestEmail;
  final String? guestName;
  final String? propertyTitle;
  final String? paymentType;
  final double? advanceAmount;
  final int numberOfGuests;
  final String createdAt;
  final String? propertyCity;
  final String? propertyState;
  final List<String>? propertyImages;
  final String? propertyCategory;
  final String? bookingMode;
  final String? approvalDeadlineAt;
  final String? cancellationStatus;
  final String? refundStatus;
  final bool hasRefund;
  final String? startTime; // hourly bookings only
  final String? endTime;

  /// The booking exactly as the server sent it (used for the invoice).
  final Map<String, dynamic> raw;

  BookingModel({
    required this.bookingId,
    required this.propertyId,
    required this.guestId,
    required this.checkInDate,
    required this.checkOutDate,
    required this.totalAmount,
    required this.baseAmount,
    this.paidAmount = 0.0,
    this.remainingAmount = 0.0,
    this.paymentPercent = 0.0,
    required this.platformFee,
    required this.kycVerificationFee,
    required this.discountAmount,
    required this.bookingStatus,
    this.paymentStatus,
    this.lifecycleStatus,
    this.statusLabel,
    this.statusDescription,
    this.razorpayOrderId,
    this.razorpayKeyId,
    this.razorpayAmount,
    this.currency,
    this.couponCode,
    this.guestPhone,
    this.guestEmail,
    this.guestName,
    this.propertyTitle,
    this.paymentType,
    this.advanceAmount,
    this.numberOfGuests = 1,
    this.createdAt = '',
    this.propertyCity,
    this.propertyState,
    this.propertyImages,
    this.propertyCategory,
    this.bookingMode,
    this.approvalDeadlineAt,
    this.cancellationStatus,
    this.refundStatus,
    this.hasRefund = false,
    this.startTime,
    this.endTime,
    this.raw = const {},
  });

  /// "10:00 - 13:00" for an hourly booking, otherwise empty.
  String get hoursLabel => (startTime ?? '').isEmpty || (endTime ?? '').isEmpty
      ? ''
      : '$startTime - $endTime';

  BookingStatusUi get statusUi => BookingStatusMapper.fromRaw(
        bookingStatus: bookingStatus,
        paymentStatus: paymentStatus,
        lifecycleStatus: lifecycleStatus,
        checkInDate: checkInDate,
        checkOutDate: checkOutDate,
      );

  factory BookingModel.fromJson(Map<String, dynamic> json) {
    final details = json['booking_details'] as Map<String, dynamic>?;
    final propJson = json['property'] as Map<String, dynamic>?;
    final guestJson = json['guest'] as Map<String, dynamic>?;

    return BookingModel(
      raw: json,
      bookingId: json['booking_id'] ?? '',
      propertyId: json['property_id'] ??
          (details != null ? details['property_id'] ?? '' : ''),
      guestId: json['guest_id'] ?? '',
      checkInDate: json['check_in_date'] ??
          (details != null ? details['check_in_date'] ?? '' : ''),
      checkOutDate: json['check_out_date'] ??
          (details != null ? details['check_out_date'] ?? '' : ''),
      totalAmount: (json['total_amount'] as num?)?.toDouble() ??
          (details != null
              ? (details['total_amount'] as num?)?.toDouble() ?? 0.0
              : 0.0),
      baseAmount: (json['base_amount'] as num?)?.toDouble() ??
          (details != null
              ? (details['base_amount'] as num?)?.toDouble() ?? 0.0
              : 0.0),
      paidAmount: (json['paid_amount'] as num?)?.toDouble() ??
          (details != null
              ? (details['paid_amount'] as num?)?.toDouble() ?? 0.0
              : 0.0),
      remainingAmount: (json['remaining_amount'] as num?)?.toDouble() ??
          (details != null
              ? (details['remaining_amount'] as num?)?.toDouble() ?? 0.0
              : 0.0),
      paymentPercent: (json['payment_percent'] as num?)?.toDouble() ??
          (details != null
              ? (details['payment_percent'] as num?)?.toDouble() ?? 0.0
              : 0.0),
      platformFee: (json['platform_fee'] as num?)?.toDouble() ??
          (json['service_fee'] as num?)?.toDouble() ??
          (details != null
              ? (details['service_fee'] as num?)?.toDouble() ?? 0.0
              : 0.0),
      kycVerificationFee:
          (json['kyc_verification_fee'] as num?)?.toDouble() ?? 0.0,
      discountAmount: (json['discount_amount'] as num?)?.toDouble() ?? 0.0,
      bookingStatus: json['booking_status'] ?? '',
      paymentStatus: json['payment_status'],
      lifecycleStatus: json['lifecycle_status'],
      statusLabel: json['status_label'],
      statusDescription: json['status_description'],
      razorpayOrderId: json['razorpay_order_id'],
      razorpayKeyId: json['razorpay_key_id'],
      razorpayAmount: (json['amount'] as num?)?.toInt(),
      currency: json['currency'],
      couponCode: json['coupon_code'],
      guestPhone: json['guest_phone'] ??
          (guestJson != null ? guestJson['phone'] : null),
      guestEmail: json['guest_email'] ??
          (guestJson != null ? guestJson['email'] : null),
      guestName: json['guest_name'] ??
          (guestJson != null ? guestJson['full_name'] : null),
      propertyTitle: json['property_title'] ??
          (details != null ? details['property_title'] : null) ??
          (propJson != null ? propJson['title'] : null),
      paymentType: json['payment_type'] ??
          (details != null ? details['payment_type'] : null),
      advanceAmount: (json['advance_amount'] as num?)?.toDouble() ??
          (details != null
              ? (details['advance_amount'] as num?)?.toDouble()
              : null),
      numberOfGuests: json['number_of_guests'] ??
          (details != null ? details['number_of_guests'] ?? 1 : 1),
      createdAt: json['created_at'] ?? '',
      propertyCity: propJson != null ? propJson['city'] : null,
      propertyState: propJson != null ? propJson['state'] : null,
      propertyImages: propJson != null && propJson['images'] != null
          ? (propJson['images'] as List)
              .map<String>((img) => AppConfig.resolveImageUrl(img.toString()))
              .toList()
          : null,
      propertyCategory: propJson != null ? propJson['category'] : null,
      bookingMode: json['booking_mode'] ??
          (details != null ? details['booking_mode'] : null) ??
          (propJson != null ? propJson['booking_mode'] : null),
      approvalDeadlineAt: json['approval_deadline_at'],
      cancellationStatus: json['cancellation_status'],
      refundStatus: json['refund'] is Map ? json['refund']['status'] : null,
      hasRefund: json['refund'] is Map,
      startTime: json['start_time']?.toString(),
      endTime: json['end_time']?.toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'booking_id': bookingId,
      'property_id': propertyId,
      'guest_id': guestId,
      'check_in_date': checkInDate,
      'check_out_date': checkOutDate,
      'total_amount': totalAmount,
      'base_amount': baseAmount,
      'paid_amount': paidAmount,
      'remaining_amount': remainingAmount,
      'payment_percent': paymentPercent,
      'platform_fee': platformFee,
      'kyc_verification_fee': kycVerificationFee,
      'discount_amount': discountAmount,
      'booking_status': bookingStatus,
      'payment_status': paymentStatus,
      'lifecycle_status': lifecycleStatus,
      'status_label': statusLabel,
      'status_description': statusDescription,
      'razorpay_order_id': razorpayOrderId,
      'razorpay_key_id': razorpayKeyId,
      'amount': razorpayAmount,
      'currency': currency,
      'coupon_code': couponCode,
      'guest_phone': guestPhone,
      'guest_email': guestEmail,
      'guest_name': guestName,
      'payment_type': paymentType,
      'advance_amount': advanceAmount,
      'number_of_guests': numberOfGuests,
      'created_at': createdAt,
      'booking_mode': bookingMode,
      'approval_deadline_at': approvalDeadlineAt,
    };
  }
}
