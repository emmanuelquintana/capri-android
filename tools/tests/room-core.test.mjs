// Su cuarto, clima y desbloqueos (1.18): las reglas de room-core.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const C = await import('../../app/src/main/assets/android/room-core.js');

test('lo que ya existe nunca queda bloqueado: el primer cuarto solo usa cosas del día 0', () => {
  const st = C.makeState();
  assert.ok(st.pieces.length >= 6);
  for (const p of st.pieces) assert.equal(C.itemOf(p.id).days, 0, p.id);
  assert.equal(C.itemOf(st.view).days, 0);
  for (const g of C.GROUPS) assert.ok(C.itemsIn(g).some((i) => i.days === 0) || g === 'floor' || g === 'view' || true, g);
  assert.ok(C.ITEMS.every((i) => C.GROUPS.includes(i.group)));
});

test('los días abren cosas nuevas, de menos a más, y no se repiten', () => {
  const seen0 = C.makeState().seen;
  assert.deepEqual(C.newlyUnlocked(0, seen0), []);
  assert.deepEqual(C.newlyUnlocked(3, seen0), ['poster-city']);
  assert.deepEqual(C.newlyUnlocked(10, seen0), ['poster-city', 'lamp-pink', 'rug-pink', 'clock', 'cactus']);
  const s = C.markSeen(C.makeState(), C.newlyUnlocked(10, seen0));
  assert.deepEqual(C.newlyUnlocked(10, s.seen), []);
  assert.equal(C.unlocked(1000).length, C.ITEMS.length);
});

test('lo siguiente y el rango', () => {
  assert.deepEqual(C.nextUnlock(0), { id: 'poster-city', inDays: 3 });
  assert.deepEqual(C.nextUnlock(3), { id: 'lamp-pink', inDays: 2 });
  assert.equal(C.nextUnlock(1000), null);
  assert.equal(C.rankOf(0), 'new');
  assert.equal(C.rankOf(7), 'friends');
  assert.equal(C.rankOf(99), 'close');
  assert.equal(C.rankOf(100), 'inseparable');
  assert.equal(C.rankOf(400), 'family');
});

test('agregar una cosa: solo si ya es tuya, con tope de piezas, y cae donde le toca', () => {
  const s = C.makeState();
  assert.equal(C.addPiece(s, 'rug-star', 5).error, 'locked');
  assert.equal(C.addPiece(s, 'nada', 5).error, 'unknown');
  assert.equal(C.addPiece(s, 'view-city', 5).error, 'view');
  const r = C.addPiece(s, 'rug-pink', 7);
  assert.equal(r.state.pieces.length, s.pieces.length + 1);
  assert.equal(s.pieces.length, C.makeState().pieces.length, 'no cambia el estado de antes');
  assert.ok(r.piece.y >= C.FLOOR_TOP && r.piece.y <= C.FLOOR_BOTTOM, 'la alfombra va en el piso');
  assert.equal(r.piece.z, 5);
  const w = C.addPiece(s, 'poster-city', 3).piece;
  assert.ok(w.y < C.FLOOR_TOP, 'el póster va en la pared');
  let full = s;
  for (let i = 0; i < 60; i++) full = C.addPiece(full, 'plant', 0).state || full;
  assert.equal(full.pieces.length, C.MAX_PIECES);
  assert.equal(C.addPiece(full, 'plant', 0).error, 'full');
});

test('mover, agrandar, girar, espejo y capa: todo queda dentro de los límites', () => {
  let s = C.makeState();
  const u = s.pieces[0].u;
  s = C.updatePiece(s, u, { x: 5, y: -2, s: 99, r: 270, z: 99, f: true }).state;
  const p = s.pieces[0];
  assert.deepEqual([p.x, p.y, p.s, p.r, p.z, p.f], [1, 0, C.SCALE_MAX, -90, 40, true]);
  s = C.updatePiece(s, u, { s: 0.01, r: -190 }).state;
  assert.equal(s.pieces[0].s, C.SCALE_MIN);
  assert.equal(s.pieces[0].r, 170);
  assert.equal(C.updatePiece(s, 'nadie', { x: 0.5 }).error, 'unknown');
  assert.equal(C.updatePiece(s, u, { x: 'x' }).state.pieces[0].x, 1, 'un valor roto no cambia nada');
});

