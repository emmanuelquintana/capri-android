// (1.17.0, Emma: «te avisa antes de que cobren Netflix o la luz») Fixed payments and budgets: "Netflix cobra 199 cada mes el día 5"
// → she warns you a day before and notes the charge in your expense book. Pure, no window, no bridge: it runs in Node too
// (tools/tests/bills-core.test.mjs). What you say is understood HERE, with patterns, never sent to an AI; the payments stay on the
// device (bills.js keeps them in localStorage «capri.bills», which no backup or account copy includes).
// A bill: { id, name, amount (number or null), cur, cat, rep: {k:'month',d}|{k:'year',mo,d}|{k:'week',dow}, lead (days before), h (hour
// of the warning), auto (added to the book on the day), paused, since (created), logged (last charge day added, yyyymmdd), paidFor }.
import { amountIn, currencyIn, categoryOf, CATS, money, RECUR_MARK } from './expenses-core.js';

export const RECUR = RECUR_MARK; // the recurrence words, one list for both (expenses-core.js)
export const MAX_BILLS = 60;
const DAY = 86400000;

// ---- dates: a day is yyyymmdd (the local calendar); a month day past the month's end clamps to its last day
export const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export const keyToDate = (key) => new Date(Math.floor(key / 10000), (Math.floor(key / 100) % 100) - 1, key % 100);
export const clampDay = (y, m0, d) => Math.min(d, new Date(y, m0 + 1, 0).getDate());
export function keyAdd(key, n) { const d = keyToDate(key); d.setDate(d.getDate() + n); return dayKey(d.getTime()); }
const keyOf = (y, m0, d) => y * 10000 + (m0 + 1) * 100 + d;

/** The first charge day (yyyymmdd) of a repetition on or after fromKey, or null. */
export function nextCharge(rep, fromKey) {
  if (!rep) return null;
  const from = keyToDate(fromKey);
  if (rep.k === 'week') {
    const d = new Date(from);
    d.setDate(d.getDate() + ((rep.dow - d.getDay() + 7) % 7));
    return dayKey(d.getTime());
  }
  let y = from.getFullYear();
  if (rep.k === 'month') {
    let m0 = from.getMonth();
    for (let i = 0; i < 14; i++) {
      const key = keyOf(y, m0, clampDay(y, m0, rep.d));
      if (key >= fromKey) return key;
      if (++m0 > 11) { m0 = 0; y++; }
    }
    return null;
  }
  if (rep.k === 'year') {
    for (let i = 0; i < 3; i++) {
      const key = keyOf(y + i, rep.mo - 1, clampDay(y + i, rep.mo - 1, rep.d));
      if (key >= fromKey) return key;
    }
  }
  return null;
}

/** Every charge day of a repetition from fromKey to toKey (both included), at most max. */
export function chargesBetween(rep, fromKey, toKey, max = 40) {
  const out = [];
  let k = nextCharge(rep, fromKey);
  while (k && k <= toKey && out.length < max) { out.push(k); k = nextCharge(rep, keyAdd(k, 1)); }
  return out;
}

/** The moment the warning is due: local (charge day − lead days) at bill.h:00. */
export function warnAt(bill, chargeKey) {
  const d = keyToDate(keyAdd(chargeKey, -bill.lead));
  d.setHours(bill.h, 0, 0, 0);
  return d.getTime();
}

/** Whole days from today to key (0 = today, 1 = tomorrow). */
export const daysUntil = (key, nowMs) => Math.round((keyToDate(key).getTime() - keyToDate(dayKey(nowMs)).getTime()) / DAY);

// ---- the bill as stored: cleaned, never trusted
const clamp = (v, lo, hi, d) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Math.min(hi, Math.max(lo, Math.trunc(Number(v)))));
const isDay = (d) => Number.isInteger(d) && d >= 1 && d <= 31;
const isMonth = (m) => Number.isInteger(m) && m >= 1 && m <= 12;
const validKey = (v) => (Number.isInteger(v) && v >= 20000101 && v <= 99991231 ? v : 0);

function cleanRep(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.k === 'month' && isDay(r.d)) return { k: 'month', d: r.d };
  if (r.k === 'year' && isMonth(r.mo) && isDay(r.d)) return { k: 'year', mo: r.mo, d: r.d };
  if (r.k === 'week' && Number.isInteger(r.dow) && r.dow >= 0 && r.dow <= 6) return { k: 'week', dow: r.dow };
  return null;
}

/** A stored object as a bill, or null when it is not one (no name, no valid currency or repetition, no id). */
export function normalize(b) {
  if (!b || typeof b !== 'object') return null;
  const name = typeof b.name === 'string' ? b.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  const id = typeof b.id === 'string' && /^[a-z0-9]{1,24}$/i.test(b.id) ? b.id : null;
  const cur = typeof b.cur === 'string' && /^[A-Z]{3}$/.test(b.cur) ? b.cur : null;
  const rep = cleanRep(b.rep);
  if (!name || !id || !cur || !rep) return null;
  const amount = Number.isFinite(b.amount) && b.amount > 0 ? Math.round(b.amount * 100) / 100 : null;
  return {
    id, name, amount, cur,
    cat: CATS.includes(b.cat) ? b.cat : 'other',
    rep,
    lead: clamp(b.lead, 0, 14, 1),
    h: clamp(b.h, 0, 23, 9),
    auto: b.auto === undefined ? true : Boolean(b.auto),
    paused: Boolean(b.paused),
    since: Number.isFinite(b.since) && b.since > 0 ? b.since : 0,
    logged: validKey(b.logged),
    paidFor: validKey(b.paidFor),
  };
}

