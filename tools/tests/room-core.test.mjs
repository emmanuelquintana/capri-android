// Su cuarto, clima y desbloqueos (1.18): las reglas de room-core.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const C = await import('../../app/src/main/assets/android/room-core.js');

test('lo que ya existe nunca queda bloqueado: el primer día tiene una cosa por lugar', () => {
  const day1 = new Set(C.unlocked(0));
  for (const slot of C.SLOTS) assert.ok(C.itemsIn(slot).some((i) => day1.has(i.id)), slot);
  for (const [slot, id] of Object.entries(C.DEFAULTS)) { assert.equal(C.itemOf(id).slot, slot); assert.equal(C.itemOf(id).days, 0); }
});

test('los días abren cosas nuevas, de menos a más, y no se repiten', () => {
  assert.deepEqual(C.newlyUnlocked(0, C.makeState().seen), []);
  assert.deepEqual(C.newlyUnlocked(3, C.makeState().seen), ['poster-city']);
  assert.deepEqual(C.newlyUnlocked(10, C.makeState().seen), ['poster-city', 'lamp-pink', 'rug-pink', 'cactus']);
  const s = C.markSeen(C.makeState(), C.newlyUnlocked(10, C.makeState().seen));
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

test('poner una cosa: solo si ya es tuya y en su lugar', () => {
  const s = C.makeState();
  assert.equal(C.place(s, 'rug-star', 5).error, 'locked');
  assert.equal(C.place(s, 'nada', 5).error, 'unknown');
  const r = C.place(s, 'rug-pink', 7);
  assert.equal(r.state.placed.floor, 'rug-pink');
  assert.equal(s.placed.floor, 'rug-grid', 'no cambia el estado de antes');
});

test('un estado dañado se lee como el primero y se limpia', () => {
  assert.deepEqual(C.normalize('{no json'), C.makeState());
  assert.deepEqual(C.normalize(null), C.makeState());
  const s = C.normalize({ placed: { wall: 'rug-pink', floor: 'rug-star', lamp: 'lamp-lava' }, seen: ['x', 'plant'], weatherOn: 1, swap: { outfit: 5 } });
  assert.equal(s.placed.wall, 'poster-neon', 'una cosa de otro lugar se descarta');
  assert.equal(s.placed.floor, 'rug-star');
  assert.equal(s.weatherOn, false);
  assert.equal(s.swap, null);
  assert.ok(!s.seen.includes('x'));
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
