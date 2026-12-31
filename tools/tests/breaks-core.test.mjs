// Pausas activas (1.18): the window, the rotation, the water gap, the lines, the log and the book (breaks-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KINDS, DEFAULT_KINDS, LANGS, MIN_EVERY, MAX_EVERY, LOG_DAYS, WATER_GAP_MS, emptyBook, readBook, clampEvery, windowOf,
  inWindow, nextDue, nextWindowOpen, pickKind, lineFor, record, today, week, skipToday, isOffToday, setEvery, setWindow, anyKind,
} from '../../app/src/main/assets/android/breaks-core.js';

// local clock times: the same calendar day in every time zone
const at = (d, hh, mm = 0) => new Date(2026, 3, d, hh, mm).getTime(); // April 2026
const MIN = 60 * 1000;
const on = (extra = {}) => ({ ...emptyBook(), on: true, ...extra });
const hhmm = (ms) => { const x = new Date(ms); return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };

test('el libro por defecto: apagado, cada 50 min, de 09:00 a 21:00, sin pausas de caminar', () => {
  const b = emptyBook();
  assert.equal(b.v, 1);
  assert.equal(b.on, false);
  assert.equal(b.everyMin, 50);
  assert.equal(b.from, '09:00');
  assert.equal(b.to, '21:00');
  assert.deepEqual(b.kinds, DEFAULT_KINDS);
  assert.equal(b.kinds.walk, false);
  assert.equal(b.next, 0);
  assert.deepEqual(b.log, {});
  assert.equal(b.offToday, '');
});

test('datos corruptos se leen como el libro por defecto, nunca lanzan error', () => {
  for (const raw of ['{{{', 'null', '[]', '42', 'true', '"hola"', null, undefined, '']) {
    assert.deepEqual(readBook(raw), emptyBook(), `raw=${raw}`);
  }
  assert.deepEqual(readBook(undefined), emptyBook());
});

test('lo guardado a medias se limpia campo a campo', () => {
  const b = readBook(JSON.stringify({
    on: 'si', everyMin: 999, from: '7:00', to: '21:00', kinds: { stretch: 'no', eyes: false, water: true, nope: true },
    next: -5, offToday: 'ayer', log: { '2026-04-01': { done: 3, later: -1, skipped: 'x', kinds: { water: 2, nope: 9 } }, 'mal': { done: 1 }, '2026-04-02': 'texto' },
  }));
  assert.equal(b.on, false, 'on solo es true si es true');
  assert.equal(b.everyMin, MAX_EVERY, 'el intervalo se queda en el tope');
  assert.equal(b.from, '09:00', 'una hora mal escrita vuelve a la de por defecto');
  assert.equal(b.to, '21:00');
  assert.equal(b.kinds.stretch, true, 'un valor que no es booleano no cambia el valor por defecto');
  assert.equal(b.kinds.eyes, false);
  assert.equal(b.kinds.nope, undefined);
  assert.equal(b.next, 0);
  assert.equal(b.offToday, '');
  assert.deepEqual(Object.keys(b.log), ['2026-04-01'], 'claves de fecha mal formadas fuera');
  assert.equal(b.log['2026-04-01'].done, 3);
  assert.equal(b.log['2026-04-01'].later, 0);
  assert.equal(b.log['2026-04-01'].skipped, 0);
  assert.equal(b.log['2026-04-01'].kinds.nope, undefined);
});

test('el intervalo: de 15 a 180 en pasos de 5', () => {
  assert.equal(MIN_EVERY, 15);
  assert.equal(MAX_EVERY, 180);
  assert.equal(clampEvery(10), 15, 'por debajo del mínimo');
  assert.equal(clampEvery(5), 15);
  assert.equal(clampEvery(300), 180, 'por encima del máximo');
  assert.equal(clampEvery(47), 45, 'redondea a pasos de 5');
  assert.equal(clampEvery(48), 50);
  assert.equal(clampEvery(15), 15);
  assert.equal(clampEvery(180), 180);
  assert.equal(clampEvery(null), 50, 'nulo: por defecto');
  assert.equal(clampEvery(''), 50);
  assert.equal(clampEvery('abc'), 50);
  assert.equal(clampEvery(NaN), 50);
  assert.equal(clampEvery('45'), 45, 'un número escrito como texto también vale');
});

test('la ventana: desde incluido, hasta excluido', () => {
  assert.deepEqual(windowOf(on()), { a: 540, b: 1260 });
  assert.equal(inWindow(on(), at(14, 8, 59)), false, '08:59 fuera');
  assert.equal(inWindow(on(), at(14, 9, 0)), true, '09:00 dentro');
  assert.equal(inWindow(on(), at(14, 20, 59)), true, '20:59 dentro');
  assert.equal(inWindow(on(), at(14, 21, 0)), false, '21:00 fuera');
});

