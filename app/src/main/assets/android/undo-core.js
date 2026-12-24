// "Capri, deshaz" (1.17): the "undo the last thing" request, understood HERE with fixed phrases, never sent to an AI.
// Pure: no DOM, no localStorage, no window, so it runs in Node too (tools/tests/undo-core.test.mjs). undo.js keeps the
// stack in memory and the screens do the actual reverting; this file only decides what was asked and what to answer.
//   wantsUndo(text):              true only when the WHOLE utterance is a bare "undo the last thing" request
//   createStack(opts):            { push(entry), top(), pop(), clear(), size() }: the newest `max` entries, each live `ttlMs`
//   diffParts(before, after):     [{ store, before, after }] for every store whose value changed
//   canRestore(entry, current, skip): 'ok' | 'changed': nothing changed since the entry, so it is safe to put it back
//   kindOf(parts):                the kind of an entry, by priority (bills, calendar, lists, habits, places, routines, expenses, reminders)
//   STORE_IDS / UNDO_LANGS:       the store ids (kind order) and the 9 languages
//   undoneLine / nothingLine / finalLine / changedLine / buttonLabel (lang, ...): her finished lines, in the 9 languages

export const UNDO_LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

export const STORE_IDS = [
  'capri.expenses',
  'capri.lists',
  'capri.calendar',
  'capri.bills',
  'capri.habits',
  'capri.places',
  'capri.routines',
  'reminders',
];

const KIND_OF_STORE = {
  'capri.expenses': 'expenses',
  'capri.lists': 'lists',
  'capri.calendar': 'calendar',
  'capri.bills': 'bills',
  'capri.habits': 'habits',
  'capri.places': 'places',
  'capri.routines': 'routines',
  reminders: 'reminders',
};
const KIND_PRIORITY = ['bills', 'calendar', 'lists', 'habits', 'places', 'routines', 'expenses', 'reminders'];

const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');

// ---------- the request, as it is heard: lowercase, no accents (Latin, Vietnamese đ), no punctuation ----------

/** Characters folded the same way for the phrases below and for what the user says. */
const fold = (raw) =>
  String(raw ?? '')
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/(?<=\p{Script=Latin})\p{M}+/gu, '') // accents on Latin letters only (Cyrillic and kana are left alone)
    .normalize('NFC')
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ') // punctuation, apostrophes and stray marks become spaces
    .replace(/\s+/gu, ' ')
    .trim();

const PREFIX = /^(?:(?:oye|hey) )?capri(?: |$)/u; // "Capri, ..." / "oye Capri ..." / "hey Capri ..."
const SUFFIX = /(?: |^)(?:por favor|please|s il te plait|пожалуйста|lam on|bitte|per favore)$/u; // trailing courtesy
const SUFFIX_JA = /お願い$/u;

/** The utterance without the greeting, the courtesy and the punctuation. */
function normalize(raw) {
  let s = fold(raw);
  s = s.replace(PREFIX, '').trim();
  s = s.replace(SUFFIX, '').trim();
  s = s.replace(SUFFIX_JA, '').trim();
  return s;
}

// the accepted phrase families, written with their accents and folded the same way as the input
const UNDO_PHRASES = [
  // es
  'deshacer', 'deshaz', 'deshazlo', 'deshaz eso', 'deshaz esto', 'deshaz lo último', 'deshaz lo que hiciste',
  'deshaz la última acción', 'deshacer eso', 'deshacer esto', 'deshacer lo último', 'deshacer la última acción',
  // en
  'undo', 'undo that', 'undo it', 'undo this', 'undo the last one', 'undo the last thing', 'undo the last action',
  'take that back', 'revert that',
  // fr (never a bare «annule»)
  'annule ça', 'annule cela', 'annule la dernière action', 'annule le dernier', 'défais ça',
  'défais la dernière action', 'annuler ça',
  // pt
  'desfazer', 'desfaz', 'desfaz isso', 'desfazer isso', 'desfaz o último', 'desfaz a última ação', 'desfazer a última ação',
  // ru
  'отмени', 'отмени это', 'отмени последнее', 'отменить последнее действие', 'отмени последнее действие', 'верни как было',
  // vi
  'hoàn tác', 'hoàn tác đi', 'hoàn tác việc vừa rồi', 'hoàn tác cái đó', 'hoàn tác hành động cuối',
  // ja
  '元に戻して', '元に戻す', 'さっきのを取り消して', '取り消して', '今のを取り消して', '最後の操作を元に戻して',
  // de
  'rückgängig', 'mach das rückgängig', 'mach das letzte rückgängig', 'rückgängig machen', 'mach die letzte aktion rückgängig',
  // it
  'annulla', 'annulla questo', 'annulla quello', "annulla l'ultima azione", 'annulla ultima azione', "annulla l'ultimo",
];
const UNDO_SET = new Set(UNDO_PHRASES.map(normalize));
const MAX_WORDS = 7;

