import test from 'node:test';
import assert from 'node:assert/strict';
import { PILOT_ASK, PILOT_ON, PILOT_OFF, risky, parseStep, prompt } from '../../app/src/main/assets/android/pilot-core.js';

test('asks', () => {
  assert.equal(PILOT_ASK.exec('usa mi celular para abrir el wifi')[1], 'abrir el wifi');
  assert.equal(PILOT_ASK.exec('Capri, use my phone to turn on dark mode')[1], 'turn on dark mode');
  assert.ok(PILOT_ON.test('activa el modo piloto') && PILOT_ON.test('turn on pilot mode'));
  assert.ok(PILOT_OFF.test('apaga el modo piloto'));
  assert.ok(!PILOT_ASK.test('qué hora es'));
});
test('risky labels', () => {
  for (const l of ['Enviar', 'Delete account', 'Comprar ahora', 'Pagar', 'Instalar', 'Send message', 'Llamar']) assert.ok(risky(l), l);
  for (const l of ['Wi-Fi', 'Ajustes', 'Atrás', 'Brillo']) assert.ok(!risky(l), l);
});
test('parseStep', () => {
  assert.deepEqual(parseStep('ok {"action":"tap","label":"Wi-Fi","say":"abro"}'), { action: 'tap', label: 'Wi-Fi', text: '', say: 'abro' });
  assert.equal(parseStep('{"action":"tap"}'), null);
  assert.equal(parseStep('{"action":"explode"}'), null);
  assert.equal(parseStep('nada'), null);
  assert.equal(parseStep('{"action":"done","say":"listo"}').action, 'done');
});
test('prompt lists controls', () => {
  const p = prompt('abrir wifi', { pkg: 'x', items: [{ t: 'Wi-Fi', c: true, e: false }, { t: 'Buscar', c: false, e: true }] }, ['tap "Red"'], 'es');
  assert.match(p, /- Wi-Fi \[button\]/); assert.match(p, /\[text field\]/); assert.match(p, /1\. tap "Red"/);
});
