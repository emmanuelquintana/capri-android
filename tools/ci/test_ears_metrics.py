import unittest

import ears_metrics as m


class EarsMetricsTest(unittest.TestCase):
    def test_unicode_and_weighted_transcripts(self):
        rows = [
            {'said': 'Oye Capri', 'got': 'oye Capri'},
            {'said': 'Pon Bohemian Rhapsody', 'got': 'pon Bohemian'},
            {'said': '', 'got': 'ruido'},
        ]
        result = m.summarize(rows)
        self.assertEqual(m.tokens('¡Qué canción! 東京'), ['qué', 'canción', '東京'])
        self.assertEqual((result['word_errors'], result['reference_words']), (2, 5))
        self.assertAlmostEqual(result['wer'], 0.4)
        self.assertEqual(result['nonempty_on_empty_reference'], 1)
        self.assertGreater(result['cer'], 0)

    def test_empty_and_missing_never_imply_perfect_accuracy(self):
        result = m.summarize([{'said': '', 'got': 'alucinación'}])
        for key in ('wer', 'cer', 'command_accuracy', 'slot_accuracy', 'wake_recall',
                    'wake_false_accept_rate', 'false_wakes_per_hour', 'sessions_with_duplicate_actions'):
            self.assertIsNone(result[key])
        self.assertEqual(result['nonempty_on_empty_reference'], 1)
        self.assertIsNone(result['latency_ms']['inference_ms']['p95'])

    def test_wake_metrics_require_measured_negative_duration_and_events(self):
        result = m.summarize([
            {'wake_expected': True, 'wake_detected': True},
            {'wake_expected': True, 'wake_detected': False},
            {'wake_expected': False, 'wake_detected': True, 'negative_audio_seconds': 1800, 'false_wake_count': 3},
            {'wake_expected': False, 'wake_detected': False},
        ])
        self.assertEqual(result['wake_recall'], 0.5)
        self.assertEqual(result['wake_false_reject_rate'], 0.5)
        self.assertEqual(result['wake_false_accept_rate'], 0.5)
        self.assertEqual(result['false_wakes_per_hour'], 6)
        self.assertEqual(result['negative_audio_seconds'], 1800)

    def test_percentiles_rtf_intent_slots_and_duplicates(self):
        rows = [
            {'want': 'play', 'route': 'play', 'expected_slots': {'song': 'Dulce Soledad'},
             'actual_slots': {'song': 'Dulce Soledad'}, 'action_count': 1, 'inference_ms': 100, 'audio_seconds': 2},
            {'want': 'pause', 'route': 'play', 'expected_slots': {'volume': 30},
             'actual_slots': {}, 'action_count': 2, 'inference_ms': 300, 'audio_seconds': 1},
        ]
        result = m.summarize(rows)
        self.assertEqual(result['command_accuracy'], 0.5)
        self.assertEqual(result['slot_accuracy'], 0.5)
        self.assertEqual(result['sessions_with_duplicate_actions'], 1)
        self.assertEqual(result['latency_ms']['inference_ms']['p50'], 200)
        self.assertEqual(result['latency_ms']['inference_ms']['p95'], 290)
        self.assertAlmostEqual(result['real_time_factor']['p50'], 0.175)

    def test_datasets_and_languages_are_not_combined(self):
        rows = [
            {'engine': 'vosk', 'lang': 'es', 'cond': 'clean', 'dataset': 'synthetic-espeak', 'secs': 0.2},
            {'engine': 'vosk', 'lang': 'es', 'cond': 'clean', 'dataset': 'real-device', 'secs': 0.1},
            {'engine': 'vosk', 'lang': 'en', 'cond': 'clean', 'dataset': 'real-device', 'secs': 0.3},
        ]
        result = m.report(rows)
        self.assertEqual(len(result['groups']), 3)
        synthetic = next(g for g in result['groups'] if g['dataset'] == 'synthetic-espeak')
        self.assertEqual(synthetic['metrics']['latency_ms']['inference_ms']['p50'], 200)


if __name__ == '__main__':
    unittest.main()
