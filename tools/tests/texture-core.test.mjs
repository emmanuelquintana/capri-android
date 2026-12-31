// node --test tools/tests/texture-core.test.mjs   (Capri's pixel-art textures for addons: what texture-core.js does)
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import {
  parseTexture, parseTweak, texturePrompt, textureEditPrompt, extractTexture, validateTexture, finish, recolor, shade,
  fromRgba, texturePngBytes, previewPngBytes, sheetPngBytes, encodeRgba, textureTargets, batchPrompt, parseBatch, applyTextures,
  MAX_BATCH, EXTRA_KINDS, BLOCK_KINDS, KINDS_ALL, drawKind, shiftHue, kindPrompt, kindFromAnswer, localKind, draftTexture,
} from '../../app/src/main/assets/android/texture-core.js';
import { build, validate, crossChecks, unzipList, extract, SHAPES } from '../../app/src/main/assets/android/minecraft-core.js';

// ---- helpers

// a deterministic uniform random source (xorshift32), as tests pass to build()
const SEED = (s) => {
  let x = s >>> 0 || 1;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
};

// a 16x16 grid drawn with a function (x, y, char) → chars, so every row has exactly 16 characters
const grid = (palette, draw, n = 16) => {
  const g = Array.from({ length: n }, () => Array(n).fill('.'));
  draw((x, y, c) => { if (x >= 0 && y >= 0 && x < n && y < n) g[y][x] = c; });
  return { palette, rows: g.map((r) => r.join('')) };
};

// a sword in the sample palette: an outlined blade, a fire guard and a wood handle
const SWORD = grid({ o: '#1a1a24', b: '#9aa0a6', h: '#e6e9ee', s: '#5d636b', w: '#8b5a2b', g: '#ff6a13' }, (s) => {
  for (let i = 0; i <= 9; i++) { s(10 - i, 1 + i, 'h'); s(11 - i, 1 + i, 'b'); s(12 - i, 1 + i, 's'); s(10 - i + 1, 1 + i, 'o'); }
  for (let x = 5; x <= 9; x++) { s(x, 10, 'g'); s(x - 1, 11, 'g'); }
  for (let i = 0; i <= 5; i++) { s(3 - i, 14 - i, 'w'); s(2 - i, 14 - i, 'w'); }
  s(1, 14, 'o');
});

// the sword of minecraft-core's example, drawn by the shape (the item of the addon before any texture)
const FIRE_SWORD = {
  name: 'Fire Sword',
  description: 'A sword that burns',
  rp: true,
  files: {
    'BP/items/fire_sword.json': {
      format_version: '1.21.0',
      'minecraft:item': {
        description: { identifier: 'capri:fire_sword', menu_category: { category: 'equipment', group: 'itemGroup.name.sword' } },
        components: { 'minecraft:icon': 'fire_sword', 'minecraft:max_stack_size': 1, 'minecraft:hand_equipped': true, 'minecraft:damage': 8, 'minecraft:durability': { max_durability: 300 } },
      },
    },
    'RP/textures/item_texture.json': { format_version: '1.10.0', resource_pack_name: 'capri', texture_name: 'atlas.items', texture_data: { fire_sword: { textures: 'textures/items/fire_sword' } } },
    'RP/textures/items/fire_sword.png': { png: { shape: 'sword', colors: ['#ff6a13', '#f5c518'] } },
    'RP/texts/en_US.lang': 'item.capri:fire_sword=Fire Sword',
  },
};

// decodes a PNG made by texture-core: checks the signature and every chunk's CRC, then inflates the pixels
function readPng(bytes) {
  const b = Buffer.from(bytes);
  assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
  let o = 8;
  let w = 0;
  let h = 0;
  const idat = [];
  let type = '';
  while (o < b.length) {
    const len = b.readUInt32BE(o);
    type = b.subarray(o + 4, o + 8).toString('latin1');
    const data = b.subarray(o + 8, o + 8 + len);
    assert.equal(b.readUInt32BE(o + 8 + len), zlib.crc32(b.subarray(o + 4, o + 8 + len)), `CRC of ${type}`);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); assert.equal(data[8], 8); assert.equal(data[9], 6); }
    if (type === 'IDAT') idat.push(data);
    o += 12 + len;
  }
  assert.equal(type, 'IEND');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  assert.equal(raw.length, h * (1 + w * 4), 'pixel data length');
  const pixel = (x, y) => {
    const row = y * (1 + w * 4);
    assert.equal(raw[row], 0, 'filter byte');
    const p = row + 1 + x * 4;
    return [raw[p], raw[p + 1], raw[p + 2], raw[p + 3]];
  };
  return { w, h, pixel };
}

const hex = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;

// ---- parseTexture: a texture on its own, in 9 languages

const TEXTURE_ASKS = [
  ['es', 'hazme una textura de espada de fuego', 'espada de fuego', 16],
  ['es', 'crea una textura de un bloque de rubí', 'bloque de rubí', 16],
  ['es', 'quiero una textura de escudo de hielo 32x32', 'escudo de hielo', 32],
  ['en', 'make a texture of a ruby block', 'ruby block', 16],
  ['en', 'create a texture for a magic wand 32x32', 'magic wand', 32],
  ['en', 'I want a texture of a golden apple', 'golden apple', 16],
  ['fr', 'crée une texture de potion', 'potion', 16],
  ['fr', 'fais-moi une texture de cristal 32 px', 'cristal', 32],
  ['fr', 'je veux une texture de pomme dorée', 'pomme dorée', 16],
  ['pt', 'cria uma textura de espada de gelo', 'espada de gelo', 16],
  ['pt', 'faz uma textura de cogumelo', 'cogumelo', 16],
  ['pt', 'quero uma textura de coração 32x32', 'coração', 32],
  ['ru', 'создай текстуру меча', 'меча', 16],
  ['ru', 'сделай текстуру щита 32x32', 'щита', 32],
  ['ru', 'хочу текстуру зелья', 'зелья', 16],
  ['vi', 'tạo texture kiếm lửa', 'kiếm lửa', 16],
  ['vi', 'vẽ một texture bình thuốc', 'bình thuốc', 16],
  ['vi', 'làm texture quả táo 32x32', 'quả táo', 32],
  ['ja', '炎の剣のテクスチャを作って', '炎の剣', 16],
  ['ja', 'ルビーのテクスチャを作ってください', 'ルビー', 16],
  ['ja', 'テクスチャを作って 32x32', '', 32],
  ['de', 'erstelle eine Textur von einem Schwert', 'Schwert', 16],
  ['de', 'mach eine Textur von einem Rubin 32x32', 'Rubin', 32],
  ['de', 'ich möchte eine Textur einer Feuerkugel', 'Feuerkugel', 16],
  ['it', 'crea una texture di una spada di fuoco', 'spada di fuoco', 16],
  ['it', 'fammi una texture di un rubino', 'rubino', 16],
  ['it', 'voglio una texture di una mela', 'mela', 16],
];

