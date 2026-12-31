// Respirar juntas (1.18.0): the exercises, the phase schedule and the tally of minutes (breathe-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, KINDS, exercise, cycleSec, phaseAt, clampMinutes, minutesOf, emptyBook, readBook, addSession, weekMinutes, weekStart, MIN_SAVED_SEC, MAX_SESSIONS } from '../../app/src/main/assets/android/breathe-core.js';

const BOX = EXERCISES.box.pattern;
const T0 = new Date(2026, 11, 23, 10, 0).getTime(); // a Wednesday

test('the five exercises, in the order of the spec, with their patterns', () => {
  assert.deepEqual(KINDS, ['box', '478', 'sigh', 'coherent', 'shoulders']);
  assert.deepEqual(EXERCISES.box.pattern.map((p) => p.sec), [4, 4, 4, 4]);
  assert.deepEqual(EXERCISES['478'].pattern.map((p) => [p.ph, p.sec]), [['in', 4], ['hold', 7], ['out', 8]]);
  assert.deepEqual(EXERCISES.sigh.pattern.map((p) => [p.ph, p.sec]), [['in', 4], ['in', 1], ['out', 8]]);
  assert.deepEqual(EXERCISES.coherent.pattern.map((p) => [p.ph, p.sec]), [['in', 5], ['out', 5]]);
  assert.equal(EXERCISES.shoulders.guided, true);
  assert.equal(EXERCISES.box.guided, false);
  assert.deepEqual([EXERCISES.box.defMin, EXERCISES['478'].defMin, EXERCISES.sigh.defMin, EXERCISES.coherent.defMin, EXERCISES.shoulders.defMin], [3, 2, 1, 5, 2]);
});

test('exercise() returns a copy, never the table; unknown kinds give null', () => {
  const a = exercise('box');
  a.pattern[0].sec = 99;
  assert.equal(EXERCISES.box.pattern[0].sec, 4);
  assert.equal(exercise('nope'), null);
  assert.equal(exercise('constructor'), null);
  assert.equal(exercise('__proto__'), null);
});

test('cycleSec adds the phases; broken input is 0', () => {
  assert.equal(cycleSec(BOX), 16);
  assert.equal(cycleSec(EXERCISES['478'].pattern), 19);
  assert.equal(cycleSec(null), 0);
  assert.equal(cycleSec([{ sec: 'x' }]), 0);
});

test('phaseAt walks the box pattern and repeats it', () => {
  const at = (t) => phaseAt(BOX, t);
  assert.deepEqual([at(0).ph, at(0).index, at(0).left], ['in', 0, 4]);
  assert.equal(at(3.5).ph, 'in');
  assert.equal(at(4).ph, 'hold');
  assert.equal(at(8).ph, 'out');
  assert.equal(at(12).ph, 'hold');
  const again = at(16.5); // second cycle
  assert.equal(again.ph, 'in');
  assert.equal(again.cycle, 1);
  assert.equal(again.index, 0);
});

test('phaseAt gives the time left and the progress inside the phase', () => {
  const p = phaseAt(BOX, 5);
  assert.equal(p.ph, 'hold');
  assert.equal(p.into, 1);
  assert.equal(p.left, 3);
  assert.equal(p.progress, 0.25);
});

test('phaseAt on the 4-7-8 pattern: 19 seconds a cycle', () => {
  const pat = EXERCISES['478'].pattern;
  assert.equal(phaseAt(pat, 3.9).ph, 'in');
  assert.equal(phaseAt(pat, 4).ph, 'hold');
  assert.equal(phaseAt(pat, 10.9).ph, 'hold');
  assert.equal(phaseAt(pat, 11).ph, 'out');
  assert.equal(phaseAt(pat, 19).ph, 'in');
});

test('phaseAt on the sigh: the second inhale is its own phase', () => {
  const pat = EXERCISES.sigh.pattern;
  assert.deepEqual([phaseAt(pat, 4.5).ph, phaseAt(pat, 4.5).index], ['in', 1]);
  assert.equal(phaseAt(pat, 5).ph, 'out');
});

test('phaseAt keeps the last phase at the end of a pattern and never goes past it', () => {
  const p = phaseAt(BOX, 15.99);
  assert.equal(p.index, 3);
  assert.ok(p.left > 0 && p.left <= 0.01);
  assert.equal(phaseAt(BOX, -5).ph, 'in'); // a negative time reads as the start
  assert.equal(phaseAt(BOX, NaN).ph, 'in');
});

