// (1.17.0, Emma: «rutinas con nombre») Your own routines, kept on this phone (localStorage capri.routines) and run by voice or in her
// chat: "Capri, crea la rutina modo estudio: baja el volumen al 20, pon música y un temporizador de 25 minutos", then
// "Capri, modo estudio". Each step is one of her instant commands, never her AI (listen.js routineStep). A step that sends, calls,
// deletes or buys asks "¿lo hago?" first, every time. The words are in routines-core.js; the page to edit them is routines.html.
import {
  parseCreate, matchRoutine, parseManage, splitSteps, isRisky, reservedName, nameKey, yesNo, LINES, fill,
  MAX_ROUTINES, MAX_STEPS, MAX_NAME,
} from './routines-core.js';

import { TEMPLATES_ASK, templatesFor, say as templateSay } from './routine-templates-core.js'; // (1.17.0) «ponme rutinas de ejemplo»

export const KEY = 'capri.routines';

/** The routines kept: [{ id, name, steps[], at }] (cleaned, at most MAX_ROUTINES). */
export function loadRoutines() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(all)) return [];
    return all
      .filter((r) => r && typeof r.name === 'string' && r.name.trim() && Array.isArray(r.steps))
      .map((r) => ({ id: String(r.id || r.name), name: r.name.trim().slice(0, MAX_NAME), steps: r.steps.map((s) => String(s).trim()).filter(Boolean).slice(0, MAX_STEPS), at: Number(r.at) || 0 }))
      .slice(0, MAX_ROUTINES);
  } catch { return []; }
}
export function saveRoutines(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ROUTINES))); } catch { /* storage full or blocked: nothing kept */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PENDING_MS = 45000;

/**
 * deps: lang() → her language; run(step, lang) → { line, face } | null (does one step); knows(step) → whether a step is one of her
 * commands; openPage() → opens the routines page (optional).
 */
export function routines({ lang, run, knows, openPage }) {
  const t = () => LINES[lang()] || LINES.en;
  const say = (line, face = 'smug', hold = 5000) => window.dev?.panel?.say({ kind: 'info', face, line, hold });
  let running = null; // { r, i, fails[], ok:Set, stop }
  let pending = null; // { kind:'step'|'delete'|'steps', until, … }
  let inStep = false; // a step is being done: a step can't start another routine

  async function go(job) {
    if (job.i === 0) await sleep(1800); // her opening line is said first
    while (job.i < job.r.steps.length) {
      if (running !== job || job.stop) return;
      const step = job.r.steps[job.i];
      if (isRisky(step) && !job.ok.has(job.i)) {
        pending = { kind: 'step', job, until: Date.now() + PENDING_MS };
        say(fill(t().ask, { step }), 'look', PENDING_MS);
        return;
      }
      let res = null;
      inStep = true;
      try { res = await run(step, lang()); } catch { res = null; }
      inStep = false;
      if (running !== job || job.stop) return;
      if (res?.line) say(res.line, res.face || 'smug', 4500);
      else { job.fails.push(step); say(fill(t().stepFail, { step }), 'aside', 3500); }
      job.i++;
      await sleep(900);
    }
    running = null;
    say(job.fails.length ? fill(t().doneSome, { name: job.r.name, steps: job.fails.map((s) => `«${s}»`).join(', ') }) : fill(t().done, { name: job.r.name }), job.fails.length ? 'aside' : 'laugh', 6500);
  }

  function store(name, steps) {
    const list = loadRoutines();
    const T = t();
    if (list.length >= MAX_ROUTINES) return { line: fill(T.tooMany, { n: MAX_ROUTINES }), face: 'aside' };
    list.push({ id: `r${Date.now().toString(36)}`, name, steps, at: Date.now() });
    saveRoutines(list);
    const unknown = steps.filter((s) => !knows(s));
    let line = fill(steps.length === 1 ? T.createdOne : T.created, { name, n: steps.length });
    if (unknown.length) line += ` ${fill(T.unknown, { steps: unknown.map((s) => `«${s}»`).join(', ') })}`;
    return { line, face: 'laugh' };
  }

  function create(made) {
    const T = t();
    const list = loadRoutines();
    if (reservedName(made.name)) return { line: fill(T.reserved, { name: made.name }), face: 'aside' };
    if (list.some((r) => nameKey(r.name) === nameKey(made.name))) return { line: fill(T.exists, { name: made.name }), face: 'aside' };
    if (list.length >= MAX_ROUTINES) return { line: fill(T.tooMany, { n: MAX_ROUTINES }), face: 'aside' };
    if (!made.steps.length) {
      pending = { kind: 'steps', name: made.name, until: Date.now() + 60000 };
      return { line: fill(T.needSteps, { name: made.name }), face: 'look' };
    }
    return store(made.name, made.steps);
  }

  /** Starts a routine's steps one after another (only when nothing runs). Used by ask() and by the automations (1.18.0). */
  function startJob(r) {
    const job = { r, i: 0, fails: [], ok: new Set(), stop: false };
    running = job;
    go(job);
    return job;
  }

  function answerPending(text) {
    const T = t();
    const p = pending;
    pending = null;
    if (p.kind === 'steps') {
      if (yesNo(text) === 'no') return { line: fill(T.noSteps, { name: p.name }), face: 'aside' };
      const steps = splitSteps(text, knows);
      return steps.length ? store(p.name, steps) : { line: fill(T.noSteps, { name: p.name }), face: 'aside' };
    }
    const yn = yesNo(text);
    if (p.kind === 'delete') {
      if (yn !== 'yes') return yn === 'no' ? { line: T.kept, face: 'smug' } : undefined;
      saveRoutines(loadRoutines().filter((r) => r.id !== p.id));
      return { line: fill(T.deleted, { name: p.name }), face: 'smug' };
    }
    if (p.kind === 'step') {
      if (yn === 'yes') { p.job.ok.add(p.job.i); go(p.job); return { line: T.go, face: 'smug' }; }
      if (yn === 'no') { p.job.i++; say(T.skipped, 'smug', 2500); go(p.job); return { line: T.skipped, face: 'smug' }; }
      running = null; // something else was said: the routine stops there
    }
    return undefined;
  }

  return {
    get running() { return running ? running.r.name : null; },
    /** (1.18.0) An automation runs the routine with this name (nameKey): true when started, false when none, empty or busy. */
    runByKey(key) {
      if (running) return false;
      const found = loadRoutines().find((r) => nameKey(r.name) === key);
      if (!found || !found.steps.length) return false;
      startJob(found);
      return true;
    },
    /** (1.18.0) An automation's own steps, run like a routine named label: true when started, false when busy or no steps. */
    runSteps(steps, label) {
      if (running) return false;
      const clean = (Array.isArray(steps) ? steps : []).map((s) => String(s).trim()).filter(Boolean).slice(0, MAX_STEPS);
      if (!clean.length) return false;
      startJob({ id: 'auto', name: String(label || '').slice(0, MAX_NAME), steps: clean, at: Date.now() });
      return true;
    },
    /** What she does for this, or null: { line, face }. Called first by asks.js (voice and chat). */
    ask(said) {
      if (inStep) return null;
      const text = String(said || '').trim();
      if (!text || text.length > 400) return null;
      const T = t();
      if (pending && Date.now() > pending.until) { if (pending.kind === 'step') running = null; pending = null; }
      if (pending) {
        const answered = answerPending(text);
        if (answered) return answered;
      }
      // (1.17.0) «ponme rutinas de ejemplo»: study, work and rest, ready to use (only her instant orders)
      if (TEMPLATES_ASK.test(text) && text.split(/\s+/).length <= 8) {
        const have = loadRoutines();
        const made = [];
        for (const tpl of templatesFor(lang())) {
          if (have.some((r) => nameKey(r.name) === nameKey(tpl.name)) || have.length + made.length >= MAX_ROUTINES) continue;
          made.push({ id: `r${Date.now().toString(36)}${made.length}`, name: tpl.name, steps: tpl.steps, at: Date.now() });
        }
        const S = templateSay(lang());
        if (!made.length) return { line: S.none, face: 'smug' };
        saveRoutines([...have, ...made]);
        return { line: S.done.replace('{n}', String(made.length)).replace('{names}', made.map((r) => r.name).join(', ')), face: 'laugh' };
      }
      const manage = parseManage(text, { running: Boolean(running) });
      if (manage) {
        if (manage.what === 'stop') {
          if (!running) return { line: T.nothing, face: 'aside' };
          const name = running.r.name;
          running.stop = true; running = null; pending = null;
          return { line: fill(T.stopped, { name }), face: 'smug' };
        }
        const list = loadRoutines();
        if (manage.what === 'list') {
          if (!list.length) return { line: T.listEmpty, face: 'look' };
          try { openPage?.(); } catch { /* the page is optional */ }
          return { line: fill(T.list, { names: list.map((r) => `«${r.name}»`).join(', ') }), face: 'smug' };
        }
        const found = list.find((r) => nameKey(r.name) === manage.key);
        if (!found) return { line: fill(T.notFound, { name: manage.key }), face: 'aside' };
        if (manage.what === 'delete') {
          pending = { kind: 'delete', id: found.id, name: found.name, until: Date.now() + PENDING_MS };
          return { line: fill(T.deleteAsk, { name: found.name }), face: 'look' };
        }
        return { line: fill(T.describe, { name: found.name, steps: found.steps.map((s, i) => `${i + 1}. ${s}`).join(' ') }), face: 'smug' };
      }
      const made = parseCreate(text, knows);
      if (made) return create(made);
      const found = matchRoutine(text, loadRoutines());
      if (found) {
        if (running) return { line: fill(T.busy, { name: running.r.name }), face: 'aside' };
        if (!found.steps.length) return { line: fill(T.noSteps, { name: found.name }), face: 'aside' };
        startJob(found);
        return { line: fill(T.run, { name: found.name, n: found.steps.length }), face: 'smug' };
      }
      return null;
    },
  };
}
