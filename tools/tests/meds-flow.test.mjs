// Medicinas de punta a punta (1.18): decir la frase, que se guarde de verdad, que los recordatorios se creen, cambien y se quiten
// con la medicina (fake Reminders), la doble dosis, «ya lo hice» desde el recordatorio, el aviso de que se acaba (una vez al día)
// y lo que pasa con datos rotos. The clock is fixed, so the windows around each time are the same every run.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
globalThis.window = {};

// the clock: Tuesday 10 March 2026, 08:10 local (inside the 08:00 window)
let now = new Date(2026, 2, 10, 8, 10).getTime();
Date.now = () => now;
const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();

const { meds, loadBook, syncReminders, reminderText, repOf, KEY, WARN_KEY } = await import('../../app/src/main/assets/android/meds.js');

// a stand-in for the phone's Reminders class (add, edit, remove, list)
class FakeReminders {
  constructor() { this.list = []; this.n = 0; this.saves = 0; }
  add(at, text, extra = {}) {
    const r = { id: `r${++this.n}`, at, text, made: 0, ...extra };
    this.list = [...this.list, r];
    return r;
  }
  edit(id, patch = {}) {
    this.list = this.list.map((r) => (r.id === id ? { ...r, ...patch } : r));
    return this.list.find((r) => r.id === id);
  }
  remove(id) { this.list = this.list.filter((r) => r.id !== id); }
}
const panelOf = () => {
  const shown = [];
  return { shown, current: null, say(x) { shown.push(x); } };
};
const freeDev = (panel) => ({ capri: { hidden: false, stowed: false, dormant: false, busy: false }, panel, chat: { open: false, turn: false }, wardrobe: {}, callmode: {}, car: {} });
const reset = (extra = {}) => {
  for (const k of Object.keys(store)) delete store[k];
  window.dev = { reminders: new FakeReminders(), ...extra };
  delete window.CapriNative;
  delete window.capriSaving;
  now = new Date(2026, 2, 10, 8, 10).getTime();
  return meds({ lang: () => 'es' });
};
const say = (m, s) => m.ask(s);
const bookNow = () => loadBook();
const remsOf = () => window.dev.reminders.list;

test('agregar por voz: la medicina se guarda con sus horas, y cada hora tiene su recordatorio con la misma letra', () => {
  const m = reset();
  const a = say(m, 'agrega mi medicina Losartán a las 8 y a las 20');
  assert.equal(a.private, true, 'todo lo que contesta es privado');
  assert.match(a.line, /Losartán/);
  assert.equal(bookNow().meds.length, 1);
  assert.deepEqual(bookNow().meds[0].times, [{ h: 8, m: 0 }, { h: 20, m: 0 }]);
  assert.equal(remsOf().length, 2, 'al agregarla, ya tiene sus dos recordatorios (uno por hora)');
  const texts = remsOf().map((r) => r.text);
  assert.deepEqual(texts, ['💊 Losartán', '💊 Losartán'], 'solo el nombre (sin dosis si no la dijo)');
  assert.deepEqual(remsOf()[0].rep, { k: 'day', h: 8, m: 0 });
  assert.deepEqual(remsOf()[0].insist, { every: 10, max: 6 });
  assert.equal(remsOf()[0].med, bookNow().meds[0].id);
  assert.equal(remsOf()[0].slot, '08:00');
  assert.ok(remsOf()[0].at > now, 'el próximo aviso es futuro');
  assert.equal(Object.keys(bookNow().meds[0].rem).length, 2, 'el libro guarda el id de cada recordatorio');
  assert.deepEqual(syncReminders(), { added: 0, updated: 0, removed: 0 }, 'otra vez: nada que cambiar');
});

