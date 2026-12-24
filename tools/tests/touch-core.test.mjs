// A finger on her: petted, moved or held (touch-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Finger, Strokes } from '../../app/src/main/assets/android/touch-core.js';

const run = (f, points, step = 16) => {
  let t = 0;
  for (const [x, y] of points) {
    t += step;
    const is = f.move(x, y, t);
    if (is) return is;
  }
  return null;
};
// back and forth `turns` times, `reach` px to each side, along an angle
const rub = (reach, turns, angle = 0) => {
  const out = [];
  for (let i = 0; i <= turns * 10; i++) {
    const k = Math.sin((i / 10) * Math.PI) * reach;
    out.push([100 + k * Math.cos(angle), 100 + k * Math.sin(angle)]);
  }
  return out;
};

test('back and forth on her head is petting, across or down her hair, short or wide', () => {
  for (const reach of [14, 25, 45]) for (const angle of [0, Math.PI / 2, 0.8]) {
    assert.equal(run(new Finger({ x: 100, y: 100, reach: 60 }), rub(reach, 5, angle)), 'pet', `${reach} px, ${angle}`);
  }
});

test('off her head the same finger moves her, as always', () => {
  assert.equal(run(new Finger({ x: 100, y: 100, reach: 0 }), rub(25, 5)), 'drag');
});

test('away from her head: she is moved, at once when it goes far', () => {
  const f = new Finger({ x: 100, y: 100, reach: 50 });
  assert.equal(f.move(130, 100, 16), null);
  assert.equal(f.move(155, 100, 32), 'drag');
});

test('one way and slowly: she is moved too, also if the finger stops', () => {
  const f = new Finger({ x: 100, y: 100, reach: 60 });
  assert.equal(f.move(115, 100, 100), null);
  assert.equal(f.late(200), null);
  assert.equal(f.late(500), 'drag');
});

test('a finger that rests and trembles is neither: it is holding her', () => {
  const f = new Finger({ x: 100, y: 100, reach: 60 });
  for (let i = 0; i < 60; i++) assert.equal(f.move(100 + Math.sin(i) * 7, 100 + Math.cos(i * 1.7) * 6, i * 16), null);
  assert.equal(f.moving, 0);
});

test('held: a thumb that rolls keeps holding, one that goes moves her, and it is never petting', () => {
  const f = new Finger({ x: 100, y: 100, reach: 60 });
  f.held = true;
  assert.equal(f.move(118, 100, 500), null);
  assert.equal(f.late(2000), null);
  assert.equal(f.move(130, 100, 2100), 'drag');
});

test('strokes: a finger that only goes one way never turns back', () => {
  const s = new Strokes(0, 0);
  for (let i = 1; i < 50; i++) assert.equal(s.move(i * 4, i), false);
  assert.equal(s.turns, 0);
});

test('held, but it was wide strokes heard late (a slow phone): petting', () => {
  const f = new Finger({ x: 100, y: 100, reach: 60 });
  f.held = true;
  assert.equal(run(f, rub(22, 6)), 'pet');
});
