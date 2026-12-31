import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// (1.18) Intrusión on a small phone: the corner figure (.her-body, fixed at the bottom right) covered the last row of the board and
// the buffer; while the game is on screen the figure steps out (her portrait at the top still reacts).
test('Intrusión: la figura de la esquina se quita mientras el juego está en pantalla', () => {
  const html = fs.readFileSync(new URL('../../app/src/main/assets/android/games.html', import.meta.url), 'utf8');
  assert.match(html, /body:has\(\.breach\) \.her-body\s*\{\s*display:\s*none/);
});
