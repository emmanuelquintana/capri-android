// «Listas por voz»: lo que se entiende en las 9 lenguas, el libro, la mezcla, los límites y el texto del enlace (assets/android/lists-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../app/src/main/assets/android/lists-core.js';

const { parse, words, merge, prune, addItems, markDone, removeItems, clearDone, clearAll, createList, openItems, packLink, unpackLink, readBook, emptyBook, listKeyFor, itemKey, MAX_LISTS, MAX_ITEMS, MAX_TEXT, MAX_NAME, TOMB_MS, LANGS, DEFAULT_KEY } = L;
const LANGS9 = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const NOW = 1_800_000_000_000;

// ---- what she understands, per language (one per kind where the language has the words) ----
const CASES = [
  ['es', 'agrega leche al súper', 'add', ['leche']], ['es', 'añade leche, huevos y pan a la lista', 'add', ['leche', 'huevos', 'pan']], ['es', 'pon pan en mi lista de compras', 'add', ['pan']],
  ['es', 'apunta tortillas', 'add', ['tortillas']], ['es', 'me falta leche', 'add', ['leche']], ['es', 'se acabó el papel', 'add', ['papel']],
  ['es', '¿qué me falta?', 'show', null], ['es', 'qué hay en la lista del súper', 'show', null], ['es', 'lee mi lista de pendientes', 'show', null],
  ['es', 'ya compré la leche', 'done', ['leche']], ['es', 'tacha el pan de la lista de regalos', 'done', ['pan']],
  ['es', 'quita leche de la lista', 'remove', ['leche']], ['es', 'borra el pan del súper', 'remove', ['pan']],
  ['es', 'limpia lo comprado', 'clearDone', null], ['es', 'borra la lista del súper', 'clearAll', null], ['es', 'vacía la lista de regalos', 'clearAll', null],
  ['es', 'crea una lista de regalos', 'create', 'regalos'], ['es', 'nueva lista llamada viaje', 'create', 'viaje'], ['es', 'qué listas tengo', 'lists', null],
  ['en', 'add milk to the shopping list', 'add', ['milk']], ['en', 'put eggs on my list', 'add', ['eggs']], ['en', 'got the milk', 'done', ['milk']], ['en', 'remove eggs from the groceries', 'remove', ['eggs']],
  ['en', 'what\'s on my list', 'show', null], ['en', 'clear what I bought', 'clearDone', null], ['en', 'create a list called trip', 'create', 'trip'], ['en', 'what lists do I have', 'lists', null],
  ['fr', 'ajoute du lait et des œufs aux courses', 'add', ['lait', 'œufs']], ['fr', 'j\'ai acheté le pain', 'done', ['pain']], ['fr', 'enlève le lait de la liste', 'remove', ['lait']],
  ['fr', 'qu\'est-ce qu\'il me manque ?', 'show', null], ['fr', 'vide ce qui est coché', 'clearDone', null], ['fr', 'crée une liste vacances', 'create', 'vacances'], ['fr', 'quelles listes j\'ai', 'lists', null],
  ['pt', 'adiciona leite e ovos na lista de compras', 'add', ['leite', 'ovos']], ['pt', 'já comprei o pão', 'done', ['pão']], ['pt', 'tira o leite da lista', 'remove', ['leite']],
  ['pt', 'o que falta na lista', 'show', null], ['pt', 'limpa o comprado', 'clearDone', null], ['pt', 'cria uma lista chamada viagem', 'create', 'viagem'], ['pt', 'minhas listas', 'lists', null],
  ['ru', 'добавь молоко и хлеб в список покупок', 'add', ['молоко', 'хлеб']], ['ru', 'купил молоко', 'done', ['молоко']], ['ru', 'убери хлеб из списка', 'remove', ['хлеб']],
  ['ru', 'что нужно купить', 'show', null], ['ru', 'очисти купленное', 'clearDone', null], ['ru', 'создай список подарков', 'create', 'подарков'], ['ru', 'какие у меня списки', 'lists', null],
  ['vi', 'thêm sữa và trứng vào danh sách', 'add', ['sữa', 'trứng']], ['vi', 'đã mua bánh mì', 'done', ['bánh mì']], ['vi', 'xóa sữa khỏi danh sách', 'remove', ['sữa']],
  ['vi', 'mình còn thiếu gì', 'show', null], ['vi', 'tạo danh sách quà', 'create', 'quà'], ['vi', 'danh sách của tôi', 'lists', null],
  ['de', 'füge Milch und Eier zum Einkauf hinzu', 'add', ['Milch', 'Eier']], ['de', 'Milch gekauft', 'done', ['Milch']], ['de', 'lösche Milch von der Liste', 'remove', ['Milch']],
  ['de', 'was fehlt mir', 'show', null], ['de', 'erstelle eine Liste namens Urlaub', 'create', 'Urlaub'], ['de', 'welche Listen habe ich', 'lists', null], ['de', 'Milch ist alle', 'add', ['Milch']],
  ['it', 'aggiungi latte e uova alla spesa', 'add', ['latte', 'uova']], ['it', 'ho comprato il pane', 'done', ['pane']], ['it', 'togli il latte dalla lista', 'remove', ['latte']],
  ['it', 'cosa manca', 'show', null], ['it', 'svuota la lista della spesa', 'clearAll', null], ['it', 'crea una lista chiamata regali', 'create', 'regali'], ['it', 'quali liste ho', 'lists', null],
  ['ja', '牛乳と卵を買い物リストに追加', 'add', ['牛乳', '卵']], ['ja', '牛乳を買った', 'done', ['牛乳']], ['ja', '卵をリストから消して', 'remove', ['卵']],
  ['ja', '買い物リストを見せて', 'show', null], ['ja', '足りないもの', 'show', null], ['ja', '買ったものを消して', 'clearDone', null], ['ja', 'リストを作って', 'create', ''], ['ja', '買い物リストはいくつ', null, null],
];
for (const [lang, said, kind, want] of CASES) {
  test(`${lang}: «${said}» → ${kind ?? 'nada'}`, () => {
    const got = parse(said, lang);
    if (!kind) { assert.equal(got, null); return; }
    assert.equal(got?.kind, kind);
    if (Array.isArray(want)) assert.deepEqual(got.items, want);
    if (typeof want === 'string') assert.equal(got.name ?? got.list?.name, want);
  });
}
test('cada lengua tiene sus palabras para todo lo que dice Capri', () => {
  for (const l of LANGS9) {
    assert.ok(LANGS.includes(l));
    for (const k of ['defaultName', 'added1', 'addedN', 'there', 'shown', 'shownMore', 'empty', 'doneOk', 'notFound', 'removed', 'clearedDone', 'clearedNone', 'askClearAll', 'clearedAll', 'cancelClear', 'created', 'existsAlready', 'noLists', 'lists', 'full', 'fullLists', 'tooLong', 'noItems', 'noSuchList', 'and']) {
      assert.equal(typeof words(l)[k], 'string', `${l}.${k}`);
    }
    assert.ok(parse(['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'].includes(l) ? 'agrega leche' : '', l));
  }
});
test('lo que no es lista: recordatorios, gastos, música, llamadas, rutinas, la hora', () => {
  for (const t of ['recuérdame comprar leche', 'recuerda que guardé mis llaves', 'gasté 120 en comida', 'apunta 120 en comida', 'pon dulce soledad', 'pon música',
    'pon música en la lista de reproducción', 'pon una alarma a las 7', 'llama a mamá', 'cuánto llevo este mes', 'crea la rutina modo estudio: abre spotify',
    'mi resumen del día', 'qué hora es', 'me falta tiempo', 'se acabó la batería', 'compré 2 boletos', 'dime que hay de nuevo', 'I need a break', 'dicta un mensaje', '']) {
    assert.equal(parse(t, 'es'), null, t);
  }
});
test('el ruido de la frase no cuenta: capri, por favor, signos', () => {
  assert.equal(parse('Capri, agrega leche al súper, por favor', 'es').items[0], 'leche');
  assert.equal(parse('¡Oye! agrega pan!', 'es').items[0], 'pan');
  assert.equal(parse('agrega 2 huevos al súper', 'es').items[0], '2 huevos');
  assert.equal(parse('apunta 120 en comida', 'es'), null); // digits only with a list word
});
test('el nombre de una lista: la de compras es la de siempre; otra lista tiene su nombre', () => {
  assert.equal(parse('agrega pan a la lista de compras', 'es').list, null);
  assert.equal(parse('agrega pan a la lista de regalos', 'es').list.name, 'regalos');
  assert.equal(listKeyFor(null), DEFAULT_KEY);
  assert.equal(listKeyFor('Súper'), DEFAULT_KEY);
  assert.equal(listKeyFor('Regalos de Navidad'), 'regalos de navidad');
});

