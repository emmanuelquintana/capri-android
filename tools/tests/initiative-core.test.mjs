// node --test tools/tests/   (1.17: her initiative, «¿cómo te fue en el examen?»: initiative-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../../app/src/main/assets/android/initiative-core.js';

const H = 3600_000;
const now = Date.UTC(2026, 11, 22, 18, 0);

test('due: off never, the gap per level, only between 10 and 21', () => {
  assert.equal(K.due({ level: 'off', now, last: 0, hour: 15 }), false);
  assert.equal(K.due({ level: 'low', now, last: now - 20 * H, hour: 15 }), false);
  assert.equal(K.due({ level: 'low', now, last: now - 40 * H, hour: 15 }), true);
  assert.equal(K.due({ level: 'high', now, last: now - 9 * H, hour: 15 }), true);
  assert.equal(K.due({ level: 'high', now, last: 0, hour: 8 }), false);
  assert.equal(K.due({ level: 'high', now, last: 0, hour: 22 }), false);
  assert.equal(K.aiDue(now, now - 5 * H), false);
  assert.equal(K.aiDue(now, now - 21 * H), true);
});

test('candidates: only safe notes that look like an event in time, never the sensitive ones, never asked twice', () => {
  const facts = ['Tiene examen de cálculo el viernes', 'Le gusta el anime', 'Su abuela murió y tiene el funeral el sábado', 'Va a una entrevista de trabajo mañana', 'Tiene cita con el doctor el lunes', 'Debe dinero y tiene una entrevista el martes'];
  const out = K.candidates(facts, []);
  assert.deepEqual(out, ['Tiene examen de cálculo el viernes', 'Va a una entrevista de trabajo mañana']);
  assert.deepEqual(K.candidates(facts, [K.keyOf('Tiene examen de cálculo el viernes')]), ['Va a una entrevista de trabajo mañana']);
});

test('pickEvent: ended 1 to 30 hours ago, an exam or a trip, once per day and event', () => {
  const ev = (id, title, endAgoH) => ({ id, title, begin: now - (endAgoH + 1) * H, end: now - endAgoH * H });
  const list = [ev(1, 'Examen de álgebra', 3), ev(2, 'Cita con el dentista', 4), ev(3, 'Comer', 5), ev(4, 'Concierto', 0.5), ev(5, 'Viaje a Puebla', 40)];
  assert.equal(K.pickEvent(list, [], now).id, 1);
  assert.equal(K.pickEvent(list, [K.eventKey(list[0])], now), null);
});

test('parseAnswer: one safe question about one of the notes, or nothing', () => {
  const notes = ['Tiene examen el viernes', 'Entrevista mañana'];
  assert.equal(K.parseAnswer('{"note": -1}', notes), null);
  assert.equal(K.parseAnswer('{"note": 5, "question": "¿Cómo te fue?"}', notes), null);
  assert.equal(K.parseAnswer('{"note": 0, "question": "Cuéntame del doctor"}', notes), null);
  assert.equal(K.parseAnswer('{"note": 0, "question": "¿Cómo te fue con tu depresión?"}', notes), null);
  const ok = K.parseAnswer('```json\n{"note": 1, "question": "¿Cómo te fue en la entrevista?"}\n```', notes);
  assert.equal(ok.question, '¿Cómo te fue en la entrevista?');
  assert.equal(ok.key, K.keyOf('Entrevista mañana'));
});

test('prompt: the notes numbered, today, language; at most MAX_DONE kept', () => {
  const msgs = K.prompt({ notes: ['a', 'b'], today: 'Tuesday', lang: 'es', name: 'Emma' });
  assert.match(msgs[1].content, /0\. a\n1\. b/);
  assert.match(msgs[1].content, /Spanish/);
  const many = Array.from({ length: 60 }, (_, i) => `k${i}`);
  assert.equal(many.reduce((d, k) => K.KEEP(d, k), []).length, K.MAX_DONE);
});
