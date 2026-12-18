// node --test tools/tests/   (Sudoku mini, Rompe-muros and Vuelo neón: the logic of games-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUDOKU_N, sudokuCandidates, sudokuCount, sudokuSolution, sudokuMake, sudokuConflicts, hitRect, towerHit, nextGap,
} from '../../app/src/main/assets/android/games-core.js';

// a seeded random, so the tests are the same every run
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function validFull(g) {
  const rows = [], cols = [], boxes = [];
  for (let k = 0; k < SUDOKU_N; k++) { rows.push(new Set()); cols.push(new Set()); boxes.push(new Set()); }
  for (let i = 0; i < SUDOKU_N * SUDOKU_N; i++) {
    const v = g[i];
    if (v < 1 || v > SUDOKU_N) return false;
    const r = Math.floor(i / SUDOKU_N), c = i % SUDOKU_N;
    const b = Math.floor(r / 2) * 2 + Math.floor(c / 3);
    if (rows[r].has(v) || cols[c].has(v) || boxes[b].has(v)) return false;
    rows[r].add(v); cols[c].add(v); boxes[b].add(v);
  }
  return true;
}

test('sudoku: a generated solution is a valid 6x6 grid with 2x3 boxes', () => {
  for (let seed = 1; seed <= 25; seed++) assert.ok(validFull(sudokuSolution(rng(seed))), `seed ${seed}`);
});

test('sudoku: a complete grid has exactly one solution (itself)', () => {
  const g = sudokuSolution(rng(7));
  assert.equal(sudokuCount(g), 1);
});

test('sudoku: every made puzzle has exactly one solution and matches its solution', () => {
  for (const [holes, seed] of [[12, 3], [17, 11], [21, 42], [21, 99]]) {
    const { puzzle, solution, holes: got } = sudokuMake(holes, rng(seed));
    assert.ok(validFull(solution), 'solution valid');
    assert.equal(sudokuCount(puzzle, 2), 1, `unique for seed ${seed}`);
    assert.ok(got >= holes - 2, `about ${holes} holes (got ${got})`);
    for (let i = 0; i < puzzle.length; i++) if (puzzle[i]) assert.equal(puzzle[i], solution[i], 'givens agree with the solution');
  }
});

test('sudoku: a repeated digit in a row is shown as a conflict', () => {
  const g = new Array(36).fill(0);
  g[0] = 1; g[1] = 1; // two 1s in the same row
  assert.deepEqual(sudokuConflicts(g).slice(0, 2), [true, true]);
  assert.equal(sudokuConflicts(g)[5], false);
});

test('sudoku: candidates respect row, column and box', () => {
  const g = new Array(36).fill(0);
  g[1] = 2; g[6] = 3; g[8] = 4; // row 0 has 2; column 0 has 3; box 0 (rows 0-1, cols 0-2) has 4
  assert.deepEqual(sudokuCandidates(g, 0), [1, 5, 6]);
});

test('breakout: a ball falling on the paddle bounces up and is pushed out', () => {
  const pad = { x: 100, y: 400, w: 60, h: 10 };
  const ball = { x: 120, y: 396, vx: 1, vy: 3 };
  const n = hitRect(ball, pad, 6);
  assert.ok(n, 'contact');
  assert.ok(ball.vy < 0, 'now going up');
  assert.ok(ball.y + 6 <= 400.000001, 'out of the paddle');
  assert.equal(ball.vx, 1);
});

test('breakout: a ball beside a brick does not hit it; one from the side bounces sideways', () => {
  const brick = { x: 50, y: 50, w: 30, h: 12 };
  assert.equal(hitRect({ x: 10, y: 10, vx: 1, vy: 1 }, brick, 6), null);
  const side = { x: 83, y: 56, vx: -2, vy: 0.5 };
  const n = hitRect(side, brick, 6);
  assert.ok(n);
  assert.ok(side.vx > 0, 'reflected to the right');
});

test('breakout: a ball moving away from a brick is not turned back', () => {
  const brick = { x: 50, y: 50, w: 30, h: 12 };
  const b = { x: 65, y: 46, vx: 0, vy: -2 }; // just above it, going up
  hitRect(b, brick, 6);
  assert.ok(b.vy < 0);
});

test('flap: a bird inside the gap is safe; outside the gap or in the tower it is not', () => {
  const tower = { x: 100, w: 46, gapY: 150, gapH: 120 };
  assert.equal(towerHit({ x: 120, y: 200 }, tower, 9), false);
  assert.equal(towerHit({ x: 120, y: 100 }, tower, 9), true);
  assert.equal(towerHit({ x: 120, y: 300 }, tower, 9), true);
  assert.equal(towerHit({ x: 60, y: 100 }, tower, 9), false, 'before the tower');
});

test('flap: the next gap is reachable from the previous one and stays inside the field', () => {
  let prev = 180;
  for (let k = 0; k < 500; k++) {
    const next = nextGap(prev, 130, 480, rng(k + 1), 55, 24);
    assert.ok(Math.abs(next - prev) <= 55, `reach at ${k}`);
    assert.ok(next >= 24 && next + 130 <= 480 - 24, `inside at ${k}: ${next}`);
    prev = next;
  }
});
