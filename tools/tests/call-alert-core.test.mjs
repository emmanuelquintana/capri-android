import test from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../../app/src/main/assets/android/call-alert-core.js');

test('an incoming call rings: by call type from Android 12, by full screen or ongoing before', () => {
  assert.ok(C.isIncoming({ category: 'call', callType: 1, sdk: 33 }));
  assert.ok(!C.isIncoming({ category: 'call', callType: 2, sdk: 33 }), 'ongoing call');
  assert.ok(!C.isIncoming({ category: 'call', callType: -1, sdk: 33 }), 'no call type');
  assert.ok(C.isIncoming({ category: 'call', sdk: 28, fullScreen: true }));
  assert.ok(C.isIncoming({ category: 'call', sdk: 28, ongoing: true }));
  assert.ok(!C.isIncoming({ category: 'call', sdk: 28 }), 'a plain call notice');
});

test('a call in progress (chronometer) or a missed call is not incoming', () => {
  assert.ok(!C.isIncoming({ category: 'call', sdk: 28, fullScreen: true, chronometer: true }));
  assert.ok(!C.isIncoming({ category: 'missed_call', callType: 1, sdk: 33 }));
  assert.ok(!C.isIncoming({ category: 'msg', callType: 1, sdk: 33 }));
  assert.ok(!C.isIncoming({ category: undefined, sdk: 28, fullScreen: true }));
});

test('who calls: the name, but never a hidden one, nothing, or a long number', () => {
  assert.equal(C.callWho('Ana López'), 'Ana López');
  assert.equal(C.callWho('  Ana   López  '), 'Ana López');
  assert.equal(C.callWho('Ana', true), '', 'hidden on the lock screen');
  assert.equal(C.callWho(''), '');
  assert.equal(C.callWho('   '), '');
  assert.equal(C.callWho('+52 55 1234 5678'), '', 'a phone number');
  assert.equal(C.callWho('5512345678'), '');
  assert.equal(C.callWho('(55) 1234-5678'), '');
  assert.equal(C.callWho('Mamá'), 'Mamá');
  assert.equal(C.callWho('Ana 2'), 'Ana 2', 'a name with a digit stays');
  assert.equal(C.callWho('x'.repeat(100)).length, 40);
});

test('the next line never repeats when there is another one', () => {
  const lines = ['a', 'b', 'c'];
  for (let i = 0; i < 50; i++) {
    const last = lines[i % 3];
    const next = C.pickCallLine(lines, last);
    assert.notEqual(next, last);
    assert.ok(lines.includes(next));
  }
  assert.equal(C.pickCallLine(['solo'], 'solo'), 'solo', 'only one line: it is said again');
  assert.equal(C.pickCallLine([], ''), '');
  assert.equal(C.pickCallLine(['a', 'b'], '', () => 0), 'a');
  assert.equal(C.pickCallLine(['a', 'b'], '', () => 0.999), 'b');
});

test('the rotation covers every line', () => {
  const lines = ['1', '2', '3', '4', '5', '6', '7', '8'];
  const seen = new Set();
  let last = '';
  for (let i = 0; i < 400; i++) { last = C.pickCallLine(lines, last); seen.add(last); }
  assert.equal(seen.size, 8);
});

test('repeat once only, while it still rings', () => {
  assert.ok(C.shouldRepeat(1, true));
  assert.ok(!C.shouldRepeat(1, false), 'the call was answered or ended');
  assert.ok(!C.shouldRepeat(2, true), 'never more than twice');
  assert.ok(!C.shouldRepeat(0, true));
});
