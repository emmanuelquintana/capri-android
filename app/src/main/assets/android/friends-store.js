// Visitas y retos (1.18): where the book of friends is kept on this device (localStorage capri.friends) and the three small
// hand-offs between her screens (the friends page, the games page, her overlay). Nothing here leaves the device.
//   capri.friends          the book (friends-core.js)
//   capri.friends.queue    what the page asks her overlay to do: [{ t:'visit'|'bye', … }] (friends.js empties it)
//   capri.friends.incoming a code she found in your chat, waiting for the page to show it
//   capri.friends.play     the challenge the games page must start: { game, level, seed, nonce, mode, at } (games.js empties it)
import { normalizeBook, withMe } from './friends-core.js';

export const KEY = 'capri.friends';
export const QUEUE = 'capri.friends.queue';
export const INCOMING = 'capri.friends.incoming';
export const PLAY = 'capri.friends.play';
export const HERE = 'capri.friends.here'; // who is visiting right now: { name, outfit, until } (friends.js sets it, the games page shows it)
export const PRANK = 'capri.friends.prank';

export function loadBook() {
  let book;
  try { book = normalizeBook(localStorage.getItem(KEY)); } catch { book = normalizeBook(null); }
  const mine = withMe(book);
  if (mine !== book) saveBook(mine);
  return mine;
}
export function saveBook(book) {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}

const readList = (key) => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
export function pushQueue(item) {
  try { localStorage.setItem(QUEUE, JSON.stringify([...readList(QUEUE), { ...item, at: Date.now() }].slice(-6))); } catch { /* not kept */ }
}
/** Everything waiting for her overlay, and the queue emptied. */
export function takeQueue() {
  const list = readList(QUEUE);
  if (list.length) { try { localStorage.removeItem(QUEUE); } catch { /* nothing */ } }
  return list;
}
export function setIncoming(code) { try { localStorage.setItem(INCOMING, String(code).slice(0, 200)); } catch { /* not kept */ } }
export function takeIncoming() {
  try { const c = localStorage.getItem(INCOMING); if (c) localStorage.removeItem(INCOMING); return c || ''; } catch { return ''; }
}
export function setPlay(play) { try { localStorage.setItem(PLAY, JSON.stringify({ ...play, at: Date.now() })); } catch { /* not kept */ } }
/** The challenge to start (once, and only when it was set a moment ago), or null. */
export function takePlay(now = Date.now()) {
  try {
    const raw = localStorage.getItem(PLAY);
    if (!raw) return null;
    localStorage.removeItem(PLAY);
    const p = JSON.parse(raw);
    return p && now - (p.at || 0) < 60000 ? p : null;
  } catch { return null; }
}

export function setHere(v) { try { localStorage.setItem(HERE, JSON.stringify({ name: String(v.name || '').slice(0, 16), outfit: String(v.outfit || 'default'), until: Number(v.until) || 0 })); } catch { /* not kept */ } }
export function clearHere() { try { localStorage.removeItem(HERE); } catch { /* nothing */ } }
/** The visit that is here now, or null (a visit that ended, or one that was left behind by a closed app, is not here). */
export function getHere(now = Date.now()) {
  try {
    const v = JSON.parse(localStorage.getItem(HERE) || 'null');
    return v && v.until > now && /^[a-z0-9][a-z0-9-]{0,23}$/.test(String(v.outfit)) ? v : null;
  } catch { return null; }
}
/** A raid that won: her room looks messed up (on screen only, nothing is moved or saved) until `until`. */
export function setPrank(name, minutes = 10, now = Date.now()) { try { localStorage.setItem(PRANK, JSON.stringify({ name: String(name || '').slice(0, 16), until: now + minutes * 60000 })); } catch { /* not kept */ } }
export function getPrank(now = Date.now()) {
  try { const p = JSON.parse(localStorage.getItem(PRANK) || 'null'); if (p && p.until > now) return p; if (p) localStorage.removeItem(PRANK); } catch { /* none */ }
  return null;
}
