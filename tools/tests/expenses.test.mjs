// «Gastos por voz», de punta a punta con un localStorage falso: se guarda aquí, se pregunta, se borra con «sí» y nada sale a la red.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
let fetched = 0;
globalThis.fetch = () => { fetched++; throw new Error('sin red'); };
const { expenseAsk } = await import('../../app/src/main/assets/android/expenses.js');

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
