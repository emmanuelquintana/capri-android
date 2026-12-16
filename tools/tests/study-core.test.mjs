// node --test tools/tests/   (modo estudio: her JSON questions, the local correction, the score, what a message means)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDY, TYPE_CYCLE, extractJson, parseLetter, parseTF, shortMatch, normalizeQuestion, parseQuestion, parseJudge,
  excerptFor, questionMessages, judgeMessages, gradeLocal, scoreOf, praiseBand, clampN, startIntent, exitIntent, yesIntent, answerKind,
} from '../../app/src/main/assets/android/study-core.js';

test('the first JSON object is read out of whatever surrounds it', () => {
  assert.deepEqual(extractJson('{"q":"¿Cuál?","answer":"B"}'), { q: '¿Cuál?', answer: 'B' });
  assert.deepEqual(extractJson('Claro, aquí va:\n```json\n{"q": "Uno", "n": 1}\n```\nSuerte.'), { q: 'Uno', n: 1 });
  assert.deepEqual(extractJson('<think>{"x": 9}</think>{"q": "Dos"}'), { q: 'Dos' });
});

test('braces inside strings do not end the object early', () => {
  const obj = extractJson('{"q": "¿Qué hace {x} en \\"Python\\"?", "why": "usa } y {"}');
  assert.equal(obj.q, '¿Qué hace {x} en "Python"?');
  assert.equal(obj.why, 'usa } y {');
});

test('a light repair reads trailing commas and curly quotes', () => {
  assert.deepEqual(extractJson('{"q": "Texto”, "answer": "A",}'), { q: 'Texto', answer: 'A' });
  assert.deepEqual(extractJson('{"a": [1, 2,],}'), { a: [1, 2] });
});

test('no object, or a list instead of one, gives null', () => {
  assert.equal(extractJson('solo texto, sin llaves'), null);
  assert.equal(extractJson('{"q": "sin cerrar"'), null);
  assert.deepEqual(extractJson('[{"q": "lista"}]'), { q: 'lista' }, 'an object inside a list is still read');
});

test('multiple choice: the letter, or its number, and the options', () => {
  const r = parseQuestion('{"q":"¿Capital de Francia?","type":"mc","options":["Lyon","París","Niza","Burdeos"],"answer":"b","why":"Es París."}');
  assert.equal(r.ok, true);
  assert.deepEqual(r.q, { q: '¿Capital de Francia?', type: 'mc', options: ['Lyon', 'París', 'Niza', 'Burdeos'], answer: 'B', why: 'Es París.' });
  assert.equal(normalizeQuestion({ q: '¿Capital de Francia?', type: 'mc', options: ['Lyon', 'París', 'Niza', 'Burdeos'], answer: 2 }).q.answer, 'B');
  assert.equal(normalizeQuestion({ q: '¿Capital de Francia?', type: 'mc', options: ['Lyon', 'París', 'Niza', 'Burdeos'], answer: '3)' }).q.answer, 'C');
});

test('options written with their letters lose them; options as an object work too', () => {
  const r = normalizeQuestion({ q: '¿Cuál es el planeta rojo?', type: 'mc', options: ['A) Venus', 'B. Marte', 'C: Júpiter', 'D) Saturno'], answer: 'B' });
  assert.deepEqual(r.q.options, ['Venus', 'Marte', 'Júpiter', 'Saturno']);
  const o = normalizeQuestion({ q: '¿Cuál es el planeta rojo?', type: 'multiple_choice', options: { A: 'Venus', B: 'Marte', C: 'Júpiter' }, answer: 'B' });
  assert.equal(o.ok, true);
  assert.equal(o.q.answer, 'B');
});

test('an mc question with a wrong number of options or a missing answer is refused', () => {
  assert.equal(normalizeQuestion({ q: '¿Cuál es el planeta rojo?', type: 'mc', options: ['Venus', 'Marte'], answer: 'B' }).ok, false);
  assert.equal(normalizeQuestion({ q: '¿Cuál es el planeta rojo?', type: 'mc', options: ['a', 'b', 'c', 'd', 'e'], answer: 'B' }).ok, false);
  assert.equal(normalizeQuestion({ q: '¿Cuál es el planeta rojo?', type: 'mc', options: ['a', 'b', 'c', 'd'], answer: 'Z' }).ok, false);
  assert.equal(normalizeQuestion({ q: '¿Cuál es el planeta rojo?', type: 'mc', options: ['a', 'b', 'c', 'd'] }).ok, false);
});

test('true or false: a boolean or a word for it', () => {
  assert.deepEqual(normalizeQuestion({ q: 'El agua hierve a 100 °C al nivel del mar.', type: 'tf', answer: true }).q, { q: 'El agua hierve a 100 °C al nivel del mar.', type: 'tf', options: [], answer: true, why: '' });
  assert.equal(normalizeQuestion({ q: 'El agua hierve a 100 °C al nivel del mar.', type: 'tf', answer: 'Falso' }).q.answer, false);
  assert.equal(normalizeQuestion({ q: 'El agua hierve a 100 °C al nivel del mar.', type: 'tf', answer: 'quizá' }).ok, false);
});

