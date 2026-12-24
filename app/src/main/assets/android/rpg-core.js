// Pure logic of «Cobalto», the turn-based cyberpunk RPG in games.js (1.17, community suggestion: "un rpg
// cyberpunk en el que usemos a Capri para atacar a los enemigos"). No DOM, no globals: rpg.js draws and
// listens, this file decides. Tested with node in tools/tests/rpg-core.test.mjs.
//
// The world is our own: Cobalto, a rain-soaked megacity run from the Núcleo tower by ORÁCULO-0, an AI that
// sells everyone's memories. You guide Capri, a netrunner with a plasma blade, up five floors.
// Every enemy shows what it will do next (its "intent"), so a turn is a choice, not a dice roll.

export const FLOORS = 5;
export const MAX_ENERGY = 5;

// Enemies by floor. Each one loops its `plan`; a plan step is { t: 'atk' | 'heavy' | 'charge' | 'guard', v? }.
// charge = it does nothing now, but the NEXT heavy hit lands harder; guard = it takes half damage this turn.
export const ENEMIES = [
  { id: 'runner', hp: 30, plan: [{ t: 'atk', v: 6 }, { t: 'atk', v: 6 }, { t: 'heavy', v: 11 }] },
  { id: 'drone', hp: 38, armor: 2, plan: [{ t: 'atk', v: 7 }, { t: 'charge' }, { t: 'heavy', v: 15 }] },
  { id: 'hound', hp: 46, plan: [{ t: 'atk', v: 8 }, { t: 'atk', v: 8 }, { t: 'guard' }, { t: 'heavy', v: 14 }] },
  { id: 'agent', hp: 56, armor: 1, plan: [{ t: 'atk', v: 9 }, { t: 'charge' }, { t: 'heavy', v: 18 }, { t: 'guard' }] },
  { id: 'oracle', hp: 92, armor: 2, plan: [{ t: 'atk', v: 10 }, { t: 'guard' }, { t: 'atk', v: 10 }, { t: 'charge' }, { t: 'heavy', v: 22 }] },
];

// How hard each difficulty hits (enemy health and damage) and how much help the run starts with
export const LEVELS = {
  easy: { hp: 0.9, dmg: 1.1, patches: 3 },
  normal: { hp: 1.2, dmg: 1.6, patches: 2 },
  hard: { hp: 1.3, dmg: 1.75, patches: 1 },
};

// What each action costs (energy) and does
export const ACTIONS = {
  slash: { cost: 0, gain: 1 }, // plasma blade: the basic hit, and a charge of energy
  hack: { cost: 2 }, // ignores guard and armor, and glitches its NEXT attack (half damage)
  guard: { cost: 0, gain: 1 }, // take only 20% of the next hit
  surge: { cost: 4 }, // the big one
  patch: { cost: 0 }, // heal; limited per run
};

// What you can pick between floors. `id` is its text key in rpg-text.js.
export const PERKS = ['edge', 'plating', 'cells', 'leech', 'kit', 'cool'];

/** A new run: the player's numbers, the first enemy waiting. */
export function newRun(level = 'normal', rand = Math.random) {
  const lv = LEVELS[level] || LEVELS.normal;
  const run = {
    level: LEVELS[level] ? level : 'normal',
    floor: 0,
    hp: 60, maxHp: 60, en: 2,
    atk: 0, armor: 0, leech: 0, regen: 1, patches: lv.patches,
    perks: [],
    over: false, won: false,
    enemy: null,
    guarding: false,
    turn: 0,
    rand,
  };
  run.enemy = spawn(run.floor, run.level);
  return run;
}

/** The enemy of a floor, with the difficulty applied. */
export function spawn(floor, level = 'normal') {
  const def = ENEMIES[Math.max(0, Math.min(FLOORS - 1, floor))];
  const lv = LEVELS[level] || LEVELS.normal;
  const hp = Math.round(def.hp * lv.hp);
  return { id: def.id, hp, maxHp: hp, armor: def.armor || 0, step: 0, guarding: false, charged: false, glitched: false, plan: def.plan, dmgMul: lv.dmg };
}

/** What the enemy will do on its next turn (what the screen shows as its intent). */
export function intent(enemy) {
  const s = enemy.plan[enemy.step % enemy.plan.length];
  const base = s.v ? Math.round(s.v * enemy.dmgMul * (s.t === 'heavy' && enemy.charged ? 1.5 : 1) * (enemy.glitched ? 0.5 : 1)) : 0;
  return { t: s.t, v: base };
}

const roll = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

/** Whether an action can be taken now. */
export function canAct(run, action) {
  if (run.over || !run.enemy || run.enemy.hp <= 0) return false;
  const a = ACTIONS[action];
  if (!a) return false;
  if (action === 'patch') return run.patches > 0 && run.hp < run.maxHp;
  return run.en >= a.cost;
}

