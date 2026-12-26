// Hora de salir (1.18): «¿a qué hora tengo que salir?». Capri calcula cuándo salir para tu cita con los tiempos que TÚ le dices
// (por lugar), con una estimación de hora pico opcional. No hay tráfico en vivo (eso costaría dinero): siempre es un cálculo.
// Puro (sin pantalla, sin puente, sin window): lo prueba tools/tests/leave-core.test.mjs y leave-flow.test.mjs.
// Lo que se guarda (localStorage `capri.leave`, nunca a la cuenta ni a la IA): ver emptyBook() y readBook().
//   plan(event, book, now)            → { leaveAt, arriveBy, travelMin, baseMin, rushApplied, source, mode, placeName, estimate, late } | null
//   placeIn(text, places)             el lugar guardado cuyo nombre aparece en el texto (el más largo gana)
//   placeTextOf(event)                el lugar que dice la cita (su campo location, o «en X» del título), o ''
//   rushAt(ms, mode) / rushed(min)    hora pico (car/bus, lunes a viernes, 07:00–09:30 y 17:00–20:00) y el tiempo subido
//   addPlace / removePlace / updatePlace / findPlace   el libro de lugares (máx. 20, nombre único)
//   pickAnswer(events, book, now)     { kind:'plan', ev, plan } | { kind:'needTrip', ev, place } | { kind:'none' }
//   noticeCandidates(events, now)     las citas de hoy y las de mañana por la mañana (antes de las 12:00)
//   noticeActions({...})              qué crear, mover o quitar entre los recordatorios (pura, sin tocar nada)
//   applyNotices(rem, actions)        aplica esas acciones a un objeto con add/edit/remove (reminders.js o uno de mentira)

export const MAX_PLACES = 20;
export const MODES = ['car', 'bus', 'walk', 'bike', 'other'];
export const RUSH_MODES = ['car', 'bus'];
export const RUSH_WINDOWS = [[7 * 60, 9 * 60 + 30], [17 * 60, 20 * 60]]; // minutos del día, los dos extremos cuentan
export const MIN_MS = 60 * 1000;
export const LIMITS = { prep: [0, 60], buffer: [0, 30], lead: [0, 30], min: [1, 600] };
const MAX_NAME = 40;
const MAX_PLACE_TEXT = 40;

const MIN = 60 * 1000;
const num = (v, [lo, hi], def) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return def;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
};

