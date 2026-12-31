import test from 'node:test';
import assert from 'node:assert/strict';
const V = await import('../../app/src/main/assets/android/voicelines-core.js');

const rule = { events: ['pet'], chance: 0.85, every: 25e3 };

test('talk levels: low is quieter than normal, normal than high', () => {
  const low = V.talkFactors('low'), normal = V.talkFactors('normal'), high = V.talkFactors('high');
  assert.ok(low.gap > normal.gap && normal.gap > high.gap, 'gap 20 > 9 > 7');
  const l = V.tuned(rule, 'low'), n = V.tuned(rule, 'normal'), h = V.tuned(rule, 'high');
  assert.ok(l.every > n.every && n.every > h.every, 'every: low waits longer');
  assert.ok(l.chance < n.chance && n.chance <= h.chance, 'chance: low is lower');
});

test('factors match the spec', () => {
  const r = { chance: 0.5, every: 10e3 };
  assert.deepEqual(V.tuned(r, 'low'), { chance: 0.3, every: 20e3 });
  assert.equal(V.tuned(r, 'high').every, 4e3);
  assert.ok(Math.abs(V.tuned(r, 'high').chance - 0.65) < 1e-9);
  assert.ok(Math.abs(V.tuned(r, 'normal').chance - 0.6) < 1e-9);
  assert.equal(V.talkFactors('high').gap, 7e3);
  assert.equal(V.talkFactors('low').gap, 20e3);
  assert.equal(V.talkFactors('normal').gap, 9e3);
});

test('chance is capped at 1', () => {
  assert.equal(V.tuned({ chance: 0.9, every: 1e3 }, 'high').chance, 1);
  assert.equal(V.tuned({ chance: 1, every: 60e3 }, 'normal').chance, 1);
  assert.equal(V.tuned(rule, 'normal').chance, 1);
});

test('always-said moments (chance 1, every 0) do not change', () => {
  for (const level of ['low', 'normal', 'high']) {
    const bye = { events: ['goodbye'], chance: 1, every: 0 };
    assert.deepEqual(V.tuned(bye, level), bye, level);
  }
});

test('odd values are normal, and the rule is not changed', () => {
  for (const odd of [undefined, null, '', 'LOUD', 'low ', 3, {}, ['high']]) {
    assert.equal(V.talkLevel(odd), 'normal', String(odd));
    assert.deepEqual(V.tuned(rule, odd), V.tuned(rule, 'normal'));
  }
  assert.equal(V.talkLevel('high'), 'high');
  assert.equal(V.talkLevel('low'), 'low');
  const copy = { ...rule };
  V.tuned(rule, 'high');
  assert.deepEqual(rule, copy);
});

test('no rule gives no rule', () => {
  assert.equal(V.tuned(undefined, 'high'), undefined);
  assert.equal(V.tuned(null, 'low'), null);
});

test('missing numbers do not break it', () => {
  const r = V.tuned({ events: ['x'] }, 'high');
  assert.ok(!r.every, 'no every: stays as it is');
  const q = V.tuned({ events: ['x'], chance: 0.5 }, 'low');
  assert.ok(Math.abs(q.chance - 0.3) < 1e-9);
});