test('una ventana rota (hasta antes o igual que desde) es ninguna ventana: no hay pausas, sin errores', () => {
  const broken = on({ from: '21:00', to: '09:00' });
  assert.equal(windowOf(broken), null);
  assert.equal(inWindow(broken, at(14, 12)), false);
  assert.equal(nextDue(broken, at(14, 12)), 0);
  assert.equal(windowOf(on({ from: '10:00', to: '10:00' })), null, 'igual: también rota');
  assert.equal(nextWindowOpen(broken, at(14, 12)), 0);
  assert.equal(windowOf(on({ from: 'x', to: '21:00' })), null, 'una hora que no existe');
});

test('nextDue: un intervalo después, dentro de la ventana', () => {
  assert.equal(nextDue(on({ everyMin: 50 }), at(14, 10, 0)), at(14, 10, 50));
  assert.equal(nextDue(on({ everyMin: 15 }), at(14, 10, 0)), at(14, 10, 15));
});

test('nextDue: si cae fuera de la ventana, pasa a la apertura del día siguiente (sin cruce de medianoche)', () => {
  assert.equal(nextDue(on({ everyMin: 50 }), at(14, 20, 30)), at(15, 9, 0), '21:20 cae fuera: mañana a las 09:00');
  assert.equal(nextDue(on({ everyMin: 50 }), at(14, 21, 0)), at(15, 9, 0), 'justo a las 21:00: mañana');
});

test('nextDue: antes de la apertura, la primera pausa es a la apertura', () => {
  assert.equal(nextDue(on({ everyMin: 50 }), at(14, 8, 0)), at(14, 9, 0), '08:50 cae antes: 09:00 de hoy');
});

test('nextDue: apagado, sin tipos o sin ventana no programa nada', () => {
  assert.equal(nextDue(emptyBook(), at(14, 10)), 0, 'apagado');
  assert.equal(nextDue(on({ kinds: { stretch: false, eyes: false, water: false, posture: false, walk: false } }), at(14, 10)), 0, 'sin tipos');
});

test('anyKind y las modificaciones que mantienen el libro válido', () => {
  assert.equal(anyKind(emptyBook()), true);
  assert.equal(anyKind(on({ kinds: { stretch: false, eyes: false, water: false, posture: false, walk: false } })), false);
  assert.equal(setEvery(emptyBook(), 7).everyMin, 15);
  assert.equal(setEvery(emptyBook(), 500).everyMin, 180);
  assert.equal(setWindow(emptyBook(), '08:30', '20:00').from, '08:30');
  assert.equal(setWindow(emptyBook(), 'mal', '20:00').from, '09:00', 'una hora mala no se guarda');
});

test('nextWindowOpen: ahora si está abierta, la apertura si no', () => {
  assert.equal(nextWindowOpen(on(), at(14, 12)), at(14, 12));
  assert.equal(nextWindowOpen(on(), at(14, 7)), at(14, 9));
  assert.equal(nextWindowOpen(on(), at(14, 22)), at(15, 9));
});

test('pickKind: sin tipos no hay nada; con uno solo, ese', () => {
  const none = on({ kinds: { stretch: false, eyes: false, water: false, posture: false, walk: false } });
  assert.equal(pickKind(none, [], at(14, 10)), null);
  const one = on({ kinds: { stretch: false, eyes: true, water: false, posture: false, walk: false } });
  assert.equal(pickKind(one, [], at(14, 10)), 'eyes');
  assert.equal(pickKind(one, [{ kind: 'eyes', at: at(14, 9) }], at(14, 10)), 'eyes', 'un solo tipo se repite: no hay otro');
});

test('pickKind: rota los tipos activos y nunca repite el mismo dos veces seguidas', () => {
  const all = on({ kinds: { stretch: true, eyes: true, water: true, posture: true, walk: true } });
  let hist = [];
  let t = at(14, 9);
  const seq = [];
  for (let i = 0; i < 120; i++) {
    const k = pickKind(all, hist, t);
    assert.ok(k, `hay tipo en el paso ${i}`);
    seq.push(k);
    hist = [...hist, { kind: k, at: t }];
    t += 50 * MIN;
  }
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1], `paso ${i}`);
  assert.deepEqual([...new Set(seq)].sort(), [...KINDS].sort(), 'todos salen');
});