for (const [lang, text, idea, size] of TEXTURE_ASKS) {
  test(`parseTexture reads a texture request (${lang}): ${text}`, () => {
    const got = parseTexture(text, lang);
    assert.ok(got, 'it must be a texture request');
    assert.equal(got.size, size);
    if (idea.length && /^[\x00-\x7f]+$/.test(idea)) assert.equal(got.idea, idea);
    else assert.ok(got.idea.includes(idea) || idea === '', `idea "${got.idea}" should include "${idea}"`);
  });
}

test('parseTexture keeps the idea of the texture, with no filler words', () => {
  assert.equal(parseTexture('hazme una textura de espada de fuego', 'es').idea, 'espada de fuego');
  assert.equal(parseTexture('make a texture of a ruby block', 'en').idea, 'ruby block');
});

test('parseTexture says nothing when it is an addon or a pack (minecraft-core does those)', () => {
  assert.equal(parseTexture('hazme un addon de minecraft con una textura de espada', 'es'), null);
  assert.equal(parseTexture('make a minecraft addon with a texture of a sword', 'en'), null);
  assert.equal(parseTexture('make a texture pack with pink pigs', 'en'), null);
  assert.equal(parseTexture('haz un paquete de texturas de minecraft azul', 'es'), null);
});

test('parseTexture is not fooled by small talk or the word model', () => {
  assert.equal(parseTexture('hazme un addon de minecraft', 'es'), null);
  assert.equal(parseTexture('quiero jugar minecraft', 'es'), null);
  assert.equal(parseTexture('crea un modelo de textura', 'es').idea, 'modelo'); // a texture, not an addon: "modelo" is not "mod"
  assert.equal(parseTexture('', 'es'), null);
  assert.equal(parseTexture(null, 'en'), null);
});

test('parseTexture with only the word texture asks what to draw', () => {
  assert.deepEqual(parseTexture('quiero una textura', 'es'), { idea: '', size: 16 });
});

// ---- parseTweak: what the child says about the texture on the table

const TWEAKS = [
  ['es', 'más roja', { kind: 'color', hue: 'red' }],
  ['es', 'hazla azul', { kind: 'color', hue: 'blue' }],
  ['es', 'más oscura', { kind: 'shade', dir: 'darker' }],
  ['es', 'otra versión', { kind: 'again' }],
  ['es', 'está bien', { kind: 'ok' }],
  ['en', 'more red', { kind: 'color', hue: 'red' }],
  ['en', 'make it blue', { kind: 'color', hue: 'blue' }],
  ['en', 'darker', { kind: 'shade', dir: 'darker' }],
  ['en', 'another one', { kind: 'again' }],
  ['en', 'looks good', { kind: 'ok' }],
  ['fr', 'plus rouge', { kind: 'color', hue: 'red' }],
  ['fr', 'rends-la bleue', { kind: 'color', hue: 'blue' }],
  ['fr', 'plus clair', { kind: 'shade', dir: 'lighter' }],
  ['fr', 'encore une fois', { kind: 'again' }],
  ['fr', "c'est bon", { kind: 'ok' }],
  ['pt', 'mais vermelha', { kind: 'color', hue: 'red' }],
  ['pt', 'faz azul', { kind: 'color', hue: 'blue' }],
  ['pt', 'mais escura', { kind: 'shade', dir: 'darker' }],
  ['pt', 'outra versão', { kind: 'again' }],
  ['pt', 'gostei', { kind: 'ok' }],
  ['ru', 'сделай красной', { kind: 'color', hue: 'red' }],
  ['ru', 'сделай синим', { kind: 'color', hue: 'blue' }],
  ['ru', 'темнее', { kind: 'shade', dir: 'darker' }],
  ['ru', 'ещё раз', { kind: 'again' }],
  ['ru', 'спасибо', { kind: 'ok' }],
  ['vi', 'màu đỏ', { kind: 'color', hue: 'red' }],
  ['vi', 'xanh dương', { kind: 'color', hue: 'blue' }],
  ['vi', 'tối hơn', { kind: 'shade', dir: 'darker' }],
  ['vi', 'làm lại', { kind: 'again' }],
  ['vi', 'được rồi', { kind: 'ok' }],
  ['ja', '赤くして', { kind: 'color', hue: 'red' }],
  ['ja', '青にして', { kind: 'color', hue: 'blue' }],
  ['ja', '暗くして', { kind: 'shade', dir: 'darker' }],
  ['ja', 'もう一度', { kind: 'again' }],
  ['ja', 'ありがとう', { kind: 'ok' }],
  ['de', 'mach sie rot', { kind: 'color', hue: 'red' }],
  ['de', 'blau bitte', { kind: 'color', hue: 'blue' }],
  ['de', 'dunkler', { kind: 'shade', dir: 'darker' }],
  ['de', 'nochmal', { kind: 'again' }],
  ['de', 'danke', { kind: 'ok' }],
  ['it', 'più rossa', { kind: 'color', hue: 'red' }],
  ['it', 'falla blu', { kind: 'color', hue: 'blue' }],
  ['it', 'più scura', { kind: 'shade', dir: 'darker' }],
  ['it', 'un altro', { kind: 'again' }],
  ['it', 'grazie', { kind: 'ok' }],
];

