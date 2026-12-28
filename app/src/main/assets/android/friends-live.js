// (1.18) Amigos en vivo por Wi-Fi: the page side (friends.html) and the game side (games.js). The channel itself is Lan.kt + lan-core.js:
// only a short list of game messages ever crosses it, and nothing starts without a tap on each side.
import { parse, line, session, newPin, okPin } from './lan-core.js';
import { cleanResult, compare, CHALLENGE_GAMES } from './friends-core.js';
import { rtext } from './friends-room-words.js';
import { setPlay } from './friends-store.js';

const can = (b) => typeof b?.lanHost === 'function';

/** The game side: the friend's result arrives while I am still playing. */
export function gameSide(bridge, onBoth) {
  let mine = null, theirs = null;
  const tryBoth = () => { if (mine && theirs) { const r = compare(mine, theirs); onBoth(theirs, r === 'a' ? 'me' : r === 'b' ? 'them' : 'draw'); } };
  let ready = false;
  Promise.resolve().then(() => bridge?.lanOpen?.()).then((ok) => { ready = ok === true; }).catch(() => {});
  window.__capriLan = (kind, value) => {
    if (kind === 'event' && value === 'closed') { if (!theirs) onBoth(null, null); return; }
    const m = kind === 'line' ? parse(value) : null;
    if (m?.t === 'result') { theirs = cleanResult({ win: m.win, count: m.count, secs: m.secs }); tryBoth(); }
  };
  return {
    finish(result) {
      mine = cleanResult(result);
      Promise.resolve().then(() => bridge.lanSend(line({ t: 'result', win: mine.win, count: mine.count, secs: mine.secs }))).catch(() => {});
      if (theirs) tryBoth(); else onBoth(null, null);
    },
  };
}

/** The page side: host or join, and propose a game. */
export function pageSide({ lang, bridge, $, el, game }) {
  const r = (k, v) => rtext(lang, k, v);
  const sec = $('#liveSection');
  if (!sec) return;
  if (!can(bridge)) { sec.hidden = true; return; } // (only on phones for now)
  for (const [id, k] of [['liveTitle', 'liveTitle'], ['liveIntro', 'liveIntro'], ['liveHost', 'liveHost'], ['liveJoin', 'liveJoin'], ['liveIpLabel', 'liveIpLabel'], ['livePinLabel', 'livePinLabel'], ['liveStart', 'liveStart'], ['liveStop', 'liveStop'], ['liveSafe', 'liveSafe']]) { const n = $(`#${id}`); if (n) n.textContent = r(k); }
  const status = $('#liveStatus'), box = $('#liveOpen'), ask = $('#liveAsk');
  let s = null, role = '', pin = '';
  const say = (t) => { status.textContent = t; };
  const closeAll = () => { Promise.resolve().then(() => bridge.lanClose()).catch(() => {}); s = null; box.hidden = true; ask.hidden = true; $('#liveStop').hidden = true; };
  const opened = () => { box.hidden = false; $('#liveStop').hidden = false; say(r('liveConnected')); };
  const fillGames = () => $('#liveGame').replaceChildren(...CHALLENGE_GAMES.map((g) => Object.assign(el('option'), { value: g, textContent: game(g) })));
  fillGames();
  window.__capriLan = (kind, value) => {
    if (kind === 'event') { if (value === 'closed') { closeAll(); say(r('liveClosed')); } else if (value === 'open' && role === 'join') { Promise.resolve().then(() => bridge.lanSend(line({ t: 'hello', pin }))).catch(() => {}); } return; }
    const m = parse(value);
    if (!m || !s) return;
    const x = s.onMessage(m);
    if (x.reply) { Promise.resolve().then(() => bridge.lanSend(line(x.reply))).catch(() => {}); }
    if (x.event === 'open') opened();
    if (x.close) closeAll();
    if (x.message?.t === 'ready') { // a proposal: it needs my tap
      ask.hidden = false;
      $('#liveAskText').textContent = r('liveAsk', { game: game(x.message.game) });
      $('#liveYes').onclick = () => { ask.hidden = true; setPlay({ game: x.message.game, level: 'normal', seed: x.message.seed, nonce: '00000000', mode: 'live' }); bridge.openPage?.('games'); };
      $('#liveNo').onclick = () => { ask.hidden = true; };
    }
  };
  $('#liveHost').addEventListener('click', async () => {
    closeAll(); role = 'host'; pin = newPin(); s = session('host', pin);
    const ip = String((await bridge.lanIp()) || '');
    if (!ip) { say(r('liveNoNet')); return; }
    if (!(await bridge.lanHost())) { say(r('liveNoNet')); return; }
    say(r('liveWaiting', { ip, pin }));
    $('#liveStop').hidden = false;
  });
  $('#liveJoin').addEventListener('click', async () => {
    const ip = $('#liveIp').value.trim(), p = $('#livePin').value.trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || !okPin(p)) { say(r('liveBadJoin')); return; }
    closeAll(); role = 'join'; pin = p; s = session('join', pin);
    if (!(await bridge.lanJoin(ip))) { say(r('liveBadJoin')); return; }
    say(r('liveJoining'));
  });
  $('#liveStop').addEventListener('click', () => { Promise.resolve().then(() => bridge.lanSend(line({ t: 'bye' }))).catch(() => {}); closeAll(); say(r('liveClosed')); });
  $('#liveStart').addEventListener('click', () => {
    const g = $('#liveGame').value, seed = (Math.random() * 0xffffffff) >>> 0;
    Promise.resolve().then(() => bridge.lanSend(line({ t: 'ready', game: g, seed }))).then(() => {
      setPlay({ game: g, level: 'normal', seed, nonce: '00000000', mode: 'live' });
      bridge.openPage?.('games');
    }).catch(() => {});
  });
}
