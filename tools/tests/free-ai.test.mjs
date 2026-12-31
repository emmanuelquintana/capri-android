// «IA gratis»: the hedge (a slow first one gets a second asked too), with a fake fetch and mocked timers.
import assert from 'node:assert/strict';
import test from 'node:test';

const FILE = '../../app/src/main/assets/android/free-ai.js';
let copy = 0;
// a fresh module each time: its rests and speeds are kept inside
const load = () => import(`${FILE}?case=${++copy}`);
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const sse = (word) => `data: ${JSON.stringify({ choices: [{ delta: { content: word } }] })}\n\n`;

// plan(n, model) → { first: ms to the first word } | { status } | { never }
function fake(plan) {
  const asks = [];
  const fetch = async (url, init) => {
    const { model, messages, temperature } = JSON.parse(init.body);
    const how = plan(asks.length, model);
    const ask = { model, system: messages[0].content, temperature, aborted: false };
    asks.push(ask);
    init.signal.addEventListener('abort', () => { ask.aborted = true; });
    if (how.status) return { ok: false, status: how.status, text: async () => 'boom' };
    return {
      ok: true,
      body: (async function* () {
        await new Promise((resolve, reject) => {
          const stop = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          if (init.signal.aborted) return stop();
          init.signal.addEventListener('abort', stop, { once: true });
          if (!how.never) setTimeout(resolve, how.first);
        });
        if (how.say) for (const piece of how.say) yield sse(piece);
        else yield sse(`hi from ${model}`);
        yield 'data: [DONE]\n\n';
      })(),
    };
  };
  return { asks, fetch };
}

async function run(t, plan, ms, signal, text = 'hola') {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { freeChat } = await load();
  const ai = fake(plan);
  const pieces = [];
  let out = null;
  freeChat(ai.fetch, [{ role: 'system', content: 'persona' }, { role: 'user', content: text }], (p) => pieces.push(p), signal)
    .then((text) => { out = { text }; }, (error) => { out = { error }; });
  for (let at = 0; at < ms; at += 100) { await flush(); t.mock.timers.tick(100); }
  await flush();
  return { ...ai, pieces, result: () => out };
}

test('healthy: exactly one request', async (t) => {
  const r = await run(t, () => ({ first: 600 }), 20000);
  assert.equal(r.asks.length, 1);
  assert.equal(r.result().text, `hi from ${r.asks[0].model}`);
});

test('slow first: the second wins, the first is aborted', async (t) => {
  const r = await run(t, (n) => (n === 0 ? { never: true } : { first: 500 }), 20000);
  assert.equal(r.asks.length, 2);
  assert.equal(r.asks[0].aborted, true);
  assert.equal(r.result().text, `hi from ${r.asks[1].model}`);
  assert.deepEqual(r.pieces, [`hi from ${r.asks[1].model}`]);
});

test('slow first that speaks before the second: no mixing', async (t) => {
  const r = await run(t, (n) => (n === 0 ? { first: 3000 } : { first: 2000 }), 20000);
  assert.equal(r.asks[1].aborted, true);
  assert.deepEqual(r.pieces, [`hi from ${r.asks[0].model}`]);
});

test('every one fails: the usual error, one after another', async (t) => {
  const r = await run(t, () => ({ status: 500 }), 1000);
  assert.equal(r.asks.length, 5);
  assert.equal(r.result().error.code, 'busy');
});

test('one hedge only per message', async (t) => {
  const r = await run(t, () => ({ never: true }), 3000);
  assert.equal(r.asks.length, 2);
});

test('caller abort cancels both', async (t) => {
  const stop = new AbortController();
  const r = await run(t, () => ({ never: true }), 3000, stop.signal);
  stop.abort();
  await flush();
  t.mock.timers.tick(60000);
  await flush();
  assert.equal(r.asks.length, 2);
  assert.ok(r.asks.every((a) => a.aborted));
  assert.equal(r.result().error.name, 'AbortError');
});

const QUICK = 'poolside/laguna-xs-2.1', BIG = 'nvidia/nemotron-3-super-120b';
test('a quick chat: the one that answers without thinking first, told to mind its words', async (t) => {
  const r = await run(t, () => ({ first: 300 }), 2000);
  assert.deepEqual(r.asks.map((a) => a.model), [QUICK]);
  assert.match(r.asks[0].system, /^persona\nWrite correct, natural/);
  assert.equal(r.asks[0].temperature, 0.3);
});

test('a question that needs thought: the big one, as it was asked, and the quick one if it takes over 4 s', async (t) => {
  const quickBig = await run(t, () => ({ first: 3000 }), 6000, undefined, '¿por qué el cielo es azul?');
  assert.deepEqual(quickBig.asks.map((a) => a.model), [BIG]);
  assert.equal(quickBig.asks[0].system, 'persona');
  assert.equal(quickBig.asks[0].temperature, undefined);
});

