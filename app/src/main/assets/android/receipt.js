// «Foto del ticket» (1.17.0): a receipt photo (shared with her, or sent with the chat's 📎 and the word «ticket») is read ON THE DEVICE by its own
// text reader (Android: ML Kit through Play services, the model is not in the app; PC: Windows' own reader or Tesseract if installed), turned into a
// proposal (receipt-core.js) and written in the expense book (expenses.js) only after the person says yes or corrects it.
//   · If the device can't read it, her AI that sees pictures could, but then the photo leaves for that service: she asks each time and says so.
//   · The photo and its text are never kept: they live in this page's memory while she asks, and ten minutes at most.
//   · Everything she says here is private (never her AI's context, never the account copy), like the rest of the expense book.
// Used by: share.js (the photo arrives: receiptPhoto) and asks.js (what the person answers: receiptAsk).

import { yesNo } from './phone-act-core.js';
import { amountIn, categoriesIn, currenciesIn } from './expenses-core.js';
import { addReceipt, bookFacts } from './expenses.js';
import { asksForReceipt, datesIn, monthFirst, nextQuestion, proposalLine, readReceipt, receiptWords, rowsOf, sameAmount } from './receipt-core.js';

const TTL = 10 * 60 * 1000;
let pending = null; // { stage: 'consent' | 'ask' | 'confirm', draft?, q?, image?, until }

// the two things outside this file: the device's reader and her AI; tests put their own (useReaders)
const readers = {
  ocr: async (image) => (await import('./native.js')).call('receipt:ocr', { image }),
  ai: async (image) => {
    const host = window.host;
    const res = await host.lookSay({
      id: host.lookPut(image),
      persona: 'You transcribe receipts exactly as printed.',
      history: [],
      prompt: 'Transcribe ALL the text printed on this receipt exactly as it appears, one line per printed row, keeping each price on the same row as its description. Do not translate, do not add comments, do not correct or calculate anything. If there is no readable text, answer exactly NO_TEXT.',
    });
    return res?.ok ? String(res.text || '') : null;
  },
};
/** For tests: replace the device's reader and her AI. */
export const useReaders = (r) => Object.assign(readers, r);
export const resetReceipt = () => { pending = null; };

const out = (line, face = 'smug', extra = {}) => ({ line, face, private: true, ...extra });
const live = () => {
  if (pending && Date.now() > pending.until) pending = null;
  return pending;
};

// ---- the photo arrives
/**
 * A receipt photo: { image (base64 JPEG), lang }. Returns her first line: the proposal, a question, or why she can't read it. Nothing is saved.
 */
export async function receiptPhoto({ image, lang }) {
  const s = receiptWords(lang);
  let boxes = null;
  try {
    const got = await readers.ocr(image);
    if (got?.ok && Array.isArray(got.boxes)) boxes = got.boxes;
    else if (got?.ok && typeof got.text === 'string') boxes = got.text;
    else if (got?.code !== 'unavailable') return out(s.unreadable, 'aside'); // the reader worked or failed by itself: no reason to send the photo anywhere
  } catch {
    boxes = null;
  }
  if (boxes === null) {
    // this device has no reader: only her AI could read it, and the photo would leave: she asks first, each time
    pending = { stage: 'consent', image, until: Date.now() + TTL };
    return out(s.noReader, 'look');
  }
  return begin(boxes, lang);
}

function begin(source, lang) {
  const s = receiptWords(lang);
  const rows = rowsOf(source);
  if (rows.length < 2 || !rows.some((r) => /\d/.test(r))) { pending = null; return out(s.unreadable, 'aside'); }
  const { own, locale } = bookFacts(lang);
  const draft = readReceipt(rows, { own, mdy: monthFirst(locale) });
  pending = { stage: 'ask', draft, until: Date.now() + TTL };
  return advance(lang);
}

// the next unclear thing, or the proposal waiting for her yes
function advance(lang) {
  const { own, locale } = bookFacts(lang);
  const q = nextQuestion(pending.draft, lang, locale, own);
  pending.until = Date.now() + TTL;
  if (q) { pending.stage = 'ask'; pending.q = q; return out(q.line, 'look'); }
  pending.stage = 'confirm';
  pending.q = null;
  return out(proposalLine(pending.draft, lang, locale, own), 'look');
}

// ---- what the person answers
const CANCEL = /(?:^|[^\p{L}])(?:cancela|cancelar|cancel|olv[ií]dalo|d[eé]jalo|forget it|never ?mind|annule|laisse tomber|cancele|esquece|отмена|отмени|забудь|hủy|bỏ qua|キャンセル|やめて|abbrechen|vergiss es|annulla|lascia stare)(?![\p{L}])/iu;
const YESTERDAY = /(?<![\p{L}])(?:ayer|yesterday|hier|ontem|вчера|hôm qua|gestern|ieri)(?![\p{L}])|昨日|きのう/iu;
const TODAY = /(?<![\p{L}])(?:hoy|today|aujourd'hui|hoje|сегодня|hôm nay|heute|oggi)(?![\p{L}])|今日|きょう/iu;
const OTHER_CAT = /(?<![\p{L}])(?:otros?|other|autre|outros?|прочее|khác|sonstiges|altro)(?![\p{L}])|その他/iu;
const midday = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); d.setHours(12, 0, 0, 0); return d.getTime(); };

