// «Cocinar juntas» y «¿Qué cocino?» (1.18): she cooks with you, hands free. She builds or reads the recipe, says one step at a time,
// waits for your «siguiente», counts the times and, from what is in your fridge, proposes three dishes.
//   - Understanding what you say is local (cook-core.js, 9 languages). Her AI is asked only for the recipe or the three dishes, as
//     plain JSON that is checked; a web page or a paste is wrapped as DATA and never obeyed.
//   - The mic stays open without her name while you cook (the same hands-free ears as «practicar idiomas»: practice:listen). What
//     is not a cooking word is ignored, never answered, never kept.
//   - Everything stays on this device: the session (localStorage «capri.cook.live», for the page «Cocina») and the last 8 recipes
//     («capri.cook»). Nothing goes to the chat, her memory or the account. The shopping list changes only on your «sí».
//   cookMode({ lang, now, deps }) → { active, ask(said), heard(text), wants(text), fromChat(text), start(recipe), stop() }   (window.dev.cook)
// deps (the tests give their own): timer {after, every, clear}, store, say(text, face, code), askAI(prompt), readPage(url), mic(ms),
// chatOk(), addToList(items), lock(), link(text).

import { send, call } from './native.js';
import * as K from './cook-core.js';
import { line, LOCALES, LANGS } from './cook-text.js';
import { parseClock } from './clock-core.js';
import { firstLink, allowedUrl, verdict } from './page-core.js';
import { lockedLine } from './lock.js';
import { load as loadLists, save as saveLists } from './lists.js';
import { addItems, defaultName, DEFAULT_KEY } from './lists-core.js';

export const LIVE_KEY = 'capri.cook.live';
export const REQ_KEY = 'capri.cook.req';
const MIC_MS = 55000;      // her ears are asked again every 45 s while you cook
const AI_WAIT_MS = 45000;
const CHOOSE_MS = 3 * 60000; // the three dishes wait for your answer for 3 minutes
const ARM_MS = 2 * 60000;    // «cocinemos» alone waits for the dish or recipe for 2 minutes
const MAX_COOK_MS = 6 * 3600000;
const REAL_TIMER = { after: (fn, ms) => setTimeout(fn, ms), every: (fn, ms) => setInterval(fn, ms), clear: (h) => { clearTimeout(h); clearInterval(h); } };

