// Encargos completos (1.18), errand.js de punta a punta con dependencias falsas: nada antes del «sí»; los pasos en orden, uno
// tras otro, dentro de un «deshacer»; «no» y cualquier otra cosa no escriben nada; «quita el 2»; un mensaje se pregunta aparte;
// la app bloqueada; sin clima no hay paraguas; sin citas no hay alarma; «para» corta la corrida; un encargo a la vez; 90 s.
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

const { errands } = await import('../../app/src/main/assets/android/errand.js');
const { cmdFor, proposalLines, doneLine } = await import('../../app/src/main/assets/android/errand-core.js');
const { startOfDay, addDays } = await import('../../app/src/main/assets/android/calendar-core.js');

const NOW = new Date(2026, 11, 23, 6, 0).getTime(); // miércoles 23 de diciembre de 2026, 06:00 local
const D0 = startOfDay(NOW);
const D1 = addDays(D0, 1);
const D2 = addDays(D0, 2);
const at = (day, h, m = 0) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(cond, ms = 2000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('no llegó');
    await sleep(3);
  }
}
const ev = (day, h, title, m = 0) => ({ title, at: at(day, h, m), end: at(day, h, m) + 3600000 });

/** Un encargo con sus dependencias falsas: lo que corre, lo que dice el panel y el registro del «deshacer». */
function harness({ events = [], device = [], reminders = [], bills = [], habitsOpen = 0, rain = null, locked = null, extra = [],
  undoOn = true, runDelay = 0, failAlarm = false, lang = 'es' } = {}) {
  const calls = [];
  const says = [];
  const log = []; // el orden: begin, cada corrida, end
  const fakeUndo = {
    begin() { log.push('begin'); return 'T1'; },
    end(t) { log.push(`end:${t}`); return null; },
  };
  let clock = NOW;
  const run = async (cmd) => {
    calls.push(cmd);
    log.push(`run:${cmd}`);
    if (runDelay) await sleep(runDelay);
    if (failAlarm && cmd.startsWith('pon una alarma')) return null;
    return { line: `hecho: ${cmd}`, face: 'smug' };
  };
  const api = errands({
    lang: () => lang,
    run,
    now: () => clock,
    deps: {
      events: async () => events,
      device: async () => device,
      reminders: () => reminders,
      bills: () => bills,
      habitsOpen: () => habitsOpen,
      rain: async () => rain,
      extra: () => extra,
      undo: () => (undoOn ? fakeUndo : undefined),
      panel: () => ({ say: (x) => says.push(x) }),
      locked: () => locked,
      locale: () => 'es-MX',
      gapMs: 0,
    },
  });
  return { api, calls, says, log, setNow: (t) => { clock = t; } };
}

// una cita mañana a las 8 y lluvia (paraguas a las 06:00 y alarma a las 06:30)
const morning = (extra = {}) => harness({ events: [ev(D1, 8, 'Dentista')], rain: { p: 70, max: 12, min: 4 }, ...extra });

test('nada se escribe antes del «sí»: junta el día, lo propone y espera', async () => {
  const h = morning();
  const r = h.api.ask('prepárame para mañana');
  assert.equal(r.private, true);
  assert.equal(r.line, '…');
  assert.equal(h.api.pending, 'proposal');
  const text = await r.later;
  assert.match(text, /Dentista/);
  assert.match(text, /¿Lo hago\?/);
  assert.equal(h.calls.length, 0, 'no corre nada sin el sí');
  assert.equal(h.log.length, 0, 'ni abre el deshacer');
  assert.equal(h.api.pending, 'proposal');
});

test('«sí» corre los pasos en orden, uno tras otro, dentro de un «deshacer»; la alarma lo dice al final', async () => {
  const h = morning();
  await h.api.ask('prepárame para mañana').later;
  const yes = h.api.ask('sí');
  assert.equal(yes.private, true);
  await until(() => h.says.some((s) => /Listo/.test(s.line)));
  const expected = [
    cmdFor({ kind: 'alarm', time: '06:30', day: D1 }, 'es', NOW),
    cmdFor({ kind: 'reminder', text: 'llevar paraguas', time: '06:00', day: D1 }, 'es', NOW),
  ];
  assert.deepEqual(h.calls.slice(0, 2), expected, 'la alarma y luego el paraguas, en ese orden');
  assert.equal(h.log[0], 'begin', 'el deshacer empieza antes del primer paso');
  assert.equal(h.log.at(-1), 'end:T1', 'y termina después del último');
  assert.equal(h.log.filter((x) => x.startsWith('run:')).length, h.calls.length);
  const last = h.says.at(-1).line;
  assert.match(last, /Listo/);
  assert.match(last, /La alarma no la puedo quitar desde aquí/, 'la alarma no se deshace: se dice');
  assert.equal(h.api.pending, null);
});

