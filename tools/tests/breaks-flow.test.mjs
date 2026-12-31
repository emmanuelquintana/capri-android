// Pausas activas de punta a punta (1.18): encender, avisar cuando está libre, «listo», «En 10 min» (dos veces como mucho),
// «Hoy no», los diez minutos sin estar libre, la ventana, el agua, el bloqueo y el almacenamiento roto (breaks.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
const shown = [];
const hops = [];
const panel = { current: null, say: (o) => shown.push(o) };
const capri = { hidden: false, stowed: false, dormant: false, busy: false, perform: (n) => hops.push(n) };
const chat = { open: false, turn: false };
globalThis.window = { dev: { capri, panel, chat } };

const { breaks, loadBook, saveBook, freeNow, KEY, SAID_KEY } = await import('../../app/src/main/assets/android/breaks.js');
const { linePraise, lineNow, lineNotOn, lineNoKinds, lineBadWindow } = await import('../../app/src/main/assets/android/breaks-words.js');
const { KINDS, nextDue } = await import('../../app/src/main/assets/android/breaks-core.js');

const MIN = 60 * 1000;
const at = (h, m = 0, d = 14) => new Date(2026, 3, d, h, m).getTime(); // April 2026, local
let now = at(10);
const clock = () => now;
const make = (extra = {}) => breaks({ lang: () => 'es', clock, free: () => true, ...extra });
const prompts = () => shown.filter((o) => Array.isArray(o.actions));
const ids = (o) => o.actions.map((a) => a.id);
const reset = () => {
  for (const k of Object.keys(store)) delete store[k];
  shown.length = 0;
  hops.length = 0;
  panel.current = null;
  delete globalThis.window.CapriNative;
};
const setBook = (patch) => saveBook({ ...loadBook(), ...patch });

test('apagadas por defecto: el reloj no muestra nada', () => {
  reset();
  const rt = make();
  assert.equal(rt.tick(at(10)), 'off');
  assert.equal(prompts().length, 0);
  assert.equal(rt.stats(at(10)).on, false);
});

test('encender: la primera vez dice lo que son; luego, la línea corta; apagar deja los ajustes', () => {
  reset();
  now = at(9, 5);
  const rt = make();
  const r = rt.ask('activa las pausas activas');
  assert.equal(r.private, true);
  assert.match(r.line, /no es un dispositivo médico/, 'la primera vez explica');
  const b = loadBook();
  assert.equal(b.on, true);
  assert.equal(b.next, nextDue(b, now));
  assert.equal(store[SAID_KEY], '1');
  assert.equal(rt.ask('desactiva las pausas').line.startsWith('Listo, pausas activas apagadas'), true);
  assert.equal(loadBook().on, false);
  assert.equal(loadBook().next, 0);
  const again = rt.ask('activa las pausas activas');
  assert.match(again.line, /^Pausas activas encendidas/, 'la segunda vez, la corta');
});

test('a la hora y con la gente libre: una pausa con sus tres botones y un «hop»', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  assert.equal(rt.tick(now), 'shown');
  const [p] = prompts();
  assert.equal(p.kind, 'info');
  assert.equal(p.face, 'smug');
  assert.equal(p.hold, 20000);
  assert.deepEqual(ids(p), ['done', 'later', 'skip']);
  assert.equal(p.actions[0].primary, true);
  assert.deepEqual(hops, ['hop']);
  assert.equal(loadBook().next, nextDue(loadBook(), at(10)), 'la siguiente ya está programada');
});

test('una notificación a la vez: mientras está en pantalla, no sale otra', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  setBook({ next: at(10) });
  now = at(10) + 10 * 1000;
  assert.equal(rt.tick(now), 'busy');
  assert.equal(prompts().length, 1);
});

test('«listo» por voz, con la pausa en pantalla: cuenta y elogia; sin pantalla, «listo» no es nada', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  now = at(10, 0) + 5 * 1000;
  const r = rt.ask('listo');
  assert.ok(linePraise('es', 0) === r.line || linePraise('es', 1) === r.line || linePraise('es', 2) === r.line, 'un elogio');
  const t = rt.stats(now).today;
  assert.equal(t.done, 1);
  assert.equal(Object.values(t.kinds).reduce((a, c) => a + c, 0), 1);
  assert.equal(rt.ask('listo'), null, 'ya no hay pausa en pantalla');
});

test('«ya estiré» cuenta como hecha; la respuesta vale 90 segundos y luego se acaba', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  now = at(10) + 91 * 1000;
  assert.equal(rt.ask('ya estiré'), null, 'fuera de los 90 s');
  assert.equal(rt.stats(now).today.done, 0);
});

