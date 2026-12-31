// «Widgets a tu medida» (1.18) de punta a punta con un localStorage, un puente y una IA falsos (widgets.js + widgets-core.js).
// Lo que se prueba: la IA buena, la IA basura (una reparación, luego palabras clave), sin IA, una IA hostil, «sí» para fijarlo,
// la pantalla que no deja fijarlo, editar, borrar, el tope de 12, lo que se manda al puente, y que a la IA solo va la frase.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
const mem = {};
const calls = []; // { method, args, sent } everything sent over the bridge
let pinReply = { ok: true, supported: true };

globalThis.window = {};
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
window.CapriNative = {
  invoke(id, method, json) {
    const args = JSON.parse(json);
    calls.push({ method, args, sent: id === '' });
    if (id === '') return; // send(): nobody waits
    const res = method === 'widget:pin' ? pinReply : null;
    setImmediate(() => window.__capri.reply(id, true, JSON.stringify(res)));
  },
};

const { widgets } = await import('../../app/src/main/assets/android/widgets.js');
const core = await import('../../app/src/main/assets/android/widgets-core.js');

const ai = { on: true, replies: [], sent: [] };
window.host = {
  chatStatus: async () => ({ ok: ai.on }),
  chatSend: async (req) => { ai.sent.push(req); return ai.replies.shift() ?? { ok: false, error: 'no more' }; },
};

const AI_OK = JSON.stringify({ v: 1, name: 'Mi día', size: 'm', theme: 'rosa', accent: null, face: true, rows: [{ m: 'clock' }, { m: 'battery' }, { m: 'line' }], buttons: ['talk', 'look'], unsupported: [] });
const AI_OK_L = JSON.stringify({ v: 1, name: 'Mi día', size: 'l', theme: 'rosa', accent: null, face: true, rows: [{ m: 'clock' }, { m: 'battery' }, { m: 'line' }], buttons: ['talk', 'look'], unsupported: [] });
const GARBAGE = 'lo siento, no puedo hacer eso en JSON';

function setup({ lang = 'es', aiOn = true, replies = [] } = {}) {
  store.clear();
  for (const k of Object.keys(mem)) delete mem[k];
  calls.length = 0;
  ai.on = aiOn;
  ai.replies = replies.map((r) => (typeof r === 'string' ? { ok: true, text: r } : r));
  ai.sent = [];
  pinReply = { ok: true, supported: true };
  const dev = { brain: { lang }, capri: { pulse() {} }, panel: { say() {} } };
  const W = widgets(dev, { readMemory: () => mem, saveMemory: (p) => Object.assign(mem, p) });
  return { W, dev };
}
const syncs = () => calls.filter((c) => c.method === 'widget:sync');
const book = () => JSON.parse(store.get('capri.widgets') || '{"v":1,"designs":[]}');
const MAKE = 'hazme un widget con la hora y la batería en rosa';

async function makeIt(W, said = MAKE) {
  const w = W.asked(said);
  assert.ok(w, 'the make sentence is understood');
  return W.run(w);
}

test('la IA buena: diseña, guarda aquí y en la cuenta, avisa al puente y pregunta si lo pone', async () => {
  const { W } = setup({ replies: [AI_OK] });
  const r = await makeIt(W);
  assert.equal(r.line, 'Listo, hice «Mi día» (hora, batería y frase en rosa, mediano). ¿Lo pongo en tu pantalla?');
  assert.equal(r.face, 'smug');
  const b = book();
  assert.equal(b.designs.length, 1);
  assert.match(b.designs[0].id, /^w_[a-z0-9]{6}$/);
  assert.equal(b.designs[0].theme, 'rosa');
  assert.deepEqual(mem.widgets, b); // the account copy
  const last = syncs().at(-1);
  assert.equal(last.args.designs.length, 1);
  assert.equal(last.args.designs[0].bg, core.THEMES.rosa.bg); // colors already resolved for Kotlin
  assert.equal(last.args.designs[0].name, 'Mi día');
  assert.equal(ai.sent.length, 1, 'one AI call when the first answer is good');
});

test('el puente recibe widget:sync al empezar (aunque no haya nada) y en cada cambio', async () => {
  const { W } = setup({ replies: [AI_OK] });
  assert.equal(syncs().length, 1);
  assert.deepEqual(syncs()[0].args.designs, []);
  await makeIt(W);
  assert.equal(syncs().length, 2);
  assert.equal(syncs()[1].args.designs[0].rows.length, 3);
});

