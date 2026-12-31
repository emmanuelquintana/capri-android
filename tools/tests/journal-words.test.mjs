// Diario por voz (1.18): what is understood in the 9 languages (journal-words.js), what is NOT taken, and her lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, isCancel, isDone, dayLabel, lineListen, lineSaved, lineOpen, lineFull, lineTrimmed, lineRead, lineReadNone, lineCancelled, lineDone, lineEmpty } from '../../app/src/main/assets/android/journal-words.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

test('a write phrase keeps the rest of the sentence, in its own spelling', () => {
  assert.deepEqual(parse('querido diario, hoy me fue bien'), { kind: 'write', text: 'hoy me fue bien' });
  assert.deepEqual(parse('Querido Diario: Hoy Fue Un Día DIFÍCIL'), { kind: 'write', text: 'Hoy Fue Un Día DIFÍCIL' });
  assert.deepEqual(parse('anota en mi diario que el café estuvo rico'), { kind: 'write', text: 'el café estuvo rico' });
  assert.deepEqual(parse('cuéntale a mi diario que hoy reí'), { kind: 'write', text: 'hoy reí' });
  assert.deepEqual(parse('dear diary, today I felt calm'), { kind: 'write', text: 'today I felt calm' });
  assert.deepEqual(parse('Capri, querido diario, hoy me sentí tranquila'), { kind: 'write', text: 'hoy me sentí tranquila' });
});

test('the write phrase in each of the 9 languages', () => {
  const cases = {
    es: 'querido diario, hoy fue buen día',
    en: 'dear diary, good day',
    fr: 'cher journal, bonne journée',
    pt: 'querido diário, bom dia',
    ru: 'дорогой дневник, сегодня хорошо',
    vi: 'nhật ký thân mến, hôm nay vui',
    ja: '日記に書いて、今日は良かった',
    de: 'liebes Tagebuch, heute war gut',
    it: 'caro diario, oggi bene',
  };
  for (const lang of LANGS) {
    const p = parse(cases[lang]);
    assert.equal(p?.kind, 'write', lang);
    assert.ok(p.text.length > 3, lang);
  }
  assert.equal(parse('日記に書いて、今日は良かった').text, '今日は良かった');
});

test('a bare write phrase (nothing after it) asks her to listen', () => {
  for (const s of ['querido diario', 'Querido diario.', 'dear diary', 'cher journal', 'escribe en mi diario', '日記に書いて', 'liebes Tagebuch']) {
    assert.deepEqual(parse(s), { kind: 'bare' }, s);
  }
});

test('opening the page: short sentences about the diary', () => {
  for (const s of ['mi diario', 'abre mi diario', 'abre el diario', 'open my diary', 'mon journal', 'mein Tagebuch', 'il mio diario', 'мой дневник', '私の日記', 'nhật ký của tôi']) {
    assert.deepEqual(parse(s), { kind: 'open' }, s);
  }
});

test('reading back a day: «lee mi diario de ayer» and «qué escribí ayer»', () => {
  assert.deepEqual(parse('lee mi diario de ayer'), { kind: 'read', day: 'yesterday' });
  assert.deepEqual(parse('qué escribí ayer'), { kind: 'read', day: 'yesterday' });
  assert.deepEqual(parse('qué escribí hoy'), { kind: 'read', day: 'today' });
  assert.deepEqual(parse('read my diary from yesterday'), { kind: 'read', day: 'yesterday' });
  assert.deepEqual(parse('what did I write yesterday'), { kind: 'read', day: 'yesterday' });
  assert.deepEqual(parse('lies mein Tagebuch von gestern'), { kind: 'read', day: 'yesterday' });
  assert.deepEqual(parse('Что я писала вчера'), { kind: 'read', day: 'yesterday' });
});

test('her own words do NOT take other features’ sentences', () => {
  const others = [
    'tomé un vaso de agua', 'gasté 120 en comida', 'recuérdame tomar agua a las 5', 'cuéntame un chiste',
    'me siento cansada', 'hoy me siento bien', 'llámame', 'crea la rutina modo estudio: abre spotify',
    'mi ánimo hoy es 4', 'respiremos un poco', 'cuéntame un cuento para dormir', 'anota leche en la lista de la compra',
    'recuérdame mi diario de la cita a las 5 pm', 'pon la alarma a las 7',
  ];
  for (const s of others) assert.equal(parse(s), null, s);
});

test('empty or huge input is nothing', () => {
  assert.equal(parse(''), null);
  assert.equal(parse('   '), null);
  assert.equal(parse(null), null);
  assert.equal(parse('x'.repeat(5000)), null);
});

test('cancel and done words, exact and folded', () => {
  assert.equal(isCancel('cancela'), true);
  assert.equal(isCancel('Olvídalo.'), true);
  assert.equal(isCancel('cancel'), true);
  assert.equal(isCancel('no quiero cancelar mi plan del sábado'), false);
  assert.equal(isDone('listo'), true);
  assert.equal(isDone('ya'), true);
  assert.equal(isDone('done'), true);
  assert.equal(isDone('ya lo hice'), false);
});

test('dayLabel and her lines, in the 9 languages, never empty', () => {
  for (const lang of LANGS) {
    assert.ok(dayLabel(lang, 'yesterday').length > 1, lang);
    assert.ok(dayLabel(lang, 'today').length > 1, lang);
    for (const f of [lineListen, lineSaved, lineOpen, lineFull, lineReadNone, lineCancelled, lineDone, lineEmpty]) assert.ok(f(lang).length > 3, lang);
    assert.ok(lineTrimmed(lang, '2020-01-01').includes('2020-01-01'), lang);
    assert.ok(lineRead(lang, 'yesterday', 'hola').includes('hola'), lang);
  }
  assert.equal(lineSaved('xx'), lineSaved('en'));
});

test('lineRead capitalises the day and takes a pick', () => {
  assert.equal(lineRead('es', 'yesterday', 'bien'), 'Ayer escribiste: «bien»');
  assert.equal(lineSaved('es', (l) => l[1]), 'Listo, queda en tu diario.');
});
