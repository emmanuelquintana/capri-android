// Tu ánimo (1.18): the runtime (mood.js) with a fake store and clock: a log is saved and answered, the breathing offer after a low
// score, the crisis line that is never logged, the page openers, and what is NOT taken. Node only: node --test tools/tests/mood-flow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mood, loadBook, KEY } from '../../app/src/main/assets/android/mood.js';
import { lineLogged, lineOffer, lineYes, lineNo } from '../../app/src/main/assets/android/mood-words.js';
import { careLine, careUrl } from '../../app/src/main/assets/android/wellbeing-core.js';
import { dayAverage, dayKey } from '../../app/src/main/assets/android/mood-core.js';

function setup(lang = 'es') {
  let mem = null;
  const store = { getItem: (k) => (k === KEY ? mem : null), setItem: (k, v) => { if (k === KEY) mem = v; } };
  const clock = { now: new Date(2026, 11, 26, 10, 0).getTime() };
  let breathed = 0;
  const m = mood({ lang: () => lang, store, clock: () => clock.now, breathe: () => ({ open: () => { breathed++; } }) });
  return { m, store, clock, book: () => loadBook(store), breathed: () => breathed, saved: () => mem };
}

test('a log is saved for today and answered privately, with the face of its score', () => {
  const t = setup();
  const r = t.m.ask('hoy me siento muy bien');
  assert.equal(r.private, true);
  assert.equal(r.face, 'laugh');
  assert.equal(r.line, lineLogged('es', 5));
  assert.equal(dayAverage(t.book(), dayKey(t.clock.now)), 5);
});

test('a neutral log is smug, and a log of 1-2 is aside and offers a breath together', () => {
  const t = setup();
  const n = t.m.ask('hoy me siento regular');
  assert.equal(n.face, 'smug');
  assert.equal(n.line, lineLogged('es', 3));
  const low = t.m.ask('hoy me siento mal');
  assert.equal(low.face, 'aside');
  assert.equal(low.line, `${lineLogged('es', 2)} ${lineOffer('es')}`);
  assert.equal(dayAverage(t.book(), dayKey(t.clock.now)), 2);
});

test('the breathing offer: yes opens the breathing page, no drops it, and an old offer expires', () => {
  const yes = setup();
  yes.m.ask('hoy me siento fatal');
  const y = yes.m.ask('sí');
  assert.equal(y.line, lineYes('es'));
  assert.equal(yes.breathed(), 1);

  const no = setup();
  no.m.ask('hoy me siento mal');
  const n = no.m.ask('no');
  assert.equal(n.line, lineNo('es'));
  assert.equal(no.breathed(), 0);

  const late = setup();
  late.m.ask('hoy me siento mal');
  late.clock.now += 61000;
  assert.equal(late.m.ask('sí'), null); // not an answer any more: a plain sentence, not ours
  assert.equal(late.breathed(), 0);
});

test('a crisis sentence gets her care line and the directory, and nothing is logged', () => {
  const t = setup();
  const r = t.m.ask('quiero morirme');
  assert.equal(r.face, 'aside');
  assert.equal(r.care, careUrl());
  assert.equal(r.line, careLine('es'));
  assert.equal(t.saved(), null);
});

test('a crisis inside a mood log is not logged either, and no offer is left pending', () => {
  const t = setup();
  const r = t.m.ask('hoy me siento mal, ya no quiero vivir');
  assert.equal(r.care, careUrl());
  assert.equal(t.saved(), null);
  assert.equal(t.m.ask('sí'), null);
  assert.equal(t.breathed(), 0);
});

test('the page openers: a log frame without a number opens the page; the month question says the average', () => {
  const t = setup();
  assert.equal(t.m.ask('registra mi ánimo').page, 'mood');
  const none = t.m.ask('mi ánimo');
  assert.equal(none.page, 'mood');
  assert.equal(none.line.length > 10, true);
  t.m.ask('mi ánimo hoy es 4');
  const avg = t.m.ask('cómo he estado este mes');
  assert.equal(avg.page, 'mood');
  assert.match(avg.line, /1 .* 4[,.]0 /);
});

test('a number out of range is answered and not saved; a bare feeling is not taken at all', () => {
  const t = setup();
  const r = t.m.ask('mi ánimo hoy es 7');
  assert.equal(r.face, 'look');
  assert.equal(t.saved(), null);
  assert.equal(t.m.ask('me siento cansada'), null);
  assert.equal(t.m.ask('cómo te sientes hoy?'), null);
  assert.equal(t.saved(), null);
});

test('empty and very long sentences are not taken; an unknown language answers in English', () => {
  const t = setup();
  assert.equal(t.m.ask(''), null);
  assert.equal(t.m.ask(undefined), null);
  assert.equal(t.m.ask('hoy me siento bien '.repeat(30)), null);
  const en = setup('xx');
  const r = en.m.ask('I feel good today');
  assert.equal(r.line, lineLogged('en', 4));
});
