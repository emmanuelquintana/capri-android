// Estudiar y preparar trabajos (1.18), school.js de punta a punta con dependencias falsas: tarjetas (hacer y repasar por voz),
// tutora, ensayo, entrevista y proyecto (solo con «sí» va a la agenda); app bloqueada y sin IA no empiezan; nada va al chat.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.document = { createElement: () => ({}), body: { append() {} } };
const sent = [];
globalThis.CapriNative = {
  locked: () => false,
  lockLine: () => 'Estoy bloqueada.',
  invoke(id, method, json) {
    const args = JSON.parse(json);
    sent.push({ id, method, args });
    if (id) queueMicrotask(() => window.__capri.reply(id, true, 'null'));
    if (method === 'voice:say') setTimeout(() => window.__capri.emit('voice:event', JSON.stringify({ id: args.id, state: 'VOICE_FINISHED' })), 0);
  },
};
const { school } = await import('../../app/src/main/assets/android/school.js');
const K = await import('../../app/src/main/assets/android/school-core.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(cond, ms = 2000) { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error('no llegó'); await sleep(3); } }
const voices = () => sent.filter((s) => s.method === 'voice:say').map((s) => s.args.text);
const listens = () => sent.filter((s) => s.method === 'practice:listen').map((s) => s.args);

const olds = [];
function harness({ ai = [], aiOk = true, locked = false, doc = null, notes = null } = {}) {
  for (const o of olds.splice(0)) o.heard('terminar').catch(() => {});
  sent.length = 0;
  store.clear();
  let clock = new Date(2026, 11, 26, 10).getTime();
  const timers = [];
  window.CapriNative.locked = () => locked;
  const remembered = { n: 0 };
  window.host = { chatStatus: async () => ({ ok: aiOk }), chatSend: async () => ({ ok: true, text: ai.shift() ?? '' }) };
  window.dev = { panel: { say() {} }, chat: { open: false, persona: () => 'Eres Capri.', remember: () => { remembered.n += 1; } } };
  const events = [];
  const aiCalls = [];
  const timer = {
    after: (fn, ms) => { const h = { fn, ms, kind: 'after', dead: false }; timers.push(h); return h; },
    every: (fn, ms) => { const h = { fn, ms, kind: 'every', dead: false }; timers.push(h); return h; },
    clear: (h) => { if (h) h.dead = true; },
  };
  const s = school({
    lang: () => 'es', now: () => clock,
    deps: { timer, source: { doc: () => doc, notes: () => notes }, addEvents: (e) => events.push(...e), ai: aiOk ? async (m) => { aiCalls.push(m); return { ok: true, text: ai.shift() ?? '' }; } : undefined },
  });
  olds.push(s);
  window.dev.school = s;
  return { s, events, aiCalls, remembered, setNow: (t) => { clock = t; }, now: () => clock, tick: () => timers.filter((t) => t.kind === 'every' && !t.dead).at(-1)?.fn() };
}
const CARDS = JSON.stringify({ name: 'Biología', cards: [{ q: 'Mitosis', a: 'división celular' }, { q: 'ATP', a: 'energía de la célula' }, { q: 'Núcleo', a: 'guarda el ADN' }] });

test('tarjetas: de un tema, la IA las arma y quedan guardadas; sin fuente no inventa', async () => {
  const h = harness({ ai: [CARDS] });
  const r = h.s.ask('hazme tarjetas sobre biología');
  assert.equal(r.quiet, true);
  assert.match(await r.later, /3 tarjetas de «Biología»/);
  assert.equal(K.normalizeBook(store.get(K.KEY)).decks[0].cards.length, 3);
  assert.equal(h.remembered.n, 0);
  const h2 = harness();
  const r2 = h2.s.ask('hazme tarjetas de mis apuntes');
  assert.match(await r2.later, /necesito un documento/);
});

test('tarjetas: de tus notas manda ese texto a tu IA y de nadie más', async () => {
  const h = harness({ ai: [CARDS], notes: { name: 'Clase de bio', text: 'La mitosis es la división celular.' } });
  const r = h.s.ask('hazme tarjetas de mis apuntes');
  await r.later;
  assert.match(JSON.stringify(h.aiCalls[0]), /mitosis/);
});

test('repaso por voz: pregunta, juzga, sube de caja, y termina con el resumen; el micro se suelta', async () => {
  const h = harness({ ai: [CARDS] });
  await h.s.ask('hazme tarjetas sobre biología').later;
  const r = h.s.ask('repasa mis tarjetas');
  assert.match(r.line, /Repasamos 3 tarjetas/);
  await until(() => listens().length >= 1);
  assert.ok(voices().some((v) => /Tarjeta 1 de 3/.test(v)));
  assert.equal(h.s.active, true);
  const first = voices().find((v) => /Tarjeta 1 de 3/.test(v)).split(': ')[1];
  const answers = { Mitosis: 'es la división celular', ATP: 'no sé', 'Núcleo': 'guarda el ADN' };
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await until(() => voices().some((v) => new RegExp(`Tarjeta ${i + 1} de 3`).test(v)));
    const q = voices().find((v) => new RegExp(`Tarjeta ${i + 1} de 3`).test(v)).split(': ')[1];
    seen.push(q);
    await until(() => listens().length >= i + 1);
    await h.s.heard(answers[q]);
  }
  await until(() => voices().some((v) => /Repaso listo/.test(v)));
  assert.equal(h.s.active, false);
  assert.equal(listens().at(-1).ms, 0);
  const book = K.normalizeBook(store.get(K.KEY));
  const byQ = Object.fromEntries(book.decks[0].cards.map((c) => [c.q, c]));
  assert.equal(byQ.Mitosis.box, 1);
  assert.equal(byQ.ATP.box, 1);
  assert.equal(byQ.ATP.miss, 1);
  assert.equal(byQ['Núcleo'].hits, 1);
  assert.match(voices().join(' '), /Era: energía de la célula/);
  assert.equal(h.remembered.n, 0);
  assert.ok(first);
});