// ---- the book ----
const book0 = () => emptyBook();
const shop = { key: DEFAULT_KEY, name: 'Súper' };
test('agregar: cuenta lo que entró, lo que ya estaba y lo que es muy largo', () => {
  let b = addItems(book0(), shop, ['leche', 'huevos'], NOW).book;
  const again = addItems(b, shop, ['Leches', 'pan'], NOW + 1);
  assert.deepEqual(again.added, ['pan']);
  assert.deepEqual(again.there, ['leche']); // "Leches" es lo mismo que "leche" (el plural no cuenta): te digo lo que ya estaba
  const long = addItems(b, shop, ['x'.repeat(MAX_TEXT + 1)], NOW);
  assert.equal(long.tooLong.length, 1);
  assert.equal(long.added.length, 0);
});
test('límites: 20 listas, 200 cosas por lista, el nombre de 40 letras', () => {
  let b = book0();
  for (let i = 0; i < MAX_LISTS; i++) b = createList(b, { key: `l${i}`, name: `L${i}` }, NOW).book;
  assert.equal(createList(b, { key: 'otra', name: 'otra' }, NOW).full, true);
  assert.equal(addItems(b, { key: 'otra', name: 'otra' }, ['x'], NOW).fullLists, true);
  let c = book0();
  const many = Array.from({ length: MAX_ITEMS + 5 }, (_, i) => `cosa ${i}`);
  const r = addItems(c, shop, many, NOW);
  assert.equal(r.added.length, MAX_ITEMS);
  assert.equal(r.full, true);
  assert.ok(listKeyFor('x'.repeat(60)).length <= MAX_NAME);
});
test('tachar, quitar y limpiar lo marcado; lo que se borra queda en la papelera (para la mezcla)', () => {
  let b = addItems(book0(), shop, ['leche', 'pan', 'huevos'], NOW).book;
  const d = markDone(b, DEFAULT_KEY, ['leche', 'jabón'], NOW + 1);
  assert.deepEqual(d.done, ['leche']);
  assert.deepEqual(d.missing, ['jabón']);
  const c = clearDone(d.book, DEFAULT_KEY, NOW + 2);
  assert.equal(c.n, 1);
  assert.deepEqual(openItems(c.book).map((i) => i.text), ['pan', 'huevos']);
  const r = removeItems(c.book, DEFAULT_KEY, ['pan'], NOW + 3);
  assert.deepEqual(openItems(r.book).map((i) => i.text), ['huevos']);
  assert.equal(r.book.lists[DEFAULT_KEY].items.pan.x, true);
});
test('borrar una lista entera la deja en la papelera con todo lo que tenía', () => {
  const b = clearAll(addItems(book0(), shop, ['leche'], NOW).book, DEFAULT_KEY, NOW + 1);
  assert.equal(b.lists[DEFAULT_KEY].x, true);
  assert.deepEqual(openItems(b), []);
  // otra copia con la misma leche, de antes, no la trae de vuelta
  const old = addItems(book0(), shop, ['leche'], NOW).book;
  assert.deepEqual(openItems(merge(b, old)), []);
});
test('la mezcla: por lista y por cosa gana el último cambio; empate, lo borrado gana; siempre igual en cualquier orden', () => {
  const a = addItems(book0(), shop, ['leche'], NOW).book;
  const b = removeItems(a, DEFAULT_KEY, ['leche'], NOW + 5).book;
  assert.deepEqual(merge(a, b), merge(b, a));
  assert.deepEqual(openItems(merge(a, b)), []);
  const tie = { lists: { [DEFAULT_KEY]: { key: DEFAULT_KEY, name: 'Súper', at: NOW, items: { pan: { t: 'pan', d: 0, at: NOW } } } }, v: 1 };
  const tieDel = { lists: { [DEFAULT_KEY]: { key: DEFAULT_KEY, name: 'Súper', at: NOW, items: { pan: { t: 'pan', d: 0, at: NOW, x: true } } } }, v: 1 };
  assert.deepEqual(merge(tie, tieDel), merge(tieDel, tie));
  assert.equal(merge(tie, tieDel).lists[DEFAULT_KEY].items.pan.x, true);
});
test('la mezcla es idempotente y conmutativa (dos celulares con cambios distintos convergen)', () => {
  const base = addItems(book0(), shop, ['leche', 'pan'], NOW).book;
  const phone = markDone(base, DEFAULT_KEY, ['leche'], NOW + 10).book;
  const pc = addItems(base, shop, ['huevos'], NOW + 20).book;
  const ab = merge(phone, pc);
  const ba = merge(pc, phone);
  assert.deepEqual(ab, ba);
  assert.deepEqual(merge(ab, ab), ab);
  assert.deepEqual(merge(ab, pc), ab);
  assert.deepEqual(openItems(ab).map((i) => i.text).sort(), ['huevos', 'pan']);
});
test('la papelera de 30 días: lo borrado hace más de 30 días se va; lo reciente se queda', () => {
  const b = removeItems(addItems(book0(), shop, ['leche', 'pan'], NOW).book, DEFAULT_KEY, ['leche', 'pan'], NOW).book;
  assert.equal(Object.keys(prune(b, NOW + 1000).lists[DEFAULT_KEY].items).length, 2);
  assert.equal(Object.keys(prune(b, NOW + TOMB_MS + 1).lists[DEFAULT_KEY].items).length, 0);
});
test('lo que se ve abierto: sin lo tachado ni lo borrado, en orden de lista', () => {
  let b = addItems(book0(), { key: 'regalos', name: 'Regalos' }, ['libro'], NOW).book;
  b = addItems(b, shop, ['leche', 'pan'], NOW + 1).book;
  b = markDone(b, DEFAULT_KEY, ['pan'], NOW + 2).book;
  assert.deepEqual(openItems(b), [{ list: 'Regalos', text: 'libro' }, { list: 'Súper', text: 'leche' }]);
});

