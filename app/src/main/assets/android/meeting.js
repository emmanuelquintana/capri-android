// (1.18) «Capri, toma notas de la clase» / «…de la reunión»: she listens (through the native recorder: the phone's MeetingRecorder.kt,
// the PC's meeting.rs) and writes it down on this device. The controller here: the consent card (nothing starts without «Avisé» or a
// «sí»), the red bar that stays while it records, the note when it ends, the to-dos (added only by a tap or a «sí»), and her AI
// only when you ask for it (the transcript goes as DATA, through host.chatSend, like reader.js). Pure parts: meeting-core.js.
// The audio never comes here and is never saved; the text stays in localStorage «capri.meetings» (never in her memory or the account).
// Page requests (meetings.html) come in as the key «capri.meetings.req»: {op:'start', kind, ai, agreed:true} or {op:'summarize', id}.
import { call as nativeCall, on as nativeOn } from './native.js';
import { yesNo } from './phone-act-core.js';
import { addItems, createList, listKeyFor } from './lists-core.js';
import {
  parseCommand, T, fillT, LANGS, fmtClock, endLine, mergeChunks, splitForSummary, buildSummaryPrompt, parseSummary,
  checkFaithful, localSummary, newNote, loadNotes, saveNote, deleteNote, deleteAll, exportText, SILENCE_SECONDS,
} from './meeting-core.js';

export const REQ_KEY = 'capri.meetings.req';
const AI_MS = 60000;
const CONFIRM_MS = 120000;
const TODO_ON_CARD = 4;
const DEFAULT_REMIND_MS = 60 * 60 * 1000; // a to-do with no time gets a reminder in one hour (shown as its clock time)

/**
 * Starts her notes. deps (all optional in a browser; the tests pass their own):
 *   lang() → 'es'…; call / on: the native bridge (native.js); say(line, opts) → her bubble; chat(messages) → her AI's text or null;
 *   remind(at, text) → true when the reminder is set; lists() → window.dev.lists (its change(fn)); openEars() → the page to download the ears;
 *   store: where the notes are kept (localStorage by default); now() → ms.
 */
