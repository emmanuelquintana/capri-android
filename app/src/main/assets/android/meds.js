// Medicinas (1.18): your medicines, the times to take them and what is left in the box. Capri only REMINDS and COUNTS: she never says
// which dose to take, never «take double», never judges a medicine (not a medical device, no medical advice). The book is kept on this
// phone (localStorage capri.meds), never sent to an AI, never in the account copy. The rules are in meds-core.js, what she
// understands in meds-words.js, the page in meds.html. Every line she answers comes back private: { line, face, private:true }.
//   meds({ lang, cfg }):   ask(said), match(text), logFromReminder(medId, slot), drain(list, clear), syncReminders(), list(), refillCheck()
//   syncReminders():       one reminder per med time (window.dev.reminders), created, changed or removed to match the book
import {
  readBook, emptyBook, makeMed, logDose, undoLast, takeTarget, slotsOn, dueSlots, statusOf, summary, daysLeft, runOutKey, needsRefill,
  dayKey, shiftKey, parseSlot, slotOf, MAX_MEDS,
} from './meds-core.js';
import {
  parse, namedIn, words, dayName, lineAdded, lineTook, lineAgain, lineAgainYes, lineAgainNo, lineSkipped, lineWhich, lineNoneDue,
  lineStockSet, lineStockBuy, lineStockAsk, lineStockUnknown, lineListEmpty, lineList, lineDeleteAsk, lineDeleted, lineKept, lineUndo,
  lineUndoNone, lineNotFound, lineMax, lineExists, lineRefill, lineRefillZero, lineNoTime, slotWord, clockText, LANGS,
} from './meds-words.js';
import { nextRepeat } from './reminders-plus-core.js';
import { yesNo } from './phone-act-core.js';
import { lockedLine } from './lock.js';
import { send } from './native.js';

export const KEY = 'capri.meds';
export const SEEN_KEY = 'capri.meds.seen'; // notification taps already counted (the last 60 keys)
export const WARN_KEY = 'capri.meds.warned'; // { medId: 'YYYY-MM-DD' } the day the refill notice was given
const PENDING_MS = 45000;
const INSIST = { every: 10, max: 6 };
const FACE_OK = ['smug', 'laugh', 'aside', 'look'];

/** The book as kept (a damaged or missing one reads as empty). */
export function loadBook() {
  try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
}
export function saveBook(book) {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}
const withMed = (book, next) => ({ ...book, meds: book.meds.map((m) => (m.id === next.id ? next : m)) });
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// ---------- the reminders (window.dev.reminders: list, add, edit, remove) ----------
const remindersOf = () => {
  const r = window.dev?.reminders;
  return r && Array.isArray(r.list) ? r : null;
};
/** «💊 Losartán — 1 pastilla» (never more). */
export const reminderText = (med) => (med.dose ? `💊 ${med.name} — ${med.dose}` : `💊 ${med.name}`);
/** The repeat of one time of a medicine: every day, or on its days (0 = Sunday), by the wall clock. */
export function repOf(med, slot) {
  const { h, m } = parseSlot(slot);
  return med.days ? { k: 'days', days: [...med.days], h, m } : { k: 'day', h, m };
}
const findRem = (rem, id) => (id ? rem.list.find((r) => r.id === id) || null : null);

/**
 * Keeps one reminder per time of each medicine in step with the book: missing ones are made, a changed text or repeat is edited,
 * the ones of a deleted medicine (or a time taken away) are removed. Returns { added, updated, removed }, or null when the
 * reminders are not there yet (the next round tries again).
 */
export function syncReminders(now = Date.now()) {
  const rem = remindersOf();
  if (!rem) return null;
  const book = loadBook();
  const ids = new Set(book.meds.map((m) => m.id));
  let added = 0;
  let updated = 0;
  let removed = 0;
  for (const r of rem.list.slice()) {
    if (r.med && !ids.has(r.med)) { rem.remove(r.id); removed++; }
  }
  const meds = book.meds.map((med) => {
    const rems = { ...(med.rem || {}) };
    const wanted = new Set(med.times.map(slotOf));
    for (const slot of Object.keys(rems)) {
      if (wanted.has(slot)) continue;
      if (findRem(rem, rems[slot])) { rem.remove(rems[slot]); removed++; }
      delete rems[slot];
    }
    for (const slot of wanted) {
      const text = reminderText(med);
      const rep = repOf(med, slot);
      const cur = findRem(rem, rems[slot]);
      if (!cur) {
        const r = rem.add(nextRepeat(rep, now), text, { rep, insist: { ...INSIST }, med: med.id, slot });
        rems[slot] = r.id;
        added++;
      } else if (cur.text !== text || JSON.stringify(cur.rep || null) !== JSON.stringify(rep)) {
        rem.edit(cur.id, { text, rep, at: nextRepeat(rep, now) });
        updated++;
      }
    }
    return { ...med, rem: rems };
  });
  const changed = JSON.stringify(meds.map((m) => m.rem)) !== JSON.stringify(book.meds.map((m) => m.rem));
  if (changed) saveBook({ ...book, meds });
  return { added, updated, removed };
}

