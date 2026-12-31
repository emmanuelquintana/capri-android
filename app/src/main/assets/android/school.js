// Estudiar y preparar trabajos (1.18): las sesiones. school-core.js dice qué se entiende y qué se dice; este archivo las lleva:
//   - «hazme tarjetas de mis apuntes» / «repasa mis tarjetas»: tarjetas con repaso espaciado, que se preguntan por voz,
//   - «ayúdame con mi tarea paso a paso» / «sé mi tutora»: la nota de tutora que van con tus mensajes y fotos (appchat.js, share.js),
//   - «ensayemos mi exposición»: escucha, mide tiempo, ritmo y muletillas; el texto vive solo en memoria y se tira,
//   - «hazme una entrevista de práctica»: ella es la reclutadora; al final te da su opinión,
//   - «divide mi proyecto de … para el 20 de enero»: propone pasos con fecha y, solo con tu «sí», los pone en tu agenda.
// Todo queda en este teléfono (localStorage «capri.school»): nada va al chat, a la memoria, a la cuenta ni al enlace. Tu IA solo ve lo
// que tú le pides a propósito (el documento o tus notas para las tarjetas, tus respuestas en la entrevista, el proyecto).
//   school({ lang, now, deps }) → { active, ask(said), heard(text), tutor(text), due() }   registrado como window.dev.school (host.js)
// Las dependencias (deps.timer, deps.rand, deps.source, deps.addEvents) son opcionales: en la app van las reales; las pruebas
// (school-flow.test.mjs) dan las suyas. Lo que devuelve con quiet: true lo muestra listen.js / appchat.js sin decirlo (aquí se dice).

import { on, send, call } from './native.js';
import * as K from './school-core.js';
import { yesNo } from './routines-core.js';
import { lockedLine } from './lock.js';
import { addEvent, readBook as readCal, emptyBook as emptyCal } from './calendar-core.js';

const VOICE_WAIT_MS = 12000;
const AI_WAIT_MS = 30000;
const MIC_MS = 60000;
const TURNS_KEPT = 10;
const VOICE_DONE = ['VOICE_FINISHED', 'VOICE_CANCELLED', 'VOICE_ERROR', 'VOICE_UNAVAILABLE'];
const LANG_NAME = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', ru: 'Russian', vi: 'Vietnamese', ja: 'Japanese', de: 'German', it: 'Italian' };
const CAL_KEY = 'capri.calendar';
const REAL_TIMER = {
  after: (fn, ms) => setTimeout(fn, ms),
  every: (fn, ms) => setInterval(fn, ms),
  clear: (h) => { clearTimeout(h); clearInterval(h); },
};

// de dónde salen los apuntes para las tarjetas (la app: el documento que compartiste y tus notas de clase; las pruebas dan los suyos)
const realSource = {
  doc: () => { try { const d = JSON.parse(localStorage.getItem(`capri.study.${window.capriConv || 'main'}`) || 'null'); return d && d.text ? { name: String(d.name || ''), text: String(d.text) } : null; } catch { return null; } },
  notes: () => {
    try {
      const list = JSON.parse(localStorage.getItem('capri.meetings') || '[]');
      const n = Array.isArray(list) ? list.sort((a, b) => (b.at || 0) - (a.at || 0))[0] : null;
      return n && n.text ? { name: String(n.title || ''), text: [n.title, ...(n.summary || []), n.text].filter(Boolean).join('\n') } : null;
    } catch { return null; }
  },
};
const realAddEvents = (events) => {
  let book = emptyCal();
  try { book = readCal(localStorage.getItem(CAL_KEY)); } catch { /* libro nuevo */ }
  for (const ev of events) book = addEvent(book, ev);
  localStorage.setItem(CAL_KEY, JSON.stringify(book));
  try { window.dev?.calendar?.reconcile?.(); } catch { /* el recordatorio sale en el siguiente repaso del reloj */ }
};

