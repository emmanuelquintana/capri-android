// (1.18.0, Emma: «automatizaciones con tu voz») Your own automations, kept on this phone (localStorage capri.automations) and run when
// the thing happens: headphones or the charger plugged in or out, the battery under a level, a time of day. "Capri, cuando conecte los
// audífonos, pon mi música"; then "pausa la automatización de los audífonos". The words are in automations-core.js; the page to edit
// them is automations.html. What an automation does is a routine (routines.js runByKey) or some steps (routines.js runSteps), so a step
// that sends, calls, deletes or buys still asks "¿lo hago?" first, every time. Nothing here needs a permission: the phone's events come
// from the app that is already on (battery:update, audio:headphones), and the clock is checked every 30 seconds while she is on.
import {
  parseCreate, parseAction, parseManage, matchAuto, describe, describeWhen, shouldFire, newAutomation, cleanAutomations,
  MAX_AUTOMATIONS, LINES, fill,
} from './automations-core.js';
import { yesNo, isRisky } from './routines-core.js';

export const KEY = 'capri.automations';
const PENDING_MS = 45000;
const THEN_MS = 60000;
const TICK_MS = 30000;
const EVENTS = ['headphones', 'headphones_off', 'charger', 'charger_off'];
let timer = null; // one clock for the whole page: started once, and never in Node (no window)

/** The automations kept: [{ id, when, then, on, at, last, lastDay, armed }] (cleaned, at most MAX_AUTOMATIONS). */
export function loadAutomations() {
  try {
    return cleanAutomations(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch { return []; }
}
export function saveAutomations(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_AUTOMATIONS))); } catch { /* storage full or blocked: nothing kept */ }
}

/**
 * deps: lang() → her language; runRoutine(nameKey) → true when started (false when none, busy or empty); runSteps(steps, label) →
 * true when started (false when busy); knowsRoutine(nameKey) → whether a saved routine has that name; knows(step) → whether a step is
 * one of her commands; openPage() → opens the automations page (optional).
 */
