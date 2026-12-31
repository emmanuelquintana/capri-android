// Medicinas (1.18): the rules, pure (meds-core.js): the day keys, the windows around each time, the stock, the days left, the
// double-dose guard, the adherence, the corrupt storage and the limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MEDS, MAX_NAME, MAX_TIMES, KEEP_DAYS, LANGS, BEFORE_MS, AFTER_MS, AGAIN_MS, dayKey, shiftKey, slotMs, parseSlot, slotOf,
  emptyBook, readBook, makeMed, cleanMed, slotsOn, statusOf, takeTarget, logDose, undoLast, clearSlot, daysLeft, runOutKey,
  needsRefill, adherence, dueSlots, nextDue, timesEvery, summary,
} from '../../app/src/main/assets/android/meds-core.js';

// local clock times, so every time zone reads the same day
const at = (y, m, d, hh = 12, mm = 0) => new Date(y, m - 1, d, hh, mm).getTime();
const DAY = '2026-03-10'; // a Tuesday
const med = (over = {}) => makeMed({ name: 'Losartán', dose: '1 pastilla', times: [{ h: 8, m: 0 }], ...over }, at(2026, 3, 1, 9));

test('constantes: 12 medicinas, nombres de 40, 6 horas, 90 días, 9 idiomas', () => {
  assert.equal(MAX_MEDS, 12);
  assert.equal(MAX_NAME, 40);
  assert.equal(MAX_TIMES, 6);
  assert.equal(KEEP_DAYS, 90);
  assert.deepEqual(LANGS, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
  assert.equal(BEFORE_MS, 30 * 60000);
  assert.equal(AFTER_MS, 3 * 3600000);
  assert.equal(AGAIN_MS, 2 * 3600000);
});

test('el día es el día natural local (sin UTC, sin pasar la medianoche)', () => {
  assert.equal(dayKey(at(2026, 1, 5, 23, 59)), '2026-01-05');
  assert.equal(dayKey(at(2026, 1, 6, 0, 1)), '2026-01-06');
  assert.equal(dayKey(at(2026, 12, 31, 12)), '2026-12-31');
  assert.equal(shiftKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftKey('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftKey('2026-03-08', 1), '2026-03-09', 'el cambio de horario no mueve el día');
});

test('horas: «HH:MM» y {h,m} van y vienen; una hora mala no es hora', () => {
  assert.deepEqual(parseSlot('08:05'), { h: 8, m: 5 });
  assert.equal(parseSlot('24:00'), null);
  assert.equal(parseSlot('8:60'), null);
  assert.equal(parseSlot('ocho'), null);
  assert.equal(slotOf({ h: 7, m: 0 }), '07:00');
  assert.equal(slotMs('2026-03-10', '08:00'), at(2026, 3, 10, 8, 0));
});

test('cada N horas desde una hora (máximo 6, ordenadas)', () => {
  assert.deepEqual(timesEvery(8, { h: 7, m: 0 }).map(slotOf), ['07:00', '15:00', '23:00'], '«cada 8 horas desde las 7» son tres');
  assert.deepEqual(timesEvery(8, 7).map(slotOf), ['07:00', '15:00', '23:00'], 'una hora suelta también');
  assert.deepEqual(timesEvery(8).map(slotOf), ['00:00', '08:00', '16:00'], 'sin hora de inicio, a las 8');
  assert.deepEqual(timesEvery(6, '08:00').map(slotOf), ['02:00', '08:00', '14:00', '20:00'], 'pasa de medianoche');
  assert.equal(timesEvery(2, '00:00').length, MAX_TIMES, 'nunca más de 6');
  assert.deepEqual(timesEvery(0), [], 'cada 0 horas no es nada');
  assert.deepEqual(timesEvery(24), [], 'ni cada 24');
});

test('leer lo guardado nunca falla: vacío, roto o de otra forma se lee vacío', () => {
  assert.deepEqual(readBook(null), emptyBook());
  assert.deepEqual(readBook('{roto'), emptyBook());
  assert.deepEqual(readBook('{"meds":"no"}'), emptyBook());
  assert.deepEqual(readBook(42), emptyBook());
  assert.deepEqual(readBook(JSON.stringify({ v: 1, meds: [] })), { v: 1, meds: [] });
});

test('leer: las medicinas malas se quitan, los ids repetidos también, y solo se guardan 12', () => {
  const good = { id: 'a1', name: 'Ibuprofeno', times: [{ h: 9, m: 0 }] };
  const raw = { v: 1, meds: [good, { id: 'a1', name: 'Repetida', times: [{ h: 9, m: 0 }] }, { id: 'b2', name: '', times: [{ h: 9, m: 0 }] },
    { id: 'c3', name: 'Sin hora', times: [] }, null, 'x', { id: 'd4', name: 'Otra', times: [{ h: 10, m: 0 }] }] };
  const b = readBook(raw);
  assert.deepEqual(b.meds.map((m) => m.id), ['a1', 'd4']);
  const many = { v: 1, meds: Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, times: [{ h: 8, m: 0 }] })) };
  assert.equal(readBook(many).meds.length, MAX_MEDS);
});