// ---------- the refill notice (once a day per medicine, when she is free) ----------
function freeNow(cfg) {
  const d = window.dev || {};
  const { capri, panel, chat } = d;
  const c = (typeof cfg === 'function' && cfg()) || {};
  return Boolean(capri && panel && chat) && !capri.hidden && !capri.stowed && !capri.dormant && !capri.busy && !chat.open && !chat.turn
    && !panel.current && !d.wardrobe?.isOpen && !c.gamer && !c.streaming && !window.capriSaving && !d.focus?.on?.()
    && !d.callmode?.active && !d.car?.on && !lockedLine();
}
const loadWarned = () => {
  try { const v = JSON.parse(localStorage.getItem(WARN_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
const saveWarned = (w) => {
  try { localStorage.setItem(WARN_KEY, JSON.stringify(w)); } catch { /* not kept */ }
};

let started = false;
let lastRaw = null;
let api = null;

/**
 * Her medicines: deps — lang() → her language, cfg() → the settings (gamer, streaming). Returns the runtime API used by the app,
 * the notifications (drain) and the page. The timers (refill check, reminder sync) start once.
 */
export function meds({ lang, cfg } = {}) {
  const L = () => { const x = String(lang?.() ?? '').slice(0, 2); return LANGS.includes(x) ? x : 'es'; };
  let pending = null; // { kind:'again', medId, slot, day } | { kind:'delete', medId, name } | { kind:'which', action }

  const refillOnce = (now = Date.now()) => {
    if (!freeNow(cfg)) return false;
    const d = window.dev;
    const l = L();
    const book = loadBook();
    const warned = loadWarned();
    const today = dayKey(now);
    for (const med of book.meds) {
      if (!needsRefill(med) || warned[med.id] === today) continue;
      warned[med.id] = today;
      saveWarned(warned);
      const n = daysLeft(med);
      const line = med.stock === 0 || n === 0 ? lineRefillZero(l, med.name) : lineRefill(l, med.name, n);
      const w = words(l);
      try {
        d.panel.say({
          kind: 'info',
          face: 'look',
          line,
          hold: 20000,
          actions: [{ id: 'open', label: w.open, primary: true }, { id: 'later', label: w.later }],
          onAction: (id) => { if (id === 'open') send('page:open', { page: 'meds' }); },
        });
      } catch { /* no panel here: the notice is simply not shown */ }
      return true; // one notice per check: she never piles them up
    }
    return false;
  };

  /** Takes a dose of a medicine now: the slot she means, or the double-dose question first. */
  function takeFor(med, l, now, { answer = null } = {}) {
    const t = takeTarget(med, now);
    if (!t) return { line: lineNoneDue(l), face: 'aside' };
    if (t.again) {
      pending = { kind: 'again', medId: med.id, slot: t.slot, day: t.day, until: now + PENDING_MS };
      return { line: lineAgain(l), face: 'look' };
    }
    return commitTake(med, t.slot, t.day, l, now, answer);
  }
  function commitTake(med, slot, day, l, now, answer = null) {
    const book = loadBook();
    const cur = book.meds.find((m) => m.id === med.id) || med;
    saveBook(withMed(book, logDose(cur, slot, 'taken', now, day)));
    const { h, m } = parseSlot(slot);
    return { line: answer ?? lineTook(l, med.name, h, m), face: 'laugh' };
  }
  /** Which medicine a sentence means when it names none: the only one, the only slot due now, or a question. */
  function chooseMed(p, book, l, now) {
    if (p.id) {
      const m = book.meds.find((x) => x.id === p.id);
      return m ? { med: m } : { line: lineNotFound(l, p.name), face: 'aside' };
    }
    if (p.name) return { line: lineNotFound(l, p.name), face: 'aside' };
    if (!book.meds.length) return { line: lineListEmpty(l), face: 'smug' };
    if (book.meds.length === 1) return { med: book.meds[0] };
    if (p.kind === 'took' || p.kind === 'skipped') {
      const due = dueSlots(book, now);
      if (due.length === 1) return { med: book.meds.find((m) => m.id === due[0].medId) };
    }
    return null;
  }
  function askWhich(p, book, l) {
    pending = { kind: 'which', action: p, until: Date.now() + PENDING_MS };
    return { line: lineWhich(l, book.meds.map((m) => m.name)), face: 'look' };
  }

  function act(p, book, l, now) {
    switch (p.kind) {
      case 'add': {
        if (book.meds.length >= MAX_MEDS) return { line: lineMax(l), face: 'aside' };
        if (book.meds.some((m) => sameName(m.name, p.name))) return { line: lineExists(l, p.name), face: 'aside' };
        const med = makeMed({ name: p.name, dose: p.dose, per: p.per, times: p.times, days: p.days, stock: p.stock }, now);
        if (!med) return { line: lineNoTime(l), face: 'look' };
        saveBook({ ...book, meds: [...book.meds, med] });
        syncReminders(now);
        return { line: lineAdded(l, med.name, med.times), face: 'laugh' };
      }
      case 'took':
      case 'skipped': {
        const c = chooseMed(p, book, l, now);
        if (!c) return askWhich(p, book, l);
        if (c.line) return c;
        if (p.kind === 'took') return takeFor(c.med, l, now);
        const t = takeTarget(c.med, now);
        if (!t) return { line: lineNoneDue(l), face: 'aside' };
        if (!t.again) saveBook(withMed(loadBook(), logDose(c.med, t.slot, 'skipped', now, t.day)));
        return { line: lineSkipped(l, c.med.name), face: 'smug' };
      }
      case 'list': {
        if (!book.meds.length) return { line: lineListEmpty(l), face: 'smug' };
        let done = 0;
        let total = 0;
        const rows = book.meds.map((med) => {
          const st = statusOf(med, now);
          total += st.length;
          done += st.filter((s) => s.status === 'done').length;
          return {
            name: med.name,
            slots: st.map((s) => {
              const { h, m } = parseSlot(s.slot);
              return `${clockText(l, h, m)} ${slotWord(l, s.status)}`;
            }),
          };
        });
        return { line: lineList(l, done, total, rows), face: 'smug' };
      }
      case 'stock': {
        const c = chooseMed(p, book, l, now);
        if (!c) return askWhich(p, book, l);
        if (c.line) return c;
        const cur = c.med.stock ?? 0;
        const stock = p.mode === 'buy' ? Math.min(9999, cur + p.n) : p.n;
        saveBook(withMed(loadBook(), { ...c.med, stock }));
        return { line: p.mode === 'buy' ? lineStockBuy(l, c.med.name, p.n, stock) : lineStockSet(l, c.med.name, stock), face: 'smug' };
      }
      case 'stockAsk': {
        const c = chooseMed(p, book, l, now);
        if (!c) return askWhich(p, book, l);
        if (c.line) return c;
        const med = c.med;
        if (med.stock === null || med.stock === undefined) return { line: lineStockUnknown(l, med.name), face: 'look' };
        const n = daysLeft(med);
        if (med.stock === 0 || n === 0) return { line: lineRefillZero(l, med.name), face: 'look' };
        return { line: lineStockAsk(l, med.name, med.stock, n, dayName(runOutKey(med, now), l)), face: 'smug' };
      }
      case 'delete': {
        const c = chooseMed(p, book, l, now);
        if (!c) return askWhich(p, book, l);
        if (c.line) return c;
        pending = { kind: 'delete', medId: c.med.id, name: c.med.name, until: now + PENDING_MS };
        return { line: lineDeleteAsk(l, c.med.name), face: 'look' };
      }
      case 'undo': {
        let med = null;
        if (p.id) med = book.meds.find((m) => m.id === p.id) || null;
        else {
          let newest = -1;
          for (const m of book.meds) {
            for (const list of Object.values(m.log || {})) for (const e of list) if (e.at > newest) { newest = e.at; med = m; }
          }
        }
        if (!med || !Object.values(med.log || {}).some((x) => x.length)) return { line: lineUndoNone(l), face: 'aside' };
        saveBook(withMed(book, undoLast(med)));
        return { line: lineUndo(l, med.name), face: 'smug' };
      }
      default:
        return null;
    }
  }

  function answerPending(text, l, now) {
    const p = pending;
    pending = null;
    if (!p || now > p.until) return undefined;
    if (p.kind === 'which') {
      const book = loadBook();
      const named = namedIn(text, book.meds);
      if (!named) return undefined; // not a name: the question is dropped and the sentence is read anew
      return act({ ...p.action, id: named.id, name: named.name }, book, l, now);
    }
    const yn = yesNo(text);
    if (yn === null) return undefined; // something else was said: the pending question is dropped
    if (p.kind === 'again') {
      if (yn === 'no') return { line: lineAgainNo(l), face: 'smug' };
      const med = loadBook().meds.find((m) => m.id === p.medId);
      if (!med) return undefined;
      return commitTake(med, p.slot, p.day, l, now, lineAgainYes(l));
    }
    if (p.kind === 'delete') {
      if (yn === 'no') return { line: lineKept(l), face: 'smug' };
      const book = loadBook();
      saveBook({ ...book, meds: book.meds.filter((m) => m.id !== p.medId) });
      syncReminders(now);
      return { line: lineDeleted(l, p.name), face: 'smug' };
    }
    return undefined;
  }

  api = {
    /** What she says to a medicine sentence: { line, face, private:true }, or null when it is anything else. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.split(/\s+/).length > 30) return null;
      const l = L();
      const now = Date.now();
      if (pending) {
        const answered = answerPending(text, l, now);
        if (answered) return { line: answered.line, face: FACE_OK.includes(answered.face) ? answered.face : 'smug', private: true };
      }
      const book = loadBook();
      const p = parse(text, book.meds, l);
      if (!p) return null;
      const r = act(p, book, l, now);
      if (!r) return null;
      return { line: r.line, face: FACE_OK.includes(r.face) ? r.face : 'smug', private: true };
    },

    /** «ya lo hice» on the reminder of a dose: it is logged as taken (the same double-dose guard). Her line, or null. */
    logFromReminder(medId, slot) {
      if (lockedLine()) return null;
      const l = L();
      const now = Date.now();
      const book = loadBook();
      const med = book.meds.find((m) => m.id === String(medId));
      const s = String(slot ?? '');
      if (!med) return null;
      const today = dayKey(now);
      const day = slotsOn(med, today).includes(s) ? today : shiftKey(today, -1);
      if (!slotsOn(med, day).includes(s)) return null;
      if ((med.log?.[day] || []).some((e) => e.slot === s && e.st === 'taken')) {
        pending = { kind: 'again', medId: med.id, slot: s, day, until: now + PENDING_MS };
        return lineAgain(l);
      }
      const { h, m } = parseSlot(s);
      saveBook(withMed(book, logDose(med, s, 'taken', now, day)));
      return lineTook(l, med.name, h, m);
    },

    /** The «ya lo hice» taps from the notifications ({ m: medId, s: slot, k: unique key }), each key counted once, then cleared. */
    drain(list, clear) {
      if (!Array.isArray(list) || !list.length) return 0;
      let seen = [];
      try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); if (!Array.isArray(seen)) seen = []; } catch { seen = []; }
      let n = 0;
      for (const e of list) {
        const key = String(e?.k || '');
        if (!key || seen.includes(key)) continue;
        seen.push(key);
        if (api.logFromReminder(String(e.m), String(e.s))) n++;
      }
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-60))); } catch { /* full: the list is still cleared */ }
      try { clear?.(); } catch { /* the next config tells her again; the keys keep it from counting twice */ }
      return n;
    },

    /** The medicine a text names (a reminder's text, say), or null. */
    match(text) {
      return namedIn(text, loadBook().meds);
    },

    list() {
      return summary(loadBook(), Date.now());
    },

    syncReminders(now) {
      return syncReminders(now);
    },

    refillCheck(now) {
      return refillOnce(now);
    },
  };

  if (!started) {
    started = true;
    const timer = (fn, ms) => {
      const t = setInterval(fn, ms);
      t?.unref?.(); // (Node tests: no timer keeps the process alive)
      return t;
    };
    timer(() => syncReminders(), 3000);
    timer(() => { try { refillOnce(); } catch { /* the next minute tries again */ } }, 60000);
    timer(() => {
      // the page changes the book in its own window: when the stored text changed, the reminders follow within 30 s
      const raw = localStorage.getItem(KEY);
      if (raw === lastRaw) return;
      if (syncReminders() !== null) lastRaw = raw;
    }, 30000);
    timer(() => syncReminders(), 5 * 60000);
  }
  return api;
}

