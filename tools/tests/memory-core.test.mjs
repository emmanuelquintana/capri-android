// node --test tools/tests/   (1.17: correcting what she remembers: memory-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { forgetPatch, addPatch, editPatch, mergeNotes, understand, find, same, isGone } from '../../app/src/main/assets/android/memory-core.js';

const mem = { facts: ['Trabaja en Oxxo', 'Tiene un gato llamado Miso', 'Le gusta el anime'], mine: [], gone: [] };

test('find: the note that matches your words', () => {
  assert.equal(find(mem.facts, 'trabajo en Oxxo'), 'Trabaja en Oxxo');
  assert.equal(find(mem.facts, 'mi gato Miso'), 'Tiene un gato llamado Miso');
  assert.equal(find(mem.facts, 'el clima de hoy'), null);
});

test('understand: forget, stopped being true, or nothing', () => {
  assert.deepEqual(understand('olvida que trabajo en Oxxo'), { op: 'forget', query: 'trabajo en Oxxo' });
  assert.equal(understand('forget that I like anime').op, 'forget');
  assert.equal(understand('ya no trabajo en Oxxo').op, 'fix');
  assert.equal(understand("I don't work there anymore").op, 'fix');
  assert.equal(understand('na verdade eu moro em Lisboa').op, 'fix');
  assert.equal(understand('¿ya no trabajo ahí?'), null);
  assert.equal(understand('hola cómo estás'), null);
});

test('forget: the note leaves and its old version never comes back from her AI', () => {
  const patch = forgetPatch(mem, 'Trabaja en Oxxo');
  const next = { ...mem, ...patch };
  assert.deepEqual(next.facts, ['Tiene un gato llamado Miso', 'Le gusta el anime']);
  const fromAi = ['Trabaja en Oxxo', 'Tiene un gato llamado Miso', 'Le gusta el anime', 'Estudia diseño'];
  assert.deepEqual(mergeNotes(next, fromAi), ['Tiene un gato llamado Miso', 'Le gusta el anime', 'Estudia diseño']);
  assert.ok(isGone('trabaja en OXXO', next.gone));
});

test('edit: yours stays first as written, the old version is gone', () => {
  const patch = editPatch(mem, 'Trabaja en Oxxo', 'Trabaja en una librería');
  const next = { ...mem, ...patch };
  assert.equal(next.facts[0], 'Trabaja en una librería');
  assert.ok(!next.facts.includes('Trabaja en Oxxo'));
  assert.deepEqual(next.mine, ['Trabaja en una librería']);
  const merged = mergeNotes(next, ['Trabaja en Oxxo', 'Tiene un gato llamado Miso', 'Trabaja en una librería de Puebla']);
  assert.ok(!merged.includes('Trabaja en Oxxo'));
  assert.equal(merged[0], 'Trabaja en una librería');
});

test('add: a note of yours, never twice, and it can undo an old "forget"', () => {
  const forgot = { ...mem, ...forgetPatch(mem, 'Le gusta el anime') };
  const back = { ...forgot, ...addPatch(forgot, 'Le gusta el anime') };
  assert.equal(back.facts[0], 'Le gusta el anime');
  assert.equal(back.gone.length, 0);
  assert.equal(addPatch(mem, 'ok'), null);
  assert.equal(addPatch(back, 'le gusta el anime').facts.filter((f) => same(f, 'Le gusta el anime')).length, 1);
});

test('merge: an empty or short list never loses yours, and at most 60', () => {
  const mine = { facts: [], mine: ['Es alérgica al maní'], gone: [] };
  assert.deepEqual(mergeNotes(mine, []), ['Es alérgica al maní']);
  const many = Array.from({ length: 80 }, (_, i) => `${String(i).padStart(5, "q")} tema`);
  assert.equal(mergeNotes({ mine: [], gone: [] }, many).length, 60);
});