test('phaseAt: empty, missing or zero-length patterns give null', () => {
  assert.equal(phaseAt([], 3), null);
  assert.equal(phaseAt(null, 3), null);
  assert.equal(phaseAt([{ ph: 'in', sec: 0 }], 1), null);
  assert.equal(phaseAt([{ ph: 'in', sec: 2, cue: 'in' }, null, { ph: 'out', sec: 'x' }], 1).ph, 'in');
});

test('phaseAt uses the cue of a step (the shoulders say up, hold, drop)', () => {
  const pat = EXERCISES.shoulders.pattern;
  assert.deepEqual([phaseAt(pat, 0).cue, phaseAt(pat, 4).cue, phaseAt(pat, 7.5).cue], ['up', 'hold', 'drop']);
});

test('clampMinutes: only 1, 2, 3 or 5; anything else is the fallback', () => {
  assert.deepEqual([1, 2, 3, 5].map((m) => clampMinutes(m)), [1, 2, 3, 5]);
  assert.equal(clampMinutes(4), 3);
  assert.equal(clampMinutes(4, 2), 2);
  assert.equal(clampMinutes('5'), 5);
  assert.equal(clampMinutes(undefined, 1), 1);
  assert.equal(clampMinutes(0), 3);
});

test('minutesOf: whole minutes for the closing line, at least one', () => {
  assert.equal(minutesOf(30), 1);
  assert.equal(minutesOf(60), 1);
  assert.equal(minutesOf(150), 3);
  assert.equal(minutesOf(0), 1);
  assert.equal(minutesOf(NaN), 1);
});

test('readBook tolerates anything and never throws', () => {
  assert.deepEqual(readBook('not json'), emptyBook());
  assert.deepEqual(readBook(null), emptyBook());
  assert.deepEqual(readBook({ sessions: 'x' }), emptyBook());
  const b = readBook(JSON.stringify({
    v: 1,
    sessions: [
      { at: T0, kind: 'box', sec: 180 },
      { at: T0, kind: 'nope', sec: 120 },   // unknown kind becomes box
      { at: 'x', kind: 'box', sec: 120 },   // bad time: dropped
      { at: T0, kind: 'box', sec: 10 },     // shorter than 30 s: dropped
      { at: T0, kind: 'box', sec: 1e9 },    // capped at four hours
      null,
    ],
  }));
  assert.equal(b.sessions.length, 3);
  assert.equal(b.sessions[1].kind, 'box');
  assert.equal(b.sessions[2].sec, 4 * 60 * 60);
});

test('addSession keeps the input book, adds one, and keeps only the newest 200', () => {
  const base = emptyBook();
  const one = addSession(base, { at: T0, kind: 'sigh', sec: 60 }, T0);
  assert.equal(base.sessions.length, 0);
  assert.deepEqual(one.sessions, [{ at: T0, kind: 'sigh', sec: 60 }]);
  assert.equal(addSession(one, { at: T0, kind: 'sigh', sec: 10 }, T0).sessions.length, 1); // too short: nothing added
  let b = emptyBook();
  for (let i = 0; i < MAX_SESSIONS + 5; i++) b = addSession(b, { at: T0 + i, kind: 'box', sec: MIN_SAVED_SEC }, T0);
  assert.equal(b.sessions.length, MAX_SESSIONS);
  assert.equal(b.sessions[0].at, T0 + 5);
});

test('weekStart is the Monday at local midnight', () => {
  const mon = new Date(weekStart(T0));
  assert.equal(mon.getDay(), 1);
  assert.equal(mon.getHours(), 0);
  assert.equal(mon.getDate(), 21); // Wed 23 Dec 2026 -> Mon 21 Dec
  assert.equal(new Date(weekStart(new Date(2026, 11, 27, 12).getTime())).getDate(), 21); // Sunday belongs to the week before
});

test('weekMinutes counts only this week (since Monday), rounded to whole minutes', () => {
  const book = {
    v: 1,
    sessions: [
      { at: T0, kind: 'box', sec: 180 },                            // this week: 3 min
      { at: new Date(2026, 11, 22, 9).getTime(), kind: 'box', sec: 600 }, // Tuesday: 10 min
      { at: new Date(2026, 11, 20, 23, 59).getTime(), kind: 'box', sec: 600 }, // Sunday before: not this week
    ],
  };
  assert.equal(weekMinutes(book, T0), 13);
  assert.equal(weekMinutes(emptyBook(), T0), 0);
  assert.equal(weekMinutes({ sessions: [{ at: T0, kind: 'box', sec: 20 }] }, T0), 0); // shorter than 30 s: not counted
});
