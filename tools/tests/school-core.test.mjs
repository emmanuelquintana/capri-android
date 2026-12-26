// Estudiar y preparar trabajos (1.18): school-core.js, la parte pura. Qué se entiende (y qué no), las tarjetas con repaso espaciado,
// el informe del ensayo, los pasos de un proyecto y que cada línea exista en los 9 idiomas.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../../app/src/main/assets/android/school-core.js';

const DAY = K.DAY;

test('tarjetas: hacer, repasar, borrar, cuántas; la tarjeta de crédito no es de estudio', () => {
  assert.deepEqual(K.parseCards('hazme tarjetas de mis apuntes'), { kind: 'make', source: 'notes', topic: '', n: 8 });
  assert.equal(K.parseCards('hazme tarjetas sobre la fotosíntesis').topic, 'la fotosíntesis');
  assert.equal(K.parseCards('make 5 flashcards from this pdf').source, 'doc');
  assert.equal(K.parseCards('repasa mis tarjetas').kind, 'review');
  assert.equal(K.parseCards('borra mis tarjetas').kind, 'forget');
  assert.equal(K.parseCards('cuántas tarjetas me tocan').kind, 'status');
  assert.equal(K.parseCards('pago con tarjeta de crédito'), null);
  assert.equal(K.parseCards('qué hora es'), null);
  assert.equal(K.parseCards('fais des fiches de mes notes').kind, 'make');
  assert.equal(K.parseCards('erstelle karteikarten aus meinen notizen').kind, 'make');
});

test('tutora: se activa con tarea + ayuda, o «sé mi tutora»; se apaga; «dame la respuesta» es rendirse', () => {
  assert.equal(K.parseTutor('ayúdame con mi tarea de mates paso a paso'), 'on');
  assert.equal(K.parseTutor('sé mi tutora'), 'on');
  assert.equal(K.parseTutor('ya entendí, sal del tutor'), 'off');
  assert.equal(K.parseTutor('qué hora es'), null);
  assert.equal(K.parseTutor('ayúdame con mi tarea'), null); // sin «paso a paso» ni tutora: lo contesta la IA
  assert.ok(K.gaveUp('dame la respuesta'));
  assert.ok(!K.gaveUp('creo que es 4'));
  assert.ok(/Never give the final answer first/.test(K.tutorNote()));
  assert.ok(/gave up/.test(K.tutorNote({ giveUp: true })));
});

test('ensayo, entrevista y proyecto: lo que se entiende y lo que no', () => {
  assert.deepEqual(K.parseRehearse('ensayemos mi exposición de 5 minutos'), { minutes: 5 });
  assert.equal(K.parseRehearse('vamos a practicar inglés'), null);
  assert.equal(K.parseInterview('hazme una entrevista de práctica para el puesto de mesera').role, 'mesera');
  assert.equal(K.parseInterview('mañana tengo una entrevista'), null);
  const now = new Date(2026, 11, 26, 10).getTime();
  const p = K.parseProject('divide mi proyecto de biología para el 20 de enero', now);
  assert.equal(p.goal, 'proyecto de biología');
  assert.equal(new Date(p.due).getMonth(), 0);
  assert.equal(K.parseProject('qué proyecto de música me recomiendas', now), null);
  assert.ok(K.projectStatus('cómo voy con mi proyecto'));
  assert.equal(K.stepDone('terminé el paso 2'), 2);
  assert.equal(K.stepDone('ya hice el siguiente paso'), 0);
  assert.equal(K.stepDone('terminé de comer'), null);
});

test('Leitner: acertar sube de caja y espacia; fallar vuelve a la caja 1 y a mañana', () => {
  const now = 1_800_000_000_000;
  let book = K.addDeck(K.emptyBook(), { name: 'Bio', lang: 'es', cards: [{ q: '¿Qué es la mitosis?', a: 'división celular' }, { q: 'ATP', a: 'energía de la célula' }] }, now);
  const deck = book.decks[0];
  assert.equal(K.dueCards(deck, now).length, 2);
  book = K.gradeCard(book, deck.id, deck.cards[0].id, true, now);
  book = K.gradeCard(book, deck.id, deck.cards[0].id, true, now);
  const c0 = book.decks[0].cards[0];
  assert.equal(c0.box, 2);
  assert.equal(c0.due, now + 2 * DAY);
  book = K.gradeCard(book, deck.id, deck.cards[0].id, false, now);
  assert.equal(book.decks[0].cards[0].box, 1);
  assert.equal(book.decks[0].cards[0].due, now + DAY);
  assert.equal(K.dueCards(book.decks[0], now).length, 1);
  assert.equal(K.dueCount(book, now + 3 * DAY), 2);
  assert.equal(K.normalizeBook(JSON.stringify(book)).decks[0].cards.length, 2);
  assert.equal(K.normalizeBook('basura').decks.length, 0);
});

