import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeVisitCode, makeChallengeCode, makeReplyCode, findCode, decodeCode, compare, seeded, makeBook, normalizeBook, withMe,
  addFriend, blockFriend, receive, markSeen, pushInbox, putChallenge, setMine, setTheirs, standing, tally, hex32, MAX_FRIENDS, GREETINGS, dayOf, toBase32, fromBase32,
} from '../../app/src/main/assets/android/friends-core.js';

const NOW = Date.UTC(2026, 11, 26, 12);

test('base32 round trip', () => {
  for (const bytes of [[0], [255, 1, 2, 3], Array.from({ length: 31 }, (_, i) => i * 7 % 256)]) {
    assert.deepEqual(fromBase32(toBase32(bytes)).slice(0, bytes.length), bytes);
  }
});

test('a visit code says what was put in it, and nothing else', () => {
  const code = makeVisitCode({ outfit: 'bruja', greeting: 2, minutes: 10, me: 0xdeadbeef, nonce: 0x01020304, now: NOW });
  assert.match(code, /^CAPRI-AMIGOS-[0-9A-Z]{5}(-[0-9A-Z]{1,5})*$/);
  const d = decodeCode(code, NOW);
  assert.deepEqual({ ...d, day: 0 }, { ok: true, kind: 'visit', outfit: 'bruja', greeting: 2, minutes: 10, who: 'deadbeef', nonce: '01020304', day: 0 });
});

test('a bad outfit id becomes the normal one; odd values stay inside the lists', () => {
  const d = decodeCode(makeVisitCode({ outfit: '../../x y', greeting: 99, minutes: 7, me: 1, nonce: 2, now: NOW }), NOW);
  assert.equal(d.outfit, 'default');
  assert.equal(d.greeting, GREETINGS.length - 1);
  assert.equal(d.minutes, 2);
});

test('challenge and reply codes carry the result', () => {
  const c = decodeCode(makeChallengeCode({ game: 'lights', level: 'hard', seed: 4000000000, result: { win: true, count: 9, secs: 70 }, me: 7, nonce: 99, now: NOW }), NOW);
  assert.equal(c.kind, 'challenge');
  assert.equal(c.game, 'lights');
  assert.equal(c.level, 'hard');
  assert.equal(c.seed, 4000000000);
  assert.deepEqual(c.result, { win: true, count: 9, secs: 70 });
  assert.equal(c.nonce, hex32(99));
  const r = decodeCode(makeReplyCode({ nonce: 99, result: { win: false, count: 300, secs: 99999 }, me: 8, now: NOW }), NOW);
  assert.equal(r.kind, 'reply');
  assert.equal(r.nonce, hex32(99));
  assert.deepEqual(r.result, { win: false, count: 255, secs: 65535 });
  assert.throws(() => makeChallengeCode({ game: 'chess', result: {}, me: 1 }));
});

test('a mistyped, cut or foreign code is refused, never half-read', () => {
  const code = makeChallengeCode({ game: 'hack', result: { win: true, count: 3, secs: 20 }, me: 5, nonce: 6, now: NOW });
  const typo = code.slice(0, 20) + (code[20] === '2' ? '3' : '2') + code.slice(21);
  assert.equal(decodeCode(typo, NOW).ok, false);
  assert.equal(decodeCode(code.slice(0, -4), NOW).ok, false);
  assert.equal(decodeCode('hola', NOW).ok, false);
  assert.equal(decodeCode('CAPRI-ABCDEF-GHJKMN-PQRSTV-WXYZ23', NOW).ok, false); // the PC link's code is not one of these
  assert.equal(decodeCode(code.toLowerCase(), NOW).ok, true);
});

test('old codes and codes from a wrong clock are refused', () => {
  const visit = makeVisitCode({ me: 1, nonce: 2, now: NOW });
  assert.equal(decodeCode(visit, NOW + 8 * 86400000).error, 'old');
  assert.equal(decodeCode(visit, NOW + 6 * 86400000).ok, true);
  assert.equal(decodeCode(visit, NOW - 10 * 86400000).error, 'future');
  assert.equal(dayOf(NOW) > 300, true);
});

