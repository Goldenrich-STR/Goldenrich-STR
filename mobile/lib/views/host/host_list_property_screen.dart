import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'package:geolocator/geolocator.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import '../../providers/property_provider.dart';
import '../../providers/auth_provider.dart';
import '../../theme.dart';
import '../../models/property_model.dart';
import '../../config.dart';
import '../../services/api_service.dart';
import '../../services/media_upload.dart';

class HostListPropertyScreen extends StatefulWidget {
  final PropertyModel? property;
  const HostListPropertyScreen({super.key, this.property});

  @override
  State<HostListPropertyScreen> createState() => _HostListPropertyScreenState();
}

class _HostListPropertyScreenState extends State<HostListPropertyScreen> {
  late final Razorpay _razorpay;
  int _currentStep = 0;
  final _formKey = GlobalKey<FormState>();
  Timer? _draftPersistDebounce;

  // Step 1: Basics
  final _titleController = TextEditingController();
  final _descController = TextEditingController();
  String _category = 'residential';
  String _propertyType = 'apartment';
  String _bhkType = '2bhk';
  final _areaController = TextEditingController();
  final _bedroomsController = TextEditingController();
  final _bathroomsController = TextEditingController();
  final _maxGuestsController = TextEditingController(text: '6');

  // Step 2: Location
  final _addressController = TextEditingController();
  final _cityController = TextEditingController();
  final _stateController = TextEditingController();
  final _pincodeController = TextEditingController();
  final _mapsUrlController = TextEditingController();
  double? _latitude;
  double? _longitude;
  double? _shownLatitude; // value currently written in the text field
  double? _shownLongitude;
  final _latController = TextEditingController();
  final _lngController = TextEditingController();
  Timer? _nearbyDebounce;
  List<String> _localities = [];
  String? _pincodeError;
  bool _fetchingPincode = false;

  // Step 3: Pricing & Rules
  final _priceController = TextEditingController();
  final _extraGuestPriceController = TextEditingController();
  final _perPersonPriceController = TextEditingController();
  String _foodType = 'both';
  bool _hasVeg = true;
  bool _hasNonVeg = true;
  int? _storedGuestSize;
  final _vegPriceController = TextEditingController();
  final _nonVegPriceController = TextEditingController();

  final List<PackageItem> _vegPackageItems = [
    PackageItem(name: 'Chaat Counter', count: 0),
    PackageItem(name: 'Welcome Drinks', count: 0),
    PackageItem(name: 'Soups', count: 0),
    PackageItem(name: 'Veg Starter', count: 0),
    PackageItem(name: 'Veg Main Courses', count: 0),
    PackageItem(name: 'Salads', count: 0),
    PackageItem(name: 'Raita', count: 0),
    PackageItem(name: 'Dal', count: 0),
    PackageItem(name: 'Rice/Biryani', count: 0),
    PackageItem(name: 'Assorted Breads/Rotis', count: 0),
    PackageItem(name: 'Desserts', count: 0),
  ];

  final List<PackageItem> _nonVegPackageItems = [
    PackageItem(name: 'Chaat Counter', count: 0),
    PackageItem(name: 'Welcome Drinks', count: 0),
    PackageItem(name: 'Soups', count: 0),
    PackageItem(name: 'Veg Starter', count: 0),
    PackageItem(name: 'Non-Veg Starter', count: 0),
    PackageItem(name: 'Veg Main Courses', count: 0),
    PackageItem(name: 'Salads', count: 0),
    PackageItem(name: 'Non-Veg Main Courses', count: 0),
    PackageItem(name: 'Raita', count: 0),
    PackageItem(name: 'Dal', count: 0),
    PackageItem(name: 'Rice/Biryani', count: 0),
    PackageItem(name: 'Assorted Breads/Rotis', count: 0),
    PackageItem(name: 'Desserts', count: 0),
  ];

  final _minStayController = TextEditingController(text: '1');
  final List<TextEditingController> _rulesControllers = [];
  String _pricingCycle = 'day';
  final _rulesController = TextEditingController();
  bool _petFriendly = false;
  bool _smokingAllowed = false;
  bool _hasCook = false;
  final _cookPriceController = TextEditingController();
  bool _hasSelfCook = false;
  bool _hasTaxi = false;

  // Units, booking mode and times: the same fields the website's listing form has
  bool _hasUnits = false;
  final List<_UnitDraft> _units = [];
  bool _instantBooking = false;
  String _checkInTime = '12:00';
  String _checkOutTime = '11:00';
  static const List<String> _unitTiers = ['standard', 'deluxe', 'premium'];

  // Step 4: Amenities
  final List<String> _selectedAmenities = [];
  final _customAmenityController = TextEditingController();

  // Step 4: Event Venue specific policies & details
  final Map<String, dynamic> _venuePolicies = {
    'timings_morning_start': '',
    'timings_morning_end': '',
    'timings_afternoon_start': '',
    'timings_afternoon_end': '',
    'timings_evening_start': '',
    'timings_evening_end': '',
    'rooms_available': false,
    'rooms_count': '',
    'room_price': '',
    'food_venue': false,
    'food_outside': false,
    'food_nonveg': false,
    'decor_venue': false,
    'decor_outside': false,
    'alcohol_allowed': false,
    'alcohol_outside': false,
    'parking_valet': false,
    'parking_space': '',
    'changing_room_ac': false,
    'other_music': false,
    'other_ac': false,
    'other_baarat': false,
    'other_firecrackers': false,
    'other_hawan': false,
    'other_overnight': false,
  };

  final _taxesController = TextEditingController(text: '18.00');
  final _advanceController = TextEditingController(text: '20');
  final _roomsCountController = TextEditingController();
  final _roomPriceController = TextEditingController();
  final _parkingSpaceController = TextEditingController();

  // Step 5: Photos & Videos
  final List<String> _uploadedImages = [];
  bool _isUploadingPhoto = false;
  String? _videoUrl;
  bool _isUploadingVideo = false;
  final _youtubeShortController = TextEditingController();
  final _youtubeLongController = TextEditingController();

  bool _isSubmitting = false;
  bool _isGeneratingAI = false;
  bool _isDetectingLocation = false;
  bool _isParsingMapsUrl = false;
  bool _isLoadingSubscriptionOptions = false;
  List<dynamic> _subscriptionPlans = [];
  List<dynamic> _subscriptionCoupons = [];
  String? _selectedSubscriptionPlanId;
  String? _appliedSubscriptionCouponCode;
  double _subscriptionDiscountAmount = 0.0;
  double? _subscriptionPayableAmount;
  double? _subscriptionTaxAmount;
  String _subscriptionCouponError = '';
  final _subscriptionCouponController = TextEditingController();
  bool _paidNow = false; // paid in this session, so never charge twice
  final Set<String> _expandedSubscriptionDescriptions = {};
  String? _pendingPaymentPropertyId;
  String? _pendingPaymentSubscriptionId;
  String? _pendingPaymentOrderId;

  final List<Map<String, dynamic>> _stepHeaders = [
    {'title': 'Basics', 'icon': Icons.info_outline},
    {'title': 'Location', 'icon': Icons.map_outlined},
    {'title': 'Pricing & Rules', 'icon': Icons.monetization_on_outlined},
    {'title': 'Amenities', 'icon': Icons.room_service_outlined},
    {'title': 'Photos', 'icon': Icons.image_outlined},
    {'title': 'Subscription', 'icon': Icons.workspace_premium_outlined},
    {'title': 'Review & Pay', 'icon': Icons.check_circle_outline},
  ];

  final Map<String, List<Map<String, String>>> _propertyTypesByCategory = {
    'residential': [
      {'value': 'apartment', 'label': 'Apartment'},
      {'value': 'villa', 'label': 'Villa'},
      {'value': 'homestay', 'label': 'Homestay'},
      {'value': 'bungalow', 'label': 'Bungalow'},
      {'value': 'studio', 'label': 'Studio'},
      {'value': 'independent_house', 'label': 'Private House'},
      {'value': 'farmhouse', 'label': 'Farmhouse'},
    ],
    'commercial': [
      {'value': 'private_office', 'label': 'Private Office'},
      {'value': 'co_working', 'label': 'Co-working'},
      {'value': 'meeting_room', 'label': 'Meeting Room'},
      {'value': 'conference_room', 'label': 'Conference Room'},
      {'value': 'shop', 'label': 'Shop/Showroom'},
      {'value': 'warehouse', 'label': 'Warehouse'},
    ],
    'event_venue': [
      {'value': 'banquet_hall', 'label': 'Banquet'},
      {'value': 'hotel_ballroom', 'label': 'Hotel Ballroom'},
      {'value': 'wedding_venue', 'label': 'Wedding Venue'},
    ]
  };

  final Map<String, List<Map<String, String>>> _bhkTypesByCategory = {
    'residential': [
      {'value': 'studio', 'label': 'Studio'},
      {'value': '1bhk', 'label': '1 BHK'},
      {'value': '2bhk', 'label': '2 BHK'},
      {'value': '3bhk', 'label': '3 BHK'},
      {'value': '4bhk', 'label': '4 BHK'},
      {'value': '5bhk', 'label': '5+ BHK'},
    ],
    'commercial': [
      {'value': 'small', 'label': 'Small (under 500 sqft)'},
      {'value': 'medium', 'label': 'Medium (500-2000 sqft)'},
      {'value': 'large', 'label': 'Large (2000-5000 sqft)'},
      {'value': 'extra_large', 'label': 'Extra Large (5000+ sqft)'},
      {'value': 'custom', 'label': 'Custom Size'},
    ],
    'event_venue': [
      {'value': 'small_event', 'label': 'Mini (up to 50 guests)'},
      {'value': 'medium_event', 'label': 'Standard (50-200 guests)'},
      {'value': 'large_event', 'label': 'Grand (200-500 guests)'},
      {'value': 'mega_event', 'label': 'Mega (500+ guests)'},
    ]
  };

  /// Values older app versions saved; the website uses the right-hand side.
  static const Map<String, String> _legacyAmenities = {
    'enterprise_wifi': 'wifi',
    'central_ac': 'ac',
    'business_parking': 'parking',
    'printer_scanner': 'printer',
    'coffee_station': 'coffee',
    'executive_restrooms': 'restrooms',
    'dedicated_workstations': 'workspace',
    'projector_screen': 'projector',
    'collaboration_whiteboards': 'whiteboard',
    'generator_backup': 'power_backup',
    'guest_wifi': 'wifi',
    'banquet_ac': 'ac',
    'valet_parking': 'parking',
    'sound_av': 'av_system',
    'prep_kitchen': 'catering',
    'bar_lounge': 'bar',
  };

  List<Map<String, dynamic>> _getAmenitiesForCategory(String category) {
    if (category == 'commercial') {
      return [
        {
          'value': 'wifi',
          'label': 'Enterprise High-speed WiFi',
          'icon': Icons.wifi
        },
        {
          'value': 'ac',
          'label': 'Centralized AC / Air Conditioning',
          'icon': Icons.ac_unit
        },
        {
          'value': 'parking',
          'label': 'Reserved Business Parking',
          'icon': Icons.local_parking
        },
        {
          'value': 'printer',
          'label': 'High-speed Printer & Scanner',
          'icon': Icons.print
        },
        {
          'value': 'coffee',
          'label': 'Coffee & Tea Station',
          'icon': Icons.coffee
        },
        {
          'value': 'restrooms',
          'label': 'Executive Restrooms',
          'icon': Icons.wc
        },
        {
          'value': 'workspace',
          'label': 'Dedicated Workstations',
          'icon': Icons.computer
        },
        {
          'value': 'projector',
          'label': 'HD Projector & Screen',
          'icon': Icons.videocam
        },
        {
          'value': 'whiteboard',
          'label': 'Collaboration Whiteboards',
          'icon': Icons.developer_board
        },
        {
          'value': 'power_backup',
          'label': '24/7 Power Generator Backup',
          'icon': Icons.power
        },
      ];
    } else if (category == 'event_venue') {
      return [
        {
          'value': 'wifi',
          'label': 'High-capacity Guest WiFi',
          'icon': Icons.wifi
        },
        {
          'value': 'ac',
          'label': 'Banquet Hall AC',
          'icon': Icons.ac_unit
        },
        {
          'value': 'parking',
          'label': 'Valet & Guest Parking',
          'icon': Icons.local_parking
        },
        {
          'value': 'av_system',
          'label': 'Professional Sound & AV System',
          'icon': Icons.volume_up
        },
        {
          'value': 'stage',
          'label': 'Performance Stage / Podium',
          'icon': Icons.mic
        },
        {
          'value': 'catering',
          'label': 'Catering Prep Kitchen',
          'icon': Icons.kitchen
        },
        {
          'value': 'bar',
          'label': 'Premium Bar Lounge Setup',
          'icon': Icons.local_bar
        },
        {
          'value': 'rooftop',
          'label': 'Scenic Rooftop Access',
          'icon': Icons.roofing
        },
        {
          'value': 'changing_rooms',
          'label': 'VIP/Green Changing Rooms',
          'icon': Icons.meeting_room
        },
        {
          'value': 'security',
          'label': 'Professional Event Security',
          'icon': Icons.security
        },
      ];
    } else {
      return [
        {'value': 'wifi', 'label': 'WiFi', 'icon': Icons.wifi},
        {'value': 'ac', 'label': 'Air Conditioning', 'icon': Icons.ac_unit},
        {
          'value': 'parking',
          'label': 'Parking Space',
          'icon': Icons.local_parking
        },
        {
          'value': 'kitchen',
          'label': 'Fully-Equipped Kitchen',
          'icon': Icons.kitchen
        },
        {
          'value': 'gym',
          'label': 'Fitness Center/Gym',
          'icon': Icons.fitness_center
        },
        {'value': 'tv', 'label': 'Smart TV', 'icon': Icons.tv},
        {
          'value': 'washer',
          'label': 'Washing Machine',
          'icon': Icons.local_laundry_service
        },
        {
          'value': 'heating',
          'label': 'Heating System',
          'icon': Icons.thermostat
        },
        {
          'value': 'fireplace',
          'label': 'Indoor Fireplace',
          'icon': Icons.fireplace
        },
        {'value': 'live_music', 'label': 'Live Music', 'icon': Icons.music_note},
        {'value': 'food_court', 'label': 'Food Court Available', 'icon': Icons.restaurant},
        {'value': 'birthday_celebration', 'label': 'Birthday Celebration', 'icon': Icons.cake},
        {'value': 'indoor_games', 'label': 'Indoor Games', 'icon': Icons.sports_esports},
      ];
    }
  }

  String? _createdPropertyId;

  // same merge as the website: default items, then the saved counts and names
  void _loadPackageCounts(List<Map<String, dynamic>> packages, String type,
      List<PackageItem> items) {
    for (final package in packages) {
      if (package['type'] != type || package['items'] is! Map) continue;
      (package['items'] as Map).forEach((name, count) {
        final value = int.tryParse('$count') ?? 0;
        final index = items.indexWhere((i) => i.name == '$name');
        if (index >= 0) {
          items[index].count = value;
        } else {
          items.add(PackageItem(name: '$name', count: value));
        }
      });
    }
  }

  String get _draftStorageKey {
    final auth = Provider.of<AuthProvider>(context, listen: false);
    final userId = auth.currentUser?.userId ?? 'anonymous';
    final propertyId = widget.property?.propertyId ?? _createdPropertyId;
    return propertyId != null
        ? 'host_list_property_draft_edit_$propertyId'
        : 'host_list_property_draft_new_$userId';
  }

