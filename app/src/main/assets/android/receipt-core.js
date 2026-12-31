// «Foto del ticket» (1.17.0): the words on a receipt photo (read on the device by the phone's / PC's own text reader, or, only when
// she is given leave each time, by her AI that sees pictures) become a PROPOSAL: shop, total, currency, date and category. Nothing is
// saved until the person says yes or corrects it, and whatever is not clear is asked, never guessed. No window, no bridge, no network:
// it runs in Node too (tools/tests/receipt-core.test.mjs). The photo and its text are never kept: only the numbers she confirms
// reach the expense book (expenses.js).
//   rowsOf(lines):         the reader's text boxes ({ text, left, top, right, bottom }) or plain text → one string per printed row
//   readReceipt(rows, o):  the draft { total, totals, currency, curOptions, date, dateOptions, shop, cat, … }
//   wantsReceipt(text):    do the words that came with the photo say it is a receipt?

import { catName, categoriesIn, categoryOf, currenciesIn, money, toNumber } from './expenses-core.js';

const L = '(?<![\\p{L}])';
const E = '(?![\\p{L}])';

// ---- is it a receipt? (the words that come with the photo: "apunta este ticket", "log this receipt")
const RECEIPT_WORD = new RegExp(`${L}(?:tickets?|recibos?|nota de compra|comprobante|cuenta del restaurante|receipts?|bill|reçu|recu|ticket de caisse|addition|facture|cupom|nota fiscal|comprovante|чек|квитанци\\p{L}*|hóa đơn|hoá đơn|biên lai|phiếu thanh toán|Kassenbon|Kassenzettel|Beleg|Quittung|Rechnung|scontrino|ricevuta|conto)${E}|レシート|領収書|伝票`, 'iu');
/** True when the words that came with the photo call it a receipt ("apunta este ticket"). */
export const wantsReceipt = (text) => RECEIPT_WORD.test(String(text || ''));

const RECORD_VERB = new RegExp(`${L}(?:apunta|anota|registra|agrega|a[ñn]ade|guarda|lee|escanea|revisa|log|add|note|record|save|scan|read|track|enregistre|ajoute|lis|scanne|adiciona|leia|запиши|добавь|сохрани|прочитай|ghi|thêm|lưu|đọc|trag|speicher|lies|segna|aggiungi|salva|leggi)${E}|記録して|読んで|スキャン|読み取って`, 'iu');
/** "apunta este ticket" with no photo yet: true when she should say how to give it (a sentence with an amount is an ordinary expense). */
export const asksForReceipt = (text) => {
  const s = String(text || '').trim();
  return s.length <= 90 && RECEIPT_WORD.test(s) && RECORD_VERB.test(s) && !/\d/.test(s);
};