test('IA basura: una ronda de reparación, y si la segunda sirve, se usa', async () => {
  const { W } = setup({ replies: [GARBAGE, AI_OK] });
  const r = await makeIt(W);
  assert.match(r.line, /^Listo, hice «Mi día»/);
  assert.equal(ai.sent.length, 2);
  assert.match(ai.sent[1].messages[0].content, /Fix the Capri widget JSON/);
  assert.match(ai.sent[1].messages[1].content, /not a JSON object/); // the problems list goes in the user message
});

test('IA basura dos veces: palabras clave, y lo dice', async () => {
  const { W } = setup({ replies: [GARBAGE, GARBAGE] });
  const r = await makeIt(W);
  assert.match(r.line, /^La IA no me dio un diseño que pueda usar, así que lo armé con palabras clave\. Puede no quedar exacto\./);
  assert.match(r.line, /«Mi día»/);
  assert.equal(ai.sent.length, 2);
  const d = book().designs[0];
  assert.deepEqual(d.rows.map((x) => x.m), ['clock', 'battery']); // "hora" and "batería" from the sentence
  assert.equal(d.theme, 'rosa');
});

test('sin IA conectada: palabras clave y la frase de «sin IA»; no se llama a la IA', async () => {
  const { W } = setup({ aiOn: false });
  const r = await makeIt(W);
  assert.match(r.line, /^No tengo una IA conectada, así que lo armé con palabras clave\. Puede no quedar exacto\. Listo, hice/);
  assert.equal(ai.sent.length, 0);
  assert.equal(book().designs.length, 1);
});

test('la IA no responde (sin respuesta): palabras clave con su frase', async () => {
  const { W } = setup({ replies: [{ ok: false, error: 'boom' }] });
  const r = await makeIt(W);
  assert.match(r.line, /^Mi IA no respondió a tiempo/);
  assert.equal(book().designs.length, 1);
});

test('IA hostil: enlaces, etiquetas, módulos inventados y claves raras no llegan al diseño', async () => {
  const hostile = '{"v":1,"name":"<img src=x onerror=alert(1)> https://evil.example/x","size":"m","theme":"rosa","accent":"#FFFFFF",'
    + '"face":"yes","rows":[{"m":"clock"},{"m":"text","text":"ve a javascript:alert(1)"},{"m":"script"},{"m":"clock"}],'
    + '"buttons":["talk","app","hack","talk"],"unsupported":["clima","<b>pasos</b>"],"__proto__":{"polluted":true},"extra":"x"}';
  const { W } = setup({ replies: [hostile] });
  const r = await makeIt(W);
  const raw = store.get('capri.widgets');
  assert.ok(!/<|>|javascript|https?:|evil/i.test(raw), `no tags or links saved: ${raw}`);
  assert.equal(Object.prototype.polluted, undefined);
  const d = book().designs[0];
  assert.ok(d.rows.every((x) => core.MODULES.includes(x.m)));
  assert.deepEqual(d.rows.map((x) => x.m), ['clock', 'text']);
  assert.deepEqual(d.buttons, ['talk', 'app']);
  assert.equal(d.face, true); // "yes" is not a boolean: the default
  assert.match(r.line, /No puedo mostrar clima y pasos todavía\./);
  assert.match(r.line, /Algunas cosas no caben en un widget así/);
  assert.ok(!/extra|polluted/.test(raw));
});

test('«sí» después de hacerlo lo fija en la pantalla (widget:pin con el id)', async () => {
  const { W } = setup({ replies: [AI_OK] });
  await makeIt(W);
  const id = book().designs[0].id;
  const yes = W.asked('sí');
  assert.deepEqual(yes, { kind: 'widgets', parsed: { kind: 'pin-yes' } });
  const r = await W.run(yes);
  assert.equal(r.line, 'Listo, ya lo puse en tu pantalla.');
  const pin = calls.find((c) => c.method === 'widget:pin');
  assert.deepEqual(pin.args, { id });
  assert.equal(W.asked('sí'), null, 'the pending yes is used once');
});

test('la pantalla no deja fijarlo: los pasos a mano', async () => {
  const { W } = setup({ replies: [AI_OK] });
  await makeIt(W);
  pinReply = { ok: false, supported: false };
  const r = await W.run(W.asked('sí'));
  assert.match(r.line, /Mantén pulsada la pantalla de inicio › Widgets › Capri › «Widget a tu medida»/);
  assert.equal(r.face, 'look');
});

