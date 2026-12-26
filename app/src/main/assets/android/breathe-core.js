// Respirar juntas (1.18.0, id `breathe`): breathing exercises with a phase schedule and a calm tally of minutes.
// Pure, no window, no bridge, so it runs in Node too (tools/tests/breathe-core.test.mjs). The page is breathe.html
// (breathe-page.js), the voice is breathe.js, the words are breathe-words.js. Nothing here is medical advice: it only
// keeps the rhythm and counts the minutes you spent. Everything lives on this phone (localStorage `capri.breathe`).
//   EXERCISES / KINDS / exercise(kind):  the five exercises (pattern in seconds, default minutes, guided or counted)
//   phaseAt(pattern, tSec):              which phase is running at a moment of the session, how long is left in it
//   clampMinutes(m):                     1, 2, 3 or 5 (anything else falls back to the exercise's default)
//   readBook(raw) / emptyBook():         the stored tally, tolerant of damaged data, never throws
//   addSession(book, s, now):            a new book with one more session (the last 200 are kept)
//   weekMinutes(book, now):              minutes since Monday 00:00 of this week, on this phone's clock
//   minutesOf(sec):                      whole minutes for a closing line (at least 1)

export const KEY = 'capri.breathe';
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const MINUTE_OPTIONS = [1, 2, 3, 5];
export const MAX_SESSIONS = 200;
export const MIN_SAVED_SEC = 30; // a session stopped before this is not kept (a tap by mistake is not a session)
const MAX_SEC = 4 * 60 * 60;     // no single session counts for more than four hours

// A phase: ph is the breath ('in' | 'hold' | 'out'), sec its length, cue the text key the page shows ('in', 'hold', 'out',
// 'up', 'drop'). Shoulders is guided: its cues are steps, not a count.
export const EXERCISES = {
  box: {
    id: 'box',
    defMin: 3,
    guided: false,
    pattern: [
      { ph: 'in', sec: 4, cue: 'in' },
      { ph: 'hold', sec: 4, cue: 'hold' },
      { ph: 'out', sec: 4, cue: 'out' },
      { ph: 'hold', sec: 4, cue: 'hold' },
    ],
  },
  '478': {
    id: '478',
    defMin: 2,
    guided: false,
    pattern: [
      { ph: 'in', sec: 4, cue: 'in' },
      { ph: 'hold', sec: 7, cue: 'hold' },
      { ph: 'out', sec: 8, cue: 'out' },
    ],
  },
  sigh: {
    id: 'sigh',
    defMin: 1,
    guided: false,
    pattern: [
      { ph: 'in', sec: 4, cue: 'in' },
      { ph: 'in', sec: 1, cue: 'in' }, // the second, shorter inhale on top of the first
      { ph: 'out', sec: 8, cue: 'out' },
    ],
  },
  coherent: {
    id: 'coherent',
    defMin: 5,
    guided: false,
    pattern: [
      { ph: 'in', sec: 5, cue: 'in' },
      { ph: 'out', sec: 5, cue: 'out' },
    ],
  },
  shoulders: {
    id: 'shoulders',
    defMin: 2,
    guided: true,
    pattern: [
      { ph: 'in', sec: 4, cue: 'up' },
      { ph: 'hold', sec: 3, cue: 'hold' },
      { ph: 'out', sec: 6, cue: 'drop' },
    ],
  },
};
// the order of the page (an object's own key order would put '478' first)
export const KINDS = ['box', '478', 'sigh', 'coherent', 'shoulders'];

/** Is it one of the five exercises (own keys only: 'constructor' is not one). */
export const isKind = (kind) => typeof kind === 'string' && Object.hasOwn(EXERCISES, kind);

/** The exercise for a kind, as a copy (never the table itself), or null for an unknown kind. */
export function exercise(kind) {
  const e = isKind(kind) ? EXERCISES[kind] : null;
  return e ? { id: e.id, defMin: e.defMin, guided: e.guided, pattern: e.pattern.map((p) => ({ ...p })) } : null;
}

/** Whole seconds of one full cycle of a pattern. */
export function cycleSec(pattern) {
  return (Array.isArray(pattern) ? pattern : []).reduce((a, p) => a + (Number(p.sec) || 0), 0);
}

/**
 * The phase running at tSec seconds into the session (the pattern repeats).
 * Returns { index, ph, cue, sec, left, into, progress, cycle } where left is the seconds still to go in this phase,
 * into the seconds already gone, progress 0..1 through the phase, cycle the number of full cycles done.
 * Returns null for an empty or broken pattern.
 */
export function phaseAt(pattern, tSec) {
  const list = Array.isArray(pattern) ? pattern.filter((p) => p && Number(p.sec) > 0) : [];
  const total = cycleSec(list);
  if (!list.length || total <= 0) return null;
  const t = Math.max(0, Number(tSec) || 0);
  const cycle = Math.floor(t / total);
  let r = t - cycle * total;
  for (let i = 0; i < list.length; i++) {
    const sec = Number(list[i].sec);
    if (r < sec || i === list.length - 1) {
      const into = Math.min(sec, r);
      return {
        index: i,
        ph: list[i].ph,
        cue: list[i].cue || list[i].ph,
        sec,
        left: Math.max(0, sec - into),
        into,
        progress: sec > 0 ? into / sec : 0,
        cycle,
      };
    }
    r -= sec;
  }
  return null;
}

/** A minute choice the page allows: 1, 2, 3 or 5. Anything else is `fallback` (default 3). */
export function clampMinutes(m, fallback = 3) {
  const n = Math.floor(Number(m));
  return MINUTE_OPTIONS.includes(n) ? n : fallback;
}

/** Whole minutes for a line she says ("Respiraste 3 minutos conmigo"), at least 1. */
export function minutesOf(sec) {
  const s = Number(sec);
  return Number.isFinite(s) && s > 0 ? Math.max(1, Math.round(s / 60)) : 1;
}

export function emptyBook() {
  return { v: 1, sessions: [] };
}

const cleanSession = (x) => {
  if (!x || typeof x !== 'object') return null;
  const at = Number(x.at);
  const sec = Number(x.sec);
  if (!Number.isFinite(at) || at <= 0) return null;
  if (!Number.isFinite(sec) || sec < MIN_SAVED_SEC) return null;
  return { at: Math.floor(at), kind: isKind(x.kind) ? x.kind : 'box', sec: Math.min(MAX_SEC, Math.floor(sec)) };
};

/** The book from its stored text (or an object). Bad sessions are dropped; the newest MAX_SESSIONS are kept. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return emptyBook();
    }
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.sessions)) return emptyBook();
  const sessions = data.sessions.map(cleanSession).filter(Boolean).slice(-MAX_SESSIONS);
  return { v: 1, sessions };
}

/** A new book with one more finished session. The input book is never changed. */
export function addSession(book, s, now = Date.now()) {
  const base = readBook(book);
  const one = cleanSession({ at: s?.at ?? now, kind: s?.kind, sec: s?.sec });
  if (!one) return base;
  return { v: 1, sessions: [...base.sessions, one].slice(-MAX_SESSIONS) };
}

/** The Monday 00:00 (local) of the week that holds `now`. */
export function weekStart(now = Date.now()) {
  const d = new Date(now);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow).getTime();
}

/** Minutes spent this week (since Monday), from the sessions kept. */
export function weekMinutes(book, now = Date.now()) {
  const start = weekStart(now);
  const sessions = readBook(book).sessions;
  const sec = sessions.reduce((a, s) => (s.at >= start && s.at <= now + 60_000 ? a + s.sec : a), 0);
  return Math.round(sec / 60);
}
