// Pure logic of «Intrusión» (1.18), the code-matrix hacking minigame in the Juegos tab (community suggestion:
// «un minijuego con el hackeo de Cyberpunk»). No DOM, no globals: breach.js draws and listens, this file decides.
// Tested with node in tools/tests/breach-core.test.mjs.
//
// The idea is the classic "breach" puzzle, in our own clothes (our symbols, our subroutine names, our world):
//  - a square matrix of two-character codes; you pick one cell at a time, the FIRST one from the top row;
//  - the picks alternate: after a pick in a row, the next one is in that cell's COLUMN; after a pick in a
//    column, the next one is in that cell's ROW (a cell can be used only once);
//  - every pick goes into a small buffer; a subroutine is cracked when its code appears, in order and
//    without gaps, anywhere inside the buffer (several can share cells: they overlap);
//  - the clock starts at the FIRST pick, so you can plan with no hurry; the buffer ends the run when it is full.
// Every board is built backwards from a hidden winning route, so ALL its subroutines can always be cracked
// together (boardSolvable() and solve() prove it, and the tests check it for hundreds of boards).

export const SYMS = ['A7', '3F', 'C0', '9E', '5B', 'D2', 'E4', '18']; // our own set of codes
export const DAEMONS = 5; // how many subroutine names the words in breach-text.js have

// What each difficulty asks: matrix side, buffer slots, the subroutines' lengths, seconds, how many different codes
export const LEVELS = {
  easy: { size: 5, buffer: 7, lens: [2, 3], time: 75, syms: 5 },
  normal: { size: 5, buffer: 8, lens: [2, 3, 4], time: 60, syms: 6 },
  hard: { size: 6, buffer: 8, lens: [3, 3, 4], time: 50, syms: 7 },
};

