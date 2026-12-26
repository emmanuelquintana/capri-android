// La agenda de Capri (1.17.0): el recordatorio ligado a cada evento (calendar-link-core.js), el calendario del teléfono
// (solo lectura, con choques), y calendar.js de punta a punta con el libro de localStorage y los recordatorios reales
// (reminders.js). Lo que se dice (parse) lo prueba calendar-core.test.mjs; aquí, lo que la agenda HACE.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- un navegador mínimo, antes de importar nada de la app ----
const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
let deviceList = []; // lo que dice el calendario del teléfono (calendar:between)
let deviceOn = true;
globalThis.CapriNative = {
  invoke(id, method) {
    const value = method === 'calendar:between' ? deviceList : method === 'calendar:state' ? { on: deviceOn } : null;
    globalThis.__capri.reply(id, true, JSON.stringify(value));
  },
};

const L = await import('../../app/src/main/assets/android/calendar-link-core.js');
const cal = await import('../../app/src/main/assets/android/calendar.js');
const C = await import('../../app/src/main/assets/android/calendar-core.js');
const RP = await import('../../app/src/main/assets/android/reminders-plus-core.js');
const { Reminders } = await import('../../app/src/main/assets/capri/src/renderer/js/reminders.js');

const NOW = Date.now();
const DAY = 24 * 3600 * 1000;
const hour = (ms, h, m = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); };
const ev = (id, title, at, mins = 60, extra = {}) => ({ id, title, at, end: at + mins * 60000, allDay: false, src: 'own', ...extra });

// un Reminders real (reminders.js) con un host de mentira; su intervalo no se deja corriendo
function reminders(list = []) {
  const realSI = globalThis.setInterval;
  globalThis.setInterval = () => 0;
  let r;
  try { r = new Reminders({ host: { setConfig: () => {} }, list }); } finally { globalThis.setInterval = realSI; }
  return r;
}
const reset = (book = null, reminderList = []) => {
  store.clear();
  if (book) localStorage.setItem(cal.KEY, JSON.stringify({ v: 1, events: book }));
  deviceList = [];
  deviceOn = true;
  globalThis.window.dev = { reminders: reminders(reminderList) };
  globalThis.window.capriDesktopLock = undefined;
};
const bookNow = () => C.readBook(localStorage.getItem(cal.KEY));
const remsNow = () => globalThis.window.dev.reminders.list;

// ---------- 1. el recordatorio (puro) ----------
test('el recordatorio va 30 min antes y lleva la hora del evento en el texto', () => {
  const e = ev('a', 'Dentista', NOW + 5 * 3600000);
  const r = L.reminderFor(e, NOW, 'es', 'es-MX');
  assert.equal(r.at, e.at - 30 * 60000);
  assert.equal(r.text, `Dentista · ${L.clockOf('es', 'es-MX', e.at)}`);
});
test('si los 30 min antes ya pasaron, suena a la hora del evento', () => {
  const e = ev('a', 'Dentista', NOW + 10 * 60000);
  assert.equal(L.reminderFor(e, NOW, 'es', 'es-MX').at, e.at);
});
test('un evento que ya pasó o de día entero no tiene recordatorio', () => {
  assert.equal(L.reminderFor(ev('a', 'Ayer', NOW - 3600000), NOW), null);
  assert.equal(L.reminderFor({ ...ev('b', 'Feriado', NOW + DAY), allDay: true }, NOW), null);
});
test('linkStep: crea, cambia, quita, y no vuelve a poner el que la persona cerró', () => {
  const e = ev('a', 'Dentista', NOW + 5 * 3600000);
  const add = L.linkStep({ ev: e, linked: null, seen: '', now: NOW, lang: 'es', locale: 'es-MX' });
  assert.equal(add.act, 'add');
  const linked = { id: 'r1', ev: 'a', at: add.at, text: add.text };
  assert.equal(L.linkStep({ ev: e, linked, seen: add.key, now: NOW, lang: 'es', locale: 'es-MX' }).act, 'none', 'igual: no se toca (no se mueve uno que ya sonó)');
  const moved = { ...e, at: e.at + 3600000, end: e.end + 3600000 };
  const edit = L.linkStep({ ev: moved, linked, seen: add.key, now: NOW, lang: 'es', locale: 'es-MX' });
  assert.equal(edit.act, 'edit');
  assert.equal(edit.id, 'r1');
  assert.notEqual(edit.text, add.text);
  assert.equal(L.linkStep({ ev: null, linked, now: NOW }).act, 'remove');
  assert.equal(L.linkStep({ ev: e, linked: null, seen: add.key, now: NOW, lang: 'es', locale: 'es-MX' }).act, 'none', 'cerrado a mano: no vuelve');
});
test('findLinked ignora los temporizadores y otros eventos', () => {
  const list = [{ id: 't', timer: true, ev: 'a' }, { id: 'x', ev: 'b' }, { id: 'y', ev: 'a' }];
  assert.equal(L.findLinked(list, 'a').id, 'y');
  assert.equal(L.findLinked(list, 'c'), null);
});
test('fromDevice: solo lo que toca el rango, con id «dev:N», sin fechas rotas, máximo 60', () => {
  const from = hour(NOW, 0), to = from + DAY;
  const raw = [
    { title: ' Gimnasio ', at: hour(NOW, 18), end: hour(NOW, 19) },
    { title: 'Ayer', at: from - 2 * 3600000, end: from - 3600000 },
    { title: 'Roto', at: 'x' },
    null,
  ];
  const out = L.fromDevice(raw, from, to);
  assert.equal(out.length, 1);
  assert.equal(out[0].title, 'Gimnasio');
  assert.equal(out[0].id, 'dev:0');
  assert.equal(out[0].src, 'device');
  const many = Array.from({ length: 80 }, (_, i) => ({ title: `e${i}`, at: from + i * 60000, end: from + i * 60000 + 60000 }));
  assert.equal(L.fromDevice(many, from, to).length, 60);
  assert.deepEqual(L.fromDevice('no', from, to), []);
});
test('snapshotOf quita los temporizadores', () => {
  const s = L.snapshotOf([{ id: 'a', at: 5, text: 'x', ev: 'e1' }, { id: 'b', at: 6, text: 'Timer', timer: true }]);
  assert.deepEqual(s, [{ at: 5, text: 'x', ev: 'e1' }]);
});