/** The stored list (a JSON string or an array), cleaned, at most MAX_BILLS. */
export function loadList(raw) {
  let arr = raw;
  if (typeof raw === 'string') { try { arr = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(arr)) return [];
  return arr.map(normalize).filter(Boolean).slice(0, MAX_BILLS);
}

let seq = 0;
/** A new bill from what she understood (defaults: warn a day before at 9:00, add it on the day, created now). */
export function newBill(fields, now = Date.now()) {
  seq = (seq + 1) % 1296;
  const id = now.toString(36) + seq.toString(36);
  return normalize({ lead: 1, h: 9, auto: true, paused: false, logged: 0, paidFor: 0, since: now, ...fields, id });
}

/** The charges of the next `days` days, sorted by day: [{ bill, key, left }]. Paused bills and the charges paid by hand are left out. */
export function upcoming(bills, nowMs, days = 40) {
  const today = dayKey(nowMs), to = keyAdd(today, days);
  const out = [];
  for (const bill of bills) {
    if (bill.paused) continue;
    for (const key of chargesBetween(bill.rep, today, to, 40)) {
      if (key === bill.paidFor) continue;
      out.push({ bill, key, left: daysUntil(key, nowMs) });
    }
  }
  return out.sort((a, b) => a.key - b.key || a.bill.name.localeCompare(b.bill.name));
}

/** The charges already due and not yet added to the expense book: [{ bill, key }], at most 3 per bill, oldest first. Never before the bill was created. */
export function dueToLog(bills, nowMs) {
  const today = dayKey(nowMs);
  const out = [];
  for (const bill of bills) {
    if (!bill.auto || bill.paused || !(bill.amount > 0)) continue;
    let from = dayKey(bill.since);
    if (bill.logged >= from) from = keyAdd(bill.logged, 1);
    const charges = chargesBetween(bill.rep, from, today, 4).filter((k) => k !== bill.paidFor).slice(0, 3);
    for (const key of charges) out.push({ bill, key });
  }
  return out.sort((a, b) => a.key - b.key);
}

/** What the fixed payments cost in a month: { total (your currency), others: {CUR: n} } — other currencies are never converted. Paused bills are left out. */
export function monthlyEstimate(bills, own) {
  let total = 0;
  const others = {};
  for (const b of bills) {
    if (b.paused || !(b.amount > 0)) continue;
    const perMonth = b.rep.k === 'week' ? (b.amount * 52) / 12 : b.rep.k === 'year' ? b.amount / 12 : b.amount;
    if (b.cur === own) total += perMonth;
    else others[b.cur] = (others[b.cur] || 0) + perMonth;
  }
  for (const c of Object.keys(others)) others[c] = Math.round(others[c] * 100) / 100;
  return { total: Math.round(total * 100) / 100, others };
}

// ---- the words (imitate expenses-core.js S: warm, short, her voice). Dates and names are filled in; the month and weekday names come from Intl.
export const LINES = {
  es: {
    title: '💳 Pago fijo', defaultName: 'Pago fijo', added: 'Anoté {name}{amt}, {rep}. Te aviso {lead}.', autoLine: 'Anoté tu pago de {name}{amt}.',
    repMonth: 'cada mes el día {d}', repYear: 'cada año, el {d} de {m}', repWeek: 'cada {dow}',
    lead0: 'el mismo día', lead1: 'un día antes', leadN: '{n} días antes', leadSame: 'Listo, te aviso el mismo día que cobren {name}.', leadLine: 'Listo, te aviso {lead} de {name}.', leadAll: 'todos tus pagos',
    warnToday: 'Hoy cobran {name}{amt}.', warnTomorrow: 'Mañana cobran {name}{amt}.', warnIn: 'En {n} días cobran {name}{amt}.',
    dueToday: 'hoy', dueTomorrow: 'mañana', dueIn: 'en {n} días', when: '{name} se cobra el {date}, {rel}.',
    weekHead: 'Esta semana cobran: {items}.', monthHead: 'Este mes cobran: {items}.', nextHead: 'Tu próximo cobro: {items}.', allHead: 'Lo próximo: {items}.', more: ' y {n} más',
    weekNone: 'Esta semana no te cobran nada.', monthNone: 'Este mes no te cobran nada.', upNone: 'No tienes cobros en los próximos días.',
    monthTotal: ' Al mes son {money}.', others: ' Aparte: {list}.', removed: 'Listo, quité el pago de {name}.', paid: 'Listo, anoté que ya pagaste {name}.',
    amount: 'Listo, {name} ahora cuesta {money}.', none: 'Todavía no tienes pagos fijos. Di «Netflix cobra 199 cada mes el día 5» y lo apunto.',
    unknown: 'No encuentro ese pago fijo.', full: 'Ya tienes {n} pagos fijos, que es el máximo. Quita alguno para añadir otro.',
  },
  en: {
    title: '💳 Fixed payment', defaultName: 'Fixed payment', added: 'Got it, {name}{amt}, {rep}. I’ll warn you {lead}.', autoLine: 'I noted your {name} payment{amt}.',
    repMonth: 'every month on the {d}', repYear: 'every year, {m} {d}', repWeek: 'every {dow}',
    lead0: 'the same day', lead1: 'a day before', leadN: '{n} days before', leadSame: 'Done, I’ll warn you the same day {name} is charged.', leadLine: 'Done, I’ll warn you {lead} {name}.', leadAll: 'all your payments',
    warnToday: 'Today {name} is charged{amt}.', warnTomorrow: 'Tomorrow {name} is charged{amt}.', warnIn: 'In {n} days {name} is charged{amt}.',
    dueToday: 'today', dueTomorrow: 'tomorrow', dueIn: 'in {n} days', when: '{name} is charged on {date}, {rel}.',
    weekHead: 'This week you’re charged: {items}.', monthHead: 'This month you’re charged: {items}.', nextHead: 'Your next charge: {items}.', allHead: 'Coming up: {items}.', more: ' and {n} more',
    weekNone: 'Nothing is charged to you this week.', monthNone: 'Nothing is charged to you this month.', upNone: 'Nothing is due in the next few days.',
    monthTotal: ' A month that’s {money}.', others: ' Apart from that: {list}.', removed: 'Done, I removed the {name} payment.', paid: 'Done, I noted that you already paid {name}.',
    amount: 'Done, {name} now costs {money}.', none: 'You have no fixed payments yet. Say “Netflix charges 199 every month on the 5th” and I’ll note it.',
    unknown: 'I can’t find that fixed payment.', full: 'You already have {n} fixed payments, which is the most. Remove one to add another.',
  },
  fr: {
    title: '💳 Paiement fixe', defaultName: 'Paiement fixe', added: 'Noté : {name}{amt}, {rep}. Je te préviens {lead}.', autoLine: 'J’ai noté ton paiement de {name}{amt}.',
    repMonth: 'chaque mois le {d}', repYear: 'chaque année, le {d} {m}', repWeek: 'chaque {dow}',
    lead0: 'le jour même', lead1: 'la veille', leadN: '{n} jours avant', leadSame: 'C’est noté, je te préviens le jour même où {name} est prélevé.', leadLine: 'C’est noté, je te préviens {lead} de {name}.', leadAll: 'tous tes paiements',
    warnToday: 'Aujourd’hui on prélève {name}{amt}.', warnTomorrow: 'Demain on prélève {name}{amt}.', warnIn: 'Dans {n} jours on prélève {name}{amt}.',
    dueToday: 'aujourd’hui', dueTomorrow: 'demain', dueIn: 'dans {n} jours', when: '{name} est prélevé le {date}, {rel}.',
    weekHead: 'Cette semaine on prélève : {items}.', monthHead: 'Ce mois-ci on prélève : {items}.', nextHead: 'Ton prochain prélèvement : {items}.', allHead: 'À venir : {items}.', more: ' et {n} de plus',
    weekNone: 'Cette semaine, rien ne t’est prélevé.', monthNone: 'Ce mois-ci, rien ne t’est prélevé.', upNone: 'Rien n’est prévu dans les prochains jours.',
    monthTotal: ' Par mois, ça fait {money}.', others: ' À part : {list}.', removed: 'C’est fait, j’ai retiré le paiement de {name}.', paid: 'C’est fait, j’ai noté que tu as déjà payé {name}.',
    amount: 'C’est fait, {name} coûte maintenant {money}.', none: 'Tu n’as pas encore de paiements fixes. Dis « Netflix coûte 199 chaque mois le 5 » et je le note.',
    unknown: 'Je ne trouve pas ce paiement fixe.', full: 'Tu as déjà {n} paiements fixes, c’est le maximum. Retires-en un pour en ajouter un autre.',
  },
  pt: {
    title: '💳 Pagamento fixo', defaultName: 'Pagamento fixo', added: 'Anotado: {name}{amt}, {rep}. Eu te aviso {lead}.', autoLine: 'Anotei seu pagamento de {name}{amt}.',
    repMonth: 'todo mês no dia {d}', repYear: 'todo ano, dia {d} de {m}', repWeek: 'toda {dow}',
    lead0: 'no mesmo dia', lead1: 'um dia antes', leadN: '{n} dias antes', leadSame: 'Pronto, eu aviso no mesmo dia em que cobram {name}.', leadLine: 'Pronto, eu aviso {lead} de {name}.', leadAll: 'todos os seus pagamentos',
    warnToday: 'Hoje cobram {name}{amt}.', warnTomorrow: 'Amanhã cobram {name}{amt}.', warnIn: 'Em {n} dias cobram {name}{amt}.',
    dueToday: 'hoje', dueTomorrow: 'amanhã', dueIn: 'em {n} dias', when: '{name} é cobrado no dia {date}, {rel}.',
    weekHead: 'Esta semana cobram: {items}.', monthHead: 'Este mês cobram: {items}.', nextHead: 'Sua próxima cobrança: {items}.', allHead: 'Próximos: {items}.', more: ' e mais {n}',
    weekNone: 'Esta semana não cobram nada de você.', monthNone: 'Este mês não cobram nada de você.', upNone: 'Não há cobranças nos próximos dias.',
    monthTotal: ' Por mês dá {money}.', others: ' À parte: {list}.', removed: 'Pronto, tirei o pagamento de {name}.', paid: 'Pronto, anotei que você já pagou {name}.',
    amount: 'Pronto, {name} agora custa {money}.', none: 'Você ainda não tem pagamentos fixos. Diga «Netflix cobra 199 todo mês no dia 5» e eu anoto.',
    unknown: 'Não encontro esse pagamento fixo.', full: 'Você já tem {n} pagamentos fixos, que é o máximo. Tire um para adicionar outro.',
  },
  ru: {
    title: '💳 Фиксированный платёж', defaultName: 'Фиксированный платёж', added: 'Записала: {name}{amt}, {rep}. Предупрежу {lead}.', autoLine: 'Записала твой платёж: {name}{amt}.',
    repMonth: 'каждый месяц, {d}-го числа', repYear: 'каждый год, {d}-го, {m}', repWeek: 'каждый {dow}',
    lead0: 'в тот же день', lead1: 'за день', leadN: 'за {n} дн.', leadSame: 'Готово, предупрежу в тот же день, когда спишут {name}.', leadLine: 'Готово, предупрежу {lead}: {name}.', leadAll: 'все твои платежи',
    warnToday: 'Сегодня списывают {name}{amt}.', warnTomorrow: 'Завтра списывают {name}{amt}.', warnIn: 'Через {n} дн. списывают {name}{amt}.',
    dueToday: 'сегодня', dueTomorrow: 'завтра', dueIn: 'через {n} дн.', when: '{name} спишут {date}, {rel}.',
    weekHead: 'На этой неделе списания: {items}.', monthHead: 'В этом месяце списания: {items}.', nextHead: 'Следующее списание: {items}.', allHead: 'Ближайшее: {items}.', more: ' и ещё {n}',
    weekNone: 'На этой неделе списаний нет.', monthNone: 'В этом месяце списаний нет.', upNone: 'В ближайшие дни ничего не спишут.',
    monthTotal: ' В месяц выходит {money}.', others: ' Отдельно: {list}.', removed: 'Готово, убрала платёж: {name}.', paid: 'Готово, записала, что ты уже заплатил(а): {name}.',
    amount: 'Готово, {name} теперь стоит {money}.', none: 'Фиксированных платежей пока нет. Скажи «Netflix списывает 199 каждый месяц, 5-го», и я запишу.',
    unknown: 'Не нахожу такой платёж.', full: 'Уже есть {n} платежей, это максимум. Убери один, чтобы добавить другой.',
  },
  vi: {
    title: '💳 Khoản thanh toán cố định', defaultName: 'Khoản cố định', added: 'Mình ghi rồi: {name}{amt}, {rep}. Mình sẽ báo {lead}.', autoLine: 'Mình đã ghi khoản thanh toán {name}{amt}.',
    repMonth: 'hằng tháng, ngày {d}', repYear: 'hằng năm, ngày {d} tháng {mn}', repWeek: 'hằng tuần, {dow}',
    lead0: 'đúng ngày', lead1: 'trước một ngày', leadN: 'trước {n} ngày', leadSame: 'Xong, mình sẽ báo đúng ngày trừ tiền {name}.', leadLine: 'Xong, mình sẽ báo {lead} khi có {name}.', leadAll: 'mọi khoản thanh toán',
    warnToday: 'Hôm nay trừ tiền {name}{amt}.', warnTomorrow: 'Ngày mai trừ tiền {name}{amt}.', warnIn: '{n} ngày nữa trừ tiền {name}{amt}.',
    dueToday: 'hôm nay', dueTomorrow: 'ngày mai', dueIn: '{n} ngày nữa', when: '{name} trừ vào ngày {date}, {rel}.',
    weekHead: 'Tuần này sẽ trừ: {items}.', monthHead: 'Tháng này sẽ trừ: {items}.', nextHead: 'Lần trừ tiếp theo: {items}.', allHead: 'Sắp tới: {items}.', more: ' và {n} khoản nữa',
    weekNone: 'Tuần này không có khoản nào bị trừ.', monthNone: 'Tháng này không có khoản nào bị trừ.', upNone: 'Vài ngày tới không có khoản nào.',
    monthTotal: ' Một tháng là {money}.', others: ' Ngoài ra: {list}.', removed: 'Xong, mình đã bỏ khoản {name}.', paid: 'Xong, mình ghi là bạn đã trả {name} rồi.',
    amount: 'Xong, {name} giờ là {money}.', none: 'Bạn chưa có khoản cố định nào. Hãy nói «Netflix 199 hằng tháng ngày 5» là mình ghi.',
    unknown: 'Mình không tìm thấy khoản cố định đó.', full: 'Bạn đã có {n} khoản cố định, đó là tối đa. Bỏ bớt một khoản để thêm khoản khác nhé.',
  },
  ja: {
    title: '💳 固定の支払い', defaultName: '固定の支払い', added: '記録したよ：{name}{amt}、{rep}。{lead}お知らせするね。', autoLine: '{name}の支払いを記録したよ{amt}。',
    repMonth: '毎月{d}日', repYear: '毎年{mn}月{d}日', repWeek: '毎週{dow}',
    lead0: '当日に', lead1: '1日前に', leadN: '{n}日前に', leadSame: 'わかった、{name}の引き落とし当日にお知らせするね。', leadLine: 'わかった、{name}は{lead}お知らせするね。', leadAll: 'すべての支払い',
    warnToday: '今日{name}が引き落とされるよ{amt}。', warnTomorrow: '明日{name}が引き落とされるよ{amt}。', warnIn: '{n}日後に{name}が引き落とされるよ{amt}。',
    dueToday: '今日', dueTomorrow: '明日', dueIn: '{n}日後', when: '{name}は{date}に引き落とし（{rel}）。',
    weekHead: '今週の引き落とし：{items}。', monthHead: '今月の引き落とし：{items}。', nextHead: '次の引き落とし：{items}。', allHead: '直近の予定：{items}。', more: '、ほか{n}件',
    weekNone: '今週は引き落としはないよ。', monthNone: '今月は引き落としはないよ。', upNone: 'これから数日は予定がないよ。',
    monthTotal: '月あたり{money}だよ。', others: '別に：{list}。', removed: '{name}の支払いを外したよ。', paid: '{name}はもう払ったって記録したよ。',
    amount: '了解、{name}は今{money}だよ。', none: 'まだ固定の支払いはないよ。「Netflixは毎月5日に199円」って言ってくれたら記録するね。',
    unknown: 'その支払いは見つからないよ。', full: '固定の支払いはもう{n}件で上限だよ。ひとつ消すと追加できるよ。',
  },
  de: {
    title: '💳 Feste Zahlung', defaultName: 'Feste Zahlung', added: 'Notiert: {name}{amt}, {rep}. Ich warne dich {lead}.', autoLine: 'Ich habe deine Zahlung für {name}{amt} notiert.',
    repMonth: 'jeden Monat am {d}.', repYear: 'jedes Jahr am {d}. {m}', repWeek: 'jede Woche am {dow}',
    lead0: 'am selben Tag', lead1: 'einen Tag vorher', leadN: '{n} Tage vorher', leadSame: 'Erledigt, ich warne dich am selben Tag, an dem {name} abgebucht wird.', leadLine: 'Erledigt, ich warne dich {lead} bei {name}.', leadAll: 'alle deine Zahlungen',
    warnToday: 'Heute wird {name}{amt} abgebucht.', warnTomorrow: 'Morgen wird {name}{amt} abgebucht.', warnIn: 'In {n} Tagen wird {name}{amt} abgebucht.',
    dueToday: 'heute', dueTomorrow: 'morgen', dueIn: 'in {n} Tagen', when: '{name} wird am {date} abgebucht, {rel}.',
    weekHead: 'Diese Woche werden abgebucht: {items}.', monthHead: 'Diesen Monat werden abgebucht: {items}.', nextHead: 'Dein nächster Termin: {items}.', allHead: 'Als Nächstes: {items}.', more: ' und {n} weitere',
    weekNone: 'Diese Woche wird nichts abgebucht.', monthNone: 'Diesen Monat wird nichts abgebucht.', upNone: 'In den nächsten Tagen ist nichts fällig.',
    monthTotal: ' Im Monat sind das {money}.', others: ' Außerdem: {list}.', removed: 'Erledigt, ich habe die Zahlung für {name} entfernt.', paid: 'Erledigt, ich habe notiert, dass du {name} schon bezahlt hast.',
    amount: 'Erledigt, {name} kostet jetzt {money}.', none: 'Du hast noch keine festen Zahlungen. Sag „Netflix kostet 199 jeden Monat am 5.“ und ich notiere es.',
    unknown: 'Diese feste Zahlung finde ich nicht.', full: 'Du hast schon {n} feste Zahlungen, das ist das Maximum. Entferne eine, um eine neue hinzuzufügen.',
  },
  it: {
    title: '💳 Pagamento fisso', defaultName: 'Pagamento fisso', added: 'Segnato: {name}{amt}, {rep}. Ti avviso {lead}.', autoLine: 'Ho segnato il tuo pagamento di {name}{amt}.',
    repMonth: 'ogni mese il {d}', repYear: 'ogni anno, il {d} {m}', repWeek: 'ogni {dow}',
    lead0: 'il giorno stesso', lead1: 'un giorno prima', leadN: '{n} giorni prima', leadSame: 'Fatto, ti avviso il giorno stesso in cui addebitano {name}.', leadLine: 'Fatto, ti avviso {lead} di {name}.', leadAll: 'tutti i tuoi pagamenti',
    warnToday: 'Oggi addebitano {name}{amt}.', warnTomorrow: 'Domani addebitano {name}{amt}.', warnIn: 'Tra {n} giorni addebitano {name}{amt}.',
    dueToday: 'oggi', dueTomorrow: 'domani', dueIn: 'tra {n} giorni', when: '{name} viene addebitato il {date}, {rel}.',
    weekHead: 'Questa settimana addebitano: {items}.', monthHead: 'Questo mese addebitano: {items}.', nextHead: 'Il tuo prossimo addebito: {items}.', allHead: 'In arrivo: {items}.', more: ' e altri {n}',
    weekNone: 'Questa settimana non ti addebitano niente.', monthNone: 'Questo mese non ti addebitano niente.', upNone: 'Nei prossimi giorni non c’è niente in scadenza.',
    monthTotal: ' Al mese fa {money}.', others: ' A parte: {list}.', removed: 'Fatto, ho tolto il pagamento di {name}.', paid: 'Fatto, ho segnato che hai già pagato {name}.',
    amount: 'Fatto, {name} ora costa {money}.', none: 'Non hai ancora pagamenti fissi. Dimmi «Netflix costa 199 ogni mese il 5» e lo segno.',
    unknown: 'Non trovo quel pagamento fisso.', full: 'Hai già {n} pagamenti fissi, che è il massimo. Toglilo per aggiungerne un altro.',
  },
};
const L = (lang) => LINES[lang] || LINES.en;
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

// the day, the month and the weekday names in the user's language (Intl, so no word list to keep)
const fmtDate = (key, locale) => keyToDate(key).toLocaleDateString(locale || 'es', { day: 'numeric', month: 'long' });
const monthName = (m, locale) => new Date(2026, m - 1, 1).toLocaleDateString(locale || 'es', { month: 'long' });
const dowName = (dow, locale) => new Date(2026, 0, 4 + dow).toLocaleDateString(locale || 'es', { weekday: 'long' }); // 2026-01-04 is a Sunday

/** "cada mes el día 5", "every month on the 5th"… in her words. */
function repText(rep, lang, locale) {
  const s = L(lang);
  if (rep.k === 'week') return fill(s.repWeek, { dow: dowName(rep.dow, locale) });
  if (rep.k === 'year') return fill(s.repYear, { d: rep.d, m: monthName(rep.mo, locale), mn: rep.mo });
  return fill(s.repMonth, { d: rep.d });
}
/** "un día antes", "3 días antes", "el mismo día". */
function leadText(n, lang) {
  const s = L(lang);
  return n === 0 ? s.lead0 : n === 1 ? s.lead1 : fill(s.leadN, { n });
}
const amtOf = (bill, locale) => (bill.amount > 0 ? `: ${money(bill.amount, bill.cur, locale)}` : '');
/** "en 3 días", "hoy", "mañana" for a charge `left` days away. */
function relText(left, lang) {
  const s = L(lang);
  return left === 0 ? s.dueToday : left === 1 ? s.dueTomorrow : fill(s.dueIn, { n: left });
}

/** Her answer to a new fixed payment ("Anoté Netflix: $199, cada mes el día 5. Te aviso un día antes."). */
export function addLine(bill, lang, locale) {
  return fill(L(lang).added, { name: bill.name, amt: amtOf(bill, locale), rep: repText(bill.rep, lang, locale), lead: leadText(bill.lead, lang) });
}
/** Her words when the bill is added to the book on its day, or when you say you paid it. */
export const autoLine = (bill, lang, locale) => fill(L(lang).autoLine, { name: bill.name, amt: amtOf(bill, locale) });

/** The next charges, as she says them: this week, this month, the next one, or the next three (and how many more) plus the month's total. */
export function listLine(bills, nowMs, scope, lang, locale, own) {
  const s = L(lang);
  if (!bills.length) return s.none;
  const days = scope === 'week' ? 6 : scope === 'month' ? 31 : 40;
  let items = upcoming(bills, nowMs, days);
  const today = dayKey(nowMs);
  if (scope === 'month') items = items.filter((x) => Math.floor(x.key / 100) === Math.floor(today / 100));
  const head = scope === 'week' ? s.weekHead : scope === 'month' ? s.monthHead : scope === 'next' ? s.nextHead : s.allHead;
  if (!items.length) return scope === 'week' ? s.weekNone : scope === 'month' ? s.monthNone : s.upNone;
  const shown = scope === 'next' ? items.slice(0, 1) : items.slice(0, 3);
  const text = shown.map((x) => `${x.bill.name} ${money(x.bill.amount ?? 0, x.bill.cur, locale)}`.replace(/ 0$/, '') + `, ${relText(x.left, lang)}`).join(', ');
  const more = scope !== 'next' && items.length > shown.length ? fill(s.more, { n: items.length - shown.length }) : '';
  let out = fill(head, { items: text + more });
  if (scope === 'all' || scope === 'month') {
    const est = monthlyEstimate(bills, own);
    out += fill(s.monthTotal, { money: money(est.total, own, locale) });
    const others = Object.entries(est.others);
    if (others.length) out += fill(s.others, { list: others.map(([c, n]) => money(n, c, locale)).join(', ') });
  }
  return out;
}

/** «Netflix cobra el 5 de marzo, en 3 días»: when one bill is charged next. */
export function whenLine(bill, nowMs, lang, locale) {
  const next = upcoming([bill], nowMs, 400)[0];
  if (!next) return fill(L(lang).upNone, {});
  const name = `${bill.name}${bill.amount > 0 ? ' ' + money(bill.amount, bill.cur, locale) : ''}`;
  return fill(L(lang).when, { name, date: fmtDate(next.key, locale), rel: relText(next.left, lang) });
}

export const removeLine = (bill, lang) => fill(L(lang).removed, { name: bill.name });
export const amountLine = (bill, lang, locale) => fill(L(lang).amount, { name: bill.name, money: money(bill.amount, bill.cur, locale) });
export const noneLine = (lang) => L(lang).none;
export const unknownLine = (lang) => L(lang).unknown;
export const fullLine = (lang, n) => fill(L(lang).full, { n });

/** Her answer when you say you paid it: «Listo, anoté que ya pagaste Netflix.» */
export const paidLine = (bill, lang) => fill(L(lang).paid, { name: bill.name });

/** The warning for a charge `left` days away: «Mañana cobran Netflix: $199.», «Hoy cobran la renta». */
export function warnLine(bill, left, lang, locale) {
  const s = L(lang);
  const a = { name: bill.name, amt: amtOf(bill, locale), n: left };
  return fill(left === 0 ? s.warnToday : left === 1 ? s.warnTomorrow : s.warnIn, a);
}

/** The reminder for a lead: lead days before one bill (name) or all (null). */
export function leadLine(name, days, lang) {
  const s = L(lang);
  const who = name || s.leadAll;
  return days === 0 ? fill(s.leadSame, { name: who }) : fill(s.leadLine, { lead: leadText(days, lang), name: who });
}

// ---- names: fold the accents and the articles, match one bill
const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/^(?:el|la|los|las|the|le|les|o|os|as|il|lo|gli|der|die|das|un|una|ein|eine|de|del|di|von)\s+/, '').replace(/\s+/g, ' ').trim();

