// Visitas y retos con amigos (1.18, Emma: «la Capri de un amigo aparece un rato en tu pantalla» y «retar a un amigo en los
// minijuegos»). Her side in her overlay: a friend's Capri comes over for a few minutes (a small figure with the friend's outfit,
// a fixed greeting, and her saying what she thinks), and a code found in your chat opens the Amigos screen (friends.html), where
// YOU decide. No server, no account: the codes are in friends-core.js. Nothing is spoken (no recorded phrase exists yet).
//   friends({ lang, cfg }) → { ask, check, active, show, bye }
// The Amigos screen asks for a visit through the queue (friends-store.js) and she picks it up every few seconds.

import { findCode, GREETINGS } from './friends-core.js';
import { line, greetingLine, asksFriends } from './friends-words.js';
import { loadBook, saveBook, takeQueue, setIncoming, setHere, clearHere } from './friends-store.js';
import { noteVisit } from './friends-core.js';
import { send } from './native.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock: no visits (nor the friends' names) while it is locked

const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const TICK = 4000;
const WAIT_MAX = 10 * 60000; // a visit that finds her busy waits this long, then it is dropped
const WARDROBE = new URL('../capri/assets/capri/wardrobe/', import.meta.url).href;
const FULL = new URL('../capri/assets/capri/capri-full.png', import.meta.url).href;

const CSS = `
.capri-visitor{position:fixed;z-index:4;width:96px;pointer-events:none;opacity:0;transform:translateY(14px);transition:opacity .45s ease-out,transform .45s ease-out;filter:drop-shadow(0 0 8px rgba(0,240,255,.55))}
.capri-visitor.is-in{opacity:1;transform:none}
.capri-visitor__img{display:block;width:96px;height:auto}
.capri-visitor__name{display:block;margin:2px auto 0;max-width:110px;text-align:center;font:700 10px/1.2 var(--font-mono,monospace);letter-spacing:.1em;text-transform:uppercase;color:#00f0ff;text-shadow:0 0 6px #000}
html:not([data-motion="off"]) .capri-visitor.is-in .capri-visitor__img{animation:capri-visitor-bob 2.4s ease-in-out infinite}
@keyframes capri-visitor-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
`;

/** Quiet: no visitor while you are away, in a call, focus or zen, locked, in her chat, or playing. */
function quiet(cfg) {
  const dev = window.dev || {};
  const { capri, chat, panel } = dev;
  const c = cfg?.() || {};
  return Boolean(
    document.hidden || !capri || capri.hidden || capri.stowed || capri.dormant || c.visible === false
    || chat?.open || chat?.turn || panel?.current || c.gamer || c.streaming || c.perfMode === 'lite'
    || dev.quietNow?.() || dev.callmode?.active || lockedLine(),
  );
}

export function friends({ lang, cfg } = {}) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  const panel = () => window.dev?.panel;
  let current = null; // { el, name, timer, spot }
  let waiting = [];

  function place() {
    if (!current) return;
    const capri = window.dev?.capri;
    const w = innerWidth || 360;
    const x = Number(capri?.pos?.x) || w - 200;
    const feet = Number(capri?.pos?.y) || innerHeight - 6;
    const left = Math.max(8, Math.min(w - 104, x + (x > w / 2 ? -150 : 150) - 48));
    current.el.style.left = `${Math.round(left)}px`;
    current.el.style.bottom = `${Math.max(0, Math.round(innerHeight - feet))}px`;
  }

  function mount(outfit, name) {
    if (!document.getElementById('capri-visitor-css')) {
      const st = document.createElement('style');
      st.id = 'capri-visitor-css';
      st.textContent = CSS;
      document.head.append(st);
    }
    const el = document.createElement('div');
    el.className = 'capri-visitor';
    el.setAttribute('aria-hidden', 'true');
    const img = new Image();
    img.className = 'capri-visitor__img';
    img.alt = '';
    img.onerror = () => { img.onerror = null; img.src = FULL; }; // an outfit this phone does not have: the normal one
    img.src = outfit === 'default' ? FULL : `${WARDROBE}outfit-${outfit}.png`;
    const tag = document.createElement('span');
    tag.className = 'capri-visitor__name';
    tag.textContent = name; // text only: the name is what YOU called your friend
    el.append(img, tag);
    document.body.append(el);
    return el;
  }

  function unmount() {
    if (!current) return;
    const { el } = current;
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 600);
    clearTimeout(current.timer);
    current = null;
    clearHere();
  }

  /** A visit now: { outfit, greeting, minutes, name, who? }. false when one is already here. */
  function show(v) {
    if (current) return false;
    const l = L();
    const name = String(v.name || '').slice(0, 16) || '…';
    const el = mount(v.outfit || 'default', name);
    current = { el, name, timer: 0 };
    setHere({ name, outfit: v.outfit || 'default', until: Date.now() + Math.max(1, Number(v.minutes) || 5) * 60000 }); // the games page shows who is here
    place();
    requestAnimationFrame(() => el.classList.add('is-in'));
    const dev = window.dev || {};
    try { dev.capri?.perform?.('hop', dev.capri.towardCenter?.() || 1); } catch { /* no jump here */ }
    panel()?.say?.({ kind: 'info', face: 'laugh', line: line(l, 'arrive', name), hold: 6500 });
    const gi = Math.max(0, Math.min(GREETINGS.length - 1, v.greeting | 0));
    setTimeout(() => { if (current?.el === el) panel()?.say?.({ kind: 'info', face: 'smug', line: greetingLine(L(), gi, name), hold: 7000 }); }, 7500);
    current.timer = setTimeout(() => leave(false), Math.max(1, Number(v.minutes) || 5) * 60000);
    if (v.who) saveBook(noteVisit(loadBook(), v.who, Date.now()));
    return true;
  }

  function leave(early) {
    if (!current) return;
    const name = current.name;
    unmount();
    panel()?.say?.({ kind: 'info', face: 'smug', line: line(L(), early ? 'leaveEarly' : 'leave', name), hold: 6500 });
  }

  /** Called every few seconds: what the Amigos screen asked for, and the visits that were waiting for her to be free. */
  function check() {
    for (const q of takeQueue()) {
      if (q?.t === 'bye') { leave(true); continue; }
      if (q?.t === 'visit' && typeof q.outfit === 'string') waiting.push({ ...q, at: Date.now() });
    }
    waiting = waiting.filter((q) => Date.now() - q.at < WAIT_MAX).slice(-5);
    if (current) { place(); return; }
    if (!waiting.length || quiet(cfg)) return;
    show(waiting.shift());
  }

  const timer = setInterval(check, TICK);
  timer?.unref?.();

  return {
    /** What she says to a sentence about friends: { line, face, private:true }, or null when it is anything else. */
    ask(said) {
      const text = String(said || '');
      if (text.length > 600) return null;
      const l = L();
      const code = findCode(text);
      if (code) {
        setIncoming(code);
        try { send('page:open', { page: 'friends' }); } catch { /* no page bridge here: the line is still said */ }
        return { line: line(l, 'code'), face: 'smug', private: true };
      }
      if (asksFriends(text)) {
        try { send('page:open', { page: 'friends' }); } catch { /* the same */ }
        return { line: line(l, 'open'), face: 'smug', private: true };
      }
      return null;
    },
    check,
    active: () => (current ? { name: current.name } : null),
    show,
    bye: () => leave(true),
  };
}