export function school({ lang, now = () => Date.now(), deps = {} } = {}) {
  const timer = deps.timer || REAL_TIMER;
  const rand = () => (deps.rand ? deps.rand() : Math.random());
  const source = deps.source || realSource;
  const addEvents = deps.addEvents || realAddEvents;
  const ui = () => { const c = String(typeof lang === 'function' ? lang() : lang || 'en').slice(0, 2); return K.CODES.includes(c) ? c : 'en'; };
  const loc = (code) => K.LOCALES[code] || 'en-US';
  const L = (key, vars) => K.line(ui(), key, vars);

  let book = load();
  let session = null;   // { kind, … }
  let starting = false; // una sesión se está armando (la IA contesta)
  let pending = null;   // { project, until }: la propuesta de proyecto espera tu «sí»
  let seq = 0;

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(K.KEY); } catch { raw = null; }
    return K.normalizeBook(raw ?? K.emptyBook());
  }
  function save() { try { localStorage.setItem(K.KEY, JSON.stringify(book)); window.dispatchEvent?.(new Event('capri:school')); } catch { /* el libro queda en memoria */ } }

  // su voz, en voz alta (aquí se dice todo: lo que sale con quiet no lo vuelve a decir nadie)
  const speak = (text, code = ui()) => { if (text) send('voice:say', { id: `school-${now()}-${++seq}`, kind: 'answer', text, lang: loc(code) }); };
  function speakWait(text, code = ui()) {
    if (!text) return Promise.resolve();
    const id = `school-${now()}-${++seq}`;
    return new Promise((resolve) => {
      let off = () => {};
      let guard = null;
      const done = () => { off(); if (guard) timer.clear(guard); resolve(); };
      off = on('voice:event', (e = {}) => { if (e.id === id && VOICE_DONE.includes(e.state)) done(); });
      guard = timer.after(done, VOICE_WAIT_MS);
      send('voice:say', { id, kind: 'answer', text, lang: loc(code) });
    });
  }
  const show = (line, face = 'smug') => {
    const d = window.dev;
    if (line && d && !d.chat?.open) d.panel?.say({ kind: 'info', face, line, quote: '', hold: Math.max(5000, line.length * 55) });
  };
  // dicho por ella, y devuelto para que listen.js / appchat.js lo muestren sin decirlo otra vez
  const quiet = (text, face = 'smug', spoken = text) => { speak(spoken); return { line: text, face, private: true, quiet: true }; };
  const arm = () => { call('practice:listen', { ms: MIC_MS, lang: loc(ui()) }).catch(() => {}); };
  const release = () => { call('practice:listen', { ms: 0 }).catch(() => {}); };

  // su IA, como la pide callmode.js (nunca chat.remember: nada de esto va al historial del chat)
  async function askAI(messages) {
    if (deps.ai) return deps.ai(messages);
    const st = await Promise.resolve().then(() => window.host?.chatStatus?.()).catch(() => null);
    if (!st?.ok) return { ok: false, text: '' };
    let guard = null;
    const wait = new Promise((r) => { guard = timer.after(() => r({ ok: false }), AI_WAIT_MS); });
    const ask = new Promise((r) => r(window.host.chatSend({ id: now(), messages }))).catch(() => ({ ok: false }));
    const res = await Promise.race([ask, wait]);
    timer.clear(guard);
    return res?.ok ? { ok: true, text: String(res.text || '') } : { ok: false, text: '' };
  }
  const aiReady = async () => { const st = await Promise.resolve().then(() => window.host?.chatStatus?.()).catch(() => null); return Boolean(st?.ok); };
  const persona = () => window.dev?.chat?.persona?.() || '';

  // ---------------------------------------------------------------- sesiones
  function begin(s) {
    session = s;
    starting = false;
    s.startedAt = now();
    s.lastAt = s.startedAt;
    s.asked = false;
    s.handle = timer.every(tick, 1000);
    window.capriPracticing = true; // (como practice.js) sin avisos de iniciativa ni modo llamada encima
  }
  function drop() {
    const s = session;
    session = null;
    starting = false;
    if (s) timer.clear(s.handle);
    window.capriPracticing = Boolean(window.dev?.practice?.active);
    release();
  }

  function tick() {
    const s = session;
    if (!s) return;
    const t = now();
    const quietFor = t - s.lastAt;
    if (s.kind === 'rehearse') {
      if (t - s.startedAt >= K.LIMITS.REHEARSE_MS || (s.pieces > 0 && quietFor >= K.LIMITS.IDLE_MS)) { finishRehearse(s); return; }
      if (!s.pieces && quietFor >= K.LIMITS.IDLE_MS * 2) { drop(); show(L('ended'), 'aside'); }
      return;
    }
    if (t - s.startedAt >= K.LIMITS.SESSION_MS || quietFor >= K.LIMITS.IDLE_MS * 2) { endAny(s, true); return; }
    if (quietFor >= K.LIMITS.IDLE_MS && !s.asked) {
      s.asked = true;
      const line = L('stillThere');
      show(line, 'look');
      speak(line);
    }
  }
  function endAny(s, silent = false) {
    if (s.kind === 'cards') return finishCards(s, true, silent);
    if (s.kind === 'interview') return finishInterview(s, silent);
    if (s.kind === 'rehearse') return finishRehearse(s);
    drop();
    return L('ended');
  }

  // ---------------------------------------------------------------- 1. tarjetas
  async function makeCards(want) {
    const code = ui();
    let src = null;
    let name = '';
    if (want.source === 'doc') src = source.doc();
    else if (want.source === 'notes') src = source.notes();
    else if (want.source === 'any' && !want.topic) src = source.doc() || source.notes();
    if (src) name = src.name;
    else if (want.topic) name = want.topic;
    if (!src && !want.topic) return quiet(L('needSource'), 'look');
    if (!(await aiReady())) return quiet(L('noAi'), 'aside');
    const res = await askAI(K.cardMessages({ source: src ? src.text : '', topic: want.topic, n: want.n, language: LANG_NAME[code] }));
    const got = res.ok ? K.parseCards_(res.text) : { ok: false };
    if (!got.ok) return quiet(L('makeFail'), 'aside');
    const deckName = (got.name || name || L('deckDefault')).slice(0, 60);
    book = K.addDeck(book, { name: deckName, cards: got.cards, lang: code }, now());
    save();
    return quiet(L('made', { n: got.cards.length, name: deckName }), 'laugh');
  }

  function startCards() {
    const code = ui();
    const deck = K.pickDeck(book, now());
    if (!deck) return quiet(L('noDeck'), 'look');
    const due = K.dueCards(deck, now());
    if (!due.length) return quiet(L('noneDue'), 'smug');
    const s = { kind: 'cards', deck: deck.id, name: deck.name, queue: due.map((c) => c.id), idx: 0, results: [], current: null };
    begin(s);
    const startLine = L('reviewStart', { n: due.length, name: deck.name });
    (async () => {
      await speakWait(startLine, code);
      if (session !== s) return;
      await askCard(s);
    })();
    return { line: startLine, face: 'smug', private: true, quiet: true };
  }
  const cardOf = (s) => book.decks.find((d) => d.id === s.deck)?.cards.find((c) => c.id === s.queue[s.idx]) || null;
  async function askCard(s) {
    const card = cardOf(s);
    if (!card) { finishCards(s, false); return; }
    s.current = card;
    const line = L('cardQ', { i: s.idx + 1, n: s.queue.length, q: card.q });
    show(line, 'look');
    await speakWait(line);
    if (session === s) { s.lastAt = now(); arm(); }
  }
  function finishCards(s, manual, silent = false) {
    const c = s.results.filter((r) => r.ok).length;
    const t = s.results.length;
    drop();
    const line = manual && t < s.queue.length ? L('reviewExit', { c, t }) : L('reviewEnd', { c, t });
    if (!silent) { show(line, c === t ? 'laugh' : 'smug'); speak(line); } else show(line, 'aside');
    return line;
  }
  async function cardTurn(s, said) {
    const card = s.current;
    if (!card) return quiet('', 'look');
    if (K.wantsStop(said)) return quiet(finishCards(s, true), 'smug', '');
    if (K.wantsRepeat(said)) { speak(card.q); arm(); return { line: '', face: 'look', private: true, quiet: true }; }
    s.lastAt = now();
    s.asked = false;
    let ok;
    if (K.wantsSkip(said)) ok = false;
    else {
      const g = K.judgeCard(card, said);
      if (g.decided) ok = g.ok;
      else {
        const res = await askAI(K.judgeMessages(card, said, LANG_NAME[ui()]));
        ok = (res.ok ? K.parseJudged(res.text) : null) ?? false;
      }
    }
    if (session !== s) return { line: '', face: 'look', private: true, quiet: true };
    book = K.gradeCard(book, s.deck, card.id, ok, now());
    save();
    s.results.push({ id: card.id, ok });
    s.idx += 1;
    const fb = ok ? L('right') : L('wrong', { a: card.a });
    s.current = null;
    if (s.idx >= s.queue.length) {
      const end = finishCards(s, false, true);
      const all = `${fb} ${end}`;
      speak(all);
      return { line: all, face: ok ? 'laugh' : 'smug', private: true, quiet: true };
    }
    show(fb, ok ? 'laugh' : 'look');
    (async () => { await speakWait(fb); if (session === s) await askCard(s); })();
    return { line: fb, face: ok ? 'laugh' : 'look', private: true, quiet: true };
  }

  // ---------------------------------------------------------------- 3. ensayo
  function startRehearse(want) {
    const s = { kind: 'rehearse', minutes: want.minutes || 0, text: '', pieces: 0, first: 0 };
    begin(s);
    const line = L('rStart', { t: want.minutes ? L('rTarget', { m: want.minutes }) : '' });
    (async () => {
      await speakWait(line);
      if (session !== s) return;
      s.startedAt = now();
      s.lastAt = s.startedAt;
      arm();
    })();
    return { line, face: 'smug', private: true, quiet: true };
  }
  function finishRehearse(s) {
    if (session !== s) return '';
    const lastAt = s.lastAt;
    const sec = Math.max(1, Math.round((lastAt - s.startedAt) / 1000));
    const a = K.analyzeTalk({ text: s.text, sec, ui: ui(), minutes: s.minutes });
    const prev = book.rehearsals.length ? book.rehearsals[book.rehearsals.length - 1].fillers : null;
    drop();
    if (a.words >= 8) {
      book = { ...book, rehearsals: [...book.rehearsals, { at: now(), sec: a.sec, words: a.words, wpm: a.wpm, fillers: a.fillers }].slice(-K.LIMITS.REHEARSALS) };
      save();
    }
    const line = K.reportText(ui(), a, { minutes: s.minutes, prev });
    show(line, a.fillers > 4 ? 'look' : 'laugh');
    speak(line);
    return line;
  }
  function rehearseTurn(s, said) {
    if (K.rehearseDone(said) || K.wantsStop(said)) { finishRehearse(s); return { line: '', face: 'smug', private: true, quiet: true }; }
    s.text += ` ${said}`;
    s.pieces += 1;
    s.lastAt = now();
    arm(); // a seguir escuchando: no se dice nada hasta el final
    return { line: '', face: 'look', private: true, quiet: true };
  }

  // ---------------------------------------------------------------- 4. entrevista
  const messagesFor = (s, note) => [{ role: 'system', content: [persona(), note].filter(Boolean).join('\n\n') }, ...s.history.slice(-TURNS_KEPT)];
  async function startInterview(want) {
    if (!(await aiReady())) return quiet(L('noAi'), 'aside');
    const s = { kind: 'interview', role: want.role || '', history: [], turns: 0, working: false };
    const note = K.interviewNote({ role: s.role, language: LANG_NAME[ui()], first: true });
    const res = await askAI([{ role: 'system', content: [persona(), note].filter(Boolean).join('\n\n') }, { role: 'user', content: '(start)' }]);
    const q = res.ok ? clean(res.text) : '';
    if (!q) return quiet(L('iFail'), 'aside');
    begin(s);
    s.history.push({ role: 'assistant', content: q });
    const head = L('iStart', { r: s.role ? L('iRole', { r: s.role }) : '', n: K.LIMITS.INTERVIEW_N });
    (async () => { await speakWait(head); if (session !== s) return; await speakWait(q); if (session === s) { s.lastAt = now(); arm(); } })();
    return { line: `${head}\n\n${q}`, face: 'smug', private: true, quiet: true };
  }
  const clean = (t) => K.norm(t) ? String(t).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[*_#`]/g, '').trim() : '';
  async function interviewTurn(s, said) {
    if (K.wantsStop(said)) return quiet(finishInterview(s, false), 'smug', '');
    if (s.working) return { line: '', face: 'look', private: true, quiet: true };
    s.working = true;
    s.lastAt = now();
    s.asked = false;
    s.history.push({ role: 'user', content: String(said).slice(0, 800) });
    s.turns += 1;
    try {
      if (s.turns >= K.LIMITS.INTERVIEW_N) return await feedback(s);
      const res = await askAI(messagesFor(s, K.interviewNote({ role: s.role, language: LANG_NAME[ui()], turns: s.turns })));
      if (session !== s) return { line: '', face: 'look', private: true, quiet: true };
      const q = res.ok ? clean(res.text) : '';
      if (!q) { drop(); return quiet(L('iFail'), 'aside'); }
      s.history.push({ role: 'assistant', content: q });
      show(q, 'smug');
      (async () => { await speakWait(q); if (session === s) { s.lastAt = now(); arm(); } })();
      return { line: q, face: 'smug', private: true, quiet: true };
    } finally { s.working = false; }
  }
  async function feedback(s) {
    const res = await askAI(messagesFor(s, K.interviewNote({ role: s.role, language: LANG_NAME[ui()], finish: true })));
    const fb = res.ok ? K.parseFeedback(res.text) : { text: '', score: 0 };
    if (session !== s) return { line: '', face: 'look', private: true, quiet: true };
    drop();
    book = { ...book, interviews: [...book.interviews, { at: now(), role: s.role, turns: s.turns, score: fb.score }].slice(-K.LIMITS.INTERVIEWS) };
    save();
    const out = fb.text ? `${L('iEnd')}\n${fb.text}` : L('iFail');
    speak(fb.text ? `${L('iEnd')} ${fb.text.replace(/^[+-]\s*/gm, '')}` : out);
    return { line: out, face: 'smug', private: true, quiet: true };
  }
  function finishInterview(s, silent) {
    drop();
    if (s.turns) { book = { ...book, interviews: [...book.interviews, { at: now(), role: s.role, turns: s.turns, score: 0 }].slice(-K.LIMITS.INTERVIEWS) }; save(); }
    const line = L('ended');
    if (!silent) speak(line); else show(line, 'aside');
    return line;
  }

  // ---------------------------------------------------------------- 5. proyectos
  async function planProject(want) {
    if (!want.goal) return quiet(L('pNeed'), 'look');
    if (!(await aiReady())) return quiet(L('noAi'), 'aside');
    const res = await askAI(K.projectMessages({ goal: want.goal, due: want.due, now: now(), language: LANG_NAME[ui()] }));
    const got = res.ok ? K.parseSteps(res.text) : { ok: false };
    if (!got.ok) return quiet(L('pFail'), 'aside');
    const project = K.makeProject({ title: got.title || want.goal, steps: got.steps, due: want.due }, now());
    pending = { project, until: now() + K.LIMITS.PENDING_MS };
    const text = K.proposalText(ui(), project);
    return quiet(text, 'smug', `${L('pHead', { t: project.title })} ${project.steps.length}. ${L('pAsk')}`);
  }
  function answerPending(said) {
    const yn = yesNo(said);
    if (!yn) return null;
    const p = pending;
    pending = null;
    if (yn === 'no') return quiet(L('pNo'), 'smug');
    book = K.addProject(book, p.project);
    save();
    try {
      addEvents(p.project.steps.map((s) => ({ title: `${p.project.title}: ${s.text}`, at: s.due, allDay: true, src: 'own' })));
    } catch { /* el proyecto queda guardado aunque la agenda no */ }
    return quiet(L('pSaved', { n: p.project.steps.length }), 'laugh');
  }
  function projectStatusLine() {
    const p = K.activeProject(book);
    return p ? quiet(K.statusText(ui(), p), 'smug') : quiet(L('pNone'), 'look');
  }
  function markDone(n) {
    const p = K.activeProject(book);
    if (!p) return quiet(L('pNone'), 'look');
    const r = K.markStep(book, p.id, n);
    if (!r.step) return quiet(L('pNoStep'), 'look');
    book = r.book;
    save();
    const now2 = book.projects.find((x) => x.id === p.id);
    const prog = K.progressOf(now2);
    return quiet(prog.next ? L('pMarked', { text: r.step.text, d: prog.done, n: prog.total }) : K.statusText(ui(), now2), 'laugh');
  }

  // ---------------------------------------------------------------- 2. tutora
  function setTutor(on_) {
    book = { ...book, tutorUntil: on_ ? now() + K.LIMITS.TUTOR_MS : 0 };
    save();
    return quiet(L(on_ ? 'tutorOn' : 'tutorOff'), 'smug');
  }

  // ---------------------------------------------------------------- lo que se le pregunta
  const wasLocked = () => lockedLine();
  function handleSession(said, voice) {
    const s = session;
    if (s.kind === 'cards') return cardTurn(s, said);
    if (s.kind === 'rehearse') return Promise.resolve(rehearseTurn(s, said));
    return interviewTurn(s, said);
  }
  const wantsAny = (t) => K.schoolWants(t, now());

  return {
    get active() { return Boolean(session); },
    get kind() { return session?.kind || null; },
    get pendingProject() { return Boolean(pending && pending.until > now()); },
    due: () => K.dueCount(book, now()),
    wants: (t) => Boolean(wantsAny(String(t || ''))),
    book: () => book,
    reload: () => { book = load(); },

    /** asks.js (extraAsk, tras practice): lo que se entiende de la escuela. null para todo lo demás. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text) return null;
      if (pending && pending.until <= now()) pending = null;
      // la propuesta de proyecto espera tu «sí» (90 s); cualquier otra cosa la deja ahí hasta que venza
      if (pending) {
        if (wasLocked()) { pending = null; } else { const a = answerPending(text); if (a) return a; }
      }
      if (session) {
        if (wasLocked()) { endAny(session, true); return { line: L('locked'), face: 'aside', private: true, quiet: true }; }
        // en el chat escrito: lo que escribes es tu respuesta (por voz lo recibe heard antes)
        return { line: '…', face: 'look', private: true, quiet: true, later: handleSession(text, false).then((r) => r.line || '…') };
      }
      const cards = K.parseCards(text);
      const tutor = cards ? null : K.parseTutor(text);
      const rehearse = cards || tutor ? null : K.parseRehearse(text);
      const interview = cards || tutor || rehearse ? null : K.parseInterview(text);
      const project = cards || tutor || rehearse || interview ? null : K.parseProject(text, now());
      const status = cards || tutor || rehearse || interview || project ? false : K.projectStatus(text);
      const done = cards || tutor || rehearse || interview || project || status ? null : K.stepDone(text);
      if (!cards && !tutor && !rehearse && !interview && !project && !status && done === null) return null;
      const block = wasLocked();
      if (block) return { line: block, face: 'aside', private: true, quiet: true };
      const needsSession = rehearse || interview || (cards && cards.kind === 'review');
      if (needsSession && (session || starting)) return quiet(L('busy'), 'aside');
      if (tutor) return setTutor(tutor === 'on');
      if (status) return projectStatusLine();
      if (done !== null) return markDone(done);
      if (cards) {
        if (cards.kind === 'forget') { book = K.removeDecks(book); save(); return quiet(L('forgot'), 'smug'); }
        if (cards.kind === 'status') {
          const n = K.dueCount(book, now());
          return quiet(n ? L('status', { n, d: book.decks.length }) : (book.decks.length ? L('noneDue') : L('noDeck')), 'smug');
        }
        if (cards.kind === 'make') { starting = true; return { line: '…', face: 'look', private: true, quiet: true, later: makeCards(cards).then((r) => { starting = false; return r.line; }, () => { starting = false; return L('makeFail'); }) }; }
        return startCards();
      }
      if (rehearse) return startRehearse(rehearse);
      if (interview) { starting = true; return { line: '…', face: 'look', private: true, quiet: true, later: startInterview(interview).then((r) => { starting = false; return r.line; }, () => { starting = false; return L('iFail'); }) }; }
      return { line: '…', face: 'look', private: true, quiet: true, later: planProject(project).then((r) => r.line, () => L('pFail')) };
    },

    /** listen.js (tras dev.practice): mientras corre una sesión, lo que dices es suyo. null si no hay sesión. */
    async heard(text) {
      const s = session;
      if (!s) return null;
      const t = String(text || '').trim();
      if (wasLocked()) { endAny(s, true); return { line: L('locked'), face: 'aside', private: true, quiet: true }; }
      if (!t) return { line: '', face: 'look', private: true, quiet: true };
      return handleSession(t, true);
    },

    /** appchat.js / share.js: la nota de tutora para este mensaje (vacía si el modo no está puesto). */
    tutor(text = '', { image = false } = {}) {
      if (!K.tutorOn(book, now())) return '';
      return K.tutorNote({ giveUp: K.gaveUp(text), image });
    },
    tutorActive: () => K.tutorOn(book, now()),
  };
}

