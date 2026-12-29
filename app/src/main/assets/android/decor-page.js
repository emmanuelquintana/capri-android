// (1.18, Emma: «decoraciones de la comunidad») The decorations screen (decor.html): the ones you added, and the community's store (the list the site serves at
// /api/decor, only what Emma approved). Only the decoration you add is downloaded (Decor.kt checks host, size, SHA-256 and the PNG); the room page
// (room.html) reads what you kept through CapriPage.decorList() and draws it from /decor/<id>.png. Shared by Android and PC (the PC copy of this page
// loads the same files, with the same four bridge names: decorList, decorAdd, decorDrop, decorDevice, and window.__capriDecorDone(id, error)).
import { D } from './decor-words.js';
import { cleanList, canAdd, PLACES, KINDS } from './decor-core.js';

const SITE = 'https://capri-web-sdkn.vercel.app';
const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = Object.keys(D);
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const W = D[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '', txt = null) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const say = (t) => { $('#notice').textContent = t; };
const picture = (id) => { try { return String(bridge?.decorPicture?.(id) || ''); } catch { return ''; } };
const device = (() => { try { return String(bridge?.decorDevice?.() || ''); } catch { return ''; } })();

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#note').textContent = W.note;
$('#create').textContent = W.create;
$('#toRoom').textContent = W.toRoom;
$('#mineTitle').textContent = W.mine;
$('#mineEmpty').textContent = W.mineEmpty;
$('#storeTitle').textContent = W.store;
$('#back').setAttribute('aria-label', W.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
$('#create').addEventListener('click', () => { try { bridge?.openUrl?.(`${SITE}/decoraciones/subir?lang=${lang}`); } catch { /* no browser here */ } });
$('#toRoom').addEventListener('click', () => { try { bridge?.openPage?.('room'); } catch { /* no page bridge */ } });

let kept = [];
let data = { votes: false, decor: [], places: [] };
let place = '';
let kind = '';
const waiting = new Map();
const loadKept = () => { try { kept = JSON.parse(bridge?.decorList?.() || '[]') || []; } catch { kept = []; } };
window.__capriDecorDone = (id, error) => { waiting.get(id)?.(error || null); waiting.delete(id); };

function card(r, mine) {
  const c = el('div', 'card');
  const pic = el('div', 'pic');
  const img = el('img'); img.alt = r.name; img.loading = 'lazy'; img.width = r.w; img.height = r.h;
  img.src = mine ? (picture(r.id) || `/decor/${r.id}.png`) : r.image; // (the PC has no /decor/ path: its bridge gives the picture as data:)
  pic.append(img);
  c.append(pic, el('p', 'cname', r.name), el('p', 'meta', `${W.kind?.[r.kind] ? `${W.kind[r.kind]} · ` : ''}${W.place[r.place]} · ${W.size[r.size]}${r.author ? ` · ${W.by.replace('{a}', r.author)}` : ''}`));
  if (r.desc) c.append(el('p', 'muted', r.desc));
  const actions = el('div', 'actions');
  if (mine) {
    const rm = el('button', 'btn danger', W.remove); rm.type = 'button';
    let armed = 0;
    rm.addEventListener('click', () => {
      if (Date.now() - armed > 4000) { armed = Date.now(); rm.textContent = W.sure; say(W.sure); return; } // two taps: keeping is easy, removing asks
      try { bridge?.decorDrop?.(r.id); } catch { /* gone anyway */ }
      loadKept(); say(W.removed); draw();
    });
    actions.append(rm);
  } else {
    const verdict = canAdd(r, kept);
    const add = el('button', 'btn primary', verdict.why === 'have' ? W.have : W.add); add.type = 'button';
    if (!verdict.ok) add.disabled = true;
    add.addEventListener('click', () => {
      const v = canAdd(r, kept); // the check is made again on what is about to be kept
      if (!v.ok) { say(v.why === 'full' ? W.full : W.have); return; }
      add.disabled = true; add.textContent = W.adding;
      new Promise((resolve) => { waiting.set(r.id, resolve); try { bridge.decorAdd(JSON.stringify(r)); } catch (e) { resolve(String(e)); } }).then((error) => {
        loadKept();
        say(error ? (error === 'max' ? W.full : W.failed) : W.added);
        draw();
      });
    });
    const heart = el('button', 'btn', `♥ ${r.hearts || 0}`); heart.type = 'button'; heart.setAttribute('aria-pressed', String(!!r.mine));
    heart.addEventListener('click', async () => {
      if (!data.votes || !device) { say(W.heartsOff); return; }
      const on = !r.mine;
      try {
        const res = await fetch(`${SITE}/api/skins/heart`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, device, on }) });
        if (!res.ok) throw new Error('heart');
        const j = await res.json();
        r.hearts = Number(j.hearts) || 0; r.mine = !!j.mine;
        heart.textContent = `♥ ${r.hearts}`; heart.setAttribute('aria-pressed', String(r.mine));
      } catch { say(W.heartsOff); }
    });
    actions.append(add, heart);
  }
  c.append(actions);
  return c;
}

function draw() {
  const mineList = cleanList(kept, lang);
  $('#mine').replaceChildren(...mineList.map((r) => card(r, true)));
  $('#mineEmpty').hidden = mineList.length > 0;
  const chips = $('#chips');
  chips.replaceChildren();
  const used = PLACES.filter((p) => data.decor.some((r) => r.place === p));
  if (used.length > 1) for (const id of ['', ...used]) {
    const b = el('button', 'pchip', id ? W.place[id] : W.all); b.type = 'button'; b.setAttribute('aria-pressed', String(place === id));
    b.addEventListener('click', () => { place = id; draw(); });
    chips.append(b);
  }
  const kchips = $('#kchips');
  kchips.replaceChildren();
  const kinds = KINDS.filter((k) => data.decor.some((r) => r.kind === k));
  if (kinds.length > 1) for (const id of ['', ...kinds]) {
    const b = el('button', 'pchip', id ? W.kind[id] : W.all); b.type = 'button'; b.setAttribute('aria-pressed', String(kind === id));
    b.addEventListener('click', () => { kind = id; draw(); });
    kchips.append(b);
  }
  const shown = data.decor.filter((r) => (!place || r.place === place) && (!kind || r.kind === kind));
  $('#store').replaceChildren(...shown.map((r) => card(r, false)));
}

async function open() {
  let closed = false;
  loadKept();
  draw();
  $('#status').textContent = W.loading;
  try {
    const q = new URLSearchParams({ sort: 'new', lang, device });
    const res = await fetch(`${SITE}/api/decor?${q}`, { cache: 'no-store' });
    if (!res.ok) { closed = true; throw new Error(String(res.status)); } // (the site answers but doesn't have the store yet: not a connection problem)
    const j = await res.json();
    data = { votes: !!j.votes, decor: cleanList(j.decor, lang), places: [] }; // (only what passes the rules is shown: the second lock)
    $('#status').textContent = data.decor.length ? '' : `${W.empty} ${W.emptyHow}`;
    draw();
  } catch {
    $('#status').textContent = closed ? W.closed : W.error; // (a clear reason instead of a screen that looks broken)
    $('#status').className = closed ? 'muted' : 'warn';
  }
}
open();
