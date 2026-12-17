import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:latlong2/latlong.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../config.dart';
import '../../models/nearby_property_model.dart';
import '../../models/property_model.dart';
import '../../providers/nearby_map_provider.dart';
import '../../providers/property_provider.dart';
import '../../services/google_tiles.dart';
import '../../services/places_service.dart';
import 'search_suggestions.dart';
import '../../theme.dart';
import '../../utils/currency_formatter.dart';
import '../shared/property_image.dart';
import 'property_detail_screen.dart';

/// The tiles the website's map uses (works without a key).
const _websiteTiles = 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';

class ExploreMapScreen extends StatefulWidget {
  const ExploreMapScreen({super.key});

  @override
  State<ExploreMapScreen> createState() => _ExploreMapScreenState();
}

class _ExploreMapScreenState extends State<ExploreMapScreen>
    with WidgetsBindingObserver {
  final MapController _mapController = MapController();
  bool _showSearchThisArea = false;
  bool _mapReady = false;
  bool _movedToArea = false;
  LatLng _cameraCenter = const LatLng(20.5937, 78.9629);
  // same Google Maps tiles as the website's map
  String _googleTiles = _websiteTiles;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    GoogleTiles.template().then((t) {
      if (mounted && t != null) setState(() => _googleTiles = t);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<NearbyMapProvider>().enableLocation();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Jump to a searched place and show the properties around it.
  Future<void> _jumpTo(double lat, double lng) async {
    setState(() => _showSearchThisArea = false);
    _moveTo(LatLng(lat, lng));
    await context
        .read<NearbyMapProvider>()
        .searchThisArea(latitude: lat, longitude: lng);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      context.read<NearbyMapProvider>().enableLocation();
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<NearbyMapProvider>();
    final current = provider.currentLocation;
    final center = current == null
        ? _cameraCenter
        : LatLng(current.latitude, current.longitude);
    // without a GPS fix the provider loads the spaces around Nashik: show that area
    final areaLat = provider.areaLatitude;
    final areaLng = provider.areaLongitude;
    if (current == null && areaLat != null && areaLng != null && !_movedToArea) {
      _movedToArea = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _moveTo(LatLng(areaLat, areaLng));
      });
    }

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Stack(
          children: [
            FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: center,
                initialZoom: 13.5,
                minZoom: 4,
                maxZoom: 18,
                onMapReady: () {
                  _mapReady = true;
                  if (current != null) {
                    _moveTo(LatLng(current.latitude, current.longitude));
                  }
                },
                onPositionChanged: (position, hasGesture) {
                  _cameraCenter = position.center;
                  if (hasGesture) {
                    provider.markManualMapMove();
                    if (!_showSearchThisArea) {
                      setState(() => _showSearchThisArea = true);
                    }
                  }
                },
              ),
              children: [
                TileLayer(
                  urlTemplate: _googleTiles,
                  userAgentPackageName: AppConfig.mapUserAgent,
                  maxNativeZoom: 20,
                ),
                RichAttributionWidget(
                  showFlutterMapAttribution: false,
                  alignment: AttributionAlignment.bottomLeft,
                  attributions: [
                    TextSourceAttribution('Map data © Google'),
                  ],
                ),
                CircleLayer(
                  circles: [
                    if (provider.searchCenter != null)
                      CircleMarker(
                        point: LatLng(provider.searchCenter!.latitude,
                            provider.searchCenter!.longitude),
                        radius: provider.radiusMeters.toDouble(),
                        useRadiusInMeter: true,
                        color: AppTheme.primary.withValues(alpha: 0.08),
                        borderColor: AppTheme.primary.withValues(alpha: 0.20),
                        borderStrokeWidth: 1,
                      ),
                  ],
                ),
                MarkerLayer(markers: _markers(provider)),
              ],
            ),
            Positioned(
              top: 12,
              left: 14,
              right: 14,
              child: _MapSearchBar(
                onBack: () => Navigator.pop(context),
                onJump: _jumpTo,
                onLocateMe: () async {
                  setState(() => _showSearchThisArea = false);
                  await provider.recenter();
                  final fresh = provider.currentLocation;
                  if (fresh != null) {
                    _moveTo(LatLng(fresh.latitude, fresh.longitude));
                  }
                },
                radius: _RadiusSelector(
                  radiusMeters: provider.radiusMeters,
                  onChanged: provider.setRadius,
                ),
              ),
            ),
            if (_showSearchThisArea)
              Positioned(
                top: 150,
                left: 0,
                right: 0,
                child: Center(
                  child: ElevatedButton.icon(
                    onPressed: () async {
                      setState(() => _showSearchThisArea = false);
                      await provider.searchThisArea(
                        latitude: _cameraCenter.latitude,
                        longitude: _cameraCenter.longitude,
                      );
                    },
                    icon: const Icon(Icons.search, size: 18),
                    label: const Text('Search this area'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF07142F),
                      foregroundColor: Colors.white,
                      elevation: 8,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                  ),
                ),
              ),
            Positioned(
              right: 14,
              bottom: provider.selectedProperty == null ? 104 : 236,
              child: FloatingActionButton.small(
                heroTag: 'recenter_map',
                backgroundColor: Colors.white,
                foregroundColor: const Color(0xFF07142F),
                onPressed: () async {
                  setState(() => _showSearchThisArea = false);
                  await provider.recenter();
                  final fresh = provider.currentLocation;
                  if (fresh != null) {
                    _moveTo(LatLng(fresh.latitude, fresh.longitude));
                  }
                },
                child: const Icon(Icons.my_location),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: _BottomPanel(
                provider: provider,
                onSelect: (property) {
                  provider.selectProperty(property);
                  _moveTo(LatLng(property.latitude, property.longitude));
                },
              ),
            ),
            if (_needsPermissionState(provider.status))
              Positioned.fill(child: _PermissionOverlay(provider: provider)),
            if (provider.isBusy)
              Positioned(
                left: 14,
                right: 14,
                top: 132,
                child: _LoadingBanner(
                  text: provider.status == NearbyMapStatus.locating
                      ? 'Detecting your location...'
                      : 'Loading nearby spaces...',
                ),
              ),
          ],
        ),
      ),
    );
  }

  List<Marker> _markers(NearbyMapProvider provider) {
    final markers = <Marker>[];
    final current = provider.currentLocation;
    if (current != null) {
      markers.add(
        Marker(
          point: LatLng(current.latitude, current.longitude),
          width: 46,
          height: 46,
          child: const _UserLocationMarker(),
        ),
      );
      if (provider.followMe) {
        _moveTo(LatLng(current.latitude, current.longitude));
      }
    }

    for (final property in provider.properties) {
      final selected =
          provider.selectedProperty?.propertyId == property.propertyId;
      markers.add(
        Marker(
          point: LatLng(property.latitude, property.longitude),
          width: selected ? 92 : 78,
          height: 42,
          child: GestureDetector(
            onTap: () {
              provider.selectProperty(property);
              _moveTo(LatLng(property.latitude, property.longitude));
            },
            child: _PriceMarker(property: property, selected: selected),
          ),
        ),
      );
    }
    return markers;
  }

  bool _needsPermissionState(NearbyMapStatus status) {
    return status == NearbyMapStatus.idle ||
        status == NearbyMapStatus.denied ||
        status == NearbyMapStatus.deniedForever ||
        status == NearbyMapStatus.serviceDisabled;
  }

  void _moveTo(LatLng point) {
    if (!_mapReady) return;
    _mapController.move(point, _mapController.camera.zoom);
  }
}

