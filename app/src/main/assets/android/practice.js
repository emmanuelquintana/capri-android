// Practicar idiomas (1.18): «Capri, practiquemos inglés». practice-core.js dice qué se entiende y qué se dice; este archivo lleva
// la sesión: ella habla en el idioma que practicas (voice:say), el micrófono queda abierto en ese idioma (practice:listen, Kotlin:
// PracticeMic.kt), y cuando te equivocas responde primero y luego corrige una sola cosa, en tu idioma. Lo que se dice no va al
// chat, ni a la memoria, ni a la cuenta: solo al libro de errores de este teléfono (localStorage «capri.practice»).
//   practice({ lang, now, deps })  → { active, target, ask(said), heard(text, lg) }   registrado como window.dev.practice (host.js)
// Las dependencias (deps.timer, deps.rand) son opcionales: en la app van las reales; las pruebas (practice-flow.test.mjs) dan las suyas.
// Lo que devuelve con quiet: true lo muestra listen.js sin decirlo (aquí se dice, en el idioma que toca).

import { on, send, call } from './native.js';
import * as K from './practice-core.js';
import { lockedLine } from './lock.js';

const BOOK_KEY = 'capri.practice';
const MIC_MS = 60000;        // el micrófono queda abierto 60 s tras cada turno (y se vuelve a abrir)
const SILENCE_MS = 60000;    // 60 s de silencio: «¿sigues ahí?», una vez; 60 s más: se acaba en silencio
const MAX_MS = 30 * 60000;   // una sesión dura 30 min como mucho
const VOICE_WAIT_MS = 12000; // si su voz no avisa que acabó, sigue a los 12 s
const AI_WAIT_MS = 25000;
const TURNS_KEPT = 10;
const VOICE_DONE = ['VOICE_FINISHED', 'VOICE_CANCELLED', 'VOICE_ERROR', 'VOICE_UNAVAILABLE'];
const REAL_TIMER = {
  after: (fn, ms) => setTimeout(fn, ms),
  every: (fn, ms) => setInterval(fn, ms),
  clear: (h) => { clearTimeout(h); clearInterval(h); },
};

