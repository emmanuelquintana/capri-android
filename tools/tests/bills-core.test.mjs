// «Pagos fijos y presupuesto» (1.17.0): las fechas, lo que se guarda, lo que se entiende y lo que dice Capri, en los 9 idiomas
// (assets/android/bills-core.js). Lo que no es un pago fijo no debe entenderse aquí: ni gastos, ni recordatorios, ni alarmas.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKey, keyToDate, clampDay, keyAdd, nextCharge, chargesBetween, warnAt, daysUntil, normalize, loadList, newBill, upcoming, dueToLog,
  monthlyEstimate, parse, findBill, cleanName, listLine, whenLine, warnLine, leadLine, addLine, autoLine, LINES, MAX_BILLS, RECUR,
} from '../../app/src/main/assets/android/bills-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const bill = (over = {}) => normalize({ id: 'b1', name: 'Netflix', amount: 199, cur: 'MXN', cat: 'bills', rep: { k: 'month', d: 5 }, lead: 1, h: 9, auto: true, paused: false, since: at(2026, 1, 1), logged: 0, paidFor: 0, ...over });

// ---- fechas
test('la clave del día es yyyymmdd y vuelve a la fecha local', () => {
  assert.equal(dayKey(at(2026, 12, 22)), 20261222);
  assert.equal(dayKey(at(2026, 1, 3)), 20260103);
  assert.equal(keyToDate(20260228).getDate(), 28);
  assert.equal(keyToDate(20261222).getMonth(), 11);
});

test('un día que no existe en el mes se recorta al último', () => {
  assert.equal(clampDay(2026, 1, 31), 28);
  assert.equal(clampDay(2028, 1, 31), 29);
  assert.equal(clampDay(2026, 3, 31), 30);
  assert.equal(clampDay(2026, 0, 31), 31);
});

test('sumar días cruza meses y años', () => {
  assert.equal(keyAdd(20261231, 1), 20270101);
  assert.equal(keyAdd(20260301, -1), 20260228);
  assert.equal(keyAdd(20280228, 1), 20280229); // 2028 es bisiesto
});

test('el día 31 cae el último día en los meses cortos', () => {
  const r = { k: 'month', d: 31 };
  assert.equal(nextCharge(r, 20260201), 20260228);
  assert.equal(nextCharge(r, 20260228), 20260228);
  assert.equal(nextCharge(r, 20260301), 20260331);
  assert.deepEqual(chargesBetween(r, 20260101, 20260831), [20260131, 20260228, 20260331, 20260430, 20260531, 20260630, 20260731, 20260831]);
});

test('el día 30 en febrero se recorta; el día 29 de febrero solo en bisiestos', () => {
  assert.equal(nextCharge({ k: 'month', d: 30 }, 20260215), 20260228);
  assert.equal(nextCharge({ k: 'year', mo: 2, d: 29 }, 20270101), 20270228);
  assert.equal(nextCharge({ k: 'year', mo: 2, d: 29 }, 20280101), 20280229);
});

test('el cobro mensual cambia de año sin perder el día', () => {
  assert.equal(nextCharge({ k: 'month', d: 5 }, 20261222), 20270105);
  assert.equal(nextCharge({ k: 'month', d: 5 }, 20261205), 20261205);
});

test('el cobro anual: el mismo día cada año, y «3 de marzo» ya pasado va al año siguiente', () => {
  assert.equal(nextCharge({ k: 'year', mo: 3, d: 3 }, 20260304), 20270303);
  assert.equal(nextCharge({ k: 'year', mo: 3, d: 3 }, 20260301), 20260303);
});

test('el cobro semanal cae en su día (0 = domingo); 2026-12-22 es martes', () => {
  assert.equal(nextCharge({ k: 'week', dow: 2 }, 20261222), 20261222);
  assert.equal(nextCharge({ k: 'week', dow: 0 }, 20261222), 20261227);
  assert.equal(nextCharge({ k: 'week', dow: 1 }, 20261222), 20261228);
  assert.equal(chargesBetween({ k: 'week', dow: 1 }, 20260101, 20261231, 5).length, 5);
});

