// Pilot (1.17.0, only in the APK, never Play): she uses your phone for you, one step at a time, with Accessibility
// (ControlService.kt: it already refuses bank apps, a locked phone and password fields). Off until you say "activa el modo piloto".
// She asks before anything that sends, deletes, buys, pays or installs ("¿Lo toco?"), at most 8 steps, and "para" stops it.
// The words are in pilot-core.js; her AI picks each step from what is on screen.
import { call, send, on } from './native.js';
import { yesNo } from './phone-act-core.js';
import { PILOT_ASK, PILOT_ON, PILOT_OFF, risky, parseStep, prompt } from './pilot-core.js';

const KEY = 'capri.pilot';
const MAX_STEPS = 8;
const L = {
  es: { on: 'Modo piloto activado. Dime «usa mi celular para…» y lo hago paso a paso. Con «para» me detengo.', off: 'Modo piloto apagado.', needOn: 'Primero dime «activa el modo piloto».', needControl: 'Para esto necesito el permiso de Accesibilidad. Te abro la pantalla.', start: 'Va, lo hago.', ask: '¿Toco «{x}»?', no: 'Listo, no lo toco.', stopped: 'Me detengo.', done: 'Listo.', stuck: 'No pude avanzar. Lo demás lo haces tú.', busy: 'Ya estoy en otra tarea. Dime «para» primero.', apk: 'El modo piloto no está en esta versión.' },
  en: { on: 'Pilot mode is on. Say "use my phone to…" and I will do it step by step. Say "stop" and I stop.', off: 'Pilot mode is off.', needOn: 'First say "turn on pilot mode".', needControl: 'I need the Accessibility permission for this. Opening the screen.', start: 'On it.', ask: 'Should I tap "{x}"?', no: "Okay, I won't tap it.", stopped: 'Stopping.', done: 'Done.', stuck: "I couldn't go further. You do the rest.", busy: "I'm on another task. Say \"stop\" first.", apk: 'Pilot mode is not in this version.' },
};
const t = (lang) => L[lang] || L.en;
const on_ = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function deliver(line, face = 'smug') {
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 8000 });
}

let run = null; // { stop, goal, wait: {label, resolve} | null, missed }

on('control:miss', () => { if (run) run.missed = true; });

function readScreen() {
  return new Promise((resolve) => {
    let off = () => {};
    const timer = setTimeout(() => { off(); resolve(null); }, 3500);
    off = on('control:screen', (p) => { clearTimeout(timer); off(); resolve(p); });
    send('control:do', { what: 'screen', text: '' });
  });
}

const ACTIONS = { tap: 'tap', type: 'type', down: 'down', up: 'up', back: 'back', home: 'home' };

async function loop(goal, lang) {
  const l = t(lang);
  const me = run;
  const done = [];
  const seen = new Map();
  const finish = (line, face) => { if (run === me) run = null; deliver(line, face); };
  for (let i = 0; i < MAX_STEPS; i++) {
    if (me.stop) return finish(l.stopped, 'aside');
    me.missed = false;
    const screen = await readScreen();
    if (me.stop) return finish(l.stopped, 'aside');
    if (!screen) return finish(l.stuck, 'aside');
    const res = await window.host.chatSend({
      id: Date.now(),
      background: true,
      messages: [
        { role: 'system', content: 'You only answer with JSON.' },
        { role: 'user', content: prompt(goal, screen, done, lang) },
      ],
    }).catch(() => null);
    if (me.stop) return finish(l.stopped, 'aside');
    const step = res?.ok ? parseStep(res.text) : null;
    if (!step || step.action === 'stuck') return finish(l.stuck, 'aside');
    if (step.action === 'done') return finish(step.say || l.done, 'laugh');
    const key = `${step.action}|${step.label}|${step.text}`;
    seen.set(key, (seen.get(key) || 0) + 1);
    if (seen.get(key) >= 3) return finish(l.stuck, 'aside');
    if (step.action === 'tap' && risky(step.label)) {
      deliver(l.ask.replace('{x}', step.label), 'look');
      const ok = await new Promise((resolve) => { me.wait = { label: step.label, resolve }; setTimeout(() => resolve(false), 90_000); });
      me.wait = null;
      if (me.stop) return finish(l.stopped, 'aside');
      if (!ok) return finish(l.no, 'aside');
    }
    send('control:do', { what: ACTIONS[step.action], text: step.action === 'type' ? step.text : step.label });
    done.push(`${step.action}${step.label ? ` "${step.label}"` : ''}`);
    await sleep(1600);
    if (me.missed) return finish(l.stuck, 'aside'); // control.js already said why
  }
  finish(l.stuck, 'aside');
}

/** Her answer to a Pilot sentence ({ line, face }), a stop / yes / no while it runs, or null when it is not for Pilot. */
export function pilotAsk(said, lang) {
  const l = t(lang);
  const text = String(said || '').trim().replace(/[.!¡¿?]+$/u, '');
  if (run) {
    const w = text.toLowerCase().replace(/^capri[, ]+/, '');
    if (/^(?:para|detente|alto|basta|stop|cancela|cancel|arr[eê]te|stopp|ferma|стоп|dừng|やめて|ストップ)$/iu.test(w)) {
      run.stop = true;
      run.wait?.resolve(false);
      return { line: l.stopped, face: 'aside' };
    }
    if (run.wait) {
      const a = yesNo(text);
      if (a) { run.wait.resolve(a === 'yes'); return { line: a === 'yes' ? l.start : l.no, face: a === 'yes' ? 'smug' : 'aside' }; }
    }
  }
  if (PILOT_ON.test(text)) {
    try { localStorage.setItem(KEY, '1'); } catch { /* the page keeps working without it */ }
    return { line: l.on, face: 'smug' };
  }
  if (PILOT_OFF.test(text)) {
    try { localStorage.removeItem(KEY); } catch { /* nothing to remove */ }
    if (run) { run.stop = true; run.wait?.resolve(false); }
    return { line: l.off, face: 'smug' };
  }
  const m = PILOT_ASK.exec(text);
  if (!m) return null;
  if (run) return { line: l.busy, face: 'aside' };
  if (!on_()) return { line: l.needOn, face: 'aside' };
  const goal = m[1];
  run = { stop: false, goal, wait: null, missed: false };
  Promise.all([call('pilot:state').catch(() => false), call('control:state').catch(() => false)]).then(([apk, control]) => {
    if (!apk) { run = null; return deliver(l.apk, 'aside'); }
    if (!control) { run = null; send('control:settings'); return deliver(l.needControl, 'aside'); }
    return loop(goal, lang);
  }).catch(() => { run = null; });
  return { line: l.start, face: 'smug' };
}
