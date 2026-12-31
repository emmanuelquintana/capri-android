// Tu ánimo (1.18): what is understood in the 9 languages (mood-words.js), what is NOT taken (bare feelings belong to other
// detectors and to her AI), the score names and her lines. Node only: node --test tools/tests/mood-words.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parse, fold, SCORE_NAMES, TAG_NAMES, lineLogged, lineOffer, lineYes, lineNo, lineOpen, lineNone, lineAverage, lineRange, lineInsight,
} from '../../app/src/main/assets/android/mood-words.js';
import { TAGS } from '../../app/src/main/assets/android/mood-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

test('fold lower-cases, drops accents and marks, and straightens apostrophes', () => {
  assert.equal(fold('Ánimo  HOY’'), "animo hoy'");
  assert.equal(fold('Tâm trạng'), 'tam trang');
  assert.equal(fold('Stimmung ÄÖÜ'), 'stimmung aou');
  assert.equal(fold(null), '');
  assert.equal(fold('気分'), '気分');
});

test('a log with the day word and a mood word, in Spanish: the score follows the word', () => {
  assert.deepEqual(parse('hoy me siento bien'), { kind: 'log', score: 4 });
  assert.deepEqual(parse('Capri, hoy me siento muy bien'), { kind: 'log', score: 5 });
  assert.deepEqual(parse('hoy me siento mal'), { kind: 'log', score: 2 });
  assert.deepEqual(parse('hoy me siento fatal'), { kind: 'log', score: 1 });
  assert.deepEqual(parse('hoy me siento regular'), { kind: 'log', score: 3 });
  assert.deepEqual(parse('hoy me siento muy mal'), { kind: 'log', score: 1 }); // the stronger word wins
});

test('a number after the mood word is the score, and a number out of 1 to 5 asks for a range', () => {
  assert.deepEqual(parse('mi ánimo hoy es 4'), { kind: 'log', score: 4 });
  assert.deepEqual(parse('mi ánimo 5/5'), { kind: 'log', score: 5 });
  assert.deepEqual(parse('mi ánimo hoy es 7'), { kind: 'range' });
  assert.deepEqual(parse('registra mi ánimo 6'), { kind: 'range' });
  assert.deepEqual(parse('mood 0'), { kind: 'range' });
});

test('the words that open the page, and the month question', () => {
  assert.deepEqual(parse('registra mi ánimo'), { kind: 'open' });
  assert.deepEqual(parse('mi ánimo'), { kind: 'ask' });
  assert.deepEqual(parse('cómo he estado este mes'), { kind: 'ask' });
  assert.deepEqual(parse('how have I been'), { kind: 'ask' });
  assert.deepEqual(parse('comment je me suis senti'), { kind: 'ask' });
});

test('a mood log in each of the 9 languages', () => {
  const cases = {
    es: ['hoy me siento bien', 4],
    en: ['I feel good today', 4],
    fr: ["aujourd'hui je me sens bien", 4],
    pt: ['hoje me sinto mal', 2],
    ru: ['сегодня я чувствую себя хорошо', 4],
    vi: ['hôm nay mình cảm thấy tốt', 4],
    ja: ['今日は気分がいい', 4],
    de: ['heute fühle ich mich schlecht', 2],
    it: ['oggi mi sento bene', 4],
  };
  for (const lang of LANGS) {
    const [text, score] = cases[lang];
    assert.deepEqual(parse(text), { kind: 'log', score }, `${lang}: ${text}`);
  }
});

test('a mood number in each of the 9 languages', () => {
  const cases = {
    es: 'mi ánimo hoy es 4',
    en: 'rate my mood 3',
    fr: 'mon humeur aujourd’hui est 4',
    pt: 'meu ânimo hoje é 2',
    ru: 'моё настроение сегодня 4',
    vi: 'tâm trạng hôm nay là 4',
    ja: '今日の気分は4',
    de: 'meine Stimmung heute ist 4',
    it: 'il mio umore oggi è 4',
  };
  for (const lang of LANGS) assert.equal(parse(cases[lang])?.kind, 'log', lang);
  assert.equal(parse(cases.ja).score, 4);
  assert.equal(parse(cases.vi).score, 4);
});

test('the open and month questions in the 9 languages', () => {
  const opens = { es: 'registra mi ánimo', fr: 'enregistre mon humeur', de: 'meine Stimmung eintragen', it: 'registra il mio umore', ru: 'запиши моё настроение', ja: '気分を記録して' };
  for (const [lang, s] of Object.entries(opens)) assert.equal(parse(s)?.kind, 'open', lang);
  const asks = { es: 'mi ánimo', en: 'my mood', pt: 'meu ânimo', fr: 'mon humeur', ru: 'моё настроение', de: 'meine Stimmung', it: 'il mio umore', ja: '気分はどう' };
  for (const [lang, s] of Object.entries(asks)) assert.equal(parse(s)?.kind, 'ask', lang);
});

