import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'property_web_body.dart';
import 'photo_tour_page.dart';
import 'stay_date_picker_page.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../providers/property_provider.dart';
import '../../providers/booking_provider.dart';
import '../../providers/auth_provider.dart';
import '../../models/property_model.dart';
import '../../theme.dart';
import 'hourly_booking_sheet.dart';
import '../../utils/currency_formatter.dart';
import '../../utils/wishlist_action.dart';
import 'package:url_launcher/url_launcher.dart';
import '../auth/login_screen.dart';
import '../shared/property_image.dart';
import 'booking_flow_screen.dart';
import 'booking_rules.dart';

class PropertyDetailScreen extends StatefulWidget {
  final String propertyId;
  final DateTime? initialCheckInDate;
  final DateTime? initialCheckOutDate;
  final int? initialGuestCount;
  final String? initialCouponCode;

  const PropertyDetailScreen({
    super.key,
    required this.propertyId,
    this.initialCheckInDate,
    this.initialCheckOutDate,
    this.initialGuestCount,
    this.initialCouponCode,
  });

  @override
  State<PropertyDetailScreen> createState() => _PropertyDetailScreenState();
}

class _PropertyDetailScreenState extends State<PropertyDetailScreen> {
  static const String _recentlyVisitedKey = 'recently_visited_properties';
  DateTime? _checkInDate;
  DateTime? _checkOutDate;
  String? _pickedSlot;
  String? _pickedFood;
  int? _eventGuests;
  String _slotFor(PropertyModel p) => _pickedSlot ?? eventSlots(p).keys.first;
  String _foodFor(PropertyModel p) => _pickedFood ?? defaultFood(p);
  int _eventGuestsFor(PropertyModel p) =>
      _eventGuests ?? defaultEventGuests(capacityOf(p, _selectedUnitId));
  String _paymentType = 'full';
  final _couponController = TextEditingController();
  int _currentImageIndex = 0;
  bool _isDescriptionExpanded = false;
  String? _selectedUnitId;
  final PageController _pageController = PageController();
  Timer? _imageAutoSlideTimer;
  // New State variables for availability calendar, reviews, and guest count
  int _guestCount = 1;
  DateTime _calendarMonth = DateTime.now();
  List<Map<String, dynamic>> _blockedDatesList = [];
  List<Map<String, dynamic>> _reviewsList = [];
  Map<String, dynamic>? _reviewsSummary;
  bool _loadingReviews = false;
  int _eventGuestBucketFor(int guests) {
    if (guests <= 100) return 100;
    if (guests <= 200) return 200;
    if (guests <= 300) return 300;
    if (guests <= 400) return 400;
    if (guests <= 500) return 500;
    return 600;
  }

  bool _isSignatureSeriesProperty(PropertyModel prop) {
    final type = prop.propertyType.toLowerCase();
    return prop.pricePerNight >= 50000 &&
        (type.contains('villa') ||
            type.contains('resort') ||
            prop.category.toLowerCase() == 'residential');
  }

  final GlobalKey<PropertyWebBodyState> _bodyKey = GlobalKey<PropertyWebBodyState>();
  bool _guestsChosen = false;
  List<PropertyModel> _similar = [];
  String? _similarFor;

  /// Other live spaces in the same city and category, like the website's "Similar Properties".
  Future<void> _loadSimilar(PropertyModel prop) async {
    if (_similarFor == prop.propertyId) return;
    _similarFor = prop.propertyId;
    final all = await Provider.of<PropertyProvider>(context, listen: false)
        .fetchLivePropertiesForBrowse();
    if (!mounted) return;
    final sameCity = all
        .where((e) => e.propertyId != prop.propertyId && e.category == prop.category)
        .toList()
      ..sort((a, b) {
        int score(PropertyModel x) => x.city.toLowerCase() == prop.city.toLowerCase() ? 0 : 1;
        return score(a).compareTo(score(b));
      });
    setState(() => _similar = sameCity.take(6).toList());
  }
  double? _stayTotal;
  HourlySelection? _hourly;

  /// The picked hours, only while they still belong to the picked dates.
  HourlySelection? get _hours => _hourly != null &&
          DateUtils.isSameDay(_hourly!.from, _checkInDate) &&
          DateUtils.isSameDay(_hourly!.to, _checkOutDate)
      ? _hourly
      : null;

  bool _hasTrip(PropertyModel prop) =>
      _checkInDate != null &&
      _checkOutDate != null &&
      (!prop.isHourly || _hours != null);
  int _adultsSel = 1, _childrenSel = 0, _infantsSel = 0;

