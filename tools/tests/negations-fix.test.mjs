// (1.17 audit) Lo que se dice al revés no se anota («no pagué la luz»), y «corrige el último gasto» lo cambia sin crear otro.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
const A = '../../app/src/main/assets/';
const X = await import(`${A}android/expenses-core.js`);
const Bills = await import(`${A}android/bills-core.js`);
const { expenseAsk } = await import(`${A}android/expenses.js`);
const { tidy } = await import(`${A}capri/src/renderer/js/speech-clean.js`);

test('negado: no se anota gasto ni se marca pago', () => {
  for (const t of ['no gasté 200 en comida', 'no pagué la luz', 'todavía no pago la luz', 'I did not pay the rent', 'je n’ai pas payé le loyer', 'não paguei a luz', 'ich habe die Miete nicht bezahlt']) {
    assert.equal(X.parse(t, 'MXN'), null, t);
    assert.equal(Bills.parse(t, 'MXN'), null, t);
  }
  // lo afirmativo sigue igual
  assert.equal(X.parse('gasté 200 en comida', 'MXN').kind, 'add');
  assert.equal(Bills.parse('ya pagué la luz', 'MXN').kind, 'paid');
  assert.equal(Bills.parse('I paid the rent', 'USD').kind, 'paid');
});

test('«no pongas…» no se vuelve «pon…»', () => {
  assert.equal(tidy('no pongas pan en la lista'), 'no pongas pan en la lista');
  assert.equal(tidy('no, pon música'), 'pon música');
});

test('corregir el último gasto', () => {
  assert.deepEqual(X.parse('corrige el último gasto a 300', 'MXN'), { kind: 'fix', amount: 300 });
  assert.equal(X.parse('el último gasto fueron 300', 'MXN').kind, 'fix');
  assert.equal(X.parse('change the last expense to 250', 'USD').kind, 'fix');
  assert.equal(X.parse('borra el último gasto', 'MXN').kind, 'undo');
  expenseAsk('gasté 120 en comida', 'es');
  const r = expenseAsk('corrige el último gasto a 150', 'es');
  assert.match(r.line, /corregí el último gasto: ahora son \$150 en comida/);
  const book = JSON.parse(mem.get('capri.expenses'));
  assert.equal(book.items.length, 1);
  assert.equal(book.items[0].a, 150);
});
