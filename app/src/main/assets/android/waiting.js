// (1.17.x) Her chat while the AI answers: what she is waiting for, shown on her panel, with a Cancel button after 4 s;
// and a failed answer said in one phrase, with the button that fixes it (retry, the free AI, Wi-Fi, a permission…).
// A wrapper installed once from host.js: window.host.chatSend stays the same for everyone else. Voice and background
// asks (docsum, initiative, dictation…) pass through untouched. The words are in waiting-core.js; the fixes are
// selfcheck.js's run() (the same as «revísate»). Never throws into chat.js: the real result always comes back.

import { on } from './native.js';
import { stageOf, waitLine, cancelLabel, cancelledLine, fixLabel, failLine, planFor, planFromProblem } from './waiting-core.js';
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

async function onPick(fix, text) {
  try {
    window.dev?.panel?.setActions([]);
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
    // after chat.js has printed its own failure text (it does so right after this returns)
    {
      try {
        const chat = window.dev?.chat;
        const panel = window.dev?.panel;
        if (!chat?.open || !panel || chat.turn) return; // a new message meanwhile: nothing to fix there
        if (failing) panel.stream(failLine(lang(), plan.kind), { done: true });
        panel.setActions([{ id: plan.fix, label, primary: true }], (fix) => onPick(fix, text));
      } catch {}
    }
  } catch {}
}

export function waiting({ lang }) {
  if (!window.dev?.chat || !window.host?.chatSend) return;
  if (window.host.chatSend.waiting) return;
  const original = window.host.chatSend;
  const wrapped = function (args = {}) {
    try {
      const chat = window.dev?.chat;
      const chatTurn = !args?.background && chat?.open && chat.turn === args?.id;
      if (chatTurn) return waitedFor(args, lang, original);
    } catch {}
    return original(args);
  };
  wrapped.waiting = true;
  window.host.chatSend = wrapped;
}
