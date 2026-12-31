// Medicinas (1.18): your medicines, the times to take them, what is left in the box and when to buy more. Capri only REMINDS
// and COUNTS. It never says what dose to take, never says «take double», never judges a medicine, and this is not medical
// advice (it is not a medical device). All on the phone (localStorage `capri.meds`), never sent to an AI, never in the account.
// Pure, no window, no bridge, so it runs in Node too (tools/tests/meds-core.test.mjs). meds.js keeps the book and talks;
// meds-words.js understands what you say; meds-page.js is the page (meds.html).
//   dayKey(ms):                       'YYYY-MM-DD' in the phone's local day
//   readBook(raw) / emptyBook():      a clean book from whatever was stored, never throws
//   makeMed(opts, now) / cleanMed(x): a new medicine / a medicine cleaned (null when it cannot be kept)
//   slotsOn(med, key):                'HH:MM' times due on that day (days null = every day)
//   statusOf(med, now):               today's slots: { slot, status: 'done'|'skipped'|'due'|'later'|'missed', at }
//   takeTarget(med, now):             the slot a «tomé» means (and whether it was already logged): { day, slot, status, again } | null
//   logDose(med, slot, st, now, day): a new medicine with one more entry (taken lowers the stock, never below 0)
//   undoLast(med, now) / clearSlot(med, slot, now): take back the last entry / the entries of one slot (a taken one gives its pills back)
//   daysLeft(med) / runOutKey(med, now) / needsRefill(med): how long the box lasts, the day it runs out, is it time to buy
//   adherence(med, days, now):        { taken, expected } of the last days (slots taken out of the ones that were due)
//   nextDue(book, now) / dueSlots(book, now): the next slot still open today / the slots open right now (window around now)
//   timesEvery(hours, from):          «cada 8 horas desde las 7» → [{h,m}…]
//   summary(book, now):               one row per medicine for the list and the page

export const MAX_MEDS = 12;
export const MAX_NAME = 40;
export const MAX_DOSE = 40;
export const MAX_TIMES = 6;
export const KEEP_DAYS = 90;
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const BEFORE_MS = 30 * 60 * 1000; // a slot opens 30 min before its time
export const AFTER_MS = 3 * 60 * 60 * 1000; // and stays open 3 h after it (then it is «missed»)
export const AGAIN_MS = 2 * 60 * 60 * 1000; // a slot taken in the last 2 h: a new «tomé» asks first
const MAX_PER = 99;
const MAX_STOCK = 9999;
const MAX_LOG_PER_DAY = 40;

// ---------- days (local calendar days, never UTC) ----------
const pad = (n) => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' of a moment, in the phone's own time zone. */
export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
// local midnight of a key; setDate keeps the local clock, so DST changes never move the day
const atKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export function shiftKey(key, n) {
  const d = atKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d.getTime());
}
const weekday = (key) => atKey(key).getDay();
/** The moment of a 'HH:MM' slot on a day key (local clock). */
export function slotMs(key, slot) {
  const { h, m } = parseSlot(slot);
  const d = atKey(key);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0).getTime();
}

// ---------- times ----------
/** {h,m} → 'HH:MM'. */
export const slotOf = (t) => `${pad(Number(t.h))}:${pad(Number(t.m))}`;
/** 'HH:MM' → { h, m }, or null when it is not a clock time. */
export function parseSlot(s) {
  const r = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? ''));
  if (!r) return null;
  const h = Number(r[1]);
  const m = Number(r[2]);
  return h <= 23 && m <= 59 ? { h, m } : null;
}
function cleanTimes(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Map();
  for (const x of list) {
    const t = typeof x === 'string' ? parseSlot(x) : x && typeof x === 'object' ? { h: Number(x.h), m: Number(x.m) } : null;
    if (!t || !Number.isInteger(t.h) || !Number.isInteger(t.m) || t.h < 0 || t.h > 23 || t.m < 0 || t.m > 59) continue;
    seen.set(slotOf(t), { h: t.h, m: t.m });
  }
  return [...seen.values()].sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m)).slice(0, MAX_TIMES);
}
/** «cada N horas desde las H»: the clock times of the day, from `from` (a 'HH:MM' or {h,m}), at most MAX_TIMES. */
export function timesEvery(hours, from = { h: 8, m: 0 }) {
  const n = Math.floor(Number(hours));
  if (!Number.isFinite(n) || n < 1 || n > 23) return [];
  const start = typeof from === 'string' ? parseSlot(from) || { h: 8, m: 0 } : typeof from === 'number' ? { h: from, m: 0 } : from;
  const out = [];
  for (let k = 0; k < 24 && out.length < MAX_TIMES; k += n) {
    const mins = (start.h * 60 + start.m + k * 60) % (24 * 60);
    out.push({ h: Math.floor(mins / 60), m: mins % 60 });
  }
  return cleanTimes(out);
}

