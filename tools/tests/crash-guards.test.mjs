// node --test tools/tests/  (1.18.3) Guards for crashes that already reached users. The Kotlin tests check the helper
// (clampCursor, OffMain); these check that the helper is still USED where the crash was, so putting the old line back fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../app/src/main/java/io/github/emmanuelquintana/capri/', import.meta.url).pathname;
const read = (f) => readFileSync(join(root, f), 'utf8');
const kt = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? kt(p) : p.endsWith('.kt') ? [p] : [];
});

test('«Pegar» puts the cursor with clampCursor, never at the length of the pasted text (IndexOutOfBounds in fields with a limit)', () => {
  const ui = read('Ui.kt');
  const paste = ui.slice(ui.indexOf('ai_paste_none'));
  assert.match(paste.slice(0, 600), /setSelection\(clampCursor\(/);
  assert.doesNotMatch(paste.slice(0, 600), /setSelection\(text\.length\)/);
});

test('no field that gets text from outside (clipboard, a variable) sets the cursor from that text\'s length', () => {
  for (const f of kt(root)) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\.setText\((\w+)\)[;\s]+\w*\.?setSelection\(\1\.length\)/g)) {
      // allowed only for short fixed words (chips); anything else must go through clampCursor
      assert.fail(`${f}: setSelection(${m[1]}.length) after setText(${m[1]}) — use clampCursor(${m[1]}.length, field.text.length)`);
    }
  }
});

test('EngineCache.releaseAll goes through OffMain (onTrimMemory runs on the main thread: ANR)', () => {
  const src = read('ears2/EngineCache.kt');
  const a = src.indexOf('fun releaseAll()');
  const fn = src.slice(a, src.indexOf('private fun releaseNow'));
  assert.match(fn, /OffMain\.run\(/);
  assert.doesNotMatch(fn, /synchronized\(lock\)/);
});
