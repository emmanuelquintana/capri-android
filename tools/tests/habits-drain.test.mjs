// «Ya lo hice» from the notification (Agenda.kt leaves { h, k } in the config): each key counts the habit once, ever.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
globalThis.window = { dev: { panel: { say() {} } } };
const { habits } = await import('../../app/src/main/assets/android/habits.js');

test('a notification tap counts the habit once, even if the config is read again', () => {
  const h = habits({ lang: () => 'es' });
  h.ask('tomé agua'); h.ask('sí'); // creates «Agua» and counts 1
  const id = h.list()[0].id;
  const list = [{ h: id, k: 'r1:5' }];
  let cleared = 0;
  assert.equal(h.drain(list, () => cleared++), 1);
  assert.equal(h.drain(list, () => cleared++), 0);
  assert.equal(h.list()[0].count, 2);
  assert.equal(cleared, 2);
  assert.equal(h.drain([{ h: 'nope', k: 'x' }], () => {}), 0); // a habit that is gone counts nothing
  assert.equal(h.drain(null), 0);
});
