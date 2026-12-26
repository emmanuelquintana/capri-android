// Su cuarto, el clima y lo que se desbloquea con el tiempo (1.18, Emma: «un espacio que decoras y donde vive cuando no la usas»,
// «paraguas si llueve, abrigo si hace frío», «gestos y poses según el tiempo que llevan juntas»). The rules, with no screen and no
// network, so they are tested on their own: the catalog of her room, what the days together open, what she is doing at this hour,
// and what she wears for the weather. Kept on this phone (localStorage capri.room); nothing goes to the account or the AI.
//   unlocked(days), newlyUnlocked(days, seen), place(state, id, days), sceneFor(date, kind), weatherKind(w), planWeather(...)

export const KEY = 'capri.room';
export const SLOTS = ['wall', 'floor', 'corner', 'shelf', 'lamp', 'view'];

// The things for her room. `days` = days together it takes to have it (0 = from the first day: what already exists is never locked).
export const ITEMS = [
  { id: 'poster-neon', slot: 'wall', days: 0 },
  { id: 'poster-city', slot: 'wall', days: 3 },
  { id: 'poster-moon', slot: 'wall', days: 14 },
  { id: 'poster-heart', slot: 'wall', days: 60 },
  { id: 'rug-grid', slot: 'floor', days: 0 },
  { id: 'rug-pink', slot: 'floor', days: 7 },
  { id: 'rug-star', slot: 'floor', days: 30 },
  { id: 'rug-gold', slot: 'floor', days: 200 },
  { id: 'plant', slot: 'corner', days: 0 },
  { id: 'cactus', slot: 'corner', days: 10 },
  { id: 'robot', slot: 'corner', days: 45 },
  { id: 'plush', slot: 'corner', days: 100 },
  { id: 'books', slot: 'shelf', days: 0 },
  { id: 'figures', slot: 'shelf', days: 21 },
  { id: 'trophies', slot: 'shelf', days: 90 },
  { id: 'vinyl', slot: 'shelf', days: 150 },
  { id: 'lamp-cyan', slot: 'lamp', days: 0 },
  { id: 'lamp-pink', slot: 'lamp', days: 5 },
  { id: 'lamp-lava', slot: 'lamp', days: 120 },
  { id: 'lamp-aurora', slot: 'lamp', days: 300 },
  { id: 'view-city', slot: 'view', days: 0 },
  { id: 'view-ocean', slot: 'view', days: 40 },
  { id: 'view-mountain', slot: 'view', days: 80 },
  { id: 'view-space', slot: 'view', days: 365 },
];
// What you are to each other: the title grows with the days (a name on her room, nothing is locked behind it).
export const RANKS = [
  { id: 'new', days: 0 }, { id: 'friends', days: 7 }, { id: 'close', days: 30 }, { id: 'inseparable', days: 100 }, { id: 'family', days: 365 },
];
export const DEFAULTS = { wall: 'poster-neon', floor: 'rug-grid', corner: 'plant', shelf: 'books', lamp: 'lamp-cyan', view: 'view-city' };
export const WEATHER_EVERY = 30 * 60000; // the weather is asked at most this often
export const WEATHER_STALE = 3 * 3600000; // a reaction older than this is let go

const byId = new Map(ITEMS.map((i) => [i.id, i]));
export const itemOf = (id) => byId.get(id) || null;
export const itemsIn = (slot) => ITEMS.filter((i) => i.slot === slot);

export function makeState() {
  return { v: 1, placed: { ...DEFAULTS }, seen: ITEMS.filter((i) => i.days === 0).map((i) => i.id), weatherOn: false, asked: false, swap: null, last: null };
}