/** host.js: la escuela y lo que la pantalla le pide (localStorage «capri.school.req»: { text } como si lo dijeras). */
export function initSchool({ lang }) {
  const s = school({ lang });
  const fromPage = (raw) => {
    let req = null;
    try { req = JSON.parse(raw); } catch { return; }
    const text = String(req?.text || '').slice(0, 200);
    if (!text) return;
    const r = s.ask(text);
    if (r?.later) r.later.then((line) => { if (line && line !== '…') window.dev?.panel?.say({ kind: 'info', face: 'smug', line, quote: '', hold: Math.max(5000, line.length * 55) }); });
  };
  globalThis.addEventListener?.('storage', (e) => {
    if (e?.key !== K.REQ_KEY || !e.newValue) return;
    try { globalThis.localStorage?.removeItem(K.REQ_KEY); } catch { /* nada */ }
    fromPage(e.newValue);
  });
  globalThis.document?.addEventListener?.('visibilitychange', () => {
    if (globalThis.document.hidden) return;
    const raw = globalThis.localStorage?.getItem?.(K.REQ_KEY);
    if (raw) { globalThis.localStorage.removeItem(K.REQ_KEY); fromPage(raw); }
  });
  globalThis.addEventListener?.('storage', (e) => { if (e?.key === K.KEY) s.reload(); });
  return s;
}
