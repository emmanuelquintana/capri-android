// «Encargos completos» (1.18): «Capri, prepárame para mañana». errand-core.js dice qué se pide y qué se propone; este archivo
// junta lo del día (tu agenda y la del teléfono, el clima, los pagos fijos, tus hábitos, tus recordatorios), espera tu «sí»
// (90 s) y hace los pasos uno tras otro con routineStep (listen.js), cada uno con su línea en el panel. Un encargo a la vez.
// Sin «sí» no se escribe nada. Lo que envía un mensaje se prepara aparte, con «¿Preparo el mensaje a…?», y el «¿Lo envío?»
// lo sigue preguntando phone-act. La alarma no tiene «deshacer» (undo.js no la guarda): la línea final lo dice.
//   errands({ lang, run, now, deps }) → { ask(said), pending }   registrado como window.dev.errands (host.js)
// Las dependencias (deps) son opcionales: en la app van las reales; las pruebas (errand-flow.test.mjs) dan las suyas.

import {
  ERRAND_ASK, isOpenTopic, wantDay, buildErrand, cmdFor, stepLine, proposalLines, proposalSpeech, parseEdit,
  doneLine, cancelLine, emptyLine, partialLine, stopLine, busyLine, runningLine, confirmAskLine, confirmLeftLine,
  stepFailLine, alarmKeepLine, gatherFailLine,
} from './errand-core.js';
import { yesNo, fold } from './routines-core.js';
import { startOfDay, addDays } from './calendar-core.js';
import { ownEvents, deviceEvents } from './calendar.js';
import { plan, planLines } from './dayplan-core.js';
import { loadBills } from './bills.js';
import { upcoming as upcomingBills, keyToDate } from './bills-core.js';
import { loadBook } from './habits.js';
import { summary as habitSummary } from './habits-core.js';
import { rainChance } from './weather.js';
import { lockedLine } from './lock.js';

const DAY_MS = 24 * 3600 * 1000;
const PENDING_MS = 90 * 1000;   // el «sí» dura 90 s
const STEP_GAP_MS = 900;        // entre un paso y el siguiente
const STOP = /^(?:para|pare|stop|arr[eê]te|arrete|stopp|basta|стоп|dừng|dung|止めて|やめて|halt)[.!¡…]*$/iu;

