// «Capri, ponme dentista el jueves a las 5» (1.17.0): tu agenda, por voz o en tu chat, igual que expenses.js. Lo que dices se
// entiende aquí (calendar-core.js), nunca sale a una IA. Tus eventos viven solo en este aparato (localStorage «capri.calendar»):
// nada a la cuenta, nada a la IA. El calendario del teléfono se LEE (solo lectura, si lo activas en Ajustes › Agenda).
// Cada evento propio con hora tiene su recordatorio (reminders.js, con el campo `ev`), que se mantiene al día con reconcile().
// «planea mi día» junta eventos, recordatorios y pendientes (dayplan-core.js). El mismo archivo corre en el teléfono y en la PC.

import { call } from './native.js';
import { yesNo } from './phone-act-core.js';
import {
  parse, readBook, emptyBook, addEvent, updateEvent, removeEvent, eventsBetween, overlaps, findEvent, applyMove,
  addDays, startOfDay, addLine, moveLine, cancelAsk, cancelDone, listLines, freeLine, noneFound,
} from './calendar-core.js';
import { plan, planLines, planSpeech } from './dayplan-core.js';
import { linkStep, findLinked, fromDevice, snapshotOf } from './calendar-link-core.js';
import { lockedLine } from './lock.js'; // (1.17) el candado: la agenda también espera

export const KEY = 'capri.calendar';
const SEEN_KEY = 'capri.calendar.rem';     // { evId: texto del recordatorio que ya se le puso }: si lo cerraste, no vuelve
export const SNAP_KEY = 'capri.calendar.reminders'; // los recordatorios (sin temporizadores), para que «Mi agenda» planee tu día
const RECENT_MS = 10 * 60 * 1000;          // «muévelo» / «cancélalo» hablan del último evento 10 min
const CONFIRM_MS = 60 * 1000;              // «¿Cancelo…?» espera su «sí» un minuto
const RECONCILE_MS = 60 * 1000;

// lo que falta a las líneas de calendar-core.js (9 idiomas; si falta, cae a inglés)
const X = {
  es: { cancelNo: 'Vale, lo dejo.', hint: 'Si activas tu calendario en Ajustes › Agenda, también lo uso.' },
  en: { cancelNo: 'Okay, I’ll leave it.', hint: 'If you turn on your calendar in Settings › Agenda, I use it too.' },
  fr: { cancelNo: 'D’accord, je le garde.', hint: 'Si tu actives ton agenda dans Réglages › Agenda, je l’utilise aussi.' },
  pt: { cancelNo: 'Tudo bem, deixo.', hint: 'Se você ativar seu calendário em Ajustes › Agenda, eu também uso.' },
  ru: { cancelNo: 'Хорошо, оставлю.', hint: 'Если включишь календарь в Настройки › Агенда, я тоже им пользуюсь.' },
  vi: { cancelNo: 'Được, mình giữ nguyên.', hint: 'Nếu bạn bật lịch trong Cài đặt › Agenda, mình cũng dùng nó.' },
  ja: { cancelNo: 'わかった、そのままにするね。', hint: '設定 › Agenda でカレンダーをオンにすると、それも使うよ。' },
  de: { cancelNo: 'Okay, ich lasse es.', hint: 'Wenn du deinen Kalender unter Einstellungen › Agenda aktivierst, nutze ich ihn auch.' },
  it: { cancelNo: 'Va bene, lo lascio.', hint: 'Se attivi il tuo calendario in Impostazioni › Agenda, lo uso anche io.' },
};
const x = (lang) => X[lang] || X.en;

let getLang = null;          // her idioma (lo da calendarMode)
let pendingCancel = null;    // { id, until }: «¿Cancelo…?» espera su «sí»
let last = null;             // { id, t }: el último que pusiste o moviste
let hinted = false;          // el aviso «activa tu calendario»: una vez por sesión
let started = false;

let shownLang = null;       // el idioma de la última frase que te dijo
const langNow = () => (getLang ? getLang() : shownLang) || 'en';
// palabras de agenda: sin ellas (y sin un evento que coincida), «mover» o «cancelar» no es de aquí
const AGENDA_CTX = /agenda|\bcita|evento|calendari|calendar|reuni|meeting|termin|appoint|rendez|appunt|compromis|встреч|予定|アジェンダ|lịch|việc|rdv|event/iu;
const place = () => { try { return navigator.language || ''; } catch { return ''; } };
const localeOf = (lang) => place() || lang;
const reminders = () => (window.dev?.reminders && Array.isArray(window.dev.reminders.list) ? window.dev.reminders : null);

