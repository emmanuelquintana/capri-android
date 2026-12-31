// Modo coche (1.18): see carmode-core.js. Kotlin (CarMode.kt) says when your car's Bluetooth connects and keeps the new
// messages in memory; this is her side: she reads a message, keeps the mic open ~30 s, repeats your reply and asks
// before she sends it. Nothing is sent without your spoken «sí». Returns `dev.car` (listen.js calls `heard` first).

import { on, send, call } from './native.js';
import * as K from './carmode-core.js';
import { lockedLine } from './lock.js';

const LOCALES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

export function carMode({ lang }) {
  let flow = K.idle(); // where the conversation about a message is: idle, offered, dictating, confirming
  let carOn = false;
  let anywhere = false; // «Contestar hablando»: the same flow outside the car
  let timer = 0;
  const L = () => (LOCALES[lang()] ? lang() : 'en');
  const dev = () => window.dev;

  // her voice only (the start and end lines: no bubble spam)
  const speak = (text) => {
    if (text) send('voice:say', { id: `car-${Date.now()}`, kind: 'answer', text, lang: LOCALES[L()] });
  };
  // her voice and her bubble (a new message, a question)
  const show = (text, face = 'smug') => {
    if (!text) return;
    const d = dev();
    if (d && !d.chat?.open) d.panel?.say({ kind: 'info', face, line: text, quote: '', hold: Math.max(5000, text.length * 55) });
    speak(text);
  };

  // after every step: the mic stays open while a flow is open (Kotlin: car:listen), and it lets go when the flow ends
  function move(out) {
    const was = flow.phase !== 'idle';
    flow = out.state;
    const isOpen = flow.phase !== 'idle';
    if (isOpen) call('car:listen', { ms: K.WINDOW_MS }).catch(() => {});
    else if (was) call('car:listen', { ms: 0 }).catch(() => {});
    if (isOpen && !timer) {
      timer = setInterval(() => {
        const out = K.next(flow, { type: 'tick' }, Date.now());
        if (out.expired) move(out); // silence for 30 s: she drops it, quietly
      }, 1000);
    }
    if (!isOpen && timer) { clearInterval(timer); timer = 0; }
  }

  // «léeme los mensajes»: the kept ones, oldest first (Kotlin clears them)
  async function readBack(lg) {
    const raw = await call('car:inbox').catch(() => []);
    let items = raw;
    if (typeof raw === 'string') { try { items = JSON.parse(raw); } catch { items = []; } }
    return K.readAloud(items, lg);
  }

  on('car:state', (e = {}) => {
    carOn = Boolean(e.on);
    if (carOn) return speak(K.line(L(), 'start'));
    if (flow.phase !== 'idle') move({ state: K.idle() });
    speak(K.line(L(), 'end'));
  });

  on('car:message', (item = {}) => {
    if (!item || typeof item !== 'object') return;
    const lg = L();
    anywhere = true; // a message only arrives here when the car or «Contestar hablando» is on
    const out = K.next(flow, { type: 'message', item, locked: Boolean(lockedLine()), lang: lg }, Date.now());
    move(out);
    show(out.say, out.face);
  });

  // the app's status, once: she may be in car mode already when this page loads
  call('car:status').then((s) => { carOn = Boolean(s?.on); anywhere = Boolean(s?.anywhere); }).catch(() => {});

  return {
    get on() { return carOn; },
    /** listen.js: what you said. { line, face } when it is part of a car-mode conversation, else null (nothing changes). */
    async heard(text, lg = 'en') {
      const out = K.next(flow, { type: 'heard', said: text, lang: lg, carOn: carOn || anywhere }, Date.now());
      if (out.ignored && !out.expired) return null;
      move(out);
      if (out.read) return { line: await readBack(lg), face: 'smug' };
      if (out.send) {
        const to = await call('note:reply', out.send).catch(() => null);
        return { line: K.line(lg, to ? 'sent' : 'failed'), face: to ? 'smug' : 'aside' };
      }
      return out.say ? { line: out.say, face: out.face } : null;
    },
  };
}
