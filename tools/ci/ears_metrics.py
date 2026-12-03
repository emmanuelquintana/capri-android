#!/usr/bin/env python3
"""Offline, engine-independent metrics for Android and desktop Ears recordings.

Input is a JSON array of measured rows. This module never runs an ASR engine and
does not pretend synthetic examples represent acoustic performance in the wild.
"""
import argparse
import json
import math
import re
import unicodedata
from collections import defaultdict
from pathlib import Path


def tokens(text):
    text = unicodedata.normalize('NFKC', text).casefold()
    return re.findall(r'[^\W_]+', text, flags=re.UNICODE)


def edits(reference, hypothesis):
    """Levenshtein edit count in O(min(len(reference), len(hypothesis))) memory."""
    if len(reference) < len(hypothesis):
        reference, hypothesis = hypothesis, reference
    prev = list(range(len(hypothesis) + 1))
    for i, a in enumerate(reference, 1):
        curr = [i]
        for j, b in enumerate(hypothesis, 1):
            curr.append(min(prev[j] + 1, curr[-1] + 1, prev[j - 1] + (a != b)))
        prev = curr
    return prev[-1]


def percentile(values, p):
    """Linear interpolation between ordered observations; milliseconds where noted."""
    if not values:
        return None
    ordered = sorted(values)
    rank = (len(ordered) - 1) * p
    low, high = math.floor(rank), math.ceil(rank)
    return ordered[low] + (ordered[high] - ordered[low]) * (rank - low)


def number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0


def numeric_series(rows, key):
    return [r[key] for r in rows if number(r.get(key))]


def distribution(values):
    return {'n': len(values), **{f'p{p}': percentile(values, p / 100) for p in (50, 95, 99)}}


def summarize(rows):
    """Only reports metrics backed by explicit observations; missing values are null."""
    word_errors = word_count = char_errors = char_count = 0
    refs = hallucinations = 0
    for row in rows:
        if not isinstance(row.get('said'), str) or not isinstance(row.get('got'), str):
            continue
        refs += 1
        ref, hyp = tokens(row['said']), tokens(row['got'])
        word_errors += edits(ref, hyp)
        word_count += len(ref)
        ref_chars, hyp_chars = ' '.join(ref), ' '.join(hyp)
        char_errors += edits(ref_chars, hyp_chars)
        char_count += len(ref_chars)
        hallucinations += not ref and bool(hyp)

    intents = [r for r in rows if isinstance(r.get('want'), str) and isinstance(r.get('route'), str)]
    correct_slots = total_slots = 0
    for row in rows:
        expected, actual = row.get('expected_slots'), row.get('actual_slots')
        if isinstance(expected, dict) and isinstance(actual, dict):
            for name, value in expected.items():
                total_slots += 1
                correct_slots += name in actual and actual[name] == value
    wake = [r for r in rows if type(r.get('wake_expected')) is bool and type(r.get('wake_detected')) is bool]
    positive = [r for r in wake if r['wake_expected']]
    negative = [r for r in wake if not r['wake_expected']]
    long_negatives = [r for r in rows if number(r.get('negative_audio_seconds')) and r['negative_audio_seconds'] > 0
                      and type(r.get('false_wake_count')) is int and r['false_wake_count'] >= 0]
    seconds = sum(r['negative_audio_seconds'] for r in long_negatives)
    actions = [r for r in rows if type(r.get('action_count')) is int and r['action_count'] >= 0]
    rtfs = [r['inference_ms'] / (r['audio_seconds'] * 1000) for r in rows
            if number(r.get('inference_ms')) and number(r.get('audio_seconds')) and r['audio_seconds'] > 0]
    timings = ('wake_ms', 'partial_ms', 'transcription_ms', 'inference_ms', 'action_ms')
    resources = ('peak_ram_mb', 'peak_vram_mb', 'cpu_percent', 'gpu_percent', 'temperature_c', 'battery_percent_used')
    return {
        'samples': len(rows),
        'transcripts': refs,
        'wer': word_errors / word_count if word_count else None,
        'word_errors': word_errors, 'reference_words': word_count,
        'cer': char_errors / char_count if char_count else None,
        'character_errors': char_errors, 'reference_characters': char_count,
        'nonempty_on_empty_reference': hallucinations,
        'command_accuracy': sum(r['want'] == r['route'] for r in intents) / len(intents) if intents else None,
        'command_observations': len(intents),
        'slot_accuracy': correct_slots / total_slots if total_slots else None,
        'slot_observations': total_slots,
        'wake_recall': sum(r['wake_detected'] for r in positive) / len(positive) if positive else None,
        'wake_false_reject_rate': sum(not r['wake_detected'] for r in positive) / len(positive) if positive else None,
        'wake_false_accept_rate': sum(r['wake_detected'] for r in negative) / len(negative) if negative else None,
        'wake_positive_samples': len(positive), 'wake_negative_samples': len(negative),
        'false_wakes_per_hour': 3600 * sum(r['false_wake_count'] for r in long_negatives) / seconds if seconds else None,
        'negative_audio_seconds': seconds if seconds else None,
        'sessions_with_duplicate_actions': sum(r['action_count'] > 1 for r in actions) if actions else None,
        'action_count_observations': len(actions),
        'real_time_factor': distribution(rtfs),
        'latency_ms': {key: distribution(numeric_series(rows, key)) for key in timings},
        'resources': {key: distribution(numeric_series(rows, key)) for key in resources},
    }


def report(rows):
    groups = defaultdict(list)
    for raw in rows:
        if not isinstance(raw, dict):
            raise ValueError('Every input row must be an object')
        # The old asr_bench uses secs and cond. It synthesizes every utterance.
        row = dict(raw)
        if 'inference_ms' not in row and number(row.get('secs')):
            row['inference_ms'] = row['secs'] * 1000
        group = tuple(str(row.get(k) or fallback) for k, fallback in (
            ('engine', 'unknown'), ('lang', 'unknown'), ('condition', row.get('cond') or 'unknown'), ('dataset', 'unknown')))
        groups[group].append(row)
    return {
        'schema': 'capri-ears-metrics-v1',
        'normalization': 'NFKC, casefold, Unicode alphanumeric tokens; CER includes inter-word spaces',
        'percentiles': 'linear interpolation; durations in milliseconds',
        'groups': [dict(zip(('engine', 'language', 'condition', 'dataset'), key), metrics=summarize(group))
                   for key, group in sorted(groups.items())],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='JSON array of measured utterances or negative recordings')
    parser.add_argument('--output', type=Path, help='JSON summary; omitted means stdout')
    args = parser.parse_args()
    rows = json.loads(args.input.read_text(encoding='utf-8'))
    if not isinstance(rows, list):
        parser.error('input must be a JSON array')
    result = json.dumps(report(rows), ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    if args.output:
        args.output.write_text(result, encoding='utf-8')
    else:
        print(result, end='')


if __name__ == '__main__':
    main()
