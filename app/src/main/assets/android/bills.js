// (1.17.0) Fixed payments in her chat and her warnings: the glue around bills-core.js (what she understands, the words, the list).
// The list lives on this device only: localStorage «capri.bills» (the same origin as the bills page), mirrored to the phone's
// native config «bills» so Agenda.kt can warn with the app closed (sync). Nothing here goes to the account copy or to her AI.
// Charged payments go into the expense book (expenses.js addFixed), once per charge day.
import {
  parse, loadList, newBill, findBill, upcoming, dueToLog, warnAt, dayKey, daysUntil, chargesBetween, keyAdd, paysIn,
  addLine, autoLine, listLine, whenLine, removeLine, paidLine, amountLine, leadLine, warnLine, noneLine, unknownLine, fullLine, LINES, MAX_BILLS,
} from './bills-core.js';
import { defaultCurrency } from './expenses-core.js';

export const KEY = 'capri.bills';
const WARNED = 'capri.bills.warned';
const BOOK = 'capri.expenses';
let mirror = null; // set by bills(...): every save is mirrored (sync) so the native side can warn

/** The payments kept on this device (cleaned, at most 60). */
export function loadBills() {
  try { return loadList(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
/** Keeps the list (cleaned) and mirrors it to the phone when the hook is set. */
export function saveBills(list) {
  const clean = loadList(list);
  try { localStorage.setItem(KEY, JSON.stringify(clean)); } catch { /* full or blocked: nothing kept */ }
  try { mirror?.(clean); } catch { /* the mirror is optional */ }
  return clean;
}

const loadWarned = () => { try { const a = JSON.parse(localStorage.getItem(WARNED) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const saveWarned = (a) => { try { localStorage.setItem(WARNED, JSON.stringify(a.slice(-200))); } catch { /* not kept */ } };

/**
 * deps: lang() → her language; notifyHere: true on the PC (the app rings the warnings itself; on the phone Agenda.kt does);
 * sync(list) → the phone's copy (Android: send('bills:sync')); say(line, face) → her line; addExpense(bill, key, lang) → the book's warnings
 * (expenses.js addFixed); notify(title, body) → a system notification (PC); openPage() → the bills page.
 */
export function bills({ lang, notifyHere = false, sync, say, addExpense, notify, openPage }) {
  mirror = (list) => sync?.(list);
  const ln = () => lang() || 'es';
  const loc = () => { try { return navigator.language || ln(); } catch { return ln(); } };
  const tell = (line, face = 'smug') => { try { say?.(line, face); } catch { /* her bubble is optional */ } };
  const own = () => {
    try { const b = JSON.parse(localStorage.getItem(BOOK) || 'null'); if (b?.currency) return b.currency; } catch { /* no book yet */ }
    return defaultCurrency(loc(), ln());
  };
  const put = (list) => saveBills(list);
  // a sentence about a payment she doesn't know: she says so; any other sentence goes on to the rest of her (null)
  const unknown = (done, L, said) => (paysIn(said) ? done(unknownLine(L), 'aside') : null);
  const replaceBill = (bills, id, fields) => bills.map((x) => (x.id === id ? { ...x, ...fields } : x));

  /** The charge day nearest today within the window (three days back, the lead ahead), or null. */
  function nearestCharge(b, nowMs) {
    const today = dayKey(nowMs);
    const cands = chargesBetween(b.rep, keyAdd(today, -3), keyAdd(today, b.lead), 10);
    if (!cands.length) return null;
    return cands.reduce((best, k) => (Math.abs(daysUntil(k, nowMs)) < Math.abs(daysUntil(best, nowMs)) ? k : best));
  }

  return {
    /** What she does for this sentence: { line, face, private: true }, or null when it is not about fixed payments. */
    ask(text) {
      const said = String(text || '').trim();
      if (!said) return null;
      const now = Date.now();
      const want = parse(said, own(), now);
      if (!want) return null;
      const bills = loadBills();
      const L = ln(), where = loc();
      const done = (line, face = 'smug') => ({ line, face, private: true });
      switch (want.kind) {
        case 'open':
          try { openPage?.(); } catch { /* the page is optional */ }
          return done(listLine(bills, now, 'all', L, where, own()));
        case 'list':
          return done(listLine(bills, now, want.scope, L, where, own()));
        case 'add': {
          if (bills.length >= MAX_BILLS) return done(fullLine(L, MAX_BILLS), 'aside');
          const b = newBill({
            name: want.name || LINES[L]?.defaultName || LINES.en.defaultName, amount: want.amount, cur: want.currency, cat: want.cat, rep: want.rep, lead: want.lead ?? 1,
          }, now);
          if (!b) return null;
          put([...bills, b]);
          return done(addLine(b, L, where), 'laugh');
        }
        case 'when': {
          const b = findBill(bills, want.name);
          if (!b) return unknown(done, L, said);
          return done(whenLine(b, now, L, where));
        }
        case 'remove': {
          const b = findBill(bills, want.name);
          if (!b) return unknown(done, L, said);
          put(bills.filter((x) => x.id !== b.id));
          return done(removeLine(b, L), 'smug');
        }
        case 'paid': {
          const b = findBill(bills, want.name);
          if (!b) return null; // not a fixed payment: the expense book may have it («pagué 200 de luz»)
          const key = nearestCharge(b, now);
          if (!key) return done(whenLine(b, now, L, where));
          let logged = b.logged;
          let warns = [];
          if (b.logged < key && b.amount > 0) { warns = addExpense?.(b, key, L) || []; logged = key; } // once, so the budgets are exact
          put(replaceBill(bills, b.id, { paidFor: key, logged }));
          return done([paidLine(b, L), ...warns].join(' '));
        }
        case 'amount': {
          const b = findBill(bills, want.name);
          if (!b) return unknown(done, L, said);
          put(replaceBill(bills, b.id, { amount: want.amount }));
          return done(amountLine({ ...b, amount: want.amount }, L, where));
        }
        case 'lead': {
          if (want.name === null) {
            if (!bills.length) return done(noneLine(L));
            put(bills.map((x) => ({ ...x, lead: want.days })));
            return done(leadLine(null, want.days, L));
          }
          const b = findBill(bills, want.name);
          if (!b) return unknown(done, L, said);
          put(replaceBill(bills, b.id, { lead: want.days }));
          return done(leadLine(b.name, want.days, L));
        }
        default:
          return null;
      }
    },

    /** Opens the bills page (the chat's «abre mis pagos fijos» does too). */
    open() { try { openPage?.(); } catch { /* optional */ } },

    /** Writes the list to the phone now (at start): the native warnings need it even when the page never opened. */
    mirrorNow() { try { sync?.(loadBills()); } catch { /* optional */ } },

    /**
     * Adds the charges that are due and not yet in the book, once each (idempotent), and says them as one line.
     * Returns { n, line } (n = charges added).
     */
    reconcile(now = Date.now()) {
      const bills = loadBills();
      const due = dueToLog(bills, now);
      if (!due.length) return { n: 0, line: null };
      const L = ln(), where = loc();
      const lines = [];
      let next = bills;
      for (const { bill, key } of due) {
        const warns = addExpense?.(bill, key, L) || [];
        if (lines.length < 3) lines.push([autoLine(bill, L, where), ...warns].join(' '));
        next = replaceBill(next, bill.id, { logged: key });
      }
      put(next);
      const line = lines.join(' ');
      tell(line, 'smug');
      return { n: due.length, line };
    },

    /**
     * PC only (notifyHere): warns once per charge, from the warning time until the charge day ends. Remembers the last 200.
     * Returns the warnings given now: [{ bill, key, line }].
     */
    tick(now = Date.now()) {
      if (!notifyHere) return [];
      const bills = loadBills();
      const warned = loadWarned();
      const L = ln(), where = loc();
      const out = [];
      for (const { bill, key, left } of upcoming(bills, now, 15)) {
        const tag = `${bill.id}:${key}`;
        if (warned.includes(tag) || now < warnAt(bill, key) || dayKey(now) > key) continue;
        if (dayKey(bill.since) === key) continue; // created on its charge day: her answer already said it
        const line = warnLine(bill, left, L, where);
        warned.push(tag);
        out.push({ bill, key, line });
        tell(line, 'look');
        try { notify?.(LINES[L]?.title || LINES.en.title, line); } catch { /* the notification is optional */ }
      }
      if (out.length) saveWarned(warned);
      return out;
    },
  };
}

