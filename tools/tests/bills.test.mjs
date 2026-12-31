// «Pagos fijos» de punta a punta (assets/android/bills.js) con un localStorage falso: se apunta, se pregunta, se paga una vez,
// se anota en el libro una sola vez, avisa una vez por cobro, y nada sale a la red.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
let fetched = 0;
globalThis.fetch = () => { fetched++; throw new Error('sin red'); };
globalThis.window = {};
const { bills, loadBills, saveBills, KEY } = await import('../../app/src/main/assets/android/bills.js');
const { newBill, dayKey } = await import('../../app/src/main/assets/android/bills-core.js');

/** A fresh glue with its own record of what it said, synced, added and notified. */
function glue({ notifyHere = false } = {}) {
  const rec = { said: [], synced: [], added: [], notes: [], opened: 0 };
  const b = bills({
    lang: () => 'es', notifyHere,
    sync: (list) => rec.synced.push(list),
    say: (line, face) => rec.said.push({ line, face }),
    addExpense: (bill, key, lang) => { rec.added.push({ id: bill.id, key, lang }); return []; },
    notify: (title, body) => rec.notes.push({ title, body }),
    openPage: () => { rec.opened++; },
  });
  return { b, rec };
}
const reset = () => { mem.clear(); };

test('apunta un pago fijo: lo guarda, lo copia al teléfono y lo dice privado', () => {
  reset();
  const { b, rec } = glue();
  const r = b.ask('Netflix cobra 199 el día 5 de cada mes');
  assert.equal(r.private, true);
  assert.match(r.line, /^Anoté Netflix: \$199, cada mes el día 5\. Te aviso un día antes\.$/);
  const list = loadBills();
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Netflix');
  assert.equal(list[0].amount, 199);
  assert.deepEqual(list[0].rep, { k: 'month', d: 5 });
  assert.equal(rec.synced.length, 1);
  assert.equal(rec.synced[0][0].name, 'Netflix');
  assert.equal(JSON.parse(mem.get(KEY))[0].name, 'Netflix');
  assert.equal(fetched, 0);
});

test('lo que no es un pago fijo no lo toma: null, y no guarda nada', () => {
  reset();
  const { b } = glue();
  for (const t of ['gasté 120 en comida', 'pon una alarma a las 7', 'recuérdame pagar el gas mañana', 'qué hora es', 'pagué 200 de luz']) assert.equal(b.ask(t), null, t);
  assert.equal(loadBills().length, 0);
});

test('lista, cuándo cobran, cambia el monto, el aviso y quita, con la lista que ya hay', () => {
  reset();
  const { b } = glue();
  b.ask('Netflix cobra 199 el día 5 de cada mes');
  b.ask('pago de la luz 450 cada mes el 20');
  const listed = b.ask('qué pagos fijos tengo').line;
  assert.match(listed, /^Lo próximo: /);
  assert.match(listed, /Netflix \$199/);
  assert.match(listed, /Luz \$450/);
  assert.match(b.ask('cuándo cobran Netflix').line, /^Netflix \$199 se cobra el \d+ de \w+, /);
  b.ask('Netflix ahora cuesta 249');
  assert.equal(loadBills().find((x) => x.name === 'Netflix').amount, 249);
  assert.equal(b.ask('avísame 2 días antes de la luz').line, 'Listo, te aviso 2 días antes de Luz.');
  assert.equal(loadBills().find((x) => x.name === 'Luz').lead, 2);
  assert.equal(b.ask('quita el pago de Netflix').line, 'Listo, quité el pago de Netflix.');
  assert.equal(loadBills().length, 1);
});

test('un nombre que no es un pago: «cuándo cobran» de algo sin pago dice que no lo encuentra, y «ahora cuesta» de otra cosa sigue de largo', () => {
  reset();
  const { b } = glue();
  assert.equal(b.ask('cuándo cobran Internet').line, 'No encuentro ese pago fijo.');
  assert.equal(b.ask('el dólar ahora cuesta 20'), null);
  assert.equal(b.ask('quita el presupuesto de comida'), null);
});

test('abre la página de pagos fijos', () => {
  reset();
  const { b, rec } = glue();
  const r = b.ask('abre mis pagos fijos');
  assert.equal(rec.opened, 1);
  assert.equal(r.line, 'Todavía no tienes pagos fijos. Di «Netflix cobra 199 cada mes el día 5» y lo apunto.');
});

test('pagado a mano: una vez, con su día, y el gasto se anota una sola vez', () => {
  reset();
  const { b, rec } = glue();
  b.ask('Renta 8000 cada mes el día ' + new Date().getDate());
  const r1 = b.ask('ya pagué la renta');
  assert.match(r1.line, /^Listo, anoté que ya pagaste Renta\.$/);
  assert.equal(rec.added.length, 1);
  const bill = loadBills()[0];
  assert.equal(bill.paidFor, dayKey(Date.now()));
  assert.equal(bill.logged, dayKey(Date.now()));
  b.ask('ya pagué la renta');
  assert.equal(rec.added.length, 1, 'otra vez no se anota de nuevo');
});