  @override
  void initState() {
    super.initState();
    _razorpay = Razorpay();
    _razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, _handleRazorpaySuccess);
    _razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, _handleRazorpayError);
    _razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, _handleExternalWallet);

    _loadListingPolicy();

    if (widget.property != null) {
      final p = widget.property!;
      _nearbyPlaces = List<String>.from(p.nearbyPlaces);
      _createdPropertyId = p.propertyId;
      _titleController.text = p.title;
      _descController.text = p.description;
      _category = p.category;
      _propertyType = p.propertyType;
      _bhkType = p.bhkType;
      _areaController.text = p.areaSqft.toString();
      _bedroomsController.text = p.bedrooms?.toString() ?? '';
      _bathroomsController.text = p.bathrooms?.toString() ?? '';
      _storedGuestSize = p.guestSize;
      _perPersonPriceController.text = p.perPersonPrice?.toString() ?? '';
      _foodType = p.foodType ??
          (p.vegPrice != null && p.nonVegPrice == null
              ? 'veg'
              : p.nonVegPrice != null && p.vegPrice == null
                  ? 'non_veg'
                  : 'both');
      _hasVeg = _foodType != 'non_veg';
      _hasNonVeg = _foodType != 'veg';
      _maxGuestsController.text = p.maxGuests.toString();
      _addressController.text = p.address;
      _cityController.text = p.city;
      _stateController.text = p.state;
      _pincodeController.text = p.pinCode;
      // the model reads a missing location as 0,0
      if (p.latitude != 0 || p.longitude != 0) {
        _latitude = p.latitude;
        _longitude = p.longitude;
      }
      _priceController.text =
          (p.basePricePerNight ?? p.pricePerNight).toString();
      if (p.extraGuestPrice != null) {
        _extraGuestPriceController.text = p.extraGuestPrice.toString();
      }
      _videoUrl = p.videoUrl;
      _youtubeShortController.text = p.youtubeShortUrl ?? '';
      _youtubeLongController.text = p.youtubeLongUrl ?? '';

      _selectedAmenities
          .addAll(p.amenities.map((a) => _legacyAmenities[a] ?? a).toSet());
      // keep each photo's category tag ("...jpg#Bedroom") so saving does not wipe it
      _uploadedImages
          .addAll(p.taggedImages.isNotEmpty ? p.taggedImages : p.images);
      _petFriendly = p.petFriendly;
      _smokingAllowed = p.smokingAllowed;
      _pricingCycle = p.pricingCycle;
      _minStayController.text = p.minimumStayDays.toString();
      _mapsUrlController.text = p.googleMapsUrl ?? '';
      _loadPackageCounts(p.packages, 'veg', _vegPackageItems);
      _loadPackageCounts(p.packages, 'non_veg', _nonVegPackageItems);
      _instantBooking = p.isInstantBook;
      _checkInTime = p.checkInTime;
      _checkOutTime = p.checkOutTime;
      _hasUnits = p.hasUnits && p.units.isNotEmpty;
      for (final u in p.units) {
        _units.add(_UnitDraft.fromUnit(u));
      }
      _hasCook = p.hasCook;
      if (p.cookPrice != null)
        _cookPriceController.text = p.cookPrice.toString();
      _hasSelfCook = p.hasSelfCook;
      _hasTaxi = p.hasTaxi;

      if (p.vegPrice != null) _vegPriceController.text = p.vegPrice.toString();
      if (p.nonVegPrice != null)
        _nonVegPriceController.text = p.nonVegPrice.toString();

      if (!_propertyTypesByCategory.containsKey(_category)) {
        _category = 'residential';
      }
      void keepStored(List<Map<String, String>> options, String value) {
        if (value.isEmpty || options.any((o) => o['value'] == value)) return;
        options.add({'value': value, 'label': value.replaceAll('_', ' ')});
      }

      keepStored(_propertyTypesByCategory[_category]!, _propertyType);
      keepStored(_bhkTypesByCategory[_category]!, _bhkType);

      if (p.houseRules != null && p.houseRules!.isNotEmpty) {
        if (_category == 'event_venue') {
          try {
            final Map<String, dynamic> decoded = jsonDecode(p.houseRules!);
            _venuePolicies.addAll(decoded);
            _taxesController.text = _venuePolicies['taxes'] ?? '18.00';
            _advanceController.text = _venuePolicies['advance'] ?? '20';
            _roomsCountController.text = _venuePolicies['rooms_count'] ?? '';
            _roomPriceController.text = _venuePolicies['room_price'] ?? '';
            _parkingSpaceController.text =
                _venuePolicies['parking_space'] ?? '';
          } catch (e) {
            // Fallback
            _rulesControllers.add(TextEditingController(text: p.houseRules));
          }
        } else {
          final rules = p.houseRules!.split('\n');
          for (final rule in rules) {
            if (rule.trim().isNotEmpty) {
              _rulesControllers.add(TextEditingController(text: rule));
            }
          }
        }
      }
    }

    if (_rulesControllers.isEmpty) {
      _rulesControllers.add(TextEditingController());
    }
    _attachDraftListeners();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _restoreDraft();
    });
  }

  @override
  void setState(VoidCallback fn) {
    if (!mounted) return;
    super.setState(fn);
    _persistDraftDebounced();
  }

  @override
  void dispose() {
    _draftPersistDebounce?.cancel();
    _nearbyDebounce?.cancel();
    _latController.dispose();
    _lngController.dispose();
    _razorpay.clear();
    _titleController.dispose();
    _descController.dispose();
    _areaController.dispose();
    _bedroomsController.dispose();
    _bathroomsController.dispose();
    _perPersonPriceController.dispose();
    _maxGuestsController.dispose();
    _addressController.dispose();
    _cityController.dispose();
    _stateController.dispose();
    _pincodeController.dispose();
    _mapsUrlController.dispose();
    _priceController.dispose();
    _minStayController.dispose();
    _rulesController.dispose();
    _vegPriceController.dispose();
    _nonVegPriceController.dispose();
    _taxesController.dispose();
    _advanceController.dispose();
    _roomsCountController.dispose();
    _roomPriceController.dispose();
    _parkingSpaceController.dispose();
    _youtubeShortController.dispose();
    _youtubeLongController.dispose();
    _cookPriceController.dispose();
    _extraGuestPriceController.dispose();
    _subscriptionCouponController.dispose();
    _customAmenityController.dispose();
    for (final unit in _units) {
      unit.dispose();
    }
    for (final controller in _rulesControllers) {
      controller.dispose();
    }
    super.dispose();
  }

  void _attachDraftListeners() {
    final controllers = [
      _titleController,
      _descController,
      _areaController,
      _bedroomsController,
      _bathroomsController,
      _perPersonPriceController,
      _maxGuestsController,
      _addressController,
      _cityController,
      _stateController,
      _pincodeController,
      _mapsUrlController,
      _priceController,
      _extraGuestPriceController,
      _vegPriceController,
      _nonVegPriceController,
      _minStayController,
      _rulesController,
      _taxesController,
      _advanceController,
      _roomsCountController,
      _roomPriceController,
      _parkingSpaceController,
      _youtubeShortController,
      _youtubeLongController,
      _cookPriceController,
      _subscriptionCouponController,
    ];
    for (final controller in controllers) {
      controller.addListener(_persistDraftDebounced);
    }
  }

  Map<String, dynamic> _buildDraftData() {
    return {
      'currentStep': _currentStep,
      'title': _titleController.text,
      'description': _descController.text,
      'category': _category,
      'propertyType': _propertyType,
      'bhkType': _bhkType,
      'area': _areaController.text,
      'bedrooms': _bedroomsController.text,
      'bathrooms': _bathroomsController.text,
      'perPersonPrice': _perPersonPriceController.text,
      'foodType': _foodType,
      'hasVeg': _hasVeg,
      'hasNonVeg': _hasNonVeg,
      'maxGuests': _maxGuestsController.text,
      'address': _addressController.text,
      'city': _cityController.text,
      'state': _stateController.text,
      'pincode': _pincodeController.text,
      'mapsUrl': _mapsUrlController.text,
      'latitude': _latitude,
      'longitude': _longitude,
      'price': _priceController.text,
      'extraGuestPrice': _extraGuestPriceController.text,
      'vegPrice': _vegPriceController.text,
      'nonVegPrice': _nonVegPriceController.text,
      'minStay': _minStayController.text,
      'pricingCycle': _pricingCycle,
      'petFriendly': _petFriendly,
      'smokingAllowed': _smokingAllowed,
      'instantBooking': _instantBooking,
      'checkInTime': _checkInTime,
      'checkOutTime': _checkOutTime,
      'hasUnits': _hasUnits,
      'units': _units
          .map((u) => {
                'id': u.unitId,
                'name': u.name.text,
                'area': u.area.text,
                'guests': u.guests.text,
                'price': u.price.text,
                'bhk': u.bhk,
                'tier': u.tier,
                'images': u.images,
              })
          .toList(),
      'hasCook': _hasCook,
      'cookPrice': _cookPriceController.text,
      'hasSelfCook': _hasSelfCook,
      'hasTaxi': _hasTaxi,
      'selectedAmenities': _selectedAmenities,
      'venuePolicies': _venuePolicies,
      'taxes': _taxesController.text,
      'advance': _advanceController.text,
      'roomsCount': _roomsCountController.text,
      'roomPrice': _roomPriceController.text,
      'parkingSpace': _parkingSpaceController.text,
      'uploadedImages': _uploadedImages,
      'videoUrl': _videoUrl,
      'youtubeShort': _youtubeShortController.text,
      'youtubeLong': _youtubeLongController.text,
      'rules': _rulesControllers.map((controller) => controller.text).toList(),
      'selectedSubscriptionPlanId': _selectedSubscriptionPlanId,
      'vegPackageItems': _vegPackageItems
          .map((item) => {'name': item.name, 'count': item.count})
          .toList(),
      'nonVegPackageItems': _nonVegPackageItems
          .map((item) => {'name': item.name, 'count': item.count})
          .toList(),
    };
  }

  Future<void> _restoreDraft() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_draftStorageKey);
    if (raw == null || raw.isEmpty) return;

    try {
      final draft = jsonDecode(raw) as Map<String, dynamic>;
      if (!mounted) return;
      super.setState(() {
        _currentStep = draft['currentStep'] ?? _currentStep;
        _titleController.text = draft['title'] ?? _titleController.text;
        _descController.text = draft['description'] ?? _descController.text;
        _category = draft['category'] ?? _category;
        _propertyType = draft['propertyType'] ?? _propertyType;
        _bhkType = draft['bhkType'] ?? _bhkType;
        _areaController.text = draft['area'] ?? _areaController.text;
        _bedroomsController.text = draft['bedrooms'] ?? _bedroomsController.text;
        _bathroomsController.text =
            draft['bathrooms'] ?? _bathroomsController.text;
        _perPersonPriceController.text =
            draft['perPersonPrice'] ?? _perPersonPriceController.text;
        _foodType = draft['foodType'] ?? _foodType;
        _hasVeg = draft['hasVeg'] ?? _hasVeg;
        _hasNonVeg = draft['hasNonVeg'] ?? _hasNonVeg;
        _maxGuestsController.text =
            draft['maxGuests'] ?? _maxGuestsController.text;
        _addressController.text = draft['address'] ?? _addressController.text;
        _cityController.text = draft['city'] ?? _cityController.text;
        _stateController.text = draft['state'] ?? _stateController.text;
        _pincodeController.text = draft['pincode'] ?? _pincodeController.text;
        _mapsUrlController.text = draft['mapsUrl'] ?? _mapsUrlController.text;
        // older app drafts stored Mumbai when no location was chosen
        if (draft['latitude'] != 19.0760 || draft['longitude'] != 72.8777) {
          _latitude = (draft['latitude'] as num?)?.toDouble() ?? _latitude;
          _longitude = (draft['longitude'] as num?)?.toDouble() ?? _longitude;
        }
        _priceController.text = draft['price'] ?? _priceController.text;
        _extraGuestPriceController.text =
            draft['extraGuestPrice'] ?? _extraGuestPriceController.text;
        _vegPriceController.text =
            draft['vegPrice'] ?? _vegPriceController.text;
        _nonVegPriceController.text =
            draft['nonVegPrice'] ?? _nonVegPriceController.text;
        _minStayController.text = draft['minStay'] ?? _minStayController.text;
        _pricingCycle = draft['pricingCycle'] ?? _pricingCycle;
        _petFriendly = draft['petFriendly'] ?? _petFriendly;
        _smokingAllowed = draft['smokingAllowed'] ?? _smokingAllowed;
        _instantBooking = draft['instantBooking'] ?? _instantBooking;
        _checkInTime = draft['checkInTime'] ?? _checkInTime;
        _checkOutTime = draft['checkOutTime'] ?? _checkOutTime;
        _hasUnits = draft['hasUnits'] ?? _hasUnits;
        final savedUnits = draft['units'];
        if (savedUnits is List && savedUnits.isNotEmpty) {
          for (final u in _units) {
            u.dispose();
          }
          _units
            ..clear()
            ..addAll(savedUnits.whereType<Map>().map((m) => _UnitDraft(
                  unitId: (m['id'] ?? '').toString(),
                  name: (m['name'] ?? '').toString(),
                  area: (m['area'] ?? '').toString(),
                  guests: (m['guests'] ?? '2').toString(),
                  price: (m['price'] ?? '').toString(),
                  bhk: (m['bhk'] ?? '').toString(),
                  tier: (m['tier'] ?? 'standard').toString(),
                  images: ((m['images'] as List?) ?? const [])
                      .map((e) => e.toString())
                      .toList(),
                )));
        }
        _hasCook = draft['hasCook'] ?? _hasCook;
        _cookPriceController.text =
            draft['cookPrice'] ?? _cookPriceController.text;
        _hasSelfCook = draft['hasSelfCook'] ?? _hasSelfCook;
        _hasTaxi = draft['hasTaxi'] ?? _hasTaxi;
        _selectedAmenities
          ..clear()
          ..addAll(List<String>.from(draft['selectedAmenities'] ?? const []));
        _uploadedImages
          ..clear()
          ..addAll(List<String>.from(draft['uploadedImages'] ?? const []));
        _videoUrl = draft['videoUrl'] ?? _videoUrl;
        _youtubeShortController.text =
            draft['youtubeShort'] ?? _youtubeShortController.text;
        _youtubeLongController.text =
            draft['youtubeLong'] ?? _youtubeLongController.text;
        _selectedSubscriptionPlanId =
            draft['selectedSubscriptionPlanId'] ?? _selectedSubscriptionPlanId;
        final venuePolicies = draft['venuePolicies'];
        if (venuePolicies is Map<String, dynamic>) {
          _venuePolicies.addAll(venuePolicies);
        }
        _taxesController.text = draft['taxes'] ?? _taxesController.text;
        _advanceController.text = draft['advance'] ?? _advanceController.text;
        _roomsCountController.text =
            draft['roomsCount'] ?? _roomsCountController.text;
        _roomPriceController.text =
            draft['roomPrice'] ?? _roomPriceController.text;
        _parkingSpaceController.text =
            draft['parkingSpace'] ?? _parkingSpaceController.text;

        final savedRules = List<String>.from(draft['rules'] ?? const []);
        if (savedRules.isNotEmpty) {
          for (final controller in _rulesControllers) {
            controller.dispose();
          }
          _rulesControllers
            ..clear()
            ..addAll(
              savedRules.map((rule) {
                final controller = TextEditingController(text: rule);
                controller.addListener(_persistDraftDebounced);
                return controller;
              }),
            );
        }

        final savedVeg = List<Map<String, dynamic>>.from(
            draft['vegPackageItems'] ?? const []);
        if (savedVeg.length == _vegPackageItems.length) {
          for (var i = 0; i < savedVeg.length; i++) {
            _vegPackageItems[i].count =
                savedVeg[i]['count'] ?? _vegPackageItems[i].count;
          }
        }

        final savedNonVeg = List<Map<String, dynamic>>.from(
          draft['nonVegPackageItems'] ?? const [],
        );
        if (savedNonVeg.length == _nonVegPackageItems.length) {
          for (var i = 0; i < savedNonVeg.length; i++) {
            _nonVegPackageItems[i].count =
                savedNonVeg[i]['count'] ?? _nonVegPackageItems[i].count;
          }
        }
      });
    } catch (_) {}
  }

  void _persistDraftDebounced() {
    _draftPersistDebounce?.cancel();
    _draftPersistDebounce = Timer(
      const Duration(milliseconds: 350),
      _persistDraft,
    );
  }

  Future<void> _persistDraft() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    await prefs.setString(_draftStorageKey, jsonEncode(_buildDraftData()));
  }

  Future<void> _clearDraft() async {
    _draftPersistDebounce?.cancel();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_draftStorageKey);
  }

  void _generateAIDescription() async {
    if (_titleController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content:
                Text('Please enter a Title first to generate description.')),
      );
      return;
    }

    setState(() => _isGeneratingAI = true);

    final payload = {
      'title': _titleController.text.trim(),
      'category': _category,
      'property_type': _propertyType,
      'bhk_type': _bhkType,
      'city': _cityController.text.trim(),
      'amenities': _selectedAmenities,
      'area_sqft': double.tryParse(_areaController.text)?.round(),
      'max_guests': _maxGuests, // from the units when the listing has units
    };

    final result = await Provider.of<PropertyProvider>(context, listen: false)
        .generateDescription(payload);

    if (mounted) {
      setState(() => _isGeneratingAI = false);
      if (result != null) {
        setState(() {
          _descController.text = result;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('AI Description generated!')),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Failed to generate AI description')),
        );
      }
    }
  }

  // website behaviour: 6 digits fill state and city and offer the localities
  Future<void> _onPincodeChanged(String value) async {
    setState(() {
      _localities = [];
      _pincodeError = null;
    });
    if (!RegExp(r'^\d{6}$').hasMatch(value)) return;
    setState(() => _fetchingPincode = true);
    try {
      final res = await ApiService().dio.get('/properties/pincode/$value');
      if (!mounted || _pincodeController.text != value) return;
      final localities =
          List<String>.from(res.data['localities'] ?? const []).toSet().toList();
      setState(() {
        _stateController.text = res.data['state']?.toString() ?? '';
        _cityController.text = res.data['city']?.toString() ?? '';
        _localities = localities;
        if (localities.isEmpty) {
          _pincodeError = 'No localities found for this pincode.';
        }
      });
    } on DioException catch (e) {
      if (!mounted || _pincodeController.text != value) return;
      final data = e.response?.data;
      setState(() => _pincodeError = data is Map && data['detail'] is String
          ? data['detail']
          : 'Failed to fetch location details for this pincode.');
    } finally {
      if (mounted) setState(() => _fetchingPincode = false);
    }
  }

  void _onCoordinateTyped() {
    setState(() {
      _latitude = _shownLatitude = double.tryParse(_latController.text.trim());
      _longitude =
          _shownLongitude = double.tryParse(_lngController.text.trim());
    });
    _nearbyDebounce?.cancel();
    if (_hasCoordinates) {
      _nearbyDebounce =
          Timer(const Duration(milliseconds: 800), _loadNearbyPlaces);
    }
  }

  Future<void> _reverseFillAddressFromCoordinates() async {
    final response = await Dio().get(
      'https://nominatim.openstreetmap.org/reverse',
      queryParameters: {
        'format': 'jsonv2',
        'accept-language': 'en',
        'lat': _latitude,
        'lon': _longitude,
      },
      options: Options(
        headers: {'User-Agent': 'X-Space360-Mobile/1.0'},
        receiveTimeout: const Duration(seconds: 5),
        sendTimeout: const Duration(seconds: 5),
      ),
    );
    if (response.statusCode != 200 || response.data == null) return;
    final data = response.data as Map<String, dynamic>;
    final address = data['address'] as Map<String, dynamic>? ?? {};
    setState(() {
      final displayAddress = (data['display_name']?.toString() ?? '')
          .split(',')
          .take(3)
          .join(',')
          .trim();
      if (displayAddress.isNotEmpty) {
        _addressController.text = displayAddress;
      }
      _cityController.text = (address['city'] ??
              address['town'] ??
              address['village'] ??
              address['suburb'] ??
              _cityController.text)
          .toString();
      _stateController.text =
          (address['state'] ?? _stateController.text).toString();
      _pincodeController.text =
          (address['postcode'] ?? _pincodeController.text).toString();
    });
  }

  void _detectCurrentLocation() async {
    setState(() => _isDetectingLocation = true);
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        await Geolocator.openLocationSettings();
        throw Exception('Location service is turned off');
      }
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw Exception('Location permission denied');
      }

      Position? position;
      try {
        position = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.bestForNavigation,
            distanceFilter: 0,
            timeLimit: Duration(seconds: 20),
          ),
        );
      } catch (_) {
        position = await Geolocator.getLastKnownPosition(
          forceAndroidLocationManager: true,
        );
      }
      if (position == null) {
        throw Exception('Unable to read device location');
      }
      setState(() {
        _latitude = position!.latitude;
        _longitude = position.longitude;
        _loadNearbyPlaces();
        _mapsUrlController.text =
            'https://www.google.com/maps/search/?api=1&query=$_latitude,$_longitude';
      });
      await _reverseFillAddressFromCoordinates();

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(
                'Detected location: ${_cityController.text}, ${_stateController.text}')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text(
                'Current location unavailable. Enable GPS/location permission and try again.')),
      );
    } finally {
      if (mounted) setState(() => _isDetectingLocation = false);
    }
  }

  void _onMapsUrlChanged(String url) async {
    final trimmedUrl = url.trim();
    if (trimmedUrl.isEmpty) return;

    // To prevent infinite recursive trigger or duplicate parallel calls
    if (_isParsingMapsUrl) return;

    // Check if it looks like a valid maps link
    if (!trimmedUrl.startsWith('http://') &&
        !trimmedUrl.startsWith('https://')) {
      return;
    }

    setState(() {
      _isParsingMapsUrl = true;
    });

    try {
      String resolvedUrl = trimmedUrl;

      // 1. Resolve redirect if shortened link (maps.app.goo.gl or goo.gl/maps)
      if (trimmedUrl.contains('maps.app.goo.gl') ||
          trimmedUrl.contains('goo.gl/maps')) {
        try {
          final redirectResponse = await Dio().get(
            trimmedUrl,
            options: Options(
              followRedirects: true,
              maxRedirects: 5,
              validateStatus: (status) => status != null && status < 400,
            ),
          );
          resolvedUrl = redirectResponse.realUri.toString();
        } catch (e) {
          // Ignore redirect parsing failure and continue with the provided URL.
        }
      }

      double? parsedLat;
      double? parsedLng;

      // Try parsing coordinates from resolved URL
      // Pattern 1: @lat,lng (most common in Google Maps)
      final atCoordsRegExp = RegExp(r'@(-?\d+\.\d+),(-?\d+\.\d+)');
      final atMatch = atCoordsRegExp.firstMatch(resolvedUrl);
      if (atMatch != null) {
        parsedLat = double.tryParse(atMatch.group(1) ?? '');
        parsedLng = double.tryParse(atMatch.group(2) ?? '');
      }

      // Pattern 2: place/lat,lng
      if (parsedLat == null || parsedLng == null) {
        final placeCoordsRegExp = RegExp(r'place/(-?\d+\.\d+),(-?\d+\.\d+)');
        final placeMatch = placeCoordsRegExp.firstMatch(resolvedUrl);
        if (placeMatch != null) {
          parsedLat = double.tryParse(placeMatch.group(1) ?? '');
          parsedLng = double.tryParse(placeMatch.group(2) ?? '');
        }
      }

      // Pattern 3: q=lat,lng
      if (parsedLat == null || parsedLng == null) {
        final qCoordsRegExp = RegExp(r'[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)');
        final qMatch = qCoordsRegExp.firstMatch(resolvedUrl);
        if (qMatch != null) {
          parsedLat = double.tryParse(qMatch.group(1) ?? '');
          parsedLng = double.tryParse(qMatch.group(2) ?? '');
        }
      }

      // 2. Perform reverse geocoding via OpenStreetMap Nominatim API to get full address fields
      if (parsedLat != null && parsedLng != null) {
        setState(() {
          _latitude = parsedLat!;
          _longitude = parsedLng!;
        });
        _loadNearbyPlaces();

        final geoResponse = await Dio().get(
          'https://nominatim.openstreetmap.org/reverse',
          queryParameters: {
            'format': 'json',
            'accept-language': 'en',
            'lat': parsedLat,
            'lon': parsedLng,
            'zoom': 18,
            'addressdetails': 1,
          },
          options: Options(
            headers: {
              'User-Agent': 'GoldenrichSTRMobileApp/1.0',
            },
            receiveTimeout: const Duration(seconds: 4000),
            sendTimeout: const Duration(seconds: 4000),
          ),
        );

        if (geoResponse.statusCode == 200 && geoResponse.data != null) {
          final data = geoResponse.data;
          final address = data['address'] as Map<String, dynamic>?;
          final displayName = data['display_name']?.toString() ?? '';

          if (address != null) {
            final street = address['road'] ??
                address['suburb'] ??
                address['neighbourhood'] ??
                '';
            final building =
                address['building'] ?? address['house_number'] ?? '';
            final fullStreet = building.isNotEmpty && street.isNotEmpty
                ? '$building, $street'
                : (building.isNotEmpty ? building : street);

            final city = address['city'] ??
                address['town'] ??
                address['village'] ??
                address['city_district'] ??
                '';
            final state = address['state'] ?? address['state_district'] ?? '';
            final pincode = address['postcode'] ?? '';

            setState(() {
              if (fullStreet.isNotEmpty) {
                _addressController.text = fullStreet;
              } else {
                _addressController.text =
                    displayName.split(',').take(2).join(',').trim();
              }
              if (city.isNotEmpty) _cityController.text = city;
              if (state.isNotEmpty) _stateController.text = state;
              if (pincode.isNotEmpty) _pincodeController.text = pincode;
            });

            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                    content: Text(
                        'Auto-filled address: ${city.isNotEmpty ? city : "Success"}')),
              );
            }
            return;
          }
        }
      }

      // 3. Fallback: Parse details from the URL path if reverse geocoding fails or is slow
      final placeTextRegExp = RegExp(r'/place/([^/]+)');
      final placeTextMatch = placeTextRegExp.firstMatch(resolvedUrl);
      if (placeTextMatch != null) {
        final rawPlace = placeTextMatch.group(1) ?? '';
        final decodedPlace = Uri.decodeComponent(rawPlace.replaceAll('+', ' '));
        final parts = decodedPlace.split(',').map((e) => e.trim()).toList();

        if (parts.isNotEmpty) {
          String city = '';
          String state = '';
          String pincode = '';
          List<String> streetParts = [];

          for (var part in parts) {
            final pinMatch = RegExp(r'\b\d{6}\b').firstMatch(part);
            if (pinMatch != null) {
              pincode = pinMatch.group(0)!;
              final cleanedState = part.replaceAll(pincode, '').trim();
              if (cleanedState.isNotEmpty) {
                state = cleanedState;
              }
            } else if (part.toLowerCase().contains('pune') ||
                part.toLowerCase().contains('mumbai') ||
                part.toLowerCase().contains('delhi') ||
                part.toLowerCase().contains('nashik') ||
                part.toLowerCase().contains('bangalore')) {
              city = part;
            } else if (part.toLowerCase() == 'maharashtra' ||
                part.toLowerCase() == 'goa' ||
                part.toLowerCase() == 'karnataka') {
              state = part;
            } else {
              streetParts.add(part);
            }
          }

          setState(() {
            if (streetParts.isNotEmpty)
              _addressController.text = streetParts.join(', ');
            if (city.isNotEmpty) _cityController.text = city;
            if (state.isNotEmpty) _stateController.text = state;
            if (pincode.isNotEmpty) _pincodeController.text = pincode;
          });

          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                  content: Text('Auto-filled address details from Map link.')),
            );
          }
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content: Text(
                    'Could not extract details from URL. Try using a detailed place link.')),
          );
        }
      }
    } catch (e) {
      // Ignore invalid Maps URLs and fall back to manual entry.
    } finally {
      if (mounted) {
        setState(() {
          _isParsingMapsUrl = false;
        });
      }
    }
  }

  void _openUploadSourceSelection() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Container(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Upload Photo',
                style: Theme.of(context)
                    .textTheme
                    .displayMedium
                    ?.copyWith(fontSize: 18)),
            const SizedBox(height: 16),
            ListTile(
              leading: const Icon(Icons.photo_library, color: AppTheme.primary),
              title: const Text('Choose from Gallery'),
              onTap: () async {
                Navigator.pop(context);
                final picked = await ImagePicker()
                    .pickImage(source: ImageSource.gallery, imageQuality: 85);
                if (picked != null) {
                  await _uploadPhoto(picked);
                }
              },
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt, color: AppTheme.primary),
              title: const Text('Take Photo with Camera'),
              onTap: () async {
                Navigator.pop(context);
                final picked = await ImagePicker()
                    .pickImage(source: ImageSource.camera, imageQuality: 85);
                if (picked != null) {
                  await _uploadPhoto(picked);
                }
              },
            ),
          ],
        ),
      ),
    );
  }

  /// A pasted web link: nothing to upload.
  void _addImagePath(String url) {
    setState(() => _uploadedImages.add('$url#')); // host picks the category
  }

  Future<void> _uploadPhoto(XFile file) async {
    if (!mounted) return;
    setState(() => _isUploadingPhoto = true);
    try {
      final url = await uploadMedia(ApiService().dio, file, video: false);
      if (mounted) _addImagePath(url);
    } on MediaUploadException catch (error) {
      _showUploadError(error.message);
    } finally {
      if (mounted) setState(() => _isUploadingPhoto = false);
    }
  }

  Future<void> _uploadVideo(XFile file) async {
    if (!mounted) return;
    setState(() => _isUploadingVideo = true);
    try {
      final url = await uploadMedia(ApiService().dio, file, video: true);
      if (mounted) setState(() => _videoUrl = url);
    } on MediaUploadException catch (error) {
      _showUploadError(error.message);
    } finally {
      if (mounted) setState(() => _isUploadingVideo = false);
    }
  }

  void _showUploadError(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  /// Blocks saving while a file is still uploading, or when an old draft still
  /// points at a file that only exists on this phone.
  String? _mediaProblem() {
    if (_isUploadingPhoto || _isUploadingVideo) {
      return 'Please wait for the upload to finish.';
    }
    if (_uploadedImages.any(isDeviceOnlyPath)) {
      return 'Some photos were not uploaded. Remove them and add them again.';
    }
    if (_videoUrl != null && isDeviceOnlyPath(_videoUrl!)) {
      return 'The video was not uploaded. Remove it and add it again.';
    }
    return null;
  }

  /// Admin can switch listing payments off (website: listing policy).
  bool _listingPaymentEnabled = true;
  List<String> _nearbyPlaces = [];

  Future<void> _loadListingPolicy() async {
    try {
      final response =
          await ApiService().dio.get('/subscriptions/listing-policy');
      if (!mounted) return;
      setState(
          () => _listingPaymentEnabled = response.data['enabled'] != false);
    } catch (_) {
      // Keep payment required; the server enforces the policy anyway.
    }
  }

  /// Submitted and live listings are only saved, as on the website.
  bool get _isManageMode => const ['pending_verification', 'under_review', 'live']
      .contains(widget.property?.status.toLowerCase());

  bool _needsSubscription() =>
      _listingPaymentEnabled &&
      widget.property?.subscriptionListingExempt != true &&
      !_isManageMode &&
      !_hasActiveSubscription();

  Future<void> _loadNearbyPlaces() async {
    try {
      final response = await ApiService().dio.get('/properties/nearby-places',
          queryParameters: {'latitude': _latitude, 'longitude': _longitude});
      final places = response.data['places'] as List?;
      if (mounted && places != null) {
        _nearbyPlaces = places.map((p) => '$p').where((p) => !isGeneratedPlaceName(p)).toList();
      }
    } catch (_) {
      // Nearby places are optional.
    }
  }

  bool _hasActiveSubscription() {
    // a plan id alone is not a payment
    return _paidNow ||
        (widget.property?.subscriptionStatus ?? '').toLowerCase() == 'active';
  }

  List<({String bhk, double? area})> _subscriptionTargets() {
    if (_unitsActive && _units.isNotEmpty) {
      return {
        for (final u in _units)
          (
            bhk: u.bhk.isEmpty ? _bhkType : u.bhk,
            area: double.tryParse(u.area.text.trim()),
          )
      }.toList();
    }
    return [(bhk: _bhkType, area: _selectedAreaSqft())];
  }

  Future<void> _loadSubscriptionOptions({bool force = false}) async {
    if (!_needsSubscription()) return;
    if (_isLoadingSubscriptionOptions) return;
    if (!force && _subscriptionPlans.isNotEmpty) return;

    setState(() => _isLoadingSubscriptionOptions = true);
    try {
      final propProvider =
          Provider.of<PropertyProvider>(context, listen: false);
      final plans = <String, dynamic>{};
      final coupons = <String, dynamic>{};
      for (final target in _subscriptionTargets()) {
        final planType = _targetSubscriptionPlanType(target.bhk);
        for (final plan in await propProvider.getSubscriptionPlans(
          planType: planType,
          propertyCategory: _category,
          propertyType: _propertyType,
          bhkType: target.bhk,
          areaSqft: target.area,
        )) {
          plans['${plan['plan_id']}'] = plan;
        }
        for (final coupon in await propProvider.getSubscriptionCoupons(
          planType: planType,
          propertyCategory: _category,
          bhkType: target.bhk,
          areaSqft: target.area,
        )) {
          coupons['${coupon['code']}'] = coupon;
        }
      }

      if (!mounted) return;
      setState(() {
        _subscriptionPlans =
            plans.values.where(_subscriptionPlanMatches).toList();
        _subscriptionCoupons = coupons.values.toList();
        if (_subscriptionPlans.length == 1) {
          _selectedSubscriptionPlanId =
              (_subscriptionPlans.first['plan_id'] ?? '').toString();
        } else if (_selectedSubscriptionPlanId != null &&
            !_subscriptionPlans.any((plan) =>
                (plan['plan_id'] ?? '').toString() ==
                _selectedSubscriptionPlanId)) {
          _selectedSubscriptionPlanId = null;
        }
        _isLoadingSubscriptionOptions = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _isLoadingSubscriptionOptions = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error loading subscription plans: $e')),
      );
    }
  }

  Map<String, dynamic>? _selectedSubscriptionPlan() {
    if (_selectedSubscriptionPlanId == null) return null;
    for (final plan in _subscriptionPlans) {
      if (plan is Map &&
          (plan['plan_id'] ?? '').toString() == _selectedSubscriptionPlanId) {
        return Map<String, dynamic>.from(plan);
      }
    }
    return null;
  }

  Map<String, dynamic>? _couponByCode(String? code) {
    if (code == null) return null;
    for (final coupon in _subscriptionCoupons) {
      if (coupon is Map && '${coupon['code']}'.toUpperCase() == code) {
        return Map<String, dynamic>.from(coupon);
      }
    }
    return null;
  }

  Map<String, double> _subscriptionBreakdown(Map<String, dynamic> plan) {
    double cents(double v) => double.parse(v.toStringAsFixed(2));
    final planFee = (plan['price_monthly'] as num?)?.toDouble() ?? 0.0;
    final platformFee = (plan['platform_fee'] as num?)?.toDouble() ?? 0.0;
    final taxPercent = (plan['tax_percent'] as num?)?.toDouble() ?? 18.0;
    final taxable = planFee + platformFee;
    final coupon = _couponByCode(_appliedSubscriptionCouponCode);
    var discount = 0.0;
    if (coupon != null) {
      final value = (coupon['discount_value'] as num?)?.toDouble() ?? 0.0;
      discount = switch (coupon['discount_type']) {
        'target_taxable' => taxable - value.clamp(0.0, taxable),
        'percentage' => taxable * value / 100,
        _ => value,
      };
      discount = cents(discount.clamp(0.0, taxable).toDouble());
    }
    final discounted = cents(taxable - discount);
    final tax = cents(discounted * taxPercent / 100);

    return {
      'planFee': planFee,
      'platformFee': platformFee,
      'taxPercent': taxPercent,
      'tax': tax,
      'discount': discount,
      'total': cents(discounted + tax),
    };
  }

  String _formatSubscriptionAmount(double amount) {
    final rounded = double.parse(amount.toStringAsFixed(2));
    if (rounded == rounded.roundToDouble()) {
      return rounded.toStringAsFixed(0);
    }
    return rounded.toStringAsFixed(2);
  }

  void _resetSubscriptionSelection() {
    _subscriptionPlans = [];
    _subscriptionCoupons = [];
    _selectedSubscriptionPlanId = null;
    _subscriptionCouponController.clear();
    _appliedSubscriptionCouponCode = null;
    _subscriptionDiscountAmount = 0.0;
    _subscriptionTaxAmount = null;
    _subscriptionPayableAmount = null;
    _subscriptionCouponError = '';
  }

  Future<void> _openBasicOptionSelector({
    required String title,
    required String currentValue,
    required List<Map<String, String>> options,
    required ValueChanged<String> onSelected,
  }) async {
    FocusScope.of(context).unfocus();
    final selectedValue = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheetContext) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppTheme.border,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  title,
                  style: const TextStyle(
                    color: AppTheme.charcoal,
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: options.length,
                    separatorBuilder: (_, __) =>
                        const Divider(height: 1, color: AppTheme.border),
                    itemBuilder: (context, index) {
                      final option = options[index];
                      final value = option['value'] ?? '';
                      final label = option['label'] ?? value;
                      final isSelected = value == currentValue;
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          label,
                          style: TextStyle(
                            color: AppTheme.charcoal,
                            fontWeight:
                                isSelected ? FontWeight.bold : FontWeight.w500,
                          ),
                        ),
                        trailing: isSelected
                            ? const Icon(Icons.check_circle,
                                color: AppTheme.primary)
                            : null,
                        onTap: () => Navigator.pop(sheetContext, value),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );

    if (!mounted || selectedValue == null || selectedValue == currentValue) {
      return;
    }
    onSelected(selectedValue);
  }

  Widget _buildBasicSelector({
    required String value,
    required List<Map<String, String>> options,
    required String title,
    required ValueChanged<String> onSelected,
  }) {
    final selected = options.firstWhere(
      (option) => option['value'] == value,
      orElse: () =>
          options.isNotEmpty ? options.first : {'value': value, 'label': value},
    );
    return InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: options.isEmpty
          ? null
          : () => _openBasicOptionSelector(
                title: title,
                currentValue: selected['value'] ?? value,
                options: options,
                onSelected: onSelected,
              ),
      child: InputDecorator(
        decoration: const InputDecoration(
          contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                selected['label'] ?? value,
                style: const TextStyle(
                  color: AppTheme.charcoal,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const Icon(Icons.keyboard_arrow_down_rounded,
                color: AppTheme.charcoalLight),
          ],
        ),
      ),
    );
  }

  void _applySubscriptionCoupon(String code) {
    final wanted = code.trim().toUpperCase();
    if (_selectedSubscriptionPlanId == null || wanted.isEmpty) return;
    final found = _couponByCode(wanted) != null;
    setState(() {
      _appliedSubscriptionCouponCode = found ? wanted : null;
      _subscriptionCouponError =
          found ? '' : 'This coupon is not available for subscriptions.';
    });
  }

  void _clearAppliedSubscriptionCoupon() {
    setState(() {
      _subscriptionCouponController.clear();
      _appliedSubscriptionCouponCode = null;
      _subscriptionDiscountAmount = 0.0;
      _subscriptionTaxAmount = null;
      _subscriptionPayableAmount = null;
      _subscriptionCouponError = '';
    });
  }

  bool get _unitsActive => _hasUnits && _category != 'event_venue';

  int get _maxGuests {
    if (_unitsActive && _units.isNotEmpty) {
      return _units
          .map((u) => int.tryParse(u.guests.text.trim()) ?? 1)
          .reduce((a, b) => a > b ? a : b);
    }
    return int.tryParse(_maxGuestsController.text.trim()) ?? 6;
  }

  /// The starting map position means the host never picked a location.
  bool get _hasCoordinates => _latitude != null && _longitude != null;

  String? _text(TextEditingController controller) {
    final value = controller.text.trim();
    return value.isEmpty ? null : value;
  }

  /// Field for field what the website's listing form sends.
  Map<String, dynamic> _buildPayload({required bool draft}) {
    final isEvent = _category == 'event_venue';
    if (isEvent) {
      _venuePolicies['taxes'] = _taxesController.text.trim();
      _venuePolicies['advance'] = _advanceController.text.trim();
      _venuePolicies['rooms_count'] = _roomsCountController.text.trim();
      _venuePolicies['room_price'] = _roomPriceController.text.trim();
      _venuePolicies['parking_space'] = _parkingSpaceController.text.trim();
    }
    final rules = _rulesControllers
        .map((c) => c.text.trim())
        .where((t) => t.isNotEmpty)
        .join('\n');
    final units = _unitsActive ? _unitsPayload() : <Map<String, dynamic>>[];
    final firstUnit = units.isEmpty ? null : units.first;
    final food = isEvent || _hasCook;
    Map<String, dynamic> package(String type, List<PackageItem> items) => {
          'type': type,
          'items': Map.fromEntries(
              items.map((i) => MapEntry(i.name, i.count.toString()))),
        };
    final title = _titleController.text.trim();
    return {
      'title': draft && title.isEmpty ? 'Untitled Draft' : title,
      'description': _descController.text.trim(),
      'property_type': _propertyType,
      'category': _category,
      'bhk_type': firstUnit?['bhk_type'] ?? _bhkType,
      'address': _addressController.text.trim(),
      'city': _cityController.text.trim(),
      'state': _stateController.text.trim(),
      'pin_code': _pincodeController.text.trim(),
      'latitude': _latitude,
      'longitude': _longitude,
      'google_maps_url': _text(_mapsUrlController),
      if (_nearbyPlaces.isNotEmpty) 'nearby_places': _nearbyPlaces,
      'area_sqft': _unitsActive
          ? (firstUnit?['area_sqft'] ?? 0)
          : double.tryParse(_areaController.text) ?? 0.0,
      if (_storedGuestSize != null) 'guest_size': _storedGuestSize,
      'bedrooms': int.tryParse(_bedroomsController.text.trim()),
      'bathrooms': int.tryParse(_bathroomsController.text.trim()),
      'max_guests': _maxGuests,
      'price_per_night': _listingBasePrice(lenient: draft),
      'pricing_display_mode': 'per_night',
      'per_person_price':
          isEvent ? null : double.tryParse(_perPersonPriceController.text),
      'extra_guest_price':
          isEvent ? null : double.tryParse(_extraGuestPriceController.text),
      'pricing_cycle': _pricingCycle,
      'minimum_stay_days': int.tryParse(_minStayController.text) ?? 1,
      'amenities': _selectedAmenities,
      'images': _uploadedImages,
      'video_url': _videoUrl,
      'youtube_short_url': _text(_youtubeShortController),
      'youtube_long_url': _text(_youtubeLongController),
      'house_rules': isEvent
          ? jsonEncode(_venuePolicies)
          : (rules.isEmpty ? null : rules),
      'pet_friendly': _petFriendly,
      'smoking_allowed': _smokingAllowed,
      'instant_booking': _instantBooking,
      'booking_mode': _instantBooking ? 'INSTANT_BOOK' : 'HOST_APPROVAL',
      'check_in_time': _checkInTime,
      'check_out_time': _checkOutTime,
      'has_units': _unitsActive,
      'units': units,
      'has_cook': !isEvent && _hasCook,
      'cook_price': !isEvent && _hasCook
          ? double.tryParse(_cookPriceController.text)
          : null,
      'has_self_cook': !isEvent && _hasSelfCook,
      'has_taxi': _hasTaxi,
      'veg_price': food && _hasVeg
          ? double.tryParse(_vegPriceController.text)
          : null,
      'non_veg_price': food && _hasNonVeg
          ? double.tryParse(_nonVegPriceController.text)
          : null,
      'food_type': isEvent ? _foodType : null,
      'packages': food
          ? [
              if (_hasVeg) package('veg', _vegPackageItems),
              if (_hasNonVeg) package('non_veg', _nonVegPackageItems),
            ]
          : <Map<String, dynamic>>[],
    };
  }

  /// The listing's own price: the cheapest unit when there are units, else the single price.
  double _listingBasePrice({bool lenient = false}) {
    if (_hasUnits && _category != 'event_venue' && _units.isNotEmpty) {
      final prices = _units
          .map((u) => double.tryParse(u.price.text) ?? 0)
          .where((v) => v > 0)
          .toList();
      if (prices.isNotEmpty) {
        prices.sort();
        return prices.first;
      }
    }
    return lenient
        ? (double.tryParse(_priceController.text) ?? 0.0)
        : double.parse(_priceController.text);
  }

  List<Map<String, dynamic>> _unitsPayload() {
    return _units
        .map((u) => {
              'unit_id': u.unitId,
              'name': u.name.text.trim(),
              'area_sqft': int.tryParse(u.area.text.trim()),
              'max_guests': int.tryParse(u.guests.text.trim()) ?? 1,
              'bhk_type': u.bhk.isEmpty ? null : u.bhk,
              'tier': u.tier.isEmpty ? null : u.tier,
              'images': u.images,
              'price_per_night': double.tryParse(u.price.text.trim()),
            })
        .toList();
  }

  String? _unitsError() {
    if (_units.isEmpty) return 'Add at least one unit.';
    for (var i = 0; i < _units.length; i++) {
      final u = _units[i];
      if (u.name.text.trim().isEmpty) return 'Enter a name for unit ${i + 1}.';
      if ((int.tryParse(u.area.text.trim()) ?? 0) < 50) {
        return 'Area of "${u.name.text.trim()}" must be at least 50 sq.ft';
      }
      final guests = int.tryParse(u.guests.text.trim()) ?? 0;
      if (guests < 1 || guests > 1000) {
        return 'Maximum guests of "${u.name.text.trim()}" must be 1 to 1000';
      }
      final price = double.tryParse(u.price.text.trim());
      if (price == null || price <= 0) {
        return 'Enter a price for "${u.name.text.trim()}".';
      }
      if (u.images.isEmpty) {
        return 'Add at least 1 photo for "${u.name.text.trim()}" under Room photos.';
      }
    }
    return null;
  }

  /// Same checks and limits as the website's listing form.
  /// A guest count typed in the description must be the real capacity, so
  /// the card and "About this space" never disagree.
  String? _descriptionGuestError() {
    final allowed = {
      _maxGuests,
      if (_unitsActive)
        for (final u in _units) int.tryParse(u.guests.text.trim()),
    };
    // "6 guests" is a capacity claim; "3 guest rooms" is not
    final claims = RegExp(r'(\d[\d,]*)\s*\+?\s*(guests|people|persons|pax|staff)\b',
            caseSensitive: false)
        .allMatches(_descController.text);
    for (final claim in claims) {
      final count = int.tryParse(claim.group(1)!.replaceAll(',', ''));
      if (!allowed.contains(count)) {
        return 'Description says $count ${claim.group(2)!.toLowerCase()}, but guest capacity is $_maxGuests. Please make them match.';
      }
    }
    return null;
  }

  String? _stepError() {
    double? number(TextEditingController c) => double.tryParse(c.text.trim());
    // A submitted or live listing can only change pricing, amenities, photos.
    final managing = const {'pending_verification', 'under_review', 'live'}
        .contains(widget.property?.status);

    if (_currentStep == 0 && !managing) {
      if (_titleController.text.trim().length < 8) {
        return 'Title must be at least 8 characters';
      }
      if (_descController.text.trim().length < 30) {
        return 'Description must be at least 30 characters';
      }
      if (!_unitsActive) {
        if ((number(_areaController) ?? 0) < 50) {
          return 'Area must be at least 50 sq.ft';
        }
        final guests = int.tryParse(_maxGuestsController.text.trim()) ?? 0;
        if (guests < 1) return 'Maximum guests must be at least 1';
        if (guests > 1000) return 'Maximum guests cannot exceed 1000';
        final claim = _descriptionGuestError();
        if (claim != null) return claim;
      }
    }
    if (_currentStep == 1 && !managing) {
      if (_addressController.text.trim().isEmpty) return 'Address is required';
      if (_cityController.text.trim().isEmpty) return 'City is required';
      if (_stateController.text.trim().isEmpty) return 'State is required';
      if (!RegExp(r'^\d{6}$').hasMatch(_pincodeController.text)) {
        return 'Pin code must be 6 digits';
      }
    }
    if (_currentStep == 2) {
      final isEvent = _category == 'event_venue';
      String? foodError(String when) {
        if (_hasVeg && (number(_vegPriceController) ?? 0) < 50) {
          return 'Minimum Veg price is ₹50/plate when $when';
        }
        if (_hasNonVeg && (number(_nonVegPriceController) ?? 0) < 50) {
          return 'Minimum Non-Veg price is ₹50/plate when $when';
        }
        return null;
      }

      if (isEvent) {
        final error = foodError('that package is selected');
        if (error != null) return error;
        if ((number(_priceController) ?? 0) < 100) {
          return 'Minimum Venue Price is ₹100/day';
        }
      } else {
        final minPrice = _pricingCycle == 'hourly' ? 10 : 100;
        if (_unitsActive) {
          final unitError = _unitsError();
          if (unitError != null) return unitError;
          if (!managing) {
            final claim = _descriptionGuestError();
            if (claim != null) return claim;
          }
          for (final u in _units) {
            if ((number(u.price) ?? 0) < minPrice) {
              return 'Minimum price for "${u.name.text.trim()}" is ₹$minPrice';
            }
          }
        } else if ((number(_priceController) ?? 0) < minPrice) {
          return 'Minimum price is ₹$minPrice';
        }
        if ((int.tryParse(_minStayController.text.trim()) ?? 0) < 1) {
          return 'Minimum duration must be at least 1';
        }
        if (_hasCook) {
          if ((number(_cookPriceController) ?? 0) <= 0) {
            return 'Please specify a cook price per day';
          }
          final error = foodError('that food option is selected');
          if (error != null) return error;
        }
      }
    }
    if (_currentStep == 3 && _selectedAmenities.isEmpty) {
      return 'Select at least one amenity';
    }
    if (_currentStep == 4) {
      final youtube =
          RegExp(r'(youtube\.com|youtu\.be)/', caseSensitive: false);
      for (final link in [_youtubeShortController, _youtubeLongController]) {
        final value = link.text.trim();
        if (value.isNotEmpty && !youtube.hasMatch(value)) {
          return 'YouTube links must be a youtube.com or youtu.be link';
        }
      }
      if (_uploadedImages.length < 3) return 'Add at least 3 photos';
      if (_uploadedImages.length > 15) return 'Maximum 15 photos allowed';
      // every photo needs a category: guests see them grouped in "Spaces"
      final missing = _uploadedImages.indexWhere((img) =>
          img.split('#').length < 2 || img.split('#')[1].trim().isEmpty);
      if (missing != -1) {
        return 'Choose a category for photo ${missing + 1} (Exterior, Bedroom, Kitchen...)';
      }
      final urls = _uploadedImages.map((img) => img.split('#').first);
      if (urls.toSet().length != urls.length) {
        return 'Duplicate images detected. Please remove them.';
      }
    }
    return null;
  }

  bool _validateCurrentStep() {
    final stepError = _stepError();
    if (stepError != null) {
      _showUploadError(stepError);
      return false;
    }
    final mediaProblem = _currentStep == 4 ? _mediaProblem() : null;
    if (mediaProblem != null) {
      _showUploadError(mediaProblem);
      return false;
    }
    if (_currentStep == 5 && _needsSubscription()) {
      if (_selectedSubscriptionPlanId == null) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Please select a subscription plan.')));
        return false;
      }
    }
    return true;
  }

  void _nextStep() {
    if (_validateCurrentStep()) {
      setState(() {
        _currentStep++;
      });
      if (_currentStep == 5) {
        _loadSubscriptionOptions(force: true);
      }
    }
  }

  void _prevStep() {
    if (_currentStep > 0) {
      setState(() {
        _currentStep--;
      });
    }
  }

  void _savePropertyAsDraft() async {
    setState(() => _isSubmitting = true);

    final payload = _buildPayload(draft: true);

    String? createdPropertyId;
    if (_createdPropertyId != null) {
      final success =
          await Provider.of<PropertyProvider>(context, listen: false)
              .updateProperty(_createdPropertyId!, payload);
      if (success) {
        createdPropertyId = _createdPropertyId;
      }
    } else {
      createdPropertyId =
          await Provider.of<PropertyProvider>(context, listen: false)
              .createProperty(payload);
      if (createdPropertyId != null) {
        _createdPropertyId = createdPropertyId;
      }
    }

    setState(() => _isSubmitting = false);

    if (mounted) {
      if (createdPropertyId != null) {
        await _clearDraft();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Listing saved as draft successfully!')),
        );
        Navigator.pop(context, true); // Return to dashboard
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text('Failed to save draft. Please try again.')),
        );
      }
    }
  }

  void _submitPropertyListing() async {
    final claim = _isManageMode ? null : _descriptionGuestError();
    final mediaProblem = claim ?? _mediaProblem();
    if (mediaProblem != null) {
      _showUploadError(mediaProblem);
      return;
    }
    setState(() => _isSubmitting = true);

    final payload = _buildPayload(draft: false);

    String? createdPropertyId;
    if (_createdPropertyId != null) {
      final success =
          await Provider.of<PropertyProvider>(context, listen: false)
              .updateProperty(_createdPropertyId!, payload);
      if (success) {
        createdPropertyId = _createdPropertyId;
      }
    } else {
      createdPropertyId =
          await Provider.of<PropertyProvider>(context, listen: false)
              .createProperty(payload);
      if (createdPropertyId != null) {
        _createdPropertyId = createdPropertyId;
      }
    }

    if (mounted) {
      if (createdPropertyId == null) {
        setState(() => _isSubmitting = false);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Submission failed. Please try again.')),
        );
        return;
      }

      if (_isManageMode) {
        await _clearDraft();
        if (!mounted) return;
        setState(() => _isSubmitting = false);
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Property manage details saved successfully.')));
        Navigator.pop(context, true);
        return;
      }

      try {
        final propProvider =
            Provider.of<PropertyProvider>(context, listen: false);

        // Re-read the policy so a stale screen cannot start a payment.
        await _loadListingPolicy();
        if (!_needsSubscription()) {
          final verificationSuccess =
              await propProvider.submitForVerification(createdPropertyId);
          setState(() => _isSubmitting = false);

          if (verificationSuccess) {
            await _clearDraft();
            if (mounted) {
              _showFinalSuccessDialog(alreadySubscribed: true);
            }
          } else {
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                    content: Text(
                        'Listing updated, but verification submission failed.')),
              );
            }
          }
          return;
        }

        setState(() => _isSubmitting = false);
        final selectedPlan = _selectedSubscriptionPlan();
        if (selectedPlan == null || _selectedSubscriptionPlanId == null) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content: Text(
                    'Subscription payments are enabled. Return to the Subscription step and select a plan.')),
          );
          setState(() => _currentStep = 5);
          _loadSubscriptionOptions();
          return;
        }

        _processSubscriptionPayment(
          createdPropertyId,
          _selectedSubscriptionPlanId!,
          (selectedPlan['plan_name'] ?? 'STR Plan').toString(),
          (selectedPlan['price_monthly'] as num?)?.toDouble() ?? 0.0,
          couponCode: _appliedSubscriptionCouponCode,
        );
      } catch (e) {
        setState(() => _isSubmitting = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading subscription plans: $e')),
        );
      }
    }
  }

  // ignore: unused_element
  void _showSubscriptionPlanSelector(
      String propertyId, List<dynamic> plans, String targetPlanType) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (BuildContext context) {
        List<dynamic> coupons = [];
        bool isLoadingCoupons = true;
        String? appliedCouponCode;
        double discountAmount = 0.0;
        double? payableAmount;
        double? validatedTaxAmount;
        String couponError = '';
        final couponController = TextEditingController();

        return StatefulBuilder(
          builder: (BuildContext context, StateSetter setModalState) {
            final textTheme = Theme.of(context).textTheme;
            final propProvider =
                Provider.of<PropertyProvider>(context, listen: false);

            if (isLoadingCoupons) {
              propProvider
                  .getSubscriptionCoupons(
                planType: targetPlanType,
                propertyCategory: _category,
                bhkType: _bhkType,
                areaSqft: _selectedAreaSqft(),
              )
                  .then((list) {
                setModalState(() {
                  coupons = list;
                  isLoadingCoupons = false;
                });
              });
            }

            return Container(
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.only(
                  topLeft: Radius.circular(24),
                  topRight: Radius.circular(24),
                ),
              ),
              padding: EdgeInsets.only(
                top: 24,
                left: 24,
                right: 24,
                bottom: MediaQuery.of(context).viewInsets.bottom + 24,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        decoration: BoxDecoration(
                          color: Colors.grey[300],
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Pricing Summary',
                      textAlign: TextAlign.center,
                      style: textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                        color: AppTheme.charcoal,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Matching plan for ${_subscriptionSelectionLabel()}',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppTheme.charcoalLight,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 20),
                    if (plans.isEmpty) ...[
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.orange.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: Colors.orange.withValues(alpha: 0.35),
                          ),
                        ),
                        child: const Text(
                          'No monthly subscription plan is configured for this property category, type, BHK and area.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: AppTheme.charcoal,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 520),
                      child: ListView.separated(
                        shrinkWrap: true,
                        itemCount: plans.length,
                        separatorBuilder: (context, index) =>
                            const SizedBox(height: 12),
                        itemBuilder: (context, index) {
                          final plan = plans[index];
                          final planId = plan['plan_id'] ?? '';
                          final name = plan['plan_name'] ?? 'STR Plan';
                          final desc = plan['description'] ?? 'Plan details';
                          final monthlyPrice =
                              (plan['price_monthly'] as num?)?.toDouble() ??
                                  0.0;
                          final discountedPlanFee = appliedCouponCode != null
                              ? (monthlyPrice - discountAmount)
                                  .clamp(0.0, monthlyPrice)
                                  .toDouble()
                              : monthlyPrice;
                          final annualPrice =
                              (plan['price_annual'] as num?)?.toDouble() ?? 0.0;
                          final platformFee =
                              (plan['platform_fee'] as num?)?.toDouble() ?? 0.0;
                          final taxPercent =
                              (plan['tax_percent'] as num?)?.toDouble() ?? 18.0;
                          final discountedTaxableAmount =
                              discountedPlanFee + platformFee;
                          final computedTax = validatedTaxAmount ??
                              (discountedTaxableAmount * (taxPercent / 100));
                          final summaryTotal = payableAmount ??
                              (discountedTaxableAmount + computedTax);
                          final discountedPrice = summaryTotal;
                          final selectedType =
                              _subscriptionSelectionLabel().toUpperCase();

                          return Container(
                            decoration: BoxDecoration(
                              border: Border.all(
                                  color: AppTheme.primary.withOpacity(0.5),
                                  width: 1.5),
                              borderRadius: BorderRadius.circular(16),
                              color: AppTheme.primary.withOpacity(0.04),
                            ),
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(
                                      name,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 16,
                                        color: AppTheme.charcoal,
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 8, vertical: 4),
                                      decoration: BoxDecoration(
                                        color: AppTheme.primary,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: const Text(
                                        'RECOMMENDED',
                                        style: TextStyle(
                                          color: Colors.white,
                                          fontSize: 9,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  desc,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: AppTheme.charcoalLight,
                                  ),
                                ),
                                const SizedBox(height: 16),
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    if (!_showAnnualBilling())
                                      Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          if (appliedCouponCode != null) ...[
                                            Text(
                                              '₹$monthlyPrice',
                                              style: const TextStyle(
                                                fontSize: 14,
                                                color: Colors.grey,
                                                decoration:
                                                    TextDecoration.lineThrough,
                                              ),
                                            ),
                                            Text(
                                              '₹$discountedPrice',
                                              style: const TextStyle(
                                                fontWeight: FontWeight.bold,
                                                fontSize: 20,
                                                color: Colors.green,
                                              ),
                                            ),
                                          ] else ...[
                                            Text(
                                              '₹$monthlyPrice',
                                              style: const TextStyle(
                                                fontWeight: FontWeight.bold,
                                                fontSize: 20,
                                                color: AppTheme.primary,
                                              ),
                                            ),
                                          ],
                                          const Text(
                                            'Monthly Billing',
                                            style: TextStyle(
                                                fontSize: 11,
                                                color: AppTheme.charcoalLight),
                                          ),
                                        ],
                                      ),
                                    if (_showAnnualBilling())
                                      Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.end,
                                        children: [
                                          Text(
                                            '₹$annualPrice',
                                            style: const TextStyle(
                                              fontWeight: FontWeight.bold,
                                              fontSize: 20,
                                              color: AppTheme.charcoal,
                                            ),
                                          ),
                                          const Text(
                                            'Annual Billing',
                                            style: TextStyle(
                                                fontSize: 11,
                                                color: AppTheme.charcoalLight),
                                          ),
                                        ],
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 14),
                                Container(
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(color: AppTheme.border),
                                  ),
                                  child: Column(
                                    children: [
                                      _SubscriptionSummaryRow(
                                        icon: Icons.credit_card_rounded,
                                        label: 'Plan fee',
                                        value:
                                            '₹${monthlyPrice.toStringAsFixed(0)}/month',
                                      ),
                                      _SubscriptionSummaryRow(
                                        icon: Icons.verified_outlined,
                                        label: 'Premium Service Fee',
                                        value:
                                            '₹${platformFee.toStringAsFixed(0)}',
                                      ),
                                      _SubscriptionSummaryRow(
                                        icon: Icons.percent_rounded,
                                        label:
                                            'Taxes & GST (${taxPercent.toStringAsFixed(0)}%)',
                                        value:
                                            '₹${computedTax.toStringAsFixed(0)}',
                                      ),
                                      _SubscriptionSummaryRow(
                                        icon: Icons.home_outlined,
                                        label: 'Selected property type',
                                        value: selectedType,
                                      ),
                                      if (discountAmount > 0)
                                        _SubscriptionSummaryRow(
                                          icon: Icons.local_offer_outlined,
                                          label:
                                              'Coupon Discount (${appliedCouponCode ?? ''})',
                                          value:
                                              '-₹${discountAmount.toStringAsFixed(0)}',
                                          valueColor: Colors.green,
                                        ),
                                      Container(
                                        margin: const EdgeInsets.all(8),
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 12, vertical: 12),
                                        decoration: BoxDecoration(
                                          color: Colors.green
                                              .withValues(alpha: 0.06),
                                          borderRadius:
                                              BorderRadius.circular(10),
                                          border: Border.all(
                                            color: Colors.green
                                                .withValues(alpha: 0.25),
                                          ),
                                        ),
                                        child: Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.spaceBetween,
                                          children: [
                                            const Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  'Total payable',
                                                  style: TextStyle(
                                                    color: AppTheme.charcoal,
                                                    fontWeight: FontWeight.bold,
                                                    fontSize: 13,
                                                  ),
                                                ),
                                                Text(
                                                  'Inclusive of all taxes',
                                                  style: TextStyle(
                                                    color:
                                                        AppTheme.charcoalLight,
                                                    fontSize: 10,
                                                  ),
                                                ),
                                              ],
                                            ),
                                            Text(
                                              '₹${summaryTotal.toStringAsFixed(0)}',
                                              style: const TextStyle(
                                                color: AppTheme.primary,
                                                fontWeight: FontWeight.w700,
                                                fontSize: 20,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 16),
                                // Coupon Section
                                Row(
                                  children: [
                                    Expanded(
                                      child: TextField(
                                        controller: couponController,
                                        decoration: InputDecoration(
                                          hintText: 'Enter Coupon Code',
                                          labelText: 'Promo / Coupon Code',
                                          isDense: true,
                                          errorText: couponError.isNotEmpty
                                              ? couponError
                                              : null,
                                          border: OutlineInputBorder(
                                            borderRadius:
                                                BorderRadius.circular(10),
                                          ),
                                        ),
                                        style: const TextStyle(fontSize: 13),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    ElevatedButton(
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: AppTheme.charcoal,
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 16, vertical: 12),
                                        shape: RoundedRectangleBorder(
                                          borderRadius:
                                              BorderRadius.circular(10),
                                        ),
                                      ),
                                      onPressed: () async {
                                        final enteredCode =
                                            couponController.text.trim();
                                        if (enteredCode.isEmpty) return;

                                        setModalState(() {
                                          couponError = '';
                                        });

                                        final validation = await propProvider
                                            .validateSubscriptionCoupon(
                                          enteredCode,
                                          planId,
                                          propertyCategory: _category,
                                          propertyType: _propertyType,
                                          bhkType: _bhkType,
                                          areaSqft: _selectedAreaSqft(),
                                        );
                                        if (validation != null &&
                                            validation['valid'] == true) {
                                          setModalState(() {
                                            appliedCouponCode = enteredCode;
                                            discountAmount =
                                                (validation['discount_amount']
                                                        as num)
                                                    .toDouble();
                                            validatedTaxAmount =
                                                (validation['tax_amount']
                                                        as num?)
                                                    ?.toDouble();
                                            payableAmount = ((validation[
                                                            'payable_amount'] ??
                                                        validation[
                                                            'total_amount'])
                                                    as num?)
                                                ?.toDouble();
                                            couponError = '';
                                          });
                                        } else {
                                          setModalState(() {
                                            appliedCouponCode = null;
                                            discountAmount = 0.0;
                                            payableAmount = null;
                                            validatedTaxAmount = null;
                                            couponError = 'Invalid coupon';
                                          });
                                        }
                                      },
                                      child: const Text('Apply',
                                          style: TextStyle(
                                              color: Colors.white,
                                              fontSize: 13)),
                                    ),
                                  ],
                                ),
                                if (appliedCouponCode != null) ...[
                                  const SizedBox(height: 8),
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                          'Coupon "$appliedCouponCode" Applied',
                                          style: const TextStyle(
                                              color: Colors.green,
                                              fontWeight: FontWeight.bold,
                                              fontSize: 12)),
                                      Text('-₹$discountAmount',
                                          style: const TextStyle(
                                              color: Colors.green,
                                              fontWeight: FontWeight.bold,
                                              fontSize: 13)),
                                    ],
                                  ),
                                ],
                                if (isLoadingCoupons) ...[
                                  const SizedBox(height: 8),
                                  const Center(
                                      child: SizedBox(
                                          width: 20,
                                          height: 20,
                                          child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: AppTheme.primary))),
                                ] else if (coupons.isNotEmpty) ...[
                                  const SizedBox(height: 12),
                                  const Text('Available Coupons:',
                                      style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.bold,
                                          color: AppTheme.charcoal)),
                                  const SizedBox(height: 6),
                                  SizedBox(
                                    height: 38,
                                    child: ListView.separated(
                                      scrollDirection: Axis.horizontal,
                                      itemCount: coupons.length,
                                      separatorBuilder: (context, idx) =>
                                          const SizedBox(width: 8),
                                      itemBuilder: (context, idx) {
                                        final coupon = coupons[idx];
                                        final code = coupon['code'] ?? '';
                                        final value =
                                            coupon['discount_value'] ?? 0.0;
                                        final type =
                                            coupon['discount_type'] ?? 'fixed';
                                        final label = type == 'percentage'
                                            ? '$value% Off'
                                            : '₹$value Off';

                                        return ActionChip(
                                          label: Text('$code ($label)',
                                              style: const TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.bold,
                                                  color: AppTheme.primary)),
                                          backgroundColor: AppTheme.primary
                                              .withOpacity(0.08),
                                          side: const BorderSide(
                                              color: AppTheme.primary,
                                              width: 0.5),
                                          onPressed: () async {
                                            couponController.text = code;
                                            final validation =
                                                await propProvider
                                                    .validateSubscriptionCoupon(
                                              code,
                                              planId,
                                              propertyCategory: _category,
                                              propertyType: _propertyType,
                                              bhkType: _bhkType,
                                              areaSqft: _selectedAreaSqft(),
                                            );
                                            if (validation != null &&
                                                validation['valid'] == true) {
                                              setModalState(() {
                                                appliedCouponCode = code;
                                                discountAmount = (validation[
                                                            'discount_amount']
                                                        as num)
                                                    .toDouble();
                                                validatedTaxAmount =
                                                    (validation['tax_amount']
                                                            as num?)
                                                        ?.toDouble();
                                                payableAmount = ((validation[
                                                                'payable_amount'] ??
                                                            validation[
                                                                'total_amount'])
                                                        as num?)
                                                    ?.toDouble();
                                                couponError = '';
                                              });
                                            } else {
                                              setModalState(() {
                                                appliedCouponCode = null;
                                                discountAmount = 0.0;
                                                payableAmount = null;
                                                validatedTaxAmount = null;
                                                couponError = 'Invalid coupon';
                                              });
                                            }
                                          },
                                        );
                                      },
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 16),
                                ElevatedButton(
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: AppTheme.primary,
                                    foregroundColor: Colors.white,
                                    padding: const EdgeInsets.symmetric(
                                        vertical: 12),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                  ),
                                  onPressed: () {
                                    Navigator.pop(context);
                                    _processSubscriptionPayment(
                                      propertyId,
                                      planId,
                                      name,
                                      monthlyPrice,
                                      couponCode: appliedCouponCode,
                                    );
                                  },
                                  child: const Center(
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(
                                          'Proceed to Review & Pay',
                                          style: TextStyle(
                                              fontWeight: FontWeight.bold,
                                              fontSize: 14),
                                        ),
                                        Text(
                                          'Secure & Safe Checkout',
                                          style: TextStyle(
                                              fontWeight: FontWeight.w600,
                                              fontSize: 10,
                                              color: Colors.white70),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  void _processSubscriptionPayment(
      String propertyId, String planId, String planName, double amount,
      {String? couponCode}) async {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => const Center(
        child: CircularProgressIndicator(color: AppTheme.primary),
      ),
    );

    try {
      final propProvider =
          Provider.of<PropertyProvider>(context, listen: false);
      final subResult = await propProvider.subscribeToPlan(planId, propertyId,
          couponCode: couponCode);

      if (mounted) Navigator.pop(context); // Close loader

      if (subResult == null) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content:
                    Text('Failed to initiate subscription. Please try again.')),
          );
        }
        return;
      }

      final subscriptionId = (subResult['subscription_id'] ?? '').toString();
      final razorpayOrderId = (subResult['razorpay_order_id'] ?? '').toString();
      final keyId = (subResult['razorpay_key_id'] ?? '').toString();
      final currency = (subResult['currency'] ?? 'INR').toString();
      final amountPaise = (subResult['amount'] as num?)?.toInt() ??
          (subResult['payable_amount'] is num
              ? ((subResult['payable_amount'] as num).toDouble() * 100).round()
              : (amount * 100).round());
      final isMock = subResult['is_mock'] == true;

      if (mounted) {
        if (!isMock && keyId.isNotEmpty && razorpayOrderId.isNotEmpty) {
          _openRazorpayCheckout(
            propertyId: propertyId,
            subscriptionId: subscriptionId,
            razorpayOrderId: razorpayOrderId,
            keyId: keyId,
            currency: currency,
            planName: planName,
            amountPaise: amountPaise,
          );
          return;
        }

        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
                'Payment is unavailable. Please try again after payment setup is complete.'),
          ),
        );
      }
    } catch (e) {
      if (mounted) Navigator.pop(context);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error initiating subscription: $e')),
        );
      }
    }
  }

  void _openRazorpayCheckout({
    required String propertyId,
    required String subscriptionId,
    required String razorpayOrderId,
    required String keyId,
    required String currency,
    required String planName,
    required int amountPaise,
  }) {
    final authProvider = Provider.of<AuthProvider>(context, listen: false);
    final user = authProvider.currentUser;
    _pendingPaymentPropertyId = propertyId;
    _pendingPaymentSubscriptionId = subscriptionId;
    _pendingPaymentOrderId = razorpayOrderId;

    final options = {
      'key': keyId,
      'amount': amountPaise,
      'currency': currency,
      'name': 'X-Space360',
      'description': '$planName Subscription',
      'order_id': razorpayOrderId,
      'prefill': {
        'contact': user?.phone ?? '',
        'email': user?.email ?? '',
        'name': user?.fullName ?? '',
      },
      'theme': {'color': '#D9A441'},
    };

    try {
      _razorpay.open(options);
    } catch (e) {
      _pendingPaymentPropertyId = null;
      _pendingPaymentSubscriptionId = null;
      _pendingPaymentOrderId = null;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to open Razorpay: $e')),
      );
    }
  }

  void _handleRazorpaySuccess(PaymentSuccessResponse response) {
    final propertyId = _pendingPaymentPropertyId;
    final subscriptionId = _pendingPaymentSubscriptionId;
    final orderId = response.orderId ?? _pendingPaymentOrderId;
    final paymentId = response.paymentId;
    final signature = response.signature;

    _pendingPaymentPropertyId = null;
    _pendingPaymentSubscriptionId = null;
    _pendingPaymentOrderId = null;

    if (propertyId == null ||
        subscriptionId == null ||
        orderId == null ||
        paymentId == null ||
        signature == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Payment response was incomplete.')),
      );
      return;
    }

    _confirmLiveSubscriptionPayment(
      propertyId: propertyId,
      subscriptionId: subscriptionId,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature,
    );
  }

  void _handleRazorpayError(PaymentFailureResponse response) {
    _pendingPaymentPropertyId = null;
    _pendingPaymentSubscriptionId = null;
    _pendingPaymentOrderId = null;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(response.message ?? 'Payment cancelled or failed.'),
      ),
    );
  }

  void _handleExternalWallet(ExternalWalletResponse response) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
            'External wallet selected: ${response.walletName ?? 'wallet'}'),
      ),
    );
  }

  void _confirmLiveSubscriptionPayment({
    required String propertyId,
    required String subscriptionId,
    required String razorpayOrderId,
    required String razorpayPaymentId,
    required String razorpaySignature,
  }) async {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => const Center(
        child: CircularProgressIndicator(color: AppTheme.primary),
      ),
    );

    try {
      final propProvider =
          Provider.of<PropertyProvider>(context, listen: false);
      final paymentSuccess = await propProvider.confirmSubscriptionPayment(
        subscriptionId: subscriptionId,
        razorpayPaymentId: razorpayPaymentId,
        razorpayOrderId: razorpayOrderId,
        razorpaySignature: razorpaySignature,
      );

      if (!paymentSuccess) {
        if (mounted) Navigator.pop(context);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content: Text('Payment verification failed on server.')),
          );
        }
        return;
      }

      _paidNow = true;
      final verificationSuccess =
          await propProvider.submitForVerification(propertyId);

      if (mounted) Navigator.pop(context);

      if (verificationSuccess) {
        await _clearDraft();
        if (mounted) {
          _showFinalSuccessDialog();
        }
      } else if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text(
                  'Payment verified, but verification submission failed.')),
        );
      }
    } catch (e) {
      if (mounted) Navigator.pop(context);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error verifying payment: $e')),
        );
      }
    }
  }

  void _showFinalSuccessDialog({bool alreadySubscribed = false}) {
    final authProvider = Provider.of<AuthProvider>(context, listen: false);
    final hostEmail =
        authProvider.currentUser?.email ?? 'your registered email';

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (BuildContext context) {
        return Dialog(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.green.withOpacity(0.1),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.check_circle_outline,
                    color: Colors.green,
                    size: 48,
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  alreadySubscribed && _hasActiveSubscription()
                      ? 'Listing submitted!'
                      : 'Listing submitted!',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 20,
                    color: AppTheme.charcoal,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  alreadySubscribed
                      ? (_hasActiveSubscription()
                          ? 'Our Relationship Manager will review the listing, validate the details and notify you once it goes live. Typical review time is within 48 hours.'
                          : 'Our Relationship Manager will review the listing, validate the details and notify you once it goes live. Typical review time is within 48 hours.')
                      : 'Property payment successful and listing submitted for verification. An invoice has been emailed to:',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: Colors.grey[600],
                  ),
                ),
                if (!alreadySubscribed) ...[
                  const SizedBox(height: 6),
                  Text(
                    hostEmail,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.primary,
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                Text(
                  alreadySubscribed
                      ? 'In-App notification has been sent.'
                      : 'Confirmation SMS and In-App notification have been sent.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12,
                    fontStyle: FontStyle.italic,
                    color: Colors.grey[500],
                  ),
                ),
                const SizedBox(height: 24),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 24, vertical: 12),
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12)),
                  ),
                  onPressed: () {
                    Navigator.pop(context); // Dialog
                    Navigator.pop(context); // Wizard Screen
                  },
                  child: const Text(
                    'Go to Dashboard',
                    style: TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildFieldLabel(String label) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6.0, top: 12.0),
      child: Text(
        label.toUpperCase(),
        style: const TextStyle(
          fontWeight: FontWeight.w600,
          color: AppTheme.charcoalLight,
          fontSize: 11,
          letterSpacing: 0,
        ),
      ),
    );
  }

  double? _selectedAreaSqft() => double.tryParse(_areaController.text.trim());

  bool _showAnnualBilling() => false;

  String? _normalizePlanValue(dynamic value) {
    final text = value?.toString().trim().toLowerCase();
    return text == null || text.isEmpty ? null : text;
  }

  bool _sqftRangeMatches(dynamic rangeValue, double? areaSqft) {
    if (rangeValue == null || areaSqft == null) return true;
    var text = rangeValue.toString().toLowerCase();
    text = text
        .replaceAll('sqft', '')
        .replaceAll('sq.ft', '')
        .replaceAll(',', '')
        .replaceAll(' ', '');
    const aliases = {
      'small': '<500',
      'medium': '500-2000',
      'large': '2000-5000',
      'extra_large': '5000+',
      'extralarge': '5000+',
    };
    text = aliases[text] ?? text;
    final numeric = double.tryParse(
      text.replaceAll(RegExp(r'[<>=+]'), '').split('-').first,
    );
    if (numeric == null && !text.contains('-')) return true;

    if (text.startsWith('<='))
      return areaSqft <= double.parse(text.substring(2));
    if (text.startsWith('>='))
      return areaSqft >= double.parse(text.substring(2));
    if (text.startsWith('<')) return areaSqft < double.parse(text.substring(1));
    if (text.startsWith('>')) return areaSqft > double.parse(text.substring(1));
    if (text.endsWith('+'))
      return areaSqft >= double.parse(text.substring(0, text.length - 1));
    if (text.contains('-')) {
      final parts = text.split('-');
      final start = double.tryParse(parts.first);
      final end = double.tryParse(parts.last);
      if (start == null || end == null) return true;
      return areaSqft >= start && areaSqft <= end;
    }
    return true;
  }

  bool _subscriptionPlanMatches(dynamic plan) {
    if (plan is! Map) return false;
    final planType = _normalizePlanValue(plan['plan_type']);
    final category = _normalizePlanValue(plan['property_category']);
    final propertyType = _normalizePlanValue(plan['property_type']);
    final bhk = _normalizePlanValue(plan['bhk_type']);
    if (category != null && category != _category.toLowerCase()) return false;
    if (propertyType != null && propertyType != _propertyType.toLowerCase()) {
      return false;
    }
    return _subscriptionTargets().any((target) =>
        (planType == null ||
            planType == _targetSubscriptionPlanType(target.bhk)) &&
        (bhk == null || bhk == target.bhk.toLowerCase()) &&
        _sqftRangeMatches(plan['sqft_range'], target.area));
  }

  String _targetSubscriptionPlanType(String bhkType) {
    if (_category == 'commercial') return 'commercial';
    if (_category == 'event_venue') return 'event_venue';

    const bhkPlanMap = {
      'studio': 'studio',
      '1bhk': '1bhk',
      '2bhk': '2bhk',
      '3bhk': '3bhk',
      '4bhk': '4bhk',
      '5bhk': '4bhk_plus',
    };
    return bhkPlanMap[bhkType.toLowerCase()] ?? '1bhk';
  }

  String _subscriptionSelectionLabel() {
    final area = _selectedAreaSqft();
    if (_category == 'commercial') {
      return 'Commercial space${area == null ? '' : ' - ${area.toStringAsFixed(0)} sqft'}';
    }
    if (_category == 'event_venue') {
      return 'Event venue${area == null ? '' : ' - ${area.toStringAsFixed(0)} sqft'}';
    }
    return _bhkType.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        title: const Text('List Your Property',
            style: TextStyle(
                color: AppTheme.charcoal, fontWeight: FontWeight.bold)),
        backgroundColor: AppTheme.white,
        elevation: 0.5,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back, color: AppTheme.charcoal),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: Column(
        children: [
          // Step progress indicator bar
          _buildProgressStepper(),

          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24.0),
              child: Form(
                key: _formKey,
                child: _buildActiveStepView(textTheme),
              ),
            ),
          ),

          // Navigation control buttons
          _buildNavigationControls(),
        ],
      ),
    );
  }

  Widget _buildProgressStepper() {
    return Container(
      color: AppTheme.white,
      padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 20),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: List.generate(_stepHeaders.length, (index) {
              final isActive = index == _currentStep;
              final isDone = index < _currentStep;

              return Expanded(
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 15,
                      backgroundColor: isDone
                          ? Colors.green
                          : isActive
                              ? AppTheme.primary
                              : AppTheme.stone,
                      child: isDone
                          ? const Icon(Icons.check,
                              size: 14, color: Colors.white)
                          : Text(
                              '${index + 1}',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: isActive
                                    ? Colors.white
                                    : AppTheme.charcoalMuted,
                              ),
                            ),
                    ),
                    if (index < _stepHeaders.length - 1)
                      Expanded(
                        child: Container(
                          height: 2,
                          color: index < _currentStep
                              ? Colors.green
                              : AppTheme.stone,
                        ),
                      ),
                  ],
                ),
              );
            }),
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  'Step ${_currentStep + 1} of ${_stepHeaders.length}: ${_stepHeaders[_currentStep]['title']}',
                  style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 14,
                      color: AppTheme.charcoal),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildActiveStepView(TextTheme textTheme) {
    switch (_currentStep) {
      case 0:
        return _buildStepBasics(textTheme);
      case 1:
        return _buildStepLocation(textTheme);
      case 2:
        return _buildStepPricing(textTheme);
      case 3:
        return _buildStepAmenities(textTheme);
      case 4:
        return _buildStepPhotos(textTheme);
      case 5:
        return _buildStepSubscription(textTheme);
      case 6:
        return _buildStepReview(textTheme);
      default:
        return Container();
    }
  }

  Widget _buildStepBasics(TextTheme textTheme) {
    final types = _propertyTypesByCategory[_category] ?? [];
    final bhks = _bhkTypesByCategory[_category] ?? [];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Tell us about your place',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 4),
        const Text('Enter the basics and general parameters of your property.',
            style: TextStyle(fontSize: 13, color: AppTheme.charcoalLight)),
        const SizedBox(height: 20),
        _buildFieldLabel('Title'),
        TextFormField(
          controller: _titleController,
          decoration: const InputDecoration(
            hintText: 'e.g., Cozy 2BHK with a sunset view',
          ),
        ),
        const SizedBox(height: 8),
        _buildFieldLabel('Category'),
        _buildBasicSelector(
          value: _category,
          title: 'Select Category',
          options: const [
            {'value': 'residential', 'label': 'Residential'},
            {'value': 'commercial', 'label': 'Commercial'},
            {'value': 'event_venue', 'label': 'Event Venue'},
          ],
          onSelected: (val) {
            setState(() {
              _category = val;
              _propertyType =
                  _propertyTypesByCategory[_category]!.first['value']!;
              _bhkType = _bhkTypesByCategory[_category]!.first['value']!;
              _resetSubscriptionSelection();
            });
          },
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildFieldLabel('Property type'),
                  _buildBasicSelector(
                    value: _propertyType,
                    title: 'Select Property Type',
                    options: types,
                    onSelected: (val) {
                      setState(() {
                        _propertyType = val;
                        _resetSubscriptionSelection();
                      });
                    },
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildFieldLabel('BHK / Size'),
                  _buildBasicSelector(
                    value: _bhkType,
                    title: 'Select BHK / Size',
                    options: bhks,
                    onSelected: (val) {
                      setState(() {
                        _bhkType = val;
                        _resetSubscriptionSelection();
                      });
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        _buildFieldLabel('Area (sq.ft)'),
        TextFormField(
          controller: _areaController,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            hintText: 'e.g., 950',
          ),
        ),
        const SizedBox(height: 8),
        ...[
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel(
                        '${_category == 'commercial' ? 'Cabins' : _category == 'event_venue' ? 'Green rooms' : 'Bedrooms'} (optional)'),
                    TextFormField(
                      controller: _bedroomsController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(hintText: 'e.g., 2'),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel(
                        '${_category == 'residential' ? 'Bathrooms' : 'Washrooms'} (optional)'),
                    TextFormField(
                      controller: _bathroomsController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(hintText: 'e.g., 2'),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
        ],
        _buildFieldLabel(_category == 'commercial'
            ? 'Maximum staff'
            : _category == 'event_venue'
                ? 'Maximum guest capacity'
                : 'Maximum guests'),
        TextFormField(
          controller: _maxGuestsController,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(hintText: 'e.g., 6'),
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _buildFieldLabel('Description'),
            _isGeneratingAI
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(
                        strokeWidth: 2, color: AppTheme.primary))
                : TextButton.icon(
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.primary,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(50, 30),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    icon: const Icon(Icons.auto_awesome, size: 12),
                    label: const Text('Generate with AI',
                        style: TextStyle(
                            fontSize: 10, fontWeight: FontWeight.w600)),
                    onPressed: _generateAIDescription,
                  ),
          ],
        ),
        TextFormField(
          controller: _descController,
          maxLines: 4,
          decoration: const InputDecoration(
            hintText:
                'Describe your space, neighbourhood, and what makes it special...',
          ),
        ),
      ],
    );
  }

  Widget _buildStepLocation(TextTheme textTheme) {
    // GPS, a maps link or a restored draft changed the location: show it
    if (_shownLatitude != _latitude) {
      _shownLatitude = _latitude;
      _latController.text = _latitude?.toString() ?? '';
    }
    if (_shownLongitude != _longitude) {
      _shownLongitude = _longitude;
      _lngController.text = _longitude?.toString() ?? '';
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Where is it?',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 4),
        const SizedBox(height: 16),
        GestureDetector(
          onTap: _isDetectingLocation ? null : _detectCurrentLocation,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: AppTheme.stone,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(
                  color: AppTheme.primary.withOpacity(0.3), width: 1),
            ),
            child: Row(
              children: [
                _isDetectingLocation
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: AppTheme.primary),
                      )
                    : const Icon(Icons.my_location,
                        color: AppTheme.primary, size: 18),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Use Current Location',
                        style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 13,
                            color: AppTheme.charcoal),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        _isDetectingLocation
                            ? 'Fetching GPS coordinates...'
                            : 'Auto-fill using your network/GPS location',
                        style: const TextStyle(
                            fontSize: 11, color: AppTheme.charcoalMuted),
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right,
                    color: AppTheme.charcoalMuted, size: 20),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        _buildFieldLabel('Street address'),
        TextFormField(
          controller: _addressController,
          decoration: const InputDecoration(
            hintText: 'Flat/House No, Building, Road details',
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildFieldLabel('City'),
                  TextFormField(
                    controller: _cityController,
                    decoration: const InputDecoration(
                      hintText: 'e.g., Pune',
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildFieldLabel('State'),
                  TextFormField(
                    controller: _stateController,
                    decoration: const InputDecoration(
                      hintText: 'e.g., Maharashtra',
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        _buildFieldLabel('Pin code'),
        TextFormField(
          key: const Key('location-pincode'),
          controller: _pincodeController,
          keyboardType: TextInputType.number,
          onChanged: _onPincodeChanged,
          decoration: const InputDecoration(
            hintText: '6 digit postal code',
          ),
        ),
        if (_fetchingPincode)
          const Padding(
            padding: EdgeInsets.only(top: 6),
            child: Text('Fetching location details...',
                style:
                    TextStyle(fontSize: 12, color: AppTheme.charcoalLight)),
          ),
        if (_pincodeError != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(_pincodeError!,
                style: const TextStyle(fontSize: 12, color: Colors.red)),
          ),
        if (_localities.isNotEmpty) ...[
          const SizedBox(height: 8),
          _buildFieldLabel('Select Area / Locality / Post Office'),
          DropdownButtonFormField<String>(
            key: const Key('location-locality'),
            isExpanded: true,
            hint: const Text('-- Select Locality --'),
            items: [
              for (final locality in _localities)
                DropdownMenuItem(value: locality, child: Text(locality)),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _addressController.text = v);
            },
          ),
        ],
        const SizedBox(height: 8),
        _buildFieldLabel('Google Maps URL'),
        TextFormField(
          controller: _mapsUrlController,
          onChanged: _onMapsUrlChanged,
          decoration: InputDecoration(
            hintText: 'Paste shared maps.google.com URL',
            suffixIcon: _isParsingMapsUrl
                ? const Padding(
                    padding: EdgeInsets.all(12.0),
                    child: SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: AppTheme.primary),
                    ),
                  )
                : IconButton(
                    icon: const Icon(Icons.flash_on,
                        color: AppTheme.primary, size: 20),
                    onPressed: () => _onMapsUrlChanged(_mapsUrlController.text),
                    tooltip: 'Auto-fill from URL',
                  ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildFieldLabel('Latitude (If Applicable)'),
                  TextFormField(
                    key: const Key('location-lat'),
                    controller: _latController,
                    keyboardType: const TextInputType.numberWithOptions(
                        decimal: true, signed: true),
                    onChanged: (_) => _onCoordinateTyped(),
                    decoration: const InputDecoration(hintText: '15.5736'),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildFieldLabel('Longitude (If Applicable)'),
                  TextFormField(
                    key: const Key('location-lng'),
                    controller: _lngController,
                    keyboardType: const TextInputType.numberWithOptions(
                        decimal: true, signed: true),
                    onChanged: (_) => _onCoordinateTyped(),
                    decoration: const InputDecoration(hintText: '73.7407'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildBookingAndUnitsSection(bool isEventVenue) {
    Widget choice(String label, bool active, VoidCallback onTap) {
      return Expanded(
        child: GestureDetector(
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 13),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: active ? const Color(0xFF1B1924) : Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                  color: active ? const Color(0xFF1B1924) : AppTheme.border),
            ),
            child: Text(label,
                style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: active ? Colors.white : AppTheme.charcoal)),
          ),
        ),
      );
    }

    Future<void> pickTime(bool checkIn) async {
      final current = checkIn ? _checkInTime : _checkOutTime;
      final parts = current.split(':');
      final picked = await showTimePicker(
        context: context,
        initialTime: TimeOfDay(
            hour: int.tryParse(parts.first) ?? 12,
            minute: parts.length > 1 ? (int.tryParse(parts[1]) ?? 0) : 0),
      );
      if (picked == null) return;
      final text =
          '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
      setState(() => checkIn ? _checkInTime = text : _checkOutTime = text);
    }

    Widget timeField(String label, String value, bool checkIn) {
      return Expanded(
        child: GestureDetector(
          onTap: () => pickTime(checkIn),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label,
                    style: const TextStyle(
                        fontSize: 11, color: AppTheme.charcoalLight)),
                const SizedBox(height: 2),
                Row(
                  children: [
                    const Icon(Icons.access_time, size: 16),
                    const SizedBox(width: 6),
                    Text(value,
                        style: const TextStyle(
                            fontSize: 15, fontWeight: FontWeight.w600)),
                  ],
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildFieldLabel('Booking mode'),
        Row(
          children: [
            choice('Instant booking', _instantBooking,
                () => setState(() => _instantBooking = true)),
            const SizedBox(width: 10),
            choice('Host approval', !_instantBooking,
                () => setState(() => _instantBooking = false)),
          ],
        ),
        const SizedBox(height: 6),
        Text(
          _instantBooking
              ? 'Guests are confirmed as soon as they pay.'
              : 'You approve each request within 24 hours; guests pay after approval.',
          style: const TextStyle(fontSize: 12, color: AppTheme.charcoalLight),
        ),
        if (!isEventVenue) ...[
          const SizedBox(height: 16),
          _buildFieldLabel('Check-in and check-out time'),
          Row(
            children: [
              timeField('Check-in', _checkInTime, true),
              const SizedBox(width: 10),
              timeField('Check-out', _checkOutTime, false),
            ],
          ),
          const SizedBox(height: 18),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _hasUnits,
            activeColor: const Color(0xFF1B1924),
            onChanged: (v) => setState(() {
              _hasUnits = v;
              if (v && _units.isEmpty) _units.add(_UnitDraft.blank(_bhkTypesByCategory[_category]?.first['value'] ?? ''));
            }),
            title: const Text('Property with units',
                style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600)),
            subtitle: const Text(
                'Rooms, flats or offices guests book one by one, each with its own price and tier.',
                style: TextStyle(fontSize: 12)),
          ),
          if (_hasUnits) ...[
            for (var i = 0; i < _units.length; i++) _buildUnitCard(i),
            if (_units.isNotEmpty) _buildClassPhotos(),
            OutlinedButton.icon(
              onPressed: () => setState(() {
                final blank = _UnitDraft.blank(_bhkTypesByCategory[_category]?.first['value'] ?? '');
                blank.images.addAll(_classPhotos('standard'));
                _units.add(blank);
              }),
              icon: const Icon(Icons.add, size: 18),
              label: const Text('Add a unit'),
              style: OutlinedButton.styleFrom(
                foregroundColor: const Color(0xFF1B1924),
                side: const BorderSide(color: AppTheme.border),
                padding: const EdgeInsets.symmetric(vertical: 13),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 6),
            const Text(
                'The listing shows "Starting from" the lowest unit price. Weekend and festival price rules apply to every unit.',
                style:
                    TextStyle(fontSize: 12, color: AppTheme.charcoalLight)),
          ],
        ],
      ],
    );
  }

  String _unitPhotoBusy = '';

  /// Classes the host typed on any unit (beyond Standard / Deluxe / Premium).
  List<String> _customUnitClasses() {
    final out = <String>[];
    for (final u in _units) {
      if (u.tier.isNotEmpty && !_unitTiers.contains(u.tier) && !out.contains(u.tier)) {
        out.add(u.tier);
      }
    }
    return out;
  }

  Future<void> _addCustomUnitClass(_UnitDraft u) async {
    final controller = TextEditingController();
    final label = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add your own class'),
        content: TextField(
          controller: controller,
          maxLength: 24,
          autofocus: true,
          decoration: const InputDecoration(hintText: 'e.g. Suite, Villa wing'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          TextButton(
              onPressed: () => Navigator.pop(ctx, controller.text.trim()),
              child: const Text('Add')),
        ],
      ),
    );
    if (label != null && label.isNotEmpty) setState(() => _moveUnitToClass(u, label));
  }

  // Photos belong to a class (Deluxe, Premium...): upload once, every unit of that class shows them.
  String _classOf(_UnitDraft u) => u.tier.isEmpty ? 'standard' : u.tier;

  List<String> _classPhotos(String cls) {
    for (final u in _units) {
      if (_classOf(u) == cls && u.images.isNotEmpty) return u.images;
    }
    return <String>[];
  }

  void _setClassPhotos(String cls, List<String> images) {
    for (final u in _units) {
      if (_classOf(u) == cls) {
        u.images
          ..clear()
          ..addAll(images);
      }
    }
  }

  /// A unit moved to another class takes that class's photos.
  void _moveUnitToClass(_UnitDraft u, String tier) {
    u.tier = tier;
    final others = _units.where((o) => !identical(o, u) && _classOf(o) == _classOf(u));
    final source = others.where((o) => o.images.isNotEmpty);
    u.images
      ..clear()
      ..addAll(source.isEmpty ? const <String>[] : source.first.images);
  }

  List<String> _unitClassKeys() {
    const order = ['standard', 'deluxe', 'premium'];
    final keys = <String>{for (final u in _units) _classOf(u)}.toList();
    keys.sort((a, b) {
      final ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia == -1 ? 99 : ia).compareTo(ib == -1 ? 99 : ib);
    });
    return keys;
  }

  /// Classes whose rooms each carry their own photos ("Different photos for each room").
  final Set<String> _splitClasses = <String>{};

  bool _isSplitClass(String cls) {
    if (_splitClasses.contains(cls)) return true;
    final group = _units.where((u) => _classOf(u) == cls).toList();
    if (group.length < 2) return false;
    final first = group.first.images.join('|');
    return group.any((u) => u.images.join('|') != first);
  }

  /// Picks photos and uploads them straight away (same endpoint the website uses).
  /// With [unit] the photos go to that one room, otherwise to the whole class.
  Future<void> _pickClassPhotos(String cls, {_UnitDraft? unit}) async {
    final key = unit == null ? cls : 'unit:${unit.unitId}';
    final existing = List<String>.from(unit?.images ?? _classPhotos(cls));
    final room = 10 - existing.length;
    if (room <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('You can add up to 10 photos here')));
      return;
    }
    final picked = await ImagePicker().pickMultiImage(imageQuality: 85);
    if (picked.isEmpty) return;
    setState(() => _unitPhotoBusy = key);
    try {
      for (final file in picked.take(room)) {
        final form = FormData.fromMap({
          'file': MultipartFile.fromBytes(await file.readAsBytes(),
              filename: file.name),
        });
        final res = await ApiService().dio.post('/upload/image', data: form);
        final url = res.data['url']?.toString();
        if (url != null && url.isNotEmpty && !existing.contains(url)) {
          existing.add(url);
        }
      }
      if (unit != null) {
        unit.images
          ..clear()
          ..addAll(existing);
      } else {
        _setClassPhotos(cls, existing);
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Photo upload failed. Please try again.')));
      }
    }
    if (mounted) setState(() => _unitPhotoBusy = '');
  }

  /// Thumbnails with a remove button, plus an add tile.
  Widget _photoStrip(List<String> photos, String busyKey, VoidCallback onAdd,
      void Function(int) onRemove) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (var i = 0; i < photos.length; i++)
          Stack(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: Image.network(
                  AppConfig.resolveImageUrl(photos[i]),
                  width: 66,
                  height: 66,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Container(
                      width: 66, height: 66, color: Colors.grey.shade200),
                ),
              ),
              Positioned(
                top: 2,
                right: 2,
                child: GestureDetector(
                  onTap: () => setState(() => onRemove(i)),
                  child: Container(
                    padding: const EdgeInsets.all(3),
                    decoration: const BoxDecoration(
                        color: Colors.white, shape: BoxShape.circle),
                    child: Icon(Icons.close, size: 12, color: Colors.red.shade700),
                  ),
                ),
              ),
            ],
          ),
        GestureDetector(
          onTap: _unitPhotoBusy == busyKey ? null : onAdd,
          child: Container(
            width: 66,
            height: 66,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: photos.isEmpty ? Colors.red.shade300 : AppTheme.border),
              color: const Color(0xFFF7F7F7),
            ),
            child: _unitPhotoBusy == busyKey
                ? const Center(
                    child: SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2)))
                : const Icon(Icons.add_a_photo_outlined,
                    color: AppTheme.charcoalLight),
          ),
        ),
      ],
    );
  }

  /// "Room photos": every room needs photos. Rooms of one class can share one
  /// set, or each room can have its own (a cottage with a different bed or view).
  Widget _buildClassPhotos() {
    String cap(String c) => '${c[0].toUpperCase()}${c.substring(1)}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 16),
        const Text('Room photos (required)',
            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
        const SizedBox(height: 4),
        const Text(
            'Every room needs at least 1 photo. Rooms of the same class can share photos, or choose "Different photos for each room" if they look different.',
            style: TextStyle(fontSize: 12, color: AppTheme.charcoalLight)),
        const SizedBox(height: 10),
        for (final cls in _unitClassKeys())
          Builder(builder: (context) {
            final group = _units.where((u) => _classOf(u) == cls).toList();
            final split = group.length > 1 && _isSplitClass(cls);
            return Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${cap(cls)} · ${group.length} room(s)',
                      style: const TextStyle(
                          fontSize: 13.5, fontWeight: FontWeight.w700)),
                  if (group.length > 1) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: [
                        ChoiceChip(
                          label: const Text('Same photos for all rooms'),
                          selected: !split,
                          onSelected: (_) => setState(() {
                            _splitClasses.remove(cls);
                            final keep = List<String>.from(group.first.images);
                            _setClassPhotos(cls, keep);
                          }),
                        ),
                        ChoiceChip(
                          label: const Text('Different photos for each room'),
                          selected: split,
                          onSelected: (_) => setState(() => _splitClasses.add(cls)),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 8),
                  if (!split) ...[
                    Text(
                        group
                            .map((u) => u.name.text.trim().isEmpty ? 'Unnamed' : u.name.text.trim())
                            .join(', '),
                        style: const TextStyle(
                            fontSize: 11, color: AppTheme.charcoalLight)),
                    const SizedBox(height: 8),
                    _photoStrip(
                      _classPhotos(cls),
                      cls,
                      () => _pickClassPhotos(cls),
                      (i) {
                        final next = List<String>.from(_classPhotos(cls))..removeAt(i);
                        _setClassPhotos(cls, next);
                      },
                    ),
                    if (_classPhotos(cls).isEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('Add at least 1 photo',
                            style: TextStyle(fontSize: 11, color: Colors.red.shade700)),
                      ),
                  ] else
                    for (final u in group)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                                u.name.text.trim().isEmpty ? 'Unnamed room' : u.name.text.trim(),
                                style: const TextStyle(
                                    fontSize: 12.5, fontWeight: FontWeight.w600)),
                            const SizedBox(height: 6),
                            _photoStrip(
                              u.images,
                              'unit:${u.unitId}',
                              () => _pickClassPhotos(cls, unit: u),
                              (i) => u.images.removeAt(i),
                            ),
                            if (u.images.isEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: Text('Add at least 1 photo for this room',
                                    style: TextStyle(
                                        fontSize: 11, color: Colors.red.shade700)),
                              ),
                          ],
                        ),
                      ),
                ],
              ),
            );
          }),
      ],
    );
  }

  Widget _buildUnitCard(int index) {
    final u = _units[index];
    final bhkOptions = _bhkTypesByCategory[_category] ?? const [];
    InputDecoration deco(String hint, {String? prefix}) => InputDecoration(
          hintText: hint,
          prefixText: prefix,
          isDense: true,
          contentPadding:
              const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        );
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text('Unit ${index + 1}',
                    style: const TextStyle(
                        fontSize: 14, fontWeight: FontWeight.w700)),
              ),
              if (_units.length > 1)
                IconButton(
                  constraints: const BoxConstraints(),
                  padding: EdgeInsets.zero,
                  icon: const Icon(Icons.delete_outline,
                      color: Colors.redAccent, size: 20),
                  onPressed: () => setState(() {
                    _units[index].dispose();
                    _units.removeAt(index);
                  }),
                ),
            ],
          ),
          const SizedBox(height: 8),
          TextFormField(
              controller: u.name, decoration: deco('Unit name, e.g. Deluxe Room 101')),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: TextFormField(
                    controller: u.area,
                    keyboardType: TextInputType.number,
                    decoration: deco('Area sq.ft')),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextFormField(
                    controller: u.guests,
                    keyboardType: TextInputType.number,
                    decoration: deco('Max guests')),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (bhkOptions.isNotEmpty)
            DropdownButtonFormField<String>(
              value: bhkOptions.any((o) => o['value'] == u.bhk) ? u.bhk : null,
              isExpanded: true,
              decoration: deco('Size'),
              items: [
                for (final o in bhkOptions)
                  DropdownMenuItem(value: o['value'], child: Text(o['label']!)),
              ],
              onChanged: (v) => setState(() => u.bhk = v ?? ''),
            ),
          const SizedBox(height: 10),
          const Text('Class',
              style: TextStyle(fontSize: 11, color: AppTheme.charcoalLight)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final t in [..._unitTiers, ..._customUnitClasses()])
                GestureDetector(
                  onTap: () => setState(() => _moveUnitToClass(u, t)),
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: u.tier == t ? const Color(0xFF1B1924) : Colors.white,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                          color: u.tier == t
                              ? const Color(0xFF1B1924)
                              : AppTheme.border),
                    ),
                    child: Text('${t[0].toUpperCase()}${t.substring(1)}',
                        style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            color: u.tier == t ? Colors.white : AppTheme.charcoal)),
                  ),
                ),
              GestureDetector(
                onTap: () => _addCustomUnitClass(u),
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppTheme.border),
                  ),
                  child: const Text('+ Your own class',
                      style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: AppTheme.charcoal)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          TextFormField(
              controller: u.price,
              keyboardType: TextInputType.number,
              decoration: deco(_category == 'commercial' || _category == 'event_venue' ? 'Price per ${PropertyModel.unitFor(_category == 'commercial' ? _pricingCycle : '', residential: false)}' : 'Price per night', prefix: '\u20b9 ')),
        ],
      ),
    );
  }

  Widget _buildStepPricing(TextTheme textTheme) {
    List<DropdownMenuItem<String>> pricingCycleItems = [];
    if (_category == 'residential') {
      pricingCycleItems = const [
        DropdownMenuItem(value: 'day', child: Text('Per Day/Night')),
      ];
    } else if (_category == 'commercial') {
      pricingCycleItems = const [
        DropdownMenuItem(value: 'day', child: Text('Per Day')),
        DropdownMenuItem(value: 'hourly', child: Text('Hourly')),
        DropdownMenuItem(value: 'weekly', child: Text('Weekly')),
        DropdownMenuItem(value: 'monthly', child: Text('Monthly')),
      ];
    } else {
      // event_venue
      pricingCycleItems = const [
        DropdownMenuItem(value: 'day', child: Text('Per Day')),
      ];
    }

    // Ensure the current pricing cycle selection is valid for this category
    if (_category == 'residential' && _pricingCycle != 'day') {
      _pricingCycle = 'day';
    } else if (_category == 'event_venue' && _pricingCycle != 'day') {
      _pricingCycle = 'day';
    } else if (_category == 'commercial' &&
        !const {'day', 'hourly', 'weekly', 'monthly'}.contains(_pricingCycle)) {
      _pricingCycle = 'day';
    }

    final isEventVenue = _category == 'event_venue';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Pricing & rules',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 4),
        const SizedBox(height: 20),
        _buildBookingAndUnitsSection(isEventVenue),
        const SizedBox(height: 20),
        if (isEventVenue) ...[
          _buildFieldLabel('Food Option (Select exactly one)'),
          Wrap(
            spacing: 8,
            children: [
              for (final option in const {
                'veg': 'Veg Only',
                'non_veg': 'Non-Veg Only',
                'both': 'Both Veg & Non-Veg',
              }.entries)
                ChoiceChip(
                  label: Text(option.value),
                  selected: _foodType == option.key,
                  onSelected: (_) => setState(() {
                    _foodType = option.key;
                    _hasVeg = option.key != 'non_veg';
                    _hasNonVeg = option.key != 'veg';
                    if (!_hasVeg) _vegPriceController.clear();
                    if (!_hasNonVeg) _nonVegPriceController.clear();
                  }),
                ),
            ],
          ),
          const SizedBox(height: 8),
          ..._platePriceFields(),
          const SizedBox(height: 12),

          // Venue Price per day & Cycle side-by-side
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel('Venue Price per day (₹)'),
                    TextFormField(
                      controller: _priceController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        prefixText: '₹ ',
                        hintText: 'e.g., 15000',
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel('Pricing unit'),
                    DropdownButtonFormField<String>(
                      value: _pricingCycle,
                      isExpanded: true,
                      decoration: const InputDecoration(
                          contentPadding: EdgeInsets.symmetric(
                              horizontal: 16, vertical: 12)),
                      items: pricingCycleItems,
                      onChanged: null, // Disabled, always Per Day
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),

          // Package details header
          _buildFieldLabel('Package Details (Veg & Non-Veg Inclusions)'),
          const SizedBox(height: 10),

          ..._packageEditors(),
        ] else ...[
          // Standard Price & Cycle input
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel('Price'),
                    TextFormField(
                      controller: _priceController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        prefixText: '₹ ',
                        hintText: 'e.g., 2500',
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel('Pricing unit'),
                    DropdownButtonFormField<String>(
                      value: _pricingCycle,
                      isExpanded: true,
                      decoration: const InputDecoration(
                          contentPadding: EdgeInsets.symmetric(
                              horizontal: 16, vertical: 12)),
                      items: pricingCycleItems,
                      onChanged: pricingCycleItems.length > 1
                          ? (val) => setState(() => _pricingCycle = val!)
                          : null,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
        if (!isEventVenue) ...[
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel(_category == 'commercial'
                        ? 'Per person/staff price'
                        : 'Per person price'),
                    TextFormField(
                      controller: _perPersonPriceController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        prefixText: '₹ ',
                        hintText: '0',
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildFieldLabel(_category == 'commercial'
                        ? 'Extra person/staff price'
                        : 'Extra person price'),
                    TextFormField(
                      controller: _extraGuestPriceController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        prefixText: '₹ ',
                        hintText: 'e.g., 500',
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _buildFieldLabel(_category != 'commercial'
              ? 'Minimum stay (nights)'
              : 'Minimum duration (${const {
                  'hourly': 'hours',
                  'weekly': 'weeks',
                  'monthly': 'months'
                }[_pricingCycle] ?? 'days'})'),
          TextFormField(
            controller: _minStayController,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(
              hintText: 'e.g., 1 (night/hour)',
            ),
          ),
          const SizedBox(height: 8),
          _buildFieldLabel(_category == 'commercial'
              ? 'House rules'
              : 'House rules'),
          const SizedBox(height: 6),
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: _rulesControllers.length,
            itemBuilder: (context, idx) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12.0),
                child: Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _rulesControllers[idx],
                        decoration: InputDecoration(
                          hintText: _category == 'commercial'
                              ? 'e.g., Dress code, No external visitors...'
                              : 'e.g., No smoking, no pets...',
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 16, vertical: 14),
                          filled: true,
                          fillColor: AppTheme.stone,
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(
                                color: AppTheme.primary, width: 1.0),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(
                                color: AppTheme.primary, width: 1.5),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton(
                      icon: const Icon(Icons.delete_outline,
                          color: AppTheme.primary, size: 24),
                      onPressed: () {
                        setState(() {
                          _rulesControllers[idx].dispose();
                          _rulesControllers.removeAt(idx);
                        });
                      },
                    ),
                  ],
                ),
              );
            },
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              icon: const Icon(Icons.add, size: 18, color: AppTheme.primary),
              label: Text(
                _category == 'commercial'
                    ? 'Add Office Rule'
                    : 'Add House Rule',
                style: const TextStyle(
                    color: AppTheme.primary,
                    fontWeight: FontWeight.bold,
                    fontSize: 13),
              ),
              style: TextButton.styleFrom(
                padding: EdgeInsets.zero,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              onPressed: () {
                setState(() {
                  _rulesControllers.add(TextEditingController());
                });
              },
            ),
          ),
          const SizedBox(height: 16),
          _buildCustomSwitchRow(
            'Pet-friendly',
            _petFriendly,
            (val) => setState(() => _petFriendly = val),
          ),
          _buildCustomSwitchRow(
            'Smoking allowed',
            _smokingAllowed,
            (val) => setState(() => _smokingAllowed = val),
          ),
          const SizedBox(height: 16),
          const Divider(),
          const SizedBox(height: 12),
          const Text(
            'Additional Services',
            style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
          const SizedBox(height: 8),
          _buildCustomSwitchRow(
            'Cook service available at property',
            _hasCook,
            (val) => setState(() {
              _hasCook = val;
              if (!val) _cookPriceController.clear();
            }),
          ),
          if (_hasCook) ...[
            const SizedBox(height: 8),
            _buildFieldLabel('Cook Price per day (₹)'),
            TextFormField(
              controller: _cookPriceController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                prefixText: '₹ ',
                hintText: 'e.g., 500',
              ),
            ),
            const SizedBox(height: 12),
            _buildFieldLabel('Food / Catering Menu Options (Veg/Non-Veg Packages)'),
            _buildCustomSwitchRow('Vegetarian Food Available', _hasVeg,
                (val) => setState(() {
                      _hasVeg = val;
                      if (!val) _vegPriceController.clear();
                    })),
            _buildCustomSwitchRow('Non-Vegetarian Food Available', _hasNonVeg,
                (val) => setState(() {
                      _hasNonVeg = val;
                      if (!val) _nonVegPriceController.clear();
                    })),
            ..._platePriceFields(),
            const SizedBox(height: 8),
            ..._packageEditors(),
          ],
          const SizedBox(height: 8),
          _buildCustomSwitchRow(
            'Self cooking option available (Guests can cook themselves)',
            _hasSelfCook,
            (val) => setState(() {
              _hasSelfCook = val;
            }),
          ),
          const SizedBox(height: 8),
          _buildCustomSwitchRow(
            'Taxi Service Available',
            _hasTaxi,
            (val) => setState(() {
              _hasTaxi = val;
            }),
          ),
        ],
      ],
    );
  }

  List<Widget> _platePriceFields() => [
        for (final field in [
          if (_hasVeg) ('Veg Price (per plate ₹)', _vegPriceController),
          if (_hasNonVeg)
            ('Non-Veg Price (per plate ₹)', _nonVegPriceController),
        ]) ...[
          _buildFieldLabel(field.$1),
          TextFormField(
            controller: field.$2,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(prefixText: '₹ '),
          ),
          const SizedBox(height: 8),
        ],
      ];

  List<Widget> _packageEditors() => [
        if (_hasVeg)
          _buildPackageCustomizer('veg', _vegPackageItems,
              Colors.green.shade50, Colors.green.shade900, AppTheme.white),
        if (_hasNonVeg)
          _buildPackageCustomizer('non_veg', _nonVegPackageItems,
              Colors.red.shade50, Colors.red.shade900, AppTheme.white),
      ];

  Widget _buildPackageCustomizer(String type, List<PackageItem> items,
      Color headerColor, Color headerTextColor, Color bgColor) {
    final title = type == 'veg' ? 'Vegetarian' : 'Non Vegetarian';
    final dotColor = type == 'veg' ? Colors.green : Colors.red;

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: AppTheme.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: headerColor,
              borderRadius: const BorderRadius.only(
                  topLeft: Radius.circular(11), topRight: Radius.circular(11)),
              border: const Border(bottom: BorderSide(color: AppTheme.border)),
            ),
            child: Row(
              children: [
                Container(
                  width: 12,
                  height: 12,
                  decoration: BoxDecoration(
                    color: dotColor,
                    shape: type == 'veg' ? BoxShape.rectangle : BoxShape.circle,
                    borderRadius:
                        type == 'veg' ? BorderRadius.circular(2) : null,
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  title,
                  style: TextStyle(
                      fontWeight: FontWeight.bold,
                      color: headerTextColor,
                      fontSize: 14),
                ),
              ],
            ),
          ),

          // Items list
          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: items.length,
            separatorBuilder: (context, index) =>
                const Divider(height: 1, color: AppTheme.border),
            itemBuilder: (context, index) {
              final item = items[index];

              return Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: TextFormField(
                        initialValue: item.name,
                        style: const TextStyle(
                            fontSize: 13,
                            color: AppTheme.charcoal,
                            fontWeight: FontWeight.w500),
                        decoration: const InputDecoration(
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: UnderlineInputBorder(
                              borderSide: BorderSide(
                                  color: AppTheme.primary, width: 1.0)),
                          contentPadding: EdgeInsets.zero,
                          filled: false,
                        ),
                        onChanged: (val) {
                          item.name = val;
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    Row(
                      children: [
                        IconButton(
                          icon: const Icon(Icons.remove_circle_outline,
                              size: 20, color: AppTheme.charcoalLight),
                          onPressed: item.count > 0
                              ? () => setState(() => item.count--)
                              : null,
                        ),
                        Container(
                          constraints: const BoxConstraints(minWidth: 24),
                          alignment: Alignment.center,
                          child: Text(
                            '${item.count}',
                            style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                                color: AppTheme.charcoal),
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.add_circle_outline,
                              size: 20, color: AppTheme.primary),
                          onPressed: () => setState(() => item.count++),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildCustomSwitchRow(
      String label, bool value, ValueChanged<bool> onChanged) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8.0),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              label,
              style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoal),
            ),
          ),
          const SizedBox(width: 12),
          GestureDetector(
            onTap: () => onChanged(!value),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 150),
              width: 44,
              height: 24,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.black, width: 1.5),
                color: Colors.white,
              ),
              child: Stack(
                children: [
                  AnimatedPositioned(
                    duration: const Duration(milliseconds: 150),
                    curve: Curves.easeIn,
                    left: value ? 22.0 : 2.0,
                    top: 2.0,
                    child: Container(
                      width: 17,
                      height: 17,
                      decoration: const BoxDecoration(
                        color: Colors.black,
                        shape: BoxShape.circle,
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

  Widget _buildTimingRow({
    required String title,
    required IconData icon,
    required Color iconBg,
    required Color iconColor,
    required String startKey,
    required String endKey,
  }) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: iconBg,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Icon(icon, size: 16, color: iconColor),
              ),
              const SizedBox(width: 8),
              Text(
                title,
                style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                    color: AppTheme.charcoal),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Row(
                  children: [
                    const Text('Start',
                        style: TextStyle(
                            fontSize: 12, color: AppTheme.charcoalLight)),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _buildTimePickerField(startKey),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Row(
                  children: [
                    const Text('End',
                        style: TextStyle(
                            fontSize: 12, color: AppTheme.charcoalLight)),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _buildTimePickerField(endKey),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildTimePickerField(String key) {
    final timeStr = _venuePolicies[key] as String? ?? '';
    return InkWell(
      onTap: () async {
        TimeOfDay initial = const TimeOfDay(hour: 9, minute: 0);
        if (timeStr.isNotEmpty) {
          final parts = timeStr.split(':');
          if (parts.length == 2) {
            final hh = int.tryParse(parts[0]) ?? 9;
            final mmParts = parts[1].split(' ');
            final mm = int.tryParse(mmParts[0]) ?? 0;
            initial = TimeOfDay(hour: hh, minute: mm);
          }
        }
        final selected = await showTimePicker(
          context: context,
          initialTime: initial,
        );
        if (selected != null) {
          setState(() {
            _venuePolicies[key] = selected.format(context);
          });
        }
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
        decoration: BoxDecoration(
          border: Border.all(color: AppTheme.border),
          borderRadius: BorderRadius.circular(8),
          color: AppTheme.white,
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                timeStr.isNotEmpty ? timeStr : 'Select time',
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                    fontSize: 13.5,
                    color: timeStr.isNotEmpty
                        ? AppTheme.charcoal
                        : AppTheme.charcoalMuted,
                    fontWeight: FontWeight.w600),
              ),
            ),
            const Icon(Icons.access_time,
                size: 17, color: AppTheme.charcoalLight),
          ],
        ),
      ),
    );
  }

  void _addCustomAmenity() {
    final raw = _customAmenityController.text.trim();
    if (raw.isEmpty) return;
    final slug = raw
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '');
    if (slug.isEmpty) return;
    final value = 'custom_$slug'; // same format as the website
    setState(() {
      if (!_selectedAmenities.contains(value)) _selectedAmenities.add(value);
      _customAmenityController.clear();
    });
  }

  Widget _buildStepAmenities(TextTheme textTheme) {
    final isEvent = _category == 'event_venue';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('What amenities do you offer?',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 4),
        const SizedBox(height: 20),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: _getAmenitiesForCategory(_category).map((amenity) {
            final value = amenity['value'] as String;
            final isSelected = _selectedAmenities.contains(value);
            return FilterChip(
              avatar: Icon(amenity['icon'] as IconData,
                  size: 16,
                  color: isSelected ? Colors.white : AppTheme.charcoalLight),
              label: Text(amenity['label'] as String),
              selected: isSelected,
              selectedColor: AppTheme.primary,
              checkmarkColor: Colors.white,
              backgroundColor: AppTheme.stone,
              side: BorderSide.none,
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8)),
              labelStyle: TextStyle(
                color: isSelected ? Colors.white : AppTheme.charcoal,
                fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                fontSize: 13,
              ),
              onSelected: (selected) {
                setState(() {
                  if (selected) {
                    _selectedAmenities.add(value);
                  } else {
                    _selectedAmenities.remove(value);
                  }
                });
              },
            );
          }).toList(),
        ),
        const SizedBox(height: 18),
        const Text('Add custom amenity',
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: TextFormField(
                controller: _customAmenityController,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(
                  hintText: 'e.g. Bonfire, Telescope',
                  isDense: true,
                ),
                onFieldSubmitted: (_) => _addCustomAmenity(),
              ),
            ),
            const SizedBox(width: 10),
            ElevatedButton(
              onPressed: _addCustomAmenity,
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF1B1924),
                foregroundColor: Colors.white,
                padding:
                    const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10)),
              ),
              child: const Text('Add'),
            ),
          ],
        ),
        if (_selectedAmenities.any((a) => a.startsWith('custom_'))) ...[
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final a in _selectedAmenities.where((a) => a.startsWith('custom_')))
                InputChip(
                  label: Text(a
                      .substring(7)
                      .replaceAll('_', ' ')
                      .split(' ')
                      .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}')
                      .join(' ')),
                  onDeleted: () => setState(() => _selectedAmenities.remove(a)),
                ),
            ],
          ),
        ],
        if (isEvent) ...[
          const SizedBox(height: 24),
          const Divider(),
          const SizedBox(height: 16),
          Text('Venue policies',
              style: textTheme.displayMedium?.copyWith(fontSize: 18)),
          const SizedBox(height: 16),

          // Morning / Afternoon / Evening Timings
          _buildTimingRow(
            title: 'Morning Timing',
            icon: Icons.wb_sunny_outlined,
            iconBg: Colors.amber.withOpacity(0.1),
            iconColor: Colors.amber,
            startKey: 'timings_morning_start',
            endKey: 'timings_morning_end',
          ),
          const SizedBox(height: 12),
          _buildTimingRow(
            title: 'Afternoon Timing',
            icon: Icons.wb_twilight,
            iconBg: Colors.orange.withOpacity(0.1),
            iconColor: Colors.orange,
            startKey: 'timings_afternoon_start',
            endKey: 'timings_afternoon_end',
          ),
          const SizedBox(height: 12),
          _buildTimingRow(
            title: 'Evening Timing',
            icon: Icons.nightlight_round,
            iconBg: Colors.indigo.withOpacity(0.1),
            iconColor: Colors.indigo,
            startKey: 'timings_evening_start',
            endKey: 'timings_evening_end',
          ),
          const SizedBox(height: 16),

          // Taxes & Advance
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('TAXES (%)',
                        style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.charcoalLight)),
                    const SizedBox(height: 6),
                    TextFormField(
                      controller: _taxesController,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                      decoration: InputDecoration(
                        border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide:
                                const BorderSide(color: AppTheme.border)),
                        enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide:
                                const BorderSide(color: AppTheme.border)),
                        focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide:
                                const BorderSide(color: AppTheme.primary)),
                        contentPadding: const EdgeInsets.symmetric(
                            horizontal: 16, vertical: 12),
                        hintText: '18.00',
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('ADVANCE BOOKING (%)',
                        style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.charcoalLight)),
                    const SizedBox(height: 6),
                    TextFormField(
                      controller: _advanceController,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide:
                                const BorderSide(color: AppTheme.border)),
                        enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide:
                                const BorderSide(color: AppTheme.border)),
                        focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide:
                                const BorderSide(color: AppTheme.primary)),
                        contentPadding: const EdgeInsets.symmetric(
                            horizontal: 16, vertical: 12),
                        hintText: '20',
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),

          // Lodging & Rooms
          const Text('Lodging & Rooms',
              style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoal)),
          const SizedBox(height: 10),
          _buildCustomSwitchRow(
            'Rooms Available',
            _venuePolicies['rooms_available'] as bool? ?? false,
            (v) => setState(() => _venuePolicies['rooms_available'] = v),
          ),
          if (_venuePolicies['rooms_available'] == true) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextFormField(
                    controller: _roomsCountController,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(color: AppTheme.border)),
                      enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(color: AppTheme.border)),
                      focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide:
                              const BorderSide(color: AppTheme.primary)),
                      contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 12),
                      hintText: 'No. of rooms',
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextFormField(
                    controller: _roomPriceController,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(color: AppTheme.border)),
                      enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: const BorderSide(color: AppTheme.border)),
                      focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide:
                              const BorderSide(color: AppTheme.primary)),
                      contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 12),
                      hintText: 'Avg price per room (₹)',
                    ),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 20),

          // Food & Decor
          const Text('Food & Decor',
              style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoal)),
          const SizedBox(height: 10),
          _buildCustomSwitchRow(
              'Food provided by venue',
              _venuePolicies['food_venue'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['food_venue'] = v)),
          _buildCustomSwitchRow(
              'No outside food allowed',
              _venuePolicies['food_outside'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['food_outside'] = v)),
          _buildCustomSwitchRow(
              'Non-Veg allowed',
              _venuePolicies['food_nonveg'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['food_nonveg'] = v)),
          _buildCustomSwitchRow(
              'Decor provided by venue',
              _venuePolicies['decor_venue'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['decor_venue'] = v)),
          _buildCustomSwitchRow(
              'Outside decorators allowed',
              _venuePolicies['decor_outside'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['decor_outside'] = v)),
          const SizedBox(height: 20),

          // Alcohol & Parking
          const Text('Alcohol & Parking',
              style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoal)),
          const SizedBox(height: 10),
          _buildCustomSwitchRow(
              'Alcohol allowed',
              _venuePolicies['alcohol_allowed'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['alcohol_allowed'] = v)),
          _buildCustomSwitchRow(
              'Outside alcohol allowed',
              _venuePolicies['alcohol_outside'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['alcohol_outside'] = v)),
          _buildCustomSwitchRow(
              'Valet parking provided',
              _venuePolicies['parking_valet'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['parking_valet'] = v)),
          const SizedBox(height: 8),
          TextFormField(
            controller: _parkingSpaceController,
            decoration: InputDecoration(
              border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppTheme.border)),
              enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppTheme.border)),
              focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppTheme.primary)),
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              hintText: 'Parking space (e.g. 200 vehicles)',
            ),
          ),
          const SizedBox(height: 20),

          // Other Policies
          const Text('Other Policies',
              style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoal)),
          const SizedBox(height: 10),
          _buildCustomSwitchRow(
              'Changing Room A/C',
              _venuePolicies['changing_room_ac'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['changing_room_ac'] = v)),
          _buildCustomSwitchRow(
              'Music allowed late',
              _venuePolicies['other_music'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['other_music'] = v)),
          _buildCustomSwitchRow(
              'Halls are air conditioned',
              _venuePolicies['other_ac'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['other_ac'] = v)),
          _buildCustomSwitchRow(
              'Baarat allowed',
              _venuePolicies['other_baarat'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['other_baarat'] = v)),
          _buildCustomSwitchRow(
              'Fire crackers allowed',
              _venuePolicies['other_firecrackers'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['other_firecrackers'] = v)),
          _buildCustomSwitchRow(
              'Hawan allowed',
              _venuePolicies['other_hawan'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['other_hawan'] = v)),
          _buildCustomSwitchRow(
              'Overnight wedding allowed',
              _venuePolicies['other_overnight'] as bool? ?? false,
              (v) => setState(() => _venuePolicies['other_overnight'] = v)),
        ],
      ],
    );
  }

  void _showPasteUrlDialog() {
    final controller = TextEditingController();
    showDialog(
      context: context,
      builder: (context) {
        return AlertDialog(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text('Paste Photo URL',
              style: TextStyle(
                  fontWeight: FontWeight.bold, color: AppTheme.charcoal)),
          content: TextField(
            controller: controller,
            decoration: InputDecoration(
              hintText:
                  'https://api.x-space360.in/api/uploads/property-image.jpg',
              border:
                  OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel',
                  style: TextStyle(color: AppTheme.charcoalLight)),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: () {
                final url = controller.text.trim();
                if (url.isNotEmpty) {
                  Navigator.pop(context);
                  _addImagePath(url);
                }
              },
              child: const Text('Add', style: TextStyle(color: Colors.white)),
            ),
          ],
        );
      },
    );
  }

  void _showPasteVideoUrlDialog() {
    final controller = TextEditingController();
    showDialog(
      context: context,
      builder: (context) {
        return AlertDialog(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text('Paste Video URL',
              style: TextStyle(
                  fontWeight: FontWeight.bold, color: AppTheme.charcoal)),
          content: TextField(
            controller: controller,
            decoration: InputDecoration(
              hintText:
                  'https://api.x-space360.in/api/uploads/property-video.mp4',
              border:
                  OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel',
                  style: TextStyle(color: AppTheme.charcoalLight)),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: () {
                final url = controller.text.trim();
                if (url.isNotEmpty) {
                  setState(() {
                    _videoUrl = url;
                  });
                }
                Navigator.pop(context);
              },
              child: const Text('Add',
                  style: TextStyle(
                      color: Colors.white, fontWeight: FontWeight.bold)),
            ),
          ],
        );
      },
    );
  }

  void _openVideoUploadSourceSelection() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Container(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Upload Video',
                style: Theme.of(context)
                    .textTheme
                    .displayMedium
                    ?.copyWith(fontSize: 18)),
            const SizedBox(height: 16),
            ListTile(
              leading: const Icon(Icons.video_library, color: AppTheme.primary),
              title: const Text('Choose Video from Gallery'),
              onTap: () async {
                Navigator.pop(context);
                final picked =
                    await ImagePicker().pickVideo(source: ImageSource.gallery);
                if (picked != null) {
                  await _uploadVideo(picked);
                }
              },
            ),
            ListTile(
              leading: const Icon(Icons.videocam, color: AppTheme.primary),
              title: const Text('Record Video with Camera'),
              onTap: () async {
                Navigator.pop(context);
                final picked =
                    await ImagePicker().pickVideo(source: ImageSource.camera);
                if (picked != null) {
                  await _uploadVideo(picked);
                }
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStepPhotos(TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Add photos',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 4),
        const Text(
            'Upload device photos or paste image URLs. The first photo is your cover.',
            style: TextStyle(fontSize: 13, color: AppTheme.charcoalLight)),
        const SizedBox(height: 20),

        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                foregroundColor: Colors.white,
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8)),
                elevation: 0,
              ),
              icon: _isUploadingPhoto
                  ? const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.upload, size: 16),
              label: Text(
                  _isUploadingPhoto ? 'Uploading…' : 'Upload from device',
                  style: const TextStyle(
                      fontSize: 13, fontWeight: FontWeight.bold)),
              onPressed: _isUploadingPhoto ? null : _openUploadSourceSelection,
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF5D6B77),
                foregroundColor: Colors.white,
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8)),
                elevation: 0,
              ),
              icon: const Icon(Icons.image_outlined, size: 16),
              label: const Text('Paste URL',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
              onPressed: _showPasteUrlDialog,
            ),
          ],
        ),
        const SizedBox(height: 24),

        if (_uploadedImages.isEmpty)
          Container(
            height: 120,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppTheme.white,
              borderRadius: BorderRadius.circular(16),
              border:
                  Border.all(color: AppTheme.border, style: BorderStyle.solid),
            ),
            child: const Text(
              'No photos yet',
              style: TextStyle(
                  color: AppTheme.charcoalMuted,
                  fontSize: 14,
                  fontWeight: FontWeight.w500),
            ),
          )
        else
          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: _uploadedImages.length,
            separatorBuilder: (context, index) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final parts = _uploadedImages[index].split('#');
              final imgPath = parts[0];
              final availableCategories =
                  _getPhotoCategoriesForCategory(_category);
              String imgCategory = parts.length > 1 ? parts[1] : '';
              if (!availableCategories.contains(imgCategory)) {
                imgCategory = ''; // not chosen yet: the host must pick one
              }
              final isNetwork = imgPath.startsWith('http');
              final isCover = index == 0;

              return Container(
                decoration: BoxDecoration(
                  color: AppTheme.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Left side: Image preview
                    Stack(
                      children: [
                        Container(
                          width: 100,
                          height: 100,
                          decoration: BoxDecoration(
                            borderRadius: const BorderRadius.only(
                              topLeft: Radius.circular(15),
                              bottomLeft: Radius.circular(15),
                            ),
                            image: DecorationImage(
                              image: isNetwork
                                  ? NetworkImage(imgPath) as ImageProvider
                                  : FileImage(File(imgPath)),
                              fit: BoxFit.cover,
                            ),
                          ),
                        ),
                        if (isCover)
                          Positioned(
                            top: 6,
                            left: 6,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppTheme.primary,
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: const Text(
                                'COVER',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 8,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 0,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),

                    // Right side: Category Dropdown & Details
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12.0, vertical: 8.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'PHOTO CATEGORY',
                              style: TextStyle(
                                fontSize: 9,
                                fontWeight: FontWeight.w600,
                                color: AppTheme.charcoalLight,
                                letterSpacing: 0,
                              ),
                            ),
                            const SizedBox(height: 4),
                            DropdownButtonFormField<String>(
                              value: imgCategory.isEmpty ? null : imgCategory,
                              isExpanded: true,
                              hint: const Text('Select category *',
                                  style: TextStyle(fontSize: 12)),
                              decoration: InputDecoration(
                                contentPadding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 8),
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(8),
                                  borderSide:
                                      const BorderSide(color: AppTheme.border),
                                ),
                                enabledBorder: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(8),
                                  borderSide:
                                      const BorderSide(color: AppTheme.border),
                                ),
                                focusedBorder: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(8),
                                  borderSide:
                                      const BorderSide(color: AppTheme.primary),
                                ),
                              ),
                              items: availableCategories.map((cat) {
                                return DropdownMenuItem(
                                    value: cat,
                                    child: Text(cat,
                                        style: const TextStyle(fontSize: 12)));
                              }).toList(),
                              onChanged: (newVal) {
                                if (newVal != null) {
                                  setState(() {
                                    _uploadedImages[index] = '$imgPath#$newVal';
                                  });
                                }
                              },
                            ),
                          ],
                        ),
                      ),
                    ),

                    // Delete Button
                    Padding(
                      padding: const EdgeInsets.only(top: 8.0, right: 8.0),
                      child: IconButton(
                        constraints: const BoxConstraints(),
                        padding: EdgeInsets.zero,
                        icon: const Icon(Icons.delete_outline,
                            color: Colors.redAccent, size: 20),
                        onPressed: () {
                          setState(() {
                            _uploadedImages.removeAt(index);
                          });
                        },
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        const SizedBox(height: 24),
        const Divider(color: AppTheme.border),
        const SizedBox(height: 16),
        Text('Add Videos',
            style: textTheme.displayMedium?.copyWith(fontSize: 18)),
        const SizedBox(height: 4),
        const Text(
          'Upload property video clips or add YouTube links (Shorts & Long videos) to showcase your space.',
          style: TextStyle(fontSize: 12, color: AppTheme.charcoalLight),
        ),
        const SizedBox(height: 16),

        // 1. Upload Video section
        Text('Property Video Clip',
            style: textTheme.bodyLarge
                ?.copyWith(fontWeight: FontWeight.bold, fontSize: 13)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                foregroundColor: Colors.white,
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8)),
                elevation: 0,
              ),
              icon: _isUploadingVideo
                  ? const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.video_library_outlined, size: 16),
              label: Text(
                  _isUploadingVideo ? 'Uploading…' : 'Upload from device',
                  style: const TextStyle(
                      fontSize: 13, fontWeight: FontWeight.bold)),
              onPressed:
                  _isUploadingVideo ? null : _openVideoUploadSourceSelection,
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF5D6B77),
                foregroundColor: Colors.white,
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8)),
                elevation: 0,
              ),
              icon: const Icon(Icons.link, size: 16),
              label: const Text('Paste Video URL',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
              onPressed: _showPasteVideoUrlDialog,
            ),
          ],
        ),
        const SizedBox(height: 12),

        // Display current video url if not null
        if (_videoUrl != null) ...[
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: AppTheme.stone,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppTheme.border),
            ),
            child: Row(
              children: [
                const Icon(Icons.play_circle_fill,
                    color: AppTheme.primary, size: 28),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Property Video Clip',
                          style: TextStyle(
                              fontSize: 12, fontWeight: FontWeight.bold)),
                      const SizedBox(height: 2),
                      Text(
                        _videoUrl!.startsWith('http')
                            ? _videoUrl!
                            : 'Local video file: ${_videoUrl!.split("/").last}',
                        style: const TextStyle(
                            fontSize: 10, color: AppTheme.charcoalMuted),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.delete_outline,
                      color: Colors.redAccent, size: 20),
                  onPressed: () {
                    setState(() {
                      _videoUrl = null;
                    });
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
        ],

        const Divider(color: AppTheme.border),
        const SizedBox(height: 12),

        // 2. YouTube links section
        Text('YouTube Shorts Link',
            style: textTheme.bodyLarge
                ?.copyWith(fontWeight: FontWeight.bold, fontSize: 13)),
        const SizedBox(height: 6),
        TextFormField(
          controller: _youtubeShortController,
          decoration: const InputDecoration(
            hintText: 'https://youtube.com/shorts/...',
            prefixIcon: Icon(Icons.play_arrow_outlined,
                color: AppTheme.primary, size: 20),
          ),
        ),
        const SizedBox(height: 12),

        Text('YouTube Long Video Link',
            style: textTheme.bodyLarge
                ?.copyWith(fontWeight: FontWeight.bold, fontSize: 13)),
        const SizedBox(height: 6),
        TextFormField(
          controller: _youtubeLongController,
          decoration: const InputDecoration(
            hintText: 'https://youtube.com/watch?v=...',
            prefixIcon: Icon(Icons.video_collection_outlined,
                color: AppTheme.primary, size: 20),
          ),
        ),
      ],
    );
  }

  /// Same list as the website, so the guest's "Spaces" section groups photos the same way.
  List<String> _getPhotoCategoriesForCategory(String category) {
    return const [
      'Living area',
      'Bedroom',
      'Kitchen',
      'Bathroom',
      'Balcony',
      'Exterior',
      'Other',
    ];
  }

  Widget _buildStepSubscription(TextTheme textTheme) {
    if (!_needsSubscription() && !_hasActiveSubscription()) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Choose your subscription',
              style: textTheme.displayMedium?.copyWith(fontSize: 20)),
          const SizedBox(height: 16),
          const Text('No subscription payment required',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
          const SizedBox(height: 12),
          const Text(
              'Continue to review and submit your property for verification. Existing paid subscriptions remain unchanged.'),
        ],
      );
    }
    if (_hasActiveSubscription()) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Choose your subscription',
              style: textTheme.displayMedium?.copyWith(fontSize: 20)),
          const SizedBox(height: 16),
          Card(
            elevation: 0,
            color: Colors.green.withValues(alpha: 0.06),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: BorderSide(color: Colors.green.withValues(alpha: 0.25)),
            ),
            child: const Padding(
              padding: EdgeInsets.all(20),
              child: Column(
                children: [
                  Icon(Icons.check_circle_outline,
                      color: Colors.green, size: 44),
                  SizedBox(height: 12),
                  Text(
                    'Active Subscription Found',
                    style: TextStyle(
                      color: AppTheme.charcoal,
                      fontWeight: FontWeight.bold,
                      fontSize: 18,
                    ),
                  ),
                  SizedBox(height: 8),
                  Text(
                    'This property already has an active subscription. No further payment or plan selection is required. Click Next to review and submit your changes.',
                    textAlign: TextAlign.center,
                    style:
                        TextStyle(color: AppTheme.charcoalLight, fontSize: 13),
                  ),
                ],
              ),
            ),
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Choose your subscription',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 4),
        const Text(
          'A 90-day free trial starts today. You\'ll only be billed if you continue after the trial.',
          style: TextStyle(fontSize: 13, color: AppTheme.charcoalLight),
        ),
        const SizedBox(height: 16),
        if (_isLoadingSubscriptionOptions)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: CircularProgressIndicator(color: AppTheme.primary),
            ),
          )
        else if (_subscriptionPlans.isEmpty)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.orange.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.orange.withValues(alpha: 0.35)),
            ),
            child: const Text(
              'No monthly subscription plan is configured for this property category, type, BHK and area.',
              textAlign: TextAlign.center,
              style: TextStyle(
                  color: AppTheme.charcoal, fontWeight: FontWeight.w600),
            ),
          )
        else ...[
          ..._subscriptionPlans.map((rawPlan) {
            final plan = Map<String, dynamic>.from(rawPlan as Map);
            final planId = (plan['plan_id'] ?? '').toString();
            final isSelected = planId == _selectedSubscriptionPlanId;
            final monthlyPrice =
                (plan['price_monthly'] as num?)?.toDouble() ?? 0.0;

            if (isSelected) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _buildSubscriptionPricingSummary(plan),
              );
            }

            return Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () {
                  setState(() {
                    _selectedSubscriptionPlanId = planId;
                    _subscriptionCouponController.clear();
                    _appliedSubscriptionCouponCode = null;
                    _subscriptionDiscountAmount = 0.0;
                    _subscriptionTaxAmount = null;
                    _subscriptionPayableAmount = null;
                    _subscriptionCouponError = '';
                  });
                },
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: isSelected
                        ? AppTheme.primary.withValues(alpha: 0.06)
                        : AppTheme.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: isSelected ? AppTheme.primary : AppTheme.border,
                      width: isSelected ? 1.5 : 1,
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        isSelected
                            ? Icons.radio_button_checked
                            : Icons.radio_button_off,
                        color: isSelected
                            ? AppTheme.primary
                            : AppTheme.charcoalLight,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              (plan['plan_name'] ?? 'STR Plan').toString(),
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                color: AppTheme.charcoal,
                                fontSize: 15,
                              ),
                            ),
                            if ((plan['description'] ?? '')
                                .toString()
                                .isNotEmpty) ...[
                              const SizedBox(height: 4),
                              _buildSubscriptionDescription(
                                planId: planId,
                                description: plan['description'].toString(),
                                fontSize: 12,
                                collapsedLines: 2,
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        '\u20B9${monthlyPrice.toStringAsFixed(0)} /month',
                        style: const TextStyle(
                          color: AppTheme.primary,
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ],
      ],
    );
  }

  Widget _buildSubscriptionPricingSummary(Map<String, dynamic> plan) {
    final breakdown = _subscriptionBreakdown(plan);
    final couponApplied = _appliedSubscriptionCouponCode != null;
    const gold = Color(0xFFD39A22);
    final monthlyPrice = (plan['price_monthly'] as num?)?.toDouble() ?? 0.0;
    final planName = (plan['plan_name'] ?? 'STR Plan').toString();
    final description = (plan['description'] ?? '').toString();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          decoration: BoxDecoration(
            color: const Color(0xFFFFFFFF),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: gold, width: 1.2),
            boxShadow: [
              BoxShadow(
                color: gold.withValues(alpha: 0.10),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  const Icon(Icons.radio_button_checked, color: gold, size: 24),
                  const SizedBox(width: 10),
                  Container(
                    width: 52,
                    height: 52,
                    decoration: BoxDecoration(
                      color: gold.withValues(alpha: 0.10),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: gold.withValues(alpha: 0.35)),
                    ),
                    child: const Icon(Icons.workspace_premium_rounded,
                        color: gold, size: 28),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      planName,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppTheme.charcoal,
                        fontSize: 18,
                        height: 1.15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerRight,
                    child: RichText(
                      textAlign: TextAlign.right,
                      text: TextSpan(
                        children: [
                          TextSpan(
                            text:
                                '\u20B9${_formatSubscriptionAmount(monthlyPrice)}',
                            style: const TextStyle(
                              color: gold,
                              fontSize: 22,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const TextSpan(
                            text: ' /month',
                            style: TextStyle(
                              color: AppTheme.charcoal,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              if (description.isNotEmpty) ...[
                const SizedBox(height: 12),
                Padding(
                  padding: const EdgeInsets.only(left: 86),
                  child: _buildSubscriptionDescription(
                    planId: (plan['plan_id'] ?? planName).toString(),
                    description: description,
                    fontSize: 13,
                    collapsedLines: 3,
                  ),
                ),
              ],
              const SizedBox(height: 18),
              Container(
                decoration: BoxDecoration(
                  color: AppTheme.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppTheme.border),
                ),
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Pricing Summary',
                      style: TextStyle(
                        color: AppTheme.charcoal,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                    Container(
                      width: 38,
                      height: 2,
                      margin: const EdgeInsets.only(top: 8, bottom: 8),
                      color: gold,
                    ),
                    _SubscriptionSummaryRow(
                      icon: Icons.credit_card_rounded,
                      label: 'Plan fee',
                      value:
                          '\u20B9${_formatSubscriptionAmount(breakdown['planFee']!)}/month',
                    ),
                    _SubscriptionSummaryRow(
                      icon: Icons.verified_outlined,
                      label: 'Premium Service Fee',
                      value:
                          '\u20B9${_formatSubscriptionAmount(breakdown['platformFee']!)}',
                    ),
                    _SubscriptionSummaryRow(
                      icon: Icons.percent_rounded,
                      label:
                          'Taxes & GST (${breakdown['taxPercent']!.toStringAsFixed(0)}%)',
                      value:
                          '\u20B9${_formatSubscriptionAmount(breakdown['tax']!)}',
                    ),
                    _SubscriptionSummaryRow(
                      icon: Icons.home_outlined,
                      label: 'Selected property type',
                      value: _subscriptionSelectionLabel().toUpperCase(),
                    ),
                    if (couponApplied && breakdown['discount']! > 0)
                      _SubscriptionSummaryRow(
                        icon: Icons.local_offer_outlined,
                        label:
                            'Coupon Discount ($_appliedSubscriptionCouponCode)',
                        value:
                            '-\u20B9${_formatSubscriptionAmount(breakdown['discount']!)}',
                        valueColor: Colors.green.shade700,
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: AppTheme.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppTheme.border),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.04),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                decoration: BoxDecoration(
                  color: Colors.green.withValues(alpha: 0.06),
                  borderRadius: BorderRadius.circular(12),
                  border:
                      Border.all(color: Colors.green.withValues(alpha: 0.25)),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: Colors.green.withValues(alpha: 0.08),
                        shape: BoxShape.circle,
                        border: Border.all(
                            color: Colors.green.withValues(alpha: 0.25)),
                      ),
                      child: Icon(Icons.shopping_bag_outlined,
                          color: Colors.green.shade700, size: 24),
                    ),
                    const SizedBox(width: 12),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Total payable',
                              style: TextStyle(
                                  color: AppTheme.charcoal,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 16)),
                          Text('Inclusive of all taxes',
                              style: TextStyle(
                                  color: AppTheme.charcoalLight, fontSize: 12)),
                        ],
                      ),
                    ),
                    Text(
                      '\u20B9${_formatSubscriptionAmount(breakdown['total']!)}',
                      style: TextStyle(
                        color: Colors.green.shade700,
                        fontWeight: FontWeight.w700,
                        fontSize: 24,
                      ),
                    ),
                  ],
                ),
              ),
              if (_subscriptionCoupons.isNotEmpty) ...[
                const SizedBox(height: 18),
                const Text(
                  'Subscription Coupons',
                  style: TextStyle(
                    color: AppTheme.charcoal,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _subscriptionCoupons.map((rawCoupon) {
                    final coupon = Map<String, dynamic>.from(rawCoupon as Map);
                    final code = (coupon['code'] ?? '').toString();
                    final type = (coupon['discount_type'] ?? '').toString();
                    final value = coupon['discount_value'] ?? 0;
                    final isApplied =
                        _appliedSubscriptionCouponCode == code.toUpperCase();
                    final label = type == 'percentage'
                        ? '$value% Off'
                        : type == 'target_taxable'
                            ? 'Pay \u20B9$value + tax'
                            : '\u20B9$value Off';
                    return InkWell(
                      borderRadius: BorderRadius.circular(10),
                      onTap: () {
                        _subscriptionCouponController.text = code;
                        _applySubscriptionCoupon(code);
                      },
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          color: isApplied
                              ? gold.withValues(alpha: 0.08)
                              : Colors.white,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: gold),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.confirmation_number_rounded,
                                color: gold, size: 18),
                            const SizedBox(width: 8),
                            Text(
                              '$code ($label)',
                              style: const TextStyle(
                                color: AppTheme.charcoal,
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            if (isApplied) ...[
                              const SizedBox(width: 10),
                              Icon(Icons.check_circle,
                                  color: Colors.green.shade700, size: 18),
                            ],
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ],
              const SizedBox(height: 18),
              const Text(
                'Promo / Coupon Code',
                style: TextStyle(
                    color: AppTheme.charcoal,
                    fontSize: 14,
                    fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 8),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: TextField(
                      controller: _subscriptionCouponController,
                      textCapitalization: TextCapitalization.characters,
                      decoration: InputDecoration(
                        hintText: 'ALL PROPERTIES',
                        errorText: _subscriptionCouponError.isNotEmpty
                            ? _subscriptionCouponError
                            : null,
                        border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10)),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: AppTheme.border),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: gold),
                        ),
                        contentPadding: const EdgeInsets.symmetric(
                            horizontal: 14, vertical: 14),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(
                        height: 52,
                        child: ElevatedButton(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.charcoal,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 24),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(10)),
                          ),
                          onPressed: () => _applySubscriptionCoupon(
                              _subscriptionCouponController.text),
                          child: const Text(
                            'Apply',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ),
                      ),
                      if (couponApplied)
                        TextButton(
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.red,
                            minimumSize: const Size(0, 30),
                            padding: EdgeInsets.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          onPressed: _clearAppliedSubscriptionCoupon,
                          child: const Text('Clear'),
                        ),
                    ],
                  ),
                ],
              ),
              if (couponApplied) ...[
                const SizedBox(height: 12),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                  decoration: BoxDecoration(
                    color: Colors.green.withValues(alpha: 0.06),
                    borderRadius: BorderRadius.circular(10),
                    border:
                        Border.all(color: Colors.green.withValues(alpha: 0.20)),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.check_circle,
                          color: Colors.green.shade700, size: 22),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Coupon "$_appliedSubscriptionCouponCode" Applied',
                          style: TextStyle(
                            color: Colors.green.shade700,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      TextButton.icon(
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.red,
                          minimumSize: const Size(0, 30),
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        onPressed: _clearAppliedSubscriptionCoupon,
                        icon: const Icon(Icons.close_rounded, size: 16),
                        label: const Text(
                          'Remove',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildSubscriptionDescription({
    required String planId,
    required String description,
    required double fontSize,
    required int collapsedLines,
  }) {
    final text = description.trim();
    if (text.isEmpty) return const SizedBox.shrink();
    final isExpanded = _expandedSubscriptionDescriptions.contains(planId);
    final shouldOfferToggle = text.length > 110 || text.split('\n').length > 2;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          text,
          maxLines: isExpanded ? null : collapsedLines,
          overflow: isExpanded ? TextOverflow.visible : TextOverflow.ellipsis,
          softWrap: true,
          style: TextStyle(
            color: AppTheme.charcoalLight,
            fontSize: fontSize,
            height: 1.35,
            fontWeight: FontWeight.w600,
          ),
        ),
        if (shouldOfferToggle) ...[
          const SizedBox(height: 4),
          InkWell(
            onTap: () {
              setState(() {
                if (isExpanded) {
                  _expandedSubscriptionDescriptions.remove(planId);
                } else {
                  _expandedSubscriptionDescriptions.add(planId);
                }
              });
            },
            borderRadius: BorderRadius.circular(6),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Text(
                isExpanded ? 'Read less' : 'Read more',
                style: const TextStyle(
                  color: AppTheme.primary,
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }

  List<(String, String)> _reviewRows() {
    String labelOf(List<Map<String, dynamic>> options, String value) {
      for (final o in options) {
        if (o['value'] == value) return '${o['label']}';
      }
      return value.replaceFirst('custom_', '').replaceAll('_', ' ');
    }

    final isEvent = _category == 'event_venue';
    final isCommercial = _category == 'commercial';
    final unit = switch (_pricingCycle) {
      'hourly' => 'hr',
      'weekly' => 'week',
      'monthly' => 'month',
      _ => isEvent || isCommercial ? 'day' : 'night',
    };
    final minimum = _minStayController.text.trim().isEmpty
        ? '1'
        : _minStayController.text.trim();
    final minimumUnit = switch (_pricingCycle) {
      'hourly' => 'hour(s)',
      'weekly' => 'week(s)',
      'monthly' => 'month(s)',
      _ => isEvent || isCommercial ? 'day(s)' : 'night(s)',
    };
    final plan = _selectedSubscriptionPlan();
    final categoryLabel = isEvent
        ? 'Event Venue'
        : isCommercial
            ? 'Commercial'
            : 'Residential';

    List<(String, String)> catering(
            String label, String price, List<PackageItem> items) =>
        [
          (label, '\u20B9$price/plate'),
          (
            'Inclusions',
            items.any((i) => i.count > 0)
                ? items
                    .where((i) => i.count > 0)
                    .map((i) => '${i.name} (x${i.count})')
                    .join(', ')
                : 'None'
          ),
        ];

    return [
      ('Title', _titleController.text),
      (
        'Type',
        '$categoryLabel \u00b7 ${labelOf(_propertyTypesByCategory[_category]!, _propertyType)} \u00b7 ${labelOf(_bhkTypesByCategory[_category]!, _bhkType)}'
      ),
      if (_unitsActive)
        (
          'Units',
          _units
              .map((u) =>
                  '${u.name.text.trim().isEmpty ? 'Unit' : u.name.text.trim()} (\u20B9${u.price.text.trim().isEmpty ? '0' : u.price.text.trim()})')
              .join(', ')
        ),
      (
        'Location',
        [
          _addressController.text,
          _cityController.text,
          _stateController.text,
          _pincodeController.text
        ].where((t) => t.trim().isNotEmpty).join(', ')
      ),
      _unitsActive
          ? (
              'Starting price',
              'From \u20B9${_listingBasePrice(lenient: true).round()}/$unit \u00b7 min $minimum'
            )
          : (
              'Price',
              '\u20B9${_priceController.text}/$unit \u00b7 min $minimum $minimumUnit'
            ),
      (
        'Amenities',
        _selectedAmenities.isEmpty
            ? '\u2014'
            : _selectedAmenities
                .map((a) => labelOf(_getAmenitiesForCategory(_category), a))
                .join(', ')
      ),
      ('Photos', '${_uploadedImages.length} uploaded'),
      if ((_videoUrl ?? '').isNotEmpty) ('Walkthrough Video', 'Attached'),
      if (_youtubeShortController.text.trim().isNotEmpty)
        ('YouTube Short', 'Attached'),
      if (_youtubeLongController.text.trim().isNotEmpty)
        ('YouTube Video', 'Attached'),
      if (!isEvent) ...[
        (
          'Cook Available',
          _hasCook ? 'Yes (\u20B9${_cookPriceController.text}/day)' : 'No'
        ),
        ('Self Cooking Allowed', _hasSelfCook ? 'Yes' : 'No'),
      ],
      ('Taxi Service Available', _hasTaxi ? 'Yes' : 'No'),
      (
        'Selected Plan',
        !_needsSubscription() && !_hasActiveSubscription()
            ? 'No subscription payment required'
            : plan != null
                ? '${plan['plan_name']} (\u20B9${plan['price_monthly'] ?? 0}/month)${_hasActiveSubscription() ? ' - Paid & Active' : ''}'
                : _hasActiveSubscription()
                    ? 'Active Subscription'
                    : '\u2014'
      ),
      if (isEvent && _hasVeg)
        ...catering(
            'Vegetarian Option', _vegPriceController.text, _vegPackageItems),
      if (isEvent && _hasNonVeg)
        ...catering('Non-Vegetarian Option', _nonVegPriceController.text,
            _nonVegPackageItems),
    ];
  }

  Widget _buildStepReview(TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Review & Submit',
            style: textTheme.displayMedium?.copyWith(fontSize: 20)),
        const SizedBox(height: 20),
        Card(
          elevation: 0,
          color: AppTheme.white,
          shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: AppTheme.border)),
          child: Padding(
            padding: const EdgeInsets.all(16.0),
            child: Column(
              children: [
                for (final row in _reviewRows())
                  _buildReviewRow(row.$1, row.$2),
              ],
            ),
          ),
        ),
        if (_uploadedImages.isNotEmpty) ...[
          const SizedBox(height: 20),
          const Text(
            'Uploaded Photos Preview',
            style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                color: AppTheme.charcoal),
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 90,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _uploadedImages.length,
              separatorBuilder: (context, index) => const SizedBox(width: 10),
              itemBuilder: (context, index) {
                final parts = _uploadedImages[index].split('#');
                final imgPath = parts[0];
                final isNetwork = imgPath.startsWith('http');
                final isCover = index == 0;

                return Container(
                  width: 90,
                  height: 90,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.border),
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(11),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        Image(
                          image: isNetwork
                              ? NetworkImage(imgPath) as ImageProvider
                              : FileImage(File(imgPath)),
                          fit: BoxFit.cover,
                        ),
                        if (isCover)
                          Positioned(
                            top: 4,
                            left: 4,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 4, vertical: 1),
                              decoration: BoxDecoration(
                                color: AppTheme.primary,
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: const Text(
                                'COVER',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 7,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildReviewRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8.0),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoalLight,
                  fontSize: 13)),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  color: AppTheme.charcoal,
                  fontSize: 13),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildNavigationControls() {
    final isLastStep = _currentStep == _stepHeaders.length - 1;

    return Container(
      padding: const EdgeInsets.all(20),
      color: AppTheme.white,
      child: Row(
        children: [
          if (_currentStep > 0) ...[
            Expanded(
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8)),
                ),
                onPressed: _prevStep,
                child: const Text('BACK',
                    style: TextStyle(fontWeight: FontWeight.bold)),
              ),
            ),
            const SizedBox(width: 12),
          ],
          Expanded(
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 16),
                foregroundColor: AppTheme.charcoal,
                side: const BorderSide(color: AppTheme.border),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8)),
              ),
              onPressed: _isSubmitting ? null : _savePropertyAsDraft,
              child: const Text('SAVE DRAFT',
                  style: TextStyle(fontWeight: FontWeight.bold)),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: ElevatedButton(
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 16),
                backgroundColor: AppTheme.primary,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8)),
              ),
              onPressed: _isSubmitting
                  ? null
                  : (isLastStep ? _submitPropertyListing : _nextStep),
              child: _isSubmitting
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                          color: Colors.white, strokeWidth: 2))
                  : Text(
                      !isLastStep
                          ? 'NEXT'
                          : _isManageMode
                              ? 'SAVE CHANGES'
                              : 'SUBMIT LISTING',
                      style: const TextStyle(
                          fontWeight: FontWeight.bold, color: Colors.white)),
            ),
          ),
        ],
      ),
    );
  }
}

