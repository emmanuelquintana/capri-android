// «Foto del ticket»: del texto de un ticket a una propuesta; lo dudoso se pregunta, nunca se adivina.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readReceipt, rowsOf, amountsIn, datesIn, kindOfRow, nextQuestion, proposalLine, wantsReceipt, asksForReceipt, shopIn, monthOf } from '../../app/src/main/assets/android/receipt-core.js';

const NOW = new Date(2026, 11, 22, 15, 0, 0).getTime();
const draft = (text, o = {}) => readReceipt(text, { own: 'MXN', now: NOW, ...o });

const TACOS = `TACOS EL GÜERO
Av. Juárez 123, Col. Centro
RFC TAG010101AB1
Fecha: 20/12/2026 14:35
2 Tacos pastor 60.00
1 Refresco 25.00
SUBTOTAL 85.00
IVA 13.60
TOTAL 98.60
EFECTIVO 100.00
CAMBIO 1.40`;

test('un ticket claro: tienda, total, fecha y categoría; el efectivo y el cambio no son el total', () => {
  const d = draft(TACOS);
  assert.equal(d.total, 98.6);
  assert.equal(d.shop, 'Tacos El Güero');
  assert.equal(d.cat, 'food');
  assert.equal(d.currency, 'MXN');
  assert.equal(new Date(d.date).getDate(), 20);
  assert.equal(d.shaky, false);
  assert.equal(nextQuestion(d, 'es', 'es-MX', 'MXN'), null);
  assert.match(proposalLine(d, 'es', 'es-MX', 'MXN', NOW), /Leí tu ticket · Tacos El Güero: \$98\.60 en comida, 20 de diciembre de 2026\. .*¿Lo apunto\?/);
});

test('subtotal, impuestos, propina y descuentos no se toman por el total', () => {
  assert.equal(kindOfRow('SUBTOTAL 85.00'), 'subtotal');
  assert.equal(kindOfRow('Total IVA 13.60'), 'tax');
  assert.equal(kindOfRow('TOTAL (IVA incluido) 98.60'), 'total');
  assert.equal(kindOfRow('Propina sugerida 10% 8.50'), 'tip');
  assert.equal(kindOfRow('Total de artículos 3'), 'count');
  assert.equal(kindOfRow('Cambio 1.40'), 'change');
  assert.equal(kindOfRow('Tarjeta VISA 98.60'), 'tendered');
});

test('dos totales (con y sin propina): pregunta cuál, no adivina', () => {
  const d = draft(`LA TRATTORIA
Pasta 180.00
Vino 120.00
SUBTOTAL 300.00
TOTAL 300.00
PROPINA 10% 30.00
TOTAL CON PROPINA 330.00`);
  assert.equal(d.total, null);
  assert.deepEqual(d.totals.map((t) => t.n), [300, 330]);
  const q = nextQuestion(d, 'es', 'es-MX', 'MXN');
  assert.equal(q.ask, 'total');
  assert.deepEqual(q.options, [300, 330]);
  assert.match(q.line, /1\) \$300 · 2\) \$330 \(con propina\)/);
});

test('una propina aparte que no está en el total se avisa', () => {
  const d = draft(`CAFE LUNA\nSUBTOTAL 100.00\nIVA 16.00\nTOTAL 116.00\nPropina 15.00`);
  assert.equal(d.total, 116);
  assert.equal(d.tipIncluded, false);
  assert.match(proposalLine(d, 'es', 'es-MX', 'MXN', NOW), /trae \$15 de propina aparte/);
  const inc = draft(`CAFE LUNA\nSUBTOTAL 100.00\nIVA 16.00\nPropina 15.00\nTOTAL 131.00`);
  assert.equal(inc.tipIncluded, true);
  assert.doesNotMatch(proposalLine(inc, 'es', 'es-MX', 'MXN', NOW), /propina aparte/);
});

test('sin línea de total: solo una conjetura y pregunta; sin números: pregunta cuánto', () => {
  const g = draft(`PAPELERIA\nCuaderno 45.00\nPluma 12.00`);
  assert.equal(g.total, null);
  assert.equal(g.guess, 45);
  assert.equal(nextQuestion(g, 'es', 'es-MX', 'MXN').ask, 'guess');
  assert.equal(nextQuestion(draft('Gracias por su compra'), 'es', 'es-MX', 'MXN').ask, 'none');
});

test('las cuentas que no cuadran avisan (un dígito mal leído)', () => {
  const d = draft(`TIENDA\nSUBTOTAL 85.00\nIVA 13.60\nTOTAL 198.60`);
  assert.equal(d.total, 198.6);
  assert.equal(d.shaky, true);
  assert.match(proposalLine(d, 'es', 'es-MX', 'MXN', NOW), /no cuadran/);
});

test('monedas: otra moneda queda aparte; dos monedas se preguntan; sin símbolo es la tuya', () => {
  const eur = draft(`CAFÉ DE PARIS\nTOTAL € 12,50`);
  assert.equal(eur.currency, 'EUR');
  assert.match(proposalLine(eur, 'es', 'es-MX', 'MXN', NOW), /Está en EUR, que no es tu moneda/);
  const dual = draft(`HOTEL DEL MAR\nTOTAL USD 100.00 / MXN 1,800.00`);
  assert.equal(dual.currency, null);
  assert.deepEqual(dual.curOptions.sort(), ['MXN', 'USD']);
  assert.equal(nextQuestion({ ...dual, total: 100 }, 'es', 'es-MX', 'MXN').ask, 'currency');
  assert.equal(draft('TIENDA\nTOTAL 45.00').currency, 'MXN');
  assert.equal(draft('SHOP\nTotal $45.00', { own: 'USD' }).currency, 'USD');
});

