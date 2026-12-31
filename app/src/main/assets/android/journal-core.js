// Diario por voz (1.18, «Capri, querido diario, hoy…»): your own diary, one entry per day, all on the device (localStorage
// `capri.journal`, never the account copy, never the AI, never her memory or «Tu semana»). Pure, no window, no bridge, so it runs
// in Node too (tools/tests/journal-core.test.mjs). journal.js keeps the book and talks; journal-words.js understands what you say;
// journal-page.js is the page where you read, write and search. Same shape as habits-core.js.
//   readBook(raw):            a clean book from whatever was stored ({ v:1, entries:[] }), never throws; a day kept twice is merged
//   addEntry(book, {day,text,at}):  appends to that day's entry (a voice line adds to it); { book, dropped, full }
//   saveDay(book, day, text, now):  the page's «Guardar»: sets that day's text exactly (empty text removes the day)
//   editEntry / deleteEntry(book, id, …): by id, new book objects, the input is never changed
//   entryOn(book, day) / search(book, q) / byMonth(book) / summary(book, now) / exportText(book)
//   nearLimit(book):          true when the book is close to MAX_ENTRIES (the page warns first)
// Limits: 3,000 characters a day (MAX_CHARS), 2,000 days (MAX_ENTRIES). When a new day would go over, the OLDEST day is dropped
// and the caller is told which one (`dropped`), so the page can say so in a warning line.
// Privacy: nothing here leaves the device. How to test: node --test tools/tests/journal-core.test.mjs

import { dayKey } from './wellbeing-core.js';

export { dayKey };
export const MAX_CHARS = 3000;
export const MAX_ENTRIES = 2000;
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const NEAR = 50; // the page starts warning this many days before the oldest one is dropped

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, '0');