export function initMeeting(d = {}) {
  const deps = d;
  const call = deps.call || nativeCall;
  const on = deps.on || nativeOn;
  const now = () => (deps.now ? deps.now() : Date.now());
  const L = () => { const x = deps.lang?.() || globalThis.window?.dev?.brain?.lang || 'es'; return LANGS.includes(x) ? x : 'en'; };
  const t = () => T[L()];
  const store = deps.store; // undefined: localStorage
  const say = (line, opts = {}) => {
    if (deps.say) return deps.say(line, opts);
    return globalThis.window?.dev?.panel?.say({ kind: 'info', face: opts.face || 'smug', line, quote: '', reply: opts.reply || undefined, actions: opts.actions, onAction: opts.onAction || act, hold: opts.hold ?? null });
  };

  let state = 'off'; // off | proposed | recording | paused | stopping
  let kind = 'class';
  let wantAi = false;
  let chunks = [];
  let startedAt = 0;
  let pausedAt = 0;
  let pausedFor = 0;
  let pendingYes = null; // { type: 'consent' | 'all', noteId, until }
  let lastNote = null;
  let bar = null;
  let ticker = 0;

  const elapsed = () => {
    if (!startedAt) return 0;
    const pausing = state === 'paused' ? now() - pausedAt : 0;
    return Math.max(0, Math.floor((now() - startedAt - pausedFor - pausing) / 1000));
  };
  const live = () => state === 'recording' || state === 'paused';

  // ---------- the red bar: always there while it records; no close button (only Stop ends it) ----------
  function barState() {
    if (!live()) return { visible: false, paused: false, seconds: 0, text: '' };
    const paused = state === 'paused';
    const seconds = elapsed();
    return { visible: true, paused, seconds, text: `● ${paused ? t().barPaused : t().barRec} · ${fmtClock(seconds)}` };
  }
  function paintBar() {
    const doc = globalThis.document;
    const s = barState();
    if (!doc?.body) return s;
    if (!s.visible) { bar?.remove?.(); bar = null; return s; }
    if (!bar) {
      bar = doc.createElement('div');
      bar.id = 'meeting-bar';
      bar.setAttribute('role', 'status');
      bar.setAttribute('aria-live', 'polite');
      bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483000;background:#c8102e;color:#fff;font:600 14px system-ui,sans-serif;padding:8px 12px;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap';
      doc.body.prepend(bar);
    }
    bar.replaceChildren();
    const label = doc.createElement('span');
    label.textContent = s.text;
    bar.append(label);
    const btn = (text, fn) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = text; b.style.cssText = 'min-height:36px;min-width:44px;background:#fff;color:#c8102e;border:0;padding:6px 10px;font:inherit'; b.addEventListener('click', fn); bar.append(b); };
    btn(s.paused ? t().resume : t().pause, () => pauseNow(!s.paused));
    btn(t().stop, () => stop());
    return s;
  }
  function startTicker() {
    stopTicker();
    ticker = setInterval(() => { paintBar(); }, 1000);
    ticker?.unref?.(); // (node tests only)
  }
  function stopTicker() { clearInterval(ticker); ticker = 0; }

  // ---------- starting: the consent card first; «Avisé» (a tap) or «sí» (her voice) starts it ----------
  function propose(viaVoice = false) {
    state = 'proposed';
    pendingYes = { type: 'consent', until: now() + CONFIRM_MS };
    if (viaVoice) return { line: t().askYes, face: 'look', private: true };
    showConsent();
    return true;
  }
  function showConsent() {
    say(t().consentBody, {
      face: 'look', hold: null,
      actions: [
        { id: 'agree', label: t().agree, primary: true },
        { id: 'ai', label: `${wantAi ? '☑' : '☐'} ${t().aiBox}` },
        { id: 'cancel', label: t().cancel },
      ],
    });
  }

  async function begin() {
    pendingYes = null;
    const r = await call('meeting:start', { lang: L() }).catch((err) => ({ ok: false, code: err?.code || 'failed' }));
    if (!r?.ok) {
      state = 'off';
      paintBar();
      const why = { busy: t().busy, noears: t().noears, nomic: t().nomic, call: t().call, locked: t().locked, background: t().background }[r?.code] || t().failed;
      if (r?.code === 'noears') return say(why, { face: 'aside', actions: deps.openEars ? [{ id: 'ears', label: t().noearsBtn, primary: true }] : [], hold: null });
      return say(why, { face: 'aside' });
    }
    state = 'recording';
    chunks = [];
    startedAt = now();
    pausedFor = 0;
    pausedAt = 0;
    paintBar();
    startTicker();
    say(fillT(t().started, { kind: t().kind[kind] }), { face: 'smug' });
    return true;
  }

  // ---------- pause / stop ----------
  async function pauseNow(on) {
    if (!live()) return null;
    if (on === (state === 'paused')) return null;
    const r = await call('meeting:pause', { on }).catch(() => null);
    if (!r?.ok) return say(t().failed, { face: 'aside' });
    if (on) { state = 'paused'; pausedAt = now(); } else { pausedFor += now() - pausedAt; state = 'recording'; }
    paintBar();
    return say(on ? t().paused : t().resumed, { face: 'calm' });
  }

  async function stop() {
    if (!live()) return null;
    state = 'stopping';
    const r = await call('meeting:stop', {}).catch(() => null);
    const text = typeof r?.text === 'string' && r.text.trim() ? r.text : mergeChunks(chunks);
    return finishNote(text, r?.seconds ?? elapsed(), 'user');
  }

  /** The native side ended it on its own (silence, the 3-hour limit, battery, a call, the lock, the microphone). */
  function onEnd(p = {}) {
    if (!live()) return null; // (a stop of ours is already on its way: its answer has the text)
    return finishNote(mergeChunks(chunks), elapsed(), p.reason || 'user');
  }

  function finishNote(text, secs, reason) {
    stopTicker();
    state = 'off';
    paintBar();
    const clean = String(text || '').trim();
    if (!clean) return say(`${t().empty} ${endLine(reason, L())}`, { face: 'aside' });
    const lang = L();
    const note = newNote({ kind, lang, seconds: secs, text: clean, at: now() });
    const loc = localSummary(clean, lang);
    Object.assign(note, { title: loc.title, summary: loc.summary, decisions: loc.decisions, todos: loc.todos });
    const res = saveNote(note, store);
    lastNote = note.id;
    const extra = [res.dropped ? t().dropped : '', res.cut ? t().cut : ''].filter(Boolean).join(' ');
    showResult(note, `${endLine(reason, lang)} ${t().resultTitle}.${extra ? ` ${extra}` : ''}`);
    if (wantAi) summarize(note.id, { auto: true }).catch(() => {});
    return note;
  }

  function showResult(note, head) {
    const body = [note.title, ...note.summary.slice(0, 3).map((s) => `• ${s}`)];
    if (note.todos.length) body.push('', `${t().todosH}:`, ...note.todos.slice(0, TODO_ON_CARD).map((td, i) => `${i + 1}. ${td.text}`));
    const actions = [];
    note.todos.slice(0, TODO_ON_CARD).forEach((_, i) => {
      actions.push({ id: `rem:${i}`, label: `${i + 1} · ${t().btnRem}` }, { id: `list:${i}`, label: `${i + 1} · ${t().btnList}` });
    });
    if (note.todos.length > 1) actions.push({ id: 'all', label: t().btnAddAll });
    say(head || note.title || t().resultTitle, { face: 'smug', reply: body.join('\n'), actions, hold: null });
  }

  // ---------- the to-dos: only by a tap, or a «sí» after she asks ----------
  function remindTodo(todo) {
    const at = now() + DEFAULT_REMIND_MS;
    const hhmm = new Date(at).toTimeString().slice(0, 5);
    const text = `${todo.text}${todo.when ? ` (${todo.when})` : ''} · ${hhmm}`;
    const ok = deps.remind ? deps.remind(at, text) : globalThis.window?.dev?.reminders?.add?.(at, text);
    return ok ? say(fillT(t().addedRem, { text: `${todo.text} · ${hhmm}` }), { face: 'smug' }) : say(t().remFail, { face: 'aside' });
  }
  const lists = () => (deps.lists ? deps.lists() : globalThis.window?.dev?.lists);
  function listTodos(todos) {
    const name = t().listName;
    const key = listKeyFor(name);
    const texts = todos.map((x) => x.text);
    let done = false;
    let shown = name;
    lists()?.change?.((book) => {
      const made = createList(book, { key, name }, now());
      if (made.full) return null;
      const r = addItems(made.book, { key, name: made.book.lists[key]?.name || name }, texts, now());
      if (r.full && !r.added.length) return null;
      shown = r.book.lists[key]?.name || name;
      done = true;
      return r.book;
    });
    return { done, shown };
  }
  function addOne(todo) {
    const r = listTodos([todo]);
    if (!r.done) return say(t().remFail, { face: 'aside' });
    return say(fillT(t().addedList, { list: r.shown, text: todo.text }), { face: 'smug' });
  }
  /** All of them to the list: her line back (the caller says it or answers with it). */
  function addAllLine(note) {
    const r = listTodos(note.todos);
    return r.done ? fillT(t().addedAll, { n: note.todos.length }) : t().remFail;
  }

  // ---------- her AI: asked only when you ask (or when you ticked it at the start); the transcript is data ----------
  async function askAi(messages) {
    if (deps.chat) return deps.chat(messages);
    const h = globalThis.window?.host;
    if (!h?.chatSend) return null;
    const s = await h.chatStatus?.().catch(() => null);
    if (s && !s.ok) return null;
    let timer = 0;
    const guard = new Promise((res) => { timer = setTimeout(() => res({ ok: false }), AI_MS); });
    const res = await Promise.race([h.chatSend({ id: `meeting${now()}`, messages }).catch(() => ({ ok: false })), guard]);
    clearTimeout(timer);
    return res?.ok ? String(res.text || '') : null;
  }

  async function summarize(id, { auto = false } = {}) {
    const note = loadNotes(store).find((n) => n.id === id);
    if (!note) return null;
    const lang = note.lang;
    const parts = splitForSummary(note.text);
    const got = [];
    for (let i = 0; i < parts.length; i++) {
      const raw = await askAi(buildSummaryPrompt(parts[i], lang, note.kind, parts.length > 1 ? { part: i + 1, of: parts.length } : {}));
      if (raw == null) { // no AI connected (or it didn't answer): the simple summary, said so
        say(t().noAi, { face: 'aside' });
        return null;
      }
      got.push(parseSummary(raw));
    }
    const ok = got.filter((g) => g.title || g.summary.length || g.decisions.length || g.todos.length);
    if (!ok.length) {
      say(t().aiBad, { face: 'aside' });
      return null;
    }
    const todos = [];
    const seenText = new Set();
    for (const g of ok) for (const td of g.todos) {
      const key = td.text.toLowerCase();
      if (seenText.has(key) || !checkFaithful(td, note.text)) continue; // the to-do must be in what was said
      seenText.add(key);
      todos.push(td);
    }
    const next = {
      ...note,
      title: ok[0].title || note.title,
      summary: ok.flatMap((g) => g.summary).slice(0, 8),
      decisions: ok.flatMap((g) => g.decisions).slice(0, 10),
      todos: todos.slice(0, 15),
      ai: true,
    };
    saveNote(next, store);
    lastNote = next.id;
    showResult(next, auto ? null : t().btnSummarize);
    return next;
  }

  // ---------- her words in the chat or by voice ----------
  /** «toma notas de la clase», «sí», «agrega todos», «para la nota» (while it records): her line, or null if it isn't for her notes. */
  function ask(text) {
    const said = String(text || '').trim();
    if (!said) return null;
    const cmd = parseCommand(said, L());
    if (live()) {
      if (cmd?.op === 'stop') { stop(); return { line: t().stop, face: 'calm', private: true }; }
      if (cmd?.op === 'pause' && state === 'recording') { pauseNow(true); return { line: t().paused, face: 'calm', private: true }; }
      if (cmd?.op === 'resume' && state === 'paused') { pauseNow(false); return { line: t().resumed, face: 'calm', private: true }; }
      if (cmd?.op === 'start') return { line: t().alreadyOn, face: 'aside', private: true };
      return null;
    }
    // a «sí» or «no» answers her question; anything else leaves the question open (and it's not hers)
    if (pendingYes && now() < pendingYes.until && ['yes', 'no'].includes(yesNo(said))) {
      const yes = yesNo(said);
      const p = pendingYes;
      pendingYes = null;
      if (yes === 'yes' && p.type === 'consent') { begin(); return { line: t().barRec, face: 'look', private: true }; }
      if (yes === 'yes' && p.type === 'all') { const n = loadNotes(store).find((x) => x.id === p.noteId); if (n) return { line: addAllLine(n), face: 'smug', private: true }; }
      if (yes === 'no') { if (p.type === 'consent') state = 'off'; return { line: t().cancelled, face: 'aside', private: true }; }
    }
    if (cmd?.op === 'start') { kind = cmd.kind; return propose(true); }
    return null;
  }

  /** Her answer to a tap on her card (or the bar). Ids: agree, ai, cancel, ears, rem:i, list:i, all. */
  function act(id) {
    const note = loadNotes(store).find((n) => n.id === lastNote);
    if (id === 'agree' && state === 'proposed') return begin();
    if (id === 'ai' && state === 'proposed') { wantAi = !wantAi; return showConsent(); }
    if (id === 'cancel' && state === 'proposed') { state = 'off'; pendingYes = null; return say(t().cancelled, { face: 'aside' }); }
    if (id === 'ears') return deps.openEars?.();
    if (id === 'pause') return pauseNow(state !== 'paused');
    if (id === 'stop') return stop();
    if (!note) return null;
    const m = /^(rem|list):(\d+)$/.exec(id);
    if (m && note.todos[Number(m[2])]) {
      const td = note.todos[Number(m[2])];
      return m[1] === 'rem' ? remindTodo(td) : addOne(td);
    }
    if (id === 'all' && note.todos.length) {
      pendingYes = { type: 'all', noteId: note.id, until: now() + CONFIRM_MS };
      return say(fillT(t().askAddAll, { n: note.todos.length }), { face: 'look', hold: null, actions: [{ id: 'all-yes', label: t().btnAddAll, primary: true }] });
    }
    if (id === 'all-yes' && note.todos.length) { pendingYes = null; return say(addAllLine(note), { face: 'smug' }); }
    return null;
  }

  /** The button «Empezar a tomar notas» (her card): the consent card first. */
  function start(k = 'class', { ai = false } = {}) {
    if (live()) return say(t().alreadyOn, { face: 'aside' });
    kind = k === 'meeting' ? 'meeting' : 'class';
    wantAi = !!ai;
    return propose(false);
  }

  /** Requests from the notes page (meetings.html) through localStorage «capri.meetings.req». */
  function fromPage(raw) {
    let q = null;
    try { q = JSON.parse(raw || 'null'); } catch { return null; }
    if (!q || typeof q !== 'object') return null;
    if (q.op === 'start' && q.agreed === true && !live()) { kind = q.kind === 'meeting' ? 'meeting' : 'class'; wantAi = !!q.ai; return begin(); }
    if (q.op === 'summarize' && typeof q.id === 'string') return summarize(q.id);
    return null;
  }
  function onStorage(e) {
    if (e?.key !== REQ_KEY || !e.newValue) return;
    try { globalThis.localStorage?.removeItem(REQ_KEY); } catch { /* nothing */ }
    fromPage(e.newValue);
  }

  /** Recording when the page came back: the native side still has it; its text is taken back (meeting:take, nothing is erased). */
  async function recover() {
    const s = await call('meeting:state', {}).catch(() => null);
    if (!s?.active) return false;
    state = s.paused ? 'paused' : 'recording';
    kind = kind || 'class';
    startedAt = now() - (Number(s.seconds) || 0) * 1000;
    pausedFor = 0; pausedAt = s.paused ? now() : 0;
    const tk = await call('meeting:take', {}).catch(() => null);
    chunks = tk?.text ? [{ seq: Number(tk.seq) || 1, text: String(tk.text) }] : [];
    paintBar(); startTicker();
    return true;
  }

  // ---------- wiring (the events of the native side and the page's requests) ----------
  on('meeting:text', (p = {}) => { if (live() || state === 'stopping') chunks.push({ seq: Number(p.seq) || chunks.length + 1, text: String(p.text || '') }); });
  on('meeting:end', (p) => { if (state !== 'stopping') onEnd(p); });
  globalThis.addEventListener?.('storage', onStorage);
  globalThis.document?.addEventListener?.('visibilitychange', () => {
    if (!globalThis.document.hidden) { const raw = globalThis.localStorage?.getItem?.(REQ_KEY); if (raw) { globalThis.localStorage.removeItem(REQ_KEY); fromPage(raw); } }
  });
  recover().catch(() => {});

  return {
    ask,
    act,
    start,
    stop,
    pause: (on2) => pauseNow(on2),
    heard(text) {
      // while it records, what the mic hears is NOT an order: only the exact stop/pause/resume words act; everything else is kept out
      if (!live() && state !== 'stopping') return false;
      const cmd = parseCommand(text, L());
      if (cmd?.op === 'stop') stop();
      else if (cmd?.op === 'pause' && state === 'recording') pauseNow(true);
      else if (cmd?.op === 'resume' && state === 'paused') pauseNow(false);
      return true;
    },
    summarize,
    barState,
    state: () => state,
    notes: () => loadNotes(store),
    remove: (id) => deleteNote(id, store),
    removeAll: () => deleteAll(store),
    text: (note) => exportText(note, L()),
    silenceSeconds: SILENCE_SECONDS,
    onEnd,
    fromPage,
  };
}