export function practice({ lang, now = () => Date.now(), deps = {} } = {}) {
  const timer = deps.timer || REAL_TIMER;
  const rand = () => (deps.rand ? deps.rand() : Math.random());
  const ui = () => {
    const c = String(typeof lang === 'function' ? lang() : lang || 'en').slice(0, 2);
    return K.CODES.includes(c) ? c : 'en';
  };
  const loc = (code) => K.LOCALES[code] || 'en-US';
  const nameOf = (code, target) => K.NAMES?.[code]?.[target] || target || '';

  let book = loadBook();
  let session = null;   // { target, native, level, topic, startedAt, lastAt, turns, fixes, sinceSpoken, asked, history, lastSaid, handle }
  let starting = false; // the AI is asked whether it's there, before the session opens
  let seq = 0;

  function loadBook() {
    let raw = null;
    try { raw = localStorage.getItem(BOOK_KEY); } catch { raw = null; }
    return K.normalizeBook(raw ?? K.emptyBook());
  }
  function saveBook() {
    try { localStorage.setItem(BOOK_KEY, JSON.stringify(book)); } catch { /* the book stays in memory */ }
  }

  // her voice, out loud, in that language
  const speak = (text, code) => {
    if (text) send('voice:say', { id: `practice-${now()}-${++seq}`, kind: 'answer', text, lang: loc(code) });
  };
  // says it and waits until her voice ends (or 12 s): the next thing is said after it, never over it
  function speakWait(text, code) {
    if (!text) return Promise.resolve();
    const id = `practice-${now()}-${++seq}`;
    return new Promise((resolve) => {
      let off = () => {};
      let guard = null;
      const done = () => { off(); if (guard) timer.clear(guard); resolve(); };
      off = on('voice:event', (e = {}) => { if (e.id === id && VOICE_DONE.includes(e.state)) done(); });
      guard = timer.after(done, VOICE_WAIT_MS);
      send('voice:say', { id, kind: 'answer', text, lang: loc(code) });
    });
  }
  // the panel shows it (the chat never does: nothing of a practice goes to the chat)
  const show = (line, face = 'smug') => {
    const d = window.dev;
    if (line && d && !d.chat?.open) d.panel?.say({ kind: 'info', face, line, quote: '', hold: Math.max(5000, line.length * 55) });
  };
  // said by her, and returned for listen.js to show (quiet: not spoken there)
  const quiet = (line, face, code) => { speak(line, code); return { line, face, private: true, quiet: true }; };
  // the microphone: open in the language she talks (its own release at 0)
  const arm = (code) => { call('practice:listen', { ms: MIC_MS, lang: loc(code) }).catch(() => {}); };
  const release = () => { call('practice:listen', { ms: 0 }).catch(() => {}); };

  // her AI, as callmode.js asks it (never chat.remember: nothing of this goes to the chat history)
  async function askAI(messages) {
    const st = await Promise.resolve().then(() => window.host?.chatStatus?.()).catch(() => null);
    if (!st?.ok) return { ok: false, text: '' };
    let guard = null;
    const wait = new Promise((r) => { guard = timer.after(() => r({ ok: false }), AI_WAIT_MS); });
    const ask = new Promise((r) => r(window.host.chatSend({ id: now(), messages }))).catch(() => ({ ok: false }));
    const res = await Promise.race([ask, wait]);
    timer.clear(guard);
    return res?.ok ? { ok: true, text: String(res.text || '') } : { ok: false, text: '' };
  }
  const messagesFor = (s, note) => [
    { role: 'system', content: [window.dev?.chat?.persona?.() || '', note].filter(Boolean).join('\n\n') },
    ...s.history.slice(-TURNS_KEPT),
  ];

  const weakTags = (target, n) => K.weakest(book, target, n).map((w) => (typeof w === 'string' ? w : w.tag));
  const summaryVars = (code, target, sum) => ({
    name: nameOf(code, target),
    sessions: sum.sessions,
    turns: sum.turns,
    fixes: sum.fixes,
    minutes: sum.minutes,
    level: sum.level,
    weak: (sum.weak || []).map((w) => K.tagName(code, typeof w === 'string' ? w : w.tag)).join(', '),
  });
  const lastTarget = () => Object.keys(book.lang || {}).find((k) => book.lang[k]?.sessions?.length) || 'en';

  function progressLine(target, code) {
    const tg = target || session?.target || lastTarget();
    const sum = K.summaryOf(book, tg);
    if (!sum.sessions) return K.line(code, 'progressNone', { name: nameOf(code, tg) });
    return K.line(code, 'progress', summaryVars(code, tg, sum));
  }

  function forgetLine(f, code) {
    const tg = f.target || null; // null = everything
    const had = tg
      ? K.summaryOf(book, tg).sessions > 0
      : Object.keys(book.lang || {}).some((k) => K.summaryOf(book, k).sessions > 0);
    if (session && (!tg || session.target === tg)) dropSession();
    book = K.forget(book, tg) || book;
    saveBook();
    return K.line(code, had ? 'forgot' : 'forgotNone', { name: tg ? nameOf(code, tg) : '' });
  }

  function begin(start, code) {
    starting = true;
    const later = (async () => {
      try {
        const st = await Promise.resolve().then(() => window.host?.chatStatus?.()).catch(() => null);
        if (!st?.ok) { speak(K.line(code, 'noAi'), code); return K.line(code, 'noAi'); }
        if (start.level) book = K.setLevel(book, start.target, start.level) || book;
        const level = K.levelFor(book, start.target);
        const opening = K.opener(start.target, level, rand(), weakTags(start.target, 1)[0] || null);
        const startLine = K.line(code, start.level ? 'startLevel' : 'start', { name: nameOf(code, start.target), level });
        const t = now();
        session = {
          target: start.target, native: code, level, topic: start.topic || null,
          startedAt: t, lastAt: t, turns: 0, fixes: 0, sinceSpoken: 10, asked: false,
          history: [{ role: 'assistant', content: opening }], lastSaid: opening, handle: null,
        };
        session.handle = timer.every(tick, 1000);
        window.capriPracticing = true;
        saveBook();
        arm(start.target);
        const s = session;
        (async () => {
          await speakWait(startLine, code);   // the start line first, then her opening in the language
          if (session !== s) return;
          await speakWait(opening, start.target);
          if (session === s) s.lastAt = now();
        })();
        return startLine;
      } catch {
        return K.line(code, 'noAi');
      } finally {
        starting = false;
      }
    })();
    return later;
  }

  // the session is over: the book keeps it; returns what she says at the end (native)
  function endSession() {
    const s = session;
    if (!s) return null;
    const ms = Math.max(0, now() - s.startedAt);
    book = K.endSession(book, s.target, { turns: s.turns, fixes: s.fixes, ms }, now()) || book;
    dropSession();
    saveBook();
    const sum = K.summaryOf(book, s.target);
    return {
      bye: K.line(s.native, 'ended'),
      summary: K.line(s.native, 'summary', summaryVars(s.native, s.target, sum)),
    };
  }
  // no book, no words: the session stops and the mic is let go
  function dropSession() {
    const s = session;
    session = null;
    starting = false;
    if (s) timer.clear(s.handle);
    window.capriPracticing = false;
    release();
  }

  // a silence or a time limit: she says so once, the rest is shown
  function tick() {
    const s = session;
    if (!s) return;
    const t = now();
    if (t - s.startedAt >= MAX_MS) {
      const out = endSession();
      if (out) { show(`${out.bye} ${out.summary}`, 'aside'); speak(`${out.bye} ${out.summary}`, s.native); }
      return;
    }
    const quietFor = t - s.lastAt;
    if (quietFor >= 2 * SILENCE_MS) {
      const out = endSession();
      if (out) show(`${K.line(s.native, 'giveUp')} ${out.summary}`, 'aside'); // quietly: shown, not said
      return;
    }
    if (quietFor >= SILENCE_MS && !s.asked) {
      s.asked = true;
      const line = K.stillThere(s.target);
      show(line, 'look');
      speak(line, s.target);
    }
  }

  // «no entiendo / dilo en español»: what the last line meant, in her language, said in yours
  async function explain(s, code) {
    const last = s.lastSaid;
    const res = last
      ? await askAI([
        { role: 'system', content: `You help a learner. Reply only in ${K.NAMES?.en?.[code] || 'English'}, one or two short plain sentences, no markdown, no emojis.` },
        { role: 'user', content: `Explain in ${K.NAMES?.en?.[code] || 'English'} what this means: "${last}"` },
      ])
      : { ok: false, text: '' };
    const line = res.ok && res.text.trim() ? res.text.trim() : K.line(code, 'explainNone');
    return quiet(line, 'look', code);
  }

  // one turn: what she answers (the reply's line, shown and said in her language), and the fix (one thing), after her voice
  async function turn(s, t, code) {
    s.sinceSpoken += 1;
    s.history.push({ role: 'user', content: t });
    if (s.history.length > TURNS_KEPT) s.history.splice(0, s.history.length - TURNS_KEPT);
    const note = K.systemNote({ target: s.target, native: code, level: s.level, topic: s.topic, weak: weakTags(s.target, 2), first: s.turns === 0 });
    const ai = await askAI(messagesFor(s, note));
    if (session !== s) return { line: '', face: 'look', private: true, quiet: true }; // ended while she thought
    const reply = ai.ok ? K.parseReply(ai.text) : { say: '', fix: null };
    if (!reply.say) return quiet(K.line(code, 'noAi'), 'aside', code);
    s.turns += 1;
    s.lastSaid = reply.say;
    s.history.push({ role: 'assistant', content: reply.say });
    const fix = reply.fix || null;
    if (fix) {
      book = K.record(book, s.target, fix, t, now()) || book;
      s.fixes += 1;
    }
    saveBook();
    const spoken = Boolean(fix) && K.fixPace({ sinceSpoken: s.sinceSpoken });
    if (spoken) s.sinceSpoken = 0;
    arm(s.target);
    (async () => {
      await speakWait(reply.say, s.target);
      if (session !== s) return;
      s.lastAt = now();
      if (fix) {
        const line = K.fixLine(code, fix);
        show(line, 'look');                 // always on screen
        if (spoken) await speakWait(line, code); // spoken only when the pace allows, after her voice
      }
    })();
    return { line: reply.say, face: 'smug', private: true, quiet: true };
  }

  const api = {
    get active() { return Boolean(session); },
    get target() { return session?.target || null; },

    /** asks.js (extraAsk, before errand): start, progress, forget. null for anything else. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text) return null;
      const code = ui();
      const start = K.parseStart(text, code);
      const prog = start ? null : K.wantsProgress(text);
      const forget = start || prog ? null : K.wantsForget(text);
      if (!start && !prog && !forget) return null;
      const block = lockedLine();
      if (block) return { line: block, face: 'aside', private: true, quiet: true }; // locked: refused, nothing said
      if (start) {
        if (session || starting) return quiet(K.line(code, 'busy'), 'aside', code);
        return { line: '…', face: 'look', private: true, quiet: true, later: begin(start, code) };
      }
      if (prog) return quiet(progressLine(prog.target, code), 'smug', code);
      return quiet(forgetLine(forget, code), 'smug', code);
    },

    /** listen.js (right after dev.car): while a session runs, what you say is hers. null when none is running. */
    async heard(text) {
      const s = session;
      if (!s) return null;
      const code = s.native;
      const t = String(text || '').trim();
      const block = lockedLine();
      if (block) { endSession(); return { line: block, face: 'aside', private: true, quiet: true }; }
      if (!t) return { line: '', face: 'look', private: true, quiet: true };
      s.lastAt = now();
      s.asked = false;
      if (K.wantsStop(t)) {
        const out = endSession();
        return quiet(`${out.bye} ${out.summary}`, 'laugh', code);
      }
      if (K.wantsExplain(t)) return explain(s, code);
      const dir = K.wantsLevel(t);
      if (dir) {
        s.level = K.stepLevel(s.level, dir);
        book = K.setLevel(book, s.target, s.level) || book;
        saveBook();
        return quiet(K.line(code, dir === 'easier' ? 'easier' : 'harder'), 'smug', code);
      }
      const prog = K.wantsProgress(t);
      if (prog) return quiet(progressLine(prog.target, code), 'smug', code);
      const forget = K.wantsForget(t);
      if (forget) return quiet(forgetLine(forget, code), 'smug', code);
      return turn(s, t, code);
    },
  };

  // iPhone (1.18): what is heard doesn't go through listen.js; the native bridge says it with practice:heard {text, lang}.
  // The line goes to her panel just as listen.js shows it (quiet: practice.js already said it).
  on('practice:heard', async (e = {}) => {
    const out = await api.heard(e.text).catch(() => null);
    const d = window.dev;
    if (out?.line && d && !d.chat?.open) d.panel?.say({ kind: 'info', face: out.face || 'smug', line: out.line, quote: '', hold: Math.max(5000, out.line.length * 55) });
  });
  return api;
}