  /// Guests sheet shown right after the calendar, like the website's booking card.
  Future<bool> _pickGuests(PropertyModel prop) async {
    if (prop.isEventVenue) return _pickEventGuests(prop);
    // Offices count staff only: no children or infants.
    var adults = _adultsSel,
        children = prop.isCommercial ? 0 : _childrenSel,
        infants = prop.isCommercial ? 0 : _infantsSel;
    PropertyUnit? unit;
    for (final u in prop.units) {
      if (u.unitId == _selectedUnitId) unit = u;
    }
    final max = unit?.maxGuests ?? prop.maxGuests;
    final limit = guestLimit(prop, max);
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          Widget row(String title, String sub, int value, int min,
              void Function(int) onChanged, {bool counts = true}) {
            // infants do not count; the website allows up to 5
            final canAdd = counts ? adults + children < limit : value < 5;
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title,
                            style: GoogleFonts.inter(
                                fontSize: 16, fontWeight: FontWeight.w600)),
                        Text(sub,
                            style: GoogleFonts.inter(
                                fontSize: 12, color: const Color(0xFF6B7280))),
                      ],
                    ),
                  ),
                  _stepBtn(Icons.remove, value > min ? () => setSheet(() => onChanged(value - 1)) : null),
                  SizedBox(
                    width: 36,
                    child: Center(
                        child: Text('$value',
                            style: GoogleFonts.inter(
                                fontSize: 16, fontWeight: FontWeight.w600))),
                  ),
                  _stepBtn(Icons.add, canAdd ? () => setSheet(() => onChanged(value + 1)) : null),
                ],
              ),
            );
          }

          return Container(
            padding: EdgeInsets.fromLTRB(
                22, 18, 22, 18 + MediaQuery.paddingOf(ctx).bottom),
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(prop.isCommercial ? 'Total Staff' : 'Total guests',
                    style: GoogleFonts.inter(
                        fontSize: 20, fontWeight: FontWeight.w600)),
                Text(
                    extraGuestsAllowed(prop)
                        ? '$max ${prop.isCommercial ? 'staff' : 'guests'} included. '
                            'Extra ${extraWord(prop)}: '
                            '${extraGuestPriceLabel(prop)} per ${extraUnitWord(prop)} each'
                        : prop.isCommercial
                            ? 'Maximum $max staff'
                            : 'Maximum $max guests',
                    style: GoogleFonts.inter(
                        fontSize: 12, color: const Color(0xFF8A6100))),
                const SizedBox(height: 8),
                if (prop.isCommercial)
                  row('Staff', 'Team members', adults, 1, (v) => adults = v)
                else ...[
                  row('Adults', 'Age 13+', adults, 1, (v) => adults = v),
                  row('Children', 'Ages 2-12', children, 0,
                      (v) => children = v),
                  row('Infants', 'Under 2', infants, 0, (v) => infants = v,
                      counts: false),
                ],
                if (extraGuestsAllowed(prop) && adults + children > max)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: () {
                        final extra = adults + children - max;
                        final nights = (_checkInDate != null &&
                                _checkOutDate != null)
                            ? stayUnits(prop, _checkInDate!, _checkOutDate!)
                            : 1;
                        final n = nights < 1 ? 1 : nights;
                        final price = prop.extraGuestPrice!;
                        return [
                          Expanded(
                            child: Text(
                              '${prop.isCommercial ? 'Extra staff' : 'Extra guests'}: Rs ${price.round()} x $extra x $n '
                              '${n == 1 ? extraUnitWord(prop) : '${extraUnitWord(prop)}s'}',
                              style: GoogleFonts.inter(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                  color: const Color(0xFFB4532A)),
                            ),
                          ),
                          Text('Rs ${(price * extra * n).round()}',
                              style: GoogleFonts.inter(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xFFB4532A))),
                        ];
                      }(),
                    ),
                  ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  height: 50,
                  child: ElevatedButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF1B1924),
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14)),
                    ),
                    child: Text('Done',
                        style: GoogleFonts.inter(
                            fontSize: 15, fontWeight: FontWeight.w600)),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
    if (ok == true && mounted) {
      setState(() {
        _adultsSel = adults;
        _childrenSel = children;
        _infantsSel = infants;
        _guestCount = adults + children;
        _guestsChosen = true;
      });
      return true;
    }
    return false;
  }

  Future<bool> _pickEventGuests(PropertyModel prop) async {
    var guests = _eventGuestsFor(prop);
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(
                22, 18, 22, 18 + MediaQuery.viewInsetsOf(ctx).bottom),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('Total Guests',
                    style: GoogleFonts.inter(
                        fontSize: 20, fontWeight: FontWeight.w600)),
                const SizedBox(height: 12),
                EventGuestPicker(
                    value: guests,
                    max: capacityOf(prop, _selectedUnitId),
                    overMessage: guestCapacityMessage(
                        prop, capacityOf(prop, _selectedUnitId)),
                    onChanged: (v) => setSheet(() => guests = v)),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: guests > 0 &&
                          guests <= capacityOf(prop, _selectedUnitId)
                      ? () => Navigator.pop(ctx, true)
                      : null,
                  child: const Text('Done'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (ok != true || !mounted) return false;
    setState(() {
      _eventGuests = guests;
      _guestCount = guests;
      _guestsChosen = true;
    });
    return true;
  }

  Future<void> _pickStayDates(PropertyModel prop) async {
    final picked = await Navigator.push<DateTimeRange>(
      context,
      MaterialPageRoute(
        builder: (_) => StayDatePickerPage(
          propertyId: prop.propertyId,
          unitId: _selectedUnitId,
          defaultPrice: _selectedUnitPrice(prop),
          eventDays: prop.isEventVenue,
          singleDayStart: prop.isCommercial && !prop.isHourly,
          unitWord: prop.isCommercial ? 'Day' : 'Night',
        ),
      ),
    );
    if (picked == null || !mounted) return;
    final tooShort = minimumStayError(prop, picked.start, picked.end);
    if (tooShort != null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(tooShort)));
      return;
    }
    setState(() {
      _checkInDate = picked.start;
      _checkOutDate = picked.end;
      _stayTotal = null;
      _guestsChosen = false;
    });
    // guests come right after the calendar
    if (await _pickGuests(prop)) await _refreshStayTotal(prop);
  }

  Map<String, dynamic> _tripPayload(PropertyModel prop) {
    final fmt = DateFormat('yyyy-MM-dd');
    return {
      'property_id': prop.propertyId,
      if (_selectedUnitId != null) 'unit_id': _selectedUnitId,
      'check_in_date': fmt.format(_checkInDate!),
      'check_out_date': fmt.format(_checkOutDate!),
      'number_of_guests': _guestCount,
      'payment_type': 'full',
      if (prop.isHourly) 'start_time': _hours?.start,
      if (prop.isHourly) 'end_time': _hours?.end,
      if (prop.isEventVenue) 'selected_slot': _slotFor(prop),
      if (prop.isEventVenue) 'food_preference': _foodFor(prop),
    };
  }

  Future<void> _getQuotation(PropertyModel prop) async {
    if (!_hasTrip(prop) || !_guestsChosen) {
      await _onBottomButton(prop);
      if (!mounted || !_hasTrip(prop) || !_guestsChosen) return;
    }
    var auth = Provider.of<AuthProvider>(context, listen: false);
    if (!auth.isAuthenticated) {
      final loggedIn = await Navigator.push<bool>(
        context,
        LoginSheetRoute(
            builder: (_) => const LoginScreen(popOnSuccess: true)),
      );
      if (loggedIn != true || !mounted) return;
    }
    final bookings = Provider.of<BookingProvider>(context, listen: false);
    final quote = await bookings.createQuote(_tripPayload(prop));
    if (!mounted) return;
    if (quote == null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content:
              Text(bookings.lastError ?? 'Could not prepare the quotation.')));
      return;
    }
    auth = Provider.of<AuthProvider>(context, listen: false);
    final mode = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      builder: (_) => QuotationSheet(
        property: prop,
        quote: quote,
        guestName: auth.currentUser?.fullName ?? '',
        guestEmail: auth.currentUser?.email ?? '',
        from: _checkInDate!,
        to: _checkOutDate!,
        slot: _slotFor(prop),
        food: _foodFor(prop),
        guests: _guestCount,
        paymentType: _paymentType,
        onShare: (text) => Share.share(text, subject: 'Booking Quotation'),
      ),
    );
    if (mode == null || !mounted) return;
    setState(() => _paymentType = mode);
    await _handleBooking(context, _selectedUnitPrice(prop));
  }

  Widget _stepBtn(IconData icon, VoidCallback? onTap) => GestureDetector(
        onTap: onTap,
        child: Container(
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(
                color: onTap == null
                    ? const Color(0xFFE0E0E0)
                    : const Color(0xFF1B1924)),
          ),
          child: Icon(icon,
              size: 16,
              color: onTap == null
                  ? const Color(0xFFBDBDBD)
                  : const Color(0xFF1B1924)),
        ),
      );

  /// Total for the stay with this unit's prices and rules, from the same quote the booking uses.
  Future<void> _refreshStayTotal(PropertyModel prop) async {
    if (_checkInDate == null || _checkOutDate == null) return;
    final bookings = Provider.of<BookingProvider>(context, listen: false);
    final quote = await quoteWithExtraGuests(
        bookings.createQuote, _tripPayload(prop), prop);
    if (!mounted) return;
    // e.g. these hours are already booked
    if (quote == null &&
        (prop.isHourly || prop.isEventVenue) &&
        bookings.lastError != null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(bookings.lastError!)));
    }
    setState(() => _stayTotal = (quote?['total_amount'] as num?)?.toDouble());
  }

  /// Same order as the website: pick a unit, then the dates (that unit's own
  /// calendar and prices), then reserve.
  Future<void> _onBottomButton(PropertyModel prop) async {
    if (prop.units.isNotEmpty && _selectedUnitId == null) {
      _bodyKey.currentState?.promptForUnit();
      return;
    }
    if (prop.isHourly && _hours == null) {
      final picked = await showHourlyBookingSheet(context, prop,
          initialDate: _checkInDate);
      if (picked != null && mounted) {
        setState(() {
          _hourly = picked;
          _checkInDate = picked.from;
          _checkOutDate = picked.to;
          _stayTotal = null;
          _guestsChosen = false;
        });
        if (await _pickGuests(prop)) await _refreshStayTotal(prop);
      }
      return;
    }
    if (_checkInDate == null || _checkOutDate == null) {
      await _pickStayDates(prop);
      return;
    }
    final tooShort = minimumStayError(prop, _checkInDate, _checkOutDate);
    if (!prop.isHourly && tooShort != null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(tooShort)));
      await _pickStayDates(prop);
      return;
    }
    if (!_guestsChosen) {
      if (await _pickGuests(prop)) await _refreshStayTotal(prop);
      return;
    }
    if (!mounted) return;
    await _handleBooking(context, _selectedUnitPrice(prop));
  }

  double _selectedUnitPrice(PropertyModel prop) {
    if (_selectedUnitId != null) {
      for (final u in prop.units) {
        if (u.unitId == _selectedUnitId) return u.price;
      }
    }
    return prop.customerDisplayPrice;
  }

  Future<void> _openPropertyMap(PropertyModel prop) async {
    // the street address is for signed-in guests only
    final loggedIn =
        Provider.of<AuthProvider>(context, listen: false).isAuthenticated;
    final query = Uri.encodeComponent(loggedIn
        ? '${prop.title}, ${prop.address}, ${prop.city}, ${prop.state}, ${prop.pinCode}'
        : '${prop.title}, ${prop.city}, ${prop.state}');
    final mapsUri = Uri.parse(
      'https://www.google.com/maps/search/?api=1&query=$query',
    );
    await launchUrl(mapsUri, mode: LaunchMode.externalApplication);
  }

  String _propertyShareUrl(PropertyModel prop) {
    return 'https://x-space360.in/property/${Uri.encodeComponent(prop.propertyId)}';
  }

  String _propertyShareText(PropertyModel prop) {
    final price = CurrencyFormatter.whole(prop.customerDisplayPrice);
    return 'Check out ${prop.title} in ${prop.city} on X-Space360. Starting from $price/${prop.pricingUnitLabel}.\n${_propertyShareUrl(prop)}';
  }

  Future<void> _copyPropertyLink(PropertyModel prop) async {
    await Clipboard.setData(ClipboardData(text: _propertyShareUrl(prop)));
    if (!mounted) return;
    Navigator.pop(context);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Property link copied.')),
    );
  }

  Future<void> _shareProperty(PropertyModel prop) async {
    await Share.share(
      _propertyShareText(prop),
      subject: prop.title,
    );
  }

  void _showShareSheet(PropertyModel prop) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) {
        return SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 42,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppTheme.border,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  'Share property',
                  style: GoogleFonts.playfairDisplay(
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                    color: AppTheme.charcoal,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  prop.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    color: AppTheme.charcoalMuted,
                  ),
                ),
                const SizedBox(height: 18),
                _ShareActionTile(
                  icon: Icons.ios_share_rounded,
                  title: 'Share with apps',
                  subtitle: 'WhatsApp, Instagram, Facebook and more',
                  onTap: () {
                    Navigator.pop(sheetContext);
                    _shareProperty(prop);
                  },
                ),
                _ShareActionTile(
                  icon: Icons.link_rounded,
                  title: 'Copy link',
                  subtitle: _propertyShareUrl(prop),
                  onTap: () => _copyPropertyLink(prop),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  void _openImageGallery(List<String> images, {int initialIndex = 0}) {
    final prop = context.read<PropertyProvider>().currentProperty;
    final tagged = prop?.taggedImages ?? const <String>[];
    final all = prop == null || prop.images.isEmpty ? images : prop.images;
    final groups = PhotoTourPage.groupByTag(all, tagged);
    if (groups.isEmpty) return;
    // open at the room whose photo was tapped
    String? start;
    if (images.isNotEmpty) {
      final first = images.first.split('#').first;
      for (final e in groups.entries) {
        if (e.value.contains(first)) {
          start = e.key;
          break;
        }
      }
    }
    Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => PhotoTourPage(groups: groups, initialCategory: start)));
  }

  @override
  void initState() {
    super.initState();
    _checkInDate = widget.initialCheckInDate;
    _checkOutDate = widget.initialCheckOutDate;
    final initialGuests = widget.initialGuestCount;
    if (initialGuests != null && initialGuests > 0) {
      _guestCount = initialGuests;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final propertyProvider =
          Provider.of<PropertyProvider>(context, listen: false);
      await propertyProvider.getProperty(widget.propertyId);
      final prop = propertyProvider.currentProperty;
      if (prop != null) {
        await _saveRecentlyVisitedProperty(prop);
        _startImageAutoSlide(prop.images.length);
      }
      if (prop != null && prop.category.toLowerCase() == 'event_venue') {
        setState(() {
          _guestCount = _eventGuestBucketFor(widget.initialGuestCount ?? 100);
        });
      }
      _fetchBlockedDatesAndReviews();
    });
  }

  Future<void> _saveRecentlyVisitedProperty(PropertyModel property) async {
    final prefs = await SharedPreferences.getInstance();
    final item = {
      ...property.toJson(),
      'visited_at': DateTime.now().toIso8601String(),
    };

    List<dynamic> existing;
    try {
      existing =
          jsonDecode(prefs.getString(_recentlyVisitedKey) ?? '[]') as List;
    } catch (_) {
      existing = [];
    }

    final next = [
      item,
      ...existing.where((entry) {
        return entry is Map<String, dynamic>
            ? entry['property_id'] != property.propertyId
            : (entry is Map
                ? entry['property_id'] != property.propertyId
                : true);
      }),
    ].take(10).toList();

    await prefs.setString(_recentlyVisitedKey, jsonEncode(next));
  }

  Future<void> _fetchBlockedDatesAndReviews() async {
    setState(() {
      _loadingReviews = true;
    });
    final propertyProvider =
        Provider.of<PropertyProvider>(context, listen: false);
    final blocked = await propertyProvider.getBlockedDates(widget.propertyId);
    final reviewsData =
        await propertyProvider.getPropertyReviews(widget.propertyId);
    setState(() {
      _blockedDatesList = blocked;
      if (reviewsData != null) {
        _reviewsList =
            List<Map<String, dynamic>>.from(reviewsData['reviews'] ?? []);
        _reviewsSummary = reviewsData['summary'];
      }
      _loadingReviews = false;
    });
  }

  @override
  void dispose() {
    _imageAutoSlideTimer?.cancel();
    _couponController.dispose();
    _pageController.dispose();
    super.dispose();
  }

  void _startImageAutoSlide(int imageCount) {
    _imageAutoSlideTimer?.cancel();
    if (imageCount <= 1) return;
    _imageAutoSlideTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (!mounted || !_pageController.hasClients) return;
      final nextIndex = (_currentImageIndex + 1) % imageCount;
      _pageController.animateToPage(
        nextIndex,
        duration: const Duration(milliseconds: 450),
        curve: Curves.easeInOut,
      );
    });
  }

  void _goToImage(int index, int imageCount) {
    if (imageCount <= 1 || !_pageController.hasClients) return;
    final nextIndex = (index + imageCount) % imageCount;
    _imageAutoSlideTimer?.cancel();
    _pageController.animateToPage(
      nextIndex,
      duration: const Duration(milliseconds: 320),
      curve: Curves.easeOut,
    );
    _startImageAutoSlide(imageCount);
  }

  Future<void> _selectCheckIn(BuildContext context) async {
    final propertyProvider =
        Provider.of<PropertyProvider>(context, listen: false);
    final prop = propertyProvider.currentProperty;
    final isEvent = prop?.category.toLowerCase() == 'event_venue';

    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: DateTime.now().add(const Duration(days: 1)),
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      builder: (context, child) {
        return Theme(
          data: Theme.of(context).copyWith(
            colorScheme: const ColorScheme.light(
              primary: AppTheme.primary,
              onPrimary: Colors.white,
              onSurface: AppTheme.charcoal,
            ),
          ),
          child: child!,
        );
      },
    );
    if (picked != null) {
      setState(() {
        _checkInDate = picked;
        if (isEvent) {
          _checkOutDate = picked;
        } else if (_checkOutDate != null &&
            _checkOutDate!.isBefore(_checkInDate!)) {
          _checkOutDate = null;
        }
      });
    }
  }

  Future<void> _selectCheckOut(BuildContext context) async {
    if (_checkInDate == null) return;
    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: _checkInDate!.add(const Duration(days: 1)),
      firstDate: _checkInDate!.add(const Duration(days: 1)),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      builder: (context, child) {
        return Theme(
          data: Theme.of(context).copyWith(
            colorScheme: const ColorScheme.light(
              primary: AppTheme.primary,
              onPrimary: Colors.white,
              onSurface: AppTheme.charcoal,
            ),
          ),
          child: child!,
        );
      },
    );
    if (picked != null) {
      setState(() {
        _checkOutDate = picked;
      });
    }
  }

  Future<void> _handleBooking(
      BuildContext context, double pricePerNight) async {
    final auth = Provider.of<AuthProvider>(context, listen: false);
    if (!auth.isAuthenticated) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Please sign in to reserve this property.'),
          backgroundColor: AppTheme.primary,
        ),
      );
      final loggedIn = await Navigator.push<bool>(
        context,
        LoginSheetRoute(
          builder: (context) => const LoginScreen(popOnSuccess: true),
        ),
      );
      if (loggedIn != true || !context.mounted) return;
    }

    final latestAuth = Provider.of<AuthProvider>(context, listen: false);
    final userRole = latestAuth.currentUser?.role.toLowerCase().trim();
    if (userRole != 'guest') {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Text(
            'Guest Booking Only',
            style: GoogleFonts.inter(
                fontWeight: FontWeight.w600, color: AppTheme.charcoal),
          ),
          content: Text(
            'Property booking is available only for guest accounts. Please sign in with a guest account to continue booking.',
            style:
                GoogleFonts.inter(color: AppTheme.charcoalMuted, height: 1.5),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: Text('OK',
                  style: GoogleFonts.inter(
                      color: AppTheme.primary, fontWeight: FontWeight.w600)),
            ),
          ],
        ),
      );
      return;
    }

    final prop =
        Provider.of<PropertyProvider>(context, listen: false).currentProperty;
    if (prop == null) return;
    // more guests than the venue holds: do not go on to the booking
    final capacity = capacityOf(prop, _selectedUnitId);
    if ((prop.isEventVenue || prop.isCommercial) && _guestCount > capacity) {
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(guestCapacityMessage(prop, capacity))));
      return;
    }
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => BookingFlowScreen(
          property: prop,
          initialCheckInDate: _checkInDate,
          initialCheckOutDate: _checkOutDate,
          initialGuestCount: _guestCount,
          initialSlot: prop.isEventVenue ? _slotFor(prop) : null,
          initialFoodPreference: prop.isEventVenue ? _foodFor(prop) : null,
          initialPaymentType: prop.isEventVenue ? _paymentType : null,
          initialCouponCode: widget.initialCouponCode,
          unitId: _selectedUnitId,
          hourly: _hours,
        ),
      ),
    );
  }

  IconData _getAmenityIcon(String amenity) {
    switch (amenity.toLowerCase().trim()) {
      case 'wifi':
        return Icons.wifi;
      case 'pool':
      case 'swimming pool':
        return Icons.pool;
      case 'ac':
      case 'air conditioning':
        return Icons.ac_unit;
      case 'parking':
        return Icons.local_parking;
      case 'kitchen':
        return Icons.kitchen;
      case 'tv':
        return Icons.tv;
      case 'fireplace':
        return Icons.fireplace;
      case 'rooftop':
        return Icons.roofing;
      case 'bar':
        return Icons.local_bar;
      case 'av_system':
        return Icons.volume_up;
      case 'catering':
        return Icons.restaurant;
      case 'gym':
        return Icons.fitness_center;
      default:
        return Icons.check_circle_outline;
    }
  }

  Widget _buildEventVenueOptions(PropertyModel prop) {
    if (!prop.isEventVenue) return const SizedBox.shrink();

    void changed(VoidCallback change) {
      setState(() {
        change();
        _stayTotal = null;
      });
      if (_hasTrip(prop) && _guestsChosen) _refreshStayTotal(prop);
    }

    return Padding(
      padding: const EdgeInsets.only(top: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          EventChoices(
            property: prop,
            slot: _slotFor(prop),
            food: _foodFor(prop),
            onSlot: (v) => changed(() => _pickedSlot = v),
            onFood: (v) => changed(() => _pickedFood = v),
          ),
          PaymentModeChoice(
            property: prop,
            value: _paymentType,
            total: _stayTotal,
            onChanged: (v) => setState(() => _paymentType = v),
          ),
          const SizedBox(height: 4),
          OutlinedButton(
            onPressed: () => _getQuotation(prop),
            child: const Text('Get Quotation'),
          ),
        ],
      ),
    );
  }

  Widget _buildVideoSection(PropertyModel prop) {
    final hasVideo = prop.videoUrl != null && prop.videoUrl!.isNotEmpty;
    final hasShort =
        prop.youtubeShortUrl != null && prop.youtubeShortUrl!.isNotEmpty;
    final hasLong =
        prop.youtubeLongUrl != null && prop.youtubeLongUrl!.isNotEmpty;

    if (!hasVideo && !hasShort && !hasLong) {
      return const SizedBox.shrink();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Videos & Tours',
          style: GoogleFonts.playfairDisplay(
            fontSize: 18,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 12),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          physics: const BouncingScrollPhysics(),
          child: Row(
            children: [
              if (hasVideo)
                _buildVideoCard(
                  title: 'Property Video Clip',
                  subtitle: 'Walkthrough Video',
                  icon: Icons.play_circle_fill,
                  color: AppTheme.primary,
                  url: prop.videoUrl!,
                ),
              if (hasShort)
                _buildVideoCard(
                  title: 'YouTube Short',
                  subtitle: 'Quick Video Tour',
                  icon: Icons.video_library,
                  color: Colors.redAccent,
                  url: prop.youtubeShortUrl!,
                ),
              if (hasLong)
                _buildVideoCard(
                  title: 'YouTube Video',
                  subtitle: 'Full Details & Review',
                  icon: Icons.movie_filter_outlined,
                  color: Colors.red,
                  url: prop.youtubeLongUrl!,
                ),
            ],
          ),
        ),
        const SizedBox(height: 28),
      ],
    );
  }

  Widget _buildVideoCard({
    required String title,
    required String subtitle,
    required IconData icon,
    required Color color,
    required String url,
  }) {
    return Container(
      width: 220,
      margin: const EdgeInsets.only(right: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.border, width: 1.5),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.02),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(15),
        child: Stack(
          children: [
            Container(
              height: 120,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    color.withValues(alpha: 0.15),
                    color.withValues(alpha: 0.3),
                  ],
                ),
              ),
              child: Center(
                child: Icon(
                  icon,
                  size: 48,
                  color: color,
                ),
              ),
            ),
            Positioned.fill(
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: () async {
                    final uri = Uri.parse(url);
                    if (await canLaunchUrl(uri)) {
                      await launchUrl(uri,
                          mode: LaunchMode.externalApplication);
                    } else {
                      if (mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                              content: Text('Could not open video URL: $url')),
                        );
                      }
                    }
                  },
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(top: 120),
              child: Container(
                padding: const EdgeInsets.all(12),
                color: Colors.white,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: GoogleFonts.inter(
                        fontWeight: FontWeight.bold,
                        fontSize: 13,
                        color: AppTheme.charcoal,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        Text(
                          subtitle,
                          style: GoogleFonts.inter(
                            fontSize: 10,
                            color: AppTheme.charcoalMuted,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const Spacer(),
                        const Icon(Icons.open_in_new,
                            size: 12, color: AppTheme.charcoalMuted),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  @override
  Widget build(BuildContext context) {
    final propertyProvider = Provider.of<PropertyProvider>(context);
    final prop = propertyProvider.currentProperty;

    if (propertyProvider.isLoading || prop == null) {
      return const Scaffold(
        backgroundColor: Colors.white,
        body: Center(
          child: CircularProgressIndicator(color: AppTheme.primary),
        ),
      );
    }

    if (_similarFor != prop.propertyId) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _loadSimilar(prop);
      });
    }
    final isCommercial = prop.category.toLowerCase() == 'commercial';
    final isEvent = prop.category.toLowerCase() == 'event_venue';
    final showPerDay = isCommercial || isEvent;

    final images = prop.images;

    return Scaffold(
      backgroundColor: Colors.white,
      body: Stack(
        children: [
          // 1. WEBSITE-STYLE PAGE
          Positioned.fill(
            child: SingleChildScrollView(
              child: PropertyWebBody(
                key: _bodyKey,
                similar: _similar,
                onOpenSimilar: (other) => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        PropertyDetailScreen(propertyId: other.propertyId),
                  ),
                ),
                property: prop,
                checkIn: _checkInDate,
                checkOut: _checkOutDate,
                wishlisted: propertyProvider.isWishlisted(prop.propertyId),
                onBack: () => Navigator.pop(context),
                onShare: () => _showShareSheet(prop),
                onWishlist: () => handleWishlistTap(context, prop.propertyId),
                onOpenGallery: (list, index) =>
                    _openImageGallery(list, initialIndex: index),
                selectedUnitId: _selectedUnitId,
                onSelectUnit: (unit) => setState(() {
                  if (_selectedUnitId != unit.unitId) {
                    // a different unit has its own calendar, so start the dates again
                    _checkInDate = null;
                    _checkOutDate = null;
                  }
                  _selectedUnitId = unit.unitId;
                }),
                trailingSections: [
                  _buildEventVenueOptions(prop),
                  _buildAvailabilityCalendar(),
                  _buildReviewsSection(),
                  const SizedBox(height: 24),
                  _buildGuestAccessNote(),
                ],
              ),
            ),
          ),

          // 3. STICKY BOTTOM BAR
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              padding: EdgeInsets.fromLTRB(
                  20, 12, 20, 12 + MediaQuery.paddingOf(context).bottom),
              decoration: BoxDecoration(
                color: Colors.white,
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.08),
                    blurRadius: 14,
                    offset: const Offset(0, -4),
                  )
                ],
              ),
              child: Row(
                children: [
                  Expanded(
                    child: (_guestsChosen &&
                            _stayTotal != null &&
                            _hasTrip(prop))
                        ? Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.baseline,
                                textBaseline: TextBaseline.alphabetic,
                                children: [
                                  Text(
                                    CurrencyFormatter.whole(_stayTotal),
                                    style: GoogleFonts.inter(
                                      fontSize: 20,
                                      fontWeight: FontWeight.w700,
                                      color: const Color(0xFF1B1924),
                                    ),
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    '/ TOTAL',
                                    style: GoogleFonts.inter(
                                      fontSize: 10,
                                      fontWeight: FontWeight.w700,
                                      letterSpacing: 0.5,
                                      color: const Color(0xFF6B7280),
                                    ),
                                  ),
                                ],
                              ),
                              Text(
                                '${_hours != null ? '${_hours!.dateLabel}, ${_hours!.timeLabel}' : '${DateFormat('d MMM').format(_checkInDate!)} - ${DateFormat('d MMM').format(_checkOutDate!)}'}  ·  $_guestCount ${_guestCount == 1 ? 'guest' : 'guests'}',
                                style: GoogleFonts.inter(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w500,
                                  color: const Color(0xFF8A6100),
                                ),
                              ),
                            ],
                          )
                        : Row(
                            crossAxisAlignment: CrossAxisAlignment.baseline,
                            textBaseline: TextBaseline.alphabetic,
                            children: [
                              Text(
                                CurrencyFormatter.whole(_selectedUnitPrice(prop)),
                                style: GoogleFonts.inter(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xFF1B1924),
                                ),
                              ),
                              const SizedBox(width: 4),
                              Text(
                                prop.pricingUnitSuffix.toUpperCase(),
                                style: GoogleFonts.inter(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 0.5,
                                  color: const Color(0xFF6B7280),
                                ),
                              ),
                            ],
                          ),
                  ),
                  ElevatedButton(
                    onPressed: () => _onBottomButton(prop),
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 28, vertical: 15),
                      backgroundColor: const Color(0xFF1B1924),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                      elevation: 0,
                    ),
                    child: Text(
                      _hasTrip(prop)
                          ? (_guestsChosen
                              ? (prop.isInstantBook ? 'BOOK NOW' : 'REQUEST TO BOOK')
                              : 'SELECT GUESTS')
                          : prop.isHourly
                              ? 'SELECT TIME'
                              : 'SELECT DATES',
                      style: GoogleFonts.inter(
                        fontSize: 13,
                        letterSpacing: 0.6,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  // Helper methods for availability calendar, date blocking and reviews

  bool _isDateBlocked(DateTime date) {
    final checkDateStr = DateFormat('yyyy-MM-dd').format(date);
    for (final block in _blockedDatesList) {
      final start = block['start_date'] as String;
      final end = block['end_date'] as String;
      if (checkDateStr.compareTo(start) >= 0 &&
          checkDateStr.compareTo(end) <= 0) {
        return true;
      }
    }
    return false;
  }

  void _onCalendarDayTap(DateTime date) {
    if (_isDateBlocked(date) ||
        date.isBefore(DateTime.now().subtract(const Duration(days: 1)))) {
      return;
    }
    setState(() {
      if (_checkInDate == null ||
          (_checkInDate != null && _checkOutDate != null)) {
        _checkInDate = date;
        _checkOutDate = null;
      } else if (_checkInDate != null && _checkOutDate == null) {
        if (date.isBefore(_checkInDate!)) {
          _checkInDate = date;
        } else {
          // Check if any date between _checkInDate and date is blocked
          bool hasBlock = false;
          DateTime temp = _checkInDate!.add(const Duration(days: 1));
          while (temp.isBefore(date)) {
            if (_isDateBlocked(temp)) {
              hasBlock = true;
              break;
            }
            temp = temp.add(const Duration(days: 1));
          }
          if (hasBlock) {
            _checkInDate = date;
          } else {
            _checkOutDate = date;
          }
        }
      }
    });
  }

  Widget _buildAvailabilityCalendar() {
    final daysInMonth =
        DateTime(_calendarMonth.year, _calendarMonth.month + 1, 0).day;
    final firstDayOfMonth =
        DateTime(_calendarMonth.year, _calendarMonth.month, 1);
    final startOffset = firstDayOfMonth.weekday % 7;
    final totalCells = startOffset + daysInMonth;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 32),
        Text(
          'Availability',
          style: GoogleFonts.playfairDisplay(
            fontSize: 18,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppTheme.border),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.02),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  IconButton(
                    icon: const Icon(Icons.chevron_left,
                        color: AppTheme.charcoal),
                    onPressed: () {
                      setState(() {
                        _calendarMonth = DateTime(
                            _calendarMonth.year, _calendarMonth.month - 1, 1);
                      });
                    },
                  ),
                  Text(
                    DateFormat('MMMM yyyy').format(_calendarMonth),
                    style: GoogleFonts.inter(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.charcoal,
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.chevron_right,
                        color: AppTheme.charcoal),
                    onPressed: () {
                      setState(() {
                        _calendarMonth = DateTime(
                            _calendarMonth.year, _calendarMonth.month + 1, 1);
                      });
                    },
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
                    .map((day) {
                  return SizedBox(
                    width: 36,
                    child: Center(
                      child: Text(
                        day,
                        style: GoogleFonts.inter(
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                          color: AppTheme.charcoalMuted,
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 8),
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 7,
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  childAspectRatio: 1.0,
                ),
                itemCount: totalCells,
                itemBuilder: (context, index) {
                  if (index < startOffset) {
                    return const SizedBox.shrink();
                  }
                  final day = index - startOffset + 1;
                  final cellDate =
                      DateTime(_calendarMonth.year, _calendarMonth.month, day);
                  final isBlocked = _isDateBlocked(cellDate);
                  final isPast = cellDate.isBefore(
                      DateTime.now().subtract(const Duration(days: 1)));

                  bool isSelected = false;
                  if (_checkInDate != null && _checkOutDate != null) {
                    isSelected = cellDate.compareTo(_checkInDate!) >= 0 &&
                        cellDate.compareTo(_checkOutDate!) <= 0;
                  } else if (_checkInDate != null) {
                    isSelected = cellDate.compareTo(_checkInDate!) == 0;
                  }

                  Widget cellContent = Center(
                    child: Text(
                      '$day',
                      style: GoogleFonts.inter(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: isSelected
                            ? Colors.white
                            : (isBlocked || isPast
                                ? AppTheme.primary
                                : AppTheme.charcoal),
                      ),
                    ),
                  );

                  BoxDecoration decoration;
                  if (isSelected) {
                    decoration = const BoxDecoration(
                      color: AppTheme.charcoal,
                      shape: BoxShape.circle,
                    );
                  } else if (isBlocked || isPast) {
                    decoration = BoxDecoration(
                      color: Colors.white,
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: AppTheme.primary.withValues(alpha: 0.5),
                        width: 1.5,
                      ),
                    );
                    cellContent = Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          '$day',
                          style: GoogleFonts.inter(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.primary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Container(
                          width: 4,
                          height: 4,
                          decoration: const BoxDecoration(
                            color: AppTheme.primary,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ],
                    );
                  } else {
                    decoration = const BoxDecoration(
                      shape: BoxShape.circle,
                    );
                  }

                  return InkWell(
                    onTap: () => _onCalendarDayTap(cellDate),
                    customBorder: const CircleBorder(),
                    child: Container(
                      decoration: decoration,
                      child: cellContent,
                    ),
                  );
                },
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  _buildLegendItem(Colors.white, AppTheme.border, 'AVAILABLE',
                      showBorder: true),
                  const SizedBox(width: 16),
                  _buildLegendItem(Colors.white,
                      AppTheme.primary.withValues(alpha: 0.5), 'UNAVAILABLE',
                      hasDot: true),
                  const SizedBox(width: 16),
                  _buildLegendItem(
                      AppTheme.charcoal, Colors.transparent, 'SELECTED'),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildLegendItem(Color color, Color borderColor, String label,
      {bool showBorder = false, bool hasDot = false}) {
    return Row(
      children: [
        Container(
          width: 12,
          height: 12,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
            border: showBorder || borderColor != Colors.transparent
                ? Border.all(color: borderColor, width: 1)
                : null,
          ),
          child: hasDot
              ? Center(
                  child: Container(
                    width: 3,
                    height: 3,
                    decoration: const BoxDecoration(
                      color: AppTheme.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                )
              : null,
        ),
        const SizedBox(width: 6),
        Text(
          label,
          style: GoogleFonts.inter(
            fontSize: 9,
            fontWeight: FontWeight.w700,
            color: AppTheme.charcoalMuted,
            letterSpacing: 0,
          ),
        ),
      ],
    );
  }

  Widget _buildSubRatingRow(String label, double rating) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4.0),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            flex: 4,
            child: Text(
              label.toUpperCase(),
              style: GoogleFonts.inter(
                fontSize: 10,
                fontWeight: FontWeight.w600,
                color: AppTheme.charcoalMuted,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            flex: 5,
            child: LinearProgressIndicator(
              value: rating / 5.0,
              backgroundColor: AppTheme.stone,
              color: AppTheme.charcoal,
              minHeight: 4,
            ),
          ),
          const SizedBox(width: 12),
          Text(
            rating.toStringAsFixed(1),
            style: GoogleFonts.inter(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppTheme.charcoal,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildReviewsSection() {
    if (_loadingReviews) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 24),
        child: Center(
          child: CircularProgressIndicator(color: AppTheme.primary),
        ),
      );
    }
    final avgRating = _reviewsSummary?['rating_avg']?.toDouble() ?? 0.0;
    final subAvgs = _reviewsSummary?['sub_avgs'] ?? {};

    final double cleanliness = (subAvgs['cleanliness'] ?? 0.0).toDouble();
    final double communication = (subAvgs['communication'] ?? 0.0).toDouble();
    final double checkIn = (subAvgs['check_in'] ?? 0.0).toDouble();
    final double accuracy = (subAvgs['accuracy'] ?? 0.0).toDouble();
    final double location = (subAvgs['location'] ?? 0.0).toDouble();
    final double valueRating = (subAvgs['value'] ?? 0.0).toDouble();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 32),
        Text(
          'Guest Reviews',
          style: GoogleFonts.playfairDisplay(
            fontSize: 18,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 16),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              flex: 4,
              child: Container(
                padding:
                    const EdgeInsets.symmetric(vertical: 20, horizontal: 12),
                decoration: BoxDecoration(
                  color: AppTheme.charcoal,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      avgRating.toStringAsFixed(1),
                      style: GoogleFonts.playfairDisplay(
                        fontSize: 32,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(5, (index) {
                        return Icon(
                          index < avgRating.round()
                              ? Icons.star
                              : Icons.star_border,
                          color: Colors.amber,
                          size: 12,
                        );
                      }),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'OVERALL RATING',
                      style: GoogleFonts.inter(
                        fontSize: 8,
                        fontWeight: FontWeight.w600,
                        color: Colors.white.withValues(alpha: 0.6),
                        letterSpacing: 0,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              flex: 6,
              child: Column(
                children: [
                  _buildSubRatingRow('Cleanliness', cleanliness),
                  _buildSubRatingRow('Communication', communication),
                  _buildSubRatingRow('Check In', checkIn),
                  _buildSubRatingRow('Accuracy', accuracy),
                  _buildSubRatingRow('Location', location),
                  _buildSubRatingRow('Value', valueRating),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 24),
        if (_reviewsList.isEmpty)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 36, horizontal: 24),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppTheme.border,
                width: 1.5,
              ),
            ),
            child: Column(
              children: [
                const Icon(Icons.rate_review_outlined,
                    color: AppTheme.charcoalMuted, size: 28),
                const SizedBox(height: 12),
                Text(
                  'NO REVIEWS YET. BE THE FIRST TO SHARE YOUR STAY.',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.inter(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: AppTheme.charcoalMuted,
                    letterSpacing: 0,
                  ),
                ),
              ],
            ),
          )
        else
          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: _reviewsList.length,
            separatorBuilder: (context, index) => const Divider(height: 24),
            itemBuilder: (context, index) {
              final review = _reviewsList[index];
              final dateStr = review['created_at'] != null
                  ? DateFormat('dd MMM yyyy')
                      .format(DateTime.parse(review['created_at']))
                  : '';
              final rating = (review['overall_rating'] ?? 0.0).toDouble();

              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            review['guest_display_name'] ?? 'Guest',
                            style: GoogleFonts.inter(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.charcoal,
                            ),
                          ),
                          Text(
                            dateStr,
                            style: GoogleFonts.inter(
                              fontSize: 12,
                              color: AppTheme.charcoalMuted,
                            ),
                          ),
                        ],
                      ),
                      Row(
                        children: [
                          const Icon(Icons.star, color: Colors.amber, size: 16),
                          const SizedBox(width: 4),
                          Text(
                            rating.toStringAsFixed(1),
                            style: GoogleFonts.inter(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppTheme.charcoal,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    review['comment'] ?? '',
                    style: GoogleFonts.inter(
                      fontSize: 13,
                      color: AppTheme.charcoalLight,
                      height: 1.5,
                    ),
                  ),
                  if (review['host_response'] != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppTheme.stone,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Host Response',
                            style: GoogleFonts.inter(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.charcoal,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            review['host_response'],
                            style: GoogleFonts.inter(
                              fontSize: 12,
                              color: AppTheme.charcoalLight,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
      ],
    );
  }

  Widget _buildPremiumHighlight(IconData icon, String title, String subtitle) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 20.0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            icon,
            size: 26,
            color: AppTheme.charcoal,
          ),
          const SizedBox(width: 16),
          Expanded(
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
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: AppTheme.charcoalMuted,
                    height: 1.3,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildQuickFactsGrid(PropertyModel prop, bool showPerDay) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: _buildFactTile(
                'Type',
                prop.displayCategoryLabel,
                Icons.home_work_outlined,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _buildFactTile(
                'Area',
                '${prop.areaSqft.toStringAsFixed(0)} Sqft',
                Icons.square_foot_outlined,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _buildFactTile(
                'Config',
                prop.bhkType.toUpperCase(),
                Icons.meeting_room_outlined,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _buildFactTile(
                'Starting price',
                '${CurrencyFormatter.whole(prop.customerDisplayPrice)}/${prop.pricingUnitLabel}',
                Icons.local_offer_outlined,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _buildFactTile(
                'Guest capacity',
                '${prop.maxGuests} ${prop.participantLabelUpper}',
                Icons.groups_2_outlined,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _buildFactTile(
                'Status',
                prop.status.toUpperCase(),
                Icons.verified_outlined,
              ),
            ),
          ],
        ),
        if (extraGuestsAllowed(prop)) ...[
          const SizedBox(height: 12),
          _buildFactTile(
            'Extra ${extraWord(prop)} charge',
            '${extraGuestPriceLabel(prop)} per extra ${extraWord(prop)} per ${extraUnitWord(prop)} '
                '(above ${prop.maxGuests} ${prop.isCommercial ? 'staff' : 'guests'})',
            Icons.group_add_outlined,
          ),
        ],
        const SizedBox(height: 16),
        _buildBookingInfoPanel(prop),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: () => _openPropertyMap(prop),
          icon: const Icon(Icons.map_outlined, size: 18),
          label: Text(
            'Open directions',
            style: GoogleFonts.inter(
              fontWeight: FontWeight.w600,
              fontSize: 14,
            ),
          ),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.charcoal,
            side: const BorderSide(color: AppTheme.border),
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildBookingInfoPanel(PropertyModel prop) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.primary.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.primary.withValues(alpha: 0.22)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.flash_on_rounded, color: AppTheme.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  prop.bookingModeLabel,
                  style: GoogleFonts.inter(
                    fontWeight: FontWeight.w700,
                    color: AppTheme.charcoal,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  prop.bookingModeDescription,
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: AppTheme.charcoalMuted,
                    height: 1.35,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFactTile(String label, String value, IconData icon) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: AppTheme.primary),
          const SizedBox(height: 10),
          Text(
            label.toUpperCase(),
            style: GoogleFonts.inter(
              fontSize: 10,
              fontWeight: FontWeight.w600,
              color: AppTheme.charcoalMuted,
              letterSpacing: 0,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            value,
            style: GoogleFonts.inter(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: AppTheme.charcoal,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildGuestAccessNote() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.stone,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: AppTheme.primary.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.lock_outline_rounded,
                  color: AppTheme.primary,
                  size: 18,
                ),
              ),
              const SizedBox(width: 10),
              Text(
                'Host profile stays locked',
                style: GoogleFonts.inter(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: AppTheme.charcoal,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            'Host details and direct contact are revealed only after booking confirmation and successful payment. This keeps guest and host interactions secure on X-Space360.',
            style: GoogleFonts.inter(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: AppTheme.charcoalMuted,
              height: 1.5,
            ),
          ),
        ],
      ),
    );
  }

  // ignore: unused_element
  Widget _buildAirbnbMeetHostSection(PropertyModel prop) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Meet your host',
          style: GoogleFonts.playfairDisplay(
            fontSize: 20,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 16),

        // Host Card
        Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: Colors.grey.shade200),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.02),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Row(
            children: [
              // Left Part
              Expanded(
                flex: 5,
                child: Column(
                  children: [
                    Stack(
                      children: [
                        CircleAvatar(
                          radius: 44,
                          backgroundColor: Colors.grey.shade100,
                          child: const Icon(Icons.person,
                              color: AppTheme.charcoalMuted, size: 36),
                        ),
                        Positioned(
                          bottom: 0,
                          right: 0,
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: const BoxDecoration(
                              color: Color(0xFFE61E4F),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.star_rounded,
                                color: Colors.white, size: 14),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Shivani',
                      style: GoogleFonts.playfairDisplay(
                        fontSize: 22,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.charcoal,
                      ),
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.workspace_premium,
                            size: 14, color: AppTheme.charcoal),
                        const SizedBox(width: 4),
                        Text(
                          'Superhost',
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.charcoal,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              // Divider
              Container(
                height: 100,
                width: 1,
                color: Colors.grey.shade200,
                margin: const EdgeInsets.symmetric(horizontal: 16),
              ),
              // Right Part
              Expanded(
                flex: 5,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (prop.reviewCount ?? 0).toString(),
                          style: GoogleFonts.inter(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.charcoal,
                          ),
                        ),
                        Text(
                          'Reviews',
                          style: GoogleFonts.inter(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.charcoalMuted,
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 16),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              prop.rating != null && prop.rating! > 0
                                  ? prop.rating!.toStringAsFixed(1)
                                  : '—',
                              style: GoogleFonts.inter(
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                                color: AppTheme.charcoal,
                              ),
                            ),
                            const SizedBox(width: 2),
                            const Icon(Icons.star_rounded,
                                size: 14, color: AppTheme.charcoal),
                          ],
                        ),
                        Text(
                          'Rating',
                          style: GoogleFonts.inter(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.charcoalMuted,
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 16),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '1',
                          style: GoogleFonts.inter(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.charcoal,
                          ),
                        ),
                        Text(
                          'Year hosting',
                          style: GoogleFonts.inter(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.charcoalMuted,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),

        // Host Bio details
        Row(
          children: [
            const Icon(Icons.work_outline, color: AppTheme.charcoal, size: 20),
            const SizedBox(width: 12),
            Text(
              "Shivani's work: School Director",
              style: GoogleFonts.inter(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: AppTheme.charcoal,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            const Icon(Icons.lightbulb_outline,
                color: AppTheme.charcoal, size: 20),
            const SizedBox(width: 12),
            Text(
              "My favorite: Traveling",
              style: GoogleFonts.inter(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: AppTheme.charcoal,
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),

        // Superhost Description
        Text(
          'Shivani is a Superhost',
          style: GoogleFonts.inter(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Superhosts are experienced, highly rated hosts who are committed to providing great stays for guests.',
          style: GoogleFonts.inter(
            fontSize: 13,
            color: AppTheme.charcoalMuted,
            height: 1.4,
          ),
        ),
        const SizedBox(height: 24),

        // Co-Hosts
        Text(
          'Co-Hosts',
          style: GoogleFonts.inter(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            const CircleAvatar(
              radius: 18,
              backgroundColor: AppTheme.stone,
              child:
                  Icon(Icons.person, color: AppTheme.charcoalMuted, size: 18),
            ),
            const SizedBox(width: 12),
            Text(
              'Ritesh',
              style: GoogleFonts.inter(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: AppTheme.charcoal,
              ),
            ),
          ],
        ),
        const SizedBox(height: 24),

        // Host details
        Text(
          'Host details',
          style: GoogleFonts.inter(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            color: AppTheme.charcoal,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Response rate: 100%\nResponds within an hour',
          style: GoogleFonts.inter(
            fontSize: 13,
            color: AppTheme.charcoal,
            height: 1.6,
          ),
        ),
        const SizedBox(height: 20),

        // Message Host Button
        SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            onPressed: () {
              // Message host logic
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.grey.shade100,
              foregroundColor: AppTheme.charcoal,
              elevation: 0,
              padding: const EdgeInsets.symmetric(vertical: 16),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: BorderSide(color: Colors.grey.shade300),
              ),
            ),
            child: Text(
              'Message host',
              style: GoogleFonts.inter(
                fontWeight: FontWeight.w600,
                fontSize: 15,
              ),
            ),
          ),
        ),
        const SizedBox(height: 16),

        // Warning note
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.security_rounded, size: 18, color: Colors.grey),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                'To protect your payment, never transfer money or communicate outside the X-Space360 website or app.',
                style: GoogleFonts.inter(
                  fontSize: 11,
                  color: AppTheme.charcoalMuted,
                  height: 1.4,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class LaurelWreathWidget extends StatelessWidget {
  final double rating;
  const LaurelWreathWidget({super.key, required this.rating});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        CustomPaint(
          size: const Size(24, 48),
          painter: LaurelWreathPainter(isLeft: true),
        ),
        const SizedBox(width: 16),
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              rating.toStringAsFixed(2),
              style: GoogleFonts.playfairDisplay(
                fontSize: 32,
                fontWeight: FontWeight.w600,
                color: AppTheme.charcoal,
                height: 1.1,
              ),
            ),
            const SizedBox(height: 2),
            Row(
              children: List.generate(5, (index) {
                return const Icon(
                  Icons.star_rounded,
                  color: AppTheme.charcoal,
                  size: 14,
                );
              }),
            ),
          ],
        ),
        const SizedBox(width: 16),
        CustomPaint(
          size: const Size(24, 48),
          painter: LaurelWreathPainter(isLeft: false),
        ),
      ],
    );
  }
}

class LaurelWreathPainter extends CustomPainter {
  final bool isLeft;
  LaurelWreathPainter({required this.isLeft});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = AppTheme.charcoal
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0;

    final path = Path();
    if (isLeft) {
      // Draw left curved branch
      path.moveTo(size.width, size.height);
      path.quadraticBezierTo(0, size.height * 0.7, 0, size.height * 0.2);
      path.quadraticBezierTo(0, 0, size.width * 0.4, 0);
    } else {
      // Draw right curved branch
      path.moveTo(0, size.height);
      path.quadraticBezierTo(
          size.width, size.height * 0.7, size.width, size.height * 0.2);
      path.quadraticBezierTo(size.width, 0, size.width * 0.6, 0);
    }
    canvas.drawPath(path, paint);

    // Draw small leaves along the curve
    final leafPaint = Paint()
      ..color = AppTheme.charcoal
      ..style = PaintingStyle.fill;

    if (isLeft) {
      _drawLeaf(canvas, leafPaint, Offset(size.width * 0.8, size.height * 0.85),
          -0.5);
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.4, size.height * 0.7), -0.8);
      _drawLeaf(canvas, leafPaint, Offset(size.width * 0.15, size.height * 0.5),
          -1.1);
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.1, size.height * 0.3), -1.4);
      _drawLeaf(canvas, leafPaint, Offset(size.width * 0.25, size.height * 0.1),
          -1.8);
    } else {
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.2, size.height * 0.85), 0.5);
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.6, size.height * 0.7), 0.8);
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.85, size.height * 0.5), 1.1);
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.9, size.height * 0.3), 1.4);
      _drawLeaf(
          canvas, leafPaint, Offset(size.width * 0.75, size.height * 0.1), 1.8);
    }
  }

  void _drawLeaf(Canvas canvas, Paint paint, Offset center, double rotation) {
    canvas.save();
    canvas.translate(center.dx, center.dy);
    canvas.rotate(rotation);
    canvas.drawOval(
        Rect.fromCenter(center: Offset.zero, width: 14, height: 6), paint);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _ShareActionTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _ShareActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: AppTheme.primary.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: AppTheme.primary, size: 22),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: GoogleFonts.inter(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: AppTheme.charcoal,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      color: AppTheme.charcoalMuted,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded,
                color: AppTheme.charcoalMuted),
          ],
        ),
      ),
    );
  }
}

