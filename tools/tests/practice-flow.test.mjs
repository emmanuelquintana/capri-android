// Practicar idiomas (1.18), practice.js de punta a punta con dependencias falsas: «practiquemos inglés» abre el micrófono en inglés
// y dice el arranque y la apertura en ese idioma; un error se responde primero y se corrige una vez, en tu idioma; «terminar»
// acaba con el resumen y suelta el micrófono; la app bloqueada y sin IA no empiezan; la llamada no se pone encima; nada va al
// chat; 60 s de silencio: «¿sigues ahí?» una vez, y luego se acaba.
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
globalThis.document = {
  createElement: () => ({ className: '', hidden: false, innerHTML: '', querySelector: () => ({ textContent: '' }) }),
  body: { append() {} },
};

// lo que Kotlin recibe: cada llamada (con su id) y cada envío; la voz acaba sola al rato, como en el teléfono
const sent = [];
globalThis.CapriNative = {
  locked: () => false,
  lockLine: () => 'Estoy bloqueada.',
  invoke(id, method, json) {
    const args = JSON.parse(json);
    sent.push({ id, method, args });
    if (id) queueMicrotask(() => window.__capri.reply(id, true, 'null'));
    if (method === 'voice:say') setTimeout(() => emitVoice(args.id, 'VOICE_FINISHED'), 0);
  },
};
const emitVoice = (id, state) => window.__capri.emit('voice:event', JSON.stringify({ id, state }));

const { practice } = await import('../../app/src/main/assets/android/practice.js');
const K = await import('../../app/src/main/assets/android/practice-core.js');
const { callMode } = await import('../../app/src/main/assets/android/callmode.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(cond, ms = 2000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('no llegó');
    await sleep(3);
  }
}
const voices = () => sent.filter((s) => s.method === 'voice:say').map((s) => s.args);
const listens = () => sent.filter((s) => s.method === 'practice:listen').map((s) => s.args);

/** Una práctica con sus dependencias falsas: la IA responde lo que le toca (cola), el reloj y los temporizadores son de la prueba. */
const olds = []; // (cada práctica deja su oyente de practice:heard: las viejas se cierran para que no contesten)
function harness({ ai = [], aiOk = true, locked = false } = {}) {
  for (const o of olds.splice(0)) o.heard('terminar').catch(() => {});
  sent.length = 0;
  store.clear();
  const shown = [];
  const aiCalls = [];
  const remembered = { n: 0 };
  let clock = 1_800_000_000_000;
  const timers = [];
  window.CapriNative.locked = () => locked;
  window.host = {
    chatStatus: async () => ({ ok: aiOk }),
    chatSend: async ({ messages }) => { aiCalls.push(messages); return { ok: true, text: ai.shift() ?? '' }; },
  };
  window.dev = {
    panel: { say: (x) => shown.push(x) },
    chat: { open: false, persona: () => 'Eres Capri.', remember: () => { remembered.n += 1; }, history: [] },
  };
  const timer = {
    after: (fn, ms) => { const h = { fn, ms, kind: 'after', dead: false }; timers.push(h); return h; },
    every: (fn, ms) => { const h = { fn, ms, kind: 'every', dead: false }; timers.push(h); return h; },
    clear: (h) => { if (h) h.dead = true; },
  };
  const p = practice({ lang: () => 'es', now: () => clock, deps: { timer, rand: () => 0 } });
  olds.push(p);
  window.dev.practice = p; // (host.js: window.dev.practice = practice(...))
  return {
    p, shown, aiCalls, remembered,
    t0: clock,
    setNow: (t) => { clock = t; },
    now: () => clock,
    every: () => timers.filter((t) => t.kind === 'every' && !t.dead).at(-1),
  };
}

