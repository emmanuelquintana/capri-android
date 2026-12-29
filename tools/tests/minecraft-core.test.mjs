// node --test tools/tests/   (Capri makes a Minecraft addon from a sentence: what minecraft-core.js understands)
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import zlib from 'node:zlib';
import {
  parse, promptFor, repairPrompt, extract, validate, build, toBase64, safeName, unzipList, SHAPES, drawShape, shapeFor, colorFor,
} from '../../app/src/main/assets/android/minecraft-core.js';

// [language, what the child wrote, what it must mean (null = not a Minecraft addon request)]
const ASKED = [
  // ---- español
  ['es', 'hazme un addon de Minecraft con una espada de fuego', { kind: 'addon', idea: 'espada de fuego' }],
  ['es', 'crea un addon de minecraft', { kind: 'addon', idea: '' }],
  ['es', 'genera un mod de minecraft con un cerdo volador', { kind: 'addon', idea: 'cerdo volador' }],
  ['es', 'quiero un complemento de minecraft con un dragón', { kind: 'addon', idea: 'dragón' }],
  ['es', 'haz un paquete de texturas de minecraft azul', { kind: 'pack', idea: 'azul' }],
  ['es', 'hacer un addon para minecraft con botas que saltan', { kind: 'addon', idea: 'botas que saltan' }],
  // ---- english
  ['en', 'make me a minecraft addon with a fire sword', { kind: 'addon', idea: 'fire sword' }],
  ['en', 'build a minecraft addon', { kind: 'addon', idea: '' }],
  ['en', 'create a minecraft mod that gives wings', { kind: 'addon', idea: 'that gives wings' }],
  ['en', 'I want a minecraft texture pack with pink pigs', { kind: 'pack', idea: 'pink pigs' }],
  ['en', 'generate an add-on for minecraft with a magic wand', { kind: 'addon', idea: 'magic wand' }],
  // ---- français
  ['fr', 'crée un addon minecraft avec une épée de feu', { kind: 'addon', idea: 'épée de feu' }],
  ['fr', 'fais-moi un mod minecraft avec des ailes', { kind: 'addon', idea: 'ailes' }],
  ['fr', 'je veux un pack de ressources minecraft rose', { kind: 'pack', idea: 'rose' }],
  // ---- português
  ['pt', 'cria um addon de minecraft com um cachorro voador', { kind: 'addon', idea: 'cachorro voador' }],
  ['pt', 'faz um pacote de texturas de minecraft rosa', { kind: 'pack', idea: 'rosa' }],
  ['pt', 'quero um mod de minecraft com uma espada de gelo', { kind: 'addon', idea: 'espada de gelo' }],
  // ---- русский
  ['ru', 'создай аддон для майнкрафт с мечом огня', { kind: 'addon' }],
  ['ru', 'сделай мод майнкрафт с летающей свиньёй', { kind: 'addon' }],
  ['ru', 'создай текстур-пак майнкрафт с розовыми свиньями', { kind: 'pack' }],
  // ---- tiếng Việt
  ['vi', 'tạo addon minecraft có kiếm lửa', { kind: 'addon', idea: 'kiếm lửa' }],
  ['vi', 'làm cho tôi một mod minecraft bay được', { kind: 'addon' }],
  // ---- 日本語
  ['ja', 'マイクラのアドオンを作って、炎の剣を', { kind: 'addon', idea: '炎の剣' }],
  ['ja', 'MODを作って', { kind: 'addon', idea: '' }],
  ['ja', 'マインクラフトのアドオンを作成して', { kind: 'addon', idea: '' }],
  // ---- Deutsch
  ['de', 'erstelle ein Minecraft Addon mit einem Feuerschwert', { kind: 'addon', idea: 'Feuerschwert' }],
  ['de', 'mach mir ein Minecraft-Addon mit einem Drachen', { kind: 'addon', idea: 'Drachen' }],
  ['de', 'baue ein Minecraft Texturpaket mit blauen Schafen', { kind: 'pack', idea: 'blauen Schafen' }],
  // ---- italiano
  ['it', 'crea un addon di minecraft con una spada di fuoco', { kind: 'addon', idea: 'spada di fuoco' }],
  ['it', 'fammi un mod di minecraft che vola', { kind: 'addon', idea: 'che vola' }],
  ['it', 'voglio un pacchetto di texture di minecraft rosa', { kind: 'pack', idea: 'rosa' }],
  // ---- NOT a request for an addon: must pass to the rest of Capri
  ['es', 'juego minecraft', null],
  ['es', 'qué es un addon', null],
  ['es', 'quiero jugar minecraft', null],
  ['es', 'hazme un sándwich', null],
  ['es', 'me encanta minecraft', null],
  ['en', 'what is a minecraft addon', null],
  ['en', 'I want to play minecraft', null],
  ['en', 'play some music', null],
  ['en', 'make me a sandwich', null],
  ['fr', 'quelle heure est-il', null],
  ['pt', 'eu jogo minecraft', null],
  ['ru', 'поиграем в майнкрафт', null],
  ['ru', 'что такое аддон', null],
  ['vi', 'chơi minecraft không', null],
  ['ja', 'マイクラで遊びたい', null],
  ['de', 'ich spiele Minecraft', null],
  ['it', 'gioco a minecraft', null],
  ['it', 'che ore sono', null],
  ['es', '', null],
];

