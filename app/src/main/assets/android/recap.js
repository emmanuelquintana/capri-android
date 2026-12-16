// Tu recap (1.16.1, PageActivity "recap", recap.html): your year with Capri in slides, Stories style.
// Bar on top, tap right/left to move, hold to pause, ✕ to close, auto-advance every 6 s (the share slide waits for you).
// Her animations (recap-anim.js) play in each slide, cel by cel. Her voice says each slide's line: her recorded phrase
// (recap.* in her pack, as her own answer, never in another voice). On the first slide (intro) her phrase comes first and
// then your name, said by the app (Fish, her neural voice or the phone's). When she doesn't know your name yet, the intro
// asks it («¿Cómo te llamo?») and keeps it through recapSetName.
// «Cómo hemos crecido» is the growth view. The logic of the slides, the persona and the card is in recap-core.js; this
// file only puts it on the screen and talks to the app's bridge.
// (1.16.3) Without the app's bridge (PC, iOS) the name is kept in localStorage «capri.recap.name»: the other platform's
// bridge can read it there, and the page reads it when there's no bridge.
import { applyPageMotion } from './motion-page.js';
import './icons.js';
import { buildSlides, segments, langOf, fmt, tr, growthItems, drawCard, caption, reminder } from './recap-core.js';
import { mountAnim, figure } from './recap-anim.js';

const bridge = window.CapriPage;
const AUTO_MS = 6000;
const VOICE_KEY = 'capri.recap.voice';
const NAME_KEY = 'capri.recap.name'; // (1.16.3) your name where there's no app bridge (PC, iOS)
const TAG_KEY = 'capri.recap.tagged';
const TAGS = '@emma180516_ @emmanuel__torre';
// (1.16.2) the music under the slides: recap-bed.m4a. The app plays it itself (recapMusic, PageActivity); a browser
// without that bridge (PC, iOS) plays it with an <audio> from the first touch on the page.
const BED_URL = 'recap-bed.m4a';
const BED_VOL = 0.2;   // the browser's <audio>
const BED_DUCK = 0.05; // lower while her line is said (browser only: the app lowers its own)

// the app's bridge (PageActivity.Bridge): a missing method is a no-op, so the page also runs in a plain browser
const call = (method, ...args) => {
  try { return bridge?.[method]?.(...args); } catch (err) { console.error(`[capri] recap ${method} failed`, err); return undefined; }
};
const nativeMusic = typeof bridge?.recapMusic === 'function';
const hasBridge = typeof bridge?.recapSnapshot === 'function';
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const lang = langOf(info.lang);
const storedName = (() => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } })();
const $ = (sel) => document.querySelector(sel);
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const btn = (label, onTap, cls = 'btn--ghost') => {
  const b = make('button', `btn ${cls}`, label);
  b.type = 'button';
  b.addEventListener('click', (e) => { e.stopPropagation(); onTap(); });
  return b;
};
const reduced = () => document.documentElement.dataset.motion === 'off' || info.motion === 'off' || info.motion === 'reduced'
  || matchMedia('(prefers-reduced-motion: reduce)').matches;

applyPageMotion();
document.documentElement.lang = lang;

let snap = {};
try { snap = JSON.parse(call('recapSnapshot') || '{}') || {}; } catch { snap = {}; }
let name = String(info.name || snap.callName || snap.name || (hasBridge ? '' : storedName)).trim();
let slides = buildSlides(snap, { lang, name });

// ---------- voice ----------
let voiceOn = (() => { try { return localStorage.getItem(VOICE_KEY) !== '0'; } catch { return true; } })();
function setVoiceUi() {
  const b = $('#voice');
  b.innerHTML = CapriIcons.svg(voiceOn ? 'volume' : 'volume-off', 18);
  b.setAttribute('aria-label', tr(lang, voiceOn ? 'ui.voiceOn' : 'ui.voiceOff'));
  b.setAttribute('aria-pressed', String(voiceOn));
}

