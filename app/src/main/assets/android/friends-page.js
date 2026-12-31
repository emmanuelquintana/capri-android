// (1.18) The Amigos screen (friends.html): a friend's visit and challenge codes in, yours out, your friends, and your challenges.
// Everything is kept on this device (friends-store.js, localStorage capri.friends); nothing is uploaded: a code is a short text you
// send through any chat. The rules are in friends-core.js; what her overlay does with a visit is friends.js.
import { P, text } from './friends-page-words.js';
import { ui as sharedUi, greetingLine } from './friends-words.js';
import * as C from './friends-core.js';
import { loadBook, saveBook, pushQueue, takeIncoming, setPlay, getHere } from './friends-store.js';
import { setup as setupRoom } from './friends-room.js';
import { pageSide as liveSide } from './friends-live.js';
const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = Object.keys(P);
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const W = P[lang];
const t = (k, v) => text(lang, k, v);
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '', txt = null) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const ARM_MS = 4000;

document.documentElement.lang = lang;
document.title = W.title;
for (const [id, k] of [['title', 'title'], ['kicker', 'kicker'], ['intro', 'intro'], ['privacy', 'privacy'], ['inboxTitle', 'inboxTitle'], ['inboxEmpty', 'inboxEmpty'],
  ['pasteTitle', 'pasteTitle'], ['pasteBtn', 'paste'], ['openBtn', 'open'], ['sendTitle', 'sendTitle'], ['outfitLabel', 'outfitLabel'], ['greetLabel', 'greetLabel'],
  ['minLabel', 'minLabel'], ['makeVisit', 'makeVisit'], ['codeReady', 'codeReady'], ['visitSend', 'send'], ['visitCopy', 'copy'], ['visitPreview', 'preview'], ['byeBtn', 'bye'],
  ['challTitle', 'challTitle'], ['gameLabel', 'gameLabel'], ['levelLabel', 'levelLabel'], ['makeChal', 'make'], ['histEmpty', 'histEmpty'], ['friendsTitle', 'friendsTitle'],
  ['acceptLabel', 'accept'], ['acceptHow', 'acceptHow'], ['friendsEmpty', 'friendsEmpty']]) $(`#${id}`).textContent = W[k];