function hurtEnemy(run, raw, ignore) {
  const e = run.enemy;
  let n = raw;
  if (!ignore) {
    n = Math.max(1, n - e.armor);
    if (e.guarding) n = Math.ceil(n / 2);
  }
  e.hp = Math.max(0, e.hp - n);
  if (run.leech && n > 0) run.hp = Math.min(run.maxHp, run.hp + run.leech);
  return n;
}

/**
 * The player's action, then (if the enemy is still up) the enemy's turn.
 * Returns the events of the whole turn for the screen: { who: 'you' | 'foe', type, n }.
 *  you: slash/hack/surge (n damage), guard, patch (n healed), leech (n healed)
 *  foe: atk/heavy (n damage taken, `blocked` if guarded), charge, guard, glitch
 *  end: win (the floor is cleared), lose, victory (the last floor)
 */
export function turn(run, action) {
  const ev = [];
  if (!canAct(run, action)) return ev;
  const a = ACTIONS[action];
  const e = run.enemy;
  run.turn += 1;
  run.en = Math.max(0, run.en - a.cost);
  run.guarding = false;
  const hpBefore = run.hp;

  if (action === 'slash') {
    const n = hurtEnemy(run, roll(run.rand, 8, 12) + run.atk, false);
    run.en = Math.min(MAX_ENERGY, run.en + a.gain);
    ev.push({ who: 'you', type: 'slash', n });
  } else if (action === 'hack') {
    const n = hurtEnemy(run, roll(run.rand, 9, 12) + run.atk, true);
    e.glitched = true;
    ev.push({ who: 'you', type: 'hack', n });
  } else if (action === 'surge') {
    const n = hurtEnemy(run, roll(run.rand, 26, 32) + run.atk * 2, false);
    ev.push({ who: 'you', type: 'surge', n });
  } else if (action === 'guard') {
    run.guarding = true;
    run.en = Math.min(MAX_ENERGY, run.en + a.gain);
    ev.push({ who: 'you', type: 'guard', n: 0 });
  } else if (action === 'patch') {
    const n = Math.min(run.maxHp - run.hp, 26);
    run.hp += n;
    run.patches -= 1;
    ev.push({ who: 'you', type: 'patch', n });
  }
  if (run.leech && run.hp > hpBefore && action !== 'patch') ev.push({ who: 'you', type: 'leech', n: run.hp - hpBefore });

  if (e.hp <= 0) return ev.concat(clearFloor(run));

  // the enemy's turn
  const s = e.plan[e.step % e.plan.length];
  e.step += 1;
  e.guarding = false;
  if (s.t === 'guard') {
    e.guarding = true;
    ev.push({ who: 'foe', type: 'guard', n: 0 });
  } else if (s.t === 'charge') {
    e.charged = true;
    e.glitched = false;
    ev.push({ who: 'foe', type: 'charge', n: 0 });
  } else {
    let n = Math.round(s.v * e.dmgMul * (s.t === 'heavy' && e.charged ? 1.5 : 1));
    if (e.glitched) { n = Math.round(n / 2); ev.push({ who: 'foe', type: 'glitch', n: 0 }); }
    if (s.t === 'heavy') e.charged = false;
    e.glitched = false;
    n = Math.max(1, n - run.armor);
    const blocked = run.guarding;
    if (blocked) n = Math.max(1, Math.round(n * 0.2));
    run.hp = Math.max(0, run.hp - n);
    ev.push({ who: 'foe', type: s.t, n, blocked });
  }
  // the energy that comes back each turn (the Enfriador perk adds to it)
  run.en = Math.min(MAX_ENERGY, run.en + (run.regen - 1));
  if (run.hp <= 0) {
    run.over = true;
    ev.push({ who: 'end', type: 'lose', n: run.floor + 1 });
  }
  return ev;
}

function clearFloor(run) {
  if (run.floor >= FLOORS - 1) {
    run.over = true;
    run.won = true;
    return [{ who: 'end', type: 'victory', n: FLOORS }];
  }
  return [{ who: 'end', type: 'win', n: run.floor + 1 }];
}

/** Three different perks to choose from (rand picks). */
export function offerPerks(run, rand = run.rand) {
  const pool = PERKS.slice();
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}

/** Take a perk and move to the next floor: a breather (some health back), the next enemy. */
export function nextFloor(run, perk) {
  if (run.over) return run;
  if (perk === 'edge') run.atk += 3;
  else if (perk === 'plating') run.armor += 2;
  else if (perk === 'cells') { run.maxHp += 15; run.hp += 15; }
  else if (perk === 'leech') run.leech += 3;
  else if (perk === 'kit') run.patches += 2;
  else if (perk === 'cool') run.regen += 1;
  if (perk) run.perks.push(perk);
  run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * 0.25));
  run.en = Math.min(MAX_ENERGY, run.en + 2);
  run.floor += 1;
  run.guarding = false;
  run.enemy = spawn(run.floor, run.level);
  return run;
}