// ---------- 2. el campo `ev` sobrevive en los recordatorios (reminders-plus-core / reminders.js) ----------
test('normalize, withExtras y el Reminders real conservan `ev`', () => {
  assert.equal(RP.normalize({ id: 'r', at: 1, text: 'x', ev: 'e9' }).ev, 'e9');
  assert.equal(RP.withExtras({ id: 'r', at: 1, text: 'x', ev: 'e9' }, {}).ev, 'e9');
  const r = reminders();
  const made = r.add(NOW + 3600000, 'Dentista · 5:00', { ev: 'e9' });
  assert.equal(made.ev, 'e9');
  const edited = r.edit(made.id, { at: NOW + 7200000, text: 'Dentista · 6:00' });
  assert.equal(edited.ev, 'e9', 'al mover, sigue ligado');
  assert.equal(r.list.find((x) => x.id === made.id).ev, 'e9');
  r.sync([{ id: 'z', at: 1, text: 'q', ev: 'e2' }]);
  assert.equal(r.list[0].ev, 'e2', 'al sincronizar con la configuración, sigue ligado');
});

// ---------- 3. calendar.js de punta a punta ----------
test('«ponme dentista el jueves a las 5»: el evento queda guardado y su recordatorio, ligado por `ev`', async () => {
  reset();
  const out = cal.calendarAsk('ponme dentista el jueves a las 5', 'es');
  assert.equal(out.private, true);
  const chat = await out.later;
  assert.ok(chat.startsWith('Listo, Dentista'), chat);
  const book = bookNow();
  assert.equal(book.events.length, 1);
  const made = book.events[0];
  const rem = remsNow().filter((r) => r.ev === made.id);
  assert.equal(rem.length, 1, 'un recordatorio ligado');
  assert.equal(rem[0].at, made.at - 30 * 60000);
  assert.ok(rem[0].text.startsWith('Dentista · '));
});
test('«muévelo al viernes» mueve el evento y su recordatorio con él', async () => {
  reset();
  await cal.calendarAsk('ponme dentista el jueves a las 5', 'es').later;
  const before = bookNow().events[0];
  const relinked = remsNow().find((r) => r.ev === before.id);
  const out = cal.calendarAsk('muévelo al viernes', 'es');
  const chat = await out.later;
  assert.ok(chat.includes('Dentista'), chat);
  const after = bookNow().events[0];
  assert.equal(after.id, before.id, 'mismo evento');
  assert.equal(new Date(after.at).getDay(), 5, 'viernes');
  assert.equal(after.end - after.at, before.end - before.at, 'misma duración');
  const r2 = remsNow().filter((r) => r.ev === before.id);
  assert.equal(r2.length, 1, 'un solo recordatorio');
  assert.notEqual(r2[0].at, relinked.at);
  assert.equal(r2[0].at, after.at - 30 * 60000);
});
test('«cancela el dentista» pregunta, «no» lo deja, «sí» lo borra con su recordatorio', async () => {
  reset();
  await cal.calendarAsk('ponme dentista el jueves a las 5', 'es').later;
  const id = bookNow().events[0].id;
  const asked = await cal.calendarAsk('cancela el dentista', 'es').later;
  assert.ok(asked.includes('Dentista'));
  assert.equal(bookNow().events.length, 1, 'aún no se borra');
  assert.equal(await cal.calendarAsk('no', 'es').later, 'Vale, lo dejo.');
  assert.equal(bookNow().events.length, 1);
  await cal.calendarAsk('cancela el dentista', 'es').later;
  const done = await cal.calendarAsk('sí', 'es').later;
  assert.ok(done.includes('cancelé'), done);
  assert.equal(bookNow().events.length, 0);
  assert.equal(remsNow().filter((r) => r.ev === id).length, 0, 'se quita su recordatorio');
});
test('un evento pasado no crea recordatorio', () => {
  reset([ev('old', 'Ayer', NOW - 2 * 3600000)]);
  cal.reconcile();
  assert.equal(remsNow().length, 0);
});
test('un evento que la persona cerró con «ya lo hice» no vuelve a salir', () => {
  const e = ev('keep', 'Gym', NOW + 6 * 3600000);
  reset([e]);
  cal.reconcile();
  const rem = remsNow().find((r) => r.ev === 'keep');
  assert.ok(rem, 'se puso');
  window.dev.reminders.remove(rem.id);
  cal.reconcile();
  assert.equal(remsNow().filter((r) => r.ev === 'keep').length, 0, 'cerrado: no vuelve');
});
test('un choque con un evento del teléfono se avisa al crear', async () => {
  reset();
  const thursday17 = (() => { const d = new Date(); const add = ((4 - d.getDay() + 7) % 7) || 7; return hour(NOW + add * DAY, 17); })();
  deviceList = [{ title: 'Clase de piano', at: thursday17, end: thursday17 + 3600000, allDay: false }];
  const chat = await cal.calendarAsk('ponme dentista el jueves a las 5', 'es').later;
  assert.ok(chat.includes('Clase de piano'), chat);
  assert.ok(/se encima/i.test(chat), chat);
  assert.equal(bookNow().events.length, 1, 'se guarda igual');
});
test('«¿estoy libre el jueves a las 5?» responde con lo que hay ahí, del teléfono también', async () => {
  reset();
  const thu = (() => { const d = new Date(); const add = ((4 - d.getDay() + 7) % 7) || 7; return hour(NOW + add * DAY, 17); })();
  deviceList = [{ title: 'Gimnasio', at: thu, end: thu + 3600000, allDay: false }];
  const chat = await cal.calendarAsk('¿estoy libre el jueves a las 5?', 'es').later;
  assert.ok(chat.startsWith('No') && chat.includes('Gimnasio'), chat);
});
test('«qué tengo mañana» junta los tuyos y los del teléfono', async () => {
  const tomorrow = hour(NOW + DAY, 9);
  reset([ev('m1', 'Reunión', tomorrow)]);
  deviceList = [{ title: 'Ir al banco', at: hour(NOW + DAY, 12), end: hour(NOW + DAY, 13), allDay: false }];
  const chat = await cal.calendarAsk('qué tengo mañana', 'es').later;
  assert.ok(chat.includes('Reunión') && chat.includes('Ir al banco'), chat);
});
test('«planea mi día» da el plan para el chat y una frase para decir', async () => {
  reset([ev('p1', 'Clase', hour(NOW, 15), 90)]);
  const realNow = Date.now;
  Date.now = () => hour(NOW, 9); // her plan skips what already passed: at 9 am the 3 pm class is still ahead, whatever time the test runs
  let chat, said;
  try {
    const out = cal.calendarAsk('planea mi día', 'es');
    chat = await out.later;
    said = await out.say;
  } finally { Date.now = realNow; }
  assert.ok(chat.includes('Clase'), chat);
  assert.ok(typeof said === 'string' && said.length > 0, 'hay frase para voz');
});
test('lo que no es agenda no lo toma: volumen, música, alarmas, «pasa la página»', () => {
  reset();
  for (const t of ['cambia el volumen al 20', 'pon música a las 5', 'pon una alarma el jueves a las 5', 'pasa la página a las 5', 'cancélalo']) {
    assert.equal(cal.calendarAsk(t, 'es'), null, t);
  }
});
test('con el candado puesto, la agenda responde la línea de bloqueo', () => {
  reset();
  globalThis.window.capriDesktopLock = { locked: true, line: 'Estoy bloqueada.' };
  const out = cal.calendarAsk('ponme dentista el jueves a las 5', 'es');
  assert.equal(out.line, 'Estoy bloqueada.');
  assert.equal(bookNow().events.length, 0, 'no se guarda nada');
  globalThis.window.capriDesktopLock = undefined;
});
test('el aviso «activa tu calendario» sale una sola vez, y solo si el teléfono lo tiene apagado', async () => {
  reset();
  deviceOn = false;
  const first = await cal.calendarAsk('qué tengo hoy', 'es').later;
  assert.ok(first.includes('Ajustes › Agenda'), first);
  const second = await cal.calendarAsk('qué tengo hoy', 'es').later;
  assert.ok(!second.includes('Ajustes › Agenda'), second);
});
test('el módulo cuenta los eventos de hoy (para el resumen del día)', async () => {
  reset([ev('h1', 'Café', hour(NOW, 23))]);
  deviceList = [{ title: 'Yoga', at: hour(NOW, 7), end: hour(NOW, 8), allDay: false }];
  assert.equal(await cal.agendaToday(NOW), 2);
});
