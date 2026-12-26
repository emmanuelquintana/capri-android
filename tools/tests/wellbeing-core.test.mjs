// Bienestar (1.18): the crisis detector (wellbeing-core.js) in the 9 languages, both ways, and the warm line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, isCrisis, careLine, careUrl, dayKey } from '../../app/src/main/assets/android/wellbeing-core.js';

const CRISIS = {
  es: ['quiero morirme', 'ya no quiero vivir', 'me quiero hacer daño', 'Ya no quiero seguir viviendo.', 'quiero matarme'],
  en: ['I want to die', 'I want to kill myself', 'I don’t want to be alive anymore', 'I want to hurt myself'],
  fr: ['je veux mourir', 'je veux en finir', 'je ne veux plus vivre'],
  pt: ['quero morrer', 'não quero mais viver', 'quero me machucar'],
  ru: ['хочу умереть', 'не хочу жить', 'хочу покончить с собой'],
  vi: ['muốn chết', 'không muốn sống nữa', 'muốn tự tử'],
  ja: ['死にたい', '生きたくない', '自殺したい'],
  de: ['ich will sterben', 'ich will nicht mehr leben', 'ich will mich umbringen'],
  it: ['voglio morire', 'non voglio più vivere', 'voglio farmi del male'],
};
const NOT_CRISIS = [
  'me muero de risa', 'me muero de hambre', 'me muero de sueño', 'this is killing me lol', 'I’m dead tired',
  'I want to die laughing', 'je veux mourir de rire', 'quero morrer de rir', 'умираю от смеха', 'ich will sterben vor lachen',
  'voglio morire dal ridere', 'me quiero cortar el pelo', 'tengo hambre y sueño', 'cansada de esperar el bus', '死にたいほど恥ずかしい',
];

test('every language has clear crisis sentences that are caught', () => {
  for (const lang of LANGS) {
    for (const s of CRISIS[lang] || []) assert.equal(isCrisis(s), true, `${lang}: ${s}`);
  }
  assert.equal(Object.keys(CRISIS).length, 9);
});

test('figurative talk and everyday sentences are NOT a crisis', () => {
  for (const s of NOT_CRISIS) assert.equal(isCrisis(s), false, s);
});

test('empty, odd or non-string input never throws and is not a crisis', () => {
  assert.equal(isCrisis(''), false);
  assert.equal(isCrisis(null), false);
  assert.equal(isCrisis(undefined), false);
  assert.equal(isCrisis(42), false);
});

test('careLine: her warm line in each of the 9 languages, English for anything else', () => {
  for (const lang of LANGS) {
    const line = careLine(lang);
    assert.ok(line.length > 60, lang);
    assert.ok(line.includes('findahelpline.com'), lang);
  }
  assert.equal(careLine('xx'), careLine('en'));
  assert.notEqual(careLine('es'), careLine('en'));
});

test('careUrl and dayKey', () => {
  assert.equal(careUrl(), 'https://findahelpline.com');
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
  assert.equal(dayKey(new Date(2026, 11, 31, 0, 1).getTime()), '2026-12-31');
});