test('a code is found inside a chat message, and the words after it are not part of it', () => {
  const code = makeVisitCode({ me: 1, nonce: 2, now: NOW });
  assert.equal(findCode(`mira, te mando mi Capri: ${code} ¡dime si llega!`), code);
  assert.equal(findCode(`${code.toLowerCase()}.`), code);
  assert.equal(findCode('nada por aquí'), null);
  assert.equal(findCode('CAPRI-ABCDEF-GHJKMN-PQRSTV-WXYZ23'), null);
  assert.equal(decodeCode(findCode(`x ${code} hola amiga`), NOW).ok, true);
});

test('who wins: a win beats a loss, then fewer tries, then less time', () => {
  assert.equal(compare({ win: true, count: 5, secs: 50 }, { win: false, count: 1, secs: 1 }), 'a');
  assert.equal(compare({ win: false, count: 8, secs: 50 }, { win: true, count: 9, secs: 90 }), 'b');
  assert.equal(compare({ win: true, count: 5, secs: 50 }, { win: true, count: 6, secs: 10 }), 'a');
  assert.equal(compare({ win: true, count: 5, secs: 50 }, { win: true, count: 5, secs: 40 }), 'b');
  assert.equal(compare({ win: true, count: 5, secs: 50 }, { win: true, count: 5, secs: 51 }), 'draw');
  assert.equal(compare({ win: false, count: 8, secs: 50 }, { win: false, count: 5, secs: 10 }), 'draw');
});

test('the same seed is the same game, another seed is not', () => {
  const a = seeded(123), b = seeded(123), c = seeded(124);
  const xs = Array.from({ length: 8 }, () => a()), ys = Array.from({ length: 8 }, () => b()), zs = Array.from({ length: 8 }, () => c());
  assert.deepEqual(xs, ys);
  assert.notDeepEqual(xs, zs);
  assert.ok(xs.every((v) => v >= 0 && v < 1));
});

test('a damaged book reads as empty and a good one is kept', () => {
  assert.deepEqual(normalizeBook('{nope'), makeBook());
  assert.deepEqual(normalizeBook(null), makeBook());
  const b = withMe(makeBook());
  assert.ok(b.me > 0);
  const kept = normalizeBook(JSON.stringify(addFriend(b, 'aabbccdd', '  Ana  ').book));
  assert.equal(kept.friends.aabbccdd.name, 'Ana');
  assert.equal(normalizeBook({ friends: { zz: { name: 'x' }, '11223344': { name: '<b>Luis</b>' } } }).friends['11223344'].name, 'bLuis/b');
});

test('friends: you name them, there is a limit, and blocking removes them', () => {
  let b = makeBook();
  assert.equal(addFriend(b, 'aabbccdd', '').error, 'name');
  assert.equal(addFriend(b, 'nothex', 'Ana').error, 'bad');
  for (let i = 0; i < MAX_FRIENDS; i++) b = addFriend(b, hex32(i + 1), `A${i}`).book;
  assert.equal(addFriend(b, 'ffffffff', 'Extra').error, 'full');
  b = blockFriend(b, hex32(1));
  assert.equal(b.friends[hex32(1)], undefined);
  assert.ok(b.blocked.includes(hex32(1)));
});

test('what to do with a code that arrives', () => {
  let b = withMe(makeBook());
  const visit = decodeCode(makeVisitCode({ me: 0xaabbccdd, nonce: 10, now: NOW }), NOW);
  assert.equal(receive(b, visit).action, 'ask'); // a stranger: your permission first
  b = addFriend(b, 'aabbccdd', 'Ana').book;
  assert.equal(receive(b, visit).action, 'go');
  assert.equal(receive(markSeen(b, visit.nonce), visit).action, 'dup'); // the same code twice
  assert.equal(receive(blockFriend(b, 'aabbccdd'), visit).action, 'blocked');
  assert.equal(receive({ ...b, accept: false }, visit).action, 'off');
  assert.equal(receive(b, { ok: false, error: 'old' }).action, 'bad');
  const mine = decodeCode(makeVisitCode({ me: b.me, nonce: 11, now: NOW }), NOW);
  assert.equal(receive(b, mine).action, 'mine');
});