export function automations({ lang, runRoutine, runSteps, knowsRoutine, knows, openPage }) {
  const t = () => LINES[lang()] || LINES.en;
  const say = (line, face = 'smug', hold = 5000) => window.dev?.panel?.say({ kind: 'info', face, line, hold });
  const deps = { knowsRoutine, knows };
  let pending = null; // { kind:'then', when, until } | { kind:'delete', ids[], what, all, until }
  let lastCharging = null; // null until the first battery reading: that one is not an edge

  function store(when, then) {
    const T = t();
    const list = loadAutomations();
    if (list.length >= MAX_AUTOMATIONS) return { line: fill(T.tooMany, { n: MAX_AUTOMATIONS }), face: 'aside' };
    const auto = newAutomation(when, then, Date.now());
    const what = describe(auto, lang(), { quote: false });
    if (list.some((a) => describe(a, lang(), { quote: false }) === what)) return { line: T.exists, face: 'aside' };
    const first = list.length === 0;
    list.push(auto);
    saveAutomations(list);
    const steps = then.steps || [];
    let line = fill(T.created, { what });
    const unknown = typeof knows === 'function' ? steps.filter((s) => !knows(s)) : [];
    if (unknown.length) line += ` ${fill(T.unknown, { steps: unknown.map((s) => `«${s}»`).join(', ') })}`;
    if (steps.some(isRisky)) line += ` ${T.risky}`;
    if (first) line += ` ${T.headNote}`;
    return { line, face: 'laugh' };
  }

  function create(made) {
    const T = t();
    if (loadAutomations().length >= MAX_AUTOMATIONS) return { line: fill(T.tooMany, { n: MAX_AUTOMATIONS }), face: 'aside' };
    if (!made.then) {
      pending = { kind: 'then', when: made.when, until: Date.now() + THEN_MS };
      return { line: fill(T.needThen, { when: describeWhen(made.when, lang()) }), face: 'look' };
    }
    return store(made.when, made.then);
  }

  function answerPending(text) {
    const T = t();
    const p = pending;
    pending = null;
    if (p.kind === 'then') {
      if (yesNo(text) === 'no') return { line: T.dropped, face: 'smug' };
      const then = parseAction(text, deps);
      if (!then) { pending = p; return undefined; } // not a routine nor steps: she asks again (until the time runs out)
      return store(p.when, then);
    }
    if (p.kind === 'delete') {
      const yn = yesNo(text);
      if (yn === 'no') return { line: T.kept, face: 'smug' };
      if (yn !== 'yes') return undefined; // something else was said: the question is dropped and the words go on
      saveAutomations(loadAutomations().filter((a) => !p.ids.includes(a.id)));
      return { line: p.all ? T.deletedAll : fill(T.deleted, { what: p.what }), face: 'smug' };
    }
    return undefined;
  }

  function manageLine(m) {
    const T = t();
    const list = loadAutomations();
    if (m.what === 'list') {
      if (!list.length) return { line: T.listEmpty, face: 'look' };
      try { openPage?.(); } catch { /* the page is optional */ }
      return { line: fill(T.list, { names: list.map((a) => describe(a, lang(), { quote: false })).join('; ') }), face: 'smug' };
    }
    const hits = matchAuto(list, m);
    if (!hits.length) return { line: T.notFound, face: 'aside' };
    const what = hits.map((a) => describe(a, lang(), { quote: false })).join('; ');
    const all = m.all === true;
    if (m.what === 'describe') return { line: fill(T.describe, { what }), face: 'smug' };
    if (m.what === 'pause' || m.what === 'resume') {
      const on = m.what === 'resume';
      for (const a of hits) a.on = on;
      saveAutomations(list);
      if (on) return { line: all ? T.resumedAll : fill(T.resumed, { what }), face: 'smug' };
      return { line: all ? T.pausedAll : fill(T.paused, { what }), face: 'smug' };
    }
    pending = { kind: 'delete', ids: hits.map((a) => a.id), what, all, until: Date.now() + PENDING_MS };
    return { line: all ? T.deleteAllAsk : fill(T.deleteAsk, { what }), face: 'look' };
  }

  /** Starts what the automation does (a routine or its steps) and says so. Busy: she says it and doesn't queue. */
  function run(a) {
    const T = t();
    let started = false;
    try {
      started = a.then?.routine
        ? runRoutine(a.then.routine) === true
        : runSteps(a.then?.steps || [], describeWhen(a.when, lang())) === true;
    } catch { started = false; }
    if (started) say(fill(T.fired, { name: describe(a, lang(), { quote: false }) }), 'smug', 5000);
    else say(T.busy, 'aside', 4000);
  }

  /** Every automation the event fires now: each one's patch is kept, and the fired ones run. */
  function dispatch(ev, now) {
    const list = loadAutomations();
    const hits = [];
    let changed = false;
    for (const a of list) {
      const r = shouldFire(a, ev, { now });
      if (r.patch && Object.keys(r.patch).length) { Object.assign(a, r.patch); changed = true; }
      if (r.fire) hits.push(a);
    }
    if (changed) saveAutomations(list);
    for (const a of hits) run(a);
  }

  function tick(date) {
    const now = date instanceof Date ? date : new Date(date ?? Date.now());
    dispatch({ type: 'time' }, now);
  }
  // the clock runs while she is on (her page, the app); Node has no window, so the tests never start it
  if (typeof window !== 'undefined' && timer === null) {
    timer = setInterval(() => { try { tick(); } catch { /* the next tick tries again */ } }, TICK_MS);
  }

  return {
    /** What she does for this, or null: { line, face }. Called by asks.js before the routines (voice and chat). */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.length > 400) return null;
      if (pending && Date.now() > pending.until) pending = null;
      if (pending) {
        const answered = answerPending(text);
        if (answered) return answered;
      }
      const manage = parseManage(text);
      if (manage) return manageLine(manage);
      const made = parseCreate(text, deps);
      if (made) return create(made);
      return null;
    },
    /**
     * An event from the phone: { type:'headphones'|'headphones_off'|'charger'|'charger_off' } or { type:'battery', percent, charging }.
     * A battery reading also gives the charger edges (plugged in or out since the last reading); the first reading gives none.
     */
    fire(event) {
      if (!event || typeof event !== 'object') return;
      const now = new Date();
      if (event.type === 'battery') {
        const percent = Number(event.percent);
        if (!Number.isFinite(percent)) return;
        const charging = event.charging === true;
        const first = lastCharging === null;
        if (!first && charging !== lastCharging) dispatch({ type: charging ? 'charger' : 'charger_off' }, now);
        lastCharging = charging;
        dispatch({ type: 'battery', percent, charging, first }, now);
        return;
      }
      if (EVENTS.includes(event.type)) dispatch({ type: event.type }, now);
    },
    /** The clock: the time automations whose minute (and day) it is. Called every 30 seconds. */
    tick,
    list() { return loadAutomations(); },
  };
}

