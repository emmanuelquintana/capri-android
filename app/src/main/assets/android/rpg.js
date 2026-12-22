// «Cobalto» (1.17): a turn-based cyberpunk RPG in the Juegos tab. You guide Capri up five floors of a neon
// megacity; every enemy shows its next move, so each turn is a choice. Our own world, enemies, art (the SVG
// below, drawn here) and music (a small synth, below): nothing from other games or series.
// The rules are rpg-core.js (tested with node); the words are rpg-text.js; games.js lends the page helpers.

import { newRun, turn, canAct, intent, offerPerks, nextFloor, FLOORS, MAX_ENERGY } from './rpg-core.js';
import { RPG_TEXT } from './rpg-text.js';

const SVGNS = 'http://www.w3.org/2000/svg';

// ---------- the enemies, drawn (viewBox 120x120, neon strokes; --c is each one's color) ----------
const ART = {
  runner: '<path d="M60 14c-14 0-22 10-22 24v8c0 6 4 10 10 12l-14 20h52L72 58c6-2 10-6 10-12v-8c0-14-8-24-22-24z"/><path d="M46 40h28" stroke-width="5"/><circle cx="52" cy="40" r="2.5" class="fill"/><circle cx="68" cy="40" r="2.5" class="fill"/><path d="M34 78l-8 24M86 78l8 24M48 78l-4 26M72 78l4 26"/><path d="M82 52l16-8v26l-16-6z"/>',
  drone: '<path d="M60 26l26 15v30L60 86 34 71V41z"/><circle cx="60" cy="56" r="11"/><circle cx="60" cy="56" r="4" class="fill"/><path d="M34 41L14 30M86 41l20-11M34 71L16 84M86 71l18 13"/><ellipse cx="12" cy="29" rx="9" ry="3"/><ellipse cx="108" cy="29" rx="9" ry="3"/><path d="M52 92l8 14 8-14"/>',
  hound: '<path d="M22 56h58l10-14 14 4v14l-12 4v6H80l-6 12v14M40 56l-8 16v22M58 72v22M30 56L16 48"/><circle cx="96" cy="49" r="2.5" class="fill"/><path d="M92 58l8 2"/><path d="M34 44l8 12M48 44l8 12M62 44l8 12"/>',
  agent: '<path d="M60 12c-9 0-15 7-15 16s6 16 15 16 15-7 15-16-6-16-15-16z"/><path d="M48 26h24" stroke-width="5"/><path d="M60 44L40 52 24 104h72L80 52z"/><path d="M60 44v36M60 80l-8 24M60 80l8 24"/><path d="M40 52L12 70l14 6M80 52l28 18-14 6"/>',
  oracle: '<circle cx="60" cy="60" r="44"/><circle cx="60" cy="60" r="30"/><circle cx="60" cy="60" r="16"/><circle cx="60" cy="60" r="6" class="fill"/><path d="M60 8v12M60 100v12M8 60h12M100 60h12M24 24l9 9M87 87l9 9M96 24l-9 9M33 87l-9 9"/>',
};
const COLORS = { runner: '#ffe600', drone: '#00f0ff', hound: '#ff2052', agent: '#b36bff', oracle: '#36ff7a' };

function sprite(id) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 120 120');
  s.setAttribute('class', 'rpg__sprite');
  s.setAttribute('aria-hidden', 'true');
  s.style.setProperty('--c', COLORS[id] || '#00f0ff');
  s.innerHTML = ART[id] || '';
  return s;
}

