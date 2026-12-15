// Regresiones del modo Zen: frases que lo encienden o apagan (9 idiomas) y el tiempo que se dice con ellas.
import test from 'node:test';
import assert from 'node:assert/strict';

// native.js installs its bridge on window; the parser itself is pure, so a tiny
// browser stub keeps this regression test runnable in CI without an emulator.
globalThis.window = { __capri: { emit() {} } };
const { ZEN_ASK, ZEN_OFF_ASK, zenMinutesFrom } = await import('../../app/src/main/assets/android/zen.js');

test('zen: se enciende con sus frases en los 9 idiomas', () => {
  for (const phrase of [
    'modo zen', 'modo concentración', 'modo enfoque',
    'focus mode', 'zen mode', 'concentration mode',
    'mode zen', 'modo concentração', 'режим дзен', 'дзен-режим',
    'chế độ zen', 'chế độ tập trung', '禅モード', '集中モード',
    'Zen-Modus', 'Konzentrationsmodus', 'modalità zen', 'modalità concentrazione',
  ]) {
    assert.equal(ZEN_ASK.test(phrase), true, phrase);
  }
});

test('zen: "apaga el modo zen" es apagar, no encender', () => {
  for (const phrase of ['apaga el modo zen', 'desactiva modo concentración', 'turn off zen mode', 'arrête le mode zen', 'выключи дзен-режим', 'tắt chế độ zen', 'ausschalten Zen-Modus', 'spegni la modalità zen']) {
    assert.equal(ZEN_ASK.test(phrase) && ZEN_OFF_ASK.test(phrase), true, phrase);
  }
  assert.equal(ZEN_OFF_ASK.test('modo zen 30 minutos'), false);
});

test('zen: frases que no son del modo zen no lo activan', () => {
  for (const phrase of ['modo sueño', 'buenos días', 'me siento zen hoy', 'modo lectura']) {
    assert.equal(ZEN_ASK.test(phrase), false, phrase);
  }
});

test('zen: el tiempo se lee en horas y minutos, y sin tiempo es 0 (hasta apagarlo)', () => {
  assert.equal(zenMinutesFrom('modo zen 30 minutos'), 30);
  assert.equal(zenMinutesFrom('modo zen 1 hora'), 60);
  assert.equal(zenMinutesFrom('modo zen 2 horas'), 120);
  assert.equal(zenMinutesFrom('modo zen 2h'), 120);
  assert.equal(zenMinutesFrom('focus mode for 45 minutes'), 45);
  assert.equal(zenMinutesFrom('modo concentración media hora'), 30);
  assert.equal(zenMinutesFrom('modo zen'), 0);
});

test('zen: el tiempo se acota a 1..720 minutos', () => {
  assert.equal(zenMinutesFrom('modo zen 20 horas'), 720);
  assert.equal(zenMinutesFrom('modo zen 10 horas'), 600);
  assert.equal(zenMinutesFrom('modo zen 0 minutos'), 1);
});
