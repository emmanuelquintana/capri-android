// Visitas y retos con amigos (1.18, Emma, idea 23 y 24 de las 30): la Capri de un amigo te visita un rato, y puedes retarlo
// en un minijuego. SIN SERVIDOR: todo viaja en un código corto («CAPRI-AMIGOS-…») que se manda por el chat que ya usan
// (WhatsApp, Discord, lo que sea) y se pega aquí. Nada se sube a ningún lado y no cuesta nada (ni Firestore ni Upstash).
// Hay menores entre quienes la usan, así que el código solo puede llevar cosas de una lista fija:
//   - visita: un traje de TU catálogo (o el normal), un saludo de seis, 2, 5 o 10 minutos. NUNCA un nombre ni un texto libre.
//   - reto: un juego de cuatro, el nivel, una semilla y el resultado de quien reta (ganó o no, intentos, segundos).
//   - respuesta: el resultado de quien contesta.
// El nombre de cada amigo lo pones TÚ al aceptarlo; lo que no conoces pide tu permiso cada vez y puedes bloquearlo.
// Este archivo no toca la pantalla ni el teléfono (corre también en Node: tools/tests/friends-core.test.mjs).
//   makeVisitCode / makeChallengeCode / makeReplyCode → «CAPRI-AMIGOS-XXXXX-…»
//   findCode(text): el primer código dentro de un texto (o null)  ·  decodeCode(code): { ok, kind, … } | { ok:false, error }
//   makeBook / normalizeBook, y las funciones del libro (puras: devuelven un libro nuevo)

export const MARK = 'CAPRI-AMIGOS-';
export const CHALLENGE_GAMES = ['hack', 'guess', 'lights', 'sudoku'];
export const LEVELS = ['easy', 'normal', 'hard'];
export const GREETINGS = ['hi', 'wave', 'gift', 'cheer', 'sleepy', 'game'];
export const MINUTES = [2, 5, 10];
export const MAX_FRIENDS = 30;
export const MAX_SEEN = 200;
export const MAX_CHALLENGES = 40;
export const MAX_NAME = 16;
export const VISIT_DAYS = 7; // a visit code is old after a week
export const CHALLENGE_DAYS = 30;
const EPOCH = Date.UTC(2026, 0, 1);
const DAY = 86400000;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: no I, L, O, U (the same as the PC link's code)
const OUTFIT_RX = /^[a-z0-9][a-z0-9-]{0,23}$/;

// ---------- base 32 and the check bytes ----------
export function toBase32(bytes) {
  let out = '', bits = 0, acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(acc >> bits) & 31]; }
    acc &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(acc << (5 - bits)) & 31];
  return out;
}
export function fromBase32(text) {
  const out = [];
  let bits = 0, acc = 0;
  for (const raw of String(text || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1')) {
    const v = ALPHABET.indexOf(raw);
    if (v < 0) return null;
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); acc &= (1 << bits) - 1; }
  }
  return out;
}
/** CRC-16/CCITT-FALSE: it catches a mistyped or half-copied code (it is not a signature: see the header). */
export function crc16(bytes) {
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >>> 8) & 255, n & 255];
const rd32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const rd16 = (b, i) => (b[i] << 8) | b[i + 1];
export const hex32 = (n) => (n >>> 0).toString(16).padStart(8, '0');
export const dayOf = (now) => Math.max(0, Math.floor((now - EPOCH) / DAY));
const group = (s) => s.replace(/(.{5})(?=.)/g, '$1-');

function seal(bytes) {
  const all = [...bytes, ...u16(crc16(bytes))];
  return MARK + group(toBase32(all));
}

/** A random 32-bit number (crypto when there is one: ids and nonces are not secrets, but they should not repeat). */
export function random32() {
  try { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] >>> 0; } catch { /* old WebView */ }
  return Math.floor(Math.random() * 4294967296) >>> 0;
}

