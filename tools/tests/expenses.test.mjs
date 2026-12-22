// «Gastos por voz», de punta a punta con un localStorage falso: se guarda aquí, se pregunta, se borra con «sí» y nada sale a la red.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
let fetched = 0;
globalThis.fetch = () => { fetched++; throw new Error('sin red'); };
const { expenseAsk, loadBook, saveBook, addFixed } = await import('../../app/src/main/assets/android/expenses.js');

test('apunta, suma, avisa del límite y no sale a la red', () => {
  assert.match(expenseAsk('pon mi límite de gastos en 1000', 'es').line, /\$1,000/);
  assert.match(expenseAsk('gasté 120 en comida', 'es').line, /Anotado: \$120 en comida\. Este mes llevas \$120/);
  assert.match(expenseAsk('gasté 700 en el súper', 'es').line, /82% de tu límite/);
  const over = expenseAsk('pagué 300 de uber', 'es');
  assert.match(over.line, /te pasaste/);
  assert.equal(over.private, true); // shown here only: never her AI's context nor the account copy
  const q = expenseAsk('¿cuánto llevo este mes?', 'es').line;
  assert.match(q, /\$1,120/);
  assert.match(q, /Te pasaste \$120/);
  assert.equal(expenseAsk('qué hora es', 'es'), null);
  assert.equal(fetched, 0);
  const saved = mem.get('capri.expenses');
  assert.ok(saved && JSON.parse(saved).items.length === 3);
});

test('borrar el último y borrar todo pide «sí»', () => {
  assert.match(expenseAsk('borra el último gasto', 'es').line, /\$300 en transporte/);
  assert.match(expenseAsk('borra todos mis gastos', 'es').line, /¿Borro todos/);
  assert.match(expenseAsk('no', 'es').line, /no borro/);
  assert.equal(JSON.parse(mem.get('capri.expenses')).items.length, 2);
  expenseAsk('borra todos mis gastos', 'es');
  assert.equal(expenseAsk('otra cosa distinta', 'es'), null); // any other sentence clears the question
  assert.equal(JSON.parse(mem.get('capri.expenses')).items.length, 2);
  expenseAsk('borra todos mis gastos', 'es');
  assert.match(expenseAsk('sí', 'es').line, /borré todos/);
  assert.equal(JSON.parse(mem.get('capri.expenses')).items.length, 0);
  assert.equal(JSON.parse(mem.get('capri.expenses')).limit, 1000); // the limit stays
});

test('presupuestos desde el chat: poner, ver y quitar, y el libro los guarda aparte del límite', () => {
  mem.set('capri.expenses', JSON.stringify({ v: 1, currency: 'MXN', limit: 1000, items: [], budgets: {} }));
  assert.match(expenseAsk('pon presupuesto de comida 3000', 'es').line, /^Listo, tu presupuesto de comida es \$3,000 al mes\./);
  assert.equal(loadBook().budgets.food, 3000);
  assert.equal(loadBook().limit, 1000, 'el límite de siempre sigue igual');
  assert.match(expenseAsk('mis presupuestos', 'es').line, /Comida \$0 de \$3,000 \(0%\)/);
  assert.match(expenseAsk('quita el presupuesto de comida', 'es').line, /^Quité el presupuesto de comida\./);
  assert.equal(loadBook().budgets.food, undefined);
  assert.match(expenseAsk('quita el presupuesto de comida', 'es').line, /^No tenías presupuesto de comida\./);
});

test('un libro viejo (sin presupuestos) funciona igual en el chat', () => {
  mem.set('capri.expenses', JSON.stringify({ v: 1, currency: null, limit: null, items: [] }));
  assert.match(expenseAsk('gasté 50 en comida', 'es').line, /Anotado: \$50 en comida/);
  assert.match(expenseAsk('pon presupuesto de transporte 800', 'es').line, /transporte es \$800/);
});

test('guardar y leer el libro entero', () => {
  saveBook({ v: 1, currency: 'MXN', limit: null, items: [], budgets: { fun: 500 } });
  assert.deepEqual(loadBook().budgets, { fun: 500 });
});

test('un pago fijo que cobra se anota en el libro: una vez, a mediodía de su día, con sus avisos de presupuesto', () => {
  mem.set('capri.expenses', JSON.stringify({ v: 1, currency: 'MXN', limit: null, items: [], budgets: { bills: 1000 } }));
  const d = new Date();
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const warns = addFixed({ name: 'Luz', amount: 850, cur: 'MXN', cat: 'bills' }, key, 'es');
  assert.match(warns.join(' '), /85% de tu presupuesto de recibos/);
  const item = loadBook().items.at(-1);
  assert.equal(item.a, 850);
  assert.equal(item.c, 'MXN');
  assert.equal(item.k, 'bills');
  assert.equal(item.n, 'Luz');
  assert.ok(item.t <= Date.now() && item.t >= new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0).getTime());
  const past = new Date(Date.now() - 3 * 86400000);
  const pkey = past.getFullYear() * 10000 + (past.getMonth() + 1) * 100 + past.getDate();
  addFixed({ name: 'Agua', amount: 20, cur: 'MXN', cat: 'bills' }, pkey, 'es');
  assert.equal(loadBook().items.at(-1).t, new Date(past.getFullYear(), past.getMonth(), past.getDate(), 12).getTime(), 'un cobro pasado cae a mediodía de su día');
  const over = addFixed({ name: 'Luz', amount: 200, cur: 'MXN', cat: 'bills' }, key, 'es');
  assert.equal(over.length, 1, 'al pasarse del presupuesto se dice una vez');
  assert.match(over[0], /ya te pasaste de tu presupuesto de recibos/);
  assert.deepEqual(addFixed({ name: 'Luz', amount: 5, cur: 'MXN', cat: 'bills' }, key, 'es').length, 1, 'y sigue diciéndolo mientras esté pasado');
  assert.equal(loadBook().items.length, 4);
  assert.deepEqual(addFixed({ name: 'Mx', amount: 5, cur: 'EUR', cat: 'bills' }, key, 'es'), [], 'otra moneda no dispara avisos');
});
