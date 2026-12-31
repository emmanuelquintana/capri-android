// The words and the share link of the routine store page (1.18).
import test from 'node:test';
import assert from 'node:assert/strict';
import { wordsFor, LANGS_WITH_WORDS, shareProblem, shareUrl } from '../../app/src/main/assets/android/routine-store-page.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
test('the store speaks the 9 languages with the same keys', () => {
  assert.deepEqual([...LANGS_WITH_WORDS].sort(), [...LANGS].sort());
  const keys = Object.keys(wordsFor('es')).sort();
  for (const l of LANGS) {
    const w = wordsFor(l);
    assert.deepEqual(Object.keys(w).sort(), keys, l);
    assert.deepEqual(Object.keys(w.cats).sort(), Object.keys(wordsFor('es').cats).sort(), `${l} cats`);
    for (const k of keys) if (k !== 'cats') assert.ok(typeof w[k] === 'string' && w[k].trim(), `${l}.${k}`);
    assert.ok(w.added.includes('{name}') && w.by.includes('{a}') && w.unknownSteps.includes('{n}'), l);
  }
});
test('every safety problem has its own sentence in every language', () => {
  for (const l of LANGS) for (const p of ['risky', 'link', 'email', 'number', 'secret', 'short', 'long', 'name', 'steps', 'bad']) assert.ok(wordsFor(l)[`p_${p}`], `${l} p_${p}`);
});
test('an unknown language falls back to English', () => { assert.equal(wordsFor('zz').open, wordsFor('en').open); });
test('what can be shared', () => {
  assert.equal(shareProblem({ name: 'Mi tarde', steps: ['baja el volumen al 20'] }, 'es'), '');
  assert.match(shareProblem({ name: 'Mi tarde', steps: ['llama a mi mamá'] }, 'es'), /envía|llama/);
  assert.ok(shareProblem({ name: 'Mi tarde', steps: [] }, 'en'));
});
test('the share link is only her own site and carries only name and steps', () => {
  const u = new URL(shareUrl({ name: 'Mi tarde', steps: ['baja el volumen al 20'], id: 'abc', at: 1 }, 'es'));
  assert.equal(u.origin, 'https://capri-web-sdkn.vercel.app');
  assert.equal(u.pathname, '/rutinas/subir');
  const d = JSON.parse(decodeURIComponent(u.hash.replace('#d=', '')));
  assert.deepEqual(d, { n: 'Mi tarde', s: ['baja el volumen al 20'] });
});
