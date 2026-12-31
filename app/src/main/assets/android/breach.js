// «Intrusión» (1.18): a code-matrix hacking minigame in the Juegos tab. You pick codes in a matrix, alternating
// row and column, to fill a small buffer with the sequences of the subroutines; the clock starts at your first pick.
// Our own symbols, names, art (CSS in games.html) and sounds (a small synth below): nothing from other games.
// The rules are breach-core.js (tested with node); the words are breach-text.js; games.js lends the page helpers.
// Finger: big cells, the live row/column lit up. Mouse + keyboard: arrows move along the lit line, Enter/Space picks.

import { makeBoard, newGame, choose, options, isLegal, timeUp, hint, contains, tailProgress, stars } from './breach-core.js';
import { BREACH_TEXT, BREACH_NAMES } from './breach-text.js';

// ---------- sounds: tiny blips made with the Web Audio API (no files) ----------
function makeSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  let ctx = null, master = null;
  const ready = () => {
    try {
      ctx = ctx || new Ctx();
      if (ctx.state === 'suspended') ctx.resume();
      if (!master) { master = ctx.createGain(); master.gain.value = 0.07; master.connect(ctx.destination); }
      return true;
    } catch { return false; }
  };
  const blip = (f, t0, len, type = 'square', f2 = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + len);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + len + 0.03);
  };
  return {
    play(kind) {
      if (!ready()) return;
      const t = ctx.currentTime;
      if (kind === 'pick') blip(660, t, 0.07, 'square');
      else if (kind === 'bad') blip(160, t, 0.16, 'sawtooth', 90);
      else if (kind === 'crack') { blip(660, t, 0.09); blip(880, t + 0.09, 0.09); blip(1320, t + 0.18, 0.16); }
      else if (kind === 'win') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, t + i * 0.1, 0.18));
      else if (kind === 'lose') { blip(300, t, 0.2, 'sawtooth', 120); blip(200, t + 0.2, 0.3, 'sawtooth', 70); }
      else if (kind === 'tick') blip(1000, t, 0.03, 'square');
    },
    close() { try { ctx?.close(); } catch {} ctx = null; master = null; },
  };
}