for (const [lang, text, want] of TWEAKS) {
  test(`parseTweak reads "${text}" (${lang})`, () => {
    assert.deepEqual(parseTweak(text, lang), want);
  });
}

test('parseTweak keeps any other short change as free text, and drops long sentences', () => {
  assert.deepEqual(parseTweak('ponle una gema', 'es'), { kind: 'free', text: 'ponle una gema' });
  assert.deepEqual(parseTweak('más brillante en la punta', 'es'), { kind: 'free', text: 'más brillante en la punta' });
  assert.equal(parseTweak('me gusta mucho lo que hiciste con la espada de fuego y el mango de madera del todo', 'es'), null);
  assert.equal(parseTweak('', 'es'), null);
});

test('parseTweak: a color wins over "thanks" in the same sentence', () => {
  assert.deepEqual(parseTweak('gracias, pero hazla azul', 'es'), { kind: 'color', hue: 'blue' });
});

// ---- extractTexture

test('extractTexture reads the texture out of noisy answers', () => {
  const body = { palette: { a: '#ff0000' }, rows: SWORD.rows };
  const plain = JSON.stringify(body);
  assert.deepEqual(extractTexture(plain).rows, SWORD.rows);
  assert.deepEqual(extractTexture('Here it is:\n```json\n' + plain + '\n```\nEnjoy!').rows, SWORD.rows);
  assert.deepEqual(extractTexture(`Sure. ${plain} Hope it helps.`).rows, SWORD.rows);
  assert.deepEqual(extractTexture("{'palette': {'a': '#ff0000'}, 'rows': " + JSON.stringify(SWORD.rows) + '}').rows, SWORD.rows);
  assert.deepEqual(extractTexture('{"palette":{"a":"#ff0000",},"rows":' + JSON.stringify(SWORD.rows) + ',}').rows, SWORD.rows);
});

test('extractTexture tolerates spaces inside rows and a rows text, and lowercases hex', () => {
  const spaced = { palette: { a: '#FF0000' }, rows: SWORD.rows.map((r) => r.split('').join(' ').replace(/(.{8}) (.{8})/, '$1 $2')) };
  const t = extractTexture(JSON.stringify(spaced));
  assert.equal(t.palette.a, '#ff0000');
  assert.equal(t.rows[0].length, 16);
  const asText = extractTexture(JSON.stringify({ palette: { a: '#ff0000' }, rows: SWORD.rows.join('\n') }));
  assert.equal(asText.rows.length, 16);
});

test('extractTexture gives null for an answer without a texture', () => {
  assert.equal(extractTexture('lo siento, no puedo'), null);
  assert.equal(extractTexture('{"palette":{"a":"#ff0000"}}'), null);
  assert.equal(extractTexture(''), null);
});

// ---- validateTexture

test('validateTexture accepts a pixel-art sword and returns it normalized', () => {
  const v = validateTexture(SWORD);
  assert.deepEqual(v.errors, []);
  assert.equal(v.ok, true);
  assert.equal(v.texture.rows.length, 16);
  const upper = Object.fromEntries(Object.entries(SWORD.palette).map(([k, c]) => [k, c.toUpperCase()]));
  assert.equal(validateTexture({ palette: upper, rows: SWORD.rows }).texture.palette.o, '#1a1a24', 'uppercase hex is lowercased');
});

test('validateTexture accepts the 16x16 example the prompt shows the AI', () => {
  const example = JSON.parse(texturePrompt('x')[0].content.split('Example for a 16x16 red gem: ')[1]);
  assert.deepEqual(validateTexture(example).errors, []);
});

test('validateTexture rejects the missing-texture square (magenta and black checker)', () => {
  const rows = Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => ((x + y) % 2 ? 'a' : 'b')).join(''));
  const v = validateTexture({ palette: { a: '#ff00ff', b: '#000000' }, rows });
  assert.equal(v.ok, false);
  assert.match(v.errors.join(' '), /missing-texture/);
});

test('validateTexture rejects one flat color (except for a block)', () => {
  const rows = Array.from({ length: 16 }, () => 'a'.repeat(16));
  assert.match(validateTexture({ palette: { a: '#808080' }, rows }).errors.join(' '), /flat color/);
  assert.equal(validateTexture({ palette: { a: '#808080' }, rows }, { kind: 'block' }).ok, true);
});

test('validateTexture rejects rows that overflow, bad lengths and characters not in the palette', () => {
  assert.match(validateTexture({ palette: { a: '#ff0000' }, rows: Array.from({ length: 17 }, () => 'a'.repeat(17)) }).errors.join(' '), /16 or 32 rows/);
  const longRow = SWORD.rows.slice(); longRow[3] = longRow[3] + 'a';
  assert.match(validateTexture({ palette: SWORD.palette, rows: longRow }).errors.join(' '), /every row must have 16 characters/);
  const unknown = SWORD.rows.slice(); unknown[5] = 'z' + unknown[5].slice(1);
  assert.match(validateTexture({ palette: SWORD.palette, rows: unknown }).errors.join(' '), /not in the palette: z/);
});

test('validateTexture rejects no palette, bad colors and more than 12 colors', () => {
  assert.equal(validateTexture({ palette: SWORD.palette }).ok, false);
  assert.match(validateTexture({ palette: { ...SWORD.palette, o: 'black' }, rows: SWORD.rows }).errors.join(' '), /#rrggbb/);
  const many = {};
  const rows = [];
  for (let i = 0; i < 13; i++) many['abcdefghijklm'[i]] = `#${(i * 19 + 10).toString(16).padStart(2, '0')}00${(i * 7).toString(16).padStart(2, '0')}`;
  for (let y = 0; y < 16; y++) rows.push(Array.from({ length: 16 }, (_, x) => 'abcdefghijklm'[(x + y) % 13]).join(''));
  assert.match(validateTexture({ palette: many, rows }).errors.join(' '), /at most 12 colors/);
  assert.match(validateTexture(null).errors.join(' '), /no rows/);
});

test('validateTexture rejects a texture that is almost empty', () => {
  const rows = Array.from({ length: 16 }, (_, y) => (y === 0 ? 'a'.repeat(3) + '.'.repeat(13) : '.'.repeat(16)));
  assert.match(validateTexture({ palette: { a: '#ff0000', b: '#00ff00' }, rows }).errors.join(' '), /too empty/);
});

test('validateTexture rejects noise: colors that change on almost every pixel', () => {
  // a diagonal stripe of 12 colors: no pixel has a neighbor of its own color
  const chars = 'abcdefghijkl';
  const rows = Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => chars[(x + 2 * y) % 12]).join(''));
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const palette = Object.fromEntries([...chars].map((c, i) => [c, `#${byte(i * 20)}${byte(255 - i * 20)}${byte(i * 9)}`]));
  assert.match(validateTexture({ palette, rows }).errors.join(' '), /too noisy/);
});