test('a short answer keeps its expected words; a missing type is guessed', () => {
  const s = normalizeQuestion({ q: '¿Qué gas respiran las plantas?', type: 'short', answer: 'dióxido de carbono' });
  assert.equal(s.q.type, 'short');
  assert.equal(s.q.answer, 'dióxido de carbono');
  assert.equal(normalizeQuestion({ q: '¿Qué gas respiran las plantas?', answer: 'dióxido de carbono' }).q.type, 'short');
  assert.equal(normalizeQuestion({ q: '¿Qué gas respiran las plantas?', options: ['a', 'b', 'c', 'd'], answer: 'a' }).q.type, 'mc');
  assert.equal(normalizeQuestion({ q: 'El sol gira alrededor de la tierra.', answer: false }).q.type, 'tf');
});

test('questions that are too short, too long or not an object are refused', () => {
  assert.equal(normalizeQuestion({ q: 'Hola', type: 'short', answer: 'x' }).ok, false);
  assert.equal(normalizeQuestion({ q: 'x'.repeat(401), type: 'short', answer: 'x' }).ok, false);
  assert.equal(normalizeQuestion(null).ok, false);
  assert.equal(normalizeQuestion(['lista']).ok, false);
  assert.equal(parseQuestion('nada que ver').ok, false);
});

test('why is kept short and is empty when missing', () => {
  const long = 'porque '.repeat(100);
  const r = normalizeQuestion({ q: '¿Pregunta de prueba?', type: 'short', answer: 'sí', why: long });
  assert.ok(r.q.why.length <= 300);
  assert.equal(normalizeQuestion({ q: '¿Pregunta de prueba?', type: 'short', answer: 'sí' }).q.why, '');
});

test('a judge verdict is read tolerantly, and nothing when it has none', () => {
  assert.deepEqual(parseJudge('{"correct": true, "why": "Sí, lo dijiste bien."}'), { correct: true, why: 'Sí, lo dijiste bien.' });
  assert.deepEqual(parseJudge('```json\n{"correct": "no", "why": "Era otra."}\n```'), { correct: false, why: 'Era otra.' });
  assert.equal(parseJudge('no sé'), null);
});

test('the letter a reply gives, in many forms, and no letter for an ordinary word', () => {
  for (const s of ['B', 'b', 'B)', 'b.', ' (B) ', 'Opción B', 'respuesta: c', 'Answer: D', 'réponse A', 'resposta d', 'Antwort C', 'risposta A', '答え B']) {
    assert.ok(parseLetter(s), `letter in «${s}»`);
  }
  assert.equal(parseLetter('B')?.toUpperCase(), 'B');
  assert.equal(parseLetter('Blue'), null);
  assert.equal(parseLetter('A ver, creo que el río'), null);
  assert.equal(parseLetter('E'), null);
  assert.equal(parseLetter(''), null);
});

test('true or false in the nine languages, and null for anything else', () => {
  const T = ['V', 'verdadero', 'Verdadero.', 'vrai', 'Vero', 'True', 't', 'wahr', 'Richtig', 'Верно', 'Да', 'Đúng', 'はい', '正しい', '○', 'sí', 'si'];
  const F = ['F', 'falso', 'Faux', 'False', 'falsch', 'Неверно', 'Нет', 'Sai', 'không', '誤り', 'いいえ', '×'];
  for (const s of T) assert.equal(parseTF(s), true, `true in «${s}»`);
  for (const s of F) assert.equal(parseTF(s), false, `false in «${s}»`);
  assert.equal(parseTF('quizá'), null);
  assert.equal(parseTF('la B'), null);
});

test('multiple choice and true or false are corrected here, with no AI', () => {
  const mc = { type: 'mc', options: ['a', 'b', 'c', 'd'], answer: 'B', why: '' };
  assert.deepEqual(gradeLocal(mc, 'b)'), { decided: true, correct: true });
  assert.deepEqual(gradeLocal(mc, 'A'), { decided: true, correct: false });
  assert.deepEqual(gradeLocal(mc, 'no sé'), { decided: false });
  const tf = { type: 'tf', options: [], answer: false, why: '' };
  assert.deepEqual(gradeLocal(tf, 'F'), { decided: true, correct: true });
  assert.deepEqual(gradeLocal(tf, 'V'), { decided: true, correct: false });
  assert.deepEqual(gradeLocal(tf, 'tal vez'), { decided: false });
});

test('a short answer is for her to judge; the local fallback takes the words it has in common', () => {
  const sa = { type: 'short', options: [], answer: 'dióxido de carbono', why: '' };
  assert.deepEqual(gradeLocal(sa, 'lo que tomas del aire'), { decided: false, judge: true });
  assert.equal(shortMatch('dióxido de carbono', 'Es dióxido de carbono, el CO2'), true);
  assert.equal(shortMatch('dióxido de carbono', 'oxígeno'), false);
  assert.equal(shortMatch('', 'algo'), false);
});

