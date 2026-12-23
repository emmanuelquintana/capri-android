// "Tomé un vaso de agua" (1.17.0, Emma: «hábitos con rachas»): your habits, counted on this phone (localStorage capri.habits).
// What you say is understood here (habits-words.js), never sent to an AI, and every line it answers comes back private: kept in
// this device's chat history only, never in her AI's context nor in the account copy. The rules are in habits-core.js; the page
// to see and edit them is habits.html. It is a help to keep your own count, not a medical device: it never gives health advice.
import { readBook, emptyBook, makeHabit, logHabit, undoLast, summary, countOn, metOn, dayKey, TEMPLATES, MAX_HABITS, MAX_NAME } from './habits-core.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock
import { parse, lineCreated, lineLog, lineAsk, lineNone, lineDeleteAsk, lineDeleted, lineUndo, lineOfferCreate, lineMax, lineExists } from './habits-words.js';
import { yesNo } from './phone-act-core.js';

export const KEY = 'capri.habits';
const PENDING_MS = 45000;
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

// the names and units the templates start with, in her 9 languages (the name is kept as the habit's name)
export const TEMPLATE_TEXT = {
  water: { name: { es: 'Agua', en: 'Water', fr: 'Eau', pt: 'Água', ru: 'Вода', vi: 'Nước', ja: '水', de: 'Wasser', it: 'Acqua' }, unit: { es: 'vasos', en: 'glasses', fr: 'verres', pt: 'copos', ru: 'стаканов', vi: 'ly', ja: '杯', de: 'Gläser', it: 'bicchieri' } },
  exercise: { name: { es: 'Ejercicio', en: 'Exercise', fr: 'Sport', pt: 'Exercício', ru: 'Спорт', vi: 'Tập luyện', ja: '運動', de: 'Sport', it: 'Esercizio' }, unit: {} },
  reading: { name: { es: 'Lectura', en: 'Reading', fr: 'Lecture', pt: 'Leitura', ru: 'Чтение', vi: 'Đọc sách', ja: '読書', de: 'Lesen', it: 'Lettura' }, unit: {} },
};
// the two short answers to a «no» that the words file does not have (asked to delete, or to add a template)
const SEEN_KEY = 'capri.habits.seen'; // notification taps already counted
const CONFIRM = {
  kept: { es: 'Vale, lo dejo.', en: 'Okay, I’ll keep it.', fr: 'D’accord, je le garde.', pt: 'Certo, eu deixo.', ru: 'Ладно, оставлю.', vi: 'Được, mình giữ nó.', ja: 'うん、そのままにしておくね。', de: 'Okay, ich behalte es.', it: 'Va bene, lo tengo.' },
  skipped: { es: 'Vale, no lo creo.', en: 'Okay, I won’t make it.', fr: 'D’accord, je ne le crée pas.', pt: 'Certo, não vou criar.', ru: 'Ладно, не буду создавать.', vi: 'Được, mình không tạo nữa.', ja: 'うん、作らないでおくね。', de: 'Okay, ich lege es nicht an.', it: 'Va bene, non lo creo.' },
};

const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const templateName = (key, lang) => TEMPLATE_TEXT[key]?.name[lang] || TEMPLATE_TEXT[key]?.name.en || key;
export const unitFor = (key, lang) => TEMPLATE_TEXT[key]?.unit[lang] || TEMPLATE_TEXT[key]?.unit.en || '';

/** The book as kept (a damaged or missing one reads as empty). */
export function loadBook() {
  try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
}
export function saveBook(book) {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or private: it is simply not kept */ }
}
const withHabit = (book, next) => ({ ...book, habits: book.habits.map((h) => (h.id === next.id ? next : h)) });

/**
 * deps: lang() → her language. Returns what she does for a habit sentence: ask(text), logFromReminder(id), match(text), list().
 * Called from asks.js (extraAsk) and from reminders.js (a reminder that names a habit).
 */
