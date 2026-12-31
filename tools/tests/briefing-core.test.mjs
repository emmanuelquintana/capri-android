import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIEF_ASK, compose, part } from '../../app/src/main/assets/android/briefing-core.js';

test('asks', () => {
  for (const t of ['mi resumen del día', 'morning briefing', 'daily brief', 'мой сводка дня'.replace('мой ', ''), '今日のまとめ', 'resumo do dia', 'buenos días capri']) assert.ok(BRIEF_ASK.test(t), t);
  // la agenda («qué tengo hoy», «what does my day look like») ya no es el resumen: es de calendar-core
  for (const t of ['qué tengo hoy', 'what does my day look like', 'was steht heute an', 'cosa ho oggi', 'o que tenho hoje', 'что у меня на сегодня', '今日の予定', 'ma journée']) assert.ok(!BRIEF_ASK.test(t), t);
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
  // con cosas en la agenda, una línea más; sin ellas (0 o nada), no dice nada de la agenda
  assert.equal(compose('es', { hour: 8, agenda: 2 }), 'Buenos días. Hoy tienes 2 en tu agenda; dime «planea mi día». No pude traer el clima ni las noticias ahora.');
  assert.ok(!/agenda/.test(compose('es', { hour: 8, agenda: 0 })));
  assert.ok(!/agenda/.test(compose('es', { hour: 8 })));
  for (const lang of ['es','en','fr','pt','ru','vi','ja','de','it']) assert.match(compose(lang, { hour: 9, agenda: 3 }), /3/, lang);
});
test('compose: your charges and open habits', () => {
  const l = compose('es', { hour: 8, bills: [{ name: 'Netflix', left: 1 }, { name: 'Luz', left: 0 }], habits: 2 });
  assert.match(l, /Pronto cobran: Netflix \(mañana\), Luz \(hoy\)\./);
  assert.match(l, /Te faltan 2 hábitos por hacer hoy\./);
  assert.doesNotMatch(l, /No pude traer/);
  for (const lang of ['es','en','fr','pt','ru','vi','ja','de','it']) assert.match(compose(lang, { hour: 9, bills: [{ name: 'X', left: 2 }], habits: 1 }), /X/);
});
