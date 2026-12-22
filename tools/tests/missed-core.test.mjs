// node --test tools/tests/   («Capri, ¿qué me perdí?»: importance, banks out, local summary, what an AI would get)
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSED_ASK, rate, usable, localSummary, aiPayload, aiMessages, scrub, shouldOffer } from '../../app/src/main/assets/android/missed-core.js';

const now = Date.now();
const N = (app, title, text = '', category = '', at = now - 1000) => ({ app, title, text, category, at });

test('asks, in several languages', () => {
  for (const s of ['qué me perdí', 'Capri, ¿qué me perdí?', 'what did I miss', 'catch me up', 'resúmeme las notificaciones', 'o que perdi', "qu'ai-je raté", 'was habe ich verpasst', 'cosa mi sono perso', 'что я пропустил']) assert.ok(MISSED_ASK.test(s), s);
  for (const s of ['qué hora es', 'pon música', 'what time is it']) assert.ok(!MISSED_ASK.test(s), s);
});
test('rating', () => {
  assert.equal(rate(N('WhatsApp', 'Ana', 'hola', 'msg')), 'high');
  assert.equal(rate(N('Tienda', 'Gran oferta 50% off', '', 'promo')), 'low');
  assert.equal(rate(N('Correo', 'Tu pedido llegó')), 'high');
  assert.equal(rate(N('App', 'Algo', 'texto')), 'normal');
});
test('banks and old notices never get in', () => {
  const list = usable([N('Nu', 'Compra aprobada'), N('BBVA', 'x'), N('Banco Azteca', 'x'), N('WhatsApp', 'Ana'), N('Viejo', 'x', '', '', now - 20 * 3600e3), N('Mail', 'Nuevo', '', '', now - 5000)], { now });
  assert.deepEqual(list.map((n) => n.app), ['Mail', 'WhatsApp']);
});
test('local summary puts what matters first', () => {
  const list = usable([N('WhatsApp', 'Mamá', 'llámame', 'msg'), N('Tienda', 'Oferta 30% off', '', 'promo'), N('Juego', 'Tu energía está llena'), N('Juego', 'Evento')], { now });
  const s = localSummary(list, 'es');
  assert.match(s.line, /4 avisos/);
  assert.match(s.line, /WhatsApp: Mamá/);
  assert.equal(s.high.length, 1);
  assert.match(localSummary([], 'es').line, /No te perdiste nada/);
  assert.match(localSummary(list, 'en').line, /missed 4/);
});
test('nothing sensitive reaches an AI', () => {
  assert.equal(scrub('tu código es 483920 o escribe a ana@mail.com'), 'tu código es # o escribe a @');
  const p = aiPayload([N('Mail', 'Hola', 'código 123456 y una tarjeta 4111111111111111 '.repeat(5))]);
  assert.ok(!/\d{4,}/.test(JSON.stringify(p)));
  assert.ok(p[0].text.length <= 100);
  assert.equal(aiMessages([N('A', 'b')], 'es')[1].content, '1. A — b');
});
test('offer rule', () => {
  assert.ok(shouldOffer({ awayMs: 10 * 60e3, count: 3 }));
  assert.ok(!shouldOffer({ awayMs: 60e3, count: 9 }));
  assert.ok(!shouldOffer({ awayMs: 10 * 60e3, count: 2 }));
});