// her line of a slide: her recorded phrase for the slide when her pack has it (its words replace the page's own line).
// (1.16.3) The intro says your name right after that phrase: the app queues it (PageActivity.recapNameSoon) and never
// holds the slide. «phrase: false» says only the name (the intro again, after you gave it).
function speak(slide, node, { phrase = true } = {}) {
  if (!voiceOn) return;
  if (phrase && slide.event) {
    const said = call('recapSay', slide.event, lang);
    if (typeof said === 'string' && said) {
      duckMusic(3000);
      const line = node.querySelector('.slide__say');
      if (line) line.textContent = said; // the words she really says
    }
  }
  if (slide.kind === 'intro' && slide.name) call('recapName', slide.name, lang);
}

// ---------- music (1.16.2): the bed under the slides; on with her voice, after the first touch on the page ----------
let bedEl = null;    // the browser's <audio> (only without the app's bridge)
let musicOn = false; // it should be playing
let duckTimer = 0;
function musicStart() {
  if (!voiceOn) return;
  musicOn = true;
  if (nativeMusic) { call('recapMusic', true); return; }
  if (!bedEl) {
    bedEl = new Audio(BED_URL);
    bedEl.loop = true;
    bedEl.volume = BED_VOL;
  }
  bedEl.play()?.catch((err) => console.warn('[capri] recap music', err));
}
function musicStop() {
  musicOn = false;
  if (nativeMusic) { call('recapMusic', false); return; }
  if (bedEl) { bedEl.pause(); bedEl.currentTime = 0; }
}
// the browser's bed goes lower a moment while her line is said (the app's player does that itself)
function duckMusic(ms) {
  if (nativeMusic || !bedEl) return;
  bedEl.volume = BED_DUCK;
  clearTimeout(duckTimer);
  duckTimer = setTimeout(() => { if (bedEl) bedEl.volume = BED_VOL; }, ms);
}

// ---------- the slides ----------
const bars = $('#bars');
let fills = [];
function buildBars() {
  bars.textContent = '';
  fills = slides.map(() => {
    const b = make('span', 'bar');
    const f = make('i');
    b.appendChild(f);
    bars.appendChild(b);
    return f;
  });
}

// a template with its numbers: each number is counted up (countUp), the rest is text
function fill(node, template, vars) {
  node.textContent = '';
  for (const part of segments(template, vars)) {
    if (part.t === 'num') {
      const s = make('span', 'num', reduced() ? fmt(part.v, lang) : '0');
      s.dataset.count = String(part.v);
      node.appendChild(s);
    } else node.appendChild(document.createTextNode(part.v));
  }
}

