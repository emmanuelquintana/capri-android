import test from 'node:test';
import assert from 'node:assert/strict';
import { quick } from '../../app/src/main/assets/android/utility-core.js';

const say = (t, l = 'es', r) => quick(t, l, r)?.line;
test('arithmetic', () => {
  assert.match(say('cuánto es 12 por 8'), / 96\./);
  assert.match(say('5 más 3'), / 8\./);
  assert.match(say('what is 10 minus 4', 'en'), / 6\./);
  assert.match(say('cuánto es 9 entre 3'), / 3\./);
  assert.match(say('cuánto es 5 entre 0'), /cero/);
  assert.equal(say('abre 5 por 3 cosas que no son'), undefined);
  assert.equal(say('qué hora es'), undefined);
});
test('percent', () => {
  assert.match(say('cuánto es el 15% de 340'), / 51\./);
  assert.match(say('15 percent of 200', 'en'), / 30\./);
});
test('units', () => {
  assert.match(say('convierte 10 millas a kilómetros'), /16[.,]0934 km\./);
  assert.match(say('100 fahrenheit a celsius'), /37[.,]7778 c\./);
  assert.match(say('5 kg to pounds', 'en'), /11[.,]0231 lb\./);
  assert.equal(say('convierte 5 km a kg'), undefined);
});
test('dice and coin', () => {
  assert.match(say('tira un dado', 'es', () => 0.99), /6/);
  assert.equal(say('lanza una moneda', 'es', () => 0.1), 'Cara.');
  assert.equal(say('flip a coin', 'en', () => 0.9), 'Tails.');
  assert.equal(say('cara o cruz', 'es', () => 0.9), 'Cruz.');
});