const _cityPoints = <String, LatLng>{
  'nashik': LatLng(19.9975, 73.7898),
  'pune': LatLng(18.5204, 73.8567),
  'mumbai': LatLng(19.0760, 72.8777),
  'igatpuri': LatLng(19.6953, 73.5620),
  'trimbakeshwar': LatLng(19.9322, 73.5307),
  'alibaug': LatLng(18.6414, 72.8722),
  'karjat': LatLng(18.9100, 73.3200),
  'lonavala': LatLng(18.7546, 73.4062),
  'bhandardara': LatLng(19.5412, 73.7550),
  'goa': LatLng(15.2993, 74.1240),
  'satara': LatLng(17.6805, 74.0183),
  'panchgani': LatLng(17.9239, 73.8005),
  'mahabaleshwar': LatLng(17.9237, 73.6586),
  'kolhapur': LatLng(16.7050, 74.2433),
  'ratnagiri': LatLng(16.9902, 73.3120),
  'aurangabad': LatLng(19.8762, 75.3433),
  'chhatrapati sambhajinagar': LatLng(19.8762, 75.3433),
  'nagpur': LatLng(21.1458, 79.0882),
  'kasara': LatLng(19.6500, 73.4700),
  'vilholi': LatLng(19.9500, 73.9100),
};