test('what she understands as an addon request, in 9 languages', () => {
  assert.ok(ASKED.length >= 40, 'at least 40 sentences');
  const bad = [];
  for (const [lang, text, want] of ASKED) {
    const got = parse(text, lang);
    if (want === null) { if (got) bad.push(`[${lang}] "${text}": should be null, got ${JSON.stringify(got)}`); continue; }
    if (!got) { bad.push(`[${lang}] "${text}": not understood`); continue; }
    if (got.kind !== want.kind) bad.push(`[${lang}] "${text}": kind ${got.kind}, wanted ${want.kind}`);
    if ('idea' in want && got.idea !== want.idea) bad.push(`[${lang}] "${text}": idea "${got.idea}", wanted "${want.idea}"`);
    if (!('idea' in want) && !got.idea) bad.push(`[${lang}] "${text}": idea empty`);
  }
  assert.deepEqual(bad, []);
});

test('the words of the request are not taken for the idea', () => {
  assert.equal(parse('hazme un addon de minecraft', 'es').idea, '');
  assert.equal(parse('MOD minecraft', 'en'), null, 'a bare addon word with no creation verb');
  assert.equal(parse('make a modern thing', 'en'), null, '"mod" is not inside "modern"');
  assert.equal(parse('crea un modelo bonito', 'es'), null, '"mod" is not inside "modelo"');
  assert.equal(parse('', 'es'), null);
  assert.equal(parse(null, 'es'), null);
});

// ---------------------------------------------------------------------------------------------------------------
// the prompts and the answer

test('the prompt asks for JSON only, in the player language', () => {
  const msgs = promptFor('espada de fuego', 'es');
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, 'system');
  assert.equal(msgs[1].role, 'user');
  assert.match(msgs[0].content, /ONE JSON object/);
  assert.match(msgs[0].content, /capri:/);
  assert.match(msgs[0].content, /Spanish/);
  assert.match(msgs[1].content, /espada de fuego/);
  assert.match(promptFor('', 'ja')[1].content, /Build this addon/);
});

