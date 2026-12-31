// «Cuidar mi dinero y mis papeles» (1.18, Emma ideas 4, 5 y 6): warranties and expiries, subscriptions you may not use any more,
// and savings goals, by voice or in her chat. What you say is understood here (care-core.js), never sent to an AI. Everything is kept
// on this device only (localStorage «capri.care»): not in the account copy, not in her AI's context (every line she says is private).
// She never reads your bank: subscriptions come from the expense book you keep with her (expenses.js) and your fixed payments (bills.js).
// Warnings are ordinary reminders (window.dev.reminders) tagged `mc`, kept in step by reconcile(): 30, 7 and 1 days before a warranty
// ends, one every Monday per open goal (said fresh), and one the day before a subscription you said you no longer use charges again.
import { yesNo } from './phone-act-core.js';
import { lockedLine } from './lock.js';
import { loadBook as loadExpenses, bookFacts } from './expenses.js';
import { loadBills } from './bills.js';
import { money } from './expenses-core.js';
import { getPhoto, putPhoto, delPhoto, shrink } from './care-photo.js'; // (1.18) the photo of a warranty: this device only
import { dayKey, keyToDate, keyAdd, daysUntil } from './bills-core.js';
import {
  parseWarranty, parseGoal, parseSubs, parsePhoto, mentionsWarranty, readBook, emptyBook, addWarranty, addGoal, moveGoal, findByName, openGoals, detectSubs, nextToAsk, nameKey,
  lines, fill, addedLine, warnLine, listWarrantyLines, subsList, subAsk, subStopLine, goalAddedLine, goalSavedLine, goalTookLine, goalListLine, goalWeeklyLine,
  MAX_WARR, MAX_GOALS,
} from './care-core.js';

export const KEY = 'capri.care';
const PENDING_MS = 60000;
const SUB_GAP = 7 * 86400000; // she asks about a subscription at most once a week
const WARN_DAYS = [30, 7, 1];
// «abre mis metas», «open my warranties»: the page (care.html)
const OPEN = /^(?:abre|abrir|open|ouvre|abra|abrir|[öo]ffne|apri|открой|開いて|mở)\s+(?:mis |mi |my |mes |meus |minhas |meine |le mie |мои |tus )?(?:metas|garant|suscrip|goals|warrant|subscri|objectif|abonn|assinat|ziel|abo|obiettiv|abbon|цели|гарант|подпис|cuidar)/iu;
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

export const loadCare = () => { try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); } };
export const saveCare = (book) => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ } };

const place = () => { try { return navigator.language || ''; } catch { return ''; } };
/** The subscriptions she sees now (the page shows the same list). */
export function subsNow(book = loadCare(), now = Date.now()) {
  let items = [];
  try { items = loadExpenses().items; } catch { /* no expense book yet */ }
  let bills = [];
  try { bills = loadBills(); } catch { /* no payments yet */ }
  return detectSubs(items, bills, book.subs, now);
}
const atTen = (key) => { const d = keyToDate(key); d.setHours(10, 0, 0, 0); return d.getTime(); };
/** The next Monday strictly after `now`, at 10:00 (today if it is Monday before ten). */
export function nextMonday(now) {
  const d = new Date(now);
  d.setHours(10, 0, 0, 0);
  const add = (1 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + add);
  if (d.getTime() <= now) d.setDate(d.getDate() + 7);
  return d.getTime();
}

/**
 * deps: lang() → her language; say(line, face) → her bubble; openPage() → opens the care page.
 * Returns { ask(text), reconcile(now), open(), data() }.
 */
