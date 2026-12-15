// Pure game logic for the games in games.js (no DOM, no globals): Sudoku mini (6x6), Rompe-muros
// (breakout collisions) and Vuelo neón (flap-style towers). games.js draws and listens; this file
// decides. Tested with node in tools/tests/games-core.test.mjs.

export const SUDOKU_N = 6; // 6x6, boxes are 2 rows by 3 columns
const SUDOKU_CELLS = SUDOKU_N * SUDOKU_N;

// the cells that share a row, a column or a box with cell i (without i)
const SUDOKU_PEERS = Array.from({ length: SUDOKU_CELLS }, (_, i) => {
  const r = Math.floor(i / SUDOKU_N), c = i % SUDOKU_N;
  const br = Math.floor(r / 2) * 2, bc = Math.floor(c / 3) * 3;
  const out = new Set();
  for (let k = 0; k < SUDOKU_N; k++) { out.add(r * SUDOKU_N + k); out.add(k * SUDOKU_N + c); }
  for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 3; dc++) out.add((br + dr) * SUDOKU_N + bc + dc);
  out.delete(i);
  return [...out];
});

/** The digits 1..6 that cell i may still take in grid (0 = empty). */
export function sudokuCandidates(grid, i) {
  const used = new Set(SUDOKU_PEERS[i].map((j) => grid[j]).filter(Boolean));
  const out = [];
  for (let v = 1; v <= SUDOKU_N; v++) if (!used.has(v)) out.push(v);
  return out;
}

/** How many solutions the grid has, counted up to `limit` (so 1 means "unique"). */
export function sudokuCount(grid, limit = 2) {
  const g = grid.slice();
  let count = 0;
  const search = () => {
    let best = -1, bestOpts = null;
    for (let i = 0; i < SUDOKU_CELLS; i++) {
      if (g[i]) continue;
      const opts = sudokuCandidates(g, i);
      if (!opts.length) return; // a dead end
      if (!bestOpts || opts.length < bestOpts.length) { best = i; bestOpts = opts; if (opts.length === 1) break; }
    }
    if (best < 0) { count++; return; } // no empty cell left: one solution
    for (const v of bestOpts) {
      g[best] = v;
      search();
      g[best] = 0;
      if (count >= limit) return;
    }
  };
  search();
  return count;
}

function shuffled(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A full, valid 6x6 grid (random, from rand() in [0,1)). */
export function sudokuSolution(rand = Math.random) {
  const g = new Array(SUDOKU_CELLS).fill(0);
  const fill = (i) => {
    if (i === SUDOKU_CELLS) return true;
    for (const v of shuffled(sudokuCandidates(g, i), rand)) {
      g[i] = v;
      if (fill(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  fill(0);
  return g;
}

/**
 * A puzzle with (about) `holes` empty cells and exactly one solution. Cells are emptied in random
 * order and kept empty only while the puzzle still has a single solution, so it can always be solved.
 * Returns { puzzle, solution, holes } (holes = how many were actually emptied).
 */
export function sudokuMake(holes, rand = Math.random) {
  const solution = sudokuSolution(rand);
  const puzzle = solution.slice();
  let emptied = 0;
  for (const i of shuffled([...Array(SUDOKU_CELLS).keys()], rand)) {
    if (emptied >= holes) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (sudokuCount(puzzle, 2) === 1) emptied++;
    else puzzle[i] = keep;
  }
  return { puzzle, solution, holes: emptied };
}

/** For each cell: true when its digit repeats one of its peers (row, column or box). */
export function sudokuConflicts(grid) {
  return grid.map((v, i) => !!v && SUDOKU_PEERS[i].some((j) => grid[j] === v));
}

/**
 * Circle (ball, radius r) against a rectangle {x, y, w, h}. When they touch, the ball is pushed out
 * of the rectangle and its velocity is reflected off the touching side (if it was moving into it).
 * Returns the contact normal {nx, ny} or null when there is no contact. Mutates ball {x, y, vx, vy}.
 */
export function hitRect(ball, rect, r) {
  const cx = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
  const dx = ball.x - cx, dy = ball.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 > r * r) return null;
  let nx = 0, ny = -1;
  if (d2 > 0) {
    const d = Math.sqrt(d2);
    nx = dx / d; ny = dy / d;
    ball.x = cx + nx * r; ball.y = cy + ny * r;
  } else {
    // the centre is inside: send it out through the top
    ball.y = rect.y - r;
  }
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) { ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny; }
  return { nx, ny };
}

/**
 * Flap-style tower: a gap from gapY down to gapY + gapH, open all the way through the field. The
 * bird is a circle (x, y, r); it hits the tower when it overlaps the column and is outside the gap.
 */
export function towerHit(bird, tower, r) {
  const inColumn = bird.x + r > tower.x && bird.x - r < tower.x + tower.w;
  return inColumn && (bird.y - r < tower.gapY || bird.y + r > tower.gapY + tower.gapH);
}

/**
 * Where the next gap starts: anywhere in the field (margin from the edges) but never more than
 * `reach` pixels away from the previous gap, so every tower can be flown through.
 */
export function nextGap(prevGapY, gapH, fieldH, rand = Math.random, reach = 55, margin = 24) {
  const lo = Math.max(margin, prevGapY - reach);
  const hi = Math.min(fieldH - margin - gapH, prevGapY + reach);
  return Math.round(lo + rand() * Math.max(0, hi - lo));
}
