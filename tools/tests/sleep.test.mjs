// Regresiones del modo sueño: despertar por voz y alarmas válidas.
import test from 'node:test';
import assert from 'node:assert/strict';

// native.js installs its bridge on window; the parser itself is pure, so a tiny
// browser stub keeps this regression test runnable in CI without an emulator.
globalThis.window = { __capri: { emit() {} } };
const { alarmFrom, WOKE_ASK } = await import('../../app/src/main/assets/android/sleep.js');

test('sueño: las frases de despertar se reconocen', () => {
  for (const phrase of ['ya desperté', 'ya me levanté', "I'm awake", 'je suis réveillé', 'já acordei']) {
    assert.equal(WOKE_ASK.test(phrase), true, phrase);
  }
});

test('sueño: una hora válida programa la próxima alarma', () => {
  const at = alarmFrom('despiértame a las 7:30');
  assert.ok(at > Date.now(), 'la alarma debe quedar en el futuro');
  assert.ok(at <= Date.now() + 24 * 60 * 60 * 1000 + 1000, 'la alarma no debe superar un día');
});

test('sueño: rechaza horas imposibles', () => {
  assert.equal(alarmFrom('despiértame a las 25:99'), 0);
});
