// Respirar juntas (1.18.0): «respiremos», «tengo ansiedad», «técnica 4-7-8» open the breathing page with her, on this phone only.
// What you say is understood in breathe-words.js, never sent to an AI, and her lines come back private (this device's chat
// history only, never her AI's context, the account copy, «Tu semana» or the logs). The exercises are in breathe-core.js and
// the page is breathe.html. Nothing here is medical advice: a calm tool, not a treatment.
// Two kinds of sentence: an invitation opens the page with one line; a feeling («estoy nerviosa») only OFFERS the page and
// waits for a yes or a no, so she never starts a session by herself. Mood (mood.js) calls `open()` through window.dev.breathe.
//   breathe({ lang, openPage, storage, session }):  { ask(said), open(kind?) }
//   The optional `storage` / `session` take a localStorage / sessionStorage-like object (Node tests pass their own).
import { KEY, readBook, emptyBook, isKind } from './breathe-core.js';
import { parse, yesNo, lineOpen, lineOffer, lineYes, lineNo } from './breathe-words.js';

export const PICK_KEY = 'capri.breathe.pick'; // the exercise the page opens with (read once, then removed by the page)
const PENDING_MS = 45000;
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

/** The tally as kept (a damaged or missing one reads as empty). */
export function loadBook(storage = globalThis.localStorage) {
  try { return readBook(storage?.getItem(KEY)); } catch { return emptyBook(); }
}
export function saveBook(book, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(readBook(book))); } catch { /* full or private: it is simply not kept */ }
}

/**
 * openPage(): asks the app to show the breathing page (host.js sends page:open { page:'breathe' }).
 * lang(): her language. Returns the object that asks.js and window.dev.breathe use.
 */
export function breathe({ lang, openPage, storage = globalThis.localStorage, session = globalThis.sessionStorage } = {}) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  let pending = null; // { pick, until } after her offer, waiting for a yes or a no

  // the page opens; the exercise named in the sentence is kept for the page to preselect (sessionStorage, read once)
  function show(kind) {
    if (isKind(kind)) {
      try { session?.setItem(PICK_KEY, kind); } catch { /* no session storage: the page starts on its default */ }
    }
    try { openPage?.(); } catch { /* the page is optional here */ }
    return true;
  }

  return {
    /** What she says to a breathing sentence: { line, face, private:true }, or null when it is anything else. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.length > 200) return null;
      const l = L();
      if (pending) {
        const p = pending;
        pending = null;
        if (Date.now() <= p.until) {
          const yn = yesNo(text);
          if (yn === 'yes') {
            show(p.pick);
            return { line: lineYes(l), face: 'smug', private: true };
          }
          if (yn === 'no') return { line: lineNo(l), face: 'aside', private: true };
        }
        // anything else: the question is dropped and the sentence is read anew
      }
      const p = parse(text);
      if (!p) return null;
      if (p.kind === 'open') {
        show(p.pick);
        return { line: lineOpen(l, p.pick), face: 'smug', private: true };
      }
      pending = { pick: p.pick, until: Date.now() + PENDING_MS };
      return { line: lineOffer(l), face: 'look', private: true };
    },

    /**
     * Opens the page from another feature (mood.js: «¿Quieres respirar un poco juntas?» → yes). `kind` preselects an exercise.
     * It says nothing: the caller owns the line.
     */
    open(kind = null) {
      return show(kind);
    },
  };
}
