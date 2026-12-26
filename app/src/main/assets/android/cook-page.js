// (1.18) La página «Cocina» (cook.html): lo que Capri está cocinando contigo, grande y a la mano, y desde donde se empieza sin hablar.
// Ella no hace nada aquí: lee la sesión que cook.js deja en localStorage «capri.cook.live» (se actualiza cada vez que algo cambia) y
// pide lo que tocas con la llave «capri.cook.req» (cook.js lo toma). Los recientes son «capri.cook» (solo en este aparato). Todo el texto
// va con textContent: lo que trae una receta de internet nunca se interpreta como código.
import { LANGS, page } from './cook-text.js';
import { readBook, forget, KEY } from './cook-core.js';
import { lockedLine } from './lock.js';

const LIVE = 'capri.cook.live';
const REQ = 'capri.cook.req';
const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const W = (k, v) => page(lang, k, v);
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const ask = (req) => { try { localStorage.setItem(REQ, JSON.stringify(req)); localStorage.removeItem(REQ); localStorage.setItem(REQ, JSON.stringify(req)); } catch { /* nothing */ } };
const lock = lockedLine();
let armedClear = false;
const checked = new Set(); // ingredients you ticked (this page only)
let lastKey = '';

document.documentElement.lang = lang;
document.title = W('title');
$('#title').textContent = W('title');
$('#back').setAttribute('aria-label', W('back'));
$('#back').addEventListener('click', () => (bridge?.done ? bridge.done() : history.back()));
$('#kicker').textContent = W('kicker');
$('#intro').textContent = W('intro');
$('#how').textContent = W('how');
$('#dishL').textContent = W('dish');
$('#go').textContent = W('go');
$('#fridgeL').textContent = W('fridge');
$('#fridge').placeholder = W('fridgePh');
$('#suggest').textContent = W('suggest');
$('#recentL').textContent = W('recent');
$('#clear').textContent = W('clear');
$('#chooseL').textContent = W('choose');
$('#beforeL').textContent = W('before');
$('#startBtn').textContent = W('start');
$('#prev').textContent = `‹ ${W('prev')}`;
$('#next').textContent = `${W('next')} ›`;
$('#repeat').textContent = W('repeat');
$('#timerBtn').textContent = `⏱ ${W('timer')}`;
$('#timersL').textContent = W('timers');
$('#ingL').textContent = W('ingredients');
$('#hint').textContent = W('hint');
$('#stopBtn').textContent = W('stop');

$('#go').addEventListener('click', () => { const t = $('#dish').value.trim(); if (t) { ask({ op: 'start', text: t }); $('#dish').value = ''; } });
$('#suggest').addEventListener('click', () => { const t = $('#fridge').value.trim(); ask({ op: 'fridge', text: t || ' ' }); $('#fridge').value = ''; });
$('#startBtn').addEventListener('click', () => ask({ op: 'next' }));
$('#next').addEventListener('click', () => ask({ op: 'next' }));
$('#prev').addEventListener('click', () => ask({ op: 'back' }));
$('#repeat').addEventListener('click', () => ask({ op: 'repeat' }));
$('#timerBtn').addEventListener('click', () => ask({ op: 'timer' }));
$('#stopBtn').addEventListener('click', () => ask({ op: 'stop' }));
$('#clear').addEventListener('click', () => {
  if (!armedClear) { armedClear = true; $('#note').textContent = W('clearAsk'); return; }
  armedClear = false;
  try { localStorage.setItem(KEY, JSON.stringify(forget())); } catch { /* nothing */ }
  $('#note').textContent = '';
  render();
});

