// «Gastos por voz»: lo que se entiende, las cuentas y lo que dice Capri (assets/android/expenses-core.js), en los 9 idiomas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, defaultCurrency, toNumber, amountIn, categoryOf, emptyBook, addItem, readBook, totals, since, addLine, askLine, money, catName, CATS, budgetState, budgetLine, warningsFor, RECUR_MARK } from '../../app/src/main/assets/android/expenses-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const add = (t, own = 'MXN') => { const p = parse(t, own); return p?.kind === 'add' ? p : null; };

test('moneda: la región del teléfono manda, luego el idioma', () => {
  assert.equal(defaultCurrency('es-MX', 'es'), 'MXN');
  assert.equal(defaultCurrency('es-ES', 'es'), 'EUR');
  assert.equal(defaultCurrency('en-GB', 'en'), 'GBP');
  assert.equal(defaultCurrency('', 'ja'), 'JPY');
  assert.equal(defaultCurrency('xx', 'pt'), 'BRL');
});

test('cantidades: miles, decimales y lo que no es dinero', () => {
  assert.equal(toNumber('1,200'), 1200);
  assert.equal(toNumber('1.200'), 1200);
  assert.equal(toNumber('1,200.50'), 1200.5);
  assert.equal(toNumber('1.200,50'), 1200.5);
  assert.equal(toNumber('120,5'), 120.5);
  assert.equal(toNumber('0'), null);
  assert.equal(amountIn('gasté 2 horas y 150 en comida'), 150);
  assert.equal(amountIn('2 horas'), null);
  assert.equal(amountIn('gasté cien pesos'), 100);
  assert.equal(amountIn('spent a thousand'), 1000);
});

test('apuntar un gasto, en cada idioma', () => {
  const say = {
    es: ['gasté 120 en comida', 120, 'food'], en: ['I spent 120 on lunch', 120, 'food'], fr: ['j’ai dépensé 120 en nourriture', 120, 'food'],
    pt: ['gastei 120 em comida', 120, 'food'], ru: ['я потратил 120 на еду', 120, 'food'], vi: ['tôi đã tiêu 120 cho đồ ăn', 120, 'food'],
    ja: ['ランチに120円使った', 120, 'food'], de: ['ich habe 120 für Essen ausgegeben', 120, 'food'], it: ['ho speso 120 per il cibo', 120, 'food'],
  };
  for (const l of LANGS) {
    const [t, a, c] = say[l];
    const p = add(t.replace(/’/g, "'"));
    assert.ok(p, `${l}: ${t}`);
    assert.equal(p.amount, a, l);
    assert.equal(p.cat, c, l);
  }
  assert.deepEqual(add('pagué 45.50 de uber'), { kind: 'add', amount: 45.5, currency: 'MXN', cat: 'transport' });
  assert.equal(add('gasté 20 dólares en la cena').currency, 'USD');
  assert.equal(add('I paid 15 euros for coffee').currency, 'EUR');
  assert.equal(add('apunta un gasto de 300 en ropa').cat, 'shopping');
  assert.equal(add('gasté 80').cat, 'other');
});

test('no confunde cuentas que no son dinero', () => {
  for (const t of ['compré 2 boletos', 'gasté 2 horas en el juego', 'i bought 3 apples', 'gasté mucho en comida', 'pagué', 'sube el volumen a 50', 'pon una alarma a las 7', 'qué hora es',
    'mi cumpleaños es el 12', 'llama a mamá', 'gasté 5 minutos'])
    assert.equal(parse(t, 'MXN'), null, t);
  assert.ok(add('compré 3 boletos por 150 pesos'));
});

test('preguntar cuánto llevas', () => {
  assert.deepEqual(parse('¿cuánto llevo este mes?', 'MXN'), { kind: 'ask', period: 'month', cat: null });
  assert.deepEqual(parse('cuánto gasté hoy en comida', 'MXN'), { kind: 'ask', period: 'today', cat: 'food' });
  assert.equal(parse('mis gastos de la semana', 'MXN').period, 'week');
  assert.equal(parse('how much have I spent this week', 'USD').period, 'week');
  assert.equal(parse('quanto ho speso oggi', 'EUR').period, 'today');
  assert.equal(parse('wie viel habe ich diese Woche ausgegeben', 'EUR').period, 'week');
  assert.equal(parse('今月の出費を教えて', 'JPY').kind, 'ask');
  assert.equal(parse('cuánto me queda', 'MXN').kind, 'ask');
  assert.equal(parse('сколько я потратил', 'RUB').kind, 'ask');
});

