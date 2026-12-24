// Petting her (petting.js), with a stand-in for her: what she does, and when she doesn't.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia ||= () => ({ matches: true, addEventListener() {} });
globalThis.location ||= { href: 'https://x/' };
globalThis.window = { CapriNative: { invoke() {} }, addEventListener() {}, matchMedia: globalThis.matchMedia };
globalThis.document ||= { createElement: () => ({ style: {} }), body: { append() {} }, addEventListener() {} };
const { petting } = await import('../../app/src/main/assets/android/petting.js');

const her = ({ drawn = true, active = null, ...over } = {}) => {
  const log = [];
  const capri = {
    hidden: false, stowed: false, dormant: false, dragging: false, busy: Boolean(active), petRefuseUntil: 0, act: null,
    perform: (n) => log.push(n), onPet: (p) => log.push(`pet:${p}`), voice: { play() {} }, ...over,
  };
  const poses = {
    active,
    cue: async (n) => { if (drawn) poses.active = n; return drawn; },
    end: () => { poses.active = null; capri.busy = false; },
    release: () => { log.push('release'); poses.end(); },
  };
  window.dev = { capri, poses };
  return { log, capri, poses, pet: petting() };
};
const soon = () => new Promise((r) => setTimeout(r, 5));

test('her drawing of it, and it goes when you stop', async () => {
  const h = her();
  assert.equal(h.pet.start({ x: 1, y: 1 }), true);
  await soon();
  assert.equal(h.poses.active, 'ghost-pet');
  h.pet.end();
  assert.equal(h.poses.active, null);
  assert.deepEqual(h.log, ['pet:start', 'pet:end']);
});

test('in an outfit it is not drawn for, she still moves (before, two taps did nothing you could see)', async () => {
  const h = her({ drawn: false });
  h.pet.once();
  await soon();
  assert.ok(h.log.includes('petted'));
  h.pet.end();
});

test('in another of her drawings: out of it, and petted', () => {
  const h = her({ active: 'float' });
  assert.equal(h.pet.start({ x: 1, y: 1 }), true);
  assert.deepEqual(h.log.slice(0, 2), ['release', 'pet:start']);
  h.pet.end();
});

test('put away, asleep or while moved: no', () => {
  for (const k of ['hidden', 'stowed', 'dormant', 'dragging']) {
    const h = her({ [k]: true });
    assert.equal(h.pet.start({ x: 1, y: 1 }), false, k);
    assert.deepEqual(h.log, []);
  }
});

test('nonstop for a while: enough, and not again just then', (t) => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const h = her();
  h.pet.start({ x: 1, y: 1 });
  now += 9000;
  h.pet.stroke({ x: 1, y: 1 });
  assert.equal(h.pet.active, false);
  assert.ok(h.log.includes('pet:enough'));
  assert.equal(h.pet.start({ x: 1, y: 1 }), false);
  now += 31000;
  assert.equal(h.pet.start({ x: 1, y: 1 }), true);
  h.pet.end();
});