export function cookMode({ lang, now = () => Date.now(), deps = {} } = {}) {
  const timer = deps.timer || REAL_TIMER;
  const store = deps.store || (typeof localStorage !== 'undefined' ? localStorage : null);
  const dev = () => (typeof window !== 'undefined' ? window.dev : null);
  const L = () => { const c = String(typeof lang === 'function' ? lang() : lang || 'en').slice(0, 2); return LANGS.includes(c) ? c : 'en'; };
  const t = (key, vars) => line(L(), key, vars);

  let recipe = null;      // { title, minutes, ingredients, steps: [{ text, secs }] }
  let i = -1;             // -1: before the first step
  let startedAt = 0;
  let timers = [];        // [{ id, step, secs, end }]
  let pending = null;     // { type: 'timer', step, secs } | { type: 'list', items }
  let armed = null;       // { type: 'recipe' | 'fridge', until }
  let choose = null;      // { items, list: [{ title, minutes, missing, id? }], until }
  let working = '';       // «Armando la receta…» while her AI works
  let lastLine = '';
  let ticking = 0;
  let micTimer = 0;
  let seq = 0;

  // ---------- what she does: say it, show it, keep the page's picture of it ----------
  const lockLine = () => (deps.lock ? deps.lock() : lockedLine());
  function say(text, face = 'smug') {
    if (!text) return;
    lastLine = text;
    if (deps.say) deps.say(text, face, LOCALES[L()]);
    else {
      const d = dev();
      if (d && !d.chat?.open) d.panel?.say({ kind: 'info', face, line: text, quote: '', hold: Math.max(5000, text.length * 55) });
      send('voice:say', { id: `cook-${now()}-${++seq}`, kind: 'answer', text, lang: LOCALES[L()] });
    }
    publish();
  }
  function publish() {
    if (!store) return;
    const phase = recipe ? 'cook' : choose ? 'choose' : working ? 'working' : armed ? 'ask' : 'idle';
    if (phase === 'idle' && !lastLine) { try { store.removeItem(LIVE_KEY); } catch { /* nothing kept */ } return; }
    const live = {
      v: 1, phase, at: now(), note: lastLine.slice(0, 400), working,
      title: recipe?.title || '', i, n: recipe?.steps.length || 0,
      ingredients: recipe?.ingredients || [], steps: recipe ? recipe.steps.map((s) => ({ text: s.text, secs: s.secs })) : [],
      timers: timers.map((x) => ({ id: x.id, step: x.step, secs: x.secs, end: x.end })),
      offer: pending?.type === 'timer' ? pending.secs : 0,
      choose: choose ? choose.list.map((d) => ({ title: d.title, minutes: d.minutes, missing: d.missing })) : [],
      missing: pending?.type === 'list' ? pending.items : [],
    };
    try { store.setItem(LIVE_KEY, JSON.stringify(live)); } catch { /* the page just won't see it */ }
  }
  const idleSoon = () => { if (!recipe && !choose && !working && !armed) { lastLine = ''; publish(); } };

  // ---------- her ears while you cook (no name needed) ----------
  const wantMic = () => Boolean(recipe || choose || armed);
  function micNow() {
    if (!wantMic() || (typeof window !== 'undefined' && window.capriPracticing)) return;
    if (deps.mic) deps.mic(MIC_MS); else call('practice:listen', { ms: MIC_MS, lang: '' }).catch(() => {});
  }
  function micOn() {
    micNow();
    if (!micTimer) micTimer = timer.every(() => { if (wantMic()) micNow(); else micOff(); }, 45000);
  }
  function micOff() {
    if (micTimer) { timer.clear(micTimer); micTimer = 0; }
    if (!wantMic()) { if (deps.mic) deps.mic(0); else call('practice:listen', { ms: 0 }).catch(() => {}); }
  }

  // ---------- her AI (only for the recipe or the dishes; always checked) ----------
  async function chatOk() {
    if (deps.chatOk) return deps.chatOk();
    const st = await Promise.resolve().then(() => window.host?.chatStatus?.()).catch(() => null);
    return Boolean(st?.ok);
  }
  async function askAI(prompt) {
    if (deps.askAI) return deps.askAI(prompt);
    let guard = null;
    const wait = new Promise((r) => { guard = timer.after(() => r({ ok: false }), AI_WAIT_MS); });
    const go = new Promise((r) => r(window.host.chatSend({ id: now(), messages: [{ role: 'system', content: `${K.SYSTEM} ${dev()?.chat?.languageNote?.() || ''}`.trim() }, { role: 'user', content: prompt }] }))).catch(() => ({ ok: false }));
    const res = await Promise.race([go, wait]);
    timer.clear(guard);
    return res?.ok ? { ok: true, text: String(res.text || '') } : { ok: false, text: '' };
  }
  const langNote = () => dev()?.chat?.languageNote?.() || '';
  async function readPage(url) {
    if (deps.readPage) return deps.readPage(url);
    const u = allowedUrl(url);
    if (!u) return { ok: false };
    const res = await call('page:read', { url: u.toString() }).catch(() => ({ ok: false }));
    const v = verdict(res);
    return v.ok ? { ok: true, text: v.text } : { ok: false };
  }

  // ---------- the recipe: from a dish, a link or a paste ----------
  async function recipeFromDish(dish, have = [], id = '') {
    if (await chatOk()) {
      const r = await askAI(K.recipePrompt({ dish, have, language: langNote() }));
      const rec = r.ok ? K.parseRecipeReply(r.text, L()) : null;
      if (rec) return { recipe: rec };
    }
    const local = K.catalogRecipe(id || dish, L());
    if (local) return { recipe: local, offline: true };
    return { error: (await chatOk()) ? 'noRecipe' : 'noAi' };
  }
  async function recipeFromText(text) {
    const u = firstLink(text);
    let body = text;
    if (u) {
      working = t('reading'); publish();
      const page = await readPage(u);
      if (!page.ok) return { error: 'noRecipe' };
      body = page.text;
    }
    const direct = u ? null : K.parseRecipeText(body, L());
    if (direct) return { recipe: direct };
    if (await chatOk()) {
      const r = await askAI(K.recipePrompt({ text: body, language: langNote() }));
      const rec = r.ok ? K.parseRecipeReply(r.text, L()) : null;
      if (rec) return { recipe: rec };
      return { error: 'noRecipe' };
    }
    const local = K.parseRecipeText(body, L());
    return local ? { recipe: local } : { error: u ? 'noAi' : 'noRecipe' };
  }

  // ---------- a session ----------
  function remember(rec) {
    if (!store) return;
    try { store.setItem(K.KEY, JSON.stringify(K.remember(K.readBook(store.getItem(K.KEY)), rec, now()))); } catch { /* the book is optional */ }
  }
  function begin(rec, missing = []) {
    recipe = rec; i = -1; timers = []; pending = null; armed = null; choose = null; working = ''; startedAt = now();
    if (typeof window !== 'undefined') window.capriCooking = true;
    remember(rec);
    if (!ticking) ticking = timer.every(tick, 1000);
    micOn();
    let out = t('ready', { title: rec.title, ing: rec.ingredients.length, steps: rec.steps.length });
    if (missing.length) { pending = { type: 'list', items: missing }; out += ` ${t('missing', { list: missing.join(', ') })}`; }
    publish();
    return out;
  }
  function stop(done = false) {
    const title = recipe?.title || '';
    recipe = null; i = -1; timers = []; pending = null; armed = null; choose = null; working = '';
    if (ticking) { timer.clear(ticking); ticking = 0; }
    if (typeof window !== 'undefined') window.capriCooking = false;
    micOff();
    const out = done ? t('finished', { title }) : t('stop');
    lastLine = '';
    try { store?.removeItem(LIVE_KEY); } catch { /* nothing kept */ }
    return out;
  }
  function tick() {
    if (!recipe) return;
    if (now() - startedAt > MAX_COOK_MS) { say(stop(), 'calm'); return; }
    const due = timers.filter((x) => x.end <= now());
    if (due.length) {
      timers = timers.filter((x) => x.end > now());
      for (const x of due) say(t('timerDone', { dur: K.durLabel(x.secs), i: x.step + 1 }), 'surprised');
    }
    if (choose && choose.until < now()) { choose = null; micOff(); idleSoon(); }
    if (armed && armed.until < now()) { armed = null; micOff(); idleSoon(); }
  }

  function stepLine(k) {
    const n = recipe.steps.length;
    const s = recipe.steps[k];
    let out = t(k === n - 1 && n > 1 ? 'last' : 'step', { i: k + 1, n, text: s.text });
    pending = null;
    if (s.secs >= 30 && !timers.some((x) => x.step === k)) { pending = { type: 'timer', step: k, secs: s.secs }; out += ` ${t('timerOffer', { dur: K.durLabel(s.secs) })}`; }
    return out;
  }
  function addTimer(secs, step) {
    timers.push({ id: `t${now()}-${++seq}`, step, secs, end: now() + secs * 1000 });
    pending = null;
    return t('timerSet', { dur: K.durLabel(secs) });
  }
  const leftLine = () => (timers.length
    ? t('timerLeft', { left: timers.map((x) => `${K.durLabel(Math.max(1, Math.round((x.end - now()) / 1000)))}${timers.length > 1 ? ` (${x.step + 1})` : ''}`).join(', ') })
    : t('noTimers'));

  /** One cooking word, done: { line, face }. */
  async function run(op, n = 0, text = '') {
    if (!recipe) return { line: t('noSession'), face: 'aside' };
    const total = recipe.steps.length;
    if (op === 'next') {
      if (i >= total - 1) return { line: stop(true), face: 'laugh' };
      i += 1;
      return { line: stepLine(i), face: 'smug' };
    }
    if (op === 'back') {
      if (i <= 0) { i = Math.max(i, 0); return { line: i < 0 ? t('first') : `${t('first')} ${stepLine(0)}`, face: 'smug' }; }
      i -= 1;
      return { line: stepLine(i), face: 'smug' };
    }
    if (op === 'repeat') return { line: i < 0 ? t('ings', { list: recipe.ingredients.join(', ') }) : stepLine(i), face: 'smug' };
    if (op === 'ingredients') return { line: recipe.ingredients.length ? t('ings', { list: recipe.ingredients.join(', ') }) : t('okay'), face: 'smug' };
    if (op === 'goto') {
      if (n < 1 || n > total) return { line: t('noStep', { i: n, n: total }), face: 'aside' };
      i = n - 1;
      return { line: stepLine(i), face: 'smug' };
    }
    if (op === 'progress') return { line: i < 0 ? t('ready', { title: recipe.title, ing: recipe.ingredients.length, steps: total }) : t('progress', { i: i + 1, n: total }), face: 'smug' };
    if (op === 'left') return { line: leftLine(), face: 'smug' };
    if (op === 'timer') {
      const clock = text ? parseClock(text) : null;
      if (clock?.kind === 'timer') return { line: addTimer(clock.seconds, Math.max(i, 0)), face: 'smug' };
      const s = i >= 0 ? recipe.steps[i] : null;
      if (pending?.type === 'timer') return { line: addTimer(pending.secs, pending.step), face: 'smug' };
      if (s?.secs >= 10) return { line: addTimer(s.secs, i), face: 'smug' };
      return { line: t('noTime'), face: 'aside' };
    }
    if (op === 'stop') return { line: stop(false), face: 'calm' };
    return { line: '', face: 'smug' };
  }

  // «sí» / «no» to what she offered (a timer, the shopping list)
  function answerPending(yn) {
    const p = pending;
    pending = null;
    if (!p) return null;
    if (p.type === 'timer') return yn === 'yes' ? { line: addTimer(p.secs, p.step), face: 'smug' } : { line: t('okay'), face: 'smug' };
    if (p.type === 'list') {
      if (yn !== 'yes') return { line: t('listSkip'), face: 'smug' };
      const ok = (deps.addToList || addToShopping)(p.items);
      return { line: ok ? t('listAdded', { list: p.items.join(', ') }) : t('listSkip'), face: 'smug' };
    }
    return null;
  }
  function addToShopping(items) {
    try {
      const res = addItems(loadLists(), { key: DEFAULT_KEY, name: defaultName(L()) }, items, now());
      if (res.fullLists || !res.added.length && !res.there.length) return false;
      saveLists(res.book);
      return true;
    } catch { return false; }
  }

  // ---------- starting ----------
  async function startRecipe(res, missing = []) {
    working = ''; armed = null;
    if (res.error) { publish(); idleSoon(); return { line: t(res.error), face: 'aside' }; }
    const out = begin(res.recipe, missing);
    return { line: res.offline ? `${t('offline')} ${out}` : out, face: 'smug' };
  }
  async function startDish(dish, have = [], id = '') {
    working = t('looking', { dish }); armed = null; publish();
    return startRecipe(await recipeFromDish(dish, have, id));
  }
  async function startText(text) {
    working = t('reading'); armed = null; publish();
    return startRecipe(await recipeFromText(text));
  }
  function armRecipe() {
    armed = { type: 'recipe', until: now() + ARM_MS };
    if (!ticking) ticking = timer.every(tick, 1000);
    micOn();
    lastLine = t('ask'); publish();
    return { line: t('ask'), face: 'smug' };
  }
  function armFridge() {
    armed = { type: 'fridge', until: now() + ARM_MS };
    if (!ticking) ticking = timer.every(tick, 1000);
    micOn();
    lastLine = t('fridgeAsk'); publish();
    return { line: t('fridgeAsk'), face: 'smug' };
  }
  async function propose(items) {
    armed = null;
    working = t('fridgeWorking'); publish();
    let list = [];
    if (await chatOk()) {
      const r = await askAI(K.proposalsPrompt({ items, language: langNote() }));
      list = r.ok ? K.parseProposals(r.text) : [];
    }
    let offline = false;
    if (!list.length) { list = K.catalogFor(items, L()); offline = list.length > 0; }
    working = '';
    if (!list.length) { armed = { type: 'fridge', until: now() + ARM_MS }; lastLine = t('fridgeNone'); publish(); return { line: t('fridgeNone'), face: 'aside' }; }
    choose = { items, list, until: now() + CHOOSE_MS, offline };
    if (!ticking) ticking = timer.every(tick, 1000);
    micOn();
    const out = t('proposals', { list: K.proposalsList(list, L()) });
    lastLine = out; publish();
    return { line: offline && L() !== 'es' && L() !== 'en' ? out : out, face: 'smug' };
  }
  async function pick(n) {
    const c = choose;
    if (!c) return null;
    if (n === 0) { choose = null; micOff(); lastLine = ''; publish(); return { line: t('pickNone'), face: 'smug' }; }
    const d = c.list[n - 1];
    if (!d) return { line: t('pickBad'), face: 'aside' };
    choose = null;
    working = t('looking', { dish: d.title }); publish();
    const res = await recipeFromDish(d.title, c.items, d.id || '');
    return startRecipe(res, d.missing || []);
  }

  // ---------- what you said: understood here ----------
  /** null: not about cooking. Otherwise a function that does it (async) → { line, face }. */
  function route(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return null;
    const l = L();
    // 1. the three dishes wait for a pick
    if (choose && choose.until > now()) {
      const n = K.pickIndex(text, l);
      if (n !== null) return () => pick(n);
    }
    // 2. starting, and the fridge
    const st = K.parseStart(text, l);
    if (st) {
      return async () => {
        if (lockLine()) return { line: typeof lockLine() === 'string' ? lockLine() : '', face: 'aside' };
        if (recipe) return { line: t('already', { title: recipe.title }), face: 'aside' };
        if (st.kind === 'ask') {
          const link = firstLink(text);
          return link ? startText(text) : armRecipe();
        }
        return startDish(st.dish);
      };
    }
    const fr = K.parseFridge(text, l);
    if (fr) {
      return async () => {
        if (lockLine()) return { line: typeof lockLine() === 'string' ? lockLine() : '', face: 'aside' };
        if (recipe) return { line: t('already', { title: recipe.title }), face: 'aside' };
        return fr.kind === 'ask' ? armFridge() : propose(fr.items);
      };
    }
    // 3. while she waits for the recipe or the fridge
    if (armed && armed.until > now() && !recipe) {
      if (armed.type === 'recipe') {
        const words = text.split(/\s+/).length;
        if (firstLink(text) || text.length > 200 || text.includes('\n')) return () => startText(text);
        if (words <= 8) return () => startDish(text.replace(/[.!?¿¡]+$/u, ''));
      } else if (armed.type === 'fridge') {
        const items = K.splitItems(text, l);
        if (items.length && text.split(/\s+/).length <= 40) return () => propose(items);
      }
    }
    // 4. a recipe pasted or shared with a link while she was not waiting is not hers: only «cocinemos…» starts it
    if (!recipe) return null;
    // 5. cooking words
    const clock = parseClock(text);
    if (clock?.kind === 'timer') return async () => run('timer', 0, text);
    const cmd = K.parseCommand(text, l);
    if (!cmd) return null;
    if (cmd.op === 'yes' || cmd.op === 'no') return pending ? async () => answerPending(cmd.op) : null;
    if (pending && (cmd.op === 'next' || cmd.op === 'back')) pending = null;
    return () => run(cmd.op, cmd.n || 0, text);
  }

  const asked = (act) => ({ line: '', face: 'smug', private: true, later: act().then((r) => r?.line || t('okay')) });

  return {
    get active() { return Boolean(recipe); },
    get busy() { return Boolean(recipe || choose || armed || working); },
    /** From asks.js / the routines: { line, later } for her answer, or null. */
    ask(said) {
      const act = route(said);
      return act ? asked(act) : null;
    },
    /** From the mic (listen.js `capri:heard`, before anything else): true when it was taken (it is answered here, or ignored). */
    heard(text) {
      const act = route(text);
      if (act) { act().then((r) => { if (r?.line) say(r.line, r.face); }).catch(() => {}); return true; }
      // cooking: what is not a cooking word and not said to her by name is the kitchen (the fan, the radio, you to someone else)
      if (recipe && !K.hasName(text)) return true;
      return false;
    },
    /** The Chat tab / a share: this text is for cooking (a start phrase, a recipe or link while she waits, a cooking word). */
    wants(text) { return Boolean(route(text)); },
    async fromChat(text) { const act = route(text); return act ? act() : null; },
    /** A recipe given directly (the page, tests): { title, minutes, ingredients, steps: [strings] } → her first line. */
    start(raw, missing = []) { const rec = K.normalizeRecipe(raw, L()); if (!rec) return ''; const out = begin(rec, missing); say(out); return out; },
    stop() { const out = stop(false); say(out, 'calm'); return out; },
    /** The page «Cocina» asked for something through «capri.cook.req». */
    fromPage(rawReq) {
      let q = null;
      try { q = JSON.parse(rawReq || 'null'); } catch { return null; }
      if (!q || typeof q !== 'object') return null;
      const text = String(q.text || '').slice(0, 9000);
      let act = null;
      if (q.op === 'start' && text) act = async () => (recipe ? { line: t('already', { title: recipe.title }), face: 'aside' } : firstLink(text) || text.length > 200 || text.includes('\n') ? startText(text) : startDish(text.slice(0, 60)));
      else if (q.op === 'again' && Array.isArray(q.steps)) act = async () => { const rec = K.normalizeRecipe({ title: q.title, minutes: q.minutes, ingredients: q.ingredients, steps: q.steps }, L()); return startRecipe(rec ? { recipe: rec } : { error: 'noRecipe' }); };
      else if (q.op === 'fridge' && text) act = async () => { const items = K.splitItems(text, L()); return items.length ? propose(items) : armFridge(); };
      else if (q.op === 'pick') act = () => pick(Number(q.n) || 0);
      else if (q.op === 'timer') act = () => run('timer', 0, '');
      else if (['next', 'back', 'repeat', 'stop', 'ingredients', 'left', 'progress'].includes(q.op)) act = () => run(q.op);
      else if (q.op === 'yes' || q.op === 'no') act = async () => answerPending(q.op) || { line: '', face: 'smug' };
      if (!act) return null;
      if (lockLine()) return null;
      act().then((r) => { if (r?.line) say(r.line, r.face); else publish(); }).catch(() => { working = ''; publish(); });
      return true;
    },
    state: () => ({ recipe, i, timers, pending, armed, choose, working }),
  };
}

/** Starts the mode and takes the page's requests (storage event, and when the app comes back to the front). */
export function initCook(opts) {
  const mode = cookMode(opts);
  const take = (raw) => { if (raw) { try { localStorage.removeItem(REQ_KEY); } catch { /* nothing */ } mode.fromPage(raw); } };
  globalThis.addEventListener?.('storage', (e) => { if (e?.key === REQ_KEY && e.newValue) take(e.newValue); });
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (!globalThis.document.hidden) take(globalThis.localStorage?.getItem?.(REQ_KEY)); });
  try { localStorage.removeItem(LIVE_KEY); } catch { /* nothing */ } // a session never survives the app closing
  return mode;
}
