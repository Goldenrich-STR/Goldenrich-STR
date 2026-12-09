/// Breaks a long title into two even lines, so it never ends with one lonely
/// word on the second line. Short titles stay on one line.
String balancedTitle(String text, {int oneLineMax = 20}) {
  final t = text.trim().replaceAll(RegExp(r'\s+'), ' ');
  final words = t.split(' ');
  if (words.length < 3 || t.length <= oneLineMax) return t;
  var bestIndex = 1;
  var bestGap = 1 << 30;
  for (var i = 1; i < words.length; i++) {
    final first = words.sublist(0, i).join(' ').length;
    final second = words.sublist(i).join(' ').length;
    final gap = (first - second).abs();
    if (gap < bestGap) {
      bestGap = gap;
      bestIndex = i;
    }
  }
  return '${words.sublist(0, bestIndex).join(' ')}\n${words.sublist(bestIndex).join(' ')}';
}