test('la advertencia es el día de cobro menos el aviso, a su hora (lead 0, 1, 14)', () => {
  assert.equal(warnAt(bill({ lead: 1, h: 9 }), 20261205), at(2026, 12, 4, 9));
  assert.equal(warnAt(bill({ lead: 0, h: 8 }), 20261205), at(2026, 12, 5, 8));
  assert.equal(warnAt(bill({ lead: 14, h: 9 }), 20261205), at(2026, 11, 21, 9));
  assert.equal(warnAt(bill({ lead: 1, h: 23 }), 20260301), at(2026, 2, 28, 23)); // cruza el mes
});

test('los días que faltan: 0 es hoy, 1 mañana, negativo ya pasó', () => {
  const now = at(2026, 12, 22, 15);
  assert.equal(daysUntil(20261222, now), 0);
  assert.equal(daysUntil(20261223, now), 1);
  assert.equal(daysUntil(20261225, now), 3);
  assert.equal(daysUntil(20261221, now), -1);
});

// ---- lo guardado
test('lo guardado se limpia: un pago sin nombre, moneda o repetición válida no entra', () => {
  assert.equal(normalize({ id: 'x', name: '', cur: 'MXN', rep: { k: 'month', d: 5 } }), null);
  assert.equal(normalize({ id: 'x', name: 'A', cur: 'mxn', rep: { k: 'month', d: 5 } }), null);
  assert.equal(normalize({ id: 'x', name: 'A', cur: 'MXN', rep: { k: 'month', d: 40 } }), null);
  assert.equal(normalize({ id: 'x', name: 'A', cur: 'MXN', rep: { k: 'week', dow: 7 } }), null);
  assert.equal(normalize({ id: '', name: 'A', cur: 'MXN', rep: { k: 'month', d: 5 } }), null);
  assert.equal(normalize(null), null);
});

test('lo guardado se acota: aviso 0 a 14, hora 0 a 23, monto positivo o desconocido', () => {
  const b = bill({ lead: 99, h: 25, amount: 'abc' });
  assert.equal(b.lead, 14);
  assert.equal(b.h, 23);
  assert.equal(b.amount, null);
  assert.equal(bill({ lead: -3 }).lead, 0);
  assert.equal(bill({ amount: -5 }).amount, null);
  assert.equal(bill({ amount: 12.5 }).amount, 12.5);
  assert.equal(bill({ cat: 'nada' }).cat, 'other');
  assert.equal(bill({ lead: undefined, h: undefined, auto: undefined }).lead, 1);
  assert.equal(bill({ auto: undefined }).auto, true);
});

test('la lista guardada: texto o arreglo, lo válido y no más de 60', () => {
  const good = { id: 'a1', name: 'Luz', amount: 450, cur: 'MXN', rep: { k: 'month', d: 20 } };
  assert.equal(loadList(JSON.stringify([good, { name: 'roto' }])).length, 1);
  assert.deepEqual(loadList('{'), []);
  assert.deepEqual(loadList({ no: 'es lista' }), []);
  const many = Array.from({ length: 75 }, (_, i) => ({ ...good, id: `c${i}` }));
  assert.equal(loadList(many).length, MAX_BILLS);
});

test('un pago nuevo: id propio, creado ahora, aviso de un día a las 9, se anota solo', () => {
  const now = at(2026, 12, 22, 10);
  const a = newBill({ name: 'Renta', amount: 8000, cur: 'MXN', cat: 'bills', rep: { k: 'month', d: 1 } }, now);
  const b = newBill({ name: 'Renta', amount: 8000, cur: 'MXN', cat: 'bills', rep: { k: 'month', d: 1 } }, now);
  assert.match(a.id, /^[a-z0-9]+$/);
  assert.notEqual(a.id, b.id);
  assert.equal(a.since, now);
  assert.equal(a.lead, 1);
  assert.equal(a.h, 9);
  assert.equal(a.auto, true);
  assert.equal(a.logged, 0);
  assert.equal(a.paidFor, 0);
  assert.equal(newBill({ name: '', cur: 'MXN', rep: { k: 'month', d: 1 } }, now), null);
});

