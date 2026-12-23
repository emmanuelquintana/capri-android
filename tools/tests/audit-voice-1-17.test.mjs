// Auditoría 1.17: frases reales que chocaban con otra función.
import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from './route.mjs';
import { parse as parseHome } from '../../app/src/main/assets/android/home-core.js';
import { parse as parseBill } from '../../app/src/main/assets/android/bills-core.js';

test('«mi próxima clase» no es «siguiente canción»; «siguiente canción» sí', () => {
  assert.notEqual(route('cuándo es mi próxima clase', 'es'), 'media:next');
  assert.notEqual(route('cuál es mi próxima reunión', 'es'), 'media:next');
  assert.equal(route('siguiente canción', 'es'), 'media:next');
  assert.equal(route('next', 'en'), 'media:next');
});

test('«resume este enlace» no reanuda la música; «resume la música» sí', () => {
  assert.notEqual(route('resume este enlace', 'es'), 'media:play');
  assert.equal(route('resume la música', 'es'), 'media:play');
  assert.equal(route('resume', 'en'), 'media:play');
});

test('un recordatorio o un pago de «la luz» no mueve las luces de la casa', () => {
  assert.equal(parseHome('recuérdame pagar la luz el 15', 'es'), null);
  assert.equal(parseHome('recuérdame apagar la luz', 'es'), null);
  assert.equal(parseHome('apaga la luz', 'es')?.action, 'off');
});

test('preguntas de pagos fijos dichas de varias maneras', () => {
  for (const t of ['qué pagos tengo este mes', 'qué pagos tengo', 'what bills do i owe this month', 'what bills do i have this month']) {
    assert.equal(parseBill(t, 'MXN')?.kind, 'list', t);
  }
});
