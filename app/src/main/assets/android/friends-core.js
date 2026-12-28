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
// a piece of a room: an official piece of the catalog or a community decoration «dc-name» (docs/room-format.md); never anything else
const PIECE_RX = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const MAX_PIECES = 40;
export const VISIT_ROOM_DAYS = 7;
export const TRADE_DAYS = 3;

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
export function makeChallengeCode({ game, level = 'normal', seed = random32(), raid = false, result, me, nonce = random32(), now = Date.now() }) {
  const gi = CHALLENGE_GAMES.indexOf(game);
  if (gi < 0) throw new Error('bad-game');
  const li = Math.max(0, LEVELS.indexOf(level)) | (raid ? 0x10 : 0); // (1.18) bit 4 of the level byte = a raid: if the challenger wins, the other room gets a visual prank for a while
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

// ---------- a room, and a trade of one piece for another (1.18) ----------
/** pieces: [{ id, x, y, s, r, flip, z }] as the room keeps them (x,y 0..1 of the canvas, s 0.3..3, r -180..180, z -20..40). Bad pieces are left out. */
export function cleanPieces(list) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const id = String(p?.id || '');
    if (!PIECE_RX.test(id) || out.length >= MAX_PIECES) continue;
    const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
    out.push({ id, x: Math.round(num(p.x, 0, 1, 0.5) * 1000) / 1000, y: Math.round(num(p.y, 0, 1, 0.8) * 1000) / 1000, s: Math.round(num(p.s, 0.3, 3, 1) * 100) / 100, r: Math.round(num(p.r, -180, 180, 0)), flip: !!p.flip, z: Math.round(num(p.z, -20, 40, 0)) });
  }
  return out;
}
const pieceBytes = (p) => { const a = [...p.id].map((c) => c.charCodeAt(0)); return [a.length, ...a, ...u16(Math.round(p.x * 1000)), ...u16(Math.round(p.y * 1000)), ...u16(Math.round(p.s * 100)), ...u16(p.r + 180), p.flip ? 1 : 0, p.z + 20]; };
/** «Mira mi cuarto»: the room as a code (no names, no text: only piece ids and where they stand). Long (a full room is about 1 400 letters). */
export function makeRoomCode({ pieces, me, nonce = random32(), now = Date.now() }) {
  const list = cleanPieces(pieces);
  return seal([1, 4, list.length, ...list.flatMap(pieceBytes), ...u32(me), ...u32(nonce), ...u16(dayOf(now))]);
}
/** Offer one of your pieces for one of theirs (want may be '' = «lo que quieras»). */
export function makeTradeOffer({ give, want = '', me, nonce = random32(), now = Date.now() }) {
  if (!PIECE_RX.test(give) || (want && !PIECE_RX.test(want))) throw new Error('bad-piece');
  const g = [...give].map((c) => c.charCodeAt(0)), w = [...want].map((c) => c.charCodeAt(0));
  return seal([1, 5, g.length, ...g, w.length, ...w, ...u32(me), ...u32(nonce), ...u16(dayOf(now))]);
}
/** The answer to an offer: yes (the trade is made on both sides) or no. */
export function makeTradeAnswer({ nonce, ok, piece = '', me, now = Date.now() }) {
  if (piece && !PIECE_RX.test(piece)) throw new Error('bad-piece');
  const a = [...(ok ? piece : '')].map((c) => c.charCodeAt(0));
  return seal([1, 6, ...u32(nonce), ok ? 1 : 0, a.length, ...a, ...u32(me), ...u16(dayOf(now))]);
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
    const game = CHALLENGE_GAMES[body[2]], level = LEVELS[body[3] & 0x0f], raid = (body[3] & 0x10) !== 0;
    if (!game || !level) return { ok: false, error: 'format' };
    const day = rd16(body, 20);
    const bad = check(day, CHALLENGE_DAYS);
    if (bad) return { ok: false, error: bad };
    return {
      ok: true, kind: 'challenge', game, level, raid, seed: rd32(body, 4),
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
  if (kind === 4) {
    const n = body[2];
    if (n > MAX_PIECES) return { ok: false, error: 'format' };
    let p = 3;
    const pieces = [];
    for (let i = 0; i < n; i++) {
      const len = body[p++];
      if (!(len >= 2 && len <= 40)) return { ok: false, error: 'format' };
      const id = String.fromCharCode(...body.slice(p, p + len)); p += len;
      if (!PIECE_RX.test(id)) return { ok: false, error: 'format' };
      const x = rd16(body, p) / 1000, y = rd16(body, p + 2) / 1000, sc = rd16(body, p + 4) / 100, r = rd16(body, p + 6) - 180, flip = body[p + 8] === 1, z = body[p + 9] - 20;
      p += 10;
      pieces.push(...cleanPieces([{ id, x, y, s: sc, r, flip, z }]));
    }
    const day = rd16(body, p + 8);
    const bad = check(day, VISIT_ROOM_DAYS);
    if (bad) return { ok: false, error: bad };
    return { ok: true, kind: 'room', pieces, who: hex32(rd32(body, p)), nonce: hex32(rd32(body, p + 4)), day };
  }
  if (kind === 5) {
    const gl = body[2];
    const give = String.fromCharCode(...body.slice(3, 3 + gl));
    const wl = body[3 + gl];
    const want = String.fromCharCode(...body.slice(4 + gl, 4 + gl + wl));
    const p = 4 + gl + wl;
    if (!PIECE_RX.test(give) || (want && !PIECE_RX.test(want))) return { ok: false, error: 'format' };
    const day = rd16(body, p + 8);
    const bad = check(day, TRADE_DAYS);
    if (bad) return { ok: false, error: bad };
    return { ok: true, kind: 'trade', give, want, who: hex32(rd32(body, p)), nonce: hex32(rd32(body, p + 4)), day };
  }
  if (kind === 6) {
    const pl = body[7];
    const piece = String.fromCharCode(...body.slice(8, 8 + pl));
    if (piece && !PIECE_RX.test(piece)) return { ok: false, error: 'format' };
    const p = 8 + pl;
    const day = rd16(body, p + 4);
    const bad = check(day, TRADE_DAYS);
    if (bad) return { ok: false, error: bad };
    return { ok: true, kind: 'answer', nonce: hex32(rd32(body, 2)), yes: body[6] === 1, piece, who: hex32(rd32(body, p)), day };
  }
  return { ok: false, error: 'format' };
}
// how many real bytes (without the check) each kind has, from its own first bytes (-1: not a code of ours)
function lengthFor(b) {
  if (b[0] !== 1) return -1;
  if (b[1] === 1) return b[2] >= 1 && b[2] <= 24 ? 3 + b[2] + 2 + 4 + 4 + 2 : -1;
  if (b[1] === 2) return 22;
  if (b[1] === 3) return 16;
  if (b[1] === 4) { // a room: walk its pieces
    let p = 3;
    if (b[2] > MAX_PIECES) return -1;
    for (let i = 0; i < b[2]; i++) { if (p >= b.length) return -1; p += 1 + b[p] + 10; }
    return p + 10;
  }
  if (b[1] === 5) { if (b.length < 4) return -1; const gl = b[2]; if (4 + gl > b.length) return -1; return 4 + gl + b[3 + gl] + 10; }
  if (b[1] === 6) return b.length > 7 ? 14 + b[7] : -1;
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
  return { v: 1, me: 0, accept: true, raids: false, trophies: 0, friends: {}, blocked: [], seen: [], challenges: [], inbox: [], log: [], trades: [], traded: { got: [], gave: [] } };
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
  book.raids = o.raids === true; // raids are OFF until she turns them on
  book.trophies = Math.max(0, Math.min(9999, Number(o.trophies) | 0));
  for (const [id, f] of Object.entries(o.friends && typeof o.friends === 'object' ? o.friends : {})) {
    if (!isHex(id) || !f || typeof f !== 'object' || Object.keys(book.friends).length >= MAX_FRIENDS) continue;
    const name = cleanName(f.name);
    if (name) book.friends[id] = { name, at: Number(f.at) || 0, visits: Math.max(0, Math.floor(Number(f.visits) || 0)) };
  }
  book.blocked = [...new Set((Array.isArray(o.blocked) ? o.blocked : []).filter(isHex))].slice(-100);
  book.seen = (Array.isArray(o.seen) ? o.seen : []).filter(isHex).slice(-MAX_SEEN);
  book.challenges = (Array.isArray(o.challenges) ? o.challenges : []).map(cleanChallenge).filter(Boolean).slice(-MAX_CHALLENGES);
  book.inbox = (Array.isArray(o.inbox) ? o.inbox : []).map((x) => cleanInbox(x)).filter(Boolean).slice(-10);
  book.trades = (Array.isArray(o.trades) ? o.trades : []).map(cleanTrade).filter(Boolean).slice(-MAX_CHALLENGES);
  for (const k of ['got', 'gave']) book.traded[k] = (Array.isArray(o.traded?.[k]) ? o.traded[k] : []).filter((id) => PIECE_RX.test(String(id))).map(String).slice(-200);
  book.log = (Array.isArray(o.log) ? o.log : []).filter((x) => x && isHex(x.who)).map((x) => ({ who: x.who, at: Number(x.at) || 0 })).slice(-30);
  return book;
}
function cleanChallenge(c) {
  if (!c || !isHex(c.nonce) || !CHALLENGE_GAMES.includes(c.game) || !LEVELS.includes(c.level)) return null;
  return {
    nonce: c.nonce, game: c.game, level: c.level, seed: (Number(c.seed) >>> 0) || 0,
    by: c.by === 'them' ? 'them' : 'me', who: isHex(c.who) ? c.who : '', at: Number(c.at) || 0, raid: c.raid === true,
    mine: c.mine ? cleanResult(c.mine) : null, theirs: c.theirs ? cleanResult(c.theirs) : null,
  };
}
function cleanTrade(t) {
  if (!t || !isHex(t.nonce) || !PIECE_RX.test(String(t.give || '')) || (t.want && !PIECE_RX.test(String(t.want)))) return null;
  return { nonce: t.nonce, by: t.by === 'them' ? 'them' : 'me', give: t.give, want: t.want || '', who: isHex(t.who) ? t.who : '', state: ['offered', 'done', 'declined'].includes(t.state) ? t.state : 'offered', at: Number(t.at) || 0 };
}
function cleanInbox(x) {
  if (!x || !['visit', 'challenge', 'reply', 'trade', 'room'].includes(x.kind) || !isHex(x.nonce) || !isHex(x.who)) return null;
  const out = { kind: x.kind, nonce: x.nonce, who: x.who, at: Number(x.at) || 0 };
  if (x.kind === 'visit') {
    if (!OUTFIT_RX.test(String(x.outfit || ''))) return null;
    Object.assign(out, { outfit: x.outfit, greeting: Math.max(0, Math.min(GREETINGS.length - 1, x.greeting | 0)), minutes: MINUTES.includes(x.minutes) ? x.minutes : 5 });
  }
  if (x.kind === 'challenge') {
    if (!CHALLENGE_GAMES.includes(x.game) || !LEVELS.includes(x.level)) return null;
    Object.assign(out, { raid: x.raid === true, game: x.game, level: x.level, seed: (Number(x.seed) >>> 0) || 0, result: cleanResult(x.result) });
  }
  if (x.kind === 'reply') out.result = cleanResult(x.result);
  if (x.kind === 'room') out.pieces = cleanPieces(x.pieces);
  if (x.kind === 'trade') { if (!PIECE_RX.test(String(x.give || '')) || (x.want && !PIECE_RX.test(String(x.want)))) return null; Object.assign(out, { give: x.give, want: x.want || '' }); }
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
  if (decoded.kind === 'answer') {
    const t = book.trades.find((x) => x.nonce === decoded.nonce && x.by === 'me');
    if (!t) return { action: 'unknown-answer' };
    if (t.state !== 'offered') return { action: 'dup' };
    return { action: 'answer', trade: t };
  }
  if (decoded.kind === 'reply') {
    const c = book.challenges.find((x) => x.nonce === decoded.nonce && x.by === 'me');
    if (!c) return { action: 'unknown-reply' };
    if (c.theirs) return { action: 'dup' };
    return { action: 'reply', challenge: c };
  }
  if (book.seen.includes(decoded.nonce)) return { action: 'dup' };
  if (!book.accept) return { action: 'off' };
  if (decoded.kind === 'challenge' && decoded.raid && !book.raids) return { action: 'off-raid' };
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

// ---------- trades (1.18): both say yes before anything changes, and each code works once ----------
// Without a server nobody can stop someone from restoring their data or copying a code: a trade is between friends, not a guarantee.
// What a trade changes is kept here (book.traded: the pieces you got and the ones you gave); the room adds and takes them away.
export function putTrade(book, t) {
  const x = cleanTrade(t);
  if (!x) return book;
  return { ...book, trades: [...book.trades.filter((i) => i.nonce !== x.nonce), x].slice(-MAX_CHALLENGES) };
}
/** I answer an offer: yes with a piece of mine (has(id): do I own it?), or no. */
export function answerTrade(book, offer, ok, myPiece = '', has = () => true) {
  if (!ok) return { book: markSeen(dropInbox(book, offer.nonce), offer.nonce), piece: '' };
  const give = offer.want || myPiece;
  if (offer.want && myPiece && myPiece !== offer.want) return { error: 'not-wanted' };
  if (!PIECE_RX.test(give)) return { error: 'no-piece' };
  if (!has(give)) return { error: 'not-owned' };
  let next = putTrade(book, { nonce: offer.nonce, by: 'them', give: offer.give, want: give, who: offer.who, state: 'done', at: Date.now() });
  next = { ...next, traded: { got: [...next.traded.got, offer.give].slice(-200), gave: [...next.traded.gave, give].slice(-200) } };
  return { book: markSeen(dropInbox(next, offer.nonce), offer.nonce), piece: give };
}
/** The answer to MY offer arrived. */
export function applyAnswer(book, answer) {
  const t = book.trades.find((x) => x.nonce === answer.nonce && x.by === 'me' && x.state === 'offered');
  if (!t) return { error: 'unknown' };
  if (!answer.yes) return { book: putTrade(book, { ...t, state: 'declined' }) };
  const got = answer.piece;
  if (!PIECE_RX.test(got) || (t.want && got !== t.want)) return { error: 'wrong-piece' };
  const next = putTrade(book, { ...t, want: got, state: 'done' });
  return { book: { ...next, traded: { got: [...next.traded.got, got].slice(-200), gave: [...next.traded.gave, t.give].slice(-200) } } };
}
/** What the room must add and take away because of trades: the pieces got minus the ones given back, and the ones gone. */
export function tradeDelta(book) {
  const count = (list) => list.reduce((m, id) => m.set(id, (m.get(id) || 0) + 1), new Map());
  const got = count(book.traded.got), gave = count(book.traded.gave);
  const add = [], remove = [];
  for (const [id, n] of got) { const d = n - (gave.get(id) || 0); if (d > 0) add.push(id); }
  for (const [id, n] of gave) { const d = n - (got.get(id) || 0); if (d > 0) remove.push(id); }
  return { add, remove };
}

// ---------- raids (1.18): a challenge in a friend's room; if the challenger wins, the other room is messed up (only on screen) for a while ----------
export const PRANK_MINUTES = 10;
export const setRaids = (book, on) => ({ ...book, raids: on === true });
export const addTrophy = (book) => ({ ...book, trophies: Math.min(9999, book.trophies + 1) });
/** Did the raider win? (the raider is the challenger: `theirs` for the one who accepts). */
export const raidWon = (challenge) => Boolean(challenge?.raid) && standing(challenge) === (challenge.by === 'me' ? 'me' : 'them');