// ---------- making codes ----------
export function makeVisitCode({ outfit = 'default', greeting = 0, minutes = 5, me, nonce = random32(), now = Date.now() }) {
  const id = String(outfit || 'default').toLowerCase();
  const g = Math.max(0, Math.min(GREETINGS.length - 1, Math.floor(greeting) || 0));
  const mi = Math.max(0, MINUTES.indexOf(minutes));
  const o = OUTFIT_RX.test(id) ? id : 'default';
  const ascii = [...o].map((c) => c.charCodeAt(0));
  return seal([1, 1, ascii.length, ...ascii, g, mi, ...u32(me), ...u32(nonce), ...u16(dayOf(now))]);
}
export function makeChallengeCode({ game, level = 'normal', seed = random32(), result, me, nonce = random32(), now = Date.now() }) {
  const gi = CHALLENGE_GAMES.indexOf(game);
  if (gi < 0) throw new Error('bad-game');
  const li = Math.max(0, LEVELS.indexOf(level));
  const r = cleanResult(result);
  return seal([1, 2, gi, li, ...u32(seed), r.win ? 1 : 0, r.count, ...u16(r.secs), ...u32(me), ...u32(nonce), ...u16(dayOf(now))]);
}
export function makeReplyCode({ nonce, result, me, now = Date.now() }) {
  const r = cleanResult(result);
  return seal([1, 3, ...u32(nonce), r.win ? 1 : 0, r.count, ...u16(r.secs), ...u32(me), ...u16(dayOf(now))]);
}
/** { win, count, secs } with every number kept in what a code can carry. */
export function cleanResult(r) {
  return {
    win: !!r?.win,
    count: Math.max(0, Math.min(255, Math.round(Number(r?.count) || 0))),
    secs: Math.max(0, Math.min(65535, Math.round(Number(r?.secs) || 0))),
  };
}

// ---------- reading codes ----------
/** The first code inside any text (a chat message with the code in the middle), canonical, or null. */
export function findCode(text) {
  // only hyphens join the groups: a space ends the code (so the words after it are never taken for it)
  const m = String(text || '').match(/CAPRI[\s_-]?AMIGOS-((?:[0-9A-Za-z]{1,6}-)*[0-9A-Za-z]{1,6})/i);
  if (!m) return null;
  return MARK + group(m[1].replace(/-/g, '').toUpperCase());
}

/**
 * What a code says: { ok:true, kind:'visit'|'challenge'|'reply', … } or { ok:false, error }.
 * error: 'format' (not one of ours or damaged: typo), 'old' (past its days), 'future' (the clock of who made it is wrong).
 */
export function decodeCode(raw, now = Date.now()) {
  const text = String(raw || '').toUpperCase();
  const i = text.indexOf('AMIGOS');
  if (i < 0) return { ok: false, error: 'format' };
  const bytes = fromBase32(text.slice(i + 6).replace(/[^0-9A-Z]/g, ''));
  if (!bytes || bytes.length < 8) return { ok: false, error: 'format' };
  // base32 pads to a whole number of 5 bits: the real bytes are the ones the length says
  const need = lengthFor(bytes);
  if (need < 0 || bytes.length < need + 2) return { ok: false, error: 'format' };
  const body = bytes.slice(0, need);
  if (crc16(body) !== rd16(bytes, need)) return { ok: false, error: 'format' };
  if (body[0] !== 1) return { ok: false, error: 'format' };
  const today = dayOf(now);
  const check = (day, max) => (day > today + 1 ? 'future' : today - day > max ? 'old' : null);
  const kind = body[1];
  if (kind === 1) {
    const n = body[2];
    if (n < 1 || n > 24) return { ok: false, error: 'format' };
    const outfit = String.fromCharCode(...body.slice(3, 3 + n));
    if (!OUTFIT_RX.test(outfit)) return { ok: false, error: 'format' };
    let p = 3 + n;
    const greeting = body[p++], mi = body[p++];
    if (greeting >= GREETINGS.length || mi >= MINUTES.length) return { ok: false, error: 'format' };
    const who = rd32(body, p), nonce = rd32(body, p + 4), day = rd16(body, p + 8);
    const bad = check(day, VISIT_DAYS);
    if (bad) return { ok: false, error: bad };
    return { ok: true, kind: 'visit', outfit, greeting, minutes: MINUTES[mi], who: hex32(who), nonce: hex32(nonce), day };
  }
  if (kind === 2) {
    const game = CHALLENGE_GAMES[body[2]], level = LEVELS[body[3]];
    if (!game || !level) return { ok: false, error: 'format' };
    const day = rd16(body, 20);
    const bad = check(day, CHALLENGE_DAYS);
    if (bad) return { ok: false, error: bad };
    return {
      ok: true, kind: 'challenge', game, level, seed: rd32(body, 4),
      result: { win: body[8] === 1, count: body[9], secs: rd16(body, 10) },
      who: hex32(rd32(body, 12)), nonce: hex32(rd32(body, 16)), day,
    };
  }
  if (kind === 3) {
    const day = rd16(body, 14);
    const bad = check(day, CHALLENGE_DAYS);
    if (bad) return { ok: false, error: bad };
    return {
      ok: true, kind: 'reply', nonce: hex32(rd32(body, 2)),
      result: { win: body[6] === 1, count: body[7], secs: rd16(body, 8) },
      who: hex32(rd32(body, 10)), day,
    };
  }
  return { ok: false, error: 'format' };
}
// how many real bytes (without the check) each kind has, from its own first bytes (-1: not a code of ours)
function lengthFor(b) {
  if (b[0] !== 1) return -1;
  if (b[1] === 1) return b[2] >= 1 && b[2] <= 24 ? 3 + b[2] + 2 + 4 + 4 + 2 : -1;
  if (b[1] === 2) return 22;
  if (b[1] === 3) return 16;
  return -1;
}

