// Momentos y recuerdos (1.18, Emma: «celebrar momentos especiales con Capri»): your special dates, your days together with
// Capri and an album of memories, all on this phone (localStorage `capri.moments`, never the account, never the AI). Pure: no
// window, no DOM, so it runs in Node too (tools/tests/moments-core.test.mjs). moments.js keeps the book and talks;
// moments-words.js understands what you say. Your birthday is NOT kept here: birthday.js records it (recordBirthday).
//   makeBook():                          the empty book { v:1, first:0, dates:[], album:[], done:{} }
//   normalize(raw):                      a clean book from whatever was stored (text or object), never throws
//   withFirst(book, now, hostFirst?):    `first` = the earliest of her own and the host's (ms), else now
//   addDate(book, {name,m,d,y}, now):    { book, item, error }  error: null | 'name' | 'day' | 'dup' | 'full'
//   removeDate(book, id) / removeAlbum(book, id)
//   addMemory(book, {title,note}, now):  { book, item, error }  error: null | 'title' | 'full'
//   addAuto(book, {kind,title,key,now}): an album entry once per key (also marks the key done)
//   markDone(book, item, now):           marks a key done without an album entry (heads-up)
//   dueToday(book, now) / dueTomorrow(book, now):  what to celebrate today / to mention tomorrow (not done yet)
//   nextUp(book, now, limit):            the next 60 days, sorted: { kind, key, name?, n?, years?, inDays, m, d }
//   daysTogether(book, now), albumSorted(book), dayNum(now), civil(now)

export const MAX_DATES = 12;
export const MAX_ALBUM = 200;
export const MAX_NAME = 40;
export const MAX_NOTE = 140;
export const MILESTONES = [7, 30, 100, 200, 365, 500, 1000];
export const KINDS = ['birthday', 'anniv', 'milestone', 'date', 'memory'];
const AUTO_KINDS = ['birthday', 'anniv', 'milestone', 'date'];
const MAX_DONE = 400;
const DAY = 86400000;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const toMs = (now) => (now instanceof Date ? now.getTime() : Number(now) || 0);
export function makeBook() {
  return { v: 1, first: 0, dates: [], album: [], done: {} };
}

// ---------- calendar (local days, never UTC) ----------
/** { y, m, d } of a moment in the phone's own time zone. */
export function civil(now = Date.now()) {
  const x = new Date(toMs(now));
  return { y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate() };
}
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (m, y) => (m === 2 ? (y == null || isLeap(y) ? 29 : 28) : MONTH_DAYS[m - 1]);
/** A real calendar day: Feb 29 needs a leap year when a year is given (without one, it is allowed: the day is kept). */
export function validDate(m, d, y = null) {
  if (!Number.isInteger(m) || m < 1 || m > 12) return false;
  if (!Number.isInteger(d) || d < 1 || d > daysIn(m, y)) return false;
  if (y != null && (!Number.isInteger(y) || y < 1900 || y > 2100)) return false;
  return true;
}
/** Whole days since the epoch of a civil day (DST-safe: no milliseconds involved). */
const ordinal = (c) => Math.round(Date.UTC(c.y, c.m - 1, c.d) / DAY);
export const dayNum = (now = Date.now()) => ordinal(civil(now));
/** The civil day `k` days after `c` (k may be negative). */
const plusDays = (c, k) => {
  const x = new Date(c.y, c.m - 1, c.d + k);
  return { y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate() };
};
/** A stored (m, d) falls on this day. Feb 29 is kept for Feb 28 in a year without a Feb 29. */
function onDay(m, d, c) {
  if (m === c.m && d === c.d) return true;
  return m === 2 && d === 29 && c.m === 2 && c.d === 28 && !isLeap(c.y);
}