test('limpiar una medicina: nombre de 40, horas únicas y ordenadas (máximo 6), stock nunca negativo', () => {
  const m = cleanMed({ id: 'x', name: 'N'.repeat(60), times: [{ h: 20, m: 0 }, '08:00', { h: 8, m: 0 }, { h: 99, m: 0 }, { h: 7, m: 30 }, { h: 9, m: 0 }, { h: 10, m: 0 }, { h: 11, m: 0 }, { h: 12, m: 0 }], stock: -5, days: [1, 1, 9, 3] });
  assert.equal(m.name.length, 40);
  assert.deepEqual(m.times.map(slotOf), ['07:30', '08:00', '09:00', '10:00', '11:00', '12:00'], 'ordenadas, sin repetir, hasta 6');
  assert.equal(m.stock, 0, 'un stock negativo queda en 0');
  assert.deepEqual(m.days, [1, 3], 'días repetidos o inválidos se quitan');
  assert.equal(m.warnDays, 7, 'avisar 7 días antes por defecto');
  assert.equal(m.per, 1);
  assert.equal(cleanMed({ id: 'x', name: 'Solo nombre', times: [] }), null, 'sin hora no se guarda');
  assert.equal(cleanMed({ id: 'x', name: '   ', times: [{ h: 8, m: 0 }] }), null, 'sin nombre no se guarda');
  assert.equal(cleanMed({ id: 'x', name: 'Ok', times: [{ h: 8, m: 0 }], stock: '' }).stock, null, 'stock vacío = no lo llevo');
  assert.equal(cleanMed({ id: 'x', name: 'Ok', times: [{ h: 8, m: 0 }], days: [0, 1, 2, 3, 4, 5, 6] }).days, null, 'los siete días son todos los días');
});

test('crear una medicina: solo con nombre y hora; la dosis se guarda como se escribió', () => {
  assert.equal(makeMed({ name: '', times: [{ h: 8, m: 0 }] }), null);
  assert.equal(makeMed({ name: 'X', times: [] }), null);
  const m = med({ dose: '  1   pastilla  ' });
  assert.equal(m.dose, '1 pastilla', 'se limpian los espacios, nada más');
  assert.equal(m.per, 1);
  assert.deepEqual(m.log, {});
  assert.deepEqual(m.rem, {});
});

test('los días de la semana: null = todos; si no, solo esos días (0 = domingo)', () => {
  const lunes = med({ days: [1] }); // 2026-03-02 es lunes
  assert.deepEqual(slotsOn(lunes, '2026-03-02'), ['08:00']);
  assert.deepEqual(slotsOn(lunes, '2026-03-03'), [], 'martes no toca');
  assert.deepEqual(slotsOn(med(), '2026-03-03'), ['08:00'], 'todos los días');
});

test('ventanas de cada hora: antes (30 min) = pendiente, de -30 a +3 h = ahora, luego = perdida', () => {
  const m = med();
  const st = (h, mm) => statusOf(m, at(2026, 3, 10, h, mm))[0].status;
  assert.equal(st(7, 29), 'later', 'a las 7:29 todavía no abre');
  assert.equal(st(7, 30), 'due', 'a las 7:30 abre la ventana');
  assert.equal(st(8, 0), 'due');
  assert.equal(st(10, 59), 'due', 'hasta 3 h después');
  assert.equal(st(11, 0), 'missed', 'a las 11 ya se pasó');
});

test('medianoche: una dosis de las 23:50 sigue abierta a las 00:20 (y se cuenta como ayer)', () => {
  const late = med({ times: [{ h: 23, m: 50 }] });
  const at0020 = at(2026, 3, 11, 0, 20);
  assert.equal(statusOf(late, at0020)[0].status, 'later', 'la de hoy a las 23:50 todavía no abre');
  const due = dueSlots({ v: 1, meds: [late] }, at0020);
  assert.equal(due.length, 1);
  assert.equal(due[0].day, '2026-03-10');
  assert.equal(due[0].slot, '23:50');
  const t = takeTarget(late, at0020);
  assert.equal(t.day, '2026-03-10', 'un «tomé» a las 00:20 es la de las 23:50 de ayer');
  assert.equal(t.again, false);
  assert.equal(dueSlots({ v: 1, meds: [late] }, at(2026, 3, 11, 3, 0)).length, 0, 'a las 3:00 ya se pasó');
});