/** The bill a name means ("la luz" = "Luz"): the only one whose name is that, or the only one it is part of; ambiguous or none → null. */
export function findBill(bills, name) {
  const q = fold(name);
  if (!q) return null;
  const all = bills.map((b) => ({ b, f: fold(b.name) }));
  const exact = all.filter((x) => x.f === q);
  if (exact.length) return exact.length === 1 ? exact[0].b : null;
  const near = all.filter((x) => x.f.length >= 3 && (x.f.includes(q) || (q.length >= 3 && q.includes(x.f))));
  return near.length === 1 ? near[0].b : null;
}

// ---- what you say
const NUMW = { un: 1, una: 1, one: 1, ein: 1, eins: 1, um: 1, uno: 1, dos: 2, two: 2, zwei: 2, dois: 2, due: 2, два: 2, tres: 3, three: 3, drei: 3, trois: 3, tre: 3, три: 3,
  cuatro: 4, four: 4, vier: 4, quatro: 4, quatre: 4, cinco: 5, five: 5, cinq: 5, fünf: 5, seis: 6, six: 6, sept: 7, siete: 7, seven: 7, sete: 7, sieben: 7,
  ocho: 8, eight: 8, nueve: 9, nine: 9, diez: 10, ten: 10, dez: 10, zehn: 10, dix: 10, quince: 15, fifteen: 15, catorce: 14, fourteen: 14, quatorze: 14 };