const load = () => { try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); } };
const save = (book) => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* lleno o privado: no se guarda */ } };
const loadSeen = () => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const saveSeen = (m) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(m)); } catch { /* sin guardar */ } };
const loadSnap = () => { try { const v = JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

/** El calendario del teléfono entre from y to: solo lectura. Apagado, sin permiso o en la PC: []. */
export async function deviceEvents(from, to) {
  const raw = await call('calendar:between', { from, to }).catch(() => []);
  return fromDevice(raw, from, to);
}

/** true/false si el teléfono dice si su calendario está encendido; null si no se sabe (la PC). */
async function deviceOn() {
  const s = await call('calendar:state').catch(() => null);
  return s && typeof s.on === 'boolean' ? s.on : null;
}

/** Los pendientes de «Mis listas» (si existen): [{ text }]. */
function openTasks() {
  try {
    const list = window.dev?.lists?.openItems?.();
    return Array.isArray(list) ? list.map((t) => ({ text: String(t?.text ?? '') })).filter((t) => t.text.trim()) : [];
  } catch { return []; }
}

/** «Deshacer» (undo.js): the agenda as it was (localStorage «capri.calendar»), then its reminders are put back in step. */
export function restoreRaw(raw) {
  try { if (raw == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, raw); } catch { /* blocked: nothing kept */ }
  try { reconcile(); } catch { /* no reminders yet: they follow on their own */ }
}

/**
 * Mantiene un recordatorio por cada evento propio con hora (reminders.js). Lo llaman al cambiar la agenda, al arrancar y cada
 * minuto (así también cuentan los cambios hechos en «Mi agenda»). Si reminders.js aún no cargó, no hace nada.
 */
export function reconcile(now = Date.now()) {
  const rem = reminders();
  if (!rem) return;
  const lang = langNow();
  const locale = localeOf(lang);
  const book = load();
  const seen = loadSeen();
  const ids = new Set(book.events.map((e) => e.id));
  let seenChanged = false;
  for (const r of rem.list.slice()) if (r.ev && !ids.has(r.ev)) rem.remove(r.id); // se borró el evento: se va su recordatorio
  for (const id of Object.keys(seen)) if (!ids.has(id)) { delete seen[id]; seenChanged = true; }
  for (const ev of book.events) {
    if (ev.src !== 'own') continue; // los de .ics y del teléfono no tienen recordatorio propio
    const step = linkStep({ ev, linked: findLinked(rem.list, ev.id), seen: seen[ev.id], now, lang, locale });
    if (step.act === 'add') rem.add(step.at, step.text, { ev: ev.id });
    else if (step.act === 'edit') rem.edit(step.id, { at: step.at, text: step.text });
    else if (step.act === 'remove') rem.remove(step.id);
    if (step.act !== 'remove' && step.key && seen[ev.id] !== step.key) { seen[ev.id] = step.key; seenChanged = true; }
  }
  if (seenChanged) saveSeen(seen);
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(snapshotOf(rem.list))); } catch { /* sin guardar */ }
}

/** Los eventos propios (no los del teléfono) que tocan [from, to): para «prepárame para mañana» (errand.js). */
export function ownEvents(from, to) {
  return eventsBetween(load().events, from, to);
}

/** Cuántos eventos tienes hoy (los tuyos y los del teléfono): para el resumen del día (briefing.js). */
export async function agendaToday(now = Date.now()) {
  const from = startOfDay(now);
  const to = addDays(from, 1);
  const own = eventsBetween(load().events, from, to);
  const dev = await deviceEvents(from, to);
  return own.length + dev.length;
}

/** El evento que nombra la frase, o el último que pusiste (10 min) si no nombra ninguno. */
function pick(book, query, near = null) {
  const now = Date.now();
  if (query) return findEvent(book.events, query, { now, ...(near != null ? { near } : {}) });
  if (last && now - last.t < RECENT_MS) return book.events.find((e) => e.id === last.id) || null;
  return null;
}

/** Los eventos (los tuyos y los del teléfono) que se encima con `cand`. Un día entero no choca con nada. */
async function clashes(book, cand, ignoreId = null) {
  if (!cand || cand.allDay) return [];
  const dev = await deviceEvents(cand.at, cand.end);
  return [...overlaps(book.events, cand, ignoreId), ...overlaps(dev, cand, null)];
}

/** La línea del candado (si está bloqueada) o null. */
const held = () => lockedLine();

