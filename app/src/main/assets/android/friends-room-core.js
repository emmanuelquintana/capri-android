// (1.18) The pure part of «ver su cuarto» and tradeos: what of my room a code carries, how a friend's room is drawn and how a trade changes my room.
import { ITEMS, addPiece, removePiece, sceneFor, makeState } from './room-core.js';
import { drawRoom } from './room-art.js';

export const OFFICIAL = new Map(ITEMS.filter((i) => i.kind !== 'view').map((i) => [i.id, i]));
const ART = '../capri/assets/capri/room/';

/** The pieces of my room that a code can carry: only Capri's own, with where they stand. */
export function myPieces(state) {
  return state.pieces.filter((p) => OFFICIAL.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y, s: p.s, r: p.r, flip: !!p.f, z: p.z }));
}
export const myPieceIds = (state) => [...new Set(myPieces(state).map((p) => p.id))];

/** The room of a friend as a read-only drawing (never saved anywhere). */
export function drawFriendRoom(pieces, art) {
  const st = makeState();
  st.pieces = pieces.filter((p) => OFFICIAL.has(p.id)).map((p, k) => ({ u: `f${k}`, id: p.id, x: p.x, y: p.y, s: p.s, r: p.r, f: p.flip, z: p.z }));
  const scene = sceneFor(new Date(), null);
  return drawRoom(st, scene, { art, src: (it) => `${ART}${it.file}.png`, bgSrc: (ph) => `${ART}room-${ph}.png`, poseSrc: '', rain: false, label: '' });
}
export async function loadArt() {
  try {
    const res = await fetch(`${ART}index.json`);
    const files = new Set((await res.json())?.files || []);
    return new Set([...ITEMS.filter((i) => files.has(i.file)).map((i) => i.id), ...['day', 'dusk', 'night'].filter((p) => files.has(`room-${p}`)).map((p) => `bg-${p}`)]);
  } catch { return new Set(); }
}

/** My room changes because of a finished trade: take the piece I gave, add the one I got. { error } when it cannot, and nothing changes. */
export function swapInRoom(state, give, got, days) {
  let st = state;
  if (give) {
    const mine = [...st.pieces].reverse().find((p) => p.id === give);
    if (!mine) return { error: 'notOwned' };
    st = removePiece(st, mine.u);
  }
  if (got) {
    const r = addPiece(st, got, days);
    if (r.error) return { error: r.error === 'full' ? 'full' : 'locked' };
    st = r.state;
  }
  return { state: st };
}

