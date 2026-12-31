// Pausas activas (1.18, idea 16): she reminds you, now and then, to stretch, drink a glass of water, rest your eyes, sit up
// straight or walk two minutes. Off by default. The book is kept on this device (localStorage capri.breaks, never the account,
// never the AI). Her words are understood in breaks-words.js and the rules are in breaks-core.js; this file keeps the book,
// shows the notice when she is free, and answers «listo», «luego», «hoy no» while a notice is showing.
// Nothing here is medical advice: it only reminds and counts.
//   breaks({ lang, cfg?, clock?, free?, dev? }) → { ask(said), start(), stop(), prompt(now), tick(now), stats(now) }
//     lang():     her language; cfg(): the config (gamer, streaming), as arrive.js uses it; clock(): ms now (tests)
//     free():     optional override of "she is free" (tests); by default the same checks as arrive.js
//     dev():      window.dev by default (capri, panel, chat, wardrobe, focus, callmode, car)

import { readBook, emptyBook, nextDue, nextWindowOpen, pickKind, lineFor, record, today, week, skipToday, isOffToday, windowOf, inWindow, anyKind, clampEvery, LANGS } from './breaks-core.js';
import { parse, answerPending, lineOn, lineExplain, lineOff, lineInterval, lineSkipToday, lineCount, linePraise, lineLater, lineNoKinds, lineNotOn, lineNow, lineBadWindow, LABEL } from './breaks-words.js';
import { lockedLine } from './lock.js';

export const KEY = 'capri.breaks';
export const SAID_KEY = 'capri.breaks.said'; // 1 once she has said what the breaks are (the first time they are switched on)
const TICK_MS = 30000;
const PENDING_MS = 90000; // a «listo» or «luego» counts this long after the notice
const HOLD_MS = 20000; // the notice stays this long on screen
const PATIENCE_MS = 10 * 60 * 1000; // she keeps trying this long when she is not free, then lets it go
const LATER_MS = 10 * 60 * 1000;
const MAX_LATER = 2; // «En 10 min» at most twice per break
const HISTORY = 12;

export function loadBook() {
  try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
}
export function saveBook(book) {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}

/** Is she free to speak now (the same conditions as arrive.js): nothing hidden, busy, in a call, gaming, locked... */
export function freeNow(d, cfg = {}) {
  const { capri, panel, chat } = d || {};
  const w = globalThis.window;
  return Boolean(capri && panel && chat) && !capri.hidden && !capri.stowed && !capri.dormant && !capri.busy && !chat.open && !chat.turn
    && !panel.current && !d.wardrobe?.isOpen && !cfg.gamer && !cfg.streaming && !w?.capriSaving && !d.focus?.on?.()
    && !d.callmode?.active && !d.car?.on && !lockedLine();
}