function countUp(root) {
  const nodes = [...root.querySelectorAll('.num[data-count]')];
  if (reduced()) { nodes.forEach((n) => { n.textContent = fmt(Number(n.dataset.count), lang); }); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / 1100);
    const e = 1 - Math.pow(1 - p, 3);
    for (const n of nodes) n.textContent = fmt(Math.round(Number(n.dataset.count) * e), lang);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// «Sube el volumen»: a small note on the slide while the media volume is at 0 (her voice can't be heard then)
function muteNote() {
  return snap.muted ? make('p', 'slide__mute', tr(lang, 'ui.muted')) : null;
}

let cardUrl = null;
// the share card, 1080 × 1920, as a PNG data URL (cached once made); her picture is one cel of her party, no frame
function cardDataUrl() {
  if (!cardUrl) {
    cardUrl = (async () => {
      try { if (document.fonts?.load) await document.fonts.load('700 60px "Chakra Petch"'); } catch { /* the fallback font */ }
      const canvas = document.createElement('canvas');
      drawCard(canvas, { lang, name, snap, face: await figure('game-cheer', 520) });
      return canvas.toDataURL('image/png');
    })().catch((err) => { console.error('[capri] recap card', err); cardUrl = null; return ''; });
  }
  return cardUrl;
}

function slideNode(slide) {
  if (slide.kind === 'share') return shareNode(slide);
  const node = make('section', `slide slide--${slide.kind}`);
  node.dataset.id = slide.id;
  if (slide.anim) node.appendChild(mountAnim(slide.anim, { still: reduced() }));
  const head = make('h1', 'slide__head');
  fill(head, slide.tpl, slide.vars);
  node.appendChild(head);
  if (slide.sub) node.appendChild(make('p', 'slide__sub', slide.sub));
  for (const l of slide.lines || []) node.appendChild(make('p', 'slide__sub', l));
  const mute = muteNote();
  if (mute) node.appendChild(mute);
  if (slide.say) {
    const line = make('p', 'slide__say', slide.say);
    line.dataset.event = slide.event || '';
    node.appendChild(line);
  }
  return node;
}

// the last slide: the card, the reminder to tag Emma, the share buttons, and the two ways on
function shareNode(slide) {
  const node = make('section', 'slide slide--share');
  node.dataset.id = 'share';
  const wrap = make('div', 'share');
  const preview = make('img', 'share__card');
  preview.alt = tr(lang, 'card.title');
  cardDataUrl().then((url) => { if (url) preview.src = url; });
  wrap.appendChild(preview);
  wrap.appendChild(make('p', 'share__reminder', reminder(lang)));
  const tags = make('div', 'row');
  tags.append(btn(tr(lang, 'share.copyTags'), copyTags), btn(tr(lang, 'share.openProfile'), () => openProfile('tiktok')));
  wrap.appendChild(tags);
  const targets = make('div', 'row share__targets');
  targets.append(
    btn(tr(lang, 'share.tiktok'), () => shareTo('tiktok'), 'btn--main'),
    btn(tr(lang, 'share.instagram'), () => shareTo('instagram'), 'btn--main'),
    btn(tr(lang, 'share.whatsapp'), () => shareTo('whatsapp')),
    btn(tr(lang, 'share.x'), () => shareTo('x')),
    btn(tr(lang, 'share.more'), () => shareTo('more')),
    btn(tr(lang, 'share.save'), saveImage),
  );
  wrap.appendChild(targets);
  const more = make('div', 'row');
  more.append(btn(tr(lang, 'growth.btn'), openGrowth, 'btn--main'), btn(tr(lang, 'growth.replay'), replay));
  wrap.appendChild(more);
  node.appendChild(wrap);
  const mute = muteNote();
  if (mute) node.appendChild(mute);
  const line = make('p', 'slide__say', slide.say || '');
  line.dataset.event = slide.event || '';
  node.appendChild(line);
  return node;
}

// ---------- the reminder to tag Emma (once before the first share; «Guardar» doesn't need it) ----------
function copyTags() {
  call('recapCopy', TAGS);
  toast(tr(lang, 'share.copied'));
}
function openProfile(which) { call('recapOpen', which); }

function showNotice(then) {
  const box = $('#notice');
  box.textContent = '';
  const card = make('div', 'notice__card');
  card.append(make('h2', '', tr(lang, 'share.notice')), make('p', '', reminder(lang)));
  const row = make('div', 'row');
  row.append(
    btn(tr(lang, 'share.copyTags'), copyTags),
    btn(tr(lang, 'share.openProfile'), () => openProfile('tiktok')),
    btn(tr(lang, 'share.instagramProfile'), () => openProfile('instagram')),
  );
  card.append(row, btn(tr(lang, 'share.ok'), () => {
    try { localStorage.setItem(TAG_KEY, '1'); } catch { /* not kept: asked again */ }
    hideNotice();
    then();
  }, 'btn--main'));
  box.appendChild(card);
  box.hidden = false;
  paused = true;
  setPauseUi();
  card.querySelector('button')?.focus();
}
function hideNotice() {
  const box = $('#notice');
  box.hidden = true;
  box.textContent = '';
  paused = false;
  setPauseUi();
}

async function shareTo(target) {
  let tagged = false;
  try { tagged = localStorage.getItem(TAG_KEY) === '1'; } catch { /* asked */ }
  const go = async () => {
    const b64 = (await cardDataUrl()).split(',')[1] || '';
    if (!b64) return toast(tr(lang, 'share.failed'));
    if (call('recapShare', target, b64, caption(lang)) !== true) toast(tr(lang, 'share.failed'));
  };
  if (tagged) go(); else showNotice(go);
}

async function saveImage() {
  const b64 = (await cardDataUrl()).split(',')[1] || '';
  if (!b64) return toast(tr(lang, 'share.failed'));
  toast(call('recapSave', b64) === true ? tr(lang, 'share.saved') : tr(lang, 'share.failed'));
}

// ---------- «Cómo hemos crecido» ----------
let growthOpen = false;
let growthData = null;
async function openGrowth() {
  growthOpen = true;
  const view = $('#growth');
  view.hidden = false;
  view.textContent = '';
  view.appendChild(btn(`‹ ${tr(lang, 'growth.back')}`, closeGrowth, 'btn--ghost growth__back'));
  view.appendChild(make('h2', 'growth__head', tr(lang, 'growth.head')));
  view.appendChild(make('p', 'growth__now', tr(lang, 'growth.now', { v: snap.version || '' })));
  try {
    if (!growthData) growthData = await fetch('recap-growth.json').then((r) => r.json());
  } catch (err) {
    console.error('[capri] recap growth', err);
    growthData = { milestones: [] };
  }
  const list = make('ol', 'tl');
  growthItems(growthData, lang).forEach((item, i) => {
    const li = make('li', reduced() ? 'tl__item' : 'tl__item reveal');
    if (!reduced()) li.style.animationDelay = `${i * 160}ms`;
    li.append(make('span', 'tl__ico', item.icon), make('div', 'tl__v', item.v === 'PC' ? 'PC' : `v${item.v}`), make('p', 'tl__t', item.text));
    list.appendChild(li);
  });
  view.appendChild(list);
  const next = make('div', 'growth__next');
  next.append(make('h2', '', tr(lang, 'growth.nextHead')), btn(tr(lang, 'growth.nextBtn'), () => call('recapOpen', 'discord'), 'btn--main'));
  next.appendChild(make('p', 'slide__say', tr(lang, 'say.outro')));
  view.appendChild(next);
  view.scrollTop = 0;
  if (voiceOn) call('recapSay', 'recap.growth', lang);
}
function closeGrowth() {
  growthOpen = false;
  $('#growth').hidden = true;
}

// ---------- your name (1.16.3): asked on the intro when she doesn't know it yet ----------
// «¿Cómo te llamo?» with a field, OK (kept, and said) and Luego (not asked again in this view). It uses the notice box, so
// the slides wait for you while it's open. With the app: recapSetName (Ajustes' own save); without it (PC, iOS): localStorage.
let nameLater = false;
function saveName(typed) {
  if (typeof bridge?.recapSetName === 'function') {
    const saved = call('recapSetName', typed);
    return typeof saved === 'string' && saved ? saved : typed.slice(0, 24);
  }
  const clean = typed.slice(0, 24);
  try { localStorage.setItem(NAME_KEY, clean); } catch { /* not kept: asked again next time */ }
  return clean;
}
function nameCard() {
  const box = $('#notice');
  box.textContent = '';
  const card = make('div', 'notice__card');
  const field = make('input', 'field');
  field.type = 'text';
  field.maxLength = 24;
  field.autocomplete = 'off';
  field.placeholder = tr(lang, 'intro.askPlaceholder');
  field.setAttribute('aria-label', tr(lang, 'intro.askTitle'));
  const ok = btn(tr(lang, 'intro.askOk'), () => {
    const typed = field.value.trim();
    if (!typed) { field.focus(); return; }
    hideNotice();
    setName(saveName(typed));
  }, 'btn--main');
  const later = btn(tr(lang, 'intro.askLater'), () => { nameLater = true; hideNotice(); });
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
  const row = make('div', 'row');
  row.append(ok, later);
  card.append(make('h2', '', tr(lang, 'intro.askTitle')), make('p', '', tr(lang, 'intro.askHow')), field, row);
  box.appendChild(card);
  box.hidden = false;
  paused = true;
  setPauseUi();
  field.focus();
}
// the name is kept: the intro is drawn again with it, and said (the intro's phrase was said already: only the name)
function setName(clean) {
  name = clean;
  slides = buildSlides(snap, { lang, name });
  if (index === 0) show(0, { phrase: false });
}

// ---------- moving about ----------
let index = -1;
let elapsed = 0;
let last = 0;
let paused = false;
let holding = false;
let dur = AUTO_MS;
const stage = $('#stage');
let current = null;

function show(i, opts = {}) {
  if (i < 0 || i >= slides.length) return;
  index = i;
  elapsed = 0;
  last = 0;
  const slide = slides[i];
  current = slideNode(slide);
  stage.textContent = '';
  stage.appendChild(current);
  fills.forEach((f, j) => { f.style.width = j < i ? '100%' : '0'; });
  dur = slide.kind === 'share' ? Infinity : AUTO_MS;
  if (slide.kind === 'share') fills[i].style.width = '100%';
  countUp(current);
  speak(slide, current, opts);
  if (slide.kind === 'intro' && !name && !nameLater && $('#notice').hidden) nameCard();
}
const next = () => { if (index < slides.length - 1) show(index + 1); };
const prev = () => { if (index > 0) show(index - 1); };
function replay() {
  closeGrowth();
  hideNotice();
  show(0);
}

function setPauseUi() {
  const b = $('#pause');
  b.innerHTML = CapriIcons.svg(paused ? 'play' : 'pause', 18);
  b.setAttribute('aria-label', tr(lang, paused ? 'ui.play' : 'ui.pause'));
}
function togglePause() {
  paused = !paused;
  setPauseUi();
}

// the bar of the slide in front moves; at its end, the next one (never while paused, held, or in another view)
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(100, now - last) : 0;
  last = now;
  if (index < 0 || paused || holding || growthOpen || dur === Infinity) return;
  elapsed += dt;
  const f = fills[index];
  if (f) f.style.width = `${Math.min(100, (elapsed / dur) * 100)}%`;
  if (elapsed >= dur) next();
}

