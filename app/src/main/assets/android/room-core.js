// Su cuarto, el clima y lo que se abre con el tiempo (1.18, Emma: «un espacio que decoras y donde vive cuando no la usas»,
// «paraguas si llueve, abrigo si hace frío», «gestos y poses según el tiempo que llevan juntas», «debe ser editable»). The rules,
// with no screen and no network, so they are tested on their own: the catalog of what goes in her room, the pieces you place (move,
// resize, turn, flip, layer, remove), what the days together open, what she is doing at this hour, what she wears for the weather,
// and the format of a decoration made by the community (validateDecoration). docs/room-format.md has the numbers.
// Kept on this phone (localStorage capri.room); nothing goes to the account or the AI.

export const KEY = 'capri.room';
export const ROOM_W = 1080; // the room is a tall canvas of 1080 x 1920 units; x and y of a piece are fractions 0..1 of it
export const ROOM_H = 1920;
export const FLOOR_TOP = 0.75; // the floor goes from 75% of the height (y .75) down to .97
export const FLOOR_BOTTOM = 0.97;
export const WINDOW = { x0: 0.31, x1: 0.69, y0: 0.17, y1: 0.41 }; // the transparent cut-out of the background art (a view is drawn behind it)
export const MAX_PIECES = 40;
export const MAX_CUSTOMS = 20;
export const CAPRI_Z = 25; // she stands on this layer; a piece above it is in front of her
export const SCALE_MIN = 0.3;
export const SCALE_MAX = 3;
export const GROUPS = ['furniture', 'floor', 'wall', 'objects', 'lights', 'view'];

// What can go in her room. kind: floor (feet on the floor: anchor bottom-center) | rug (flat on the floor: anchor center) | wall (anchor
// center) | view (what is behind the window; only one). w, h = natural size in room units at scale 1. days = days together it takes to
// have it (0 = from the first day: what already exists is never locked). art:true = it only appears when its drawing (room/<file>.png)
// exists; the rest are drawn with shapes when their drawing is missing. file = the name of its drawing when it is not `room-<id>`.
const P = (id, group, kind, w, h, days, extra = {}) => ({ id, group, kind, w, h, days, ...extra });
export const ITEMS = [
  P('bed', 'furniture', 'floor', 520, 300, 0), P('desk', 'furniture', 'floor', 400, 330, 0), P('chair', 'furniture', 'floor', 150, 230, 0),
  P('bookcase', 'furniture', 'floor', 260, 560, 25, { art: true }), P('beanbag', 'furniture', 'floor', 280, 220, 50, { art: true }), P('wardrobe', 'furniture', 'floor', 240, 520, 70, { art: true }),
  P('rug-grid', 'floor', 'rug', 640, 170, 0), P('rug-pink', 'floor', 'rug', 640, 170, 7), P('rug-star', 'floor', 'rug', 640, 170, 30), P('rug-gold', 'floor', 'rug', 640, 170, 200),
  P('poster-neon', 'wall', 'wall', 170, 230, 0), P('poster-city', 'wall', 'wall', 170, 230, 3), P('poster-moon', 'wall', 'wall', 170, 230, 14), P('poster-heart', 'wall', 'wall', 170, 230, 60),
  P('wall-shelf', 'wall', 'wall', 300, 90, 0, { art: true }), P('clock', 'wall', 'wall', 130, 130, 10, { art: true }), P('curtains', 'wall', 'wall', 300, 440, 20, { art: true }),
  P('lights', 'wall', 'wall', 520, 150, 35, { art: true }), P('sign', 'wall', 'wall', 240, 120, 55, { art: true }), P('hangplant', 'wall', 'wall', 160, 300, 75, { art: true }),
  P('mirror', 'wall', 'wall', 170, 290, 95, { art: true }), P('banner', 'wall', 'wall', 220, 310, 130, { art: true }),
  P('plant', 'objects', 'floor', 150, 240, 0), P('cactus', 'objects', 'floor', 130, 220, 10), P('robot', 'objects', 'floor', 170, 250, 45), P('plush', 'objects', 'floor', 160, 190, 100),
  P('plush-heart', 'objects', 'floor', 170, 215, 12, { art: true }), P('plush-gamer', 'objects', 'floor', 170, 215, 40, { art: true }), P('plush-sleepy', 'objects', 'floor', 170, 215, 65, { art: true }),
  P('plush-witch', 'objects', 'floor', 170, 215, 85, { art: true }), P('plush-guitar', 'objects', 'floor', 170, 215, 125, { art: true }), P('plush-dragon', 'objects', 'floor', 170, 215, 180, { art: true }),
  P('books', 'objects', 'floor', 170, 120, 0), P('figures', 'objects', 'floor', 220, 150, 21), P('trophies', 'objects', 'floor', 180, 170, 90), P('vinyl', 'objects', 'floor', 210, 190, 150, { file: 'room-vinyls' }),
  P('lamp-cyan', 'lights', 'floor', 120, 400, 0), P('lamp-pink', 'lights', 'floor', 120, 400, 5), P('lamp-lava', 'lights', 'floor', 120, 400, 120), P('lamp-aurora', 'lights', 'floor', 120, 400, 300),
  P('view-city', 'view', 'view', 0, 0, 0), P('view-ocean', 'view', 'view', 0, 0, 40), P('view-mountain', 'view', 'view', 0, 0, 80, { file: 'room-view-mountains' }), P('view-space', 'view', 'view', 0, 0, 365),
].map((i) => ({ file: `room-${i.id}`, ...i }));
// What you are to each other: the title grows with the days (a name on her room, nothing is locked behind it).
export const RANKS = [
  { id: 'new', days: 0 }, { id: 'friends', days: 7 }, { id: 'close', days: 30 }, { id: 'inseparable', days: 100 }, { id: 'family', days: 365 },
];
export const WEATHER_EVERY = 30 * 60000; // the weather is asked at most this often
export const WEATHER_STALE = 3 * 3600000; // a reaction older than this is let go