export function breaks({ lang, cfg = () => ({}), clock = () => Date.now(), free, dev = () => globalThis.window?.dev } = {}) {
  const L = () => { const x = lang?.(); return LANGS.includes(x) ? x : 'es'; };
  const isFree = () => (free ? free() : freeNow(dev(), cfg() || {}));
  let timer = null;
  let history = []; // [{ kind, at }] the breaks shown, the last one last (for the rotation and the water gap)
  let shown = 0; // counts the notices, so the three lines of a kind come in turn
  let chainLater = 0; // «En 10 min» taken in a row for the break on screen
  let current = null; // { kind, until } the break on screen; her «listo» counts until `until` (90 s)
  let onScreenUntil = 0; // the notice is on screen until then (one at a time)
  let retryStart = 0; // when she first was not free for this break

  /** Counts one answer to the break on screen and moves the book on. Returns her line and face, or null. */
  function resolve(outcome, kind, now) {
    current = null;
    const lg = L();
    let b = loadBook();
    if (outcome === 'done') {
      chainLater = 0;
      b = record(b, kind, 'done', now);
      b = { ...b, next: nextDue(b, now) };
      saveBook(b);
      return { line: linePraise(lg, shown), face: 'laugh' };
    }
    if (outcome === 'later') {
      chainLater++;
      b = record(b, kind, 'later', now);
      b = { ...b, next: now + LATER_MS };
      saveBook(b);
      return { line: lineLater(lg), face: 'smug' };
    }
    chainLater = 0;
    b = record(b, kind, 'skipped', now);
    b = { ...skipToday(b, now), next: nextDue(b, now) };
    saveBook(b);
    return { line: lineSkipToday(lg), face: 'smug' };
  }

  /** A tap on the notice's button: the answer is shown as a short notice of its own. */
  function onTap(id, kind) {
    const r = resolve(id, kind, clock());
    try { dev()?.panel?.say({ kind: 'info', face: r.face, line: r.line, hold: 5000 }); } catch { /* no panel: nothing to say */ }
  }

  /** Shows one break now (rotation, never the same twice in a row). { kind, line } or null when none may be shown yet. */
  function prompt(now = clock()) {
    const b = loadBook();
    const kind = pickKind(b, history, now);
    if (!kind) return null;
    const lg = L();
    const line = lineFor(kind, lg, shown % 3);
    shown++;
    const btn = LABEL[lg] || LABEL.es;
    const actions = [{ id: 'done', label: btn.done, primary: true }];
    if (chainLater < MAX_LATER) actions.push({ id: 'later', label: btn.later });
    actions.push({ id: 'skip', label: btn.skip });
    const d = dev();
    try {
      d?.capri?.perform?.('hop');
      d?.panel?.say({ kind: 'info', face: 'smug', line, hold: HOLD_MS, actions, onAction: (id) => onTap(id, kind) });
    } catch { /* no panel here: the break is still counted when she answers by voice */ }
    history = [...history, { kind, at: now }].slice(-HISTORY);
    current = { kind, until: now + PENDING_MS };
    onScreenUntil = now + HOLD_MS;
    saveBook({ ...b, next: nextDue(b, now) });
    return { kind, line };
  }

  /** The timer's step: shows a break when it is due, inside the window, not off for today, and she is free. */
  function tick(now = clock()) {
    const b = loadBook();
    if (!b.on || !windowOf(b) || !anyKind(b)) return 'off';
    if (isOffToday(b, now)) return 'off-today';
    if (!b.next) {
      saveBook({ ...b, next: nextDue(b, now) });
      return 'scheduled';
    }
    if (now < b.next) return 'waiting';
    if (!inWindow(b, now)) {
      saveBook({ ...b, next: nextWindowOpen(b, now) });
      retryStart = 0;
      return 'outside';
    }
    if (now < onScreenUntil) return 'busy'; // one notice at a time
    if (!isFree()) {
      if (!retryStart) retryStart = now;
      if (now - retryStart < PATIENCE_MS) return 'not-free';
      // ten minutes not free: this break goes, no pile of notices; the next one is scheduled normally
      retryStart = 0;
      chainLater = 0;
      saveBook({ ...b, next: nextDue(b, now) });
      return 'let-go';
    }
    retryStart = 0;
    const p = prompt(now);
    if (!p) {
      saveBook({ ...b, next: nextDue(b, now) });
      return 'nothing';
    }
    return 'shown';
  }

  function markSaid() {
    try { localStorage.setItem(SAID_KEY, '1'); } catch { /* ignore */ }
  }
  function said() {
    try { return localStorage.getItem(SAID_KEY) === '1'; } catch { return false; }
  }

  return {
    /** What she says to a breaks sentence: { line, face, private:true }, or null when it is anything else. */
    ask(text0) {
      const text = String(text0 || '').trim();
      if (!text || text.split(/\s+/).length > 30) return null;
      if (lockedLine()) return null;
      const now = clock();
      const lg = L();
      // «listo», «ya estiré», «luego», «hoy no»: only while a break is showing
      if (current && now <= current.until) {
        const a = answerPending(text);
        if (a) return { ...resolve(a, current.kind, now), private: true };
      }
      const p = parse(text, lg);
      if (!p) return null;
      const b = loadBook();
      const reply = (line, face = 'smug') => ({ line, face, private: true });
      switch (p.kind) {
        case 'on': {
          if (!anyKind(b)) return reply(lineNoKinds(lg), 'aside');
          const nb = { ...b, on: true, everyMin: clampEvery(p.everyMin ?? b.everyMin) };
          if (!windowOf(nb)) return reply(lineBadWindow(lg), 'aside');
          nb.next = nextDue(nb, now);
          saveBook(nb);
          const first = !said();
          markSaid();
          const args = { n: nb.everyMin, from: nb.from, to: nb.to };
          return reply(first ? lineExplain(lg, args) : lineOn(lg, args), 'smug');
        }
        case 'interval': {
          if (!anyKind(b)) return reply(lineNoKinds(lg), 'aside');
          const nb = { ...b, on: true, everyMin: clampEvery(p.everyMin) };
          if (!windowOf(nb)) return reply(lineBadWindow(lg), 'aside');
          nb.next = nextDue(nb, now);
          saveBook(nb);
          markSaid();
          return reply(lineInterval(lg, nb.everyMin), 'smug');
        }
        case 'off': {
          saveBook({ ...b, on: false, next: 0 });
          return reply(lineOff(lg), 'smug');
        }
        case 'skipToday': {
          saveBook(skipToday(b, now));
          return reply(lineSkipToday(lg), 'smug');
        }
        case 'count':
          return reply(lineCount(lg, today(b, now)), 'smug');
        case 'now': {
          if (!b.on) return reply(lineNotOn(lg), 'aside');
          if (!anyKind(b)) return reply(lineNoKinds(lg), 'aside');
          if (!prompt(now)) return reply(lineNoKinds(lg), 'aside');
          return reply(lineNow(lg), 'smug');
        }
        default:
          return null;
      }
    },

    /** Shows one break now, whatever the time (the page's «Probar ahora» uses its own preview; this is for tests and «ahora»). */
    prompt(now = clock()) {
      return prompt(now);
    },

    /** Starts the 30-second ticker (idempotent). */
    start() {
      if (timer) return;
      timer = setInterval(() => tick(clock()), TICK_MS);
      tick(clock());
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
    tick,

    /** The numbers for the page and the briefing: today, the last seven days, the settings. */
    stats(now = clock()) {
      const b = loadBook();
      return {
        on: b.on, everyMin: b.everyMin, from: b.from, to: b.to, kinds: { ...b.kinds },
        today: today(b, now), week: week(b, now), nextAt: b.next, offToday: isOffToday(b, now),
      };
    },
  };
}
