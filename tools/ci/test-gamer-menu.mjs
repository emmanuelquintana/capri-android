import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../../app/src/main/assets/android/', import.meta.url);
const quick = fs.readFileSync(new URL('quick.js', root), 'utf8');
const css = fs.readFileSync(new URL('android.css', root), 'utf8');
for (const key of ['optimizer', 'notepad', 'capri.gamer.note', 'gamerOptimize']) assert.match(quick, new RegExp(key.replace('.', '\\.'), 'u'));
assert.match(css, /qmenu__note/);
console.log('Gamer menu: optimizer and local notepad OK');
