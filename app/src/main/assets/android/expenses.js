// "Capri, gasté 120 en comida" (1.17.0): her expense book, by voice or in her chat. What you say is understood on the device
// (expenses-core.js), never sent to an AI, and the numbers live only in this app's localStorage «capri.expenses»: no account
// backup, no cloud copy, no server. The same file runs on the phone and on the PC.

import { yesNo } from './phone-act-core.js';
import { parse, readBook, emptyBook, addItem, addLine, askLine, defaultCurrency, money, words_, totals, catName } from './expenses-core.js';

const KEY = 'capri.expenses';
let pendingReset = 0; // until when a "¿borro todo?" waits for its "sí"

const load = () => { try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); } };
const save = (book) => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ } };
const place = () => { try { return navigator.language || ''; } catch { return ''; } };
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

/** The person's currency and locale for the book (receipt.js asks for them before it proposes anything). */
export function bookFacts(lang) {
  const book = load();
  return { own: book.currency || defaultCurrency(place(), lang), locale: place() || lang, limit: book.limit };
}

/**
 * A receipt the person confirmed (receipt.js): { amount, currency, cat, shop, at }. Saved in the same book as the spoken expenses (never the photo),
 * with the same limit warnings. Returns her line.
 */
export function addReceipt(item, lang) {
  const book = load();
  const { own, locale } = bookFacts(lang);
  const before = askLineTotal(book, own);
  const at = Number.isFinite(item.at) && item.at > 0 ? item.at : Date.now();
  const next = addItem(book, { amount: item.amount, currency: item.currency, cat: item.cat, shop: item.shop }, at);
  save(next);
  return addLine(lang, locale, next, own, { amount: item.amount, currency: item.currency, cat: item.cat }, before);
}

/** What she does for an expense sentence, or null when it is anything else: { line, face }. Called from extraAsk (asks.js). */
export function expenseAsk(text, lang) {
  const did = expenseTurn(text, lang);
  return did && { ...did, private: true }; // private: kept only in this device's chat history, never in the account copy or her AI's context
}

function expenseTurn(text, lang) {
  const said = String(text || '').trim();
  if (!said) return null;
  const s = words_(lang);
  if (pendingReset) {
    const waiting = pendingReset;
    pendingReset = 0;
    if (Date.now() < waiting) {
      const a = yesNo(said);
      if (a === 'yes') { const b = load(); save({ ...b, items: [] }); return { line: s.resetDone, face: 'smug' }; }
      if (a === 'no') return { line: s.resetNo, face: 'aside' };
    }
  }
  const book = load();
  const locale = place() || lang;
  const own = book.currency || defaultCurrency(place(), lang);
  const want = parse(said, own);
  if (!want) return null;
  switch (want.kind) {
    case 'add': {
      const before = askLineTotal(book, own);
      const next = addItem(book, want);
      save(next);
      return { line: addLine(lang, locale, next, own, want, before), face: 'smug' };
    }
    case 'ask':
      return { line: askLine(lang, locale, book, own, want), face: 'smug' };
    case 'limit':
      save({ ...book, limit: want.amount });
      return { line: fill(s.limitSet, { money: money(want.amount, own, locale) }), face: 'smug' };
    case 'nolimit':
      if (!book.limit) return { line: s.limitNone, face: 'aside' };
      save({ ...book, limit: null });
      return { line: s.limitOff, face: 'smug' };
    case 'undo': {
      const last = book.items[book.items.length - 1];
      if (!last) return { line: s.undoNone, face: 'aside' };
      save({ ...book, items: book.items.slice(0, -1) });
      return { line: askUndo(lang, locale, last), face: 'smug' };
    }
    case 'reset':
      if (!book.items.length) return { line: s.undoNone, face: 'aside' };
      pendingReset = Date.now() + 60_000;
      return { line: s.resetAsk, face: 'look' };
    case 'currency':
      save({ ...book, currency: want.currency });
      return { line: fill(s.currency, { cur: want.currency }), face: 'smug' };
    default:
      return null;
  }
}


const askLineTotal = (book, own) => totals(book, own, 'month').total;
const askUndo = (lang, locale, last) => fill(words_(lang).undo, { money: money(last.a, last.c, locale), cat: catName(lang, last.k) });