// ---------- cleaning (readBook tolerates anything) ----------
const cleanText = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanInt = (x, lo, hi, dflt) => {
  const n = Math.floor(Number(x));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
/** null = every day; otherwise the sorted weekdays 0..6 (0 = Sunday). All seven, or none, means every day. */
function cleanDays(days) {
  if (!Array.isArray(days)) return null;
  const set = [...new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return set.length === 0 || set.length === 7 ? null : set;
}
const cleanStock = (x) => (x === null || x === undefined || x === '' ? null : cleanInt(x, 0, MAX_STOCK, null));
const newId = (now) => `d${Math.floor(now).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function emptyBook() {
  return { v: 1, meds: [] };
}

/** One day's entries, cleaned: { slot 'HH:MM', at ms, st 'taken'|'skipped' }. */
function cleanEntries(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const st = e.st === 'taken' || e.st === 'skipped' ? e.st : '';
    const at = Number(e.at);
    if (!st || !parseSlot(e.slot) || !Number.isFinite(at)) continue;
    out.push({ slot: String(e.slot), at, st });
    if (out.length >= MAX_LOG_PER_DAY) break;
  }
  return out;
}
function cleanLog(log) {
  const out = {};
  if (!log || typeof log !== 'object') return out;
  for (const [k, v] of Object.entries(log)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      const list = cleanEntries(v);
      if (list.length) out[k] = list;
    }
  }
  return out;
}
function cleanRem(rem) {
  const out = {};
  if (!rem || typeof rem !== 'object') return out;
  for (const [k, v] of Object.entries(rem)) if (parseSlot(k) && typeof v === 'string' && v) out[k] = v.slice(0, 64);
  return out;
}

/**
 * A medicine as kept, or null when it cannot be kept (no name, no time). The fields: id, name, dose (free text, shown as typed),
 * per (pills per dose), times [{h,m}] (1..6, sorted), days (null | [0..6]), stock (number | null), warnDays (default 7),
 * made, rem ({ 'HH:MM': reminderId }), log ({ 'YYYY-MM-DD': [{ slot, at, st }] }).
 */
export function cleanMed(x) {
  if (!x || typeof x !== 'object') return null;
  const id = typeof x.id === 'string' ? x.id.slice(0, 64) : '';
  const name = cleanText(x.name, MAX_NAME);
  const times = cleanTimes(x.times);
  if (!id || !name || !times.length) return null;
  return {
    id,
    name,
    dose: cleanText(x.dose, MAX_DOSE),
    per: cleanInt(x.per, 1, MAX_PER, 1),
    times,
    days: cleanDays(x.days),
    stock: cleanStock(x.stock),
    warnDays: cleanInt(x.warnDays, 1, 60, 7),
    made: Number.isFinite(Number(x.made)) ? Number(x.made) : 0,
    rem: cleanRem(x.rem),
    log: pruneLog(cleanLog(x.log), dayKey()),
  };
}

/** The book from its stored text (or an object). Bad entries are dropped, at most MAX_MEDS are kept. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return emptyBook();
    }
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.meds)) return emptyBook();
  const meds = [];
  const seen = new Set();
  for (const x of data.meds) {
    const m = cleanMed(x);
    if (!m || seen.has(m.id)) continue;
    seen.add(m.id);
    meds.push(m);
    if (meds.length >= MAX_MEDS) break;
  }
  return { v: 1, meds };
}

/**
 * A new medicine. opts: name, dose, per, times ([{h,m}] or 'HH:MM'), days, stock, warnDays. Null when it has no name or no time.
 */
export function makeMed(opts = {}, now = Date.now()) {
  return cleanMed({
    id: newId(now),
    name: opts.name,
    dose: opts.dose ?? '',
    per: opts.per ?? 1,
    times: opts.times,
    days: opts.days ?? null,
    stock: opts.stock ?? null,
    warnDays: opts.warnDays ?? 7,
    made: now,
    rem: {},
    log: {},
  });
}

// ---------- the slots of a day ----------
/** The 'HH:MM' slots due on a day key (sorted). Nothing on the days it is not taken. */
export function slotsOn(med, key) {
  if (!med || !Array.isArray(med.times)) return [];
  if (Array.isArray(med.days) && !med.days.includes(weekday(key))) return [];
  return med.times.map(slotOf);
}

/** The state of one slot on a day, at a moment: done (a taken entry), skipped, due (window open), later, missed. */
function slotState(med, key, slot, now) {
  const entries = (med.log?.[key] || []).filter((e) => e.slot === slot);
  const taken = entries.find((e) => e.st === 'taken');
  if (taken) return { slot, status: 'done', at: taken.at, ms: slotMs(key, slot) };
  const ms = slotMs(key, slot);
  if (entries.some((e) => e.st === 'skipped')) return { slot, status: 'skipped', at: null, ms };
  if (now < ms - BEFORE_MS) return { slot, status: 'later', at: null, ms };
  if (now < ms + AFTER_MS) return { slot, status: 'due', at: null, ms };
  return { slot, status: 'missed', at: null, ms };
}

/** Today's slots with their state. */
export function statusOf(med, now = Date.now()) {
  const today = dayKey(now);
  return slotsOn(med, today).map((slot) => slotState(med, today, slot, now));
}

/**
 * The slot a «tomé» means. The open ones first: due (nearest in time), then later today, then missed (latest first). Yesterday's
 * slots count only while their window is still open (after midnight). A slot taken in the last 2 h gives again: true, and so does
 * a day whose slots are all logged already (taken or skipped): Capri asks before it writes it twice.
 */
export function takeTarget(med, now = Date.now()) {
  const today = dayKey(now);
  const cands = [];
  for (const day of [shiftKey(today, -1), today]) {
    for (const slot of slotsOn(med, day)) cands.push({ day, ...slotState(med, day, slot, now) });
  }
  if (!cands.length) return null;
  const recent = cands
    .filter((c) => c.status === 'done' && now - c.at < AGAIN_MS)
    .sort((a, b) => b.at - a.at)[0];
  if (recent) return { day: recent.day, slot: recent.slot, status: recent.status, again: true };
  const rank = (c) => (c.status === 'due' ? 0 : c.status === 'later' ? 1 : 2);
  const open = cands
    .filter((c) => (c.status === 'due' || c.status === 'later' || c.status === 'missed') && (c.day === today || c.status === 'due'))
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? b.ms - a.ms : a.ms - b.ms));
  if (open.length) return { day: open[0].day, slot: open[0].slot, status: open[0].status, again: false };
  const todays = cands.filter((c) => c.day === today);
  if (!todays.length) return null; // yesterday's missed doses are not asked about: nothing to take today
  const near = [...todays].sort((a, b) => Math.abs(a.ms - now) - Math.abs(b.ms - now))[0];
  return { day: near.day, slot: near.slot, status: near.status, again: true };
}

// ---------- the log and the stock ----------
/** Keeps only the last KEEP_DAYS days (the key cut is a string compare of 'YYYY-MM-DD'). */
function pruneLog(log, today) {
  const cut = shiftKey(today, -(KEEP_DAYS - 1));
  const out = {};
  for (const [k, v] of Object.entries(log)) if (k >= cut) out[k] = v;
  return out;
}

/**
 * One more entry on a slot of a day (taken or skipped). Taken lowers the stock by `per`, never below 0. A slot that is not one of
 * the medicine's times is ignored. A new medicine object; the input is never changed.
 */
export function logDose(med, slot, st, now = Date.now(), day = dayKey(now)) {
  if (st !== 'taken' && st !== 'skipped') return med;
  if (!slotsOn(med, day).includes(slot)) return med;
  const list = [...(med.log?.[day] || []), { slot, at: Math.floor(now), st }].slice(-MAX_LOG_PER_DAY);
  let stock = med.stock;
  if (st === 'taken' && stock !== null && stock !== undefined) stock = Math.max(0, stock - med.per);
  return { ...med, stock, log: pruneLog({ ...med.log, [day]: list }, dayKey(now)) };
}

/** The entries of one day that are a taken dose give their pills back to the stock (when it is counted). */
function withoutEntries(med, drop) {
  let stock = med.stock;
  const log = {};
  for (const [k, list] of Object.entries(med.log || {})) {
    const kept = [];
    for (const e of list) {
      if (drop(k, e)) {
        if (e.st === 'taken' && stock !== null && stock !== undefined) stock += med.per;
      } else kept.push(e);
    }
    if (kept.length) log[k] = kept;
  }
  return { ...med, stock, log };
}

/** Takes back the last thing logged (the newest entry, on any day). */
export function undoLast(med) {
  let newest = null;
  for (const [k, list] of Object.entries(med.log || {})) {
    for (const e of list) if (!newest || e.at > newest.at) newest = { k, at: e.at, slot: e.slot, st: e.st };
  }
  if (!newest) return med;
  let done = false;
  return withoutEntries(med, (k, e) => {
    if (!done && k === newest.k && e.at === newest.at && e.slot === newest.slot && e.st === newest.st) {
      done = true;
      return true;
    }
    return false;
  });
}

/** Takes back the entries of one slot on a day (default today). */
export function clearSlot(med, slot, now = Date.now(), day = dayKey(now)) {
  return withoutEntries(med, (k, e) => k === day && e.slot === slot);
}

/** How many slots a day is due, on average over the week (a day not taken counts 0). */
function slotsPerDay(med) {
  const days = Array.isArray(med.days) ? med.days.length : 7;
  return (days * med.times.length) / 7;
}
/** How many days the box lasts at the usual pace, rounded down; null when the stock is not counted or the pace is 0. */
export function daysLeft(med) {
  if (med.stock === null || med.stock === undefined) return null;
  const perDay = slotsPerDay(med) * med.per;
  if (!(perDay > 0)) return null;
  return Math.floor(med.stock / perDay);
}
/** The day key the box runs out on, or null. */
export function runOutKey(med, now = Date.now()) {
  const n = daysLeft(med);
  return n === null ? null : shiftKey(dayKey(now), n);
}
/** Time to buy more: the days left are within warnDays (an empty box counts too). */
export function needsRefill(med) {
  const n = daysLeft(med);
  return n !== null && n <= med.warnDays;
}

/**
 * Of the last `days` days (today included): the slots taken, and the slots expected (the ones whose time has come, or that
 * already have an entry). taken never goes above expected.
 */
export function adherence(med, days = 7, now = Date.now()) {
  let taken = 0;
  let expected = 0;
  const today = dayKey(now);
  for (let i = days - 1; i >= 0; i--) {
    const key = shiftKey(today, -i);
    for (const slot of slotsOn(med, key)) {
      const entries = (med.log?.[key] || []).filter((e) => e.slot === slot);
      if (slotMs(key, slot) <= now || entries.length) expected++;
      if (entries.some((e) => e.st === 'taken')) taken++;
    }
  }
  return { taken, expected };
}

/** The slots still open right now (yesterday's late ones included, inside their window): [{ medId, name, slot, day, at }]. */
export function dueSlots(book, now = Date.now()) {
  const out = [];
  const today = dayKey(now);
  for (const med of book?.meds || []) {
    for (const day of [shiftKey(today, -1), today]) {
      for (const slot of slotsOn(med, day)) {
        const s = slotState(med, day, slot, now);
        if (s.status === 'due') out.push({ medId: med.id, name: med.name, slot, day, at: s.ms });
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The next slot still to take today (due or later): { medId, name, slot, at, status } or null. */
export function nextDue(book, now = Date.now()) {
  const today = dayKey(now);
  let best = null;
  for (const med of book?.meds || []) {
    for (const s of statusOf(med, now)) {
      if (s.status !== 'due' && s.status !== 'later') continue;
      if (!best || s.ms < best.at) best = { medId: med.id, name: med.name, slot: s.slot, at: s.ms, status: s.status, day: today };
    }
  }
  return best;
}

/** One row per medicine for the list and the page: today's slots, the stock, the days left and the last 7 days. */
export function summary(book, now = Date.now()) {
  return (book?.meds || []).map((med) => ({
    id: med.id,
    name: med.name,
    dose: med.dose,
    per: med.per,
    times: med.times.map(slotOf),
    days: med.days,
    stock: med.stock,
    warnDays: med.warnDays,
    daysLeft: daysLeft(med),
    needsRefill: needsRefill(med),
    today: statusOf(med, now),
    scheduled: slotsOn(med, dayKey(now)).length > 0,
    adherence: adherence(med, 7, now),
  }));
}