test('juez de tarjetas: palabras en común, sin IA; lo dudoso pasa a la IA', () => {
  const card = { q: 'Mitosis', a: 'división celular en dos células iguales' };
  assert.deepEqual(K.judgeCard(card, 'es la división celular que da dos células iguales'), { decided: true, ok: true });
  assert.equal(K.judgeCard(card, 'no tengo idea').decided, false);
  assert.equal(K.judgeCard(card, '').ok, false);
  assert.equal(K.parseJudged('{"correct": true}'), true);
  assert.equal(K.parseJudged('nada'), null);
});

test('la IA: tarjetas, pasos y opinión se leen con tolerancia', () => {
  const ok = K.parseCards_('```json\n{"name":"Bio","cards":[{"q":"A","a":"uno"},{"question":"B","answer":"dos"},{"q":"","a":"x"}]}\n```');
  assert.equal(ok.ok, true);
  assert.equal(ok.cards.length, 2);
  assert.equal(K.parseCards_('lo siento').ok, false);
  const st = K.parseSteps('{"title":"Bio","steps":["1. Buscar fuentes","2) Escribir el borrador","Revisar"]}');
  assert.deepEqual(st.steps, ['Buscar fuentes', 'Escribir el borrador', 'Revisar']);
  const fb = K.parseFeedback('**+ Claro**\n- Más ejemplos\nScore: 7/10');
  assert.equal(fb.score, 7);
  assert.ok(!fb.text.includes('**'));
});

test('proyecto: un día por paso, el último en la fecha; con tu «sí» se guardan y se marcan', () => {
  const now = new Date(2026, 11, 26, 10).getTime();
  const due = new Date(2027, 0, 5).getTime();
  const d = K.planDates(5, now, due);
  assert.equal(d.length, 5);
  assert.equal(d[4], due);
  assert.ok(d.every((x, i) => i === 0 || x >= d[i - 1]));
  const p = K.makeProject({ title: 'Bio', steps: ['a', 'b', 'c'], due }, now);
  let book = K.addProject(K.emptyBook(), p);
  assert.equal(K.progressOf(book.projects[0]).next.text, 'a');
  let r = K.markStep(book, p.id, 2);
  assert.equal(r.step.text, 'b');
  r = K.markStep(r.book, p.id, 0);
  assert.equal(r.step.text, 'a');
  assert.equal(K.progressOf(r.book.projects[0]).done, 2);
  assert.match(K.statusText('es', r.book.projects[0]), /2 de 3/);
  assert.match(K.proposalText('es', p), /^Esto propongo/);
});

test('ensayo: ritmo, tiempo y muletillas; sin texto no se inventa nada', () => {
  const text = 'eh pues este o sea hoy les voy a hablar de la fotosíntesis eh y bueno es importante '.repeat(3);
  const a = K.analyzeTalk({ text, sec: 40, ui: 'es', minutes: 1 });
  assert.equal(a.pace, 'slow');
  assert.equal(a.time, 'under');
  assert.ok(a.fillers >= 10);
  assert.equal(a.top[0].w, 'eh');
  const fast = K.analyzeTalk({ text: 'palabra '.repeat(200), sec: 60, ui: 'es' });
  assert.equal(fast.pace, 'fast');
  assert.equal(K.analyzeTalk({ text: 'palabra '.repeat(120), sec: 60, ui: 'es', minutes: 1 }).time, 'on');
  assert.match(K.reportText('es', K.analyzeTalk({ text: 'hola', sec: 5 })), /Casi no te oí/);
  assert.match(K.reportText('es', a, { minutes: 1, prev: 30 }), /Mejoraste/);
  assert.equal(K.countFillers('えーと、あの、えーと', 'ja')['えーと'], 2);
});

test('cada línea existe en los 9 idiomas, con las mismas {variables}', () => {
  const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]); const set = (s) => [...new Set(vars(s))].sort().join(',');
  for (const key of K.LINE_KEYS) {
    const row = K.lineRows[key];
    for (const c of K.CODES) assert.ok(row[c] && row[c].length > 1, `${key}.${c}`);
    for (const c of K.CODES) assert.equal(set(row[c]), set(row.es), `${key}.${c} variables`);
  }
});
