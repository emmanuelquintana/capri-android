// Su cuarto (1.18): todo lo del catálogo tiene dibujo y la escena se arma bien (room-art.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const A = await import('../../app/src/main/assets/android/room-art.js');
const C = await import('../../app/src/main/assets/android/room-core.js');

test('cada cosa del catálogo tiene su dibujo, y el dibujo de botón no está vacío', () => {
  for (const it of C.ITEMS) {
    assert.ok(A.COVERED.includes(it.id), it.id);
    assert.ok(A.drawThing(it.id).length > 150, it.id);
  }
});
test('la escena junta lo puesto, la hora y el clima; cada combinación sale bien armada', () => {
  for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const sky of ['clear', 'cloud', 'rain', 'storm', 'snow', 'fog']) {
    const svg = A.drawRoom(C.DEFAULTS, { phase, pose: 'wave', sky }, { poseSrc: 'p.png', label: 'x' });
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.equal((svg.match(/<g[ >]/g) || []).length, (svg.match(/<\/g>/g) || []).length, `${phase}/${sky} g balanceados`);
    assert.equal(svg.includes('class="rain"'), sky === 'rain' || sky === 'storm');
    assert.equal(svg.includes('class="snow"'), sky === 'snow');
  }
  const all = Object.fromEntries(C.SLOTS.map((s) => [s, C.itemsIn(s).at(-1).id]));
  const svg = A.drawRoom(all, { phase: 'night', pose: 'curl-sleep', sky: 'clear' }, { poseSrc: 'p.png' });
  assert.ok(svg.includes('href="p.png"'));
});