test('validateTexture does not call a real sprite noise (the sword and a gray block pass)', () => {
  assert.deepEqual(validateTexture(SWORD).errors, []);
  const r = SEED(9);
  const block = { palette: { a: '#8d8d8d', b: '#7a7a7a', c: '#9e9e9e' }, rows: Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => 'abc'[Math.floor(r() * 3)]).join('')) };
  assert.deepEqual(validateTexture(block, { kind: 'block' }).errors, []);
});

// ---- finish

test('finish keeps the size, removes loose pixels and adds a dark outline to an item', () => {
  const loose = grid({ a: '#ffffff', b: '#2e8b57' }, (s) => { for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) s(x, y, 'b'); s(14, 14, 'a'); });
  const f = finish(loose, { kind: 'item' });
  assert.equal(f.rows.length, 16);
  assert.equal(f.rows[14][14], '.', 'the loose pixel goes');
  const outline = f.rows.join('').split('').filter((c) => c !== '.' && c !== 'b');
  assert.ok(outline.length > 0, 'an outline was added');
  const ch = outline[0];
  assert.ok(Object.hasOwn(f.palette, ch));
  assert.ok(validateTexture(f).ok);
});

test('finish leaves an item that already has a dark edge alone', () => {
  const ringed = grid({ o: '#1a1a24', b: '#9aa0a6' }, (s) => {
    for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) s(x, y, x === 4 || x === 11 || y === 4 || y === 11 ? 'o' : 'b');
  });
  assert.equal(finish(ringed, { kind: 'item' }).rows.join(''), ringed.rows.join(''), 'a dark edge is not changed');
});

test('finish adds an outline to an item whose edge is light', () => {
  const f = finish(SWORD, { kind: 'item' });
  assert.ok(f.rows.join('').includes('o'));
  assert.equal(f.rows.length, 16);
  assert.ok(validateTexture(f).ok);
});

test('finish of a block removes transparent pixels', () => {
  const f = finish({ palette: { a: '#336699', b: '#223344' }, rows: Array.from({ length: 16 }, (_, y) => (y < 8 ? 'ab'.repeat(8) : '.'.repeat(16))) }, { kind: 'block' });
  assert.ok(!f.rows.join('').includes('.'));
});

test('finish of a broken shape gives null and does not throw', () => {
  assert.equal(finish({ palette: { a: '#ff0000' }, rows: ['a'] }), null);
  assert.equal(finish({ palette: {}, rows: Array.from({ length: 16 }, () => 'z'.repeat(16)) }), null);
});

// ---- recolor and shade

const hsl = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let hue = 0;
  if (d) {
    if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) hue = ((b - r) / d + 2) * 60;
    else hue = ((r - g) / d + 4) * 60;
  }
  return { hue, lightness: (max + min) / 2 };
};

test('recolor turns the colored pixels to red and leaves the outline as it was', () => {
  const blue = { palette: { o: '#1a1a24', b: '#2f6fe0', h: '#8fb8ff' }, rows: ['ob', 'bh'] };
  const red = recolor(blue, { hue: 'red' });
  assert.equal(red.palette.o, '#1a1a24', 'the dark outline stays');
  assert.ok(hsl(red.palette.b).hue < 12 || hsl(red.palette.b).hue > 348, `hue ${hsl(red.palette.b).hue} should be red`);
  assert.ok(Math.abs(hsl(red.palette.b).lightness - hsl(blue.palette.b).lightness) < 0.02, 'the lightness stays');
  assert.deepEqual(red.rows, blue.rows, 'the pixels keep their characters');
});

test('recolor with a hue name to a blue keeps the grays', () => {
  const t = { palette: { o: '#444444', b: '#ff6a13' }, rows: ['ob'] };
  const blue = recolor(t, { hue: 'blue' });
  assert.equal(blue.palette.o, '#444444');
  assert.ok(Math.abs(hsl(blue.palette.b).hue - 220) < 3);
});

test('recolor with an unknown hue returns the same colors', () => {
  const t = { palette: { o: '#1a1a24', b: '#ff6a13' }, rows: ['ob'] };
  assert.deepEqual(recolor(t, { hue: 'plaid' }).palette, t.palette);
});

test('shade darker and lighter change the lightness and keep the outline', () => {
  const t = { palette: { o: '#1a1a24', b: '#ff6a13' }, rows: ['ob'] };
  const dark = shade(t, 'darker');
  const light = shade(t, 'lighter');
  assert.equal(dark.palette.o, '#1a1a24');
  assert.equal(light.palette.o, '#1a1a24');
  assert.ok(hsl(dark.palette.b).lightness < hsl(t.palette.b).lightness);
  assert.ok(hsl(light.palette.b).lightness > hsl(t.palette.b).lightness);
  assert.ok(Math.abs(hsl(dark.palette.b).hue - hsl(t.palette.b).hue) < 2, 'the hue stays');
});

// ---- fromRgba