test('pagado sin pago conocido: no lo toma (lo decide el libro de gastos)', () => {
  reset();
  const { b, rec } = glue();
  assert.equal(b.ask('ya pagué el taxi'), null);
  assert.equal(rec.added.length, 0);
});

test('reconcile: anota los cobros vencidos una vez; repetirlo no anota otra vez', () => {
  reset();
  const now = new Date(2026, 11, 22, 10).getTime();
  const old = newBill({ name: 'Renta', amount: 8000, cur: 'MXN', cat: 'bills', rep: { k: 'month', d: 1 } }, new Date(2026, 10, 30, 12).getTime());
  saveBills([old]);
  const { b, rec } = glue();
  const first = b.reconcile(now);
  assert.equal(first.n, 1);
  assert.equal(rec.added.length, 1);
  assert.equal(rec.added[0].key, 20261201);
  assert.equal(rec.said.length, 1);
  assert.match(rec.said[0].line, /Anoté tu pago de Renta: \$8,000\./);
  assert.equal(loadBills()[0].logged, 20261201);
  const second = b.reconcile(now);
  assert.equal(second.n, 0);
  assert.equal(rec.added.length, 1, 'idempotente');
});

test('reconcile: los cobros de antes de crear el pago no se anotan', () => {
  reset();
  const now = new Date(2026, 11, 22, 10).getTime();
  saveBills([newBill({ name: 'Gym', amount: 300, cur: 'MXN', cat: 'health', rep: { k: 'month', d: 1 } }, new Date(2026, 11, 15, 10).getTime())]);
  const { b, rec } = glue();
  assert.equal(b.reconcile(now).n, 0);
  assert.equal(rec.added.length, 0);
});

test('tick (PC): avisa una vez por cobro, a la hora del aviso; nunca en el teléfono', () => {
  reset();
  const base = new Date(2026, 11, 22, 10).getTime();
  saveBills([newBill({ name: 'Netflix', amount: 199, cur: 'MXN', cat: 'bills', rep: { k: 'month', d: 23 }, lead: 1, h: 9 }, new Date(2026, 11, 20, 12).getTime())]);
  const pc = glue({ notifyHere: true });
  const first = pc.b.tick(base);
  assert.equal(first.length, 1);
  assert.equal(first[0].line, 'Mañana cobran Netflix: $199.');
  assert.equal(pc.rec.said.length, 1);
  assert.equal(pc.rec.said[0].face, 'look');
  assert.equal(pc.rec.notes.length, 1);
  assert.equal(pc.rec.notes[0].body, 'Mañana cobran Netflix: $199.');
  assert.equal(pc.b.tick(base + 60000).length, 0, 'una vez por cobro');
  const phone = glue({ notifyHere: false });
  assert.deepEqual(phone.b.tick(base), [], 'en el teléfono avisa Agenda.kt');
  assert.equal(phone.rec.said.length, 0);
});

test('tick: antes de la hora del aviso no dice nada', () => {
  reset();
  const early = new Date(2026, 11, 22, 8).getTime();
  saveBills([newBill({ name: 'Luz', amount: 450, cur: 'MXN', cat: 'bills', rep: { k: 'month', d: 23 }, lead: 1, h: 9 }, new Date(2026, 11, 20, 12).getTime())]);
  const pc = glue({ notifyHere: true });
  assert.equal(pc.b.tick(early).length, 0);
});

test('como mucho 60 pagos: el que se pasa se le dice, y la lista no crece', () => {
  reset();
  const many = Array.from({ length: 60 }, (_, i) => newBill({ name: `Pago ${i}`, amount: 10, cur: 'MXN', cat: 'other', rep: { k: 'month', d: 2 } }, Date.now() - i * 1000));
  saveBills(many);
  assert.equal(loadBills().length, 60);
  const { b } = glue();
  const r = b.ask('Netflix cobra 199 el día 5 de cada mes');
  assert.equal(r.line, 'Ya tienes 60 pagos fijos, que es el máximo. Quita alguno para añadir otro.');
  assert.equal(loadBills().length, 60);
});

test('lo guardado se limpia al cargar: lo que no es un pago no entra', () => {
  reset();
  mem.set(KEY, JSON.stringify([{ id: 'ok1', name: 'Luz', amount: 450, cur: 'MXN', rep: { k: 'month', d: 20 } }, { name: 'roto' }, 'texto']));
  assert.equal(loadBills().length, 1);
  mem.set(KEY, 'no es json');
  assert.deepEqual(loadBills(), []);
});

test('el libro de gastos: mirror al cambiar la lista, y el encabezado con su moneda propia', () => {
  reset();
  mem.set('capri.expenses', JSON.stringify({ v: 1, currency: 'USD', limit: null, items: [], budgets: {} }));
  const { b, rec } = glue();
  const r = b.ask('Hosting cobra 10 cada mes el día 3');
  assert.match(r.line, /^Anoté Hosting: (USD\s|US)?\$?10, cada mes el día 3\./);
  assert.equal(rec.synced.at(-1)[0].cur, 'USD');
});