test('sin deshacer (undo no está) los pasos corren igual', async () => {
  const h = morning({ undoOn: false });
  await h.api.ask('prepárame para mañana').later;
  h.api.ask('sí');
  await until(() => h.says.some((s) => /Listo/.test(s.line)));
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.log.filter((x) => !x.startsWith('run:')), []);
});

test('«no» no escribe nada y dice que lo deja', async () => {
  const h = morning();
  await h.api.ask('prepárame para mañana').later;
  const r = h.api.ask('no');
  assert.match(r.line, /no hago nada/);
  assert.equal(h.api.pending, null);
  await sleep(10);
  assert.equal(h.calls.length, 0);
  assert.equal(h.log.length, 0);
});

test('cualquier otra cosa cancela la propuesta y la frase sigue como cualquier frase (null)', async () => {
  const h = morning();
  await h.api.ask('prepárame para mañana').later;
  assert.equal(h.api.ask('qué hora es'), null);
  assert.equal(h.api.pending, null);
  assert.equal(h.api.ask('sí'), null, 'ya no hay nada que sí');
  assert.equal(h.calls.length, 0);
});

test('«quita el 2» vuelve a mostrar sin ese paso, y el «sí» corre solo los que quedan', async () => {
  const h = morning();
  await h.api.ask('prepárame para mañana').later;
  const shown = h.api.ask('quita el 2');
  assert.match(shown.line, /1\. Alarma/);
  assert.doesNotMatch(shown.line, /paraguas/);
  assert.match(shown.line, /¿Lo hago\?/);
  h.api.ask('sí');
  await until(() => h.says.some((s) => /Listo/.test(s.line)));
  assert.deepEqual(h.calls, [cmdFor({ kind: 'alarm', time: '06:30', day: D1 }, 'es', NOW)]);
});

test('un mensaje (que envía) no corre con el resto: pregunta «¿Preparo el mensaje a…?» y el «sí» lo prepara', async () => {
  const h = harness({ events: [ev(D1, 8, 'Dentista')], extra: [{ kind: 'message', to: 'Ana', text: 'ya voy' }] });
  const shown = await h.api.ask('prepárame para mañana').later;
  assert.match(shown, /Mensaje a Ana/);
  h.api.ask('sí');
  await until(() => h.says.some((s) => /Preparo el mensaje a Ana/.test(s.line)));
  assert.ok(!h.calls.some((c) => c.includes('Ana')), 'el mensaje no corre antes de su propio sí');
  assert.equal(h.api.pending, 'confirm');
  const yes = h.api.ask('sí');
  assert.equal(h.calls.at(-1), cmdFor({ kind: 'message', to: 'Ana', text: 'ya voy' }, 'es', NOW));
  assert.match(await yes.later, /hecho: dile a Ana que ya voy/);
  assert.equal(h.api.pending, null);
});

test('un mensaje con «no» se salta: no se prepara nada de él', async () => {
  const h = harness({ events: [ev(D1, 8, 'Dentista')], extra: [{ kind: 'message', to: 'Ana', text: 'ya voy' }] });
  await h.api.ask('prepárame para mañana').later;
  h.api.ask('sí');
  await until(() => h.api.pending === 'confirm');
  const r = h.api.ask('no');
  assert.ok(r, 'responde');
  assert.equal(h.calls.some((c) => c.includes('Ana')), false);
  assert.equal(h.api.pending, null);
});

test('la app bloqueada: lo dice la línea del candado y no hace nada', () => {
  const h = harness({ events: [ev(D1, 8, 'Dentista')], locked: 'Estoy bloqueada.' });
  const r = h.api.ask('prepárame para mañana');
  assert.equal(r.line, 'Estoy bloqueada.');
  assert.equal(h.api.pending, null);
  assert.equal(h.api.ask('sí'), null);
  assert.equal(h.calls.length, 0);
});

test('sin clima (null) no hay paraguas; la alarma sí, porque hay cita', async () => {
  const h = harness({ events: [ev(D1, 10, 'Junta')], rain: null });
  const text = await h.api.ask('prepárame para mañana').later;
  assert.match(text, /Alarma a las 08:30/);
  assert.doesNotMatch(text, /paraguas/);
});