const loc = () => { try { return globalThis.navigator?.language || ''; } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// lo que junta de cada sitio (en la app, los reales; las pruebas dan los suyos)
const realDeps = {
  events: ownEvents,
  device: deviceEvents,
  reminders: () => (Array.isArray(globalThis.window?.dev?.reminders?.list) ? globalThis.window.dev.reminders.list : []),
  bills: () => {
    const now = Date.now();
    return upcomingBills(loadBills(), now, 4).map((u) => ({ name: u.bill.name, due: keyToDate(u.key).getTime() }));
  },
  habitsOpen: (now) => habitSummary(loadBook(), now).filter((h) => h.scheduled && !h.met).length,
  rain: rainChance,
  extra: () => [], // los pasos que escribe la IA para un encargo abierto (ninguno todavía en la app)
  undo: () => globalThis.window?.dev?.undo,
  panel: () => globalThis.window?.dev?.panel,
  locked: lockedLine,
  locale: loc,
  gapMs: STEP_GAP_MS,
};

/**
 * lang: her language (a function or a string); run(cmdText, lang) → { line, face, later? } | null does one instant command
 * (routineStep); now(): the clock; deps: the sources above, optional.
 */
export function errands({ lang, run, now = () => Date.now(), deps = {} } = {}) {
  const d = { ...realDeps, ...deps };
  const langNow = () => (typeof lang === 'function' ? lang() : lang) || 'en';
  const say = (line, face = 'smug', hold = 4500) => d.panel()?.say?.({ kind: 'info', face, line, hold });
  let pending = null; // { kind:'proposal', e, until, token } | { kind:'confirm', flow, until }
  let running = null; // { stop } while the safe steps run

  /** Junta lo del día y lo convierte en el plan (errand-core.js). Nunca lanza: sin datos, un día vacío. */
  async function gather(day, t) {
    const from = startOfDay(day);
    const to = addDays(from, 1);
    const own = await Promise.resolve(d.events(from, to)).catch(() => []);
    const dev = await Promise.resolve(d.device(from, to)).catch(() => []);
    const events = [...(own || []), ...(dev || [])];
    const reminders = (await Promise.resolve(d.reminders()).catch(() => [])) || [];
    const bills = (await Promise.resolve(d.bills()).catch(() => [])) || [];
    const habitsOpen = (await Promise.resolve(d.habitsOpen(t)).catch(() => 0)) || 0;
    const offset = Math.round((from - startOfDay(t)) / DAY_MS);
    const rain = offset >= 0 && offset <= 2 ? await Promise.resolve(d.rain(offset, langNow())).catch(() => null) : null;
    const extra = (await Promise.resolve(d.extra(from)).catch(() => [])) || [];
    const e = buildErrand({ now: t, day: from, events, reminders, bills, habitsOpen, rain, lang: langNow(), extra });
    const timedDay = events.filter((x) => x && !x.allDay && x.at >= from && x.at < to);
    if (timedDay.length >= 2) {
      const p = plan({ now: t, day: from, events, reminders: reminders.filter((r) => r && !r.timer), tasks: [] });
      e.plan = planLines(langNow(), d.locale(), p, { today: offset === 0 }).split('\n');
    }
    return e;
  }

  /** Hace los pasos seguros, uno tras otro; los que envían se preguntan después. Escribe solo después del «sí». */
  async function runSafe(flow) {
    const { e, L } = flow;
    const u = d.undo();
    let token = null;
    try { token = u?.begin ? u.begin() : null; } catch { token = null; }
    const safe = e.steps.filter((s) => s.risk !== 'confirm');
    running = { stop: false };
    try {
      for (let i = 0; i < safe.length; i++) {
        if (running.stop) { flow.stopped = true; break; }
        const held = d.locked();
        if (held) { say(held, 'aside'); flow.held = true; break; }
        if (i > 0) await sleep(d.gapMs);
        const s = safe[i];
        let res = null;
        try { res = await run(cmdFor(s, L, now()), L); } catch { res = null; }
        let line = res?.line || '';
        if (res && typeof res.later?.then === 'function') line = (await res.later.catch(() => '')) || line;
        if (line && line !== '…') {
          flow.ok.push(s);
          if (s.kind === 'alarm') flow.alarmSet = true;
          say(line, res?.face || 'smug');
        } else {
          flow.fails.push(s);
          say(stepFailLine(L, stepLine(s, L, now(), d.locale())), 'aside', 3500);
        }
      }
    } finally {
      running = null;
      try { u?.end?.(token); } catch { /* an undo that can't be kept: the steps stand */ }
    }
  }

  /** La línea final: lo que hizo, lo que no pudo, y la alarma (que no se deshace desde aquí). */
  function summary(flow) {
    const t = now();
    const L = flow.L;
    const n = flow.e.steps.length;
    const text = flow.fails.length
      ? partialLine(L, flow.ok.length, n, flow.fails.map((s) => stepLine(s, L, t, d.locale())))
      : doneLine(L, flow.e, flow.ok.length, t);
    return flow.alarmSet && !flow.fails.some((s) => s.kind === 'alarm') ? `${text} ${alarmKeepLine(L)}` : text;
  }

  /** «sí» a la propuesta: los pasos seguros; luego, los mensajes uno a uno (si hay). */
  function start(e, L) {
    const flow = { e, L, ok: [], fails: [], alarmSet: false, stopped: false, confirms: e.steps.filter((s) => s.risk === 'confirm') };
    const t = now();
    const line = runningLine(L, e, t, d.locale());
    (async () => {
      await runSafe(flow);
      if (flow.held) return;
      if (flow.stopped) { say(stopLine(L), 'smug'); return; }
      if (flow.confirms.length) { askNext(flow); return; }
      say(summary(flow), flow.fails.length ? 'aside' : 'laugh', 6500);
    })().catch(() => say(gatherFailLine(L), 'aside'));
    return { line, face: 'smug', private: true };
  }

  /** Espera el «sí» / «no» al siguiente mensaje (sin decirlo: quien llama lo dice). */
  function armConfirm(flow) {
    pending = { kind: 'confirm', flow, until: now() + PENDING_MS };
    return confirmAskLine(flow.L, flow.confirms[0].to);
  }

  function askNext(flow) {
    say(armConfirm(flow), 'look', PENDING_MS);
  }

  /** «sí» / «no» a «¿Preparo el mensaje a…?»: el sí lo prepara (phone-act pregunta «¿Lo envío?»). Otra cosa: se cancela. */
  function answerConfirm(text, p, t) {
    const { flow } = p;
    const L = flow.L;
    const yn = yesNo(text);
    if (yn !== 'yes' && yn !== 'no') { pending = null; return undefined; }
    const step = flow.confirms.shift();
    if (yn === 'no') {
      pending = null;
      if (flow.confirms.length) return { line: armConfirm(flow), face: 'look', private: true };
      return { line: summary(flow), face: 'aside', private: true };
    }
    pending = null;
    const left = flow.confirms.length;
    const later = (async () => {
      let res = null;
      try { res = await run(cmdFor(step, L, t), L); } catch { res = null; }
      let line = res?.line || '';
      if (res && typeof res.later?.then === 'function') line = (await res.later.catch(() => '')) || line;
      if (line && line !== '…') flow.ok.push(step); else flow.fails.push(step);
      const parts = [line || stepFailLine(L, stepLine(step, L, t, d.locale()))];
      if (left) parts.push(confirmLeftLine(L, left));
      else parts.push(summary(flow));
      return parts.join(' ');
    })();
    return { line: '…', face: 'smug', private: true, later };
  }

  /** Lo que dice mientras hay un encargo esperando: «sí», «no», «quita el 2», «solo la alarma»; otra cosa lo cancela. */
  function answerProposal(text, p, t, L) {
    if (!p.e) { pending = null; return undefined; } // aún junta el día: no hay nada que decidir
    const edit = parseEdit(text, p.e.steps, L);
    if (edit.kind === 'yes') { pending = null; return start(p.e, L); }
    if (edit.kind === 'no') { pending = null; return { line: cancelLine(L), face: 'aside', private: true }; }
    if (edit.kind === 'drop' || edit.kind === 'only') {
      const keep = p.e.steps.filter((_, i) => (edit.kind === 'drop' ? !edit.idx.includes(i) : edit.idx.includes(i)));
      if (!keep.length) { pending = null; return { line: cancelLine(L), face: 'aside', private: true }; }
      p.e = { ...p.e, steps: keep };
      p.until = t + PENDING_MS;
      return { line: proposalLines(L, d.locale(), p.e, t), face: 'look', private: true };
    }
    pending = null;
    return undefined;
  }

  /** Lo que dice con un encargo esperando: lo que responde, o undefined (se cancela y sigue como cualquier frase). */
  function answer(text, t, L) {
    if (pending.kind === 'confirm') return answerConfirm(text, pending, t);
    return answerProposal(text, pending, t, L);
  }

  return {
    get pending() { return pending ? pending.kind : (running ? 'running' : null); },
    /**
     * What she does for this sentence, or null: { line, face, private: true, later?, say? }. `later` is the chat's text when it
     * takes a while (the day is gathered first); `say` what she says aloud, or null. Called by asks.js (extraAsk), after the calendar.
     */
    ask(said) {
      const text = String(said || '').trim().replace(/^capri[,.!\s]+/i, '');
      if (!text) return null;
      const L = langNow();
      const t = now();
      if (pending && t > pending.until) pending = null;
      if (running) {
        if (STOP.test(fold(text))) { running.stop = true; return { line: stopLine(L), face: 'smug', private: true }; }
        return ERRAND_ASK.test(text) ? { line: busyLine(L), face: 'aside', private: true } : null;
      }
      const block = d.locked();
      if (pending) {
        if (block) { pending = null; return { line: block, face: 'aside', private: true }; }
        const r = answer(text, t, L);
        if (r !== undefined) return r;
      }
      if (text.split(/\s+/).length > 12 || !ERRAND_ASK.test(text)) return null;
      if (block) return { line: block, face: 'aside', private: true };
      if (isOpenTopic(text, t)) return null; // los encargos abiertos los contesta su IA, como antes
      const day = wantDay(text, t);
      const token = {};
      pending = { kind: 'proposal', e: null, until: t + PENDING_MS, token };
      const done = gather(day, t)
        .then((e) => {
          if (!pending || pending.token !== token) return null; // lo cambió otra frase
          if (e.empty || !e.steps.length) { pending = null; return { text: e.empty ? emptyLine(L, e, t, d.locale()) : proposalLines(L, d.locale(), e, t), speech: null }; }
          pending.e = e;
          pending.until = now() + PENDING_MS;
          return { text: proposalLines(L, d.locale(), e, t), speech: proposalSpeech(L, d.locale(), e, t) };
        })
        .catch(() => { if (pending?.token === token) pending = null; return { text: gatherFailLine(L), speech: null }; });
      return {
        line: '…', face: 'look', private: true,
        later: done.then((r) => (r ? r.text : '…')),
        say: done.then((r) => (r ? r.speech : null)),
      };
    },
  };
}
