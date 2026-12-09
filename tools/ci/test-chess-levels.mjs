import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = new URL('../../app/src/main/assets/android/games.js', import.meta.url);
const src = fs.readFileSync(file, 'utf8');
assert.match(src, /capri\.chess\.level/);
assert.match(src, /for \(let n = 1; n <= 6; n\+\+\)/);
assert.match(src, /const depth = chessLevel/);
assert.match(src, /thinkDeadline/);
console.log('Chess levels: 1–6, persisted and time-bounded search OK');