test('la dosis y los días: el texto cambia al editar, y el recordatorio se pone al día (sin crear otro)', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  syncReminders();
  const id = remsOf()[0].id;
  // a dose and a days-list change, by the page (the book is written directly)
  const b = bookNow();
  localStorage.setItem(KEY, JSON.stringify({ ...b, meds: [{ ...b.meds[0], dose: '1 pastilla', days: [1, 2, 3, 4, 5] }] }));
  const r = syncReminders();
  assert.deepEqual(r, { added: 0, updated: 1, removed: 0 });
  assert.equal(remsOf().length, 1, 'no se duplica');
  assert.equal(remsOf()[0].id, id, 'el mismo recordatorio');
  assert.equal(remsOf()[0].text, '💊 Losartán — 1 pastilla');
  assert.deepEqual(remsOf()[0].rep, { k: 'days', days: [1, 2, 3, 4, 5], h: 8, m: 0 });
});

test('quitar una hora quita su recordatorio; borrar la medicina quita todos', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8 y a las 20');
  syncReminders();
  assert.equal(remsOf().length, 2);
  const b = bookNow();
  localStorage.setItem(KEY, JSON.stringify({ ...b, meds: [{ ...b.meds[0], times: [{ h: 8, m: 0 }] }] }));
  assert.deepEqual(syncReminders(), { added: 0, updated: 0, removed: 1 }, 'la de las 20 se va');
  assert.equal(remsOf().length, 1);
  assert.match(say(m, 'borra la medicina Losartán').line, /Borro/);
  assert.match(say(m, 'sí').line, /borré/);
  assert.equal(bookNow().meds.length, 0);
  assert.equal(remsOf().length, 0, 'sin medicina, sin recordatorios');
});

test('sin el sistema de recordatorios todavía: no pasa nada y la siguiente vez lo intenta', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  delete window.dev.reminders;
  assert.equal(syncReminders(), null);
  window.dev.reminders = new FakeReminders();
  assert.deepEqual(syncReminders(), { added: 1, updated: 0, removed: 0 });
  assert.ok(m);
});

test('tomar: la toma se anota, baja el stock, y la segunda vez (dentro de 2 h) pregunta antes de anotarla otra vez', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8 y a las 20');
  say(m, 'tengo 30 pastillas de Losartán');
  assert.equal(bookNow().meds[0].stock, 30);
  const first = say(m, 'tomé mi pastilla');
  assert.match(first.line, /Anotado: Losartán, 08:00/);
  assert.equal(bookNow().meds[0].stock, 29, 'la pastilla sale de la caja');
  const second = say(m, 'tomé mi pastilla');
  assert.equal(second.line, '¿Ya lo habías anotado? ¿La anoto otra vez?');
  assert.equal(say(m, 'no').line, 'Vale, no la anoto.');
  assert.equal(bookNow().meds[0].stock, 29, 'con «no» no se anota');
  say(m, 'tomé mi pastilla');
  assert.equal(say(m, 'sí').line, 'Listo, anotada otra vez.');
  assert.equal(bookNow().meds[0].stock, 28, 'con «sí» se anota: una toma más, una pastilla menos (de 29 a 28)');
});

test('la pregunta de doble dosis caduca en 45 s: después, «sí» ya no cuenta y se lee como frase nueva', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'tomé mi pastilla');
  say(m, 'tomé mi pastilla'); // asks
  now += 50000;
  const late = say(m, 'sí');
  assert.equal(late, null, '«sí» solo no es nada: la pregunta caducó');
  assert.equal(bookNow().meds[0].log[Object.keys(bookNow().meds[0].log)[0]].length, 1, 'solo la primera toma');
});

test('varias medicinas y ninguna nombrada: si solo una hora está abierta, esa; si no, «¿Cuál?» y se responde nombrándola', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'agrega mi medicina Vitaminas a las 14');
  const q = say(m, 'tomé mi pastilla'); // 08:10: Losartán is open (08:00), Vitaminas is later (14:00)
  assert.match(q.line, /Anotado: Losartán/, 'la única abierta ahora');
  now = new Date(2026, 2, 10, 14, 5).getTime();
  const many = say(m, 'tomé mi pastilla'); // 14:05 Vitaminas open, Losartán 08:00 missed: exactly one open: Vitaminas
  assert.match(many.line, /Anotado: Vitaminas/);
  now = new Date(2026, 2, 10, 23, 0).getTime();
  const ask = say(m, 'tomé la medicina');
  assert.match(ask.line, /¿Cuál\?/, 'ninguna abierta a las 23: pregunta cuál');
  assert.match(say(m, 'Vitaminas').line, /¿Ya lo habías anotado\?/, 'contesta nombrándola; su única hora ya está anotada: pregunta antes');
  assert.equal(say(m, 'no').line, 'Vale, no la anoto.');
});

