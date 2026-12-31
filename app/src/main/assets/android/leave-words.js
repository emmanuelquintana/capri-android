// Hora de salir (1.18): sus palabras para «¿a qué hora tengo que salir?» y los trayectos, en las 9 lenguas, entendidas AQUÍ con
// patrones (nunca una IA). Pura: sin pantalla ni puente, así corre en Node (tools/tests/leave-words.test.mjs).
//   parse(text, lang):        null | { kind:'ask' } | { kind:'list' } | { kind:'on' } | { kind:'off' } | { kind:'delete', name }
//                             | { kind:'prep', min } | { kind:'trip', name, min, mode }
//   parseMinutes(text):       { min, mode|null } cuando TODA la frase es un tiempo («40 minutos», «una hora y media»), o null
//   words(lang), modeName(lang, mode), line*(lang, ...): sus líneas (cada una acepta un pick(list) opcional; por defecto la primera)
// Lo que no es de aquí (recordatorios, alarmas, hábitos, la agenda) da null: ver REMIND, ALARM y HABIT.

import { MODES, MAX_PLACES, LIMITS, fold } from './leave-core.js';
import { clockOf } from './calendar-link-core.js';

const first = (l) => l[0];
const pickWith = (pick) => (typeof pick === 'function' ? pick : first);
const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');

