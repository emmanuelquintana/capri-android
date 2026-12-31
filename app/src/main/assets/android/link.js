// "Capri, manda esto a mi compu" / "manda esto a mi celular" (1.17.0): her side of the phone ↔ PC link, by voice or in her chat.
// The same file runs on the phone and on the PC. The words are link-core.js; the transfer is Link.kt (phone) and link.rs (PC):
// same Wi-Fi, encrypted, no server, nothing accepted from a device you did not pair, and what arrives is never opened by itself.
//   linkAsk(text, lang):  { line, face } at once (the real answer comes after, in her chat or her bubble), or null
// asks.js calls it from extraAsk.

import { call, on } from './native.js';
import { askLink, linkLine, deviceWord, describeItem, reasonLine, LANGS } from './link-core.js';

const DESKTOP = !!window.capriDesktop;
const OTHER = DESKTOP ? 'phone' : 'pc'; // the device she talks to from here
const ME = DESKTOP ? 'pc' : 'phone';

let lastLang = (() => { const l = String(navigator.language || 'en').slice(0, 2).toLowerCase(); return LANGS.includes(l) ? l : 'en'; })();
let linked = { on: false, name: '' };
const refresh = () => call('link:state').then((s) => {
  const d = s?.devices?.[0];
  linked = { on: !!(s?.on ?? d), name: String(d?.name || s?.name || '').slice(0, 60) };
  return s;
}).catch(() => null);
refresh();

/** Says it in her chat when it is open, else in her bubble (the same as phone-act.js). */
function deliver(line, face = 'smug') {
  if (!line) return;
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 9000 });
}

const why = (e) => String(e?.message || e || '').replace(/^Error:\s*/, '').slice(0, 160);
const say = (lang, key, vars) => linkLine(lang, key, { device: deviceWord(lang, OTHER), ...vars });

async function doSend(text, lang) {
  let body = String(text || '').trim();
  if (!body) {
    // what you copied (Android only lets her read it while her panel is in front)
    body = String(await call('clipboard:read').catch(() => '') || '').trim();
  }
  if (!body) return deliver(say(lang, DESKTOP ? 'noTextPc' : 'noText'), 'aside');
  try {
    const r = await call('link:send', { text: body });
    await refresh();
    const name = r?.name || linked.name;
    deliver(say(lang, DESKTOP ? 'queued' : 'sent', { name }), 'smug');
  } catch (e) {
    const m = why(e);
    if (m === 'not-found') deliver(say(lang, 'notFound'), 'aside');
    else if (m === 'not-paired') deliver(say(lang, DESKTOP ? 'needPairPc' : 'needPair'), 'aside');
    else deliver(say(lang, 'failed', { why: reasonLine(lang, m) }), 'aside');
  }
}

async function doPair(code, lang) {
  try {
    const r = await call('link:pair', { code });
    await refresh();
    deliver(say(lang, 'paired', { name: r?.name || linked.name }), 'laugh');
  } catch (e) {
    const m = why(e);
    deliver(say(lang, m === 'not-found' ? 'notFound' : m === 'bad-code' ? 'badCode' : 'failed', { why: reasonLine(lang, m) }), 'aside');
  }
}

/** What she does for this sentence, or null when it is not about the link. */
export function linkAsk(text, lang) {
  const a = askLink(text);
  if (!a) return null;
  lastLang = lang || lastLang;
  switch (a.what) {
    case 'code':
      if (DESKTOP) return null; // the PC makes the code; only the phone types it
      doPair(a.code, lang);
      return { line: say(lang, 'working'), face: 'look' };
    case 'pair':
      return { line: say(lang, DESKTOP ? 'askCodePc' : 'askCode'), face: 'smug' };
    case 'unpair':
      if (a.to === ME) return null;
      call('link:forget', DESKTOP ? { id: '' } : null).then(refresh).catch(() => {}); // PC: the panel removes one by id; voice removes all of them
      return { line: say(lang, 'unpaired'), face: 'smug' };
    case 'status':
      if (a.to === ME) return null;
      if (!linked.on) return { line: say(lang, 'statusNone'), face: 'aside' };
      if (DESKTOP) return { line: say(lang, 'statusPaired', { name: linked.name }), face: 'smug' };
      call('link:ping').then((r) => deliver(say(lang, r?.found ? 'statusOn' : 'statusOff', { name: linked.name }), r?.found ? 'smug' : 'aside')).catch(() => deliver(say(lang, 'statusOff', { name: linked.name }), 'aside'));
      return { line: say(lang, 'working'), face: 'look' };
    case 'check':
      if (DESKTOP || !linked.on) return DESKTOP ? null : { line: say(lang, 'needPair'), face: 'aside' };
      call('link:pull').then((r) => { if (!r?.got) deliver(say(lang, 'nothing'), 'smug'); }).catch(() => deliver(say(lang, 'notFound'), 'aside'));
      return { line: say(lang, 'working'), face: 'look' };
    case 'send':
      if (a.to !== OTHER) return null; // "send it to my phone" on the phone is something else
      if (!linked.on) return { line: say(lang, DESKTOP ? 'needPairPc' : 'needPair'), face: 'aside' };
      doSend(a.text, lang);
      return { line: say(lang, 'working'), face: 'look' };
    default:
      return null;
  }
}

// something arrived from the other device (Link.kt / link.rs emit it): she says it, and the PC also shows a system notification
on('link:received', (item) => {
  if (item?.k === 'lists') return; // (1.17) your lists come silently (lists.js): no bubble, no notification
  const lang = lastLang;
  const line = say(lang, DESKTOP ? 'gotPc' : 'got', { what: describeItem(item, lang) });
  deliver(line, 'smug');
  if (DESKTOP) call('notify:show', { title: 'Capri', body: line }).catch(() => {});
});