test('fromRgba cuts a picture to size x size with at most 12 colors, alpha at 128', () => {
  const W = 64;
  const rgba = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    rgba[o] = x < 32 ? 255 : 0;
    rgba[o + 2] = y < 32 ? 0 : 255;
    rgba[o + 3] = x > 50 && y > 50 ? 0 : 255;
  }
  const t = fromRgba({ width: W, height: W, rgba }, { size: 16 });
  assert.equal(t.rows.length, 16);
  assert.ok(t.rows.every((r) => r.length === 16));
  assert.ok(Object.keys(t.palette).length <= 12);
  assert.equal(t.rows[15][15], '.', 'transparent corner');
  assert.notEqual(t.rows[0][0], '.', 'opaque top left');
  assert.deepEqual(validateTexture(t).errors, []);
  assert.deepEqual(fromRgba({ width: W, height: W, rgba }, { size: 16 }), t, 'the same picture gives the same texture');
});

test('fromRgba of an empty picture gives no palette', () => {
  const t = fromRgba({ width: 4, height: 4, rgba: new Uint8Array(4 * 4 * 4) }, { size: 16 });
  assert.deepEqual(t.palette, {});
  assert.ok(t.rows.every((r) => r === '.'.repeat(16)));
});

// ---- PNG bytes

test('texturePngBytes writes a valid N x N PNG of the texture', () => {
  const png = readPng(texturePngBytes(SWORD));
  assert.equal(png.w, 16);
  assert.equal(png.h, 16);
  assert.deepEqual(png.pixel(0, 0), [0, 0, 0, 0]);
  const top = SWORD.rows[1];
  const at = top.indexOf('h');
  assert.deepEqual(png.pixel(at, 1), [0xe6, 0xe9, 0xee, 255]);
});

test('previewPngBytes enlarges the texture by the scale, nearest neighbor', () => {
  const png = readPng(previewPngBytes(SWORD, 8));
  assert.equal(png.w, 128);
  assert.equal(png.h, 128);
  const c = (x, y) => hex(png.pixel(x, y));
  const at = SWORD.rows[1].indexOf('h');
  assert.equal(c(at * 8 + 7, 8 + 7), '#e6e9ee');
  assert.equal(png.pixel(0, 0)[3], 0);
  const big = readPng(previewPngBytes(grid({ a: '#ff0000' }, (s) => s(0, 0, 'a')), 16));
  assert.equal(big.w, 256);
});

test('sheetPngBytes puts the textures side by side on a gray board', () => {
  const sheet = readPng(sheetPngBytes([{ label: 'sword', texture: SWORD }, { label: 'again', texture: SWORD }, SWORD], { scale: 4, cols: 2 }));
  assert.equal(sheet.w, 2 * (16 * 4 + 8));
  assert.equal(sheet.h, 2 * (16 * 4 + 8));
  assert.equal(sheet.pixel(0, 0)[3], 255, 'the board is opaque');
  assert.equal(sheetPngBytes([]), null);
});

test('encodeRgba writes the pixels it is given', () => {
  const rgba = Uint8Array.of(255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 9, 9, 9, 9);
  const png = readPng(encodeRgba(2, 2, rgba));
  assert.deepEqual(png.pixel(0, 0), [255, 0, 0, 255]);
  assert.deepEqual(png.pixel(1, 0), [0, 255, 0, 128]);
  assert.deepEqual(png.pixel(1, 1), [9, 9, 9, 9]);
});

// ---- prompts

test('texturePrompt asks for JSON only, with the size, the example and the originality rule', () => {
  const [sys, user] = texturePrompt('espada de fuego', { size: 32, lang: 'es' });
  assert.equal(sys.role, 'system');
  assert.equal(user.role, 'user');
  assert.match(sys.content, /JSON/);
  assert.match(sys.content, /32 strings|N=|exactly 32|32 characters/);
  assert.match(sys.content, /ORIGINAL/);
  assert.match(sys.content, /Example for a 16x16 red gem/);
  assert.match(user.content, /espada de fuego/);
  assert.match(user.content, /32x32/);
  assert.match(texturePrompt('x', { variant: 2 })[1].content, /different design/);
});

test('textureEditPrompt sends the current texture and the change', () => {
  const [, user] = textureEditPrompt(SWORD, 'hazla más roja', { lang: 'es' });
  assert.match(user.content, /hazla más roja/);
  assert.ok(user.content.includes(SWORD.rows[1]), 'the current rows are in the prompt');
});

test('batchPrompt asks for every target and never more than MAX_BATCH', () => {
  assert.equal(MAX_BATCH, 8);
  const targets = Array.from({ length: 9 }, (_, i) => ({ path: `RP/textures/items/i${i}.png`, name: `i${i}`, kind: 'item', hand: false, label: `Item ${i}` }));
  const msgs = batchPrompt(targets, 'a set of gems', { lang: 'fr', size: 16 });
  assert.equal(msgs.length, 2);
  assert.match(msgs[0].content, /"textures"/);
  assert.match(msgs[1].content, /i7\.png/);
  assert.ok(!msgs[1].content.includes('i8.png'), 'the ninth target waits for another round');
});

// ---- textureTargets, parseBatch, applyTextures

test('textureTargets lists the PNG files that are not hand pixel art, with what they are', () => {
  const spec = {
    ...FIRE_SWORD,
    files: { ...FIRE_SWORD.files, 'RP/textures/items/hand.png': { png: { rows: SWORD.rows, palette: SWORD.palette } }, 'RP/textures/items/flat.png': { png: { color: '#ff8800' } } },
  };
  const targets = textureTargets(spec);
  const paths = targets.map((t) => t.path).sort();
  assert.deepEqual(paths, ['RP/textures/items/fire_sword.png', 'RP/textures/items/flat.png']);
  const sword = targets.find((t) => t.path.endsWith('fire_sword.png'));
  assert.equal(sword.kind, 'item');
  assert.equal(sword.hand, false);
  assert.equal(sword.label, 'Fire Sword');
  assert.equal(sword.name, 'fire_sword');
});