// ---------- cleaning ----------
const clean = (s, max) => Array.from(
  String(s ?? '').replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\uFEFF]/gu, ' ').replace(/\s+/g, ' ').trim(),
).slice(0, max).join('').trim();
const newId = (now, p) => `${p}${Math.floor(toMs(now)).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const yearOrNull = (y) => (y == null || y === '' ? null : Number(y));

function trimAlbum(album) {
  const out = [...album];
  while (out.length > MAX_ALBUM) {
    const i = out.findIndex((e) => e.kind !== 'memory'); // the oldest automatic one goes first; a manual memory never does
    if (i < 0) break;
    out.splice(i, 1);
  }
  return out;
}
const pruneDone = (done) => {
  const keys = Object.keys(done);
  if (keys.length <= MAX_DONE) return done;
  const out = {};
  for (const k of keys.slice(keys.length - MAX_DONE)) out[k] = done[k];
  return out;
};

/** The book from its stored text (or an object). Bad entries are dropped; caps are kept (12 dates, 200 album entries). */
export function normalize(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch { return makeBook(); }
  }
  if (!data || typeof data !== 'object') return makeBook();
  const book = makeBook();
  const first = Number(data.first);
  book.first = Number.isFinite(first) && first > 0 ? first : 0;

  const seenD = new Set();
  for (const x of Array.isArray(data.dates) ? data.dates : []) {
    if (!x || typeof x !== 'object') continue;
    const name = clean(x.name, MAX_NAME);
    const m = Number(x.m);
    const d = Number(x.d);
    const y = yearOrNull(x.y);
    const id = typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : '';
    if (!name || !id || seenD.has(id) || !validDate(m, d, y)) continue;
    seenD.add(id);
    book.dates.push({ id, name, m, d, ...(y != null ? { y } : {}) });
    if (book.dates.length >= MAX_DATES) break;
  }

  const seenA = new Set();
  for (const x of Array.isArray(data.album) ? data.album : []) {
    if (!x || typeof x !== 'object' || !KINDS.includes(x.kind)) continue;
    const title = clean(x.title, MAX_NAME);
    const ts = Number(x.ts);
    const id = typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : '';
    if (!title || !id || seenA.has(id) || !Number.isFinite(ts) || ts <= 0) continue;
    seenA.add(id);
    const note = clean(x.note, MAX_NOTE);
    const y = yearOrNull(x.y);
    book.album.push({ id, ts, kind: x.kind, title, ...(note ? { note } : {}), ...(y != null && Number.isInteger(y) ? { y } : {}) });
  }
  book.album = trimAlbum(book.album);

  const done = {};
  if (data.done && typeof data.done === 'object') {
    for (const [k, v] of Object.entries(data.done)) {
      const n = Number(v);
      if (k.length <= 80 && Number.isFinite(n)) done[k] = n;
    }
  }
  book.done = pruneDone(done);
  return book;
}

/** `first` = the earliest of her own and the host's (ms, when given); with neither, now. */
export function withFirst(book, now = Date.now(), hostFirst = 0) {
  const cands = [book?.first, hostFirst].map(Number).filter((v) => Number.isFinite(v) && v > 0);
  const first = cands.length ? Math.min(...cands) : toMs(now);
  return { ...book, first };
}

// ---------- special dates ----------
/** Adds a special date. error: 'name' (empty), 'day' (not a real day), 'dup' (same name and day), 'full' (12 kept). */
export function addDate(book, { name, m, d, y } = {}, now = Date.now()) {
  const nm = clean(name, MAX_NAME);
  if (!nm) return { book, item: null, error: 'name' };
  const mm = Number(m);
  const dd = Number(d);
  const yy = yearOrNull(y);
  if (!validDate(mm, dd, yy)) return { book, item: null, error: 'day' };
  const same = (x) => x.m === mm && x.d === dd && x.name.toLowerCase() === nm.toLowerCase();
  if (book.dates.some(same)) return { book, item: null, error: 'dup' };
  if (book.dates.length >= MAX_DATES) return { book, item: null, error: 'full' };
  const item = { id: newId(now, 'd'), name: nm, m: mm, d: dd, ...(yy != null ? { y: yy } : {}) };
  return { book: { ...book, dates: [...book.dates, item] }, item, error: null };
}
export function removeDate(book, id) {
  return { ...book, dates: book.dates.filter((x) => x.id !== id) };
}

// ---------- the album ----------
/** A memory you wrote. error: 'title' (empty), 'full' (200 manual or automatic entries and none is automatic). */
export function addMemory(book, { title, note } = {}, now = Date.now()) {
  const t = clean(title, MAX_NAME);
  if (!t) return { book, item: null, error: 'title' };
  const n = clean(note, MAX_NOTE);
  if (book.album.length >= MAX_ALBUM && !book.album.some((e) => e.kind !== 'memory')) return { book, item: null, error: 'full' };
  const item = { id: newId(now, 'm'), ts: toMs(now), kind: 'memory', title: t, ...(n ? { note: n } : {}) };
  return { book: { ...book, album: trimAlbum([...book.album, item]) }, item, error: null };
}
export function removeAlbum(book, id) {
  return { ...book, album: book.album.filter((e) => e.id !== id) };
}
/** The value kept in `done`: a day number for milestones and heads-ups, else the year. */
const doneValue = (key, now) => (key.startsWith('milestone-') || key.startsWith('soon:') ? dayNum(now) : civil(now).y);
export function markDone(book, item, now = Date.now()) {
  if (!item?.key) return book;
  return { ...book, done: pruneDone({ ...book.done, [item.key]: doneValue(item.key, now) }) };
}
/** An automatic album entry (birthday, anniversary, milestone, special date), once per key. */
export function addAuto(book, { kind, title, key, now = Date.now() } = {}) {
  if (!key || !AUTO_KINDS.includes(kind) || book.done[key] !== undefined) return book;
  const t = clean(title, MAX_NAME);
  if (!t) return book;
  const entry = { id: newId(now, 'a'), ts: toMs(now), kind, title: t };
  return markDone({ ...book, album: trimAlbum([...book.album, entry]) }, { key }, now);
}
/** Newest first. */
export function albumSorted(book) {
  return [...(book?.album || [])].sort((a, b) => b.ts - a.ts);
}

// ---------- days together ----------
/** How many days she has been with you, the first day counting as 1 (0 when unknown). */
export function daysTogether(book, now = Date.now()) {
  if (!book?.first) return 0;
  return Math.max(0, dayNum(now) - ordinal(civil(book.first)) + 1);
}

/** Everything that falls on the civil day c (anniversary, special dates, milestones), before the done check. */
function occurrences(book, c, { milestones = true } = {}) {
  const out = [];
  if (book.first) {
    const f = civil(book.first);
    if (onDay(f.m, f.d, c) && c.y - f.y >= 1) out.push({ kind: 'anniv', key: `anniv-${c.y}`, m: f.m, d: f.d, n: c.y - f.y });
  }
  for (const x of book.dates) {
    if (!onDay(x.m, x.d, c)) continue;
    const years = x.y && c.y - x.y >= 1 ? c.y - x.y : null;
    out.push({ kind: 'date', key: `date-${x.id}-${c.y}`, id: x.id, name: x.name, m: x.m, d: x.d, years, n: years });
  }
  if (milestones && book.first) {
    const days = ordinal(c) - ordinal(civil(book.first)) + 1;
    if (MILESTONES.includes(days)) out.push({ kind: 'milestone', key: `milestone-${days}`, n: days });
  }
  return out;
}
const isDone = (book, key) => book.done[key] !== undefined;
const order = { anniv: 0, date: 1, milestone: 2 };

/** What to celebrate today, not yet celebrated: the anniversary, special dates, then a milestone. At most these, no duplicates. */
export function dueToday(book, now = Date.now()) {
  return occurrences(book, civil(now))
    .filter((i) => !isDone(book, i.key))
    .sort((a, b) => order[a.kind] - order[b.kind]);
}

/** Tomorrow's special dates and anniversary, for one gentle heads-up (keys 'soon:…'). */
export function dueTomorrow(book, now = Date.now()) {
  return occurrences(book, plusDays(civil(now), 1), { milestones: false })
    .map((i) => ({ ...i, soon: true, key: `soon:${i.key}` }))
    .filter((i) => !isDone(book, i.key))
    .sort((a, b) => order[a.kind] - order[b.kind]);
}

/** The next 60 days: anniversary, special dates and milestones, soonest first. */
export function nextUp(book, now = Date.now(), limit = 5) {
  const out = [];
  for (let k = 0; k <= 60; k++) {
    const c = plusDays(civil(now), k);
    for (const i of occurrences(book, c)) {
      if (isDone(book, i.key)) continue;
      out.push({ ...i, inDays: k, m: c.m, d: c.d });
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays || order[a.kind] - order[b.kind]).slice(0, Math.max(0, limit));
}
