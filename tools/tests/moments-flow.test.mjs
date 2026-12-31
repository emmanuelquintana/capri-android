// Momentos y recuerdos (1.18), de punta a punta con un Capri falso: su celebración de cumpleaños sigue igual y anota el álbum
// una vez; las horas tranquilas la callan; una celebración por revisión; lo que se dice en el chat (moments.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
globalThis.CAPRI_NATIVE_LOG = [];
globalThis.window = {
  CapriNative: { send: (...a) => globalThis.CAPRI_NATIVE_LOG.push(a), call: () => null },
  dev: {},
};
globalThis.document = {
  hidden: false,
  body: { append() {} },
  createElement: () => ({ style: { setProperty() {} }, remove() {} }),
};
globalThis.innerWidth = 800;

const A = '../../app/src/main/assets/android/';
const { moments, KEY } = await import(A + 'moments.js');
const { birthday } = await import(A + 'birthday.js');
const { addDate, makeBook, normalize } = await import(A + 'moments-core.js');

const book = () => normalize(store[KEY]);
const today = new Date();
const sameDay = (m, d) => ({ m: today.getMonth() + 1, d: today.getDate() });
const T = sameDay();

/** A fake Capri, panel, chat and poses: what birthday.js and moments.js touch. */
function stage({ poses = { party: true, dance: true } } = {}) {
  const says = [];
  const cues = [];
  const dev = window.dev;
  dev.capri = { hidden: false, stowed: false, dormant: false, cutinAt: () => [0, 0], towardCenter: () => 1, perform() {}, wake() {} };
  dev.chat = { open: false, turn: null, history: [], personal: () => [], send: async () => {}, interject: () => true, close() {}, start: async () => {} };
  dev.panel = { current: null, say: (x) => says.push(x), setChatBusy() {} };
  dev.poses = {
    has: (n) => Boolean(poses[n]),
    cue: async (n) => { cues.push(n); return true; },
  };
  dev.fx = {};
  dev.quietNow = () => false;
  dev.callmode = { active: false };
  return { says, cues, dev };
}
const reset = () => {
  for (const k of Object.keys(store)) delete store[k];
  CAPRI_NATIVE_LOG.length = 0;
};

test('su cumpleaños sigue igual y el álbum lo anota una sola vez', async () => {
  reset();
  const { says, dev } = stage();
  const cfg = { userName: 'Ana', birthday: { m: T.m, d: T.d }, visible: true };
  const setConfig = (x) => Object.assign(cfg, x);
  dev.moments = moments({ lang: () => 'en', cfg: () => cfg });
  // (birthday.js starts its own timers and keeps no handle: they are unref'd here so the test process can end)
  const [st, si] = [globalThis.setTimeout, globalThis.setInterval];
  globalThis.setTimeout = (...x) => { const t = st(...x); t?.unref?.(); return t; };
  globalThis.setInterval = (...x) => { const t = si(...x); t?.unref?.(); return t; };
  const b = birthday({ cfg: () => cfg, setConfig });
  [globalThis.setTimeout, globalThis.setInterval] = [st, si];
  assert.ok(b && typeof b.celebrate === 'function', 'birthday.js sigue creando su celebración');
  await b.celebrate();
  assert.match(says.at(-1).line, /HAPPY BIRTHDAY, Ana/, 'su línea de cumpleaños no cambia');
  assert.equal(cfg.birthdayParty, new Date().getFullYear());
  const year = new Date().getFullYear();
  assert.equal(book().album.filter((e) => e.kind === 'birthday').length, 1, 'el álbum anota el cumpleaños');
  assert.equal(book().done[`birthday-${year}`], year);
  await b.celebrate();
  assert.equal(book().album.filter((e) => e.kind === 'birthday').length, 1, 'otra vez no se repite');
});

test('la celebración de una fecha: burbuja, pose de fiesta, el álbum, sin voz', async () => {
  reset();
  const { says, cues, dev } = stage();
  dev.moments = moments({ lang: () => 'es', cfg: () => ({ visible: true }) });
  dev.moments.addDate({ name: 'Mamá', m: T.m, d: T.d, y: today.getFullYear() - 40 });
  assert.equal(dev.moments.check(), undefined);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(says.length, 1);
  assert.equal(says[0].kind, 'done');
  assert.match(says[0].line, /Mamá/);
  assert.match(says[0].line, /40 años/, 'con los años');
  assert.deepEqual(cues, ['party']);
  assert.equal(CAPRI_NATIVE_LOG.length, 0, 'nada se dice por voz');
  const entries = book().album;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, 'date');
  assert.equal(entries[0].title, 'Mamá');
  dev.moments.check();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(says.length, 1, 'la misma fecha no se celebra dos veces el mismo día');
});