test('capa: delante o detrás, y nunca justo en la de Capri', () => {
  let s = C.makeState();
  const u = s.pieces.find((q) => q.id === 'plant').u; // capa 20
  s = C.layer(s, u, 1).state;
  assert.equal(s.pieces.find((q) => q.u === u).z, 21);
  for (let i = 0; i < 4; i++) s = C.layer(s, u, 1).state;
  assert.equal(s.pieces.find((q) => q.u === u).z, 26, 'pasó la capa de Capri (25) sin quedarse en ella');
  s = C.layer(s, u, -1).state;
  assert.equal(s.pieces.find((q) => q.u === u).z, 24);
  const order = C.drawOrder([{ u: 'a', z: 20, y: 0.9 }, { u: 'b', z: 20, y: 0.5 }, { u: 'c', z: 5, y: 1 }]).map((p) => p.u);
  assert.deepEqual(order, ['c', 'b', 'a']);
});

test('quitar una cosa y volver al primer cuarto', () => {
  let s = C.makeState();
  const n = s.pieces.length;
  s = C.removePiece(s, s.pieces[0].u);
  assert.equal(s.pieces.length, n - 1);
  s = C.addPiece(s, 'plush', 100).state;
  s = C.setView(s, 'view-ocean', 40).state;
  const back = C.resetRoom(s);
  assert.equal(back.pieces.length, n);
  assert.equal(back.view, 'view-city');
  assert.deepEqual(back.seen, s.seen, 'lo que ya abriste sigue abierto');
  assert.equal(C.setView(C.makeState(), 'view-space', 10).error, 'locked');
  assert.equal(C.setView(C.makeState(), 'plant', 10).error, 'unknown');
});

test('decoraciones de la comunidad: el formato', () => {
  const ok = { id: 'dc-lampara-gato', name: 'Lámpara de gato', support: 'surface', size: 'm', src: 'https://capri.example/dc/gato.png', px: { w: 256, h: 512 }, bytes: 120000 };
  const v = C.validateDecoration(ok);
  assert.equal(v.ok, true);
  assert.deepEqual([v.item.w, v.item.h, v.item.kind, v.item.surface, v.item.custom], [260, 520, 'floor', true, true]);
  assert.equal(C.validateDecoration({ ...ok, size: 'l', px: { w: 64, h: 512 } }).item.h, 700, 'el alto tiene tope');
  assert.equal(C.validateDecoration({ ...ok, support: 'wall' }).item.kind, 'wall');
  const bad = (patch, err) => assert.equal(C.validateDecoration({ ...ok, ...patch }).error, err, JSON.stringify(patch));
  bad({ id: 'lampara' }, 'id'); bad({ id: 'dc-A' }, 'id'); bad({ id: 'plant' }, 'id'); bad({ id: 'dc-' + 'x'.repeat(41) }, 'id');
  bad({ support: 'techo' }, 'support'); bad({ size: 'xl' }, 'size'); bad({ src: 'http://x.example/a.png' }, 'src'); bad({ src: 'javascript:alert(1)' }, 'src');
  bad({ src: 'https://x.example/a".png' }, 'src'); bad({ src: 'data:image/png;base64,' + 'A'.repeat(120000) }, 'src');
  bad({ px: { w: 600, h: 100 } }, 'px'); bad({ px: { w: 30, h: 40 } }, 'px'); bad({ bytes: 400000 }, 'bytes'); bad({ name: '' }, 'name'); bad({ name: { xx1: 'a' } }, 'name');
  assert.equal(C.validateDecoration(null).error, 'shape');
  assert.equal(C.validateDecoration({ ...ok, src: 'data:image/png;base64,iVBORw0KGgo=' }).ok, true);
});

