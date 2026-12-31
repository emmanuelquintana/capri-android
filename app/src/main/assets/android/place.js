// «¿Dónde dejé…?» (1.17.0): where Emma put things, as she told Capri. Kept on this device only, in localStorage «capri.places»:
// no account backup, no cloud copy, no server, and never sent to her AI (the same as expenses.js). What you say is understood
// on the device (place-core.js). Answers only when the sentence is clearly about a place: a plain «¿dónde está…?» that
// matches nothing falls through to her chat.

import { yesNo } from './phone-act-core.js';
import { parse, readBook, emptyBook, putItem, removeItem, bestMatch, sensitive, secretTalk, words_, fill, ageText, isWord, subject, itemText, countWord, normalize } from './place-core.js';

const KEY = 'capri.places';
let pendingForgetAll = 0; // until when a "¿borro todo?" waits for its "sí"

/** The book as kept (the same one the voice uses; the places page reads and writes it too). */
export const loadPlaces = () => { try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); } };
/** Writes the whole book; storage full or blocked: it is simply not kept. */
export const savePlaces = (book) => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ } };
const load = loadPlaces;
const save = savePlaces;

/** What she does for a sentence about where things are, or null (then it is anything else): { line, face, private: true }. Called from extraAsk (asks.js). */
export function placeAsk(text, lang) {
  const did = placeTurn(text, lang);
  return did && { ...did, private: true }; // private: shown here and kept in this device's chat history only, never in her AI's context nor the account copy
}

function placeTurn(text, lang) {
  const said = String(text || '').trim();
  if (!said) return null;
  const s = words_(lang);
  if (pendingForgetAll) {
    const waiting = pendingForgetAll;
    pendingForgetAll = 0;
    if (Date.now() < waiting) {
      const a = yesNo(said);
      if (a === 'yes') { save(emptyBook()); return { line: s.forgetAllDone, face: 'smug' }; }
      if (a === 'no') return { line: s.forgetAllNo, face: 'aside' };
    }
  }
  const want = parse(said);
  if (!want) return secretTalk(said) ? { line: s.refusedSecret, face: 'aside' } : null;
  const now = Date.now();
  switch (want.kind) {
    case 'put': {
      if (sensitive(said)) return { line: s.refusedSecret, face: 'aside' };
      const r = putItem(load(), want, now);
      save(r.book);
      let line = fill(s.saved, { W: subject(lang, want.what), is: isWord(lang, want.what), where: want.where, what: want.what });
      if (r.old && normalize(r.old.where) !== normalize(want.where)) line += ' ' + fill(s.moved, { old: r.old.where });
      if (r.dropped) line += ' ' + s.full;
      return { line, face: 'smug' };
    }
    case 'find': {
      const { hit, others } = bestMatch(load(), want.what);
      if (!hit) return want.explicit ? { line: fill(s.notFound, { what: want.what }), face: 'look' } : null; // «dónde está…» alone is anyone's question
      if (others.length) return { line: ambiguous(lang, [hit, ...others]), face: 'look' };
      return { line: fill(s.found, { W: subject(lang, hit.what), is: isWord(lang, hit.what), where: hit.where, when: ageText(lang, hit.t, now), what: hit.what }), face: 'smug' };
    }
    case 'list': {
      const items = [...load().items].sort((a, b) => b.t - a.t);
      if (!items.length) return { line: s.listEmpty, face: 'look' };
      const shown = items.slice(0, 8).map((i) => itemText(lang, i)).join('; ');
      const more = items.length > 8 ? `; ${fill(s.more, { n: items.length - 8 })}` : '';
      return { line: fill(s.list, { list: shown + more }), face: 'smug' };
    }
    case 'forget': {
      const book = load();
      const { hit, others } = bestMatch(book, want.what);
      if (!hit) return want.explicit ? { line: s.nothingToForget, face: 'aside' } : null;
      if (others.length) return want.explicit ? { line: ambiguous(lang, [hit, ...others]), face: 'look' } : null;
      save(removeItem(book, hit));
      return { line: fill(s.forgot, { what: hit.what }), face: 'smug' };
    }
    case 'forgetAll': {
      if (!load().items.length) return { line: s.nothingToForget, face: 'aside' };
      pendingForgetAll = now + 60_000;
      return { line: s.forgetAllAsk, face: 'look' };
    }
    default:
      return null;
  }
}

// «tengo dos: el pasaporte en el cajón; el pasaporte en la bolsa» (the most recent first)
function ambiguous(lang, items) {
  const s = words_(lang);
  return fill(s.ambiguous, { n: countWord(lang, items.length), list: items.map((i) => itemText(lang, i)).join('; ') });
}