// «2», «número 2», «2)»: the person picks from the list she read
const pickIndex = (text, n) => {
  const m = /^\s*(?:n[uú]mero\s*|number\s*|num\.?\s*|#|la\s+|el\s+|option\s*|opci[oó]n\s*)?(\d)\s*[.)]?\s*$/iu.exec(text);
  const i = m ? Number(m[1]) : 0;
  return i >= 1 && i <= n ? i - 1 : -1;
};

/** Her answer to a sentence while a receipt waits, or null when it has nothing to do with it (the question stays for a while). */
export function receiptAsk(text, lang) {
  const said = String(text || '').trim();
  if (!said) return null;
  const p = live();
  if (!p) return asksForReceipt(said) ? out(receiptWords(lang).howTo, 'smug') : null;
  const s = receiptWords(lang);
  const { own, locale } = bookFacts(lang);
  if (CANCEL.test(said)) { pending = null; return out(s.cancel, 'aside'); }
  const answer = yesNo(said);
  if (p.stage === 'consent') {
    if (answer === 'no') { pending = null; return out(s.cancel, 'aside'); }
    if (answer !== 'yes') return null;
    const image = p.image;
    pending = null;
    if (!image) return out(s.noPhoto, 'aside');
    const later = (async () => {
      let text = null;
      try { text = await readers.ai(image); } catch { text = null; }
      if (!text || /^\s*NO_TEXT\s*$/i.test(text)) return `${s.sending} ${text === null ? s.aiFailed : s.unreadable}`;
      const first = begin(text, lang);
      return `${s.sending} ${first.line}`;
    })();
    return out(s.sending, 'look', { later });
  }
  const d = p.draft;
  if (p.stage === 'ask') {
    const q = p.q;
    const idx = pickIndex(said, q.options.length);
    if (q.ask === 'total' || q.ask === 'guess' || q.ask === 'none') {
      if (q.ask === 'guess' && answer === 'yes') d.total = q.options[0];
      else if (q.ask === 'guess' && answer === 'no') { d.guess = null; d.totals = []; }
      else if (idx >= 0 && q.ask === 'total') d.total = q.options[idx];
      else {
        const n = amountIn(said);
        if (!n) return answer === 'no' && q.ask === 'none' ? (pending = null, out(s.cancel, 'aside')) : null;
        d.total = n;
      }
      const cur = currenciesIn(said, own);
      if (cur.size === 1 && d.total !== null) { d.currency = [...cur][0]; d.curOptions = null; }
    } else if (q.ask === 'currency') {
      const cur = currenciesIn(said, own);
      if (idx >= 0) d.currency = q.options[idx];
      else if (cur.size === 1) d.currency = [...cur][0];
      else return null;
      d.curOptions = null;
    } else if (q.ask === 'date') {
      const found = datesIn(said, { mdy: monthFirst(locale) })[0];
      if (idx >= 0) d.date = q.options[idx];
      else if (found && !found.ambiguous) d.date = found.at;
      else if (YESTERDAY.test(said)) d.date = midday(-1);
      else if (TODAY.test(said)) d.date = midday(0);
      else return null;
      d.dateOptions = null;
    }
    if (d.total !== null) d.shaky = false; // she was told, or she asked: the number is theirs now
    return advance(lang);
  }
  // confirm: yes saves; anything that fixes something changes the proposal and she reads it again
  if (answer === 'yes') {
    const at = d.date && !sameDay(d.date, Date.now()) ? d.date : Date.now();
    const line = addReceipt({ amount: d.total, currency: d.currency || own, cat: d.cat, shop: d.shop, at }, lang);
    pending = null;
    return out(`${line} ${s.kept}`, 'smug');
  }
  if (answer === 'no') { pending = null; return out(s.cancel, 'aside'); }
  let changed = false;
  const found = datesIn(said, { mdy: monthFirst(locale) })[0];
  if (found && !found.ambiguous) { d.date = found.at; changed = true; }
  else if (YESTERDAY.test(said)) { d.date = midday(-1); changed = true; }
  else if (TODAY.test(said)) { d.date = midday(0); changed = true; }
  if (!found) { // a date's own numbers are not the amount
    const n = amountIn(said);
    if (n && !sameAmount(n, d.total)) { d.total = n; d.shaky = false; d.tipIncluded = false; changed = true; }
  }
  const cur = currenciesIn(said, own);
  if (cur.size === 1) { d.currency = [...cur][0]; changed = true; }
  const cats = categoriesIn(said);
  if (cats.length === 1) { d.cat = cats[0]; d.catSure = true; changed = true; } // the person named it: no more doubt to say
  else if (OTHER_CAT.test(said)) { d.cat = 'other'; d.catSure = true; changed = true; }
  if (!changed) return null;
  return advance(lang);
}

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
