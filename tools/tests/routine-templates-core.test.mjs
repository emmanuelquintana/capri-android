import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES_ASK, KINDS, templatesFor, say } from '../../app/src/main/assets/android/routine-templates-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
test('three routines with two steps each, in her 9 languages', () => {
  for (const l of LANGS) {
    const t = templatesFor(l);
    assert.equal(t.length, KINDS.length);
    for (const r of t) { assert.ok(r.name); assert.equal(r.steps.length, 2); }
    assert.ok(say(l).done.includes('{n}') && say(l).done.includes('{names}') && say(l).none, l);
  }
});
test('asking phrases', () => {
  for (const s of ['ponme rutinas de ejemplo', 'plantillas de rutinas', 'give me some routines', 'routine templates']) assert.ok(TEMPLATES_ASK.test(s), s);
  for (const s of ['modo estudio', 'qué hora es']) assert.ok(!TEMPLATES_ASK.test(s), s);
});
