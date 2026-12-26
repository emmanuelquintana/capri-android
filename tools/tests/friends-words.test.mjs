import test from 'node:test';
import assert from 'node:assert/strict';
import { T, LANGS, line, greetingLine, asksFriends } from '../../app/src/main/assets/android/friends-words.js';

test('every language has every line, and the name goes in', () => {
  const keys = Object.keys(T.es).sort();
  assert.equal(LANGS.length, 9);
  for (const lg of LANGS) {
    assert.deepEqual(Object.keys(T[lg]).sort(), keys, lg);
    for (const k of keys) assert.ok(T[lg][k].length > 0, `${lg}.${k}`);
    assert.ok(line(lg, 'arrive', 'Ana').includes('Ana'), lg);
    assert.ok(line(lg, 'leave', 'Ana').includes('Ana'), lg);
    assert.ok(!/\{name\}/.test(greetingLine(lg, 1, 'Ana')), lg);
  }
});

test('asking for the friends screen, and not a story about friends', () => {
  for (const s of ['abre mis amigos', 'quiero ver los retos', 'show me my friends', 'ouvre mes amis', 'открой друзья', 'apri le sfide', 'öffne die Freunde', 'abre los desafios']) assert.equal(asksFriends(s), true, s);
  for (const s of ['mis amigos me visitaron ayer en la casa de mi tia', 'hola', 'friends is a great show I watched last night with everyone', 'qué hora es']) assert.equal(asksFriends(s), false, s);
});

test('the challenge panel words exist in every language', async () => {
  const { U, ui } = await import('../../app/src/main/assets/android/friends-words.js');
  const keys = Object.keys(U.es).sort();
  for (const lg of LANGS) {
    assert.deepEqual(Object.keys(U[lg]).sort(), keys, lg);
    assert.ok(ui(lg, 'detail', { n: 4, s: 30 }).includes('4'), lg);
    assert.ok(ui(lg, 'msgChallenge', { game: 'X', code: 'CAPRI-AMIGOS-ABC' }).includes('CAPRI-AMIGOS-ABC'), lg);
  }
});

test('the Amigos screen has every line in every language', async () => {
  const { P, text } = await import('../../app/src/main/assets/android/friends-page-words.js');
  const keys = Object.keys(P.es).sort();
  for (const lg of LANGS) {
    assert.deepEqual(Object.keys(P[lg]).sort(), keys, lg);
    assert.deepEqual(Object.keys(P[lg].games).sort(), ['guess', 'hack', 'lights', 'sudoku'], lg);
    for (const k of keys) if (k !== 'games') assert.ok(P[lg][k].length > 0, `${lg}.${k}`);
    assert.ok(text(lg, 'visitMsg', { code: 'CAPRI-AMIGOS-X' }).includes('CAPRI-AMIGOS-X'), lg);
    assert.ok(text(lg, 'challengeKnown', { name: 'Ana', game: 'G' }).includes('Ana'), lg);
  }
});