test('the repair prompt lists the problems and carries the old answer', () => {
  const msgs = repairPrompt('{"name":"x"', ['name must be 1-40 characters', 'BP/items/a.json: missing format_version']);
  assert.equal(msgs[1].role, 'user');
  assert.match(msgs[1].content, /- name must be 1-40 characters/);
  assert.match(msgs[1].content, /missing format_version/);
  assert.match(msgs[1].content, /\{"name":"x"/);
});

test('extract reads the JSON out of an answer', () => {
  assert.deepEqual(extract('{"name":"A","files":{}}'), { name: 'A', files: {} });
  assert.deepEqual(extract('Here it is:\n```json\n{"name":"B"}\n```\nEnjoy!'), { name: 'B' });
  assert.deepEqual(extract('```\n{"name":"C"}\n```'), { name: 'C' });
  assert.deepEqual(extract('sure {"name":"D",} thanks'), { name: 'D' }, 'trailing comma');
  assert.deepEqual(extract('text {"name":"E","files":{"BP/x.json":{}}} more text'), { name: 'E', files: { 'BP/x.json': {} } });
  assert.equal(extract('no json here'), null);
  assert.equal(extract('[1,2,3]'), null, 'an array is not the addon');
  assert.equal(extract(42), null);
  assert.deepEqual(extract({ name: 'F' }), { name: 'F' });
});

// ---------------------------------------------------------------------------------------------------------------
// the addon the AI writes

const FIRE_SWORD = {
  name: 'Fire Sword',
  description: 'A sword that sets things on fire',
  rp: true,
  files: {
    'BP/items/fire_sword.json': {
      format_version: '1.21.0',
      'minecraft:item': {
        description: { identifier: 'capri:fire_sword' },
        components: { 'minecraft:max_stack_size': 1, 'minecraft:damage': 8, 'minecraft:icon': { texture: 'fire_sword' } },
      },
    },
    'RP/textures/items/fire_sword.png': { png: { color: '#ff8800' } },
    'RP/textures/item_texture.json': { format_version: '1.10.0', texture_data: { fire_sword: { textures: 'textures/items/fire_sword' } } },
    'RP/texts/en_US.lang': 'item.capri:fire_sword.name=Fire Sword\n',
  },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const withFile = (path, value) => { const s = clone(FIRE_SWORD); s.files[path] = value; return s; };

test('a good addon validates and keeps its files', () => {
  const v = validate(FIRE_SWORD);
  assert.equal(v.ok, true, v.errors.join('; '));
  assert.deepEqual(v.errors, []);
  assert.equal(v.spec.name, 'Fire Sword');
  assert.equal(v.spec.rp, true);
  assert.equal(Object.keys(v.spec.files).length, 4);
  assert.equal(validate(JSON.stringify(FIRE_SWORD)).ok, true, 'a string is read too');
});

test('validate catches each class of error', () => {
  const cases = [
    ['not an object', [1, 2]],
    ['name missing', { ...clone(FIRE_SWORD), name: '' }],
    ['name too long', { ...clone(FIRE_SWORD), name: 'x'.repeat(41) }],
    ['files missing', { name: 'A' }],
    ['no files', { name: 'A', files: {} }],
    ['path without BP/RP', withFile('items/x.json', { format_version: '1.21.0' })],
    ['path with ..', withFile('BP/../x.json', { format_version: '1.21.0' })],
    ['path with backslash', withFile('BP\\items\\x.json', { format_version: '1.21.0' })],
    ['absolute path', withFile('/BP/items/x.json', { format_version: '1.21.0' })],
    ['folder not allowed', withFile('BP/ui/x.json', { format_version: '1.21.0' })],
    ['extension not allowed', withFile('BP/items/x.exe', 'nope')],
    ['json that does not parse', withFile('BP/items/bad.json', '{nope')],
    ['json without format_version', withFile('BP/items/nofv.json', { 'minecraft:item': {} })],
    ['identifier without capri:', withFile('BP/blocks/b.json', { format_version: '1.21.0', 'minecraft:block': { description: { identifier: 'sword' } } })],
    ['png without color or rows', withFile('RP/textures/items/p.png', { png: {} })],
    ['png color not hex', withFile('RP/textures/items/p.png', { png: { color: 'red' } })],
    ['png rows wrong count', withFile('RP/textures/items/p.png', { png: { rows: Array(15).fill('a'.repeat(15)), palette: { a: '#000000' } } })],
    ['png rows not square', withFile('RP/textures/items/p.png', { png: { rows: Array(16).fill('a'.repeat(15)), palette: { a: '#000000' } } })],
    ['png char not in palette', withFile('RP/textures/items/p.png', { png: { rows: Array(16).fill('abcdefghijklmnop'), palette: { a: '#000000' } } })],
    ['lang as an object', withFile('RP/texts/x.lang', { a: 1 })],
    ['too many files', (() => { const s = clone(FIRE_SWORD); for (let i = 0; i < 40; i++) s.files[`BP/texts/f${i}.lang`] = 'x'; return s; })()],
    ['bigger than 400 KB', withFile('BP/texts/big.lang', 'x'.repeat(420 * 1024))],
  ];
  for (const [label, spec] of cases) {
    const v = validate(spec);
    assert.equal(v.ok, false, `${label} should fail`);
    assert.ok(v.errors.length >= 1, `${label} has an error message`);
  }
});

test('validate warns and drops what it should not keep', () => {
  const s = withFile('BP/manifest.json', { format_version: 2 });
  const v = validate(s);
  assert.equal(v.ok, true);
  assert.equal(v.spec.files['BP/manifest.json'], undefined, 'the AI manifest is dropped');
  assert.ok(v.warnings.some((w) => /manifest/.test(w)));
  const minecraftId = validate(withFile('BP/items/redef.json', { format_version: '1.21.0', 'minecraft:item': { description: { identifier: 'minecraft:apple' } } }));
  assert.equal(minecraftId.ok, true, 'redefining a minecraft: item is only a warning');
  assert.ok(minecraftId.warnings.some((w) => /redefines minecraft:apple/.test(w)));
  const onlyRp = validate({ name: 'Pics', files: { 'RP/textures/items/a.png': { png: { color: '#00ff00' } } } });
  assert.equal(onlyRp.ok, true);
  assert.equal(onlyRp.spec.rp, true);
  const json = validate({ name: 'Str', files: { 'BP/items/s.json': JSON.stringify({ format_version: '1.21.0' }) } });
  assert.equal(json.ok, true, 'a JSON file given as text is read');
  assert.equal(validate({ name: 'Pix', files: { 'RP/textures/items/a.png': { png: { rows: Array(16).fill('.a'.repeat(8)), palette: { a: '#00ff00aa' } } } } }).ok, true, 'pixel art with transparency');
});

// ---------------------------------------------------------------------------------------------------------------
// the zip Minecraft imports

const SEED = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// the entries of a stored zip: name -> bytes
function readZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = {};
  for (const { name } of unzipList(bytes)) {
    const idx = findCentral(bytes, name);
    const local = dv.getUint32(idx + 42, true);
    const n = dv.getUint16(local + 26, true);
    const x = dv.getUint16(local + 28, true);
    const size = dv.getUint32(local + 18, true);
    const start = local + 30 + n + x;
    out[name] = bytes.subarray(start, start + size);
  }
  return out;
}
function findCentral(bytes, name) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const enc = new TextEncoder().encode(name);
  for (let i = 0; i + 46 <= bytes.length; i++) {
    if (dv.getUint32(i, true) !== 0x02014b50) continue;
    const n = dv.getUint16(i + 28, true);
    if (n !== enc.length) continue;
    if (enc.every((b, k) => bytes[i + 46 + k] === b)) return i;
  }
  throw new Error(`no entry ${name}`);
}
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('build makes a .mcaddon with a BP and an RP folder', () => {
  const b = build(FIRE_SWORD, { rand: SEED(7), now: Date.UTC(2026, 11, 9, 12) });
  assert.equal(b.ok, true, (b.errors || []).join('; '));
  assert.equal(b.ext, 'mcaddon');
  assert.equal(b.file, 'Fire Sword.mcaddon');
  assert.deepEqual(b.packs, ['BP', 'RP']);
  assert.equal(b.count, 5, 'the four files plus languages.json');
  assert.ok(b.bytes instanceof Uint8Array);
  const names = unzipList(b.bytes).map((e) => e.name).sort();
  assert.deepEqual(names, [
    'Fire Sword BP/items/fire_sword.json',
    'Fire Sword BP/manifest.json',
    'Fire Sword BP/pack_icon.png',
    'Fire Sword RP/manifest.json',
    'Fire Sword RP/pack_icon.png',
    'Fire Sword RP/texts/en_US.lang',
    'Fire Sword RP/texts/languages.json',
    'Fire Sword RP/textures/item_texture.json',
    'Fire Sword RP/textures/items/fire_sword.png',
  ].sort());
});