const WORD = '(?<![\\p{L}])';
const END = '(?![\\p{L}])';
const rx = (src, flags = 'iu') => new RegExp(src, flags);

const REMINDER_START = rx(`^\\s*(?:capri[,\\s]+)?(?:recu[eé]rdame|recuerda|remind me|rappelle[- ]moi|lembra(?:-me)?|erinnere mich|erinner mich|ricordami|напомни|nhắc (?:tôi|mình)|リマインド)`);
const ALARM = rx(`${WORD}(?:alarma|alarm|temporizador|timer|cron[oó]metro|despi[eé]rtame|despierta|r[eé]veil\\p{L}*|wecker|weck\\p{L}*|sveglia|svegliami|будильник|разбуди\\p{L}*|таймер|báo thức|hẹn giờ|アラーム|タイマー|起こして|me acorda|wake me)`);
const PAY = rx(`${WORD}(?:pagos?|pagar|pagan|paga|pagas|pagamos|pagamento\\p{L}*|pagamentos?|cobr\\p{L}*|cobra|cobro|suscripci\\p{L}*|renta|rentas|alquiler|recibo|factura|bills?|rent|subscriptions?|charges?|charged|payments?|pays?|paid|abonnement|loyer|paiements?|payer|pr[eé]l[eè]v\\p{L}*|assinatura|aluguel|mensalidade|оплат\\p{L}*|подписк\\p{L}*|аренд\\p{L}*|плат[ёе]ж\\p{L}*|списыва\\p{L}*|спиш\\p{L}*|hóa đơn|tiền nhà|thanh toán|Abos?|Miete\\p{L}*|zahl\\p{L}*|bezahl\\p{L}*|Abbuchung\\p{L}*|abgebucht|Rechnung|bollett[ae]|affitto|abbonamento|addebit\\p{L}*|pagamenti?|paghi)${END}|支払い|払い|引き落とし|家賃|サブスク`);
// a service people pay for: it counts as a payment word when a number comes with it ("Spotify 129 cada mes")
const SERVICE = rx(`${WORD}(?:netflix|spotify|youtube|disney|hbo|prime video|amazon prime|icloud|apple music|apple tv|chatgpt|gimnasio|gym|luz|electricidad|electric|agua|water|gas|internet|wifi|celular|tel[eé]fono|telmex|izzi|totalplay|megacable|seguro|insurance|colegio|escuela|school|hipoteca|mortgage|tarjeta|hosting|dominio|xbox|playstation|psn|steam|patreon|renta|alquiler|rent|estacionamiento|parking|mensualidad|predial)${END}`);
const PAST = rx(`(?:pagu[eé]|gast[eé]|payé|paguei|gastei|paid|spent|заплатил|đã trả|払った|bezahlt|pagato|speso)`);
const RECUR_ALL = new RegExp(RECUR_MARK.source, 'giu');
const WEEK_MARK = rx(`${WORD}(?:cada semana|semanal\\p{L}*|every week|weekly|each week|chaque semaine|hebdomadaire|toda semana|settimanal\\p{L}*|ogni settimana|wöchentlich|jede Woche|каждую неделю|еженедельно|hàng tuần|mỗi tuần|毎週|semanalmente)`);
const YEAR_MARK = rx(`${WORD}(?:cada a[ñn]o|anual\\p{L}*|every year|yearly|annual\\p{L}*|each year|chaque ann[ée]e|annuel\\p{L}*|jedes Jahr|j[äa]hrlich|todo ano|cada ano|ogni anno|annuale|ежегодно|каждый год|hằng năm|mỗi năm|hàng năm|毎年)`);
const WEEKDAYS = [
  [0, 'domingo|sunday|dimanche|domenica|sonntag|воскресень\\p{L}*|chủ nhật|日曜'],
  [1, 'lunes|monday|lundi|lunedì|lunedi|montag|понедельник\\p{L}*|thứ hai|月曜|segunda(?:-feira)?'],
  [2, 'martes|tuesday|mardi|martedì|martedi|dienstag|вторник\\p{L}*|thứ ba|火曜|terça(?:-feira)?'],
  [3, 'mi[eé]rcoles|wednesday|mercredi|mercoledì|mercoledi|mittwoch|сред\\p{L}*|thứ tư|水曜|quarta(?:-feira)?'],
  [4, 'jueves|thursday|jeudi|giovedì|giovedi|donnerstag|четверг\\p{L}*|thứ năm|木曜|quinta(?:-feira)?'],
  [5, 'viernes|friday|vendredi|venerdì|venerdi|freitag|пятниц\\p{L}*|thứ sáu|金曜|sexta(?:-feira)?'],
  [6, 's[aá]bados?|saturday|samedi|sabato|samstag|суббот\\p{L}*|thứ bảy|土曜|sábado'],
];
const MONTHS = [
  'enero|january|janvier|januar|gennaio|janeiro|янв\\p{L}*', 'febrero|february|f[ée]vrier|februar|febbraio|fevereiro|фев\\p{L}*',
  'marzo|march|mars|märz|março|март\\p{L}*', 'abril|april|avril|aprile|abril|апр\\p{L}*',
  'mayo|may|mai|maggio|maio|ма[йя]\\p{L}*', 'junio|june|juin|juni|giugno|junho|июн\\p{L}*', 'julio|july|juillet|juli|luglio|julho|июл\\p{L}*',
  'agosto|august|ao[uû]t|agosto|август\\p{L}*', 'septiembre|setiembre|september|septembre|settembre|setembro|сентябр\\p{L}*',
  'octubre|october|octobre|oktober|ottobre|outubro|октябр\\p{L}*', 'noviembre|november|novembre|novembro|ноябр\\p{L}*', 'diciembre|december|d[ée]cembre|dezembro|dezember|dicembre|декабр\\p{L}*',
];
// "el 3 de marzo", "March 3", "3. März", "5 марта": the day and the month together
const monthDate = (m) => rx(`(\\d{1,2})\\.?\\s*(?:de\\s+)?(?:${MONTHS[m - 1]})${END}|${WORD}(?:${MONTHS[m - 1]})\\s+(\\d{1,2})(?!\\d)`, 'giu');
// "el día 5", "el 5", "le 5", "on the 5th", "dia 5", "am 5.", "il 5", "5日", "5-го числа"
const DAY_RX = [
  rx(`${WORD}el d[ií]a (\\d{1,2})(?!\\d)`, 'giu'), rx(`${WORD}el (\\d{1,2})(?![\\d.,]\\d)${END}`, 'giu'), rx(`${WORD}le (\\d{1,2})(?:er)?(?!\\d)`, 'giu'),
  rx(`${WORD}on (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)`, 'giu'), rx(`${WORD}the (\\d{1,2})(?:st|nd|rd|th)(?!\\d)`, 'giu'), rx(`${WORD}every (\\d{1,2})(?:st|nd|rd|th)?(?!\\d)`, 'giu'),
  rx(`${WORD}dia (\\d{1,2})(?!\\d)`, 'giu'), rx(`${WORD}am (\\d{1,2})\\.(?!\\d)`, 'giu'), rx(`${WORD}(?:il|del) (\\d{1,2})(?!\\d)`, 'giu'),
  rx(`ngày (\\d{1,2})(?!\\d)`, 'giu'), rx(`(\\d{1,2})日`, 'giu'), rx(`${WORD}(\\d{1,2})(?:-го)? числа`, 'giu'), rx(`каждого (\\d{1,2})(?!\\d)`, 'giu'),
];
const SAME_DAY = rx(`el mismo d[ií]a|same day|le jour même|am selben tag|lo stesso giorno|в тот же день|cùng ngày|当日`);
const LEAD_ASK = rx(`av[ií]s\\p{L}*|avis\\p{L}*|warn me|let me know|pr[ée]vien\\p{L}*|pr[ée]venez|avertis|avvis\\p{L}*|avise|предупреди\\p{L}*|напомни\\p{L}*|báo trước|nhắc|知らせ\\p{L}*|教えて|erinnere|sag mir|warne?`);
const LEAD_BEFORE = '(?:antes|before|avant|vor|prima|раньше|trước|前|d\'avance)';
const LEAD_DAYS = rx(`(\\d{1,2}|${Object.keys(NUMW).join('|')})\\s*(?:d[ií]as?|days?|jours?|dias?|tage?n?|giorni?|giorno|дн\\p{L}*|ngày)\\s*${LEAD_BEFORE}`);
const LIST_TERM = rx(`pagos fijos|fixed payments|fixed bills|paiements fixes|pagamentos fixos|pagamenti fissi|Fixkosten|Daueraufträge|фиксированные платежи|khoản thanh toán cố định|thanh toán cố định|固定支払い|定期支払い|定期的な支払い|cobros fijos|pagos recurrentes|suscripciones|pagos y presupuesto`);
const LIST_ASK = rx(`${LIST_TERM.source}|qu[ée] pagos? (?:tengo|hay|vienen|me tocan)|qu[ée] pago(?= (?:este|esta|en|el|la) )|(?:cu[aá]les|que) son mis pagos|what bills (?:do i (?:have|owe)|are due|are coming)|qu[ée] (?:cobran|se paga|vence|toca pagar|debo pagar|tengo que pagar)|cu[aá]l es mi (?:pr[oó]ximo|siguiente) (?:pago|cobro)|pr[oó]ximo (?:pago|cobro)|cu[aá]nto (?:pago|me cobran|se paga)|what'?s due|what do i (?:pay|owe)|how much do i pay|next (?:payment|charge|bill)|what'?s (?:next|coming)|quels? (?:paiements|pr[eé]l[eè]vements)|qu'est-ce qui (?:est d[uû]|se pr[eé]l[eè]ve)|o que (?:vence|cobra)|quanto pago|quais (?:pagamentos|cobran[cç]as)|welche (?:Zahlungen|Abbuchungen)|was (?:ist|wird) (?:f[äa]llig|abgebucht)|quali (?:pagamenti|addebiti)|(?:что|какие) (?:платежи|списани\\p{L}*)|(?:各|次の|今月の|今週の)?(?:支払い|引き落とし)(?:の一覧|は何|一覧|予定)?`);
const LIST_ADD = rx(`${WORD}(?:apunta|anota|añade|agrega|registra|crea|apúntame|anótame|add|note|enregistre|ajoute|inscris|adicione|registre|aggiungi|segna|annota|trag|notier|hinzufüge|добавь|запиши|thêm|ghi|追加|登録|記録)${END}`);
const OPEN_VERB = rx(`${WORD}(?:abre|abrir|ábreme|abreme|muéstrame|enséñame|open|show|ouvre|ouvrir|affiche|montre|abra|mostra|mostrar|apri|открой|открыть|покажи|mở|hiện|開いて|開く|見せて|öffne|zeig)${END}`);
const REMOVE_RX = rx(`^(?:capri[,\\s]+)?(?:quita|quitar|qu[ií]tame|borra|borrar|b[oó]rrame|elimina|eliminar|saca|s[aá]came|cancela|cancelar|c[aá]ncela|remove|delete|cancel|supprime|supprimer|retire|enl[eè]ve|annule|remova|tira|удали|убери|отмени|xóa|bỏ|hủy|削除|消して|解約|entferne|lösche|kündige|rimuovi|elimina|togli|cancella|annulla)${END}`);
const REMOVE_TAIL = rx(`\\s+(?:de|from|von|di|do)\\s+(?:mis|my|meus|mes|meine|i miei|moi|tus|your)\\s+(?:pagos fijos|pagos|payments|fixed payments|bills|paiements|pagamentos|zahlungen|pagamenti)|\\s+(?:de mis|from my)\\s+(?:cobros|bills)`);
const WHEN_RX = rx(`cu[aá]ndo (?:cobran|cobra|se paga|se cobra|vence|toca pagar|me cobran|pago)|when (?:is|are|does|do|will)\\b|when'?s\\b|quand (?:est|sont|se pr[eé]l[eè]v\\p{L}*|dois-je payer|payer)|quando (?:cobram|cobra|vence|pago|paga|pagare|addebitano|scade|[eè])|wann (?:wird|werden|ist|zahle|bezahle|kommt)|когда (?:списыва\\p{L}*|спишут|платить|оплата|снимут)|khi nào (?:trừ|thanh toán|đến hạn)|いつ(?:引き落とし|支払い|払い|になる|ですか)`);
const PAID_RX = rx(`(?:^|\\s)(?:j[aá] paguei|j['’ ]?ai (?:d[ée]j[àa] )?pay[ée]|bezahlt|đã (?:trả|thanh toán)(?: tiền)?|払いました|支払いました|ya (?:lo |la |le )?pagu[eé]|ya pag[oó]|ya pagamos|ya paguei|pagu[eé]|pagamos|paguei|i (?:already )?paid|already paid|j'ai (?:d[ée]j[àa] )?pay[ée]|ich habe (?:schon )?bezahlt|ho gi[àa] pagato|ho pagato|я (?:уже )?(?:заплатил|оплатил)|đã (?:trả|thanh toán) (?:rồi|xong)|trả rồi|もう払った|払った|支払い済み)`);
const CHANGE_RX = rx(`(?:ahora|now|ya)\\s+(?:cuesta|vale|son|sale|costar[aá]|costs?|is|are)|(?:cuesta|vale|sale|costs?) (?:ahora|now)|subi[oó] (?:a|hasta)|sube (?:a|hasta)|cambi[oó] a|now (?:costs?|is|are)|went up to|changed to|goes up to|rose to|increased to|augment[ée] à|passe à|coûte maintenant|maintenant coûte|ist jetzt|kostet jetzt|erhöht auf|agora custa|subiu para|sobe para|ora costa|è salito a|adesso costa|теперь стоит|стоит теперь|подорожал\\p{L}* до|подняла? до|bây giờ (?:là|giá)|tăng lên|今は|値上がりして|になった|に上がった|に変わった`);
const NOISE = rx(`${WORD}(?:costa|cuesta|co[uû]te|kostet|berёt|берёт|берет|стоит|t[íi]nh|ich habe|habe|bezahlt|ogni mese|chaque mois|jeden monat|каждый месяц|mỗi tháng|vào|j[aá]|đã trả tiền|đã trả|tôi|todos los meses|cada mes|cada a[ñn]o|cada semana|todos los|se paga|se cobra|me cobra|me cobran|every month|each month|per month|fixed payment|pago fijo|pagos fijos|pagar|pagos|pago|paga|pagas|pagamos|pagan|cobrar[aá]n?|cobran|cobra|cobro|cobros|ap[uú]ntame|apunta|an[oó]tame|anota|a[ñn]ade|agrega|registra|crea|ponme|pon|pone|add|note|log|record|track|create|charges?|charged|pay|pays|paid|payments?|bills?|due|vence|vencimiento|mensual\\p{L}*|anual\\p{L}*|semanal\\p{L}*|fijos?|fixed|monthly|yearly|weekly|every|each|cada|todos|todo|mis|mi|my|me|se|tus|tu|your|un|una|ein|eine|um|uma|pesos|d[oó]lares|dollars?|euros?|reais|rublos?|usd|mxn|eur|ahora|now|ya|cuesta|costs?|mes|month|a[ñn]o|year|semana|week|d[ií]a|day|mois|chaque|mensuel|ogni|mensile|monatlich|j[äa]hrlich|jeden|jede|Monat|Jahr|zahle|bezahle|zahlen|zahlt|abbuchung|abgebucht|pr[eé]l[eè]v\\p{L}*|paiement|payer|ajoute|enregistre|inscris|note|pagamentos?|pagamento|плат[ёе]ж\\p{L}*|j[áa]|m[eê]s|meses|mensal\\p{L}*|todo)${END}|支払い|払い|引き落とし|円|ドル|ユーロ`, 'giu');
const LEAD_CONNECT = /^(?:de|del|la|el|il|lo|gli|o|os|los|las|a|al|para|of|for|the|le|les|à|pour|von|der|die|das|den|di|da|do|dos|della|un|una|ein|eine|um|uma|на|за|của|の|mon|ma|mes|mi|mis|my|tu|tus|sa|son|ton|ta)$/iu;
const TAIL_CONNECT = /^(?:de|del|a|al|el|la|en|on|at|am|à|le|di|para|por|for|vor|in|em|na|no|mis|mi|my)$/iu;