// ---- the link text ----
test('el texto del enlace: ida y vuelta, con su cabeza, sin lo viejo', () => {
  const b = addItems(book0(), shop, ['leche'], NOW).book;
  const text = packLink(b, NOW);
  assert.ok(text.startsWith('capri-lists/1\n'));
  assert.deepEqual(openItems(unpackLink(text)), openItems(b));
  assert.equal(unpackLink('hola'), null);
  assert.equal(unpackLink('capri-lists/1\n{no es json'), null);
  assert.equal(unpackLink('capri-lists/1\n[1,2]').lists && Object.keys(unpackLink('capri-lists/1\n[1,2]').lists).length, 0);
});
test('lo que llega del enlace no se confía: etiquetas fuera, tamaños acotados, formas raras descartadas', () => {
  const hostile = { v: 1, lists: { x: { key: 'x', name: '<img src=x onerror=alert(1)>', at: NOW, items: { y: { t: '<b>hola</b>\u0007', d: 'si', at: NOW }, z: null, w: { t: 'x'.repeat(500), at: NOW } } } }, zz: 1 };
  const got = unpackLink('capri-lists/1\n' + JSON.stringify(hostile));
  assert.ok(!JSON.stringify(got).includes('<'));
  assert.ok(!JSON.stringify(got).includes('\u0007'));
  assert.equal(got.lists.x.items.y.t, 'bhola/b');
  assert.ok(got.lists.x.items.w.t.length <= MAX_TEXT);
  assert.equal(got.lists.x.items.z, undefined);
  assert.ok([0, 1].includes(got.lists.x.items.y.d));
});
test('el texto del enlace cabe en 150 KB aunque la lista esté llena', () => {
  let b = book0();
  for (let i = 0; i < MAX_LISTS; i++) {
    const items = Object.fromEntries(Array.from({ length: MAX_ITEMS }, (_, k) => [`x${i}-${k}`, { t: 'ñ'.repeat(MAX_TEXT), d: 0, at: NOW + k }]));
    b.lists[`l${i}`] = { key: `l${i}`, name: `L${i}`, at: NOW, items };
  }
  const text = packLink(b, NOW);
  assert.ok(new TextEncoder().encode(text).length <= 150 * 1024);
  assert.ok(unpackLink(text));
});
test('readBook: un libro roto es un libro vacío; el de hoy se lee igual', () => {
  assert.deepEqual(readBook('{roto'), emptyBook());
  assert.deepEqual(readBook(null), emptyBook());
  const b = addItems(book0(), shop, ['leche'], NOW).book;
  assert.deepEqual(readBook(JSON.stringify(b)), b);
});
