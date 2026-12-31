import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseWav, micState, aiState, fishState, report, offer, LANGS } from '../../app/src/main/assets/android/selftest-core.js';

function wav(samples, rate = 16000) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  return b.toString('base64');
}
const tone = (amp, seconds = 2) => Array.from({ length: 16000 * seconds }, (_, i) => Math.round(amp * Math.sin(i / 7)));

test('wav analysis', () => {
  const a = analyseWav(wav(tone(8000)));
  assert.ok(Math.abs(a.seconds - 2) < 0.01 && a.peak === 8000 && a.rms > 5000 && a.rms < 6000);
  assert.equal(analyseWav('').peak, 0);
});
test('mic verdicts', () => {
  assert.equal(micState(null), 'none');
  assert.equal(micState({ audio: wav([1, 2, 1, 0].concat(new Array(16000).fill(0))) }), 'silent');
  assert.equal(micState({ audio: wav(tone(300)) }), 'quiet');
  assert.equal(micState({ audio: wav(tone(9000)) }), 'ok');
  assert.equal(micState({ audio: wav(tone(9000, 0.1)) }), 'none'); // too short to say anything
});
test('ai and fish verdicts', () => {
  assert.equal(aiState({ ok: true }), 'ok');
  assert.equal(aiState({ ok: true }, true), 'free');
  assert.equal(aiState({ ok: false, error: '401 invalid api key' }), 'key');
  assert.equal(aiState({ ok: false, error: '429 quota exceeded' }), 'quota');
  assert.equal(aiState({ ok: false, error: 'Failed to fetch' }), 'offline');
  assert.equal(aiState({ ok: false, error: 'boom' }), 'down');
  assert.equal(fishState('ok'), 'ok'); assert.equal(fishState('HTTP 500'), 'net'); assert.equal(fishState('credit'), 'credit');
});
test('report in every language', () => {
  assert.equal(LANGS.length, 9);
  for (const l of LANGS) {
    const good = report(l, [{ id: 'mic', key: 'mic.ok' }, { id: 'ears', key: 'ears.ok' }, { id: 'ai', key: 'ai.free' }, { id: 'fish', key: 'fish.none' }]);
    assert.ok(good.ok && good.bad === 0, l);
    const bad = report(l, [{ id: 'mic', key: 'mic.silent' }, { id: 'ai', key: 'ai.key' }, { id: 'fish', key: 'fish.credit' }]);
    assert.equal(bad.bad, 3); assert.match(bad.line, /✗/);
    for (const k of ['mic.ok', 'mic.quiet', 'mic.silent', 'mic.none', 'ears.ok', 'ears.off', 'ai.ok', 'ai.free', 'ai.key', 'ai.quota', 'ai.down', 'ai.offline', 'fish.ok', 'fish.none', 'fish.badkey', 'fish.credit', 'fish.net'])
      assert.ok(report(l, [{ id: k.split('.')[0], key: k }]).lines[0].text.length > 6, `${l} ${k}`);
    const o = offer(l);
    for (const f of ['btn', 'title', 'body', 'go', 'later', 'running', 'close']) assert.ok(o[f]?.length > 1, `${l} ${f}`);
  }
  assert.match(report('es', [{ id: 'mic', key: 'mic.silent' }]).line, /^Hay 1 cosa/);
});

test('the app\'s own test screen has every verdict word in all 9 languages', async () => {
  const { WORDS, LANGS } = await import('../../app/src/main/assets/android/selftest-core.js');
  const keys = Object.keys(WORDS.es.r);
  for (const l of LANGS) for (const k of keys) assert.ok(WORDS[l].r[k], `${l} ${k}`);
  for (const k of ['ears.model', 'ears.busy', 'ears.err', 'ai.skip']) assert.ok(keys.includes(k));
});
