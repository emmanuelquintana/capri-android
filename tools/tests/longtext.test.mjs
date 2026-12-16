// node --test tools/tests/   (long messages and files: limits, parts, the history's room, the text of a file)
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, clip, storedText, fitHistory, parsePart, PartBuffer, decodeText, RECEIVED, TOO_BIG, cleanKeepingCode } from '../../app/src/main/assets/android/longtext.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

test('the limits are the ones the chat promises', () => {
  assert.equal(LIMITS.INPUT_MAX, 210000);
  assert.ok(LIMITS.INPUT_MAX > LIMITS.DOC_MAX, 'a whole document fits in one message');
  assert.equal(LIMITS.COUNT_FROM, 2000);
  assert.equal(LIMITS.DOC_MAX, 200000);
  assert.ok(LIMITS.DOC_BYTES_MAX >= LIMITS.DOC_MAX * 4, 'enough bytes for DOC_MAX letters of UTF-8');
});

test('clip keeps the start and says when it cut', () => {
  assert.deepEqual(clip('abc', 5), { text: 'abc', cut: false });
  assert.deepEqual(clip('abcdef', 4), { text: 'abcd', cut: true });
  assert.deepEqual(clip('', 4), { text: '', cut: false });
});

test('clip never leaves half of a surrogate pair', () => {
  const s = 'ab😀cd'; // the emoji is two UTF-16 units: 2, 3
  const r = clip(s, 3); // would end on the high surrogate
  assert.equal(r.text, 'ab');
  assert.equal(r.cut, true);
});

test('storedText keeps short texts whole and trims long ones with a note', () => {
  assert.equal(storedText('hola'), 'hola');
  const long = 'x'.repeat(LIMITS.STORED_MAX * 3);
  const kept = storedText(long);
  assert.ok(kept.startsWith('x'.repeat(LIMITS.STORED_MAX)));
  assert.ok(kept.length < long.length);
  assert.match(kept, /trimmed in this history/);
});

test('fitHistory keeps the newest messages whole, within the budget', () => {
  const h = [
    { role: 'user', content: 'a'.repeat(40) },
    { role: 'assistant', content: 'b'.repeat(40) },
    { role: 'user', content: 'c'.repeat(40) },
  ];
  assert.deepEqual(fitHistory(h, 100).map((m) => m.content[0]), ['b', 'c']); // 40 + 40 fits, the first 40 would be 120
  assert.deepEqual(fitHistory(h, 1000), h);
  assert.deepEqual(fitHistory([], 10), []);
  assert.deepEqual(fitHistory(undefined, 10), []);
});

test('fitHistory never drops the message being answered, even if it alone is over the budget', () => {
  const big = { role: 'user', content: 'z'.repeat(5000) };
  const h = [{ role: 'user', content: 'old' }, big];
  const out = fitHistory(h, 100);
  assert.equal(out.length, 1);
  assert.equal(out[0], big);
});

test('a numbered part is recognised in the languages she speaks, and only as a mark', () => {
  assert.deepEqual(parsePart('Parte 2/5:\nhola que tal'), { n: 2, total: 5, body: 'hola que tal' });
  assert.deepEqual(parsePart('part 1 of 3\nfirst lines'), { n: 1, total: 3, body: 'first lines' });
  assert.deepEqual(parsePart('Partie 3/3 : fin'), { n: 3, total: 3, body: 'fin' });
  assert.deepEqual(parsePart('Часть 1/2: начало'), { n: 1, total: 2, body: 'начало' });
  assert.deepEqual(parsePart('[Teil 2/4] text'), { n: 2, total: 4, body: 'text' });
  assert.equal(parsePart('parte 1/2 del examen es fácil, ¿me ayudas?'), null, 'a sentence that starts like a mark is not one');
  assert.equal(parsePart('Parte 4/3: rota'), null, 'n above total');
  assert.equal(parsePart('Parte 1/1: solo'), null, 'a single part is no long message');
  assert.equal(parsePart('hola'), null);
  assert.equal(parsePart(''), null);
});

test('PartBuffer waits for every part, then gives the whole text in order, whatever order they came in', () => {
  const b = new PartBuffer(60000);
  const p = (n, total, body) => ({ n, total, body });
  assert.deepEqual(b.add(p(2, 3, 'segundo\n'), 0), { status: 'waiting', n: 2, total: 3, have: 1 });
  assert.deepEqual(b.add(p(1, 3, 'primero\n'), 1), { status: 'waiting', n: 1, total: 3, have: 2 });
  assert.deepEqual(b.add(p(3, 3, 'tercero'), 2), { status: 'complete', text: 'primero\nsegundo\ntercero' });
});

