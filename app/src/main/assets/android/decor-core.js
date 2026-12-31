// (1.18, Emma: «la gente debe poder crear decoraciones para mi cuarto y yo las apruebo») The rules for a decoration that comes from the
// community store (decor.html, Decor.kt). A decoration is only a picture and four words (place, size, name, credits): never code, never a
// link to run. The site checks it on the way up; this checks the list again on the way down (the second lock) before anything is shown.
// Format (same as the room's, docs/room-format.md): id dc-<name>, a transparent PNG with its longest side 64..512 px and <= 300 KB, place
// floor | wall | surface, size s | m | l (natural width 160 / 260 / 400 units of the room's 1080x1920 canvas).
// Pure (no window, no bridge): it runs in Node too (tools/tests/decor-core.test.mjs). capri-web has the same limits in src/lib/decor-spec.ts.
export const PLACES = ['floor', 'wall', 'surface'];
export const KINDS = ['furniture', 'wallart', 'plant', 'light', 'plush', 'other']; // (what it is: for searching the store; doesn't change how it is placed)
export const SIZES = ['s', 'm', 'l'];
export const SIZE_UNITS = { s: 160, m: 260, l: 400 };
export const MIN_SIDE = 64;
export const MAX_SIDE = 512;
export const MAX_BYTES = 300 * 1024;
export const MAX_KEPT = 60;
export const ID = /^dc-[a-z0-9][a-z0-9-]{1,36}$/;
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const text = (v, lang, n) => (v && typeof v === 'object' ? clip(v[lang] || v.es || v.en || Object.values(v)[0], n) : clip(v, n));

/** One entry of /api/decor, cleaned: { id, name, author, authorUrl, desc, place, size, kind (default other), w, h, image, bytes, sha256, hearts, mine } or null when it breaks a rule. */
export function sanitize(raw, lang = 'es') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
  if (!PLACES.includes(raw.place) || !SIZES.includes(raw.size)) return null;
  const w = Math.round(Number(raw.w)), h = Math.round(Number(raw.h));
  if (!(w >= 1 && h >= 1) || Math.max(w, h) < MIN_SIDE || Math.max(w, h) > MAX_SIDE) return null;
  const bytes = Math.round(Number(raw.bytes));
  if (!(bytes > 0 && bytes <= MAX_BYTES)) return null;
  if (!/^[a-f0-9]{64}$/.test(String(raw.sha256 || '').toLowerCase())) return null;
  let image;
  try { image = new URL(String(raw.image)); } catch { return null; }
  if (image.protocol !== 'https:') return null;
  const name = text(raw.name, lang, 60);
  if (!name) return null;
  const url = clip(raw.authorUrl, 200);
  return {
    id: raw.id, name, author: text(raw.author, lang, 60), authorUrl: /^https:\/\/[^\s]+$/.test(url) ? url : null,
    desc: text(raw.desc, lang, 140) || null, place: raw.place, size: raw.size, kind: KINDS.includes(raw.kind) ? raw.kind : 'other', w, h, image: image.href, bytes, sha256: String(raw.sha256).toLowerCase(),
    hearts: Math.max(0, Math.round(Number(raw.hearts)) || 0), mine: !!raw.mine,
  };
}

/** The list the page may show: only entries that pass, one per id, newest order kept. */
export function cleanList(raw, lang = 'es') {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const c = sanitize(r, lang);
    if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  return out;
}

/** Can this one be added now? { ok, why: 'bad'|'have'|'full'|'' } (`have` = the ids she already has). */
export function canAdd(entry, have) {
  const c = sanitize(entry);
  if (!c) return { ok: false, why: 'bad' };
  const ids = new Set((have || []).map((x) => x && x.id));
  if (ids.has(c.id)) return { ok: false, why: 'have' };
  if (ids.size >= MAX_KEPT) return { ok: false, why: 'full' };
  return { ok: true, why: '' };
}

/** Width and height of a decoration in the room's canvas units for its size (height from the picture's proportion, at most 700). */
export function roomBox(entry) {
  const nat = SIZE_UNITS[entry.size] || SIZE_UNITS.m;
  let w = nat, h = nat * (entry.h / entry.w);
  if (h > 700) { h = 700; w = 700 * (entry.w / entry.h); }
  return { w: Math.round(w), h: Math.round(h) };
}
