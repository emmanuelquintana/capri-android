import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, line, session, newPin, MAX_LINE } from '../../app/src/main/assets/android/lan-core.js';

test('only the game messages pass, clean and short', () => {
  assert.deepEqual(parse('{"t":"move","a":3,"b":4,"evil":"x"}'), { t: 'move', a: 3, b: 4 });
  assert.equal(parse('{"t":"file","name":"x"}'), null);
  assert.equal(parse('{"t":"hello","pin":"12"}'), null);
  assert.equal(parse('{"t":"ready","game":"rm -rf","seed":1}'), null);
  assert.equal(parse('x'.repeat(MAX_LINE + 1)), null);
  assert.equal(parse('[1]'), null);
  assert.equal(parse('{"t":"result","win":true,"count":-1,"secs":2}'), null);
  assert.deepEqual(parse(line({ t: 'result', win: true, count: 4, secs: 30 })), { t: 'result', win: true, count: 4, secs: 30 });
  assert.match(newPin(() => 0.999), /^\d{4}$/);
});

test('a session opens only with the right PIN and closes after wrong tries or bye', () => {
  const h = session('host', '4821');
  assert.equal(h.onMessage({ t: 'move', a: 1, b: 0 }).event, undefined); // nothing before hello
  const bad = h.onMessage({ t: 'hello', pin: '0000' });
  assert.ok(bad.close);
  const h2 = session('host', '4821');
  const ok = h2.onMessage({ t: 'hello', pin: '4821' });
  assert.equal(ok.event, 'open'); assert.equal(h2.state, 'open');
  assert.equal(h2.onMessage({ t: 'move', a: 5, b: 1 }).event, 'move');
  assert.ok(h2.onMessage({ t: 'bye' }).close); assert.equal(h2.state, 'closed');
  const j = session('join', '4821');
  assert.equal(j.onMessage({ t: 'hello', pin: '9999' }).event, undefined);
  assert.equal(j.onMessage({ t: 'hello', pin: '4821' }).event, 'open');
});