// ---- lo próximo y lo que ya se anotó
test('lo próximo: sin los pausados ni los pagados a mano, ordenado por día', () => {
  const now = at(2026, 12, 22, 10);
  const bs = [
    bill({ id: 'n', name: 'Netflix', rep: { k: 'month', d: 5 } }),
    bill({ id: 'l', name: 'Luz', rep: { k: 'month', d: 24 }, paidFor: 0 }),
    bill({ id: 'p', name: 'Pausado', rep: { k: 'month', d: 23 }, paused: true }),
    bill({ id: 'g', name: 'Gym', rep: { k: 'month', d: 23 }, paidFor: 20261223 }),
  ];
  const up = upcoming(bs, now, 40);
  assert.deepEqual(up.map((x) => x.bill.id), ['l', 'n', 'g', 'l']); // the Gym charge of the 23rd was paid by hand: its next one is in January
  assert.equal(up[0].key, 20261224);
  assert.equal(up[0].left, 2);
  assert.equal(up[1].left, 14);
  assert.equal(up[2].key, 20270123);
  assert.equal(up[3].key, 20270124);
});

test('lo que venció y no se ha anotado: sin cobros viejos antes de crearlo, sin repetir, máximo tres por pago', () => {
  const now = at(2026, 4, 10, 12);
  const old = bill({ since: at(2026, 1, 1), rep: { k: 'month', d: 5 }, logged: 0 });
  const due = dueToLog([old], now);
  assert.deepEqual(due.map((x) => x.key), [20260105, 20260205, 20260305]); // el de abril sale en la siguiente vuelta
  const after = dueToLog([{ ...old, logged: 20260305 }], now);
  assert.deepEqual(after.map((x) => x.key), [20260405]);
  const created = bill({ since: at(2026, 3, 20), rep: { k: 'month', d: 5 }, logged: 0 });
  assert.deepEqual(dueToLog([created], now).map((x) => x.key), [20260405]); // marzo es anterior a crearlo: no se cobra atrás
});

test('lo que no se anota: pausado, sin monto, automático apagado, o pagado a mano', () => {
  const now = at(2026, 4, 10, 12);
  const base = { since: at(2026, 1, 1), rep: { k: 'month', d: 5 } };
  assert.deepEqual(dueToLog([bill({ ...base, paused: true })], now), []);
  assert.deepEqual(dueToLog([bill({ ...base, amount: null })], now), []);
  assert.deepEqual(dueToLog([bill({ ...base, auto: false })], now), []);
  assert.deepEqual(dueToLog([bill({ ...base, paidFor: 20260405 })], now).map((x) => x.key), [20260105, 20260205, 20260305]);
});

test('el estimado mensual: semanal × 52 ÷ 12, anual ÷ 12, otras monedas aparte y sin convertir', () => {
  const list = [
    bill({ id: '1', name: 'Netflix', amount: 199 }),
    bill({ id: '2', name: 'Gym', amount: 100, rep: { k: 'week', dow: 1 } }),
    bill({ id: '3', name: 'Seguro', amount: 1200, rep: { k: 'year', mo: 3, d: 3 } }),
    bill({ id: '4', name: 'Pausado', amount: 500, paused: true }),
    bill({ id: '5', name: 'Hosting', amount: 10, cur: 'USD' }),
    bill({ id: '6', name: 'Sin monto', amount: null }),
  ];
  const est = monthlyEstimate(list, 'MXN');
  assert.equal(est.total, Math.round((199 + (100 * 52) / 12 + 100) * 100) / 100);
  assert.deepEqual(est.others, { USD: 10 });
});

