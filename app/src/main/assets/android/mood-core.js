// Tu ánimo (1.18.0): one mood tap a day (up to 3 a day, the last one counts), a month calendar and a few plain numbers, all on the
// device (localStorage `capri.mood`, never the account, never the AI, never her memory). Pure, no window, no bridge, so it runs in
// Node too (tools/tests/mood-core.test.mjs). mood.js keeps the book and talks; mood-words.js understands what you say; the page is
// mood.html + mood-page.js. Nothing here is medical advice: it only keeps what you chose to write down.
//   dayKey(ms):                    'YYYY-MM-DD' in the phone's local day
//   readBook(raw) / emptyBook():   a clean book from whatever was stored ({ v:1, days:{} }), never throws
//   logMood(book, opts, now):      a new book with one more tap today (score 1..5, tags, note); the input is never changed
//   removeDay(book, key):          a new book without that day (the page keeps the old one for its undo toast)
//   entriesOn(book, key):          the taps of a day, oldest first
//   dayAverage(book, key):         the day's value: the last tap counts (the name is kept from the spec; it is not a mean)
//   monthGrid(book, y, m, now, firstDay): the weeks of a month for the calendar (m is 0-based)
//   monthStats(book, y, m, now):   { days, average, best, hardest, spark } for «Este mes»
//   tagInsight(book, now):         one honest comparison («los días con «sueño» … más alto»), only with enough days, or null

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const MAX_PER_DAY = 3;   // the taps kept for one day (the last one is the day's value)
export const MAX_DAYS = 400;    // days kept; the oldest go first
export const MAX_NOTE = 500;    // characters in a note
export const SPARK_DAYS = 30;   // the sparkline: the last 30 days ending today
// the tags, in the order the page shows them (the labels are in mood-page.js, in the 9 languages)
export const TAGS = ['sleep', 'food', 'exercise', 'work', 'friends', 'family', 'partner', 'health', 'money', 'weather', 'other'];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, '0');

// ---------- days (local calendar days, never UTC) ----------
/** 'YYYY-MM-DD' of a moment, in the phone's own time zone. */
export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
// local midnight of a key; setDate keeps the local clock, so DST changes do not shift the day
const atKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export function shiftKey(key, n) {
  const d = atKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d.getTime());
};
const monthKeyOf = (year, month) => `${year}-${pad(month + 1)}`;

// ---------- cleaning (readBook tolerates anything) ----------
const isScore = (s) => Number.isInteger(s) && s >= 1 && s <= 5;
/** The tags that are known, once each, in the page's order. */
export function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  const set = new Set(tags.map((t) => String(t)));
  return TAGS.filter((t) => set.has(t));
}
/** A note as written: only trimmed and capped at 500 characters (its words are never changed). */
export function cleanNote(s) {
  if (typeof s !== 'string') return '';
  return s.trim().slice(0, MAX_NOTE);
}

export function emptyBook() {
  return { v: 1, days: {} };
}

function cleanEntry(x) {
  if (!x || typeof x !== 'object') return null;
  const score = Number(x.score);
  const at = Number(x.at);
  if (!isScore(score) || !Number.isFinite(at) || at <= 0) return null;
  const entry = { at: Math.floor(at), score, tags: cleanTags(x.tags) };
  const note = cleanNote(x.note);
  if (note) entry.note = note;
  return entry;
}

/** The book from its stored text (or an object). Bad taps are dropped, each day keeps its last 3, at most 400 days stay. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return emptyBook();
    }
  }
  if (!data || typeof data !== 'object' || !data.days || typeof data.days !== 'object' || Array.isArray(data.days)) return emptyBook();
  const days = {};
  for (const [key, list] of Object.entries(data.days)) {
    if (!DAY_RE.test(key) || !Array.isArray(list)) continue;
    const entries = list.map(cleanEntry).filter(Boolean).sort((a, b) => a.at - b.at).slice(-MAX_PER_DAY);
    if (entries.length) days[key] = entries;
  }
  return { v: 1, days: trimDays(days) };
}

// keeps the newest MAX_DAYS keys (keys sort as dates)
function trimDays(days) {
  const keys = Object.keys(days).sort();
  if (keys.length <= MAX_DAYS) return days;
  const out = {};
  for (const k of keys.slice(keys.length - MAX_DAYS)) out[k] = days[k];
  return out;
}

// ---------- the book ----------
/** The taps of a day, oldest first. */
export function entriesOn(book, key) {
  const list = book?.days?.[key];
  return Array.isArray(list) ? [...list] : [];
}

/**
 * One more tap today. opts: { score 1..5, tags [], note '' }. An invalid score changes nothing.
 * Keeps the last MAX_PER_DAY taps of the day and the newest MAX_DAYS days. A new book object.
 */