test('sin citas no hay alarma', async () => {
  const h = harness({ events: [], rain: { p: 80, max: 9, min: 2 } });
  const text = await h.api.ask('prepárame para mañana').later;
  assert.doesNotMatch(text, /Alarma/);
  assert.match(text, /paraguas/, 'el paraguas sí, porque llueve');
});

test('un día sin nada: lo dice y no queda nada esperando', async () => {
  const h = harness({ events: [], rain: null });
  const text = await h.api.ask('prepárame para mañana').later;
  assert.match(text, /no veo nada que preparar/);
  assert.equal(h.api.pending, null);
});

test('con hábitos abiertos pero sin pasos: lo dice y no propone nada', async () => {
  const h = harness({ events: [], rain: null, habitsOpen: 2 });
  const text = await h.api.ask('prepárame para mañana').later;
  assert.match(text, /Hábitos por cumplir: 2/);
  assert.match(text, /No tengo pasos que proponer/);
});

test('«para» durante la corrida la corta después del paso que está haciendo', async () => {
  const h = morning({ runDelay: 40 });
  await h.api.ask('prepárame para mañana').later;
  h.api.ask('sí');
  await until(() => h.calls.length === 1);
  const stop = h.api.ask('para');
  assert.match(stop.line, /Paré/);
  await sleep(120);
  assert.equal(h.calls.length, 1, 'el segundo paso no llegó a correr');
});

test('un encargo a la vez: mientras corre, otro encargo recibe la línea de ocupada', async () => {
  const h = morning({ runDelay: 40 });
  await h.api.ask('prepárame para mañana').later;
  h.api.ask('sí');
  await until(() => h.calls.length === 1);
  const busy = h.api.ask('prepárame para hoy');
  assert.match(busy.line, /otro encargo/);
  h.api.ask('para');
  await sleep(120);
});

test('el «sí» dura 90 segundos: pasado el tiempo, no vale', async () => {
  const h = morning();
  await h.api.ask('prepárame para mañana').later;
  h.setNow(NOW + 91 * 1000);
  assert.equal(h.api.ask('sí'), null);
  assert.equal(h.api.pending, null);
  assert.equal(h.calls.length, 0);
});

test('un paso que falla se dice y los demás siguen; la línea final lo cuenta', async () => {
  const h = morning({ failAlarm: true });
  await h.api.ask('prepárame para mañana').later;
  h.api.ask('sí');
  await until(() => h.says.some((s) => /Hice 1 de 2/.test(s.line)));
  assert.ok(h.says.some((s) => /No pude: Alarma/.test(s.line)));
  assert.equal(h.calls.length, 2, 'el paraguas corrió igual');
  assert.match(h.says.at(-1).line, /No pude con: Alarma a las 06:30/);
});

test('la propuesta incluye el plan del día cuando hay dos o más citas', async () => {
  const h = harness({ events: [ev(D1, 9, 'Junta'), ev(D1, 13, 'Comida')], rain: null });
  const text = await h.api.ask('prepárame para mañana').later;
  assert.match(text, /Junta/);
  assert.match(text, /Comida/);
});

test('el texto de la propuesta no pasa de doce líneas (con los pasos y la pregunta)', async () => {
  const many = Array.from({ length: 6 }, (_, i) => ev(D1, 8 + i, `Cita ${i}`));
  const h = harness({ events: many, rain: { p: 90, max: 9, min: 2 }, habitsOpen: 3 });
  const text = await h.api.ask('prepárame para mañana').later;
  assert.ok(text.split('\n').length <= 12);
  assert.match(text.split('\n').at(-1), /¿Lo hago\?/);
});

test('un día sin nada: el «sí» no abre ningún deshacer', async () => {
  const h = harness({ events: [] });
  await h.api.ask('prepárame para mañana').later;
  h.api.ask('sí');
  await sleep(5);
  assert.equal(h.log.length, 0);
});

test('quitar todos los pasos cancela la propuesta: no corre nada', async () => {
  const h = morning();
  await h.api.ask('prepárame para mañana').later;
  const r = h.api.ask('quita el 1 y el 2');
  assert.match(r.line, /Vale, no hago nada/);
  assert.equal(h.calls.length, 0);
  assert.equal(h.api.pending, null);
});

test('proposalLines y doneLine siguen disponibles para la pantalla (no se rompen con los datos de la prueba)', () => {
  const e = { day: D1, facts: { eventsCount: 1, firstEvent: { title: 'X', at: at(D1, 8) }, rain: null, billsDue: [], habitsOpen: 0 }, steps: [] };
  assert.ok(proposalLines('es', 'es-MX', e, NOW).length > 0);
  assert.match(doneLine('es', e, 2, NOW), /Listo/);
});