/** The words of a name, the noise and the articles out: "Netflix cobra 199 el día 5" → "Netflix", "pago de la luz" → "Luz". */
export function cleanName(raw) {
  const t = String(raw || '').replace(NOISE, ' ').replace(/(?<=\p{L})の(?=\s|$)/gu, ' ').replace(/[^\p{L}\s'’-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const w = t.split(' ').filter((x) => x && !/^[-'’]+$/.test(x));
  while (w.length && LEAD_CONNECT.test(w[0])) w.shift();
  while (w.length && TAIL_CONNECT.test(w[w.length - 1])) w.pop();
  const name = w.join(' ').slice(0, 40).trim();
  return name ? cap(name) : '';
}

/** The day of the month and the month (when the sentence has a date like «el 3 de marzo»), and the sentence without them. */
function takeDay(s) {
  let day = null, mo = null, t = s;
  for (let m = 1; m <= 12 && !day; m++) {
    const re = monthDate(m);
    const hit = [...t.matchAll(re)][0];
    if (hit) { day = Number(hit[1] || hit[2]); mo = m; t = t.replace(re, ' '); }
  }
  if (!day) {
    for (const re of DAY_RX) {
      const hit = [...t.matchAll(re)][0];
      if (hit) { day = Number(hit[1]); t = t.replace(re, ' '); break; }
    }
  }
  return { day: day >= 1 && day <= 31 ? day : null, mo, t };
}