export function logMood(book, { score, tags = [], note = '' } = {}, now = Date.now()) {
  const s = Number(score);
  const base = book && book.days ? book : emptyBook();
  if (!isScore(s)) return base;
  const key = dayKey(now);
  const entry = { at: Math.floor(now), score: s, tags: cleanTags(tags) };
  const n = cleanNote(note);
  if (n) entry.note = n;
  const list = [...entriesOn(base, key), entry].sort((a, b) => a.at - b.at).slice(-MAX_PER_DAY);
  return { v: 1, days: trimDays({ ...base.days, [key]: list }) };
}

/** The book without one day (the whole day, its taps and notes). A new book object. */
export function removeDay(book, key) {
  const days = { ...(book?.days || {}) };
  delete days[key];
  return { v: 1, days };
}

/** The day's value: the score of its last tap, or null when there is none. */
export function dayAverage(book, key) {
  const list = entriesOn(book, key);
  return list.length ? list[list.length - 1].score : null;
}
/** The tags of a day: the union of its kept taps, in the page's order. */
function dayTags(book, key) {
  const seen = new Set();
  for (const e of entriesOn(book, key)) for (const t of e.tags) seen.add(t);
  return TAGS.filter((t) => seen.has(t));
}

// ---------- the calendar ----------
/**
 * The weeks of a month, each an array of 7 cells { key, day, inMonth, score, today }. firstDay is the weekday that starts a row
 * (1 = Monday, the default; 0 = Sunday). Cells outside the month have key null. m is 0-based (January is 0).
 */
export function monthGrid(book, year, month, now = Date.now(), firstDay = 1) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - firstDay + 7) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const today = dayKey(now);
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push({ key: null, day: null, inMonth: false, score: null, today: false });
  for (let d = 1; d <= count; d++) {
    const key = `${monthKeyOf(year, month)}-${pad(d)}`;
    cells.push({ key, day: d, inMonth: true, score: dayAverage(book, key), today: key === today });
  }
  while (cells.length % 7) cells.push({ key: null, day: null, inMonth: false, score: null, today: false });
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { year, month, weeks };
}

// the logged days of a month, oldest first: { key, score }
function monthDays(book, year, month) {
  const count = new Date(year, month + 1, 0).getDate();
  const out = [];
  for (let d = 1; d <= count; d++) {
    const key = `${monthKeyOf(year, month)}-${pad(d)}`;
    const score = dayAverage(book, key);
    if (score !== null) out.push({ key, score });
  }
  return out;
}

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * The numbers of «Este mes»: days logged, the average (1 decimal), the best and the hardest day (a tie: the later day),
 * and spark, the last 30 days ending today (oldest first, null where nothing was logged).
 */
export function monthStats(book, year, month, now = Date.now()) {
  const days = monthDays(book, year, month);
  let average = null;
  let best = null;
  let hardest = null;
  if (days.length) {
    average = round1(days.reduce((a, d) => a + d.score, 0) / days.length);
    for (const d of days) {
      if (!best || d.score >= best.score) best = d;
      if (!hardest || d.score <= hardest.score) hardest = d;
    }
  }
  const today = dayKey(now);
  const spark = [];
  for (let i = SPARK_DAYS - 1; i >= 0; i--) spark.push(dayAverage(book, shiftKey(today, -i)));
  return { days: days.length, average, best, hardest, spark };
}

// ---------- one honest comparison ----------
const INSIGHT_WINDOW = 90; // days looked at
const INSIGHT_MIN = 5;     // days with the tag AND days without it, at least
const INSIGHT_GAP = 0.5;   // the difference that is worth saying

/**
 * The tag whose days differ most from the others, when both groups have at least 5 logged days and the difference is at least
 * 0.5 points: { tag, diff (signed, 1 decimal), withTag, withoutTag }. Otherwise null. «other» is too vague to compare.
 */
export function tagInsight(book, now = Date.now()) {
  const today = dayKey(now);
  const rows = [];
  for (let i = 0; i < INSIGHT_WINDOW; i++) {
    const key = shiftKey(today, -i);
    const score = dayAverage(book, key);
    if (score !== null) rows.push({ score, tags: new Set(dayTags(book, key)) });
  }
  let best = null;
  for (const tag of TAGS) {
    if (tag === 'other') continue;
    const yes = rows.filter((r) => r.tags.has(tag));
    const no = rows.filter((r) => !r.tags.has(tag));
    if (yes.length < INSIGHT_MIN || no.length < INSIGHT_MIN) continue;
    const mean = (xs) => xs.reduce((a, r) => a + r.score, 0) / xs.length;
    const diff = mean(yes) - mean(no);
    if (Math.abs(diff) < INSIGHT_GAP) continue;
    if (!best || Math.abs(diff) > Math.abs(best.diff)) best = { tag, diff: round1(diff), withTag: yes.length, withoutTag: no.length };
  }
  return best;
}