test('límite, quitarlo, borrar el último y todo, cambiar de moneda', () => {
  assert.deepEqual(parse('pon mi límite de gastos en 3000', 'MXN'), { kind: 'limit', amount: 3000, currency: null });
  assert.equal(parse('mi presupuesto es de 5000 pesos', 'MXN').amount, 5000);
  assert.equal(parse('set my monthly budget to 2000', 'USD').amount, 2000);
  assert.equal(parse('quita mi límite de gastos', 'MXN').kind, 'nolimit');
  assert.equal(parse('borra el último gasto', 'MXN').kind, 'undo');
  assert.equal(parse('delete the last expense', 'USD').kind, 'undo');
  assert.equal(parse('borra todos mis gastos', 'MXN').kind, 'reset');
  assert.equal(parse('mi moneda es dólares', 'MXN').currency, 'USD');
  assert.equal(parse('my currency is euros', 'USD').currency, 'EUR');
});

test('el libro: sumas por periodo, categorías y otras monedas aparte', () => {
  const now = new Date(2026, 11, 16, 12).getTime(); // a Wednesday
  const day = 86400000;
  let b = emptyBook();
  b = addItem(b, { amount: 100, currency: 'MXN', cat: 'food' }, now);
  b = addItem(b, { amount: 50, currency: 'MXN', cat: 'transport' }, now - 2 * day); // Monday
  b = addItem(b, { amount: 400, currency: 'MXN', cat: 'food' }, now - 10 * day);    // this month, not this week
  b = addItem(b, { amount: 900, currency: 'MXN', cat: 'food' }, now - 30 * day);    // last month
  b = addItem(b, { amount: 12, currency: 'EUR', cat: 'fun' }, now);
  assert.equal(totals(b, 'MXN', 'today', null, now).total, 100);
  assert.equal(totals(b, 'MXN', 'week', null, now).total, 150);
  assert.equal(totals(b, 'MXN', 'month', null, now).total, 550);
  assert.equal(totals(b, 'MXN', 'month', 'food', now).total, 500);
  assert.deepEqual(totals(b, 'MXN', 'month', null, now).others, { EUR: 12 });
  assert.deepEqual(totals(b, 'MXN', 'month', null, now).byCat[0], ['food', 500]);
  assert.equal(new Date(since('week', now)).getDay(), 1);
});

test('leer un libro roto o ajeno no truena ni inventa nada', () => {
  assert.deepEqual(readBook('no es json'), emptyBook());
  assert.deepEqual(readBook({ v: 2, items: [] }), emptyBook());
  assert.equal(readBook({ v: 1, limit: -5, items: [{ a: 'x' }, { a: 1, t: 2, c: 'MXN', k: 'food' }] }).items.length, 1);
  assert.equal(readBook({ v: 1, limit: -5, items: [] }).limit, null);
});

test('aviso del límite: al llegar al 80 %, al pasarte, y sin límite no hay aviso', () => {
  const now = Date.now();
  let b = { ...emptyBook(), limit: 1000 };
  const one = { amount: 850, currency: 'MXN', cat: 'food' };
  b = addItem(b, one, now);
  assert.match(addLine('es', 'es-MX', b, 'MXN', one, 0), /85% de tu límite/);
  const two = { amount: 200, currency: 'MXN', cat: 'bills' };
  b = addItem(b, two, now);
  assert.match(addLine('es', 'es-MX', b, 'MXN', two, 850), /ya te pasaste de tu límite/);
  assert.match(askLine('es', 'es-MX', b, 'MXN', { period: 'month' }, now), /Te pasaste \$50/);
  const free = addItem(emptyBook(), one, now);
  assert.doesNotMatch(addLine('es', 'es-MX', free, 'MXN', one, 0), /límite/);
});

test('sus palabras existen en los 9 idiomas y se llenan', () => {
  const now = Date.now();
  let b = { ...emptyBook(), limit: 500 };
  const it = { amount: 450, currency: 'MXN', cat: 'food' };
  b = addItem(b, it, now);
  b = addItem(b, { amount: 20, currency: 'EUR', cat: 'fun' }, now);
  for (const l of LANGS) {
    const lines = [addLine(l, l, b, 'MXN', it, 0), askLine(l, l, b, 'MXN', { period: 'month' }, now), askLine(l, l, b, 'MXN', { period: 'month', cat: 'food' }, now), askLine(l, l, emptyBook(), 'MXN', { period: 'week' })];
    for (const line of lines) { assert.ok(line.length > 8, l); assert.doesNotMatch(line, /\{\w+\}|undefined/, `${l}: ${line}`); }
    for (const c of CATS) assert.ok(catName(l, c), `${l}.${c}`);
  }
  assert.equal(money(1200, 'MXN', 'es-MX'), '$1,200');
});

