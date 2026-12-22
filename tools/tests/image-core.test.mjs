// node --test tools/tests/   (Capri draws simple pictures and makes files for ibisPaint: what image-core.js understands and writes)
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { parse, draw, encodePng, encodePsd, sniff, toBase64, fromBase64, fileName, SHAPES } from '../../app/src/main/assets/android/image-core.js';

// [what she was told, shape, colour, simple?] ; shape null = not a picture request
const ASKED = [
  ['Capri, crea una imagen de un círculo azul', 'circle', 'blue', true],
  ['dibuja un corazón rojo sin fondo', 'heart', 'red', true],
  ['hazme un cuadrado verde', 'square', 'green', true],
  ['draw a green star', 'star', 'green', true],
  ['make me a purple triangle please', 'triangle', 'purple', true],
  ['dessine un triangle jaune', 'triangle', 'yellow', true],
  ['desenha um círculo rosa', 'circle', 'pink', true],
  ['нарисуй красный круг', 'circle', 'red', true],
  ['vẽ hình tròn xanh', 'circle', 'blue', true],
  ['青い円を描いて', 'circle', 'blue', true],
  ['zeichne ein blaues quadrat', 'square', 'blue', true],
  ['disegna un cerchio rosso', 'circle', 'red', true],
  ['crea una imagen de un círculo azul con un gato dentro', 'circle', 'blue', false],
  ['crea una imagen de un dragón para ibisPaint', '', '', false],
  ['make me a picture of a cat in a spacesuit', '', '', false],
  ['quiero una imagen de un paisaje con montañas', '', '', false],
  // not a picture
  ['haz una nota', null],
  ['haz una foto', null],
  ['hazme un addon de minecraft con una espada', null],
  ['dibujé un círculo ayer', null],
  ['cuéntame un chiste', null],
  ['ponme música', null],
];

test('what she is asked to draw', () => {
  for (const [text, shape, color, simple] of ASKED) {
    const got = parse(text);
    if (shape === null) { assert.equal(got, null, text); continue; }
    assert.ok(got, text);
    assert.equal(got.shape, shape, text);
    assert.equal(got.color, color, text);
    assert.equal(got.simple, simple, text);
  }
});

test('flags: ibisPaint, layers, transparent', () => {
  assert.deepEqual([parse('dibuja un círculo azul para ibisPaint').ibis, parse('dibuja un círculo azul para ibisPaint').psd], [true, true]);
  assert.equal(parse('draw a red heart with layers').psd, true);
  assert.equal(parse('draw a red heart').psd, false);
  assert.equal(parse('draw a transparent red heart').transparent, true);
  assert.equal(parse('crea una imagen de un dragón para ibisPaint').prompt.includes('dragón'), true);
});

test('long messages are not picture requests', () => {
  assert.equal(parse('dibuja un círculo ' + 'x'.repeat(500)), null);
});

test('every shape draws something, inside the picture, and the edge is soft', () => {
  for (const shape of SHAPES) {
    const d = draw(shape, 'red', { size: 128, transparent: true });
    let inside = 0;
    let soft = 0;
    for (let i = 3; i < d.layer.length; i += 4) {
      if (d.layer[i] === 255) inside++;
      else if (d.layer[i] > 0) soft++;
    }
    assert.ok(inside > 128 * 128 * 0.03, `${shape} fills something`);
    assert.ok(inside < 128 * 128 * 0.9, `${shape} leaves room`);
    assert.ok(soft > 0, `${shape} has an anti-aliased edge`);
    assert.equal(d.layer[3], 0, `${shape} corner is empty`);
  }
});

test('on white unless transparent; a white shape gets a dark background', () => {
  const a = draw('circle', 'blue', { size: 64 });
  assert.deepEqual([...a.rgba.slice(0, 4)], [255, 255, 255, 255]);
  const b = draw('circle', 'white', { size: 64 });
  assert.notEqual(b.rgba[0], 255);
});

test('PNG is a real PNG that zlib reads back', async () => {
  const d = draw('heart', 'red', { size: 96 });
  const png = await encodePng(d.width, d.height, d.rgba);
  assert.equal(sniff(png), 'png');
  // IHDR then IDAT: inflate it and compare the first row
  let o = 8; let idat = [];
  while (o < png.length) {
    const len = new DataView(png.buffer, png.byteOffset + o).getUint32(0);
    const type = String.fromCharCode(...png.subarray(o + 4, o + 8));
    if (type === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  assert.equal(raw.length, (96 * 4 + 1) * 96);
  assert.deepEqual([...raw.subarray(1, 5)], [...d.rgba.subarray(0, 4)]);
});

test('PSD has the header, its layers and the merged picture', () => {
  const w = 16, h = 8;
  const layer = new Uint8Array(w * h * 4);
  for (let i = 0; i < layer.length; i += 4) { layer[i] = 255; layer[i + 3] = 255; }
  const psd = encodePsd(w, h, [{ name: 'Capri', rgba: layer }]);
  const dv = new DataView(psd.buffer);
  assert.equal(String.fromCharCode(...psd.subarray(0, 4)), '8BPS');
  assert.equal(dv.getUint16(4), 1);
  assert.equal(dv.getUint16(12), 3); // channels
  assert.equal(dv.getUint32(14), h);
  assert.equal(dv.getUint32(18), w);
  assert.equal(dv.getUint16(22), 8);
  // the merged picture ends the file: red plane 255, green and blue planes 0
  const tail = psd.subarray(psd.length - w * h * 3);
  assert.equal(tail[0], 255); assert.equal(tail[w * h], 0); assert.equal(tail[2 * w * h], 0);
  assert.ok(psd.length < 8000);
});

test('base64, sniff and file names', () => {
  const bytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  assert.deepEqual([...fromBase64(toBase64(bytes))], [...bytes]);
  assert.equal(toBase64(Uint8Array.from([1, 2])), Buffer.from([1, 2]).toString('base64'));
  assert.equal(sniff(Uint8Array.from([255, 216, 255, 224])), 'jpg');
  assert.equal(sniff(Uint8Array.from([1, 2, 3])), '');
  assert.match(fileName({ shape: 'circle', color: 'blue' }, 'png'), /^capri-circle-blue-\d{4}\.png$/);
  assert.match(fileName({ prompt: '¡Un dragón!' }, 'jpg'), /^capri-un-drag[a-z-]*-\d{4}\.jpg$/);
});
