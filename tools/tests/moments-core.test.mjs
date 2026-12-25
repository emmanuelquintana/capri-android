// node --test tools/tests/   (1.18: moments, «mañana tengo examen de química a las 9»: moments-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../app/src/main/assets/android/moments-core.js';

const H = 3600_000;
const MIN = 60_000;
// local constructors, so the test works in any timezone
const now = new Date(2026, 11, 25, 18, 0).getTime();
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

test('spot: a timed plan from a sentence with a cue and a time', () => {
  const s = M.spot('mañana tengo examen de química a las 9', now);
  assert.equal(s.title, 'examen de química');
  assert.equal(s.timed, true);
  assert.equal(s.at, new Date(2026, 11, 26, 9, 0).getTime());
  assert.equal(s.key, 'm:exame-quimi:' + iso(new Date(2026, 11, 26).getTime()));
});

test('spot: an untimed plan lands at noon of its day', () => {
  const s = M.spot('el viernes tengo una entrevista de trabajo', now);
  assert.equal(s.title, 'entrevista de trabajo');
  assert.equal(s.timed, false);
  assert.equal(s.at, new Date(2027, 0, 1, 12, 0).getTime());
});

test('spot: English with a time and a weekday', () => {
  const s = M.spot('I have a job interview next monday at 3pm', now);
  assert.equal(s.title, 'job interview');
  assert.equal(s.timed, true);
  assert.equal(s.at, new Date(2026, 11, 28, 15, 0).getTime());
});

test('spot: French with a typographic apostrophe, untimed', () => {
  const s = M.spot('j’ai un concert demain', now);
  assert.equal(s.title, 'concert');
  assert.equal(s.timed, false);
  assert.equal(s.at, new Date(2026, 11, 26, 12, 0).getTime());
});

test('spot: null for the past, for talk about an exam already done, for questions, for sensitive or non-event plans', () => {
  assert.equal(M.spot('Ayer tuve examen', now), null);
  assert.equal(M.spot('el examen estuvo difícil', now), null);
  assert.equal(M.spot('¿cuándo es mi examen?', now), null);
  assert.equal(M.spot('mañana tengo examen de mates?', now), null);
  assert.equal(M.spot('mañana tengo cita con el doctor', now), null);
  assert.equal(M.spot('mañana voy al súper', now), null);
  assert.equal(M.spot('', now), null);
  assert.equal(M.spot('   ', now), null);
});

test('spot: more than 45 days ahead is null, a timed plan 10 minutes or more in the past is null', () => {
  assert.equal(M.spot('el 15 de marzo tengo examen', now), null);
  assert.equal(M.spot('hoy tengo examen a las 9', now), null);
  assert.notEqual(M.spot('hoy tengo examen a las 7 de la tarde', now), null);
});

test('spot: only the first line counts, and the title stops at the first full stop', () => {
  const s = M.spot('mañana tengo examen de química. Estoy nervioso\nlo que sea', now);
  assert.equal(s.title, 'examen de química');
});

test('add: sorted by at, the same key replaced with the new moment, the input never changed', () => {
  const a = { title: 'examen', at: now + 2 * H, timed: true, key: 'k:a' };
  const b = { title: 'concierto', at: now + 5 * H, timed: true, key: 'k:b' };
  const before = JSON.stringify([a, b]);
  const list = [b];
  const out = M.add(list, a, now);
  assert.deepEqual(out.map((m) => m.key), ['k:a', 'k:b']);
  assert.equal(JSON.stringify([a, b]), before);
  assert.equal(list.length, 1);
  assert.notEqual(out, list);

  const moved = { title: 'examen', at: now + 9 * H, timed: true, key: 'k:a' };
  const again = M.add(out, moved, now);
  assert.equal(again.length, 2);
  assert.equal(again.find((m) => m.key === 'k:a').at, now + 9 * H);
});

