// node --test tools/tests/   («Intrusión», the code-matrix hacking game: the logic of breach-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBoard, newGame, choose, options, isLegal, timeUp, solve, hint, boardSolvable, contains, tailProgress, stars, LEVELS } from '../../app/src/main/assets/android/breach-core.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

test('contains and tailProgress read the buffer without gaps', () => {
  assert.ok(contains(['A', 'B', 'C', 'D'], ['B', 'C']));
  assert.ok(!contains(['A', 'B', 'C', 'D'], ['B', 'D']));
  assert.equal(tailProgress(['X', 'A', 'B'], ['A', 'B', 'C']), 2);
  assert.equal(tailProgress(['A', 'A', 'B'], ['A', 'B', 'C']), 2); // restarts after a wrong code
  assert.equal(tailProgress(['A'], ['B', 'C']), 0);
});

test('every generated board of every level can be cracked in full (500 boards)', () => {
  for (const lv of Object.keys(LEVELS)) {
    for (let seed = 1; seed <= 170; seed++) {
      const b = makeBoard(lv, rng(seed * 7919 + lv.length));
      assert.equal(b.grid.length, LEVELS[lv].size);
      assert.equal(b.daemons.length, LEVELS[lv].lens.length);
      assert.ok(b.route.length <= b.bufferSize, 'the hidden route fits the buffer');
      // the hidden route itself follows the rules and cracks everything
      const g = newGame(b);
      for (const [r, c] of b.route) assert.ok(choose(g, r, c).ok, `${lv} #${seed}: route cell ${r},${c} legal`);
      assert.deepEqual(g.done, b.daemons.map(() => true));
      assert.equal(g.outcome, 'win');
      // and the solver agrees, from scratch
      assert.ok(boardSolvable(b), `${lv} #${seed} solvable`);
    }
  }
});

test('the first pick is in the top row, then column, row, column…', () => {
  const g = newGame(makeBoard('normal', rng(5)));
  assert.ok(options(g).every((o) => o.r === 0));
  assert.ok(!isLegal(g, 1, 0));
  assert.ok(choose(g, 0, 2).ok);
  assert.ok(options(g).every((o) => o.c === 2 && o.r !== 0));
  assert.ok(choose(g, 3, 2).ok);
  assert.ok(options(g).every((o) => o.r === 3 && o.c !== 2));
});

test('a cell cannot be used twice and an illegal pick changes nothing', () => {
  const g = newGame(makeBoard('easy', rng(9)));
  choose(g, 0, 1);
  const before = JSON.stringify([g.buf, g.axis, g.line]);
  assert.equal(choose(g, 0, 3).ok, false); // wrong line
  assert.equal(choose(g, 0, 1).ok, false); // used
  assert.equal(JSON.stringify([g.buf, g.axis, g.line]), before);
});

test('the buffer ends the run when it is full, with partial or no access', () => {
  const b = makeBoard('hard', rng(11));
  const g = newGame(b);
  let guard = 0;
  while (!g.over && guard++ < 50) { const o = options(g)[0]; choose(g, o.r, o.c); }
  assert.ok(g.over);
  assert.ok(['full', 'stuck', 'all'].includes(g.reason));
  assert.ok(['win', 'partial', 'lose'].includes(g.outcome));
  assert.ok(g.buf.length <= b.bufferSize);
});

test('time up ends it and keeps what was cracked; no pick after the end', () => {
  const b = makeBoard('easy', rng(3));
  const g = newGame(b);
  timeUp(g);
  assert.equal(g.over, true);
  assert.equal(g.reason, 'time');
  assert.equal(g.outcome, 'lose');
  const o = options(g)[0];
  assert.equal(choose(g, o.r, o.c).ok, false);
});

test('solve from the middle of a run finds the best way, and the hint is a legal cell', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const b = makeBoard('normal', rng(seed * 31));
    const g = newGame(b);
    // two good picks, then ask
    choose(g, b.route[0][0], b.route[0][1]);
    choose(g, b.route[1][0], b.route[1][1]);
    const s = solve(g);
    assert.equal(s.cracked, b.daemons.length, `seed ${seed}`);
    const h = hint(g);
    assert.ok(h && isLegal(g, h.r, h.c));
  }
});

test('after a wrong pick the solver still finds the most that is left', () => {
  const b = makeBoard('normal', rng(77));
  const g = newGame(b);
  // a pick that is not the route's first one
  const other = options(g).find((o) => !(o.r === b.route[0][0] && o.c === b.route[0][1]));
  choose(g, other.r, other.c);
  const s = solve(g);
  assert.ok(s.cracked >= 0 && s.cracked <= b.daemons.length);
  // replaying the solver's answer reaches the number it promised
  for (const p of s.picks) assert.ok(choose(g, p.r, p.c).ok);
  assert.equal(g.done.filter(Boolean).length, s.cracked);
});

test('stars: none, one, two or three', () => {
  const b = makeBoard('easy', rng(1));
  const g = newGame(b);
  g.outcome = 'lose'; assert.equal(stars(g, 0, 75), 0);
  g.outcome = 'partial'; assert.equal(stars(g, 5, 75), 1);
  g.outcome = 'win'; assert.equal(stars(g, 5, 75), 2);
  assert.equal(stars(g, 60, 75), 3);
});
