// Tu ánimo (1.18): the pure rules of the mood book (mood-core.js): days, the 3-taps-a-day cap, damaged data, the month grid, the
// month numbers and the one honest comparison. Node only, no window: node --test tools/tests/mood-core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKey, shiftKey, cleanTags, cleanNote, emptyBook, readBook, logMood, removeDay, entriesOn, dayAverage,
  monthGrid, monthStats, tagInsight, TAGS, MAX_PER_DAY, MAX_DAYS, MAX_NOTE, SPARK_DAYS,
} from '../../app/src/main/assets/android/mood-core.js';

// local-time helpers: the tests never depend on the machine's zone
const at = (y, m, d, h = 10, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const key = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

test('dayKey is the local calendar day, zero-padded', () => {
  assert.equal(dayKey(at(2026, 1, 5, 0, 1)), '2026-01-05');
  assert.equal(dayKey(at(2026, 12, 31, 23, 59)), '2026-12-31');
  assert.equal(dayKey(new Date(2026, 2, 1, 12).getTime()), '2026-03-01');
});

test('shiftKey moves whole days across month and year edges', () => {
  assert.equal(shiftKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftKey('2024-03-01', -1), '2024-02-29'); // leap year
  assert.equal(shiftKey('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftKey('2026-01-15', 0), '2026-01-15');
});

test('cleanTags keeps only known tags, once each, in the page order', () => {
  assert.deepEqual(cleanTags(['work', 'sleep', 'sleep', 'nope', 'money']), ['sleep', 'work', 'money']);
  assert.deepEqual(cleanTags('sleep'), []);
  assert.deepEqual(cleanTags(null), []);
  assert.deepEqual(cleanTags(TAGS), TAGS);
  assert.equal(TAGS.length, 11);
});

test('cleanNote trims and caps at 500 characters, and never changes the words', () => {
  assert.equal(cleanNote('  hola, mundo  '), 'hola, mundo');
  assert.equal(cleanNote(42), '');
  assert.equal(cleanNote(undefined), '');
  assert.equal(cleanNote('á'.repeat(MAX_NOTE + 20)).length, MAX_NOTE);
  assert.equal(cleanNote('Quiero MORIR de risa'), 'Quiero MORIR de risa');
});

test('emptyBook and readBook never throw on damaged data', () => {
  assert.deepEqual(emptyBook(), { v: 1, days: {} });
  assert.deepEqual(readBook(null), emptyBook());
  assert.deepEqual(readBook(undefined), emptyBook());
  assert.deepEqual(readBook('{not json'), emptyBook());
  assert.deepEqual(readBook('"text"'), emptyBook());
  assert.deepEqual(readBook({ days: [] }), emptyBook());
  assert.deepEqual(readBook({ days: 'x' }), emptyBook());
  assert.deepEqual(readBook({}), emptyBook());
});

test('readBook drops bad taps and bad day keys, and sorts what is left', () => {
  const raw = JSON.stringify({
    v: 1,
    days: {
      '2026-01-10': [{ at: 2000, score: 4, tags: ['sleep'] }, { at: 1000, score: 2 }, { at: 3000, score: 9 }, 'junk', null],
      '10/01/2026': [{ at: 1000, score: 3 }],
      '2026-01-11': 'not a list',
      '2026-01-12': [{ at: 'x', score: 3 }, { at: 5, score: 3.5 }],
    },
  });
  const b = readBook(raw);
  assert.deepEqual(Object.keys(b.days), ['2026-01-10']);
  assert.deepEqual(b.days['2026-01-10'].map((e) => e.score), [2, 4]); // the score 9 and the junk are gone; oldest first
  assert.deepEqual(b.days['2026-01-10'][1].tags, ['sleep']);
  assert.equal('tags' in b.days['2026-01-10'][0], true);
});

test('readBook keeps the last 3 taps of a day and the newest 400 days', () => {
  const list = [1, 2, 3, 4, 5].map((s, i) => ({ at: 1000 + i, score: s }));
  const b = readBook({ days: { '2026-02-01': list } });
  assert.deepEqual(b.days['2026-02-01'].map((e) => e.score), [3, 4, 5]);
  const days = {};
  for (let i = 0; i < MAX_DAYS + 5; i++) {
    const d = new Date(2020, 0, 1 + i).getTime();
    days[dayKey(d)] = [{ at: d, score: 3 }];
  }
  const kept = Object.keys(readBook({ days }).days);
  assert.equal(kept.length, MAX_DAYS);
  assert.equal(kept[kept.length - 1], dayKey(new Date(2020, 0, MAX_DAYS + 5).getTime()));
});

test('logMood adds one tap to today and does not change the book it was given', () => {
  const now = at(2026, 1, 15, 9);
  const before = emptyBook();
  const after = logMood(before, { score: 4, tags: ['sleep', 'nope'], note: '  bien  ' }, now);
  assert.deepEqual(before, emptyBook());
  const e = after.days['2026-01-15'];
  assert.equal(e.length, 1);
  assert.equal(e[0].score, 4);
  assert.deepEqual(e[0].tags, ['sleep']);
  assert.equal(e[0].note, 'bien');
  assert.equal(e[0].at, now);
});

test('logMood with an invalid score changes nothing', () => {
  const b = logMood(emptyBook(), { score: 3 }, at(2026, 1, 15));
  assert.equal(logMood(b, { score: 0 }), b);
  assert.equal(logMood(b, { score: 6 }), b);
  assert.equal(logMood(b, { score: 2.5 }), b);
  assert.equal(logMood(b, {}), b);
  assert.deepEqual(logMood(null, { score: 0 }), emptyBook());
});

test('logMood keeps no empty note and keeps at most 3 taps a day (the last counts)', () => {
  let b = emptyBook();
  const day = at(2026, 1, 15, 8);
  for (let i = 0; i < 4; i++) b = logMood(b, { score: i + 1, note: '' }, day + i * 60000);
  const list = entriesOn(b, '2026-01-15');
  assert.equal(list.length, MAX_PER_DAY);
  assert.deepEqual(list.map((x) => x.score), [2, 3, 4]);
  assert.equal(dayAverage(b, '2026-01-15'), 4);
  assert.equal('note' in list[0], false);
});

test('logMood drops the oldest day when the book is full', () => {
  let b = emptyBook();
  for (let i = 0; i < MAX_DAYS; i++) b = logMood(b, { score: 3 }, new Date(2020, 0, 1 + i, 12).getTime());
  b = logMood(b, { score: 5 }, new Date(2021, 5, 1, 12).getTime());
  assert.equal(Object.keys(b.days).length, MAX_DAYS);
  assert.equal(b.days['2020-01-01'], undefined);
  assert.equal(dayAverage(b, '2021-06-01'), 5);
});

test('removeDay drops one whole day and leaves the rest, without changing the input', () => {
  let b = logMood(emptyBook(), { score: 2 }, at(2026, 1, 14));
  b = logMood(b, { score: 5 }, at(2026, 1, 15));
  const after = removeDay(b, '2026-01-15');
  assert.equal(dayAverage(after, '2026-01-15'), null);
  assert.equal(dayAverage(after, '2026-01-14'), 2);
  assert.equal(dayAverage(b, '2026-01-15'), 5); // the old book is intact (the page keeps it for undo)
  assert.deepEqual(removeDay(null, 'x'), { v: 1, days: {} });
});

test('entriesOn and dayAverage are safe on missing days', () => {
  assert.deepEqual(entriesOn(emptyBook(), '2026-01-01'), []);
  assert.deepEqual(entriesOn(null, '2026-01-01'), []);
  assert.equal(dayAverage(emptyBook(), '2026-01-01'), null);
});

test('monthGrid lays out whole weeks, Monday first by default, with blanks outside the month', () => {
  // January 2026 starts on a Thursday
  const g = monthGrid(emptyBook(), 2026, 0, at(2026, 1, 15));
  assert.equal(g.weeks.every((w) => w.length === 7), true);
  assert.equal(g.weeks.length, 5);
  const first = g.weeks[0];
  assert.equal(first[0].inMonth, false);
  assert.equal(first[3].key, '2026-01-01');
  assert.equal(first[3].day, 1);
  const today = g.weeks.flat().find((c) => c.today);
  assert.equal(today.key, '2026-01-15');
  assert.equal(g.weeks.flat().filter((c) => c.inMonth).length, 31);
});

test('monthGrid with firstDay 0 starts the week on Sunday, and a score shows on its day', () => {
  let b = logMood(emptyBook(), { score: 5 }, at(2026, 1, 1));
  const g = monthGrid(b, 2026, 0, at(2026, 1, 15), 0);
  assert.equal(g.weeks[0][4].key, '2026-01-01'); // Thursday is the 5th cell of a Sunday-first row
  assert.equal(g.weeks[0][4].score, 5);
  assert.equal(g.weeks[0][0].key, null);
});

test('monthGrid handles February of a leap year and a month that is not full', () => {
  const g = monthGrid(emptyBook(), 2024, 1, at(2024, 2, 10));
  assert.equal(g.weeks.flat().filter((c) => c.inMonth).length, 29);
  assert.equal(g.weeks.flat().some((c) => c.today), true);
});

test('monthStats: days, average to one decimal, best and hardest, ties go to the later day', () => {
  let b = emptyBook();
  const scores = { 2: 2, 4: 4, 6: 4, 9: 1, 11: 5 };
  for (const [d, s] of Object.entries(scores)) b = logMood(b, { score: s }, at(2026, 1, Number(d)));
  const st = monthStats(b, 2026, 0, at(2026, 1, 20));
  assert.equal(st.days, 5);
  assert.equal(st.average, 3.2);
  assert.equal(st.best.key, '2026-01-11');
  assert.equal(st.hardest.key, '2026-01-09');
  // tie: two 4s, the later one is the best
  const tie = logMood(logMood(emptyBook(), { score: 4 }, at(2026, 1, 3)), { score: 4 }, at(2026, 1, 4));
  assert.equal(monthStats(tie, 2026, 0, at(2026, 1, 20)).best.key, '2026-01-04');
  assert.equal(monthStats(tie, 2026, 0, at(2026, 1, 20)).hardest.key, '2026-01-04');
});

test('monthStats of an empty month is all null and zero', () => {
  const st = monthStats(emptyBook(), 2026, 0, at(2026, 1, 20));
  assert.deepEqual({ days: st.days, average: st.average, best: st.best, hardest: st.hardest }, { days: 0, average: null, best: null, hardest: null });
});

test('monthStats spark is the last 30 days ending today, oldest first, null where nothing was logged', () => {
  const now = at(2026, 1, 30, 12);
  let b = logMood(emptyBook(), { score: 3 }, now);
  b = logMood(b, { score: 5 }, at(2026, 1, 1));
  const st = monthStats(b, 2026, 0, now);
  assert.equal(st.spark.length, SPARK_DAYS);
  assert.equal(st.spark[SPARK_DAYS - 1], 3);
  assert.equal(st.spark[0], 5); // 2026-01-01 is 29 days before 2026-01-30
  assert.equal(st.spark[1], null);
});

test('tagInsight needs 5 days with the tag and 5 without, and a gap of at least 0.5', () => {
  let b = emptyBook();
  // 5 days tagged sleep with a 5, 5 days without it with a 2: the gap is 3
  for (let i = 0; i < 5; i++) b = logMood(b, { score: 5, tags: ['sleep'] }, at(2026, 1, 1 + i));
  for (let i = 0; i < 5; i++) b = logMood(b, { score: 2 }, at(2026, 1, 10 + i));
  const ins = tagInsight(b, at(2026, 1, 20));
  assert.deepEqual(ins, { tag: 'sleep', diff: 3, withTag: 5, withoutTag: 5 });
  // one day less with the tag: no sentence at all
  const few = removeDay(b, '2026-01-01');
  assert.equal(tagInsight(few, at(2026, 1, 20)), null);
});

test('tagInsight: a negative difference is signed, «other» is never compared, a small gap says nothing', () => {
  let b = emptyBook();
  for (let i = 0; i < 5; i++) b = logMood(b, { score: 1, tags: ['work'] }, at(2026, 1, 1 + i));
  for (let i = 0; i < 5; i++) b = logMood(b, { score: 4 }, at(2026, 1, 10 + i));
  assert.equal(tagInsight(b, at(2026, 1, 20)).diff, -3);
  let c = emptyBook();
  for (let i = 0; i < 6; i++) c = logMood(c, { score: 3, tags: ['other'] }, at(2026, 1, 1 + i));
  for (let i = 0; i < 6; i++) c = logMood(c, { score: 1 }, at(2026, 1, 10 + i));
  assert.equal(tagInsight(c, at(2026, 1, 20)), null);
  let d = emptyBook();
  for (let i = 0; i < 5; i++) d = logMood(d, { score: 4, tags: ['food'] }, at(2026, 1, 1 + i));
  for (let i = 0; i < 5; i++) d = logMood(d, { score: 4 }, at(2026, 1, 10 + i));
  assert.equal(tagInsight(d, at(2026, 1, 20)), null);
});
