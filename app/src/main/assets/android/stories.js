// Cuentos para dormir (1.18, id `stories`): she invents a bedtime story (her AI, or one of the saved ones when no AI answers),
// reads it aloud sentence by sentence with her voice, and switches itself off (a sleep timer, or when the story ends).
// It runs in the main screen's page (window.dev.stories). The page stories.html talks to it through localStorage only:
// the page writes a command to `capri.stories.cmd` and reads what is happening in `capri.stories.now` (polled).
// Privacy: the only inputs are the theme, the length and your name (if the app has one). Nothing of your diary, mood or chat
// goes to the AI; the story is kept on this device; no stat, no streak; never read while a call is on.
// Her lines are text only (no synthetic voice for fixed phrases: tools/voz/pendientes-stories.md).
// The words are in stories-words.js, the rules in stories-core.js. Pure parts and the runtime's io are injectable (tests).
import { LANGS, LENGTHS, TIMERS, MAX_NAME, buildPrompt, cleanStory, builtinStory, flatten, pauseAfter, speechMs, endAt, stopDecision, themeOf, cleanTheme, readBook, emptyBook, addSaved, removeSaved, timeLeft } from './stories-core.js';
import { parse, line } from './stories-words.js';
import { send, on as listen } from './native.js';

export const KEY = 'capri.stories'; // the saved stories (readBook)
export const NOW_KEY = 'capri.stories.now'; // what is happening (written here, read by the page)
export const CMD_KEY = 'capri.stories.cmd'; // what the page asks (written by the page, read and removed here)
const CMD_MAX_AGE = 60000;
const AI_GUARD_MS = 90000; // her AI may be slow: after this the saved story is read
const LOCALE = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };
const VOICE_DONE = ['VOICE_FINISHED', 'VOICE_CANCELLED', 'VOICE_ERROR', 'VOICE_UNAVAILABLE'];

/** The phone's own side: storage, the voice, her AI, the clock, the call state and her panel. Tests pass their own. */
export function defaultIo(cfg = () => ({})) {
  const ls = () => { try { return window.localStorage; } catch { return null; } };
  return {
    store: {
      getItem: (k) => { try { return ls()?.getItem(k) ?? null; } catch { return null; } },
      setItem: (k, v) => { try { ls()?.setItem(k, v); } catch { /* full or private: it is simply not kept */ } },
      removeItem: (k) => { try { ls()?.removeItem(k); } catch { /* nothing to remove */ } },
    },
    say: (id, text, lang) => send('voice:say', { id, kind: 'answer', text, lang: LOCALE[lang] || 'en-US' }),
    stop: (id) => { if (id) send('voice:stop', { id }); },
    listen: (fn) => listen('voice:event', fn),
    chat: (messages, id) => window.host.chatSend({ id, background: true, messages }),
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
    inCall: () => Boolean(window.dev?.callmode?.active),
    panel: (msg) => { try { window.dev?.panel?.say(msg); } catch { /* no panel here: the page shows the line */ } },
    every: (fn, ms) => setInterval(fn, ms),
    name: () => String(cfg()?.userName || '').slice(0, MAX_NAME),
  };
}

/**
 * deps: lang() → her language; cfg() → the app's settings (for your name); io: injected (defaultIo by default).
 * Returns { ask(said), tick(), pause(), resume(), stop(), state(), book(), dispose() }.
 */
