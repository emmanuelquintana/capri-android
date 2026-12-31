import test from 'node:test';
import assert from 'node:assert/strict';
const P = await import('../../app/src/main/assets/android/practice-core.js');

const KEYS = ['start', 'startLevel', 'ended', 'summary', 'stillThere', 'giveUp', 'noAi', 'locked', 'busy', 'progress', 'progressNone',
  'forgot', 'forgotAll', 'forgotNone', 'easier', 'harder', 'explainNone', 'weakBack'];
const VARS = { name: 'inglés', level: 'beginner', minutes: 5, turns: 8, fixes: 2, sessions: 3, count: 2, tag: 'tense' };

test('the contract constants', () => {
  assert.deepEqual(P.CODES, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
  assert.equal(P.LOCALES.vi, 'vi-VN');
  assert.deepEqual(P.LEVELS, ['beginner', 'intermediate', 'advanced']);
  assert.equal(P.TAGS.length, 8);
  for (const ui of P.CODES) for (const code of P.CODES) assert.ok(P.NAMES[ui][code], `${ui}.${code}`);
  assert.ok(P.PRACTICE_ASK instanceof RegExp);
});

test('parseStart in every language', () => {
  const cases = [
    ['practiquemos inglés', 'es', 'en', 'es'],
    ['quiero practicar francés con nivel básico', 'es', 'fr', 'es'],
    ["let's practice Spanish", 'en', 'es', 'en'],
    ['practice Japanese with me about food', 'en', 'ja', 'en'],
    ['vamos praticar inglês', 'pt', 'en', 'pt'],
    ['übe mit mir Englisch', 'de', 'en', 'de'],
    ["pratichiamo l'inglese", 'it', 'en', 'it'],
    ['давай практиковать английский', 'ru', 'en', 'ru'],
    ['luyện tiếng Anh với mình', 'vi', 'en', 'vi'],
    ['英語を練習しよう', 'ja', 'en', 'ja'],
    ['háblame en inglés', 'es', 'en', 'es'],
  ];
  for (const [text, ui, target, native] of cases) {
    const r = P.parseStart(text, ui);
    assert.ok(r, text);
    assert.equal(r.target, target, text);
    assert.equal(r.native, native, text);
  }
  assert.equal(P.parseStart('quiero practicar francés con nivel básico', 'es').level, 'beginner');
  assert.equal(P.parseStart('practice Japanese with me about food', 'en').topic, 'food');
  assert.equal(P.parseStart('practiquemos inglés', 'es').level, null);
});

test('parseStart: native is the ui, or the other one when the target is the ui', () => {
  assert.deepEqual(P.parseStart('practiquemos español', 'es'), { target: 'es', level: null, topic: null, native: 'en' });
  assert.deepEqual(P.parseStart('practiquemos español', 'en'), { target: 'es', level: null, topic: null, native: 'en' });
  assert.equal(P.parseStart('practice English', 'en').native, 'es');
});

test('parseStart refuses translations, music, stops, forget and progress', () => {
  for (const t of ['traduce esto al inglés', 'ponme música en inglés', 'terminar la práctica de inglés', 'olvida mi práctica de idiomas',
    'stop practicing English', '¿cómo voy con el inglés?', 'ya no quiero practicar', 'hola, ¿qué tal?']) {
    assert.equal(P.parseStart(t, 'es'), null, t);
  }
});

test('wantsStop in the 9 languages, and bye', () => {
  for (const t of ['terminar la práctica', 'ya no quiero practicar', 'basta', 'stop', 'bye', 'arrête', 'ça suffit', 'para',
    'стоп', 'хватит', 'やめて', 'dừng lại', 'Stopp', 'finiamo', 'parar', 'end practice']) {
    assert.equal(P.wantsStop(t), true, t);
  }
  assert.equal(P.wantsStop('no entiendo'), false);
  assert.equal(P.wantsStop('quiero practicar más'), false);
});

test('wantsExplain in the 9 languages', () => {
  for (const t of ['no entiendo', 'dilo en español', 'what does that mean', '¿qué significa?', 'je ne comprends pas',
    'nao entendi', 'не понимаю', 'khong hieu', 'わからない', 'ich verstehe nicht', 'non capisco']) {
    assert.equal(P.wantsExplain(t), true, t);
  }
  assert.equal(P.wantsExplain('me gusta el café'), false);
});

test('wantsLevel in the 9 languages', () => {
  const easier = ['más fácil', 'más despacio', 'más lento', 'slower please', 'plus facile', 'mais devagar', 'проще', 'dễ hơn', 'もっと簡単に', 'einfacher', 'più facile'];
  const harder = ['más difícil', 'harder', 'plus difficile', 'mais difícil', 'сложнее', 'khó hơn', 'もっと難しく', 'schwerer', 'più difficile'];
  for (const t of easier) assert.equal(P.wantsLevel(t), 'easier', t);
  for (const t of harder) assert.equal(P.wantsLevel(t), 'harder', t);
  assert.equal(P.wantsLevel('hola'), null);
});

test('wantsProgress and wantsForget', () => {
  assert.deepEqual(P.wantsProgress('¿cómo voy con el inglés?'), { target: 'en' });
  assert.deepEqual(P.wantsProgress('how am I doing in French'), { target: 'fr' });
  assert.deepEqual(P.wantsProgress('¿cómo voy?'), { target: null });
  assert.equal(P.wantsProgress('cómo voy a llegar'), null);
  assert.deepEqual(P.wantsForget('olvida mi práctica de idiomas'), { target: null });
  assert.deepEqual(P.wantsForget('borra lo que sabes de mi inglés'), { target: 'en' });
  assert.deepEqual(P.wantsForget('forget my English progress'), { target: 'en' });
  assert.equal(P.wantsForget('hola'), null);
});

test('parseReply: with and without a FIX line, markdown, junk', () => {
  const r = P.parseReply('Sure!\nFIX: tense | I went yesterday. | Use the past tense.\nWhat did you do?');
  assert.equal(r.say, 'Sure! What did you do?');
  assert.deepEqual(r.fix, { tag: 'tense', better: 'I went yesterday.', why: 'Use the past tense.' });
  assert.deepEqual(P.parseReply('**Hola** ¿qué tal?'), { say: 'Hola ¿qué tal?', fix: null });
  assert.equal(P.parseReply('Hola [[pausa]] ¿qué tal?').say, 'Hola ¿qué tal?');
  assert.equal(P.parseReply('x\nFIX: xyz | a b | c').fix.tag, 'other');
  assert.equal(P.parseReply('x\nFIX: word order | a b | c').fix.tag, 'word-order');
  assert.equal(P.parseReply('x\nFIX: tense | | c').fix, null);
  assert.deepEqual(P.parseReply(null), { say: '', fix: null });
  assert.deepEqual(P.parseReply(undefined), { say: '', fix: null });
  assert.deepEqual(P.parseReply(''), { say: '', fix: null });
});

test('fixLine is short, in the native language, and has no braces', () => {
  const s = P.fixLine('es', { tag: 'tense', better: 'I went yesterday.', why: 'pasado' });
  assert.equal(s, 'Una cosa: pasado. Mejor: «I went yesterday.».');
  assert.equal(P.fixLine('es', null), '');
  assert.equal(P.fixLine('ja', { tag: 'tense', better: 'x', why: '' }), 'こう言うといいよ：「x」。');
});

test('systemNote asks for the reply format, the language and the weak tag', () => {
  const note = P.systemNote({ target: 'en', native: 'es', level: 'intermediate', topic: 'food', weak: ['article'], first: true });
  assert.match(note, /Reply ONLY in English/);
  assert.match(note, /FIX: <tag> \| <the corrected sentence> \| <one short reason in Spanish>/);
  assert.match(note, /speech recognition/);
  assert.match(note, /article/);
  assert.match(note, /Topic: food/);
  assert.doesNotMatch(note, /\{|\}/);
});

test('line: every key exists in all 9 languages and is filled in', () => {
  for (const key of KEYS) {
    for (const ui of P.CODES) {
      const s = P.line(ui, key, VARS);
      assert.ok(s.length > 0, `${ui}.${key}`);
      assert.doesNotMatch(s, /\{|\}/, `${ui}.${key}`);
      if (ui !== 'en') assert.notEqual(s, P.line('en', key, VARS), `${ui}.${key} is not translated`);
    }
  }
  assert.equal(P.line('es', 'startLevel', { name: 'inglés', level: 'beginner' }), 'Practicamos inglés, nivel básico. Dime «terminar» cuando quieras.');
});

test('opener and stillThere in the target language, 3 variants per level', () => {
  for (const target of P.CODES) {
    for (const level of P.LEVELS) {
      const seen = new Set();
      for (const rand of [0, 0.5, 0.99]) seen.add(P.opener(target, level, rand));
      assert.equal(seen.size, 3, `${target}.${level}`);
      for (const s of seen) assert.doesNotMatch(s, /\{|\}/);
    }
    assert.ok(P.stillThere(target).length > 0, target);
    assert.notEqual(P.opener(target, 'beginner', 0.5, 'tense'), P.opener(target, 'beginner', 0.5));
  }
  assert.equal(P.stillThere('es'), '¿Sigues ahí?');
});

test('tagName in every ui language', () => {
  for (const ui of P.CODES) for (const tag of P.TAGS) assert.ok(P.tagName(ui, tag).length > 0, `${ui}.${tag}`);
});

test('book: empty, normalize, caps, garbage', () => {
  assert.deepEqual(P.emptyBook(), { v: 1, lang: {} });
  assert.deepEqual(P.normalizeBook('garbage'), P.emptyBook());
  assert.deepEqual(P.normalizeBook(null), P.emptyBook());
  assert.deepEqual(P.normalizeBook([1, 2]), P.emptyBook());
  let b = P.emptyBook();
  for (let i = 0; i < 20; i++) P.record(b, 'en', { tag: `t${i}`, better: 'x' }, 'y', i);
  for (let i = 0; i < 5; i++) P.record(b, 'en', { tag: 'tense', better: 'x'.repeat(300) }, 'y'.repeat(300), 100 + i);
  for (let i = 0; i < 40; i++) P.endSession(b, 'en', { turns: 1, fixes: 0, ms: 1000 }, i);
  const n = P.normalizeBook(JSON.stringify(b));
  assert.ok(Object.keys(n.lang.en.weak).length <= 12);
  assert.equal(n.lang.en.sessions.length, 30);
  assert.equal(n.lang.en.weak.tense.ex.length, 3);
  assert.ok(n.lang.en.weak.tense.ex[0].said.length <= 100);
  assert.ok(n.lang.en.weak.tense.ex[0].better.length <= 100);
  const junk = P.normalizeBook({ v: 1, lang: { xx: { weak: {} }, de: { level: 'god', weak: { nope: { n: 2, last: 1, ex: [] } } } } });
  assert.equal(junk.lang.xx, undefined);
  assert.equal(junk.lang.de.level, 'beginner');
  assert.equal(junk.lang.de.weak.other.n, 2);
});

test('record: tags, unknown tags, no tag, examples, weakest, forget', () => {
  const b = P.emptyBook();
  P.record(b, 'en', { tag: 'article', better: 'a cat' }, 'the cat', 10);
  P.record(b, 'en', { tag: 'martian', better: 'x' }, 'y', 11);
  P.record(b, 'en', { better: 'x' }, 'y', 12);
  P.record(b, 'en', null, 'y', 13);
  assert.equal(b.lang.en.weak.article.n, 1);
  assert.equal(b.lang.en.weak.other.n, 1);
  assert.equal(Object.keys(b.lang.en.weak).length, 2);
  P.record(b, 'en', { tag: 'article', better: 'a dog' }, 'the dog', 20);
  assert.deepEqual(P.weakest(b, 'en', 2).map((w) => w.tag), ['article']);
  assert.equal(P.weakest(b, 'en', 2)[0].ex[0].better, 'a dog');
  assert.equal(P.weakest(b, 'fr').length, 0);
  P.record(b, 'fr', { tag: 'tense', better: 'x' }, 'y', 1);
  assert.equal(P.weakest(b, 'fr')[0].tag, 'tense');
  P.forget(b, 'en');
  assert.equal(b.lang.en, undefined);
  assert.ok(b.lang.fr);
  P.forget(b, null);
  assert.deepEqual(b.lang, {});
});

test('levels: levelFor, setLevel, stepLevel clamps', () => {
  const b = P.emptyBook();
  assert.equal(P.levelFor(b, 'en'), 'beginner');
  P.setLevel(b, 'en', 'advanced');
  assert.equal(P.levelFor(b, 'en'), 'advanced');
  P.setLevel(b, 'en', 'expert');
  assert.equal(P.levelFor(b, 'en'), 'advanced');
  assert.equal(P.stepLevel('advanced', 'harder'), 'advanced');
  assert.equal(P.stepLevel('beginner', 'easier'), 'beginner');
  assert.equal(P.stepLevel('beginner', 'harder'), 'intermediate');
  assert.equal(P.stepLevel('intermediate', 'easier'), 'beginner');
});

test('summaryOf and fixPace', () => {
  const b = P.emptyBook();
  P.endSession(b, 'en', { turns: 4, fixes: 1, ms: 120000 }, 1);
  P.endSession(b, 'en', { turns: 6, fixes: 2, ms: 60000 }, 2);
  P.record(b, 'en', { tag: 'tense', better: 'x' }, 'y', 3);
  P.record(b, 'en', { tag: 'tense', better: 'x' }, 'y', 4);
  const s = P.summaryOf(b, 'en');
  assert.deepEqual([s.sessions, s.turns, s.fixes, s.minutes, s.level], [2, 10, 3, 3, 'beginner']);
  assert.equal(s.weak[0].tag, 'tense');
  assert.equal(P.summaryOf(b, 'fr').sessions, 0);
  assert.equal(P.fixPace({ sinceSpoken: 0 }), false);
  assert.equal(P.fixPace({ sinceSpoken: 1 }), false);
  assert.equal(P.fixPace({ sinceSpoken: 2 }), true);
  assert.equal(P.fixPace({}), true);
});
