// Modo foco de las actividades (focus.js, Agenda.kt): pregunta si hay un bloque de foco al empezar y sigue
// los avisos «focus:set» de Agenda.kt. Mientras está encendido, Capri no habla sola (moods, voces, charlas).
import test from 'node:test';
import assert from 'node:assert/strict';

// native.js installs its bridge on window; this stub records what the page asks Kotlin.
const sent = [];
globalThis.window = { __capri: { emit() {} } };
window.CapriNative = { invoke(id, method, json) { sent.push({ id, method, json }); } };
const { focusMode } = await import('../../app/src/main/assets/android/focus.js');

const tick = () => new Promise((r) => setTimeout(r, 0));

test('focus: al empezar pregunta focus:state y cree lo que responde', async () => {
  const f = focusMode();
  assert.equal(f.on(), false, 'quiet is off until Kotlin says so');
  const asked = sent.find((s) => s.method === 'focus:state');
  assert.ok(asked, 'asks focus:state as the page starts');
  window.__capri.reply(asked.id, true, JSON.stringify({ on: true }));
  await tick();
  assert.equal(f.on(), true);
});

test('focus: sigue los avisos focus:set (bloque de foco, descanso, fin)', () => {
  const f = focusMode();
  window.__capri.emit('focus:set', JSON.stringify({ on: true }));
  assert.equal(f.on(), true);
  window.__capri.emit('focus:set', JSON.stringify({ on: false }));
  assert.equal(f.on(), false);
});
