// Momentos y recuerdos (1.18, Emma: «celebrar momentos especiales con Capri»): your special dates, the days you have been
// together and an album of memories. Kept on this phone (localStorage capri.moments), never the account, never the AI, and
// every line it answers comes back private (kept in this device's chat history only). The rules are in moments-core.js, the
// words in moments-words.js, the page to see it all in moments.html. Her celebrations are bubbles, confetti and a pose: no fixed
// phrase is spoken (no recording exists for them yet, see tools/voz/pendientes-momentos.md).
//   moments({ lang, cfg, hostFirst? }) → { ask, check, getBook, addDate, removeDate, addMemory, removeAlbum, recordBirthday, nextUp, daysTogether, celebrateNow }
// Her celebration check is like birthday.js: 12 s after she starts, then every 10 minutes, and only when she is quiet. At most ONE
// celebration per check, never on the birthday's own day, and a heads-up for tomorrow once, in the evening, as a bubble.

import { makeBook, normalize, withFirst, addDate, removeDate, addMemory, removeAlbum, addAuto, markDone, dueToday, dueTomorrow, nextUp, daysTogether, civil } from './moments-core.js';
import { parse, lineDateSaved, lineDateError, lineDateRemoved, lineNotFound, lineMemorySaved, lineMemoryNone, lineMemoryFull, lineAnniv, lineAlbumOpen, lineCelebrate, lineSoon, albumTitle } from './moments-words.js';
import { send } from './native.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock: nothing from your dates or album while it is locked

export const KEY = 'capri.moments';
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const CHECK_EVERY = 10 * 60000;
const SOON_FROM_HOUR = 18;

/** The book as kept (a damaged or missing one reads as empty). Her first day is set here the first time. */
export function loadBook() {
  let book;
  try { book = normalize(localStorage.getItem(KEY)); } catch { book = makeBook(); }
  const next = withFirst(book, Date.now());
  if (next.first !== book.first) saveBook(next);
  return next;
}
export function saveBook(book) {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}

/** Quiet: she does not celebrate on her own while you are away, in a call, focus or zen, locked, or in a chat. */
function quiet(cfg) {
  const dev = window.dev || {};
  const { capri, chat, panel } = dev;
  const c = cfg?.() || {};
  return Boolean(
    document.hidden || !capri || capri.hidden || capri.stowed || capri.dormant || c.visible === false
    || chat?.open || chat?.turn || panel?.current || c.gamer || c.streaming || c.perfMode === 'lite'
    || dev.quietNow?.() || dev.callmode?.active || lockedLine(),
  );
}

function confetti() {
  const colors = ['#ff2052', '#00f0ff', '#ffcf40', '#36ff7a', '#8a3cff', '#ffffff'];
  for (let i = 0; i < 60; i++) {
    const el = document.createElement('span');
    el.className = 'capri-confetti';
    el.style.left = `${Math.random() * innerWidth}px`;
    el.style.background = colors[i % colors.length];
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    el.style.setProperty('--spin', `${Math.round((Math.random() - 0.5) * 1080)}deg`);
    el.style.animationDelay = `${Math.random() * 900}ms`;
    el.style.animationDuration = `${2600 + Math.random() * 1800}ms`;
    document.body.append(el);
    setTimeout(() => el.remove(), 5800);
  }
}

/**
 * deps: lang() → her language; cfg() → the config (visible, gamer, streaming, perfMode, birthday); hostFirst (ms, optional).
 * Returns what she does for a sentence about dates and the album (ask), and the calls the page and birthday.js make.
 */
