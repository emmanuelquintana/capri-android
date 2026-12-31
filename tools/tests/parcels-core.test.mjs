// node --test tools/tests/   («Capri, seguir mis paquetes»: asks, which notices are parcels, statuses, no tracking numbers, summary)
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARCEL_ASK, looksLikeParcel, parse, merge, summary, shouldAnnounce, coming, today } from '../../app/src/main/assets/android/parcels-core.js';

const now = Date.now();
const N = (pkg, app, title, text = '', category = '', at = now - 1000) => ({ pkg, app, title, text, category, at });
const DHL = 'de.dhl.paket';

test('asks, in several languages, and not the other features', () => {
  for (const s of ['qué paquetes me llegan', '¿llega algo hoy?', '¿dónde está mi paquete?', 'cómo van mis envíos', 'where is my package', 'anything arriving today', 'o que está chegando', 'где мой заказ', 'wo ist mein Paket', 'dov’è il mio pacco', 'quels colis arrivent']) assert.ok(PARCEL_ASK.test(s), s);
  for (const s of ['qué me perdí', 'qué hora es', 'pon música']) assert.ok(!PARCEL_ASK.test(s), s);
});

test('which notices are parcels: carriers, mail that talks about an order, never banks or promos', () => {
  assert.ok(looksLikeParcel(N(DHL, 'DHL', 'Entrega programada')));
  assert.ok(looksLikeParcel(N('com.google.android.gm', 'Gmail', 'Tu pedido sale hoy a reparto')));
  assert.ok(!looksLikeParcel(N('com.bbva.bancomer', 'BBVA', 'Tu pedido fue aprobado')));
  assert.ok(!looksLikeParcel(N('com.nu.production', 'Nu', 'Tu paquete de compras')));
  assert.ok(!looksLikeParcel(N('com.google.android.gm', 'Gmail', 'Oferta: tu pedido con 50% off', '', 'promo')));
  assert.ok(!looksLikeParcel(N('com.example.game', 'Juego', 'Tu energía está llena')));
});

test('statuses, eta, and the tracking number is never kept', () => {
  const p = parse(N(DHL, 'DHL', 'Zapatos: sale hoy a reparto', 'Guía 1Z999AA10123456784'), now);
  assert.equal(p.status, 'out');
  assert.equal(p.eta, 'today');
  assert.equal(p.carrier, 'DHL');
  assert.equal(p.item, 'Zapatos: sale hoy a reparto'.slice(0, 40));
  assert.ok(!JSON.stringify(p).includes('1Z999AA10123456784'));
  assert.ok(!JSON.stringify(parse(N(DHL, 'DHL', 'Paquete', 'número de rastreo 778899001122'), now)).includes('778899001122'));
  assert.equal(parse(N(DHL, 'DHL', 'Tu paquete fue entregado'), now).status, 'delivered');
  assert.equal(parse(N(DHL, 'DHL', 'Intento fallido de entrega'), now).status, 'problem');
  assert.equal(parse(N(DHL, 'DHL', 'Tu envío llega mañana', 'enviado'), now).eta, 'tomorrow');
  assert.equal(parse(N(DHL, 'DHL', 'Hola'), now), null);
});

test('merge never regresses a status, drops old delivered, caps at 30', () => {
  const a = parse(N(DHL, 'DHL', 'Pedido 1', 'sale hoy a reparto', '', now - 3000), now);
  let list = merge([], a, now);
  list = merge(list, parse(N(DHL, 'DHL', 'Pedido 1', 'enviado', '', now - 2000), now), now);
  assert.equal(list[0].status, 'out');
  list = merge(list, parse(N(DHL, 'DHL', 'Pedido 1', 'entregado', '', now), now), now);
  assert.equal(list[0].status, 'delivered');
  const old = merge([{ ...list[0], at: now - 3 * 24 * 3600e3 }], null, now);
  assert.equal(old.length, 0);
  const many = Array.from({ length: 40 }, (_, i) => N(DHL, 'DHL', `Pedido ${i}`, 'enviado', '', now - i));
  let big = [];
  for (const n of many) big = merge(big, parse(n, now), now);
  assert.equal(big.length, 30);
});

test('summary names today’s parcel in es and en, and says so when nothing is on the way', () => {
  const list = merge([], parse(N(DHL, 'DHL', 'Zapatos', 'sale hoy a reparto', '', now), now), now);
  assert.match(summary(list, 'es', now), /Hoy llega: Zapatos \(DHL\)\./);
  assert.match(summary(list, 'en', now), /Arrives today: Zapatos \(DHL\)\./);
  assert.equal(summary([], 'es', now), 'No veo envíos en camino.');
  assert.equal(today(list).length, 1);
  assert.equal(coming(list).length, 1);
  for (const lang of ['es', 'en', 'pt', 'fr', 'ru', 'vi', 'ja', 'de', 'it']) assert.ok(summary(list, lang, now).length > 5, lang);
});

test('she announces once: when out for delivery, or a problem', () => {
  const out = parse(N(DHL, 'DHL', 'Zapatos', 'sale hoy a reparto'), now);
  assert.ok(shouldAnnounce(out, null));
  assert.ok(!shouldAnnounce(out, { status: 'out' }));
  const prob = parse(N(DHL, 'DHL', 'Zapatos', 'problema con la dirección'), now);
  assert.ok(!shouldAnnounce(parse(N(DHL, 'DHL', 'Zapatos', 'enviado'), now), null));
  assert.ok(shouldAnnounce(prob, null));
  assert.ok(!shouldAnnounce(prob, { status: 'problem' }));
});
