import test from 'node:test';
import assert from 'node:assert/strict';
const A = await import('../../app/src/main/assets/android/arrive-core.js');
const P = await import('../../app/src/main/assets/android/phone-act-core.js');

test('every language has every line and fills in the name', () => {
  const keys = Object.keys(A.T.es).sort();
  assert.equal(Object.keys(A.T).length, 9);
  for (const lg of Object.keys(A.T)) {
    assert.deepEqual(Object.keys(A.T[lg]).sort(), keys, lg);
    for (const k of keys) assert.ok(A.T[lg][k].length > 0, `${lg}.${k}`);
    assert.ok(A.line(lg, 'offer', { who: 'Mamá' }).includes('Mamá'), lg);
    assert.ok(!A.line(lg, 'offer', { who: 'Mamá' }).includes('{who}'), lg);
  }
  assert.equal(A.line('xx', 'no'), 'Not now'); // unknown language: English
});

test('she only offers when it is on, a home is saved and a person is chosen', () => {
  assert.equal(A.canOffer({ enabled: true, home: true, who: 'Mamá' }), true);
  assert.equal(A.canOffer({ enabled: false, home: true, who: 'Mamá' }), false);
  assert.equal(A.canOffer({ enabled: true, home: false, who: 'Mamá' }), false);
  assert.equal(A.canOffer({ enabled: true, home: true, who: '  ' }), false);
  assert.equal(A.canOffer(null), false);
});

test('the message goes through the normal message flow: whatsapp by default, sms when chosen', () => {
  const wa = A.message({ who: ' Mamá ' }, 'es');
  assert.deepEqual(wa, { app: 'whatsapp', pkg: 'com.whatsapp', who: 'Mamá', body: 'Llegué bien' });
  const sms = A.message({ who: 'Ana', app: 'sms' }, 'en');
  assert.deepEqual(sms, { app: 'sms', pkg: null, who: 'Ana', body: 'I got home safe' });
  assert.ok(P.APP_NAMES[wa.app]);
});
