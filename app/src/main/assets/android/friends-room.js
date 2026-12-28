// (1.18) Amigos: see a friend's room and trade decorations (used by friends-page.js). Everything is a short code through any chat;
// only Capri's own pieces travel (a community piece needs its drawing, which a code cannot carry). Nothing changes in your room until
// BOTH sides say yes, and each code works once on each device (friends-core.js). Without a server nobody can stop someone restoring
// their data or copying a code: it is a deal between friends (said on the screen).
import * as C from './friends-core.js';
import { rtext } from './friends-room-words.js';
import { loadState, saveState } from './room.js';
import { OFFICIAL, myPieces, myPieceIds, drawFriendRoom, loadArt, swapInRoom, communityIds, customsFromStore } from './friends-room-core.js';
import { loadBook as loadMoments } from './moments.js';
import { daysTogether } from './moments-core.js';
import { nameOf } from './room-words.js';

const myDays = () => { try { return daysTogether(loadMoments(), Date.now()); } catch { return 0; } };

export function setup({ lang, $, el, getBook, commit, notice, bridge }) {
  const r = (k, v) => rtext(lang, k, v);
  const name = (id) => { try { return nameOf(id, lang) || id; } catch { return id; } };
  const share = async (text) => {
    try { await navigator.clipboard?.writeText(text); } catch { /* the chooser below also copies */ }
    bridge?.friendsShare?.(text);
  };
  for (const [id, k] of [['roomTitle', 'roomTitle'], ['roomIntro', 'roomIntro'], ['shareRoom', 'shareRoom'], ['offerLabel', 'offerLabel'], ['wantLabel', 'wantLabel'], ['makeOffer', 'makeOffer'], ['roomLimit', 'limit'], ['roomClose', 'close'], ['raidLabel', 'raidLabel'], ['raidsLabel', 'raidsLabel'], ['raidsHow', 'raidsHow']]) { const n = $(`#${id}`); if (n) n.textContent = r(k); }
  const out = (box, label, code) => {
    box.hidden = false;
    box.replaceChildren(el('p', 'note', label));
    const ta = el('textarea', 'code'); ta.readOnly = true; ta.value = code;
    const acts = el('div', 'actions');
    const s = el('button', 'btn primary', r('send')); s.type = 'button'; s.addEventListener('click', () => share(code));
    const c = el('button', 'btn', r('copy')); c.type = 'button'; c.addEventListener('click', async () => { try { await navigator.clipboard.writeText(code); c.textContent = r('copied'); } catch { ta.select(); } });
    acts.append(s, c); box.append(ta, acts);
  };
  const fill = (sel, ids, first) => {
    const s = $(sel); if (!s) return;
    s.replaceChildren(...(first ? [new Option(first, '')] : []), ...ids.map((id) => new Option(name(id), id)));
  };
  const fillLists = () => { fill('#giveSel', myPieceIds(loadState())); fill('#wantSel', [...OFFICIAL.keys()], r('anything')); $('#makeOffer').disabled = !myPieceIds(loadState()).length; $('#noneToGive').hidden = myPieceIds(loadState()).length > 0; $('#noneToGive').textContent = r('noneToGive'); };
  fillLists();
  $('#shareRoom')?.addEventListener('click', () => {
    const book = getBook();
    out($('#roomOut'), r('roomCode'), C.makeRoomCode({ pieces: myPieces(loadState()), me: book.me, nonce: (Math.random() * 0xffffffff) >>> 0 }));
  });
  $('#makeOffer')?.addEventListener('click', () => {
    const book = getBook(), give = $('#giveSel').value, want = $('#wantSel').value;
    if (!give) return;
    const nonce = (Math.random() * 0xffffffff) >>> 0;
    commit(C.putTrade(book, { nonce: C.hex32(nonce), by: 'me', give, want, who: '', state: 'offered', at: Date.now() }));
    out($('#offerOut'), r('offerReady'), C.makeTradeOffer({ give, want, me: book.me, nonce }));
  });
  $('#roomClose')?.addEventListener('click', () => { $('#roomView').hidden = true; $('#roomStage').replaceChildren(); });

  const SITE = 'https://capri-web-sdkn.vercel.app';
  const view = async (x) => {
    const pieces = x.pieces || [], art = await loadArt(), need = communityIds(pieces);
    $('#roomView').hidden = false;
    $('#roomStage').innerHTML = drawFriendRoom(pieces, art);
    const box = $('#roomCommunity'); box.replaceChildren(); box.hidden = !need.length;
    if (need.length) {
      // community pieces travel only as an id: with her permission this phone asks the store for the pictures; what the store no longer has is not shown
      box.append(el('p', 'muted', r('communityNote', { n: need.length })));
      const b = el('button', 'btn', r('showCommunity')); b.type = 'button';
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const res = await fetch(`${SITE}/api/decor`, { cache: 'no-store' });
          const j = await res.json();
          $('#roomStage').innerHTML = drawFriendRoom(pieces, art, customsFromStore(j.decor, need, lang));
          box.hidden = true;
        } catch { b.disabled = false; box.append(el('p', 'note', r('noInternet'))); }
      });
      box.append(b);
    }
    $('#roomView').scrollIntoView?.({ block: 'start' });
  };
  /** The inbox card of a room or a trade; null if the kind is not mine. */
  const card = (x, known, helpers) => {
    if (x.kind !== 'room' && x.kind !== 'trade') return null;
    const c = el('article', 'panel');
    if (x.kind === 'room') {
      c.append(el('div', 'card-h', known ? r('roomKnown', { name: known.name }) : r('roomFrom')), el('p', 'muted', r('onlyOfficial')));
      const acts = el('div', 'actions');
      const see = el('button', 'btn primary', r('see')); see.type = 'button';
      see.addEventListener('click', () => { commit(C.markSeen(C.dropInbox(getBook(), x.nonce), x.nonce)); view(x); });
      acts.append(see, ...helpers.extra(x));
      c.append(acts);
      return c;
    }
    c.append(el('div', 'card-h', known ? r('tradeKnown', { name: known.name }) : r('tradeFrom')));
    c.append(el('p', 'muted', x.want ? r('tradeLine', { give: name(x.give), want: name(x.want) }) : r('tradeAny', { give: name(x.give) })));
    let sel = null;
    if (!x.want) { c.append(el('label', '', r('pick'))); sel = el('select', 'sel'); sel.replaceChildren(...myPieceIds(loadState()).map((id) => new Option(name(id), id))); c.append(sel); }
    const msg = el('p', 'note'); msg.hidden = true;
    const ans = el('div'); ans.hidden = true;
    const acts = el('div', 'actions');
    const yes = el('button', 'btn primary', r('accept')); yes.type = 'button';
    yes.addEventListener('click', () => {
      const book = getBook(), st = loadState(), mine = x.want || sel?.value || '';
      const owned = (id) => st.pieces.some((p) => p.id === id);
      const a = C.answerTrade(book, x, true, mine, owned);
      if (a.error) { msg.hidden = false; msg.textContent = r(a.error === 'not-wanted' ? 'notWanted' : 'notOwned'); return; }
      const sw = swapInRoom(st, a.piece, x.give, myDays());
      if (sw.error) { msg.hidden = false; msg.textContent = r(sw.error); return; }
      saveState(sw.state); // the room changes only when both the answer and the swap are fine
      commit(a.book);
      const done = el('p', 'note', r('done', { piece: name(x.give) }));
      c.replaceChildren(done);
      out(ans, r('answerReady'), C.makeTradeAnswer({ nonce: (parseInt(x.nonce, 16) >>> 0), ok: true, piece: a.piece, me: book.me }));
      c.append(ans);
    });
    const no = el('button', 'btn', r('decline')); no.type = 'button';
    no.addEventListener('click', () => {
      const book = getBook();
      const a = C.answerTrade(book, x, false);
      commit(a.book);
      c.replaceChildren(el('p', 'note', r('declined')));
      out(ans, r('answerReady'), C.makeTradeAnswer({ nonce: (parseInt(x.nonce, 16) >>> 0), ok: false, me: book.me }));
      c.append(ans);
    });
    acts.append(yes, no, ...helpers.extra(x));
    c.append(msg, acts);
    return c;
  };
  /** The answer to MY offer was pasted. Returns the message to show. */
  const answered = (d) => {
    const book = getBook();
    const a = C.applyAnswer(book, d);
    if (a.error) return r(a.error === 'wrong-piece' ? 'wrong' : 'unknownAnswer');
    if (!d.yes) { commit(a.book); return r('declined'); }
    const t = book.trades.find((i) => i.nonce === d.nonce);
    const sw = swapInRoom(loadState(), t.give, d.piece, myDays());
    if (sw.error) return r(sw.error);
    saveState(sw.state);
    commit(a.book);
    return r('done', { piece: name(d.piece) });
  };
  return { card, answered, view, r };
}
