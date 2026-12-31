// node --test tools/tests/   (Cobalto, the cyberpunk RPG: the logic of rpg-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRun, turn, canAct, intent, offerPerks, nextFloor, spawn, FLOORS, MAX_ENERGY, PERKS } from '../../app/src/main/assets/android/rpg-core.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

test('a new run starts on floor 0 with the first enemy', () => {
  const r = newRun('normal', rng(1));
  assert.equal(r.floor, 0);
  assert.equal(r.hp, 60);
  assert.equal(r.enemy.id, 'runner');
  assert.equal(r.patches, 2);
  assert.equal(newRun('hard', rng(1)).enemy.hp, 39);
  assert.equal(newRun('nonsense', rng(1)).level, 'normal');
});

test('slash hurts, gives energy and the enemy answers', () => {
  const r = newRun('normal', rng(2));
  const ev = turn(r, 'slash');
  assert.equal(ev[0].type, 'slash');
  assert.ok(ev[0].n >= 8 && ev[0].n <= 12);
  assert.equal(r.en, 3);
  assert.ok(ev.some((e) => e.who === 'foe'));
  assert.ok(r.hp < 60);
});

test('costs: hack needs 2 energy, surge 4; patch needs missing health', () => {
  const r = newRun('normal', rng(3));
  assert.equal(canAct(r, 'surge'), false);
  assert.equal(canAct(r, 'hack'), true);
  assert.equal(canAct(r, 'patch'), false);
  assert.deepEqual(turn(r, 'surge'), []);
  r.hp = 30;
  assert.equal(canAct(r, 'patch'), true);
  turn(r, 'patch');
  assert.equal(r.patches, 1);
  assert.ok(r.hp > 30);
});

test('guard takes only 20% of a hit', () => {
  const r = newRun('normal', rng(4));
  const hit = intent(r.enemy).v;
  const ev = turn(r, 'guard');
  const foe = ev.find((e) => e.who === 'foe');
  assert.equal(foe.blocked, true);
  assert.ok(foe.n < hit);
  assert.equal(60 - r.hp, foe.n);
});

test('hack ignores armor and guard, and glitches the next attack to half', () => {
  const r = newRun('normal', rng(5));
  r.enemy = spawn(1);
  r.enemy.guarding = true;
  r.en = 2;
  const before = intent(r.enemy);
  const ev = turn(r, 'hack');
  assert.ok(ev[0].n >= 9);
  assert.equal(r.en <= MAX_ENERGY, true);
  // drone plan: atk 7 first, glitched -> 4 (rounded)
  const foe = ev.find((e) => e.who === 'foe' && e.type === 'atk');
  assert.ok(foe.n <= Math.round(before.v / 2) + 0);
});

test('charge makes the next heavy hit 1.5 times harder', () => {
  const r = newRun('normal', rng(6));
  r.enemy = spawn(1);
  r.maxHp = r.hp = 500;
  turn(r, 'guard'); // atk
  turn(r, 'guard'); // charge
  assert.equal(intent(r.enemy).v, Math.round(15 * 1.6 * 1.5));
});

test('clearing a floor offers 3 different perks and moves on', () => {
  const r = newRun('normal', rng(7));
  r.enemy.hp = 1;
  const ev = turn(r, 'slash');
  assert.equal(ev.at(-1).type, 'win');
  const offer = offerPerks(r);
  assert.equal(new Set(offer).size, 3);
  offer.forEach((p) => assert.ok(PERKS.includes(p)));
  nextFloor(r, 'cells');
  assert.equal(r.floor, 1);
  assert.equal(r.maxHp, 75);
  assert.equal(r.enemy.id, 'drone');
});

test('perks do what they say', () => {
  const r = newRun('normal', rng(8));
  nextFloor(r, 'edge'); assert.equal(r.atk, 3);
  nextFloor(r, 'plating'); assert.equal(r.armor, 2);
  nextFloor(r, 'kit'); assert.equal(r.patches, 4);
  nextFloor(r, 'leech'); assert.equal(r.leech, 3);
  assert.equal(r.floor, 4);
});

test('dying ends the run; winning the last floor is victory', () => {
  const r = newRun('normal', rng(9));
  r.hp = 1;
  const ev = turn(r, 'slash');
  assert.equal(ev.at(-1).type, 'lose');
  assert.equal(r.over, true);
  const w = newRun('normal', rng(10));
  w.floor = FLOORS - 1; w.enemy = spawn(FLOORS - 1); w.enemy.hp = 1;
  assert.equal(turn(w, 'slash').at(-1).type, 'victory');
  assert.equal(w.won, true);
  assert.deepEqual(turn(w, 'slash'), []);
});

// a sensible bot: balance check, the game is beatable but not for free
function bot(level, seed) {
  const r = newRun(level, rng(seed));
  let guard = 0;
  while (!r.over && guard++ < 2000) {
    const e = r.enemy;
    const it = intent(e);
    let a = 'slash';
    if (r.hp <= r.maxHp * 0.4 && canAct(r, 'patch')) a = 'patch';
    else if (it.t === 'heavy' && canAct(r, 'hack')) a = 'hack';
    else if (it.t === 'heavy') a = 'guard';
    else if (canAct(r, 'surge') && e.hp > 30 && !e.guarding) a = 'surge';
    else if (it.t === 'guard') a = canAct(r, 'hack') ? 'hack' : 'slash';
    const ev = turn(r, a);
    if (ev.some((x) => x.type === 'win')) nextFloor(r, offerPerks(r)[0]);
  }
  return r;
}
test('balance: the bot wins easy often, normal sometimes, hard rarely', () => {
  const rate = (lv) => { let w = 0; for (let s = 1; s <= 200; s++) if (bot(lv, s).won) w++; return w / 200; };
  const e = rate('easy'), n = rate('normal'), h = rate('hard');
  console.log('win rates', { e, n, h });
  assert.ok(e > n && n > h);
  assert.ok(n > 0.1 && n < 0.9);
});
