// node --test tools/tests/   (1.14.0: her feelings, the four bars that set her mood: feelings-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, restore, apply, decay, dominant, isRude, isKind, TICK, DAY, PLAY_TICK } from '../../app/src/main/assets/android/feelings-core.js';

const T0 = 1_700_000_000_000;
const mk = (over = {}) => ({ ...fresh(T0), ...over });

test('starts with joy 60, anger 0, sad 0, bored 20 and is happy', () => {
  const s = fresh(T0);
  assert.deepEqual([s.joy, s.anger, s.sad, s.bored], [60, 0, 0, 20]);
  assert.equal(s.at, T0);
  assert.equal(dominant(s), 'happy');
});

test('apply: each event moves the bars by its numbers, clamped 0-100', () => {
  const base = mk({ joy: 50, anger: 50, sad: 50, bored: 50 });
  const chat = apply(base, 'chat', T0);
  assert.deepEqual([chat.joy, chat.sad, chat.bored, chat.anger], [54, 44, 42, 50]);
  const game = apply(base, 'game', T0);
  assert.deepEqual([game.joy, game.bored, game.sad], [58, 30, 46]);
  const pet = apply(base, 'pet', T0);
  assert.deepEqual([pet.joy, pet.anger], [52, 47]);
  const hit = apply(base, 'hit', T0);
  assert.deepEqual([hit.anger, hit.joy], [60, 46]);
  const rude = apply(base, 'rude', T0);
  assert.deepEqual([rude.anger, rude.joy], [62, 44]);
  const kind = apply(base, 'kind', T0);
  assert.deepEqual([kind.joy, kind.anger, kind.sad], [55, 42, 46]);
  const hi = apply(mk({ joy: 98, anger: 0 }), 'game', T0);
  assert.equal(hi.joy, 100);
  const lo = apply(mk({ anger: 3 }), 'kind', T0);
  assert.equal(lo.anger, 0);
});

test('apply: unknown event changes nothing but time passing', () => {
  const s = mk({ joy: 70 });
  const r = apply(s, 'nope', T0);
  assert.equal(r.joy, 70);
});

test('decay: bars drift toward normal (joy 50, others 0) by 3 per 10 minutes, never overshooting', () => {
  // three ticks: joy 90 -> 81, anger 2 -> 0, sad 40 -> 31; bored starts at 0 and gets +2 for half an hour without a game
  const s = decay(mk({ joy: 90, anger: 2, sad: 40, bored: 0 }), T0 + 3 * TICK);
  assert.deepEqual([s.joy, s.anger, s.sad, s.bored], [81, 0, 31, 2]);
  const low = decay(mk({ joy: 52 }), T0 + 10 * TICK);
  assert.equal(low.joy, 50);
});

test('decay: less than 10 minutes changes nothing', () => {
  assert.equal(decay(mk({ joy: 90 }), T0 + TICK - 1).joy, 90);
});

test('decay: a whole day ignored makes her sad (+6) and bored (+8)', () => {
  const day = decay(mk({ sad: 0, bored: 0 }), T0 + DAY);
  assert.ok(day.sad >= 6, `sad ${day.sad}`);
  assert.ok(day.bored >= 8, `bored ${day.bored}`);
  assert.equal(day.pen, 1);
  // counted once per day: the second day adds it again, not every tick
  const two = decay(mk({ sad: 0, bored: 0 }), T0 + 2 * DAY);
  assert.equal(two.pen, 2);
  assert.ok(two.sad >= 12, `sad ${two.sad}`); // ignoring her lasts: it does not drift back to 0
});

test('decay: stays within 0-100', () => {
  const s = decay(mk({ sad: 100, bored: 100, anger: 100, joy: 0 }), T0 + 5 * DAY);
  for (const k of ['joy', 'anger', 'sad', 'bored']) assert.ok(s[k] >= 0 && s[k] <= 100, k);
});

test('decay: a talk starts the day count over', () => {
  const talked = apply(mk({ sad: 0, bored: 0 }), 'chat', T0 + 20 * 3600000);
  const later = decay(talked, T0 + 20 * 3600000 + DAY - TICK);
  assert.equal(later.pen, 0);
  assert.equal(later.sad, 0);
});

test('decay: not playing makes her a little more bored every 30 minutes (+2)', () => {
  // three half hours: +2 each, drifted back to 0 in between, so 2 is left
  assert.equal(decay(mk({ bored: 0, sad: 0 }), T0 + 3 * PLAY_TICK).bored, 2);
  assert.equal(decay(mk({ bored: 50 }), T0 + PLAY_TICK).bored, 43);
});

test('apply game: plays bored down by 20 and restarts the half hours', () => {
  const g = apply(mk({ bored: 50 }), 'game', T0 + 4 * PLAY_TICK);
  assert.equal(g.bored, 2);
  assert.equal(g.gmark, T0 + 4 * PLAY_TICK);
});

test('dominant: needs one bar >= 60 and at least 10 more than the next', () => {
  assert.equal(dominant(mk({ anger: 60, sad: 49 })), 'angry');
  assert.equal(dominant(mk({ anger: 60, sad: 51 })), 'happy');
  assert.equal(dominant(mk({ anger: 59, sad: 0 })), 'happy');
  assert.equal(dominant(mk({ sad: 80, bored: 75, anger: 10 })), 'happy');
  assert.equal(dominant(mk({ sad: 80, bored: 60 })), 'sad');
  assert.equal(dominant(mk({ bored: 70, anger: 20, sad: 0 })), 'bored');
  assert.equal(dominant(mk({ bored: 90, anger: 0, sad: 0 })), 'bored');
  assert.equal(dominant(mk({ joy: 100, anger: 0, sad: 0, bored: 0 })), 'happy');
});

test('restore: a saved state is checked; nothing usable starts her over', () => {
  assert.equal(restore(null, T0).joy, 60);
  assert.equal(restore('junk', T0).joy, 60);
  const r = restore({ joy: 300, anger: -4, sad: 22, bored: 'x', at: T0 - 1000, pen: 2 }, T0);
  assert.equal(r.joy, 100);
  assert.equal(r.anger, 0);
  assert.equal(r.sad, 22);
  assert.equal(r.bored, 20);
  assert.equal(r.pen, 2);
});

test('rude: insults and swears in her five languages', () => {
  for (const t of ['eres una idiota', 'Qué estúpida eres', 'cállate ya', 'eres inútil', 'te odio', 'Cala a boca', 'you are stupid', 'shut up', 'you are useless', 'I hate you', 'ferme-la', 'idiote', 'заткнись', 'тупая ты']) {
    assert.equal(isRude(t), true, t);
  }
  for (const t of ['hola, ¿cómo estás?', 'me gusta tu pelo', 'thanks a lot', 'bonjour', 'привет']) {
    assert.equal(isRude(t), false, t);
  }
});

test('kind: thanks, love and compliments', () => {
  for (const t of ['gracias', 'te quiero', 'eres genial', 'thank you!', 'love you', "you're great", 'merci beaucoup', 'obrigada', 'спасибо', '❤️']) {
    assert.equal(isKind(t), true, t);
  }
  for (const t of ['hola', 'qué hora es', 'idiota']) {
    assert.equal(isKind(t), false, t);
  }
});