test('PartBuffer starts again on a new part 1, and forgets a set that stopped for too long', () => {
  const b = new PartBuffer(1000);
  b.add({ n: 1, total: 2, body: 'viejo' }, 0);
  const again = b.add({ n: 1, total: 2, body: 'nuevo' }, 10);
  assert.equal(again.status, 'waiting');
  assert.equal(again.have, 1, 'a new part 1 begins a new set');
  const late = b.add({ n: 2, total: 2, body: 'fin' }, 5000);
  assert.equal(late.status, 'waiting', 'too late: the set before is gone');
  assert.equal(late.have, 1);
});

test('decodeText reads UTF-8 with and without BOM, and a letter cut by the end of the bytes', () => {
  const enc = new TextEncoder();
  assert.deepEqual(decodeText(enc.encode('hola ñandú 😀')), { text: 'hola ñandú 😀', encoding: 'utf-8' });
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...enc.encode('con bom')]);
  assert.deepEqual(decodeText(bom), { text: 'con bom', encoding: 'utf-8' });
  const whole = enc.encode('ñ');
  const cut = new Uint8Array([...enc.encode('texto '), whole[0]]); // half of ñ at the end
  assert.equal(decodeText(cut).text, 'texto ');
  assert.equal(decodeText(cut).encoding, 'utf-8');
});

test('decodeText reads UTF-16 with a BOM, and without one', () => {
  const le = new Uint8Array([0xff, 0xfe, ...Buffer.from('hola', 'utf16le')]);
  assert.deepEqual(decodeText(le), { text: 'hola', encoding: 'utf-16le' });
  const be = new Uint8Array([0xfe, 0xff, ...Buffer.from('hola', 'utf16le').swap16()]);
  assert.deepEqual(decodeText(be), { text: 'hola', encoding: 'utf-16be' });
  const noBomLe = new Uint8Array(Buffer.from('public class Mod { }\n'.repeat(8), 'utf16le'));
  assert.equal(decodeText(noBomLe).text, 'public class Mod { }\n'.repeat(8));
  assert.equal(decodeText(noBomLe).encoding, 'utf-16le');
  const noBomBe = new Uint8Array(Buffer.from('public class Mod { }\n'.repeat(8), 'utf16le').swap16());
  assert.equal(decodeText(noBomBe).text, 'public class Mod { }\n'.repeat(8));
  assert.equal(decodeText(noBomBe).encoding, 'utf-16be');
});

test('decodeText falls back to Windows-1252 for Latin-1 bytes, and never throws', () => {
  const latin = new Uint8Array([0x63, 0x61, 0x66, 0xe9, 0x20, 0x6e, 0x69, 0xf1, 0x6f]); // "café niño"
  assert.deepEqual(decodeText(latin), { text: 'café niño', encoding: 'windows-1252' });
  assert.equal(decodeText(new Uint8Array(0)).text, '');
  assert.equal(decodeText(null).text, '');
});

test('every notice has the nine languages, with its placeholders', () => {
  for (const dict of [RECEIVED, TOO_BIG]) {
    for (const l of LANGS) assert.equal(typeof dict[l], 'string', `${l} present`);
  }
  for (const l of LANGS) {
    assert.match(RECEIVED[l], /\{i\}\/\{n\}/, `${l} received`);
    assert.match(TOO_BIG[l], /\{chars\}/, `${l} too big`);
    assert.match(TOO_BIG[l], /\{max\}/, `${l} too big max`);
  }
});

// the shared clean() takes the marks out of an answer (*, _, #, `): code must come through as it was written
const stripMarks = (t) => String(t).replace(/[*_`#]+/g, '');
test('cleanKeepingCode cleans the prose and keeps fenced code exactly', () => {
  const answer = 'Aquí tienes el **mod**:\n```java\npublic class my_mod { // # comentario\n  int a_b = 2 * 3;\n}\n```\nListo_ya.';
  const out = cleanKeepingCode(answer, stripMarks);
  assert.ok(out.includes('```java\npublic class my_mod { // # comentario\n  int a_b = 2 * 3;\n}\n```'), 'code block untouched');
  assert.ok(out.startsWith('Aquí tienes el mod:'), 'prose cleaned');
  assert.ok(out.endsWith('Listoya.'), 'prose cleaned after the block');
});
test('cleanKeepingCode with no code is the cleaner itself, and an open fence runs to the end', () => {
  assert.equal(cleanKeepingCode('**hola** _mundo_', stripMarks), 'hola mundo');
  const open = cleanKeepingCode('texto\n```py\nx_y = 1 # nota', stripMarks);
  assert.ok(open.endsWith('x_y = 1 # nota'));
});