test('parseBatch keeps only the textures that pass, by path', () => {
  const targets = textureTargets(FIRE_SWORD);
  const raw = JSON.stringify({
    textures: {
      'RP/textures/items/fire_sword.png': { palette: SWORD.palette, rows: SWORD.rows },
      'RP/textures/items/other.png': { palette: { a: '#808080' }, rows: Array.from({ length: 16 }, () => 'a'.repeat(16)) },
    },
  });
  const got = parseBatch(raw, [...targets, { path: 'RP/textures/items/other.png', kind: 'item' }]);
  assert.deepEqual(Object.keys(got), ['RP/textures/items/fire_sword.png']);
  assert.equal(got['RP/textures/items/fire_sword.png'].rows.length, 16);
  assert.deepEqual(parseBatch('lo siento', targets), {});
  assert.deepEqual(parseBatch('{"textures":"nope"}', targets), {});
});

test('applyTextures changes only the paths of the map, and the addon still builds and checks', () => {
  const map = parseBatch(JSON.stringify({ textures: { 'RP/textures/items/fire_sword.png': { palette: SWORD.palette, rows: SWORD.rows } } }), textureTargets(FIRE_SWORD));
  const spec = applyTextures(FIRE_SWORD, { ...map, 'RP/textures/items/nope.png': { palette: SWORD.palette, rows: SWORD.rows } });
  assert.ok(!('RP/textures/items/nope.png' in spec.files), 'a path that is not in the spec is not added');
  assert.deepEqual(spec.files['RP/textures/items/fire_sword.png'].png.rows, map['RP/textures/items/fire_sword.png'].rows);
  assert.deepEqual(spec.files['BP/items/fire_sword.json'], FIRE_SWORD.files['BP/items/fire_sword.json'], 'the rest of the spec is the same');
  assert.deepEqual(FIRE_SWORD.files['RP/textures/items/fire_sword.png'], { png: { shape: 'sword', colors: ['#ff6a13', '#f5c518'] } }, 'the input is not changed');
  assert.equal(validate(spec).ok, true);
  assert.deepEqual(crossChecks(spec), []);
  const b = build(spec, { rand: SEED(3), now: Date.UTC(2026, 11, 9, 12) });
  assert.equal(b.ok, true);
  const names = unzipList(b.bytes).map((e) => e.name);
  assert.ok(names.some((n) => n.endsWith('RP/textures/items/fire_sword.png')));
  // every texture the atlas names is in the zip
  const atlas = spec.files['RP/textures/item_texture.json'];
  for (const { textures } of Object.values(atlas.texture_data)) {
    assert.ok(names.some((n) => n.endsWith(`${textures}.png`)), `${textures}.png is in the addon`);
  }
});

test('applyTextures with an empty map gives the spec back unchanged', () => {
  assert.deepEqual(applyTextures(FIRE_SWORD, {}), FIRE_SWORD);
  assert.deepEqual(applyTextures(FIRE_SWORD, undefined), FIRE_SWORD);
});

test('applyTextures skips a texture that does not pass the check', () => {
  const bad = { palette: { a: '#ff00ff', b: '#000000' }, rows: Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => ((x + y) % 2 ? 'a' : 'b')).join('')) };
  const spec = applyTextures(FIRE_SWORD, { 'RP/textures/items/fire_sword.png': bad });
  assert.deepEqual(spec.files['RP/textures/items/fire_sword.png'], FIRE_SWORD.files['RP/textures/items/fire_sword.png']);
});

// ---- non-regression: the addon without textures is byte for byte the same as before this change

// build() of this spec, with rand and now fixed, was hashed before texture-core.js existed (minecraft-core.js only
// got `export` keywords since then). If this hash changes, an addon that already worked would come out different.
// updated 2026-12-29: the only change is the new pack_icon.png in each pack
const BUILD_SHA256_BEFORE = '7bfbe94909929176f6ee0d13a89a135a2fe2c2ed00911513916ec18457434b52';

test('non-regression: build() of an untouched spec gives the same bytes as before, with fixed rand and now', () => {
  const spec = {
    name: 'Fire Sword',
    description: 'A sword that burns',
    rp: true,
    files: {
      'BP/items/fire_sword.json': { format_version: '1.21.0', 'minecraft:item': { description: { identifier: 'capri:fire_sword' }, components: { 'minecraft:icon': 'fire_sword' } } },
      'RP/textures/item_texture.json': { format_version: '1.10.0', resource_pack_name: 'capri', texture_name: 'atlas.items', texture_data: { fire_sword: { textures: 'textures/items/fire_sword' } } },
      'RP/textures/items/fire_sword.png': { png: { shape: 'sword', colors: ['#ff6a13', '#f5c518'] } },
      'RP/texts/en_US.lang': 'item.capri:fire_sword=Fire Sword',
    },
  };
  const opts = { rand: SEED(42), now: Date.UTC(2026, 11, 9, 12), idea: 'espada de fuego' };
  const b = build(spec, opts);
  assert.equal(b.ok, true);
  assert.equal(createHash('sha256').update(b.bytes).digest('hex'), BUILD_SHA256_BEFORE);
  // the same with the textures step applied and nothing to change
  const again = build(applyTextures(spec, {}), { rand: SEED(42), now: Date.UTC(2026, 11, 9, 12), idea: 'espada de fuego' });
  assert.deepEqual(again.bytes, b.bytes);
});

test('extract still reads the same JSON texture-core relies on', () => {
  assert.deepEqual(extract('```json\n{"a":1,}\n```'), { a: 1 });
});

test('finish result is a valid item texture on a real sword shape', () => {
  const f = finish(SWORD, { kind: 'item' });
  assert.ok(validateTexture(f).ok);
  assert.ok(f.rows.every((r) => r.length === 16));
});

test('batchPrompt with a variant asks for another design, and without one does not', () => {
  const targets = [{ path: 'RP/textures/items/a.png', kind: 'item', label: 'a' }];
  const plain = batchPrompt(targets, 'gems', { lang: 'en' })[1].content;
  const again = batchPrompt(targets, 'gems', { lang: 'en', variant: 2 })[1].content;
  assert.doesNotMatch(plain, /variation/);
  assert.match(again, /other colors than before \(variation 2\)/);
});

// ---- v2: kinds drawn by code, the words that pick them, and the answers the AI gives

const PALETTE_HEX = /^#[0-9a-f]{6}$/;

