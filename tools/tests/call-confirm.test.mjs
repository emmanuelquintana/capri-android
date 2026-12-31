import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = {};
globalThis.localStorage = { getItem: () => null };
const { holdCall, confirmCall, confirmCallsOn } = await import('../../app/src/main/assets/android/call-confirm.js');

test('asks, then dials on yes', async () => {
  let dialed = 0;
  assert.equal(holdCall('mamá', 'es', async () => { dialed++; return { line: 'ok', face: 'smug' }; }), '¿Llamo a mamá?');
  assert.equal(confirmCall('sí', 'es').face, 'smug');
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(dialed, 1);
  assert.equal(confirmCall('sí', 'es'), null); // asked once
});
test('no and stop do not dial; other talk clears it', () => {
  let dialed = 0;
  const go = () => { dialed++; };
  holdCall('Ana', 'en', go); assert.match(confirmCall('stop', 'en').line, /won't call/);
  holdCall('Ana', 'es', go); assert.match(confirmCall('no', 'es').line, /no llamo/);
  holdCall('Ana', 'es', go); assert.equal(confirmCall('qué hora es', 'es'), null);
  assert.equal(confirmCall('sí', 'es'), null);
  assert.equal(dialed, 0);
  assert.ok(confirmCallsOn());
});
