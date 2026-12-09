import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:intl/intl.dart';

import '../../services/api_service.dart';
import '../../theme.dart';
import '../shared/christmas_theme.dart';
import '../shared/property_image.dart';
import 'property_detail_screen.dart';

/// Same rule as the website: enabled, not past its end date (India time), has
/// properties; the one that starts first wins.
Map<String, dynamic>? selectCampaignOffer(List<dynamic> campaigns,
    {DateTime? now}) {
  final india = (now ?? DateTime.now())
      .toUtc()
      .add(const Duration(hours: 5, minutes: 30));
  final today = DateFormat('yyyy-MM-dd').format(india);
  final live = campaigns.whereType<Map>().where((c) {
    final properties = c['properties'];
    return (c['campaign_id'] ?? '').toString().isNotEmpty &&
        (c['name'] ?? '').toString().isNotEmpty &&
        c['enabled'] != false &&
        (c['end_date'] ?? '').toString().compareTo(today) >= 0 &&
        properties is List &&
        properties.isNotEmpty;
  }).toList()
    ..sort((a, b) => '${a['start_date']}'.compareTo('${b['start_date']}'));
  return live.isEmpty ? null : Map<String, dynamic>.from(live.first);
}

String _offerDates(Map<String, dynamic> campaign) {
  String day(dynamic value) {
    final date = DateTime.tryParse('$value');
    return date == null ? '$value' : DateFormat('d MMM yyyy').format(date);
  }

  return '${day(campaign['start_date'])} – ${day(campaign['end_date'])}';
}

/// Home-page offer strip. Takes no space when there is no live campaign.
class CampaignOfferStrip extends StatefulWidget {
  const CampaignOfferStrip({super.key, @visibleForTesting this.preset});

  /// Shown at once instead of loading from the server (used by tests).
  final Map<String, dynamic>? preset;

  @override
  State<CampaignOfferStrip> createState() => _CampaignOfferStripState();
}

class _CampaignOfferStripState extends State<CampaignOfferStrip> {
  Map<String, dynamic>? _campaign;

  @override
  void initState() {
    super.initState();
    _campaign = widget.preset;
    if (widget.preset == null) _load();
  }

  Future<void> _load() async {
    try {
      final response =
          await ApiService().dio.get('/v1/price-engine/public-campaigns');
      final rows = response.data is List ? response.data as List : const [];
      if (mounted) setState(() => _campaign = selectCampaignOffer(rows));
    } catch (_) {
      // The home page works without an offer.
    }
  }

