import test from 'node:test';
import assert from 'node:assert/strict';
import { R, rtext } from '../../app/src/main/assets/android/friends-room-words.js';
import { swapInRoom, drawFriendRoom, myPieces } from '../../app/src/main/assets/android/friends-room-core.js';
import { makeState, addPiece } from '../../app/src/main/assets/android/room-core.js';

test('every language has every line of rooms and trades', () => {
  const keys = Object.keys(R.es);
  for (const l of Object.keys(R)) assert.deepEqual(Object.keys(R[l]).sort(), [...keys].sort(), l);
  assert.equal(Object.keys(R).length, 9);
  assert.match(rtext('en', 'done', { piece: 'lamp' }), /lamp/);
});

test('a trade changes my room only if both the piece I give and the one I get fit', () => {
  let st = { ...makeState(), pieces: [] };
  st = addPiece(st, 'poster-neon', 0).state;
  const ok = swapInRoom(st, 'poster-neon', 'rug-grid', 0);
  assert.ok(ok.state.pieces.some((p) => p.id === 'rug-grid') && !ok.state.pieces.some((p) => p.id === 'poster-neon'));
  assert.equal(swapInRoom(st, 'clock', 'rug-grid', 0).error, 'notOwned');
  assert.equal(swapInRoom(st, 'poster-neon', 'rug-gold', 0).error, 'locked'); // 200 days
  assert.ok(st.pieces.some((p) => p.id === 'poster-neon')); // untouched
});

test('a friend’s room is drawn read-only and only with Capri’s own pieces', () => {
  const svg = drawFriendRoom([{ id: 'poster-neon', x: 0.5, y: 0.3, s: 1, r: 0, flip: false, z: 10 }, { id: 'dc-algo', x: 0.5, y: 0.5, s: 1, r: 0, flip: false, z: 1 }]);
  assert.match(svg, /^<svg/);
  assert.ok(svg.includes('poster-neon') && !svg.includes('dc-algo'));
  assert.ok(Array.isArray(myPieces({ pieces: [] })));
});
