// Respirar juntas (1.18.0): what is understood in the 9 languages (breathe-words.js), what is NOT taken, and her lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, parse, pickIn, yesNo, exerciseName, lineOpen, lineOffer, lineYes, lineNo } from '../../app/src/main/assets/android/breathe-words.js';
import { parse as habitsParse } from '../../app/src/main/assets/android/habits-words.js';
import { KINDS } from '../../app/src/main/assets/android/breathe-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

// an invitation (she opens the page) in each language, as people write it (accents, capitals, punctuation)
const INVITES = {
  es: ['¡Respiremos!', 'respira conmigo', 'Ayúdame a respirar', 'tengo ansiedad', 'necesito calmarme', 'vamos a respirar un rato', 'ejercicio de respiración'],
  en: ['Let’s breathe', 'breathe with me, please', 'help me breathe', 'I have anxiety', 'I need to calm down', 'breathing exercise'],
  fr: ['Respirons !', 'respire avec moi', 'aide-moi à respirer', 'j’ai de l’anxiété', 'j’ai besoin de me calmer', 'technique de respiration'],
  pt: ['Vamos respirar', 'respire comigo', 'me ajuda a respirar', 'tenho ansiedade', 'preciso me acalmar', 'exercício de respiração'],
  ru: ['Давай подышим!', 'дыши со мной', 'помоги мне дышать', 'у меня тревога', 'мне нужно успокоиться', 'дыхательное упражнение'],
  vi: ['Hãy thở nào', 'thở với mình nhé', 'giúp mình thở', 'bài tập thở', 'mình cần bình tĩnh'],
  ja: ['一緒に深呼吸しよう', '深呼吸しよう', '落ち着きたい', '呼吸法'],
  de: ['Atmen wir!', 'atme mit mir', 'hilf mir beim Atmen', 'Atemübung', 'ich muss mich beruhigen'],
  it: ['Respiriamo!', 'respira con me', 'aiutami a respirare', 'ho ansia', 'devo calmarmi', 'esercizio di respirazione'],
};
// an offer (she only asks, never starts by herself)
const OFFERS = {
  es: ['estoy nerviosa', 'Estoy estresada hoy', 'estoy ansioso'],
  en: ['I’m stressed', 'I am nervous', 'I’m anxious'],
  fr: ['je suis stressée', 'je suis nerveux'],
  pt: ['estou estressada', 'estou nervoso'],
  ru: ['я нервничаю', 'я в стрессе'],
  vi: ['mình lo lắng'],
  ja: ['緊張してる', 'ストレスが多い'],
  de: ['ich bin gestresst', 'ich bin nervös'],
  it: ['sono stressata', 'sono nervoso'],
};

for (const lang of LANGS) {
  test(`${lang}: the invitations open the page`, () => {
    for (const s of INVITES[lang]) assert.deepEqual(parse(s)?.kind, 'open', s);
  });
  test(`${lang}: the offers only ask`, () => {
    for (const s of OFFERS[lang]) assert.deepEqual(parse(s)?.kind, 'offer', s);
  });
}

test('the technique and exercise words only count together with an exercise name', () => {
  assert.deepEqual(parse('técnica 4-7-8'), { kind: 'open', pick: '478' });
  assert.deepEqual(parse('technique 4 7 8'), { kind: 'open', pick: '478' });
  assert.deepEqual(parse('ejercicio de suspiro'), { kind: 'open', pick: 'sigh' });
  assert.equal(parse('hice ejercicio'), null); // a habit, not a breathing page
  assert.equal(parse('técnica de estudio'), null);
});

test('the exercise a sentence names preselects it', () => {
  assert.equal(parse('respiremos con la caja').pick, 'box');
  assert.equal(parse('respira conmigo, el 4-7-8').pick, '478');
  assert.equal(parse('necesito un suspiro, tengo ansiedad').pick, 'sigh');
  assert.equal(parse('let’s breathe, coherent').pick, 'coherent');
  assert.equal(parse('help me breathe, relax the shoulders').pick, 'shoulders');
  assert.equal(parse('respiremos').pick, null);
});

