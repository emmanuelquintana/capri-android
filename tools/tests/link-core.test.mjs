import test from 'node:test';
import assert from 'node:assert/strict';
import { askLink, normalizeCode, formatCode, codeBytes, linkLine, LINE_KEYS, LANGS, lineIn, kindOfText, describeItem } from '../../app/src/main/assets/android/link-core.js';

test('code: formats, forgives O/I/L and a prefix, rejects the rest', () => {
  const c = 'ABCDEFGHJKMNPQRSTVWXYZ23';
  assert.equal(normalizeCode(formatCode(c)), c);
  assert.equal(normalizeCode('capri-' + formatCode(c).toLowerCase()), c);
  assert.equal(normalizeCode('0123450123450123450123' + '45'), '012345012345012345012345');
  assert.equal(normalizeCode('OIL' + 'A'.repeat(21)), '011' + 'A'.repeat(21));
  assert.equal(normalizeCode('ABC'), null);
  assert.equal(normalizeCode('U'.repeat(24)), null);
  assert.equal(codeBytes('0'.repeat(24)).length, 15);
  assert.deepEqual(codeBytes('Z'.repeat(24)).slice(0, 2), [255, 255]);
});

const CASES = [
  ['manda esto a mi compu', { what: 'send', to: 'pc', text: '' }],
  ['Capri, manda esto a mi computadora', { what: 'send', to: 'pc', text: '' }],
  ['mándalo a mi PC', { what: 'send', to: 'pc', text: '' }],
  ['pásalo a la compu', { what: 'send', to: 'pc', text: '' }],
  ['envía a mi compu: https://ejemplo.com/a', { what: 'send', to: 'pc', text: 'https://ejemplo.com/a' }],
  ['manda a mi celular: nos vemos a las 5', { what: 'send', to: 'phone', text: 'nos vemos a las 5' }],
  ['manda esto al teléfono', { what: 'send', to: 'phone', text: '' }],
  ['send this to my pc', { what: 'send', to: 'pc', text: '' }],
  ['can you send this to my laptop', { what: 'send', to: 'pc', text: '' }],
  ['send to my phone: hello there', { what: 'send', to: 'phone', text: 'hello there' }],
  ['envoie ça à mon ordinateur', { what: 'send', to: 'pc', text: '' }],
  ['manda isso pro meu celular', { what: 'send', to: 'phone', text: '' }],
  ['отправь это на мой компьютер', { what: 'send', to: 'pc', text: '' }],
  ['gửi cái này sang máy tính', { what: 'send', to: 'pc', text: '' }],
  ['これをパソコンに送って', { what: 'send', to: 'pc', text: '' }],
  ['schick das an meinen Rechner', { what: 'send', to: 'pc', text: '' }],
  ['manda questo al mio telefono', { what: 'send', to: 'phone', text: '' }],
  ['vincula mi compu', { what: 'pair', to: 'pc' }],
  ['conecta mi celular con la compu', { what: 'pair', to: 'pc' }],
  ['pair my pc', { what: 'pair', to: 'pc' }],
  ['pair my phone', { what: 'pair', to: 'phone' }],
  ['desvincula mi compu', { what: 'unpair', to: 'pc' }],
  ['unpair my phone', { what: 'unpair', to: 'phone' }],
  ['¿está conectada mi compu?', { what: 'status', to: 'pc' }],
  ['is my pc connected', { what: 'status', to: 'pc' }],
];
for (const [said, want] of CASES) {
  test(`asks: ${said}`, () => assert.deepEqual(askLink(said), want));
}
test('a code alone or in a short sentence', () => {
  const c = 'ABCDEFGHJKMNPQRSTVWXYZ23';
  assert.deepEqual(askLink(formatCode(c)), { what: 'code', code: c });
  assert.deepEqual(askLink('mi código es ' + formatCode(c)), { what: 'code', code: c });
});
test('anything else is left alone', () => {
  for (const s of ['manda un mensaje a mamá', 'abre WhatsApp', 'qué hora es', 'envía el correo', 'send a message to Ana', 'mi compu está lenta', 'apaga la compu', '', 'la computadora es una máquina muy grande que usamos para trabajar todos los días en la oficina']) {
    assert.equal(askLink(s), null, s);
  }
});
test('every line exists in the nine languages with the same {holes}', () => {
  for (const k of LINE_KEYS) {
    const holes = (lineIn(k, 'es').match(/\{\w+\}/g) || []).sort().join();
    for (const l of LANGS) {
      assert.ok(lineIn(k, l), `${k} ${l}`);
      assert.equal((lineIn(k, l).match(/\{\w+\}/g) || []).sort().join(), holes, `${k} ${l}`);
    }
  }
  assert.equal(linkLine('es', 'sent', { name: 'Casa' }), 'Enviado a «Casa». Le llegó por tu Wi-Fi, cifrado.');
  assert.equal(linkLine('xx', 'nothing'), 'Nothing new from your PC.');
});
test('kinds', () => {
  assert.equal(kindOfText('https://a.com/x'), 'link');
  assert.equal(kindOfText('mira https://a.com'), 'text');
  assert.equal(describeItem({ k: 'file', name: 'foto.jpg' }, 'es'), 'foto.jpg');
  assert.equal(describeItem({ k: 'link' }, 'en'), 'a link');
});
import { REASON_CODES, reasonIn, reasonLine } from '../../app/src/main/assets/android/link-core.js';
test('every failure reason exists in the nine languages', () => {
  for (const c of REASON_CODES) for (const l of LANGS) assert.ok(reasonIn(c, l), `${c} ${l}`);
  assert.equal(reasonLine('en', 'weird-code'), 'something went wrong.');
});