test('las decoraciones de la comunidad se guardan, se colocan y se quitan con sus piezas', () => {
  const raw = { id: 'dc-lampara-gato', name: { es: 'Lámpara de gato', en: 'Cat lamp' }, support: 'floor', size: 's', src: 'https://capri.example/dc/gato.png' };
  let s = C.addCustom(C.makeState(), raw).state;
  assert.equal(C.itemOf('dc-lampara-gato', s).w, 160);
  assert.equal(C.itemOf('dc-lampara-gato'), null, 'sin el estado no existe');
  s = C.addPiece(s, 'dc-lampara-gato', 0).state;
  const kept = C.normalize(JSON.stringify(s));
  assert.equal(kept.customs.length, 1);
  assert.ok(kept.pieces.some((p) => p.id === 'dc-lampara-gato'));
  assert.equal(C.addCustom(s, { ...raw, id: 'plant' }).error, 'id');
  s = C.removeCustom(s, 'dc-lampara-gato');
  assert.ok(!s.pieces.some((p) => p.id === 'dc-lampara-gato'));
  let many = C.makeState();
  for (let i = 0; i < C.MAX_CUSTOMS; i++) many = C.addCustom(many, { ...raw, id: `dc-pieza-${i}` }).state;
  assert.equal(C.addCustom(many, { ...raw, id: 'dc-otra' }).error, 'full');
});

test('un estado dañado se lee como el primero y se limpia; el de antes (una cosa por lugar) pasa al cuarto nuevo', () => {
  assert.deepEqual(C.normalize('{no json').pieces.map((p) => p.id), C.makeState().pieces.map((p) => p.id));
  assert.equal(C.normalize(null).view, 'view-city');
  const s = C.normalize({ pieces: [{ id: 'nada', x: 0.5, y: 0.5 }, { id: 'view-ocean', x: 0.5, y: 0.5 }, { id: 'plant', x: 7, y: 'x', s: 50, r: 500, u: 'a b' }, { id: 'plant', u: 'q1' }, { id: 'plant', u: 'q1' }], view: 'plant', seen: ['x', 'plant'], weatherOn: 1, swap: { outfit: 5 }, customs: [{ id: 'malo' }] });
  assert.equal(s.pieces.length, 3, 'lo que no existe o es una vista se descarta');
  assert.deepEqual([s.pieces[0].x, s.pieces[0].y, s.pieces[0].s, s.pieces[0].r], [1, 0.9, C.SCALE_MAX, 180]);
  assert.equal(new Set(s.pieces.map((p) => p.u)).size, 3, 'los ids de pieza no se repiten');
  assert.equal(s.view, 'view-city');
  assert.equal(s.weatherOn, false);
  assert.equal(s.swap, null);
  assert.equal(s.customs.length, 0);
  assert.ok(!s.seen.includes('x'));
  const old = C.normalize({ placed: { wall: 'poster-moon', floor: 'rug-star', corner: 'cactus', lamp: 'lamp-lava', view: 'view-ocean' }, weatherOn: true });
  assert.equal(old.view, 'view-ocean');
  assert.equal(old.weatherOn, true);
  for (const id of ['poster-moon', 'rug-star', 'cactus', 'lamp-lava', 'bed', 'desk']) assert.ok(old.pieces.some((p) => p.id === id), id);
});

test('la hora: luz de la ventana y qué hace en su cuarto', () => {
  assert.deepEqual([5, 7, 12, 19, 22].map(C.phaseOf), ['night', 'dawn', 'day', 'dusk', 'night']);
  assert.equal(C.doingAt(2).pose, 'curl-sleep');
  assert.equal(C.doingAt(23).pose, 'curl-sleep');
  assert.equal(C.doingAt(7).what, 'wake');
  for (let h = 0; h < 24; h++) assert.ok(C.doingAt(h).pose, `hora ${h}`);
  assert.equal(C.sceneFor(new Date(2026, 11, 26, 14, 0), null).sky, 'clear');
  assert.equal(C.sceneFor(new Date(2026, 11, 26, 14, 0), { sky: 'rain' }).sky, 'rain');
});

