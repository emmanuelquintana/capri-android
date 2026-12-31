// (1.18) The pure part of «ver su cuarto» and tradeos: what of my room a code carries, how a friend's room is drawn and how a trade changes my room.
import { ITEMS, addPiece, removePiece, sceneFor, makeState, validateDecoration } from './room-core.js';
import { drawRoom } from './room-art.js';

export const OFFICIAL = new Map(ITEMS.filter((i) => i.kind !== 'view').map((i) => [i.id, i]));
const ART = '../capri/assets/capri/room/';

/** The pieces of my room that a code can carry: only Capri's own, with where they stand. */
export function myPieces(state) {
  const shop = new Set((state.customs || []).filter((c) => c.store === true).map((c) => c.id));
  return state.pieces.filter((p) => OFFICIAL.has(p.id) || shop.has(p.id)).map((p) => ({ id: p.id, x: p.x, y: p.y, s: p.s, r: p.r, flip: !!p.f, z: p.z }));
}
export const myPieceIds = (state) => [...new Set(myPieces(state).map((p) => p.id))];

/** The room of a friend as a read-only drawing (never saved anywhere). */
export function drawFriendRoom(pieces, art, customs = []) {
  const st = makeState();
  st.customs = customs;
  const have = new Set([...OFFICIAL.keys(), ...customs.map((c) => c.id)]);
  st.pieces = pieces.filter((p) => have.has(p.id)).map((p, k) => ({ u: `f${k}`, id: p.id, x: p.x, y: p.y, s: p.s, r: p.r, f: p.flip, z: p.z }));
  const scene = sceneFor(new Date(), null);
  return drawRoom(st, scene, { art, src: (it) => (it.custom ? it.src : `${ART}${it.file}.png`), bgSrc: (ph) => `${ART}room-${ph}.png`, poseSrc: '', rain: false, label: '' });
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


/** The community pieces a room needs that are not official. */
export const communityIds = (pieces) => [...new Set(pieces.map((p) => p.id).filter((id) => /^dc-[a-z0-9-]{3,40}$/.test(id) && !OFFICIAL.has(id)))];
/** From the store's list (/api/decor, already cleaned twice) to room customs: only the ids the room uses and that the store still has. */
export function customsFromStore(list, ids) {
  const want = new Set(ids), seen = new Set();
  const txt = (v) => String(v && typeof v === 'object' ? v.es || v.en || Object.values(v)[0] : v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 40);
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || !want.has(e.id) || seen.has(e.id) || !/^https:\/\//.test(String(e.image || ''))) continue; // only what the store lists and serves over https
    const r = { id: e.id, name: txt(e.name), support: e.place, size: e.size, src: String(e.image), px: { w: Number(e.w), h: Number(e.h) }, bytes: Number(e.bytes) };
    if (validateDecoration(r).ok) { seen.add(e.id); out.push(r); }
  }
  return out;
}

/** A raid that won: the room looks messed up for a while. ONLY what is drawn changes (nothing is moved or saved): pieces tilt and a tag is sprayed on the wall. */
export function prankDraw(state, name = '') {
  let k = 0;
  const pieces = state.pieces.map((p) => { k += 1; const d = ((k * 37) % 41) - 20; return { ...p, r: Math.max(-180, Math.min(180, p.r + d * 2)), x: Math.max(0.05, Math.min(0.95, p.x + (((k * 53) % 21) - 10) / 300)) }; });
  return { ...state, pieces };
}
export function prankTag(svg, text) {
  const t = String(text || 'RAID').replace(/[^\p{L}\p{N} ]/gu, '').toUpperCase().slice(0, 16) || 'RAID';
  const tag = `<g pointer-events="none" transform="rotate(-9 540 820)"><text x="540" y="820" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="150" fill="none" stroke="#ff2e88" stroke-width="10" stroke-linejoin="round" opacity=".9">RAID</text><text x="540" y="940" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="70" fill="#ff2e88" opacity=".9">${t}</text></g>`;
  return svg.replace(/<\/svg>\s*$/, `${tag}</svg>`);
}
