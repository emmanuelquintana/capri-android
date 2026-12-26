// (1.17) "Capri, agrega leche al súper": your lists, kept on this phone (localStorage «capri.lists») and in your account copy
// (memory.json, key `lists`, through saveMemory). What you say is understood on the device (lists-core.js), never sent to her AI.
// Between your phone and your PC the book goes over the link you already have (link:send / link:received, k: 'lists'), silently:
// no bubble, no notification. The page that shows them is lists.html (lists-page.js).
// The same file runs on the phone and in the page; the page only reads and writes localStorage, the host does the sync.

import { yesNo } from './phone-act-core.js';
import {
  parse, words, fill, joinItems, defaultName, listKeyFor, readBook, emptyBook, prune, merge, addItems, markDone, removeItems,
  clearDone, clearAll, createList, openItems, liveOf, packLink, unpackLink, DEFAULT_KEY, MAX_LISTS,
} from './lists-core.js';

export const KEY = 'capri.lists';
// Two flags in localStorage keep the sync from losing anything when the other device is off:
//  DIRTY: a change hasn't reached the other device yet. Set on every change; cleared only when link:send succeeds.
//  UNCONFIRMED (PC only): the phone hasn't answered the PC's book yet. Set on every PC change and at start; cleared when a
//    'lists' message arrives from the phone. While set, the PC queues its book again (the queue lasts 24 h).
const DIRTY_KEY = 'capri.lists.dirty';
const UNCONFIRMED_KEY = 'capri.lists.unconfirmed';
const SYNC_MS = 1500;
const CONFIRM_MS = 60000;
const FIRST_PUSH_MS = 6000; // (PC) the unconfirmed book goes once, a little after start
const RETRY_MS = 2 * 60000; // while dirty: sent again every 2 min
const REQUEUE_MS = 15 * 60000; // (PC) while unconfirmed: queued again every 15 min

let deps = null; // { readMemory, saveMemory, lang, call, on, openPage } (initLists)
let pc = false; // this is the PC's page (window.capriDesktop), set by initLists
let pendingClear = null; // { key, name, until }: a "¿borro toda la lista?" waiting for her «sí»
let timer = 0;

const flagOn = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const flag = (k, on) => { try { if (on) localStorage.setItem(k, '1'); else localStorage.removeItem(k); } catch { /* private: nothing is kept */ } };

/** The book kept on this phone (never throws: a broken copy is an empty book). */
export function load() {
  try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
}
/** Writes the book here and in the account copy, and (when it changed) sends it to the other device. */
export function save(book, { send = true } = {}) {
  const clean = prune(book);
  try { localStorage.setItem(KEY, JSON.stringify(clean)); } catch { /* full or private: nothing is kept */ }
  try { deps?.saveMemory?.({ lists: clean }); } catch { /* memory not read yet: it's written after it is */ }
  if (send) localChanged();
}
/** «Deshacer» (undo.js): the book as it was before a change, written the same way (screen, account copy, the other device). */
export function restoreRaw(raw) {
  save(readBook(raw));
}
/** This device changed the book: it's dirty until the link takes it; on the PC the phone has to confirm it. */
function localChanged() {
  flag(DIRTY_KEY, true);
  if (pc) flag(UNCONFIRMED_KEY, true);
  scheduleSend();
}

async function linked() {
  try {
    const s = await deps.call('link:state');
    return !!(s?.on ?? s?.devices?.[0]);
  } catch { return false; }
}
/** Sends the book now. Dirty is cleared only if the link took it and nothing changed while it was on its way. */
async function pushNow() {
  if (!deps || !(await linked())) return false;
  const before = JSON.stringify(load());
  try { await deps.call('link:send', { text: packLink(load()) }); } catch { return false; /* the PC is away: dirty stays, the retry sends it */ }
  if (JSON.stringify(load()) === before) flag(DIRTY_KEY, false);
  return true;
}
function scheduleSend() {
  if (!deps) return;
  clearTimeout(timer);
  timer = setTimeout(() => { pushNow().catch(() => {}); }, SYNC_MS);
}
/** Dirty: try again now, on the 2-min tick, and when this screen is back. */
function retryDirty() {
  if (deps && flagOn(DIRTY_KEY)) scheduleSend();
}
/** (PC) Not yet confirmed by the phone: the book is queued again, so a phone that was off for a day still gets it. */
function requeueUnconfirmed() {
  if (pc && deps && flagOn(UNCONFIRMED_KEY)) pushNow().catch(() => {});
}