test('buscar un pago por su nombre: sin acentos, sin artículos, único; ambiguo o nada, no', () => {
  const bs = [bill({ id: 'a', name: 'Luz' }), bill({ id: 'b', name: 'Netflix' }), bill({ id: 'c', name: 'Netflix Premium' }), bill({ id: 'd', name: 'Renta casa' }), bill({ id: 'e', name: 'Renta oficina' })];
  assert.equal(findBill(bs, 'la luz').id, 'a');
  assert.equal(findBill(bs, 'NETFLIX').id, 'b');
  assert.equal(findBill(bs, 'premium').id, 'c');
  assert.equal(findBill(bs, 'renta'), null); // dos: no se sabe cuál
  assert.equal(findBill(bs, 'renta casa').id, 'd');
  assert.equal(findBill(bs, 'internet'), null);
  assert.equal(findBill(bs, ''), null);
});

// ---- lo que se entiende
const ADD = {
  es: 'Netflix cobra 199 el día 5 de cada mes', en: 'add a monthly payment Netflix 15 on the 5th', fr: 'ajoute un paiement mensuel Netflix 199 le 5',
  pt: 'a assinatura da Netflix 199 todo mês no dia 5', ru: 'подписка Netflix 199 каждый месяц 5-го числа', vi: 'Netflix 199 hằng tháng ngày 5',
  ja: 'Netflixの支払い199円 毎月5日', de: 'Netflix 199 jeden Monat am 5.', it: 'Netflix 199 ogni mese il 5',
};
for (const l of LANGS) {
  test(`«añade un pago fijo» en ${l}: nombre, monto, día y repetición`, () => {
    const p = parse(ADD[l], 'MXN');
    assert.equal(p?.kind, 'add', `${l}: ${ADD[l]}`);
    assert.match(p.name, /Netflix|Assinatura|Подписка/, l);
    assert.equal(p.amount, l === 'en' ? 15 : 199, l);
    assert.deepEqual(p.rep, { k: 'month', d: 5 }, l);
  });
}

test('el pago fijo de la luz y de la renta, con la fecha y el monto en cualquier orden', () => {
  assert.deepEqual(parse('pago de la luz 450 cada mes el 20', 'MXN'), { kind: 'add', name: 'Luz', amount: 450, currency: 'MXN', cat: 'bills', rep: { k: 'month', d: 20 } });
  assert.deepEqual(parse('apunta un pago fijo: renta 8000 el día 1', 'MXN'), { kind: 'add', name: 'Renta', amount: 8000, currency: 'MXN', cat: 'bills', rep: { k: 'month', d: 1 } });
  const seguro = parse('mi seguro de 5000 se paga cada año el 3 de marzo', 'MXN');
  assert.equal(seguro.kind, 'add');
  assert.deepEqual(seguro.rep, { k: 'year', mo: 3, d: 3 });
  assert.equal(seguro.amount, 5000);
  assert.equal(parse('pay rent 800 on the 1st every month', 'MXN').amount, 800);
});

test('sin día dicho, el cobro es el de hoy; una moneda dicha se respeta; un monto desconocido sigue siendo un pago', () => {
  const now = at(2026, 12, 22, 10);
  assert.deepEqual(parse('Spotify 129 cada mes', 'MXN', now).rep, { k: 'month', d: 22 });
  assert.deepEqual(parse('Spotify 129 cada semana', 'MXN', now).rep, { k: 'week', dow: 2 });
  assert.equal(parse('Netflix 15 dólares cada mes el 5', 'MXN').currency, 'USD');
  assert.equal(parse('Netflix cobra cada mes el 5', 'MXN').amount, null);
});

test('la repetición semanal lleva su día de la semana', () => {
  const p = parse('pago del gimnasio 300 cada semana el lunes', 'MXN', at(2026, 12, 22));
  assert.equal(p.rep.k, 'week');
  assert.equal(p.rep.dow, 1);
  assert.equal(p.cat, 'health');
});