// ---------- who wins ----------
/** 'a', 'b' or 'draw': a win beats a loss; then fewer tries or moves; then fewer seconds (within 2 s is the same). */
export function compare(a, b) {
  const x = cleanResult(a), y = cleanResult(b);
  if (x.win !== y.win) return x.win ? 'a' : 'b';
  if (x.win && x.count !== y.count) return x.count < y.count ? 'a' : 'b';
  if (x.win && Math.abs(x.secs - y.secs) > 2) return x.secs < y.secs ? 'a' : 'b';
  return 'draw';
}

// ---------- the same game for both: a seeded dice ----------
/** mulberry32: the same seed gives the same numbers on the phone and on the PC. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the book (kept on this device: localStorage capri.friends) ----------
export function makeBook() {
  return { v: 1, me: 0, accept: true, friends: {}, blocked: [], seen: [], challenges: [], inbox: [], log: [] };
}
const isHex = (s) => typeof s === 'string' && /^[0-9a-f]{8}$/.test(s);
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
export { cleanName };

/** A book read from storage (damaged or old → what can be kept, never an error). */
export function normalizeBook(raw) {
  let o;
  try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { o = null; }
  const book = makeBook();
  if (!o || typeof o !== 'object') return book;
  if (Number.isInteger(o.me) && o.me > 0 && o.me <= 4294967295) book.me = o.me;
  book.accept = o.accept !== false;
  for (const [id, f] of Object.entries(o.friends && typeof o.friends === 'object' ? o.friends : {})) {
    if (!isHex(id) || !f || typeof f !== 'object' || Object.keys(book.friends).length >= MAX_FRIENDS) continue;
    const name = cleanName(f.name);
    if (name) book.friends[id] = { name, at: Number(f.at) || 0, visits: Math.max(0, Math.floor(Number(f.visits) || 0)) };
  }
  book.blocked = [...new Set((Array.isArray(o.blocked) ? o.blocked : []).filter(isHex))].slice(-100);
  book.seen = (Array.isArray(o.seen) ? o.seen : []).filter(isHex).slice(-MAX_SEEN);
  book.challenges = (Array.isArray(o.challenges) ? o.challenges : []).map(cleanChallenge).filter(Boolean).slice(-MAX_CHALLENGES);
  book.inbox = (Array.isArray(o.inbox) ? o.inbox : []).map((x) => cleanInbox(x)).filter(Boolean).slice(-10);
  book.log = (Array.isArray(o.log) ? o.log : []).filter((x) => x && isHex(x.who)).map((x) => ({ who: x.who, at: Number(x.at) || 0 })).slice(-30);
  return book;
}
function cleanChallenge(c) {
  if (!c || !isHex(c.nonce) || !CHALLENGE_GAMES.includes(c.game) || !LEVELS.includes(c.level)) return null;
  return {
    nonce: c.nonce, game: c.game, level: c.level, seed: (Number(c.seed) >>> 0) || 0,
    by: c.by === 'them' ? 'them' : 'me', who: isHex(c.who) ? c.who : '', at: Number(c.at) || 0,
    mine: c.mine ? cleanResult(c.mine) : null, theirs: c.theirs ? cleanResult(c.theirs) : null,
  };
}
function cleanInbox(x) {
  if (!x || !['visit', 'challenge', 'reply'].includes(x.kind) || !isHex(x.nonce) || !isHex(x.who)) return null;
  const out = { kind: x.kind, nonce: x.nonce, who: x.who, at: Number(x.at) || 0 };
  if (x.kind === 'visit') {
    if (!OUTFIT_RX.test(String(x.outfit || ''))) return null;
    Object.assign(out, { outfit: x.outfit, greeting: Math.max(0, Math.min(GREETINGS.length - 1, x.greeting | 0)), minutes: MINUTES.includes(x.minutes) ? x.minutes : 5 });
  }
  if (x.kind === 'challenge') {
    if (!CHALLENGE_GAMES.includes(x.game) || !LEVELS.includes(x.level)) return null;
    Object.assign(out, { game: x.game, level: x.level, seed: (Number(x.seed) >>> 0) || 0, result: cleanResult(x.result) });
  }
  if (x.kind === 'reply') out.result = cleanResult(x.result);
  return out;
}

