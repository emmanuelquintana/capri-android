import test from 'node:test';
import assert from 'node:assert/strict';
import { askedLookup, shorten, lines } from '../../app/src/main/assets/android/lookup-core.js';

test('asks', () => {
  assert.equal(askedLookup('busca en wikipedia a Frida Kahlo'), 'Frida Kahlo');
  assert.equal(askedLookup('investiga la fotosíntesis'), 'fotosíntesis');
  assert.equal(askedLookup('cuéntame sobre los agujeros negros'), 'agujeros negros');
  assert.equal(askedLookup('look up the Eiffel Tower on wikipedia'), 'Eiffel Tower');
  assert.equal(askedLookup('tell me about volcanoes'), 'volcanoes');
  assert.equal(askedLookup('busca en internet cómo funciona un motor'), 'cómo funciona un motor');
  for (const t of ['busca zapatos en amazon', 'busca en google zapatos', 'abre spotify', 'qué hora es', 'busca la canción despacito']) assert.equal(askedLookup(t), null, t);
});
test('shorten', () => {
  assert.equal(shorten('Frida Kahlo (1907-1954) fue una pintora mexicana. Es muy famosa. Nació en Coyoacán.'), 'Frida Kahlo fue una pintora mexicana. Es muy famosa.');
  assert.ok(lines('xx').wait.includes('Wikipedia'));
});