test('every kind (the shapes and the new ones) draws a valid 16x16 texture, the same every time', () => {
  assert.equal(EXTRA_KINDS.length, 33);
  for (const kind of KINDS_ALL) {
    const d = drawKind(kind, ['#ff6a13', '#ffd23f']);
    assert.ok(d, `${kind} is drawn`);
    assert.equal(d.rows.length, 16, `${kind} has 16 rows`);
    assert.ok(d.rows.every((r) => r.length === 16), `${kind} has 16 columns`);
    const v = validateTexture(d, { kind: BLOCK_KINDS.includes(kind) ? 'block' : 'item' });
    assert.ok(v.ok, `${kind}: ${v.errors.join('; ')}`);
    assert.deepEqual(drawKind(kind, ['#ff6a13', '#ffd23f']), d, `${kind} is deterministic`);
  }
  assert.equal(drawKind('no_such_kind', []), null);
});

test('object kinds have a dark outline and blocks have no transparency', () => {
  for (const kind of EXTRA_KINDS.filter((k) => !BLOCK_KINDS.includes(k))) {
    const d = drawKind(kind, []);
    const edge = d.rows.flatMap((r, y) => [...r].map((ch, x) => ({ ch, x, y })))
      .filter(({ ch, x, y }) => ch !== '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (d.rows[y + dy]?.[x + dx] ?? '.') === '.'));
    const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).reduce((a, b) => a + b, 0);
    const outlined = edge.filter(({ ch }) => lum(d.palette[ch]) < 200).length;
    assert.ok(outlined >= edge.length * 0.5, `${kind} has a dark outline`);
  }
  for (const kind of BLOCK_KINDS) {
    const d = drawKind(kind, []);
    assert.ok(d.rows.every((r) => !r.includes('.')), `${kind} fills the square`);
  }
});

test('block patterns change with the seed, object kinds do not need one', () => {
  for (const kind of ['ore', 'planks', 'lava', 'dirt', 'wool']) {
    const a = drawKind(kind, [], { seed: 0 });
    const b = drawKind(kind, [], { seed: 5 });
    assert.notDeepEqual(a.rows, b.rows, `${kind}: another seed, another pattern`);
    assert.deepEqual(drawKind(kind, [], { seed: 5 }), b);
  }
  assert.deepEqual(drawKind('helmet', [], { seed: 0 }), drawKind('helmet', [], { seed: 9 }));
});

test('drawKind with size 32 gives a 32x32 texture that still validates', () => {
  const d = drawKind('crown', ['#f5c518'], { size: 32 });
  assert.equal(d.rows.length, 32);
  assert.ok(validateTexture(d).ok);
});

test('the colors of a kind are the ones given: the base color is in the palette, bad colors are ignored', () => {
  const d = drawKind('helmet', ['#00ff00', '#ff00ff']);
  assert.ok(Object.values(d.palette).includes('#00ff00'));
  const bad = drawKind('helmet', ['green', '#zz0000']);
  assert.ok(validateTexture(bad).ok);
  assert.ok(Object.values(bad.palette).every((c) => PALETTE_HEX.test(c)));
});

test('shiftHue turns a color; a gray stays gray', () => {
  assert.notEqual(shiftHue('#ff0000', 120), '#ff0000');
  assert.equal(shiftHue('#808080', 120), '#808080');
  assert.equal(shiftHue('not a color', 40), 'not a color');
});

test('draftTexture draws a kind that passes validateTexture, and null for an unknown kind', () => {
  const t = draftTexture('fire sword', { kind: 'sword', colors: ['#ff6a13'] });
  assert.ok(validateTexture(t).ok);
  assert.equal(draftTexture('x', { kind: 'nope' }), null);
  assert.equal(draftTexture('x', { kind: 'lava', size: 32 }).rows.length, 32);
});

const LOCAL = {
  es: ['hazme una espada de fuego', 'casco de obsidiana', 'mineral de rubí', 'bloque de lava', 'huevo de dragón'],
  en: ['a fire sword', 'obsidian helmet', 'ruby ore block', 'lava block', 'dragon egg'],
  fr: ['une épée de feu', 'casque en obsidienne', 'minerai de rubis', 'bloc de lave', 'œuf de dragon'],
  pt: ['uma espada de fogo', 'capacete de obsidiana', 'minério de rubi', 'bloco de lava', 'ovo de dragão'],
  ru: ['огненный меч', 'обсидиановый шлем', 'руда рубина', 'блок лавы', 'драконье яйцо'],
  vi: ['kiếm lửa', 'mũ bảo hiểm obsidian', 'quặng ruby', 'khối dung nham', 'trứng rồng'],
  ja: ['火の剣', 'オブシディアンのヘルメット', 'ルビー鉱石', '溶岩ブロック', 'ドラゴンの卵'],
  de: ['ein Feuer-Schwert', 'Obsidian-Helm', 'Erz aus Rubin', 'Lava-Block', 'Drachen-Ei'],
  it: ['una spada di fuoco', 'elmo di ossidiana', 'minerale di rubino', 'blocco di lava', 'uovo di drago'],
};

test('localKind reads a kind in the 9 languages, with the colors the name says', () => {
  assert.equal(localKind('espada de fuego').kind, 'sword');
  assert.deepEqual(localKind('espada de fuego').colors, ['#ff6a13']);
  assert.equal(localKind('mineral de rubí').kind, 'ore');
  assert.deepEqual(localKind('mineral de rubí').colors, ['#e11d48']);
  assert.equal(localKind('casco de obsidiana').kind, 'helmet');
  assert.equal(localKind('bloque de lava').kind, 'lava');
  assert.equal(localKind('huevo de dragón').kind, 'egg');
  assert.deepEqual(localKind('huevo de dragón').colors, ['#3b2350']);
  assert.equal(localKind('ruby ore block').kind, 'ore', 'ore beats the gem word');
  assert.equal(localKind('grass block').kind, 'grass_side');
  assert.equal(localKind('purple magic wand').kind, 'wand');
  assert.deepEqual(localKind('purple magic wand').colors, ['#8b3fd9', '#a855f7']);
  assert.equal(localKind('diamond block').kind, 'crystal_block');
  for (const [lang, phrases] of Object.entries(LOCAL)) {
    for (const phrase of phrases) {
      const got = localKind(phrase);
      assert.ok(got && KINDS_ALL.includes(got.kind), `${lang}: "${phrase}" gives a kind`);
    }
  }
});