test('«terminar» en medio del repaso lo cierra con lo que llevabas', async () => {
  const h = harness({ ai: [CARDS] });
  await h.s.ask('hazme tarjetas sobre biología').later;
  h.s.ask('repasa mis tarjetas');
  await until(() => listens().length >= 1);
  const out = await h.s.heard('terminar');
  assert.match(out.line, /Llevabas 0 de 0|lo dejamos aquí/);
  assert.equal(h.s.active, false);
});

test('tutora: se enciende, pone su nota en cada mensaje y foto, se rinde con «dame la respuesta» y se apaga', () => {
  const h = harness();
  assert.equal(h.s.tutor('hola'), '');
  assert.match(h.s.ask('sé mi tutora').line, /Modo tutora/);
  assert.match(h.s.tutor('x + 2 = 5'), /Never give the final answer first/);
  assert.match(h.s.tutor('dame la respuesta'), /gave up/);
  assert.match(h.s.tutor('', { image: true }), /picture/);
  h.s.ask('ya entendí, sal del tutor');
  assert.equal(h.s.tutor('hola'), '');
  h.setNow(h.now() + 50 * 60000); // se apaga sola a los 45 min
  h.s.ask('sé mi tutora');
  h.setNow(h.now() + 50 * 60000);
  assert.equal(h.s.tutor('hola'), '');
});

test('proyecto: propone pasos con fecha, no escribe nada sin «sí»; con «sí» los guarda y los pone en la agenda; «no» no guarda', async () => {
  const steps = JSON.stringify({ title: 'Proyecto de biología', steps: ['Buscar fuentes', 'Escribir el borrador', 'Hacer las diapositivas', 'Ensayar'] });
  const h = harness({ ai: [steps, steps] });
  const r = h.s.ask('divide mi proyecto de biología para el 20 de enero');
  const text = await r.later;
  assert.match(text, /1\. Buscar fuentes/);
  assert.equal(h.events.length, 0);
  assert.equal(K.normalizeBook(store.get(K.KEY) ?? null).projects.length, 0);
  assert.match(h.s.ask('sí').line, /Guardado: 4 pasos/);
  assert.equal(h.events.length, 4);
  assert.ok(h.events.every((e) => e.allDay && /Proyecto de biología:/.test(e.title)));
  assert.match(h.s.ask('¿cómo voy con mi proyecto?').line, /0 de 4 pasos/);
  assert.match(h.s.ask('terminé el paso 1').line, /Llevas 1 de 4/);
  // otro, con «no»
  const h2 = harness({ ai: [steps] });
  await h2.s.ask('divide mi proyecto de historia para el viernes').later;
  assert.match(h2.s.ask('no').line, /no guardé nada/);
  assert.equal(h2.events.length, 0);
});