export function habits({ lang }) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  let pending = null; // { kind:'delete', id, name, until } | { kind:'offer', key, add, until }

  // a habit with its count of today changed: the book is saved and the habit returned
  function bump(h, add, now) {
    const after = logHabit(h, add, now);
    saveBook(withHabit(loadBook(), after));
    return after;
  }

  function create(book, p, l, now) {
    const tpl = p.key ? TEMPLATES[p.key] : null;
    const kind = tpl?.kind ?? (Number(p.goal) > 1 || p.unit ? 'count' : 'check');
    const goal = kind === 'check' ? 1 : (Number(p.goal) || tpl?.goal || 8);
    const name = String(p.name || (p.key ? templateName(p.key, l) : '')).trim().slice(0, MAX_NAME);
    const habit = makeHabit({ name, key: p.key || '', kind, goal, unit: kind === 'count' ? String(p.unit || unitFor(p.key, l) || '') : '', days: p.days ?? null }, now);
    saveBook({ ...book, habits: [...book.habits, habit] });
    return habit;
  }

  function undoTarget(book, text, now) {
    const today = dayKey(now);
    const named = (h) => fold(h.name) && fold(text).includes(fold(h.name)) && countOn(h, today) > 0;
    return book.habits.find(named) || [...book.habits].reverse().find((h) => countOn(h, today) > 0) || null;
  }

  function answerPending(text, l, now) {
    const p = pending;
    pending = null;
    if (Date.now() > p.until) return undefined;
    const yn = yesNo(text);
    if (yn === null) return undefined; // something else was said: the pending question is dropped and the sentence is read anew
    if (p.kind === 'delete') {
      if (yn === 'no') return { line: CONFIRM.kept[l], face: 'smug' };
      const book = loadBook();
      saveBook({ ...book, habits: book.habits.filter((h) => h.id !== p.id) });
      return { line: lineDeleted(l, p.name), face: 'smug' };
    }
    // offer: "¿lo creo?" after «tomé agua» with no such habit yet
    if (yn === 'no') return { line: CONFIRM.skipped[l], face: 'smug' };
    const book = loadBook();
    if (book.habits.length >= MAX_HABITS) return { line: lineMax(l), face: 'aside' };
    const habit = create(book, { key: p.key }, l, now);
    const after = bump(habit, p.add, now);
    return { line: lineLog(l, habit, after, now), face: metOn(after, dayKey(now)) ? 'laugh' : 'smug' };
  }

  return {
    /** What she says to a habit sentence: { line, face, private:true }, or null when it is anything else. */
    ask(said) {
      const text = String(said || '').trim();
      if (!text || text.split(/\s+/).length > 30) return null;
      const l = L();
      const now = Date.now();
      if (pending) {
        const answered = answerPending(text, l, now);
        if (answered) return { ...answered, private: true };
      }
      const book = loadBook();
      const p = parse(text, book.habits, l);
      if (!p) return null;
      const did = (line, face = 'smug') => ({ line, face, private: true });
      switch (p.kind) {
        case 'create': {
          if (book.habits.length >= MAX_HABITS) return did(lineMax(l), 'aside');
          const same = book.habits.find((h) => fold(h.name) === fold(p.name || templateName(p.key, l)));
          if (same) return did(lineExists(l, same.name), 'aside');
          return did(lineCreated(l, create(book, p, l, now)), 'laugh');
        }
        case 'log': {
          if (p.id == null) {
            if (!p.key) return did(lineNone(l), 'aside');
            if (book.habits.length >= MAX_HABITS) return did(lineMax(l), 'aside');
            pending = { kind: 'offer', key: p.key, add: p.add || 1, until: now + PENDING_MS };
            return did(lineOfferCreate(l, p.key), 'look');
          }
          const h = book.habits.find((x) => x.id === p.id);
          if (!h) return did(lineNone(l), 'aside');
          const after = bump(h, p.add || 1, now);
          return did(lineLog(l, h, after, now), metOn(after, dayKey(now)) ? 'laugh' : 'smug');
        }
        case 'ask': {
          if (!book.habits.length) return did(lineNone(l), 'aside');
          const all = summary(book, now);
          return did(lineAsk(l, p.id ? all.filter((s) => s.id === p.id) : all), 'smug');
        }
        case 'delete': {
          const h = book.habits.find((x) => x.id === p.id);
          if (!h) return did(lineNone(l), 'aside');
          pending = { kind: 'delete', id: h.id, name: h.name, until: now + PENDING_MS };
          return did(lineDeleteAsk(l, h.name), 'look');
        }
        case 'undo': {
          const h = undoTarget(book, text, now);
          if (!h) return did(lineNone(l), 'aside');
          const after = undoLast(h, now);
          saveBook(withHabit(book, after));
          return did(lineUndo(l, after.name), 'smug');
        }
        default:
          return null;
      }
    },

    /** A reminder of a habit was done («ya lo hice»): the habit counts it too. Her line goes to her panel, not to the chat. */
    logFromReminder(id) {
      if (lockedLine()) return null; // (1.17) the app is locked: no streak shown or counted until it's opened
      const h = loadBook().habits.find((x) => x.id === id);
      if (!h) return null;
      const now = Date.now();
      const after = bump(h, 1, now);
      const face = metOn(after, dayKey(now)) ? 'laugh' : 'smug';
      const line = lineLog(L(), h, after, now);
      try { window.dev?.panel?.say({ kind: 'info', face, line, hold: 5000 }); } catch { /* no panel here: the line is only returned */ }
      return line;
    },

    /**
     * «Ya lo hice» tapped on the notification (Agenda.kt cannot touch this page's storage): it leaves { h: habit id, k: unique key }
     * in the config's `habitsDone`. Each key counts once, ever (the last 60 are remembered), then the list is emptied via `clear`.
     */
    drain(list, clear) {
      if (!Array.isArray(list) || !list.length) return 0;
      let seen = [];
      try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); if (!Array.isArray(seen)) seen = []; } catch { seen = []; }
      let n = 0;
      for (const e of list) {
        const key = String(e?.k || '');
        if (!key || seen.includes(key)) continue;
        seen.push(key);
        if (this.logFromReminder(String(e.h))) n++;
      }
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-60))); } catch { /* full: the config list is still emptied */ }
      try { clear?.(); } catch { /* the next config tells her again; the keys keep it from counting twice */ }
      return n;
    },

    /** Does a reminder's text name one of your habits (by its name, or a sentence that logs it)? The habit, or null. */
    match(text) {
      const t = fold(text);
      if (!t) return null;
      const book = loadBook();
      const named = book.habits.find((h) => {
        const n = fold(h.name);
        return n.length >= 3 && new RegExp(`(?<![\\p{L}])${escapeRe(n)}(?![\\p{L}])`, 'u').test(t);
      });
      if (named) return named;
      const p = parse(String(text), book.habits, L());
      return p?.kind === 'log' && p.id != null ? book.habits.find((h) => h.id === p.id) || null : null;
    },

    list() {
      return summary(loadBook(), Date.now());
    },
  };
}
