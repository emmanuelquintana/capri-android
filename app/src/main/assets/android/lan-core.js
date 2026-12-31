// (1.18) Amigos en vivo por Wi-Fi: the rules of the little channel, pure (the sockets are in Kotlin/Rust; nothing here touches the network).
// It is NOT the phone↔PC link: this channel can carry ONLY a short list of game messages. No files, no text, no commands, no names.
// Off by default; each session needs the person's permission and a 4-digit room number said out loud or typed by the friend.
export const MAX_LINE = 256; // bytes per message
export const PIN_TRIES = 3;
export const TYPES = ['hello', 'ready', 'move', 'result', 'bye'];
export const GAMES = ['hack', 'guess', 'lights', 'sudoku'];
export const newPin = (rnd = Math.random) => String(1000 + Math.floor(rnd() * 9000));
export const okPin = (p) => /^\d{4}$/.test(String(p));

/** One incoming line → a clean message or null. Anything outside the list (extra keys, long values, other types) is dropped. */
export function parse(line) {
  if (typeof line !== 'string' || line.length > MAX_LINE) return null;
  let m;
  try { m = JSON.parse(line); } catch { return null; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || !TYPES.includes(m.t)) return null;
  const num = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
  switch (m.t) {
    case 'hello': return okPin(m.pin) ? { t: 'hello', pin: m.pin } : null;
    case 'ready': return GAMES.includes(m.game) ? { t: 'ready', game: m.game, seed: num(m.seed, 0xffffffff) ?? 0 } : null;
    case 'move': { const a = num(m.a, 999999), b = num(m.b, 999999); return a === null ? null : { t: 'move', a, b: b ?? 0 }; }
    case 'result': { const n = num(m.count, 999), s = num(m.secs, 99999); return n === null || s === null ? null : { t: 'result', win: m.win === true, count: n, secs: s }; }
    case 'bye': return { t: 'bye' };
    default: return null;
  }
}
export const line = (m) => { const s = JSON.stringify(m); if (s.length > MAX_LINE) throw new Error('long'); return s; };

/** The state machine of one session: 'closed' → 'waiting' (host with PIN) / 'joining' → 'open' → 'closed'. A wrong PIN counts; 3 wrong closes it. */
export function session(role, pin) {
  let state = role === 'host' ? 'waiting' : 'joining', tries = 0;
  return {
    get state() { return state; },
    /** What the other side sent: returns { reply?, event?, close? }. */
    onMessage(m) {
      if (!m || state === 'closed') return { close: true };
      if (m.t === 'bye') { state = 'closed'; return { close: true }; }
      if (state === 'waiting') {
        if (m.t !== 'hello') return {};
        if (m.pin !== pin) { tries += 1; if (tries >= PIN_TRIES) { state = 'closed'; return { close: true }; } return { reply: { t: 'bye' }, close: true }; }
        state = 'open';
        return { reply: { t: 'hello', pin }, event: 'open' };
      }
      if (state === 'joining') { if (m.t === 'hello' && m.pin === pin) { state = 'open'; return { event: 'open' }; } return {}; }
      return { event: m.t, message: m }; // open: ready / move / result pass through
    },
    close() { state = 'closed'; },
  };
}