// ---------- the words, as the recognizer writes them: folded (no accents, lower case) ----------
const RX = (latin, jp = '') => new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${jp ? `|${jp}` : ''}`, 'iu');
const PUNCT = /[¿?¡!.,;:«»“”"()「」『』、。！？：（）]/gu;
/** The sentence with punctuation turned into spaces (the case is kept: names keep their capitals and accents). */
const tidy = (raw) => String(raw ?? '').replace(PUNCT, ' ').replace(/\s+/gu, ' ').trim();

const REMIND = RX(String.raw`recuerda\p{L}*|recordatorio\p{L}*|recordar|remind\p{L}*|rappel\p{L}*|lembr\p{L}*|erinner\p{L}*|erinnerung|ricord\p{L}*|напомни\p{L}*|nhac\p{L}*|リマインド`);
const ALARM = RX(String.raw`alarm\p{L}*|despertador\p{L}*|temporizador\p{L}*|timer|cronometro|stopwatch|minuteur|wecker|sveglia|будильник\p{L}*|таймер\p{L}*|секундомер\p{L}*|bao thuc|hen gio|アラーム|タイマー`);
const HABIT = RX(String.raw`habitos?|habits?|habitudes?|gewohnheit\p{L}*|abitud\p{L}*|abitudini|привычк\p{L}*|thoi quen|習慣`);

const ASK_TIME = RX(String.raw`a que hora|a que horas|cuando|when|a quelle heure|quand|wann|a che ora|quando|во сколько|когда|may gio|khi nao`, 'いつ|何時');
const ASK_GO = RX(String.raw`salir|salgo|salgas|salimos|salga|irme|me voy|partir|sortir|sair|leave|losgehen|gehen|uscire|esco|выйти|выходить|выехать|ra ngoai|ra di|phai di|go out|set off`, '出る|出れば|出なきゃ|出発|出かけ|でかけ');
const LEAVE_NOUN = RX(
  String.raw`hora de salir|hora de salida|aviso de salir|aviso de salida|cuando salir|cuando salgo|time to leave|when to leave|leave time|heure de depart|quand partir|hora de sair|quando sair|wann losgehen|quando uscire|ora di uscire|когда выходить|время выходить|khi nao ra|gio ra`,
  '出発の時間|出発時間|出る時間',
);
const ON_V = RX(String.raw`activa|activar|activame|enciende|enciendelo|prende|pon|ponme|poner|encender|turn on|enable|active|activate|allume|activer|ative|ativar|aktivier\p{L}*|schalte\p{L}* ein|attiva|attivare|включи\p{L}*|bat`, 'オン|つけて');
const OFF_V = RX(String.raw`desactiva\p{L}*|apaga\p{L}*|apagar|quita\p{L}*|turn off|disable\p{L}*|desactive|desative|deaktivier\p{L}*|disattiva\p{L}*|выключи\p{L}*|tat|オフ|消して|消す|止め`);
const LIST = RX(String.raw`mis (?:trayectos|rutas|trajetos|trajets|tragitti|tiempos de viaje)|meine (?:wege|strecken)|my (?:trips|routes|commutes)|mes (?:trajets|itineraires)|meus trajetos|мои (?:маршруты|поездки)|duong di cua toi|tuyen duong cua toi|マイ経路|経路一覧`, '経路一覧');
const DEL_V = RX(String.raw`borra\p{L}*|elimina\p{L}*|quita\p{L}*|quitar|delete|remove|supprim\p{L}*|efface\p{L}*|apag\p{L}*|losch\p{L}*|entfern\p{L}*|cancella\p{L}*|rimuovi|togli|удал\p{L}*|убер\p{L}*|xoa|削除|消して`);
const TRIP_NOUN = RX(String.raw`trayectos?|rutas?|trajets?|trajetos?|tragitti?|fahrt\p{L}*|route|trip|journey|маршрут\p{L}*|duong|経路`);
const PREP = RX(String.raw`prepar\p{L}*|arregl\p{L}*|alist\p{L}*|vestirme|me visto|vorbereit\p{L}*|fertig\p{L}*|готов\p{L}*|собира\p{L}*|chuan bi|sua soan|準備|支度`);
const TIME_VERB = RX(String.raw`tardo|tardas|tarda|tardamos|tardan|tardar|necesito|me toma|me lleva|dauert|brauche|ci metto|ci impiego|prends|prend|занимает|mat|かかる|toma`);
const TRAVEL = RX(
  String.raw`trayecto\p{L}*|trajet\p{L}*|trajeto\p{L}*|tragitto\p{L}*|fahrt\p{L}*|anfahrt\p{L}*|journey|commute\p{L}*|trip|route\p{L}*|tardo|tardas|tarda|tardamos|tardan|demoro|demoras|demora|levo|leva|dauert|dauern|brauche|ci vuole|ci metto|ci impiego|impiego|dista|takes|take|drive|driving|ride|get there|from here|de aqui|da qui|d ici|depuis ici|pour aller|pour arriver|mets|met|prends|faut|von hier|отсюда|добираюсь|добираться|занимает|путь|дорога|tu day|mat|duong|かかる|かかり|ここから`,
  '道|かかる|かかり',
);
// the words that bring a place: «a», «hasta», «nach», «to»… (for a trip); «de» too, for «borra el trayecto de X»
const MARK_TRIP = new Set(['a', 'al', 'alla', 'hasta', 'verso', 'nach', 'zu', 'zur', 'zum', 'bis', 'ate', 'para', 'jusqu\'a', 'jusqua', 'до', 'в', 'на', 'to', 'till', 'until', 'den', 'toi']);
const MARK_DEL = new Set([...MARK_TRIP, 'de']);
// the little words a place may start with, skipped ("a escola", "the school", "get to school")
const ARTICLES = new Set(['la', 'el', 'los', 'las', 'the', 'le', 'les', 'der', 'die', 'das', 'dem', 'den', 'il', 'lo', 'gli', 'o', 'os', 'as', 'a', 'mi', 'my', 'mon', 'ma', 'mein', 'meine', 'get', 'to', 'go', 'there']);
const STOP = new Set(['son', 'es', 'dura', 'tarda', 'tardo', 'tardas', 'esta', 'queda', 'en', 'sind', 'ist', 'dauert', 'est', 'c\'est', 'это', 'занимает', 'por', 'via', 'con', 'with', 'by', 'in', 'per', 'fino', 'bang']);
const MODE_TOKENS = new Set(['coche', 'carro', 'auto', 'bus', 'camion', 'bici', 'bicicleta', 'caminando', 'andando', 'pie', 'walk', 'bike', 'car', 'metro', 'tren', 'fuß', 'fuss']);

// the numbers and units, folded: "dos", "two", "zwei", "два", "hai" → 2
const NUMW = new Map();
const numbers = (n, words) => { for (const w of words.split(' ')) NUMW.set(fold(w), n); };
numbers(1, 'un una uno une one an ein eine einen um uma один одна одну mot');
numbers(2, 'dos two deux dois duas zwei due два две hai');
numbers(3, 'tres three trois drei tre три ba');
numbers(4, 'cuatro four quatre vier quattro четыре');
numbers(5, 'cinco five cinq funf cinque пять nam');
numbers(6, 'seis six six sechs sei шесть sau');
numbers(7, 'siete seven sept sieben sette семь bay');
numbers(8, 'ocho eight huit acht otto восемь tam');
numbers(9, 'nueve nine neuf neun nove девять chin');
numbers(10, 'diez ten dix zehn dieci десять muoi');
numbers(11, 'once eleven onze elf undici одиннадцать');
numbers(12, 'doce twelve douze zwolf zwölf dodici двенадцать');
numbers(15, 'quince fifteen quinze funfzehn fünfzehn quindici пятнадцать');
numbers(20, 'veinte twenty vingt zwanzig venti двадцать');
const HALF = new Set(['media', 'medio', 'half', 'demi', 'demie', 'meia', 'halb', 'halbe', 'mezza', 'mezzo', 'половина']);
const CONJ = new Set(['y', 'and', 'et', 'und', 'e', 'и', 'va']);
const HOUR = new Set(['hora', 'horas', 'hour', 'hours', 'hr', 'hrs', 'h', 'heure', 'heures', 'stunde', 'stunden', 'std', 'ora', 'ore', 'час', 'часа', 'часов', 'ч', 'gio']);
const MINU = new Set(['min', 'mins', 'minuto', 'minutos', 'minute', 'minutes', 'minuten', 'minuti', 'minuta', 'минута', 'минуты', 'минут', 'мин', 'phut']);

/** A duration that starts at token i: { min, end } (end = the last token it uses), or null. */
function durationAt(toks, i) {
  const t = fold(toks[i] ?? '');
  if (!t) return null;
  let m = /^(\d{1,2})h(\d{2})$/u.exec(t);
  if (m) return { min: Number(m[1]) * 60 + Number(m[2]), end: i };
  m = /^(\d{1,3})(\p{L}+)$/u.exec(t);
  if (m && (HOUR.has(m[2]) || MINU.has(m[2]))) return { min: Number(m[1]) * (HOUR.has(m[2]) ? 60 : 1), end: i };
  if (t === 'полчаса') return { min: 30, end: i };
  if (HALF.has(t) && HOUR.has(fold(toks[i + 1] ?? ''))) return { min: 30, end: i + 1 };
  const n = /^\d{1,3}$/u.test(t) ? Number(t) : NUMW.get(t);
  let base = null;
  let end = i;
  if (n !== undefined && (HOUR.has(fold(toks[i + 1] ?? '')) || MINU.has(fold(toks[i + 1] ?? '')))) {
    base = n * (HOUR.has(fold(toks[i + 1])) ? 60 : 1);
    end = i + 1;
  } else if (HOUR.has(t)) {
    base = 60;
  } else {
    return null;
  }
  // «una hora y media», «hora y media», «une heure et demie», «eine Stunde und eine halbe»
  if (HOUR.has(fold(toks[end])) && CONJ.has(fold(toks[end + 1] ?? ''))) {
    if (HALF.has(fold(toks[end + 2] ?? ''))) return { min: base + 30, end: end + 2 };
    if (['eine', 'einen', 'une', 'un'].includes(fold(toks[end + 2] ?? '')) && HALF.has(fold(toks[end + 3] ?? ''))) return { min: base + 30, end: end + 3 };
  }
  return { min: base, end };
}
/** The first duration in the tokens: { min, start, end } or null. Japanese (no spaces) is read from the text. */
function findDuration(raw, toks) {
  for (let i = 0; i < toks.length; i++) {
    const d = durationAt(toks, i);
    if (d && d.min >= LIMITS.min[0] && d.min <= LIMITS.min[1]) return { ...d, start: i };
  }
  const h = /(\d{1,2})\s*時間(半)?/u.exec(raw);
  if (h) return { min: Number(h[1]) * 60 + (h[2] ? 30 : 0), start: -1, end: -1 };
  const m = /(\d{1,3})\s*分/u.exec(raw);
  if (m) return { min: Number(m[1]), start: -1, end: -1 };
  return null;
}

// the mode the words name (folded); null when none is said
const MODE_RX = {
  bike: RX(String.raw`bici|bicis|bicicleta|bicicletas|bike|bikes|bicycle|velo|bicyclette|fahrrad|rad|bicicletta|велосипед\p{L}*|xe dap`, '自転車|チャリ'),
  walk: RX(String.raw`caminando|caminar|a pie|a pe|andando|walk|walking|on foot|zu fuß|zu fuss|a piedi|a pied|пешком|di bo`, '徒歩|歩いて|歩き'),
  bus: RX(String.raw`camion|camiones|autobus|autobuses|bus|buses|micro|colectivo|guagua|onibus|omnibus|автобус\p{L}*|xe buyt|xe bus`, 'バス'),
  car: RX(String.raw`coche|coches|carro|auto|automovil|car|cars|voiture|machin\p{L}*|drive|driving|xe hoi|o to`, '車|くるま|自動車'),
};
/** The mode the sentence names: 'bike' | 'walk' | 'bus' | 'car', or null (metro and train are 'other': no rush). */
export function modeOf(text) {
  const f = fold(text);
  for (const m of ['bike', 'walk', 'bus', 'car']) if (MODE_RX[m].test(f)) return m;
  return null;
}

/** The place after a marker word (a, hasta, nach, zu, to, до…), up to a stop word, a mode word or a duration. '' when none. */
function placeAfter(toks, from, skip = null, marks = MARK_TRIP) {
  for (let i = from; i < toks.length; i++) {
    if (skip && i >= skip.start && i <= skip.end) continue;
    if (i === 0 || !marks.has(fold(toks[i]))) continue;
    const out = [];
    for (let j = i + 1; j < toks.length; j++) {
      if (skip && j >= skip.start && j <= skip.end) break;
      const t = fold(toks[j]);
      if (!t) continue;
      if (out.length === 0 && ARTICLES.has(t)) continue;
      if (STOP.has(t) || MODE_TOKENS.has(t) || HOUR.has(t) || MINU.has(t) || durationAt(toks, j)) break;
      out.push(toks[j].replace(/[.,;:!?]+$/u, ''));
    }
    const name = out.join(' ').replace(/\s+/gu, ' ').trim();
    if (name.length >= 2) return name.slice(0, 40);
  }
  return '';
}

/** The place of a sentence about a trip: the words after its marker, or '' (a japanese «…まで»). */
function tripPlace(raw, toks, dur) {
  const ja = /^\s*(.+?)まで/u.exec(raw);
  if (ja) return ja[1].replace(/[\s、。]+/gu, '').replace(/[にへはで]$/u, '').slice(0, 40);
  return placeAfter(toks, 0, dur && dur.start >= 0 ? dur : null);
}

const FILLERS = new Set(['son', 'unos', 'unas', 'aprox', 'aproximadamente', 'about', 'around', 'environ', 'ungefahr', 'circa', 'около', 'khoang', 'ca', 'de', 'por', 'en', 'in', 'um', 'pour', 'cerca', 'la', 'es', 'eso', 'es']);
/**
 * A bare time: «40 minutos», «40», «una hora», «una hora y media», «1h30», «40分», «1時間半» (with a mode word allowed: «40 min en coche»).
 * Used only when Capri has asked «¿cuánto tardas en llegar a X?». { min, mode|null } or null.
 */
export function parseMinutes(text) {
  const raw = tidy(text);
  if (!raw || raw.split(' ').length > 12) return null;
  const mode = modeOf(raw);
  const toks = raw.split(' ').filter((t) => {
    const f = fold(t);
    return !(FILLERS.has(f) || MODE_TOKENS.has(f));
  });
  if (toks.length === 1 && /^\d{1,3}$/u.test(toks[0])) return inRange(Number(toks[0])) ? { min: Number(toks[0]), mode } : null;
  const d = toks.length ? durationAt(toks, 0) : null;
  if (d && d.end === toks.length - 1 && inRange(d.min)) return { min: d.min, mode };
  const j = /^\s*(\d{1,3})\s*分(間)?\s*$/u.exec(raw) || /^\s*(\d{1,2})\s*時間(半)?\s*$/u.exec(raw);
  if (j) {
    const min = /時間/u.test(raw) ? Number(j[1]) * 60 + (j[2] ? 30 : 0) : Number(j[1]);
    return inRange(min) ? { min, mode } : null;
  }
  return null;
}
const inRange = (n) => Number.isFinite(n) && n >= LIMITS.min[0] && n <= LIMITS.min[1];

/**
 * What she understood about your trips, or null when it is not about them. Strict on purpose: a trip needs a travel word, a
 * time and a place («a la escuela», «a casa de mi abuela»); a prep needs a getting-ready word and a time.
 */
export function parse(text, lang = 'es') {
  void lang; // the words are understood in all 9 languages; the lang only picks what she answers with
  const raw = tidy(text);
  if (!raw || raw.split(' ').length > 30) return null;
  const f = fold(raw);
  if (REMIND.test(f) || ALARM.test(f) || HABIT.test(f)) return null;
  if (ASK_TIME.test(f) && ASK_GO.test(f)) return { kind: 'ask' };
  if (LIST.test(f)) return { kind: 'list' };
  if (LEAVE_NOUN.test(f)) {
    if (OFF_V.test(f)) return { kind: 'off' };
    if (ON_V.test(f)) return { kind: 'on' };
    return null;
  }
  const toks = raw.split(' ');
  if (DEL_V.test(f) && TRIP_NOUN.test(f)) {
    const k = toks.findIndex((t) => TRIP_NOUN.test(fold(t)));
    const name = k >= 0 ? placeAfter(toks, k, null, MARK_DEL) || nameRest(toks, k + 1) : '';
    return name ? { kind: 'delete', name } : null;
  }
  const dur = findDuration(raw, toks);
  if (!dur) return null;
  if (PREP.test(f) && TIME_VERB.test(f)) return { kind: 'prep', min: dur.min };
  if (!TRAVEL.test(f) && !(/まで/u.test(raw) && /かか|から/u.test(raw))) return null;
  const name = tripPlace(raw, toks, dur);
  if (!name) return null;
  return { kind: 'trip', name, min: dur.min, mode: modeOf(f) || 'other' };
}

/** The name after a word of the list, without its articles and stop words (for «borra el trayecto X»). */
function nameRest(toks, from) {
  const out = [];
  for (let j = from; j < toks.length; j++) {
    const t = fold(toks[j]);
    if (!t) continue;
    if (out.length === 0 && (ARTICLES.has(t) || MARK_DEL.has(t))) continue;
    if (STOP.has(t) || MODE_TOKENS.has(t)) break;
    out.push(toks[j]);
  }
  return out.join(' ').slice(0, 40).trim();
}

// ---------- her words, in the 9 languages ----------
const T = {
  es: {
    modes: { car: 'coche', bus: 'camión', walk: 'a pie', bike: 'bici', other: 'otro medio' },
    plan: ['Sal a las {leave} para «{title}» (≈{min} min, estimado).', 'Sal a las {leave}, que vas a «{title}». Son ≈{min} min, calculado.'],
    late: ['Ya deberías haber salido para «{title}».', 'Ya se te hizo tarde para «{title}», sal ya.'],
    needTrip: ['¿Cuánto tardas en llegar a {place}? Dime los minutos.', 'No sé cuánto tardas a {place}. ¿Cuántos minutos son?'],
    none: ['No veo citas con lugar para hoy ni mañana. Prueba: «de aquí a la escuela son 40 minutos».'],
    saved: ['Anotado: a {name} son {min} min en {mode}. Es un cálculo con tus tiempos.'],
    prep: ['Anotado: {min} min para arreglarte antes de salir.'],
    list: ['Tus trayectos:'],
    listLine: ['{name}: {min} min en {mode}.'],
    listNone: ['Aún no tienes trayectos guardados. Prueba: «de aquí a la escuela son 40 minutos».'],
    deleteAsk: ['¿Borro el trayecto a {name}? Di sí o no.'],
    deleted: ['Listo, borré el trayecto a {name}.'],
    kept: ['Vale, lo dejo como estaba.'],
    notFound: ['No tengo un trayecto a {name}.'],
    on: ['Listo, te aviso cuándo salir.'],
    off: ['Vale, apago el aviso de hora de salir.'],
    full: ['Ya tienes {n} trayectos, el máximo. Borra uno para añadir otro.'],
    bad: ['No entendí cuánto tardas. Prueba: «40 minutos» o «una hora y media».'],
    estimate: ['Es un cálculo con tus tiempos; Capri no ve el tráfico en vivo.'],
    notice: ['🚪 Es hora de salir para {title}', '🚪 Hora de salir: {title}'],
    noticeMin: [' (≈ {min} min de camino)'],
  },
  en: {
    modes: { car: 'car', bus: 'bus', walk: 'on foot', bike: 'bike', other: 'other' },
    plan: ['Leave at {leave} for “{title}” (≈{min} min, estimate).', 'Leave at {leave}, you have “{title}”. About {min} min, worked out.'],
    late: ['You should have left already for “{title}”.', 'You’re late for “{title}”, leave now.'],
    needTrip: ['How long does it take to get to {place}? Tell me the minutes.', 'I don’t know how long it takes to {place}. How many minutes?'],
    none: ['I see no appointments with a place today or tomorrow. Try: “school is 40 minutes away”.'],
    saved: ['Saved: {name} is {min} min by {mode}. It’s a count with your own times.'],
    prep: ['Saved: {min} min to get ready before leaving.'],
    list: ['Your trips:'],
    listLine: ['{name}: {min} min by {mode}.'],
    listNone: ['You have no trips saved yet. Try: “school is 40 minutes away”.'],
    deleteAsk: ['Delete the trip to {name}? Say yes or no.'],
    deleted: ['Done, I deleted the trip to {name}.'],
    kept: ['Okay, I’ll leave it as it is.'],
    notFound: ['I have no trip to {name}.'],
    on: ['Done, I’ll tell you when to leave.'],
    off: ['Okay, I’ve turned off the leave-time notice.'],
    full: ['You have {n} trips, the maximum. Delete one to add another.'],
    bad: ['I didn’t catch how long it takes. Try: “40 minutes” or “an hour and a half”.'],
    estimate: ['It’s a count with your own times; Capri doesn’t see live traffic.'],
    notice: ['🚪 Time to leave for {title}', '🚪 Heads up, leave for {title}'],
    noticeMin: [' (≈ {min} min travel)'],
  },
  fr: {
    modes: { car: 'voiture', bus: 'bus', walk: 'à pied', bike: 'vélo', other: 'autre' },
    plan: ['Pars à {leave} pour « {title} » (≈{min} min, estimation).', 'Pars à {leave}, tu as « {title} ». Environ {min} min, calculé.'],
    late: ['Tu aurais dû déjà partir pour « {title} ».', 'Tu es en retard pour « {title} », pars maintenant.'],
    needTrip: ['Tu mets combien de temps pour aller à {place} ? Dis-moi les minutes.', 'Je ne sais pas combien de temps il faut pour {place}. Combien de minutes ?'],
    none: ['Je ne vois aucun rendez-vous avec un lieu aujourd’hui ni demain. Essaie : « l’école est à 40 minutes ».'],
    saved: ['Noté : pour {name}, {min} min en {mode}. C’est un calcul avec tes temps.'],
    prep: ['Noté : {min} min pour te préparer avant de partir.'],
    list: ['Tes trajets :'],
    listLine: ['{name} : {min} min en {mode}.'],
    listNone: ['Tu n’as encore aucun trajet. Essaie : « l’école est à 40 minutes ».'],
    deleteAsk: ['Je supprime le trajet vers {name} ? Dis oui ou non.'],
    deleted: ['C’est fait, j’ai supprimé le trajet vers {name}.'],
    kept: ['D’accord, je le garde comme il est.'],
    notFound: ['Je n’ai aucun trajet vers {name}.'],
    on: ['C’est noté, je te dirai quand partir.'],
    off: ['D’accord, j’éteins l’avis de l’heure de départ.'],
    full: ['Tu as {n} trajets, le maximum. Supprimes-en un pour en ajouter un autre.'],
    bad: ['Je n’ai pas compris le temps. Essaie : « 40 minutes » ou « une heure et demie ».'],
    estimate: ['C’est un calcul avec tes temps ; Capri ne voit pas le trafic en direct.'],
    notice: ['🚪 C’est l’heure de partir pour {title}', '🚪 Heure de partir : {title}'],
    noticeMin: [' (≈ {min} min de trajet)'],
  },
  pt: {
    modes: { car: 'carro', bus: 'ônibus', walk: 'a pé', bike: 'bicicleta', other: 'outro meio' },
    plan: ['Saia às {leave} para «{title}» (≈{min} min, estimado).', 'Saia às {leave}, você tem «{title}». Uns {min} min, calculado.'],
    late: ['Você já deveria ter saído para «{title}».', 'Você está atrasado para «{title}», saia agora.'],
    needTrip: ['Quanto tempo você leva para chegar a {place}? Diga os minutos.', 'Não sei quanto tempo leva até {place}. Quantos minutos são?'],
    none: ['Não vejo compromissos com lugar para hoje nem amanhã. Experimente: «a escola fica a 40 minutos».'],
    saved: ['Anotado: {name} são {min} min de {mode}. É uma conta com os seus tempos.'],
    prep: ['Anotado: {min} min para se arrumar antes de sair.'],
    list: ['Seus trajetos:'],
    listLine: ['{name}: {min} min de {mode}.'],
    listNone: ['Você ainda não tem trajetos salvos. Experimente: «a escola fica a 40 minutos».'],
    deleteAsk: ['Apago o trajeto até {name}? Diga sim ou não.'],
    deleted: ['Pronto, apaguei o trajeto até {name}.'],
    kept: ['Certo, deixo como está.'],
    notFound: ['Não tenho um trajeto até {name}.'],
    on: ['Pronto, eu aviso quando sair.'],
    off: ['Certo, desligo o aviso de hora de sair.'],
    full: ['Você já tem {n} trajetos, o máximo. Apague um para adicionar outro.'],
    bad: ['Não entendi quanto tempo leva. Experimente: «40 minutos» ou «uma hora e meia».'],
    estimate: ['É uma conta com os seus tempos; a Capri não vê o trânsito ao vivo.'],
    notice: ['🚪 Hora de sair para {title}', '🚪 Está na hora de sair: {title}'],
    noticeMin: [' (≈ {min} min de caminho)'],
  },
  ru: {
    modes: { car: 'машина', bus: 'автобус', walk: 'пешком', bike: 'велосипед', other: 'другое' },
    plan: ['Выходи в {leave} к «{title}» (≈{min} мин, примерно).', 'Выходи в {leave}, у тебя «{title}». Около {min} мин, прикинула.'],
    late: ['Тебе уже надо было выйти к «{title}».', 'Ты опаздываешь к «{title}», выходи сейчас.'],
    needTrip: ['Сколько добираешься до {place}? Скажи минуты.', 'Не знаю, сколько ехать до {place}. Сколько минут?'],
    none: ['Сегодня и завтра не вижу встреч с местом. Попробуй: «до школы 40 минут».'],
    saved: ['Записала: до {name} {min} мин, {mode}. Это подсчёт по твоим временам.'],
    prep: ['Записала: {min} мин на сборы перед выходом.'],
    list: ['Твои маршруты:'],
    listLine: ['{name}: {min} мин, {mode}.'],
    listNone: ['Маршрутов пока нет. Попробуй: «до школы 40 минут».'],
    deleteAsk: ['Удалить маршрут до {name}? Скажи да или нет.'],
    deleted: ['Удалила маршрут до {name}.'],
    kept: ['Хорошо, оставляю как есть.'],
    notFound: ['Маршрута до {name} нет.'],
    on: ['Готово, скажу, когда выходить.'],
    off: ['Хорошо, выключаю напоминание о выходе.'],
    full: ['У тебя {n} маршрутов, это максимум. Удали один, чтобы добавить другой.'],
    bad: ['Не поняла, сколько ехать. Попробуй: «40 минут» или «полтора часа».'],
    estimate: ['Это подсчёт по твоим временам; Capri не видит пробки в реальном времени.'],
    notice: ['🚪 Пора выходить: {title}', '🚪 Выходи, {title}'],
    noticeMin: [' (≈ {min} мин в пути)'],
  },
  vi: {
    modes: { car: 'xe hơi', bus: 'xe buýt', walk: 'đi bộ', bike: 'xe đạp', other: 'phương tiện khác' },
    plan: ['Đi lúc {leave} để tới «{title}» (≈{min} phút, ước tính).', 'Đi lúc {leave}, bạn có «{title}». Khoảng {min} phút, mình tính vậy.'],
    late: ['Bạn lẽ ra phải đi từ trước «{title}» rồi.', 'Bạn trễ «{title}» rồi, đi ngay nhé.'],
    needTrip: ['Bạn đi tới {place} mất bao lâu? Cho mình số phút nhé.', 'Mình chưa biết đi tới {place} mất bao lâu. Mấy phút vậy?'],
    none: ['Hôm nay và ngày mai không thấy cuộc hẹn nào có địa điểm. Thử: «trường cách 40 phút».'],
    saved: ['Đã ghi: tới {name} mất {min} phút, bằng {mode}. Đây là tính theo thời gian của bạn.'],
    prep: ['Đã ghi: {min} phút để chuẩn bị trước khi đi.'],
    list: ['Các chuyến đi của bạn:'],
    listLine: ['{name}: {min} phút, bằng {mode}.'],
    listNone: ['Bạn chưa có chuyến đi nào. Thử: «trường cách 40 phút».'],
    deleteAsk: ['Xoá chuyến đi tới {name} nhé? Nói có hoặc không.'],
    deleted: ['Xong, mình đã xoá chuyến đi tới {name}.'],
    kept: ['Được, mình giữ nguyên.'],
    notFound: ['Mình không có chuyến đi nào tới {name}.'],
    on: ['Xong, mình sẽ báo khi nào cần đi.'],
    off: ['Được, mình tắt nhắc giờ đi.'],
    full: ['Bạn có {n} chuyến đi, tối đa rồi. Xoá một cái để thêm cái khác.'],
    bad: ['Mình chưa hiểu mất bao lâu. Thử: «40 phút» hoặc «một tiếng rưỡi».'],
    estimate: ['Đây là tính theo thời gian của bạn; Capri không xem kẹt xe trực tiếp.'],
    notice: ['🚪 Đến giờ đi tới {title}', '🚪 Đi thôi: {title}'],
    noticeMin: [' (≈ {min} phút đường)'],
  },
  ja: {
    modes: { car: '車', bus: 'バス', walk: '徒歩', bike: '自転車', other: 'その他' },
    plan: ['{leave}に出発すると「{title}」に間に合うよ（約{min}分、目安だよ）。', '{leave}に出ようね、「{title}」があるよ。約{min}分で計算したよ。'],
    late: ['「{title}」はもう出発しないと遅れちゃうよ。', '「{title}」に遅れそう、今すぐ出よう。'],
    needTrip: ['{place}までどれくらいかかる？分で教えてね。', '{place}までの時間がわからないよ。何分？'],
    none: ['今日と明日に場所のある予定は見当たらないよ。「学校まで40分」と言ってみて。'],
    saved: ['記録したよ：{name}まで{min}分、{mode}。あなたの時間で数えた目安だよ。'],
    prep: ['記録したよ：出発前の準備に{min}分だね。'],
    list: ['あなたの経路：'],
    listLine: ['{name}：{min}分、{mode}。'],
    listNone: ['まだ経路がないよ。「学校まで40分」と言ってみて。'],
    deleteAsk: ['「{name}」までの経路を消す？はいかいいえで答えてね。'],
    deleted: ['「{name}」までの経路を消したよ。'],
    kept: ['わかった、そのままにするね。'],
    notFound: ['「{name}」までの経路はないよ。'],
    on: ['わかった、出発の時間を知らせるね。'],
    off: ['わかった、出発のお知らせを止めるね。'],
    full: ['経路が{n}個で上限だよ。ひとつ消してから追加してね。'],
    bad: ['何分かわからなかったよ。「40分」か「1時間半」と言ってみて。'],
    estimate: ['あなたの時間で数えた目安だよ。Capri はリアルタイムの渋滞は見ていないよ。'],
    notice: ['🚪 {title}に行く時間だよ', '🚪 そろそろ出発：{title}'],
    noticeMin: [' （移動およそ{min}分）'],
  },
  de: {
    modes: { car: 'Auto', bus: 'Bus', walk: 'zu Fuß', bike: 'Fahrrad', other: 'anders' },
    plan: ['Los um {leave} für „{title}“ (≈{min} Min., geschätzt).', 'Los um {leave}, du hast „{title}“. Etwa {min} Min., überschlagen.'],
    late: ['Du hättest schon für „{title}“ losgehen müssen.', 'Du kommst zu spät zu „{title}“, geh jetzt los.'],
    needTrip: ['Wie lange brauchst du nach {place}? Sag mir die Minuten.', 'Ich weiß nicht, wie lange es nach {place} dauert. Wie viele Minuten?'],
    none: ['Ich sehe heute und morgen keine Termine mit Ort. Probier: „Die Schule ist 40 Minuten entfernt“.'],
    saved: ['Gespeichert: nach {name} {min} Min. mit {mode}. Das ist eine Rechnung mit deinen Zeiten.'],
    prep: ['Gespeichert: {min} Min. zum Fertigmachen vor dem Losgehen.'],
    list: ['Deine Wege:'],
    listLine: ['{name}: {min} Min. mit {mode}.'],
    listNone: ['Du hast noch keine Wege gespeichert. Probier: „Die Schule ist 40 Minuten entfernt“.'],
    deleteAsk: ['Den Weg nach {name} löschen? Sag ja oder nein.'],
    deleted: ['Fertig, ich habe den Weg nach {name} gelöscht.'],
    kept: ['Okay, ich lasse ihn, wie er ist.'],
    notFound: ['Ich habe keinen Weg nach {name}.'],
    on: ['Fertig, ich sage dir, wann du losgehen musst.'],
    off: ['Okay, ich schalte die Losgeh-Erinnerung aus.'],
    full: ['Du hast {n} Wege, das Maximum. Lösch einen, um einen anderen hinzuzufügen.'],
    bad: ['Ich habe nicht verstanden, wie lange es dauert. Probier: „40 Minuten“ oder „eineinhalb Stunden“.'],
    estimate: ['Das ist eine Rechnung mit deinen Zeiten; Capri sieht keinen Live-Verkehr.'],
    notice: ['🚪 Zeit zu gehen für {title}', '🚪 Los geht’s: {title}'],
    noticeMin: [' (≈ {min} Min. Weg)'],
  },
  it: {
    modes: { car: 'auto', bus: 'bus', walk: 'a piedi', bike: 'bici', other: 'altro mezzo' },
    plan: ['Esci alle {leave} per «{title}» (≈{min} min, stima).', 'Esci alle {leave}, hai «{title}». Circa {min} min, calcolato.'],
    late: ['Avresti già dovuto uscire per «{title}».', 'Sei in ritardo per «{title}», esci adesso.'],
    needTrip: ['Quanto ci metti per arrivare a {place}? Dimmi i minuti.', 'Non so quanto ci vuole per {place}. Quanti minuti sono?'],
    none: ['Non vedo appuntamenti con un luogo per oggi né per domani. Prova: «la scuola è a 40 minuti».'],
    saved: ['Segnato: per {name} sono {min} min in {mode}. È un conto con i tuoi tempi.'],
    prep: ['Segnato: {min} min per prepararti prima di uscire.'],
    list: ['I tuoi tragitti:'],
    listLine: ['{name}: {min} min in {mode}.'],
    listNone: ['Non hai ancora tragitti salvati. Prova: «la scuola è a 40 minuti».'],
    deleteAsk: ['Cancello il tragitto per {name}? Di’ sì o no.'],
    deleted: ['Fatto, ho cancellato il tragitto per {name}.'],
    kept: ['Va bene, lo lascio com’è.'],
    notFound: ['Non ho un tragitto per {name}.'],
    on: ['Fatto, ti dico quando uscire.'],
    off: ['Va bene, spengo l’avviso dell’ora di uscita.'],
    full: ['Hai {n} tragitti, il massimo. Cancellane uno per aggiungerne un altro.'],
    bad: ['Non ho capito quanto ci vuole. Prova: «40 minuti» o «un’ora e mezza».'],
    estimate: ['È un conto con i tuoi tempi; Capri non vede il traffico in tempo reale.'],
    notice: ['🚪 È ora di uscire per {title}', '🚪 Si esce: {title}'],
    noticeMin: [' (≈ {min} min di strada)'],
  },
};
const LANG_LIST = Object.keys(T);
/** Her words in a language (es when it is not one of the 9). */
export function words(lang) {
  const k = String(lang ?? 'es').slice(0, 2).toLowerCase();
  return T[LANG_LIST.includes(k) ? k : 'es'];
}
export function modeName(lang, mode) {
  const w = words(lang);
  return w.modes[MODES.includes(mode) ? mode : 'other'];
}

/** «Sal a las 4:35 p. m. para «Dentista» (≈45 min, estimado).» (the clock in the language) */
export function linePlan(lang, title, p, pick = first) {
  const w = words(lang);
  const leave = clockOf(lang, '', p.leaveAt);
  return fill(pickWith(pick)(w.plan), { leave, title: String(title).slice(0, 60), min: p.travelMin });
}
export function lineLate(lang, title, pick = first) {
  return fill(pickWith(pick)(words(lang).late), { title: String(title).slice(0, 60) });
}
export function lineNeedTrip(lang, place, pick = first) {
  return fill(pickWith(pick)(words(lang).needTrip), { place: String(place).slice(0, 40) });
}
export const lineNone = (lang, pick = first) => pickWith(pick)(words(lang).none);
export function lineSaved(lang, name, min, mode, pick = first) {
  return fill(pickWith(pick)(words(lang).saved), { name, min, mode: modeName(lang, mode) });
}
export function linePrep(lang, min, pick = first) {
  return fill(pickWith(pick)(words(lang).prep), { min });
}
export const lineList = (lang, pick = first) => pickWith(pick)(words(lang).list);
export function lineListItem(lang, t, pick = first) {
  return fill(pickWith(pick)(words(lang).listLine), { name: t.name, min: t.min, mode: modeName(lang, t.mode) });
}
export const lineListNone = (lang, pick = first) => pickWith(pick)(words(lang).listNone);
export function lineDeleteAsk(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).deleteAsk), { name });
}
export function lineDeleted(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).deleted), { name });
}
export const lineKept = (lang, pick = first) => pickWith(pick)(words(lang).kept);
export function lineNotFound(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).notFound), { name });
}
export const lineOn = (lang, pick = first) => pickWith(pick)(words(lang).on);
export const lineOff = (lang, pick = first) => pickWith(pick)(words(lang).off);
export const lineFull = (lang, pick = first) => fill(pickWith(pick)(words(lang).full), { n: MAX_PLACES });
export const lineBad = (lang, pick = first) => pickWith(pick)(words(lang).bad);
export const lineEstimate = (lang, pick = first) => pickWith(pick)(words(lang).estimate);
/** The reminder's text: «🚪 Es hora de salir para Dentista (≈ 45 min de camino)». */
export function lineNotice(lang, title, p, pick = first) {
  const w = words(lang);
  const base = fill(pickWith(pick)(w.notice), { title: String(title).slice(0, 80) });
  return p && p.estimate ? base + fill(first(w.noticeMin), { min: p.travelMin }) : base;
}
