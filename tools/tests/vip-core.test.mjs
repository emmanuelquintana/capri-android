// node --test tools/tests/   («Personas importantes», 1.18: what you say about the people whose messages she announces)
import test from 'node:test';
import assert from 'node:assert/strict';
import { VIP_ASK, parse, splitNames, cleanName, lines, T } from '../../app/src/main/assets/android/vip-core.js';

test('only: the people whose messages she announces', () => {
  assert.deepEqual(parse('avísame solo si escribe mi mamá', 'es'), { kind: 'only', names: ['mamá'] });
  assert.deepEqual(parse('avísame solo de mi mamá y de Juan', 'es'), { kind: 'only', names: ['mamá', 'Juan'] });
  assert.deepEqual(parse('solo avísame cuando me escriba Ana', 'es'), { kind: 'only', names: ['Ana'] });
  assert.deepEqual(parse('solo avisos de mi mamá', 'es'), { kind: 'only', names: ['mamá'] });
  assert.deepEqual(parse('only notify me if mom texts', 'en'), { kind: 'only', names: ['mom'] });
  assert.deepEqual(parse('only tell me about messages from Ana and Juan', 'en'), { kind: 'only', names: ['Ana', 'Juan'] });
  assert.deepEqual(parse('only alert me for mom', 'en'), { kind: 'only', names: ['mom'] });
  assert.deepEqual(parse('préviens-moi seulement si maman écrit', 'fr'), { kind: 'only', names: ['maman'] });
  assert.deepEqual(parse('avise-me só se minha mãe escrever', 'pt'), { kind: 'only', names: ['mãe'] });
  assert.deepEqual(parse('avvisami solo se scrive mamma', 'it'), { kind: 'only', names: ['mamma'] });
  assert.deepEqual(parse('предупреждай меня только если пишет мама', 'ru'), { kind: 'only', names: ['мама'] });
  assert.deepEqual(parse('お母さんからだけ知らせて', 'ja'), { kind: 'only', names: ['お母さん'] });
  assert.deepEqual(parse('chỉ báo cho tôi khi mẹ nhắn', 'vi'), { kind: 'only', names: ['mẹ'] });
  assert.deepEqual(parse('benachrichtige mich nur wenn Mama schreibt', 'de'), { kind: 'only', names: ['Mama'] });
});

test('only without a name: still a request, the caller says what is missing', () => {
  assert.deepEqual(parse('avísame solo si escribe', 'es'), { kind: 'only', names: [] });
});

test('add and remove', () => {
  assert.deepEqual(parse('avísame también si escribe Pedro', 'es'), { kind: 'add', names: ['Pedro'] });
  assert.deepEqual(parse('agrega a mi hermano a mis personas importantes', 'es'), { kind: 'add', names: ['hermano'] });
  assert.deepEqual(parse('also notify me if Pedro writes', 'en'), { kind: 'add', names: ['Pedro'] });
  assert.deepEqual(parse('add Pedro to my important people', 'en'), { kind: 'add', names: ['Pedro'] });
  assert.deepEqual(parse('quita a Pedro de mis personas importantes', 'es'), { kind: 'remove', names: ['Pedro'] });
  assert.deepEqual(parse('remove Pedro from my important people', 'en'), { kind: 'remove', names: ['Pedro'] });
  assert.deepEqual(parse('ajoute Marc à mes personnes importantes', 'fr'), { kind: 'add', names: ['Marc'] });
  assert.deepEqual(parse('entferne Lena aus meinen wichtigen Personen', 'de'), { kind: 'remove', names: ['Lena'] });
});

test('off and list', () => {
  for (const s of ['avísame de todos otra vez', 'ya no filtres mis mensajes', 'desactiva personas importantes']) assert.deepEqual(parse(s, 'es'), { kind: 'off' }, s);
  for (const s of ['notify me about everyone again', 'turn off important people']) assert.deepEqual(parse(s, 'en'), { kind: 'off' }, s);
  for (const s of ['quiénes son mis personas importantes', '¿quiénes son mis personas importantes?']) assert.deepEqual(parse(s, 'es'), { kind: 'list' }, s);
  assert.deepEqual(parse('who are my important people', 'en'), { kind: 'list' });
});

test('names are split on commas and «y / and / e / et / und / и» and cleaned', () => {
  assert.deepEqual(splitNames('mi mamá, Juan y Ana'), ['mamá', 'Juan', 'Ana']);
  assert.deepEqual(splitNames('Ana and Juan'), ['Ana', 'Juan']);
  assert.deepEqual(splitNames('Marco e Anna'), ['Marco', 'Anna']);
  assert.deepEqual(splitNames('Paul et Léa'), ['Paul', 'Léa']);
  assert.deepEqual(splitNames('Hans und Lena'), ['Hans', 'Lena']);
  assert.deepEqual(splitNames('Иван и Аня'), ['Иван', 'Аня']);
  assert.equal(cleanName('a mi hermano'), 'hermano');
  assert.equal(cleanName('de Juan'), 'Juan');
  assert.equal(cleanName('mi'), 'mi'); // one word is the name itself
  assert.equal(cleanName('  '), '');
  assert.ok(cleanName('x'.repeat(80)).length <= 40);
});

test('phrases about something else are not the people list', () => {
  for (const s of ['qué me perdí', 'avísame a las 5', 'recuérdame llamar a mi mamá', 'pon música', 'what did I miss', 'what time is it', 'recuérdame comprar pan']) {
    assert.equal(parse(s, 'es'), null, s);
    assert.equal(parse(s, 'en'), null, s);
  }
  assert.equal(parse('', 'es'), null);
  assert.equal(parse(null, 'es'), null);
});

test('the phrases of the list are seen by the first check', () => {
  assert.ok(VIP_ASK.test('avísame solo si escribe mi mamá'));
  assert.ok(!VIP_ASK.test('qué me perdí'));
});

test('the lines: 9 languages, the same keys, filled in', () => {
  const keys = Object.keys(T.es).sort();
  assert.equal(Object.keys(T).length, 9);
  for (const lg of Object.keys(T)) {
    assert.deepEqual(Object.keys(T[lg]).sort(), keys, lg);
    for (const k of keys) assert.ok(T[lg][k].length > 0, `${lg}.${k}`);
  }
  assert.equal(lines('xx'), T.en);
  assert.match(lines('es').only, /solo te aviso si escribe/);
});
