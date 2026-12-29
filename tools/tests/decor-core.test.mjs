// node --test tools/tests/decor-core.test.mjs
// The rules of a decoration from the community store (assets/android/decor-core.js), the words of its page, and the 80/20 of the room's format.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, cleanList, canAdd, roomBox, SIZE_UNITS, PLACES, SIZES } from '../../app/src/main/assets/android/decor-core.js';
import { D } from '../../app/src/main/assets/android/decor-words.js';

const ok = (o = {}) => ({ id: 'dc-lampara-neon', name: 'Lámpara neón', author: 'Ana', place: 'floor', size: 'm', w: 200, h: 300, bytes: 40000, sha256: 'a'.repeat(64), image: 'https://capri-web-sdkn.vercel.app/api/decor/img/dc-lampara-neon.png', hearts: 3, mine: false, ...o });

test('the format is the room\'s', () => {
  assert.deepEqual(PLACES, ['floor', 'wall', 'surface']);
  assert.deepEqual(SIZES, ['s', 'm', 'l']);
  assert.deepEqual(SIZE_UNITS, { s: 160, m: 260, l: 400 });
});
test('a good entry passes and is cleaned', () => {
  const c = sanitize(ok({ name: { es: 'Lámpara', en: 'Lamp' }, desc: '<b>x</b>', authorUrl: 'http://no.com' }), 'en');
  assert.equal(c.name, 'Lamp');
  assert.ok(!/[<>]/.test(c.desc));
  assert.equal(c.authorUrl, null);
});
test('bad entries are refused, nothing is fixed', () => {
  for (const bad of [{ id: 'x-lamp' }, { id: 'dc-' }, { id: 'dc-A' }, { place: 'ceiling' }, { size: 'xl' }, { w: 30, h: 40 }, { w: 600, h: 100 }, { bytes: 300 * 1024 + 1 }, { sha256: 'zz' },
    { image: 'http://capri-web-sdkn.vercel.app/a.png' }, { image: 'javascript:alert(1)' }, { name: '' }]) assert.equal(sanitize(ok(bad)), null, JSON.stringify(bad));
  assert.equal(sanitize(null), null);
  assert.equal(sanitize([]), null);
});
test('the list keeps one per id and drops the broken ones', () => {
  const l = cleanList([ok(), ok(), ok({ id: 'dc-otra', place: 'nope' }), ok({ id: 'dc-planta', place: 'surface' })]);
  assert.deepEqual(l.map((x) => x.id), ['dc-lampara-neon', 'dc-planta']);
});
test('canAdd: bad, have, full', () => {
  assert.equal(canAdd(ok(), []).ok, true);
  assert.equal(canAdd(ok(), [{ id: 'dc-lampara-neon' }]).why, 'have');
  assert.equal(canAdd(ok({ size: 'q' }), []).why, 'bad');
  assert.equal(canAdd(ok(), Array.from({ length: 60 }, (_, i) => ({ id: `dc-a${i}` }))).why, 'full');
});
test('roomBox follows the size and caps the height at 700', () => {
  assert.deepEqual(roomBox({ size: 's', w: 100, h: 100 }), { w: 160, h: 160 });
  assert.deepEqual(roomBox({ size: 'l', w: 100, h: 400 }), { w: 175, h: 700 });
});
test('every language has every word', () => {
  const base = Object.keys(D.es).sort();
  for (const [l, w] of Object.entries(D)) {
    assert.deepEqual(Object.keys(w).sort(), base, l);
    for (const p of PLACES) assert.ok(w.place[p], `${l} place ${p}`);
    for (const s of SIZES) assert.ok(w.size[s], `${l} size ${s}`);
  }
  assert.equal(Object.keys(D).length, 9);
});

test('el tipo: se conserva, y lo desconocido o ausente cuenta como otra cosa', async () => {
  const { KINDS } = await import('../../app/src/main/assets/android/decor-core.js');
  assert.deepEqual(KINDS, ['furniture', 'wallart', 'plant', 'light', 'plush', 'other']);
  assert.equal(sanitize(ok({ kind: 'plant' })).kind, 'plant');
  assert.equal(sanitize(ok({ kind: 'car' })).kind, 'other');
  assert.equal(sanitize(ok()).kind, 'other');
});
