// Hora de salir (1.18), de punta a punta: leave.js con su libro de localStorage, la agenda (calendar.js, solo lectura) y un
// objeto de recordatorios de mentira (el aviso «es hora de salir» se crea, se re-calcula y se quita). No hay pantalla aquí.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- un navegador mínimo, antes de importar nada de la app (como calendar.test.mjs) ----
const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
let locked = false;
globalThis.CapriNative = {
  invoke(id, method) {
    const value = method === 'calendar:between' ? [] : method === 'calendar:state' ? { on: false } : null;
    globalThis.__capri.reply(id, true, JSON.stringify(value));
  },
  locked: () => locked,
  lockLine: () => 'Estoy bloqueada.',
};

const L = await import('../../app/src/main/assets/android/leave.js');
const C = await import('../../app/src/main/assets/android/leave-core.js');

const MIN = 60 * 1000;
const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const TUE20 = at(2026, 3, 10, 20, 0);       // now, for the reconcile tests (a Tuesday evening)
const WED10 = at(2026, 3, 11, 10, 0);       // the event: Wednesday at 10:00 (tomorrow, morning)
// «mañana a las 10» según el reloj de hoy: las preguntas de voz miran la hora real
const tomorrow10 = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 10).getTime(); };
const own = (id, title, start) => ({ id, title, at: start, end: start + 60 * MIN, allDay: false, src: 'own' });
const seedAgenda = (events) => store.set('capri.calendar', JSON.stringify({ v: 1, events }));
const book = () => JSON.parse(store.get('capri.leave') || 'null');
const reset = () => { store.clear(); locked = false; seedAgenda([]); };

// the module's timers would keep the test process alive: they are not started while leave() is called here
const api = (() => {
  const si = globalThis.setInterval;
  const st = globalThis.setTimeout;
  globalThis.setInterval = () => 0;
  globalThis.setTimeout = () => 0;
  try { return L.leave({ lang: () => 'es' }); } finally { globalThis.setInterval = si; globalThis.setTimeout = st; }
})();

// a fake reminders object with the same three calls the app's reminders.js has
function fakeReminders(list = []) {
  let n = 0;
  const rem = {
    list,
    add(at, text, extra = {}) { const r = { id: `r${++n}`, at, text, made: 0, ...extra }; rem.list = [...rem.list, r]; return r; },
    edit(id, patch) { rem.list = rem.list.map((r) => (r.id === id ? { ...r, ...patch } : r)); return rem.list.find((r) => r.id === id); },
    remove(id) { rem.list = rem.list.filter((r) => r.id !== id); },
  };
  return rem;
}

test('un viaje dicho en voz alta se guarda y la respuesta dice el lugar y el tiempo, en privado', () => {
  reset();
  const r = api.ask('de aquí a Clínica Sol son 40 minutos');
  assert.equal(r.private, true);
  assert.match(r.line, /Clínica Sol/);
  assert.match(r.line, /40 min/);
  assert.equal(book().places.length, 1);
  assert.equal(book().places[0].name, 'Clínica Sol');
  assert.equal(book().places[0].min, 40);
});

test('¿a qué hora tengo que salir? → la cita de mañana con su trayecto (la respuesta llega después: `later`)', async () => {
  reset();
  api.ask('de aquí a Clínica Sol son 40 minutos');
  seedAgenda([own('d1', 'Dentista en Clínica Sol', tomorrow10())]);
  const r = api.ask('¿a qué hora tengo que salir?');
  assert.equal(r.private, true);
  const text = await r.later;
  assert.match(text, /Sal a las /);
  assert.match(text, /Dentista/);
  assert.match(text, /estimado|estimate|≈/);
  const p = C.plan(own('d1', 'Dentista en Clínica Sol', tomorrow10()), C.readBook(store.get('capri.leave')), Date.now());
  assert.ok(p, 'hay plan');
  assert.match(text, /≈\d+ min/);
});

test('cita con lugar y sin trayecto: pregunta, y «una hora y media» lo guarda y responde con el plan', async () => {
  reset();
  seedAgenda([own('c1', 'Cita en Consultorio Norte', tomorrow10())]);
  const r = api.ask('cuándo debo salir para mi cita');
  const asked = await r.later;
  assert.equal(asked, '¿Cuánto tardas en llegar a Consultorio Norte? Dime los minutos.');
  const saved = api.ask('una hora y media');
  assert.match(saved.line, /Consultorio Norte/);
  assert.match(saved.line, /90 min/);
  assert.equal(book().places.find((p) => p.name === 'Consultorio Norte').min, 90);
  const again = await api.ask('¿a qué hora tengo que salir?').later;
  assert.match(again, /Sal a las /);
});

test('mis trayectos, y borrar: «borra el trayecto» pide sí o no; «no» lo deja; «sí» lo borra', () => {
  reset();
  api.ask('de aquí a la escuela son 40 minutos');
  assert.match(api.ask('mis trayectos').line, /escuela: 40 min/);
  assert.match(api.ask('borra el trayecto a escuela').line, /¿Borro el trayecto a escuela\? Di sí o no\./);
  assert.match(api.ask('no').line, /Vale, lo dejo como estaba/);
  assert.equal(book().places.length, 1, 'con «no» se queda');
  api.ask('borra el trayecto a escuela');
  assert.match(api.ask('sí').line, /Listo, borré el trayecto a escuela/);
  assert.equal(book().places.length, 0);
  assert.match(api.ask('mis trayectos').line, /Aún no tienes trayectos/);
});