test('the manifests are ours, parseable, with v4 uuids and BP depending on RP', () => {
  const b = build(FIRE_SWORD, { rand: SEED(7) });
  const z = readZip(b.bytes);
  const bp = JSON.parse(new TextDecoder().decode(z['Fire Sword BP/manifest.json']));
  const rp = JSON.parse(new TextDecoder().decode(z['Fire Sword RP/manifest.json']));
  assert.equal(bp.format_version, 2);
  assert.equal(rp.format_version, 2);
  assert.equal(bp.header.name, 'Fire Sword');
  assert.deepEqual(bp.header.version, [1, 0, 0]);
  assert.deepEqual(bp.header.min_engine_version, [1, 21, 0]);
  assert.equal(bp.modules[0].type, 'data');
  assert.equal(rp.modules[0].type, 'resources');
  assert.match(bp.header.uuid, UUID4);
  assert.match(rp.header.uuid, UUID4);
  assert.match(bp.modules[0].uuid, UUID4);
  assert.match(rp.modules[0].uuid, UUID4);
  assert.equal(bp.dependencies[0].uuid, rp.header.uuid, 'BP depends on the RP header');
  assert.equal(rp.dependencies, undefined);
  assert.equal(new Set([bp.header.uuid, rp.header.uuid, bp.modules[0].uuid, rp.modules[0].uuid]).size, 4, 'all uuids differ');
});

