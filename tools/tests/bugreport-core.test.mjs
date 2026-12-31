// (1.18) «Reportar con un toque»: the label in the 9 languages, and the fixed body (no free text ever gets in).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, KINDS, reportLabel, quickText } from '../../app/src/main/assets/android/bugreport-core.js';

test('the 9 languages, each with a label', () => {
  assert.deepEqual(LANGS, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
  for (const lang of LANGS) {
    const label = reportLabel(lang);
    assert.equal(typeof label, 'string', lang);
    assert.ok(label.length > 3, `${lang} label`);
  }
  assert.equal(reportLabel('es'), 'Reportar este fallo');
});

test('an unknown language falls back to English', () => {
  assert.equal(reportLabel('xx'), reportLabel('en'));
  assert.equal(reportLabel(undefined), reportLabel('en'));
});

test('the kinds are the seven of the spec', () => {
  assert.deepEqual(KINDS, ['key', 'busy', 'freebusy', 'other', 'ears', 'crash', 'manual']);
});

test('an unknown kind is other', () => {
  assert.equal(quickText('nope', ''), '[Reporte de un toque] tipo: other');
  assert.equal(quickText(undefined, ''), '[Reporte de un toque] tipo: other');
  assert.equal(quickText('<script>', ''), '[Reporte de un toque] tipo: other');
});

test('each known kind goes in as it is', () => {
  for (const kind of KINDS) assert.equal(quickText(kind, ''), `[Reporte de un toque] tipo: ${kind}`);
});

test('a short lowercase code is kept', () => {
  assert.equal(quickText('key', 'http_401'), '[Reporte de un toque] tipo: key · código: http_401');
  assert.equal(quickText('busy', 'a'.repeat(20)), `[Reporte de un toque] tipo: busy · código: ${'a'.repeat(20)}`);
});

test('a code with spaces, symbols, e-mails or keys is dropped', () => {
  const bad = [
    'my code',
    'a'.repeat(21),
    'Uppercase',
    'juan@correo.com',
    'sk-abcdefghijklmnop',
    'x;rm -rf',
    'line\nbreak',
    'ok?',
    '',
  ];
  for (const code of bad) {
    assert.equal(quickText('other', code), '[Reporte de un toque] tipo: other', JSON.stringify(code));
  }
  assert.equal(quickText('other', 42), '[Reporte de un toque] tipo: other');
  assert.equal(quickText('other', null), '[Reporte de un toque] tipo: other');
});

test('the output has no free text: only the fixed words, the kind and the code', () => {
  const pattern = /^\[Reporte de un toque\] tipo: (key|busy|freebusy|other|ears|crash|manual)( · código: [a-z_0-9]{1,20})?$/;
  const samples = [
    ['key', 'nokey'], ['busy', ''], ['freebusy', 'x'], ['ears', 'http_500'],
    ['crash', 'Mi clave es sk-abcdefghijk'], ['manual', 'juan@x.com'], ['zzz', 'hola mundo'],
  ];
  for (const [kind, code] of samples) {
    assert.match(quickText(kind, code), pattern);
  }
});
