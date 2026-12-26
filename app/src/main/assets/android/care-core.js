// «Cuidar mi dinero y mis papeles» (1.18, Emma ideas 4, 5 y 6): warranties and expiries, subscriptions you may not use any more,
// and savings goals. The pure part (no DOM, no host): what you say, the dates, the sums and her lines in the 9 languages.
// care.js keeps it on this device (localStorage «capri.care») and asks for the reminders; nothing here goes anywhere.
// Node tests: tools/tests/care-core.test.mjs
import { dayKey, keyToDate, keyAdd, daysUntil } from './bills-core.js';
import { amountIn, currencyIn, money } from './expenses-core.js';

export const MAX_WARR = 80;
export const MAX_GOALS = 12;
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const DAY = 86400000;
const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const nameKey = (s) => fold(s).replace(/\s+/g, '');
const keyOf = (y, m, d) => y * 10000 + m * 100 + d;
const lastDay = (y, m) => new Date(y, m, 0).getDate();
const validDate = (y, m, d) => y >= 2000 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= lastDay(y, m);

// ---- dates ---------------------------------------------------------------------------------------------------
// month names as said (folded: no accents, lower case); ja and vi say numbers
const MONTHS = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre|setiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['january|jan', 'february|feb', 'march|mar', 'april|apr', 'may', 'june|jun', 'july|jul', 'august|aug', 'september|sept|sep', 'october|oct', 'november|nov', 'december|dec'],
  fr: ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'],
  pt: ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  de: ['januar|jan', 'februar|feb', 'marz', 'april', 'mai', 'juni', 'juli', 'august', 'september|sept', 'oktober|okt', 'november|nov', 'dezember|dez'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  vi: [], ja: [], // (months are numbers there: see dateIn)
  ru: ['января|январь', 'февраля|февраль', 'марта|март', 'апреля|апрель', 'мая|май', 'июня|июнь', 'июля|июль', 'августа|август', 'сентября|сентябрь', 'октября|октябрь', 'ноября|ноябрь', 'декабря|декабрь'],
};
const MONTH_RE = {};
const strip = (x) => String(x ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
for (const [l, arr] of Object.entries(MONTHS)) MONTH_RE[l] = new RegExp(`(?<![\\p{L}])(${strip(arr.join('|'))})\\.?(?![\\p{L}])`, 'iu');
const monthNo = (lang, word) => {
  const w = fold(word);
  const arr = MONTHS[lang] || MONTHS.en;
  return arr.findIndex((alts) => alts.split('|').map(fold).includes(w)) + 1;
};
const fullYear = (y) => (y < 100 ? 2000 + y : y);
const nextYearIfPast = (m, d, now) => {
  const t = dayKey(now);
  const y = Math.floor(t / 10000);
  if (!validDate(y, m, d)) return 0;
  const k = keyOf(y, m, d);
  return k >= t ? k : (validDate(y + 1, m, d) ? keyOf(y + 1, m, d) : 0);
};

/** The calendar day named in the sentence: { key, from, to } (the span, to cut it out) or null. */
export function dateIn(text, lang = 'es', now = Date.now()) {
  const s = strip(text);
  const pick = (m, key) => (key ? { key, from: m.index, to: m.index + m[0].length } : null);
  let m;
  if ((m = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s))) return pick(m, validDate(+m[1], +m[2], +m[3]) ? keyOf(+m[1], +m[2], +m[3]) : 0);
  if ((m = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/u.exec(s))) return pick(m, validDate(+m[1], +m[2], +m[3]) ? keyOf(+m[1], +m[2], +m[3]) : 0);
  if ((m = /(\d{1,2})\s*月\s*(\d{1,2})\s*日?/u.exec(s))) return pick(m, nextYearIfPast(+m[1], +m[2], now));
  if ((m = /ng[àa]y\s+(\d{1,2})\s+th[áa]ng\s+(\d{1,2})(?:\s+n[ăa]m\s+(\d{4}))?/iu.exec(s))) return pick(m, m[3] ? (validDate(+m[3], +m[2], +m[1]) ? keyOf(+m[3], +m[2], +m[1]) : 0) : nextYearIfPast(+m[2], +m[1], now));
  // 15/03/2028, 15-3-28, 3/15/2028 (English reads month first)
  if ((m = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?!\d)/.exec(s))) {
    const [a, b] = lang === 'en' ? [+m[2], +m[1]] : [+m[1], +m[2]];
    const y = fullYear(+m[3]);
    return pick(m, validDate(y, b, a) ? keyOf(y, b, a) : 0);
  }
  const re = MONTH_RE[lang] || MONTH_RE.en;
  const nm = '(?:\\p{L}+\\.?)';
  // «15 de marzo [de 2028]» / «15th of March 2028» / «le 15 mars 2028» / «15. März 2028» / «15 марта 2028»
  const dm = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th|º|°|\\.)?\\s*(?:de |of |di |d['’]|del )?\\s*(${nm})(?:\\s*(?:de |del |of |,)?\\s*(\\d{4}))?(?!\\d)`, 'iu');
  if ((m = dm.exec(s)) && re.test(m[2]) && monthNo(lang, m[2].replace(/\.$/, ''))) {
    const mo = monthNo(lang, m[2].replace(/\.$/, ''));
    const key = m[3] ? (validDate(+m[3], mo, +m[1]) ? keyOf(+m[3], mo, +m[1]) : 0) : nextYearIfPast(mo, +m[1], now);
    return pick(m, key);
  }
  // «March 15[, 2028]»
  const md = new RegExp(`(${nm})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?(?!\\d)`, 'iu');
  if ((m = md.exec(s)) && re.test(m[1]) && monthNo(lang, m[1].replace(/\.$/, ''))) {
    const mo = monthNo(lang, m[1].replace(/\.$/, ''));
    return pick(m, m[3] ? (validDate(+m[3], mo, +m[2]) ? keyOf(+m[3], mo, +m[2]) : 0) : nextYearIfPast(mo, +m[2], now));
  }
  return null;
}

/** «para marzo», «by June», «en diciembre»: the END of that month (the next one coming): { key, from, to } or null. */
export function monthEndIn(text, lang = 'es', now = Date.now()) {
  const s = strip(text);
  let m;
  const mkKey = (mo) => {
    const t = dayKey(now);
    const y = Math.floor(t / 10000);
    const k = keyOf(y, mo, lastDay(y, mo));
    return k >= t ? k : keyOf(y + 1, mo, lastDay(y + 1, mo));
  };
  if ((m = /(\d{1,2})\s*月(?!\s*\d)/u.exec(s))) return { key: mkKey(+m[1]), from: m.index, to: m.index + m[0].length };
  if ((m = /th[áa]ng\s+(\d{1,2})(?!\d)/iu.exec(s))) return { key: mkKey(+m[1]), from: m.index, to: m.index + m[0].length };
  const re = MONTH_RE[lang] || MONTH_RE.en;
  if ((m = re.exec(s))) {
    const mo = monthNo(lang, m[1]);
    if (mo) return { key: mkKey(mo), from: m.index, to: m.index + m[0].length };
  }
  return null;
}

// «2 años», «18 months»: how long a warranty lasts, in months
const UNIT = {
  es: [/(\d{1,2})\s*a[ñn]os?/iu, /(\d{1,3})\s*mes(?:es)?/iu], en: [/(\d{1,2})[\s-]*years?/iu, /(\d{1,3})[\s-]*months?/iu],
  fr: [/(\d{1,2})\s*ans?(?![\p{L}])/iu, /(\d{1,3})\s*mois/iu], pt: [/(\d{1,2})\s*anos?/iu, /(\d{1,3})\s*m[eê]s(?:es)?/iu],
  de: [/(\d{1,2})\s*jahre?n?/iu, /(\d{1,3})\s*monate?n?/iu], it: [/(\d{1,2})\s*anni?/iu, /(\d{1,3})\s*mesi/iu],
  ru: [/(\d{1,2})\s*(?:год[а]?|лет)/iu, /(\d{1,3})\s*месяц(?:а|ев)?/iu], ja: [/(\d{1,2})\s*年(?!\s*\d*\s*月)/u, /(\d{1,3})\s*[ヶか]月/u],
  vi: [/(\d{1,2})\s*n[ăa]m/iu, /(\d{1,3})\s*th[áa]ng/iu],
};
// numbers said as words for one or two years («un año», «dos años»)
const WORDNUM = /(?<![\p{L}])(un|una|one|a|un|um|uma|ein|eine|uno|dos|two|deux|dois|duas|zwei|due|tres|three|trois|três|drei|tre)(?=\s*(?:a[ñn]os?|years?|ans?|anos?|jahre?n?|anni?|mes(?:es)?|months?|mois|m[eê]s|monate?n?|mesi))/iu;
const WORDVAL = { un: 1, una: 1, one: 1, a: 1, um: 1, uma: 1, ein: 1, eine: 1, uno: 1, dos: 2, two: 2, deux: 2, dois: 2, duas: 2, zwei: 2, due: 2, tres: 3, three: 3, trois: 3, 'três': 3, drei: 3, tre: 3 };
/** { months, from, to } or null. */
export function durationIn(text, lang = 'es') {
  let s = String(text || '');
  const w = WORDNUM.exec(s);
  if (w) s = s.slice(0, w.index) + WORDVAL[fold(w[1])] + s.slice(w.index + w[1].length);
  const [yr, mo] = UNIT[lang] || UNIT.en;
  let m = yr.exec(s);
  if (m) return { months: +m[1] * 12, from: m.index, to: m.index + m[0].length };
  m = mo.exec(s);
  if (m) return { months: +m[1], from: m.index, to: m.index + m[0].length };
  return null;
}
/** A day key plus `months` months (the 31st falls to the month's last day). */
export function addMonths(key, months) {
  const y = Math.floor(key / 10000), mo = Math.floor(key / 100) % 100, d = key % 100;
  const t = (y * 12 + (mo - 1)) + months;
  const ny = Math.floor(t / 12), nm = (t % 12) + 1;
  return keyOf(ny, nm, Math.min(d, lastDay(ny, nm)));
}

const cut = (s, spans) => {
  let out = String(s);
  for (const sp of [...spans].filter(Boolean).sort((a, b) => b.from - a.from)) out = `${out.slice(0, sp.from)} ${out.slice(sp.to)}`;
  return out.replace(/\s+/g, ' ').trim();
};
const GLUE_LEAD = /^(?:(?:de|del|de la|de los|de las|para|por|of|for|on|to|my|the|a|an|mi|mis|la|el|los|las|un|una|le|la|les|l['’]|du|des|do|da|dos|das|o|os|as|meu|minha|der|die|das|dem|den|mein|meine|il|lo|gli|mio|mia|di|della|del|dei|delle|мой|моя|моё|мои|на|для|от|の|của|cho|tôi|tui)\s+)+/iu;
const GLUE_TAIL = /(?:\s+(?:ab|hasta|hasta el|hasta la|until|till|through|by|jusqu['’]?(?:au|à|a)?|até|bis|fino al|fino a|до|まで|đến|vence|expires?|que vence|el|le|o|am|il|on|en|in|dura|dure|lasts?|por|for|con|with|de|of|du|von|del|di|da))+$/iu;
const cleanName = (raw) => {
  let s = String(raw || '').replace(/[«»"“”¿?¡!.,;:]+/gu, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) s = s.replace(GLUE_LEAD, '').replace(GLUE_TAIL, '').trim();
  s = s.replace(/^(?:の|は|が)\s*/u, '').replace(/\s*(?:の|は|が|を)$/u, '').trim();
  if (!s) return '';
  s = s.slice(0, 40).trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export { cleanName };

// ---- what you say ---------------------------------------------------------------------------------------------
// per language: warr = the warranty word, exp = «vence» verbs, until = «hasta» words, list = asks to see them, soon = «pronto»
const W = {
  es: { warr: /garant[ií]as?/iu, exp: /(?<![\p{L}])(?:vence|vencen|caduca|caducan|expira|expiran)(?![\p{L}])/iu, list: /(?:qu[eé]|cu[aá]les?|mis|ver)\s+(?:mis\s+)?(?:garant[ií]as|documentos|vencimientos)|qu[eé]\s+(?:me\s+)?(?:vence|caduca|expira)n?/iu, soon: /pronto|este mes|pr[oó]xim/iu, del: /^(?:borra|elimina|quita|olvida)\s+(?:la |el |mi )?(?:garant[ií]a|vencimiento|documento)\s+(?:de |del |de la )?(.+)$/iu },
  en: { warr: /warrant(?:y|ies)/iu, exp: /(?<![\p{L}])(?:expires?|expiring|runs out|is due)(?![\p{L}])/iu, list: /(?:what|which|show|list|see)\s+(?:are\s+)?(?:my\s+)?(?:warranties|documents|expiries|expirations)|what(?:'s|\s+is|\s+are)?\s+(?:expiring|expires)|my warranties/iu, soon: /soon|this month|next/iu, del: /^(?:delete|remove|forget)\s+(?:the |my )?(?:warranty|expiry|document)(?:\s+(?:for|of|on))?\s+(.+)$/iu },
  fr: { warr: /garanties?/iu, exp: /(?<![\p{L}])(?:expire|expirent|p[ée]rime|p[ée]riment)(?![\p{L}])/iu, list: /(?:quelles?|mes|voir)\s+(?:sont\s+)?(?:mes\s+)?garanties|qu['’]est-ce qui expire|ce qui expire/iu, soon: /bient[oô]t|ce mois|prochain/iu, del: /^(?:supprime|efface|retire|oublie)\s+(?:la )?garantie\s+(?:de |du |de la |des )?(.+)$/iu },
  pt: { warr: /garantias?/iu, exp: /(?<![\p{L}])(?:vence|vencem|expira|expiram)(?![\p{L}])/iu, list: /(?:quais|minhas|ver)\s+(?:s[ãa]o\s+)?(?:as\s+)?(?:minhas\s+)?garantias|o que (?:vence|expira)/iu, soon: /logo|em breve|este m[eê]s|pr[oó]xim/iu, del: /^(?:apaga|remove|exclui|tira|esquece)\s+(?:a )?garantia\s+(?:de |do |da )?(.+)$/iu },
  de: { warr: /garantie[n]?|gew[äa]hrleistung/iu, exp: /(?<![\p{L}])(?:l[äa]uft|abl[äa]uft|verf[äa]llt|endet)(?![\p{L}])/iu, list: /(?:welche|meine|zeig)\s+(?:sind\s+)?(?:meine\s+)?garantien|was l[äa]uft (?:bald )?ab/iu, soon: /bald|diesen monat|n[äa]chst/iu, del: /^(?:l[öo]sche|entferne|vergiss)\s+(?:die )?garantie\s+(?:f[üu]r |von |vom )?(.+)$/iu },
  it: { warr: /garanzi[ae]/iu, exp: /(?<![\p{L}])(?:scade|scadono|scadenza)(?![\p{L}])/iu, list: /(?:quali|le mie|mostra)\s+(?:sono\s+)?(?:le mie\s+)?garanzie|cosa scade/iu, soon: /presto|questo mese|prossim/iu, del: /^(?:cancella|elimina|rimuovi|togli)\s+(?:la )?garanzia\s+(?:di |del |della |dello )?(.+)$/iu },
  ru: { warr: /гарант(?:ия|ии|ию|ией)/iu, exp: /(?:истекает|заканчивается|кончается|истекают)/iu, list: /(?:какие|мои|покажи)\s+(?:у меня\s+)?(?:мои\s+)?гарантии|что (?:скоро )?истекает/iu, soon: /скоро|в этом месяце/iu, del: /^(?:удали|убери|забудь)\s+гарантию\s+(?:на |для |от )?(.+)$/iu },
  ja: { warr: /保証/u, exp: /期限|切れ/u, list: /保証.*(?:教えて|見せて|ある)|期限.*(?:近い|もうすぐ|教えて)|もうすぐ切れ/u, soon: /もうすぐ|近い|今月/u, del: /^(.+?)の保証を(?:消して|削除して|忘れて)$/u },
  vi: { warr: /b[ảa]o h[àa]nh/iu, exp: /h[ếe]t h[ạa]n/iu, list: /b[ảa]o h[àa]nh (?:c[ủu]a t[ôo]i|n[àa]o)|c[áa]i n[àa]o s[ắa]p h[ếe]t h[ạa]n|g[ìi] s[ắa]p h[ếe]t h[ạa]n/iu, soon: /s[ắa]p|th[áa]ng n[àa]y/iu, del: /^(?:x[óo]a|b[ỏo])\s+b[ảa]o h[àa]nh\s+(?:c[ủu]a\s+)?(.+)$/iu },
};
const ADD_LEAD = /^(?:guarda|guardar|anota|anotar|apunta|apuntar|registra|registrar|agrega|agregar|a[ñn]ade|pon|recuerda|save|add|note|record|remember|enregistre|ajoute|note|garde|guarde|salve|anote|registre|adicione|speichere|notiere|f[üu]ge|merk|salva|aggiungi|annota|registra|ricorda|сохрани|запиши|добавь|запомни|保存して|登録して|メモして|lưu|thêm|ghi)\s+/iu;
const HAS_ANY = (lang, text) => { const w = W[lang] || W.en; return w.warr.test(text) || w.exp.test(text); };

/**
 * What you said about warranties and expiries:
 *  { kind: 'add', name, key, doc }  { kind: 'needDate', name }  { kind: 'list', soon }  { kind: 'remove', name }  or null.
 */
export function parseWarranty(text, lang = 'es', now = Date.now()) {
  const said = String(text || '').trim().replace(/\s+/g, ' ');
  if (!said || said.length > 220) return null;
  const w = W[lang] || W.en;
  const del = w.del.exec(said);
  if (del) { const name = cleanName(del[1]); return name ? { kind: 'remove', name } : null; }
  const hasW = w.warr.test(said);
  const hasE = w.exp.test(said);
  if (!hasW && !hasE) return null;
  let date = dateIn(said, lang, now);
  const dur = durationIn(cut(said, [date]), lang);
  if (w.list.test(said) && !date && !dur) return { kind: 'list', soon: w.soon.test(said) };
  if (!hasW && !date) return null; // «vence» alone: not about her papers
  let key = date ? date.key : 0;
  let spans = [date];
  if (!key && dur && hasW) {
    key = addMonths(dayKey(now), dur.months); // «la garantía dura 2 años»: counted from today
    spans = [dur];
  } else if (dur && hasW && date) {
    spans = [date, dur]; // «comprada el 3 de mayo, 2 años de garantía»: from that day
    key = addMonths(date.key, dur.months);
  }
  const rest = cut(said, spans);
  const kindDoc = !hasW;
  // the name: after the warranty word («garantía de la lavadora»), or before the verb («mi pasaporte vence»)
  let name = '';
  const wm = (kindDoc ? w.exp : w.warr).exec(rest);
  let before = rest.slice(0, wm ? wm.index : 0).replace(ADD_LEAD, '');
  let after = rest.slice(wm ? wm.index + wm[0].length : 0);
  if (!kindDoc) { const em = w.exp.exec(after); if (em) after = after.slice(0, em.index); } // «garantía de la lavadora vence…»: the name stops at the verb
  name = kindDoc ? cleanName(before) || cleanName(after) : cleanName(after) || cleanName(before);
  if (kindDoc && !name) name = '';
  if (!name) return key ? { kind: 'needName' } : null;
  if (!key) return { kind: 'needDate', name };
  return { kind: 'add', name, key, doc: kindDoc };
}

// «agrega la foto a la garantía de la lavadora»: the name of the warranty the next photo is for
const PHOTO = {
  es: /^(?:agrega|a[ñn]ade|pon|guarda|adjunta)\s+(?:la |una |esta )?foto\s+(?:a|en|de|para)\s+(?:la\s+)?garant[ií]a\s+(?:de |del |de la )?(.+)$/iu,
  en: /^(?:add|attach|save)\s+(?:a |the |this )?(?:photo|picture)\s+(?:to|for)\s+(?:the\s+)?(.+?)\s+warranty$/iu,
  fr: /^(?:ajoute|joins)\s+(?:la |une )?photo\s+(?:à|a|pour)\s+la garantie\s+(?:de |du |de la )?(.+)$/iu,
  pt: /^(?:adiciona|adicione|anexa)\s+(?:a |uma )?foto\s+(?:à|a|para)\s+(?:a\s+)?garantia\s+(?:de |do |da )?(.+)$/iu,
  de: /^(?:f[üu]ge|speichere)\s+(?:das |ein )?foto\s+(?:zur|f[üu]r die)\s+garantie\s+(?:von |der |des )?(.+?)(?:\s+hinzu)?$/iu,
  it: /^(?:aggiungi|allega)\s+(?:la |una )?foto\s+(?:alla|per la)\s+garanzia\s+(?:di |del |della )?(.+)$/iu,
  ru: /^(?:добавь|прикрепи)\s+фото\s+(?:к|для)\s+гарантии\s+(?:на |для )?(.+)$/iu,
  ja: /^(.+?)の保証に写真を(?:追加|保存|付け)(?:して)?$/u,
  vi: /^(?:th[êe]m|l[ưu]u)\s+[ảa]nh\s+(?:cho|v[àa]o)\s+b[ảa]o h[àa]nh\s+(?:c[ủu]a\s+)?(.+)$/iu,
};
/** «agrega la foto a la garantía de la lavadora» → the warranty's name, or null. */
export function parsePhoto(text, lang = 'es') {
  const s = String(text || '').trim().replace(/[¿?¡!.]+$/gu, '').replace(/\s+/g, ' ');
  if (!s || s.length > 140) return null;
  const m = (PHOTO[lang] || PHOTO.en).exec(s);
  const name = m ? cleanName(m[1]) : '';
  return name || null;
}
/** A sentence that says it is about a warranty (to link a photo to a warranty named in its words). */
export const mentionsWarranty = (text, lang = 'es') => (W[lang] || W.en).warr.test(String(text || ''));

// ---- subscriptions
const S_WORD = {
  es: /suscripci[oó]n(?:es)?/iu, en: /subscriptions?/iu, fr: /abonnements?/iu, pt: /assinaturas?/iu, de: /abos?(?![\p{L}])|abonnements?/iu,
  it: /abbonament[oi]/iu, ru: /подписк\p{L}*/iu, ja: /サブスク/u, vi: /(?:g[óo]i )?đăng k[ýy]/iu,
};
const S_ASK = {
  es: /(?:qu[eé]|cu[aá]les?|cu[aá]ntas?|mis|revisa|ver|hay|tengo)/iu, en: /(?:what|which|how many|my|review|check|show|do i have)/iu, fr: /(?:quels?|quelles?|combien|mes|v[ée]rifie|montre|ai-je)/iu,
  pt: /(?:quais|quantas?|minhas|revisa|ver|tenho)/iu, de: /(?:welche|wie viele|meine|pr[üu]fe|zeig|habe ich)/iu, it: /(?:quali|quante|le mie|controlla|mostra|ho)/iu,
  ru: /(?:какие|сколько|мои|проверь|покажи)/iu, ja: /(?:どれ|いくつ|私の|確認|見せて|ある)/u, vi: /(?:n[àa]o|bao nhi[êe]u|c[ủu]a t[ôo]i|ki[ểe]m tra|cho xem)/iu,
};
const S_KEEP = {
  es: /^(?:sigo usando|todav[ií]a uso|s[ií] uso|s[ií] sigo usando)\s+(.+)$/iu, en: /^(?:i (?:still )?use|i(?:'m| am) still using|still using)\s+(.+)$/iu,
  fr: /^(?:je (?:l['’]?)?utilise encore|j['’]utilise encore)\s*(.+)$/iu, pt: /^(?:ainda uso|sigo usando|continuo usando)\s+(.+)$/iu, de: /^(?:ich nutze|ich benutze)\s+(.+?)\s+noch$/iu,
  it: /^(?:uso ancora|continuo a usare)\s+(.+)$/iu,
  ru: /^(?:я всё ещё пользуюсь|всё ещё пользуюсь|все еще пользуюсь)\s+(.+)$/iu, ja: /^(.+?)はまだ使ってる$/u, vi: /^(?:t[ôo]i v[ẫa]n d[ùu]ng)\s+(.+)$/iu,
};
const S_STOP = {
  es: /^(?:ya no uso|no uso|dej[eé] de usar|no uso m[aá]s)\s+(.+)$/iu, en: /^(?:i (?:don['’]?t|no longer) use|i stopped using|i(?:'m| am) not using|not using)\s+(.+?)(?: anymore| any more)?$/iu,
  fr: /^(?:je n['’]utilise plus|je n['’]utilise pas)\s+(.+)$/iu, pt: /^(?:n[ãa]o uso mais|parei de usar|n[ãa]o uso)\s+(.+)$/iu, de: /^(?:ich nutze|ich benutze)\s+(.+?)\s+nicht mehr$/iu,
  it: /^(?:non uso pi[uù]|non uso)\s+(.+)$/iu, ru: /^(?:я не пользуюсь|не пользуюсь)\s+(.+)$/iu, ja: /^(.+?)(?:は|を)(?:もう)?使ってない$/u, vi: /^(?:t[ôo]i kh[ôo]ng d[ùu]ng|t[ôo]i kh[ôo]ng c[òo]n d[ùu]ng)\s+(.+)$/iu,
};
const S_DONE = {
  es: /^(?:ya )?(?:cancel[eé]|di de baja)\s+(?:la suscripci[oó]n (?:de |a )?)?(.+)$/iu, en: /^(?:i )?(?:already )?cancell?ed\s+(?:my )?(?:subscription (?:to |for )?)?(.+)$/iu,
  fr: /^(?:j['’]ai (?:d[ée]j[àa] )?r[ée]sili[ée]|j['’]ai annul[ée])\s+(?:mon abonnement (?:à |de )?)?(.+)$/iu, pt: /^(?:j[áa] )?cancelei\s+(?:a assinatura (?:de |do |da )?)?(.+)$/iu,
  de: /^ich habe\s+(.+?)\s+gek[üu]ndigt$/iu, it: /^(?:ho )?(?:gi[àa] )?(?:disdetto|annullato)\s+(?:l['’]abbonamento (?:a |di )?)?(.+)$/iu,
  ru: /^(?:я )?(?:отменил[а]?|отписал(?:ся|ась))(?: от)?\s+(.+)$/iu, ja: /^(.+?)を(?:解約した|解約しました)$/u, vi: /^(?:t[ôo]i )?(?:[đd][ãa] )?h[ủu]y\s+(.+)$/iu,
};
/** { kind: 'list' } | { kind: 'keep'|'stop'|'cancelled', name } | null. The three name-bearing kinds only count when the caller knows the name. */
export function parseSubs(text, lang = 'es') {
  const said = String(text || '').trim().replace(/[¿?¡!.]+$/gu, '').replace(/\s+/g, ' ');
  if (!said || said.length > 160) return null;
  let m;
  if ((m = (S_KEEP[lang] || S_KEEP.en).exec(said))) { const name = cleanName(m[1]); return name ? { kind: 'keep', name } : null; }
  if ((m = (S_STOP[lang] || S_STOP.en).exec(said))) { const name = cleanName(m[1]); return name ? { kind: 'stop', name } : null; }
  if ((m = (S_DONE[lang] || S_DONE.en).exec(said))) { const name = cleanName(m[1]); return name ? { kind: 'cancelled', name } : null; }
  if ((S_WORD[lang] || S_WORD.en).test(said) && (S_ASK[lang] || S_ASK.en).test(said) && said.split(' ').length <= 12) return { kind: 'list' };
  return null;
}

// ---- savings goals
// add: the capture is everything after the verb («3000 para marzo»); save/take: «ahorré 200 [para la laptop]»
const G = {
  es: {
    add: /(?:quiero|voy a|necesito|me gustar[ií]a|mi meta es|mi objetivo es|meta:?)\s*(?:de )?(?:juntar|ahorrar|reunir)\s+(.+)$|^(?:juntar|ahorrar|reunir)\s+(\d.*)$/iu,
    save: /^(?:ahorr[eé]|guard[eé]|met[ií]|apart[eé]|sum[eé]|a[ñn]ad[ií])\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:saqu[eé]|retir[eé]|gast[eé] de mi (?:meta|ahorro))\s+(\d.*)$/iu,
    progress: /(?:c[oó]mo (?:va|van|voy)|cu[aá]nto (?:me )?falta|c[oó]mo est[aá])\s*(?:con |de )?(?:mi |mis |la |las )?(?:meta|metas|ahorro|ahorros)\s*(.*)$/iu,
    list: /(?:cu[aá]les son |qu[eé] |ver |mis )(?:mis )?(?:metas|metas de ahorro)$|^mis metas/iu,
    remove: /^(?:borra|elimina|quita|cancela)\s+(?:mi |la )?meta(?:\s+(?:de|del|para))?\s*(.*)$/iu,
    to: /\b(?:para|en|a)\s+(.+)$/iu,
  },
  en: {
    add: /(?:i (?:want|need|would like|'d like) to|i(?:'m| am) going to|my goal is to|goal:?)\s*(?:save(?: up)?|raise|put away)\s+(.+)$/iu,
    save: /^(?:i )?(?:saved|put away|added|set aside|put)\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:i )?(?:took out|withdrew|took)\s+(\d.*)$/iu,
    progress: /(?:how(?:'s| is| are)|how much (?:is )?left (?:on|for|in)|how far (?:am i )?(?:on|with))\s*(?:my |the )?(?:savings? goals?|goals?|savings?)\s*(.*)$/iu,
    list: /(?:what are |show |see |list )?(?:my )?(?:savings )?goals$|^my goals/iu,
    remove: /^(?:delete|remove|cancel)\s+(?:my |the )?(?:savings? )?goal(?:\s+(?:for|to))?\s*(.*)$/iu,
    to: /\b(?:for|toward|towards|to)\s+(.+)$/iu,
  },
  fr: {
    add: /(?:je veux|j['’]aimerais|je dois|mon objectif est de|objectif :?)\s*(?:de )?(?:mettre de c[ôo]t[ée]|[ée]conomiser|ramasser|r[ée]unir|economiser)\s+(.+)$/iu,
    save: /^(?:j['’]ai (?:[ée]conomis[ée]|mis de c[ôo]t[ée]|ajout[ée]))\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:j['’]ai (?:retir[ée]|sorti))\s+(\d.*)$/iu,
    progress: /(?:o[ùu] en est|comment va|combien (?:me )?reste)\s*(?:mon |ma |mes )?(?:objectif|objectifs|[ée]pargne)\s*(.*)$/iu,
    list: /(?:mes objectifs|quels sont mes objectifs)$/iu,
    remove: /^(?:supprime|efface|retire)\s+(?:mon |l['’])?objectif(?:\s+(?:de|du|pour))?\s*(.*)$/iu,
    to: /\b(?:pour|vers)\s+(.+)$/iu,
  },
  pt: {
    add: /(?:quero|vou|preciso|minha meta [ée]|meu objetivo [ée]|meta:?)\s*(?:de )?(?:juntar|economizar|guardar|poupar)\s+(.+)$/iu,
    save: /^(?:eu )?(?:guardei|economizei|poupei|juntei|coloquei)\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:eu )?(?:tirei|retirei|saquei)\s+(\d.*)$/iu,
    progress: /(?:como (?:vai|est[áa])|quanto falta)\s*(?:a |minha |as |minhas )?(?:meta|metas|poupan[çc]a)\s*(.*)$/iu,
    list: /(?:minhas metas|quais s[ãa]o minhas metas)$/iu,
    remove: /^(?:apaga|remove|exclui|cancela)\s+(?:a |minha )?meta(?:\s+(?:de|do|da|para))?\s*(.*)$/iu,
    to: /\b(?:para|pra)\s+(.+)$/iu,
  },
  de: {
    add: /(?:ich (?:will|m[öo]chte|muss)|mein ziel ist es|ziel:?)\s*(?:zu )?(.+?)\s+(?:sparen|zur[üu]cklegen|ansparen)$/iu,
    save: /^ich habe\s+(\d.*|.*\d)\s+(?:gespart|zur[üu]ckgelegt|eingezahlt)$/iu,
    take: /^ich habe\s+(\d.*)\s+(?:abgehoben|entnommen)$/iu,
    progress: /(?:wie (?:l[äa]uft|steht)|wie viel fehlt)\s*(?:mein |meine |mit meinem |bei meinem )?(?:sparziel|ziel|ziele)\s*(.*)$/iu,
    list: /(?:meine (?:spar)?ziele|welche (?:spar)?ziele habe ich)$/iu,
    remove: /^(?:l[öo]sche|entferne)\s+(?:mein |das )?(?:spar)?ziel(?:\s+(?:f[üu]r|von))?\s*(.*)$/iu,
    to: /\b(?:f[üu]r)\s+(.+)$/iu,
  },
  it: {
    add: /(?:voglio|devo|vorrei|il mio obiettivo [èe]|obiettivo:?)\s*(?:di )?(?:risparmiare|mettere da parte|raccogliere)\s+(.+)$/iu,
    save: /^(?:ho )?(?:risparmiato|messo da parte|aggiunto)\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:ho )?(?:prelevato|tolto)\s+(\d.*)$/iu,
    progress: /(?:come va|quanto manca)\s*(?:il mio |la mia |i miei |le mie )?(?:obiettivo|obiettivi|risparmio|risparmi)\s*(.*)$/iu,
    list: /(?:i miei obiettivi|quali sono i miei obiettivi)$/iu,
    remove: /^(?:cancella|elimina|rimuovi)\s+(?:il mio |l['’])?obiettivo(?:\s+(?:di|per))?\s*(.*)$/iu,
    to: /\b(?:per)\s+(.+)$/iu,
  },
  ru: {
    add: /(?:я хочу|мне нужно|моя цель|цель:?)\s*(?:—|-)?\s*(?:накопить|отложить|собрать)\s+(.+)$/iu,
    save: /^(?:я )?(?:отложил[а]?|накопил[а]?|добавил[а]?)\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:я )?(?:снял[а]?|взял[а]?)\s+(\d.*)$/iu,
    progress: /(?:как (?:идёт|идет|дела с)|сколько (?:ещё |еще )?осталось)\s*(?:моя |мои |мою )?(?:цель|цели|накопления)\s*(.*)$/iu,
    list: /(?:мои цели|какие у меня цели)$/iu,
    remove: /^(?:удали|убери)\s+(?:мою )?цель\s*(.*)$/iu,
    to: /\b(?:на|для)\s+(.+)$/iu,
  },
  ja: {
    add: /^(.+?)を?貯めたい$|^(.+?)を?貯金したい$/u,
    save: /^(\d.*|.*\d)(?:円|ドル)?\s*(?:貯金した|貯めた|入れた)$/u,
    take: /^(\d.*|.*\d)(?:円|ドル)?\s*(?:引き出した|出した)$/u,
    progress: /(?:貯金|目標)(?:は|の)?(?:どう|どのくらい|いくら)/u,
    list: /(?:貯金)?目標(?:を)?(?:教えて|見せて)$|^私の目標$/u,
    remove: /^(.*?)の?(?:貯金)?目標を(?:消して|削除して)$/u,
    to: /(.+?)(?:のため|のために)/u,
  },
  vi: {
    add: /(?:t[ôo]i mu[ôo]n|m[ụu]c ti[êe]u c[ủu]a t[ôo]i l[àa])\s*(?:ti[ếe]t ki[ệe]m|[đd][àa]nh d[ụu]m)\s+(.+)$/iu,
    save: /^(?:t[ôo]i )?(?:[đd][ãa] )?(?:ti[ếe]t ki[ệe]m|[đd][àa]nh d[ụu]m|b[ỏo] v[àa]o)\s+(\D{0,3}\d.*)$/iu,
    take: /^(?:t[ôo]i )?(?:[đd][ãa] )?(?:r[úu]t)\s+(\d.*)$/iu,
    progress: /(?:m[ụu]c ti[êe]u ti[ếe]t ki[ệe]m|ti[ếe]t ki[ệe]m)\s*(?:c[ủu]a t[ôo]i )?(?:th[ếe] n[àa]o|[đd]ến [đd][âa]u|c[òo]n thi[ếe]u)/iu,
    list: /(?:c[áa]c )?m[ụu]c ti[êe]u (?:ti[ếe]t ki[ệe]m )?c[ủu]a t[ôo]i$/iu,
    remove: /^(?:x[óo]a|b[ỏo])\s+m[ụu]c ti[êe]u\s*(.*)$/iu,
    to: /\b(?:cho|[đd][ểe])\s+(.+)$/iu,
  },
};

/** Words that open the goal's name («para mi viaje»): the name of the goal from what comes after the amount. */
function goalName(rest, lang, defaultName) {
  const g = G[lang] || G.en;
  const m = g.to.exec(rest);
  const raw = m ? (m[2] !== undefined && lang === 'ja' ? m[1] : m[1]) : '';
  return cleanName(raw) || defaultName;
}

/**
 * What you said about savings goals (ctx.names: the names of the goals she has, so «cómo va la laptop» finds it):
 *  { kind: 'add', target, name, due, cur }  { kind: 'save'|'take', amount, name }  { kind: 'progress', name }  { kind: 'list' }  { kind: 'remove', name }  or null.
 */
export function parseGoal(text, lang = 'es', now = Date.now(), own = 'USD') {
  const said = String(text || '').trim().replace(/[¿?¡!]+/gu, '').replace(/\.+$/, '').replace(/\s+/g, ' ');
  if (!said || said.length > 200) return null;
  const g = G[lang] || G.en;
  const L = lines(lang);
  let m;
  if ((m = g.remove.exec(said))) return { kind: 'remove', name: cleanName(m[1]) };
  if ((m = g.list.exec(said))) return { kind: 'list' };
  if ((m = g.progress.exec(said))) return { kind: 'progress', name: cleanName(m[1] || '') };
  if ((m = g.add.exec(said))) {
    const rest = String(m[1] ?? m[2] ?? '').trim();
    if (!rest) return null;
    // the deadline first (it holds numbers), then the amount, then the name
    const due = dateIn(rest, lang, now) || monthEndIn(rest, lang, now);
    const dur = !due ? durationIn(rest, lang) : null;
    const noDue = cut(rest, [due, dur]);
    const target = amountIn(noDue);
    if (!target) return null;
    const cur = currencyIn(rest, own) || own;
    const key = due ? due.key : (dur ? addMonths(dayKey(now), dur.months) : 0);
    return { kind: 'add', target, name: goalName(noDue, lang, L.goalDefault), due: key, cur };
  }
  if ((m = g.take.exec(said))) {
    const rest = m[1];
    const amount = amountIn(cut(rest, [dateIn(rest, lang, now)]));
    return amount ? { kind: 'take', amount, name: goalName(rest, lang, '') } : null;
  }
  if ((m = g.save.exec(said))) {
    const rest = m[1];
    const amount = amountIn(rest);
    // «ahorré 200» alone is a saving for the only goal; never confuse it with an expense («gasté»): a verb of saving is required above
    return amount ? { kind: 'save', amount, name: goalName(rest, lang, '') } : null;
  }
  return null;
}

// ---- the stored data ---------------------------------------------------------------------------------------
export const emptyBook = () => ({ v: 1, goals: [], warr: [], subs: {}, asked: {}, lastSubsAsk: 0 });
const isKey = (v) => Number.isInteger(v) && v >= 20000101 && v <= 99991231;
const okId = (v) => typeof v === 'string' && /^[a-z0-9]{1,24}$/i.test(v);
const num = (v) => (Number.isFinite(v) && v >= 0 && v < 1e9 ? Math.round(v * 100) / 100 : 0);

export function readBook(raw) {
  try {
    const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!b || b.v !== 1) return emptyBook();
    const goals = (Array.isArray(b.goals) ? b.goals : []).filter((x) => x && okId(x.id) && typeof x.name === 'string' && num(x.target) > 0)
      .map((x) => ({
        id: x.id, name: String(x.name).trim().slice(0, 40) || 'Meta', target: num(x.target), saved: num(x.saved), cur: /^[A-Z]{3}$/.test(x.cur) ? x.cur : 'USD',
        due: isKey(x.due) ? x.due : 0, since: Number.isFinite(x.since) ? x.since : 0, doneAt: Number.isFinite(x.doneAt) ? x.doneAt : 0,
        hist: (Array.isArray(x.hist) ? x.hist : []).filter((h) => h && Number.isFinite(h.t) && Number.isFinite(h.a)).slice(-60),
      })).slice(0, MAX_GOALS);
    const warr = (Array.isArray(b.warr) ? b.warr : []).filter((x) => x && okId(x.id) && typeof x.name === 'string' && x.name.trim() && isKey(x.exp))
      .map((x) => ({ id: x.id, name: String(x.name).trim().slice(0, 40), exp: x.exp, doc: Boolean(x.doc), photo: Boolean(x.photo), since: Number.isFinite(x.since) ? x.since : 0 })).slice(0, MAX_WARR);
    const subs = {};
    if (b.subs && typeof b.subs === 'object') for (const [k, v] of Object.entries(b.subs)) if (/^[\p{L}\p{N}]{1,40}$/u.test(k) && v && ['keep', 'stop', 'cancelled'].includes(v.state)) subs[k] = { state: v.state, t: Number.isFinite(v.t) ? v.t : 0 };
    const asked = {};
    if (b.asked && typeof b.asked === 'object') for (const [k, v] of Object.entries(b.asked)) if (/^[\p{L}\p{N}]{1,40}$/u.test(k) && Number.isFinite(v)) asked[k] = v;
    return { v: 1, goals, warr, subs, asked, lastSubsAsk: Number.isFinite(b.lastSubsAsk) ? b.lastSubsAsk : 0 };
  } catch { return emptyBook(); }
}

let seq = 0;
const newId = (now) => { seq = (seq + 1) % 1296; return now.toString(36) + seq.toString(36); };

export function addWarranty(book, { name, key, doc }, now = Date.now()) {
  const nm = cleanName(name);
  if (!nm || !isKey(key) || book.warr.length >= MAX_WARR) return { book, item: null };
  const same = book.warr.find((x) => nameKey(x.name) === nameKey(nm));
  if (same) { const item = { ...same, exp: key, doc: Boolean(doc) }; return { book: { ...book, warr: book.warr.map((x) => (x === same ? item : x)) }, item, updated: true }; }
  const item = { id: newId(now), name: nm, exp: key, doc: Boolean(doc), photo: false, since: now };
  return { book: { ...book, warr: [...book.warr, item] }, item };
}
export function findByName(list, query) {
  const q = nameKey(query);
  if (!q) return null;
  return list.find((x) => nameKey(x.name) === q) || list.find((x) => nameKey(x.name).includes(q) || (q.length >= 4 && q.includes(nameKey(x.name)))) || null;
}
export function addGoal(book, { name, target, cur, due }, now = Date.now()) {
  if (!(target > 0) || book.goals.length >= MAX_GOALS) return { book, item: null };
  const nm = cleanName(name) || 'Meta';
  const same = book.goals.find((x) => nameKey(x.name) === nameKey(nm) && !x.doneAt);
  if (same) { const item = { ...same, target: num(target), due: isKey(due) ? due : same.due }; return { book: { ...book, goals: book.goals.map((x) => (x === same ? item : x)) }, item, updated: true }; }
  const item = { id: newId(now), name: nm, target: num(target), saved: 0, cur: cur || 'USD', due: isKey(due) ? due : 0, since: now, doneAt: 0, hist: [] };
  return { book: { ...book, goals: [...book.goals, item] }, item };
}
/** Adds (or takes out, with a negative amount) money to a goal; marks it done when it reaches the target. */
export function moveGoal(book, id, amount, now = Date.now()) {
  const g = book.goals.find((x) => x.id === id);
  if (!g) return { book, item: null };
  const saved = Math.max(0, num(g.saved + amount));
  const item = { ...g, saved, doneAt: saved >= g.target ? (g.doneAt || now) : 0, hist: [...g.hist, { t: now, a: amount }].slice(-60) };
  return { book: { ...book, goals: book.goals.map((x) => (x.id === id ? item : x)) }, item, justDone: saved >= g.target && !g.doneAt };
}
export const openGoals = (book) => book.goals.filter((g) => !g.doneAt);

/** { pct, left, weeks, weekly, late, ahead } for a goal at `now` (weekly = what to put in each week left, rounded up). */
export function goalPlan(g, now = Date.now()) {
  const left = Math.max(0, Math.round((g.target - g.saved) * 100) / 100);
  const pct = Math.min(100, Math.floor((g.saved / g.target) * 100));
  if (!g.due) return { pct, left, weeks: 0, weekly: 0, late: false, ahead: false };
  const days = daysUntil(g.due, now);
  const weeks = Math.max(1, Math.ceil(days / 7));
  const weekly = days < 0 ? left : Math.ceil(left / weeks);
  // «ahead»: she has already put away at least the share of time that has passed
  const span = Math.max(1, Math.round((keyToDate(g.due).getTime() - Math.min(g.since || now, now)) / DAY));
  const passed = Math.min(1, Math.max(0, (now - (g.since || now)) / DAY / span));
  return { pct, left, weeks, weekly, late: days < 0 && left > 0, ahead: left === 0 || g.saved / g.target >= passed };
}

// ---- subscriptions detected in the expense book ---------------------------------------------------------------
const SUB_WORDS = /netflix|spotify|disney|hbo|max\b|prime|amazon|youtube|icloud|google ?one|apple|xbox|playstation|psn|nintendo|gym|gimnasio|chatgpt|openai|claude|duolingo|crunchyroll|paramount|adobe|microsoft ?365|office|dropbox|tidal|deezer|canva|patreon|twitch|vix|star\+|hulu|audible|kindle|notion|vpn|nord|antivirus|suscrip|subscri|membres/iu;
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * The charges that repeat: from the expense book's items that carry a name (a receipt or a fixed payment) and from your fixed payments
 * that look like a subscription. [{ key, name, amount, cur, every: 'month'|'year', last, next, n, known, state }].
 */
export function detectSubs(items, bills, subs = {}, now = Date.now()) {
  const out = new Map();
  const groups = new Map();
  for (const i of Array.isArray(items) ? items : []) {
    if (!i || !i.n || !Number.isFinite(i.t) || !Number.isFinite(i.a)) continue;
    const k = nameKey(i.n);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  }
  for (const [k, arr] of groups) {
    const rows = arr.sort((a, b) => a.t - b.t);
    // one charge a day at most (a bill logged twice must not look like two months)
    const days = [];
    for (const r of rows) if (!days.length || dayKey(r.t) !== dayKey(days[days.length - 1].t)) days.push(r);
    if (days.length < 2) continue;
    const gaps = days.slice(1).map((r, i) => (r.t - days[i].t) / DAY);
    const mid = median(gaps);
    const amt = median(days.map((r) => r.a));
    const same = days.every((r) => r.c === days[0].c && Math.abs(r.a - amt) <= amt * 0.15);
    let every = null;
    if (days.length >= 3 && mid >= 25 && mid <= 38) every = 'month';
    else if (days.length >= 2 && mid >= 350 && mid <= 380) every = 'year';
    if (!every || !same) continue;
    const last = days[days.length - 1];
    const span = every === 'month' ? 62 : 400;
    if (now - last.t > span * DAY) continue; // not charged any more: not a live subscription
    const next = addMonths(dayKey(last.t), every === 'month' ? 1 : 12);
    out.set(k, { key: k, name: days[days.length - 1].n, amount: Math.round(amt * 100) / 100, cur: days[0].c, every, last: last.t, next, n: days.length, known: false });
  }
  for (const b of Array.isArray(bills) ? bills : []) {
    if (!b || b.paused || !b.rep || !['month', 'year'].includes(b.rep.k) || !Number.isFinite(b.amount)) continue;
    if (!(SUB_WORDS.test(b.name) || b.cat === 'fun')) continue;
    const k = nameKey(b.name);
    const mine = out.get(k);
    if (mine) { mine.known = true; continue; }
    out.set(k, { key: k, name: b.name, amount: b.amount, cur: b.cur, every: b.rep.k, last: 0, next: 0, n: 0, known: true });
  }
  return [...out.values()].map((s) => ({ ...s, state: subs[s.key]?.state || '' })).sort((a, b) => yearly(b) - yearly(a));
}
export const yearly = (s) => Math.round(s.amount * (s.every === 'year' ? 1 : 12) * 100) / 100;

/** The next subscription worth asking about: no answer yet, not asked in the last 14 days. */
export function nextToAsk(list, asked = {}, now = Date.now()) {
  return list.find((s) => !s.state && !(asked[s.key] && now - asked[s.key] < 14 * DAY) && s.n >= 2) || null;
}

// ---- her words -------------------------------------------------------------------------------------------------
const fill = (tpl, o) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
export const T = {
  es: {
    goalDefault: 'Ahorro', title: 'Cuidar tu dinero', wAdded: 'Listo, guardé {name}: {kind} {date} ({left}). Te aviso antes.', wKindW: 'la garantía vence el', wKindD: 'vence el', wUpdated: 'Cambié la fecha de {name}: vence el {date}.',
    wNeedDate: 'Me falta la fecha: dime «{name} vence el 15 de marzo» o «dura 2 años».', wNeedName: '¿De qué es? Dime por ejemplo «la garantía de la lavadora vence el 15 de marzo de 2028».',
    wPhotoAsk: 'Si quieres, mándame la foto del ticket o la factura (con el clip del chat) y la guardo solo en tu aparato.', wPhotoSaved: 'Listo, guardé la foto de {name}. Se queda solo en este aparato.', wPhotoFail: 'No pude guardar esa foto. Prueba con otra o libera espacio.', wPhotoWhich: '¿De qué garantía es la foto? Dime «agrega la foto a la garantía de la lavadora».', wPhotoNone: 'No encuentro «{name}» entre tus garantías.', wPhotoGone: 'Quité la foto de {name}.',
    wNone: 'Todavía no tengo garantías ni vencimientos guardados. Dime «la garantía de la lavadora vence el 15 de marzo de 2028».', wNoneSoon: 'No vence nada en los próximos 60 días.',
    wHeader: 'Esto es lo que tengo:', wHeaderSoon: 'Lo que vence pronto:', wRemoved: 'Quité {name}.', wUnknown: 'No encuentro «{name}» entre tus garantías.', wFull: 'Ya son demasiadas garantías ({n}); quita alguna.',
    left0: 'es hoy', left1: 'mañana', leftN: 'en {n} días', leftOver: 'ya venció hace {n} días', leftMonths: 'en unos {n} meses',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Ojo: {name} vence {left} ({date}).', wWarnW: 'Ojo: la garantía de {name} termina {left} ({date}). Si algo falla, es el momento de reclamarla.',
    sNone: 'No veo cobros que se repitan. Cuando anotes tus pagos fijos o tus tickets con nombre, los reviso.', sHeader: 'Veo {n} suscripciones, unos {year} al año:', sItem: '{name}: {amount} {every}', sEveryM: 'al mes', sEveryY: 'al año',
    sAsk: 'Vi que {name} te cobra {amount} {every}. ¿Todavía lo usas?', sKept: 'Perfecto, sigo sin molestarte con {name}.', sStop: 'Entendido. Cancélalo en la app o página de {name}{when}. Ahorrarías {year} al año.',
    sStopRem: ' Te aviso el {date} para que no te cobren otra vez.', sCancelled: 'Anotado: {name} ya está cancelada. Ahorras {year} al año.', sUnknown: 'No tengo «{name}» entre tus suscripciones.', sKnownBill: '(ya está en tus pagos fijos)', sRemindText: 'Cancela {name} hoy para que no te cobren otra vez.',
    gAdded: 'Meta «{name}»: {target}{due}.{weekly}', gDue: ' para el {date}', gWeekly: ' Si ahorras {weekly} por semana, llegas.', gUpdated: 'Ajusté la meta «{name}» a {target}.',
    gSaved: '«{name}»: llevas {saved} de {target} ({pct} %).{more}', gMore: ' Te faltan {left}.', gWeeklyMore: ' Te faltan {left}: unos {weekly} por semana.', gDone: '¡Lo lograste! «{name}» llegó a {target}. Estoy muy orgullosa.',
    gTook: 'Quité {amount} de «{name}». Ahora llevas {saved} de {target}.', gNone: 'Todavía no tienes metas. Dime «quiero juntar 3000 para marzo».', gWhich: '¿Para cuál meta? Tienes: {names}.', gUnknown: 'No encuentro esa meta.', gRemoved: 'Quité la meta «{name}».', gFull: 'Ya tienes {n} metas; termina o quita una.',
    gHeader: 'Tus metas:', gLine: '«{name}»: {saved} de {target} ({pct} %)', gWeeklyNote: 'Meta «{name}»: llevas {saved} de {target} ({pct} %). Esta semana te tocan {weekly}.', gWeeklyOk: 'Meta «{name}»: llevas {saved} de {target} ({pct} %). Vas muy bien.', gWeeklyNoDue: 'Meta «{name}»: llevas {saved} de {target} ({pct} %). ¿Cuánto separas esta semana?',
    gLate: 'La fecha de «{name}» ya pasó y faltan {left}. ¿La movemos o la dejamos?', mustLock: 'Esto está protegido con tu bloqueo.',
  },
  en: {
    goalDefault: 'Savings', title: 'Care for your money', wAdded: 'Done, I saved {name}: {kind} {date} ({left}). I’ll warn you before.', wKindW: 'the warranty ends on', wKindD: 'expires on', wUpdated: 'I changed the date for {name}: it expires on {date}.',
    wNeedDate: 'I need the date: say “{name} expires on March 15” or “lasts 2 years”.', wNeedName: 'What is it for? For example “the washer warranty expires on March 15, 2028”.',
    wPhotoAsk: 'If you like, send me the photo of the receipt or invoice (with the chat’s paperclip) and I’ll keep it on this device only.', wPhotoSaved: 'Done, I saved the photo for {name}. It stays on this device only.', wPhotoFail: 'I couldn’t save that photo. Try another one or free some space.', wPhotoWhich: 'Which warranty is the photo for? Say “add the photo to the washer warranty”.', wPhotoNone: 'I can’t find “{name}” in your warranties.', wPhotoGone: 'I removed the photo of {name}.',
    wNone: 'I have no warranties or expiry dates yet. Say “the washer warranty expires on March 15, 2028”.', wNoneSoon: 'Nothing expires in the next 60 days.',
    wHeader: 'Here is what I have:', wHeaderSoon: 'What expires soon:', wRemoved: 'I removed {name}.', wUnknown: 'I can’t find “{name}” in your warranties.', wFull: 'That is too many warranties ({n}); remove one.',
    left0: 'is today', left1: 'tomorrow', leftN: 'in {n} days', leftOver: 'it ended {n} days ago', leftMonths: 'in about {n} months',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Heads up: {name} expires {left} ({date}).', wWarnW: 'Heads up: the warranty on {name} ends {left} ({date}). If something is wrong, now is the time to claim it.',
    sNone: 'I don’t see charges that repeat. When you note your fixed payments or named receipts, I check them.', sHeader: 'I see {n} subscriptions, about {year} a year:', sItem: '{name}: {amount} {every}', sEveryM: 'a month', sEveryY: 'a year',
    sAsk: 'I noticed {name} charges you {amount} {every}. Do you still use it?', sKept: 'Great, I won’t bother you about {name}.', sStop: 'Got it. Cancel it in {name}’s app or website{when}. You would save {year} a year.',
    sStopRem: ' I’ll remind you on {date} so they don’t charge you again.', sCancelled: 'Noted: {name} is cancelled. You save {year} a year.', sUnknown: 'I don’t have “{name}” among your subscriptions.', sKnownBill: '(already in your fixed payments)', sRemindText: 'Cancel {name} today so they don’t charge you again.',
    gAdded: 'Goal “{name}”: {target}{due}.{weekly}', gDue: ' by {date}', gWeekly: ' Save {weekly} a week and you get there.', gUpdated: 'I set the goal “{name}” to {target}.',
    gSaved: '“{name}”: you have {saved} of {target} ({pct}%).{more}', gMore: ' {left} to go.', gWeeklyMore: ' {left} to go: about {weekly} a week.', gDone: 'You did it! “{name}” reached {target}. I’m so proud.',
    gTook: 'I took {amount} out of “{name}”. Now you have {saved} of {target}.', gNone: 'You have no goals yet. Say “I want to save 3000 for March”.', gWhich: 'Which goal? You have: {names}.', gUnknown: 'I can’t find that goal.', gRemoved: 'I removed the goal “{name}”.', gFull: 'You already have {n} goals; finish or remove one.',
    gHeader: 'Your goals:', gLine: '“{name}”: {saved} of {target} ({pct}%)', gWeeklyNote: 'Goal “{name}”: you have {saved} of {target} ({pct}%). This week you need {weekly}.', gWeeklyOk: 'Goal “{name}”: you have {saved} of {target} ({pct}%). You’re doing great.', gWeeklyNoDue: 'Goal “{name}”: you have {saved} of {target} ({pct}%). How much will you put away this week?',
    gLate: 'The date for “{name}” has passed and {left} is left. Shall we move it or leave it?', mustLock: 'This is protected by your lock.',
  },
  fr: {
    goalDefault: 'Épargne', title: 'Prendre soin de ton argent', wAdded: 'C’est noté : {name}, {kind} {date} ({left}). Je te préviens avant.', wKindW: 'la garantie se termine le', wKindD: 'expire le', wUpdated: 'J’ai changé la date de {name} : elle expire le {date}.',
    wNeedDate: 'Il me manque la date : dis « {name} expire le 15 mars » ou « dure 2 ans ».', wNeedName: 'C’est pour quoi ? Par exemple « la garantie du lave-linge expire le 15 mars 2028 ».',
    wPhotoAsk: 'Si tu veux, envoie-moi la photo du ticket ou de la facture (avec le trombone du chat) et je la garde uniquement sur cet appareil.', wPhotoSaved: 'C’est fait, j’ai gardé la photo de {name}. Elle reste uniquement sur cet appareil.', wPhotoFail: 'Je n’ai pas pu garder cette photo. Essaie-en une autre ou libère de la place.', wPhotoWhich: 'La photo est pour quelle garantie ? Dis « ajoute la photo à la garantie du lave-linge ».', wPhotoNone: 'Je ne trouve pas « {name} » parmi tes garanties.', wPhotoGone: 'J’ai retiré la photo de {name}.',
    wNone: 'Je n’ai encore aucune garantie ni échéance. Dis « la garantie du lave-linge expire le 15 mars 2028 ».', wNoneSoon: 'Rien n’expire dans les 60 prochains jours.',
    wHeader: 'Voici ce que j’ai :', wHeaderSoon: 'Ce qui expire bientôt :', wRemoved: 'J’ai retiré {name}.', wUnknown: 'Je ne trouve pas « {name} » parmi tes garanties.', wFull: 'Il y a trop de garanties ({n}) ; retires-en une.',
    left0: 'c’est aujourd’hui', left1: 'demain', leftN: 'dans {n} jours', leftOver: 'c’est fini depuis {n} jours', leftMonths: 'dans environ {n} mois',
    wWarn: '{name} : {kind} {date} ({left}).', wWarnDoc: 'Attention : {name} expire {left} ({date}).', wWarnW: 'Attention : la garantie de {name} se termine {left} ({date}). Si quelque chose ne va pas, c’est le moment de l’utiliser.',
    sNone: 'Je ne vois pas de prélèvements qui se répètent. Quand tu notes tes paiements fixes ou tes tickets avec un nom, je les vérifie.', sHeader: 'Je vois {n} abonnements, environ {year} par an :', sItem: '{name} : {amount} {every}', sEveryM: 'par mois', sEveryY: 'par an',
    sAsk: 'J’ai vu que {name} te prélève {amount} {every}. Tu l’utilises encore ?', sKept: 'Parfait, je ne te dérange plus avec {name}.', sStop: 'Compris. Résilie-le dans l’appli ou sur le site de {name}{when}. Tu économiserais {year} par an.',
    sStopRem: ' Je te rappelle le {date} pour qu’on ne te prélève pas encore.', sCancelled: 'Noté : {name} est résilié. Tu économises {year} par an.', sUnknown: 'Je n’ai pas « {name} » parmi tes abonnements.', sKnownBill: '(déjà dans tes paiements fixes)', sRemindText: 'Résilie {name} aujourd’hui pour qu’on ne te prélève pas encore.',
    gAdded: 'Objectif « {name} » : {target}{due}.{weekly}', gDue: ' pour le {date}', gWeekly: ' Si tu mets {weekly} de côté par semaine, tu y arrives.', gUpdated: 'J’ai réglé l’objectif « {name} » à {target}.',
    gSaved: '« {name} » : tu as {saved} sur {target} ({pct} %).{more}', gMore: ' Il reste {left}.', gWeeklyMore: ' Il reste {left} : environ {weekly} par semaine.', gDone: 'Tu l’as fait ! « {name} » a atteint {target}. Je suis très fière.',
    gTook: 'J’ai retiré {amount} de « {name} ». Tu as maintenant {saved} sur {target}.', gNone: 'Tu n’as pas encore d’objectif. Dis « je veux économiser 3000 pour mars ».', gWhich: 'Quel objectif ? Tu as : {names}.', gUnknown: 'Je ne trouve pas cet objectif.', gRemoved: 'J’ai retiré l’objectif « {name} ».', gFull: 'Tu as déjà {n} objectifs ; termine-en un ou retires-en un.',
    gHeader: 'Tes objectifs :', gLine: '« {name} » : {saved} sur {target} ({pct} %)', gWeeklyNote: 'Objectif « {name} » : tu as {saved} sur {target} ({pct} %). Cette semaine il faut {weekly}.', gWeeklyOk: 'Objectif « {name} » : tu as {saved} sur {target} ({pct} %). Tu es très bien.', gWeeklyNoDue: 'Objectif « {name} » : tu as {saved} sur {target} ({pct} %). Combien mets-tu de côté cette semaine ?',
    gLate: 'La date de « {name} » est passée et il reste {left}. On la déplace ou on la laisse ?', mustLock: 'C’est protégé par ton verrouillage.',
  },
  pt: {
    goalDefault: 'Poupança', title: 'Cuidar do seu dinheiro', wAdded: 'Pronto, guardei {name}: {kind} {date} ({left}). Aviso antes.', wKindW: 'a garantia vence em', wKindD: 'vence em', wUpdated: 'Mudei a data de {name}: vence em {date}.',
    wNeedDate: 'Falta a data: diga «{name} vence em 15 de março» ou «dura 2 anos».', wNeedName: 'É de quê? Por exemplo «a garantia da máquina de lavar vence em 15 de março de 2028».',
    wPhotoAsk: 'Se quiser, mande a foto do recibo ou da nota (com o clipe do chat) e eu guardo só neste aparelho.', wPhotoSaved: 'Pronto, guardei a foto de {name}. Fica só neste aparelho.', wPhotoFail: 'Não consegui guardar essa foto. Tente outra ou libere espaço.', wPhotoWhich: 'A foto é de qual garantia? Diga «adiciona a foto à garantia da máquina de lavar».', wPhotoNone: 'Não encontro «{name}» entre suas garantias.', wPhotoGone: 'Tirei a foto de {name}.',
    wNone: 'Ainda não tenho garantias nem vencimentos. Diga «a garantia da máquina de lavar vence em 15 de março de 2028».', wNoneSoon: 'Nada vence nos próximos 60 dias.',
    wHeader: 'Isto é o que tenho:', wHeaderSoon: 'O que vence logo:', wRemoved: 'Tirei {name}.', wUnknown: 'Não encontro «{name}» entre suas garantias.', wFull: 'São garantias demais ({n}); tire alguma.',
    left0: 'é hoje', left1: 'amanhã', leftN: 'em {n} dias', leftOver: 'venceu há {n} dias', leftMonths: 'em uns {n} meses',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Atenção: {name} vence {left} ({date}).', wWarnW: 'Atenção: a garantia de {name} termina {left} ({date}). Se algo falhar, é a hora de reclamar.',
    sNone: 'Não vejo cobranças que se repetem. Quando anotar seus pagamentos fixos ou recibos com nome, eu confiro.', sHeader: 'Vejo {n} assinaturas, uns {year} por ano:', sItem: '{name}: {amount} {every}', sEveryM: 'por mês', sEveryY: 'por ano',
    sAsk: 'Vi que {name} cobra {amount} {every}. Você ainda usa?', sKept: 'Perfeito, não incomodo mais sobre {name}.', sStop: 'Entendi. Cancele no app ou site de {name}{when}. Você economizaria {year} por ano.',
    sStopRem: ' Aviso em {date} para não cobrarem de novo.', sCancelled: 'Anotado: {name} está cancelada. Você economiza {year} por ano.', sUnknown: 'Não tenho «{name}» entre suas assinaturas.', sKnownBill: '(já está nos seus pagamentos fixos)', sRemindText: 'Cancele {name} hoje para não cobrarem de novo.',
    gAdded: 'Meta «{name}»: {target}{due}.{weekly}', gDue: ' até {date}', gWeekly: ' Se guardar {weekly} por semana, chega lá.', gUpdated: 'Ajustei a meta «{name}» para {target}.',
    gSaved: '«{name}»: você tem {saved} de {target} ({pct} %).{more}', gMore: ' Faltam {left}.', gWeeklyMore: ' Faltam {left}: uns {weekly} por semana.', gDone: 'Você conseguiu! «{name}» chegou a {target}. Estou muito orgulhosa.',
    gTook: 'Tirei {amount} de «{name}». Agora você tem {saved} de {target}.', gNone: 'Você ainda não tem metas. Diga «quero juntar 3000 para março».', gWhich: 'Qual meta? Você tem: {names}.', gUnknown: 'Não encontro essa meta.', gRemoved: 'Tirei a meta «{name}».', gFull: 'Você já tem {n} metas; termine ou tire uma.',
    gHeader: 'Suas metas:', gLine: '«{name}»: {saved} de {target} ({pct} %)', gWeeklyNote: 'Meta «{name}»: você tem {saved} de {target} ({pct} %). Esta semana precisa de {weekly}.', gWeeklyOk: 'Meta «{name}»: você tem {saved} de {target} ({pct} %). Está indo muito bem.', gWeeklyNoDue: 'Meta «{name}»: você tem {saved} de {target} ({pct} %). Quanto vai guardar esta semana?',
    gLate: 'A data de «{name}» passou e faltam {left}. Movemos ou deixamos?', mustLock: 'Isto está protegido pelo seu bloqueio.',
  },
  de: {
    goalDefault: 'Sparziel', title: 'Dein Geld im Blick', wAdded: 'Erledigt, ich habe {name} gespeichert: {kind} {date} ({left}). Ich sage vorher Bescheid.', wKindW: 'die Garantie endet am', wKindD: 'läuft ab am', wUpdated: 'Ich habe das Datum von {name} geändert: läuft am {date} ab.',
    wNeedDate: 'Mir fehlt das Datum: sag „{name} läuft am 15. März ab“ oder „dauert 2 Jahre“.', wNeedName: 'Wofür ist es? Zum Beispiel „die Garantie der Waschmaschine läuft am 15. März 2028 ab“.',
    wPhotoAsk: 'Wenn du magst, schick mir das Foto vom Beleg oder der Rechnung (mit der Büroklammer im Chat), ich speichere es nur auf diesem Gerät.', wPhotoSaved: 'Erledigt, ich habe das Foto für {name} gespeichert. Es bleibt nur auf diesem Gerät.', wPhotoFail: 'Ich konnte das Foto nicht speichern. Versuch ein anderes oder schaffe Platz.', wPhotoWhich: 'Für welche Garantie ist das Foto? Sag „füge das Foto zur Garantie der Waschmaschine hinzu“.', wPhotoNone: 'Ich finde „{name}“ nicht bei deinen Garantien.', wPhotoGone: 'Ich habe das Foto von {name} entfernt.',
    wNone: 'Ich habe noch keine Garantien oder Ablaufdaten. Sag „die Garantie der Waschmaschine läuft am 15. März 2028 ab“.', wNoneSoon: 'In den nächsten 60 Tagen läuft nichts ab.',
    wHeader: 'Das habe ich:', wHeaderSoon: 'Was bald abläuft:', wRemoved: 'Ich habe {name} entfernt.', wUnknown: 'Ich finde „{name}“ nicht bei deinen Garantien.', wFull: 'Das sind zu viele Garantien ({n}); entferne eine.',
    left0: 'ist heute', left1: 'morgen', leftN: 'in {n} Tagen', leftOver: 'schon vor {n} Tagen abgelaufen', leftMonths: 'in etwa {n} Monaten',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Achtung: {name} läuft {left} ab ({date}).', wWarnW: 'Achtung: die Garantie für {name} endet {left} ({date}). Wenn etwas nicht stimmt, ist jetzt der Moment, sie zu nutzen.',
    sNone: 'Ich sehe keine wiederkehrenden Abbuchungen. Wenn du feste Zahlungen oder benannte Belege einträgst, prüfe ich sie.', sHeader: 'Ich sehe {n} Abos, etwa {year} im Jahr:', sItem: '{name}: {amount} {every}', sEveryM: 'im Monat', sEveryY: 'im Jahr',
    sAsk: 'Mir ist aufgefallen, dass {name} {amount} {every} abbucht. Nutzt du es noch?', sKept: 'Super, ich lasse dich mit {name} in Ruhe.', sStop: 'Verstanden. Kündige es in der App oder auf der Seite von {name}{when}. Du würdest {year} im Jahr sparen.',
    sStopRem: ' Ich erinnere dich am {date}, damit nicht nochmal abgebucht wird.', sCancelled: 'Notiert: {name} ist gekündigt. Du sparst {year} im Jahr.', sUnknown: '„{name}“ habe ich nicht bei deinen Abos.', sKnownBill: '(schon bei deinen festen Zahlungen)', sRemindText: 'Kündige {name} heute, damit nicht nochmal abgebucht wird.',
    gAdded: 'Ziel „{name}“: {target}{due}.{weekly}', gDue: ' bis {date}', gWeekly: ' Wenn du {weekly} pro Woche sparst, schaffst du es.', gUpdated: 'Ich habe das Ziel „{name}“ auf {target} gesetzt.',
    gSaved: '„{name}“: du hast {saved} von {target} ({pct} %).{more}', gMore: ' Es fehlen {left}.', gWeeklyMore: ' Es fehlen {left}: etwa {weekly} pro Woche.', gDone: 'Geschafft! „{name}“ hat {target} erreicht. Ich bin so stolz.',
    gTook: 'Ich habe {amount} aus „{name}“ genommen. Jetzt hast du {saved} von {target}.', gNone: 'Du hast noch keine Ziele. Sag „ich will 3000 bis März sparen“.', gWhich: 'Welches Ziel? Du hast: {names}.', gUnknown: 'Dieses Ziel finde ich nicht.', gRemoved: 'Ich habe das Ziel „{name}“ entfernt.', gFull: 'Du hast schon {n} Ziele; schließe eins ab oder entferne es.',
    gHeader: 'Deine Ziele:', gLine: '„{name}“: {saved} von {target} ({pct} %)', gWeeklyNote: 'Ziel „{name}“: du hast {saved} von {target} ({pct} %). Diese Woche brauchst du {weekly}.', gWeeklyOk: 'Ziel „{name}“: du hast {saved} von {target} ({pct} %). Du machst das super.', gWeeklyNoDue: 'Ziel „{name}“: du hast {saved} von {target} ({pct} %). Wie viel legst du diese Woche zurück?',
    gLate: 'Das Datum für „{name}“ ist vorbei, es fehlen {left}. Verschieben wir es oder lassen wir es?', mustLock: 'Das ist durch deine Sperre geschützt.',
  },
  it: {
    goalDefault: 'Risparmio', title: 'Prenditi cura dei tuoi soldi', wAdded: 'Fatto, ho salvato {name}: {kind} {date} ({left}). Ti avviso prima.', wKindW: 'la garanzia scade il', wKindD: 'scade il', wUpdated: 'Ho cambiato la data di {name}: scade il {date}.',
    wNeedDate: 'Mi manca la data: di’ «{name} scade il 15 marzo» o «dura 2 anni».', wNeedName: 'Di che cosa è? Per esempio «la garanzia della lavatrice scade il 15 marzo 2028».',
    wPhotoAsk: 'Se vuoi, mandami la foto dello scontrino o della fattura (con la graffetta della chat) e la tengo solo su questo dispositivo.', wPhotoSaved: 'Fatto, ho salvato la foto di {name}. Resta solo su questo dispositivo.', wPhotoFail: 'Non sono riuscita a salvare la foto. Prova con un’altra o libera spazio.', wPhotoWhich: 'Di quale garanzia è la foto? Di’ «aggiungi la foto alla garanzia della lavatrice».', wPhotoNone: 'Non trovo «{name}» tra le tue garanzie.', wPhotoGone: 'Ho tolto la foto di {name}.',
    wNone: 'Non ho ancora garanzie né scadenze. Di’ «la garanzia della lavatrice scade il 15 marzo 2028».', wNoneSoon: 'Non scade niente nei prossimi 60 giorni.',
    wHeader: 'Ecco cosa ho:', wHeaderSoon: 'Cosa scade presto:', wRemoved: 'Ho tolto {name}.', wUnknown: 'Non trovo «{name}» tra le tue garanzie.', wFull: 'Troppe garanzie ({n}); toglinene una.',
    left0: 'è oggi', left1: 'domani', leftN: 'tra {n} giorni', leftOver: 'è scaduta {n} giorni fa', leftMonths: 'tra circa {n} mesi',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Attenzione: {name} scade {left} ({date}).', wWarnW: 'Attenzione: la garanzia di {name} finisce {left} ({date}). Se qualcosa non va, è il momento di usarla.',
    sNone: 'Non vedo addebiti che si ripetono. Quando annoti i pagamenti fissi o le ricevute con un nome, li controllo.', sHeader: 'Vedo {n} abbonamenti, circa {year} all’anno:', sItem: '{name}: {amount} {every}', sEveryM: 'al mese', sEveryY: 'all’anno',
    sAsk: 'Ho visto che {name} ti addebita {amount} {every}. Lo usi ancora?', sKept: 'Perfetto, non ti disturbo più con {name}.', sStop: 'Capito. Disdicilo nell’app o sul sito di {name}{when}. Risparmieresti {year} all’anno.',
    sStopRem: ' Ti avviso il {date} così non ti addebitano di nuovo.', sCancelled: 'Segnato: {name} è disdetto. Risparmi {year} all’anno.', sUnknown: 'Non ho «{name}» tra i tuoi abbonamenti.', sKnownBill: '(già nei tuoi pagamenti fissi)', sRemindText: 'Disdici {name} oggi così non ti addebitano di nuovo.',
    gAdded: 'Obiettivo «{name}»: {target}{due}.{weekly}', gDue: ' per il {date}', gWeekly: ' Se metti da parte {weekly} a settimana, ci arrivi.', gUpdated: 'Ho impostato l’obiettivo «{name}» a {target}.',
    gSaved: '«{name}»: hai {saved} su {target} ({pct} %).{more}', gMore: ' Mancano {left}.', gWeeklyMore: ' Mancano {left}: circa {weekly} a settimana.', gDone: 'Ce l’hai fatta! «{name}» ha raggiunto {target}. Sono molto orgogliosa.',
    gTook: 'Ho tolto {amount} da «{name}». Ora hai {saved} su {target}.', gNone: 'Non hai ancora obiettivi. Di’ «voglio risparmiare 3000 per marzo».', gWhich: 'Quale obiettivo? Hai: {names}.', gUnknown: 'Non trovo quell’obiettivo.', gRemoved: 'Ho tolto l’obiettivo «{name}».', gFull: 'Hai già {n} obiettivi; finiscine uno o toglilo.',
    gHeader: 'I tuoi obiettivi:', gLine: '«{name}»: {saved} su {target} ({pct} %)', gWeeklyNote: 'Obiettivo «{name}»: hai {saved} su {target} ({pct} %). Questa settimana servono {weekly}.', gWeeklyOk: 'Obiettivo «{name}»: hai {saved} su {target} ({pct} %). Stai andando benissimo.', gWeeklyNoDue: 'Obiettivo «{name}»: hai {saved} su {target} ({pct} %). Quanto metti da parte questa settimana?',
    gLate: 'La data di «{name}» è passata e mancano {left}. La spostiamo o la lasciamo?', mustLock: 'È protetto dal tuo blocco.',
  },
  ru: {
    goalDefault: 'Накопления', title: 'Забота о деньгах', wAdded: 'Готово, сохранила {name}: {kind} {date} ({left}). Предупрежу заранее.', wKindW: 'гарантия заканчивается', wKindD: 'истекает', wUpdated: 'Изменила дату для {name}: истекает {date}.',
    wNeedDate: 'Нужна дата: скажи «{name} истекает 15 марта» или «действует 2 года».', wNeedName: 'Для чего это? Например: «гарантия на стиральную машину истекает 15 марта 2028».',
    wPhotoAsk: 'Если хочешь, пришли фото чека или накладной (скрепкой в чате), и я сохраню его только на этом устройстве.', wPhotoSaved: 'Готово, сохранила фото для {name}. Оно останется только на этом устройстве.', wPhotoFail: 'Не получилось сохранить это фото. Попробуй другое или освободи место.', wPhotoWhich: 'Для какой гарантии фото? Скажи «добавь фото к гарантии на стиральную машину».', wPhotoNone: 'Не нахожу «{name}» среди твоих гарантий.', wPhotoGone: 'Убрала фото для {name}.',
    wNone: 'У меня пока нет гарантий и сроков. Скажи «гарантия на стиральную машину истекает 15 марта 2028».', wNoneSoon: 'В ближайшие 60 дней ничего не истекает.',
    wHeader: 'Вот что у меня есть:', wHeaderSoon: 'Что скоро истекает:', wRemoved: 'Убрала {name}.', wUnknown: 'Не нахожу «{name}» среди твоих гарантий.', wFull: 'Слишком много гарантий ({n}); убери какую-нибудь.',
    left0: 'это сегодня', left1: 'завтра', leftN: 'через {n} дн.', leftOver: 'истекла {n} дн. назад', leftMonths: 'примерно через {n} мес.',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Внимание: {name} истекает {left} ({date}).', wWarnW: 'Внимание: гарантия на {name} заканчивается {left} ({date}). Если что-то не так, сейчас самое время.',
    sNone: 'Не вижу повторяющихся списаний. Когда запишешь постоянные платежи или чеки с названием, я проверю.', sHeader: 'Вижу подписок: {n}, примерно {year} в год:', sItem: '{name}: {amount} {every}', sEveryM: 'в месяц', sEveryY: 'в год',
    sAsk: 'Я заметила, что {name} списывает {amount} {every}. Ты ещё этим пользуешься?', sKept: 'Отлично, больше не беспокою насчёт {name}.', sStop: 'Поняла. Отмени в приложении или на сайте {name}{when}. Сэкономишь {year} в год.',
    sStopRem: ' Напомню {date}, чтобы не списали снова.', sCancelled: 'Записала: {name} отменена. Экономишь {year} в год.', sUnknown: 'У меня нет «{name}» среди подписок.', sKnownBill: '(уже в постоянных платежах)', sRemindText: 'Отмени {name} сегодня, чтобы не списали снова.',
    gAdded: 'Цель «{name}»: {target}{due}.{weekly}', gDue: ' к {date}', gWeekly: ' Откладывай {weekly} в неделю — и успеешь.', gUpdated: 'Установила цель «{name}» на {target}.',
    gSaved: '«{name}»: накоплено {saved} из {target} ({pct} %).{more}', gMore: ' Осталось {left}.', gWeeklyMore: ' Осталось {left}: примерно {weekly} в неделю.', gDone: 'Получилось! «{name}» достигла {target}. Я так горжусь.',
    gTook: 'Сняла {amount} с «{name}». Теперь {saved} из {target}.', gNone: 'Целей пока нет. Скажи «хочу накопить 3000 к марту».', gWhich: 'Какая цель? У тебя: {names}.', gUnknown: 'Не нахожу эту цель.', gRemoved: 'Убрала цель «{name}».', gFull: 'Уже {n} целей; закончи или убери одну.',
    gHeader: 'Твои цели:', gLine: '«{name}»: {saved} из {target} ({pct} %)', gWeeklyNote: 'Цель «{name}»: {saved} из {target} ({pct} %). На этой неделе нужно {weekly}.', gWeeklyOk: 'Цель «{name}»: {saved} из {target} ({pct} %). У тебя отлично получается.', gWeeklyNoDue: 'Цель «{name}»: {saved} из {target} ({pct} %). Сколько отложишь на этой неделе?',
    gLate: 'Срок для «{name}» прошёл, осталось {left}. Перенесём или оставим?', mustLock: 'Это защищено твоей блокировкой.',
  },
  ja: {
    goalDefault: '貯金', title: 'お金のお世話', wAdded: 'うん、{name}を保存したよ：{kind}{date}（{left}）。前もって知らせるね。', wKindW: '保証は次の日まで：', wKindD: '期限は', wUpdated: '{name}の日付を変えたよ：{date}までだよ。',
    wNeedDate: '日付がほしいな。「{name}の期限は3月15日」か「2年もつ」って言ってね。', wNeedName: '何のこと？たとえば「洗濯機の保証は2028年3月15日まで」って言ってね。',
    wPhotoAsk: 'よかったら、レシートか領収書の写真をチャットのクリップで送ってね。このスマホだけに保存するよ。', wPhotoSaved: '{name}の写真を保存したよ。このスマホだけに残るよ。', wPhotoFail: 'その写真は保存できなかったよ。別の写真を試すか、空き容量を作ってね。', wPhotoWhich: 'どの保証の写真？「洗濯機の保証に写真を追加して」って言ってね。', wPhotoNone: '保証の中に「{name}」が見つからないよ。', wPhotoGone: '{name}の写真を消したよ。',
    wNone: 'まだ保証や期限は保存してないよ。「洗濯機の保証は2028年3月15日まで」って言ってね。', wNoneSoon: '60日以内に切れるものはないよ。',
    wHeader: '今あるのはこれだよ：', wHeaderSoon: 'もうすぐ切れるもの：', wRemoved: '{name}を消したよ。', wUnknown: '保証の中に「{name}」が見つからないよ。', wFull: '保証が多すぎるよ（{n}件）。どれか消してね。',
    left0: '今日', left1: '明日', leftN: 'あと{n}日', leftOver: '{n}日前に切れたよ', leftMonths: 'あと約{n}か月',
    wWarn: '{name}：{kind}{date}（{left}）。', wWarnDoc: '注意：{name}は{left}で切れるよ（{date}）。', wWarnW: '注意：{name}の保証は{left}で終わるよ（{date}）。不具合があるなら今が使いどき。',
    sNone: '繰り返しの支払いは見当たらないよ。固定の支払いや名前つきのレシートを記録したら確認するね。', sHeader: 'サブスクは{n}件、年に約{year}だよ：', sItem: '{name}：{amount} {every}', sEveryM: '毎月', sEveryY: '毎年',
    sAsk: '{name}が{every}{amount}引き落とされてるみたい。まだ使ってる？', sKept: 'わかった、{name}のことはもう聞かないね。', sStop: 'わかったよ。{name}のアプリかサイトで解約してね{when}。年に{year}節約できるよ。',
    sStopRem: ' {date}に知らせるね、また引き落とされないように。', sCancelled: '記録したよ：{name}は解約済み。年に{year}節約だよ。', sUnknown: 'サブスクに「{name}」はないよ。', sKnownBill: '（固定の支払いに入ってるよ）', sRemindText: 'また引き落とされないように、今日{name}を解約してね。',
    gAdded: '目標「{name}」：{target}{due}。{weekly}', gDue: '（{date}まで）', gWeekly: ' 毎週{weekly}貯めれば届くよ。', gUpdated: '目標「{name}」を{target}にしたよ。',
    gSaved: '「{name}」：{target}のうち{saved}（{pct}％）。{more}', gMore: ' あと{left}だよ。', gWeeklyMore: ' あと{left}：毎週約{weekly}だよ。', gDone: 'やったね！「{name}」が{target}に届いたよ。すごく誇らしい。',
    gTook: '「{name}」から{amount}を引いたよ。今は{target}のうち{saved}だよ。', gNone: 'まだ目標がないよ。「3月までに3000貯めたい」って言ってね。', gWhich: 'どの目標？ {names}があるよ。', gUnknown: 'その目標が見つからないよ。', gRemoved: '目標「{name}」を消したよ。', gFull: '目標がもう{n}個あるよ。どれか終えるか消してね。',
    gHeader: 'あなたの目標：', gLine: '「{name}」：{target}のうち{saved}（{pct}％）', gWeeklyNote: '目標「{name}」：{target}のうち{saved}（{pct}％）。今週は{weekly}ほしいな。', gWeeklyOk: '目標「{name}」：{target}のうち{saved}（{pct}％）。いい調子だよ。', gWeeklyNoDue: '目標「{name}」：{target}のうち{saved}（{pct}％）。今週はいくら貯める？',
    gLate: '「{name}」の日付が過ぎて、あと{left}だよ。動かす？そのままにする？', mustLock: 'これはロックで守られてるよ。',
  },
  vi: {
    goalDefault: 'Tiết kiệm', title: 'Chăm sóc tiền của bạn', wAdded: 'Xong, mình đã lưu {name}: {kind} {date} ({left}). Mình sẽ báo trước.', wKindW: 'bảo hành hết vào', wKindD: 'hết hạn vào', wUpdated: 'Mình đã đổi ngày của {name}: hết hạn vào {date}.',
    wNeedDate: 'Mình cần ngày: hãy nói «{name} hết hạn ngày 15 tháng 3» hoặc «kéo dài 2 năm».', wNeedName: 'Cái gì vậy? Ví dụ «bảo hành máy giặt hết hạn ngày 15 tháng 3 năm 2028».',
    wPhotoAsk: 'Nếu muốn, hãy gửi ảnh hóa đơn (bằng cái kẹp giấy trong chat), mình chỉ lưu trên thiết bị này.', wPhotoSaved: 'Xong, mình đã lưu ảnh của {name}. Ảnh chỉ nằm trên thiết bị này.', wPhotoFail: 'Mình không lưu được ảnh đó. Hãy thử ảnh khác hoặc giải phóng dung lượng.', wPhotoWhich: 'Ảnh này cho bảo hành nào? Hãy nói «thêm ảnh cho bảo hành máy giặt».', wPhotoNone: 'Mình không thấy «{name}» trong bảo hành của bạn.', wPhotoGone: 'Mình đã xóa ảnh của {name}.',
    wNone: 'Mình chưa có bảo hành hay hạn nào. Hãy nói «bảo hành máy giặt hết hạn ngày 15 tháng 3 năm 2028».', wNoneSoon: '60 ngày tới không có gì hết hạn.',
    wHeader: 'Đây là những gì mình có:', wHeaderSoon: 'Những gì sắp hết hạn:', wRemoved: 'Mình đã bỏ {name}.', wUnknown: 'Mình không thấy «{name}» trong bảo hành của bạn.', wFull: 'Quá nhiều bảo hành ({n}); hãy bỏ bớt.',
    left0: 'là hôm nay', left1: 'ngày mai', leftN: 'còn {n} ngày', leftOver: 'đã hết hạn {n} ngày trước', leftMonths: 'khoảng {n} tháng nữa',
    wWarn: '{name}: {kind} {date} ({left}).', wWarnDoc: 'Lưu ý: {name} hết hạn {left} ({date}).', wWarnW: 'Lưu ý: bảo hành của {name} kết thúc {left} ({date}). Nếu có trục trặc thì bây giờ là lúc.',
    sNone: 'Mình không thấy khoản thu lặp lại. Khi bạn ghi các khoản thanh toán cố định hoặc biên lai có tên, mình sẽ kiểm tra.', sHeader: 'Mình thấy {n} gói đăng ký, khoảng {year} mỗi năm:', sItem: '{name}: {amount} {every}', sEveryM: 'mỗi tháng', sEveryY: 'mỗi năm',
    sAsk: 'Mình thấy {name} thu {amount} {every}. Bạn còn dùng không?', sKept: 'Tốt, mình sẽ không hỏi về {name} nữa.', sStop: 'Mình hiểu rồi. Hãy hủy trong app hoặc trang của {name}{when}. Bạn sẽ tiết kiệm {year} mỗi năm.',
    sStopRem: ' Mình sẽ nhắc vào {date} để họ không thu thêm.', sCancelled: 'Đã ghi: {name} đã hủy. Bạn tiết kiệm {year} mỗi năm.', sUnknown: 'Mình không có «{name}» trong các gói đăng ký.', sKnownBill: '(đã có trong thanh toán cố định)', sRemindText: 'Hãy hủy {name} hôm nay để họ không thu thêm.',
    gAdded: 'Mục tiêu «{name}»: {target}{due}.{weekly}', gDue: ' trước {date}', gWeekly: ' Mỗi tuần để dành {weekly} là đủ.', gUpdated: 'Mình đặt mục tiêu «{name}» thành {target}.',
    gSaved: '«{name}»: bạn có {saved}/{target} ({pct}%).{more}', gMore: ' Còn thiếu {left}.', gWeeklyMore: ' Còn thiếu {left}: khoảng {weekly} mỗi tuần.', gDone: 'Bạn làm được rồi! «{name}» đã đạt {target}. Mình rất tự hào.',
    gTook: 'Mình đã rút {amount} khỏi «{name}». Giờ bạn có {saved}/{target}.', gNone: 'Bạn chưa có mục tiêu nào. Hãy nói «tôi muốn tiết kiệm 3000 trước tháng 3».', gWhich: 'Mục tiêu nào? Bạn có: {names}.', gUnknown: 'Mình không thấy mục tiêu đó.', gRemoved: 'Mình đã bỏ mục tiêu «{name}».', gFull: 'Bạn đã có {n} mục tiêu; hãy hoàn thành hoặc bỏ bớt.',
    gHeader: 'Mục tiêu của bạn:', gLine: '«{name}»: {saved}/{target} ({pct}%)', gWeeklyNote: 'Mục tiêu «{name}»: bạn có {saved}/{target} ({pct}%). Tuần này cần {weekly}.', gWeeklyOk: 'Mục tiêu «{name}»: bạn có {saved}/{target} ({pct}%). Bạn đang làm rất tốt.', gWeeklyNoDue: 'Mục tiêu «{name}»: bạn có {saved}/{target} ({pct}%). Tuần này bạn để dành bao nhiêu?',
    gLate: 'Ngày của «{name}» đã qua và còn thiếu {left}. Dời lại hay giữ nguyên?', mustLock: 'Mục này được bảo vệ bằng khóa của bạn.',
  },
};
export const lines = (lang) => T[lang] || T.en;

// ---- formatting helpers (the caller gives the phone's locale and the book's own currency)
export function dayText(key, locale = 'en') {
  try { return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(keyToDate(key)); } catch { return String(key); }
}
/** «mañana», «en 12 días», «en unos 5 meses», «ya venció hace 3 días». */
export function leftText(key, now, lang) {
  const L = lines(lang);
  const d = daysUntil(key, now);
  if (d < 0) return fill(L.leftOver, { n: -d });
  if (d === 0) return L.left0;
  if (d === 1) return L.left1;
  if (d > 90) return fill(L.leftMonths, { n: Math.round(d / 30) });
  return fill(L.leftN, { n: d });
}

export function addedLine(item, updated, lang, locale, now = Date.now()) {
  const L = lines(lang);
  const date = dayText(item.exp, locale);
  if (updated) return fill(L.wUpdated, { name: item.name, date });
  return fill(L.wAdded, { name: item.name, kind: item.doc ? L.wKindD : L.wKindW, date, left: leftText(item.exp, now, lang) });
}
export function warnLine(item, lang, locale, now = Date.now()) {
  const L = lines(lang);
  const o = { name: item.name, date: dayText(item.exp, locale), left: leftText(item.exp, now, lang) };
  return fill(item.doc ? L.wWarnDoc : L.wWarnW, o);
}
export function listWarrantyLines(book, lang, locale, soon, now = Date.now()) {
  const L = lines(lang);
  let list = [...book.warr].sort((a, b) => a.exp - b.exp);
  if (soon) list = list.filter((x) => daysUntil(x.exp, now) <= 60);
  if (!list.length) return soon && book.warr.length ? L.wNoneSoon : L.wNone;
  const rows = list.slice(0, 6).map((x) => `${x.name}: ${dayText(x.exp, locale)} (${leftText(x.exp, now, lang)})`);
  return `${soon ? L.wHeaderSoon : L.wHeader} ${rows.join('; ')}.${list.length > 6 ? ' …' : ''}`;
}
const every = (s, L) => (s.every === 'year' ? L.sEveryY : L.sEveryM);
export function subsList(list, lang, locale, own) {
  const L = lines(lang);
  if (!list.length) return L.sNone;
  const year = list.filter((s) => s.cur === own).reduce((n, s) => n + yearly(s), 0);
  const head = fill(L.sHeader, { n: list.length, year: money(Math.round(year), own, locale) });
  const rows = list.slice(0, 6).map((s) => `${fill(L.sItem, { name: s.name, amount: money(s.amount, s.cur, locale), every: every(s, L) })}${s.known ? ` ${L.sKnownBill}` : ''}`);
  return `${head} ${rows.join('; ')}.`;
}
export function subAsk(s, lang, locale) {
  const L = lines(lang);
  return fill(L.sAsk, { name: s.name, amount: money(s.amount, s.cur, locale), every: every(s, L) });
}
export function subStopLine(s, lang, locale, remindKey) {
  const L = lines(lang);
  const when = s.next ? ` (${dayText(s.next, locale)})` : '';
  const rem = remindKey ? fill(L.sStopRem, { date: dayText(remindKey, locale) }) : '';
  return fill(L.sStop, { name: s.name, when, year: money(yearly(s), s.cur, locale) }) + rem;
}

export function goalAddedLine(g, updated, lang, locale, now = Date.now()) {
  const L = lines(lang);
  if (updated) return fill(L.gUpdated, { name: g.name, target: money(g.target, g.cur, locale) });
  const p = goalPlan(g, now);
  return fill(L.gAdded, {
    name: g.name, target: money(g.target, g.cur, locale), due: g.due ? fill(L.gDue, { date: dayText(g.due, locale) }) : '',
    weekly: g.due && p.weekly > 0 && p.weeks > 0 ? fill(L.gWeekly, { weekly: money(p.weekly, g.cur, locale) }) : '',
  });
}
export function goalSavedLine(g, lang, locale, now = Date.now()) {
  const L = lines(lang);
  const p = goalPlan(g, now);
  const o = { name: g.name, saved: money(g.saved, g.cur, locale), target: money(g.target, g.cur, locale), pct: p.pct, left: money(p.left, g.cur, locale), weekly: money(p.weekly, g.cur, locale) };
  if (g.doneAt) return fill(L.gDone, o);
  return fill(L.gSaved, { ...o, more: fill(p.weekly > 0 && g.due ? L.gWeeklyMore : L.gMore, o) });
}
export function goalTookLine(g, amount, lang, locale) {
  return fill(lines(lang).gTook, { name: g.name, amount: money(amount, g.cur, locale), saved: money(g.saved, g.cur, locale), target: money(g.target, g.cur, locale) });
}
export function goalListLine(book, lang, locale, now = Date.now()) {
  const L = lines(lang);
  const open = openGoals(book);
  if (!open.length) return L.gNone;
  const rows = open.map((g) => fill(L.gLine, { name: g.name, saved: money(g.saved, g.cur, locale), target: money(g.target, g.cur, locale), pct: goalPlan(g, now).pct }));
  return `${L.gHeader} ${rows.join('; ')}.`;
}
/** The weekly nudge, said fresh each time (care.js renews the reminder): what she says on Monday. */
export function goalWeeklyLine(g, lang, locale, now = Date.now()) {
  const L = lines(lang);
  const p = goalPlan(g, now);
  const o = { name: g.name, saved: money(g.saved, g.cur, locale), target: money(g.target, g.cur, locale), pct: p.pct, weekly: money(p.weekly, g.cur, locale), left: money(p.left, g.cur, locale) };
  if (g.due && p.late) return fill(L.gLate, o);
  if (!g.due) return fill(L.gWeeklyNoDue, o);
  return fill(p.ahead && p.weekly <= 0 ? L.gWeeklyOk : L.gWeeklyNote, o);
}
export { fill };