export function care({ lang, say, openPage }) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  let pending = null; // { key (the subscription), until }
  let photoFor = null; // { id (the warranty), until }: the next picture she is sent is its photo
  const reminders = () => (window.dev?.reminders && Array.isArray(window.dev.reminders.list) ? window.dev.reminders : null);
  const tell = (line, face = 'smug') => { try { say?.(line, face); } catch { /* her bubble is optional */ } };
  const done = (line, face = 'smug') => ({ line, face, private: true });

  // ---- reminders
  function sync(want, rem) {
    const have = rem.list.filter((r) => typeof r.mc === 'string');
    const keep = new Set(want.map((w) => w.mc));
    for (const r of have) if (!keep.has(r.mc)) rem.remove(r.id);
    for (const w of want) {
      const cur = have.find((r) => r.mc === w.mc);
      if (!cur) rem.add(w.at, w.text, { mc: w.mc });
      else if (cur.text !== w.text || Math.abs(cur.at - w.at) > 60000) rem.edit(cur.id, { at: w.at, text: w.text });
    }
  }
  function reconcile(now = Date.now()) {
    const rem = reminders();
    if (!rem) return;
    const l = L(), locale = place() || l;
    const book = loadCare();
    const want = [];
    const today = dayKey(now);
    for (const x of book.warr) {
      for (const d of WARN_DAYS) {
        const day = keyAdd(x.exp, -d);
        if (day >= today && atTen(day) > now) want.push({ mc: `w:${x.id}:${d}`, at: atTen(day), text: warnLine({ ...x }, l, locale, atTen(day)) });
      }
    }
    for (const g of openGoals(book)) want.push({ mc: `g:${g.id}`, at: nextMonday(now), text: goalWeeklyLine(g, l, locale, nextMonday(now)) });
    for (const [key, v] of Object.entries(book.subs)) {
      if (v.state !== 'stop') continue;
      const s = subsNow(book, now).find((x) => x.key === key);
      if (s?.next && keyAdd(s.next, -1) >= today && atTen(keyAdd(s.next, -1)) > now) want.push({ mc: `s:${key}`, at: atTen(keyAdd(s.next, -1)), text: fill(lines(l).sRemindText, { name: s.name }) });
    }
    sync(want, rem);
    // once a week, when the app is open: «Netflix te cobra… ¿lo sigues usando?»
    try {
      if (!document.hidden && !pending && now - book.lastSubsAsk > SUB_GAP && !lockedLine()) {
        const s = nextToAsk(subsNow(book, now), book.asked, now);
        if (s) {
          pending = { key: s.key, until: now + 10 * 60000 };
          saveCare({ ...book, lastSubsAsk: now, asked: { ...book.asked, [s.key]: now } });
          tell(subAsk(s, l, locale), 'look');
        }
      }
    } catch { /* the question is optional */ }
  }

  // ---- subscriptions
  function setSub(book, s, state, now) {
    const next = { ...book, subs: { ...book.subs, [s.key]: { state, t: now } } };
    saveCare(next);
    return next;
  }
  function answerSub(state, s, now) {
    const l = L(), locale = place() || l;
    const book = setSub(loadCare(), s, state, now);
    if (state === 'keep') return done(fill(lines(l).sKept, { name: s.name }), 'smug');
    reconcile(now); // the reminder before the next charge
    const remind = s.next && keyAdd(s.next, -1) >= dayKey(now) ? keyAdd(s.next, -1) : 0;
    return done(subStopLine({ ...s, state }, l, locale, remind), 'smug');
  }
  function subAsks(p, now) {
    const l = L(), locale = place() || l;
    const book = loadCare();
    const list = subsNow(book, now);
    if (p.kind === 'list') {
      const { own } = bookFacts(l);
      let line = subsList(list, l, locale, own);
      const s = nextToAsk(list, book.asked, now);
      if (s) {
        pending = { key: s.key, until: now + PENDING_MS * 2 };
        saveCare({ ...book, asked: { ...book.asked, [s.key]: now } });
        line += ` ${subAsk(s, l, locale)}`;
      }
      return done(line, list.length ? 'smug' : 'aside');
    }
    const s = findByName(list.map((x) => ({ ...x, name: x.name })), p.name);
    if (!s) return null; // not one of her subscriptions: the sentence is somebody else's («no uso mi bici»)
    if (p.kind === 'keep') return answerSub('keep', s, now);
    if (p.kind === 'stop') return answerSub('stop', s, now);
    const next = setSub(book, s, 'cancelled', now);
    reconcile(now);
    return done(fill(lines(l).sCancelled, { name: s.name, year: money(Math.round(s.amount * (s.every === 'year' ? 1 : 12) * 100) / 100, s.cur, locale) }), 'laugh');
  }

  // ---- warranties
  function warrantyAsks(p, now) {
    const l = L(), locale = place() || l;
    const t = lines(l);
    const book = loadCare();
    switch (p.kind) {
      case 'list': return done(listWarrantyLines(book, l, locale, p.soon, now), book.warr.length ? 'smug' : 'aside');
      case 'needDate': return done(fill(t.wNeedDate, { name: p.name }), 'aside');
      case 'needName': return done(t.wNeedName, 'aside');
      case 'remove': {
        const x = findByName(book.warr, p.name);
        if (!x) return done(fill(t.wUnknown, { name: p.name }), 'aside');
        saveCare({ ...book, warr: book.warr.filter((y) => y.id !== x.id) });
        if (x.photo) delPhoto(x.id);
        reconcile(now);
        return done(fill(t.wRemoved, { name: x.name }), 'smug');
      }
      case 'add': {
        if (book.warr.length >= MAX_WARR && !findByName(book.warr, p.name)) return done(fill(t.wFull, { n: MAX_WARR }), 'aside');
        const r = addWarranty(book, p, now);
        if (!r.item) return null;
        saveCare(r.book);
        reconcile(now);
        photoFor = { id: r.item.id, until: now + 3 * 60000 };
        return done(`${addedLine(r.item, r.updated, l, locale, now)}${r.item.photo ? '' : ` ${t.wPhotoAsk}`}`, 'laugh');
      }
      default: return null;
    }
  }

  // ---- goals
  function goalFor(book, name) {
    const open = openGoals(book);
    if (name) return { goal: findByName(open, name), named: true };
    return { goal: open.length === 1 ? open[0] : null, named: false, many: open.length };
  }
  function goalAsks(p, now) {
    const l = L(), locale = place() || l;
    const t = lines(l);
    const book = loadCare();
    const open = openGoals(book);
    switch (p.kind) {
      case 'list': return done(goalListLine(book, l, locale, now), open.length ? 'smug' : 'aside');
      case 'add': {
        const dupe = findByName(open, p.name);
        if (!dupe && book.goals.length >= MAX_GOALS) return done(fill(t.gFull, { n: MAX_GOALS }), 'aside');
        const r = addGoal(book, p, now);
        if (!r.item) return null;
        saveCare(r.book);
        reconcile(now);
        return done(goalAddedLine(r.item, r.updated, l, locale, now), 'laugh');
      }
      case 'remove': {
        const { goal, named } = goalFor(book, p.name);
        if (!goal) return done(named ? t.gUnknown : fill(t.gWhich, { names: open.map((g) => g.name).join(', ') || '—' }), 'aside');
        saveCare({ ...book, goals: book.goals.filter((g) => g.id !== goal.id) });
        reconcile(now);
        return done(fill(t.gRemoved, { name: goal.name }), 'smug');
      }
      case 'progress': {
        if (!open.length) return done(t.gNone, 'aside');
        const { goal, named, many } = goalFor(book, p.name);
        if (!goal && named) return done(t.gUnknown, 'aside');
        if (!goal && many > 1) return done(goalListLine(book, l, locale, now), 'smug');
        return done(goalSavedLine(goal, l, locale, now), 'smug');
      }
      case 'save':
      case 'take': {
        if (!open.length) return null; // «guardé 200 en el cajón» with no goals is not about goals
        const { goal, named, many } = goalFor(book, p.name);
        if (!goal) return done(named ? t.gUnknown : fill(t.gWhich, { names: open.map((g) => g.name).join(', ') }), 'aside');
        const moved = moveGoal(book, goal.id, p.kind === 'save' ? p.amount : -p.amount, now);
        saveCare(moved.book);
        reconcile(now);
        if (p.kind === 'take') return done(goalTookLine(moved.item, p.amount, l, locale), 'aside');
        return done(goalSavedLine(moved.item, l, locale, now), moved.justDone ? 'laugh' : 'smug');
      }
      default: return null;
    }
  }

  return {
    /** What she does for this sentence: { line, face, private: true }, or null when it is not about money care. */
    ask(text) {
      const said = String(text || '').trim();
      if (!said) return null;
      const now = Date.now();
      const l = L();
      if (pending && now > pending.until) pending = null;
      if (pending) {
        const yn = yesNo(said);
        if (yn) {
          const s = subsNow(loadCare(), now).find((x) => x.key === pending.key);
          pending = null;
          if (s) return answerYesNo(yn, s, now);
        }
      }
      const pn = parsePhoto(said, l);
      if (pn) {
        const t = lines(l);
        const x = findByName(loadCare().warr, pn);
        if (!x) return done(fill(t.wPhotoNone, { name: pn }), 'aside');
        photoFor = { id: x.id, until: now + 10 * 60000 };
        return done(t.wPhotoAsk, 'look');
      }
      if (OPEN.test(said)) { this.open(); return done(lines(l).title, 'smug'); }
      const sub = parseSubs(said, l);
      if (sub) { const r = lockedLine() ? done(lockedLine(), 'aside') : subAsks(sub, now); if (r) return r; }
      const warr = parseWarranty(said, l, now);
      if (warr) return lockedLine() ? done(lockedLine(), 'aside') : warrantyAsks(warr, now);
      const own = bookFacts(l).own;
      const goal = parseGoal(said, l, now, own);
      if (goal) {
        if (lockedLine()) return done(lockedLine(), 'aside');
        return goalAsks(goal, now);
      }
      return null;
    },
    reconcile,
    /** true when a picture that arrives now is a warranty's photo: she just asked for it, or the words name a warranty. */
    wantsPhoto(text = '') {
      const now = Date.now();
      if (photoFor && now > photoFor.until) photoFor = null;
      if (photoFor) return true;
      if (!mentionsWarranty(text, L())) return false;
      const book = loadCare();
      const x = book.warr.find((w) => nameKey(text).includes(nameKey(w.name)));
      if (x) { photoFor = { id: x.id, until: now + 10 * 60000 }; return true; }
      return false;
    },
    /** The picture (base64 or data URL) goes with the warranty it is for: { line, face, private: true }. */
    async attachPhoto(image) {
      const t = lines(L());
      const target = photoFor;
      photoFor = null;
      if (lockedLine()) return done(lockedLine(), 'aside');
      if (!target) return done(t.wPhotoWhich, 'aside');
      const book = loadCare();
      const x = book.warr.find((w) => w.id === target.id);
      if (!x) return done(t.wPhotoWhich, 'aside');
      const data = await shrink(image);
      if (!data || !(await putPhoto(x.id, data))) return done(t.wPhotoFail, 'aside');
      saveCare({ ...book, warr: book.warr.map((w) => (w.id === x.id ? { ...w, photo: true } : w)) });
      return done(fill(t.wPhotoSaved, { name: x.name }), 'laugh');
    },
    open() { try { openPage?.(); } catch { /* optional */ } },
  };

  function answerYesNo(yn, s, now) { return answerSub(yn === 'yes' ? 'keep' : 'stop', s, now); }
}