test('localKind says nothing for small talk, and gives no kind for words that are not textures', () => {
  assert.equal(localKind('quiero jugar'), null);
  assert.equal(localKind('hola, ¿cómo estás?'), null);
  assert.equal(localKind(''), null);
  assert.equal(localKind(null), null);
  assert.equal(localKind('the weather is nice today'), null);
});

test('kindFromAnswer reads the kind and the valid colors out of noisy answers', () => {
  assert.deepEqual(kindFromAnswer('Sure! {"kind":"sword","colors":["#FF6A13","#ffd23f"]} hope it helps'), { kind: 'sword', colors: ['#ff6a13', '#ffd23f'] });
  assert.deepEqual(kindFromAnswer('```json\n{"kind": "helmet", "colors": ["green", "#00ff00"]}\n```'), { kind: 'helmet', colors: ['#00ff00'] });
  assert.deepEqual(kindFromAnswer("{'kind': 'ore', 'colors': ['#e11d48']}"), { kind: 'ore', colors: ['#e11d48'] });
  assert.deepEqual(kindFromAnswer('{"kind":"armor"}'), { kind: 'chestplate', colors: [] }, 'a synonym maps to a kind');
  assert.deepEqual(kindFromAnswer('I think it is a sword'), { kind: 'sword', colors: [] });
  assert.equal(kindFromAnswer('{"kind":"spaceship"}'), null);
  assert.equal(kindFromAnswer('lo siento, no puedo'), null);
  assert.equal(kindFromAnswer(null), null);
  assert.equal(kindFromAnswer('{"palette":{"a":"#ff0000"},"rows":["a"]}'), null, 'rows without a kind are not a kind');
});

test('kindPrompt lists every kind, asks for JSON only, and asks for another pick with a variant', () => {
  const [sys, user] = kindPrompt('fire sword', { lang: 'fr' });
  for (const k of KINDS_ALL) assert.ok(sys.content.includes(`- ${k}:`), `${k} is listed`);
  assert.match(sys.content, /Answer ONLY JSON/);
  assert.match(user.content, /fire sword/);
  assert.doesNotMatch(user.content, /variation/);
  assert.match(kindPrompt('gem', { variant: 3 })[1].content, /variation 3/);
});

test('batchPrompt asks for a kind and colors per path, and the answer can mix kinds, rows and junk', () => {
  const targets = [
    { path: 'RP/textures/items/a.png', kind: 'item', label: 'Fire Sword' },
    { path: 'RP/textures/blocks/b.png', kind: 'block', label: 'Ore' },
    { path: 'RP/textures/items/c.png', kind: 'item', label: 'Thing' },
    { path: 'RP/textures/items/d.png', kind: 'item', label: 'Rows' },
  ];
  const msgs = batchPrompt(targets, 'addon', { lang: 'en' });
  assert.match(msgs[0].content, /"kind"/);
  assert.match(msgs[0].content, /helmet/);
  assert.match(msgs[1].content, /RP\/textures\/blocks\/b\.png": block/);
  const rowsDrawing = { palette: { a: '#ff0000', b: '#00ff00' }, rows: Array.from({ length: 16 }, (_, y) => (y % 2 ? 'a'.repeat(16) : 'b'.repeat(16))) };
  const raw = JSON.stringify({ textures: {
    'RP/textures/items/a.png': { kind: 'sword', colors: ['#ff6a13'] },
    'RP/textures/blocks/b.png': { kind: 'ore', colors: ['#e11d48'] },
    'RP/textures/items/c.png': { kind: 'spaceship' },
    'RP/textures/items/d.png': rowsDrawing,
  } });
  const got = parseBatch(raw, targets);
  assert.deepEqual(Object.keys(got).sort(), ['RP/textures/blocks/b.png', 'RP/textures/items/a.png', 'RP/textures/items/d.png']);
  assert.ok(validateTexture(got['RP/textures/blocks/b.png'], { kind: 'block' }).ok);
  assert.ok(got['RP/textures/items/a.png'].rows.every((r) => r.length === 16));
  assert.deepEqual(parseBatch('{"textures":{"RP/textures/items/a.png":"sword"}}', targets), {}, 'a bare word is not a path entry');
});

test('applyTextures and build with kind-drawn textures: no png is missing, the addon still checks', () => {
  const spec = {
    name: 'Ruby',
    description: 'a ruby',
    rp: true,
    files: {
      'BP/items/ruby.json': { format_version: '1.21.0', 'minecraft:item': { description: { identifier: 'capri:ruby' }, components: { 'minecraft:icon': 'ruby', 'minecraft:max_stack_size': 64 } } },
      'RP/textures/item_texture.json': { format_version: '1.10.0', texture_data: { ruby: { textures: 'textures/items/ruby' } } },
      'RP/textures/items/ruby.png': { png: { shape: 'gem', colors: ['#e11d48'] } },
      'RP/texts/en_US.lang': 'item.capri:ruby.name=Ruby\n',
    },
  };
  const v = validate(spec);
  assert.ok(v.ok, v.errors.join('; '));
  const d = draftTexture('ruby', { kind: 'gem', colors: ['#e11d48'] });
  const next = applyTextures(v.spec, { 'RP/textures/items/ruby.png': d });
  assert.ok(validate(next).ok);
  assert.deepEqual(crossChecks(next), []);
  const b = build(next, { rand: () => 0.5, now: Date.UTC(2026, 0, 1) });
  assert.ok(b.ok);
  const names = unzipList(b.bytes).map((e) => e.name);
  for (const path of Object.keys(next.files).filter((p) => p.endsWith('.png'))) assert.ok(names.some((n) => n.endsWith(path)));
});

test('SHAPES are exported from minecraft-core and KINDS_ALL starts with them', () => {
  assert.deepEqual(KINDS_ALL.slice(0, SHAPES.length), SHAPES);
});