  @override
  Widget build(BuildContext context) {
    final campaign = _campaign;
    if (campaign == null) return const SizedBox.shrink();
    const stub = 104.0;
    final open = () => Navigator.push(context,
        MaterialPageRoute(builder: (_) => CampaignScreen(campaign: campaign)));
    return Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: PhysicalShape(
        color: Colors.white,
        elevation: 4,
        shadowColor: Colors.black26,
        clipper: const _TicketClipper(stub),
        child: InkWell(
          onTap: open,
          child: SizedBox(
            height: 78,
            child: Row(
              children: [
                SizedBox(
                  width: stub,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 9, 8, 9),
                    child: CustomPaint(
                      painter: const _DashedBox(Color(0xFFD98A99)),
                      child: Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.local_offer_outlined,
                                size: 16, color: Color(0xFFC4566B)),
                            const SizedBox(height: 2),
                            Text('${campaign['discount_percent']}% OFF',
                                style: GoogleFonts.inter(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w800,
                                    color: const Color(0xFFC4566B))),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                Container(
                  width: 1.5,
                  margin: const EdgeInsets.symmetric(vertical: 14),
                  child: const CustomPaint(painter: _DashedLine()),
                ),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('${campaign['name']}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.inter(
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                color: const Color(0xFF1F1F2B))),
                        const SizedBox(height: 3),
                        Text('Event Dates',
                            style: GoogleFonts.inter(
                                fontSize: 10.5,
                                color: const Color(0xFF9A9AA6))),
                        Text(_offerDates(campaign),
                            style: GoogleFonts.inter(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: const Color(0xFF1F1F2B))),
                      ],
                    ),
                  ),
                ),
                const Padding(
                  padding: EdgeInsets.only(right: 14),
                  child: Icon(Icons.arrow_forward_rounded,
                      size: 26, color: Color(0xFF111111)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A ticket outline: rounded card with a half-circle notch top and bottom where the stub ends.
class _TicketClipper extends CustomClipper<Path> {
  const _TicketClipper(this.stub);
  final double stub;

  @override
  Path getClip(Size size) {
    final card = Path()
      ..addRRect(RRect.fromRectAndRadius(
          Offset.zero & size, const Radius.circular(16)));
    final notches = Path()
      ..addOval(Rect.fromCircle(center: Offset(stub, 0), radius: 9))
      ..addOval(Rect.fromCircle(center: Offset(stub, size.height), radius: 9));
    return Path.combine(PathOperation.difference, card, notches);
  }

  @override
  bool shouldReclip(_TicketClipper old) => old.stub != stub;
}

class _DashedBox extends CustomPainter {
  const _DashedBox(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..addRRect(RRect.fromRectAndRadius(
          Offset.zero & size, const Radius.circular(10)));
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    for (final metric in path.computeMetrics()) {
      var d = 0.0;
      while (d < metric.length) {
        canvas.drawPath(metric.extractPath(d, d + 4), paint);
        d += 7;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBox old) => old.color != color;
}

class _DashedHLine extends CustomPainter {
  const _DashedHLine();

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFFCFD2DC)
      ..strokeWidth = 1.8;
    for (var x = 0.0; x < size.width; x += 8) {
      canvas.drawLine(Offset(x, 0), Offset(x + 4.5, 0), paint);
    }
  }

  @override
  bool shouldRepaint(_DashedHLine old) => false;
}

class _DashedLine extends CustomPainter {
  const _DashedLine();

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFFE4E4EA)
      ..strokeWidth = 1.5;
    for (var y = 0.0; y < size.height; y += 7) {
      canvas.drawLine(Offset(0, y), Offset(0, y + 4), paint);
    }
  }

  @override
  bool shouldRepaint(_DashedLine old) => false;
}

class CampaignScreen extends StatelessWidget {
  const CampaignScreen({super.key, required this.campaign});

  final Map<String, dynamic> campaign;

  @override
  Widget build(BuildContext context) {
    final properties =
        (campaign['properties'] as List).whereType<Map>().toList();
    final terms = (campaign['terms'] ?? '').toString().trim();
    return Scaffold(
      appBar: AppBar(title: const Text('Offer')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${campaign['name']}',
              style: GoogleFonts.playfairDisplay(
                  fontSize: 24, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Text('${campaign['discount_percent']}% OFF on the property rate',
              style: GoogleFonts.inter(
                  fontWeight: FontWeight.w600, color: AppTheme.primary)),
          Text('Event Dates: ${_offerDates(campaign)}'),
          const SizedBox(height: 8),
          const Text(
              'Select qualifying event dates to see the discounted property rate. Final availability and total are confirmed at checkout.',
              style: TextStyle(fontSize: 12)),
          if (terms.isNotEmpty)
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('Offer terms & conditions'),
              children: [Text(terms)],
            ),
          const SizedBox(height: 16),
          for (final property in properties) _card(context, property),
        ],
      ),
    );
  }

  Widget _card(BuildContext context, Map property) {
    final images = property['images'];
    final first = images is List && images.isNotEmpty ? images.first : null;
    final image = first is Map
        ? (first['url'] ?? first['image_url'] ?? '').toString()
        : (first ?? '').toString();
    return Card(
      clipBehavior: Clip.antiAlias,
      margin: const EdgeInsets.only(bottom: 16),
      child: InkWell(
        onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
                builder: (_) => PropertyDetailScreen(
                    propertyId: '${property['property_id']}'))),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            PropertyImage(imageUrl: image, height: 180),
            ListTile(
              title: Text('${property['title'] ?? 'Property'}'),
              subtitle: Text('${property['city'] ?? ''}'),
              trailing: Text('${campaign['discount_percent']}% OFF'),
            ),
          ],
        ),
      ),
    );
  }
}

final Set<String> _seenOffers = {};

/// The website's offer pop-up: a ticket with the offer picture, once per app session.
/// Only shows what the admin set up (name, %, dates); nothing on the server changes.
Future<void> showCampaignOfferPopup(
    BuildContext context, Map<String, dynamic> campaign) async {
  final key = '${campaign['campaign_id']}';
  if (_seenOffers.contains(key)) return;
  _seenOffers.add(key);
  await showGeneralDialog<void>(
    context: context,
    barrierDismissible: true,
    barrierLabel: 'Close offer',
    barrierColor: Colors.black54,
    transitionDuration: const Duration(milliseconds: 260),
    transitionBuilder: (_, animation, __, child) => FadeTransition(
      opacity: animation,
      child: ScaleTransition(
          scale: Tween(begin: 0.94, end: 1.0)
              .animate(CurvedAnimation(parent: animation, curve: Curves.easeOut)),
          child: child),
    ),
    pageBuilder: (dialogContext, _, __) =>
        _OfferPopup(campaign: campaign),
  );
}

class _OfferPopup extends StatelessWidget {
  const _OfferPopup({required this.campaign});