const LIST = {
  es: 'qué pagos fijos tengo', en: 'my fixed payments', fr: 'mes paiements fixes', pt: 'quais são meus pagamentos fixos', ru: 'какие фиксированные платежи',
  vi: 'các khoản thanh toán cố định', ja: '固定支払いの一覧', de: 'meine Fixkosten', it: 'i miei pagamenti fissi',
};
for (const l of LANGS) test(`«qué pagos fijos tengo» en ${l}`, () => assert.equal(parse(LIST[l], 'MXN')?.kind, 'list', `${l}: ${LIST[l]}`));
test('«¿qué pagos fijos tengo?» y sus variantes: el alcance (semana, mes, el próximo)', () => {
  assert.deepEqual(parse('qué cobran esta semana', 'MXN'), { kind: 'list', scope: 'week' });
  assert.deepEqual(parse('qué se paga este mes', 'MXN'), { kind: 'list', scope: 'month' });
  assert.deepEqual(parse('cuál es mi próximo pago', 'MXN'), { kind: 'list', scope: 'next' });
  assert.deepEqual(parse("what's due this week", 'MXN'), { kind: 'list', scope: 'week' });
  assert.deepEqual(parse('how much do I pay a month in fixed payments', 'MXN'), { kind: 'list', scope: 'month' });
});

test('«cuándo cobran»: el nombre del pago', () => {
  assert.deepEqual(parse('cuándo cobran Netflix', 'MXN'), { kind: 'when', name: 'Netflix' });
  assert.deepEqual(parse('when is rent due', 'MXN'), { kind: 'when', name: 'Rent' });
  assert.deepEqual(parse('quand est prélevé le loyer ?', 'MXN'), { kind: 'when', name: 'Loyer' });
  assert.deepEqual(parse('quando cobram a luz', 'MXN'), { kind: 'when', name: 'Luz' });
});

test('quitar un pago: con «de mis pagos fijos» o la palabra «pago»', () => {
  assert.deepEqual(parse('quita el pago de Netflix', 'MXN'), { kind: 'remove', name: 'Netflix' });
  assert.deepEqual(parse('borra Netflix de mis pagos fijos', 'MXN'), { kind: 'remove', name: 'Netflix' });
  assert.deepEqual(parse('remove Netflix from my payments', 'MXN'), { kind: 'remove', name: 'Netflix' });
  assert.deepEqual(parse('supprime le paiement de Netflix', 'MXN'), { kind: 'remove', name: 'Netflix' });
  assert.deepEqual(parse('удали платёж Netflix', 'MXN'), { kind: 'remove', name: 'Netflix' });
  assert.deepEqual(parse('tira o pagamento da Netflix', 'MXN'), { kind: 'remove', name: 'Netflix' });
  assert.deepEqual(parse('togli il pagamento di Netflix', 'MXN'), { kind: 'remove', name: 'Netflix' });
});

test('«ya pagué la luz»: pagado (puede ser un gasto: bills.js decide)', () => {
  assert.deepEqual(parse('ya pagué la luz', 'MXN'), { kind: 'paid', name: 'Luz', maybe: true });
  assert.deepEqual(parse('pagué Netflix', 'MXN'), { kind: 'paid', name: 'Netflix', maybe: true });
  assert.deepEqual(parse('I already paid rent', 'MXN'), { kind: 'paid', name: 'Rent', maybe: true });
  assert.deepEqual(parse("j'ai déjà payé le loyer", 'MXN'), { kind: 'paid', name: 'Loyer', maybe: true });
  assert.equal(parse('ya pagué', 'MXN'), null);
});

test('«ahora cuesta»: el monto nuevo de un pago', () => {
  assert.deepEqual(parse('Netflix ahora cuesta 249', 'MXN'), { kind: 'amount', name: 'Netflix', amount: 249 });
  assert.deepEqual(parse('la renta subió a 8500', 'MXN'), { kind: 'amount', name: 'Renta', amount: 8500 });
  assert.deepEqual(parse('Netflix now costs 249', 'MXN'), { kind: 'amount', name: 'Netflix', amount: 249 });
  assert.deepEqual(parse('Netflix kostet jetzt 249', 'MXN'), { kind: 'amount', name: 'Netflix', amount: 249 });
});

