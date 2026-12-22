// Hábitos con rachas: rachas, contar, tope, lectura de datos basura, la semana, el cambio de día (habits-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_HABITS, MAX_NAME, LANGS, MILESTONES, TEMPLATES, templateOf, dayKey, readBook, emptyBook, makeHabit,
  isScheduled, countOn, metOn, streakOf, logHabit, undoLast, weekStrip, summary,
} from '../../app/src/main/assets/android/habits-core.js';

// local noon of a day: the same calendar day in every time zone
const at = (y, m, d, hh = 12, mm = 0) => new Date(y, m - 1, d, hh, mm).getTime();
const dow = (ms) => new Date(ms).getDay();
const check = (name = 'Leer', made = at(2026, 3, 1), extra = {}) => ({ ...makeHabit({ name, kind: 'check' }, made), ...extra });

test('constantes y plantillas', () => {
  assert.equal(MAX_HABITS, 12);
  assert.equal(MAX_NAME, 40);
  assert.deepEqual(LANGS, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
  assert.deepEqual(MILESTONES, [3, 7, 14, 21, 30, 50, 75, 100, 200, 365]);
  assert.deepEqual(TEMPLATES.water, { key: 'water', kind: 'count', goal: 8 });
  assert.equal(templateOf('exercise').kind, 'check');
  assert.equal(templateOf('reading').goal, 1);
  assert.equal(templateOf('nada'), null);
});

test('el día es el día natural local, no UTC', () => {
  assert.equal(dayKey(at(2026, 1, 5, 23, 59)), '2026-01-05');
  assert.equal(dayKey(at(2026, 1, 6, 0, 1)), '2026-01-06');
  assert.equal(dayKey(at(2026, 12, 31, 12)), '2026-12-31');
});

test('rachas: hoy sin cumplir no la rompe; un día programado perdido sí', () => {
  const h = { ...check(), log: { '2026-03-02': 1, '2026-03-03': 1, '2026-03-04': 1 } };
  assert.equal(streakOf(h, at(2026, 3, 5)).current, 3, 'hoy aún puede hacerse: se cuenta desde ayer');
  const broke = { ...check(), log: { '2026-03-02': 1, '2026-03-04': 1 } };
  assert.equal(streakOf(broke, at(2026, 3, 5)).current, 1, 'el 3 no se hizo: la racha es solo el 4');
  const today = { ...check(), log: { '2026-03-02': 1, '2026-03-03': 1, '2026-03-04': 1, '2026-03-05': 1 } };
  assert.equal(streakOf(today, at(2026, 3, 5)).current, 4);
});

test('los días no programados se saltan sin romper la racha', () => {
  const mon = dow(at(2026, 3, 2));
  const wed = dow(at(2026, 3, 4));
  const thu = dow(at(2026, 3, 5));
  const h = { ...check(), days: [mon, wed], log: { '2026-03-02': 1, '2026-03-04': 1 } };
  assert.equal(isScheduled(h, at(2026, 3, 3)), false);
  assert.equal(streakOf(h, at(2026, 3, 5)).current, 2, 'jueves no toca y el martes tampoco');
  // hoy programado y sin cumplir: se cuenta desde el último programado anterior
  const h2 = { ...check(), days: [wed, thu], log: { '2026-03-04': 1 } };
  assert.equal(streakOf(h2, at(2026, 3, 5)).current, 1);
});

test('nada antes del día en que se creó cuenta, y best guarda la racha más larga', () => {
  const h = check('Leer', at(2026, 3, 4));
  assert.equal(streakOf(h, at(2026, 3, 5)).current, 0);
  let x = check('Leer', at(2026, 3, 1));
  for (const d of [2, 3, 4, 5]) x = logHabit(x, 1, at(2026, 3, d));
  assert.equal(x.best, 4);
  x = undoLast(x, at(2026, 3, 5));
  assert.equal(streakOf(x, at(2026, 3, 5)).current, 3, 'deshacer hoy baja la racha');
  assert.equal(streakOf(x, at(2026, 3, 5)).best, 4, 'pero el mejor se queda');
});

test('contar: count suma, check marca, el tope es 999 por día', () => {
  const water = makeHabit({ name: 'Agua', key: 'water', unit: 'vasos' }, at(2026, 3, 1));
  assert.equal(water.kind, 'count');
  assert.equal(water.goal, 8);
  let w = logHabit(water, 3, at(2026, 3, 2));
  assert.equal(countOn(w, '2026-03-02'), 3);
  assert.equal(metOn(w, '2026-03-02'), false);
  w = logHabit(w, 5, at(2026, 3, 2));
  assert.equal(metOn(w, '2026-03-02'), true);
  w = logHabit(w, 5000, at(2026, 3, 2));
  assert.equal(countOn(w, '2026-03-02'), 999);
  assert.equal(water.log['2026-03-02'], undefined, 'no cambia el original');

  const c = check();
  let k = logHabit(c, 1, at(2026, 3, 2));
  k = logHabit(k, 1, at(2026, 3, 2));
  assert.equal(countOn(k, '2026-03-02'), 1, 'un check no se suma dos veces');
});

test('deshacer quita lo último de hoy', () => {
  let w = makeHabit({ name: 'Agua', key: 'water', unit: 'vasos' }, at(2026, 3, 1));
  w = logHabit(w, 2, at(2026, 3, 2));
  w = undoLast(w, at(2026, 3, 2));
  assert.equal(countOn(w, '2026-03-02'), 1);
  w = undoLast(w, at(2026, 3, 2));
  assert.deepEqual(w.log, {});
  const c = logHabit(check(), 1, at(2026, 3, 2));
  assert.deepEqual(undoLast(c, at(2026, 3, 2)).log, {});
});

test('readBook tolera la basura y limpia lo que sirve', () => {
  assert.deepEqual(readBook('{no es json'), emptyBook());
  assert.deepEqual(readBook(null), emptyBook());
  assert.deepEqual(readBook({ habits: 'x' }), emptyBook());
  const many = Array.from({ length: 15 }, (_, i) => ({ id: `h${i}`, name: `H${i}`, kind: 'check', goal: 1, log: {}, made: 0, best: 0 }));
  assert.equal(readBook(JSON.stringify({ v: 1, habits: many })).habits.length, MAX_HABITS);
  const messy = readBook(JSON.stringify({
    v: 1,
    habits: [
      null,
      { id: '', name: 'sin id' },
      { id: 'a', name: '   ' },
      { id: 'b', name: 'x'.repeat(60), key: 'bogus', kind: 'raro', goal: 500, unit: 'u'.repeat(30), days: [6, 0, 6, 9, -1], made: 'nope', best: -4, log: { '2026-03-02': 2, 'mal': 3, '2026-03-03': -1, '2026-03-04': 'x' } },
      { id: 'c', name: 'Agua', key: 'water', kind: 'count', goal: 0, unit: 'vasos' },
      { id: 'b', name: 'duplicado' },
    ],
  }));
  assert.equal(messy.habits.length, 2);
  const [b, c] = messy.habits;
  assert.equal(b.name.length, MAX_NAME);
  assert.equal(b.key, '');
  assert.equal(b.kind, 'check');
  assert.equal(b.goal, 1);
  assert.equal(b.unit, '');
  assert.deepEqual(b.days, [0, 6]);
  assert.equal(b.best, 0);
  assert.equal(b.made, 0);
  assert.deepEqual(b.log, { '2026-03-02': 2 });
  assert.equal(c.goal, 1, 'goal por debajo de 1 se sube a 1');
  assert.equal(readBook(JSON.stringify({ habits: [{ id: 'z', name: 'q', kind: 'count', goal: 500 }] })).habits[0].goal, 99);
});

test('ids únicos aunque se creen a la vez', () => {
  const now = at(2026, 3, 1);
  const ids = new Set(Array.from({ length: 200 }, () => makeHabit({ name: 'x' }, now).id));
  assert.equal(ids.size, 200);
  assert.match([...ids][0], /^h[0-9a-z]+$/);
});

test('la semana: siete días hasta hoy, con lo cumplido y lo programado', () => {
  const now = at(2026, 3, 5);
  const h = { ...check(), made: at(2026, 2, 1), days: [dow(at(2026, 3, 2))], log: { '2026-03-02': 1 } };
  const strip = weekStrip(h, now);
  assert.equal(strip.length, 7);
  assert.equal(strip[6].key, '2026-03-05');
  assert.equal(strip[0].key, '2026-02-27');
  const hit = strip.find((d) => d.key === '2026-03-02');
  assert.equal(hit.met, true);
  assert.equal(hit.scheduled, true);
  assert.equal(strip.find((d) => d.key === '2026-03-03').scheduled, false);
});

test('el resumen: los de hoy primero, con racha y registro de hoy', () => {
  const now = at(2026, 3, 5);
  const today = dow(now);
  const other = (today + 1) % 7;
  const book = {
    v: 1,
    habits: [
      { ...check('Otro', at(2026, 3, 1)), days: [other] },
      { ...check('Hoy', at(2026, 3, 1)), log: { '2026-03-05': 1, '2026-03-04': 1 } },
    ],
  };
  const rows = summary(book, now);
  assert.equal(rows[0].name, 'Hoy');
  assert.equal(rows[0].scheduled, true);
  assert.equal(rows[0].met, true);
  assert.equal(rows[0].streak, 2);
  assert.equal(rows[1].scheduled, false);
  assert.equal(rows[0].strip.length, 7);
});

test('programar: null es todos los días; siete días también; una lista vacía no cuenta', () => {
  const now = at(2026, 3, 5);
  assert.equal(isScheduled(makeHabit({ name: 'a', days: null }, now), now), true);
  assert.equal(makeHabit({ name: 'a', days: [0, 1, 2, 3, 4, 5, 6] }, now).days, null);
  assert.equal(makeHabit({ name: 'a', days: [] }, now).days, null);
  assert.equal(makeHabit({ name: 'a', days: [3, 1, 3] }, now).days.join(','), '1,3');
});

test('cambio de día: lo registrado a las 23:59 y a las 00:01 son dos días', () => {
  let h = makeHabit({ name: 'Agua', key: 'water', unit: 'vasos' }, at(2026, 3, 1));
  h = logHabit(h, 4, at(2026, 3, 4, 23, 59));
  h = logHabit(h, 2, at(2026, 3, 5, 0, 1));
  assert.equal(countOn(h, '2026-03-04'), 4);
  assert.equal(countOn(h, '2026-03-05'), 2);
  assert.equal(streakOf(h, at(2026, 3, 5, 0, 2)).current, 0, 'el 4 tiene 4 de 8: no cumple');
});

test('hitos de racha sobre la semana de ejemplo', () => {
  let h = check('Leer', at(2026, 2, 20));
  for (let d = 1; d <= 3; d++) h = logHabit(h, 1, at(2026, 3, d));
  assert.equal(streakOf(h, at(2026, 3, 3)).current, 3);
  assert.ok(MILESTONES.includes(3));
});
