// Hábitos con rachas (1.17.0): your own habits with streaks, all on the device (localStorage `capri.habits`, never the account,
// never the AI). Pure, no window, no bridge, so it runs in Node too (tools/tests/habits-core.test.mjs). habits.js keeps the
// book and talks; habits-words.js understands what you say. Nothing here is medical advice: it only counts what you say you did.
//   dayKey(ms):              'YYYY-MM-DD' in the phone's local day
//   readBook(raw):           a clean book from whatever was stored ({ v:1, habits:[] }), never throws
//   makeHabit(opts, now):    a new habit (water, exercise and reading start from their templates)
//   isScheduled / countOn / metOn:  is it due, how much is logged, is it met on a day
//   streakOf(h, now):        { current, best }: consecutive met due days back from today (see below)
//   logHabit(h, add, now) / undoLast(h, now): new habit objects, the input is never changed
//   weekStrip(h, now) / summary(book, now):   the 7 days for the card, and the list for the page

export const MAX_HABITS = 12;
export const MAX_NAME = 40;
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 200, 365];
const MAX_COUNT = 999;
const MAX_GOAL = 99;
const MAX_UNIT = 16;
const MAX_LOOKBACK = 4000; // days a streak is walked back; longer than any real streak
const KEYS = ['water', 'exercise', 'reading'];

export const TEMPLATES = {
  water: { key: 'water', kind: 'count', goal: 8 },
  exercise: { key: 'exercise', kind: 'check', goal: 1 },
  reading: { key: 'reading', kind: 'check', goal: 1 },
};
/** The starter habit for a key ("water" → 8 glasses a day), or null. */
export function templateOf(key) {
  const t = TEMPLATES[key];
  return t ? { ...t } : null;
}

// ---------- days (local calendar days, never UTC) ----------
const pad = (n) => String(n).padStart(2, '0');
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
const shiftKey = (key, n) => {
  const d = atKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d.getTime());
};
const weekday = (key) => atKey(key).getDay();

