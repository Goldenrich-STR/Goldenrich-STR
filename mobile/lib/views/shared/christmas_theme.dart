import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Seasonal Christmas decorations, matching the website's theme.
/// On automatically from 1 Dec to 2 Jan; every widget here ignores touches.
bool isChristmasSeason([DateTime? now]) {
  final date = now ?? DateTime.now();
  return date.month == 12; // switches itself off at midnight on 1 January
}

/// The website shows the Christmas hero photo when the live offer is a Christmas one.
bool isChristmasCampaign(Map<String, dynamic>? campaign) {
  final name = '${campaign?['name'] ?? ''}'.toLowerCase();
  return name.contains('christmas') || name.contains('xmas');
}

const _hatAsset = 'assets/images/christmas/santa-hat.png';

/// Santa hat that sits on the top-left of a child (the logo pin).
class SantaHatOn extends StatelessWidget {
  const SantaHatOn({
    super.key,
    required this.child,
    this.hatWidth = 26,
    this.dx = -3,
    this.dy = -13,
  });

  final Widget child;
  final double hatWidth;
  final double dx;
  final double dy;

  @override
  Widget build(BuildContext context) {
    if (!isChristmasSeason()) return child;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        child,
        Positioned(
          left: dx,
          top: dy,
          child: IgnorePointer(
            child: Image.asset(_hatAsset, width: hatWidth, filterQuality: FilterQuality.medium),
          ),
        ),
      ],
    );
  }
}

/// Soft falling snow. Put it in a Stack over a photo.
class SnowFall extends StatefulWidget {
  const SnowFall({super.key, this.count = 40});

  final int count;

  @override
  State<SnowFall> createState() => _SnowFallState();
}

class _Flake {
  _Flake(this.x, this.size, this.speed, this.phase, this.drift, this.opacity);
  final double x, size, speed, phase, drift, opacity;
}

class _SnowFallState extends State<SnowFall> with SingleTickerProviderStateMixin {
  late final AnimationController _controller =
      AnimationController(vsync: this, duration: const Duration(seconds: 20))..repeat();
  late final List<_Flake> _flakes = () {
    final random = math.Random(7);
    return List.generate(
      widget.count,
      (_) => _Flake(
        random.nextDouble(),
        1.6 + random.nextDouble() * 3.2,
        0.5 + random.nextDouble() * 0.9,
        random.nextDouble(),
        (random.nextDouble() - 0.5) * 0.12,
        0.45 + random.nextDouble() * 0.5,
      ),
    );
  }();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _controller,
          builder: (_, __) => CustomPaint(
            painter: _SnowPainter(_flakes, _controller.value),
            size: Size.infinite,
          ),
        ),
      ),
    );
  }
}

class _SnowPainter extends CustomPainter {
  _SnowPainter(this.flakes, this.t);
  final List<_Flake> flakes;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    for (final f in flakes) {
      final progress = (t * f.speed * 2 + f.phase) % 1.0;
      final x = (f.x + math.sin(progress * math.pi * 2) * f.drift) * size.width;
      final y = progress * (size.height + 16) - 8;
      final paint = Paint()
        ..color = Colors.white.withValues(alpha: f.opacity)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 1.2);
      canvas.drawCircle(Offset(x, y), f.size, paint);
    }
  }

  @override
  bool shouldRepaint(_SnowPainter old) => old.t != t;
}

/// Scalloped string of glowing bulbs along the top of a section (same as the website).
class ChristmasGarland extends StatefulWidget {
  const ChristmasGarland({super.key, this.arcs = 5, this.stringColor = const Color(0xFFD3A64F)});

  final int arcs;
  final Color stringColor;

  @override
  State<ChristmasGarland> createState() => _ChristmasGarlandState();
}

class _ChristmasGarlandState extends State<ChristmasGarland> with SingleTickerProviderStateMixin {
  late final AnimationController _controller =
      AnimationController(vsync: this, duration: const Duration(seconds: 2))..repeat(reverse: true);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: SizedBox(
        height: 34,
        width: double.infinity,
        child: AnimatedBuilder(
          animation: _controller,
          builder: (_, __) => CustomPaint(
            painter: _GarlandPainter(widget.arcs, widget.stringColor, _controller.value),
          ),
        ),
      ),
    );
  }
}

class _GarlandPainter extends CustomPainter {
  _GarlandPainter(this.arcs, this.stringColor, this.t);
  final int arcs;
  final Color stringColor;
  final double t;

  static const _colors = [Color(0xFFD7263D), Color(0xFFF4B63C), Color(0xFF2F9E6E)];

  @override
  void paint(Canvas canvas, Size size) {
    final seg = size.width / arcs;
    final path = Path()..moveTo(0, 3);
    for (var i = 0; i < arcs; i++) {
      path.quadraticBezierTo((i + 0.5) * seg, 22, (i + 1) * seg, 3);
    }
    canvas.drawPath(
      path,
      Paint()
        ..color = stringColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6,
    );
    for (var i = 0; i < arcs; i++) {
      final color = _colors[i % _colors.length];
      final glow = 0.55 + 0.45 * ((i.isEven ? t : 1 - t));
      final centre = Offset((i + 0.5) * seg, 17.5);
      canvas.drawCircle(centre, 9, Paint()..color = color.withValues(alpha: 0.28 * glow)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5));
      final bulb = RRect.fromRectAndRadius(Rect.fromCenter(center: centre, width: 8, height: 12), const Radius.circular(5));
      canvas.drawRRect(bulb, Paint()..color = color.withValues(alpha: 0.6 + 0.4 * glow));
    }
  }

  @override
  bool shouldRepaint(_GarlandPainter old) => old.t != t;
}

/// The pink festive band behind "Discover Our Collection": garland, snowflakes, gifts, trees and bells.
class ChristmasBand extends StatelessWidget {
  const ChristmasBand({super.key, required this.child, this.padding = EdgeInsets.zero});

  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    const flakes = [
      [0.06, 0.18],
      [0.30, 0.06],
      [0.62, 0.12],
      [0.90, 0.2],
      [0.12, 0.62],
      [0.8, 0.58],
    ];
    return Container(
      width: double.infinity,
      color: const Color(0xFFFDE7E6),
      child: Stack(
        children: [
          Positioned.fill(
            child: IgnorePointer(
              child: LayoutBuilder(
                builder: (_, c) => Stack(
                  children: [
                    for (final f in flakes)
                      Positioned(
                        left: c.maxWidth * f[0],
                        top: c.maxHeight * f[1],
                        child: Icon(Icons.ac_unit, size: 22, color: Colors.white.withValues(alpha: 0.85)),
                      ),
                    Positioned(
                      left: 8,
                      bottom: 0,
                      child: Image.asset('assets/images/christmas/gift.png', width: 42),
                    ),
                    Positioned(
                      left: 46,
                      bottom: 0,
                      child: Image.asset('assets/images/christmas/gift.png', width: 28),
                    ),
                    Positioned(
                      right: 62,
                      bottom: 0,
                      child: Image.asset('assets/images/christmas/tree.png', width: 40),
                    ),
                    Positioned(
                      right: 8,
                      bottom: 0,
                      child: Image.asset('assets/images/christmas/tree.png', width: 58),
                    ),
                    Positioned(
                      right: 6,
                      top: 26,
                      child: Image.asset('assets/images/christmas/bells.png', width: 40),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 4),
              const ChristmasGarland(),
              Padding(padding: padding, child: child),
            ],
          ),
        ],
      ),
    );
  }
}
