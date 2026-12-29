// Modo llamada (1.17): see callmode-core.js. The live conversation (Ears.kt) is the call; this is its life on her page:
// a small «En llamada 02:13 · Colgar» pill, her initiative when you go quiet, lines that never repeat, and «cuelga».

import { on, send, call as call_ } from './native.js';
import * as K from './callmode-core.js';

const LOCALES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };
const WORD = {
  es: { on: 'En llamada' }, en: { on: 'On a call' }, fr: { on: 'En appel' },
  pt: { on: 'Em chamada' }, ru: { on: 'Звонок' }, vi: { on: 'Đang gọi' },
  ja: { on: '通話中' }, de: { on: 'Im Anruf' }, it: { on: 'In chiamata' },
};

export function callMode({ lang }) {
  let call = null;
  let recent = [];
  let timer = 0;
  let busy = false; // she's speaking, you are, or she's working on an answer
  const voices = new Set();
  let youTalking = false;
  let thinking = false;
  const L = () => (LOCALES[lang()] ? lang() : 'en');
  const dev = () => window.dev;

  const pill = document.createElement('div');
  pill.className = 'capri-call';
  pill.hidden = true;
  pill.innerHTML = '<span class="dot"></span><b></b>';
  document.body.append(pill);
  const label = pill.querySelector('b');
  const draw = () => {
    if (!call) return;
    const s = Math.floor((Date.now() - call.at) / 1000);
    label.textContent = `${(WORD[L()] || WORD.en).on} ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  const say = (line, face = 'smug') => {
    if (!line || !call) return;
    recent = K.remember(recent, line);
    K.spoke(call, 'her', Date.now());
    const d = dev();
    if (d && !d.chat?.open) d.panel?.say({ kind: 'info', face, line, quote: '', hold: Math.max(5000, line.length * 55) });
    send('voice:say', { id: `call-${Date.now()}`, kind: 'answer', text: line, lang: LOCALES[L()] });
  };

  async function askAI(initiative) {
    const d = dev();
    if (!d?.chat || thinking) return '';
    const status = await window.host.chatStatus().catch(() => ({ ok: false }));
    if (!status.ok) return '';
    thinking = true;
    try {
      const note = `(Note for you, never repeat it: ${K.callNote({ recent, language: d.chat.languageNote?.() || '', initiative })})`;
      const prompt = initiative ? '(the user is quiet; you start talking)' : '';
      const messages = [
        { role: 'system', content: d.chat.persona() },
        ...d.chat.history.slice(-16),
        { role: 'user', content: `${prompt}\n\n${note}`.trim() },
      ];
      const guard = new Promise((r) => setTimeout(() => r({ ok: false }), 25000));
      const res = await Promise.race([window.host.chatSend({ id: Date.now(), messages }).catch(() => ({ ok: false })), guard]);
      if (!res?.ok || !call) return '';
      return String(res.text || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/[*_`#]/g, '').trim();
    } finally { thinking = false; }
  }

  async function tick() {
    if (!call) return draw();
    draw();
    const what = K.next(call, { now: Date.now(), busy: busy || youTalking || thinking || window.dev?.chat?.open === true, rand: Math.random() });
    if (what === 'idle') return;
    const l = L();
    if (what === 'end') {
      say(K.fixed('end', l, recent), 'aside');
      setTimeout(hangUp, 5000);
      call.ended = true;
      return;
    }
    // the clock restarts now, so a slow AI doesn't make her speak twice
    K.spoke(call, 'her', Date.now());
    call.tries += 1;
    if (what === 'check') return say(K.fixed('check', l, recent), 'look');
    const angle = K.angleFor(call.tries, Math.floor(Date.now() / 60000));
    let line = await askAI(angle);
    if (!call) return;
    if (!line || K.repeats(line, recent)) return; // nothing new to say: she lets the quiet be, and tries later
    const d = dev();
    if (d?.chat) { d.chatVoiceSkip = true; try { d.chat.remember({ role: 'assistant', content: line }); } finally { d.chatVoiceSkip = false; } }
    say(line);
  }

  function start() {
    if (call) return;
    call = K.newCall(Date.now());
    recent = [];
    pill.hidden = false;
    draw();
    timer = setInterval(() => tick().catch(() => {}), 2000);
  }
  function stop() {
    if (!call) return;
    call = null;
    clearInterval(timer);
    pill.hidden = true;
    voices.clear(); youTalking = false;
  }

  /** «cuelga»: she says goodbye and the call ends. */
  function hangUp(goodbye = false) {
    if (!call) return;
    if (goodbye) say(K.fixed('bye', L(), recent), 'laugh');
    setTimeout(() => send('voice:call', { on: false }), goodbye ? 2500 : 0);
  }

  on('live:call', ({ on: now } = {}) => {
    if (now && (window.dev?.practice?.active || window.dev?.school?.active)) return; // (1.18) a practice or study session has the mic: not a call
    if (now && window.capriDictating) return; // (1.17) the mic is open for «Dictar y pulir», not a call
    if (now) start();
    else stop();
  });
  on('ears:speech', ({ on: yes } = {}) => { youTalking = Boolean(yes); if (yes && call) K.spoke(call, 'you', Date.now()); });
  on('voice:event', (e = {}) => {
    if (!call || !e.id) return;
    if (['VOICE_REQUESTED', 'VOICE_PREPARING', 'VOICE_STARTED', 'VOICE_READY'].includes(e.state)) voices.add(e.id);
    else if (['VOICE_FINISHED', 'VOICE_CANCELLED', 'VOICE_ERROR', 'VOICE_UNAVAILABLE'].includes(e.state)) { voices.delete(e.id); if (!voices.size) K.spoke(call, 'her', Date.now()); }
    busy = voices.size > 0;
  });

  return {
    get active() { return Boolean(call); },
    start: () => call_('voice:call', { on: true }).then((ok) => {
      if (!ok) return dev()?.panel?.say({ kind: 'info', face: 'aside', line: K.fixed('busy', L()), quote: '', hold: 6000 });
      // (1.17.3) a call that shows «En llamada» but can't hear you says why and ends (a phone without the permission or the voice model)
      setTimeout(async () => {
        if (!call) return;
        const why = K.whyDeaf(await call_('voice:callState').catch(() => ''));
        if (!why || !call) return;
        dev()?.panel?.say({ kind: 'info', face: 'aside', line: K.fixed(why, L()), quote: '', hold: 9000 });
        send('voice:say', { id: `call-${Date.now()}`, kind: 'answer', text: K.fixed(why, L()), lang: LOCALES[L()] });
        setTimeout(() => send('voice:call', { on: false }), 300);
      }, 4000);
    }).catch(() => {}),
    hangUp,
    /** what you said in the call: true when it was a hang up (she says bye, the call ends) */
    heard(text) {
      if (!call) return false;
      K.spoke(call, 'you', Date.now());
      if (K.wantsHangUp(text)) { hangUp(true); return true; }
      return false;
    },
    /** what she answered you in the call (listen.js) */
    answered(line) { if (call && line) { recent = K.remember(recent, line); K.spoke(call, 'her', Date.now()); } },
    /** the note for her AI while in the call (replaces the plain "short, spoken" one) */
    note: () => (call ? K.callNote({ recent, language: dev()?.chat?.languageNote?.() || '' }) : ''),
    wantsCall: K.wantsCall,
  };
}