class _MapSearchBar extends StatefulWidget {
  final VoidCallback onBack;
  final Future<void> Function(double lat, double lng) onJump;
  final VoidCallback onLocateMe;
  final Widget radius;

  const _MapSearchBar({
    required this.onBack,
    required this.onJump,
    required this.onLocateMe,
    required this.radius,
  });

  @override
  State<_MapSearchBar> createState() => _MapSearchBarState();
}

class _MapSearchBarState extends State<_MapSearchBar> {
  final _controller = TextEditingController();
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(() => setState(() {}));
  }
  List<PlaceSuggestion> _google = [];
  int _version = 0;
  bool _open = false; // suggestions visible (not tied to keyboard focus)

  @override
  void dispose() {
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  List<PropertyModel> _allProperties() {
    final p = context.read<PropertyProvider>();
    final seen = <String>{};
    return [
      for (final x in [
        ...p.properties,
        ...p.landingResidential,
        ...p.landingCommercial,
        ...p.landingEvents,
      ])
        if (seen.add(x.propertyId)) x,
    ];
  }

  void _onChanged(String value) async {
    setState(() => _open = true);
    final id = ++_version;
    final found = await PlacesService.places(value);
    if (!mounted || id != _version) return;
    setState(() => _google = found);
  }

  Future<void> _go(double lat, double lng, String label) async {
    _controller.text = label;
    _controller.selection = TextSelection.collapsed(offset: label.length);
    _focus.unfocus();
    setState(() {
      _google = [];
      _open = false;
    });
    await widget.onJump(lat, lng);
  }

  @override
  Widget build(BuildContext context) {
    final query = _controller.text.trim();
    final show = _open && query.length >= 2;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          height: 50,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: const Color(0xFFE2E2E7)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.10),
                blurRadius: 16,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: Row(
            children: [
              IconButton(
                onPressed: widget.onBack,
                icon: const Icon(LucideIcons.arrowLeft, size: 20),
                color: const Color(0xFF1B1924),
              ),
              Expanded(
                child: TextField(
                  controller: _controller,
                  focusNode: _focus,
                  onChanged: _onChanged,
                  onTap: () => setState(() => _open = true),
                  // tapping a suggestion must not close the list before it is picked
                  onTapOutside: (_) {},
                  textInputAction: TextInputAction.search,
                  style: GoogleFonts.inter(
                      fontSize: 14.5, color: const Color(0xFF1B1924)),
                  decoration: InputDecoration(
                    isDense: true,
                    filled: false,
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    disabledBorder: InputBorder.none,
                    errorBorder: InputBorder.none,
                    focusedErrorBorder: InputBorder.none,
                    contentPadding: EdgeInsets.zero,
                    hintText: 'Search city, area or property',
                    hintStyle: GoogleFonts.inter(
                        fontSize: 14.5, color: const Color(0xFF9A9AA5)),
                  ),
                ),
              ),
              if (query.isNotEmpty)
                IconButton(
                  onPressed: () {
                    _controller.clear();
                    setState(() {
                      _google = [];
                      _open = false;
                    });
                  },
                  icon: const Icon(LucideIcons.x, size: 18),
                  color: const Color(0xFF6B7280),
                ),
              Container(
                width: 38,
                height: 38,
                margin: const EdgeInsets.only(right: 6),
                decoration: const BoxDecoration(
                    color: Color(0xFF1B1924), shape: BoxShape.circle),
                child: IconButton(
                  padding: EdgeInsets.zero,
                  onPressed: widget.onLocateMe,
                  tooltip: 'My location',
                  icon: const Icon(LucideIcons.locateFixed,
                      size: 18, color: Colors.white),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (show) _panel(query) else Center(child: widget.radius),
      ],
    );
  }

  Widget _panel(String query) {
    final found = buildSuggestions(query, _allProperties());
    final rows = <Widget>[];
    for (final c in found.cities) {
      final pt = _cityPoints[c.trim().toLowerCase()];
      if (pt == null) continue;
      rows.add(_row(LucideIcons.mapPin, c, 'City',
          () => _go(pt.latitude, pt.longitude, c)));
    }
    for (final p in found.properties) {
      if (p.latitude == 0 && p.longitude == 0) continue;
      rows.add(_row(LucideIcons.house, p.title,
          [p.city, p.state].where((e) => e.trim().isNotEmpty).join(', '),
          () => _go(p.latitude, p.longitude, p.title)));
    }
    for (final g in _google) {
      rows.add(_row(LucideIcons.map, g.city, g.secondary, () async {
        final pt = await PlacesService.locate(g.placeId);
        if (pt != null) await _go(pt.lat, pt.lng, g.city);
      }));
    }
    if (rows.isEmpty) {
      rows.add(Padding(
        padding: const EdgeInsets.all(16),
        child: Text('No matching place found',
            style: GoogleFonts.inter(
                fontSize: 13, color: const Color(0xFF6B7280))),
      ));
    }
    return Container(
      constraints: const BoxConstraints(maxHeight: 300),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E2E7)),
        boxShadow: [
          BoxShadow(
              color: Colors.black.withValues(alpha: 0.10),
              blurRadius: 16,
              offset: const Offset(0, 6)),
        ],
      ),
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.symmetric(vertical: 6),
        children: rows,
      ),
    );
  }

  Widget _row(IconData icon, String title, String sub, VoidCallback onTap) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                  color: const Color(0xFFF3F3F6),
                  borderRadius: BorderRadius.circular(10)),
              child: Icon(icon, size: 17, color: const Color(0xFF1B1924)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.inter(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: const Color(0xFF1B1924))),
                  if (sub.isNotEmpty)
                    Text(sub,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: GoogleFonts.inter(
                            fontSize: 12, color: const Color(0xFF6B7280))),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// 5 / 10 / 20 / 50 / 100 km as one clean capsule.