function weekdayIn(s) {
  for (const [dow, src] of WEEKDAYS) if (rx(`${WORD}(?:${src})${END}`).test(s)) return dow;
  return null;
}

function leadIn(s) {
  const same = SAME_DAY.exec(s);
  if (same) return { n: 0, rest: s.slice(same.index + same[0].length) };
  const ja = /(\d{1,2})日前/.exec(s);
  const m = ja ? null : LEAD_DAYS.exec(s);
  const n = ja ? Number(ja[1]) : m ? (/^\d/.test(m[1]) ? Number(m[1]) : NUMW[m[1].toLowerCase()]) : null;
  return Number.isInteger(n) && n >= 0 && n <= 14 ? { n, rest: ja ? s.slice(ja.index + ja[0].length) : m ? s.slice(m.index + m[0].length) : '' } : null;
}

/** The rule of the repetition: the weekday for weekly, the month for a dated yearly one, the day for monthly (today when none is said). */
function repOf(s, dated, now) {
  const d = new Date(now);
  if (WEEK_MARK.test(s)) return { k: 'week', dow: weekdayIn(s) ?? d.getDay() };
  if (dated.mo) return { k: 'year', mo: dated.mo, d: dated.day ?? d.getDate() };
  if (YEAR_MARK.test(s)) return { k: 'year', mo: d.getMonth() + 1, d: dated.day ?? d.getDate() };
  return { k: 'month', d: dated.day ?? d.getDate() };
}

