// «¿a qué hora tengo que salir?» (1.18, Hora de salir): lo que dices sobre tus trayectos se entiende aquí (leave-words.js), con
// los cálculos de leave-core.js. Todo queda en este aparato (localStorage `capri.leave`): nunca se manda a una IA, nunca va a la
// cuenta, y cada respuesta vuelve privada. No hay tráfico en vivo: siempre es un cálculo con los tiempos que tú dijiste.
// El aviso «es hora de salir» es un recordatorio real (reminders.js, con el campo `leave`) que se mantiene al día cada minuto.
// La página para verlo y editarlo es leave.html. No es un dispositivo médico ni da consejos de salud.
import { ownEvents, deviceEvents } from './calendar.js';
import { lockedLine } from './lock.js';
import {
  readBook, emptyBook, addPlace, removePlace, updatePlace, findPlace, pickAnswer, plan as planOf, placeTextOf,
  noticeActions, applyNotices, dayKey, dayStart, MAX_PLACES,
} from './leave-core.js';
import {
  parse, parseMinutes, linePlan, lineLate, lineNeedTrip, lineNone, lineSaved, linePrep, lineList, lineListItem, lineListNone,
  lineDeleteAsk, lineDeleted, lineKept, lineNotFound, lineOn, lineOff, lineFull, lineEstimate, lineNotice,
} from './leave-words.js';
import { yesNo } from './phone-act-core.js';

export const KEY = 'capri.leave';
const PENDING_MS = 45000;
const RECONCILE_MS = 60 * 1000;
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

let getLang = null;   // her idioma (lo da leave({ lang }))
let pending = null;   // { kind:'minutes', name, until } | { kind:'delete', id, name, until }
let started = false;

const L = () => { const x = getLang?.(); return LANG_LIST.includes(x) ? x : 'es'; };
const reminders = () => (window.dev?.reminders && Array.isArray(window.dev.reminders.list) ? window.dev.reminders : null);

/** The book as kept (a damaged or missing one reads as the default book). */
export function loadBook() {
  try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
}
export function saveBook(book) {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}

/** Your own events (src 'own') and the phone's, from today to the day after tomorrow. The phone's are read only, and only if it is on. */
async function eventsAround(now) {
  const from = dayStart(now);
  const d = new Date(from);
  const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
  const own = ownEvents(from, to);
  const dev = await deviceEvents(from, to).catch(() => []);
  return [...own, ...dev];
}

/** Today's timed events with their plan (plan: null when there is no trip for them yet). For the page's «Hoy». */
export async function todayPlans(now = Date.now()) {
  const book = loadBook();
  const events = await eventsAround(now);
  const day = dayKey(now);
  return events
    .filter((e) => e && !e.allDay && dayKey(Number(e.at)) === day && Number(e.at) - now > 0)
    .sort((a, b) => a.at - b.at)
    .map((ev) => ({ ev, plan: planOf(ev, book, now), place: placeTextOf(ev) }));
}

/** The reconcile: one real reminder per event with a plan, at leaveAt − lead; re-timed when the event moves, removed when it goes. */
export async function reconcile(now = Date.now()) {
  const rem = reminders();
  if (!rem) return 0;
  const book = loadBook();
  const lang = L();
  const events = await eventsAround(now);
  const acts = noticeActions({ events, book, list: rem.list, now, textOf: (e, p) => lineNotice(lang, e.title, p) });
  return applyNotices(rem, acts);
}

async function answerAsk(lang, now) {
  const events = await eventsAround(now);
  const a = pickAnswer(events, loadBook(), now);
  if (a.kind === 'plan') {
    const line = a.plan.late ? lineLate(lang, a.ev.title) : linePlan(lang, a.ev.title, a.plan);
    return `${line}\n${lineEstimate(lang)}`;
  }
  if (a.kind === 'needTrip') {
    pending = { kind: 'minutes', name: a.place, until: now + PENDING_MS };
    return lineNeedTrip(lang, a.place);
  }
  return lineNone(lang);
}