class _RadiusSelector extends StatelessWidget {
  final int radiusMeters;
  final ValueChanged<int> onChanged;

  const _RadiusSelector({
    required this.radiusMeters,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    const options = [5000, 10000, 20000, 50000, 100000];
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFE2E2E7)),
        boxShadow: [
          BoxShadow(
              color: Colors.black.withValues(alpha: 0.08),
              blurRadius: 12,
              offset: const Offset(0, 4)),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final value in options)
            GestureDetector(
              onTap: () => onChanged(value),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                  color: value == radiusMeters
                      ? const Color(0xFF1B1924)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '${(value / 1000).round()} km',
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: value == radiusMeters
                        ? Colors.white
                        : const Color(0xFF4B4B57),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _BottomPanel extends StatelessWidget {
  final NearbyMapProvider provider;
  final ValueChanged<NearbyPropertyModel> onSelect;

  const _BottomPanel({
    required this.provider,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    final selected = provider.selectedProperty;
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 18),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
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
          const SizedBox(height: 12),
          if (selected != null) _PreviewCard(property: selected),
          if (provider.properties.isNotEmpty) ...[
            const SizedBox(height: 12),
            SizedBox(
              height: 96,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: provider.properties.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (_, index) {
                  final property = provider.properties[index];
                  final active = selected?.propertyId == property.propertyId;
                  return GestureDetector(
                    onTap: () => onSelect(property),
                    child: Container(
                      width: 220,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: active
                            ? AppTheme.primary.withValues(alpha: 0.08)
                            : Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: active ? AppTheme.primary : AppTheme.border,
                        ),
                      ),
                      child: Row(
                        children: [
                          PropertyImage(
                            imageUrl: property.thumbnail,
                            width: 62,
                            height: 62,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(property.propertyName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: GoogleFonts.inter(
                                        fontWeight: FontWeight.w700,
                                        color: const Color(0xFF07142F))),
                                const SizedBox(height: 4),
                                Text('${property.distanceKm} KM away',
                                    style: GoogleFonts.inter(
                                        fontSize: 11,
                                        color: AppTheme.charcoalLight)),
                                const SizedBox(height: 4),
                                Text(CurrencyFormatter.whole(property.price),
                                    style: GoogleFonts.inter(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                        color: const Color(0xFF07142F))),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
          ] else
            _EmptyState(provider: provider),
        ],
      ),
    );
  }
}

class _PreviewCard extends StatelessWidget {
  final NearbyPropertyModel property;

  const _PreviewCard({required this.property});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => PropertyDetailScreen(propertyId: property.propertyId),
        ),
      ),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: AppTheme.border),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.08),
              blurRadius: 18,
              offset: const Offset(0, 8),
            ),
          ],
        ),
        child: Row(
          children: [
            PropertyImage(
              imageUrl: property.thumbnail,
              width: 92,
              height: 92,
              borderRadius: BorderRadius.circular(14),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(property.propertyName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.inter(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: const Color(0xFF07142F))),
                  const SizedBox(height: 5),
                  Text('${property.city}, ${property.state}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.inter(
                          fontSize: 12, color: AppTheme.charcoalLight)),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Icon(Icons.star,
                          size: 16, color: Color(0xFFFFB000)),
                      const SizedBox(width: 4),
                      Text(property.rating.toStringAsFixed(1),
                          style:
                              GoogleFonts.inter(fontWeight: FontWeight.w700)),
                      const SizedBox(width: 8),
                      Text('${property.distanceKm} KM',
                          style: GoogleFonts.inter(
                              fontSize: 12, color: AppTheme.charcoalLight)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                      '${CurrencyFormatter.whole(property.price)} / ${property.pricingUnitLabel}',
                      style: GoogleFonts.inter(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: const Color(0xFF07142F))),
                ],
              ),
            ),
            const Icon(Icons.chevron_right, color: Color(0xFF07142F)),
          ],
        ),
      ),
    );
  }
}