export function stories({ lang = () => 'es', cfg = () => ({}), io = defaultIo(cfg) } = {}) {
  const L = () => { const x = lang(); return LANGS.includes(x) ? x : 'en'; };
  let run = null; // { id, cancelled, paused, pausedAt, current, wake, endTime, active }
  let seq = 0;
  const readNow = () => { try { return JSON.parse(io.store.getItem(NOW_KEY) || '{}') || {}; } catch { return {}; } };
  const publish = (patch) => {
    const next = { ...readNow(), ...patch, at: io.now() };
    try { io.store.setItem(NOW_KEY, JSON.stringify(next)); } catch { /* the page simply shows nothing new */ }
  };
  const idle = () => publish({ status: 'idle', run: 0, paused: false, endAt: null, idx: 0, total: 0, paragraphs: [], title: '', saved: false });

  // the story: her AI's, sanitized; or a saved one when it doesn't answer (said plainly by the caller)
  async function makeStory({ l, theme, custom, length }) {
    const themeKey = theme || '';
    const seed = themeKey ? (themeOf(themeKey)?.seed || '') : cleanTheme(custom || '');
    const name = io.name ? io.name() : '';
    const messages = buildPrompt({ lang: l, theme: seed, length, name });
    let res = null;
    try {
      res = await withGuard(Promise.resolve(io.chat(messages, `stories-${++seq}-${io.now()}`)).catch(() => null), AI_GUARD_MS);
    } catch { res = null; }
    const clean = res?.ok ? cleanStory(String(res.text || ''), length) : null;
    if (clean) {
      const label = themeKey && themeKey !== 'surprise' ? themeOf(themeKey)?.label?.[l] || themeOf(themeKey)?.label?.en : '';
      const title = label || (custom ? custom.charAt(0).toUpperCase() + custom.slice(1) : firstWords(clean.paragraphs));
      return { id: `ai-${io.now()}`, title, theme: themeKey || 'custom', paragraphs: clean.paragraphs, saved: false };
    }
    return { ...builtinStory({ lang: l, theme: themeKey, seed: io.now() }), saved: true };
  }

  function savedStory(id) {
    const hit = readBook(io.store.getItem(KEY) || '').saved.find((s) => s.id === id);
    return hit ? { ...hit, saved: true } : null;
  }

  function stopRun() {
    if (!run) return;
    run.cancelled = true;
    if (run.current) io.stop(run.current);
    run.wake?.();
    run = null;
    publish({ status: 'stopped', run: 0, paused: false });
  }

  // her voice says one sentence and we wait for it to finish (or for the longest it could take, so nothing hangs)
  function sayUnit(id, text, l, myRun) {
    return new Promise((resolve) => {
      let off = null;
      const done = () => { off?.(); myRun.wake = null; resolve(); };
      myRun.wake = done;
      off = io.listen((e = {}) => { if (e.id === id && VOICE_DONE.includes(e.state)) done(); });
      Promise.resolve(io.sleep(speechMs(text))).then(done);
      io.say(id, text, l);
      myRun.current = id;
    });
  }

  // the reading: returns why it ended ('end' | 'timer' | 'call' | 'stopped')
  async function read(story, timerMin, myRun, l) {
    const units = flatten(story.paragraphs);
    myRun.endTime = endAt(io.now(), timerMin);
    publish({ status: 'reading', run: myRun.id, paused: false, id: story.id, title: story.title, theme: story.theme, saved: !!story.saved, paragraphs: story.paragraphs, idx: 0, total: units.length, endAt: myRun.endTime, timerMin });
    let i = 0;
    while (i < units.length) {
      if (myRun.cancelled) return 'stopped';
      if (myRun.paused) { await io.sleep(250); continue; }
      if (io.inCall()) return 'call';
      if (stopDecision(io.now(), myRun.endTime, true)) return 'timer';
      publish({ idx: i });
      const id = `story-${myRun.id}-${i}`;
      await sayUnit(id, units[i].text, l, myRun);
      myRun.current = '';
      if (myRun.cancelled) return 'stopped';
      if (myRun.paused) continue; // paused in the middle: this sentence is said again from its start on resume
      i++;
      if (i < units.length) await io.sleep(pauseAfter(units[i - 1]));
    }
    return 'end';
  }

  async function begin(req) {
    stopRun();
    const l = L();
    const myRun = { id: ++seq, cancelled: false, paused: false, pausedAt: 0, current: '', wake: null, endTime: null };
    run = myRun;
    if (io.inCall()) { run = null; io.panel({ kind: 'info', face: 'aside', line: line('call', l), private: true, hold: 6000 }); return; }
    try {
      let story = req.savedId ? savedStory(req.savedId) : null;
      if (!story) {
        publish({ status: 'making', run: myRun.id, paused: false, title: '', theme: req.theme || '', saved: false, paragraphs: [], idx: 0, total: 0, endAt: null });
        story = await makeStory({ l, theme: req.theme || '', custom: req.custom || '', length: req.length || 'medium' });
      }
      if (myRun.cancelled) return;
      if (story.saved) io.panel({ kind: 'info', face: 'look', line: line('offline', l), private: true, hold: 7000 });
      const why = await read(story, req.timer ?? 0, myRun, l);
      if (why === 'end') io.panel({ kind: 'info', face: 'smug', line: line('end', l), private: true, hold: 6000 });
      if (why === 'timer') io.panel({ kind: 'info', face: 'aside', line: line('timeUp', l), private: true, hold: 6000 });
      if (why === 'call') io.panel({ kind: 'info', face: 'aside', line: line('call', l), private: true, hold: 6000 });
      if (why !== 'stopped' && run === myRun) run = null;
      if (why !== 'stopped') publish({ status: why === 'end' ? 'done' : 'stopped', run: 0, paused: false, endAt: null });
    } catch {
      if (run === myRun) run = null;
      publish({ status: 'stopped', run: 0, paused: false, endAt: null });
    }
  }

  function pause() {
    if (!run || run.cancelled || run.paused) return;
    run.paused = true;
    run.pausedAt = io.now();
    if (run.current) io.stop(run.current);
    run.wake?.();
    publish({ status: 'paused', paused: true });
  }
  function resume() {
    if (!run || run.cancelled || !run.paused) return;
    // the timer counts the time on pause as not spent
    if (run.endTime != null) run.endTime += io.now() - run.pausedAt;
    run.paused = false;
    publish({ status: 'reading', paused: false, endAt: run.endTime });
  }

  /** Reads the page's command once (and removes it). Old commands (over a minute) are dropped. */
  function tick() {
    const raw = io.store.getItem(CMD_KEY);
    if (!raw) return false;
    io.store.removeItem(CMD_KEY);
    let c = null;
    try { c = JSON.parse(raw); } catch { return false; }
    if (!c || typeof c !== 'object' || io.now() - (Number(c.at) || 0) > CMD_MAX_AGE) return false;
    switch (c.op) {
      case 'start': {
        const theme = THEME_KEY_OK(c.theme) ? c.theme : '';
        const custom = theme ? '' : cleanTheme(c.custom || '');
        const length = Object.prototype.hasOwnProperty.call(LENGTHS, c.length) ? c.length : 'medium';
        const timer = TIMERS.includes(Number(c.timer)) ? Number(c.timer) : 0;
        begin({ theme, custom, length, timer });
        return true;
      }
      case 'saved': begin({ savedId: String(c.id || ''), timer: TIMERS.includes(Number(c.timer)) ? Number(c.timer) : 0 }); return true;
      case 'pause': pause(); return true;
      case 'resume': resume(); return true;
      case 'stop': stopRun(); return true;
      default: return false;
    }
  }

  const timerId = typeof io.every === 'function' ? io.every(() => tick(), 700) : null;

  return {
    /** What she says to a bedtime-story sentence: { line, face, private:true }, or null when it is not one. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.split(/\s+/).length > 30) return null;
      const l = L();
      const playing = Boolean(run && !run.cancelled);
      const p = parse(text, l, playing);
      if (!p) return null;
      if (p.kind === 'stop') {
        stopRun();
        return { line: line('stop', l), face: 'smug', private: true };
      }
      if (io.inCall()) return { line: line('call', l), face: 'aside', private: true };
      begin({ theme: p.theme, custom: p.custom, length: p.length, timer: p.timer });
      return { line: line('start', l), face: 'smug', private: true };
    },
    /** The page's commands, once: for tests and for a page that calls it directly. */
    tick,
    pause,
    resume,
    stop: stopRun,
    /** The saved stories (capri.stories) as they are kept. */
    book() { return readBook(io.store.getItem(KEY) || ''); },
    /** What is happening now (capri.stories.now), as the page reads it. */
    state() { return readNow(); },
    /** Saves a story the page is showing (max 10). Returns { ok, full }. */
    save(story) {
      const book = readBook(io.store.getItem(KEY) || '');
      const r = addSaved(book, story, io.now());
      if (r.full) return { ok: false, full: true };
      if (r.added) io.store.setItem(KEY, JSON.stringify(r.book));
      return { ok: r.added, full: false };
    },
    /** Removes a saved story. */
    remove(id) {
      const book = readBook(io.store.getItem(KEY) || '');
      io.store.setItem(KEY, JSON.stringify(removeSaved(book, id)));
    },
    /** How much time is left on the timer, as «m:ss» ('' when none). */
    left() { return timeLeft(io.now(), run?.endTime ?? null); },
    idle,
    dispose() {
      stopRun();
      if (timerId != null && typeof clearInterval === 'function') clearInterval(timerId);
    },
    /** Empty book, for a page that has never saved anything. */
    emptyBook,
  };
}

// ---------- small helpers ----------
const THEME_KEY_OK = (k) => typeof k === 'string' && (themeOf(k) !== null);
function firstWords(paragraphs) {
  const s = String(paragraphs?.[0]?.[0] || '').split(/\s+/).slice(0, 6).join(' ');
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}
// resolves with null when the promise takes longer than ms (the guard never throws)
function withGuard(p, ms) {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(null); });
  });
}
