import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:goldenrich_str_mobile/views/guest/nova_talk.dart';

void main() {
  final bank = parseBank(jsonDecode(
          File('assets/data/nova_questions.json').readAsStringSync())
      as Map<String, dynamic>);

  test('every question can be reached and answered by tapping', () {
    for (final cat in bank) {
      var reply = topicReply(bank, {'topic': cat.id});
      var answered = 0;
      while (reply.options.first.state['q'] != null) {
        final next = reply.options.first.state;
        reply = topicReply(bank, next);
        expect(reply.text, cat.questions[next['q'] as int].$2);
        answered++;
      }
      expect(answered, cat.questions.length);
    }
  });

  test('the app uses the same questions as the website', () {
    expect(
        File('assets/data/nova_questions.json').readAsStringSync(),
        File('../frontend/src/data/novaQuestions.json').readAsStringSync());
  });
}