test('«no» deja el widget guardado, y pasado el minuto un «sí» ya no pone nada', async () => {
  const { W } = setup({ replies: [AI_OK] });
  await makeIt(W);
  const no = await W.run(W.asked('no'));
  assert.match(no.line, /queda guardado en Mis widgets/);
  assert.equal(book().designs.length, 1);
  const realNow = Date.now;
  try {
    const { W: W2 } = setup({ replies: [AI_OK] });
    await makeIt(W2);
    Date.now = () => realNow() + 61 * 1000;
    assert.equal(W2.asked('sí'), null);
  } finally {
    Date.now = realNow;
  }
});

test('editar con la IA: «hazlo más grande» cambia el mismo diseño (el id se queda) y manda el diseño anterior', async () => {
  const { W } = setup({ replies: [AI_OK, AI_OK_L] });
  await makeIt(W);
  const id = book().designs[0].id;
  const want = W.asked('hazlo más grande');
  assert.equal(want.parsed.kind, 'edit');
  const r = await W.run(want);
  assert.match(r.line, /^Listo, «Mi día» ahora es hora, batería y frase en rosa, grande\./);
  const b = book();
  assert.equal(b.designs.length, 1);
  assert.equal(b.designs[0].id, id);
  assert.equal(b.designs[0].size, 'l');
  assert.match(ai.sent[1].messages[1].content, /Current design/); // the design it changes is sent with the sentence
});

test('editar sin IA: «hazlo más grande», «ponle rosa»… se aplican lo que dice la frase; «quítale la batería» quita la fila', async () => {
  const { W } = setup({ aiOn: false });
  await makeIt(W, 'hazme un widget con la hora y la batería'); // cyber, medium, clock + battery
  assert.equal(book().designs[0].size, 'm');
  await W.run(W.asked('hazlo más grande'));
  assert.equal(book().designs[0].size, 'l');
  await W.run(W.asked('ponle rosa'));
  assert.equal(book().designs[0].theme, 'rosa');
  const r = await W.run(W.asked('quítale la batería'));
  assert.match(r.line, /Listo, «Mi día» ahora es hora en rosa, grande\. Si ya lo tienes en tu pantalla, se actualiza solo\./);
  assert.deepEqual(book().designs[0].rows.map((x) => x.m), ['clock']);
});

test('editar sin nada reciente: pregunta cuál', async () => {
  const { W } = setup({ replies: [AI_OK] });
  const r = await W.run({ kind: 'widgets', parsed: { kind: 'edit', idea: 'hazlo más grande' } });
  assert.match(r.line, /No sé a cuál widget te refieres/);
  assert.equal(ai.sent.length, 0);
});

test('borrar por nombre: sin preguntar, con el aviso de quitarlo a mano, y widget:remove', async () => {
  const { W } = setup({ replies: [AI_OK] });
  await makeIt(W);
  const id = book().designs[0].id;
  const want = W.asked('borra mi widget Mi día');
  assert.equal(want.parsed.kind, 'delete');
  const r = await W.run(want);
  assert.equal(r.line, 'Listo, borré «Mi día». Si lo tenías en tu pantalla, quítalo a mano.');
  assert.equal(book().designs.length, 0);
  assert.deepEqual(calls.find((c) => c.method === 'widget:remove').args, { id });
  assert.equal(syncs().at(-1).args.designs.length, 0);
});

test('borrar uno que no existe, o sin nombre con varios: lo dice y no borra nada', async () => {
  const { W } = setup({ replies: [AI_OK] });
  await makeIt(W);
  const none = await W.run(W.asked('borra mi widget Cumpleaños'));
  assert.match(none.line, /No encuentro ningún widget que se llame «Cumpleaños»/);
  assert.equal(book().designs.length, 1);
  const r = await W.run({ kind: 'widgets', parsed: { kind: 'delete', name: '' } });
  assert.equal(book().designs.length, 0, 'one widget and no name: that one');
  assert.match(r.line, /borré «Mi día»/);
});

test('poner uno por nombre («ponlo en mi pantalla» con el reciente, o por nombre) va al mismo puente', async () => {
  const { W } = setup({ replies: [AI_OK] });
  await makeIt(W);
  const id = book().designs[0].id;
  const want = W.asked('ponlo en mi pantalla');
  assert.equal(want.parsed.kind, 'pin');
  const r = await W.run(want);
  assert.equal(r.line, 'Listo, ya lo puse en tu pantalla.');
  assert.deepEqual(calls.filter((c) => c.method === 'widget:pin').at(-1).args, { id });
});