/** The answer to a yes/no or a minutes sentence that follows a question of hers. Null: nothing pending, or not an answer. */
function answerPending(text, lang, now) {
  const p = pending;
  pending = null;
  if (!p || now > p.until) return null;
  if (p.kind === 'delete') {
    const yn = yesNo(text);
    if (yn === null) return null;
    if (yn === 'no') return { line: lineKept(lang), face: 'smug', private: true };
    const book = loadBook();
    const hit = book.places.find((x) => x.id === p.id);
    if (!hit) return { line: lineNotFound(lang, p.name), face: 'aside', private: true };
    saveBook(removePlace(book, p.id));
    reconcile(now).catch(() => {});
    return { line: lineDeleted(lang, hit.name), face: 'smug', private: true };
  }
  // minutes: «40 minutos» / «una hora y media» after «¿Cuánto tardas en llegar a X?»
  const m = parseMinutes(text);
  if (!m) return null;
  const book = loadBook();
  const found = findPlace(book, p.name);
  const next = found ? { book: updatePlace(book, found.id, { min: m.min, mode: m.mode || found.mode }) } : addPlace(book, { name: p.name, min: m.min, mode: m.mode || 'other' }, now);
  if (next.error) return { line: lineFull(lang), face: 'aside', private: true };
  saveBook(next.book);
  reconcile(now).catch(() => {});
  return { line: lineSaved(lang, p.name, m.min, m.mode || 'other'), face: 'smug', private: true };
}

function handle(want, lang, now) {
  const did = (line, face = 'smug') => ({ line, face, private: true });
  const book = loadBook();
  switch (want.kind) {
    case 'ask':
      return { line: '…', face: 'look', private: true, later: answerAsk(lang, now) };
    case 'trip': {
      const found = findPlace(book, want.name);
      if (!found && book.places.length >= MAX_PLACES) return did(lineFull(lang), 'aside');
      const next = found ? { book: updatePlace(book, found.id, { min: want.min, mode: want.mode }) } : addPlace(book, { name: want.name, min: want.min, mode: want.mode }, now);
      if (next.error) return did(lineFull(lang), 'aside');
      saveBook(next.book);
      reconcile(now).catch(() => {});
      return did(lineSaved(lang, found ? found.name : want.name, want.min, want.mode), 'laugh');
    }
    case 'prep': {
      const min = Math.min(60, Math.max(0, want.min));
      saveBook({ ...book, prep: min });
      reconcile(now).catch(() => {});
      return did(linePrep(lang, min), 'smug');
    }
    case 'on':
    case 'off': {
      saveBook({ ...book, on: want.kind === 'on' });
      reconcile(now).catch(() => {});
      return did(want.kind === 'on' ? lineOn(lang) : lineOff(lang), 'smug');
    }
    case 'list': {
      if (!book.places.length) return did(lineListNone(lang), 'aside');
      const items = [...book.places].sort((a, b) => a.name.localeCompare(b.name)).map((t) => lineListItem(lang, t));
      return did(`${lineList(lang)}\n${items.join('\n')}`, 'look');
    }
    case 'delete': {
      const hit = findPlace(book, want.name);
      if (!hit) return did(lineNotFound(lang, want.name), 'aside');
      pending = { kind: 'delete', id: hit.id, name: hit.name, until: now + PENDING_MS };
      return did(lineDeleteAsk(lang, hit.name), 'look');
    }
    default:
      return null;
  }
}

/**
 * What she does with a sentence about your trips or your leave time, or null when it is not about them:
 * { line, face, private:true } and, for «¿a qué hora tengo que salir?», `later` (the text comes after the phone's calendar is read).
 */
function ask(said) {
  const text = String(said || '').trim().replace(/^capri[,.!\s]+/i, '');
  if (!text || text.split(/\s+/).length > 30) return null;
  const lang = L();
  const now = Date.now();
  if (pending && now > pending.until) pending = null;
  if (pending) {
    const answered = answerPending(text, lang, now);
    if (answered) return answered;
  }
  const want = parse(text, lang);
  if (!want) return null;
  const block = lockedLine();
  if (block) return { line: block, face: 'aside', private: true };
  return handle(want, lang, now);
}

/** The module for the app (host.js → window.dev.leave). Starts the minute reconcile the first time it is asked for. */
export function leave({ lang }) {
  getLang = lang;
  if (!started) {
    started = true;
    setTimeout(() => { reconcile().catch(() => {}); }, 3000);   // (reminders.js may still be loading)
    setInterval(() => { reconcile().catch(() => {}); }, RECONCILE_MS);
  }
  return {
    ask,
    reconcile: (now = Date.now()) => reconcile(now),
    plan: (ev) => planOf(ev, loadBook(), Date.now()),
    list: () => [...loadBook().places].sort((a, b) => a.name.localeCompare(b.name)),
    todayPlans: (now = Date.now()) => todayPlans(now),
  };
}
