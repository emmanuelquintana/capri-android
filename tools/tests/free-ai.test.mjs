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
    const { model } = JSON.parse(init.body);
    const how = plan(asks.length, model);
    const ask = { model, aborted: false };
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
        yield sse(`hi from ${model}`);
        yield 'data: [DONE]\n\n';
      })(),
    };
  };
  return { asks, fetch };
}

async function run(t, plan, ms, signal) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { freeChat } = await load();
  const ai = fake(plan);
  const pieces = [];
  let out = null;
  freeChat(ai.fetch, [{ role: 'user', content: 'hola' }], (p) => pieces.push(p), signal)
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