test('el tope de 12: no se llama a la IA y lo dice', async () => {
  const { W } = setup({ replies: [AI_OK] });
  let book12 = core.emptyBook();
  for (let i = 0; i < 12; i++) book12 = core.addDesign(book12, { name: `W${i}`, rows: [{ m: 'clock' }] }).book;
  store.set('capri.widgets', JSON.stringify(book12));
  assert.equal(core.readBook(store.get('capri.widgets')).designs.length, 12);
  const r = await makeIt(W, 'hazme un widget con la fecha');
  assert.equal(r.line, 'Ya tienes 12 widgets, que es el máximo. Borra uno si quieres otro.');
  assert.equal(ai.sent.length, 0);
  assert.equal(book().designs.length, 12);
});

test('lo que va a la IA es solo la frase (promptFor): nada de memoria, agenda ni claves', async () => {
  const { W } = setup({ replies: [AI_OK] });
  store.set('capri.lists', JSON.stringify({ lists: { x: { name: 'SECRETO-LISTA' } } }));
  store.set('capri.calendar', JSON.stringify({ events: [{ title: 'SECRETO-AGENDA' }] }));
  Object.assign(mem, { history: [{ role: 'user', content: 'SECRETO-CHAT' }], apiKeys: { openai: 'sk-SECRETO-CLAVE' } });
  await makeIt(W);
  const sent = JSON.stringify(ai.sent);
  assert.ok(!/SECRETO|sk-/.test(sent), 'no memory, agenda, lists or keys in what the AI gets');
  assert.ok(sent.includes('hora y la batería en rosa'), 'the sentence is there');
  for (const req of ai.sent) assert.deepEqual(Object.keys(req).sort(), ['id', 'messages']);
});

test('pedir un widget sin decir cuál: pregunta, y la siguiente frase es la idea', async () => {
  const { W } = setup({ replies: [AI_OK] });
  const r1 = await W.run(W.asked('quiero un widget'));
  assert.equal(r1.line, '¿Qué widget quieres? Dime, por ejemplo: «hora, batería y una frase en rosa».');
  const w = W.asked('la hora y la batería en rosa');
  assert.equal(w.parsed.kind, 'make');
  const r2 = await W.run(w);
  assert.match(r2.line, /^Listo, hice «Mi día»/);
});

test('abre la pantalla de widgets (page:open, sin esperar respuesta)', async () => {
  const { W } = setup();
  const r = await W.run(W.asked('abre mis widgets'));
  assert.equal(r.line, 'Aquí están tus widgets.');
  const open = calls.find((c) => c.method === 'page:open');
  assert.deepEqual(open.args, { page: 'widgets' });
  assert.equal(open.sent, true);
});

test('extraAsk: ask() responde en `later` con el texto; lo que no es de widgets da null', async () => {
  const { W } = setup({ replies: [AI_OK] });
  assert.equal(W.ask('dame la receta del pan'), null);
  const a = W.ask(MAKE);
  assert.equal(a.face, 'look');
  assert.match(await a.later, /^Listo, hice «Mi día»/);
});

test('copia de la cuenta: un diseño que solo tiene la cuenta llega al teléfono; uno de aquí se queda', async () => {
  const { W } = setup({ aiOn: false });
  const other = core.addDesign(core.emptyBook(), { name: 'De otro celular', rows: [{ m: 'date' }] }).spec;
  const here = core.addDesign(core.emptyBook(), { name: 'Aquí', rows: [{ m: 'clock' }] }).spec;
  store.set('capri.widgets', JSON.stringify({ v: 1, designs: [here] }));
  W.restoreRaw({ v: 1, designs: [other, here] });
  assert.deepEqual(book().designs.map((d) => d.name), ['Aquí', 'De otro celular']);
  W.restoreRaw(undefined); // nothing in the account yet: nothing changes
  assert.equal(book().designs.length, 2);
});

test('los textos salen en los 9 idiomas (sin IA: palabras clave), sin huecos ni claves sueltas', async () => {
  const langs = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
  for (const lang of langs) {
    const { W } = setup({ lang, aiOn: false });
    const r = await W.run({ kind: 'widgets', parsed: { kind: 'make', idea: 'clock and battery in pink' } });
    assert.ok(r.line.length > 20, `${lang}: ${r.line}`);
    assert.ok(!/[{}]|undefined|null/.test(r.line), `${lang}: ${r.line}`);
    const pin = await W.run({ kind: 'widgets', parsed: { kind: 'pin-no' } });
    assert.ok(pin.line && !/[{}]/.test(pin.line), `${lang}: ${pin.line}`);
  }
});
