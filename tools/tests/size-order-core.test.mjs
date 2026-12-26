// node tools/tests/size-order-core.test.mjs   (Tamaño de Capri por voz: «hazte más grande», «ponte más chica», «tamaño normal»)
// Esta prueba es idéntica en capri-android y capri-desktop: busca el módulo donde esté en ese repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const modulePath = ['../../app/src/main/assets/android/size-order-core.js', '../../web/android/size-order-core.js']
  .map((p) => new URL(p, import.meta.url))
  .find((u) => existsSync(u));
const { askedSize, nextScale, sizeResult, sizeLine, SIZES } = await import(modulePath.href);

const UP1 = { dir: 'up', steps: 1 };
const DOWN1 = { dir: 'down', steps: 1 };
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

test('los cinco tamaños son los del selector', () => {
  assert.deepEqual(SIZES, [0.35, 0.45, 0.6, 0.8, 1.0]);
});

// ---- cada idioma: al menos un «más grande» y un «más chica»
const POSITIVE = {
  es: [['hazte más grande', UP1], ['ponte más chica', DOWN1]],
  en: [['make yourself bigger', UP1], ['get smaller', DOWN1]],
  fr: [['fais-toi plus grande', UP1], ['sois plus petite', DOWN1]],
  pt: [['fique maior', UP1], ['seja menor', DOWN1]],
  de: [['werde größer', UP1], ['mach dich klein', DOWN1]],
  it: [['fatti più grande', UP1], ['diventa più piccola', DOWN1]],
  ru: [['стань больше', UP1], ['будь меньше', DOWN1]],
  vi: [['hãy to lên', UP1], ['nhỏ lại', DOWN1]],
  ja: [['大きくなって', UP1], ['小さくなって', DOWN1]],
};
for (const lang of LANGS) {
  for (const [said, want] of POSITIVE[lang]) {
    test(`tamaño (${lang}): «${said}»`, () => { assert.deepEqual(askedSize(said), want); });
  }
}

// ---- «un poco» es un paso, «mucho / bastante / bien / a lot / very» son dos
test('pasos: un poco, mucho, a lot', () => {
  assert.deepEqual(askedSize('hazte un poco más grande'), { dir: 'up', steps: 1 });
  assert.deepEqual(askedSize('ponte mucho más chica'), { dir: 'down', steps: 2 });
  assert.deepEqual(askedSize('make yourself a lot bigger'), { dir: 'up', steps: 2 });
  assert.deepEqual(askedSize('get very small'), { dir: 'down', steps: 2 });
});

// ---- los extremos y el normal (nivel)
test('nivel: lo más chica posible, enorme, tamaño normal (es, en)', () => {
  assert.deepEqual(askedSize('hazte lo más pequeña posible'), { level: 0.35 });
  assert.deepEqual(askedSize('hazte mini'), { level: 0.35 });
  assert.deepEqual(askedSize('make yourself as small as possible'), { level: 0.35 });
  assert.deepEqual(askedSize('hazte enorme'), { level: 1.0 });
  assert.deepEqual(askedSize('make yourself huge'), { level: 1.0 });
  assert.deepEqual(askedSize('tamaño normal'), { level: 0.6 });
  assert.deepEqual(askedSize('vuelve a tamaño normal'), { level: 0.6 });
  assert.deepEqual(askedSize('normal size'), { level: 0.6 });
});

// ---- tu tamaño, con la palabra «tamaño» y una dirección; y un «menos» que da la vuelta
test('la palabra tamaño con una dirección', () => {
  assert.deepEqual(askedSize('aumenta tu tamaño'), UP1);
  assert.deepEqual(askedSize('reduce tu tamaño'), DOWN1);
  assert.deepEqual(askedSize('hazte menos grande'), DOWN1);
  assert.deepEqual(askedSize('hazte menos pequeña'), UP1); // «menos pequeña» = más grande
});