/** Puts the account copy and this phone's copy together (the last change wins, per list and per item). */
export function sync(now = Date.now()) {
  const local = load();
  const mirror = (() => { try { return readBook(deps?.readMemory?.()?.lists); } catch { return emptyBook(); } })();
  const merged = prune(merge(local, mirror), now);
  if (JSON.stringify(merged) !== JSON.stringify(local)) save(merged, { send: true }); // what the page or the mirror added goes to the PC too
  else if (JSON.stringify(readBook(deps?.readMemory?.()?.lists)) !== JSON.stringify(local)) deps?.saveMemory?.({ lists: local });
  return merged;
}

/** A list's name as it's shown: "regalos" → "Regalos". */
const shown = (name) => (name ? name.charAt(0).toUpperCase() + name.slice(1) : name);

/** Her answer for a sentence about your lists, or null: { line, face, private: true } (kept in this device's chat only). */
export function listAsk(text, lang) {
  const said = String(text || '').trim();
  if (!said) return null;
  const L = lang || 'en';
  const s = words(L);
  const now = Date.now();
  const say = (line, face = 'smug') => ({ line, face, private: true });
  if (pendingClear) {
    const waiting = pendingClear;
    pendingClear = null;
    if (now < waiting.until) {
      const a = yesNo(said);
      if (a === 'yes') {
        const book = load();
        save(clearAll(book, waiting.key, now));
        return say(fill(s.clearedAll, { list: waiting.name }));
      }
      if (a === 'no') return say(s.cancelClear, 'aside');
    }
  }
  const want = parse(said, L);
  if (!want) return null;
  const book = load();
  const named = (list) => listKeyFor(list?.name);
  const nameOf = (key, fallback) => book.lists[key]?.name || shown(fallback) || defaultName(L);
  switch (want.kind) {
    case 'add': {
      const key = named(want.list);
      const name = shown(want.list?.name) || defaultName(L);
      const r = addItems(book, { key, name: key === DEFAULT_KEY ? defaultName(L) : name }, want.items, now);
      if (r.fullLists) return say(s.fullLists, 'aside');
      if (r.full && !r.added.length) return say(s.full, 'aside');
      const listName = r.book.lists[key]?.name || name;
      const parts = [];
      if (r.added.length) parts.push(fill(r.added.length > 1 ? s.addedN : s.added1, { list: listName, items: joinItems(L, r.added) }));
      if (r.there.length) parts.push(fill(s.there, { list: listName, items: joinItems(L, r.there) }));
      if (r.tooLong.length && !r.added.length && !r.there.length) return say(s.tooLong, 'aside');
      if (r.added.length || r.there.length) save(r.book);
      if (!parts.length) return say(s.noItems, 'look');
      return say(parts.join(' '), r.added.length ? 'smug' : 'aside');
    }
    case 'show': {
      const key = named(want.list);
      const list = book.lists[key];
      if (!want.list && !Object.values(book.lists).some((l) => !l.x)) return say(s.noLists, 'look');
      const open = list && !list.x ? openItems({ lists: { [key]: list } }).map((o) => o.text) : [];
      const name = nameOf(key, want.list?.name);
      if (!open.length) return say(fill(s.empty, { list: name }), 'look');
      const shown = open.slice(0, 8);
      const more = open.length > 8 ? ` ${fill(s.shownMore, { n: open.length - 8 })}` : '';
      return say(fill(s.shown, { list: name, items: joinItems(L, shown) }) + more);
    }
    case 'done': {
      const key = named(want.list);
      const r = markDone(book, key, want.items, now);
      if (r.done.length) save(r.book);
      const name = nameOf(key, want.list?.name);
      if (!r.done.length) return say(fill(s.notFound, { items: joinItems(L, want.items), list: name }), 'aside');
      const extra = r.missing.length ? ` ${fill(s.notFound, { items: joinItems(L, r.missing), list: name })}` : '';
      return say(fill(s.doneOk, { list: name, items: joinItems(L, r.done) }) + extra);
    }
    case 'remove': {
      const key = named(want.list);
      const r = removeItems(book, key, want.items, now);
      if (r.done.length) save(r.book);
      const name = nameOf(key, want.list?.name);
      if (!r.done.length) return say(fill(s.notFound, { items: joinItems(L, want.items), list: name }), 'aside');
      return say(fill(s.removed, { list: name, items: joinItems(L, r.done) }));
    }
    case 'clearDone': {
      const key = named(want.list);
      const r = clearDone(book, key, now);
      const name = nameOf(key, want.list?.name);
      if (!r.n) return say(fill(s.clearedNone, { list: name }), 'aside');
      save(r.book);
      return say(fill(s.clearedDone, { list: name, n: r.n }));
    }
    case 'clearAll': {
      const key = named(want.list);
      const list = book.lists[key];
      const name = nameOf(key, want.list?.name);
      if (!list || list.x) return say(fill(s.noSuchList, { list: name }), 'aside');
      pendingClear = { key, name, until: now + CONFIRM_MS };
      return say(fill(s.askClearAll, { list: name }), 'look');
    }
    case 'create': {
      const name = shown((want.name || '').trim()) || defaultName(L);
      const key = listKeyFor(name);
      const r = createList(book, { key, name: key === DEFAULT_KEY ? defaultName(L) : name }, now);
      if (r.full) return say(s.fullLists, 'aside');
      if (r.existed) return say(fill(s.existsAlready, { list: nameOf(key, name) }), 'aside');
      save(r.book);
      return say(fill(s.created, { list: nameOf(key, name) }));
    }
    case 'lists': {
      const live = Object.values(book.lists).filter((l) => !l.x);
      if (!live.length) return say(s.noLists, 'look');
      return say(fill(s.lists, { names: joinItems(L, live.map((l) => l.name)) }));
    }
    default:
      return null;
  }
}

