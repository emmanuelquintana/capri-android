// Su cuarto, clima y desbloqueos (1.18), de punta a punta con una Capri falsa (room.js): la ropa del clima se pone y se devuelve,
// solo si lo prendiste; lo desbloqueado se avisa una sola vez; las horas tranquilas la callan; lo que se dice en el chat.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
globalThis.CAPRI_NATIVE_LOG = [];
globalThis.window = { CapriNative: { invoke: (id, m, a) => globalThis.CAPRI_NATIVE_LOG.push([m, JSON.parse(a)]) }, dev: {} };
globalThis.document = { hidden: false };

const A = '../../app/src/main/assets/android/';
const { room, loadState, saveState } = await import(A + 'room.js');
const { KEY, makeState } = await import(A + 'room-core.js');

function stage({ days = 0, outfits = ['default', 'invierno', 'chaqueta'], things = [] } = {}) {
  const says = [];
  const dev = window.dev;
  let look = { outfit: 'default', things: ['halo'] };
  const wears = [];
  dev.capri = { hidden: false, stowed: false, dormant: false, perform() {} };
  dev.chat = { open: false, turn: null };
  dev.panel = { current: null, say: (x) => says.push(x) };
  dev.moments = { daysTogether: () => days };
  dev.wardrobe = { isOpen: false, look: () => look, available: () => outfits, has: (id) => things.includes(id.replace('acc-', '')), wear: (p) => { wears.push(p); look = { ...look, ...p }; } };
  return { says, wears, look: () => look, setLook: (l) => { look = l; } };
}
const reset = () => { for (const k of Object.keys(store)) delete store[k]; globalThis.CAPRI_NATIVE_LOG.length = 0; };
const COLD = { code: 0, t: 8, a: 5, p: 0 };
const MILD = { code: 0, t: 22, a: 22, p: 0 };
const mk = (weather) => room({ lang: () => 'es', cfg: () => ({}), weather: async () => weather.now });

test('apagado de inicio: no mira el clima ni cambia su ropa', async () => {
  reset();
  const s = stage();
  const w = { now: COLD };
  const r = mk(w);
  assert.equal(await r.weatherCheck(), 'off');
  assert.deepEqual(s.wears, []);
});

test('prendido: frío → abrigo; al pasar → su ropa de siempre y sus cosas intactas, y avisa las dos veces', async () => {
  reset();
  const s = stage();
  const w = { now: COLD };
  const r = mk(w);
  r.setWeather(true);
  assert.equal(loadState().weatherOn, true);
  assert.equal(await r.weatherCheck({ force: true }), 'wear:cold');
  assert.deepEqual(s.look(), { outfit: 'invierno', things: ['halo'] });
  assert.match(s.says.at(-1).line, /frío/);
  assert.equal(loadState().swap.outfit, 'default');
  assert.equal(await r.weatherCheck({ force: true }), 'same', 'no se vuelve a poner ni a avisar');
  assert.equal(s.says.length, 1);
  w.now = MILD;
  assert.equal(await r.weatherCheck({ force: true }), 'back');
  assert.deepEqual(s.look(), { outfit: 'default', things: ['halo'] });
  assert.equal(loadState().swap, null);
  assert.match(s.says.at(-1).line, /ropa de siempre/);
});

test('si cambiaste tú su ropa mientras hacía frío, no se la quita ni la vuelve a cambiar', async () => {
  reset();
  const s = stage();
  const w = { now: COLD };
  const r = mk(w);
  r.setWeather(true);
  await r.weatherCheck({ force: true });
  s.setLook({ outfit: 'kimono', things: ['halo'] });
  w.now = MILD;
  assert.equal(await r.weatherCheck({ force: true }), 'cleared');
  assert.equal(s.look().outfit, 'kimono');
  assert.equal(s.wears.length, 1);
});

test('sin conexión: no se queda atrapada con el abrigo más de unas horas', async () => {
  reset();
  const s = stage();
  const w = { now: COLD };
  const r = mk(w);
  r.setWeather(true);
  await r.weatherCheck({ force: true });
  w.now = null;
  assert.equal(await r.weatherCheck({ force: true }), 'none');
  saveState({ ...loadState(), swap: { ...loadState().swap, at: Date.now() - 4 * 3600000 } });
  assert.equal(await r.weatherCheck({ force: true }), 'back');
  assert.equal(s.look().outfit, 'default');
});

test('apagarlo devuelve su ropa en la siguiente revisión', async () => {
  reset();
  const s = stage();
  const w = { now: COLD };
  const r = mk(w);
  r.setWeather(true);
  await r.weatherCheck({ force: true });
  localStorage.setItem(KEY, JSON.stringify({ ...loadState(), weatherOn: false })); // (la página lo apaga)
  assert.equal(await r.weatherCheck(), 'back');
  assert.equal(s.look().outfit, 'default');
});

test('quieta: en una llamada, el chat o con el vestuario abierto no se cambia sola', async () => {
  reset();
  const s = stage();
  const r = mk({ now: COLD });
  r.setWeather(true);
  window.dev.chat.open = true;
  assert.equal(await r.weatherCheck(), 'quiet');
  window.dev.chat.open = false;
  window.dev.wardrobe.isOpen = true;
  assert.equal(await r.weatherCheck(), 'quiet');
  assert.deepEqual(s.wears, []);
});

test('lo que se abre con los días se avisa una vez, y las horas tranquilas esperan', () => {
  reset();
  const s = stage({ days: 8 });
  const r = mk({ now: MILD });
  window.dev.chat.open = true;
  assert.equal(r.check(), null);
  window.dev.chat.open = false;
  assert.deepEqual(r.check(), ['poster-city', 'lamp-pink', 'rug-pink']);
  assert.equal(s.says.length, 1);
  assert.match(s.says[0].line, /Póster de la ciudad, Lámpara rosa/);
  assert.equal(r.check(), null, 'ya lo avisó');
  window.dev.moments.daysTogether = () => 12;
  assert.deepEqual(r.check(), ['clock', 'cactus', 'plush-heart']);
});

test('lo que dice en el chat: abre su cuarto, cuenta lo que sigue y prende el clima', () => {
  reset();
  stage({ days: 12 });
  const r = mk({ now: MILD });
  const open = r.ask('muéstrame tu cuarto');
  assert.match(open.line, /mi cuarto/);
  assert.deepEqual(globalThis.CAPRI_NATIVE_LOG.at(-1).slice(0, 2), ['page:open', { page: 'room' }]);
  assert.match(r.ask('qué me falta desbloquear').line, /12 días.*Amigas.*Póster de la luna.*2 días/);
  assert.equal(r.ask('¿qué clima hace hoy?'), null);
  assert.match(r.ask('vístete según el clima').line, /nombre de tu ciudad/);
  assert.equal(loadState().weatherOn, true);
  r.ask('ya no te vistas según el clima');
  assert.equal(loadState().weatherOn, false);
  assert.deepEqual(makeState().swap, null);
});

test('el cuarto: los controles viven en una barra fija abajo y Capri no tapa las piezas al tocar', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../../app/src/main/assets/android/room.html', import.meta.url), 'utf8');
  assert.match(html, /\.dock\s*\{[^}]*position:fixed/);
  assert.match(html, /\[data-capri\]\s*\{\s*pointer-events:none/);
  for (const id of ['dock', 'tools', 'editBtn', 'addBtn', 'communityBtn']) assert.match(html, new RegExp(`id="${id}"`));
  assert.ok(html.indexOf('id="dock"') < html.indexOf('id="tools"') && html.indexOf('id="tools"') < html.indexOf('id="editBtn"'));
});
