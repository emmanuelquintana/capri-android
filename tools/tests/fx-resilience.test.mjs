// (1.17.1, «se bugea la animación y Capri desaparece») un efecto que falla al dibujarse no detiene los demás ni deja
// colgado a quien lo esperaba.
import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.window = { devicePixelRatio: 1 };
const raf = [];
globalThis.requestAnimationFrame = (fn) => raf.push(fn);
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const canvas = { getContext: () => ctx, style: {}, width: 100, height: 100 };

const { FxLayer } = await import('../../app/src/main/assets/capri/src/renderer/js/fx.js');

test('a drawing that throws is dropped, its done() runs and the loop keeps going', () => {
  const fx = new FxLayer(canvas);
  fx.draw = (it) => { if (it.type === 'bad') throw new Error('imagen rota'); it.drawn = (it.drawn || 0) + 1; };
  let done = 0;
  const good = fx.add({ type: 'good', life: 60000 });
  fx.add({ type: 'bad', life: 60000, done: () => { done++; } });
  const warn = console.warn; console.warn = () => {};
  try {
    raf.shift()(1000); // first frame: bad throws
    assert.ok(raf.length, 'the next frame is still asked for');
    raf.shift()(1100); // second frame: bad is gone, done() called
  } finally { console.warn = warn; }
  assert.equal(done, 1);
  assert.equal(fx.items.length, 1);
  assert.ok(good.drawn >= 2);
  assert.ok(raf.length, 'the loop is still alive');
});