// ---------- the game ----------
/** h = what games.js lends: { el, iconSpan, buzz, say, fill, pick, level, lang, played, stillMotion, setStop }. */
export function breachGame(box, h) {
  const T = BREACH_TEXT[h.lang] || BREACH_TEXT.es;
  const level = ['easy', 'normal', 'hard'].includes(h.level) ? h.level : 'normal';
  const recKey = `capri.breach.perfect.${level}`;
  const record = () => { try { return Number(localStorage.getItem(recKey) || 0); } catch { return 0; } };
  const soundKey = 'capri.breach.sound';
  let soundOn = (() => { try { return localStorage.getItem(soundKey) !== 'off'; } catch { return true; } })();
  const snd = makeSound();
  const tpl = (s, v) => String(s).replace('{n}', v.n ?? '').replace('{m}', v.m ?? '');
  const lines = (k) => h.fill(h.pick(T.lines[k]));
  const say = (k, mood) => h.say(lines(k), mood);

  let g = null; // the run
  let board = null;
  let cursor = 0; // index in options(g) the keyboard sits on
  let hintCell = null;
  let hintsLeft = 2;
  let timer = 0, endAt = 0, lastTick = -1;
  let busy = false;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const stopClock = () => { clearInterval(timer); timer = 0; };

  // layout
  const root = h.el('div', 'breach');
  const head = h.el('div', 'breach__head');
  const clock = h.el('div', 'breach__clock');
  const clockBar = h.el('i');
  const clockBarBox = h.el('div', 'breach__bar');
  clockBarBox.append(clockBar);
  const clockNum = h.el('span', 'breach__sec');
  clock.append(h.el('b', '', T.time), clockBarBox, clockNum);
  const soundB = h.el('button', 'breach__sound');
  soundB.setAttribute('aria-label', T.sound);
  head.append(clock, soundB);
  const status = h.el('p', 'breach__status');
  status.setAttribute('aria-live', 'polite');
  const matrix = h.el('div', 'breach__matrix');
  matrix.setAttribute('role', 'grid');
  const bufRow = h.el('div', 'breach__buffer');
  const bufLabel = h.el('b', '', T.buffer);
  const bufSlots = h.el('div', 'breach__slots');
  bufRow.append(bufLabel, bufSlots);
  const subsBox = h.el('div', 'breach__subs');
  const bar = h.el('div', 'breach__bar2');
  const hintB = h.el('button', 'breach__btn');
  const newB = h.el('button', 'breach__btn');
  newB.append(h.iconSpan('sun', 16, ''), ' ', T.newBoard);
  bar.append(hintB, newB);
  const help = h.el('p', 'breach__help', T.help);
  const over = h.el('div', 'breach__over');
  over.hidden = true;
  root.append(head, status, matrix, bufRow, subsBox, bar, help, over);
  box.append(root);

  const paintSound = () => soundB.replaceChildren(h.iconSpan(soundOn ? 'volume' : 'volume-off', 18, ''));
  soundB.addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem(soundKey, soundOn ? 'on' : 'off'); } catch {}
    paintSound();
    if (soundOn) snd?.play('pick');
  });
  paintSound();
  const sfx = (k) => { if (soundOn) snd?.play(k); };
  const pulse = (node, cls) => {
    if (h.stillMotion()) return;
    node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
  };

  // ---------- drawing ----------
  let cells = [];
  const buildMatrix = () => {
    matrix.style.setProperty('--n', g.size);
    matrix.replaceChildren();
    cells = [];
    for (let r = 0; r < g.size; r++) {
      const rowCells = [];
      for (let c = 0; c < g.size; c++) {
        const b = h.el('button', 'breach__cell', g.grid[r][c]);
        b.type = 'button';
        b.setAttribute('role', 'gridcell');
        b.setAttribute('aria-label', `${g.grid[r][c]} · ${r + 1},${c + 1}`);
        b.addEventListener('click', () => pickCell(r, c));
        b.addEventListener('pointerenter', () => { const i = options(g).findIndex((o) => o.r === r && o.c === c); if (i >= 0 && !g.over) { cursor = i; paintCells(); } });
        matrix.append(b);
        rowCells.push(b);
      }
      cells.push(rowCells);
    }
  };
  const buildSubs = () => {
    subsBox.replaceChildren(h.el('b', 'breach__subs-h', T.subs));
    g.daemons.forEach((d, i) => {
      const row = h.el('div', 'breach__sub');
      const name = h.el('span', 'breach__sub-name', BREACH_NAMES[i % BREACH_NAMES.length]);
      const seq = h.el('span', 'breach__seq');
      d.forEach((code) => seq.append(h.el('i', '', code)));
      const fx = h.el('small', '', T.effects[i % T.effects.length]);
      const mark = h.el('span', 'breach__mark');
      const top = h.el('div', 'breach__sub-top');
      top.append(name, mark);
      row.append(top, seq, fx);
      subsBox.append(row);
    });
  };
  const paintSubs = () => {
    [...subsBox.querySelectorAll('.breach__sub')].forEach((row, i) => {
      const d = g.daemons[i];
      const done = g.done[i];
      const k = done ? d.length : tailProgress(g.buf, d);
      row.classList.toggle('is-done', done);
      row.classList.toggle('is-failed', g.over && !done);
      [...row.querySelectorAll('.breach__seq i')].forEach((t, j) => t.classList.toggle('is-hit', j < k));
      row.querySelector('.breach__mark').textContent = done ? '✓' : g.over ? '✕' : `${k}/${d.length}`;
    });
  };
  const paintBuffer = () => {
    bufSlots.replaceChildren();
    // which buffer slots belong to a cracked subroutine
    const part = new Array(g.bufferSize).fill(false);
    g.daemons.forEach((d, i) => {
      if (!g.done[i]) return;
      for (let s = 0; s + d.length <= g.buf.length; s++) {
        if (d.every((x, k) => g.buf[s + k] === x)) { for (let k = 0; k < d.length; k++) part[s + k] = true; break; }
      }
    });
    for (let i = 0; i < g.bufferSize; i++) {
      const s = h.el('i', i < g.buf.length ? `is-full${part[i] ? ' is-part' : ''}` : i === g.buf.length && !g.over ? 'is-next' : '', g.buf[i] || '');
      bufSlots.append(s);
    }
  };
  function paintCells() {
    const opts = g.over ? [] : options(g);
    if (cursor >= opts.length) cursor = Math.max(0, opts.length - 1);
    const cur = opts[cursor];
    for (let r = 0; r < g.size; r++) {
      for (let c = 0; c < g.size; c++) {
        const b = cells[r][c];
        const used = g.used[r][c];
        const live = opts.some((o) => o.r === r && o.c === c);
        const inLine = !g.over && (g.axis === 'row' ? r === g.line : c === g.line);
        b.classList.toggle('is-used', used);
        b.classList.toggle('is-live', live);
        b.classList.toggle('is-line', inLine && !used);
        b.classList.toggle('is-dim', !used && !inLine);
        b.classList.toggle('is-cur', !!cur && cur.r === r && cur.c === c);
        b.classList.toggle('is-hint', !!hintCell && hintCell.r === r && hintCell.c === c && live);
        b.dataset.n = used ? String(g.picks.findIndex((p) => p.r === r && p.c === c) + 1) : '';
        b.tabIndex = cur && cur.r === r && cur.c === c ? 0 : -1;
        b.setAttribute('aria-disabled', live ? 'false' : 'true');
      }
    }
    matrix.classList.toggle('is-row', !g.over && g.axis === 'row');
    matrix.classList.toggle('is-col', !g.over && g.axis === 'col');
  }
  const paintStatus = () => {
    if (g.over) return;
    status.textContent = !g.started ? T.first : g.axis === 'row' ? T.turnRow : T.turnCol;
  };
  const paintHint = () => {
    hintB.replaceChildren(h.iconSpan('bolt', 16, ''), ' ', hintsLeft > 0 ? `${T.hint} · ${hintsLeft}` : T.hintGone);
    hintB.disabled = busy || g.over || hintsLeft <= 0;
  };
  const paintClock = () => {
    const total = board.time;
    const left = g.started && !g.over ? Math.max(0, (endAt - Date.now()) / 1000) : (g.over && g.started ? Math.max(0, (endAt - Date.now()) / 1000) : total);
    clockBar.style.width = `${Math.max(0, Math.min(1, left / total)) * 100}%`;
    clockNum.textContent = `${Math.ceil(left)}s`;
    clockBarBox.classList.toggle('is-low', left / total < 0.25 && g.started);
  };
  const paintAll = () => { paintCells(); paintBuffer(); paintSubs(); paintStatus(); paintHint(); paintClock(); };

  // ---------- play ----------
  function startClock() {
    endAt = Date.now() + board.time * 1000;
    stopClock();
    timer = setInterval(() => {
      if (g.over) { stopClock(); return; }
      const left = (endAt - Date.now()) / 1000;
      paintClock();
      const sec = Math.ceil(left);
      if (left <= 5 && sec !== lastTick) { lastTick = sec; sfx('tick'); }
      if (left <= 0) { timeUp(g); stopClock(); finish(); }
    }, 100);
  }

  function pickCell(r, c) {
    if (g.over || busy) return;
    if (!isLegal(g, r, c)) {
      h.buzz();
      sfx('bad');
      pulse(matrix, 'is-shake');
      return;
    }
    h.buzz();
    const first = !g.started;
    hintCell = null;
    const res = choose(g, r, c);
    if (!res.ok) return;
    if (first) startClock();
    cursor = 0;
    sfx(res.cracked.length ? 'crack' : 'pick');
    paintAll();
    const b = cells[r][c];
    pulse(b, 'is-pop');
    if (res.cracked.length) {
      res.cracked.forEach((i) => pulse(subsBox.querySelectorAll('.breach__sub')[i], 'is-flash'));
      if (!g.over) say('good', 'grin');
    }
    if (g.over) { stopClock(); finish(); }
  }

  function finish() {
    paintAll();
    const left = Math.max(0, (endAt - Date.now()) / 1000);
    const n = g.done.filter(Boolean).length;
    const st = stars(g, left, board.time);
    const prev = record();
    if (g.outcome === 'win') { try { localStorage.setItem(recKey, String(prev + 1)); } catch {} }
    sfx(g.outcome === 'lose' ? 'lose' : 'win');
    h.played('breach', g.outcome === 'win' ? 'you' : g.outcome === 'partial' ? 'draw' : 'her');
    say(g.outcome === 'win' ? 'win' : g.outcome === 'partial' ? 'partial' : 'lose', g.outcome === 'win' ? 'laugh' : g.outcome === 'partial' ? 'smug' : 'sad');
    status.textContent = T.why[g.reason] || '';
    // let the last pick show for a moment, then the verdict
    later(() => {
      over.hidden = false;
      over.className = `breach__over is-${g.outcome}`;
      const starsEl = h.el('div', 'breach__stars');
      for (let i = 0; i < 3; i++) starsEl.append(h.el('i', i < st ? 'is-on' : '', '★'));
      const again = h.el('button', 'breach__btn breach__btn--main');
      again.append(h.iconSpan('sun', 16, ''), ' ', T.again);
      again.addEventListener('click', () => { h.buzz(); startRun(); });
      over.replaceChildren(
        h.el('h3', '', T[g.outcome]),
        starsEl,
        h.el('p', '', tpl(T.result, { n, m: g.daemons.length })),
        h.el('p', 'breach__why', T.why[g.reason] || ''),
        h.el('p', 'breach__rec', `${T.record}: ${record()}`),
        again,
      );
      again.focus?.({ preventScroll: true });
    }, h.stillMotion() ? 80 : 650);
  }

  function startRun() {
    stopClock();
    timers.forEach(clearTimeout); timers.clear();
    board = makeBoard(level);
    g = newGame(board);
    cursor = 0; hintCell = null; hintsLeft = 2; lastTick = -1; busy = false;
    over.hidden = true;
    buildMatrix();
    buildSubs();
    paintAll();
    say('go', 'grin');
  }

  hintB.addEventListener('click', () => {
    if (g.over || hintsLeft <= 0) return;
    h.buzz();
    const cell = hint(g);
    if (!cell) { h.say(h.fill(T.noHint), 'look'); return; }
    hintsLeft -= 1;
    hintCell = cell;
    const i = options(g).findIndex((o) => o.r === cell.r && o.c === cell.c);
    if (i >= 0) cursor = i;
    h.say(h.fill(T.hintMsg), 'smug');
    paintAll();
  });
  newB.addEventListener('click', () => { h.buzz(); startRun(); });

  // keyboard: arrows move along the lit line, Enter or Space picks; 1…9 are not needed
  const onKey = (e) => {
    if (!g || g.over || e.ctrlKey || e.metaKey || e.altKey) return;
    const opts = options(g);
    if (!opts.length) return;
    const k = e.key;
    const fwd = k === 'ArrowRight' || k === 'ArrowDown' || k === 'd' || k === 's';
    const back = k === 'ArrowLeft' || k === 'ArrowUp' || k === 'a' || k === 'w';
    if (fwd || back) {
      e.preventDefault();
      cursor = (cursor + (fwd ? 1 : -1) + opts.length) % opts.length;
      paintCells();
      cells[opts[cursor].r][opts[cursor].c].focus({ preventScroll: true });
    } else if (k === 'Enter' || k === ' ') {
      if (e.target && e.target.tagName === 'BUTTON' && e.target.classList.contains('breach__cell')) return; // the button's own click does it
      e.preventDefault();
      pickCell(opts[cursor].r, opts[cursor].c);
    }
  };
  document.addEventListener('keydown', onKey);

  h.setStop(() => {
    stopClock();
    timers.forEach(clearTimeout); timers.clear();
    document.removeEventListener('keydown', onKey);
    snd?.close();
  });

  startRun();
}
