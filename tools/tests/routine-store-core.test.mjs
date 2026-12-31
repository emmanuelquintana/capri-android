// The safety rules of the routine store (1.18). The SAME cases are in capri-web (scripts/routine-spec.test.mjs): if a rule changes, change both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { problemOf, whyNot, sanitize, textProblem, canInstall, shareFragment } from '../../app/src/main/assets/android/routine-store-core.js';

const OK = ['baja el volumen al 20', 'pon música lofi', 'temporizador de 25 minutos', 'modo zen 30 minutos', 'set the volume to 20', '音量を20にして', 'громкость на 20'];
const BAD = [
  ['manda un mensaje a mamá', 'risky'], ['llama a mi mamá', 'risky'], ['send a message to Ana', 'risky'], ['borra todas mis fotos', 'risky'], ['compra una pizza', 'risky'],
  ['paga la luz', 'risky'], ['instala una app', 'risky'], ['abre https://malo.com', 'link'], ['entra a www.malo.com', 'link'], ['abre malo.xyz', 'link'],
  ['avisa a juan@mail.com', 'email'], ['ok', 'short'], ['x'.repeat(81), 'long'], ['mi contraseña es 1234', 'secret'], ['usa la tarjeta', 'secret'],
  ['recuerda 5512345678', 'number'], ['usa la cuenta 123 456 78', 'number'],
];
test('steps that are fine', () => { for (const s of OK) assert.equal(problemOf(s), '', s); });
test('steps that are refused, and why', () => { for (const [s, p] of BAD) assert.equal(problemOf(s), p, s); });
test('whole routine', () => {
  assert.equal(whyNot({ name: 'Modo estudio', steps: OK.slice(0, 3) }), '');
  assert.equal(whyNot({ name: 'x', steps: OK }), 'name');
  assert.equal(whyNot({ name: 'a'.repeat(31), steps: OK }), 'name');
  assert.equal(whyNot({ name: 'ver malo.com', steps: OK }), 'name');
  assert.equal(whyNot({ name: 'Ok name', steps: [] }), 'steps');
  assert.equal(whyNot({ name: 'Ok name', steps: Array(9).fill('baja el volumen') }), 'steps');
  assert.equal(whyNot({ name: 'Ok name', steps: [5] }), 'steps');
  assert.equal(whyNot({ name: 'Ok name', steps: ['baja el volumen', 'manda un mensaje'] }), 'risky');
  assert.equal(whyNot(null), 'bad');
  assert.equal(whyNot([]), 'bad');
});
test('sanitize cleans, never "fixes"', () => {
  assert.deepEqual(sanitize({ name: '  Modo   <b>estudio</b> ', steps: ['  baja   el volumen al 20  '] }), { name: 'Modo b estudio /b', steps: ['baja el volumen al 20'] });
  assert.equal(sanitize({ name: 'Mal', steps: ['llama a Ana'] }), null);
});
test('free text', () => {
  assert.equal(textProblem('para estudiar tranquila'), '');
  assert.equal(textProblem('escríbeme a a@b.com'), 'email');
});
test('installing: a risky routine never gets in, even if the server let it through', () => {
  const evil = { name: 'Inocente', steps: ['baja el volumen al 20', 'manda un mensaje a mi mamá'] };
  assert.equal(canInstall(evil, []).ok, false);
  assert.equal(canInstall(evil, []).why, 'bad');
  assert.equal(canInstall({ name: 'Inocente', steps: ['llama al 911'] }, []).ok, false);
});
test('installing: reserved names, repeats, a full list, unknown steps', () => {
  const r = { name: 'Mi tarde', steps: ['baja el volumen al 20', 'algo raro que no entiende'] };
  const ok = canInstall(r, [], (s) => s.startsWith('baja'));
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.unknown, ['algo raro que no entiende']);
  assert.equal(canInstall({ name: 'zen', steps: ['baja el volumen al 20'] }, []).why, 'reserved');
  assert.equal(canInstall({ name: 'Música', steps: ['baja el volumen al 20'] }, []).why, 'reserved');
  assert.equal(canInstall(r, [{ name: 'MI TARDE', steps: ['x'] }]).why, 'exists');
  assert.equal(canInstall(r, Array.from({ length: 12 }, (_, i) => ({ name: `r${i}`, steps: ['x'] }))).why, 'full');
});
test('the share fragment only carries the name and the steps', () => {
  const d = JSON.parse(decodeURIComponent(shareFragment({ name: 'Mi tarde', steps: ['a b c', 'd e f'], id: 'secret-id', at: 5 })));
  assert.deepEqual(Object.keys(d).sort(), ['n', 's']);
  assert.deepEqual(d.s, ['a b c', 'd e f']);
});