// ---- presupuestos por categoría (1.17.0): lo que se dice, el estado y los avisos
const BUD = {
  es: ['pon presupuesto de comida 3000', 'food', 3000], en: ['set a food budget of 3000', 'food', 3000], fr: ['budget nourriture 3000', 'food', 3000],
  pt: ['orçamento de comida 3000', 'food', 3000], ru: ['бюджет на еду 3000', 'food', 3000], de: ['Budget Essen 3000', 'food', 3000], it: ['budget cibo 3000', 'food', 3000],
};
for (const l of Object.keys(BUD)) {
  test(`presupuesto de comida en ${l}: «${BUD[l][0]}»`, () => {
    assert.deepEqual(parse(BUD[l][0], 'MXN'), { kind: 'budget', cat: BUD[l][1], amount: BUD[l][2] });
  });
}
test('presupuesto de transporte y de diversión, con el artículo que sea', () => {
  assert.deepEqual(parse('mi presupuesto de transporte es 800', 'MXN'), { kind: 'budget', cat: 'transport', amount: 800 });
  assert.deepEqual(parse('límite de diversión 500', 'MXN'), { kind: 'budget', cat: 'fun', amount: 500 });
  assert.equal(parse('pon mi límite en 3000', 'MXN').kind, 'limit'); // sin categoría sigue siendo el límite de siempre
});
test('quitar un presupuesto, y pedir la lista de presupuestos', () => {
  assert.deepEqual(parse('quita el presupuesto de comida', 'MXN'), { kind: 'nobudget', cat: 'food' });
  assert.deepEqual(parse('quita mi límite de gastos', 'MXN'), { kind: 'nolimit' });
  assert.deepEqual(parse('mis presupuestos', 'MXN'), { kind: 'budgets' });
  assert.deepEqual(parse('cómo voy con mis presupuestos', 'MXN'), { kind: 'budgets' });
  assert.deepEqual(parse('my budgets', 'MXN'), { kind: 'budgets' });
});
test('un libro viejo, sin presupuestos, sigue funcionando (budgets = {})', () => {
  assert.deepEqual(emptyBook().budgets, {});
  assert.deepEqual(readBook({ v: 1, currency: 'MXN', limit: 500, items: [] }).budgets, {});
  assert.deepEqual(readBook({ v: 1, items: [], budgets: { food: 300, fun: -5, other: 'x', health: 0 } }).budgets, { food: 300 });
  assert.equal(readBook('{"v":1,"items":[]}').limit, null);
});
test('el estado de cada presupuesto: 79 %, 80 %, 100 % y 101 %', () => {
  const now = Date.now();
  const at = (amount) => addItem({ ...emptyBook(), budgets: { food: 1000 } }, { amount, currency: 'MXN', cat: 'food' }, now);
  const st = (amount) => budgetState(at(amount), 'MXN', now)[0];
  assert.deepEqual(st(790), { cat: 'food', budget: 1000, used: 790, pct: 79, state: 'ok' });
  assert.equal(st(800).state, 'near');
  assert.equal(st(800).pct, 80);
  assert.equal(st(1000).state, 'near');
  assert.equal(st(1000).pct, 100);
  assert.equal(st(1010).state, 'over');
  assert.equal(st(1010).pct, 101);
  assert.deepEqual(budgetState({ ...emptyBook(), budgets: {} }, 'MXN', now), []);
});
test('la lista de presupuestos: el que más se usa primero, y los que van al límite se marcan', () => {
  const now = Date.now();
  let b = { ...emptyBook(), budgets: { food: 1000, fun: 500, shopping: 800 } };
  b = addItem(b, { amount: 950, currency: 'MXN', cat: 'food' }, now);
  b = addItem(b, { amount: 100, currency: 'MXN', cat: 'fun' }, now);
  const line = budgetLine('es', 'es-MX', b, 'MXN', now);
  assert.match(line, /^Así vas con tus presupuestos: Comida \$950 de \$1,000 \(95%\), ojo; Diversión \$100 de \$500 \(20%\); Compras \$0 de \$800 \(0%\)\.$/);
  assert.match(budgetLine('es', 'es-MX', emptyBook(), 'MXN', now), /Todavía no tienes presupuestos/);
});
test('el aviso del presupuesto: al pasar el 80 % (una vez), y al pasarse; y como mucho dos avisos', () => {
  const now = Date.now();
  let b = { ...emptyBook(), budgets: { food: 1000 } };
  const eight = { amount: 850, currency: 'MXN', cat: 'food' };
  b = addItem(b, eight, now);
  assert.match(addLine('es', 'es-MX', b, 'MXN', eight, 0), /Ojo: ya vas en el 85% de tu presupuesto de comida\./);
  const more = { amount: 200, currency: 'MXN', cat: 'food' };
  b = addItem(b, more, now);
  assert.match(addLine('es', 'es-MX', b, 'MXN', more, 850), /Ojo: ya te pasaste de tu presupuesto de comida \(\$1,000\)\./);
  const small = { amount: 5, currency: 'MXN', cat: 'food' };
  const b2 = addItem({ ...emptyBook(), budgets: { food: 1000 } }, { amount: 700, currency: 'MXN', cat: 'food' }, now);
  assert.doesNotMatch(addLine('es', 'es-MX', addItem(b2, small, now), 'MXN', small, 700), /Ojo/, 'ya estaba en el 70 %: sin aviso');
  const both = { ...emptyBook(), limit: 900, budgets: { food: 1000 } };
  const one = { amount: 850, currency: 'MXN', cat: 'food' };
  const warns = warningsFor('es', 'es-MX', addItem(both, one, now), 'MXN', one, 0);
  assert.equal(warns.length, 2);
  assert.match(warns[0], /límite/);
  assert.match(warns[1], /presupuesto de comida/);
  assert.doesNotMatch(addLine('es', 'es-MX', { ...emptyBook(), budgets: { food: 5000 } }, 'MXN', one, 0), /Ojo/);
});
test('el aviso de presupuesto solo cuenta lo de esta moneda y este mes', () => {
  const now = Date.now();
  const foreign = { amount: 900, currency: 'EUR', cat: 'food' };
  const b = addItem({ ...emptyBook(), budgets: { food: 1000 } }, foreign, now);
  assert.equal(warningsFor('es', 'es-MX', b, 'MXN', foreign, 0).length, 0);
  const lastMonth = { amount: 900, currency: 'MXN', cat: 'food', t: new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 1, 15).getTime() };
  assert.equal(warningsFor('es', 'es-MX', addItem({ ...emptyBook(), budgets: { food: 1000 } }, lastMonth, lastMonth.t), 'MXN', lastMonth, 0).length, 0);
});
test('los presupuestos y sus avisos existen en los 9 idiomas y se llenan', () => {
  const now = Date.now();
  let b = { ...emptyBook(), limit: 500, budgets: { food: 1000, fun: 200 } };
  const it = { amount: 850, currency: 'MXN', cat: 'food' };
  b = addItem(b, it, now);
  b = addItem(b, { amount: 300, currency: 'MXN', cat: 'fun' }, now);
  const es = budgetLine('es', 'es', b, 'MXN', now);
  const esEmpty = budgetLine('es', 'es', emptyBook(), 'MXN', now);
  for (const l of LANGS) {
    const lines = [budgetLine(l, l, b, 'MXN', now), budgetLine(l, l, emptyBook(), 'MXN', now), addLine(l, l, b, 'MXN', it, 0)];
    for (const line of lines) { assert.ok(line.length > 8, l); assert.doesNotMatch(line, /\{\w+\}|undefined|NaN/, `${l}: ${line}`); }
    if (l !== 'es') {
      assert.notEqual(lines[0], es, `${l}: la lista sin traducir`);
      assert.notEqual(lines[1], esEmpty, `${l}: el vacío sin traducir`);
    }
  }
  assert.ok(RECUR_MARK.test('cada mes'));
});
test('un gasto que dice «pagos fijos» sigue siendo un gasto; un pago fijo por anotar no', () => {
  assert.deepEqual(add('gasté 500 en pagos fijos'), { kind: 'add', amount: 500, currency: 'MXN', cat: 'bills' });
  assert.equal(parse('apunta un pago fijo: renta 8000 el día 1', 'MXN'), null);
  assert.equal(parse('Netflix cobra 199 cada mes', 'MXN'), null);
});
