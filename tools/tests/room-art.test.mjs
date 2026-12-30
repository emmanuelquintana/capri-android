// Su cuarto (1.18): el cuarto se dibuja pieza por pieza, con su dibujo si existe y con formas si no (room-art.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const A = await import('../../app/src/main/assets/android/room-art.js');
const C = await import('../../app/src/main/assets/android/room-core.js');
const balanced = (svg) => (svg.match(/<g[ >]/g) || []).length === (svg.match(/<\/g>/g) || []).length;
const SCENE = { phase: 'day', pose: 'wave', what: 'wake', sky: 'clear' };

test('lo que no es "solo con dibujo" tiene versión de formas, y lo nuevo espera a su dibujo', () => {
  for (const it of C.ITEMS) {
    if (it.kind === 'view') continue;
    const shapes = A.pieceInner(it, {});
    if (it.art) { assert.equal(shapes, '', `${it.id} sin dibujo no se dibuja`); assert.equal(A.available(it, new Set()), false); assert.equal(A.available(it, new Set([it.id])), true); }
    else { assert.ok(shapes.length > 80, it.id); assert.equal(A.available(it, new Set()), true); }
  }
  for (const it of C.ITEMS.filter((i) => i.kind === 'view')) assert.ok(A.drawThing(it).length > 150, it.id);
});

test('con su dibujo usa la imagen; la de la comunidad siempre trae la suya', () => {
  const bed = C.itemOf('bed');
  const withArt = A.pieceInner(bed, { art: new Set(['bed']), src: (it) => `room/${it.file}.png` });
  assert.match(withArt, /<image href="room\/room-bed\.png" x="-260" y="-300" width="520" height="300"/);
  const v = C.validateDecoration({ id: 'dc-gato', name: 'Gato', support: 'wall', size: 's', src: 'https://capri.example/a.png' }).item;
  assert.match(A.pieceInner(v, {}), /href="https:\/\/capri\.example\/a\.png"/);
  assert.deepEqual(A.boxOf(C.itemOf('rug-grid')), { x: -320, y: -85, w: 640, h: 170 }, 'la alfombra se ancla en el centro');
  assert.deepEqual(A.boxOf(C.itemOf('plant')), { x: -75, y: -240, w: 150, h: 240 }, 'lo del piso se ancla abajo al centro');
});

test('el cuarto junta piezas, hora y clima; cada combinación sale bien armada', () => {
  const st = C.makeState();
  for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const sky of ['clear', 'cloud', 'rain', 'storm', 'snow', 'fog']) {
    const svg = A.drawRoom(st, { ...SCENE, phase, sky }, { poseSrc: 'p.png', label: 'x' });
    assert.ok(svg.startsWith('<svg viewBox="0 0 1080 1920"') && svg.endsWith('</svg>'));
    assert.ok(balanced(svg), `${phase}/${sky}`);
    assert.equal(svg.includes('class="rain"'), sky === 'rain' || sky === 'storm');
    assert.equal(svg.includes('class="snow"'), sky === 'snow');
  }
  const svg = A.drawRoom(st, SCENE, { poseSrc: 'p.png' });
  assert.equal((svg.match(/class="piece"/g) || []).length, st.pieces.length);
  assert.ok(svg.includes('href="p.png"'));
});

test('el fondo con dibujo reemplaza al de formas; la ventana sigue mostrando la vista detrás', () => {
  const st = C.makeState();
  const art = new Set(['bg-night', 'view-city']);
  const svg = A.drawRoom(st, { ...SCENE, phase: 'night' }, { art, bgSrc: (ph) => `room/room-${ph}.png`, src: (it) => `room/${it.file}.png`, poseSrc: 'p.png' });
  assert.ok(svg.includes('href="room/room-night.png"'));
  assert.ok(svg.includes('href="room/room-view-city.png"'));
  assert.ok(svg.indexOf('room-view-city') < svg.indexOf('room-night.png'), 'la vista va detrás del fondo');
  assert.ok(!A.drawRoom(st, SCENE, { art, bgSrc: (ph) => `room/room-${ph}.png`, poseSrc: 'p.png' }).includes('room-day.png'), 'sin dibujo del día usa formas');
});

test('el orden: la alfombra al fondo, Capri en su capa, y lo que subes de capa queda delante', () => {
  let st = C.makeState();
  const plant = st.pieces.find((p) => p.id === 'plant').u;
  st = C.updatePiece(st, plant, { z: 30 }).state;
  const svg = A.drawRoom(st, SCENE, { poseSrc: 'p.png' });
  const at = (needle) => svg.indexOf(needle);
  assert.ok(at('data-id="rug-grid"') < at('data-capri'), 'alfombra antes que Capri');
  assert.ok(at('data-capri') < at(`data-u="${plant}"`), 'la planta con capa 30 queda delante de Capri');
});

test('dormida y con cama, Capri está sobre la cama; sin cama se queda de pie en el centro', () => {
  const st = C.makeState();
  const sleep = A.drawRoom(st, { ...SCENE, what: 'sleep', pose: 'curl-sleep', phase: 'night' }, { poseSrc: 'p.png' });
  assert.match(sleep, /<image href="p\.png" x="(\d+(\.\d)?)" y="[\d.]+" width="384"/, 'más chica, sobre la cama');
  const bedX = 0.25 * 1080;
  const x = Number(/<image href="p\.png" x="([\d.]+)"/.exec(sleep)[1]);
  assert.ok(Math.abs(x + 192 - bedX) < 1);
  const noBed = { ...st, pieces: st.pieces.filter((p) => p.id !== 'bed') };
  assert.match(A.drawRoom(noBed, { ...SCENE, what: 'sleep', pose: 'curl-sleep' }, { poseSrc: 'p.png' }), /x="300" y="[\d.]+" width="480"/);
});

test('la pieza elegida se marca y el texto de las etiquetas no rompe el dibujo', () => {
  const st = C.makeState();
  const u = st.pieces[1].u;
  assert.ok(A.drawRoom(st, SCENE, { poseSrc: 'p.png', selected: u }).includes('class="sel"'));
  assert.ok(!A.drawRoom(st, SCENE, { poseSrc: 'p.png' }).includes('class="sel"'));
  assert.ok(!A.drawRoom(st, SCENE, { poseSrc: 'p.png', label: 'a"><script>' }).includes('<script>'));
});

test('una decoración de la tienda se dibuja con la imagen que da la pantalla', () => {
  const it = { id: 'dc-uno', custom: true, store: true, kind: 'floor', w: 160, h: 160, name: { es: 'Uno' } };
  assert.match(A.pieceInner(it, { src: (x) => `https://h/decor/${x.id}.png` }), /href="https:\/\/h\/decor\/dc-uno\.png"/);
  assert.equal(A.pieceInner(it, {}), '');
});

test('de madrugada (dawn) se usa el dibujo del día, no las formas', () => {
  const st = C.makeState();
  const art = new Set(['bg-day', 'bg-dusk', 'bg-night']);
  const svg = A.drawRoom(st, { ...SCENE, phase: 'dawn' }, { art, bgSrc: (ph) => `r-${ph}.png`, poseSrc: 'p.png' });
  assert.ok(svg.includes('href="r-day.png"'));
  assert.ok(!svg.includes('r-dawn.png'));
});