const base = new Map(ITEMS.map((i) => [i.id, i]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
export const itemsIn = (group) => ITEMS.filter((i) => i.group === group);
/** The piece's default layer: rugs under everything, then the wall, then the floor things (Capri is on CAPRI_Z, above them). */
export const defaultZ = (it) => (it.kind === 'rug' ? 5 : it.kind === 'wall' ? 10 : it.surface ? 30 : 20);

// ---------- decorations made by the community (the format; the web form and the store use the same rules) ----------
export const DECORATION = { sizes: { s: 160, m: 260, l: 400 }, maxHeight: 700, minSide: 64, maxSide: 512, maxBytes: 300 * 1024, maxDataUrl: 80 * 1024, supports: ['floor', 'surface', 'wall'] };
/**
 * One decoration as it arrives { id:'dc-<name>', name (text or {lang:text}), support:'floor'|'surface'|'wall', size:'s'|'m'|'l',
 * src (https URL or data:image/png;base64), px?:{w,h} the picture's pixels, bytes? } → { ok, error?, item? }. item is a catalog entry.
 */
export function validateDecoration(d) {
  const no = (error) => ({ ok: false, error });
  if (!d || typeof d !== 'object') return no('shape');
  if (!/^dc-[a-z0-9-]{3,40}$/.test(String(d.id || ''))) return no('id');
  if (base.has(d.id)) return no('id');
  const support = String(d.support || '');
  if (!DECORATION.supports.includes(support)) return no('support');
  const size = String(d.size || '');
  if (!(size in DECORATION.sizes)) return no('size');
  // store: true = one that the person already has from the community store (its picture was checked there, up to 300 KB): it may come
  // with no src at all (the page asks for the picture when it draws) and its data URL may be as big as the store allows
  const store = d.store === true;
  const src = String(d.src || '');
  const data = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src);
  const maxData = Math.ceil((store ? DECORATION.maxBytes : DECORATION.maxDataUrl) * 4 / 3) + 40;
  if (!(store && !src) && !(data ? src.length <= maxData : /^https:\/\/[^\s"'<>]{4,260}$/.test(src))) return no('src');
  let name = d.name;
  if (typeof name === 'string') name = { es: name, en: name };
  if (!name || typeof name !== 'object') return no('name');
  const clean = {};
  for (const [k, v] of Object.entries(name)) if (typeof v === 'string' && v.trim() && /^[a-z]{2}$/.test(k)) clean[k] = v.trim().slice(0, 40);
  if (!Object.keys(clean).length) return no('name');
  let w = DECORATION.sizes[size];
  let h = w;
  if (d.px) {
    const pw = num(d.px.w, 0);
    const ph = num(d.px.h, 0);
    if (!(pw >= 1 && ph >= 1) || Math.max(pw, ph) > DECORATION.maxSide || Math.max(pw, ph) < DECORATION.minSide) return no('px');
    h = Math.min(DECORATION.maxHeight, Math.round((w * ph) / pw));
  }
  if (d.bytes !== undefined && !(num(d.bytes, Infinity) <= DECORATION.maxBytes)) return no('bytes');
  const item = { id: d.id, group: 'custom', kind: support === 'wall' ? 'wall' : 'floor', surface: support === 'surface', w, h, days: 0, custom: true, store, src, name: clean };
  return { ok: true, item };
}

// ---------- the state ----------
const DEFAULT_PIECES = [ // a first room, only with what exists from day 0: [id, x, y, scale, layer?]
  ['rug-grid', 0.5, 0.93, 1], ['bed', 0.25, 0.9, 1], ['desk', 0.8, 0.9, 1], ['chair', 0.64, 0.93, 1], ['poster-neon', 0.14, 0.3, 1],
  ['plant', 0.07, 0.96, 1], ['books', 0.76, 0.83, 0.8, 24], ['lamp-cyan', 0.97, 0.88, 0.85],
];
let seq = 0;
const uid = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;
export function makePiece(it, x, y, over = {}) {
  return { u: over.u || uid(), id: it.id, x: clamp(num(x, 0.5), 0, 1), y: clamp(num(y, 0.9), 0, 1), s: clamp(num(over.s, 1), SCALE_MIN, SCALE_MAX), r: clamp(Math.round(num(over.r, 0)), -180, 180), f: over.f === true, z: clamp(Math.round(num(over.z, defaultZ(it))), -20, 40) };
}
export function makeState() {
  const pieces = DEFAULT_PIECES.map(([id, x, y, s, z], k) => makePiece(base.get(id), x, y, { s, u: `d${k}`, ...(z ? { z } : {}) }));
  return { v: 2, pieces, view: 'view-city', seen: ITEMS.filter((i) => i.days === 0).map((i) => i.id), weatherOn: false, asked: false, swap: null, last: null, customs: [] };
}
/** The catalog with the community's decorations on this phone: Map id → entry. */
export const catalogOf = (state) => new Map([...base, ...(state?.customs || []).map((c) => [c.id, validateDecoration(c).item]).filter(([, it]) => it)]);
const keepRaw = (c) => (c.store === true
  ? { id: c.id, name: c.name, support: c.support, size: c.size, store: true, ...(c.px ? { px: { w: c.px.w, h: c.px.h } } : {}) } // (its picture is not kept here: the store has it)
  : { id: c.id, name: c.name, support: c.support, size: c.size, src: c.src, ...(c.px ? { px: { w: c.px.w, h: c.px.h } } : {}) });
/** Adds (or replaces) one decoration of the community on this phone: { state } or { error } (the validateDecoration ones, or 'full'). */
export function addCustom(state, raw) {
  const v = validateDecoration(raw);
  if (!v.ok) return { error: v.error };
  const rest = state.customs.filter((c) => c.id !== raw.id);
  if (rest.length >= MAX_CUSTOMS) return { error: 'full' };
  return { state: { ...state, customs: [...rest, keepRaw({ ...raw, name: v.item.name })] }, item: v.item };
}
/** Takes one away, with the pieces of it that were placed. */
export const removeCustom = (state, id) => ({ ...state, customs: state.customs.filter((c) => c.id !== id), pieces: state.pieces.filter((p) => p.id !== id) });
/** Matches the customs of the store to what the person has now (list = the store's own list): adds new, drops gone ones with their pieces. Same state if nothing changed. */
export function syncStore(state, list) {
  if (!Array.isArray(list)) return state;
  let s = state;
  const have = new Set();
  for (const d of list) {
    if (!d || typeof d.id !== 'string') continue;
    const raw = { store: true, id: d.id, name: d.name, support: d.place || d.support, size: d.size, ...(d.w >= 1 && d.h >= 1 ? { px: { w: d.w, h: d.h } } : {}) };
    const old = s.customs.find((c) => c.id === d.id);
    const r = addCustom(s, raw);
    if (r.error) continue;
    have.add(d.id);
    if (!old || JSON.stringify(old) !== JSON.stringify(r.state.customs.find((c) => c.id === d.id))) s = r.state;
  }
  for (const c of s.customs) if (c.store === true && !have.has(c.id)) s = removeCustom(s, c.id);
  return s;
}
export const itemOf = (id, state) => catalogOf(state).get(id) || null;

/** The state as kept: a damaged or missing one reads as the first one; the first version (one thing per place) is moved over. */
export function normalize(raw) {
  let s;
  try { s = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { s = null; }
  const out = makeState();
  if (!s || typeof s !== 'object') return out;
  out.customs = (Array.isArray(s.customs) ? s.customs : []).filter((c) => validateDecoration(c).ok).map(keepRaw).slice(0, MAX_CUSTOMS);
  const cat = catalogOf(out);
  if (Array.isArray(s.pieces)) {
    out.pieces = s.pieces.filter((p) => p && typeof p === 'object' && cat.has(p.id) && cat.get(p.id).kind !== 'view').slice(0, MAX_PIECES).map((p, k) => makePiece(cat.get(p.id), p.x, p.y, { ...p, u: typeof p.u === 'string' && /^[\w-]{1,24}$/.test(p.u) ? p.u : `m${k}` }));
    const seen = new Set();
    out.pieces = out.pieces.map((p) => { if (!seen.has(p.u)) { seen.add(p.u); return p; } return { ...p, u: uid() }; });
  } else if (s.placed && typeof s.placed === 'object') { // v1: one thing per place → the first room with those things in
    const have = makeState();
    for (const id of Object.values(s.placed).filter((x) => base.has(x) && base.get(x).kind !== 'view' && !have.pieces.some((p) => p.id === x))) {
      const at = spotFor(have, base.get(id));
      have.pieces.push(makePiece(base.get(id), at.x, at.y));
    }
    out.pieces = have.pieces.slice(0, MAX_PIECES);
  }
  // (1.18) the factory books were set for a lower desk than the drawn one and floated on the wall: the ones nobody has touched move onto the desk
  for (const p of out.pieces) if (p.u === 'd6' && p.id === 'books' && p.x === 0.86 && p.y === 0.735 && p.s === 0.8) { p.x = 0.76; p.y = 0.83; p.z = 24; }
  const view = s.view || s.placed?.view;
  if (base.get(view)?.kind === 'view') out.view = view;
  if (Array.isArray(s.seen)) out.seen = [...new Set([...out.seen, ...s.seen.filter((id) => base.has(id))])];
  out.weatherOn = s.weatherOn === true;
  out.asked = s.asked === true;
  const w = s.swap;
  if (w && typeof w === 'object' && typeof w.outfit === 'string' && Array.isArray(w.things) && Number.isFinite(w.at)) {
    out.swap = { outfit: w.outfit.slice(0, 40), things: w.things.filter((t) => typeof t === 'string').slice(0, 12), at: w.at, why: String(w.why || '').slice(0, 20) };
  }
  if (s.last && typeof s.last.kind === 'string' && Number.isFinite(s.last.at)) out.last = { kind: s.last.kind.slice(0, 12), at: s.last.at };
  return out;
}

// ---------- editing her room (each returns a new state; { error } when it cannot) ----------
/** Where a new piece lands: floor things on the floor, wall things on the wall, rugs in the middle of the floor; a little apart each time. */
export function spotFor(state, it) {
  const n = state.pieces.filter((p) => p.id === it.id).length;
  const dx = ((n % 5) - 2) * 0.07;
  if (it.kind === 'wall') return { x: clamp(0.5 + dx, 0.1, 0.9), y: it.h > 300 ? 0.28 : 0.32 };
  if (it.kind === 'rug') return { x: 0.5, y: clamp(0.9 + (n % 3) * 0.03, FLOOR_TOP, FLOOR_BOTTOM) };
  return { x: clamp(0.5 + dx, 0.1, 0.9), y: 0.93 };
}
/** Adds one thing to her room: { state, piece } or { error: 'unknown' | 'locked' | 'full' | 'view' }. */
export function addPiece(state, id, days) {
  const it = itemOf(id, state);
  if (!it) return { error: 'unknown' };
  if (it.kind === 'view') return { error: 'view' };
  if (it.days > Math.max(0, Number(days) || 0)) return { error: 'locked' };
  if (state.pieces.length >= MAX_PIECES) return { error: 'full' };
  const at = spotFor(state, it);
  const piece = makePiece(it, at.x, at.y);
  return { state: { ...state, pieces: [...state.pieces, piece] }, piece };
}
/** What is behind her window: { state } or { error: 'unknown' | 'locked' }. */
export function setView(state, id, days) {
  const it = base.get(id);
  if (!it || it.kind !== 'view') return { error: 'unknown' };
  if (it.days > Math.max(0, Number(days) || 0)) return { error: 'locked' };
  return { state: { ...state, view: id } };
}
/** Changes one piece (x, y, s, r, f, z), kept inside the room and the limits. */
export function updatePiece(state, u, patch) {
  const k = state.pieces.findIndex((p) => p.u === u);
  if (k < 0) return { error: 'unknown' };
  const p = state.pieces[k];
  const next = { ...p };
  if ('x' in patch) next.x = clamp(num(patch.x, p.x), 0, 1);
  if ('y' in patch) next.y = clamp(num(patch.y, p.y), 0, 1);
  if ('s' in patch) next.s = clamp(Math.round(num(patch.s, p.s) * 100) / 100, SCALE_MIN, SCALE_MAX);
  if ('r' in patch) { let r = Math.round(num(patch.r, p.r)); r = ((((r + 180) % 360) + 360) % 360) - 180; next.r = r; }
  if ('f' in patch) next.f = patch.f === true;
  if ('z' in patch) next.z = clamp(Math.round(num(patch.z, p.z)), -20, 40);
  return { state: { ...state, pieces: state.pieces.map((q, i) => (i === k ? next : q)) }, piece: next };
}
/** In front of (+1) or behind (-1) the next piece that overlaps its layer: one step of layer, passing Capri's layer. */
export function layer(state, u, dir) {
  const p = state.pieces.find((q) => q.u === u);
  if (!p) return { error: 'unknown' };
  let z = p.z + (dir > 0 ? 1 : -1);
  if (z === CAPRI_Z && p.z !== CAPRI_Z) z += dir > 0 ? 1 : -1; // (never on her own layer: in front of her or behind her)
  return updatePiece(state, u, { z });
}
export const removePiece = (state, u) => ({ ...state, pieces: state.pieces.filter((p) => p.u !== u) });
/** The first room again: her pieces, her view; what you unlocked, her weather switch and the community's pieces stay. */
export const resetRoom = (state) => ({ ...state, pieces: makeState().pieces, view: 'view-city' });
/** The order they are drawn in: by layer, then lower on the floor in front. */
export const drawOrder = (pieces) => [...pieces].sort((a, b) => a.z - b.z || a.y - b.y);

export const unlocked = (days) => ITEMS.filter((i) => i.days <= Math.max(0, Number(days) || 0)).map((i) => i.id);
export const rankOf = (days) => [...RANKS].reverse().find((r) => r.days <= Math.max(0, Number(days) || 0)).id;
/** The next thing the days open: { id, inDays } or null when she has everything. */
export function nextUnlock(days) {
  const d = Math.max(0, Number(days) || 0);
  const next = ITEMS.filter((i) => i.days > d).sort((a, b) => a.days - b.days)[0];
  return next ? { id: next.id, inDays: next.days - d } : null;
}
/** What the days opened that she has not shown yet: ids, soonest first. */
export function newlyUnlocked(days, seen = []) {
  const had = new Set(seen);
  return ITEMS.filter((i) => i.days <= Math.max(0, Number(days) || 0) && !had.has(i.id)).sort((a, b) => a.days - b.days).map((i) => i.id);
}
export const markSeen = (state, ids) => ({ ...state, seen: [...new Set([...state.seen, ...ids.filter((id) => base.has(id))])] });

/** The hour of the day as the light of her window and what she is doing. */
export function phaseOf(hour) {
  if (hour >= 6 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 18) return 'day';
  if (hour >= 18 && hour < 21) return 'dusk';
  return 'night';
}
// her poses (the drawings that exist: assets/capri/poses/pose-*.png) by what she does at this hour
const DOES = [
  { from: 23, to: 6, pose: 'curl-sleep', what: 'sleep', alts: [] },
  { from: 6, to: 9, pose: 'wave', what: 'wake', alts: ['pose-room-stretch'] },
  { from: 9, to: 13, pose: 'lean', what: 'lean', alts: ['pose-room-window'] },
  { from: 13, to: 16, pose: 'bored-back', what: 'rest', alts: ['pose-room-read'] },
  { from: 16, to: 20, pose: 'prone-watch', what: 'watch', alts: ['pose-room-laptop', 'pose-room-tea'] },
  { from: 20, to: 23, pose: 'prone-kick', what: 'chill', alts: ['pose-room-console'] },
];
/** Which drawing of her to show: the new room poses (the six Emma drew) whenever one exists for this hour, taking turns when there are two;
 * her older poses only when no new one is drawn (sleeping on the bed has no new one). art = Set of 'pose:<file>'. → { file } (new) or { old } (the older name). */
export function poseChoice(scene, art, hour = 0) {
  const have = (scene?.alts || []).filter((a) => art?.has?.(`pose:${a}`));
  return have.length ? { file: have[Math.abs(Math.floor(hour)) % have.length] } : { old: scene?.pose };
}
export function doingAt(hour) {
  const h = ((Math.floor(Number(hour)) % 24) + 24) % 24;
  return DOES.find((d) => (d.from > d.to ? h >= d.from || h < d.to : h >= d.from && h < d.to)) || DOES[3];
}
/** Everything the page draws: { phase, pose, what, sky }. `kind` is a weatherKind() answer or null. */
export function sceneFor(date, kind) {
  const h = (date instanceof Date ? date : new Date(date)).getHours();
  const d = doingAt(h);
  return { phase: phaseOf(h), pose: d.pose, what: d.what, alts: d.alts, sky: kind?.sky || 'clear' };
}

/** Open-Meteo numbers → { sky, rain, cold, hot }. null when the numbers are not numbers. */
export function weatherKind(w) {
  if (!w || ![w.code, w.t, w.a].every(Number.isFinite)) return null;
  const code = w.code;
  const p = Number.isFinite(w.p) ? w.p : 0;
  const wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const sky = code >= 95 ? 'storm' : snow ? 'snow' : wet ? 'rain' : code >= 45 && code <= 48 ? 'fog' : code === 3 ? 'cloud' : 'clear';
  return { sky, rain: wet || snow || p >= 60, cold: Math.min(w.t, w.a) <= 12, hot: Math.max(w.t, w.a) >= 32 };
}

/**
 * What she puts on for this weather: { patch, why } or null (she stays as she is). `have` = { outfits:Set, things:Set } she owns,
 * `look` = { outfit, things } now. Cold: a winter outfit (invierno, else the jacket) unless she already wears one. Rain: the umbrella
 * or raincoat if those drawings exist, else the jacket. Heat: sunglasses if they exist. Her colors and her other things stay.
 */
export function planWeather(kind, have, look) {
  if (!kind) return null;
  const warm = ['invierno', 'chaqueta', 'sudadera'];
  const pickOutfit = () => warm.find((o) => have.outfits.has(o));
  if (kind.rain) {
    const t = ['umbrella', 'raincoat'].find((x) => have.things.has(x));
    if (t) return look.things.includes(t) ? null : { patch: { things: [...look.things.filter((x) => x !== 'sunglasses' && x !== 'fan'), t] }, why: 'rain' };
    const o = pickOutfit();
    return o && !warm.includes(look.outfit) ? { patch: { outfit: o }, why: 'rain' } : null;
  }
  if (kind.cold) {
    const o = pickOutfit();
    return o && !warm.includes(look.outfit) ? { patch: { outfit: o }, why: 'cold' } : null;
  }
  if (kind.hot) {
    // sunglasses first; the fan when she has no sunglasses (or already wears them): it takes the hand, so nothing she holds is replaced
    if (have.things.has('sunglasses') && !look.things.includes('sunglasses')) return { patch: { things: [...look.things, 'sunglasses'] }, why: 'hot' };
    const hands = new Set(['controller', 'balloon', 'moon', 'filmcam', 'monowire', 'bouquet', 'candycane', 'gift', 'umbrella']);
    if (have.things.has('fan') && !look.things.includes('fan') && !look.things.some((t) => hands.has(t))) return { patch: { things: [...look.things, 'fan'] }, why: 'hot' };
  }
  return null;
}
/** What to put back when the weather passes: the patch to restore, or null. Only what the weather itself changed. */
export function undoWeather(swap, look) {
  if (!swap) return null;
  const patch = {};
  if (swap.outfit !== look.outfit && ['invierno', 'chaqueta', 'sudadera'].includes(look.outfit)) patch.outfit = swap.outfit;
  const weatherThings = ['umbrella', 'raincoat', 'sunglasses', 'fan'];
  const had = new Set(swap.things);
  const now = look.things.filter((t) => !weatherThings.includes(t) || had.has(t));
  if (now.length !== look.things.length) patch.things = now;
  return Object.keys(patch).length ? patch : null;
}