// taps: left third back, the rest on; hold to pause
const root = $('#recap');
let press = null;
root.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button,#notice,#growth')) return;
  press = { x: e.clientX, t: performance.now(), moved: false, timer: setTimeout(() => { holding = true; }, 220) };
});
root.addEventListener('pointermove', (e) => { if (press && Math.abs(e.clientX - press.x) > 12) press.moved = true; });
root.addEventListener('pointerup', (e) => {
  if (!press) return;
  clearTimeout(press.timer);
  const wasHolding = holding;
  holding = false;
  const quick = performance.now() - press.t < 400;
  if (!press.moved && !wasHolding && quick && !growthOpen && $('#notice').hidden) {
    if (e.clientX < window.innerWidth * 0.3) prev(); else next();
  }
  press = null;
});
root.addEventListener('pointercancel', () => { clearTimeout(press?.timer); holding = false; press = null; });

document.addEventListener('keydown', (e) => {
  if (e.target?.closest?.('input,textarea')) return; // (typing your name: a space is a space, not a pause)
  if (e.key === 'ArrowRight') next();
  else if (e.key === 'ArrowLeft') prev();
  else if (e.key === ' ') togglePause();
  else if (e.key === 'Escape') close();
});

function close() {
  musicStop();
  call('recapHush');
  call('done');
}

