// (1.16.0) realMode: her words talk as someone next to you, never about a screen; the honesty rule stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REAL_HONESTY, REAL_LOOK_PROMPT, lookPrompt, realPlaceLines } from '../../app/src/main/assets/capri/src/renderer/js/real-mode.js';

test('realMode: el prompt de la mirada no nombra la pantalla', () => {
  assert.doesNotMatch(REAL_LOOK_PROMPT, /screen|pantalla|écran|tela|экран/i);
  assert.match(REAL_LOOK_PROMPT, /in front of you/);
});

test('realMode: sin el modo, el prompt de la mirada queda igual', () => {
  const base = 'base prompt';
  assert.equal(lookPrompt(false, base), base);
  assert.equal(lookPrompt(true, base), REAL_LOOK_PROMPT);
  assert.equal(lookPrompt(undefined, base), base);
});

test('realMode: la presencia no dice pantalla salvo para prohibirla', () => {
  const lines = realPlaceLines({ watching: false });
  assert.match(lines[0], /physically next to the user/);
  assert.match(lines[1], /right there with them/);
  const withAssistant = realPlaceLines({ watching: true, assistant: 'Claude Code' }).join(' ');
  assert.match(withAssistant, /Claude Code/);
});

test('realMode: sigue la regla de honestidad: si preguntan en serio, dice que es una IA', () => {
  assert.match(REAL_HONESTY, /AI/);
  assert.match(REAL_HONESTY, /sincerely/);
  assert.match(REAL_HONESTY, /say it once, briefly/);
});
