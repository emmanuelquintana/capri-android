// (1.16.0) Her tone tag when she looks at the screen: taken out of the line, read into a face and a voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTone, stripTone, toneMood, TONES } from '../../app/src/main/assets/capri/src/renderer/js/tone.js';

const noTag = (s) => assert.doesNotMatch(s, /<\s*\/?\s*tone/i, `tag fragment left in: ${s}`);

test('tono: la etiqueta al principio se lee y se quita', () => {
  assert.deepEqual(parseTone('<tone:scared>Hay una sombra detrás de la puerta.'), { text: 'Hay una sombra detrás de la puerta.', tone: 'scared' });
});

test('tono: mayúsculas y espacios se toleran', () => {
  assert.deepEqual(parseTone('< TONE : Happy >  ¡Qué tierno!'), { text: '¡Qué tierno!', tone: 'happy' });
});

test('tono: sin etiqueta, el texto queda igual y el tono es null', () => {
  assert.deepEqual(parseTone('Una hoja de cálculo aburrida.'), { text: 'Una hoja de cálculo aburrida.', tone: null });
});

test('tono: una etiqueta desconocida se quita pero no da tono', () => {
  const out = parseTone('<tone:furious>Ya veo algo raro.');
  assert.equal(out.tone, null);
  assert.equal(out.text, 'Ya veo algo raro.');
  noTag(out.text);
});

test('tono: dos etiquetas, se usa la primera conocida y ninguna queda', () => {
  const out = parseTone('<tone:sad><tone:happy>Me da pena esto, pero jaja.');
  assert.equal(out.tone, 'sad');
  assert.equal(out.text, 'Me da pena esto, pero jaja.');
  noTag(out.text);
});

test('tono: la etiqueta pegada al texto no deja restos', () => {
  const out = parseTone('<tone:whisper>psst, mira esto');
  assert.deepEqual(out, { text: 'psst, mira esto', tone: 'whisper' });
});

test('tono: una etiqueta a mitad de línea se quita, sin tono si está después de 20 caracteres', () => {
  const out = parseTone('Esto es una frase bastante larga <tone:angry> y se quita igual.');
  assert.equal(out.tone, null);
  assert.equal(out.text, 'Esto es una frase bastante larga  y se quita igual.');
  noTag(out.text);
});

test('tono: una etiqueta cortada a medias tampoco deja rastro', () => {
  noTag(parseTone('<tone:sc').text);
  noTag(parseTone('Hola <tone').text);
  noTag(parseTone('<tone:happy Hola').text);
});

test('tono: la etiqueta no es el único texto de la respuesta', () => {
  const out = parseTone('<tone:bored>');
  assert.equal(out.tone, 'bored');
  assert.equal(out.text, '');
});

test('tono: no se deja ningún fragmento "<tone" en ningún caso', () => {
  const samples = ['<tone:calm>a', 'a<tone:calm>b', '<TONE:ANGRY>x<tone:sad>', '<tone:>', '<tone:bogus', 'hi <tone:happy> <tone:', 'x<tone'];
  for (const s of samples) noTag(parseTone(s).text);
});

test('tono: stripTone quita las etiquetas sin leer el tono', () => {
  assert.equal(stripTone('<tone:happy>Hola <tone:sad>'), 'Hola ');
  noTag(stripTone('<tone:happy'));
});

test('tono: toneMood da las caras que ya tiene, o null', () => {
  assert.equal(toneMood('scared'), 'wide');
  assert.equal(toneMood('sad'), 'aside');
  assert.equal(toneMood('happy'), 'laugh');
  assert.equal(toneMood('bored'), 'calm');
  assert.equal(toneMood('nope'), null);
  assert.equal(toneMood(null), null);
  for (const tone of TONES) assert.ok(toneMood(tone), tone);
});
