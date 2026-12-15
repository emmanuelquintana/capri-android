// Tu semana con Capri: sumas de los últimos 7 días y rachas (assets/android/weekly-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWeek, dayKey, addDays, dayStreak, cleanStreak } from '../../app/src/main/assets/android/weekly-core.js';

// a local moment, so the tests read the same in any time zone
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const H = 3600 * 1000;
const NOW = at(2026, 12, 13, 20); // a Sunday evening, when the note goes out

test('semana: los días se cuentan en el calendario local', () => {
  assert.equal(dayKey(at(2026, 12, 13, 23, 59)), '2026-12-13');
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('semana: sin datos todo a cero y sin medias inventadas', () => {
  const s = summarizeWeek({ now: NOW });
  assert.equal(s.days.length, 7);
  assert.equal(s.days[6].key, '2026-12-13');
  assert.equal(s.sleep.avgH, null);
  assert.equal(s.sleep.bestNight, null);
  assert.equal(s.zen.unlocks, 0);
  assert.equal(s.focus.minutes, 0);
  assert.equal(s.activeDays, 0);
  assert.equal(s.tone, 'low');
  assert.deepEqual(s.streaks, { activity: 0, sleep: 0, zen: 0 });
});

test('sueño: media, mejor y peor noche; el tiempo despierta no cuenta y las noches viejas no entran', () => {
  const nights = [
    { start: at(2026, 12, 7, 23), end: at(2026, 12, 8, 7), awakeMs: 0 },        // 8 h, se despertó el 08
    { start: at(2026, 12, 8, 23), end: at(2026, 12, 9, 6), awakeMs: H },        // 7 h menos 1 h despierta = 6 h, el 09
    { start: at(2026, 12, 1, 23), end: at(2026, 12, 2, 7), awakeMs: 0 },        // fuera de la semana
  ];
  const s = summarizeWeek({ now: NOW, nights });
  assert.equal(s.sleep.count, 2);
  assert.ok(Math.abs(s.sleep.avgH - 7) < 1e-9);
  assert.equal(s.sleep.bestNight.key, '2026-12-08');
  assert.equal(s.sleep.worstNight.key, '2026-12-09');
  assert.ok(Math.abs(s.days.find((d) => d.key === '2026-12-09').sleepH - 6) < 1e-9);
});

test('actividades, foco por tipo, zen y racha de días', () => {
  const acts = [
    { k: 'study', min: 25, at: at(2026, 12, 13, 18) },
    { k: 'study', min: 25, at: at(2026, 12, 13, 10) },
    { k: 'gym', min: 60, at: at(2026, 12, 12, 19) },
    { k: 'work', min: 50, at: at(2026, 12, 11, 9) },
    { k: 'focus', min: 25, at: at(2026, 12, 9, 9) },
    { k: 'study', min: 25, at: at(2026, 12, 5, 9) },                              // fuera de la semana: racha no, suma no
  ];
  const zenDays = { '2026-12-13': { u: 5, o: 1 }, '2026-12-12': { u: 3, o: 0 }, '2026-12-01': { u: 100, o: 0 } };
  const zenSessions = [
    { end: at(2026, 12, 10, 10), clean: true },
    { end: at(2026, 12, 11, 10), clean: false },
    { end: at(2026, 12, 12, 10), clean: true },
    { end: at(2026, 12, 13, 10), clean: true },
  ];
  const nights = [
    { start: at(2026, 12, 11, 23), end: at(2026, 12, 12, 6), awakeMs: 0 },       // 7 h
    { start: at(2026, 12, 12, 23), end: at(2026, 12, 13, 6, 30), awakeMs: 0 },   // 7,5 h
  ];
  const s = summarizeWeek({ now: NOW, nights, zenDays, zenSessions, acts, best: { activity: 5, sleep: 1, zen: 0 } });
  assert.equal(s.focus.done, 5);
  assert.equal(s.focus.minutes, 185);
  assert.deepEqual(s.focus.byKind, { study: 50, gym: 60, work: 50, focus: 25 });
  assert.equal(s.zen.unlocks, 8);
  assert.ok(Math.abs(s.zen.unlocksAvg - 8 / 7) < 1e-9);
  assert.equal(s.zen.opens, 1);
  assert.equal(s.zen.sessions, 4);
  assert.equal(s.zen.clean, 3);
  assert.equal(s.zen.streak, 2);
  assert.equal(s.streaks.activity, 3);   // 13, 12, 11 (el 10 no tiene nada)
  assert.equal(s.streaks.sleep, 2);      // 12 y 13
  assert.equal(s.activeDays, 4);         // 09, 11, 12, 13
  assert.equal(s.tone, 'normal');
  assert.deepEqual(s.best, { activity: 5, sleep: 2, zen: 2 }); // la mejor guardada no baja
  assert.equal(s.days[0].key, '2026-12-07');
  assert.equal(s.days[6].done, 2);
  assert.equal(s.days[6].focusMin, 50);
});

test('racha: cuenta desde hoy, o desde ayer si hoy aún no tiene nada', () => {
  const set = new Set(['2026-12-12', '2026-12-11']);
  assert.equal(dayStreak(set, '2026-12-13'), 2);
  assert.equal(dayStreak(new Set(['2026-12-13', '2026-12-12']), '2026-12-13'), 2);
  assert.equal(dayStreak(new Set(['2026-12-10']), '2026-12-13'), 0);
});

test('racha zen: las sesiones limpias seguidas desde la última', () => {
  assert.equal(cleanStreak([]), 0);
  assert.equal(cleanStreak([{ end: 2, clean: true }, { end: 1, clean: true }]), 2);
  assert.equal(cleanStreak([{ end: 1, clean: true }, { end: 2, clean: false }]), 0);
});

test('tono: una semana con muchos días activos y buen sueño es buena; con pocos, floja', () => {
  const acts = [13, 12, 11, 10, 9].map((d) => ({ k: 'study', min: 25, at: at(2026, 12, d, 10) }));
  const nights = [13, 12, 11, 10, 9].map((d) => ({ start: at(2026, 12, d - 1, 23), end: at(2026, 12, d, 7), awakeMs: 0 }));
  assert.equal(summarizeWeek({ now: NOW, acts, nights }).tone, 'good');
  assert.equal(summarizeWeek({ now: NOW, acts: acts.slice(0, 1) }).tone, 'low');
});
