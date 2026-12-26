// Diario por voz (1.18, «querido diario, hoy…»): her diary, kept on this phone (localStorage `capri.journal`). What you say is
// understood here (journal-words.js), never sent to an AI, and every line she answers comes back private: kept in this device's
// chat history only, never in her AI's context, the account copy, her memory, «Tu semana» or the logs. The rules are in
// journal-core.js; the page to read, write and search is journal.html. A line that sounds like a clear crisis is still saved
// exactly as written, never flagged or counted, and she answers with a warm line and the help directory (wellbeing-core.js).
// It is a diary, not a therapist: it never gives advice or a diagnosis.
//
// Use from the asks chain (asks.js): call pendingAsk(said) FIRST (it returns null when nothing is waiting), then ask(said).
// Long entries come from typing on the page, not from the mic loop.
import { readBook, emptyBook, addEntry, entryOn, shiftDay, dayKey, nearLimit } from './journal-core.js';
import { parse, isCancel, isDone, lineListen, lineSaved, lineOpen, lineFull, lineTrimmed, lineRead, lineReadNone, lineCancelled, lineDone, lineEmpty } from './journal-words.js';
import { isCrisis, careLine, careUrl } from './wellbeing-core.js';

export const KEY = 'capri.journal';
export const LISTEN_MS = 90000; // «querido diario» with nothing after it: she listens this long
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

/** The book as kept (a damaged or missing one reads as empty). */
export function loadBook(store = defaultStore()) {
  try { return readBook(store.get()); } catch { return emptyBook(); }
}
export function saveBook(book, store = defaultStore()) {
  try { store.set(JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}
function defaultStore() {
  return {
    get: () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)),
    set: (s) => localStorage.setItem(KEY, s),
  };
}

/**
 * deps: lang() → her language; store (optional, for tests) { get(), set(text) }; clock() → ms; openPage() → opens the
 * diary page (page id "journal"). Returns { ask(said), pendingAsk(said), waiting(), nearLimit(), careUrl() }.
 */
export function journal({ lang, store = defaultStore(), clock = () => Date.now(), openPage } = {}) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  let listening = null; // { until, saved } while «querido diario» waits for what she should write

  const book = () => loadBook(store);
  // writes one voice line into today's entry; returns her answer (line, face, care) or the limit lines
  function write(text, l, now) {
    const care = isCrisis(text);
    const cur = book();
    const r = addEntry(cur, { day: dayKey(now), text, at: now });
    if (r.book !== cur) saveBook(r.book, store);
    if (care) return { line: careLine(l), face: 'aside', care: true };
    if (r.full) return { line: lineFull(l), face: 'look' };
    if (r.dropped) return { line: lineTrimmed(l, r.dropped), face: 'look' };
    return { line: lineSaved(l), face: 'smug' };
  }

  return {
    /** What she does for a diary sentence: { line, face, private:true, care? }, or null when it is none of hers. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text) return null;
      const p = parse(text);
      if (!p) return null;
      const l = L();
      const now = clock();
      const did = (x) => ({ ...x, private: true });
      switch (p.kind) {
        case 'write':
          return did(write(p.text, l, now));
        case 'bare':
          listening = { until: now + LISTEN_MS, saved: 0 };
          return did({ line: lineListen(l), face: 'look' });
        case 'open':
          try { openPage?.(); } catch { /* no page bridge here: the line is still said */ }
          return did({ line: lineOpen(l), face: 'smug' });
        case 'read': {
          const day = p.day === 'yesterday' ? shiftDay(dayKey(now), -1) : dayKey(now);
          const e = entryOn(book(), day);
          if (!e) return did({ line: lineReadNone(l), face: 'aside' });
          return did({ line: lineRead(l, p.day, e.text), face: 'smug' });
        }
        default:
          return null;
      }
    },

    /**
     * Called first in the asks chain: while «querido diario» waits (90 s, refreshed by each line), what you say is written
     * into today's entry; «cancela» drops the wait, «listo» / «ya» ends it. Null when nothing is waiting.
     */
    pendingAsk(said) {
      if (!listening) return null;
      const now = clock();
      if (now > listening.until) { listening = null; return null; }
      const text = String(said || '').trim();
      if (!text) return null;
      const l = L();
      if (isCancel(text)) {
        listening = null;
        return { line: lineCancelled(l), face: 'smug', private: true };
      }
      if (isDone(text)) {
        const saved = listening.saved;
        listening = null;
        return { line: saved ? lineDone(l) : lineEmpty(l), face: 'smug', private: true };
      }
      const answer = write(text, l, now);
      if (answer.care) {
        listening = null;
        return { ...answer, private: true };
      }
      listening = { until: now + LISTEN_MS, saved: listening.saved + 1 };
      return { ...answer, private: true };
    },

    /** True while «querido diario» is waiting for the next thing. */
    waiting() {
      return Boolean(listening) && clock() <= listening.until;
    },

    /** True when the book is close to its limit (the page warns before the oldest day goes). */
    nearLimit() {
      return nearLimit(book());
    },

    careUrl,
  };
}