test('a single pack is a .mcpack with manifest.json at the root', () => {
  const only = { name: 'Only Behavior', files: { 'BP/functions/hello.mcfunction': 'say hi' } };
  const b = build(only, { rand: SEED(3) });
  assert.equal(b.ok, true);
  assert.equal(b.ext, 'mcpack');
  assert.equal(b.file, 'Only Behavior.mcpack');
  assert.deepEqual(b.packs, ['BP']);
  const names = unzipList(b.bytes).map((e) => e.name).sort();
  assert.deepEqual(names, ['functions/hello.mcfunction', 'manifest.json', 'pack_icon.png']);
  const m = JSON.parse(new TextDecoder().decode(readZip(b.bytes)['manifest.json']));
  assert.equal(m.dependencies, undefined, 'no RP, no dependency');
  assert.equal(m.modules[0].type, 'data');
  const rpOnly = build({ name: 'Pics', files: { 'RP/textures/items/a.png': { png: { color: '#00ff00' } } } }, { rand: SEED(5) });
  assert.equal(rpOnly.ext, 'mcpack');
  assert.deepEqual(rpOnly.packs, ['RP']);
  assert.equal(build({ name: 'Bad', files: { 'items/x.json': {} } }).ok, false);
});

test('the PNG is a real 16x16 image with a valid CRC and the color we asked for', () => {
  const b = build(withFile('RP/textures/misc/flat.png', { png: { color: '#ff8800' } }), { rand: SEED(9) });
  const png = readZip(b.bytes)['Fire Sword RP/textures/misc/flat.png'];
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG signature');
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  assert.equal(dv.getUint32(8), 13, 'IHDR length');
  assert.equal(new TextDecoder().decode(png.subarray(12, 16)), 'IHDR');
  assert.equal(dv.getUint32(16), 16, 'width');
  assert.equal(dv.getUint32(20), 16, 'height');
  assert.equal(png[24], 8, 'bit depth');
  assert.equal(png[25], 6, 'RGBA');
  const crcIhdr = dv.getUint32(29);
  assert.equal(crcOf(png.subarray(12, 29)), crcIhdr, 'IHDR crc');
  const idatLen = dv.getUint32(33);
  assert.equal(new TextDecoder().decode(png.subarray(37, 41)), 'IDAT');
  const raw = zlib.inflateSync(png.subarray(41, 41 + idatLen));
  assert.equal(raw.length, 16 * (1 + 16 * 4), 'one filter byte and 16 RGBA pixels per row');
  assert.deepEqual([...raw.subarray(1, 5)], [0xff, 0x88, 0x00, 0xff], 'first pixel is #ff8800, opaque');
  assert.equal(crcOf(png.subarray(37, 41 + idatLen)), dv.getUint32(41 + idatLen), 'IDAT crc');
});