class _PriceMarker extends StatelessWidget {
  final NearbyPropertyModel property;
  final bool selected;

  const _PriceMarker({
    required this.property,
    required this.selected,
  });

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 180),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: selected ? const Color(0xFF07142F) : Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: selected ? const Color(0xFF07142F) : AppTheme.border,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: selected ? 0.20 : 0.12),
            blurRadius: selected ? 14 : 10,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          CurrencyFormatter.whole(property.price),
          style: GoogleFonts.inter(
            color: selected ? Colors.white : const Color(0xFF07142F),
            fontWeight: FontWeight.w700,
            fontSize: 13,
          ),
        ),
      ),
    );
  }
}

class _UserLocationMarker extends StatelessWidget {
  const _UserLocationMarker();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 42,
        height: 42,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: Colors.white,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.18),
              blurRadius: 12,
              offset: const Offset(0, 5),
            ),
          ],
        ),
        child: Center(
          child: Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: const Color(0xFF07142F),
              border: Border.all(color: AppTheme.primary, width: 2),
            ),
            child: const Icon(
              Icons.person_rounded,
              color: Colors.white,
              size: 18,
            ),
          ),
        ),
      ),
    );
  }
}

class _PermissionOverlay extends StatelessWidget {
  final NearbyMapProvider provider;

  const _PermissionOverlay({required this.provider});

  @override
  Widget build(BuildContext context) {
    final deniedForever = provider.status == NearbyMapStatus.deniedForever;
    final serviceDisabled = provider.status == NearbyMapStatus.serviceDisabled;
    return Container(
      color: Colors.white.withValues(alpha: 0.94),
      padding: const EdgeInsets.all(28),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 74,
              height: 74,
              decoration: BoxDecoration(
                color: AppTheme.primary.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.my_location,
                  color: AppTheme.primary, size: 34),
            ),
            const SizedBox(height: 18),
            Text('Explore places near you',
                textAlign: TextAlign.center,
                style: GoogleFonts.playfairDisplay(
                    fontSize: 22,
                    fontWeight: FontWeight.w600,
                    color: const Color(0xFF07142F))),
            const SizedBox(height: 8),
            Text(
              provider.message ??
                  'Enable location to discover stays, workspaces and event venues around you.',
              textAlign: TextAlign.center,
              style: GoogleFonts.inter(
                  fontSize: 14, color: AppTheme.charcoalLight, height: 1.5),
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: deniedForever
                  ? provider.openAppSettings
                  : serviceDisabled
                      ? provider.openLocationSettings
                      : provider.enableLocation,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                foregroundColor: Colors.white,
                minimumSize: const Size(190, 48),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              child: Text(
                deniedForever || serviceDisabled
                    ? 'Open Settings'
                    : 'Enable Location',
                style: GoogleFonts.inter(fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final NearbyMapProvider provider;

  const _EmptyState({required this.provider});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.stone,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          const Icon(Icons.location_off_outlined, color: AppTheme.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              provider.message ?? 'No properties found nearby.',
              style: GoogleFonts.inter(
                  fontWeight: FontWeight.w700, color: AppTheme.charcoalLight),
            ),
          ),
          TextButton(
            onPressed: () => provider.setRadius(
              provider.radiusMeters >= 50000
                  ? 100000
                  : provider.radiusMeters >= 20000
                      ? 50000
                      : 20000,
            ),
            child: const Text('Increase Radius'),
          ),
        ],
      ),
    );
  }
}

class _LoadingBanner extends StatelessWidget {
  final String text;

  const _LoadingBanner({required this.text});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.10),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
          const SizedBox(width: 10),
          Text(text,
              style: GoogleFonts.inter(
                  fontWeight: FontWeight.w600, color: const Color(0xFF07142F))),
        ],
      ),
    );
  }
}