/**
 * Something came over the link from the other device: merged in silently. The phone always answers with its merged book (that
 * answer is the PC's confirmation). The PC answers only when the merge changed its copy, so the exchange stops by itself.
 */
function received(p) {
  if (p?.k !== 'lists') return;
  const incoming = unpackLink(p.text);
  if (!incoming) return;
  if (pc) flag(UNCONFIRMED_KEY, false); // the phone has this PC's book
  const local = load();
  const merged = prune(merge(local, incoming));
  const changed = JSON.stringify(merged) !== JSON.stringify(local);
  if (changed) save(merged, { send: false });
  if (!pc || changed) { flag(DIRTY_KEY, true); scheduleSend(); }
}

/**
 * Starts the lists: the account copy and this phone's copy are put together, the link brings the other device's, and window.dev.lists
 * (host.js) gets { ask, openItems, book, change, openPage }. deps: readMemory, saveMemory, lang, call, on, openPage.
 */
export function initLists(d) {
  deps = d;
  pc = globalThis.window?.capriDesktop === true;
  sync();
  if (pc) flag(UNCONFIRMED_KEY, true); // (PC) whatever it has may be new to a phone that was off: it's confirmed only by the phone's answer
  retryDirty(); // a change from before the app was closed
  deps.on?.('link:received', received);
  // the page (lists.html) changes the same copy: when this screen is back, or the copy changed, it's put together again
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (!globalThis.document.hidden) { sync(); retryDirty(); } });
  // a change made in the page (another document on this device) is news for the other device too
  globalThis.addEventListener?.('storage', (e) => { if (e.key === KEY) { sync(); localChanged(); } });
  // the account copy may not be read yet on the first tick: once more, a little later
  const timers = [
    setTimeout(() => sync(), 4000),
    setTimeout(async () => { if (await linked()) deps.call('link:pull').catch(() => {}); requeueUnconfirmed(); }, FIRST_PUSH_MS),
    setInterval(retryDirty, RETRY_MS),
    setInterval(requeueUnconfirmed, REQUEUE_MS),
  ];
  for (const t of timers) t?.unref?.(); // (node tests only: a browser has no unref)
  return {
    ask: (text) => listAsk(text, deps?.lang?.() || 'en'),
    /** Sync (another thread depends on this name and shape): the open, un-ticked items as [{ list, text }]. */
    openItems: () => openItems(load()),
    book: () => load(),
    change: (fn) => { const next = fn(load()); if (next) save(next); return next; },
    openPage: () => deps?.openPage?.(),
    lists: () => liveOf(load()),
    max: MAX_LISTS,
  };
}
