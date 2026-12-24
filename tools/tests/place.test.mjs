// «¿Dónde dejé…?» de punta a punta con un localStorage falso: se guarda aquí, se busca, se mueve, se olvida, y nada sale a la red.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
let fetched = 0;
globalThis.fetch = () => { fetched++; throw new Error('sin red'); };
const { placeAsk } = await import('../../app/src/main/assets/android/place.js');
const stored = () => JSON.parse(mem.get('capri.places') || '{"v":1,"items":[]}');

test('guarda, busca y dice cuándo se lo dijo; es privado y no sale a la red', () => {
  const saved = placeAsk('guardé el pasaporte en el cajón', 'es');
  assert.equal(saved.line, 'Anotado. El pasaporte está en el cajón.');
  assert.equal(saved.private, true); // shown here only: never her AI's context nor the account copy
  assert.equal(stored().items.length, 1);
  assert.equal(placeAsk('¿dónde dejé el pasaporte?', 'es').line, 'El pasaporte está en el cajón. Me lo dijiste hoy.');
  assert.equal(placeAsk('qué hora es', 'es'), null); // anything else is her chat's
  assert.equal(fetched, 0);
});

test('mover: lo nuevo y «antes lo tenías» lo viejo', () => {
  const r = placeAsk('guardé el pasaporte en la maleta', 'es');
  assert.match(r.line, /La maleta|El pasaporte está en la maleta\. Antes lo tenías en el cajón\./);
  assert.equal(placeAsk('¿dónde está mi pasaporte?', 'es').line, 'El pasaporte está en la maleta. Me lo dijiste hoy.');
  assert.equal(stored().items.length, 1);
});

test('dos cosas que se parecen: «tengo dos», y «dónde está» sin nada guardado se va al chat', () => {
  placeAsk('dejé las llaves en la bolsa azul', 'es');
  placeAsk('dejé las llaves de casa en el cajón', 'es');
  const two = placeAsk('¿dónde están las llaves?', 'es').line;
  assert.match(two, /^Tengo dos: /);
  assert.match(two, /las llaves de casa en el cajón/);
  assert.match(two, /las llaves en la bolsa azul/);
  assert.equal(placeAsk('¿dónde está el baño?', 'es'), null); // una pregunta cualquiera: la contesta su chat
});

test('«dónde dejé» de algo que no dijo: lo dice con franqueza y se ofrece a anotarlo', () => {
  const r = placeAsk('¿dónde dejé la cartera?', 'es');
  assert.equal(r.line, 'No me has dicho dónde está la cartera. Dime dónde lo guardaste y lo anoto.');
  assert.equal(r.face, 'look');
});

test('lista: lo que guardó; y vacía, cómo empezar', () => {
  const list = placeAsk('qué cosas guardé', 'es').line;
  assert.match(list, /^Tengo anotado: /);
  assert.match(list, /el pasaporte en la maleta/);
  assert.match(list, /las llaves de casa en el cajón/);
});

test('olvida un sitio, y después no lo encuentra', () => {
  assert.equal(placeAsk('olvida dónde dejé el pasaporte', 'es').line, 'Listo, olvidé dónde está el pasaporte.');
  assert.equal(placeAsk('¿dónde dejé el pasaporte?', 'es').line, 'No me has dicho dónde está el pasaporte. Dime dónde lo guardaste y lo anoto.');
  assert.equal(placeAsk('olvida dónde dejé el pasaporte', 'es').line, 'No tengo nada anotado de eso.');
});

test('borrar todo pide «sí»; un «no» no borra; cualquier otra cosa deja la pregunta', () => {
  assert.equal(placeAsk('borra todo lo que te dije que guardé', 'es').line, '¿Borro todo lo que me dijiste que guardaste? Di «sí» para confirmar.');
  assert.equal(placeAsk('no', 'es').line, 'Va, no olvido nada.');
  assert.equal(stored().items.length, 2);
  placeAsk('borra todo lo que te dije que guardé', 'es');
  assert.equal(placeAsk('otra cosa distinta', 'es'), null); // any other sentence clears the question
  assert.equal(stored().items.length, 2);
  placeAsk('borra todo lo que te dije que guardé', 'es');
  assert.equal(placeAsk('sí', 'es').line, 'Listo, olvidé todo lo que me dijiste que guardaste.');
  assert.equal(stored().items.length, 0);
});

test('lo que da la contraseña no se guarda, ni números', () => {
  const r = placeAsk('mi contraseña es 123456', 'es');
  assert.equal(r.line, 'Eso no lo anoto. Solo anoto dónde dejas las cosas, no contraseñas ni números.');
  assert.equal(r.face, 'aside');
  assert.equal(r.private, true);
  assert.equal(placeAsk('guardé la contraseña del wifi en el cajón de la sala 123456', 'es').line, 'Eso no lo anoto. Solo anoto dónde dejas las cosas, no contraseñas ni números.');
  assert.equal(stored().items.length, 0);
});

test('en inglés, francés, japonés, ruso (la app en su idioma, sus frases)', () => {
  assert.equal(placeAsk('I put my passport in the drawer', 'en').line, 'Got it. My passport is in the drawer.');
  assert.equal(placeAsk('where did I put my passport?', 'en').line, 'My passport is in the drawer. You told me today.');
  assert.equal(placeAsk('j’ai mis mon passeport dans le tiroir', 'fr').line, 'Noté. Mon passeport est dans le tiroir.');
  assert.equal(placeAsk('パスポートを引き出しに置いた', 'ja').line, 'わかった、パスポートは引き出しにあります。');
  assert.equal(placeAsk('я положила паспорт в ящик', 'ru').line, 'Запомнила. Паспорт — в ящик.');
  assert.equal(placeAsk('what did I put away', 'en').line.startsWith('Here’s what I have: '), true);
  assert.equal(fetched, 0);
});

test('lo que se guardó se borra solo del todo y el libro vuelve vacío', () => {
  const before = stored().items.length;
  placeAsk('dejé la cartera debajo de la cama', 'es');
  assert.equal(stored().items.length, before + 1);
  placeAsk('forget everything I told you I stored', 'en');
  placeAsk('yes', 'en');
  assert.equal(stored().items.length, 0);
});