test('activar, desactivar y el tiempo para arreglarse', () => {
  reset();
  assert.match(api.ask('activa el aviso de hora de salir').line, /Listo, te aviso cuándo salir/);
  assert.equal(book().on, true);
  assert.match(api.ask('desactiva el aviso de hora de salir').line, /Vale, apago/);
  assert.equal(book().on, false);
  assert.match(api.ask('tardo 15 minutos en prepararme').line, /15 min para arreglarte/);
  assert.equal(book().prep, 15);
  assert.equal(api.ask('tardo 500 minutos en prepararme').line.includes('500'), false, 'nunca más de 60 minutos de arreglarse');
  assert.equal(book().prep, 60);
});

test('un libro dañado no rompe nada: se lee como el de por defecto y se puede volver a escribir', () => {
  reset();
  store.set('capri.leave', '{{{ esto no es json');
  assert.match(api.ask('mis trayectos').line, /Aún no tienes trayectos/);
  assert.match(api.ask('de aquí a la escuela son 40 minutos').line, /escuela/);
  assert.equal(book().places.length, 1);
});

test('con el candado puesto no se lee ni se escribe nada: una sola línea', () => {
  reset();
  api.ask('de aquí a la escuela son 40 minutos');
  const before = store.get('capri.leave');
  locked = true;
  try {
    assert.equal(api.ask('mis trayectos').line, 'Estoy bloqueada.');
    assert.equal(api.ask('de aquí a Casa son 20 minutos').line, 'Estoy bloqueada.');
    assert.equal(api.ask('activa el aviso de hora de salir').line, 'Estoy bloqueada.');
  } finally {
    locked = false;
  }
  assert.equal(store.get('capri.leave'), before, 'lo guardado no cambia');
});

test('lo que no es de aquí da null (la alarma, el recordatorio, la hora, un hábito)', () => {
  reset();
  for (const t of ['pon una alarma a las 7', 'qué hora es', 'recuérdame tomar agua a las 8', 'tomé un vaso de agua', 'ya lo hice']) {
    assert.equal(api.ask(t), null, t);
  }
});

test('todayPlans: las citas de hoy con su plan (sin plan, sin trayecto guardado)', async () => {
  reset();
  api.ask('de aquí a la escuela son 40 minutos en coche');
  seedAgenda([own('e1', 'Clase en Escuela', WED10), own('e2', 'Reunión con Ana', WED10 + 60 * MIN)]);
  const rows = await api.todayPlans(at(2026, 3, 11, 8, 0));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].plan.travelMin, 55, 'miércoles a las 9:15 de salida: en hora pico');
  assert.equal(rows[1].plan, null);
  assert.deepEqual(api.list().map((p) => p.name), ['escuela']);
});

test('el aviso «es hora de salir»: se crea, se re-calcula al mover la cita, y se quita al borrarla o al apagar el aviso', async () => {
  reset();
  // (the trip is said before reminders.js exists: a saved trip asks for a reconcile of its own, against today's clock)
  api.ask('de aquí a la escuela son 40 minutos en coche');
  const rem = fakeReminders();
  globalThis.window.dev = { reminders: rem };
  try {
    const ajeno = { id: 'ajeno', at: TUE20 + 60 * MIN, text: 'Pastilla', made: 0 };
    rem.list = [ajeno];
    // lo que se guarda en el libro, sin pasar por ask (que también reconciliaría con la fecha de hoy)
    const b = { ...C.readBook(store.get('capri.leave')), on: true, lead: 5 };
    store.set('capri.leave', JSON.stringify(b));
    seedAgenda([own('e1', 'Clase en Escuela', WED10)]);
    await api.reconcile(TUE20);
    const mine = rem.list.filter((r) => r.leave);
    assert.equal(mine.length, 1, 'un aviso para la cita');
    const planNow = C.plan(own('e1', 'Clase en Escuela', WED10), b, TUE20);
    assert.equal(mine[0].at, planNow.leaveAt - 5 * MIN, 'a la hora de salir menos el aviso de antelación');
    assert.equal(mine[0].leave, 'own:e1');
    assert.match(mine[0].text, /^🚪 Es hora de salir para Clase en Escuela \(≈ 55 min de camino\)$/);
    assert.ok(rem.list.includes(ajeno), 'los recordatorios de otros no se tocan');

    // la cita se mueve a las 11:00: el mismo aviso, con otra hora
    seedAgenda([own('e1', 'Clase en Escuela', WED10 + 60 * MIN)]);
    await api.reconcile(TUE20);
    const moved = rem.list.filter((r) => r.leave);
    assert.equal(moved.length, 1);
    assert.equal(moved[0].id, mine[0].id, 'se re-calcula el mismo, no se crea otro');
    assert.ok(moved[0].at > mine[0].at);

    // la cita se borra: su aviso se va
    seedAgenda([]);
    await api.reconcile(TUE20);
    assert.equal(rem.list.filter((r) => r.leave).length, 0);
    assert.ok(rem.list.includes(ajeno));

    // vuelve la cita, pero el aviso está apagado: no hay aviso
    seedAgenda([own('e1', 'Clase en Escuela', WED10)]);
    store.set('capri.leave', JSON.stringify({ ...b, on: false }));
    await api.reconcile(TUE20);
    assert.equal(rem.list.filter((r) => r.leave).length, 0, 'con el aviso apagado no se crea');

    // una cita sin lugar no tiene aviso nunca
    store.set('capri.leave', JSON.stringify({ ...b, on: true }));
    seedAgenda([own('e2', 'Reunión con Ana', WED10)]);
    await api.reconcile(TUE20);
    assert.equal(rem.list.filter((r) => r.leave).length, 0, 'sin plan, sin aviso');
  } finally {
    delete globalThis.window.dev;
  }
});

test('reconcile sin reminders.js (la PC o al arrancar): no hace nada y no lanza', async () => {
  reset();
  delete globalThis.window.dev;
  assert.equal(await api.reconcile(TUE20), 0);
});
