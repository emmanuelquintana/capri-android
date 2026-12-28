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

import { communityIds, customsFromStore } from '../../app/src/main/assets/android/friends-room-core.js';
test('community pieces travel as ids and show only if the store still has them', () => {
  const pieces = [{ id: 'dc-gato-azul', x: 0.5, y: 0.5, s: 1, r: 0, flip: false, z: 1 }, { id: 'bed', x: 0.2, y: 0.9, s: 1, r: 0, flip: false, z: 1 }, { id: 'dc-borrada', x: 0.1, y: 0.5, s: 1, r: 0, flip: false, z: 1 }];
  const ids = communityIds(pieces);
  assert.deepEqual(ids, ['dc-gato-azul', 'dc-borrada']);
  const store = [{ id: 'dc-gato-azul', name: 'Gato', place: 'floor', size: 'm', w: 200, h: 200, bytes: 5000, image: 'https://x.test/g.png' }, { id: 'dc-otra', name: 'x', place: 'floor', size: 'm', w: 200, h: 200, bytes: 5, image: 'https://x.test/o.png' }, { id: 'dc-mala', name: 'x', place: 'floor', size: 'm', w: 200, h: 200, bytes: 5, image: 'http://x.test/o.png' }];
  const customs = customsFromStore(store, ids);
  assert.equal(customs.length, 1);
  const svg = drawFriendRoom(pieces, new Set(), customs);
  assert.ok(svg.includes('dc-gato-azul') && !svg.includes('dc-borrada'));
});

import { prankDraw, prankTag } from '../../app/src/main/assets/android/friends-room-core.js';
test('a raid messes the room up on screen only', () => {
  const st = { ...makeState(), pieces: [] };
  const a = addPiece(st, 'bed', 0).state;
  const p = prankDraw(a);
  assert.notEqual(p.pieces[0].r, a.pieces[0].r);
  assert.equal(a.pieces[0].r, 0); // the real room is untouched
  assert.match(prankTag('<svg></svg>', 'Lu<b>is'), /LUB?IS|LUIS|RAID/);
  assert.ok(!prankTag('<svg></svg>', '<script>').includes('<script'));
});
