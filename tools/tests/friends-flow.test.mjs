// Amigos de punta a punta: un código pegado en el chat abre la pantalla, una visita aceptada llega a su overlay, y una visita que la
// encuentra ocupada espera. (El dibujo del visitante necesita pantalla: se prueba en el emulador.)
import test from 'node:test';
import assert from 'node:assert/strict';
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const opened = [];
globalThis.window = { dev: { panel: { say() {} } }, __capriSend: (m, a) => opened.push([m, a]) };
globalThis.document = { hidden: false };
const A = '../../app/src/main/assets/android/';
const core = await import(A + 'friends-core.js');
const st = await import(A + 'friends-store.js');
const { friends } = await import(A + 'friends.js');

test('un código en el chat se guarda para la pantalla y no se manda a la IA', () => {
  const f = friends({ lang: () => 'es' });
  const code = core.makeVisitCode({ me: 0xaabbccdd, nonce: 5 });
  const r = f.ask(`mira esta es mi Capri ${code} ¿la dejas pasar?`);
  assert.equal(r.private, true);
  assert.match(r.line, /código de Capri/);
  assert.equal(st.takeIncoming(), code);
  assert.equal(st.takeIncoming(), '');
  assert.equal(f.ask('hola, ¿cómo estás?'), null);
  assert.equal(f.ask('abre mis amigos').private, true);
  assert.equal(f.ask('mis amigos me visitaron ayer en mi casa nueva'), null);
});

test('la cola: lo que pide la pantalla se vacía una sola vez y una visita ocupada espera', () => {
  const f = friends({ lang: () => 'es' });
  st.pushQueue({ t: 'visit', outfit: 'default', greeting: 1, minutes: 2, name: 'Ana' });
  assert.equal(JSON.parse(store[st.QUEUE]).length, 1);
  f.check(); // she is busy (no overlay here): the visit waits, the queue is empty
  assert.equal(store[st.QUEUE], undefined);
  assert.equal(f.active(), null);
});

test('un reto: la pantalla deja qué jugar y los juegos lo toman una sola vez', () => {
  st.setPlay({ game: 'hack', level: 'hard', seed: 7, nonce: '00000001', mode: 'make' });
  const p = st.takePlay();
  assert.equal(p.game, 'hack');
  assert.equal(st.takePlay(), null);
  st.setPlay({ game: 'hack' });
  assert.equal(st.takePlay(Date.now() + 120000), null); // a hand-off that is old is not played
});

test('el libro se crea con mi número una vez y se conserva', () => {
  const a = st.loadBook();
  assert.ok(a.me > 0);
  assert.equal(st.loadBook().me, a.me);
});

test('quién está de visita: solo mientras dura, y se borra al irse', () => {
  st.setHere({ name: 'Ana', outfit: 'bruja', until: Date.now() + 60000 });
  assert.equal(st.getHere().name, 'Ana');
  assert.equal(st.getHere(Date.now() + 120000), null);
  st.setHere({ name: 'X', outfit: '../x', until: Date.now() + 60000 });
  assert.equal(st.getHere(), null); // an outfit id that is not a plain id is never used for a path
  st.setHere({ name: 'Ana', outfit: 'default', until: Date.now() + 60000 });
  st.clearHere();
  assert.equal(st.getHere(), null);
});