test('«no me tomé la medicina» y «me salté la pastilla de X» anotan la omisión (no gasta stock) con la línea de médico o farmacia', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'tengo 10 pastillas de Losartán');
  const s = say(m, 'no me tomé la medicina');
  assert.match(s.line, /consulta a tu médico o farmacia/);
  assert.equal(bookNow().meds[0].stock, 10, 'omitir no gasta pastillas');
  const day = Object.keys(bookNow().meds[0].log)[0];
  assert.equal(bookNow().meds[0].log[day][0].st, 'skipped');
});

test('deshacer la última toma: devuelve la pastilla a la caja', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'tengo 10 pastillas de Losartán');
  say(m, 'tomé mi pastilla');
  assert.equal(bookNow().meds[0].stock, 9);
  assert.match(say(m, 'deshaz la última toma').line, /Deshice/);
  assert.equal(bookNow().meds[0].stock, 10);
});

test('cuántas me quedan: el aviso de cuántos días y qué día conviene comprar', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8 y a las 20');
  say(m, 'tengo 28 pastillas de Losartán');
  const a = say(m, '¿cuántas pastillas me quedan?');
  assert.match(a.line, /Te quedan 28 de Losartán, unos 14 días; mejor comprar antes del /);
});

test('la compra: «compré 30» suma al stock', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'me quedan 5 pastillas de Losartán');
  assert.match(say(m, 'compré 30 pastillas de Losartán').line, /Sumé 30 a Losartán: ahora tienes 35/);
  assert.equal(bookNow().meds[0].stock, 35);
});

test('la lista y «¿tomé mi medicina?» muestran cada hora con su estado', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'tomé mi pastilla');
  const l = say(m, '¿tomé mi medicina?');
  assert.match(l.line, /Hoy llevas 1 de 1\. Losartán: 08:00 tomada/);
  assert.match(say(m, 'mis medicinas').line, /Losartán/);
});

test('el aviso de que se acaba: una vez al día por medicina, solo cuando estoy libre', () => {
  const panel = panelOf();
  const m = reset({ panel: undefined });
  window.dev = { ...window.dev, ...freeDev(panel) };
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'tengo 5 pastillas de Losartán');
  assert.equal(m.refillCheck(), true, 'hay que comprar: se avisa');
  assert.equal(panel.shown.length, 1);
  assert.match(panel.shown[0].line, /Te quedan ~5 días de Losartán\. Conviene comprar más\./);
  assert.deepEqual(panel.shown[0].actions.map((a) => a.id), ['open', 'later']);
  assert.equal(m.refillCheck(), false, 'otra vez hoy: no');
  now += 86400000;
  assert.equal(m.refillCheck(), true, 'al día siguiente, otra vez');
  assert.equal(panel.shown.length, 2);
  assert.ok(localStorage.getItem(WARN_KEY), 'queda constancia del día');
});

test('el aviso cuando no queda nada es otra frase, y no aparece mientras estoy ocupada', () => {
  const panel = panelOf();
  const m = reset();
  window.dev = { ...window.dev, ...freeDev(panel) };
  say(m, 'agrega mi medicina Losartán a las 8');
  say(m, 'tengo 0 pastillas de Losartán');
  window.dev.chat.open = true; // she is in the chat: not now
  assert.equal(m.refillCheck(), false);
  window.dev.chat.open = false;
  assert.equal(m.refillCheck(), true);
  assert.match(panel.shown[0].line, /Se te acabaron las de Losartán/);
});

test('«ya lo hice» desde el recordatorio de una toma la anota (con la misma pregunta si ya estaba)', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  syncReminders();
  const medId = bookNow().meds[0].id;
  const first = m.logFromReminder(medId, '08:00');
  assert.match(first, /Anotado: Losartán, 08:00/);
  assert.equal(m.logFromReminder(medId, '08:00'), '¿Ya lo habías anotado? ¿La anoto otra vez?');
  assert.equal(m.logFromReminder('no-existe', '08:00'), null);
  assert.equal(m.logFromReminder(medId, '13:00'), null, 'una hora que no es de la medicina');
});

