// «¿Dónde dejé…?»: what is meant, the matching and her words (assets/android/place-core.js), in the 9 languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, normalize, stems, bestMatch, putItem, removeItem, readBook, emptyBook, sensitive, secretTalk, ageText, isWord, subject, itemText, words_, fill } from '../../app/src/main/assets/android/place-core.js';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const at = (days) => NOW - days * 86_400_000;

test('guardar: «dónde lo puse» en cada idioma (what con su artículo, where con su preposición)', () => {
  assert.deepEqual(parse('guardé el pasaporte en el cajón'), { kind: 'put', what: 'el pasaporte', where: 'en el cajón' });
  assert.deepEqual(parse('dejé las llaves en la bolsa azul'), { kind: 'put', what: 'las llaves', where: 'en la bolsa azul' });
  assert.deepEqual(parse('escondí el dinero debajo de la cama'), { kind: 'put', what: 'el dinero', where: 'debajo de la cama' });
  assert.deepEqual(parse('dejé mi cargador con mi mamá'), { kind: 'put', what: 'mi cargador', where: 'con mi mamá' });
  assert.deepEqual(parse('el pasaporte está en el cajón'), { kind: 'put', what: 'el pasaporte', where: 'en el cajón' });
  assert.deepEqual(parse('recuerda que guardé el pasaporte en el cajón'), { kind: 'put', what: 'el pasaporte', where: 'en el cajón' });
  assert.deepEqual(parse('acuérdate que dejé las llaves en la bolsa azul'), { kind: 'put', what: 'las llaves', where: 'en la bolsa azul' });
  assert.deepEqual(parse('I put my passport in the drawer'), { kind: 'put', what: 'my passport', where: 'in the drawer' });
  assert.deepEqual(parse('I left my keys under the plant'), { kind: 'put', what: 'my keys', where: 'under the plant' });
  assert.deepEqual(parse('my passport is in the drawer'), { kind: 'put', what: 'my passport', where: 'in the drawer' });
  assert.deepEqual(parse('the spare key is under the plant'), { kind: 'put', what: 'the spare key', where: 'under the plant' });
  assert.deepEqual(parse("j'ai mis mon passeport dans le tiroir"), { kind: 'put', what: 'mon passeport', where: 'dans le tiroir' });
  assert.deepEqual(parse('mon passeport est dans le tiroir'), { kind: 'put', what: 'mon passeport', where: 'dans le tiroir' });
  assert.deepEqual(parse('eu guardei o passaporte na gaveta'), { kind: 'put', what: 'o passaporte', where: 'na gaveta' });
  assert.deepEqual(parse('я положила паспорт в ящик'), { kind: 'put', what: 'паспорт', where: 'в ящик' });
  assert.deepEqual(parse('паспорт лежит в ящике'), { kind: 'put', what: 'паспорт', where: 'в ящике' });
  assert.deepEqual(parse('tôi để hộ chiếu trong ngăn kéo'), { kind: 'put', what: 'hộ chiếu', where: 'trong ngăn kéo' });
  assert.deepEqual(parse('パスポートを引き出しに置いた'), { kind: 'put', what: 'パスポート', where: '引き出しに' });
  assert.deepEqual(parse('パスポートは引き出しにあります'), { kind: 'put', what: 'パスポート', where: '引き出しに' });
  assert.deepEqual(parse('Ich habe den Pass in die Schublade gelegt'), { kind: 'put', what: 'den Pass', where: 'in die Schublade' });
  assert.deepEqual(parse('ho messo il passaporto nel cassetto'), { kind: 'put', what: 'il passaporto', where: 'nel cassetto' });
});

test('lo que no es un sitio no se guarda (sin preposición, sin artículo, idioma de otra cosa)', () => {
  assert.equal(parse('dejé de fumar'), null);
  assert.equal(parse('guardé silencio en la reunión'), null);
  assert.equal(parse('I left the room in a hurry'), null);
  assert.equal(parse('lo dejé en el cajón'), null); // "lo" sin referente
  assert.equal(parse('pon el pasaporte en el cajón'), null); // una orden, no un recuerdo
  assert.equal(parse('la reunión está a las 5'), null); // una hora no es un sitio
  assert.equal(parse('dejé el coche en el estacionamiento') !== null, true);
});