test('dosis tomada: cuenta el stock (por «per»), nunca baja de 0, y la omitida no gasta nada', () => {
  let m = med({ stock: 3, per: 2 });
  const now = at(2026, 3, 10, 8, 5);
  m = logDose(m, '08:00', 'taken', now, DAY);
  assert.equal(m.stock, 1, 'de 3 a 1 con 2 por dosis');
  m = logDose({ ...m, log: {} }, '08:00', 'taken', now, DAY);
  assert.equal(m.stock, 0, 'de 1 a 0 (no a -1)');
  m = logDose(m, '08:00', 'taken', now, DAY);
  assert.equal(m.stock, 0, 'con 0 se puede anotar la toma y el stock sigue en 0');
  const skipped = logDose(med({ stock: 5 }), '08:00', 'skipped', now, DAY);
  assert.equal(skipped.stock, 5, 'una omitida no gasta pastillas');
  assert.equal(statusOf(skipped, now)[0].status, 'skipped');
});

test('una hora que no es de la medicina no se anota; no cambia la medicina original', () => {
  const m = med({ stock: 4 });
  const now = at(2026, 3, 10, 8, 5);
  const same = logDose(m, '13:00', 'taken', now, DAY);
  assert.equal(same, m, 'hora inexistente: se devuelve igual');
  const taken = logDose(m, '08:00', 'taken', now, DAY);
  assert.equal(m.stock, 4, 'el original no cambia');
  assert.equal(taken.stock, 3);
  assert.equal(logDose(m, '08:00', 'otra cosa', now, DAY), m);
});

test('deshacer: devuelve la pastilla; borrar una hora quita sus tomas', () => {
  const now = at(2026, 3, 10, 8, 5);
  let m = logDose(med({ stock: 10 }), '08:00', 'taken', now, DAY);
  m = undoLast(m);
  assert.equal(m.stock, 10, 'la pastilla vuelve a la caja');
  assert.deepEqual(m.log, {});
  assert.equal(undoLast(m), m, 'nada que deshacer: igual');
  let n = logDose(med({ stock: 10 }), '08:00', 'taken', now, DAY);
  n = logDose(n, '08:00', 'skipped', now, DAY);
  n = clearSlot(n, '08:00', now, DAY);
  assert.equal(n.stock, 10);
  assert.equal(statusOf(n, now)[0].status, 'due', 'la hora vuelve a estar abierta');
});

test('cuánto dura la caja: stock / (per × tomas al día, en promedio de la semana)', () => {
  assert.equal(daysLeft(med({ stock: 30, times: [{ h: 8, m: 0 }, { h: 20, m: 0 }] })), 15, 'dos tomas al día');
  assert.equal(daysLeft(med({ stock: 30, per: 2, times: [{ h: 8, m: 0 }, { h: 20, m: 0 }] })), 7, '30 / 4 = 7.5 → 7');
  assert.equal(daysLeft(med({ stock: 30, days: [1, 2, 3, 4, 5] })), 42, 'lunes a viernes: 5/7 de toma al día → 42');
  assert.equal(daysLeft(med({ stock: null })), null, 'sin contar, no hay días');
  assert.equal(daysLeft(med({ stock: 0 })), 0);
  assert.equal(runOutKey(med({ stock: 5 }), at(2026, 3, 10, 9)), '2026-03-15', 'el día en que se acaba');
  assert.equal(runOutKey(med({ stock: null }), at(2026, 3, 10, 9)), null);
});

test('hora de comprar: cuando faltan menos días que el aviso (o no queda ninguna)', () => {
  assert.equal(needsRefill(med({ stock: 7 })), true, '7 días con aviso de 7 = hora de comprar');
  assert.equal(needsRefill(med({ stock: 8 })), false, '8 días: todavía no');
  assert.equal(needsRefill(med({ stock: 0 })), true, 'vacía: también');
  assert.equal(needsRefill(med({ stock: null })), false, 'sin cuenta, nunca avisa');
  assert.equal(needsRefill(med({ stock: 4, warnDays: 3 })), false);
});

test('la doble dosis: una toma dentro de 2 h, o todas las horas ya anotadas, pregunta antes («¿la anoto otra vez?»)', () => {
  const m = med({ times: [{ h: 8, m: 0 }, { h: 20, m: 0 }] });
  const t9 = at(2026, 3, 10, 9, 0);
  const once = logDose(m, '08:00', 'taken', at(2026, 3, 10, 8, 10), DAY);
  const again = takeTarget(once, t9);
  assert.equal(again.again, true, 'se tomó hace 50 min: pregunta');
  assert.equal(again.slot, '08:00');
  const later = takeTarget(once, at(2026, 3, 10, 11, 0));
  assert.equal(later.slot, '20:00', 'pasadas 2 h, la de las 20 es la que se toma (no la de las 8)');
  assert.equal(later.again, false);
  const allDone = logDose(logDose(m, '08:00', 'taken', at(2026, 3, 10, 8, 0), DAY), '20:00', 'skipped', at(2026, 3, 10, 20, 5), DAY);
  const tt = takeTarget(allDone, at(2026, 3, 10, 21, 0));
  assert.equal(tt.again, true, 'todas las horas de hoy ya están anotadas: pregunta');
});

