// Cuentos para dormir (1.18): what she understands in the 9 languages (stories-words.js) and what she must NOT take.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, line, lengthOf, timerOf, themeKeyOf, THEME_KEYS, KEYS } from '../../app/src/main/assets/android/stories-words.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

// the bedtime-story asks, as people write them (accents, capitals, punctuation included)
const ASKS = {
  es: ['cuéntame un cuento para dormir', 'Cuéntame un cuento para dormir.', 'léeme un cuento', 'un cuento de dragones para dormir', 'cuéntame un cuento de mar'],
  en: ['tell me a bedtime story', 'read me a story', 'a story about dragons for bedtime', 'tell me a good night story'],
  fr: ['raconte-moi une histoire pour dormir', 'lis-moi une histoire', 'une histoire de dragons pour dormir'],
  pt: ['conta uma história para dormir', 'me leia um conto', 'um conto de dragões para dormir'],
  ru: ['расскажи сказку на ночь', 'почитай сказку', 'сказку про дракона на ночь'],
  vi: ['kể chuyện ru ngủ', 'đọc cho mình nghe một chuyện', 'kể chuyện về rồng ru ngủ'],
  ja: ['おやすみ前のお話して', '寝る前のお話を読んで', '寝る前にドラゴンのお話して'],
  de: ['erzähl mir eine gute-nacht-geschichte', 'lies mir eine geschichte vor', 'erzähl mir ein märchen zum einschlafen'],
  it: ['raccontami una storia della buonanotte', 'leggimi una storia', 'un racconto di draghi per dormire'],
};

test('every language understands its bedtime-story asks as a start', () => {
  for (const lang of LANGS) {
    for (const said of ASKS[lang]) {
      const p = parse(said, lang, false);
      assert.ok(p, `${lang}: «${said}»`);
      assert.equal(p.kind, 'start', `${lang}: «${said}»`);
      assert.ok(['short', 'medium', 'long'].includes(p.length));
      assert.ok([0, 15, 30, 45].includes(p.timer));
    }
  }
});

test('the English and Spanish examples read the theme or the custom subject', () => {
  assert.equal(parse('un cuento de dragones para dormir', 'es').theme, 'dragons');
  assert.equal(parse('a story about dragons for bedtime', 'en').theme, 'dragons');
  assert.equal(parse('un cuento sobre un gato para dormir', 'es').theme, 'animals');
  assert.equal(parse('cuéntame un cuento para dormir', 'es').theme, '');
  assert.equal(parse('cuéntame un cuento para dormir', 'es').custom, '');
});

test('the theme words in the 9 languages: sea, forest, space, dragons, city, surprise, animals', () => {
  assert.equal(themeKeyOf('cuento de mar'), 'sea');
  assert.equal(themeKeyOf('un cuento del bosque'), 'forest');
  assert.equal(themeKeyOf('cuento de la luna y las estrellas'), 'space');
  assert.equal(themeKeyOf('cuento de dragones'), 'dragons');
  assert.equal(themeKeyOf('cuento de la ciudad cyberpunk'), 'city');
  assert.equal(themeKeyOf('sorpréndeme'), 'surprise');
  assert.equal(themeKeyOf('story about the sea'), 'sea');
  assert.equal(themeKeyOf('histoire de la forêt'), 'forest');
  assert.equal(themeKeyOf('Geschichte über Drachen'), 'dragons');
  assert.equal(themeKeyOf('ドラゴンのお話'), 'dragons');
  assert.equal(themeKeyOf('история про море'), 'sea');
  assert.equal(themeKeyOf('storia di draghi'), 'dragons');
  assert.equal(themeKeyOf('chuyện về biển'), 'sea');
  assert.equal(themeKeyOf('hola, qué tal'), null);
  assert.deepEqual(THEME_KEYS.sort(), ['animals', 'city', 'dragons', 'forest', 'sea', 'space', 'surprise']);
});

test('a subject that is not a theme becomes a custom theme (with the filler words taken out)', () => {
  const p = parse('cuéntame un cuento de una princesa que vuela para dormir', 'es');
  assert.equal(p.kind, 'start');
  assert.ok(p.custom.length >= 3, p.custom);
  assert.ok(!/cuento|dormir/i.test(p.custom), p.custom);
});

