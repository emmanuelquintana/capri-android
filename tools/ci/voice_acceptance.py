"""Evaluate observed Android voice outcomes. No recordings or transcripts are needed."""
import argparse
import csv
import json
import math
from collections import Counter
from pathlib import Path

SCENARIOS = ("wake", "followup", "chat", "music", "bluetooth", "noise", "interrupt", "negative")
RESULTS = {"ok", "miss", "wrong_action", "wrong_parameter", "timeout", "duplicate", "false_wake", "cut", "other"}


def binomial_tail(n, failures):
    """P(X <= failures) at the boundary of the null hypothesis (failure rate >= .10)."""
    if failures >= n / 10:
        return 1.0  # already fails the rate check
    return math.fsum(math.exp(math.lgamma(n+1) - math.lgamma(i+1) - math.lgamma(n-i+1)
                              + i*math.log(.1) + (n-i)*math.log(.9))
                     for i in range(failures+1))


def evaluate(rows):
    seen = set()
    groups = {s: Counter() for s in SCENARIOS}
    builds = set()
    for row in rows:
        key = row['trial'].strip()
        scenario = row['scenario']
        if not key or key in seen or scenario not in groups:
            raise ValueError("Missing/duplicate trial or unknown scenario")
        seen.add(key)
        if row['source'] != 'device' or not row['build'].strip():
            raise ValueError("Only physical device trials from one build are accepted")
        builds.add(row['build'])
        if len(builds) > 1:
            raise ValueError("Mixed builds")
        result = row['result'].strip() or 'miss'
        if result not in RESULTS:
            raise ValueError("Unknown result")
        groups[scenario][result] += 1
    report = {}
    for name, outcomes in groups.items():
        n = sum(outcomes.values())
        bad = n - outcomes['ok']
        # Bound the overall false-pass probability across all required scenarios.
        passed = (n > 0 and not outcomes['duplicate'] and not outcomes['wrong_action']
                  and binomial_tail(n, bad) <= .05 / len(groups))
        report[name] = dict(trials=n, failures=bad, rate=bad/n if n else None,
                            passed=passed, outcomes=dict(outcomes))
    return dict(build=next(iter(builds), None), passed=all(r['passed'] for r in report.values()), scenarios=report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv', type=Path)
    args = parser.parse_args()
    with args.csv.open(encoding='utf-8-sig', newline='') as f:
        report = evaluate(csv.DictReader(f))
    print(json.dumps(report, indent=2))
    raise SystemExit(0 if report['passed'] else 1)