test('tocar «Listo» en la notificación: cuenta y muestra un elogio aparte', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  prompts()[0].onAction('done');
  assert.equal(rt.stats(now).today.done, 1);
  const feedback = shown[shown.length - 1];
  assert.equal(feedback.kind, 'info');
  assert.equal(feedback.hold, 5000);
});

test('«En 10 min»: vuelve a los diez minutos, y como mucho dos veces seguidas por pausa', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  prompts()[0].onAction('later');
  assert.equal(loadBook().next, at(10) + 10 * MIN);
  assert.equal(rt.stats(now).today.later, 1);

  now = at(10, 10);
  assert.equal(rt.tick(now), 'shown');
  assert.ok(ids(prompts()[1]).includes('later'), 'la primera vez «En 10 min» sale otra vez');
  prompts()[1].onAction('later');

  now = at(10, 20);
  assert.equal(rt.tick(now), 'shown');
  assert.deepEqual(ids(prompts()[2]), ['done', 'skip'], 'a la tercera, ya no se ofrece «En 10 min»');
});

test('«Hoy no» por voz o tocando: no más pausas hoy, y mañana vuelven solas', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  const r = rt.ask('hoy no');
  assert.match(r.line, /hoy no más pausas/);
  now = at(11);
  assert.equal(rt.tick(now), 'off-today');
  assert.equal(prompts().length, 1);

  now = at(10, 0, 15); // the next day, 15 April
  setBook({ next: at(10, 0, 15) });
  assert.equal(rt.tick(now), 'shown', 'al día siguiente vuelve');
});

test('«Hoy no» tocado en la notificación también apaga el día', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  prompts()[0].onAction('skip');
  now = at(12);
  assert.equal(rt.tick(now), 'off-today');
});

test('no libre durante diez minutos: la pausa se va sin llenar la pantalla y la siguiente va normal', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  let free = false;
  const rt = make({ free: () => free });
  assert.equal(rt.tick(at(10)), 'not-free');
  assert.equal(rt.tick(at(10, 9)), 'not-free', 'a los nueve minutos sigue esperando');
  assert.equal(rt.tick(at(10, 10)), 'let-go', 'a los diez, la deja ir');
  assert.equal(prompts().length, 0, 'ninguna notificación');
  assert.equal(loadBook().next, at(11), 'la siguiente: un intervalo después');
  free = true;
  assert.equal(rt.tick(at(11)), 'shown', 'luego sigue normal');
});

test('si vuelve a estar libre antes de diez minutos, la pausa sale', () => {
  reset();
  setBook({ on: true, next: at(10) });
  let free = false;
  const rt = make({ free: () => free });
  assert.equal(rt.tick(at(10)), 'not-free');
  free = true;
  assert.equal(rt.tick(at(10, 3)), 'shown');
});

test('fuera de la ventana no hay pausas; a la apertura vuelve a programarse', () => {
  reset();
  setBook({ on: true, next: at(20, 50) });
  const rt = make();
  assert.equal(rt.tick(at(21, 5)), 'outside');
  assert.equal(loadBook().next, at(9, 0, 15));
  assert.equal(prompts().length, 0);
});

test('la primera vez que se enciende sin programar, el reloj la programa y no muestra nada aún', () => {
  reset();
  setBook({ on: true, next: 0 });
  const rt = make();
  assert.equal(rt.tick(at(10)), 'scheduled');
  assert.equal(prompts().length, 0);
  assert.equal(loadBook().next, at(10) + 50 * MIN);
});

test('el agua no se repite en menos de 90 minutos; nunca dos iguales seguidas', () => {
  reset();
  setBook({ on: true, kinds: { stretch: true, eyes: false, water: true, posture: false, walk: false } });
  const rt = make();
  const seq = [];
  for (let i = 0; i < 8; i++) {
    const t = at(10) + i * 50 * MIN;
    const p = rt.prompt(t);
    assert.ok(p, `hay pausa en el paso ${i}`);
    seq.push({ kind: p.kind, t });
  }
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i].kind, seq[i - 1].kind, `paso ${i}`);
  const waters = seq.filter((x) => x.kind === 'water').map((x) => x.t);
  for (let i = 1; i < waters.length; i++) assert.ok(waters[i] - waters[i - 1] >= 90 * MIN, 'el agua espaciada');
  assert.ok(KINDS.includes(seq[0].kind));
});

test('«hazme una pausa ahora» muestra una y responde; apagadas, lo dice', () => {
  reset();
  const rt = make();
  setBook({ on: false });
  assert.equal(rt.ask('hazme una pausa ahora').line, lineNotOn('es'));
  assert.equal(prompts().length, 0);
  setBook({ on: true });
  const r = rt.ask('hazme una pausa ahora');
  assert.equal(r.line, lineNow('es'));
  assert.equal(prompts().length, 1);
});

