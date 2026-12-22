// «Gastos por voz»: lo que se entiende, las cuentas y lo que dice Capri (assets/android/expenses-core.js), en los 9 idiomas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, defaultCurrency, toNumber, amountIn, categoryOf, emptyBook, addItem, readBook, totals, since, addLine, askLine, money, catName, CATS } from '../../app/src/main/assets/android/expenses-core.js';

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
