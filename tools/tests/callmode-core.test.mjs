import test from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../../app/src/main/assets/android/callmode-core.js');

test('hang up in several languages, but not inside long talk', () => {
  for (const s of ['cuelga', 'Adiós Capri', 'hasta luego', 'hang up', 'bye bye', 'tchau', 'au revoir', 'tschüss', 'пока', 'バイバイ']) assert.ok(C.wantsHangUp(s), s);
  assert.ok(!C.wantsHangUp('dile adiós a mi mamá cuando llegue a la casa'));
  assert.ok(!C.wantsHangUp('cuéntame un chiste'));
});
test('asks for the call mode, not a phone call', () => {
  assert.ok(C.wantsCall('Capri, modo llamada'));
  assert.ok(C.wantsCall('llámame'));
  assert.ok(C.wantsCall('call me'));
  assert.ok(!C.wantsCall('llama a mamá'));
});
test('repeats: same line or nearly', () => {
  const r = ['¿Cómo va tu día hoy, todo bien?'];
  assert.ok(C.repeats('¿cómo va tu día hoy? todo bien', r));
  assert.ok(!C.repeats('Oye, ¿viste algo bueno en la tele?', r));
  assert.ok(C.repeats('Hola', ['hola']));
  assert.equal(C.remember(Array(8).fill('x'), 'y').length, 8);
});
test('initiative grows, then checks, then ends', () => {
  const c = C.newCall(0);
  assert.equal(C.next(c, { now: 5000 }), 'idle');
  assert.equal(C.next(c, { now: 20000 }), 'initiative');
  assert.equal(C.next(c, { now: 20000, busy: true }), 'idle');
  c.tries = 2; assert.equal(C.next(c, { now: 200000 }), 'check');
  c.tries = 3; assert.equal(C.next(c, { now: 400000 }), 'end');
  C.spoke(c, 'you', 500000);
  assert.equal(c.tries, 0);
  assert.ok(C.waitFor(0) < C.waitFor(1) && C.waitFor(9) <= C.TIMING.max * 1.2);
});
test('note carries recent lines and initiative; fixed lines avoid repeats', () => {
  const n = C.callNote({ recent: ['Hola qué tal'], initiative: C.angleFor(1) });
  assert.match(n, /Hola qué tal/); assert.match(n, /take the initiative/);
  for (const l of Object.keys(C.LINES)) for (const k of ['check', 'end', 'bye', 'hello', 'fill']) assert.ok(C.LINES[l][k].length >= 2, `${l}.${k}`);
  const a = C.fixed('check', 'es', [C.LINES.es.check[0], C.LINES.es.check[1]]);
  assert.equal(a, C.LINES.es.check[2]);
});

test('a call that cannot hear you says why, in every language', () => {
  assert.equal(C.whyDeaf('nomic'), 'nomic');
  assert.equal(C.whyDeaf('needmodel'), 'nomodel');
  assert.equal(C.whyDeaf('norecognizer'), 'nomodel');
  assert.equal(C.whyDeaf('error:5'), 'error');
  assert.equal(C.whyDeaf('busy'), 'busy');
  for (const ok of ['listening', 'heard', 'media', 'screenoff', '', undefined, null]) assert.equal(C.whyDeaf(ok), '', String(ok));
  for (const l of Object.keys(C.LINES)) for (const k of ['nomic', 'nomodel', 'error', 'busy']) assert.ok(C.fixed(k, l), `${l}.${k}`);
});