export function moments({ lang, cfg, hostFirst = 0 } = {}) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  const panel = () => window.dev?.panel;

  /** A celebration (bubble, confetti, the party pose) and its album entry, once. false when it was already done. */
  async function celebrateNow(item) {
    const now = Date.now();
    const l = L();
    const book = loadBook();
    if (!item?.key || book.done[item.key] !== undefined) return false;
    saveBook(addAuto(book, { kind: item.kind, title: albumTitle(l, item.kind, { name: item.name, n: item.n }), key: item.key, now }));
    panel()?.say?.({ kind: 'done', face: 'laugh', line: lineCelebrate(l, item), hold: 9000 });
    confetti();
    const dev = window.dev || {};
    const capri = dev.capri;
    try { dev.fx?.cutin?.(...capri.cutinAt(-(capri.towardCenter?.() || 1)), { kind: 'laugh', life: 900 }); } catch { /* no cut-in here */ }
    const poses = dev.poses;
    const cue = poses?.has?.('party') ? 'party' : 'dance';
    if (!(poses && await poses.cue(cue, { hold: 8000 }))) capri?.perform?.('victory', capri.towardCenter?.() || 1);
    return true;
  }

  /** Called once per check: at most one celebration; in the evening, one heads-up for tomorrow (a bubble only). */
  function check() {
    if (quiet(cfg)) return;
    const now = Date.now();
    const c = cfg?.() || {};
    const today = civil(now);
    if (c.birthday && c.birthday.m === today.m && c.birthday.d === today.d) return; // her birthday is birthday.js's day
    const book = loadBook();
    const due = dueToday(book, now);
    if (due.length) { celebrateNow(due[0]); return; }
    if (new Date(now).getHours() >= SOON_FROM_HOUR) {
      const soon = dueTomorrow(book, now);
      if (!soon.length) return;
      saveBook(markDone(book, soon[0], now));
      panel()?.say?.({ kind: 'info', face: 'smug', line: lineSoon(L(), soon[0]), hold: 9000 });
    }
  }

  const did = (line, face = 'smug') => ({ line, face, private: true });

  const api = {
    /** What she says to a sentence about dates and the album: { line, face, private:true }, or null when it is anything else. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.split(/\s+/).length > 30) return null;
      const l = L();
      const now = Date.now();
      const book = loadBook();
      const p = parse(text, book, l);
      if (!p) return null;
      switch (p.kind) {
        case 'date.add': {
          const r = addDate(book, { name: p.name, m: p.m, d: p.d, y: p.y }, now);
          if (r.error) return did(lineDateError(l, r.error, p.name), 'aside');
          saveBook(r.book);
          return did(lineDateSaved(l, r.item), 'laugh');
        }
        case 'memory.add': {
          if (!p.title) return did(lineMemoryNone(l), 'aside');
          const r = addMemory(book, { title: p.title }, now);
          if (r.error) return did(lineMemoryFull(l), 'aside');
          saveBook(r.book);
          return did(lineMemorySaved(l, r.item.title), 'laugh');
        }
        case 'anniv.ask': {
          const f = civil(book.first || now);
          return did(lineAnniv(l, { days: daysTogether(book, now), m: f.m, d: f.d }), 'smug');
        }
        case 'album.open': {
          try { send('page:open', { page: 'moments' }); } catch { /* no page bridge here: the line is still said */ }
          return did(lineAlbumOpen(l), 'smug');
        }
        case 'date.remove': {
          if (!p.id) return did(lineNotFound(l), 'aside');
          saveBook(removeDate(book, p.id));
          return did(lineDateRemoved(l, p.name), 'smug');
        }
        default:
          return null;
      }
    },

    /** The check (also run by the timers below). */
    check,

    getBook: () => loadBook(),

    /** For the page: { ok, error, item }; the book is saved when it is ok. */
    addDate(input) {
      const r = addDate(loadBook(), input, Date.now());
      if (!r.error) saveBook(r.book);
      return { ok: !r.error, error: r.error, item: r.item };
    },
    removeDate(id) {
      saveBook(removeDate(loadBook(), id));
    },
    /** For the page: { ok, error, item }. */
    addMemory(input) {
      const r = addMemory(loadBook(), input, Date.now());
      if (!r.error) saveBook(r.book);
      return { ok: !r.error, error: r.error, item: r.item };
    },
    removeAlbum(id) {
      saveBook(removeAlbum(loadBook(), id));
    },

    /** birthday.js celebrated her birthday this year: one album entry, once (kept as done 'birthday-<year>'). */
    recordBirthday(year) {
      const y = Number(year);
      if (!Number.isInteger(y)) return false;
      const before = loadBook();
      const after = addAuto(before, { kind: 'birthday', title: albumTitle(L(), 'birthday'), key: `birthday-${y}`, now: Date.now() });
      if (after === before) return false;
      saveBook(after);
      return true;
    },

    /** The next 60 days: { kind, key, name?, n?, inDays, m, d }, soonest first. */
    nextUp: (limit = 5) => nextUp(loadBook(), Date.now(), limit),
    daysTogether: () => daysTogether(loadBook(), Date.now()),
    /** Celebrates one item now (the same as the check does). true when it was celebrated. */
    celebrateNow,
  };

  loadBook(); // her first day is kept from her first start (when there is none yet)
  // her check: 12 s after she starts, then every 10 minutes (the timers do not keep a test process alive)
  const t1 = setTimeout(check, 12000);
  const t2 = setInterval(check, CHECK_EVERY);
  t1?.unref?.();
  t2?.unref?.();
  return api;
}