// ---------- the music: a small bass + arpeggio loop, made with the Web Audio API (no files) ----------
function makeMusic() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  let ctx = null, master = null, timer = 0, step = 0, next = 0, boss = false, on = false;
  const BASS = [110, 110, 130.81, 110, 98, 98, 123.47, 98]; // A, A, C, A, G, G, B, G
  const ARP = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88];
  const note = (f, t, len, type, vol, lp) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.value = lp;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(fl); fl.connect(g); g.connect(master);
    o.start(t); o.stop(t + len + 0.03);
  };
  const tick = () => {
    if (!ctx || !on) return;
    const beat = 60 / (boss ? 126 : 98) / 2;
    while (next < ctx.currentTime + 0.25) {
      const i = step % 8;
      note(BASS[i] * (boss && (step >> 3) % 2 ? 1.122 : 1), next, beat * 0.9, 'sawtooth', 0.5, 420);
      if (step % 2 === 1 || boss) note(ARP[(i + (step >> 3)) % 8], next, beat * 0.55, 'square', 0.12, 2400);
      if (i % 2 === 0) { // a soft tick, like a hi-hat
        const b = ctx.createBuffer(1, 400, ctx.sampleRate), d = b.getChannelData(0);
        for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length);
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = b; g.gain.value = 0.18; s.connect(g); g.connect(master); s.start(next);
      }
      next += beat; step += 1;
    }
  };
  return {
    start() {
      if (on) return;
      try {
        ctx = ctx || new Ctx();
        if (ctx.state === 'suspended') ctx.resume();
        master = master || ctx.createGain();
        master.gain.value = 0.06;
        master.connect(ctx.destination);
        on = true; next = ctx.currentTime + 0.05;
        timer = setInterval(tick, 80);
      } catch { on = false; }
    },
    stop() {
      on = false; clearInterval(timer);
      try { master?.disconnect(); } catch {}
    },
    boss(v) { boss = v; },
    sfx(kind) {
      if (!on || !ctx) return;
      const t = ctx.currentTime;
      const f = { slash: 520, hack: 880, surge: 140, hurt: 90, heal: 660, win: 784 }[kind] || 400;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = kind === 'hurt' || kind === 'surge' ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(kind === 'heal' || kind === 'win' ? f * 1.6 : f * 0.5, t + 0.16);
      g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.22);
    },
    close() { this.stop(); try { ctx?.close(); } catch {} ctx = null; },
  };
}