test('pixel art: palette letters and transparent dots', () => {
  const rows = Array.from({ length: 16 }, (_, y) => (y < 8 ? 'a'.repeat(16) : '.'.repeat(16)));
  const b = build({ name: 'Art', files: { 'RP/textures/items/art.png': { png: { rows, palette: { a: '#102030' } } } } }, { rand: SEED(1) });
  const png = readZip(b.bytes)['textures/items/art.png']; // resource-only: .mcpack, no folder
  const idat = new DataView(png.buffer, png.byteOffset, png.byteLength).getUint32(33);
  const raw = zlib.inflateSync(png.subarray(41, 41 + idat));
  assert.deepEqual([...raw.subarray(1, 5)], [0x10, 0x20, 0x30, 0xff], 'palette color');
  const bottom = 1 + 8 * (1 + 64) + 1;
  assert.deepEqual([...raw.subarray(bottom, bottom + 4)], [0, 0, 0, 0], 'transparent dot');
});

test('the same seed gives the same bytes; another seed other uuids', () => {
  const a = build(FIRE_SWORD, { rand: SEED(42), now: 0 });
  const b = build(FIRE_SWORD, { rand: SEED(42), now: 0 });
  const c = build(FIRE_SWORD, { rand: SEED(43), now: 0 });
  assert.deepEqual(a.bytes, b.bytes);
  assert.notDeepEqual(a.bytes, c.bytes);
});

test('build refuses what validate refuses', () => {
  const r = build(withFile('BP/items/x.json', 'not json'));
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 1);
});