test('una toma sin nada que hacer: sin horas, no hay objetivo (null)', () => {
  assert.equal(takeTarget(med({ days: [1] }), at(2026, 3, 10, 9)), null, 'martes: nada que tomar (ni ayer)');
});

test('la toma que se busca: la que está abierta primero (la más cercana), luego las perdidas', () => {
  const m = med({ times: [{ h: 8, m: 0 }, { h: 14, m: 0 }, { h: 20, m: 0 }] });
  const t = takeTarget(m, at(2026, 3, 10, 14, 10));
  assert.equal(t.slot, '14:00');
  assert.equal(t.status, 'due');
  assert.equal(t.again, false);
});

test('la adherencia: de los últimos días, cuántas tomas se hicieron de las que tocaban', () => {
  const m = med({ times: [{ h: 8, m: 0 }] });
  const now = at(2026, 3, 10, 12, 0);
  const log = {};
  for (let i = 0; i < 7; i++) {
    const key = shiftKey(DAY, -i);
    if (i !== 2 && i !== 5) log[key] = [{ slot: '08:00', at: at(2026, 3, 10, 8, 0) - i * 86400000, st: 'taken' }];
  }
  const a = adherence({ ...m, log }, 7, now);
  assert.deepEqual(a, { taken: 5, expected: 7 }, '5 de 7');
  assert.deepEqual(adherence(m, 7, at(2026, 3, 10, 7, 0)), { taken: 0, expected: 6 }, 'hoy a las 7 aún no toca: 6 de los días pasados');
});

test('el siguiente pendiente de hoy (o null cuando ya no hay)', () => {
  const m = med({ times: [{ h: 8, m: 0 }, { h: 20, m: 0 }] });
  const book = { v: 1, meds: [m] };
  assert.equal(nextDue(book, at(2026, 3, 10, 7, 0)).slot, '08:00');
  assert.equal(nextDue(book, at(2026, 3, 10, 9, 0)).slot, '08:00', 'la de las 8 sigue abierta hasta las 11');
  assert.equal(nextDue(book, at(2026, 3, 10, 12, 0)).slot, '20:00');
  const done = logDose(logDose(m, '08:00', 'taken', at(2026, 3, 10, 8, 0), DAY), '20:00', 'taken', at(2026, 3, 10, 20, 0), DAY);
  assert.equal(nextDue({ v: 1, meds: [done] }, at(2026, 3, 10, 21, 0)), null);
});

test('el resumen de la lista: una fila por medicina, con su estado de hoy', () => {
  const rows = summary({ v: 1, meds: [med({ stock: 14 })] }, at(2026, 3, 10, 9));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Losartán');
  assert.equal(rows[0].daysLeft, 14);
  assert.equal(rows[0].needsRefill, false);
  assert.equal(rows[0].today[0].status, 'due');
});

test('el log guarda solo 90 días: lo más viejo se quita al leerlo', () => {
  const now = Date.now();
  const old = dayKey(now - 120 * 86400000);
  const recent = dayKey(now - 2 * 86400000);
  const raw = { v: 1, meds: [{ id: 'r1', name: 'Log', times: [{ h: 8, m: 0 }], log: {
    [old]: [{ slot: '08:00', at: now - 120 * 86400000, st: 'taken' }],
    [recent]: [{ slot: '08:00', at: now - 2 * 86400000, st: 'taken' }],
    'basura': [{ slot: '08:00', at: 1, st: 'taken' }],
  } }] };
  const m = readBook(raw).meds[0];
  assert.deepEqual(Object.keys(m.log), [recent], 'se queda lo reciente; lo viejo y lo que no es fecha se van');
});

test('datos raros dentro de una medicina no rompen nada', () => {
  const m = readBook({ v: 1, meds: [{ id: 'z', name: 'Z', times: [{ h: 8, m: 0 }], log: { '2026-03-10': [null, 5, { slot: 'x', at: 1, st: 'taken' }, { slot: '08:00', at: 'nope', st: 'taken' }, { slot: '08:00', at: 5, st: 'quizas' }] }, rem: { '08:00': 'r1', 'mal': 'x' }, stock: 'mucho' }] }).meds[0];
  assert.deepEqual(m.log, {}, 'ninguna entrada buena');
  assert.deepEqual(m.rem, { '08:00': 'r1' });
  assert.equal(m.stock, null, 'un stock que no es número no se cuenta');
});