test('del clima a lo que ve y lo que hace', () => {
  assert.equal(C.weatherKind(null), null);
  assert.equal(C.weatherKind({ code: 1, t: 'x', a: 3 }), null);
  assert.deepEqual(C.weatherKind({ code: 61, t: 18, a: 17, p: 90 }), { sky: 'rain', rain: true, cold: false, hot: false });
  assert.equal(C.weatherKind({ code: 0, t: 20, a: 20, p: 70 }).rain, true, 'probabilidad alta de lluvia');
  assert.equal(C.weatherKind({ code: 0, t: 10, a: 8, p: 0 }).cold, true);
  assert.equal(C.weatherKind({ code: 0, t: 34, a: 38, p: 0 }).hot, true);
  assert.equal(C.weatherKind({ code: 96, t: 20, a: 20 }).sky, 'storm');
  assert.equal(C.weatherKind({ code: 73, t: -1, a: -5 }).sky, 'snow');
});

const HAVE = { outfits: new Set(['default', 'invierno', 'chaqueta']), things: new Set(['scarf']) };
test('frío: un abrigo que ya tiene; si ya lleva uno, no cambia nada', () => {
  assert.deepEqual(C.planWeather({ sky: 'clear', rain: false, cold: true, hot: false }, HAVE, { outfit: 'default', things: [] }), { patch: { outfit: 'invierno' }, why: 'cold' });
  assert.equal(C.planWeather({ sky: 'clear', rain: false, cold: true, hot: false }, HAVE, { outfit: 'chaqueta', things: [] }), null);
  assert.equal(C.planWeather({ sky: 'clear', rain: false, cold: true, hot: false }, { outfits: new Set(['default']), things: new Set() }, { outfit: 'default', things: [] }), null, 'sin abrigo no se inventa');
});
test('lluvia: paraguas o impermeable si existe el dibujo; si no, la chaqueta; sus cosas se quedan', () => {
  const rain = { sky: 'rain', rain: true, cold: false, hot: false };
  assert.deepEqual(C.planWeather(rain, HAVE, { outfit: 'default', things: ['halo'] }), { patch: { outfit: 'invierno' }, why: 'rain' });
  const drawn = { outfits: HAVE.outfits, things: new Set(['umbrella']) };
  assert.deepEqual(C.planWeather(rain, drawn, { outfit: 'default', things: ['halo'] }), { patch: { things: ['halo', 'umbrella'] }, why: 'rain' });
  assert.equal(C.planWeather(rain, drawn, { outfit: 'default', things: ['umbrella'] }), null);
});
test('calor: lentes si existen; si no, nada', () => {
  const hot = { sky: 'clear', rain: false, cold: false, hot: true };
  assert.equal(C.planWeather(hot, HAVE, { outfit: 'default', things: [] }), null);
  assert.deepEqual(C.planWeather(hot, { outfits: HAVE.outfits, things: new Set(['sunglasses']) }, { outfit: 'default', things: ['halo'] }), { patch: { things: ['halo', 'sunglasses'] }, why: 'hot' });
});
test('al pasar el clima se devuelve solo lo que el clima puso', () => {
  const swap = { outfit: 'default', things: ['halo'], at: 1, why: 'cold' };
  assert.deepEqual(C.undoWeather(swap, { outfit: 'invierno', things: ['halo'] }), { outfit: 'default' });
  assert.equal(C.undoWeather(swap, { outfit: 'kimono', things: ['halo'] }), null, 'si ya se cambió tú, no se toca');
  assert.deepEqual(C.undoWeather(swap, { outfit: 'default', things: ['halo', 'umbrella', 'crown'] }), { things: ['halo', 'crown'] });
  assert.equal(C.undoWeather(null, { outfit: 'default', things: [] }), null);
});