// ---- text boxes → printed rows
/** The reader's boxes → one string per printed row, top to bottom, left to right. A plain string is split at its line breaks. */
export function rowsOf(input) {
  if (typeof input === 'string') return input.split(/\r?\n/).map((r) => r.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  const all = Array.isArray(input) ? input : [];
  const boxes = all.filter((b) => b && typeof b.text === 'string' && b.text.trim() && Number.isFinite(b.top) && Number.isFinite(b.bottom) && Number.isFinite(b.left));
  if (!boxes.length) return all.map((b) => String(b?.text ?? b ?? '').trim()).filter(Boolean);
  const sorted = [...boxes].sort((a, b) => (a.top + a.bottom) - (b.top + b.bottom));
  const rows = [];
  for (const b of sorted) {
    const mid = (b.top + b.bottom) / 2;
    const h = Math.max(1, b.bottom - b.top);
    const row = rows.find((r) => Math.abs(r.mid - mid) <= Math.min(h, r.h) * 0.6);
    if (row) { row.boxes.push(b); row.mid = (row.mid * (row.boxes.length - 1) + mid) / row.boxes.length; row.h = Math.min(row.h, h); }
    else rows.push({ mid, h, boxes: [b] });
  }
  return rows.sort((a, b) => a.mid - b.mid)
    .map((r) => r.boxes.sort((a, b) => a.left - b.left).map((b) => b.text.trim()).join('  ').replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
}

// ---- what a row says it is
const TIP = new RegExp(`${L}(?:propinas?|tips?|gratuity|service charge|pourboire|gorjeta|servi[cç]o|чаевы\\p{L}*|trinkgeld|mancia|bedienung)${E}|チップ|サービス料|tiền boa|phí phục vụ`, 'iu');
const TAX = new RegExp(`${L}(?:iva|i\\.v\\.a|ieps|igv|tax|vat|gst|hst|sales tax|impuestos?|tva|taxe|mwst|ust|steuer|imposta|icms|imposto|ндс|налог)${E}|消費税|税込|内税|外税|thuế`, 'iu');
const CHANGE = new RegExp(`${L}(?:cambio|change|vuelto|devuelta|monnaie|rendu|troco|сдача|wechselgeld|r[uü]ckgeld|resto)${E}|お釣り?|おつり|tiền thừa|tiền trả lại`, 'iu');
const TENDERED = new RegExp(`${L}(?:efectivo|cash|recibido|tendered|pagado con|pag[oó] con|esp[eè]ces|dinheiro|наличны\\p{L}*|contanti|received|entregado|tarjeta|card|carte|cart[aã]o|visa|mastercard|amex|bezahlt|paid|pagado|payment)${E}|お預り|お預かり|預り金|tiền mặt|thẻ`, 'iu');
const SAVED = new RegExp(`${L}(?:ahorro|descuentos?|discount|you saved|saved|r[ée]duction|remise|desconto|economia|скидк\\p{L}*|rabatt|sconto|promoci[oó]n|cup[oó]n|coupon)${E}|割引|値引|giảm giá|khuyến mãi`, 'iu');
const COUNT = new RegExp(`${L}(?:art[ií]culos?|items?|piezas?|productos?|qty|cant(?:idad)?|articles?|pi[eè]ces?|itens|produtos|товар\\p{L}*|позиц\\p{L}*|artikel|articoli|articolo|pezzi)${E}|点数|個数|số lượng`, 'iu');
const SUBTOTAL = /(?:sub[\s.-]?total|sous[\s.-]?total|zwischensumme|subtotale|промежуточн\p{L}*|小計|tạm tính|tổng phụ)/iu;
const TOTAL = new RegExp(`${L}(?:total|totale|gesamt|gesamtsumme|summe|gesamtbetrag|importe total|a pagar|por pagar|amount due|balance due|grand total|total due|net total|montant|[àa] payer|zu zahlen|endbetrag|итого|итог|к оплате|всего|tổng(?: cộng| tiền)?|thanh toán|cần thanh toán)${E}|合計|合計金額|お会計|お買上|ご請求|ご利用金額`, 'iu');
const INCLUDED = /(?:inclu[ií]d|includ|inclus|inkl|incl\b|incluso|込)/iu;
const WITH = new RegExp(`${L}(?:con|with|avec|com|mit|incl\\p{L}*|с|y)${E}|込|gồm|bao gồm`, 'iu');

/** What a printed row is: 'tip' | 'tax' | 'change' | 'tendered' | 'saved' | 'count' | 'subtotal' | 'total' | null. */
export function kindOfRow(row) {
  const s = String(row || '');
  if (TIP.test(s)) return TOTAL.test(s) && WITH.test(s) ? 'total' : 'tip'; // «TOTAL CON PROPINA 330» is a total, «PROPINA 30» is not
  if (SUBTOTAL.test(s)) return 'subtotal';
  if (TOTAL.test(s) && TAX.test(s) && INCLUDED.test(s)) return 'total'; // "TOTAL (IVA incluido) 115.00"
  if (TAX.test(s)) return 'tax';
  if (CHANGE.test(s)) return 'change';
  if (COUNT.test(s)) return 'count';
  if (TOTAL.test(s)) return 'total';
  if (SAVED.test(s)) return 'saved';
  if (TENDERED.test(s)) return 'tendered';
  return null;
}

// ---- the amounts of a row
/** Every price-looking number of a row: [{ n, raw, shaky }], in reading order. 12:30, 3%, long codes and dates are not prices. */
export function amountsIn(row) {
  const s = String(row || '').replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, '$1');
  const out = [];
  const re = /\d[\d.,]*\d|\d/g;
  let m;
  while ((m = re.exec(s))) {
    const raw = m[0].replace(/[.,]+$/, '');
    const before = s[m.index - 1] || '';
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 3);
    if (/[:/]/.test(before) || /^\s?(?:%|:|\/)/.test(after) || /^\s?-\d/.test(after)) continue; // a time, a percentage, a piece of a date
    if (/\d{8,}/.test(raw.replace(/[.,]/g, ''))) continue; // phone, folio, barcode
    const seps = (raw.match(/[.,]/g) || []).length;
    if (seps >= 2 && !/^\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?$/.test(raw)) continue; // 12.03.2026
    const n = toNumber(raw);
    if (!n) continue;
    out.push({ n, raw, shaky: /^\d{1,3}[.,]\d{3}$/.test(raw) });
  }
  return out;
}
// "TOTAL 115.00" → 115: the price column is the last number with cents, else the last number
const priceOf = (row) => {
  const all = amountsIn(row);
  if (!all.length) return null;
  const cents = all.filter((a) => /[.,]\d{2}$/.test(a.raw));
  const pool = cents.length ? cents : all;
  return pool[pool.length - 1];
};

// ---- the date
const MONTHS = [
  ['enero', 'january', 'janvier', 'janeiro', 'januar', 'gennaio', 'ene', 'jan', 'janv', 'gen'], ['febrero', 'february', 'fevrier', 'fevereiro', 'februar', 'febbraio', 'feb', 'fev'],
  ['marzo', 'march', 'mars', 'marco', 'maerz', 'marz', 'mar'], ['abril', 'april', 'avril', 'aprile', 'abr', 'apr', 'avr'], ['mayo', 'may', 'mai', 'maio', 'maggio', 'mag'],
  ['junio', 'june', 'juin', 'junho', 'juni', 'giugno', 'jun', 'giu'], ['julio', 'july', 'juillet', 'julho', 'juli', 'luglio', 'jul', 'juil', 'lug'], ['agosto', 'august', 'aout', 'ago', 'aug', 'aou'],
  ['septiembre', 'september', 'septembre', 'setembro', 'settembre', 'sep', 'sept', 'set'], ['octubre', 'october', 'octobre', 'outubro', 'oktober', 'ottobre', 'oct', 'okt', 'out', 'ott'],
  ['noviembre', 'november', 'novembre', 'novembro', 'nov'], ['diciembre', 'december', 'decembre', 'dezembro', 'dezember', 'dicembre', 'dic', 'dec', 'dez'],
];
const plain = (w) => String(w || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.$/, '');
/** 1–12 for a month's name or abbreviation in es/en/fr/pt/de/it ("mar", "Sept.", "décembre"), else 0. */
export const monthOf = (word) => {
  const w = plain(word);
  if (w.length < 3) return 0;
  return MONTHS.findIndex((stems) => stems.includes(w) || stems.some((s) => s.length > 3 && w.length >= 4 && s.startsWith(w))) + 1;
};
const year4 = (y) => (String(y).length === 2 ? 2000 + Number(y) : Number(y));
const valid = (y, m, d) => { const t = new Date(y, m - 1, d); return y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31 && t.getMonth() === m - 1 && t.getDate() === d; };
const MAX_AGE_DAYS = 366;
const noon = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0).getTime();