test('pickKind: para cualquier combinación de tipos activos, nunca el mismo dos veces seguidas', () => {
  // all 2^5 subsets of the kinds with at least two on
  for (let mask = 0; mask < 32; mask++) {
    const kinds = Object.fromEntries(KINDS.map((k, i) => [k, Boolean(mask & (1 << i))]));
    const on5 = on({ kinds });
    if (KINDS.filter((k) => kinds[k]).length < 2) continue;
    let hist = [];
    let t = at(14, 9);
    let prev = null;
    for (let i = 0; i < 40; i++) {
      const k = pickKind(on5, hist, t);
      if (k === null) { t += 50 * MIN; continue; } // water gap blocked everything else: nothing this time
      assert.ok(kinds[k], `${k} debe estar activo (mask ${mask})`);
      assert.notEqual(k, prev, `repetido ${k} (mask ${mask})`);
      prev = k;
      hist = [...hist, { kind: k, at: t }];
      t += 50 * MIN;
    }
  }
});

test('pickKind: el agua no se repite antes de 90 minutos (si hay otros tipos)', () => {
  assert.equal(WATER_GAP_MS, 90 * MIN);
  const kinds = { stretch: true, eyes: false, water: true, posture: false, walk: false };
  const t0 = at(14, 10);
  // the last kind was stretch; water 30 min ago: not water
  const recentWater = [{ kind: 'water', at: t0 - 30 * MIN }, { kind: 'stretch', at: t0 - 20 * MIN }];
  assert.equal(pickKind(on({ kinds }), recentWater, t0), null, 'no agua y no estiramiento (el último): nada ahora');
  // water 89 min ago: still too soon
  const almost = [{ kind: 'water', at: t0 - 89 * MIN }, { kind: 'stretch', at: t0 - 10 * MIN }];
  assert.equal(pickKind(on({ kinds }), almost, t0), null);
  // 90 min exactly: allowed
  const ok = [{ kind: 'water', at: t0 - 90 * MIN }, { kind: 'stretch', at: t0 - 10 * MIN }];
  assert.equal(pickKind(on({ kinds }), ok, t0), 'water');
});

test('pickKind: con agua y otro tipo, después del otro tipo el agua sale si ya pasó su hueco', () => {
  const kinds = { stretch: true, eyes: false, water: true, posture: false, walk: false };
  const t0 = at(14, 10);
  assert.equal(pickKind(on({ kinds }), [{ kind: 'water', at: t0 - 200 * MIN }], t0), 'stretch');
  assert.equal(pickKind(on({ kinds }), [{ kind: 'stretch', at: t0 - 50 * MIN }], t0), 'water');
});

test('pickKind: si el agua es el único tipo, se muestra aunque sea pronto (no hay otro)', () => {
  const onlyWater = on({ kinds: { stretch: false, eyes: false, water: true, posture: false, walk: false } });
  assert.equal(pickKind(onlyWater, [{ kind: 'water', at: at(14, 10) - 5 * MIN }], at(14, 10)), 'water');
});

test('cada tipo tiene tres líneas en cada idioma, nunca vacías, y el giro da la vuelta', () => {
  for (const lg of LANGS) {
    for (const k of KINDS) {
      const lines = [0, 1, 2].map((v) => lineFor(k, lg, v));
      for (const l of lines) assert.ok(typeof l === 'string' && l.trim().length > 0, `${lg}/${k}`);
      assert.equal(new Set(lines).size, 3, `tres distintas: ${lg}/${k}`);
      assert.equal(lineFor(k, lg, 3), lines[0], 'el giro vuelve al principio');
      assert.equal(lineFor(k, lg, -1), lines[2], 'negativo: da la vuelta');
    }
  }
});

test('las líneas: no dicen «debes» ni dan consejos médicos', () => {
  const bad = /\b(tienes que|debes|hay que|you must|must |you need to|doit|devi|müssen|dovrai|dovresti|phải|надо|должен|しなければ|cura|cure|heal|treat|diagnos|diagnóstic|diabet|ansied)/i;
  for (const lg of LANGS) for (const k of KINDS) for (let v = 0; v < 3; v++) {
    assert.doesNotMatch(lineFor(k, lg, v), bad, `${lg}/${k}/${v}`);
  }
});

test('las líneas: idioma desconocido o vacío, en español; el tipo desconocido, estirar', () => {
  assert.equal(lineFor('water', 'xx', 0), lineFor('water', 'es', 0));
  assert.equal(lineFor('water', undefined, 0), lineFor('water', 'es', 0));
  assert.equal(lineFor('nada', 'es', 0), lineFor('stretch', 'es', 0));
});

test('las líneas de la pausa de ojos dicen 20 segundos y 6 metros (regla 20-20-20)', () => {
  for (const lg of LANGS) {
    const joined = [0, 1, 2].map((v) => lineFor('eyes', lg, v)).join(' ');
    assert.match(joined, /20/, `${lg} menciona 20`);
    assert.match(joined, /6|20 (feet|pies)/i, `${lg} menciona la distancia`);
  }
});