test('«¿cuántas pausas llevo hoy?» cuenta lo de hoy', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = make();
  rt.tick(now);
  prompts()[0].onAction('done');
  const line = rt.ask('¿cuántas pausas llevo hoy?').line;
  assert.match(line, /Hoy: 1 hechas, 0 pospuestas, 0 saltadas/);
});

test('sin tipos o con la ventana rota no se enciende, y lo dice', () => {
  reset();
  const rt = make();
  setBook({ on: false, kinds: { stretch: false, eyes: false, water: false, posture: false, walk: false } });
  assert.equal(rt.ask('activa las pausas activas').line, lineNoKinds('es'));
  assert.equal(loadBook().on, false);
  setBook({ kinds: { stretch: true, eyes: true, water: true, posture: true, walk: false }, from: '21:00', to: '09:00' });
  assert.equal(rt.ask('activa las pausas activas').line, lineBadWindow('es'));
  assert.equal(loadBook().on, false);
  assert.equal(rt.tick(at(12)), 'off', 'una ventana rota no corre nunca');
});

test('con la app bloqueada no habla: ask devuelve null', () => {
  reset();
  globalThis.window.CapriNative = { locked: () => true, lockLine: () => 'Estoy bloqueada.' };
  const rt = make();
  assert.equal(rt.ask('activa las pausas activas'), null);
  delete globalThis.window.CapriNative;
  assert.ok(rt.ask('activa las pausas activas'));
});

test('almacenamiento roto: se trata como apagado, no falla, y se puede volver a encender', () => {
  reset();
  store[KEY] = '{{{';
  const rt = make();
  assert.equal(rt.tick(at(10)), 'off');
  assert.equal(rt.ask('qué hora es'), null);
  assert.ok(rt.ask('activa las pausas activas'));
  assert.equal(loadBook().on, true);
  assert.equal(rt.ask(null), null);
  assert.equal(rt.ask(42), null);
  assert.equal(rt.ask(''), null);
  assert.equal(rt.ask('a '.repeat(40)), null);
});

test('el registro se queda con 30 días al grabar: lo más viejo sale', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10), log: { '2026-02-01': { done: 5, later: 0, skipped: 0, kinds: {} } } });
  const rt = make();
  rt.tick(now);
  prompts()[0].onAction('done');
  assert.deepEqual(Object.keys(loadBook().log), ['2026-04-14']);
});

test('libre de verdad: la función por defecto mira la ventana, el panel y los ajustes', () => {
  const d = () => ({ capri: { ...capri }, panel: { current: null }, chat: { open: false, turn: false } });
  assert.equal(freeNow(d(), {}), true);
  const busy = d(); busy.capri.busy = true;
  assert.equal(freeNow(busy, {}), false, 'Capri ocupada');
  const open = d(); open.chat.open = true;
  assert.equal(freeNow(open, {}), false, 'chat abierto');
  const panelUp = d(); panelUp.panel.current = { line: 'x' };
  assert.equal(freeNow(panelUp, {}), false, 'hay un aviso');
  assert.equal(freeNow(d(), { gamer: true }), false, 'jugando');
  assert.equal(freeNow(d(), { streaming: true }), false, 'en directo');
  const call = d(); call.callmode = { active: true };
  assert.equal(freeNow(call, {}), false, 'en llamada');
  const car = d(); car.car = { on: true };
  assert.equal(freeNow(car, {}), false, 'en el coche');
  const wardrobe = d(); wardrobe.wardrobe = { isOpen: true };
  assert.equal(freeNow(wardrobe, {}), false, 'en el armario');
  const focus = d(); focus.focus = { on: () => true };
  assert.equal(freeNow(focus, {}), false, 'modo enfoque');
  const hidden = d(); hidden.capri.hidden = true;
  assert.equal(freeNow(hidden, {}), false, 'escondida');
  assert.equal(freeNow(undefined, {}), false, 'sin Capri');
});

test('sin «free» propio, el reloj usa la misma regla y muestra la pausa', () => {
  reset();
  now = at(10);
  setBook({ on: true, next: at(10) });
  const rt = breaks({ lang: () => 'es', clock });
  assert.equal(rt.tick(now), 'shown');
});

test('stats: hoy, la semana y los ajustes', () => {
  reset();
  setBook({ on: true, everyMin: 45 });
  const rt = make();
  const s = rt.stats(at(10));
  assert.equal(s.on, true);
  assert.equal(s.everyMin, 45);
  assert.equal(s.week.length, 7);
  assert.equal(s.offToday, false);
});

test('start y stop: el reloj arranca y se para sin dejar el proceso colgado', () => {
  reset();
  const rt = make();
  rt.start();
  rt.start(); // una sola vez
  rt.stop();
  rt.stop();
  assert.ok(true);
});