/**
 * The dates a receipt prints, first one first: [{ at, ambiguous: [at, at] | null }] (local noon; "3/4/2026" is 3 April or 4 March).
 * Only dates from a year ago to tomorrow count; when only one reading falls inside, it is the one.
 */
export function datesIn(text, { mdy = false, now = Date.now() } = {}) {
  const s = String(text || '');
  const found = [];
  const push = (index, y, m, d, alt) => { if (valid(y, m, d)) found.push({ index, y, m, d, alt: alt && valid(y, alt[0], alt[1]) ? alt : null }); };
  let r;
  const iso = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g;
  while ((r = iso.exec(s))) push(r.index, Number(r[1]), Number(r[2]), Number(r[3]));
  const num = /(?<![\d/.-])(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/g;
  while ((r = num.exec(s))) {
    const a = Number(r[1]), b = Number(r[2]), y = year4(r[3]);
    if (a > 12 && b <= 12) push(r.index, y, b, a);
    else if (b > 12 && a <= 12) push(r.index, y, a, b);
    else if (a === b) push(r.index, y, a, b);
    else if (mdy) push(r.index, y, a, b, [b, a]);
    else push(r.index, y, b, a, [a, b]);
  }
  const dmy = /(?<!\d)(\d{1,2})(?:st|nd|rd|th|º)?[\s.\-/]*(?:de |of |d')?(\p{L}{3,10})\.?[\s.\-/,]*(?:de |del |of )?(\d{4})?/giu;
  while ((r = dmy.exec(s))) { const m = monthOf(r[2]); if (m) push(r.index, r[3] ? Number(r[3]) : new Date(now).getFullYear(), m, Number(r[1])); }
  const mdy2 = /(\p{L}{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/giu;
  while ((r = mdy2.exec(s))) { const m = monthOf(r[1]); if (m) push(r.index, Number(r[3]), m, Number(r[2])); }
  const ja = /(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/g;
  while ((r = ja.exec(s))) push(r.index, Number(r[1]), Number(r[2]), Number(r[3]));
  const vi = /ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/giu;
  while ((r = vi.exec(s))) push(r.index, Number(r[3]), Number(r[2]), Number(r[1]));
  const lo = now - MAX_AGE_DAYS * 86400000, hi = now + 86400000;
  return found.sort((a, b) => a.index - b.index).map((f) => {
    const main = noon(f.y, f.m, f.d);
    const other = f.alt ? noon(f.y, f.alt[0], f.alt[1]) : null;
    const okMain = main >= lo && main <= hi, okOther = other !== null && other >= lo && other <= hi;
    if (okMain && okOther) return { at: main, ambiguous: [main, other] };
    if (okMain) return { at: main, ambiguous: null };
    if (okOther) return { at: other, ambiguous: null };
    return null;
  }).filter(Boolean);
}

// ---- the shop: the first top row that reads like a name
const NOT_SHOP = new RegExp(`${L}(?:ticket|factura|rfc|fecha|folio|caja|cajero|mesa|mesero|gracias|bienvenid\\p{L}*|welcome|receipt|invoice|sucursal|calle|avenida|av|col|colonia|tel|tels|tel[eé]fono|www|http|cp|orden|order|date|cashier|thank|reçu|merci|obrigad\\p{L}*|чек|кассир|спасибо|danke|kasse|beleg|grazie|scontrino|cảm ơn|hóa đơn)${E}|レシート|領収書|ありがとう`, 'iu');
/** The shop's name from the top rows, or '' when nothing reads like one. */
export function shopIn(rows) {
  for (const row of rows.slice(0, 8)) {
    const s = row.replace(/[|*_#=~]+/g, ' ').replace(/\s+/g, ' ').trim();
    const letters = (s.match(/\p{L}/gu) || []).length;
    const digits = (s.match(/\d/g) || []).length;
    if (letters < 3 || s.length > 40 || digits > letters * 0.3 || NOT_SHOP.test(s) || /@|\.com|\.mx|\.es\b/i.test(s)) continue;
    const name = s.replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, '');
    if (!name) continue;
    return /^[^\p{Ll}]+$/u.test(name) ? name.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : name;
  }
  return '';
}

// ---- category: the shop's name first, then the header, then the whole ticket only when all of it points to one kind
const FUEL = /(?<![\p{L}])(?:litros?|magna|premium|di[eé]sel|gasolina|bomba|unleaded|litres?|essence|carburant|combust[ií]vel|бензин|xăng|ガソリン|benzin|benzina)(?![\p{L}])/iu;
function categoryFor(rows, hasTip) {
  const shop = shopIn(rows);
  if (shop) { const c = categoryOf(shop); if (c !== 'other') return { cat: c, sure: true }; }
  const head = categoriesIn(rows.slice(0, 8).join(' '));
  if (head.length === 1) return { cat: head[0], sure: true };
  const all = rows.join(' ');
  if (FUEL.test(all)) return { cat: 'transport', sure: true };
  const hits = categoriesIn(all);
  if (hasTip && !hits.length) return { cat: 'food', sure: true }; // a tip line means someone served the table
  if (hits.length === 1) return { cat: hits[0], sure: true };
  if (head.length > 1) return { cat: head[0], sure: false };
  return { cat: 'other', sure: false };
}

// ---- the whole receipt
/** Two amounts are the same to the cent. */
export const sameAmount = (a, b) => Math.abs(a - b) <= 0.02;

/**
 * The draft for a receipt's rows: { total, totals, guess, currency, curOptions, date, dateOptions, shop, cat, catSure, tip, tipIncluded, sub, tax, shaky }.
 * `totals` lists every different amount printed as a total (more than one: she asks); `guess` is the biggest amount when no row says «total»
 * (she asks); `currency` is null while two are shown (`curOptions`); `date` is null when nothing readable (then today) and `dateOptions` holds
 * both readings of «3/4/2026» when both are possible. Options: own (the person's currency), mdy (month first, as in the US), now.
 */
export function readReceipt(input, { own = 'USD', mdy = false, now = Date.now() } = {}) {
  const rows = rowsOf(input);
  const kinds = rows.map(kindOfRow);
  // the amount of a row; when the label stands alone, the next row's lone number is its price
  const priceAt = (i) => {
    const p = priceOf(rows[i]);
    if (p || i + 1 >= rows.length || kindOfRow(rows[i + 1])) return p;
    const next = amountsIn(rows[i + 1]);
    return next.length === 1 && rows[i + 1].replace(/[\d.,\s$€£¥₽₫円]|MXN|USD|EUR/gi, '').length <= 2 ? next[0] : null;
  };
  const get = (kind) => rows.map((r, i) => (kinds[i] === kind ? { i, p: priceAt(i) } : null)).filter((x) => x?.p);
  const totals = [];
  for (const t of get('total')) if (!totals.some((x) => sameAmount(x.n, t.p.n))) totals.push({ n: t.p.n, row: rows[t.i], shaky: t.p.shaky });
  const subs = get('subtotal'), taxes = get('tax'), tips = get('tip');
  const sub = subs.length ? subs[subs.length - 1].p.n : null;
  const tax = taxes.length ? taxes[taxes.length - 1].p.n : null;
  const tip = tips.length ? tips[tips.length - 1].p.n : null;
  const out = { rows: rows.length, total: null, totals, guess: null, currency: null, curOptions: null, date: null, dateOptions: null, dateSeen: false,
    shop: shopIn(rows), cat: 'other', catSure: false, tip, tipIncluded: false, sub, tax, shaky: false };
  if (totals.length === 1) {
    out.total = totals[0].n;
    out.shaky = totals[0].shaky;
  } else if (!totals.length) {
    // nothing says «total»: the biggest plain price is only a guess, never taken without asking
    const plainPrices = rows.map((r, i) => (kinds[i] === null ? priceAt(i) : null)).filter(Boolean).map((p) => p.n);
    if (plainPrices.length) out.guess = Math.max(...plainPrices);
  }
  // the sums of the ticket should agree with its total: if they don't, a digit was probably misread
  if (out.total !== null && sub !== null) {
    const parts = sub + (tax || 0);
    out.tipIncluded = tip !== null && sameAmount(parts + tip, out.total);
    if (!sameAmount(parts, out.total) && !out.tipIncluded && !sameAmount(sub, out.total)) out.shaky = true;
    if (out.total < sub - 0.02) out.shaky = true;
  }
  // currency: the one on the total's row, else the ones the ticket names, else the person's own
  const onTotal = totals.length === 1 ? currenciesIn(totals[0].row, own) : new Set();
  const named = onTotal.size === 1 ? onTotal : currenciesIn(rows.join('\n'), own);
  if (named.size === 1) out.currency = [...named][0];
  else if (named.size > 1) out.curOptions = [...named];
  else out.currency = own;
  // date
  const dates = datesIn(rows.join('\n'), { mdy, now });
  if (dates.length) {
    out.dateSeen = true;
    if (dates[0].ambiguous) out.dateOptions = dates[0].ambiguous; else out.date = dates[0].at;
  }
  const c = categoryFor(rows, tips.length > 0);
  out.cat = c.cat;
  out.catSure = c.sure;
  return out;
}

/** The region's date order: «en-US» writes the month first. */
export const monthFirst = (locale) => /[-_](US|PH)\b/i.test(String(locale || ''));

// ---- her words
const fill = (tpl, o) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const S = {
  es: {
    read: 'Leí tu ticket{shop}: {money}{cat}, {day}.', cat: ' en {cat}', ask: '¿Lo apunto? Di «sí», o corrígeme: «son 115», «es de comida» o «fue ayer».',
    noDate: 'No vi la fecha: la pondría de hoy.', other: 'Está en {cur}, que no es tu moneda: lo apunto aparte, sin convertir.',
    tip: 'Ojo: el ticket trae {tip} de propina aparte; si la pagaste, dime el total con propina.', shaky: 'Ojo: las cuentas del ticket no cuadran, revisa el monto.',
    unsureCat: 'No estoy segura de la categoría.',
    askTotal: 'Veo más de un total: {list}. ¿Cuál es? Di el número.', askNone: 'No encontré el total del ticket. ¿Cuánto fue?',
    askGuess: 'No encontré una línea de total; el monto más grande que veo es {money}. Di «sí» si es ese, o dime cuánto fue.',
    askCur: 'Veo más de una moneda: {list}. ¿En cuál lo apunto? Di el número.', askDate: 'No estoy segura de la fecha: {list}. Di el número.',
    withTip: 'con propina', kept: 'No guardé la foto.', cancel: 'Va, no apunto nada.', unreadable: 'No pude leer texto en la foto. Prueba con más luz y el ticket plano, o dime «gasté 120 en comida».',
    howTo: 'Mándame la foto del ticket: compártela conmigo desde tu galería, o ponla con el 📎 del chat y escribe «ticket».',
    noReader: 'En este aparato no puedo leer fotos por mi cuenta. Tu IA sí podría, pero la foto saldría hacia ese servicio. ¿Se la mando? Di «sí» o «no».',
    sending: 'Va, le pido a tu IA que lea el ticket (la foto sale hacia ese servicio solo esta vez).', aiFailed: 'Tu IA no pudo leer la foto. Dime el monto: «gasté 120 en comida».',
    noPhoto: 'Ya no tengo esa foto. Mándala otra vez.', option: '{n}) {label}',
  },
  en: {
    read: 'I read your receipt{shop}: {money}{cat}, {day}.', cat: ' on {cat}', ask: 'Shall I log it? Say “yes”, or correct me: “it’s 115”, “it’s food” or “it was yesterday”.',
    noDate: 'I couldn’t see the date: I’d use today.', other: 'It’s in {cur}, which isn’t your currency: I’ll log it apart, not converted.',
    tip: 'Heads up: the receipt shows {tip} of tip separately; if you paid it, tell me the total with tip.', shaky: 'Heads up: the receipt’s sums don’t add up, check the amount.',
    unsureCat: 'I’m not sure about the category.',
    askTotal: 'I see more than one total: {list}. Which is it? Say the number.', askNone: 'I couldn’t find the receipt’s total. How much was it?',
    askGuess: 'I couldn’t find a total line; the biggest amount I see is {money}. Say “yes” if that’s it, or tell me how much it was.',
    askCur: 'I see more than one currency: {list}. Which one do I log it in? Say the number.', askDate: 'I’m not sure about the date: {list}. Say the number.',
    withTip: 'with tip', kept: 'I didn’t keep the photo.', cancel: 'Okay, I’m not logging anything.', unreadable: 'I couldn’t read any text in the photo. Try more light and the receipt flat, or tell me “I spent 120 on food”.',
    howTo: 'Send me the receipt photo: share it with me from your gallery, or add it with the 📎 in the chat and write “receipt”.',
    noReader: 'On this device I can’t read photos by myself. Your AI could, but the photo would go to that service. Shall I send it? Say “yes” or “no”.',
    sending: 'Okay, I’m asking your AI to read the receipt (the photo goes to that service only this once).', aiFailed: 'Your AI couldn’t read the photo. Tell me the amount: “I spent 120 on food”.',
    noPhoto: 'I don’t have that photo anymore. Send it again.', option: '{n}) {label}',
  },
  fr: {
    read: 'J’ai lu ton ticket{shop} : {money}{cat}, {day}.', cat: ' pour {cat}', ask: 'Je le note ? Dis « oui », ou corrige-moi : « c’est 115 », « c’est de la nourriture » ou « c’était hier ».',
    noDate: 'Je n’ai pas vu la date : je mettrais aujourd’hui.', other: 'C’est en {cur}, ce qui n’est pas ta monnaie : je le note à part, sans convertir.',
    tip: 'Attention : le ticket montre {tip} de pourboire à part ; si tu l’as payé, dis-moi le total avec pourboire.', shaky: 'Attention : les comptes du ticket ne tombent pas juste, vérifie le montant.',
    unsureCat: 'Je ne suis pas sûre de la catégorie.',
    askTotal: 'Je vois plus d’un total : {list}. Lequel ? Dis le numéro.', askNone: 'Je n’ai pas trouvé le total du ticket. C’était combien ?',
    askGuess: 'Je n’ai pas trouvé de ligne de total ; le plus gros montant que je vois est {money}. Dis « oui » si c’est celui-là, ou dis-moi combien c’était.',
    askCur: 'Je vois plus d’une monnaie : {list}. Dans laquelle je le note ? Dis le numéro.', askDate: 'Je ne suis pas sûre de la date : {list}. Dis le numéro.',
    withTip: 'avec pourboire', kept: 'Je n’ai pas gardé la photo.', cancel: 'D’accord, je ne note rien.', unreadable: 'Je n’ai pas pu lire de texte sur la photo. Essaie avec plus de lumière et le ticket à plat, ou dis-moi « j’ai dépensé 120 en nourriture ».',
    howTo: 'Envoie-moi la photo du ticket : partage-la avec moi depuis ta galerie, ou ajoute-la avec le 📎 du chat et écris « ticket ».',
    noReader: 'Sur cet appareil je ne peux pas lire les photos toute seule. Ton IA le pourrait, mais la photo partirait vers ce service. Je la lui envoie ? Dis « oui » ou « non ».',
    sending: 'D’accord, je demande à ton IA de lire le ticket (la photo part vers ce service cette seule fois).', aiFailed: 'Ton IA n’a pas pu lire la photo. Dis-moi le montant : « j’ai dépensé 120 en nourriture ».',
    noPhoto: 'Je n’ai plus cette photo. Renvoie-la.', option: '{n}) {label}',
  },
  pt: {
    read: 'Li seu recibo{shop}: {money}{cat}, {day}.', cat: ' em {cat}', ask: 'Anoto? Diga «sim», ou me corrija: «são 115», «é de comida» ou «foi ontem».',
    noDate: 'Não vi a data: eu usaria hoje.', other: 'Está em {cur}, que não é a sua moeda: anoto à parte, sem converter.',
    tip: 'Atenção: o recibo traz {tip} de gorjeta à parte; se você pagou, diga o total com gorjeta.', shaky: 'Atenção: as contas do recibo não batem, confira o valor.',
    unsureCat: 'Não tenho certeza da categoria.',
    askTotal: 'Vejo mais de um total: {list}. Qual é? Diga o número.', askNone: 'Não achei o total do recibo. Quanto foi?',
    askGuess: 'Não achei uma linha de total; o maior valor que vejo é {money}. Diga «sim» se for esse, ou me diga quanto foi.',
    askCur: 'Vejo mais de uma moeda: {list}. Em qual anoto? Diga o número.', askDate: 'Não tenho certeza da data: {list}. Diga o número.',
    withTip: 'com gorjeta', kept: 'Não guardei a foto.', cancel: 'Certo, não anoto nada.', unreadable: 'Não consegui ler texto na foto. Tente com mais luz e o recibo reto, ou diga «gastei 120 em comida».',
    howTo: 'Me mande a foto do recibo: compartilhe comigo pela galeria, ou coloque pelo 📎 do chat e escreva «recibo».',
    noReader: 'Neste aparelho não consigo ler fotos sozinha. Sua IA conseguiria, mas a foto iria para esse serviço. Mando para ela? Diga «sim» ou «não».',
    sending: 'Certo, peço para a sua IA ler o recibo (a foto vai para esse serviço só desta vez).', aiFailed: 'Sua IA não conseguiu ler a foto. Me diga o valor: «gastei 120 em comida».',
    noPhoto: 'Não tenho mais essa foto. Mande de novo.', option: '{n}) {label}',
  },
  ru: {
    read: 'Я прочитала твой чек{shop}: {money}{cat}, {day}.', cat: ' — {cat}', ask: 'Записать? Скажи «да» или поправь меня: «это 115», «это еда» или «это было вчера».',
    noDate: 'Дату я не увидела: поставила бы сегодняшнюю.', other: 'Это в {cur}, не в твоей валюте: запишу отдельно, без пересчёта.',
    tip: 'Внимание: в чеке {tip} чаевых отдельно; если ты их оставил(а), скажи итог с чаевыми.', shaky: 'Внимание: суммы в чеке не сходятся, проверь итог.',
    unsureCat: 'Я не уверена в категории.',
    askTotal: 'Вижу несколько итогов: {list}. Какой верный? Скажи номер.', askNone: 'Я не нашла итог в чеке. Сколько было?',
    askGuess: 'Строки с итогом нет; самая большая сумма, что я вижу, — {money}. Скажи «да», если это она, или назови сумму.',
    askCur: 'Вижу несколько валют: {list}. В какой записать? Скажи номер.', askDate: 'Я не уверена в дате: {list}. Скажи номер.',
    withTip: 'с чаевыми', kept: 'Фото я не сохранила.', cancel: 'Хорошо, ничего не записываю.', unreadable: 'Не получилось прочитать текст на фото. Попробуй при свете и с ровным чеком, или скажи «потратил 120 на еду».',
    howTo: 'Пришли фото чека: поделись им со мной из галереи или добавь через 📎 в чате и напиши «чек».',
    noReader: 'На этом устройстве я сама не читаю фото. Твой ИИ мог бы, но фото уйдёт в этот сервис. Отправить? Скажи «да» или «нет».',
    sending: 'Хорошо, прошу твой ИИ прочитать чек (фото уйдёт в этот сервис только один раз).', aiFailed: 'Твой ИИ не смог прочитать фото. Скажи сумму: «потратил 120 на еду».',
    noPhoto: 'Этого фото у меня уже нет. Пришли ещё раз.', option: '{n}) {label}',
  },
  vi: {
    read: 'Mình đã đọc hóa đơn của bạn{shop}: {money}{cat}, {day}.', cat: ' cho {cat}', ask: 'Mình ghi nhé? Nói «có», hoặc sửa mình: «là 115», «là đồ ăn» hoặc «là hôm qua».',
    noDate: 'Mình không thấy ngày: mình sẽ ghi hôm nay.', other: 'Hóa đơn bằng {cur}, không phải tiền của bạn: mình ghi riêng, không quy đổi.',
    tip: 'Lưu ý: hóa đơn có {tip} tiền boa tách riêng; nếu bạn đã trả, hãy nói tổng đã gồm tiền boa.', shaky: 'Lưu ý: các khoản trên hóa đơn không khớp, hãy kiểm tra số tiền.',
    unsureCat: 'Mình không chắc về danh mục.',
    askTotal: 'Mình thấy nhiều hơn một tổng: {list}. Cái nào đúng? Nói số thứ tự.', askNone: 'Mình không tìm thấy tổng tiền. Là bao nhiêu vậy?',
    askGuess: 'Mình không thấy dòng tổng; số lớn nhất mình thấy là {money}. Nói «có» nếu đúng, hoặc cho mình biết là bao nhiêu.',
    askCur: 'Mình thấy nhiều loại tiền: {list}. Ghi bằng loại nào? Nói số thứ tự.', askDate: 'Mình không chắc về ngày: {list}. Nói số thứ tự.',
    withTip: 'gồm tiền boa', kept: 'Mình không lưu ảnh.', cancel: 'Ok, mình không ghi gì.', unreadable: 'Mình không đọc được chữ trong ảnh. Thử chụp sáng hơn và để hóa đơn phẳng, hoặc nói «tôi tiêu 120 cho đồ ăn».',
    howTo: 'Gửi mình ảnh hóa đơn: chia sẻ từ thư viện ảnh, hoặc thêm bằng 📎 trong chat và viết «hóa đơn».',
    noReader: 'Trên thiết bị này mình không tự đọc được ảnh. AI của bạn thì được, nhưng ảnh sẽ gửi tới dịch vụ đó. Mình gửi nhé? Nói «có» hoặc «không».',
    sending: 'Ok, mình nhờ AI của bạn đọc hóa đơn (ảnh chỉ gửi tới dịch vụ đó lần này).', aiFailed: 'AI của bạn không đọc được ảnh. Hãy nói số tiền: «tôi tiêu 120 cho đồ ăn».',
    noPhoto: 'Mình không còn ảnh đó nữa. Gửi lại nhé.', option: '{n}) {label}',
  },
  ja: {
    read: 'レシートを読んだよ{shop}：{money}{cat}、{day}。', cat: '（{cat}）', ask: '記録する？「うん」と言うか、直してね：「115だよ」「食費だよ」「昨日だよ」。',
    noDate: '日付が見えなかったから、今日にするね。', other: '{cur}で、いつもの通貨じゃないよ。換算しないで別に記録するね。',
    tip: '注意：レシートにチップ{tip}が別にあるよ。払ったなら、チップ込みの合計を教えてね。', shaky: '注意：レシートの合計が合わないよ。金額を確認してね。',
    unsureCat: 'カテゴリーに自信がないよ。',
    askTotal: '合計が複数ある：{list}。どれ？番号で教えてね。', askNone: '合計が見つからなかった。いくらだった？',
    askGuess: '合計の行がなかった。一番大きい金額は{money}だよ。それなら「うん」、違うならいくらか教えてね。',
    askCur: '通貨が複数ある：{list}。どれで記録する？番号で教えてね。', askDate: '日付に自信がないよ：{list}。番号で教えてね。',
    withTip: 'チップ込み', kept: '写真は保存してないよ。', cancel: '了解、何も記録しないね。', unreadable: '写真の文字が読めなかった。明るくして、レシートを平らにしてみて。または「食費に120使った」と言ってね。',
    howTo: 'レシートの写真を送って：ギャラリーから共有するか、チャットの📎で付けて「レシート」と書いてね。',
    noReader: 'この端末では自分では写真を読めないの。あなたのAIなら読めるけど、写真はそのサービスに送られるよ。送る？「うん」か「ううん」で答えてね。',
    sending: 'わかった、あなたのAIにレシートを読んでもらうね（写真はこの1回だけそのサービスに送られるよ）。', aiFailed: 'あなたのAIは写真を読めなかった。金額を教えてね：「食費に120使った」。',
    noPhoto: 'その写真はもうないよ。もう一度送ってね。', option: '{n}) {label}',
  },
  de: {
    read: 'Ich habe deinen Beleg gelesen{shop}: {money}{cat}, {day}.', cat: ' für {cat}', ask: 'Soll ich es eintragen? Sag „ja“ oder korrigiere mich: „es sind 115“, „es ist Essen“ oder „es war gestern“.',
    noDate: 'Das Datum habe ich nicht gesehen: ich würde heute nehmen.', other: 'Es ist in {cur}, nicht deine Währung: ich trage es getrennt ein, ohne umzurechnen.',
    tip: 'Achtung: auf dem Beleg stehen {tip} Trinkgeld extra; wenn du es gezahlt hast, nenn mir die Summe mit Trinkgeld.', shaky: 'Achtung: die Summen auf dem Beleg passen nicht zusammen, prüf den Betrag.',
    unsureCat: 'Bei der Kategorie bin ich nicht sicher.',
    askTotal: 'Ich sehe mehr als eine Summe: {list}. Welche ist es? Sag die Nummer.', askNone: 'Ich habe die Summe des Belegs nicht gefunden. Wie viel war es?',
    askGuess: 'Ich habe keine Summenzeile gefunden; der größte Betrag, den ich sehe, ist {money}. Sag „ja“, wenn der es ist, oder nenn mir den Betrag.',
    askCur: 'Ich sehe mehr als eine Währung: {list}. In welcher trage ich es ein? Sag die Nummer.', askDate: 'Beim Datum bin ich nicht sicher: {list}. Sag die Nummer.',
    withTip: 'mit Trinkgeld', kept: 'Das Foto habe ich nicht gespeichert.', cancel: 'Okay, ich trage nichts ein.', unreadable: 'Ich konnte keinen Text auf dem Foto lesen. Versuch es mit mehr Licht und glattem Beleg, oder sag „ich habe 120 für Essen ausgegeben“.',
    howTo: 'Schick mir das Foto vom Beleg: teile es aus deiner Galerie mit mir, oder häng es mit dem 📎 im Chat an und schreib „Beleg“.',
    noReader: 'Auf diesem Gerät kann ich Fotos nicht selbst lesen. Deine KI könnte es, aber das Foto ginge an diesen Dienst. Soll ich es schicken? Sag „ja“ oder „nein“.',
    sending: 'Okay, ich bitte deine KI, den Beleg zu lesen (das Foto geht nur dieses eine Mal an diesen Dienst).', aiFailed: 'Deine KI konnte das Foto nicht lesen. Nenn mir den Betrag: „ich habe 120 für Essen ausgegeben“.',
    noPhoto: 'Dieses Foto habe ich nicht mehr. Schick es noch einmal.', option: '{n}) {label}',
  },
  it: {
    read: 'Ho letto il tuo scontrino{shop}: {money}{cat}, {day}.', cat: ' per {cat}', ask: 'Lo segno? Di’ «sì», o correggimi: «sono 115», «è cibo» o «era ieri».',
    noDate: 'Non ho visto la data: metterei oggi.', other: 'È in {cur}, che non è la tua valuta: lo segno a parte, senza convertire.',
    tip: 'Attenzione: lo scontrino ha {tip} di mancia a parte; se l’hai pagata, dimmi il totale con la mancia.', shaky: 'Attenzione: i conti dello scontrino non tornano, controlla l’importo.',
    unsureCat: 'Non sono sicura della categoria.',
    askTotal: 'Vedo più di un totale: {list}. Qual è? Di’ il numero.', askNone: 'Non ho trovato il totale dello scontrino. Quanto era?',
    askGuess: 'Non ho trovato una riga di totale; l’importo più grande che vedo è {money}. Di’ «sì» se è quello, o dimmi quanto era.',
    askCur: 'Vedo più di una valuta: {list}. In quale lo segno? Di’ il numero.', askDate: 'Non sono sicura della data: {list}. Di’ il numero.',
    withTip: 'con mancia', kept: 'Non ho tenuto la foto.', cancel: 'Va bene, non segno niente.', unreadable: 'Non sono riuscita a leggere testo nella foto. Prova con più luce e lo scontrino piatto, o dimmi «ho speso 120 in cibo».',
    howTo: 'Mandami la foto dello scontrino: condividila con me dalla galleria, o aggiungila con la 📎 della chat e scrivi «scontrino».',
    noReader: 'Su questo dispositivo non so leggere le foto da sola. La tua IA potrebbe, ma la foto andrebbe a quel servizio. Gliela mando? Di’ «sì» o «no».',
    sending: 'Va bene, chiedo alla tua IA di leggere lo scontrino (la foto va a quel servizio solo questa volta).', aiFailed: 'La tua IA non è riuscita a leggere la foto. Dimmi l’importo: «ho speso 120 in cibo».',
    noPhoto: 'Non ho più quella foto. Mandala di nuovo.', option: '{n}) {label}',
  },
};
export const receiptWords = (lang) => S[lang] || S.en;

/** "hoy", "ayer" or "12 de marzo de 2026", in the person's language. */
export function dayLabel(at, locale, now = Date.now()) {
  const d = new Date(at), n = new Date(now);
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  try {
    if (days === 0 || days === 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  } catch { return d.toISOString().slice(0, 10); }
}

/** Her question for the next thing that isn't clear, or null when the draft is complete: { ask: 'total'|'guess'|'none'|'currency'|'date', line, options }. */
export function nextQuestion(draft, lang, locale, own) {
  const s = receiptWords(lang);
  const list = (items) => items.map((label, i) => fill(s.option, { n: i + 1, label })).join(' · ');
  if (draft.total === null) {
    if (draft.totals.length > 1) {
      const sorted = [...draft.totals].sort((a, b) => a.n - b.n);
      const cur = draft.currency || own;
      const labels = sorted.map((t, i) => `${money(t.n, cur, locale)}${i > 0 && draft.tip && sameAmount(sorted[0].n + draft.tip, t.n) ? ` (${s.withTip})` : ''}`);
      return { ask: 'total', line: fill(s.askTotal, { list: list(labels) }), options: sorted.map((t) => t.n) };
    }
    if (draft.guess !== null) return { ask: 'guess', line: fill(s.askGuess, { money: money(draft.guess, draft.currency || own, locale) }), options: [draft.guess] };
    return { ask: 'none', line: s.askNone, options: [] };
  }
  if (draft.currency === null && draft.curOptions) return { ask: 'currency', line: fill(s.askCur, { list: list(draft.curOptions) }), options: draft.curOptions };
  if (draft.date === null && draft.dateOptions) return { ask: 'date', line: fill(s.askDate, { list: list(draft.dateOptions.map((at) => dayLabel(at, locale))) }), options: draft.dateOptions };
  return null;
}

/** What she says once the draft is complete: what she read, what she is unsure of, and how to say yes or fix it. */
export function proposalLine(draft, lang, locale, own, now = Date.now()) {
  const s = receiptWords(lang);
  const cur = draft.currency || own;
  const out = [fill(s.read, {
    shop: draft.shop ? ` · ${draft.shop}` : '', money: money(draft.total, cur, locale), cat: fill(s.cat, { cat: catName(lang, draft.cat) }),
    day: dayLabel(draft.date || now, locale, now),
  })];
  if (!draft.date) out.push(s.noDate);
  if (cur !== own) out.push(fill(s.other, { cur }));
  if (draft.tip && !draft.tipIncluded) out.push(fill(s.tip, { tip: money(draft.tip, cur, locale) }));
  if (draft.shaky) out.push(s.shaky);
  if (!draft.catSure) out.push(s.unsureCat);
  out.push(s.ask);
  return out.join(' ');
}