class _PropertyImageGalleryDialog extends StatefulWidget {
  final List<String> images;
  final int initialIndex;

  const _PropertyImageGalleryDialog({
    required this.images,
    required this.initialIndex,
  });

  @override
  State<_PropertyImageGalleryDialog> createState() =>
      _PropertyImageGalleryDialogState();
}

class _PropertyImageGalleryDialogState
    extends State<_PropertyImageGalleryDialog> {
  late final PageController _controller;
  late int _currentIndex;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex;
    _controller = PageController(initialPage: widget.initialIndex);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                children: [
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close, color: Colors.white),
                  ),
                  const Spacer(),
                  Text(
                    '${_currentIndex + 1} / ${widget.images.length}',
                    style: GoogleFonts.inter(
                      color: Colors.white,
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _controller,
                onPageChanged: (index) {
                  setState(() {
                    _currentIndex = index;
                  });
                },
                itemCount: widget.images.length,
                itemBuilder: (context, index) {
                  return InteractiveViewer(
                    minScale: 1,
                    maxScale: 4,
                    child: Center(
                      child: PropertyImage(
                        imageUrl: widget.images[index],
                        fit: BoxFit.contain,
                        semanticLabel: 'Property gallery image',
                      ),
                    ),
                  );
                },
              ),
            ),
            if (widget.images.length > 1)
              Container(
                height: 92,
                padding: const EdgeInsets.only(bottom: 14, left: 12, right: 12),
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: widget.images.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                  itemBuilder: (context, index) {
                    final isActive = index == _currentIndex;
                    return GestureDetector(
                      onTap: () {
                        _controller.animateToPage(
                          index,
                          duration: const Duration(milliseconds: 240),
                          curve: Curves.easeOut,
                        );
                      },
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 200),
                        width: 72,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: isActive
                                ? AppTheme.primary
                                : Colors.white.withValues(alpha: 0.25),
                            width: isActive ? 2 : 1,
                          ),
                        ),
                        clipBehavior: Clip.antiAlias,
                        child: PropertyImage(
                          imageUrl: widget.images[index],
                          fit: BoxFit.cover,
                          semanticLabel: 'Property gallery thumbnail',
                        ),
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _MapHomeMarker extends StatelessWidget {
  const _MapHomeMarker();

  @override
  Widget build(BuildContext context) {
    return Stack(
      alignment: Alignment.center,
      children: [
        Transform.translate(
          offset: const Offset(0, 34),
          child: Container(
            width: 18,
            height: 18,
            decoration: const BoxDecoration(
              color: Color(0xFF202020),
              shape: BoxShape.circle,
            ),
          ),
        ),
        Container(
          width: 74,
          height: 74,
          decoration: BoxDecoration(
            color: const Color(0xFF202020),
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.22),
                blurRadius: 18,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: const Icon(
            Icons.home_rounded,
            color: Colors.white,
            size: 36,
          ),
        ),
      ],
    );
  }
}

