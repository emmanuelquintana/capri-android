import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOW_ASK, slowLine } from '../../app/src/main/assets/android/slow-core.js';

test('asks', () => {
  for (const t of ['por qué va lenta mi compu', 'mi pc está lenta', 'why is my computer so slow', 'qué gasta más memoria', 'pourquoi mon pc est lent', 'warum ist mein pc langsam', 'почему компьютер тормозит', 'パソコンが遅い', 'por qué va lento mi celular', 'meu pc está lento']) assert.ok(SLOW_ASK.test(t), t);
  for (const t of ['qué hora es', 'abre chrome', 'qué tiempo hace', 'pon música']) assert.ok(!SLOW_ASK.test(t), t);
});
const GB = 1024 ** 3;
test('line names the heaviest program and tips, without closing anything', () => {
  const l = slowLine('es', { cpu: [{ name: 'chrome.exe', percent: 52 }, { name: 'System', percent: 70 }], mem: [{ name: 'chrome.exe', bytes: 3 * GB }], ram: { used: 7.5 * GB, total: 8 * GB }, disk: { free: 5 * GB, total: 100 * GB } });
  assert.match(l, /chrome \(52 %\)/); assert.match(l, /3 GB/); assert.match(l, /justa/); assert.match(l, /Libera espacio/); assert.match(l, /dime «cierra chrome»/); assert.doesNotMatch(l, /System/);
});
test('calm and empty', () => {
  assert.match(slowLine('en', { cpu: [{ name: 'a', percent: 2 }], mem: [], ram: { used: 4 * GB, total: 16 * GB } }), /calm/);
  assert.match(slowLine('en', null), /couldn't read/);
  for (const lang of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) assert.ok(slowLine(lang, { ram: { used: 1 * GB, total: 8 * GB } }).length > 10);
});
