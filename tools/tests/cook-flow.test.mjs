// «Cocinar juntas» y «¿Qué cocino?» (1.18), cook.js de punta a punta con dependencias falsas: la receta de la IA o del catálogo, un paso a la vez,
// temporizadores, el micrófono abierto sin su nombre, lo que no es de cocina se ignora, la lista del súper solo con «sí», nada va al chat.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.document = { createElement: () => ({}), body: { append() {} } };
globalThis.CapriNative = { locked: () => false, lockLine: () => '', invoke() {} };
const { cookMode, LIVE_KEY } = await import('../../app/src/main/assets/android/cook.js');
const K = await import('../../app/src/main/assets/android/cook-core.js');

const RECIPE = JSON.stringify({ title: 'Tacos de papa', minutes: 30, ingredients: ['4 papas', 'aceite'], steps: ['Cuece las papas 15 minutos.', 'Aplástalas.', 'Rellena las tortillas.'] });
const DISHES = JSON.stringify([{ title: 'Tacos de papa', minutes: 30, missing: ['tortillas'] }, { title: 'Sopa', minutes: 20, missing: [] }]);

function harness({ ai = [], aiOk = true, lock = '' } = {}) {
  store.clear();
  const said = []; const aiCalls = []; const mic = []; const added = [];
  let clock = 1_800_000_000_000;
  const timers = [];
  const timer = {
    after: (fn, ms) => { const h = { fn, at: clock + ms, once: true }; timers.push(h); return h; },
    every: (fn, ms) => { const h = { fn, at: clock + ms, every: ms }; timers.push(h); return h; },
    clear: (h) => { const k = timers.indexOf(h); if (k >= 0) timers.splice(k, 1); },
  };
  const advance = (ms) => { const end = clock + ms; for (;;) { const next = timers.filter((h) => h.at <= end).sort((a, b) => a.at - b.at)[0]; if (!next) break; clock = next.at; if (next.every) next.at += next.every; else timers.splice(timers.indexOf(next), 1); next.fn(); } clock = end; };
  const cook = cookMode({
    lang: () => 'es', now: () => clock,
    deps: { timer, store: localStorage, say: (text, face) => said.push(text), chatOk: async () => aiOk, askAI: async (p) => { aiCalls.push(p); return aiOk && ai.length ? { ok: true, text: ai.shift() } : { ok: false, text: '' }; }, mic: (ms) => mic.push(ms), addToList: (items) => { added.push(...items); return true; }, lock: () => lock },
  });
  return { cook, said, aiCalls, mic, added, advance, timers };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const speak = async (h, text) => { const took = h.cook.heard(text); await tick(); return took; };

test('«cocinemos tacos»: la IA arma la receta, ella dice el resumen y abre el micrófono', async () => {
  const h = harness({ ai: [RECIPE] });
  assert.equal(await speak(h, 'Capri, cocinemos tacos de papa'), true);
  assert.equal(h.cook.active, true);
  assert.match(h.said[0], /Tacos de papa.*2 ingredientes y 3 pasos/);
  assert.ok(h.mic.includes(55000));
  assert.equal(window.capriCooking, true);
  assert.equal(JSON.parse(store.get(LIVE_KEY)).phase, 'cook');
  assert.equal(K.readBook(store.get(K.KEY)).recent[0].title, 'Tacos de papa');
});

test('un paso a la vez: siguiente, repite, atrás, y el temporizador del paso con «sí»', async () => {
  const h = harness({ ai: [RECIPE] });
  await speak(h, 'cocinemos tacos de papa');
  await speak(h, 'siguiente');
  assert.match(h.said.at(-1), /Paso 1 de 3\. Cuece las papas 15 minutos\..*15 min/);
  await speak(h, 'sí');
  assert.match(h.said.at(-1), /Temporizador de 15 min/);
  await speak(h, 'cuánto falta');
  assert.match(h.said.at(-1), /Faltan 15 min/);
  h.advance(15 * 60000 + 1000);
  assert.match(h.said.at(-1), /Ya pasaron 15 min.*paso 1/);
  await speak(h, 'siguiente');
  assert.match(h.said.at(-1), /Paso 2 de 3\. Aplástalas/);
  await speak(h, 'repite');
  assert.match(h.said.at(-1), /Paso 2 de 3/);
  await speak(h, 'atrás');
  assert.match(h.said.at(-1), /Paso 1 de 3/);
  await speak(h, 'paso 3');
  assert.match(h.said.at(-1), /Último paso\. Rellena/);
  await speak(h, 'siguiente');
  assert.match(h.said.at(-1), /Eso es todo/);
  assert.equal(h.cook.active, false);
  assert.equal(window.capriCooking, false);
  assert.equal(JSON.parse(store.get(LIVE_KEY)).phase, 'idle'); // la página ve el cierre un rato
  assert.equal(h.mic.at(-1), 0);
});

test('mientras cocinas, lo que no es de cocina y sin su nombre se ignora; con su nombre sigue su camino', async () => {
  const h = harness({ ai: [RECIPE] });
  await speak(h, 'cocinemos tacos');
  const n = h.said.length;
  assert.equal(await speak(h, 'oye pásame la sal por favor'), true); // la cocina: ni una palabra de ella
  assert.equal(h.said.length, n);
  assert.equal(h.cook.heard('Capri pon música relajante'), false); // a ella sí: sigue a lo normal
  assert.equal(h.cook.heard('Capri, temporizador de 5 minutos'), true);
  await tick();
  assert.match(h.said.at(-1), /Temporizador de 5 min/);
});

test('sin sesión no se mete: «siguiente» suelto no es de cocina', async () => {
  const h = harness();
  assert.equal(h.cook.heard('siguiente'), false);
  assert.equal(h.cook.ask('siguiente'), null);
});

test('«cocinemos» solo espera el platillo; pegar una receta la lee sin IA', async () => {
  const h = harness({ aiOk: false });
  await speak(h, 'cocinemos');
  assert.match(h.said[0], /Qué cocinamos/);
  const paste = 'Tacos de papa\nIngredientes:\n- 4 papas\nPreparación:\n1. Cuece las papas 15 minutos.\n2. Aplástalas.';
  await speak(h, paste);
  assert.equal(h.cook.active, true);
  assert.match(h.said.at(-1), /Tacos de papa/);
});

test('sin IA: un platillo del catálogo funciona; uno que no conoce lo dice', async () => {
  const h = harness({ aiOk: false });
  await speak(h, 'cocinemos huevos revueltos con tomate');
  assert.equal(h.cook.active, true);
  assert.match(h.said[0], /Sin internet solo conozco/);
  const g = harness({ aiOk: false });
  await speak(g, 'cocinemos sushi');
  assert.equal(g.cook.active, false);
  assert.match(g.said[0], /necesito tu IA conectada/);
});

test('«¿qué cocino?» con lo del refri: tres opciones, «la primera», y lo que falta va al súper solo con «sí»', async () => {
  const h = harness({ ai: [DISHES, RECIPE] });
  await speak(h, 'tengo papas y aceite, ¿qué cocino?');
  assert.match(h.said[0], /1, Tacos de papa \(30 min\); 2, Sopa/);
  await speak(h, 'la primera');
  assert.equal(h.cook.active, true);
  assert.match(h.said.at(-1), /Te faltaría: tortillas\. ¿Lo agrego/);
  assert.deepEqual(h.added, []); // nada antes del sí
  await speak(h, 'sí');
  assert.deepEqual(h.added, ['tortillas']);
  assert.match(h.said.at(-1), /Agregué tortillas/);
});

test('«¿qué cocino?» solo pregunta el refri; «ninguna» lo deja; sin IA usa el catálogo', async () => {
  const h = harness({ aiOk: false });
  await speak(h, '¿qué cocino?');
  assert.match(h.said[0], /refri/);
  await speak(h, 'huevos, tomate y queso');
  assert.match(h.said.at(-1), /Huevos revueltos con tomate/);
  await speak(h, 'ninguna');
  assert.match(h.said.at(-1), /lo dejamos/);
  assert.equal(h.cook.active, false);
  assert.equal(h.mic.at(-1), 0);
});

test('app bloqueada: no empieza', async () => {
  const h = harness({ ai: [RECIPE], lock: 'Estoy bloqueada.' });
  await speak(h, 'cocinemos tacos');
  assert.equal(h.cook.active, false);
});

test('la página pide con «capri.cook.req»: empezar, siguiente, terminar', async () => {
  const h = harness({ ai: [RECIPE] });
  h.cook.fromPage(JSON.stringify({ op: 'start', text: 'tacos de papa' }));
  await tick(); await tick();
  assert.equal(h.cook.active, true);
  h.cook.fromPage(JSON.stringify({ op: 'next' }));
  await tick();
  assert.match(h.said.at(-1), /Paso 1 de 3/);
  h.cook.fromPage(JSON.stringify({ op: 'stop' }));
  await tick();
  assert.equal(h.cook.active, false);
  assert.equal(h.cook.fromPage('{roto'), null);
});
