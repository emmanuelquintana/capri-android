import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIEF_ASK, compose, part } from '../../app/src/main/assets/android/briefing-core.js';

test('asks', () => {
  for (const t of ['mi resumen del día', 'qué tengo hoy', 'morning briefing', 'what does my day look like', 'мой сводка дня'.replace('мой ', ''), '今日のまとめ', 'was steht heute an', 'cosa ho oggi', 'resumo do dia']) assert.ok(BRIEF_ASK.test(t), t);
  for (const t of ['qué hora es', 'noticias de anime', 'sube el volumen', 'el clima']) assert.ok(!BRIEF_ASK.test(t), t);
});
test('part of day', () => {
  assert.equal(part(7), 'morning'); assert.equal(part(15), 'afternoon'); assert.equal(part(23), 'night'); assert.equal(part(3), 'night');
});
test('compose', () => {
  const l = compose('es', { hour: 8, date: 'lunes 21 de diciembre', weather: 'Hay 22 grados.', news: ['Uno.', 'Dos', 'Tres'] });
  assert.equal(l, 'Buenos días. Hoy es lunes 21 de diciembre. Hay 22 grados. En las noticias: Uno. Dos.');
  assert.match(compose('en', { hour: 21 }), /^Good evening\. I couldn't get/);
  for (const lang of ['es','en','fr','pt','ru','vi','ja','de','it']) assert.ok(compose(lang, { hour: 9, weather: 'x' }).length > 5);
});