test('toBase64 gives back the same bytes, and safeName a usable file name', () => {
  const b = build(FIRE_SWORD, { rand: SEED(2) }).bytes;
  assert.deepEqual(new Uint8Array(Buffer.from(toBase64(b), 'base64')), b);
  const big = new Uint8Array(200000).map((_, i) => i & 255);
  assert.deepEqual(new Uint8Array(Buffer.from(toBase64(big), 'base64')), big, 'chunked for big input');
  assert.equal(safeName('Fire: Sword/1?'), 'Fire_ Sword_1_');
  assert.equal(safeName('  ..  '), 'Capri addon');
  assert.equal(safeName('a'.repeat(100)).length, 60);
  assert.ok(!/[\\/:*?"<>|]/.test(safeName('x\\y:z*')));
});

test('unzip -t accepts the zip (skipped when unzip is missing)', (t) => {
  const probe = spawnSync('unzip', ['-v'], { encoding: 'utf8' });
  if (probe.error) { t.skip('unzip is not installed'); return; }
  const b = build(FIRE_SWORD, { rand: SEED(11) });
  const dir = mkdtempSync(join(tmpdir(), 'capri-mc-'));
  const file = join(dir, b.file);
  writeFileSync(file, b.bytes);
  const r = spawnSync('unzip', ['-t', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /No errors detected/);
});

// independent CRC-32 for the PNG check
function crcOf(bytes) {
  let c = 0xffffffff;
  for (const x of bytes) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

// ---------------------------------------------------------------------------------------------------------------
// 1.16: items that really show up (icon, texture, menu, name), drawn art, cross checks

const read = (b, name) => JSON.parse(new TextDecoder().decode(readZip(b.bytes)[name]));
const bare = (id, extra = {}) => ({ format_version: '1.21.0', 'minecraft:item': { description: { identifier: id }, components: extra } });

test('a bare item gets its icon, texture sheet, picture, menu place and name', () => {
  const b = build({ name: 'Fire Sword', files: { 'BP/items/fire_sword.json': bare('capri:fire_sword') } }, { rand: SEED(1), idea: 'espada de fuego' });
  assert.equal(b.ok, true, (b.errors || []).join('; '));
  assert.equal(b.ext, 'mcaddon');
  const item = read(b, 'Fire Sword BP/items/fire_sword.json')['minecraft:item'];
  assert.equal(item.components['minecraft:icon'], 'fire_sword');
  assert.deepEqual(item.description.menu_category, { category: 'equipment', group: 'itemGroup.name.sword' });
  assert.equal(item.components['minecraft:damage'], 7);
  assert.equal(item.components['minecraft:hand_equipped'], true);
  const sheet = read(b, 'Fire Sword RP/textures/item_texture.json');
  assert.equal(sheet.texture_data.fire_sword.textures, 'textures/items/fire_sword');
  assert.equal(sheet.texture_name, 'atlas.items');
  const names = unzipList(b.bytes).map((e) => e.name);
  assert.ok(names.includes('Fire Sword RP/textures/items/fire_sword.png'), 'the picture was drawn');
  assert.match(new TextDecoder().decode(readZip(b.bytes)['Fire Sword RP/texts/en_US.lang']), /^item\.capri:fire_sword=Fire Sword$/m);
  assert.ok(b.fixes.length >= 4);
});

test('the model\'s own icon and picture stay, and its sheet entry is kept', () => {
  const spec = {
    name: 'Ruby',
    files: {
      'BP/items/ruby.json': bare('capri:ruby', { 'minecraft:icon': { textures: { default: 'ruby_icon' } } }),
      'RP/textures/items/ruby_icon.png': { png: { rows: Array(16).fill('a'.repeat(16)), palette: { a: '#ff0000' } } },
    },
  };
  const b = build(spec, { rand: SEED(2) });
  const item = read(b, 'Ruby BP/items/ruby.json')['minecraft:item'];
  assert.equal(item.components['minecraft:icon'].textures.default, 'ruby_icon', 'a valid icon is kept as the model wrote it');
  const sheet = read(b, 'Ruby RP/textures/item_texture.json');
  assert.equal(sheet.texture_data.ruby_icon.textures, 'textures/items/ruby_icon');
  const png = readZip(b.bytes)['Ruby RP/textures/items/ruby_icon.png'];
  assert.ok(png.length > 100);
});

test('a flat color square on an item is redrawn as its shape', () => {
  const s = withFile('RP/textures/items/fire_sword.png', { png: { color: '#00ff00' } });
  const b = build(s, { rand: SEED(3) });
  const png = readZip(b.bytes)['Fire Sword RP/textures/items/fire_sword.png'];
  const raw = zlib.inflateSync(png.subarray(41, 41 + new DataView(png.buffer, png.byteOffset).getUint32(33)));
  assert.deepEqual([...raw.subarray(1, 5)], [0, 0, 0, 0], 'the corner is transparent: it is a sword, not a square');
  assert.ok(b.fixes.some((f) => /flat color replaced/.test(f)));
});

test('shape art: every shape renders, with an outline, and bad shapes are refused', () => {
  for (const shape of SHAPES) {
    const b = build({ name: 'S', files: { 'RP/textures/misc/a.png': { png: { shape, colors: ['#ff8800', '#ffee00'] } } } }, { rand: SEED(4) });
    assert.equal(b.ok, true, shape);
    const { rows, palette } = drawShape(shape, ['#ff8800']);
    assert.equal(rows.length, 16);
    assert.ok(rows.every((r) => r.length === 16));
    assert.ok(rows.join('').split('').every((c) => c === '.' || Object.hasOwn(palette, c)), shape);
    if (shape !== 'block') assert.ok(rows.join('').includes('o'), `${shape} has an outline`);
  }
  assert.equal(validate({ name: 'S', files: { 'RP/textures/misc/a.png': { png: { shape: 'dragon' } } } }).ok, false);
  assert.equal(validate({ name: 'S', files: { 'RP/textures/misc/a.png': { png: { shape: 'sword', colors: ['red'] } } } }).ok, false);
});

test('shapeFor and colorFor read names in several languages', () => {
  assert.equal(shapeFor('espada de fuego'), 'sword');
  assert.equal(shapeFor('Hacha de hielo'), 'axe');
  assert.equal(shapeFor('pico de diamante'), 'pickaxe');
  assert.equal(shapeFor('magic wand'), 'wand');
  assert.equal(shapeFor('manzana dorada'), 'apple');
  assert.equal(shapeFor('un cerdo volador'), null);
  assert.equal(colorFor('espada de fuego'), '#ff6a13');
  assert.equal(colorFor('ice sword'), '#5fd3f2');
  assert.match(colorFor('xyz'), /^#[0-9a-f]{6}$/);
  assert.equal(colorFor('xyz'), colorFor('xyz'), 'steady');
});

test('a bare block gets shape, look, menu, texture and name', () => {
  const block = { format_version: '1.21.0', 'minecraft:block': { description: { identifier: 'capri:ruby_block' }, components: {} } };
  const b = build({ name: 'Ruby', files: { 'BP/blocks/ruby_block.json': block } }, { rand: SEED(6), idea: 'bloque de rubí' });
  assert.equal(b.ok, true, (b.errors || []).join('; '));
  const out = read(b, 'Ruby BP/blocks/ruby_block.json')['minecraft:block'];
  assert.equal(out.components['minecraft:geometry'], 'minecraft:geometry.full_block');
  assert.equal(out.components['minecraft:material_instances']['*'].texture, 'ruby_block');
  assert.deepEqual(out.description.menu_category, { category: 'construction' });
  const terrain = read(b, 'Ruby RP/textures/terrain_texture.json');
  assert.equal(terrain.texture_data.ruby_block.textures, 'textures/blocks/ruby_block');
  assert.ok(unzipList(b.bytes).some((e) => e.name === 'Ruby RP/textures/blocks/ruby_block.png'));
  assert.match(new TextDecoder().decode(readZip(b.bytes)['Ruby RP/texts/en_US.lang']), /^tile\.capri:ruby_block=Ruby Block$/m);
});

test('recipes: the tag is added and a result nobody defined is refused', () => {
  const recipe = (result) => ({ format_version: '1.21.0', 'minecraft:recipe_shaped': { description: { identifier: 'capri:r' }, pattern: ['AA', ' A'], key: { A: { item: 'minecraft:iron_ingot' } }, result: { item: result } } });
  const bad = validate({ name: 'R', files: { 'BP/recipes/r.json': recipe('capri:ghost') } });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /capri:ghost/.test(e)));
  const good = build({ name: 'R', files: { 'BP/items/axe.json': bare('capri:axe'), 'BP/recipes/r.json': recipe('capri:axe') } }, { rand: SEED(8) });
  assert.equal(good.ok, true, (good.errors || []).join('; '));
  assert.deepEqual(read(good, 'R BP/recipes/r.json')['minecraft:recipe_shaped'].tags, ['crafting_table']);
  const badKey = validate({ name: 'R', files: { 'BP/recipes/r.json': { format_version: '1.21.0', 'minecraft:recipe_shaped': { pattern: ['AB'], key: { A: { item: 'minecraft:stick' } }, result: { item: 'minecraft:apple' } } } } });
  assert.ok(badKey.errors.some((e) => /letter "B"/.test(e)));
});

test('the prompt teaches the shape art and the icon form', () => {
  const sys = promptFor('x', 'en')[0].content;
  assert.match(sys, /"shape"/);
  assert.match(sys, /minecraft:icon/);
});

test('the example in the prompt is itself a valid addon that builds', () => {
  const sys = promptFor('x', 'en')[0].content;
  const example = sys.slice(sys.indexOf('follow this structure): ') + 'follow this structure): '.length);
  const v = validate(example);
  assert.equal(v.ok, true, v.errors.join('; '));
  const b = build(example, { rand: SEED(1) });
  assert.equal(b.ok, true);
  assert.deepEqual(b.fixes, [], 'nothing left to fix in the model answer');
});

// Emma 2026-12-29: a pack without pack_icon.png shows as a magenta/black square in Minecraft
test('every pack has a pack_icon.png', async () => {
  const { build, unzipList } = await import('../../app/src/main/assets/android/minecraft-core.js');
  const spec = { name: 'Armas de Jinx', description: 'x', files: {
    'BP/items/zap.json': { format_version: '1.21.0', 'minecraft:item': { description: { identifier: 'capri:zap' }, components: {} } },
    'RP/textures/items/zap.png': { png: { shape: 'wand', colors: ['#ff00aa', '#ffffff'] } },
  } };
  const b = build(spec, { idea: 'pistola' });
  assert.ok(b.ok, JSON.stringify(b.errors));
  const names = unzipList(b.bytes).map((e) => e.name);
  assert.ok(names.some((n) => n.endsWith('RP/pack_icon.png')), names.join());
  assert.ok(names.some((n) => n.endsWith('BP/pack_icon.png')), names.join());
});
