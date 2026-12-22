// «Foto del ticket», de punta a punta con un lector y una IA de mentira: propone, pregunta, corrige, guarda solo con un «sí»,
// y la foto solo sale hacia la IA si se le deja, cada vez.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
let fetched = 0;
globalThis.fetch = () => { fetched++; throw new Error('sin red'); };
const { receiptPhoto, receiptAsk, useReaders, resetReceipt } = await import('../../app/src/main/assets/android/receipt.js');
const items = () => JSON.parse(mem.get('capri.expenses') || '{"items":[]}').items;

const today = new Date();
const dd = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
const TICKET = `TACOS EL GÜERO\nFecha: ${dd(2)} 14:35\n2 Tacos pastor 60.00\nSUBTOTAL 85.00\nIVA 13.60\nTOTAL 98.60\nEFECTIVO 100.00\nCAMBIO 1.40`;
const boxes = (text) => text.split('\n').map((t, i) => ({ text: t, left: 0, right: 100, top: i * 20, bottom: i * 20 + 15 }));
let aiCalls = 0, photoSent = 0;

test('el lector del aparato lee: propone, no guarda nada hasta el «sí», y sin red ni foto a la IA', async () => {
  resetReceipt();
  useReaders({ ocr: async () => ({ ok: true, boxes: boxes(TICKET) }), ai: async () => { photoSent++; return null; } });
  const first = await receiptPhoto({ image: 'AAAA', lang: 'es' });
  assert.equal(first.private, true);
  assert.match(first.line, /Leí tu ticket · Tacos El Güero: \$98\.60 en comida, /);
  assert.match(first.line, /¿Lo apunto\?/);
  assert.equal(items().length, 0);
  const done = receiptAsk('sí', 'es');
  assert.match(done.line, /Anotado: \$98\.60 en comida\./);
  assert.match(done.line, /No guardé la foto\./);
  assert.equal(done.private, true);
  assert.equal(items().length, 1);
  assert.equal(items()[0].n, 'Tacos El Güero');
  assert.equal(new Date(items()[0].t).getDate(), new Date(today.getTime() - 2 * 86400000).getDate()); // la fecha del ticket, no la de hoy
  assert.equal(items()[0].a, 98.6);
  assert.equal(receiptAsk('sí', 'es'), null); // ya no hay nada esperando
  assert.equal(fetched, 0);
  assert.equal(photoSent, 0);
});

test('corregir monto, categoría y fecha antes de guardar; cancelar no guarda', async () => {
  resetReceipt();
  await receiptPhoto({ image: 'AAAA', lang: 'es' });
  assert.match(receiptAsk('son 115', 'es').line, /\$115 en comida/);
  assert.match(receiptAsk('es de transporte', 'es').line, /\$115 en transporte/);
  assert.match(receiptAsk('fue ayer', 'es').line, /ayer/);
  assert.equal(items().length, 1);
  const saved = receiptAsk('sí', 'es');
  assert.match(saved.line, /Anotado: \$115 en transporte/);
  assert.equal(items().length, 2);
  assert.equal(items()[1].k, 'transport');
  await receiptPhoto({ image: 'AAAA', lang: 'es' });
  assert.match(receiptAsk('cancela', 'es').line, /no apunto nada/);
  assert.equal(items().length, 2);
});

test('dos totales: pregunta, se elige por número y luego pide el «sí»', async () => {
  resetReceipt();
  useReaders({ ocr: async () => ({ ok: true, boxes: boxes(`LA TRATTORIA\nSUBTOTAL 300.00\nTOTAL 300.00\nPROPINA 30.00\nTOTAL CON PROPINA 330.00`) }) });
  const q = await receiptPhoto({ image: 'AAAA', lang: 'es' });
  assert.match(q.line, /más de un total: 1\) \$300 · 2\) \$330 \(con propina\)/);
  assert.equal(receiptAsk('qué hora es', 'es'), null); // otra cosa: la pregunta sigue
  const p = receiptAsk('2', 'es');
  assert.match(p.line, /\$330/);
  assert.match(p.line, /¿Lo apunto\?/);
  receiptAsk('sí', 'es');
  assert.equal(items().at(-1).a, 330);
});

test('sin total, pregunta cuánto; sin texto, lo dice; "apunta este ticket" sin foto dice cómo mandarla', async () => {
  resetReceipt();
  useReaders({ ocr: async () => ({ ok: true, boxes: boxes('Gracias por su compra\nVuelva pronto') }) });
  assert.match((await receiptPhoto({ image: 'A', lang: 'es' })).line, /No pude leer texto/);
  useReaders({ ocr: async () => ({ ok: true, boxes: boxes('PAPELERIA\nCuaderno 45.00\nPluma 12.00') }) });
  assert.match((await receiptPhoto({ image: 'A', lang: 'es' })).line, /monto más grande que veo es \$45/);
  assert.match(receiptAsk('no', 'es').line, /¿Cuánto fue\?/);
  assert.match(receiptAsk('fueron 60', 'es').line, /\$60/);
  resetReceipt();
  assert.match(receiptAsk('apunta este ticket', 'es').line, /Mándame la foto del ticket/);
  assert.equal(receiptAsk('apunta un gasto de 50', 'es'), null);
});

test('si el aparato no puede leer: pregunta si manda la foto a la IA, cada vez; con «no» no sale nada', async () => {
  resetReceipt();
  useReaders({ ocr: async () => ({ ok: false, code: 'unavailable' }), ai: async () => { photoSent++; return TICKET; } });
  const count = items().length;
  const ask = await receiptPhoto({ image: 'AAAA', lang: 'es' });
  assert.match(ask.line, /la foto saldría hacia ese servicio/);
  assert.equal(photoSent, 0);
  assert.match(receiptAsk('no', 'es').line, /no apunto nada/);
  assert.equal(photoSent, 0);
  await receiptPhoto({ image: 'AAAA', lang: 'es' }); // otra foto: vuelve a preguntar
  const yes = receiptAsk('sí', 'es');
  assert.ok(yes.later);
  const line = await yes.later;
  assert.equal(photoSent, 1);
  assert.match(line, /Leí tu ticket · Tacos El Güero: \$98\.60/);
  assert.equal(items().length, count); // nada guardado hasta el «sí» del ticket leído
  assert.match(receiptAsk('sí', 'es').line, /Anotado/);
  assert.equal(items().length, count + 1);
});

test('la IA que no puede leer, o responde NO_TEXT, se dice sin guardar nada', async () => {
  resetReceipt();
  const before = items().length;
  useReaders({ ocr: async () => ({ ok: false, code: 'unavailable' }), ai: async () => 'NO_TEXT' });
  await receiptPhoto({ image: 'A', lang: 'es' });
  assert.match(await receiptAsk('sí', 'es').later, /No pude leer texto/);
  useReaders({ ai: async () => null });
  await receiptPhoto({ image: 'A', lang: 'es' });
  assert.match(await receiptAsk('sí', 'es').later, /Tu IA no pudo leer la foto/);
  assert.equal(receiptAsk('sí', 'es'), null);
  assert.equal(items().length, before);
});

test('otros idiomas', async () => {
  resetReceipt();
  useReaders({ ocr: async () => ({ ok: true, boxes: boxes('CAFE LUNA\nTotal 12.50\nCash 20.00\nChange 7.50') }) });
  const en = await receiptPhoto({ image: 'A', lang: 'en' });
  assert.match(en.line, /I read your receipt · Cafe Luna: \$12\.50 on food, /);
  assert.match(receiptAsk('yes', 'en').line, /Logged: \$12\.50 on food\./);
});