let toastTimer = 0;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

// Back: her own layers first (the reminder, the growth view), then the page closes
window.capriBack = () => {
  if (!$('#notice').hidden) { hideNotice(); return true; }
  if (growthOpen) { closeGrowth(); return true; }
  return false;
};

$('#close').innerHTML = CapriIcons.svg('close', 18);
$('#close').setAttribute('aria-label', tr(lang, 'ui.close'));
$('#close').addEventListener('click', close);
$('#pause').addEventListener('click', togglePause);
// the 🔊/🔇 button: her voice and the music together
$('#voice').addEventListener('click', () => {
  voiceOn = !voiceOn;
  try { localStorage.setItem(VOICE_KEY, voiceOn ? '1' : '0'); } catch { /* not kept */ }
  if (voiceOn) musicStart();
  else { call('recapHush'); musicStop(); }
  setVoiceUi();
});
// the music starts with the first touch (a browser lets a sound play only after one; the app doesn't need it)
document.addEventListener('pointerdown', () => { if (voiceOn && !musicOn) musicStart(); });
document.addEventListener('keydown', () => { if (voiceOn && !musicOn) musicStart(); });
if (nativeMusic && voiceOn) musicStart(); // (the app plays it itself: no need to wait for a touch)

buildBars();
setVoiceUi();
setPauseUi();
show(0);
requestAnimationFrame(frame);