class _SubscriptionSummaryRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color? valueColor;

  const _SubscriptionSummaryRow({
    required this.icon,
    required this.label,
    required this.value,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: AppTheme.border)),
      ),
      child: Row(
        children: [
          Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              color: Colors.green.withValues(alpha: 0.08),
              shape: BoxShape.circle,
              border: Border.all(color: Colors.green.withValues(alpha: 0.18)),
            ),
            child: Icon(icon, size: 16, color: Colors.green.shade700),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: const TextStyle(
                color: AppTheme.charcoal,
                fontWeight: FontWeight.w700,
                fontSize: 13,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Flexible(
              child: Text(
            value,
            textAlign: TextAlign.right,
            style: TextStyle(
              color: valueColor ?? AppTheme.charcoal,
              fontWeight: FontWeight.w700,
              fontSize: 13,
            ),
          )),
        ],
      ),
    );
  }
}

class PackageItem {
  String name;
  int count;
  PackageItem({required this.name, required this.count});
}


/// One unit being edited in the listing form.
class _UnitDraft {
  final String unitId;
  final TextEditingController name;
  final TextEditingController area;
  final TextEditingController guests;
  final TextEditingController price;
  String bhk;
  String tier;
  final List<String> images; // uploaded URLs of this unit's own photos

  _UnitDraft({
    required this.unitId,
    required String name,
    required String area,
    required String guests,
    required String price,
    required this.bhk,
    required this.tier,
    List<String>? images,
  })  : images = images ?? <String>[],
        name = TextEditingController(text: name),
        area = TextEditingController(text: area),
        guests = TextEditingController(text: guests),
        price = TextEditingController(text: price);

  factory _UnitDraft.blank(String bhk) => _UnitDraft(
        unitId: 'unit_${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}',
        name: '',
        area: '',
        guests: '2',
        price: '',
        bhk: bhk,
        tier: 'standard',
      );

  factory _UnitDraft.fromUnit(PropertyUnit u) => _UnitDraft(
        unitId: u.unitId,
        name: u.name,
        area: u.areaSqft == null ? '' : u.areaSqft!.round().toString(),
        guests: u.maxGuests.toString(),
        price: u.rawPrice.round().toString(),
        bhk: u.bhkType,
        tier: u.tier,
        images: List<String>.from(u.images),
      );

  void dispose() {
    name.dispose();
    area.dispose();
    guests.dispose();
    price.dispose();
  }
}
