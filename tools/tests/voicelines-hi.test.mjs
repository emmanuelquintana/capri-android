import test from 'node:test';
import assert from 'node:assert/strict';
const V = await import('../../app/src/main/assets/android/voicelines-core.js');

test('a greeting and a name make one line, with the comma of the greeting taken out', () => {
  assert.equal(V.hiLine('Hola,', 'Ana'), 'Hola, Ana.');
  assert.equal(V.hiLine('Buenos días, ', 'José'), 'Buenos días, José.');
  assert.equal(V.hiLine('Feliz cumpleaños,', '  mamá  '), 'Feliz cumpleaños, mamá.');
  assert.equal(V.hiLine('', 'Ana'), '');
  assert.equal(V.hiLine('Hola,', ''), '');
});

test('the words of a greeting fold accents, capitals and punctuation', () => {
  assert.equal(V.greetingWords('¡Buenos días,!'), 'buenos dias');
  assert.equal(V.greetingWords('Feliz cumpleaños,'), 'feliz cumpleanos');
  assert.equal(V.greetingWords(null), '');
});

test('the part of the day an hour is', () => {
  assert.equal(V.dayPart(5), 'morning');
  assert.equal(V.dayPart(11), 'morning');
  assert.equal(V.dayPart(12), 'afternoon');
  assert.equal(V.dayPart(19), 'afternoon');
  assert.equal(V.dayPart(20), 'night');
  assert.equal(V.dayPart(4), 'night');
});

test('a time greeting fits its part of the day only; a plain one fits any hour', () => {
  assert.ok(V.greetingFits('Buenos días,', 8));
  assert.ok(!V.greetingFits('Buenos días,', 15));
  assert.ok(V.greetingFits('Buenas tardes,', 15));
  assert.ok(!V.greetingFits('Buenas tardes,', 23));
  assert.ok(V.greetingFits('Buenas noches,', 23));
  assert.ok(V.greetingFits('Hola,', 8));
  assert.ok(V.greetingFits('Hola,', 23));
  assert.ok(V.greetingFits('Good morning,', 9));
  assert.ok(!V.greetingFits('Good morning,', 21));
});

test('birthday and holiday greetings are never a plain greeting', () => {
  assert.ok(!V.greetingFits('Feliz cumpleaños,', 10));
  assert.ok(!V.greetingFits('Happy birthday,', 10));
  assert.ok(!V.greetingFits('Feliz Navidad,', 10));
  assert.ok(!V.greetingFits('Happy New Year,', 10));
  assert.ok(V.isBirthdayGreeting('Feliz cumpleaños,'));
  assert.ok(V.isBirthdayGreeting('Happy birthday,'));
  assert.ok(!V.isBirthdayGreeting('Hola,'));
});