async function run(want, lang, locale) {
  const now = Date.now();
  if (want.kind === 'add') {
    const book = load();
    const cand = { at: want.at, end: want.end, allDay: want.allDay };
    const clash = await clashes(book, cand);
    const before = new Set(book.events.map((e) => e.id));
    const next = addEvent(book, { title: want.title, at: want.at, end: want.end, allDay: want.allDay, src: 'own' });
    const made = next.events.find((e) => !before.has(e.id));
    if (!made) return { chat: noneFound(lang) };
    save(next);
    last = { id: made.id, t: now };
    reconcile(now);
    return { chat: addLine(lang, locale, made, clash) };
  }
  if (want.kind === 'move') {
    const book = load();
    const ev = pick(book, want.query);
    if (!ev) return { chat: noneFound(lang) };
    const mv = applyMove(ev, { day: want.day, h: want.h, m: want.m });
    const allDay = 'allDay' in mv ? mv.allDay : ev.allDay;
    const clash = await clashes(book, { at: mv.at, end: mv.end, allDay }, ev.id);
    const next = updateEvent(book, ev.id, { at: mv.at, end: mv.end, allDay });
    const moved = next.events.find((e) => e.id === ev.id);
    if (!moved) return { chat: noneFound(lang) };
    save(next);
    last = { id: moved.id, t: now };
    reconcile(now);
    return { chat: moveLine(lang, locale, moved, clash) };
  }
  if (want.kind === 'cancel') {
    const book = load();
    const ev = pick(book, want.query, want.day);
    if (!ev) return { chat: noneFound(lang) };
    pendingCancel = { id: ev.id, until: now + CONFIRM_MS };
    return { chat: cancelAsk(lang, ev) };
  }
  if (want.kind === 'free') {
    const from = want.at;
    const to = want.end;
    const busy = [...eventsBetween(load().events, from, to), ...(await deviceEvents(from, to))].sort((a, b) => a.at - b.at);
    return { chat: freeLine(lang, locale, busy[0] || null) };
  }
  if (want.kind === 'list') {
    const own = eventsBetween(load().events, want.from, want.to);
    const dev = await deviceEvents(want.from, want.to);
    const all = [...own, ...dev].sort((a, b) => a.at - b.at);
    return { chat: listLines(lang, locale, all, want.label) + (await hintOnce(lang)) };
  }
  if (want.kind === 'plan') {
    const from = startOfDay(want.day);
    const to = addDays(from, 1);
    const own = eventsBetween(load().events, from, to);
    const dev = await deviceEvents(from, to);
    const rem = reminders();
    const list = rem ? rem.list : loadSnap();
    const reminderList = list.filter((r) => r && !r.timer && !r.ev && !r.leave && r.at >= from && r.at < to);
    const p = plan({ now, day: from, events: [...own, ...dev], reminders: reminderList, tasks: openTasks() });
    const chat = planLines(lang, locale, p, { today: startOfDay(now) === from });
    return { chat: chat + (await hintOnce(lang)), say: planSpeech(lang, locale, p) };
  }
  return null;
}

/** «Si activas tu calendario…» una sola vez por sesión, y solo si el teléfono dice que está apagado. */
async function hintOnce(lang) {
  if (hinted) return '';
  const on = await deviceOn();
  if (on !== false) return '';
  hinted = true;
  return `\n${x(lang).hint}`;
}

/** «Sí» / «no» a «¿Cancelo…?». Devuelve el resultado o null si lo que dijo no es un sí ni un no. */
async function answerCancel(said, lang, locale) {
  const p = pendingCancel;
  pendingCancel = null;
  if (!p || Date.now() > p.until) return null;
  const a = yesNo(said);
  if (a === 'no') return { chat: x(lang).cancelNo };
  if (a !== 'yes') return null;
  const book = load();
  const ev = book.events.find((e) => e.id === p.id);
  if (!ev) return { chat: noneFound(lang) };
  save(removeEvent(book, ev.id));
  if (last && last.id === ev.id) last = null;
  reconcile();
  return { chat: cancelDone(lang, ev) };
}

/**
 * Lo que hace con una frase de agenda, o null si no es de agenda: { line, face, private:true, later, say }.
 * `later` trae el texto del chat (puede tardar: el calendario del teléfono se lee aparte) y `say` lo que dice en voz
 * (el plan), o null si es lo mismo. Llamado desde extraAsk (asks.js), antes que las rutinas y el resto.
 */
export function calendarAsk(text, lang) {
  const said = String(text || '').trim().replace(/^capri[,.!\s]+/i, '');
  if (!said || said.split(/\s+/).length > 12) return null;
  const L = lang || langNow();
  shownLang = L;
  const locale = localeOf(L);
  const cancelling = pendingCancel && Date.now() < pendingCancel.until;
  if (cancelling && yesNo(said)) {
    const work = answerCancel(said, L, locale);
    return { line: '…', face: 'smug', private: true, later: work.then((r) => (r ? r.chat : x(L).cancelNo)), say: null };
  }
  const want = parse(said, { now: Date.now(), lang: L });
  if (!want) return null;
  const block = held();
  if (block) return { line: block, face: 'aside', private: true };
  // «pasa la página a las 5» o «cancélalo» sin nada que mover: no es de la agenda, que lo sigan otras partes (la IA)
  if ((want.kind === 'move' || want.kind === 'cancel') && !pick(load(), want.query, want.kind === 'cancel' ? want.day : null) && !AGENDA_CTX.test(said)) return null;
  const face = want.kind === 'add' || want.kind === 'move' ? 'smug' : 'look';
  const work = run(want, L, locale).then((r) => r || { chat: noneFound(L) }).catch(() => ({ chat: noneFound(L) }));
  return {
    line: '…', face, private: true,
    later: work.then((r) => r.chat),
    say: work.then((r) => r.say || null),
  };
}

/** El módulo de la agenda para la app (host.js → window.dev.calendar). Arranca el recordatorio de cada evento. */
export function calendarMode({ lang }) {
  getLang = lang;
  if (!started) {
    started = true;
    setTimeout(() => reconcile(), 3000); // (reminders.js puede tardar en cargar)
    setInterval(() => reconcile(), RECONCILE_MS);
  }
  return {
    ask: (text) => calendarAsk(text, langNow()),
    agendaToday,
    reconcile,
  };
}