test('proyecto: la propuesta caduca a los 90 s y un «sí» suelto después no guarda nada', async () => {
  const steps = JSON.stringify({ title: 'T', steps: ['a b c', 'd e f'] });
  const h = harness({ ai: [steps] });
  await h.s.ask('divide mi proyecto de arte para el viernes').later;
  h.setNow(h.now() + 100000);
  assert.equal(h.s.ask('sí'), null);
  assert.equal(h.events.length, 0);
});

test('ensayo: escucha sin hablar, mide al final y no guarda el texto; «terminé» da el informe', async () => {
  const h = harness();
  const r = h.s.ask('ensayemos mi exposición de 1 minuto');
  assert.match(r.line, /ensayemos/);
  await until(() => listens().length >= 1);
  const t0 = h.now();
  const before = voices().length;
  h.setNow(t0 + 20000);
  await h.s.heard('eh pues hoy les voy a hablar de la fotosíntesis eh y bueno es muy importante para las plantas');
  assert.equal(voices().length, before); // calla mientras hablas
  h.setNow(t0 + 40000);
  await h.s.heard('terminé');
  await until(() => voices().some((v) => /Duraste/.test(v)));
  const report = voices().find((v) => /Duraste/.test(v));
  assert.match(report, /«eh» ×2/);
  assert.equal(h.s.active, false);
  const saved = store.get(K.KEY);
  assert.ok(!/fotosíntesis/.test(saved)); // el texto no se guarda
  assert.equal(K.normalizeBook(saved).rehearsals.length, 1);
});

test('ensayo: 90 s de silencio con texto lo termina solo', async () => {
  const h = harness();
  h.s.ask('rehearse my presentation');
  await until(() => listens().length >= 1);
  await h.s.heard('hola a todos hoy hablaré de la energía solar y de por qué importa tanto');
  h.setNow(h.now() + 100000);
  h.tick();
  await until(() => voices().some((v) => /Duraste/.test(v)));
  assert.equal(h.s.active, false);
});

test('entrevista: pregunta una a la vez y al final da su opinión; se guarda solo la nota', async () => {
  const h = harness({ ai: ['Hola, cuéntame de ti.', 'Bien. ¿Por qué quieres este trabajo?', 'Claro. ¿Qué fortaleza tienes?', 'Ok. ¿Y una debilidad?', 'Gracias. ¿Dónde te ves en un año?', '+ Claro\n- Más ejemplos\nTip: usa el método STAR\nScore: 8/10'] });
  const r = h.s.ask('hazme una entrevista de práctica para mesera');
  const line = await r.later;
  assert.match(line, /Hola, cuéntame de ti/);
  assert.equal(h.s.active, true);
  for (let i = 0; i < 4; i++) { await until(() => listens().length >= i + 1); await h.s.heard(`respuesta ${i} muy larga y con detalles`); }
  await until(() => listens().length >= 5);
  const end = await h.s.heard('mi última respuesta');
  assert.match(end.line, /Entrevista terminada/);
  assert.match(end.line, /Score: 8\/10/);
  assert.equal(h.s.active, false);
  const book = K.normalizeBook(store.get(K.KEY));
  assert.equal(book.interviews[0].score, 8);
  assert.ok(!/respuesta 0/.test(store.get(K.KEY)));
  assert.equal(h.remembered.n, 0);
});

test('bloqueada o sin IA no empieza; una sesión a la vez', async () => {
  const locked = harness({ locked: true });
  assert.match(locked.s.ask('ensayemos mi exposición').line, /bloqueada/);
  assert.equal(locked.s.active, false);
  const noAi = harness({ aiOk: false });
  window.host.chatStatus = async () => ({ ok: false });
  assert.match(await noAi.s.ask('hazme una entrevista de práctica').later, /IA conectada/);
  const h = harness();
  h.s.ask('ensayemos mi exposición');
  h.s.ask('ensayemos mi exposición'); // dentro de una sesión, lo que dices es suyo: no abre otra
  assert.equal(h.s.active, true);
  assert.equal(sent.filter((x) => x.method === 'voice:say' && /ensayemos/.test(x.args.text)).length, 1);
});

test('lo que no es de la escuela se deja pasar', () => {
  const h = harness();
  for (const t of ['qué hora es', 'ponme música', 'paga con tarjeta de crédito', 'cuéntame un chiste', 'sí']) assert.equal(h.s.ask(t), null, t);
});