test('fechas: sin ambigüedad, ambiguas, texto, futuras o viejas', () => {
  assert.equal(new Date(datesIn('Fecha 25/11/2026', { now: NOW })[0].at).getMonth(), 10);
  assert.equal(datesIn('Fecha 25/11/2026', { now: NOW })[0].ambiguous, null);
  const amb = datesIn('03/04/2026', { now: NOW })[0];
  assert.equal(amb.ambiguous.length, 2);
  assert.equal(new Date(amb.at).getMonth(), 3); // día primero por defecto
  assert.equal(new Date(datesIn('03/04/2026', { now: NOW, mdy: true })[0].at).getMonth(), 2);
  assert.equal(datesIn('05/05/2026', { now: NOW })[0].ambiguous, null);
  assert.equal(new Date(datesIn('12 de marzo de 2026', { now: NOW })[0].at).getMonth(), 2);
  assert.equal(new Date(datesIn('Mar 12, 2026', { now: NOW })[0].at).getDate(), 12);
  assert.equal(new Date(datesIn('2026-12-01', { now: NOW })[0].at).getDate(), 1);
  assert.equal(new Date(datesIn('2026年12月5日', { now: NOW })[0].at).getDate(), 5);
  assert.deepEqual(datesIn('25/11/2030', { now: NOW }), []); // futura
  assert.deepEqual(datesIn('25/11/2019', { now: NOW }), []); // de hace años
  assert.equal(monthOf('Sept.'), 9);
  const d = draft('TIENDA\n03/04/2026\nTOTAL 10.00');
  assert.equal(nextQuestion(d, 'es', 'es-MX', 'MXN').ask, 'date');
  const none = draft('TIENDA\nTOTAL 10.00');
  assert.equal(none.date, null);
  assert.match(proposalLine(none, 'es', 'es-MX', 'MXN', NOW), /No vi la fecha: la pondría de hoy/);
});

test('cajas de texto en columnas: la fila junta el nombre y su precio; mil con punto o coma', () => {
  const boxes = [
    { text: 'TOTAL', left: 10, right: 80, top: 100, bottom: 120 }, { text: '$ 1,250.00', left: 200, right: 300, top: 102, bottom: 121 },
    { text: 'SUPER MERCADO', left: 10, right: 200, top: 10, bottom: 30 },
    { text: 'Leche', left: 10, right: 60, top: 50, bottom: 70 }, { text: '28.50', left: 200, right: 260, top: 51, bottom: 71 },
  ];
  const rows = rowsOf(boxes);
  assert.deepEqual(rows, ['SUPER MERCADO', 'Leche 28.50', 'TOTAL $ 1,250.00']);
  assert.equal(readReceipt(boxes, { own: 'MXN', now: NOW }).total, 1250);
  assert.equal(readReceipt('TOTAL 1.250,00 €', { own: 'EUR', now: NOW }).total, 1250);
  assert.equal(draft('TOTAL\n115.00').total, 115); // etiqueta sola, precio en la fila de abajo
});

test('un millar dudoso («1.234») se marca para confirmarlo; horas, porcentajes y folios no son precios', () => {
  assert.equal(amountsIn('TOTAL 1.234')[0].shaky, true);
  assert.deepEqual(amountsIn('12:35 IVA 16% Folio 123456789012').map((a) => a.n), []);
  assert.deepEqual(amountsIn('20/12/2026').map((a) => a.n), []);
});

test('tienda y categoría: gasolina, farmacia, y lo incierto se avisa', () => {
  assert.equal(shopIn(['TICKET DE VENTA', 'Tel 555 123 4567', 'FARMACIA DEL AHORRO', 'Av. Reforma 12']), 'Farmacia Del Ahorro');
  assert.equal(draft('GASOLINERA SHELL\nMagna 20.5 litros\nTOTAL 500.00').cat, 'transport');
  assert.equal(draft('FARMACIA SAN PABLO\nTOTAL 80.00').cat, 'health');
  const odd = draft('DISTRIBUIDORA DEL SUR\nTOTAL 80.00');
  assert.equal(odd.cat, 'other');
  assert.equal(odd.catSure, false);
  assert.match(proposalLine(odd, 'es', 'es-MX', 'MXN', NOW), /No estoy segura de la categoría/);
});

test('las palabras que acompañan a la foto', () => {
  assert.equal(wantsReceipt('apunta este ticket'), true);
  assert.equal(wantsReceipt('log this receipt'), true);
  assert.equal(wantsReceipt('レシートを記録して'), true);
  assert.equal(wantsReceipt('mira esta foto'), false);
  assert.equal(asksForReceipt('apunta este ticket'), true);
  assert.equal(asksForReceipt('gasté 120, aquí el ticket 123'), false);
  assert.equal(asksForReceipt('qué hora es'), false);
});

test('el mismo ticket en otros idiomas', () => {
  assert.equal(readReceipt('MARKT\nZwischensumme 40,00\nMwSt 7,60\nGesamt 47,60\nBar 50,00\nRückgeld 2,40', { own: 'EUR', now: NOW }).total, 47.6);
  assert.equal(readReceipt('CAFFÈ ROMA\nTotale 12,50\nContanti 20,00\nResto 7,50', { own: 'EUR', now: NOW }).total, 12.5);
  assert.equal(readReceipt('SUPERMERCADO\nTotal a pagar R$ 89,90', { own: 'BRL', now: NOW }).total, 89.9);
  assert.equal(readReceipt('Магазин\nИТОГО 1 250,00\nНаличные 1 500,00\nСдача 250,00', { own: 'RUB', now: NOW }).total, 1250);
  assert.equal(readReceipt('セブン\n小計 500\n合計 540\nお預り 1000\nお釣り 460', { own: 'JPY', now: NOW }).total, 540);
});