/** True only when the WHOLE utterance is a bare "undo the last thing" request (max 7 words, nothing after the request). */
export function wantsUndo(text) {
  if (typeof text !== 'string') return false;
  const s = normalize(text);
  if (!s || s.split(' ').length > MAX_WORDS) return false;
  return UNDO_SET.has(s);
}

// ---------- the stack ----------

/**
 * The undo stack, kept in memory by undo.js. Newest entries last; only the newest `max` are kept, and an entry older
 * than `ttlMs` is forgotten. `push` assigns `id` and `at`; a `final` entry (a sent mail, a placed call) has no parts.
 */
export function createStack({ max = 20, ttlMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  let entries = [];
  let counter = 0;

  const prune = () => {
    const t = now();
    entries = entries.filter((e) => t - e.at <= ttlMs);
  };

  return {
    push(entry = {}) {
      counter += 1;
      const final = !!entry.final;
      const stored = {
        id: String(counter),
        kind: entry.kind ?? 'other',
        at: now(),
        parts: final ? [] : Array.isArray(entry.parts) ? entry.parts.map((p) => ({ ...p })) : [],
        final,
      };
      entries.push(stored);
      if (entries.length > max) entries = entries.slice(entries.length - max);
      return stored;
    },
    top() {
      prune();
      return entries.length ? entries[entries.length - 1] : null;
    },
    pop() {
      const t = this.top();
      if (t) entries.pop();
      return t;
    },
    clear() {
      entries = [];
    },
    size() {
      prune();
      return entries.length;
    },
  };
}

// ---------- what changed, and whether it can be put back ----------

const val = (v) => (v === undefined ? null : v);

/** The parts that differ between two snapshots of the stores ({ [storeId]: string|null }). */
export function diffParts(before = {}, after = {}) {
  const b = before ?? {};
  const a = after ?? {};
  const keys = [...Object.keys(a), ...Object.keys(b).filter((k) => !(k in a))];
  const parts = [];
  for (const store of keys) {
    const was = val(b[store]);
    const now = val(a[store]);
    if (was !== now) parts.push({ store, before: was, after: now });
  }
  return parts;
}

/**
 * 'ok' when every part (but the skipped stores, reminders by default) still holds the value the action left behind;
 * 'changed' when something was touched after it, so the undo must not overwrite the newer work.
 */
export function canRestore(entry, current = {}, skip = ['reminders']) {
  const cur = current ?? {};
  for (const part of entry?.parts ?? []) {
    if (skip.includes(part.store)) continue;
    if (val(cur[part.store]) !== val(part.after)) return 'changed';
  }
  return 'ok';
}

/** The kind of an entry: the first kind in priority order among its parts, 'other' when none is known. */
export function kindOf(parts = []) {
  const kinds = new Set((Array.isArray(parts) ? parts : []).map((p) => KIND_OF_STORE[p?.store]).filter(Boolean));
  return KIND_PRIORITY.find((k) => kinds.has(k)) ?? 'other';
}

// ---------- her lines, in the 9 languages ----------

const LINES = {
  es: {
    undone: 'Listo, deshice lo último en {what}.',
    generic: 'Listo, deshice lo último.',
    nothing: 'No tengo nada que deshacer.',
    final: {
      mail: 'Eso ya no se puede deshacer: el correo ya se envió.',
      call: 'Eso ya no se puede deshacer: la llamada ya se hizo.',
      message: 'Eso ya no se puede deshacer: el mensaje ya se envió.',
    },
    changed: 'Eso cambió después, no quiero pisar lo nuevo. Ábrelo y lo ajustas.',
    button: 'Deshacer',
    what: { expenses: 'tus gastos', lists: 'tus listas', calendar: 'tu agenda', bills: 'tus pagos fijos', habits: 'tus hábitos', places: 'tus lugares', routines: 'tus rutinas', reminders: 'tus recordatorios' },
  },
  en: {
    undone: 'Done, I undid the last change in {what}.',
    generic: 'Done, I undid the last thing.',
    nothing: 'I have nothing to undo.',
    final: {
      mail: "I can't undo that anymore: the email was already sent.",
      call: "I can't undo that anymore: the call was already placed.",
      message: "I can't undo that anymore: the message was already sent.",
    },
    changed: "That changed after, so I won't overwrite what's new. Open it and adjust it.",
    button: 'Undo',
    what: { expenses: 'your expenses', lists: 'your lists', calendar: 'your calendar', bills: 'your fixed bills', habits: 'your habits', places: 'your places', routines: 'your routines', reminders: 'your reminders' },
  },
  fr: {
    undone: "C'est fait, j'ai annulé la dernière chose dans {what}.",
    generic: "C'est fait, j'ai annulé la dernière chose.",
    nothing: "Je n'ai rien à annuler.",
    final: {
      mail: "Ça ne peut plus être annulé : le mail est déjà parti.",
      call: "Ça ne peut plus être annulé : l'appel a déjà été passé.",
      message: "Ça ne peut plus être annulé : le message est déjà envoyé.",
    },
    changed: "Ça a changé depuis, je ne veux pas écraser le nouveau. Ouvre-le et ajuste-le.",
    button: 'Annuler',
    what: { expenses: 'tes dépenses', lists: 'tes listes', calendar: 'ton agenda', bills: 'tes paiements fixes', habits: 'tes habitudes', places: 'tes lieux', routines: 'tes routines', reminders: 'tes rappels' },
  },
  pt: {
    undone: 'Pronto, desfiz a última coisa em {what}.',
    generic: 'Pronto, desfiz a última coisa.',
    nothing: 'Não tenho nada para desfazer.',
    final: {
      mail: 'Isso já não dá para desfazer: o e-mail já foi enviado.',
      call: 'Isso já não dá para desfazer: a ligação já foi feita.',
      message: 'Isso já não dá para desfazer: a mensagem já foi enviada.',
    },
    changed: 'Isso mudou depois, não quero passar por cima do novo. Abra e ajuste.',
    button: 'Desfazer',
    what: { expenses: 'seus gastos', lists: 'suas listas', calendar: 'sua agenda', bills: 'seus pagamentos fixos', habits: 'seus hábitos', places: 'seus lugares', routines: 'suas rotinas', reminders: 'seus lembretes' },
  },
  ru: {
    undone: 'Готово, отменила последнее в {what}.',
    generic: 'Готово, отменила последнее действие.',
    nothing: 'Пока нечего отменять.',
    final: {
      mail: 'Это уже не отменить: письмо уже отправлено.',
      call: 'Это уже не отменить: звонок уже совершён.',
      message: 'Это уже не отменить: сообщение уже отправлено.',
    },
    changed: 'Это изменилось после, я не хочу перезаписывать новое. Открой и поправь.',
    button: 'Отменить',
    what: { expenses: 'твоих тратах', lists: 'твоих списках', calendar: 'твоём календаре', bills: 'твоих регулярных платежах', habits: 'твоих привычках', places: 'твоих местах', routines: 'твоих рутинах', reminders: 'твоих напоминаниях' },
  },
  vi: {
    undone: 'Xong, mình đã hoàn tác việc vừa rồi trong {what}.',
    generic: 'Xong, mình đã hoàn tác việc vừa rồi.',
    nothing: 'Mình chưa có gì để hoàn tác.',
    final: {
      mail: 'Việc này không thể hoàn tác nữa: email đã được gửi.',
      call: 'Việc này không thể hoàn tác nữa: cuộc gọi đã được thực hiện.',
      message: 'Việc này không thể hoàn tác nữa: tin nhắn đã được gửi.',
    },
    changed: 'Việc đó đã thay đổi sau đó, mình không muốn ghi đè cái mới. Bạn mở ra và chỉnh lại nhé.',
    button: 'Hoàn tác',
    what: { expenses: 'chi tiêu của bạn', lists: 'danh sách của bạn', calendar: 'lịch của bạn', bills: 'các khoản cố định', habits: 'thói quen', places: 'địa điểm', routines: 'các quy trình hằng ngày', reminders: 'nhắc nhở' },
  },
  ja: {
    undone: 'はい、{what}の最後の操作を元に戻しました。',
    generic: 'はい、最後の操作を元に戻しました。',
    nothing: '元に戻せるものは、まだありません。',
    final: {
      mail: 'これはもう元に戻せません。メールは送信済みです。',
      call: 'これはもう元に戻せません。電話はかけ済みです。',
      message: 'これはもう元に戻せません。メッセージは送信済みです。',
    },
    changed: 'そのあとに変わっているので、新しい内容は上書きしないでおきますね。開いて調整してください。',
    button: '元に戻す',
    what: { expenses: '支出', lists: 'リスト', calendar: '予定表', bills: '固定費', habits: '習慣', places: '場所', routines: 'ルーティン', reminders: 'リマインダー' },
  },
  de: {
    undone: 'Erledigt, ich habe die letzte Änderung in {what} rückgängig gemacht.',
    generic: 'Erledigt, ich habe die letzte Änderung rückgängig gemacht.',
    nothing: 'Ich habe nichts, was ich rückgängig machen könnte.',
    final: {
      mail: 'Das lässt sich nicht mehr rückgängig machen: Die E-Mail ist schon raus.',
      call: 'Das lässt sich nicht mehr rückgängig machen: Der Anruf ist schon erfolgt.',
      message: 'Das lässt sich nicht mehr rückgängig machen: Die Nachricht ist schon gesendet.',
    },
    changed: 'Das hat sich danach geändert, ich möchte das Neue nicht überschreiben. Öffne es und passe es an.',
    button: 'Rückgängig',
    what: { expenses: 'deinen Ausgaben', lists: 'deinen Listen', calendar: 'deinem Kalender', bills: 'deinen Fixkosten', habits: 'deinen Gewohnheiten', places: 'deinen Orten', routines: 'deinen Routinen', reminders: 'deinen Erinnerungen' },
  },
  it: {
    undone: "Fatto, ho annullato l'ultima cosa in {what}.",
    generic: "Fatto, ho annullato l'ultima cosa.",
    nothing: 'Non ho niente da annullare.',
    final: {
      mail: "Non si può più annullare: l'email è già stata inviata.",
      call: "Non si può più annullare: la chiamata è già stata fatta.",
      message: "Non si può più annullare: il messaggio è già stato inviato.",
    },
    changed: 'È cambiato dopo, non voglio sovrascrivere il nuovo. Aprilo e sistemalo.',
    button: 'Annulla',
    what: { expenses: 'le tue spese', lists: 'le tue liste', calendar: 'la tua agenda', bills: 'i tuoi pagamenti fissi', habits: 'le tue abitudini', places: 'i tuoi luoghi', routines: 'le tue routine', reminders: 'i tuoi promemoria' },
  },
};

/** The language's table; the language is cut to its first two letters ("pt-BR" → pt), unknown ones get English. */
const table = (lang) => LINES[String(lang ?? '').toLowerCase().slice(0, 2)] ?? LINES.en;

/** "Listo, deshice lo último en tus gastos." An unknown kind gets the generic line. */
export function undoneLine(lang, kind) {
  const t = table(lang);
  const what = t.what[kind];
  return what ? fill(t.undone, { what }) : t.generic;
}

/** "No tengo nada que deshacer." */
export function nothingLine(lang) {
  return table(lang).nothing;
}

/** For a kind that cannot be undone: 'mail' | 'call' | 'message' (anything else reads as a message). */
export function finalLine(lang, kind) {
  const t = table(lang);
  return t.final[kind] ?? t.final.message;
}

/** "Eso cambió después, no quiero pisar lo nuevo. Ábrelo y lo ajustas." */
export function changedLine(lang) {
  return table(lang).changed;
}

/** The button's word: "Deshacer" / "Undo" / "Annuler" / ... */
export function buttonLabel(lang) {
  return table(lang).button;
}