/** Lower case, accents and combining marks gone (search is accent-blind). */
export function fold(s) {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The same calendar day, n days away ('YYYY-MM-DD' in, out), in local time. */
export function shiftDay(key, n) {
  const [y, m, d] = String(key).split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

/** Text as kept: no control characters, line endings unified, at most MAX_CHARS characters (code points). */
export function cleanText(s) {
  const t = String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
  return Array.from(t).slice(0, MAX_CHARS).join('');
}

export function emptyBook() {
  return { v: 1, entries: [] };
}

const newId = (now) => `j${Math.floor(now).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function cleanEntry(x) {
  if (!x || typeof x !== 'object') return null;
  const id = typeof x.id === 'string' ? x.id.slice(0, 64) : '';
  const day = typeof x.day === 'string' && DAY.test(x.day) ? x.day : '';
  const at = Number(x.at);
  const text = cleanText(x.text);
  if (!id || !day || !text) return null;
  const e = { id, day, at: Number.isFinite(at) && at > 0 ? at : 0, text };
  if (x.edited === true) e.edited = true;
  return e;
}

/** The book from its stored text (or an object). Bad entries are dropped; a day kept twice is merged in time order. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return emptyBook();
    }
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.entries)) return emptyBook();
  const ids = new Set();
  const byDay = new Map(); // day → its pieces, in time order; the days keep the order they first appeared in
  for (const e of data.entries.map(cleanEntry).filter(Boolean)) {
    if (ids.has(e.id)) continue;
    ids.add(e.id);
    if (!byDay.has(e.day)) byDay.set(e.day, []);
    byDay.get(e.day).push(e);
  }
  let entries = [...byDay.values()].map((pieces) => {
    const sorted = pieces.sort((a, b) => a.at - b.at);
    const first = { ...sorted[0] };
    for (const e of sorted.slice(1)) {
      first.text = cleanText(`${first.text}\n${e.text}`);
      first.at = Math.max(first.at, e.at);
      if (e.edited) first.edited = true;
    }
    return first;
  });
  if (entries.length > MAX_ENTRIES) entries = entries.sort((a, b) => a.day.localeCompare(b.day)).slice(entries.length - MAX_ENTRIES);
  return { v: 1, entries };
}

/** The day's entry, or null. */
export function entryOn(book, day) {
  return (book?.entries || []).find((e) => e.day === day) || null;
}

/** True when the book is close to its limit: the page says so before the oldest day goes. */
export function nearLimit(book) {
  return (book?.entries || []).length >= MAX_ENTRIES - NEAR;
}

// one entry per day: the oldest day goes when a new day would pass the limit
function withEntry(book, entry) {
  let entries = (book.entries || []).filter((e) => e.day !== entry.day);
  entries = [...entries, entry];
  let dropped = null;
  if (entries.length > MAX_ENTRIES) {
    const oldest = entries.reduce((a, b) => (b.day < a.day ? b : a));
    dropped = oldest.day;
    entries = entries.filter((e) => e !== oldest);
  }
  return { book: { v: 1, entries }, dropped };
}

/**
 * A voice line for a day: it is added to that day's entry (a new line after the text kept). Returns
 * { book, dropped (the oldest day removed, or null), full (true when nothing fit: the day is at 3,000 characters) }.
 */
export function addEntry(book, { day, text, at = Date.now() } = {}) {
  const add = cleanText(text);
  if (!DAY.test(String(day)) || !add) return { book, dropped: null, full: false };
  const prev = entryOn(book, day);
  const joined = prev ? cleanText(`${prev.text}\n${add}`) : add;
  if (prev && joined === prev.text) return { book, dropped: null, full: true };
  const entry = prev
    ? { ...prev, text: joined, at }
    : { id: newId(at), day, at, text: joined };
  const out = withEntry(book, entry);
  return { book: out.book, dropped: out.dropped, full: Boolean(prev) && joined.length >= MAX_CHARS };
}

/** The page's «Guardar» for one day: the text as written (empty text removes the day). Marks it edited if it changed. */
export function saveDay(book, day, text, now = Date.now()) {
  if (!DAY.test(String(day))) return book;
  const t = cleanText(text);
  const prev = entryOn(book, day);
  if (!t) return { v: 1, entries: (book.entries || []).filter((e) => e.day !== day) };
  if (prev && prev.text === t) return book;
  const entry = prev
    ? { ...prev, text: t, at: now, edited: true }
    : { id: newId(now), day, at: now, text: t };
  return withEntry(book, entry).book;
}

/** Edits one entry by id (empty text deletes it). Marked edited. */
export function editEntry(book, id, text, now = Date.now()) {
  const e = (book.entries || []).find((x) => x.id === id);
  if (!e) return book;
  const t = cleanText(text);
  if (!t) return deleteEntry(book, id);
  return { v: 1, entries: book.entries.map((x) => (x.id === id ? { ...x, text: t, at: now, edited: true } : x)) };
}

/** Deletes one entry by id. */
export function deleteEntry(book, id) {
  return { v: 1, entries: (book.entries || []).filter((e) => e.id !== id) };
}

/** The entries whose text holds the words (accent-blind, case-blind), newest day first. */
export function search(book, q) {
  const needle = fold(String(q ?? '').trim());
  if (!needle) return [];
  return sortedDesc(book).filter((e) => fold(e.text).includes(needle));
}

const sortedDesc = (book) => [...(book?.entries || [])].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));

/** Months newest first: [{ month:'YYYY-MM', entries:[newest day first] }]. */
export function byMonth(book) {
  const groups = new Map();
  for (const e of sortedDesc(book)) {
    const m = e.day.slice(0, 7);
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(e);
  }
  return [...groups.entries()].map(([month, entries]) => ({ month, entries }));
}

/** The counts for the page and for «¿qué escribí?»: days written, today's characters, the oldest day kept. */
export function summary(book, now = Date.now()) {
  const today = dayKey(now);
  const t = entryOn(book, today);
  const days = (book?.entries || []).length;
  const oldest = days ? (book.entries.reduce((a, b) => (b.day < a.day ? b : a)).day) : null;
  return { days, today: t ? t.text : '', todayChars: t ? Array.from(t.text).length : 0, hasToday: Boolean(t), oldest, near: nearLimit(book) };
}

/** Plain text of the whole diary, newest day first (for «Copiar» and «Exportar»): a day line, then its text. */
export function exportText(book) {
  return sortedDesc(book).map((e) => `${e.day}\n${e.text}`).join('\n\n');
}