test('challenges: I play first, they answer, the book tells who is ahead', () => {
  let b = withMe(makeBook());
  const code = makeChallengeCode({ game: 'hack', level: 'normal', seed: 5, result: { win: true, count: 4, secs: 30 }, me: b.me, nonce: 77, now: NOW });
  const d = decodeCode(code, NOW);
  b = putChallenge(b, { nonce: d.nonce, game: d.game, level: d.level, seed: d.seed, by: 'me', who: '', at: NOW, mine: d.result, theirs: null });
  assert.equal(standing(b.challenges[0]), null);
  const reply = decodeCode(makeReplyCode({ nonce: 77, result: { win: true, count: 6, secs: 20 }, me: 0x1234, now: NOW }), NOW);
  assert.equal(receive(b, reply).action, 'reply');
  b = setTheirs(b, reply.nonce, reply.result);
  assert.equal(standing(b.challenges[0]), 'me');
  assert.deepEqual(tally(b), { me: 1, them: 0, draw: 0 });
  assert.equal(receive(b, reply).action, 'dup');
  assert.equal(receive(b, decodeCode(makeReplyCode({ nonce: 5, result: {}, me: 3, now: NOW }), NOW)).action, 'unknown-reply');
  b = setMine(b, d.nonce, { win: false, count: 9, secs: 99 });
  assert.equal(standing(b.challenges[0]), 'them');
});

test('the inbox keeps what you have not decided on, ten at most', () => {
  let b = makeBook();
  for (let i = 0; i < 14; i++) b = pushInbox(b, { kind: 'visit', nonce: hex32(i + 1), who: 'aabbccdd', at: i, outfit: 'default', greeting: 0, minutes: 5 });
  assert.equal(b.inbox.length, 10);
  assert.equal(pushInbox(b, { kind: 'visit', nonce: 'bad', who: 'aabbccdd', outfit: 'default' }).inbox.length, 10);
});

test('a sudoku dealt with the same seed is the same puzzle for both friends', async () => {
  const { sudokuMake } = await import('../../app/src/main/assets/android/games-core.js');
  const deal = (seed) => { const real = Math.random; Math.random = seeded(seed); try { return sudokuMake(16); } finally { Math.random = real; } };
  assert.deepEqual(deal(99).puzzle, deal(99).puzzle);
  assert.notDeepEqual(deal(99).puzzle, deal(100).puzzle);
});

// ---------- 1.18: rooms and trades ----------
import { makeRoomCode, makeTradeOffer, makeTradeAnswer, cleanPieces, putTrade, answerTrade, applyAnswer, tradeDelta } from '../../app/src/main/assets/android/friends-core.js';

test('a room travels as a code with only piece ids and where they stand', () => {
  const pieces = [{ id: 'poster-neon', x: 0.5, y: 0.3, s: 1.5, r: -45, flip: true, z: 3 }, { id: 'dc-gato-azul', x: 0.2, y: 0.9, s: 0.3, r: 180, flip: false, z: -20 }, { id: 'Bad Id!', x: 0, y: 0 }];
  const d = decodeCode(makeRoomCode({ pieces, me: 9, nonce: 8, now: NOW }), NOW);
  assert.equal(d.kind, 'room');
  assert.equal(d.pieces.length, 2); // the bad id is dropped
  assert.deepEqual(d.pieces[0], { id: 'poster-neon', x: 0.5, y: 0.3, s: 1.5, r: -45, flip: true, z: 3 });
  assert.deepEqual(d.pieces[1], { id: 'dc-gato-azul', x: 0.2, y: 0.9, s: 0.3, r: 180, flip: false, z: -20 });
  assert.equal(cleanPieces(Array.from({ length: 60 }, (_, i) => ({ id: `piece-${i}`, x: 2, y: -1, s: 99 }))).length, 40);
  assert.equal(cleanPieces([{ id: 'abc', x: 2, y: -1, s: 99, r: 999, z: 99 }])[0].s, 3);
  const empty = decodeCode(makeRoomCode({ pieces: [], me: 1, nonce: 2, now: NOW }), NOW);
  assert.deepEqual(empty.pieces, []);
});

test('a full room code is not absurd and a damaged one is refused', () => {
  const pieces = Array.from({ length: 40 }, (_, i) => ({ id: `dc-pieza-${i}`, x: i / 40, y: 0.8, s: 1, r: 0, flip: false, z: i % 10 }));
  const code = makeRoomCode({ pieces, me: 1, nonce: 2, now: NOW });
  assert.ok(code.length < 1800, String(code.length));
  assert.equal(decodeCode(code, NOW).pieces.length, 40);
  assert.equal(decodeCode(code.slice(0, -6), NOW).ok, false);
});