/**
 * What a sentence means for the fixed payments, or null (then it is anything else: expenses, reminders, alarms, commands…).
 *   { kind:'add', name, amount|null, currency, cat, rep, lead? }   { kind:'list', scope:'all'|'week'|'month'|'next' }
 *   { kind:'when', name }   { kind:'remove', name }   { kind:'paid', name, maybe:true }   { kind:'amount', name, amount }
 *   { kind:'lead', name|null, days }   { kind:'open' }
 * Names are only words; bills.js decides whether a bill has that name.
 */

// (1.17 audit) «no pagué la luz» / «no gasté 200» say the opposite: nothing is marked paid or spent (9 languages)
const NEGATED_DONE = /(?:^|[\s,;])(?:no|nunca|todav[ií]a no|aun no|aún no|not|never|haven'?t|hasn'?t|didn'?t|did not|don'?t|do not|pas|jamais|n[aã]o|nunca|nicht|nie|kein|non|mai|не|ещё не|еще не|ch[uư]a|kh[oô]ng|なかった|ません|してない|ていない)\s+(?:he |has |ha |hemos |have |had |ho |abbiamo |haben |habe |hab |j'ai |je n'ai |ai |tenho |tem |te[nm]os |я |)?(?:pag|gast|compr|pay|paid|spen|buy|bought|pagu|pai|acab|d[eé]pens|achet|bezahl|ausgeg|gekauft|spes|pagat|comprat|speso|оплат|потрат|купил|thanh to[aá]n|tr[aả]|ti[eê]u|mua|支払|払|使|買)/iu;
const NEG_FR = /\bn['’]ai pas (?:pay|d[eé]pens|achet)/iu;
export function parse(text, own = 'MXN', now = Date.now()) {
  const _s = String(text || '');
  if ((NEGATED_DONE.test(_s) || NEG_FR.test(_s) || /(?:払|支払|使|買)(?:って|わ|い)?(?:な[いか]|ません)/u.test(_s)) && !/[?¿？]|^\s*(?:qu[eé]|cu[aá]l|cu[aá]nto|what|which|how|quel|quoi|combien|que|qual|quanto|was|welche|wie|cosa|quale|quanti|что|какие|сколько|g[iì]|bao|何|どれ)/iu.test(_s)) return null;
  return parseInner(text, own, now);
}
function parseInner(text, own = 'MXN', now = Date.now()) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 200 || s.split(' ').length > 26) return null;
  if (REMINDER_START.test(s) || ALARM.test(s)) return null; // a reminder or an alarm is theirs
  const pay = paysIn(s);
  if (OPEN_VERB.test(s) && LIST_TERM.test(s)) return { kind: 'open' };
  if (REMOVE_RX.test(s) && pay) {
    const name = cleanName(s.replace(REMOVE_RX, ' ').replace(REMOVE_TAIL, ' '));
    if (name) return { kind: 'remove', name };
  }
  if (WHEN_RX.test(s) && pay) {
    const name = cleanName(s.replace(WHEN_RX, ' '));
    if (name) return { kind: 'when', name };
  }
  const dated = takeDay(s);
  const recur = RECUR_MARK.test(s);
  const explicit = dated.day !== null || dated.mo !== null;
  // a new fixed payment: a payment word, a repetition or a day, and a name or an amount (a past «pagué 200» is an expense)
  if (pay && (recur || explicit) && !(PAST.test(s) && !recur)) {
    const core = dated.t.replace(RECUR_ALL, ' ');
    const amount = amountIn(core);
    const name = cleanName(core);
    if (name || amount) {
      const lead = leadIn(s);
      return {
        kind: 'add', name, amount: amount || null, currency: currencyIn(s, own) || own, cat: categoryOf(s), rep: repOf(s, dated, now),
        ...(lead && LEAD_ASK.test(s) ? { lead: lead.n } : {}),
      };
    }
  }
  if (!recur && !explicit && LIST_ASK.test(s) && !amountIn(s) && !LIST_ADD.test(s)) {
    const scope = /pr[oó]xim|siguiente|next|prochain|pr[oó]ssim|nächst|prossim|следующ|tiếp theo|次|próxima/iu.test(s) ? 'next'
      : /semana|week|semaine|semanal|woche|settimana|неделю|неделе|tuần|今週/iu.test(s) ? 'week'
        : /(?<![\p{L}])(?:mes|m[eê]s|mensual\p{L}*|month|mois|mensal|monat|mese|месяц|tháng|今月)(?![\p{L}])|al mes|a month|per month|par mois|por mes|por m[eê]s|im monat|al mese|в месяц|mỗi tháng|毎月|今月/iu.test(s) ? 'month' : 'all';
    return { kind: 'list', scope };
  }
  if (!recur && !explicit && PAID_RX.test(s) && !amountIn(s)) {
    const name = cleanName(s.replace(PAID_RX, ' '));
    if (name) return { kind: 'paid', name, maybe: true };
  }
  if (!recur && !explicit && CHANGE_RX.test(s)) {
    const m = CHANGE_RX.exec(s);
    const name = cleanName(s.slice(0, m.index));
    const amount = amountIn(s.slice(m.index + m[0].length));
    if (name && amount) return { kind: 'amount', name, amount };
  }
  if (LEAD_ASK.test(s)) {
    const lead = leadIn(s);
    if (lead) {
      const name = cleanName(lead.rest);
      return { kind: 'lead', name: name || null, days: lead.n };
    }
  }
  return null;
}

/** Whether a sentence speaks of a payment (a payment word, or a known service with a number): bills.js uses it before it says «no encuentro ese pago». */
export const paysIn = (text) => { const t = String(text || ''); return PAY.test(t) || (SERVICE.test(t) && /\d/.test(t)); };