// ---------- cleaning (readBook tolerates anything) ----------
const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const cleanUnit = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_UNIT);
const cleanGoal = (g) => {
  const n = Math.floor(Number(g));
  return Number.isFinite(n) ? Math.min(MAX_GOAL, Math.max(1, n)) : 1;
};
/** null = every day; otherwise the sorted weekdays 0..6 (0 = Sunday). All seven, or none, means every day. */
function cleanDays(days) {
  if (!Array.isArray(days)) return null;
  const set = [...new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return set.length === 0 || set.length === 7 ? null : set;
}
const newId = (now) => `h${Math.floor(now).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function emptyBook() {
  return { v: 1, habits: [] };
}

function cleanHabit(x) {
  if (!x || typeof x !== 'object') return null;
  const id = typeof x.id === 'string' ? x.id.slice(0, 64) : '';
  const name = cleanName(x.name);
  if (!id || !name) return null;
  const key = KEYS.includes(x.key) ? x.key : '';
  const kind = x.kind === 'count' ? 'count' : 'check';
  const goal = kind === 'check' ? 1 : cleanGoal(x.goal);
  const log = {};
  if (x.log && typeof x.log === 'object') {
    for (const [k, v] of Object.entries(x.log)) {
      const n = Math.floor(Number(v));
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(n) && n >= 1) log[k] = Math.min(MAX_COUNT, n);
    }
  }
  const best = Math.floor(Number(x.best));
  return {
    id,
    name,
    key,
    kind,
    goal,
    unit: kind === 'count' ? cleanUnit(x.unit) : '',
    days: cleanDays(x.days),
    made: Number.isFinite(Number(x.made)) ? Number(x.made) : 0,
    log,
    best: Number.isFinite(best) && best > 0 ? best : 0,
  };
}

/** The book from its stored text (or an object). Bad entries are dropped, at most MAX_HABITS are kept. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return emptyBook();
    }
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.habits)) return emptyBook();
  const habits = [];
  const seen = new Set();
  for (const x of data.habits) {
    const h = cleanHabit(x);
    if (!h || seen.has(h.id)) continue;
    seen.add(h.id);
    habits.push(h);
    if (habits.length >= MAX_HABITS) break;
  }
  return { v: 1, habits };
}

/** A new habit. Water, exercise and reading take their template; count habits keep their goal and unit. */
export function makeHabit({ name = '', key = '', kind, goal, unit = '', days = null } = {}, now = Date.now()) {
  const t = TEMPLATES[key] || null;
  const k = t ? key : '';
  const kd = t ? t.kind : kind === 'count' ? 'count' : 'check';
  return {
    id: newId(now),
    name: cleanName(name),
    key: k,
    kind: kd,
    goal: kd === 'check' ? 1 : cleanGoal(goal ?? (t ? t.goal : 1)),
    unit: kd === 'count' ? cleanUnit(unit) : '',
    days: cleanDays(days),
    made: now,
    log: {},
    best: 0,
  };
}

// ---------- the day itself ----------
const scheduledKey = (h, key) => !Array.isArray(h.days) || h.days.includes(weekday(key));
/** Is it due today (or on that moment's day). */
export function isScheduled(h, ms = Date.now()) {
  return scheduledKey(h, dayKey(ms));
}
/** What is logged on a day (a key 'YYYY-MM-DD'). */
export function countOn(h, key) {
  const n = Number(h?.log?.[key]);
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_COUNT, Math.floor(n)) : 0;
}
/** Met on a day: the count reached the goal (check habits: the goal is 1). */
export function metOn(h, key) {
  return countOn(h, key) >= (Number(h?.goal) || 1);
}

/**
 * The streak, counted back from today over the due days only:
 *  - a met due day adds 1;
 *  - a due day not met breaks it, except today, which can still be done (it is skipped, not broken);
 *  - days not due are skipped; nothing before the day the habit was made counts.
 * best = the longest streak seen (the stored best, raised by the current one).
 */
export function streakOf(h, now = Date.now()) {
  const today = dayKey(now);
  const start = dayKey(Number(h?.made) || 0);
  let current = 0;
  let k = today;
  for (let i = 0; i < MAX_LOOKBACK && k >= start; i++) {
    if (scheduledKey(h, k)) {
      if (metOn(h, k)) current++;
      else if (k !== today) break;
    }
    k = shiftKey(k, -1);
  }
  return { current, best: Math.max(Number(h?.best) || 0, current) };
}

/** Logs today: a count adds `add` (default 1, capped at 999 a day); a check marks it done. A new habit object. */
export function logHabit(h, add = 1, now = Date.now()) {
  const key = dayKey(now);
  const log = { ...(h.log || {}) };
  if (h.kind === 'check') log[key] = cleanGoal(h.goal);
  else log[key] = Math.min(MAX_COUNT, countOn(h, key) + Math.max(1, Math.floor(Number(add)) || 1));
  const next = { ...h, log };
  return { ...next, best: streakOf(next, now).best };
}

/** Takes back the last thing logged today: one from a count, the mark from a check. A new habit object. */
export function undoLast(h, now = Date.now()) {
  const key = dayKey(now);
  const log = { ...(h.log || {}) };
  const n = countOn(h, key);
  if (h.kind === 'check' || n <= 1) delete log[key];
  else log[key] = n - 1;
  return { ...h, log };
}

/** The seven days ending today, oldest first: { key, n, met, scheduled }. */
export function weekStrip(h, now = Date.now()) {
  const today = dayKey(now);
  return Array.from({ length: 7 }, (_, i) => {
    const key = shiftKey(today, i - 6);
    return { key, n: countOn(h, key), met: metOn(h, key), scheduled: scheduledKey(h, key) };
  });
}

/** One row per habit for the page and for "¿cómo voy?": today's ones first. */
export function summary(book, now = Date.now()) {
  const today = dayKey(now);
  const habits = Array.isArray(book?.habits) ? book.habits : [];
  return habits
    .map((h) => {
      const s = streakOf(h, now);
      return {
        id: h.id,
        name: h.name,
        key: h.key || '',
        kind: h.kind,
        goal: h.goal,
        unit: h.unit || '',
        count: countOn(h, today),
        met: metOn(h, today),
        streak: s.current,
        best: s.best,
        scheduled: scheduledKey(h, today),
        strip: weekStrip(h, now),
      };
    })
    .sort((a, b) => Number(b.scheduled) - Number(a.scheduled));
}