test('the score: the grade out of ten with one decimal, and the band for the praise', () => {
  const r = [{ correct: true }, { correct: true }, { correct: false }, { correct: true }, { correct: false }];
  assert.deepEqual(scoreOf(r), { correct: 3, total: 5, grade: 6 });
  assert.deepEqual(scoreOf([{ correct: true }, { correct: false }, { correct: false }]), { correct: 1, total: 3, grade: 3.3 });
  assert.deepEqual(scoreOf([]), { correct: 0, total: 0, grade: 0 });
  assert.equal(praiseBand(8), 'high');
  assert.equal(praiseBand(5), 'mid');
  assert.equal(praiseBand(4.9), 'low');
});

test('the number of questions: 5 when none is said, the number said otherwise, between 1 and the most allowed', () => {
  assert.equal(clampN('x'), STUDY.DEFAULT_N);
  assert.equal(clampN(10), 10);
  assert.equal(clampN(0), 1);
  assert.equal(clampN(500), STUDY.MAX_N);
});

test('a message that asks for the exam, with its number', () => {
  assert.deepEqual(startIntent('hazme preguntas'), { n: 5 });
  assert.deepEqual(startIntent('Hazme 10 preguntas'), { n: 10 });
  assert.deepEqual(startIntent('quiz me'), { n: 5 });
  assert.deepEqual(startIntent('quiz me on it, 7 questions'), { n: 7 });
  assert.deepEqual(startIntent('teste-moi'), { n: 5 });
  assert.deepEqual(startIntent('interroge-moi'), { n: 5 });
  assert.deepEqual(startIntent('Fragen'), { n: 5 });
  assert.deepEqual(startIntent('examen'), { n: 5 });
  assert.deepEqual(startIntent('질문'), { n: 5 });
  assert.equal(startIntent('tengo un examen mañana'), null, 'a sentence about an exam she has is not a request');
  assert.equal(startIntent('cuéntame sobre el documento con todos los detalles que puedas dar hoy mismo ahora'), null, 'too long to be a request');
  assert.equal(startIntent('hola, ¿qué tal?'), null);
});

test('a message that ends the exam, short ones only', () => {
  assert.equal(exitIntent('salir del examen'), true);
  assert.equal(exitIntent('terminar'), true);
  assert.equal(exitIntent('quit'), true);
  assert.equal(exitIntent('sortir de l’examen'), true);
  assert.equal(exitIntent('B'), false);
  assert.equal(exitIntent('quiero terminar de explicarte mi idea sobre el libro de historia y lo que pensé'), false);
});

test('a «sí» to her offer, and nothing longer', () => {
  for (const s of ['sí', 'Si!', 'vale', 'claro, dale', 'oui', 'sim', 'да', 'có', 'はい', 'ja', 'sì']) assert.equal(yesIntent(s), true, s);
  assert.equal(yesIntent('no, gracias'), false);
  assert.equal(yesIntent('sí, pero antes explícame lo del capítulo tres por favor'), false);
});

test('a reply during the exam: a letter, true or false, or a short text; a question is not an answer', () => {
  assert.equal(answerKind('C'), 'letter');
  assert.equal(answerKind('verdadero'), 'tf');
  assert.equal(answerKind('la fotosíntesis'), 'short');
  assert.equal(answerKind('¿me repites la pregunta?'), null);
  assert.equal(answerKind('x'.repeat(STUDY.ANSWER_MAX + 1)), null);
  assert.equal(answerKind('   '), null);
});

test('the text her question is made from: the whole of a short document, windows of a long one', () => {
  assert.equal(excerptFor('corto', 0, 5, 100), 'corto');
  const doc = 'a'.repeat(100) + 'b'.repeat(100) + 'c'.repeat(100);
  assert.equal(excerptFor(doc, 0, 3, 100), 'a'.repeat(100));
  assert.equal(excerptFor(doc, 2, 3, 100), 'c'.repeat(100));
  assert.equal(excerptFor(doc, 1, 3, 100).length, 100);
});

test('the question messages ask for one JSON object of the wanted kind, in the language, and avoid repeats', () => {
  const msgs = questionMessages({ excerpt: 'texto', index: 2, total: 5, want: 'tf', asked: ['¿Primera?'], language: 'Spanish' });
  assert.equal(msgs[0].role, 'system');
  assert.match(msgs[0].content, /ONLY one JSON object/);
  assert.match(msgs[0].content, /type "tf"/);
  assert.match(msgs[0].content, /Spanish/);
  assert.match(msgs[0].content, /¿Primera\?/);
  assert.match(msgs[1].content, /question 3 of 5/);
  const retry = questionMessages({ excerpt: 'x', want: 'mc', retry: true });
  assert.match(retry[0].content, /not valid JSON/);
  const judge = judgeMessages({ question: 'q', expected: 'e', reply: 'r', language: 'English' });
  assert.match(judge[0].content, /"correct"/);
});

test('the kinds of questions are mixed through an exam', () => {
  assert.ok(TYPE_CYCLE.includes('mc') && TYPE_CYCLE.includes('tf') && TYPE_CYCLE.includes('short'));
});