class _ImageSliderArrow extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;

  const _ImageSliderArrow({
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.92),
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.16),
                blurRadius: 12,
                offset: const Offset(0, 5),
              ),
            ],
          ),
          child: Icon(icon, color: AppTheme.charcoal, size: 26),
        ),
      ),
    );
  }
}

class _ImageSliderDots extends StatelessWidget {
  final int count;
  final int activeIndex;
  final ValueChanged<int> onTap;

  const _ImageSliderDots({
    required this.count,
    required this.activeIndex,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final visibleCount = count > 8 ? 8 : count;
    final start = count <= 8
        ? 0
        : (activeIndex - 3).clamp(0, count - visibleCount).toInt();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.28),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: List.generate(visibleCount, (offset) {
          final index = start + offset;
          final isActive = index == activeIndex;
          return GestureDetector(
            onTap: () => onTap(index),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              margin: const EdgeInsets.symmetric(horizontal: 3),
              width: isActive ? 18 : 7,
              height: 7,
              decoration: BoxDecoration(
                color: isActive
                    ? AppTheme.primary
                    : Colors.white.withValues(alpha: 0.82),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          );
        }),
      ),
    );
  }
}

class _SoftMapPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final land = Paint()..color = const Color(0xFFF7F7F7);
    canvas.drawRect(Offset.zero & size, land);

    final blockPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.30)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.0;

    for (double x = -40; x < size.width + 60; x += 42) {
      final path = Path()
        ..moveTo(x, 0)
        ..cubicTo(x + 12, size.height * 0.25, x - 18, size.height * 0.55,
            x + 16, size.height);
      canvas.drawPath(path, blockPaint);
    }

    for (double y = 18; y < size.height; y += 38) {
      final path = Path()
        ..moveTo(0, y)
        ..cubicTo(size.width * 0.25, y - 16, size.width * 0.6, y + 18,
            size.width, y - 8);
      canvas.drawPath(path, blockPaint);
    }

    final mainRoad = Paint()
      ..color = const Color(0xFFE1C987).withValues(alpha: 0.45)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..strokeCap = StrokeCap.round;
    final roadPath = Path()
      ..moveTo(-20, size.height * 0.66)
      ..cubicTo(size.width * 0.28, size.height * 0.54, size.width * 0.55,
          size.height * 0.73, size.width + 20, size.height * 0.58);
    canvas.drawPath(roadPath, mainRoad);

    final minorRoad = Paint()
      ..color = Colors.white.withValues(alpha: 0.62)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    for (final offset in [0.22, 0.42, 0.82]) {
      final path = Path()
        ..moveTo(size.width * offset, -10)
        ..quadraticBezierTo(size.width * (offset + 0.08), size.height * 0.45,
            size.width * (offset - 0.02), size.height + 10);
      canvas.drawPath(path, minorRoad);
    }

    final labelStyle = TextStyle(
      color: const Color(0xFFAAA49B).withValues(alpha: 0.65),
      fontSize: 18,
      fontWeight: FontWeight.w700,
    );
    _drawRotatedText(
        canvas, 'Main Road', Offset(size.width * 0.34, 76), -1.22, labelStyle);
    _drawRotatedText(canvas, 'University Road',
        Offset(size.width * 0.58, size.height * 0.36), 0.72, labelStyle);

    final placePaint = Paint()..color = const Color(0xFFF5C04A);
    canvas.drawCircle(
        Offset(size.width * 0.32, size.height * 0.72), 13, placePaint);
    final iconPainter = TextPainter(
      text: TextSpan(
        text: 'R',
        style: TextStyle(
          color: Colors.white.withValues(alpha: 0.95),
          fontSize: 13,
          fontWeight: FontWeight.w700,
        ),
      ),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    iconPainter.paint(
      canvas,
      Offset(size.width * 0.32 - iconPainter.width / 2,
          size.height * 0.72 - iconPainter.height / 2),
    );

    final attribution = TextPainter(
      text: TextSpan(
        text: 'Map',
        style: TextStyle(
          color: const Color(0xFF5E5A52).withValues(alpha: 0.42),
          fontSize: 26,
          fontWeight: FontWeight.w700,
        ),
      ),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    attribution.paint(canvas, Offset(18, size.height - 42));
  }

  void _drawRotatedText(
    Canvas canvas,
    String text,
    Offset offset,
    double angle,
    TextStyle style,
  ) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: style),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    canvas.save();
    canvas.translate(offset.dx, offset.dy);
    canvas.rotate(angle);
    painter.paint(canvas, Offset.zero);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