/** The state as kept: a damaged or missing one reads as the first one; unknown or mismatched things are dropped. */
export function normalize(raw) {
  let s;
  try { s = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { s = null; }
  const out = makeState();
  if (!s || typeof s !== 'object') return out;
  for (const slot of SLOTS) {
    const it = byId.get(s.placed?.[slot]);
    if (it && it.slot === slot) out.placed[slot] = it.id;
  }
  if (Array.isArray(s.seen)) out.seen = [...new Set([...out.seen, ...s.seen.filter((id) => byId.has(id))])];
  out.weatherOn = s.weatherOn === true;
  out.asked = s.asked === true;
  const w = s.swap;
  if (w && typeof w === 'object' && typeof w.outfit === 'string' && Array.isArray(w.things) && Number.isFinite(w.at)) {
    out.swap = { outfit: w.outfit.slice(0, 40), things: w.things.filter((t) => typeof t === 'string').slice(0, 12), at: w.at, why: String(w.why || '').slice(0, 20) };
  }
  if (s.last && typeof s.last.kind === 'string' && Number.isFinite(s.last.at)) out.last = { kind: s.last.kind.slice(0, 12), at: s.last.at };
  return out;
}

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
export const markSeen = (state, ids) => ({ ...state, seen: [...new Set([...state.seen, ...ids.filter((id) => byId.has(id))])] });

/** Puts one thing in its place: { state } or { error: 'unknown' | 'locked' }. */
export function place(state, id, days) {
  const it = byId.get(id);
  if (!it) return { error: 'unknown' };
  if (it.days > Math.max(0, Number(days) || 0)) return { error: 'locked' };
  return { state: { ...state, placed: { ...state.placed, [it.slot]: id } } };
}

/** The hour of the day as the light of her window and what she is doing. */
export function phaseOf(hour) {
  if (hour >= 6 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 18) return 'day';
  if (hour >= 18 && hour < 21) return 'dusk';
  return 'night';
}
// her poses (the drawings that exist: assets/capri/poses/pose-*.png) by what she does at this hour
const DOES = [
  { from: 23, to: 6, pose: 'curl-sleep', what: 'sleep' },
  { from: 6, to: 9, pose: 'wave', what: 'wake' },
  { from: 9, to: 13, pose: 'lean', what: 'lean' },
  { from: 13, to: 16, pose: 'bored-back', what: 'rest' },
  { from: 16, to: 20, pose: 'prone-watch', what: 'watch' },
  { from: 20, to: 23, pose: 'prone-kick', what: 'chill' },
];
export function doingAt(hour) {
  const h = ((Math.floor(Number(hour)) % 24) + 24) % 24;
  return DOES.find((d) => (d.from > d.to ? h >= d.from || h < d.to : h >= d.from && h < d.to)) || DOES[3];
}
/** Everything the page draws: { phase, pose, what, sky }. `kind` is a weatherKind() answer or null. */
export function sceneFor(date, kind) {
  const h = (date instanceof Date ? date : new Date(date)).getHours();
  const d = doingAt(h);
  return { phase: phaseOf(h), pose: d.pose, what: d.what, sky: kind?.sky || 'clear' };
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
    if (t) return look.things.includes(t) ? null : { patch: { things: [...look.things.filter((x) => x !== 'sunglasses'), t] }, why: 'rain' };
    const o = pickOutfit();
    return o && !warm.includes(look.outfit) ? { patch: { outfit: o }, why: 'rain' } : null;
  }
  if (kind.cold) {
    const o = pickOutfit();
    return o && !warm.includes(look.outfit) ? { patch: { outfit: o }, why: 'cold' } : null;
  }
  if (kind.hot && have.things.has('sunglasses') && !look.things.includes('sunglasses')) return { patch: { things: [...look.things, 'sunglasses'] }, why: 'hot' };
  return null;
}
/** What to put back when the weather passes: the patch to restore, or null. Only what the weather itself changed. */
export function undoWeather(swap, look) {
  if (!swap) return null;
  const patch = {};
  if (swap.outfit !== look.outfit && ['invierno', 'chaqueta', 'sudadera'].includes(look.outfit)) patch.outfit = swap.outfit;
  const weatherThings = ['umbrella', 'raincoat', 'sunglasses'];
  const had = new Set(swap.things);
  const now = look.things.filter((t) => !weatherThings.includes(t) || had.has(t));
  if (now.length !== look.things.length) patch.things = now;
  return Object.keys(patch).length ? patch : null;
}