test('add: prune drops what is more than 4 days old; the list is capped to MAX, the latest kept', () => {
  const old = { title: 'viejo', at: now - 5 * 24 * H, timed: true, key: 'k:old' };
  const recent = { title: 'reciente', at: now - 2 * 24 * H, timed: true, key: 'k:recent' };
  const list = [old, recent];
  assert.deepEqual(M.prune(list, now).map((m) => m.key), ['k:recent']);
  assert.deepEqual(M.add([old], recent, now).map((m) => m.key), ['k:recent']);

  let acc = [];
  for (let i = 0; i < M.MAX + 3; i++) acc = M.add(acc, { title: `plan ${i}`, at: now + i * H, timed: true, key: `k:${i}` }, now);
  assert.equal(acc.length, M.MAX);
  assert.equal(acc[0].key, 'k:3');
  assert.equal(acc[acc.length - 1].key, `k:${M.MAX + 2}`);
  assert.equal(M.MAX, 12);
  assert.equal(M.HOUR, 3600000);
});

test('luckDue: timed, from 4 hours to 15 minutes before', () => {
  const at = now + 2 * H; // 20:00
  const m = { title: 'examen', at, timed: true, key: 'k' };
  assert.equal(M.luckDue(m, at - 4 * H), true);
  assert.equal(M.luckDue(m, at - 4 * H - 1), false);
  assert.equal(M.luckDue(m, at - 15 * MIN), true);
  assert.equal(M.luckDue(m, at - 15 * MIN + 1), false);
  assert.equal(M.luckDue(m, at + MIN), false);
});

test('luckDue: untimed, on the same day, hour 7 to 17 inclusive', () => {
  const at = new Date(2026, 11, 25, 12, 0).getTime();
  const m = { title: 'entrevista', at, timed: false, key: 'k' };
  assert.equal(M.luckDue(m, new Date(2026, 11, 25, 7, 0).getTime()), true);
  assert.equal(M.luckDue(m, new Date(2026, 11, 25, 6, 59).getTime()), false);
  assert.equal(M.luckDue(m, new Date(2026, 11, 25, 17, 59).getTime()), true);
  assert.equal(M.luckDue(m, new Date(2026, 11, 25, 18, 0).getTime()), false);
  assert.equal(M.luckDue(m, new Date(2026, 11, 26, 8, 0).getTime()), false);
});

test('howDue: timed, from 2 to 30 hours after it began', () => {
  const at = new Date(2026, 11, 25, 10, 0).getTime();
  const m = { title: 'examen', at, timed: true, key: 'k' };
  assert.equal(M.howDue(m, at + 2 * H), true);
  assert.equal(M.howDue(m, at + 2 * H - 1), false);
  assert.equal(M.howDue(m, at + 30 * H), true);
  assert.equal(M.howDue(m, at + 30 * H + 1), false);
});

test('howDue: untimed, from 20:00 to 20:00 the next day, counted from the start of its day', () => {
  const at = new Date(2026, 11, 24, 12, 0).getTime();
  const m = { title: 'entrevista', at, timed: false, key: 'k' };
  const start = new Date(2026, 11, 24).getTime();
  assert.equal(M.howDue(m, start + 20 * H), true);
  assert.equal(M.howDue(m, start + 20 * H - 1), false);
  assert.equal(M.howDue(m, start + 44 * H), true);
  assert.equal(M.howDue(m, start + 44 * H + 1), false);
});