test('«practiquemos inglés»: el micrófono queda abierto en inglés; dice el arranque en español y luego la apertura en inglés', async () => {
  const h = harness();
  const r = h.p.ask('practiquemos inglés');
  assert.equal(r.private, true);
  assert.equal(r.quiet, true, 'listen.js lo muestra; aquí se dice');
  const startLine = await r.later;
  assert.match(startLine, /inglés/);
  assert.equal(h.p.active, true);
  assert.equal(h.p.target, 'en');
  assert.equal(window.capriPracticing, true);
  assert.deepEqual(listens().at(-1), { ms: 60000, lang: 'en-US' });
  await until(() => voices().length >= 2);
  assert.equal(voices()[0].lang, 'es-MX', 'primero el arranque, en español');
  assert.equal(voices()[0].text, startLine);
  assert.equal(voices()[1].lang, 'en-US', 'luego la apertura, en inglés');
  assert.ok(voices()[1].text.length > 0);
});

test('una segunda orden mientras practica: «ocupada», sin empezar otra', async () => {
  const h = harness();
  await h.p.ask('practiquemos inglés').later;
  const r = h.p.ask('practiquemos francés');
  assert.equal(r.quiet, true);
  assert.equal(h.p.target, 'en');
  assert.equal(listens().filter((l) => l.lang === 'fr-FR').length, 0);
});

test('un error: ella responde primero; la corrección sale en pantalla y, con el ritmo, se dice después de su voz; queda en el libro', async () => {
  const raw = 'Nice, where did you go yesterday?\nFIX: tense | I went to the park yesterday. | «went» es el pasado de «go»';
  const h = harness({ ai: [raw] });
  await h.p.ask('practiquemos inglés').later;
  const r = await h.p.heard('I go to the park yesterday');
  assert.equal(r.quiet, true);
  assert.match(r.line, /where did you go yesterday/);
  assert.doesNotMatch(r.line, /FIX/);
  const fix = K.parseReply(raw).fix;
  const fixLine = K.fixLine('es', fix);
  await until(() => h.shown.some((s) => s.line === fixLine));
  await until(() => voices().some((v) => v.text === fixLine));
  const idxAnswer = voices().findIndex((v) => v.text === 'Nice, where did you go yesterday?');
  const idxFix = voices().findIndex((v) => v.text === fixLine);
  assert.ok(idxAnswer >= 0 && idxFix > idxAnswer, 'la corrección se dice después de su respuesta');
  assert.equal(voices()[idxFix].lang, 'es-MX', 'la corrección, en tu idioma');
  assert.deepEqual(listens().at(-1), { ms: 60000, lang: 'en-US' }, 'el micrófono se vuelve a abrir tras el turno');
  const book = JSON.parse(localStorage.getItem('capri.practice'));
  assert.equal(book.lang.en.weak.tense.n, 1);
});

test('«terminar» acaba la práctica: lo dice en tu idioma con el resumen, suelta el micrófono y guarda la sesión', async () => {
  const h = harness({ ai: ['Hello again! What did you eat?'] });
  await h.p.ask('practiquemos inglés').later;
  await h.p.heard('hello');
  const out = await h.p.heard('terminar');
  assert.equal(out.quiet, true);
  assert.equal(h.p.active, false);
  assert.equal(window.capriPracticing, false);
  assert.deepEqual(listens().at(-1), { ms: 0 });
  await until(() => voices().at(-1)?.text === out.line);
  assert.equal(voices().at(-1).lang, 'es-MX');
  const book = JSON.parse(localStorage.getItem('capri.practice'));
  assert.equal(K.summaryOf(book, 'en').sessions, 1);
});

test('la app bloqueada: no empieza, dice la línea del candado y no abre el micrófono', () => {
  const h = harness({ locked: true });
  const r = h.p.ask('practiquemos inglés');
  assert.equal(r.line, 'Estoy bloqueada.');
  assert.equal(h.p.active, false);
  assert.equal(listens().length, 0);
});

test('sin IA conectada: lo dice, no empieza y no abre el micrófono', async () => {
  const h = harness({ aiOk: false });
  const line = await h.p.ask('practiquemos inglés').later;
  assert.equal(line, K.line('es', 'noAi'));
  assert.equal(h.p.active, false);
  assert.equal(listens().length, 0);
});

test('nada de la práctica llega al chat: ni chat.remember ni mensajes de chat, memoria o cuenta', async () => {
  const h = harness({ ai: ['Sure! What is your favorite food?'] });
  await h.p.ask('practiquemos inglés').later;
  await h.p.heard('I like the pizza');
  await h.p.heard('terminar');
  assert.equal(h.remembered.n, 0);
  assert.equal(h.aiCalls.length, 1);
  assert.equal(sent.some((s) => /^(appchat|chatlog|memory|note|link|account)/.test(s.method)), false);
});