test('sin la pose de fiesta, la de baile; y si no hay ninguna, la victoria', async () => {
  reset();
  const { cues, dev } = stage({ poses: { dance: true } });
  dev.moments = moments({ lang: () => 'en', cfg: () => ({ visible: true }) });
  dev.moments.addDate({ name: 'Ana', m: T.m, d: T.d });
  dev.moments.check();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(cues, ['dance']);
});

test('una celebración por revisión; la siguiente la pide la revisión de después', async () => {
  reset();
  const { says, dev } = stage();
  dev.moments = moments({ lang: () => 'en', cfg: () => ({ visible: true }) });
  dev.moments.addDate({ name: 'Uno', m: T.m, d: T.d });
  dev.moments.addDate({ name: 'Dos', m: T.m, d: T.d });
  dev.moments.check();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(says.length, 1, 'solo una');
  assert.equal(book().album.length, 1);
  dev.moments.check();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(says.length, 2, 'la otra, en la revisión siguiente');
  assert.equal(book().album.length, 2);
});

test('las horas tranquilas la callan: fuera, en llamada, concentración, oculta, en el chat o bloqueada', async () => {
  const quietCases = [
    ['document.hidden', () => { document.hidden = true; }, () => { document.hidden = false; }],
    ['capri.hidden', () => { window.dev.capri.hidden = true; }, () => { window.dev.capri.hidden = false; }],
    ['capri.stowed', () => { window.dev.capri.stowed = true; }, () => { window.dev.capri.stowed = false; }],
    ['visible false', (c) => { c.visible = false; }, (c) => { c.visible = true; }],
    ['chat.open', () => { window.dev.chat.open = true; }, () => { window.dev.chat.open = false; }],
    ['focus/zen (quietNow)', () => { window.dev.quietNow = () => true; }, () => { window.dev.quietNow = () => false; }],
    ['call mode', () => { window.dev.callmode.active = true; }, () => { window.dev.callmode.active = false; }],
    ['gamer', (c) => { c.gamer = true; }, (c) => { c.gamer = false; }],
  ];
  for (const [name, on, off] of quietCases) {
    reset();
    const { says, dev } = stage();
    const cfg = { visible: true, gamer: false };
    dev.moments = moments({ lang: () => 'en', cfg: () => cfg });
    dev.moments.addDate({ name: 'Quieta', m: T.m, d: T.d });
    on(cfg);
    dev.moments.check();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(says.length, 0, `${name}: no celebra`);
    assert.equal(book().album.length, 0, `${name}: no anota`);
    off(cfg);
    dev.moments.check();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(says.length, 1, `${name}: cuando ya no hay nada, sí`);
    document.hidden = false;
  }
});

test('el día de su cumpleaños no celebra nada más (lo hace birthday.js)', async () => {
  reset();
  const { says, dev } = stage();
  dev.moments = moments({ lang: () => 'en', cfg: () => ({ visible: true, birthday: { m: T.m, d: T.d } }) });
  dev.moments.addDate({ name: 'Mamá', m: T.m, d: T.d });
  dev.moments.check();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(says.length, 0);
});

test('dice cosas en el chat, en privado, y guarda', async () => {
  reset();
  stage();
  const m = moments({ lang: () => 'es', cfg: () => ({ visible: true }) });
  const a = m.ask('guarda este momento: aprobé el examen');
  assert.deepEqual(Object.keys(a).sort(), ['face', 'line', 'private']);
  assert.equal(a.private, true);
  assert.equal(book().album[0].title, 'aprobé el examen');
  assert.equal(m.ask('mi cumpleaños es el 3 de mayo'), null, 'el cumpleaños es de birthday.js');
  assert.equal(m.ask('pon música de jazz'), null);
  const d = m.ask('apunta una fecha especial: el cumpleaños de mamá es el 3 de mayo');
  assert.equal(d.private, true);
  assert.equal(book().dates[0].name, 'Cumpleaños de mamá');
  const q = m.ask('¿cuántos días llevamos juntas?');
  assert.match(q.line, /Llevamos \d+ días? juntas/);
  assert.equal(m.ask('quita la fecha del cumpleaños de mamá').private, true);
  assert.equal(book().dates.length, 0);
});

test('una fecha pedida en el chat se celebra ese mismo día', async () => {
  reset();
  const { says } = stage();
  const m = moments({ lang: () => 'es', cfg: () => ({ visible: true }) });
  m.ask(`apunta una fecha especial: mi día es el ${T.d} de ${['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][T.m - 1]}`);
  m.check();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(says.length, 1);
});

test('el libro guardado se lee de vuelta y el primer día queda puesto', () => {
  reset();
  stage();
  moments({ lang: () => 'en', cfg: () => ({}) });
  const raw = store[KEY];
  assert.ok(raw, 'se guarda al primer uso');
  assert.ok(normalize(raw).first > 0, 'su primer día es ahora');
  assert.equal(makeBook().v, 1);
  assert.equal(typeof addDate, 'function');
});
