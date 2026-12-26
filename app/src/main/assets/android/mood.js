// "Tu ánimo" (1.18.0, Emma: «cómo estoy hoy»): one mood tap a day, kept on this phone (localStorage capri.mood). What you say is
// understood here (mood-words.js), never sent to an AI, and every line it answers comes back private: kept in this device's chat
// history only, never in her AI's context, her memory, «Tu semana» or the account copy. The rules are in mood-core.js; the page to
// see and change the days is mood.html. A low score may offer a breath together (breathe.js, opened only if you say yes).
// A crisis sentence (wellbeing-core.js) gets her care line and is never logged, counted or sent anywhere.
// Not a medical device: it only keeps what you chose to write down, and it never gives health advice.
import { readBook, emptyBook, logMood, monthStats } from './mood-core.js';
import { parse, lineLogged, lineOffer, lineYes, lineNo, lineOpen, lineNone, lineAverage, lineRange } from './mood-words.js';
import { isCrisis, careLine, careUrl } from './wellbeing-core.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock: while it is locked her answer is one line
import { yesNo } from './phone-act-core.js';

export const KEY = 'capri.mood';
const PENDING_MS = 60000; // how long the breathing offer waits for a yes or no
const MAX_SAID = 300;     // a sentence longer than this is not a mood line
const LANG_OK = new Set(['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);

/** The store the book lives in: localStorage on the phone and in the page; a test passes its own. */
export function localStore() {
  return {
    getItem: (k) => { try { return globalThis.localStorage.getItem(k); } catch { return null; } },
    setItem: (k, v) => { try { globalThis.localStorage.setItem(k, v); } catch { /* full or private: it is simply not kept */ } },
  };
}
/** The book as kept (a damaged or missing one reads as empty). */
export function loadBook(store = localStore()) {
  try { return readBook(store.getItem(KEY)); } catch { return emptyBook(); }
}
export function saveBook(book, store = localStore()) {
  try { store.setItem(KEY, JSON.stringify(book)); } catch { /* not kept */ }
}

/**
 * deps: lang() → her language; store (optional, for tests); clock() → now in ms; breathe() → the breathing feature (window.dev.breathe).
 * Returns ask(said): { line, face, private:true, page? } or null when the sentence is not about her mood.
 * `page` names the page to open with the line ("mood"); the lead wires it (see the wiring note).
 */
export function mood({ lang, store, clock = () => Date.now(), breathe = () => globalThis.window?.dev?.breathe } = {}) {
  const L = () => { const x = lang?.(); return LANG_OK.has(x) ? x : 'en'; };
  const st = store || localStore();
  let pending = null; // { kind: 'offer', until }

  const did = (line, face = 'smug', extra = {}) => ({ line, face, private: true, ...extra });

  return {
    /** What she says to a mood sentence: { line, face, private:true, page? }, or null when it is anything else. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.length > MAX_SAID) return null;
      const l = L();
      const now = clock();
      // a clear thought of not wanting to live: her care line, and nothing is logged or counted
      if (isCrisis(text)) {
        pending = null;
        return { line: careLine(l), face: 'aside', private: true, care: careUrl() };
      }
      // the breathing offer after a low score: yes opens it, no drops it, anything else drops the offer and is read anew
      if (pending) {
        const p = pending;
        pending = null;
        const yn = now <= p.until ? yesNo(text) : null;
        if (yn === 'yes') {
          try { breathe()?.open?.(); } catch { /* no breathing page here */ }
          return did(lineYes(l), 'smug');
        }
        if (yn === 'no') return did(lineNo(l), 'smug');
      }
      const p = parse(text);
      if (!p) return null;
      const locked = lockedLine();
      if (locked) return did(locked, 'aside');
      if (p.kind === 'log') {
        const score = p.score;
        saveBook(logMood(loadBook(st), { score }, now), st);
        const face = score <= 2 ? 'aside' : score === 3 ? 'smug' : 'laugh';
        if (score <= 2) {
          pending = { kind: 'offer', until: now + PENDING_MS };
          return did(`${lineLogged(l, score)} ${lineOffer(l)}`, face);
        }
        return did(lineLogged(l, score), face);
      }
      if (p.kind === 'range') return did(lineRange(l), 'look');
      if (p.kind === 'open') return did(lineOpen(l), 'look', { page: 'mood' });
      if (p.kind === 'ask') {
        const d = new Date(now);
        const s = monthStats(loadBook(st), d.getFullYear(), d.getMonth(), now);
        const line = s.days ? lineAverage(l, s.days, s.average) : lineNone(l);
        return did(line, 'smug', { page: 'mood' });
      }
      return null;
    },
  };
}