test('a trade: offer, both say yes, each side ends with the other piece, and a code works once', () => {
  let a = withMe(makeBook()), b = withMe(makeBook());
  const offerCode = makeTradeOffer({ give: 'lamp-cyan', want: 'plant', me: a.me, nonce: 77, now: NOW });
  const offer = decodeCode(offerCode, NOW);
  assert.equal(offer.kind, 'trade');
  a = putTrade(a, { nonce: offer.nonce, by: 'me', give: 'lamp-cyan', want: 'plant', who: '', state: 'offered', at: NOW });
  // B does not own the piece: nothing changes
  assert.equal(answerTrade(b, offer, true, '', () => false).error, 'not-owned');
  assert.equal(answerTrade(b, offer, true, 'rug-grid', () => true).error, 'not-wanted');
  const r = answerTrade(b, offer, true, '', () => true);
  assert.equal(r.piece, 'plant');
  b = r.book;
  assert.deepEqual(tradeDelta(b), { add: ['lamp-cyan'], remove: ['plant'] });
  const answer = decodeCode(makeTradeAnswer({ nonce: 77, ok: true, piece: r.piece, me: b.me, now: NOW }), NOW);
  assert.equal(answer.kind, 'answer');
  assert.equal(receive(a, answer).action, 'answer');
  const done = applyAnswer(a, answer);
  a = done.book;
  assert.deepEqual(tradeDelta(a), { add: ['plant'], remove: ['lamp-cyan'] });
  assert.equal(receive(a, answer).action, 'dup'); // the same answer twice changes nothing
  assert.equal(applyAnswer(a, answer).error, 'unknown');
  // B cannot take the same offer twice
  assert.equal(receive(b, offer).action, 'dup');
});

test('a trade that is declined, forged or answered with another piece changes nothing', () => {
  let a = withMe(makeBook());
  a = putTrade(a, { nonce: hex32(5), by: 'me', give: 'lamp-cyan', want: 'plant', who: '', state: 'offered', at: NOW });
  const no = decodeCode(makeTradeAnswer({ nonce: 5, ok: false, me: 3, now: NOW }), NOW);
  assert.equal(no.yes, false);
  assert.deepEqual(tradeDelta(applyAnswer(a, no).book), { add: [], remove: [] });
  const wrong = decodeCode(makeTradeAnswer({ nonce: 5, ok: true, piece: 'rug-grid', me: 3, now: NOW }), NOW);
  assert.equal(applyAnswer(a, wrong).error, 'wrong-piece');
  const stranger = decodeCode(makeTradeAnswer({ nonce: 6, ok: true, piece: 'plant', me: 3, now: NOW }), NOW);
  assert.equal(receive(a, stranger).action, 'unknown-answer');
  assert.throws(() => makeTradeOffer({ give: 'Bad Piece', me: 1 }));
  assert.equal(decodeCode(makeTradeOffer({ give: 'abc', me: 1, now: NOW }), NOW + 4 * 86400000).error, 'old');
  const kept = normalizeBook(JSON.stringify(a));
  assert.equal(kept.trades.length, 1);
});

import { setRaids, addTrophy, raidWon } from '../../app/src/main/assets/android/friends-core.js';
test('a raid is a challenge with one bit more; it is refused unless raids are on, and only the raider winning counts', () => {
  const res = { win: true, count: 3, secs: 20 };
  const code = makeChallengeCode({ game: 'hack', level: 'hard', seed: 5, raid: true, result: res, me: 1, nonce: 2, now: NOW });
  const d = decodeCode(code, NOW);
  assert.equal(d.raid, true); assert.equal(d.level, 'hard');
  assert.equal(decodeCode(makeChallengeCode({ game: 'hack', level: 'hard', seed: 5, result: res, me: 1, nonce: 3, now: NOW }), NOW).raid, false);
  let b = withMe(makeBook());
  assert.equal(b.raids, false);
  assert.equal(receive(b, d).action, 'off-raid');
  b = setRaids(b, true);
  assert.equal(receive(b, d).action, 'ask');
  assert.equal(normalizeBook(JSON.stringify(b)).raids, true);
  const mine = { win: true, count: 2, secs: 10 }, theirs = { win: false, count: 9, secs: 40 };
  assert.equal(raidWon({ raid: true, by: 'me', mine, theirs }), true);
  assert.equal(raidWon({ raid: true, by: 'them', mine: theirs, theirs: mine }), true);
  assert.equal(raidWon({ raid: true, by: 'them', mine, theirs }), false);
  assert.equal(raidWon({ raid: false, by: 'me', mine, theirs }), false);
  assert.equal(addTrophy(b).trophies, 1);
});