test('«avísame N días antes»: el aviso, de un pago o de todos', () => {
  assert.deepEqual(parse('avísame 3 días antes de la renta', 'MXN'), { kind: 'lead', name: 'Renta', days: 3 });
  assert.deepEqual(parse('avísame 2 días antes de todos mis pagos', 'MXN'), { kind: 'lead', name: null, days: 2 });
  assert.deepEqual(parse('warn me 2 days before rent', 'MXN'), { kind: 'lead', name: 'Rent', days: 2 });
  assert.equal(parse('remind me 2 days before rent', 'MXN'), null); // «remind me» es un recordatorio
  assert.deepEqual(parse('avísame el mismo día de Netflix', 'MXN'), { kind: 'lead', name: 'Netflix', days: 0 });
});

test('«abre mis pagos fijos» abre la página, en varios idiomas', () => {
  assert.deepEqual(parse('abre mis pagos fijos', 'MXN'), { kind: 'open' });
  assert.deepEqual(parse('open my fixed payments', 'MXN'), { kind: 'open' });
  assert.deepEqual(parse('ouvre mes paiements fixes', 'MXN'), { kind: 'open' });
});

// ---- lo que no es suyo
const NOT = [
    'gasté 120 en comida', 'cuánto llevo este mes', 'recuérdame pagar el gas mañana', 'recuérdame tomar agua cada día a las 8', 'pon una alarma a las 7',
    'pagué 200 de luz', 'pagué 200 de luz el día 5', 'gasté 120 cada mes en comida', 'compré 3 boletos', 'apaga las luces', 'pon la luz al 30',
    'sube la luz al 50', 'llama a mamá', 'qué hora es', 'pon dulce soledad', 'quita el presupuesto de comida', 'cómo voy con mis presupuestos',
    'pon presupuesto de comida 3000', 'puse 50 pesos en la alcancía', 'cuéntame un chiste', 'recuérdame pagar la renta cada mes el 5',
    'pon una alarma para pagar la luz el día 5', 'despiértame el día 5 para pagar', 'avísame mañana de pagar el gas', 'llama al banco el día 5',
    'mi cumpleaños es el 12', 'pon música de Netflix cada semana', 'pon la alarma cada mes el 5', 'toca despacito', 'abre spotify',
    'qué clima hace', 'temporizador de 5 minutos', 'me siento un poco triste',
];
for (const t of NOT) test(`«${t}» no es un pago fijo`, () => assert.equal(parse(t, 'MXN'), null, t));

test('la palabra de repetición en los 9 idiomas (una sola lista, la de los gastos)', () => {
  assert.ok(RECUR.test('cada mes'));
  assert.ok(RECUR.test('monthly'));
  assert.ok(RECUR.test('chaque mois'));
  assert.ok(RECUR.test('todo mês'));
  assert.ok(RECUR.test('каждый месяц'));
  assert.ok(RECUR.test('hàng tháng'));
  assert.ok(RECUR.test('毎月'));
  assert.ok(RECUR.test('jeden Monat'));
  assert.ok(RECUR.test('ogni mese'));
  assert.ok(!RECUR.test('a month'), 'a month no es una repetición para gastos');
});

test('los nombres salen limpios: sin verbos, sin cantidades, sin artículos al inicio', () => {
  assert.equal(cleanName('cobra 199 el día 5 de'), '');
  assert.equal(cleanName('pago de la luz 450'), 'Luz');
  assert.equal(cleanName('Netflix cobra 199 de'), 'Netflix');
  assert.equal(cleanName('apunta un pago fijo: renta'), 'Renta');
  assert.equal(cleanName('x'.repeat(60)).length, 40);
});

// ---- lo que dice Capri, en los 9 idiomas
const sample = bill({ name: 'Netflix', amount: 199, rep: { k: 'month', d: 5 }, lead: 1 });
const now0 = at(2026, 12, 22, 10);
test('sus frases existen en los 9 idiomas y se llenan (sin llaves ni undefined)', () => {
  for (const l of LANGS) {
    const lines = [
      addLine(sample, l, l), autoLine(sample, l, l), whenLine(sample, now0, l, l), listLine([sample], now0, 'all', l, l, 'MXN'),
      listLine([sample], now0, 'week', l, l, 'MXN'), listLine([], now0, 'all', l, l, 'MXN'), warnLine(sample, 0, l, l), warnLine(sample, 1, l, l),
      warnLine(sample, 3, l, l), leadLine('Netflix', 0, l), leadLine(null, 3, l), leadLine('Renta', 1, l),
    ];
    for (const line of lines) {
      assert.ok(line.length > 6, l);
      assert.doesNotMatch(line, /\{\w+\}|undefined|NaN/, `${l}: ${line}`);
    }
    for (const k of ['removed', 'paid', 'amount', 'none', 'unknown', 'full', 'title']) assert.ok(LINES[l][k], `${l}.${k}`);
  }
});