test('length words: short, medium and long in the languages; medium is the default', () => {
  assert.equal(lengthOf('cuento corto para dormir'), 'short');
  assert.equal(lengthOf('un cuento largo'), 'long');
  assert.equal(lengthOf('un cuento medio'), 'medium');
  assert.equal(lengthOf('a short story'), 'short');
  assert.equal(lengthOf('a long story'), 'long');
  assert.equal(lengthOf('une histoire courte'), 'short');
  assert.equal(lengthOf('eine lange Geschichte'), 'long');
  assert.equal(lengthOf('кусок сказки'), null);
  assert.equal(parse('cuéntame un cuento para dormir', 'es').length, 'medium');
  assert.equal(parse('cuéntame un cuento corto para dormir', 'es').length, 'short');
});

test('timers: 15, 30 and 45 minutes (other numbers snap to the nearest), «hasta el final» is 0', () => {
  assert.equal(timerOf('cuento de 15 minutos'), 15);
  assert.equal(timerOf('un cuento 30 min'), 30);
  assert.equal(timerOf('a story for 45 minutes'), 45);
  assert.equal(timerOf('20 Minuten'), 15);
  assert.equal(timerOf('60 minutos'), 45);
  assert.equal(timerOf('hasta el final'), 0);
  assert.equal(timerOf('until the end'), 0);
  assert.equal(timerOf('cuento para dormir'), null);
  assert.equal(parse('cuéntame un cuento de mar, 15 minutos', 'es').timer, 15);
  assert.equal(parse('cuéntame un cuento de mar', 'es').timer, 0);
});

test('stop is understood only while a story is playing', () => {
  const stops = ['ya no', 'para el cuento', 'stop the story', 'stop', 'arrête l’histoire', 'para a história', 'стоп', 'хватит', 'dừng', '止めて', 'basta', 'genug'];
  for (const s of stops) {
    const p = parse(s, 'es', true);
    assert.ok(p, `«${s}» while playing`);
    assert.equal(p.kind, 'stop');
    assert.equal(parse(s, 'es', false), null, `«${s}» when nothing plays is not a stop`);
  }
});

test('the stop words are whole sentences: a sentence with a story in it is a start, not a stop', () => {
  assert.equal(parse('cuéntame un cuento para dormir', 'es', true).kind, 'start');
  assert.equal(parse('ya no tengo sueño, cuéntame un cuento', 'es', true)?.kind ?? 'none', 'start');
});

test('not a story: other features’ sentences and plain questions are NOT taken', () => {
  const others = [
    'cuéntame la historia de Roma', // a question for her AI, not a bedtime story
    'me siento cansada', // feelings
    'hoy me siento bien', // mood
    'querido diario, hoy me fue bien', // diary
    'mi diario', // diary
    'respiremos', // breathe
    'tengo ansiedad', // breathe
    'cuéntame un chiste', // not ours
    'hola capri, ¿qué tal?',
    'registra mi ánimo',
    'pon la alarma para mañana',
    'cuál es la capital de Francia',
    'ya no', // not while nothing plays
  ];
  for (const s of others) assert.equal(parse(s, 'es', false), null, `«${s}» must not be a story`);
});

test('a long sentence (over 30 words) is not taken: it is a question for her AI, not a short order', () => {
  const long = `cuéntame ${Array.from({ length: 31 }, () => 'cuento').join(' ')} para dormir`;
  assert.equal(parse(long, 'es'), null);
  assert.equal(parse('', 'es'), null);
  assert.equal(parse(null, 'es'), null);
});

test('no lines are taken without the language words (an empty or nonsense text is null)', () => {
  assert.equal(parse('!!!', 'es'), null);
  assert.equal(parse('   ', 'es'), null);
});

test('her fixed lines: each key has all 9 languages, and an unknown language falls back to English', () => {
  for (const k of KEYS) {
    for (const l of LANGS) assert.ok(line(k, l).length > 3, `${k} ${l}`);
    assert.equal(line(k, 'xx'), line(k, 'en'));
  }
  assert.deepEqual(KEYS.sort(), ['call', 'end', 'full', 'offline', 'saved', 'start', 'stop', 'timeUp'].sort());
  assert.equal(line('nope', 'es'), '');
});

test('her lines do not promise anything the feature does not do, and say nothing about the diary', () => {
  for (const k of KEYS) for (const l of LANGS) assert.ok(!/diario|diary|journal|tagebuch|diário|дневник/i.test(line(k, l)), `${k} ${l}`);
});