/** Texto para comparar: sin acentos (solo en latín y vietnamita: el japonés y el cirílico no se tocan), minúsculas, la đ como d. */
export const fold = (s) =>
  Array.from(String(s ?? ''), (c) => (/[\u0000-\u024F\u1E00-\u1EFF]/u.test(c) ? c.normalize('NFD')[0] : c)).join('')
    .replace(/đ|Đ/gu, 'd').toLowerCase().replace(/[’`´]/gu, "'").replace(/\s+/gu, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (needle, hay) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(needle)}(?![\\p{L}\\p{N}])`, 'u').test(hay);

// ---------- days (the phone's local day, never UTC) ----------
const pad = (n) => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' of a moment in the phone's own time zone. */
export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Local midnight of that moment's day (setDate-style, so a DST change does not move it). */
export const dayStart = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const nextDayStart = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

// ---------- the book ----------
export function emptyBook() {
  return { v: 1, on: false, prep: 10, buffer: 5, lead: 5, rush: true, defaultMin: null, places: [] };
}

function cleanPlace(x) {
  if (!x || typeof x !== 'object') return null;
  const id = typeof x.id === 'string' ? x.id.slice(0, 64) : '';
  const name = String(x.name ?? '').replace(/\s+/gu, ' ').trim().slice(0, MAX_NAME);
  const min = Math.floor(Number(x.min)); // out of 1..600 is not a trip: dropped, never clamped
  if (!id || !name || !(min >= LIMITS.min[0] && min <= LIMITS.min[1])) return null;
  return { id, name, min, mode: MODES.includes(x.mode) ? x.mode : 'other' };
}

/** The book from its stored text (or an object). Damaged text reads as the empty book; bad entries are dropped. Never throws. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch { return emptyBook(); }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return emptyBook();
  const base = emptyBook();
  const places = [];
  const seen = new Set();
  if (Array.isArray(data.places)) {
    for (const x of data.places) {
      const p = cleanPlace(x);
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      places.push(p);
      if (places.length >= MAX_PLACES) break;
    }
  }
  return {
    v: 1,
    on: data.on === true,
    prep: num(data.prep, LIMITS.prep, base.prep),
    buffer: num(data.buffer, LIMITS.buffer, base.buffer),
    lead: num(data.lead, LIMITS.lead, base.lead),
    rush: data.rush !== false,
    defaultMin: data.defaultMin === null || data.defaultMin === undefined || !(Number(data.defaultMin) >= LIMITS.min[0]) ? null : num(data.defaultMin, LIMITS.min, null),
    places,
  };
}

/** A new place, or null when the name or the minutes are not usable. */
export function makePlace({ name, min, mode = 'other' } = {}, now = Date.now()) {
  return cleanPlace({ id: `p${Math.floor(now).toString(36)}${Math.random().toString(36).slice(2, 7)}`, name, min: Number(min), mode });
}

/** { book, place } with the place added, or { error: 'bad' | 'full' | 'exists' }. The book is never changed. */
export function addPlace(book, input, now = Date.now()) {
  const place = makePlace(input, now);
  if (!place) return { error: 'bad' };
  const b = book || emptyBook();
  if (b.places.length >= MAX_PLACES) return { error: 'full' };
  if (b.places.some((p) => fold(p.name) === fold(place.name))) return { error: 'exists' };
  return { book: { ...b, places: [...b.places, place] }, place };
}
export function removePlace(book, id) {
  const b = book || emptyBook();
  return { ...b, places: b.places.filter((p) => p.id !== id) };
}
/** The book with that place changed by `patch` (the name stays unique). Unknown id: the book as it was. */
export function updatePlace(book, id, patch = {}) {
  const b = book || emptyBook();
  const cur = b.places.find((p) => p.id === id);
  if (!cur) return b;
  const next = cleanPlace({ ...cur, ...patch, id: cur.id });
  if (!next) return b;
  return { ...b, places: b.places.map((p) => (p.id === id ? next : p)) };
}
/** The saved place with exactly this name (accents and capitals do not count), or null. */
export function findPlace(book, name) {
  const k = fold(name);
  if (!k) return null;
  return (book?.places || []).find((p) => fold(p.name) === k) || null;
}

// ---------- matching ----------
/** The saved place whose name is in the text (whole words, accents folded). The longest name wins. */
export function placeIn(text, places) {
  const t = fold(text);
  if (!t) return null;
  let best = null;
  for (const p of Array.isArray(places) ? places : []) {
    const n = fold(p.name);
    if (!n || !hasWord(n, t)) continue;
    if (!best || n.length > fold(best.name).length) best = p;
  }
  return best;
}

const ARTICLE = /^(?:the|a|an|la|el|los|las|le|les|der|die|das|il|lo|gli|o|os|as|a|à)$/u;
/**
 * The place a calendar event names: its location field (if any), else the words after «en / at / bei / in / à / @» in the title.
 * A capture with a digit (a time, «en 2 horas») is no place. '' when there is none.
 */
export function placeTextOf(event) {
  const loc = String(event?.location ?? event?.place ?? '').replace(/\s+/gu, ' ').trim();
  if (loc) return loc.slice(0, MAX_PLACE_TEXT);
  const title = String(event?.title ?? '').replace(/\s+/gu, ' ').trim();
  const m = /(?:^|\s)(?:en|at|bei|in|à|@)\s+(.+)$/iu.exec(title);
  if (!m) return '';
  const words = m[1].split(' ');
  while (words.length && ARTICLE.test(fold(words[0]))) words.shift();
  const cut = words.join(' ').replace(/[.,;:!?]+$/u, '').trim();
  if (!cut || /\d/u.test(cut)) return '';
  return cut.slice(0, MAX_PLACE_TEXT);
}

// ---------- rush hour ----------
/** Is a trip in this mode, starting at that moment, in the rush? Only car and bus, Monday to Friday, local time. */
export function rushAt(ms, mode) {
  if (!RUSH_MODES.includes(mode)) return false;
  const d = new Date(ms);
  const wd = d.getDay();
  if (wd === 0 || wd === 6) return false;
  const m = d.getHours() * 60 + d.getMinutes();
  return RUSH_WINDOWS.some(([a, b]) => m >= a && m <= b);
}
/** The rush estimate: ×1.3, rounded UP to 5 minutes (integer maths, so 40 → 55 and 50 → 65 exactly). */
export const rushed = (baseMin) => Math.ceil((baseMin * 13) / 50) * 5;

// ---------- the plan ----------
/**
 * When to leave for `event`, with the trip that `book` knows for its place.
 *  - the place: a saved place named in the title or location (the longest name wins); else book.defaultMin when the event
 *    names a place at all (mode 'other', so no rush); else null.
 *  - arriveBy = start − buffer; leaveAt = arriveBy − travel − prep (the moment to start getting ready).
 *  - rush: decided at the moment the trip starts (start − buffer − the base time), then travel = rushed(base).
 *  - null for all-day events, events starting in under a minute, bad input, or no known trip.
 */
export function plan(event, book, now = Date.now()) {
  if (!event || typeof event !== 'object' || event.allDay) return null;
  const at = Number(event.at);
  if (!Number.isFinite(at) || at - now < MIN_MS) return null;
  const b = book || emptyBook();
  const hit = placeIn([event.title, event.location, event.place].filter(Boolean).join(' · '), b.places);
  const text = placeTextOf(event);
  let baseMin;
  let mode;
  let source;
  let placeName;
  if (hit) {
    baseMin = hit.min; mode = hit.mode; source = 'place'; placeName = hit.name;
  } else if (b.defaultMin && text) {
    baseMin = b.defaultMin; mode = 'other'; source = 'default'; placeName = text;
  } else {
    return null;
  }
  const buffer = b.buffer * MIN;
  const prep = b.prep * MIN;
  let travelMin = baseMin;
  let rushApplied = false;
  if (b.rush && rushAt(at - buffer - baseMin * MIN, mode)) {
    travelMin = rushed(baseMin);
    rushApplied = true;
  }
  const arriveBy = at - buffer;
  const leaveAt = arriveBy - travelMin * MIN - prep;
  return { leaveAt, arriveBy, travelMin, baseMin, rushApplied, source, mode, placeName, estimate: true, late: leaveAt < now };
}

/** The timed events of today (from now on) and, when there are none, of tomorrow: the ones a voice question looks at. */
export function upcoming(events, now = Date.now()) {
  const list = (Array.isArray(events) ? events : []).filter((e) => e && !e.allDay && Number.isFinite(Number(e.at)));
  const today0 = dayStart(now);
  const tom0 = nextDayStart(now);
  const tom1 = nextDayStart(tom0);
  const todayList = list.filter((e) => e.at >= today0 && e.at < tom0 && e.at - now >= MIN_MS).sort((a, b) => a.at - b.at);
  if (todayList.length) return todayList;
  return list.filter((e) => e.at >= tom0 && e.at < tom1).sort((a, b) => a.at - b.at);
}

/**
 * «¿a qué hora tengo que salir?»: walk the upcoming events in order. The first one with a plan is the answer; the first one
 * with no trip but a place (the words after «en» in its title, or its location) is asked about: «¿Cuánto tardas en llegar a X?».
 * Nothing usable: kind 'none'.
 */
export function pickAnswer(events, book, now = Date.now()) {
  for (const ev of upcoming(events, now)) {
    const p = plan(ev, book, now);
    if (p) return { kind: 'plan', ev, plan: p };
    const place = placeTextOf(ev);
    if (place) return { kind: 'needTrip', ev, place };
  }
  return { kind: 'none' };
}

/** The events a notice may be made for: today's (from now on) and tomorrow's before 12:00. */
export function noticeCandidates(events, now = Date.now()) {
  const tom0 = nextDayStart(now);
  const noon = new Date(new Date(tom0).getFullYear(), new Date(tom0).getMonth(), new Date(tom0).getDate(), 12).getTime();
  return (Array.isArray(events) ? events : []).filter((e) => {
    if (!e || e.allDay || !Number.isFinite(Number(e.at))) return false;
    if (e.at - now < MIN_MS) return false;
    return e.at < tom0 || (e.at >= tom0 && e.at < noon);
  });
}

/** A key for an event that stays the same from one minute to the next (device events have no id of their own). */
export function eventKey(e) {
  if (!e) return '';
  if (e.src === 'device') return `dev:${Math.floor(Number(e.at))}:${String(e.title ?? '').slice(0, 60)}`;
  return `own:${String(e.id ?? '')}`;
}

/**
 * What the reminders must look like, compared with the ones there are (list: reminders with a `leave` key). Pure.
 * textOf(event, plan) → the reminder's text. An event gets one reminder at leaveAt − lead, only while that is still ahead.
 * Returns actions: { act:'add', key, at, text } | { act:'edit', id, key, at, text } | { act:'remove', id }.
 */
export function noticeActions({ events, book, list, now = Date.now(), textOf }) {
  const b = book || emptyBook();
  const rem = (Array.isArray(list) ? list : []).filter((r) => r && typeof r === 'object');
  const want = new Map();
  if (b.on) {
    for (const e of noticeCandidates(events, now)) {
      const p = plan(e, b, now);
      if (!p) continue;
      const at = p.leaveAt - b.lead * MIN;
      if (!(at > now)) continue;
      want.set(eventKey(e), { at, text: typeof textOf === 'function' ? String(textOf(e, p)) : '' });
    }
  }
  const acts = [];
  const linked = new Map();
  for (const r of rem) {
    if (typeof r.leave !== 'string' || !r.leave) continue;
    if (want.has(r.leave) && !linked.has(r.leave)) linked.set(r.leave, r);
    else acts.push({ act: 'remove', id: r.id });
  }
  for (const [key, w] of want) {
    const r = linked.get(key);
    if (!r) acts.push({ act: 'add', key, at: w.at, text: w.text });
    else if (r.at !== w.at || r.text !== w.text) acts.push({ act: 'edit', id: r.id, key, at: w.at, text: w.text });
  }
  return acts;
}

/** Applies noticeActions to a reminders object (reminders.js, or a fake one in the tests). */
export function applyNotices(rem, actions) {
  if (!rem || !Array.isArray(actions)) return 0;
  let n = 0;
  for (const a of actions) {
    if (a.act === 'add') rem.add(a.at, a.text, { leave: a.key });
    else if (a.act === 'edit') rem.edit(a.id, { at: a.at, text: a.text });
    else if (a.act === 'remove') rem.remove(a.id);
    else continue;
    n++;
  }
  return n;
}