const rint = (rng, n) => Math.floor(rng() * n);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** does `seq` appear contiguous inside `buf`? */
export function contains(buf, seq) {
  for (let i = 0; i + seq.length <= buf.length; i++) {
    let ok = true;
    for (let k = 0; k < seq.length; k++) if (buf[i + k] !== seq[k]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}

/** the length of the longest prefix of `seq` that the END of `buf` is still building (for the progress glow) */
export function tailProgress(buf, seq) {
  const top = Math.min(buf.length, seq.length - 1);
  for (let k = top; k > 0; k--) {
    let ok = true;
    for (let i = 0; i < k; i++) if (buf[buf.length - k + i] !== seq[i]) { ok = false; break; }
    if (ok) return k;
  }
  return 0;
}

/** which cells the next pick may use: [{r,c}] (cells already used are not in it) */
export function options(g) {
  const out = [];
  for (let i = 0; i < g.size; i++) {
    const r = g.axis === 'row' ? g.line : i;
    const c = g.axis === 'row' ? i : g.line;
    if (!g.used[r][c]) out.push({ r, c });
  }
  return out;
}

export function isLegal(g, r, c) {
  if (g.over || r < 0 || c < 0 || r >= g.size || c >= g.size || g.used[r][c]) return false;
  return g.axis === 'row' ? r === g.line : c === g.line;
}

/**
 * Builds a board: { size, bufferSize, time, grid[r][c] = code, daemons: [[code…]], route: [[r,c]…] (the hidden
 * winning route, only for hints and tests), level }.
 */
export function makeBoard(level = 'normal', rng = Math.random) {
  const L = LEVELS[level] || LEVELS.normal;
  const lv = LEVELS[level] ? level : 'normal';
  for (let attempt = 0; attempt < 400; attempt++) {
    const n = L.size;
    const codes = SYMS.slice().sort(() => rng() - 0.5).slice(0, L.syms);
    // 1) the hidden route: starts in the top row, then alternates column / row, never repeating a cell
    const used = Array.from({ length: n }, () => Array(n).fill(false));
    const route = [];
    let axis = 'row', line = 0, stuck = false;
    for (let i = 0; i < L.buffer; i++) {
      const free = [];
      for (let k = 0; k < n; k++) {
        const r = axis === 'row' ? line : k, c = axis === 'row' ? k : line;
        if (!used[r][c]) free.push([r, c]);
      }
      if (!free.length) { stuck = true; break; }
      const [r, c] = free[rint(rng, free.length)];
      used[r][c] = true; route.push([r, c]);
      if (axis === 'row') { axis = 'col'; line = c; } else { axis = 'row'; line = r; }
    }
    if (stuck) continue;
    // 2) the codes along the route (two neighbours never repeat, so a route reads clearly)
    const grid = Array.from({ length: n }, () => Array(n).fill(null));
    let prev = null;
    for (const [r, c] of route) {
      let s;
      do { s = codes[rint(rng, codes.length)]; } while (s === prev && codes.length > 1);
      grid[r][c] = s; prev = s;
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!grid[r][c]) grid[r][c] = codes[rint(rng, codes.length)];
    // 3) the subroutines: windows of the route that overlap and together cover (almost) all of it
    const path = route.map(([r, c]) => grid[r][c]);
    const lens = L.lens.slice().sort(() => rng() - 0.5);
    const starts = [];
    let ok = true;
    for (let i = 0; i < lens.length && ok; i++) {
      let s;
      if (i === 0) s = 0;
      else {
        // the next window starts inside the previous one (an overlap of one or two) or right after it
        const p = starts[i - 1];
        const end = p.s + p.len;
        const back = 1 + rint(rng, 2);
        s = Math.max(p.s + 1, end - back);
      }
      if (s + lens[i] > path.length) { ok = false; break; }
      starts.push({ s, len: lens[i] });
    }
    if (!ok) continue;
    const last = starts[starts.length - 1];
    const reach = last.s + last.len; // the route only matters up to here; the rest is ordinary cells
    const daemons = starts.map(({ s, len }) => path.slice(s, s + len));
    // none may be inside another, none may repeat, and none may be solved by luck on its own too early
    let bad = false;
    for (let i = 0; i < daemons.length; i++) for (let j = 0; j < daemons.length; j++) {
      if (i !== j && (same(daemons[i], daemons[j]) || contains(daemons[i], daemons[j]))) bad = true;
    }
    if (bad) continue;
    // each subroutine must use at least two different codes (no «A7 A7»)
    if (daemons.some((d) => new Set(d).size < 2)) continue;
    return { size: n, bufferSize: L.buffer, time: L.time, level: lv, grid, daemons, route: route.slice(0, reach) };
  }
  throw new Error('breach: could not build a board');
}

/** a fresh run of a board */
export function newGame(board) {
  return {
    board,
    size: board.size,
    bufferSize: board.bufferSize,
    grid: board.grid,
    daemons: board.daemons,
    used: Array.from({ length: board.size }, () => Array(board.size).fill(false)),
    picks: [], // [{r,c}]
    buf: [], // the codes picked, in order
    axis: 'row', // which line the next pick must be in
    line: 0, // …and which one (row 0 at the start)
    done: board.daemons.map(() => false),
    over: false,
    outcome: null, // 'win' (every subroutine) | 'partial' | 'lose'
    reason: null, // 'full' | 'stuck' | 'time' | 'all'
    started: false,
  };
}

function check(g) {
  const fresh = [];
  g.daemons.forEach((d, i) => { if (!g.done[i] && contains(g.buf, d)) { g.done[i] = true; fresh.push(i); } });
  return fresh;
}

function finish(g, reason) {
  g.over = true;
  g.reason = reason;
  const n = g.done.filter(Boolean).length;
  g.outcome = n === g.daemons.length ? 'win' : n > 0 ? 'partial' : 'lose';
}

/** a pick. Returns { ok, cracked: [daemon index…], over } (ok=false when the cell is not allowed) */
export function choose(g, r, c) {
  if (!isLegal(g, r, c)) return { ok: false, cracked: [], over: g.over };
  g.started = true;
  g.used[r][c] = true;
  g.picks.push({ r, c });
  g.buf.push(g.grid[r][c]);
  if (g.axis === 'row') { g.axis = 'col'; g.line = c; } else { g.axis = 'row'; g.line = r; }
  const cracked = check(g);
  if (g.done.every(Boolean)) finish(g, 'all');
  else if (g.buf.length >= g.bufferSize) finish(g, 'full');
  else if (!options(g).length) finish(g, 'stuck');
  return { ok: true, cracked, over: g.over };
}

/** the clock ran out */
export function timeUp(g) {
  if (!g.over) finish(g, 'time');
}

/**
 * The best route from where the run is now: { picks: [{r,c}…] (what to pick next), cracked: how many subroutines
 * would be done at the end }. A depth-first search with pruning; `limit` caps the work for a big matrix.
 */
export function solve(g, limit = 600000) {
  const n = g.size;
  const used = g.used.map((row) => row.slice());
  const buf = g.buf.slice();
  const total = g.daemons.length;
  let best = { picks: [], cracked: g.done.filter(Boolean).length };
  let work = 0;
  const countDone = () => g.daemons.reduce((a, d) => a + (contains(buf, d) ? 1 : 0), 0);
  // can a not-yet-done subroutine still fit in the free slots? (its missing part is at most what remains)
  const possible = (slots) => g.daemons.reduce((a, d) => {
    if (contains(buf, d)) return a + 1;
    const need = d.length - tailProgress(buf, d);
    return a + (need <= slots ? 1 : 0);
  }, 0);
  const walk = (axis, line, path) => {
    if (work++ > limit) return true;
    const done = countDone();
    if (done > best.cracked) best = { picks: path.slice(), cracked: done };
    if (done === total) return true; // nothing better exists
    const slots = g.bufferSize - buf.length;
    if (slots <= 0) return false;
    if (possible(slots) <= best.cracked) return false;
    for (let k = 0; k < n; k++) {
      const r = axis === 'row' ? line : k, c = axis === 'row' ? k : line;
      if (used[r][c]) continue;
      used[r][c] = true; buf.push(g.grid[r][c]); path.push({ r, c });
      const stop = axis === 'row' ? walk('col', c, path) : walk('row', r, path);
      path.pop(); buf.pop(); used[r][c] = false;
      if (stop) return true;
    }
    return false;
  };
  walk(g.axis, g.line, []);
  return best;
}

/** true when ALL the subroutines of a fresh run of this board can be cracked together */
export function boardSolvable(board) {
  const g = newGame(board);
  return solve(g).cracked === board.daemons.length;
}

/** the next cell of the best route (for «Pista»), or null */
export function hint(g) {
  const s = solve(g);
  return s.picks[0] || null;
}

/** the stars of a finished run: 0–3 (a clean sweep, with time to spare, earns the third) */
export function stars(g, secondsLeft, totalSeconds) {
  if (g.outcome === 'lose') return 0;
  if (g.outcome === 'partial') return 1;
  return secondsLeft >= totalSeconds * 0.4 ? 3 : 2;
}