test('una pregunta es buscar o listar, nunca guardar', () => {
  assert.deepEqual(parse('¿dónde dejé el pasaporte?'), { kind: 'find', what: 'el pasaporte', explicit: true });
  assert.deepEqual(parse('¿dónde está mi cargador?'), { kind: 'find', what: 'mi cargador', explicit: false });
  assert.deepEqual(parse('where did I put my passport'), { kind: 'find', what: 'my passport', explicit: true });
  assert.deepEqual(parse('where is my charger?'), { kind: 'find', what: 'my charger', explicit: false });
  assert.deepEqual(parse('¿dónde dejé las llaves?'), { kind: 'find', what: 'las llaves', explicit: true });
  assert.deepEqual(parse('dónde guardé el pasaporte'), { kind: 'find', what: 'el pasaporte', explicit: true });
  assert.deepEqual(parse('où ai-je mis mon passeport ?'), { kind: 'find', what: 'mon passeport', explicit: true });
  assert.deepEqual(parse('où est mon passeport ?'), { kind: 'find', what: 'mon passeport', explicit: false });
  assert.deepEqual(parse('onde deixei o passaporte?'), { kind: 'find', what: 'o passaporte', explicit: true });
  assert.deepEqual(parse('где я положила паспорт?'), { kind: 'find', what: 'паспорт', explicit: true });
  assert.deepEqual(parse('где мой паспорт?'), { kind: 'find', what: 'мой паспорт', explicit: false });
  assert.deepEqual(parse('tôi để hộ chiếu ở đâu?'), { kind: 'find', what: 'hộ chiếu', explicit: true });
  assert.deepEqual(parse('パスポートはどこ？'), { kind: 'find', what: 'パスポート', explicit: false });
  assert.deepEqual(parse('パスポートどこに置いた？'), { kind: 'find', what: 'パスポート', explicit: true });
  assert.deepEqual(parse('wo habe ich den Pass hingelegt?'), { kind: 'find', what: 'den Pass', explicit: true });
  assert.deepEqual(parse('wo ist mein Pass?'), { kind: 'find', what: 'mein Pass', explicit: false });
  assert.deepEqual(parse('dove ho messo il passaporto?'), { kind: 'find', what: 'il passaporto', explicit: true });
  assert.deepEqual(parse('¿dónde está el baño?'), { kind: 'find', what: 'el baño', explicit: false });
  assert.equal(parse('¿dónde dejé eso?'), null); // un pronombre sin referente
  assert.equal(parse('¿guardé el pasaporte en el cajón?'), null); // pregunta, no es un recuerdo
});

test('listar, olvidar un sitio, olvidar todo', () => {
  assert.deepEqual(parse('qué cosas guardé'), { kind: 'list' });
  assert.deepEqual(parse('mis cosas guardadas'), { kind: 'list' });
  assert.deepEqual(parse('lista de lo que guardé'), { kind: 'list' });
  assert.deepEqual(parse('what did I put away'), { kind: 'list' });
  assert.deepEqual(parse('qu’est-ce que j’ai rangé'), { kind: 'list' });
  assert.deepEqual(parse('olvida dónde dejé el pasaporte'), { kind: 'forget', what: 'el pasaporte', explicit: true });
  assert.deepEqual(parse('forget where I put the passport'), { kind: 'forget', what: 'the passport', explicit: true });
  assert.deepEqual(parse('ya saqué el pasaporte del cajón'), { kind: 'forget', what: 'el pasaporte', explicit: false });
  assert.deepEqual(parse('ya no está el pasaporte en el cajón'), { kind: 'forget', what: 'el pasaporte', explicit: false });
  assert.deepEqual(parse('I took the passport out of the drawer'), { kind: 'forget', what: 'the passport', explicit: false });
  assert.deepEqual(parse('borra todo lo que te dije que guardé'), { kind: 'forgetAll' });
  assert.deepEqual(parse('forget everything I told you I stored'), { kind: 'forgetAll' });
  assert.deepEqual(parse('vergiss alles, was ich versteckt habe'), { kind: 'forgetAll' });
  assert.equal(parse('vergiss alles, was ich dir gesagt habe'), null); // dicho, no guardado: es de su memoria
  assert.equal(parse('全部忘れて、昨日の話'), null);
});