test('bare feelings are NOT a mood log (the feelings detectors own them)', () => {
  const bare = [
    'me siento cansada', 'estoy triste', 'me siento bien', 'estoy cansada hoy', 'tengo ansiedad', 'hoy estoy cansada',
    'I feel tired', 'I feel good', 'I am sad today',
    'je me sens fatiguée', 'je suis triste', 'je me sens bien',
    'me sinto cansada', 'estou triste', 'me sinto bem',
    'я чувствую усталость', 'я устал',
    'mình mệt', 'mình buồn',
    '疲れた', '悲しい',
    'ich fühle mich müde', 'ich bin traurig', 'ich fühle mich gut',
    'mi sento stanca', 'sono triste', 'mi sento bene',
  ];
  for (const s of bare) assert.equal(parse(s), null, s);
});

test('a sentence that says she is NOT well is not a log, and a question about today is not ours', () => {
  for (const s of ['hoy no me siento bien', 'ich fühle mich heute nicht gut', 'hoy me siento bien pero no mucho', '¿cómo te sientes hoy?', 'cómo estoy hoy', 'hoy me siento tan cansada', 'hoy me siento como un perro']) {
    assert.equal(parse(s), null, s);
  }
});

test('a long sentence is not a mood line; empty or non-text input is null', () => {
  assert.equal(parse('hoy me siento bien porque ayer fui al cine con mis amigas y luego cenamos todos juntos muy tarde'), null);
  assert.equal(parse(''), null);
  assert.equal(parse('   '), null);
  assert.equal(parse(null), null);
  assert.equal(parse(undefined), null);
});

test('her lines: every key exists in all 9 languages, and the score groups are right', () => {
  for (const lang of LANGS) {
    assert.ok(lineOffer(lang).length > 5, lang);
    assert.ok(lineYes(lang).length > 3, lang);
    assert.ok(lineNo(lang).length > 3, lang);
    assert.ok(lineOpen(lang).length > 3, lang);
    assert.ok(lineNone(lang).length > 10, lang);
    assert.ok(lineRange(lang).length > 5, lang);
    for (const s of [1, 2, 3, 4, 5]) assert.ok(lineLogged(lang, s).length > 5, `${lang} ${s}`);
    assert.ok(lineAverage(lang, 3, 3.5).length > 10, lang);
  }
  // the gentle group is for 1-2, neutral for 3, happy for 4-5; the pick chooses the variant
  assert.equal(lineLogged('es', 1, () => 'G'), 'G');
  assert.notEqual(lineLogged('es', 2), lineLogged('es', 3));
  assert.notEqual(lineLogged('es', 4, (list) => list[list.length - 1]), lineLogged('es', 4)); // the pick chooses the second variant
  assert.equal(lineLogged('es', 5), lineLogged('es', 4)); // same group
});

test('a language outside the 9 falls back to English in the lines', () => {
  assert.equal(lineOffer('xx'), lineOffer('en'));
  assert.equal(lineOpen(undefined), lineOpen('en'));
});

test('the average line uses the language decimal sign and fills the placeholders', () => {
  assert.match(lineAverage('es', 12, 3.4), /12 .* 3,4 sobre 5/);
  assert.match(lineAverage('en', 12, 3.4), /12 .* 3\.4 out of 5/);
  assert.match(lineAverage('de', 2, 4), /2 .* 4,0 von 5/);
  assert.match(lineAverage('ja', 2, 4), /4\.0/);
  assert.equal(lineAverage('es', 1, null).includes('{'), false);
});

test('the pattern sentence names the tag in the language and says higher or lower', () => {
  assert.match(lineInsight('es', 'sleep', 0.8), /«sueño».*0,8 más alto/);
  assert.match(lineInsight('en', 'sleep', -1.2), /“sleep”.*1\.2 lower/);
  assert.match(lineInsight('fr', 'work', 0.5), /«\s?travail\/école\s?»/);
  assert.match(lineInsight('ru', 'family', -0.6), /семья.*ниже/);
  assert.equal(lineInsight('xx', 'money', 0.9).includes('{'), false);
  assert.doesNotMatch(lineInsight('es', 'food', 0.6), /\{/);
});

test('the score names and the tag names exist in all 9 languages', () => {
  for (const s of [1, 2, 3, 4, 5]) for (const lang of LANGS) assert.ok(SCORE_NAMES[s][lang], `${s} ${lang}`);
  for (const t of TAGS) for (const lang of LANGS) assert.ok(TAG_NAMES[t][lang], `${t} ${lang}`);
  assert.equal(SCORE_NAMES[1].es, 'muy mal');
  assert.equal(SCORE_NAMES[5].en, 'very good');
  assert.equal(TAG_NAMES.sleep.es, 'sueño');
  assert.equal(TAG_NAMES.work.es, 'trabajo/escuela');
});