// ---------- the game ----------
/** h = what games.js lends: { el, pill, iconSpan, buzz, say, fill, pick, level, lang, played, stillMotion, setStop, FACES }. */
export function rpgGame(box, h) {
  const T = RPG_TEXT[h.lang] || RPG_TEXT.es;
  const run = newRun(h.level);
  const lines = (k) => h.fill(h.pick(T.lines[k]));
  const tpl = (s, v) => String(s).replace('{e}', v.e || '').replace('{n}', v.n ?? '');
  const bestKey = 'capri.rpg.best';
  const best = () => { try { return Number(localStorage.getItem(bestKey) || 0); } catch { return 0; } };
  const music = makeMusic();
  let musicOn = (() => { try { return localStorage.getItem('capri.rpg.music') !== 'off'; } catch { return true; } })();
  let busy = false;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  h.setStop(() => { timers.forEach(clearTimeout); timers.clear(); music?.close(); });

  // layout
  const root = h.el('div', 'rpg');
  const head = h.el('div', 'rpg__head');
  const floorS = h.el('span', 'rpg__floor');
  const musicB = h.el('button', 'rpg__music');
  musicB.setAttribute('aria-label', 'music');
  head.append(floorS, musicB);
  const foe = h.el('div', 'rpg__foe');
  const spriteBox = h.el('div', 'rpg__spritebox');
  const foeName = h.el('div', 'rpg__name');
  const foeBar = h.el('div', 'rpg__bar rpg__bar--foe');
  const foeFill = h.el('i');
  foeBar.append(foeFill);
  const foeHp = h.el('span', 'rpg__num');
  const intentS = h.el('div', 'rpg__intent');
  foe.append(spriteBox, foeName, foeBar, foeHp, intentS);
  const logBox = h.el('div', 'rpg__log');
  logBox.setAttribute('aria-live', 'polite');
  const you = h.el('div', 'rpg__you');
  const face = h.el('img', 'rpg__face');
  face.src = `${h.FACES}capri-face.png`;
  face.alt = '';
  const stats = h.el('div', 'rpg__stats');
  const hpRow = h.el('div', 'rpg__row');
  const hpBar = h.el('div', 'rpg__bar rpg__bar--you');
  const hpFill = h.el('i');
  hpBar.append(hpFill);
  const hpNum = h.el('span', 'rpg__num');
  hpRow.append(h.el('b', '', T.hp), hpBar, hpNum);
  const enRow = h.el('div', 'rpg__row');
  const pips = h.el('div', 'rpg__pips');
  const pipEls = [];
  for (let i = 0; i < MAX_ENERGY; i++) { const p = h.el('i'); pipEls.push(p); pips.append(p); }
  const patchS = h.el('span', 'rpg__num');
  enRow.append(h.el('b', '', T.en), pips, patchS);
  stats.append(hpRow, enRow);
  you.append(face, stats);
  const acts = h.el('div', 'rpg__acts');
  const ACT = [['slash', 'bolt'], ['hack', 'brackets'], ['guard', 'ring'], ['surge', 'sun'], ['patch', 'gift']];
  const COST = { slash: '', hack: '⚡2', guard: '', surge: '⚡4', patch: '' };
  const actB = {};
  ACT.forEach(([id, icon], i) => {
    const b = h.el('button', `rpg__act rpg__act--${id}`);
    b.append(h.iconSpan(icon, 20, 'rpg__act-i'), h.el('span', 'rpg__act-n', T.acts[i]), h.el('small', '', COST[id]));
    b.addEventListener('click', () => act(id));
    actB[id] = b;
    acts.append(b);
  });
  const help = h.el('p', 'rpg__help', T.help);
  const over = h.el('div', 'rpg__over');
  over.hidden = true;
  root.append(head, foe, logBox, you, acts, help, over);
  box.append(root);

  const say = (key, mood) => h.say(lines(key), mood);
  const logLine = (text, cls) => {
    const p = h.el('p', cls || '', text);
    logBox.append(p);
    while (logBox.children.length > 4) logBox.firstChild.remove();
  };
  const pulse = (node, cls) => {
    if (h.stillMotion()) return;
    node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
  };

  const setFoe = (hp) => {
    foeFill.style.width = `${Math.max(0, hp) / run.enemy.maxHp * 100}%`;
    foeHp.textContent = `${Math.max(0, hp)}/${run.enemy.maxHp}`;
  };
  const setYou = (hp) => {
    hpFill.style.width = `${Math.max(0, hp) / run.maxHp * 100}%`;
    hpNum.textContent = `${Math.max(0, hp)}/${run.maxHp}`;
    hpBar.classList.toggle('is-low', hp / run.maxHp < 0.3);
  };
  const setEn = (en) => pipEls.forEach((p, i) => p.classList.toggle('is-on', i < en));
  const showIntent = () => {
    const it = intent(run.enemy);
    intentS.className = `rpg__intent is-${it.t}`;
    intentS.textContent = it.v ? `${T.intents[it.t]} ${it.v}` : T.intents[it.t];
  };
  const renderFloor = () => {
    const e = run.enemy;
    spriteBox.replaceChildren(sprite(e.id));
    foeName.textContent = T.enemies[run.floor];
    floorS.textContent = `${T.floor} ${run.floor + 1}/${FLOORS} · ${T.places[run.floor]}`;
    setFoe(e.hp); setYou(run.hp); setEn(run.en);
    patchS.textContent = `${T.patches} ${run.patches}`;
    showIntent();
    music?.boss(run.floor === FLOORS - 1);
  };
  const refreshButtons = () => {
    for (const [id] of ACT) actB[id].disabled = busy || run.over || !canAct(run, id);
  };
  const paintMusic = () => {
    musicB.replaceChildren(h.iconSpan(musicOn ? 'volume' : 'volume-off', 18, ''));
  };
  musicB.addEventListener('click', () => {
    musicOn = !musicOn;
    try { localStorage.setItem('capri.rpg.music', musicOn ? 'on' : 'off'); } catch {}
    if (musicOn) music?.start(); else music?.stop();
    paintMusic();
  });
  paintMusic();

  function act(id) {
    if (busy || !canAct(run, id)) return;
    h.buzz();
    if (musicOn) music?.start(); // the first tap starts it (a page may not make sound before that)
    busy = true;
    const evs = turn(run, id);
    const final = { foe: run.enemy.hp, hp: run.hp, en: run.en, patches: run.patches };
    const foeActs = evs.some((e) => e.who === 'foe' && e.type !== 'glitch');
    refreshButtons();
    evs.forEach((e, i) => later(() => {
      const nm = { e: T.enemies[run.floor] };
      if (e.who === 'you') {
        logLine(tpl(T.log[e.type], { ...nm, n: e.n }), 'is-you');
        if (['slash', 'hack', 'surge'].includes(e.type)) { pulse(spriteBox, 'is-hit'); music?.sfx(e.type); setFoe(final.foe); }
        if (e.type === 'patch' || e.type === 'leech') { music?.sfx('heal'); setYou(Math.min(run.maxHp, run.hp)); }
        if (e.type === 'guard') pulse(you, 'is-guard');
        setEn(final.en);
        patchS.textContent = `${T.patches} ${final.patches}`;
        if (!foeActs && e.type !== 'patch') setYou(final.hp);
      } else if (e.who === 'foe') {
        if (e.type === 'glitch') { logLine(T.log.glitch, 'is-foe'); return; }
        if (e.type === 'atk' || e.type === 'heavy') {
          logLine(tpl(T.log[e.type], { ...nm, n: e.n }) + (e.blocked ? T.log.blocked : ''), 'is-foe');
          pulse(you, 'is-hurt'); music?.sfx('hurt'); setYou(final.hp);
          if (!e.blocked && Math.random() < 0.5) say('hurt', 'cringe');
        } else logLine(tpl(e.type === 'charge' ? T.log.charge : T.log.guardF, nm), 'is-foe');
        showIntent();
      } else if (e.who === 'end') {
        finishTurn(e);
      }
    }, i * (h.stillMotion() ? 60 : 480)));
    const tail = evs.some((e) => e.who === 'end') ? 0 : 1;
    later(() => {
      if (!tail) return;
      busy = false; showIntent(); refreshButtons();
    }, evs.length * (h.stillMotion() ? 60 : 480));
  }

  function finishTurn(e) {
    if (e.type === 'win') {
      logLine(tpl(T.log.win, { e: T.enemies[run.floor] }), 'is-you');
      music?.sfx('win'); setFoe(0);
      say(run.floor === FLOORS - 2 ? 'boss' : 'win', 'smug');
      later(pickPerk, h.stillMotion() ? 60 : 900);
    } else if (e.type === 'victory') {
      logLine(tpl(T.log.win, { e: T.enemies[run.floor] }), 'is-you');
      music?.sfx('win'); setFoe(0);
      say('victory', 'laugh');
      end(true);
    } else {
      say('lose', 'sad');
      end(false);
    }
  }

  function pickPerk() {
    const offer = offerPerks(run);
    over.hidden = false;
    over.className = 'rpg__over is-perk';
    over.replaceChildren(h.el('h3', '', T.pickPerk));
    const grid = h.el('div', 'rpg__perks');
    for (const id of offer) {
      const b = h.el('button', 'rpg__perk');
      b.append(h.el('b', '', T.perks[id][0]), h.el('span', '', T.perks[id][1]));
      b.addEventListener('click', () => {
        h.buzz();
        nextFloor(run, id);
        over.hidden = true;
        busy = false;
        logBox.replaceChildren();
        renderFloor();
        refreshButtons();
        pulse(foe, 'is-enter');
        if (run.floor === FLOORS - 1) say('boss', 'angry');
      });
      grid.append(b);
    }
    over.append(grid);
  }

  function end(won) {
    const floorsDone = won ? FLOORS : run.floor;
    const prev = best();
    if (floorsDone > prev) { try { localStorage.setItem(bestKey, String(floorsDone)); } catch {} }
    h.played('rpg', won ? 'you' : 'her');
    over.hidden = false;
    over.className = `rpg__over ${won ? 'is-win' : 'is-lose'}`;
    over.replaceChildren(
      h.el('h3', '', won ? T.victory : T.defeat.replace('{n}', run.floor + 1)),
      h.el('p', '', `${T.cleared}: ${floorsDone}/${FLOORS} · ${T.best}: ${Math.max(prev, floorsDone)}/${FLOORS}`),
    );
    busy = false;
    refreshButtons();
  }

  logLine(T.intro, 'is-intro');
  renderFloor();
  refreshButtons();
  say('go', 'grin');
}