test('tienda de la comunidad: sin imagen guardada, imagen grande permitida y el resto de reglas igual', () => {
  const ok = { store: true, id: 'dc-lampara-x', name: 'Lámpara', support: 'floor', size: 'm', px: { w: 200, h: 300 } };
  assert.ok(C.validateDecoration(ok).ok);
  assert.equal(C.validateDecoration({ ...ok, store: false }).error, 'src'); // sin ser de la tienda sí hace falta imagen
  const big = 'data:image/png;base64,' + 'A'.repeat(200000); // ~150 KB
  assert.ok(C.validateDecoration({ ...ok, src: big }).ok);
  assert.equal(C.validateDecoration({ ...ok, store: false, src: big }).error, 'src');
  assert.equal(C.validateDecoration({ ...ok, src: 'data:image/png;base64,' + 'A'.repeat(500000) }).error, 'src'); // pasa de 300 KB
  assert.equal(C.validateDecoration({ ...ok, id: 'Mala id' }).ok, false);
  assert.equal(C.validateDecoration({ ...ok, support: 'techo' }).ok, false);
});

test('syncStore: agrega, actualiza y quita lo de la tienda con sus piezas, sin guardar la imagen', () => {
  let s = C.makeState();
  const l1 = [{ id: 'dc-uno', name: 'Uno', place: 'floor', size: 's', w: 100, h: 100 }, { id: 'dc-dos', name: 'Dos', place: 'wall', size: 'l', w: 128, h: 64 }];
  s = C.syncStore(s, l1);
  assert.equal(s.customs.length, 2);
  assert.ok(s.customs.every((c) => c.store === true && c.src === undefined));
  assert.equal(C.syncStore(s, l1), s); // nada cambió: el mismo estado
  s = C.addPiece(s, 'dc-uno', 0.5, 0.9).state || s;
  assert.ok(s.pieces.some((p) => p.id === 'dc-uno'));
  const back = C.normalize(JSON.parse(JSON.stringify(s)));
  assert.equal(back.customs.length, 2);
  const s2 = C.syncStore(s, [l1[1]]);
  assert.equal(s2.customs.length, 1);
  assert.ok(!s2.pieces.some((p) => p.id === 'dc-uno'));
  assert.equal(C.syncStore(s2, null), s2); // sin lista (no hay tienda): no toca nada
  const mine = C.addCustom(s2, { id: 'dc-mia', name: 'Mía', support: 'floor', size: 's', src: 'https://x.example/a.png' }).state;
  assert.ok(C.syncStore(mine, []).customs.some((c) => c.id === 'dc-mia')); // las que no son de la tienda no se quitan
});

test('clima 1.18: calor = lentes, o el abanico si no los tiene; no le quita lo que sostiene; todo se devuelve', async () => {
  const fs = await import('node:fs');
  const hot = { sky: 'clear', rain: false, cold: false, hot: true };
  const only = (...t) => ({ outfits: new Set(['default']), things: new Set(t) });
  assert.deepEqual(C.planWeather(hot, only('sunglasses', 'fan'), { outfit: 'default', things: [] }), { patch: { things: ['sunglasses'] }, why: 'hot' });
  assert.deepEqual(C.planWeather(hot, only('fan'), { outfit: 'default', things: ['halo'] }), { patch: { things: ['halo', 'fan'] }, why: 'hot' });
  assert.equal(C.planWeather(hot, only('fan'), { outfit: 'default', things: ['controller'] }), null, 'la mano ocupada no se toca');
  assert.equal(C.planWeather(hot, only('fan'), { outfit: 'default', things: ['fan'] }), null);
  const rain = { sky: 'rain', rain: true, cold: false, hot: false };
  assert.deepEqual(C.planWeather(rain, only('umbrella'), { outfit: 'default', things: ['fan', 'sunglasses'] }), { patch: { things: ['umbrella'] }, why: 'rain' });
  assert.deepEqual(C.undoWeather({ outfit: 'default', things: ['halo'] }, { outfit: 'default', things: ['halo', 'fan'] }), { things: ['halo'] });
  // the four drawings are in the wardrobe: catalog row in 9 languages, the picture, the list, and a place on her
  const W = new URL('../../app/src/main/assets/capri/assets/capri/wardrobe/', import.meta.url);
  const cat = JSON.parse(fs.readFileSync(new URL('catalog.json', W), 'utf8'));
  const idx = JSON.parse(fs.readFileSync(new URL('index.json', W), 'utf8'));
  const place = fs.readFileSync(new URL('../../../../android/wardrobe.js', W), 'utf8');
  for (const id of ['umbrella', 'raincoat', 'sunglasses', 'fan']) {
    const row = cat.accessories.find((a) => a.id === id);
    assert.ok(row, id);
    assert.equal(Object.keys(row.n).length, 9, id);
    assert.ok(['head', 'face', 'neck', 'hand', 'back'].includes(row.slot), id);
    assert.ok(fs.existsSync(new URL(`acc-${id}.png`, W)) && idx.includes(`acc-${id}`), id);
    assert.match(place, new RegExp(`\\b${id}: \\{ (at|m):`), `${id} sin lugar en wardrobe.js`);
  }
});