test('«no entiendo»: lo explica en tu idioma (una llamada a la IA), sin contar como turno', async () => {
  const h = harness({ ai: ['Oh no! Why are you tired?', 'Significa: ¿por qué estás cansado?'] });
  await h.p.ask('practiquemos inglés').later;
  await h.p.heard('I am tired');
  const r = await h.p.heard('no entiendo');
  assert.equal(r.line, 'Significa: ¿por qué estás cansado?');
  await until(() => voices().some((v) => v.text === r.line));
  assert.equal(voices().find((v) => v.text === r.line).lang, 'es-MX');
  assert.equal(h.aiCalls.length, 2);
});

test('«más difícil» sube el nivel de esta práctica y lo guarda para el idioma', async () => {
  const h = harness({ ai: ['Hi there!'] });
  await h.p.ask('practiquemos inglés').later;
  const r = await h.p.heard('más difícil');
  assert.equal(r.line, K.line('es', 'harder'));
  const book = JSON.parse(localStorage.getItem('capri.practice'));
  assert.equal(K.levelFor(book, 'en'), 'intermediate');
});

test('«olvida mi práctica de idiomas» borra el libro; «¿cómo voy con el inglés?» lo dice', async () => {
  const h = harness({ ai: ['Hi!'] });
  await h.p.ask('practiquemos inglés').later;
  await h.p.heard('terminar');
  const prog = h.p.ask('¿cómo voy con el inglés?');
  assert.equal(prog.quiet, true);
  assert.match(prog.line, /inglés|English|sesión|sessions?/i);
  h.p.ask('olvida mi práctica de idiomas');
  const book = JSON.parse(localStorage.getItem('capri.practice'));
  assert.equal(K.summaryOf(book, 'en').sessions, 0);
});

test('60 s en silencio: «¿sigues ahí?» una vez; 60 s más: se acaba en silencio, sin decir el resumen', async () => {
  const h = harness();
  await h.p.ask('practiquemos inglés').later;
  await until(() => voices().length >= 2);
  const stay = K.stillThere('en');
  h.setNow(h.t0 + 60000);
  h.every().fn();
  await until(() => voices().some((v) => v.text === stay));
  assert.equal(voices().find((v) => v.text === stay).lang, 'en-US');
  h.every().fn();
  assert.equal(voices().filter((v) => v.text === stay).length, 1, 'una sola vez');
  const before = voices().length;
  h.setNow(h.t0 + 120000);
  h.every().fn();
  assert.equal(h.p.active, false);
  assert.deepEqual(listens().at(-1), { ms: 0 });
  assert.equal(voices().length, before, 'en silencio: no dice nada más');
});

test('mientras practica, el micrófono abierto no cuenta como llamada (callmode.js no pone la pastilla)', async () => {
  const h = harness();
  await h.p.ask('practiquemos inglés').later;
  const cm = callMode({ lang: () => 'es' });
  try {
    window.__capri.emit('live:call', JSON.stringify({ on: true }));
    assert.equal(cm.active, false, 'con la práctica en marcha, la llamada no empieza');
    await h.p.heard('terminar');
    window.__capri.emit('live:call', JSON.stringify({ on: true }));
    assert.equal(cm.active, true, 'terminada la práctica, la llamada sí puede empezar');
  } finally {
    window.__capri.emit('live:call', JSON.stringify({ on: false })); // (its timer stops)
  }
});

test('iPhone: el evento practice:heard del puente nativo lleva lo oído a la práctica y muestra su respuesta', async () => {
  const h = harness({ ai: ['Nice! What is your favorite food?'] });
  await h.p.ask('practiquemos inglés').later;
  await until(() => voices().length >= 2);
  h.shown.length = 0;
  window.__capri.emit('practice:heard', JSON.stringify({ text: 'I like pizza', lang: 'en-US' }));
  await until(() => h.shown.length > 0);
  assert.match(h.shown.at(-1).line, /favorite food/);
  assert.equal(h.remembered.n, 0);
  await h.p.heard('terminar');
});