/** My own id (a random number made once, kept in the book; it is what a friend's book knows me by). */
export function withMe(book) {
  if (book.me) return book;
  return { ...book, me: random32() || 1 };
}
export function addFriend(book, who, name) {
  const n = cleanName(name);
  if (!isHex(who)) return { error: 'bad' };
  if (!n) return { error: 'name' };
  if (book.friends[who]) return { book: { ...book, friends: { ...book.friends, [who]: { ...book.friends[who], name: n } } } };
  if (Object.keys(book.friends).length >= MAX_FRIENDS) return { error: 'full' };
  return { book: { ...book, friends: { ...book.friends, [who]: { name: n, at: 0, visits: 0 } }, blocked: book.blocked.filter((x) => x !== who) } };
}
export function removeFriend(book, who) {
  const friends = { ...book.friends };
  delete friends[who];
  return { ...book, friends };
}
export function blockFriend(book, who) {
  if (!isHex(who)) return book;
  const friends = { ...book.friends };
  delete friends[who];
  return { ...book, friends, blocked: [...new Set([...book.blocked, who])].slice(-100), inbox: book.inbox.filter((x) => x.who !== who) };
}
export function unblock(book, who) { return { ...book, blocked: book.blocked.filter((x) => x !== who) }; }
/** true when this nonce was already used (a code pasted twice does nothing the second time). */
export const wasSeen = (book, nonce) => book.seen.includes(nonce);
export function markSeen(book, nonce) {
  if (book.seen.includes(nonce)) return book;
  return { ...book, seen: [...book.seen, nonce].slice(-MAX_SEEN) };
}
/** A code that came in: what to do with it. { action:'blocked'|'dup'|'ask'|'go'|'reply'|'unknown-reply', … } */
export function receive(book, decoded) {
  if (!decoded?.ok) return { action: 'bad', error: decoded?.error || 'format' };
  if (decoded.who && decoded.who === hex32(book.me)) return { action: 'mine' }; // your own code pasted back
  if (decoded.who && book.blocked.includes(decoded.who)) return { action: 'blocked' };
  if (decoded.kind === 'reply') {
    const c = book.challenges.find((x) => x.nonce === decoded.nonce && x.by === 'me');
    if (!c) return { action: 'unknown-reply' };
    if (c.theirs) return { action: 'dup' };
    return { action: 'reply', challenge: c };
  }
  if (book.seen.includes(decoded.nonce)) return { action: 'dup' };
  if (!book.accept) return { action: 'off' };
  const known = book.friends[decoded.who];
  return known ? { action: 'go', friend: known } : { action: 'ask' };
}
export function pushInbox(book, item) {
  const x = cleanInbox(item);
  if (!x) return book;
  const rest = book.inbox.filter((i) => i.nonce !== x.nonce);
  return { ...book, inbox: [...rest, x].slice(-10) };
}
export const dropInbox = (book, nonce) => ({ ...book, inbox: book.inbox.filter((i) => i.nonce !== nonce) });
export function noteVisit(book, who, now = Date.now()) {
  const f = book.friends[who];
  const friends = f ? { ...book.friends, [who]: { ...f, at: now, visits: f.visits + 1 } } : book.friends;
  return { ...book, friends, log: [...book.log, { who, at: now }].slice(-30) };
}
/** A challenge I made (after I played it) or one that came to me (before I play it). */
export function putChallenge(book, c) {
  const x = cleanChallenge(c);
  if (!x) return book;
  const rest = book.challenges.filter((i) => i.nonce !== x.nonce);
  return { ...book, challenges: [...rest, x].slice(-MAX_CHALLENGES) };
}
export function setMine(book, nonce, result) {
  return { ...book, challenges: book.challenges.map((c) => (c.nonce === nonce ? { ...c, mine: cleanResult(result) } : c)) };
}
export function setTheirs(book, nonce, result) {
  return { ...book, challenges: book.challenges.map((c) => (c.nonce === nonce ? { ...c, theirs: cleanResult(result) } : c)) };
}
/** Who is ahead in a challenge: 'me', 'them', 'draw', or null when one result is missing. */
export function standing(c) {
  if (!c?.mine || !c?.theirs) return null;
  const r = compare(c.mine, c.theirs);
  return r === 'a' ? 'me' : r === 'b' ? 'them' : 'draw';
}
/** Wins, losses and draws in the challenges that already have both results. */
export function tally(book) {
  const t = { me: 0, them: 0, draw: 0 };
  for (const c of book.challenges) { const s = standing(c); if (s) t[s] += 1; }
  return t;
}