$('#pasteLabel').textContent = W.pastePh;
$('#pasteBox').placeholder = W.pastePh;
$('#back').setAttribute('aria-label', W.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
$('#byeBtn').hidden = false;
$('#playHere').textContent = W.playHere;
$('#playHere').addEventListener('click', () => bridge?.openPage?.('games'));

let book = loadBook();
let minutes = 5, level = 'normal', armed = null;
const commit = (next) => { book = next; saveBook(book); render(); };
const notice = (msg) => { $('#notice').textContent = msg || ''; };
const roomUi = setupRoom({ lang, $, el, getBook: () => book, commit, notice, bridge });
const gameName = (g) => W.games[g] || g;
liveSide({ lang, bridge, $, el, game: gameName });

// ---------- copy, share and paste (the phone: Kotlin; the PC: its app; else the browser) ----------
async function copy(msg) {
  try { if (bridge?.recapCopy?.(msg)) return true; } catch { /* the browser then */ }
  try { await navigator.clipboard.writeText(msg); return true; } catch { return false; }
}
async function shareOrCopy(msg) {
  try { if (bridge?.friendsShare?.(msg)) return true; } catch { /* copy then */ }
  return copy(msg);
}
async function readClipboard() {
  try { const s = bridge?.friendsPaste?.(); if (s) return String(s); } catch { /* the browser then */ }
  try { return await navigator.clipboard.readText(); } catch { return ''; }
}

// ---------- a code comes in ----------
function startVisit(d, name) {
  commit(C.markSeen(book, d.nonce));
  pushQueue({ t: 'visit', outfit: d.outfit, greeting: d.greeting, minutes: d.minutes, name, who: d.who });
  notice(t('visitFor', { n: d.minutes }));
}
function handle(raw) {
  const code = C.findCode(raw);
  if (!code) return notice(String(raw || '').trim() ? W.nothing : W.empty);
  const d = C.decodeCode(code);
  const r = C.receive(book, d);
  switch (r.action) {
    case 'bad': return notice(W[r.error] || W.bad);
    case 'blocked': case 'dup': case 'mine': case 'off': return notice(W[r.action]);
    case 'unknown-reply': return notice(W.unknownReply);
    case 'answer': { const m = roomUi.answered(d); return notice(m); }
    case 'off-raid': return notice(roomUi.r('raidOff'));
    case 'unknown-answer': return notice(roomUi.r('unknownAnswer'));
    case 'reply': {
      let next = C.setTheirs(book, d.nonce, d.result);
      const c = next.challenges.find((x) => x.nonce === d.nonce);
      const s = C.standing(c);
      if (C.raidWon(c)) next = C.addTrophy(next); // my raid won: a trophy
      commit(next);
      return notice(t('replied', { v: s === 'me' ? W.won : s === 'them' ? W.lost : W.drew }));
    }
    case 'go':
      if (d.kind === 'visit') return startVisit(d, r.friend.name);
    // a challenge from a friend you know still waits for your tap on «play»
    // falls through
    case 'ask': {
      commit(C.pushInbox(book, { kind: d.kind, raid: d.raid, give: d.give, want: d.want, pieces: d.pieces, nonce: d.nonce, who: d.who, at: Date.now(), outfit: d.outfit, greeting: d.greeting, minutes: d.minutes, game: d.game, level: d.level, seed: d.seed, result: d.result }));
      $('#pasteBox').value = '';
      return notice('');
    }
    default: return notice(W.bad);
  }
}

// ---------- the inbox ----------
function renderInbox() {
  const box = $('#inbox');
  box.replaceChildren(...book.inbox.map((x) => {
    const known = book.friends[x.who];
    const mine = roomUi.card(x, known, { extra: (i) => { const bl = el('button', 'btn danger', W.block); bl.type = 'button'; bl.addEventListener('click', () => commit(C.blockFriend(book, i.who))); const ig = el('button', 'btn', W.dismiss); ig.type = 'button'; ig.addEventListener('click', () => commit(C.dropInbox(book, i.nonce))); return [ig, bl]; } });
    if (mine) return mine;
    const card = el('article', 'panel');
    const isVisit = x.kind === 'visit';
    const head = isVisit ? (known ? t('visitKnown', { name: known.name }) : W.visitFrom) : (known ? t('challengeKnown', { name: known.name, game: gameName(x.game) }) : t('challengeFrom', { game: gameName(x.game) }));
    card.append(el('div', 'card-h', x.raid ? roomUi.r('raidHead', { name: known?.name || '' }) : head));
    if (x.raid) card.append(el('p', 'muted', roomUi.r('raidHow')));
    if (isVisit) card.append(el('p', 'muted', `${t('visitFor', { n: x.minutes })} “${greetingLine(lang, x.greeting, known?.name || '…')}”`));
    let input = null;
    if (!known) {
      const label = el('label', '', W.nameLabel);
      input = el('input');
      input.type = 'text'; input.maxLength = C.MAX_NAME; input.placeholder = W.namePh; input.autocomplete = 'off';
      label.htmlFor = `n-${x.nonce}`; input.id = `n-${x.nonce}`;
      card.append(label, input);
    }
    const acts = el('div', 'actions');
    const nameNow = () => (known ? known.name : C.cleanName(input?.value) || W.unknown);
    const saveName = () => {
      if (known) return book;
      const r = C.addFriend(book, x.who, input?.value);
      if (r.error === 'full') { notice(W.fullFriends); return null; }
      if (r.error) { notice(W.needName); input?.focus(); return null; }
      return r.book;
    };
    const go = (save) => {
      let next = book;
      if (save) { next = saveName(); if (!next) return; }
      next = C.dropInbox(next, x.nonce);
      if (isVisit) { book = next; startVisit(x, nameNow()); return; }
      commit(C.markSeen(next, x.nonce));
      setPlay({ game: x.game, level: x.level, seed: x.seed, nonce: x.nonce, mode: 'accept', who: x.who, theirs: x.result, raid: x.raid === true });
      bridge?.openPage?.('games');
    };
    const main = el('button', 'btn primary', isVisit ? W.letIn : W.play);
    main.type = 'button'; main.addEventListener('click', () => go(false));
    acts.append(main);
    if (!known) { const sv = el('button', 'btn', isVisit ? W.letInSave : W.playSave); sv.type = 'button'; sv.addEventListener('click', () => go(true)); acts.append(sv); }
    const bl = el('button', 'btn danger', W.block); bl.type = 'button';
    bl.addEventListener('click', () => commit(C.blockFriend(book, x.who)));
    const ig = el('button', 'btn', W.dismiss); ig.type = 'button';
    ig.addEventListener('click', () => commit(C.dropInbox(book, x.nonce)));
    acts.append(ig, bl);
    card.append(acts);
    return card;
  }));
  $('#inboxEmpty').hidden = book.inbox.length > 0;
}

// ---------- send a visit ----------
let visitMsg = '';
async function fillOutfits() {
  const sel = $('#outfit');
  sel.replaceChildren(Object.assign(el('option'), { value: 'default', textContent: W.defaultOutfit }));
  try {
    const res = await fetch('../capri/assets/capri/wardrobe/catalog.json');
    const cat = await res.json();
    for (const o of cat.outfits || []) {
      if (!o?.id || o.id === 'default' || !/^[a-z0-9][a-z0-9-]{0,23}$/.test(o.id)) continue;
      const n = o.n?.[lang] || o.n?.es || o.n?.en || o.id;
      sel.append(Object.assign(el('option'), { value: o.id, textContent: String(n) }));
    }
  } catch { /* only her usual outfit then */ }
}
function fillGreetings() {
  $('#greet').replaceChildren(...C.GREETINGS.map((_, i) => Object.assign(el('option'), { value: String(i), textContent: greetingLine(lang, i, '…') })));
}
function renderChoices() {
  const mk = (box, items, cur, set, label) => box.replaceChildren(...items.map((v) => {
    const b = el('button', 'btn', label(v));
    b.type = 'button'; b.setAttribute('aria-pressed', String(v === cur));
    b.addEventListener('click', () => { set(v); renderChoices(); });
    return b;
  }));
  mk($('#mins'), C.MINUTES, minutes, (v) => { minutes = v; }, (v) => t('minutes', { n: v }));
  mk($('#levels'), C.LEVELS, level, (v) => { level = v; }, (v) => W[v]);
}
$('#makeVisit').addEventListener('click', () => {
  const code = C.makeVisitCode({ outfit: $('#outfit').value, greeting: Number($('#greet').value) || 0, minutes, me: book.me });
  visitMsg = t('visitMsg', { code });
  $('#visitCode').value = visitMsg;
  $('#visitOut').hidden = false;
});
$('#visitSend').addEventListener('click', async () => { notice((await shareOrCopy(visitMsg)) ? W.copied : ''); });
$('#visitCopy').addEventListener('click', async () => { notice((await copy(visitMsg)) ? W.copied : ''); });
$('#visitPreview').addEventListener('click', () => {
  pushQueue({ t: 'visit', outfit: $('#outfit').value, greeting: Number($('#greet').value) || 0, minutes: 2, name: 'Capri' });
  notice(W.previewing);
});
$('#byeBtn').addEventListener('click', () => pushQueue({ t: 'bye' }));

// ---------- challenges ----------
function renderGames() {
  $('#game').replaceChildren(...C.CHALLENGE_GAMES.map((g) => Object.assign(el('option'), { value: g, textContent: gameName(g) })));
}
$('#makeChal').addEventListener('click', () => {
  setPlay({ game: $('#game').value, level, seed: C.random32(), nonce: C.hex32(C.random32()), mode: 'make', raid: $('#raidBox')?.checked === true });
  bridge?.openPage?.('games');
});
function renderHistory() {
  const rb = $('#raidsBtn'); if (rb) { rb.textContent = roomUi.r(book.raids ? 'raidsOn' : 'raidsOff'); rb.setAttribute('aria-pressed', String(book.raids)); }
  const tr = $('#trophies'); if (tr) tr.textContent = book.trophies ? roomUi.r('trophies', { n: book.trophies }) : '';
  const tl = C.tally(book);
  $('#tally').textContent = t('tally', { a: tl.me, b: tl.them, c: tl.draw });
  const list = [...book.challenges].reverse();
  $('#hist').replaceChildren(...list.map((c) => {
    const s = C.standing(c);
    const row = el('div', 'frow');
    const tag = el('span', `pill-tag ${s === 'me' ? 'win' : s === 'them' ? 'lose' : ''}`, s === 'me' ? W.won : s === 'them' ? W.lost : s === 'draw' ? W.drew : '…');
    const name = el('span', 'nm', `${gameName(c.game)} · ${W[c.level]}`);
    const sub = el('span', 'sub', s ? '' : c.by === 'me' ? W.waitingReply : '');
    row.append(tag, name, sub);
    if (c.mine && (c.by === 'me' && !c.theirs)) {
      const again = el('button', 'btn', W.again);
      again.type = 'button';
      again.addEventListener('click', async () => {
        const code = C.makeChallengeCode({ game: c.game, level: c.level, seed: c.seed, raid: c.raid, result: c.mine, me: book.me, nonce: parseInt(c.nonce, 16) >>> 0 });
        notice((await shareOrCopy(sharedUi(lang, 'msgChallenge', { game: gameName(c.game), code }))) ? W.copied : '');
      });
      row.append(again);
    } else if (c.by === 'them' && c.mine) {
      const again = el('button', 'btn', W.again);
      again.type = 'button';
      again.addEventListener('click', async () => {
        const code = C.makeReplyCode({ nonce: parseInt(c.nonce, 16) >>> 0, result: c.mine, me: book.me });
        notice((await shareOrCopy(sharedUi(lang, 'msgReply', { code }))) ? W.copied : '');
      });
      row.append(again);
    }
    return row;
  }));
  $('#histEmpty').hidden = book.challenges.length > 0;
}

// ---------- friends ----------
function renderFriends() {
  const ids = Object.keys(book.friends);
  $('#friends').replaceChildren(...ids.map((id) => {
    const f = book.friends[id];
    const row = el('div', 'frow');
    row.append(el('span', 'nm', f.name), el('span', 'sub', t('visitsN', { n: f.visits })));
    const rm = el('button', 'btn danger', armed?.id === id && Date.now() - armed.at < ARM_MS ? W.sure : W.remove);
    rm.type = 'button';
    rm.addEventListener('click', () => {
      if (armed?.id === id && Date.now() - armed.at < ARM_MS) { armed = null; commit(C.removeFriend(book, id)); } else { armed = { id, at: Date.now() }; renderFriends(); }
    });
    const bl = el('button', 'btn', W.block);
    bl.type = 'button';
    bl.addEventListener('click', () => commit(C.blockFriend(book, id)));
    row.append(rm, bl);
    return row;
  }));
  $('#friendsEmpty').hidden = ids.length > 0;
  const btn = $('#acceptBtn');
  btn.textContent = book.accept ? 'ON' : 'OFF';
  btn.setAttribute('aria-pressed', String(book.accept));
  const blocked = $('#blocked');
  blocked.replaceChildren();
  if (book.blocked.length) {
    blocked.append(el('div', 'tag', t('blockedTitle', { n: book.blocked.length })));
    for (const id of book.blocked) {
      const row = el('div', 'frow');
      row.append(el('span', 'nm', `#${id.slice(-4)}`));
      const un = el('button', 'btn', W.unblock);
      un.type = 'button';
      un.addEventListener('click', () => commit(C.unblock(book, id)));
      row.append(un);
      blocked.append(row);
    }
  }
}
$('#raidsBtn')?.addEventListener('click', () => commit(C.setRaids(book, !book.raids)));
$('#acceptBtn').addEventListener('click', () => commit({ ...book, accept: !book.accept }));

$('#pasteBtn').addEventListener('click', async () => {
  const s = await readClipboard();
  if (s) $('#pasteBox').value = s.slice(0, 1000);
  handle(s || $('#pasteBox').value);
});
$('#openBtn').addEventListener('click', () => handle($('#pasteBox').value));

function render() {
  $('#playHere').hidden = !getHere(); // (1.18) while a friend's Capri is here you can play with her
  renderInbox();
  renderHistory();
  renderFriends();
}
function arrive() {
  book = loadBook(); // the games page may have written a result while this one was behind it
  const code = takeIncoming(); // a code Capri found in your chat
  if (code) handle(code); else render();
}
renderChoices();
renderGames();
fillGreetings();
fillOutfits();
arrive();
document.addEventListener('visibilitychange', () => { if (!document.hidden) arrive(); });
window.addEventListener('focus', arrive);