test('lo que no es de este cuaderno ni se entiende', () => {
  assert.equal(parse('llama a mamá'), null);
  assert.equal(parse('pon una alarma a las 7'), null);
  assert.equal(parse('gasté 120 en comida'), null);
  assert.equal(parse('recuérdame tomar agua a las 8'), null);
  assert.equal(parse('olvida que me gusta el café'), null);
  assert.equal(parse('olvida todo lo que te dije de mi madre'), null); // no dice que lo guardaste
  assert.equal(parse(''), null);
  assert.equal(parse('a'.repeat(300)), null);
});

test('un sitio muy largo o vacío no entra', () => {
  assert.equal(parse('guardé ' + 'x'.repeat(90) + ' en el cajón'), null);
  assert.equal(parse('guardé el pasaporte en ' + 'y'.repeat(90)), null);
  assert.equal(parse('guardé el pasaporte en '), null);
});

test('normalize: artículos, posesivos y acentos fuera; la forma de cada idioma', () => {
  assert.equal(normalize('el pasaporte'), normalize('mi pasaporte'));
  assert.equal(normalize('las llaves'), normalize('mis llaves'));
  assert.equal(normalize('cajón'), 'cajon');
  assert.equal(normalize("l'arbre"), 'arbre');
  assert.equal(normalize('my passport'), 'passport');
  assert.equal(normalize('мой паспорт'), 'паспорт');
  assert.equal(normalize('パスポートは'), normalize('パスポート'));
  assert.deepEqual(stems('llaves'), stems('la llave'));
  assert.deepEqual(stems('keys'), stems('my key'));
});

test('bestMatch: lo que se parece, lo más reciente, y los empates', () => {
  let book = emptyBook();
  book = putItem(book, { what: 'el pasaporte', where: 'en el cajón' }, at(60)).book;
  book = putItem(book, { what: 'las llaves', where: 'en la bolsa azul' }, at(10)).book;
  book = putItem(book, { what: 'las llaves de casa', where: 'con mi mamá' }, at(2)).book;
  assert.equal(bestMatch(book, 'mi pasaporte').hit.where, 'en el cajón');
  assert.equal(bestMatch(book, 'mis llaves de casa').hit.where, 'con mi mamá');
  assert.equal(bestMatch(book, 'llaves').hit.what, 'las llaves de casa'); // empate: gana lo más reciente
  assert.deepEqual(bestMatch(book, 'llaves').others.map((i) => i.where), ['en la bolsa azul']);
  assert.equal(bestMatch(book, 'cargador').hit, null);
  assert.equal(bestMatch(book, 'las llaves del coche').hit, null); // dos palabras de tres no bastan para algo que no está
  assert.equal(bestMatch(book, '').hit, null);
});

test('putItem: lo mismo reemplaza y dice dónde estaba; el tope de 200 se queda con lo más nuevo', () => {
  let book = putItem(emptyBook(), { what: 'el pasaporte', where: 'en el cajón' }, at(5)).book;
  const r = putItem(book, { what: 'mi pasaporte', where: 'en la maleta' }, at(1));
  assert.equal(r.book.items.length, 1);
  assert.equal(r.book.items[0].where, 'en la maleta');
  assert.equal(r.old.where, 'en el cajón');
  assert.equal(r.dropped, null);
  let big = emptyBook();
  for (let i = 0; i < 205; i++) big = putItem(big, { what: `cosa ${i}`, where: 'en el cajón' }, at(300 - i)).book;
  assert.equal(big.items.length, 200);
  assert.equal(big.items[0].what, 'cosa 5');
  const last = putItem(big, { what: 'cosa nueva', where: 'en la bolsa' }, NOW);
  assert.equal(last.dropped.what, 'cosa 5');
  assert.equal(removeItem(book, book.items[0]).items.length, 0);
});