test('los toques de notificación («ya lo hice») cuentan una vez por clave; la lista se vacía', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  const medId = bookNow().meds[0].id;
  let cleared = 0;
  const list = [{ m: medId, s: '08:00', k: 'k1' }, { m: medId, s: '08:00', k: 'k1' }];
  assert.equal(m.drain(list, () => { cleared++; }), 1, 'la misma clave no cuenta dos veces');
  assert.equal(cleared, 1);
  assert.equal(m.drain(list, () => { cleared++; }), 0, 'ya contada');
  assert.equal(m.drain([], () => {}), 0);
});

test('con el teléfono cerrado con llave, «ya lo hice» no escribe nada', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  const medId = bookNow().meds[0].id;
  window.CapriNative = { locked: () => true, lockLine: () => 'Estoy bloqueada.' };
  assert.equal(m.logFromReminder(medId, '08:00'), null);
  assert.deepEqual(bookNow().meds[0].log, {});
  delete window.CapriNative;
});

test('la medicina tiene un límite: 12; la décimotercera no se guarda', () => {
  const m = reset();
  for (let i = 0; i < 12; i++) say(m, `agrega mi medicina Med${i} a las 8`);
  assert.equal(bookNow().meds.length, 12);
  assert.match(say(m, 'agrega mi medicina Otra a las 9').line, /máximo/);
  assert.equal(bookNow().meds.length, 12);
});

test('un nombre repetido no se guarda dos veces', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  assert.match(say(m, 'agrega mi medicina losartán a las 9').line, /Ya tienes/);
  assert.equal(bookNow().meds.length, 1);
});

test('datos rotos en el almacenamiento: se leen como vacío y se pueden volver a usar', () => {
  const m = reset();
  localStorage.setItem(KEY, '{roto');
  assert.equal(bookNow().meds.length, 0);
  assert.equal(say(m, 'tomé Losartán'), null, 'no hay medicina: no es nada');
  assert.match(say(m, 'agrega mi medicina Losartán a las 8').line, /Losartán/, 'y se puede empezar de nuevo');
  assert.equal(bookNow().meds.length, 1);
  localStorage.setItem(KEY, JSON.stringify({ v: 1, meds: [{ id: 'x' }] }));
  assert.equal(bookNow().meds.length, 0, 'una medicina sin nombre ni hora no cuenta');
});

test('lo que no es de medicinas no contesta nada (ni la alarma, ni el recordatorio, ni el agua)', () => {
  const m = reset();
  say(m, 'agrega mi medicina Losartán a las 8');
  for (const s of ['pon una alarma a las 7', 'recuérdame tomar la medicina a las 8', 'tomé un vaso de agua', 'ya lo hice', 'listo', 'llama a mamá']) {
    assert.equal(say(m, s), null, `«${s}»`);
  }
});

test('nada de la app sale de aquí: la línea de cada respuesta es solo texto y la cara es una de las conocidas', () => {
  const m = reset();
  const r = say(m, 'agrega mi medicina Losartán a las 8');
  assert.deepEqual(Object.keys(r).sort(), ['face', 'line', 'private']);
  assert.ok(['smug', 'laugh', 'aside', 'look'].includes(r.face));
  assert.equal(typeof m.list().length, 'number');
  assert.equal(m.match('me tomé Losartán')?.name, 'Losartán');
});

test('la medicina que usa un recordatorio: su texto se arma igual en todas partes', () => {
  assert.equal(reminderText({ name: 'Losartán', dose: '' }), '💊 Losartán');
  assert.equal(reminderText({ name: 'Losartán', dose: '1 pastilla' }), '💊 Losartán — 1 pastilla');
  assert.deepEqual(repOf({ days: null }, '08:30'), { k: 'day', h: 8, m: 30 });
  assert.deepEqual(repOf({ days: [0, 6] }, '08:30'), { k: 'days', days: [0, 6], h: 8, m: 30 });
  void at;
});