  final Map<String, dynamic> campaign;

  static const _photoHeight = 188.0;
  static const _gap = 16.0;

  @override
  Widget build(BuildContext context) {
    final width = (MediaQuery.sizeOf(context).width - 40).clamp(280.0, 380.0);
    final xmas = isChristmasCampaign(campaign);
    final properties = campaign['properties'];
    final firstProperty =
        properties is List && properties.isNotEmpty ? properties.first : null;
    final images = firstProperty is Map ? firstProperty['images'] : null;
    final first = images is List && images.isNotEmpty ? images.first : null;
    final imageUrl = first is Map
        ? (first['url'] ?? first['image_url'] ?? '').toString()
        : (first ?? '').toString();

    void open() {
      Navigator.of(context).pop();
      Navigator.push(
          context,
          MaterialPageRoute(
              builder: (_) => CampaignScreen(campaign: campaign)));
    }

    return Center(
      child: Material(
        color: Colors.transparent,
        child: SizedBox(
          width: width,
          child: PhysicalShape(
            color: Colors.white,
            elevation: 10,
            shadowColor: Colors.black45,
            clipper: _PopupClipper(_photoHeight + _gap),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Stack(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(10, 10, 10, 0),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(16),
                        child: SizedBox(
                          height: _photoHeight - 10,
                          width: double.infinity,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              PropertyImage(imageUrl: imageUrl),
                              if (xmas && isChristmasSeason())
                                const SnowFall(count: 22),
                            ],
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      right: 18,
                      top: 18,
                      child: GestureDetector(
                        onTap: () => Navigator.of(context).pop(),
                        child: Container(
                          width: 34,
                          height: 34,
                          decoration: const BoxDecoration(
                              color: Colors.white, shape: BoxShape.circle),
                          child: const Icon(Icons.close,
                              size: 20, color: Color(0xFF1F1F2B)),
                        ),
                      ),
                    ),
                  ],
                ),
                SizedBox(
                  height: _gap,
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 22),
                      child: SizedBox(
                        height: 1.5,
                        width: double.infinity,
                        child: CustomPaint(painter: const _DashedHLine()),
                      ),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                  child: Column(
                    children: [
                      Text('LIMITED TIME OFFER',
                          style: GoogleFonts.inter(
                              fontSize: 10,
                              letterSpacing: 2.2,
                              fontWeight: FontWeight.w700,
                              color: const Color(0xFF9A9AA6))),
                      const SizedBox(height: 10),
                      CustomPaint(
                        painter: const _DashedBox(Color(0xFFD98A99)),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 26, vertical: 8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFEEF1),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text('${campaign['discount_percent']}% OFF',
                              style: GoogleFonts.inter(
                                  fontSize: 24,
                                  fontWeight: FontWeight.w900,
                                  color: const Color(0xFFC4566B))),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text('${campaign['name']}',
                          textAlign: TextAlign.center,
                          style: GoogleFonts.playfairDisplay(
                              fontSize: 27,
                              height: 1.15,
                              fontWeight: FontWeight.w700,
                              color: const Color(0xFF1F1F2B))),
                      const SizedBox(height: 10),
                      Text('Event Dates',
                          style: GoogleFonts.inter(
                              fontSize: 12, color: const Color(0xFF9A9AA6))),
                      Text(_offerDates(campaign),
                          style: GoogleFonts.inter(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: const Color(0xFF1F1F2B))),
                      TextButton(
                        onPressed: open,
                        child: Text('Terms & conditions',
                            style: GoogleFonts.inter(
                                fontSize: 12,
                                decoration: TextDecoration.underline,
                                color: const Color(0xFF6B6B78))),
                      ),
                      SizedBox(
                        width: double.infinity,
                        height: 48,
                        child: ElevatedButton(
                          onPressed: open,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF1F1F2B),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12)),
                          ),
                          child: Text('Explore properties',
                              style: GoogleFonts.inter(
                                  fontWeight: FontWeight.w700, fontSize: 15)),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Rounded card with half-circle notches on both sides where the photo meets the coupon.
class _PopupClipper extends CustomClipper<Path> {
  const _PopupClipper(this.notchY);
  final double notchY;

  @override
  Path getClip(Size size) {
    final card = Path()
      ..addRRect(RRect.fromRectAndRadius(
          Offset.zero & size, const Radius.circular(24)));
    final notches = Path()
      ..addOval(Rect.fromCircle(center: Offset(0, notchY), radius: 12))
      ..addOval(Rect.fromCircle(center: Offset(size.width, notchY), radius: 12));
    return Path.combine(PathOperation.difference, card, notches);
  }

  @override
  bool shouldReclip(_PopupClipper old) => old.notchY != notchY;
}