test('la advertencia: hoy, mañana, en N días (y sin monto, no lo dice)', () => {
  assert.equal(warnLine(sample, 1, 'es', 'es-MX'), 'Mañana cobran Netflix: $199.');
  assert.equal(warnLine(sample, 0, 'es', 'es-MX'), 'Hoy cobran Netflix: $199.');
  assert.equal(warnLine(sample, 3, 'es', 'es-MX'), 'En 3 días cobran Netflix: $199.');
  assert.equal(warnLine(bill({ name: 'La renta', amount: null }), 0, 'es', 'es-MX'), 'Hoy cobran La renta.');
});

test('lo que dice al anotar: el nombre, el monto, la repetición y el aviso', () => {
  const line = addLine(sample, 'es', 'es-MX');
  assert.match(line, /^Anoté Netflix: \$199, cada mes el día 5\. Te aviso un día antes\.$/);
  assert.equal(autoLine(sample, 'es', 'es-MX'), 'Anoté tu pago de Netflix: $199.');
  assert.match(addLine(bill({ rep: { k: 'year', mo: 3, d: 3 }, lead: 0 }), 'en', 'en-US'), /every year, March 3\. I’ll warn you the same day\.$/);
});

test('la lista: los próximos tres con sus días y el total del mes', () => {
  const now = at(2026, 12, 22, 10);
  const bs = [
    bill({ id: '1', name: 'Netflix', amount: 199, rep: { k: 'month', d: 23 } }),
    bill({ id: '2', name: 'Luz', amount: 450, rep: { k: 'month', d: 24 } }),
    bill({ id: '3', name: 'Renta', amount: 8000, rep: { k: 'month', d: 25 } }),
    bill({ id: '4', name: 'Gym', amount: 300, rep: { k: 'month', d: 28 } }),
  ];
  const line = listLine(bs, now, 'all', 'es', 'es-MX', 'MXN');
  assert.match(line, /^Lo próximo: Netflix \$199, mañana, Luz \$450, en 2 días, Renta \$8,000, en 3 días y 5 más\./);
  assert.match(line, /Al mes son \$/);
  assert.equal(listLine(bs, now, 'next', 'es', 'es-MX', 'MXN'), 'Tu próximo cobro: Netflix $199, mañana.');
  assert.equal(listLine(bs, now, 'week', 'es', 'es-MX', 'MXN'), 'Esta semana cobran: Netflix $199, mañana, Luz $450, en 2 días, Renta $8,000, en 3 días y 1 más.');
  assert.equal(listLine([], now, 'all', 'es', 'es-MX', 'MXN'), LINES.es.none);
});

test('hay monedas que no son la tuya: se dicen aparte, sin convertir', () => {
  const now = at(2026, 12, 22, 10);
  const line = listLine([bill({ id: '1', name: 'Netflix', amount: 199 }), bill({ id: '2', name: 'Hosting', amount: 10, cur: 'USD' })], now, 'all', 'es', 'es-MX', 'MXN');
  assert.match(line, /Aparte: US\$10\.00|Aparte: \$10\.00|USD/);
});

test('cuando se pregunta por uno: su próximo cobro, y el monto si lo tiene', () => {
  const now = at(2026, 12, 22, 10);
  const b = bill({ amount: 199, rep: { k: 'month', d: 23 } });
  assert.match(whenLine(b, now, 'es', 'es-MX'), /^Netflix \$199 se cobra el 23 de diciembre, mañana\.$/);
});