// ---- lo que NO es esta orden
const NOT = [
  'sube el volumen', 'baja un poco el volumen', 'más fuerte', // volumen
  'más grande', // a secas: ni ella misma ni «tamaño»
  'sube el brillo', 'hazte más brillante', // brillo
  'aumenta el tamaño de la letra', 'hazte más grande la letra', // letra o fuente
  'no te hagas más grande', 'nunca te hagas más pequeña', // negación
  'hazte más grande en la pantalla', 'hazte más grande con el volumen', // pantalla o volumen dentro
  'mi perro se hizo más grande', // no es una orden: nadie le dice que se haga
  'aumenta el tamaño de la ventana', // el tamaño de otra cosa
  'make it bigger', 'lo más grande posible', 'ponte más chica y sube el volumen', // sin ella misma, o encadenada (la parte del volumen va sola)
  'hazte más grande, sube el volumen', 'tamaño de la pizza grande',
  '文字を大きく', '画面を大きく', '大きくしないで', 'sube el volumen y hazte más grande',
];
for (const said of NOT) {
  test(`no es tamaño: «${said}»`, () => { assert.equal(askedSize(said), null); });
}

test('más de nueve palabras: no es una sola orden', () => {
  assert.equal(askedSize('hazte, por favor, ahora mismo, un poco más grande de lo que estabas antes de ayer'), null);
});

// ---- nextScale: pasos y tope
test('nextScale: pasos desde el más cercano, sin salirse de la lista', () => {
  assert.equal(nextScale(0.6, UP1), 0.8);
  assert.equal(nextScale(0.6, DOWN1), 0.45);
  assert.equal(nextScale(0.6, { dir: 'down', steps: 2 }), 0.35);
  assert.equal(nextScale(0.6, { dir: 'up', steps: 2 }), 1.0);
  assert.equal(nextScale(1.0, { dir: 'up', steps: 2 }), 1.0); // se queda en el tope
  assert.equal(nextScale(0.35, DOWN1), 0.35);                 // y en el mínimo
  assert.equal(nextScale(0.5, UP1), 0.6);                     // 0.5 cae en el Chica (0.45)
  assert.equal(nextScale(0.9, UP1), 1.0);                     // 0.9 cae en el Grande (0.8)
  assert.equal(nextScale(NaN, UP1), 0.8);                     // lo que no es número va al Normal (0.6)
});
test('nextScale: un nivel se queda tal cual', () => {
  assert.equal(nextScale(0.8, { level: 0.35 }), 0.35);
  assert.equal(nextScale(0.35, { level: 0.6 }), 0.6);
  assert.equal(nextScale(0.6, { level: 1.0 }), 1.0);
});

// ---- sizeResult: el cambio, o el tope
test('sizeResult: cambia, o ya está en el tope', () => {
  assert.deepEqual(sizeResult(0.6, UP1), { ok: true, scale: 0.8, dir: 'up' });
  assert.deepEqual(sizeResult(0.6, DOWN1), { ok: true, scale: 0.45, dir: 'down' });
  assert.deepEqual(sizeResult(1.0, UP1), { ok: true, limit: 'max' });
  assert.deepEqual(sizeResult(0.35, { dir: 'down', steps: 2 }), { ok: true, limit: 'min' });
  assert.deepEqual(sizeResult(0.6, { level: 0.6 }), { ok: true, scale: 0.6 });
  assert.deepEqual(sizeResult(0.8, { level: 1.0 }), { ok: true, scale: 1.0 });
});

// ---- sizeLine: una frase no vacía en cada idioma y para cada resultado
const RESULTS = [
  { ok: true, scale: 0.8, dir: 'up' },
  { ok: true, scale: 0.45, dir: 'down' },
  { ok: true, scale: 0.6 },
  { ok: true, scale: 1.0 },
  { ok: true, limit: 'max' },
  { ok: true, limit: 'min' },
  null,
];
for (const lang of LANGS) {
  test(`frases (${lang}): no vacías para cada resultado`, () => {
    for (const r of RESULTS) {
      const out = sizeLine(lang, r);
      assert.equal(typeof out.line, 'string');
      assert.ok(out.line.trim().length > 0, `${lang} ${JSON.stringify(r)}`);
      assert.ok(['smug', 'aside'].includes(out.face));
    }
  });
}
test('frases (es): lo que dice, y las caras', () => {
  assert.deepEqual(sizeLine('es', { ok: true, scale: 0.8, dir: 'up' }), { line: 'Listo, ahora estoy más grande.', face: 'smug' });
  assert.deepEqual(sizeLine('es', { ok: true, scale: 0.6 }), { line: 'Listo, tamaño normal.', face: 'smug' });
  assert.deepEqual(sizeLine('es', { ok: true, limit: 'max' }), { line: 'Ya no puedo crecer más.', face: 'aside' });
  assert.equal(sizeLine('xx', { ok: true, limit: 'min' }).line, 'I can’t get any smaller.'); // idioma que no conozco: en
});