function readLive() {
  try {
    const v = JSON.parse(localStorage.getItem(LIVE) || 'null');
    if (!v || v.v !== 1) return null;
    if (v.phase === 'idle' && Date.now() - Number(v.at || 0) > 90000) return null; // an old goodbye is not news
    return v;
  } catch { return null; }
}
const clock = (secs) => { const s = Math.max(0, Math.round(secs)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function ingredientsList(ul, list) {
  ul.replaceChildren();
  list.forEach((text, k) => {
    const li = el('li', checked.has(k) ? 'done' : '');
    const box = el('button', 'btn', checked.has(k) ? '☑' : '☐');
    box.setAttribute('aria-pressed', String(checked.has(k)));
    box.addEventListener('click', () => { if (checked.has(k)) checked.delete(k); else checked.add(k); render(); });
    li.append(box, el('span', 'grow', text));
    ul.append(li);
  });
}

function render() {
  const locked = !!lock;
  $('#lock').hidden = !locked;
  $('#lock').textContent = locked ? (typeof lock === 'string' ? lock : W('idle')) : '';
  $('#main').hidden = locked;
  if (locked) return;
  const live = readLive();
  const phase = live?.phase || 'idle';
  const key = live ? `${live.at}|${phase}` : '';
  if (key !== lastKey && phase === 'cook' && live.i !== undefined && lastKey.split('|')[1] !== 'cook') checked.clear();
  lastKey = key;
  $('#idle').hidden = !(phase === 'idle' || phase === 'ask');
  $('#working').hidden = phase !== 'working';
  $('#choose').hidden = phase !== 'choose';
  $('#cook').hidden = phase !== 'cook';
  if (!armedClear) $('#note').textContent = phase === 'cook' && live.i >= 0 && (live.note || '').includes(live.steps?.[live.i]?.text || '\u0000') ? '' : (live?.note || '');

  if (phase === 'idle' || phase === 'ask') {
    const recent = readBook(localStorage.getItem(KEY)).recent;
    $('#recentBox').hidden = !recent.length;
    const ul = $('#recent');
    ul.replaceChildren();
    for (const r of recent) {
      const li = el('li');
      li.append(el('span', 'grow', r.title));
      const again = el('button', 'btn', W('again'));
      again.addEventListener('click', () => ask({ op: 'again', title: r.title, minutes: r.minutes, ingredients: r.ingredients, steps: r.steps }));
      li.append(again);
      ul.append(li);
    }
  }
  if (phase === 'working') $('#workingText').textContent = live.working || '…';
  if (phase === 'choose') {
    const ul = $('#dishes');
    ul.replaceChildren();
    (live.choose || []).forEach((d, k) => {
      const li = el('li');
      const text = el('span', 'grow', `${k + 1}. ${d.title}${d.minutes ? ` · ${d.minutes} min` : ''}${d.missing?.length ? ` · ${W('missing')}: ${d.missing.join(', ')}` : ''}`);
      const go = el('button', 'btn primary', W('go'));
      go.addEventListener('click', () => ask({ op: 'pick', n: k + 1 }));
      li.append(text, go);
      ul.append(li);
    });
    const none = el('li');
    const nb = el('button', 'btn', W('back'));
    nb.addEventListener('click', () => ask({ op: 'pick', n: 0 }));
    none.append(el('span', 'grow', ''), nb);
    ul.append(none);
  }
  if (phase === 'cook') {
    $('#cookTitle').textContent = live.title;
    const before = live.i < 0;
    $('#before').hidden = !before;
    $('#live').hidden = before;
    if (before) ingredientsList($('#ings'), live.ingredients);
    else {
      $('#count').textContent = W('stepOf', { i: live.i + 1, n: live.n });
      $('#barFill').style.width = `${Math.round(((live.i + 1) / Math.max(1, live.n)) * 100)}%`;
      $('#stepText').textContent = live.steps[live.i]?.text || '';
      $('#next').textContent = live.i >= live.n - 1 ? `${W('done')}` : `${W('next')} ›`;
    }
    $('#ingBox').hidden = before || !live.ingredients.length;
    if (!before) ingredientsList($('#ings2'), live.ingredients);
    renderTimers(live);
  }
}
function renderTimers(live) {
  const ul = $('#timers');
  const list = live?.phase === 'cook' ? live.timers || [] : [];
  $('#timersBox').hidden = !list.length;
  ul.replaceChildren();
  for (const t of list) {
    const li = el('li');
    li.append(el('span', 'grow', `${W('stepOf', { i: t.step + 1, n: live.n })}`), el('span', 'timer', clock((t.end - Date.now()) / 1000)));
    ul.append(li);
  }
}

window.addEventListener('storage', (e) => { if (e.key === LIVE || e.key === KEY) render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(() => { const live = readLive(); if (live?.phase === 'cook') renderTimers(live); }, 1000);
setInterval(render, 2500);
render();