test('readBook: tolerante (JSON roto, cosas sin sitio, tope de 200)', () => {
  assert.deepEqual(readBook('no es json'), emptyBook());
  assert.deepEqual(readBook('{"v":2,"items":[]}'), emptyBook());
  const b = readBook(JSON.stringify({ v: 1, items: [{ what: 'el pasaporte', where: 'en el cajón', t: NOW }, { what: '', where: 'x', t: NOW }, { what: 'y', t: 'no' }, null] }));
  assert.equal(b.items.length, 1);
  assert.equal(b.items[0].what, 'el pasaporte');
  const many = { v: 1, items: Array.from({ length: 260 }, (_, i) => ({ what: `cosa ${i}`, where: 'en el cajón', t: i })) };
  assert.equal(readBook(many).items.length, 200);
});

test('secretos: no se guardan números, contraseñas ni PIN con su valor', () => {
  assert.equal(sensitive('mi contraseña es 123456'), true);
  assert.equal(sensitive('my password is hunter2'), true);
  assert.equal(sensitive('el PIN es 4417'), true);
  assert.equal(sensitive('mi tarjeta 4111 1111 1111 1111'), true);
  assert.equal(sensitive('guardé el pasaporte en el cajón'), false);
  assert.equal(sensitive('guardé la contraseña en el cajón'), false); // dónde está la nota, no la contraseña
  assert.equal(secretTalk('mi contraseña es 123456'), true);
  assert.equal(secretTalk('cuánto son 123456 pesos'), false);
});

test('ageText: hoy, ayer, hace 3 meses, en cada idioma (Intl)', () => {
  assert.equal(ageText('es', at(0), NOW), 'hoy');
  assert.equal(ageText('es', at(1), NOW), 'ayer');
  assert.equal(ageText('es', at(90), NOW), 'hace 3 meses');
  assert.equal(ageText('en', at(90), NOW), '3 months ago');
  assert.equal(ageText('en', at(1), NOW), 'yesterday');
  assert.equal(ageText('fr', at(1), NOW), 'hier');
  assert.equal(ageText('de', at(3), NOW), 'vor 3 Tagen');
  assert.match(ageText('ja', at(90), NOW), /3 ?か月前/);
  assert.equal(ageText('ru', at(3), NOW), '3 дня назад');
  assert.match(ageText('vi', at(3), NOW), /3/);
  assert.match(ageText('it', at(90), NOW), /3 mesi fa/);
  assert.match(ageText('pt', at(400), NOW), /ano/);
});

test('plural y artículo: «está» o «están», «is» o «are», el nominativo alemán', () => {
  assert.equal(isWord('es', 'el pasaporte'), 'está');
  assert.equal(isWord('es', 'mis llaves'), 'están');
  assert.equal(isWord('en', 'my keys'), 'are');
  assert.equal(isWord('en', 'my passport'), 'is');
  assert.equal(isWord('fr', 'mes clés'), 'sont');
  assert.equal(isWord('it', 'le chiavi'), 'sono');
  assert.equal(isWord('ja', 'パスポート'), '');
  assert.equal(subject('de', 'den Pass'), 'Der Pass');
  assert.equal(subject('es', 'el pasaporte'), 'El pasaporte');
  assert.equal(itemText('ja', { what: 'パスポート', where: '引き出しに' }), 'パスポートは引き出しに');
  assert.equal(itemText('ru', { what: 'паспорт', where: 'в ящике' }), 'паспорт — в ящике');
});

test('sus frases: cada idioma tiene todas sus líneas', () => {
  const keys = ['saved', 'moved', 'found', 'ambiguous', 'notFound', 'list', 'listEmpty', 'more', 'forgot', 'nothingToForget', 'forgetAllAsk', 'forgetAllDone', 'forgetAllNo', 'refusedSecret', 'full'];
  for (const lang of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) {
    for (const k of keys) assert.ok(words_(lang)[k], `${lang}.${k}`);
    assert.ok(!/[😀-🙏🌀-🗿🚀-🛿]/u.test(Object.values(words_(lang)).join(' ')), `${lang} sin emojis`);
  }
  assert.equal(fill('Hola {what}', { what: 'x' }), 'Hola x');
});

test('la línea de encontrar: «El pasaporte está en el cajón. Me lo dijiste hace 3 meses.»', () => {
  const s = words_('es');
  const line = fill(s.found, { W: subject('es', 'el pasaporte'), is: isWord('es', 'el pasaporte'), where: 'en el cajón', when: ageText('es', at(90), NOW) });
  assert.equal(line, 'El pasaporte está en el cajón. Me lo dijiste hace 3 meses.');
});