test('pickIn: each exercise in its language', () => {
  assert.equal(pickIn('caja'), 'box');
  assert.equal(pickIn('Quadrato'), 'box');
  assert.equal(pickIn('ボックス'), 'box');
  assert.equal(pickIn('4-7-8'), '478');
  assert.equal(pickIn('4 7 8'), '478');
  assert.equal(pickIn('Seufzer'), 'sigh');
  assert.equal(pickIn('вздох'), 'sigh');
  assert.equal(pickIn('kohärent'), 'coherent');
  assert.equal(pickIn('épaules'), 'shoulders');
  assert.equal(pickIn('肩'), 'shoulders');
  assert.equal(pickIn('ngày mai'), null);
  assert.equal(pickIn('4 7 8 9'), null); // a longer number is not the 4-7-8
  assert.equal(pickIn(''), null);
});

test('sentences that are not about breathing are not taken', () => {
  for (const s of ['tomé un vaso de agua', 'hice ejercicio', 'me siento cansada', 'hoy me siento bien', 'quiero morirme', 'qué hora es',
    'pon música', 'mis hábitos', 'recuérdame tomar agua', 'hola', 'capri, te quiero', 'me muero de risa', 'tengo hambre', 'i feel tired today',
    'ya no quiero vivir', 'dead tired', 'me muero de sueño']) {
    assert.equal(parse(s), null, s);
  }
});

test('a long sentence is not an invitation (it goes to her AI)', () => {
  assert.equal(parse('Oye Capri, yo sé que hoy ya es tarde y que tengo mucho que hacer mañana, así que respiremos un poco antes de dormir por favor'), null);
  assert.equal(parse(''), null);
  assert.equal(parse(null), null);
});

test('the words are not the habits or the other features (one phrase, one answer)', () => {
  const H = [{ id: 'w1', name: 'Agua', key: 'water', kind: 'count', goal: 8, unit: 'vasos', days: null, made: 0, log: {}, best: 0 }];
  for (const s of ['respiremos', 'tengo ansiedad', 'estoy nerviosa', 'técnica 4-7-8', 'caja']) {
    assert.equal(habitsParse(s, H, 'es'), null, s);
  }
});

test('fold: accents, capitals and punctuation, Vietnamese đ included', () => {
  assert.equal(fold('¡Respíralo, YA!'), 'respiralo ya');
  assert.equal(fold('Đừng'), 'dung');
  assert.equal(fold('let’s   breathe'), 'let s breathe');
  assert.equal(fold(null), '');
});

test('yesNo: a short yes or no; anything else is null', () => {
  assert.equal(yesNo('sí'), 'yes');
  assert.equal(yesNo('Sí, vamos'), 'yes');
  assert.equal(yesNo('vale'), 'yes');
  assert.equal(yesNo('yes please'), 'yes');
  assert.equal(yesNo('oui'), 'yes');
  assert.equal(yesNo('да'), 'yes');
  assert.equal(yesNo('はい'), 'yes');
  assert.equal(yesNo('no'), 'no');
  assert.equal(yesNo('no gracias'), 'no');
  assert.equal(yesNo('нет'), 'no');
  assert.equal(yesNo('いいえ'), 'no');
  assert.equal(yesNo('mañana tengo una reunión temprano'), null);
  assert.equal(yesNo(''), null);
});

test('exerciseName: her language, English when the language is missing', () => {
  assert.equal(exerciseName('box', 'es'), 'Caja');
  assert.equal(exerciseName('shoulders', 'en'), 'Relax the shoulders');
  assert.equal(exerciseName('sigh', 'xx'), 'Sigh');
  assert.equal(exerciseName('nope', 'es'), '');
  for (const k of KINDS) for (const l of LANGS) assert.ok(exerciseName(k, l), `${k} ${l}`);
});

test('her lines: all 9 languages, with variants, and the placeholder filled', () => {
  for (const l of LANGS) {
    assert.ok(lineOffer(l).length > 3, l);
    assert.ok(lineYes(l).length > 1, l);
    assert.ok(lineNo(l).length > 1, l);
    assert.ok(lineOpen(l).length > 1, l);
    assert.ok(!/\{name\}/.test(lineOpen(l, null)), l);
    const named = lineOpen(l, 'box');
    assert.ok(named.includes(exerciseName('box', l)), `${l}: ${named}`);
    assert.ok(!/\{\w+\}/.test(named), l);
  }
  assert.equal(lineOpen('es', null, (list) => list[1]), 'Ven, respiramos un ratito. Te espero en la pantalla.');
  assert.equal(lineOffer('es'), '¿Quieres respirar un poco juntas?');
  assert.equal(lineOffer('xx'), '¿Respiramos un poco juntas?'.length ? lineOffer('en') : '');
});
