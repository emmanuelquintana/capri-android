// (1.17.x) Her chat while the AI answers: what she is waiting for, shown on her panel, with a Cancel button after 4 s;
// and a failed answer said in one phrase, with the button that fixes it (retry, the free AI, Wi-Fi, a permission…).
// A wrapper installed once from host.js: window.host.chatSend stays the same for everyone else. Voice and background
// asks (docsum, initiative, dictation…) pass through untouched. The words are in waiting-core.js; the fixes are
// selfcheck.js's run() (the same as «revísate»). Never throws into chat.js: the real result always comes back.

import { on, call, send } from './native.js';
import { stageOf, waitLine, cancelLabel, cancelledLine, fixLabel, failLine, planFor, planFromProblem, isCancelSay, micKind } from './waiting-core.js';
import { reportLabel } from './bugreport-core.js';
import { look, run } from './selfcheck.js';

const SYSTEM_PAGES = ['wifi', 'mic', 'overlay', 'battery', 'notify'];

// your last words, as typed (chat.js adds a note for her after them)
function lastUserText(messages) {
  const last = [...(messages || [])].reverse().find((m) => m?.role === 'user');
  return String(last?.content || '').replace(/\n\n\(Note for you, never repeat it:[\s\S]*$/, '');
}

function resend(text) {
  try {
    if (text && window.dev?.chat?.open) window.dev.chat.send(text);
  } catch {}
}

async function onPick(fix, text, report) {
  try {
    window.dev?.panel?.setActions([]);
    // (1.18) «Reportar con un toque»: the one-tap report dialog (QuickReport.kt) opens; nothing else happens here
    if (fix === 'report') return send('report:quick', { kind: report?.kind || 'other', code: String(report?.code || '').slice(0, 20) });
    if (fix === 'retry') return resend(text);
    const ok = await run(fix).catch(() => false);
    if (fix === 'ai_free' && ok) resend(text);
    // a system page (Wi-Fi, microphone, overlay, battery) is opened by run(): nothing else to do
  } catch {}
}

async function waitedFor(args, lang, original) {
  const start = Date.now();
  let gotWord = false;
  let fell = '';
  let cancelled = false;
  let shown = '';
  let withCancel = false;
  const offDelta = on('chat:delta', (msg) => {
    if (msg?.id === args.id) gotWord = true;
  });
  const offFell = on('chat:fell', (msg) => {
    fell = msg?.name || '—';
  });
  const tick = setInterval(() => {
    try {
      const chat = window.dev?.chat;
      const panel = window.dev?.panel;
      if (gotWord || !chat?.open || !panel) return;
      const stage = stageOf((Date.now() - start) / 1000);
      const line = waitLine(lang(), stage, { fell, name: fell });
      if (line && line !== shown) {
        shown = line;
        panel.stream(line);
      }
      if (stage && !withCancel) {
        withCancel = true;
        panel.setActions([{ id: 'cancel', label: cancelLabel(lang()) }], () => {
          cancelled = true;
          window.host.chatStop(args.id);
        });
      }
    } catch {}
  }, 1000);

  let res;
  try {
    res = await original(args);
  } finally {
    clearInterval(tick);
    offDelta();
    offFell();
    try {
      if (withCancel) window.dev?.panel?.setActions([]);
    } catch {}
  }

  if (cancelled) return { ok: false, code: 'busy', busyText: cancelledLine(lang()) };
  if (!res || res.ok) return res;
  afterFailure(res, lang, args, lastUserText(args.messages)); // (not waited for: chat.js prints its text at once, the button follows)
  return res;
}

// a failed answer: the plan (or the selfcheck's own look when the error says nothing), then the button after chat.js's text
async function afterFailure(res, lang, args, text) {
  try {
    const free = (await Promise.race([
      window.host.chatStatus?.().catch(() => ({})) ?? Promise.resolve({}),
      new Promise((r) => setTimeout(() => r({}), 3000)),
    ]))?.provider === 'pollinations';
    const online = navigator.onLine !== false;
    let plan = planFor(res, { free, online });
    if ((!plan || plan.kind === 'other') && res.error !== 'stopped' && res.code !== 'too_long') {
      const list = await look().catch(() => []);
      for (const problem of list || []) {
        if (!problem?.fix) continue;
        const found = planFromProblem(problem);
        if (found) {
          plan = found;
          break;
        }
      }
    }
    if (!plan) return;
    // on the PC only the fixes that can be done there are offered
    if (window.capriDesktop && !['ai_free', 'retry', 'voice_on'].includes(plan.fix)) return;
    const failing = ['offline', 'mic', 'ears', 'key'].includes(plan.kind);
    const label = fixLabel(lang(), plan.fix);
    if (!label) return;
    // (1.18) a failed answer the app can't fix by itself (key, busy, free AI busy, other) also offers the report (not on the PC)
    const reportable = !window.capriDesktop && ['key', 'busy', 'freebusy', 'other'].includes(plan.kind);
    const actions = [{ id: plan.fix, label, primary: true }];
    if (reportable) actions.push({ id: 'report', label: reportLabel(lang()) });
    // after chat.js has printed its own failure text (it does so right after this returns)
    {
      try {
        const chat = window.dev?.chat;
        const panel = window.dev?.panel;
        if (!chat?.open || !panel || chat.turn) return; // a new message meanwhile: nothing to fix there
        if (failing) panel.stream(failLine(lang(), plan.kind), { done: true });
        panel.setActions(actions, (fix) => onPick(fix, text, { kind: plan.kind, code: res.code }));
      } catch {}
    }
  } catch {}
}

// (1.17) her voice ask while she thinks: the same Cancel as the chat, and «cancela» said aloud
let voiceWait = null; // { id, gotWord }: her ask by voice, until its first word
let langOf = () => 'en';
const micSeen = new Map(); // kind:fix -> when she last told it (once per 30 minutes)
let micTimer = null;

function cancelVoice() {
  try {
    if (window.dev?.cancelAsking?.()) {
      window.dev.panel?.say({ kind: 'info', face: 'smug', line: cancelledLine(langOf()), quote: '', hold: 2500 });
      return true;
    }
  } catch {}
  return false;
}

async function waitedForVoice(args, lang, original) {
  const start = Date.now();
  const w = { id: args.id, gotWord: false };
  let fell = '';
  let shownFell = false;
  voiceWait = w;
  const offDelta = on('chat:delta', (msg) => {
    if (msg?.id === args.id) w.gotWord = true;
  });
  const offFell = on('chat:fell', (msg) => {
    fell = msg?.name || '—';
  });
  const tick = setInterval(() => {
    try {
      if (w.gotWord || voiceWait !== w) return;
      const p = window.dev?.panel;
      if (!p) return;
      if (fell && !shownFell) {
        shownFell = true;
        p.say({
          kind: 'info', face: 'aside', line: waitLine(lang(), 'thinking', { fell, name: fell }), quote: '', hold: null,
          actions: [{ id: 'cancel', label: cancelLabel(lang()) }], onAction: () => cancelVoice(),
        });
        return;
      }
      // (her other spoken wait lines replace the panel and drop the button: this puts it back)
      if ((Date.now() - start) / 1000 >= 2 && !p.current?.actions?.some((a) => a.id === 'cancel')) {
        p.setActions([{ id: 'cancel', label: cancelLabel(lang()) }], () => cancelVoice());
      }
    } catch {}
  }, 1000);

  let res;
  try {
    res = await original(args);
  } finally {
    clearInterval(tick);
    offDelta();
    offFell();
    if (voiceWait === w) voiceWait = null;
    try {
      if (window.dev?.panel?.current?.actions?.some((a) => a.id === 'cancel')) window.dev.panel.setActions([]);
    } catch {}
  }
  return res; // never replaced: listen.js drops a cancelled answer itself (current())
}

// (1.17) Android only: a microphone or ears problem is told outside the chat too, with the button that fixes it
async function micWatch() {
  try {
    const dev = window.dev;
    if (document.hidden || dev?.chat?.open || dev?.asking?.()) return;
    const facts = await call('doctor:facts').catch(() => null);
    const plan = micKind(facts);
    if (!plan) return;
    const key = `${plan.kind}:${plan.fix}`;
    if (Date.now() - (micSeen.get(key) || 0) < 30 * 60 * 1000) return;
    micSeen.set(key, Date.now());
    const line = failLine(langOf(), plan.kind);
    const c = dev?.capri;
    if (c && (c.hidden || c.stowed || c.dormant)) {
      send('notify:wink', { line, face: 'aside' });
      return;
    }
    // (1.18) ears: the report button too (a second action, not primary)
    const actions = [{ id: plan.fix, label: fixLabel(langOf(), plan.fix), primary: true }];
    if (plan.kind === 'ears') actions.push({ id: 'report', label: reportLabel(langOf()) });
    dev?.panel?.say({
      kind: 'info', face: 'aside', line, quote: '', hold: 14000,
      actions,
      onAction: (fix) => {
        window.dev?.panel?.setActions([]);
        if (fix === 'report') return send('report:quick', { kind: 'ears', code: '' });
        run(fix).catch(() => {});
      },
    });
  } catch {}
}

export function waiting({ lang }) {
  langOf = lang;
  if (window.dev) {
    window.dev.waiting = {
      heard(text) {
        if (!voiceWait || voiceWait.gotWord) return false;
        if (!isCancelSay(text)) return false;
        cancelVoice();
        return true;
      },
    };
  }
  if (!window.capriDesktop && !micTimer) {
    try {
      micTimer = setTimeout(() => {
        micWatch();
        micTimer = setInterval(micWatch, 45000);
      }, 25000);
    } catch {}
  }
  if (!window.dev?.chat || !window.host?.chatSend) return;
  if (window.host.chatSend.waiting) return;
  const original = window.host.chatSend;
  const wrapped = function (args = {}) {
    try {
      const chat = window.dev?.chat;
      const chatTurn = !args?.background && chat?.open && chat.turn === args?.id;
      if (chatTurn) return waitedFor(args, lang, original);
      const voiceTurn = !args?.background && !chat?.open && window.dev?.asking?.()?.id === args?.id;
      if (voiceTurn) return waitedForVoice(args, lang, original);
    } catch {}
    return original(args);
  };
  wrapped.waiting = true;
  window.host.chatSend = wrapped;
}
