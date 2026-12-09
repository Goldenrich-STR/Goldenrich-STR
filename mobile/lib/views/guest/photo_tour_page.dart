import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../shared/property_image.dart';

const _ink = Color(0xFF1B1924);

/// Photos grouped by room, like the website's "Photo tour".
/// [groups] maps a name (Bedroom, Hall, a unit's name...) to its photos.
class PhotoTourPage extends StatefulWidget {
  final String title;
  final Map<String, List<String>> groups;
  final String? initialCategory;

  const PhotoTourPage({
    super.key,
    required this.groups,
    this.title = 'Photo Tour',
    this.initialCategory,
  });

  /// Groups a list of photos by the category tags of the property.
  static Map<String, List<String>> groupByTag(
      List<String> images, List<String> tagged) {
    final tagOf = <String, String>{};
    for (final raw in tagged) {
      final parts = raw.split('#');
      if (parts.length > 1 && parts[1].trim().isNotEmpty) {
        tagOf[parts.first] = parts[1].trim();
      }
    }
    const order = [
      'Exterior', 'Living area', 'Hall', 'Bedroom', 'Kitchen', 'Bathroom',
      'Balcony', 'Other'
    ];
    final groups = <String, List<String>>{};
    for (final url in images) {
      (groups[tagOf[url.split('#').first] ?? 'Other'] ??= [])
          .add(url.split('#').first);
    }
    final names = groups.keys.toList()
      ..sort((a, b) {
        int i(String x) => order.indexOf(x) == -1 ? 98 : order.indexOf(x);
        return i(a).compareTo(i(b));
      });
    return {for (final n in names) n: groups[n]!};
  }

  @override
  State<PhotoTourPage> createState() => _PhotoTourPageState();
}

class _PhotoTourPageState extends State<PhotoTourPage> {
  late final Map<String, GlobalKey> _keys = {
    for (final n in widget.groups.keys) n: GlobalKey()
  };

  @override
  void initState() {
    super.initState();
    final start = widget.initialCategory;
    if (start != null && _keys.containsKey(start)) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _jump(start));
    }
  }

  void _jump(String name) {
    final ctx = _keys[name]?.currentContext;
    if (ctx != null) {
      Scrollable.ensureVisible(ctx,
          duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    }
  }

  void _view(List<String> list, int index) {
    Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => _PhotoViewer(images: list, initialIndex: index)));
  }

  @override
  Widget build(BuildContext context) {
    final names = widget.groups.keys.toList();
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: _ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: Text(widget.title,
            style: GoogleFonts.playfairDisplay(
                fontSize: 20, fontWeight: FontWeight.w600, color: _ink)),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.only(bottom: 32),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (names.length > 1)
              SizedBox(
                height: 104,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  itemCount: names.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 14),
                  itemBuilder: (_, i) => GestureDetector(
                    onTap: () => _jump(names[i]),
                    child: SizedBox(
                      width: 72,
                      child: Column(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(14),
                            child: SizedBox(
                              width: 64,
                              height: 64,
                              child: PropertyImage(
                                  imageUrl: widget.groups[names[i]]!.first,
                                  width: 64,
                                  height: 64),
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(names[i],
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: GoogleFonts.inter(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w500,
                                  color: _ink)),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            for (final name in names) ...[
              Padding(
                key: _keys[name],
                padding: const EdgeInsets.fromLTRB(16, 22, 16, 12),
                child: Row(
                  children: [
                    Container(
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                          color: const Color(0xFFF3F3F6),
                          borderRadius: BorderRadius.circular(10)),
                      child: const Icon(LucideIcons.camera,
                          size: 16, color: _ink),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(name,
                          style: GoogleFonts.playfairDisplay(
                              fontSize: 22,
                              fontWeight: FontWeight.w600,
                              color: _ink)),
                    ),
                    Text('${widget.groups[name]!.length}',
                        style: GoogleFonts.inter(
                            fontSize: 13, color: const Color(0xFF6B7280))),
                  ],
                ),
              ),
              for (var i = 0; i < widget.groups[name]!.length; i++)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                  child: GestureDetector(
                    onTap: () => _view(widget.groups[name]!, i),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(16),
                      child: AspectRatio(
                        aspectRatio: 4 / 3,
                        child: PropertyImage(
                          imageUrl: widget.groups[name]![i],
                          width: double.infinity,
                          height: double.infinity,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

/// One photo big on the screen: swipe, pinch to zoom.
class _PhotoViewer extends StatefulWidget {
  final List<String> images;
  final int initialIndex;

  const _PhotoViewer({required this.images, required this.initialIndex});

  @override
  State<_PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends State<_PhotoViewer> {
  late final PageController _controller =
      PageController(initialPage: widget.initialIndex);
  late int _index = widget.initialIndex;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text('${_index + 1} / ${widget.images.length}',
            style: GoogleFonts.inter(fontSize: 15, color: Colors.white)),
      ),
      body: PageView.builder(
        controller: _controller,
        itemCount: widget.images.length,
        onPageChanged: (i) => setState(() => _index = i),
        itemBuilder: (_, i) => InteractiveViewer(
          minScale: 1,
          maxScale: 4,
          child: SizedBox.expand(
            child: PropertyImage(
              imageUrl: widget.images[i],
              fit: BoxFit.contain,
              width: double.infinity,
              height: double.infinity,
            ),
          ),
        ),
      ),
    );
  }
}
