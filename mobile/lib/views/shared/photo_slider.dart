import 'package:flutter/material.dart';

import 'property_image.dart';

/// Swipeable photos with small dots, used on the property page and on cards.
class PhotoSlider extends StatefulWidget {
  final List<String> images;
  final VoidCallback? onTap;
  final int maxImages;
  final Alignment dotsAlignment;
  final EdgeInsets dotsPadding;

  const PhotoSlider({
    super.key,
    required this.images,
    this.onTap,
    this.maxImages = 6,
    this.dotsAlignment = Alignment.bottomCenter,
    this.dotsPadding = const EdgeInsets.only(bottom: 10),
  });

  @override
  State<PhotoSlider> createState() => _PhotoSliderState();
}

class _PhotoSliderState extends State<PhotoSlider> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final images = widget.images.take(widget.maxImages).toList();
    if (images.length < 2) {
      return GestureDetector(
        onTap: widget.onTap,
        child: PropertyImage(
          imageUrl: images.isEmpty ? null : images.first,
          width: double.infinity,
          height: double.infinity,
        ),
      );
    }
    return Stack(
      fit: StackFit.expand,
      children: [
        PageView.builder(
          itemCount: images.length,
          onPageChanged: (i) => setState(() => _index = i),
          itemBuilder: (_, i) => GestureDetector(
            onTap: widget.onTap,
            child: PropertyImage(
              imageUrl: images[i],
              width: double.infinity,
              height: double.infinity,
            ),
          ),
        ),
        Align(
          alignment: widget.dotsAlignment,
          child: Padding(
            padding: widget.dotsPadding,
            child: IgnorePointer(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (var i = 0; i < images.length; i++)
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      margin: const EdgeInsets.symmetric(horizontal: 2.5),
                      width: i == _index ? 7 : 5,
                      height: i == _index ? 7 : 5,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i == _index
                            ? Colors.white
                            : Colors.white.withValues(alpha: 0.55),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}