test('pick: luck first (earliest), then how (most recent first), done keys skipped, sensitive titles never', () => {
  const luck = { title: 'Examen de física', at: now + 2 * H, timed: true, key: 'm:fisic:2026-12-25' };
  const howA = { title: 'Entrevista', at: new Date(2026, 11, 25, 10, 0).getTime(), timed: true, key: 'm:entre:2026-12-25' };
  const howB = { title: 'Concierto', at: new Date(2026, 11, 24, 15, 0).getTime(), timed: true, key: 'm:concie:2026-12-24' };
  const doctor = { title: 'Cita con el doctor', at: now + 2 * H, timed: true, key: 'm:doc:2026-12-25' };
  const list = [howB, doctor, howA, luck];

  const first = M.pick(list, [], now);
  assert.equal(first.kind, 'luck');
  assert.equal(first.m.title, 'Examen de física');
  assert.equal(first.key, 'luck:' + luck.key);

  const second = M.pick(list, ['luck:' + luck.key], now);
  assert.equal(second.kind, 'how');
  assert.equal(second.m, howA);
  assert.equal(second.key, howA.key);

  const third = M.pick(list, ['luck:' + luck.key, howA.key], now);
  assert.equal(third.m, howB);

  assert.equal(M.pick(list, ['luck:' + luck.key, howA.key, howB.key], now), null);
  assert.equal(M.pick([doctor], [], now), null);
  assert.equal(M.pick([], [], now), null);
});

test('pickBook: luck first, how after, allDay / non-event / sensitive skipped, done keys skipped', () => {
  const luckEv = { id: 'a1', title: 'Examen de historia', at: now + 2 * H, end: now + 3 * H, allDay: false };
  const howEv = { id: 'b2', title: 'Entrevista de trabajo', at: new Date(2026, 11, 25, 10, 0).getTime(), end: new Date(2026, 11, 25, 11, 0).getTime(), allDay: false };
  const dayEv = { id: 'c3', title: 'Examen libre', at: new Date(2026, 11, 25).getTime(), end: new Date(2026, 11, 26).getTime(), allDay: true };
  const notEv = { id: 'd4', title: 'Comprar pan', at: now + 2 * H, end: now + 3 * H, allDay: false };
  const sens = { id: 'e5', title: 'Examen del doctor', at: now + 2 * H, end: now + 3 * H, allDay: false };
  const events = [howEv, dayEv, notEv, sens, luckEv];

  const first = M.pickBook(events, [], now);
  assert.equal(first.kind, 'luck');
  assert.deepEqual(first.m, { title: 'Examen de historia' });
  assert.equal(first.key, 'luck:cal:a1:' + iso(luckEv.at));

  const second = M.pickBook(events, [first.key], now);
  assert.equal(second.kind, 'how');
  assert.deepEqual(second.m, { title: 'Entrevista de trabajo' });
  assert.equal(second.key, 'cal:b2:' + iso(howEv.at));

  assert.equal(M.pickBook(events, [first.key, second.key], now), null);
  assert.equal(M.pickBook([dayEv, notEv], [], now), null);
});

test('lines: yesterday, today, tomorrow, in 2 to 7 days, earliest first, sensitive out, at most 5', () => {
  const at = (d, h = 12) => new Date(2026, 11, 25 + d, h, 0).getTime();
  const list = [
    { title: 'Examen de historia', at: at(-1, 10), timed: true, key: 'a' },
    { title: 'Entrevista de trabajo', at: at(0, 20), timed: true, key: 'b' },
    { title: 'Concierto', at: at(1), timed: false, key: 'c' },
    { title: 'Viaje a Puebla', at: at(3), timed: false, key: 'd' },
    { title: 'Cita con el doctor', at: at(1), timed: false, key: 'e' },
    { title: 'Boda', at: at(8), timed: false, key: 'f' },
  ];
  assert.deepEqual(M.lines(list, now), [
    { title: 'Examen de historia', when: 'yesterday' },
    { title: 'Entrevista de trabajo', when: 'today' },
    { title: 'Concierto', when: 'tomorrow' },
    { title: 'Viaje a Puebla', when: 'in 3 days' },
  ]);

  const many = Array.from({ length: 7 }, (_, i) => ({ title: `Examen ${i}`, at: at(i + 1), timed: false, key: `k${i}` }));
  assert.equal(M.lines(many, now).length, 5);
});