test('…the big one thinking for 10 s: the quick one answers', async (t) => {
  const r = await run(t, (n, model) => ({ first: model === BIG ? 10000 : 300 }), 6000, undefined, '¿por qué el cielo es azul?');
  assert.deepEqual(r.asks.map((a) => a.model), [BIG, QUICK]);
  assert.equal(r.result().text, `hi from ${QUICK}`);
});

test('real work gives the big one 12 s, and one still thinking at 10 s is not cut', async (t) => {
  const r = await run(t, () => ({ first: 10000 }), 14000, undefined, 'analiza paso a paso este algoritmo de ordenamiento y compáralo con quicksort');
  assert.deepEqual(r.asks.map((a) => a.model), [BIG]);
  assert.equal(r.result().text, `hi from ${BIG}`);
});

test('the quick one: a tag nobody asked for does nothing, one that was asked for stays', async (t) => {
  const say = ['¡Vaya! [mira] ', '¿Y si oyes algo? [', '[mus', 'ic: Queen - Radio]', '] Va.'];
  const bored = await run(t, () => ({ first: 100, say }), 1000, undefined, 'estoy aburrida');
  assert.equal(bored.result().text, '¡Vaya! [mira] ¿Y si oyes algo?  Va.');
  assert.equal(bored.pieces.join(''), bored.result().text);
});

test('…asked for, or said yes to', async () => {
  const { wantsTag } = await load();
  const says = (text) => wantsTag([{ role: 'user', content: `${text}\n\n(Note for you, never repeat it: open your heart.)` }]);
  for (const text of ['abre Spotify', 'ponme algo de Queen', 'open YouTube', 'play some jazz', 'ouvre Netflix', 'abra o Spotify', 'включи музыку', 'mở YouTube', '音楽をかけて', 'öffne Spotify', 'spiel Musik', 'apri Spotify', 'sí, dale', 'ok']) assert.ok(says(text), text);
  for (const text of ['estoy aburrida', '¿te gusta la música?', 'hola', 'good night', 'je suis triste', 'estou com sono', 'мне скучно', 'tôi buồn', '眠い', 'ich bin müde', 'sono triste']) assert.ok(!says(text), text);
});

test('the quick one hangs: asked again, not one that thinks', async (t) => {
  const r = await run(t, (n) => (n === 0 ? { never: true } : { first: 300 }), 5000);
  assert.deepEqual(r.asks.map((a) => a.model), [QUICK, QUICK]);
  assert.equal(r.asks[0].aborted, true);
  assert.deepEqual(r.pieces, [`hi from ${QUICK}`]);
});

test('counting days: the big one gets 12 s, the quick one gets those wrong', async (t) => {
  const r = await run(t, (n, model) => ({ first: model === BIG ? 10000 : 300 }), 11000, undefined, '¿cuántos días faltan para año nuevo?');
  assert.deepEqual(r.asks.map((a) => a.model), [BIG]);
  assert.equal(r.result().text, `hi from ${BIG}`);
});

test('cancelled with both asked: neither answers, and no other is asked', async (t) => {
  const stop = new AbortController();
  const r = await run(t, () => ({ first: 6000 }), 5000, stop.signal, '¿por qué el cielo es azul?');
  assert.deepEqual(r.asks.map((a) => a.model), [BIG, QUICK]);
  stop.abort();
  for (let i = 0; i < 200; i++) { await flush(); t.mock.timers.tick(100); }
  assert.ok(r.asks.every((a) => a.aborted));
  assert.equal(r.asks.length, 2);
  assert.deepEqual(r.pieces, []);
  assert.equal(r.result().error.name, 'AbortError');
});

test('counting days with the big one full: another that thinks, not the quick one', async (t) => {
  const r = await run(t, (n, model) => (model === BIG ? { status: 503 } : { first: 300 }), 2000, undefined, '¿cuántos días faltan para año nuevo?');
  assert.equal(r.asks.length, 2);
  assert.notEqual(r.asks[1].model, QUICK);
});

// (1.17.1, «Capri tarda una eternidad en contestar») every free AI hangs without a word: she says «muy ocupada» in under
// a minute, not after one 20 s turn per model (5 tries) and then another round after the wait.
test('every one hangs: the busy error comes within 50 s, once', async (t) => {
  const r = await run(t, () => ({ never: true }), 50000, undefined, 'explícame cómo funciona la fotosíntesis a detalle');
  assert.equal(r.result()?.error?.code, 'busy');
  assert.ok(r.asks.length <= 5);
});