test('record: cuenta hechas (y por tipo), pospuestas y saltadas; no cambia el libro de entrada', () => {
  const b0 = emptyBook();
  const snapshot = JSON.stringify(b0);
  const now = at(14, 10);
  let b = record(b0, 'water', 'done', now);
  b = record(b, 'stretch', 'done', now);
  b = record(b, 'eyes', 'later', now);
  b = record(b, 'posture', 'skipped', now);
  assert.equal(JSON.stringify(b0), snapshot, 'la entrada intacta');
  const t = today(b, now);
  assert.equal(t.done, 2);
  assert.equal(t.later, 1);
  assert.equal(t.skipped, 1);
  assert.equal(t.kinds.water, 1);
  assert.equal(t.kinds.stretch, 1);
  assert.equal(t.kinds.eyes, 0, 'pospuesta no cuenta como hecha por tipo');
  assert.equal(t.kinds.posture, 0);
});

test('record: un tipo o un resultado que no existen no cambian nada', () => {
  const b = record(emptyBook(), 'dance', 'done', at(14, 10));
  assert.deepEqual(b.log, {});
  assert.deepEqual(record(emptyBook(), 'water', 'maybe', at(14, 10)).log, {});
});

test('today y week: los siete días, el más antiguo primero', () => {
  let b = emptyBook();
  b = record(b, 'water', 'done', at(8, 10)); // six days ago
  b = record(b, 'water', 'done', at(14, 10)); // today
  b = record(b, 'water', 'done', at(14, 11));
  assert.deepEqual(week(b, at(14, 12)), [1, 0, 0, 0, 0, 0, 2]);
  assert.equal(today(b, at(14, 12)).done, 2);
  assert.equal(today(b, at(15, 12)).done, 0, 'al día siguiente hoy está vacío');
});

test('el registro guarda 30 días (hoy y los 29 anteriores): lo más antiguo se tira al grabar', () => {
  assert.equal(LOG_DAYS, 30);
  const now = at(14, 10); // today 2026-04-14: the 30 days are 2026-03-16 .. 2026-04-14
  const old = { '2026-03-10': { done: 4, later: 0, skipped: 0, kinds: {} }, '2026-03-15': { done: 1, later: 0, skipped: 0, kinds: {} } };
  const b = record(readBook(JSON.stringify({ log: old })), 'water', 'done', now);
  assert.deepEqual(Object.keys(b.log).sort(), ['2026-04-14'], 'el 10 y el 15 de marzo salen');
  const keep = record(readBook(JSON.stringify({ log: { '2026-03-16': { done: 2 } } })), 'water', 'done', now);
  assert.ok(keep.log['2026-03-16'], 'el día 30 (16 de marzo) se queda');
  assert.equal(keep.log['2026-03-16'].done, 2);
  const drop = record(readBook(JSON.stringify({ log: { '2026-03-15': { done: 2 } } })), 'water', 'done', now);
  assert.equal(drop.log['2026-03-15'], undefined, 'el día 31 se va');
});

test('skipToday y isOffToday: vale hoy, y mañana vuelve solo', () => {
  const b = skipToday(emptyBook(), at(14, 10));
  assert.equal(b.offToday, '2026-04-14');
  assert.equal(isOffToday(b, at(14, 23)), true, 'toda la tarde');
  assert.equal(isOffToday(b, at(15, 0, 5)), false, 'el día siguiente ya no');
  assert.equal(isOffToday(emptyBook(), at(14, 10)), false);
});

test('el cambio de hora de verano (zona Madrid): la pausa de la noche cae en la apertura del día siguiente', async () => {
  const prev = process.env.TZ;
  process.env.TZ = 'Europe/Madrid';
  try {
    // 29 March 2026: clocks jump at 02:00 in Madrid; the window opens at 09:00 the day after
    const night = new Date(2026, 2, 28, 22, 30).getTime();
    const nd = nextDue(on({ everyMin: 50 }), night);
    const d = new Date(nd);
    assert.equal(d.getDate(), 29);
    assert.equal(d.getHours(), 9);
    assert.equal(d.getMinutes(), 0);
    // the first break of the morning after the change
    assert.equal(hhmm(nextWindowOpen(on(), new Date(2026, 2, 29, 4, 0).getTime())), '09:00');
    // the day key stays the local day across the change
    const b = record(emptyBook(), 'water', 'done', new Date(2026, 2, 29, 12).getTime());
    assert.deepEqual(Object.keys(b.log), ['2026-03-29']);
  } finally {
    if (prev === undefined) delete process.env.TZ; else process.env.TZ = prev;
  }
});

test('el libro por defecto trae el tipo de caminar apagado, y los tipos son cinco', () => {
  assert.deepEqual(KINDS, ['stretch', 'eyes', 'water', 'posture', 'walk']);
  assert.equal(LANGS.length, 9);
});