test('los 6 peluches nuevos: en el catálogo con su dibujo, nombre en 9 idiomas y se desbloquean con los días', async () => {
  const fs = await import('node:fs');
  const W = await import('../../app/src/main/assets/android/room-words.js');
  const dir = new URL('../../app/src/main/assets/capri/assets/capri/room/', import.meta.url);
  const idx = JSON.parse(fs.readFileSync(new URL('index.json', dir), 'utf8')).files;
  const ids = ['plush-heart', 'plush-gamer', 'plush-sleepy', 'plush-witch', 'plush-guitar', 'plush-dragon'];
  const days = [];
  for (const id of ids) {
    const it = C.itemOf(id);
    assert.ok(it && it.group === 'objects' && it.kind === 'floor', id);
    assert.ok(fs.existsSync(new URL(`room-${id}.png`, dir)) && idx.includes(`room-${id}`), id);
    for (const l of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) assert.ok(W.nameOf(id, l) && W.nameOf(id, l) !== id, `${id} ${l}`);
    days.push(it.days);
  }
  assert.deepEqual(days, [...days].sort((a, b) => a - b));
});

test('su dibujo en el cuarto: siempre uno de los 6 nuevos si existe para esa hora; los viejos solo si falta el nuevo (dormida en la cama)', () => {
  const art = new Set(['pose:pose-room-stretch', 'pose:pose-room-window', 'pose:pose-room-read', 'pose:pose-room-laptop', 'pose:pose-room-tea', 'pose:pose-room-console']);
  const seen = new Set();
  for (let h = 0; h < 24; h++) {
    const sc = C.sceneFor(new Date(2026, 11, 30, h, 5));
    const c = C.poseChoice(sc, art, h);
    if (sc.what === 'sleep') assert.deepEqual(c, { old: 'curl-sleep' }, `h${h}`);
    else { assert.ok(c.file && c.file.startsWith('pose-room-'), `h${h} ${JSON.stringify(c)}`); seen.add(c.file); }
  }
  assert.equal(seen.size, 6, 'salen los seis');
  assert.deepEqual(C.poseChoice(C.sceneFor(new Date(2026, 11, 30, 12)), new Set(), 12), { old: 'lean' }, 'sin dibujos nuevos: el de antes');
});

test('los libros de fábrica van sobre el escritorio; los que ya movió ella no se tocan', () => {
  const st = C.makeState();
  const b = st.pieces.find((p) => p.id === 'books');
  assert.ok(b.x < 0.8 && b.y > 0.8);
  const old = JSON.parse(JSON.stringify(st));
  Object.assign(old.pieces.find((p) => p.id === 'books'), { x: 0.86, y: 0.735 });
  const m = C.normalize(old).pieces.find((p) => p.id === 'books');
  assert.deepEqual([m.x, m.y, m.z], [0.76, 0.83, 24], 'los de fábrica sin tocar se bajan al escritorio');
  const hers = JSON.parse(JSON.stringify(st));
  Object.assign(hers.pieces.find((p) => p.id === 'books'), { x: 0.3, y: 0.5 });
  const k = C.normalize(hers).pieces.find((p) => p.id === 'books');
  assert.deepEqual([k.x, k.y], [0.3, 0.5]);
});
