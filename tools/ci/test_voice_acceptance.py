import unittest
from voice_acceptance import evaluate, SCENARIOS


def cases(n):
    return [dict(build='test', trial=f'{s}-{i}', source='device', scenario=s, result='ok')
            for s in SCENARIOS for i in range(n)]


class Acceptance(unittest.TestCase):
    def test_no_evidence_or_small_sample(self):
        for rows in [[], cases(1), cases(100)[100:]]:
            self.assertFalse(evaluate(rows)['passed'])

    def test_one_weak_group_blocks_the_whole_build(self):
        rows = cases(100)
        self.assertTrue(evaluate(rows)['passed'])
        for r in rows[:10]:
            r['result'] = ''
        report = evaluate(rows)
        self.assertEqual(report['scenarios']['wake']['rate'], .1)
        self.assertFalse(report['passed'])

    def test_never_accept_duplicate_actions(self):
        rows = cases(100)
        rows[0]['result'] = 'duplicate'
        self.assertFalse(evaluate(rows)['passed'])

    def test_no_synthetic_or_duplicate_evidence(self):
        rows = cases(2)
        with self.assertRaises(ValueError):
            evaluate(rows + rows)
        rows[1]['source'] = 'synthetic'
        with self.assertRaises(ValueError):
            evaluate(rows)
        rows[1].update(source='device', build='other')
        with self.assertRaises(ValueError):
            evaluate(rows)
