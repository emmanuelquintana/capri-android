// Agenda de Capri (1.17.0): los eventos que pone ella (no los del teléfono), todo en palabras. Lo que se dice se entiende
// AQUÍ, con patrones: nunca sale a una IA. Puro (sin pantalla ni puente): lo prueban los tests de Node
// (tools/tests/calendar-core.test.mjs) y calendar.js lo usa para guardar el libro (localStorage).
//   parse(text, { now, lang }):  qué quiso decir: { kind:'add'|'move'|'cancel'|'list'|'free'|'plan', ... } o null
//   emptyBook / readBook / addEvent / updateEvent / removeEvent / eventsBetween / overlaps / findEvent / applyMove
//   words_(lang) y las líneas que dice: addLine, moveLine, cancelAsk, cancelDone, listLines, planLine, freeLine,
//   clashLine, noneFound, needTime, needDay
// Reglas: la hora sin am/pm de 1 a 7 es de la tarde (es una cita), de 8 a 11 de la mañana. «el jueves» sin más es el
// próximo jueves, nunca hoy. Todo por el reloj de pared local: un cambio de horario no mueve la hora.

export const EVENT_MAX = 400;
const MIN = 60 * 1000;
const DEF_MS = 60 * MIN; // una cita dura una hora si no dicen otra cosa
const TITLE_MAX = 120;
const SRCS = ['own', 'ics', 'device'];
const LOCALE = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

// ---------- fechas: por el reloj de pared, nunca sumando 24 h (así no se corre la hora con el cambio de horario) ----------

/** El inicio del día (00:00 local) de `ms`. */
export function startOfDay(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** `ms` más `n` días, con la misma hora de reloj. */
export function addDays(ms, n) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()).getTime();
}

const atOn = (dayMs, h, m) => {
  const d = new Date(dayMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
};

// ---------- el libro: { v:1, events:[{ id, title, at, end, allDay?, src? }] }, ordenado por `at` ----------

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function emptyBook() {
  return { v: 1, events: [] };
}

/** Un evento limpio, o null si no sirve (sin título o sin hora). Un día entero empieza a las 00:00 y dura un día. */
function clean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
  let at = typeof raw.at === 'number' ? raw.at : NaN;
  if (!title || !Number.isFinite(at)) return null;
  const allDay = raw.allDay === true;
  if (allDay) at = startOfDay(at);
  let end = typeof raw.end === 'number' ? raw.end : NaN;
  if (!(end > at)) end = allDay ? addDays(at, 1) : at + DEF_MS;
  const id = typeof raw.id === 'string' && raw.id && raw.id.length <= 40 ? raw.id : newId();
  return { id, title, at, end, allDay, src: SRCS.includes(raw.src) ? raw.src : 'own' };
}

/** Si pasa de EVENT_MAX, se quedan los que terminan más tarde (los viejos se van). Siempre ordenado por `at`. */
function trim(list) {
  const keep = list.length > EVENT_MAX ? [...list].sort((a, b) => b.end - a.end).slice(0, EVENT_MAX) : list.slice();
  return keep.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Lee el libro guardado. Nunca lanza: lo que no sirve se descarta y lo que sobra se recorta. */
export function readBook(str) {
  try {
    const data = typeof str === 'string' ? JSON.parse(str) : str;
    const list = Array.isArray(data?.events) ? data.events : [];
    const out = [];
    for (const r of list) {
      const e = clean(r);
      if (e) out.push(e);
    }
    return { v: 1, events: trim(out) };
  } catch {
    return emptyBook();
  }
}

/** Un libro nuevo con el evento puesto (id nuevo). Si el evento no sirve, el libro sale igual. */
export function addEvent(book, ev) {
  const base = Array.isArray(book?.events) ? book.events : [];
  const e = clean({ ...(ev || {}), id: newId() });
  return { v: 1, events: e ? trim([...base, e]) : base.slice() };
}

/** Un libro nuevo con el evento `id` cambiado por `patch`. Si solo cambia la hora de inicio, la duración se conserva. */
export function updateEvent(book, id, patch = {}) {
  const base = Array.isArray(book?.events) ? book.events : [];
  const old = base.find((e) => e.id === id);
  if (!old) return { v: 1, events: base.slice() };
  const p = patch || {};
  const merged = { ...old, ...p, id };
  if (p.at !== undefined && p.end === undefined) merged.end = p.at + (old.end - old.at);
  const e = clean(merged);
  return { v: 1, events: e ? trim([...base.filter((x) => x.id !== id), e]) : base.slice() };
}

export function removeEvent(book, id) {
  const base = Array.isArray(book?.events) ? book.events : [];
  return { v: 1, events: base.filter((e) => e.id !== id) };
}

/** Los eventos que tocan [from, to), por hora de inicio. */
export function eventsBetween(events, from, to) {
  return (Array.isArray(events) ? events : []).filter((e) => e.at < to && e.end > from).sort((a, b) => a.at - b.at);
}

/** Los eventos que se encima con `cand` (los que solo se tocan en el borde no cuentan; los de día entero tampoco). */
export function overlaps(events, cand, ignoreId) {
  if (!cand || cand.allDay) return [];
  return (Array.isArray(events) ? events : [])
    .filter((e) => e.id !== ignoreId && !e.allDay && e.at < cand.end && cand.at < e.end)
    .sort((a, b) => a.at - b.at);
}

/** Quita acentos y mayúsculas, con la misma longitud de texto (así las posiciones de las pruebas siguen valiendo). */
const fold = (s) => Array.from(String(s ?? '')).map((ch) => {
  const lc = ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return lc.length === ch.length ? lc : ch;
}).join('');

/**
 * El evento de hoy o futuro cuyo título contiene `query` (sin acentos ni mayúsculas). Si hay varios, el más próximo
 * (o el más cercano a `near`, si lo dan). null si no hay ninguno.
 */
export function findEvent(events, query, { now = Date.now(), near } = {}) {
  const q = fold(query).replace(/\s+/g, ' ').trim();
  if (!q || !Array.isArray(events)) return null;
  const today = startOfDay(now);
  const cands = events.filter((e) => e.end > today && fold(e.title).includes(q));
  if (!cands.length) return null;
  const key = (e) => {
    if (near != null) return Math.abs(e.at - near);
    return e.end > now ? Math.max(0, e.at - now) : 1e13 + (now - e.at);
  };
  return cands.sort((a, b) => key(a) - key(b) || a.at - b.at)[0];
}

/** Dónde queda un evento movido: { at, end } con la duración de antes. Sin día, mismo día; sin hora, misma hora. */
export function applyMove(ev, { day = null, h = null, m = null } = {}) {
  if (ev.allDay && h == null) {
    const at = startOfDay(day ?? ev.at);
    return { at, end: addDays(at, 1) };
  }
  const base = day != null ? startOfDay(day) : startOfDay(ev.at);
  const d = new Date(ev.at);
  const hh = h != null ? h : d.getHours();
  const mm = h != null ? (m ?? 0) : d.getMinutes();
  const at = atOn(base, hh, mm);
  if (ev.allDay) return { at, end: at + DEF_MS, allDay: false }; // un día entero que ahora tiene hora deja de ser de día entero
  return { at, end: at + (ev.end - ev.at) };
}

// ---------- lo que dice (todo con patrones; las palabras van sin acentos porque se pasan por fold) ----------

const B = '(?<!\\p{L})';
const E = '(?!\\p{L})';
const word = (alts) => new RegExp(`${B}(?:${alts})${E}`, 'u');

const NUMW = {
  una: 1, uno: 1, un: 1, une: 1, one: 1, eins: 1, ein: 1, dos: 2, two: 2, deux: 2, zwei: 2, due: 2, dois: 2,
  tres: 3, three: 3, trois: 3, drei: 3, tre: 3, cuatro: 4, four: 4, quatre: 4, vier: 4, quattro: 4,
  cinco: 5, five: 5, cinq: 5, funf: 5, cinque: 5, seis: 6, six: 6, sechs: 6, sei: 6,
  siete: 7, seven: 7, sept: 7, sieben: 7, sette: 7, ocho: 8, eight: 8, huit: 8, acht: 8, otto: 8,
  nueve: 9, nine: 9, neuf: 9, neun: 9, nove: 9, diez: 10, ten: 10, dix: 10, zehn: 10, dieci: 10,
  once: 11, eleven: 11, onze: 11, elf: 11, undici: 11, doce: 12, twelve: 12, douze: 12, zwolf: 12, dodici: 12,
};
const NUMALT = Object.keys(NUMW).sort((a, b) => b.length - a.length).join('|');

// días de la semana (0 = domingo) y meses (0 = enero), en los 9 idiomas
const WEEKS = [
  'domingo|sunday|dimanche|domenica|sonntag|воскресень\\p{L}*|chu nhat|日曜',
  'lunes|monday|lundi|lunedi|montag|понедельник|segunda(?:-feira)?|thu hai|月曜',
  'martes|tuesday|mardi|martedi|dienstag|вторник|terca(?:-feira)?|thu ba|火曜',
  'miercoles|wednesday|mercredi|mercoledi|mittwoch|среда|среду|quarta(?:-feira)?|thu tu|水曜',
  'jueves|thursday|jeudi|giovedi|donnerstag|четверг|quinta(?:-feira)?|thu nam|木曜',
  'viernes|friday|vendredi|venerdi|freitag|пятниц\\p{L}*|sexta(?:-feira)?|thu sau|金曜',
  'sabado|saturday|samedi|sabato|samstag|суббот\\p{L}*|sonnabend|thu bay|土曜',
];
const MONTHS = [
  'enero|january|janvier|janeiro|januar|gennaio|ene|январ\\p{L}*',
  'febrero|february|fevrier|fevereiro|februar|febbraio|феврал\\p{L}*',
  'marzo|march|mars|marco|marz|март\\p{L}*',
  'abril|april|avril|abr|апрел\\p{L}*',
  'mayo|may|mai|maio|maggio|ма[ий]\\p{L}*',
  'junio|june|juin|junho|juni|giugno|июн\\p{L}*',
  'julio|july|juillet|julho|juli|luglio|июл\\p{L}*',
  'agosto|august|aout|agost|август\\p{L}*',
  'septiembre|setiembre|september|septembre|setembro|settembre|sept|сентябр\\p{L}*',
  'octubre|october|octobre|outubro|oktober|ottobre|oct|октябр\\p{L}*',
  'noviembre|november|novembre|novembro|nov|ноябр\\p{L}*',
  'diciembre|december|decembre|dezembro|dezember|dicembre|dec|декабр\\p{L}*',
];
const WEEK_RE = new RegExp(`${B}(?:${WEEKS.map((w) => `(${w})`).join('|')})${E}`, 'u');
const monthIdx = (s) => MONTHS.findIndex((m) => new RegExp(`^(?:${m})$`, 'u').test(s));
const MONTH_ALT = `(?:${MONTHS.join('|')})`;

const AM = 'manana|morning|matin|manha|sang|утра|утром|morgens|mattina|午前';
const PM = 'tarde|afternoon|nachmittags?|pomeriggio|chieu|午後|apres.?midi';
const NIGHT = 'noche|night|evening|soir|noite|abends?|nachts|sera|вечера|вечером|ночи|ночью|toi|夜';
const AM_RE = new RegExp(`^(?:${AM})$`, 'u');
const PM_RE = new RegExp(`^(?:${PM})$`, 'u');
const PRE = '(?:(?:a las?|a la|a|at|um|alle|в|о|luc|vao|as)\\s+)?';
const PRE_REQ = '(?:a las?|a la|a|at|um|alle|в|о|luc|vao|as)\\s+';

// hora: número + franja («5 de la tarde», «7 de la mañana», «9 pm»…)
const T_PERIOD = new RegExp(`${PRE}(\\d{1,2})(?:[:h.](\\d{2}))?\\s*(?:(?:de la|de|in the|in|du|del|da|om|um|pela|pelas|della|di|dans le)\\s+)?(${AM}|${PM}|${NIGHT})${E}`, 'u');
const T_AMPM = new RegExp(`${PRE}(\\d{1,2})(?:[:.h](\\d{2}))?\\s*(a\\.?\\s?m|p\\.?\\s?m)\\.?${E}`, 'u');
const T_COLON = new RegExp(`${B}(\\d{1,2})(?::(\\d{2})|h(\\d{2})?)(?![\\p{L}\\d])`, 'u');
const T_JA = /(\d{1,2})時(?:(\d{1,2})分?)?/u;
const T_BARE = new RegExp(`${PRE_REQ}(\\d{1,2}|${NUMALT})(?:\\s+(?:y|and|et|und)\\s+(media|cuarto|half|quarter|et quart|demie))?(?:\\s*uhr)?(?![\\p{L}\\d])`, 'u');
const PERIOD_ONLY = new RegExp(`${B}(?:por la|en la|de la|durante la|in the|am|pela|pendant le|dans le|na|pelo|per la)\\s+(${AM}|${PM}|${NIGHT})${E}`, 'u');
const NOON = word('a mediodia|al mediodia|mediodia|a medio dia|medio dia|midi|a midi|mittag|mittags|midday|noon|meio dia|mezzogiorno|trua|полдень|в полдень|正午|giua trua|buoi trua|giua tr');
const MIDNIGHT = word('medianoche|midnight|minuit|mezzanotte|полночь|nua dem|真夜中');

// «el 15», «15 de enero», «enero 15», «en 3 días», «mañana», «el jueves»…
const MONTH_A = new RegExp(`${B}(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:de |of |du |di )?(${MONTH_ALT})${E}`, 'u');
const MONTH_B = new RegExp(`${B}(${MONTH_ALT})\\s+(\\d{1,2})(?![\\d:])`, 'u');
const IN_DAYS = new RegExp(`${B}(?:en|dentro de|in|dans|em|tra|vor|sau|trong|nach)\\s+(\\d{1,2}|${NUMALT})\\s+(?:dias?|days?|jours?|tage|giorni|дн\\p{L}*|ngay|日)${E}`, 'u');
const END_MONTH = word('fin de mes|final de mes|a fin de mes|a finales de mes|end of (?:the )?month|fin du mois|fim do mes|no fim do mes|в конце месяца|конец месяца|cuoi thang|月末|ende des monats|zum monatsende|fine mese|fine del mese');
const PASADO = word('pasado manana|dia despues de manana|day after tomorrow|apres.?demain|depois de amanha|послезавтра|ngay kia|dopodomani|ubermorgen|overmorgen|明後日');
const MANANA = word('manana|tomorrow|demain|amanha|завтра|ngay mai|domani|morgen|明日');
const HOY = word('hoy|today|aujourd.?hui|hoje|сегодня|hom nay|oggi|heute|今日|esta noche|esta tarde|tonight|this afternoon|this evening|this morning|ce soir|ce matin|cet apres.?midi|stasera|今夜|今晩');
const NEXT_WEEK = word('la proxima semana|proxima semana|la semana que viene|semana que viene|next week|la semaine prochaine|semaine prochaine|na proxima semana|nachste woche|la settimana prossima|settimana prossima|tuan sau|来週');
const THIS_WEEK = word('esta semana|this week|cette semaine|diese woche|questa settimana|tuan nay|今週|nesta semana');
const DOM = new RegExp(`${B}(?:el|dia|le|am|il|the|on|den|vao|в)\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?!\\s*(?:h(?![\\p{L}])|am(?![\\p{L}])|pm(?![\\p{L}])))`, 'u');

const ALLDAY = word('todo el dia|all day|toute la journee|o dia inteiro|dia inteiro|den ganzen tag|ganzer tag|tutto il giorno|весь день|ca ngay|終日|全日');
const IN_AGENDA = word('(?:en|a|al|on|in|dans|no|na|em|в)\\s+(?:mi |la |el |my |the |mon |ma |meine |minha |meu |il |la mia |lich |моя |мой )?(?:agenda|calendario|calendar|calendrier|kalender|lich|календарь|calendario)');

// palabras que hacen que sea de la agenda
const AGENDA_NOUN = word('agenda|cita|citas|reunion|reuniones|evento|eventos|calendario|appointment|appointments|meeting|meetings|schedule|book|rendez.vous|reuniao|reunioes|compromisso|compromissos|termin|appuntamento|appuntamenti|встреча|встречу|встречи|прием|приема|予定|cuoc hen|lich');
const CREATE_VERB = word('ponme|poneme|pon|apunta|apuntame|apuntalo|anota|anotame|anotalo|mete|metelo|meteme|add|put|mets|metter|mettez|ajoute|ajouter|ajoutez|note|notez|metti|aggiungi|segna|добавь|добавить|запиши|запишите|them|ghi|追加');
const AGENDA_VERB = word('agendame|agendalo|agendala|agendar|agendemos|agendeme|agende|agendez|agendiamo|agendami');
const VERB_TAKE = new RegExp(`${CREATE_VERB.source}|${AGENDA_VERB.source}`, 'u');
const LIST_OWN = word('mi agenda|mis citas|mi calendario|mis eventos|mi horario|my agenda|my calendar|my schedule|my appointments|mon agenda|mon calendrier|mes rendez.?vous|minha agenda|meu calendario|meus compromissos|meine termine|mein kalender|la mia agenda|il mio calendario|i miei appuntamenti|lich cua toi|моя агенда|мой календарь|мои встречи|мое расписание|моё расписание|今日の予定|明日の予定|予定は|予定ある');
const LIST_Q = word('que tengo|que tienes|que hay|tengo algo|tengo citas|tengo cosas|hay algo|que hago|que me toca|what.?s on|what is on|what do i have|what have i got|what am i doing|do i have|qu.?est.?ce que j.?ai|qu.?est.?ce qu.?il y a|j.?ai quoi|que tenho|tenho algo|o que tenho|o que tem|что у меня|что на|cosa ho|cosa c.?e|che ho|cosa devo|was habe ich|was steht|was ist los|co gi|何がある|何か予定');
const DAY_OWN = word('what does my day look like|what does my day|what s my day');
const PLAN_VERB = word('planea|planeas|planeame|planifica|planifie|planifiques|planifique|planeja|planeje|organiza|organizame|organisa|organise|organisez|organize|plan my|plan the|plane|pianifica|organizza|plane meinen|plane den|organisiere|спланир\\p{L}*|lên kế hoạch|ke hoach|計画');
const PLAN_NOUN = word('mi dia|el dia|mi jornada|mi journee|ma journee|mon jour|my day|meu dia|minha jornada|mein tag|meinen tag|la mia giornata|il mio giorno|mi giornata|ngay cua toi|день|мой день|今日|一日');
const FREE = word('estoy libre|estoy disponible|tengo tiempo|am i free|are you free|am i busy|free on|free at|suis.je libre|je suis libre|estou livre|estou disponivel|sono libero|sono libera|sono disponibile|bin ich frei|frei am|frei um|свободен|свободна|свободно|ranh|ranh khong|空いて|暇');
const MOVE = word('muevelo|muevela|mueveme|mueve|muevete|mover|mueva|cambia|cambialo|cambiala|cambiar|reprograma|reprogramalo|reprogramala|reprogramar|pasalo|pasala|pasa|pasar|pospon|posponlo|posponla|posponer|move|reschedule|change|push|postpone|deplace|decale|decaler|deplacer|mova|muovi|muovilo|sposta|spostalo|spostala|spostare|verschieb|verschiebe|verschieben|перенеси|перенести|передвин\\p{L}*|doi|dời|移動|ずらし|変更');
const NOT_AGENDA = /(?<![\p{L}])(?:list[ao]s?|lists?|liste|listes|listas|rutina|routine|rutin|habito|habit|habitude|memoria|memory|alarma|alarm|alarme|wecker|sveglia|recordatorio|reminder|rappel|lembrete|erinner|ricord|habito|widgets?|виджет\p{L}*|ウィジェット)(?![\p{L}])/iu;
const CANCEL = word('cancela|cancelala|cancelalo|cancelar|cancelame|cancelen|cancel|annule|annuler|annulez|cancele|cancella|cancellare|cancellalo|отмени\\p{L}*|отменить|hủy|huy|キャンセル|borra|borralo|borrala|borrar|elimina|eliminalo|eliminala|eliminar|delete|supprime|supprimer|lösche|losche|loschen|elimine|удали\\p{L}*|xoa');

// lo que no es agenda nunca: recordatorios, alarmas, música, llamadas, gastos, dibujos, fotos, abrir cosas, luces…
const EXCLUDE = new RegExp(`${B}(?:recuerd|remind|rappel|lembr|erinner|ricord|напомн|nhac|リマインド|alarm|despert|temporiz|cronomet|timer|stopwatch|minuterie|reveil|wecker|sveglia|будильник|таймер|секундомер|hen gio|musica|music|cancion|song|chanson|lied|musik|reproduc|spotify|youtube|netflix|llam|call(?!\\p{L})|appel|ruf |chiam|yama|gast|spent|depens|dibuj|dessin|disegn|рисуй|foto|photo|imagen|image|abre|abra|abrir|ouvr|apri(?!\\p{L})|open|offne|открой|mở|開|apag|enciend|prende|dicta|play(?!\\p{L})|pausa|volumen)`, 'u');

const PRON = /^(?:it|lo|la|las|los|eso|esa|ese|esto|esta|este|it|that|this|isso|isto|это|đó|ça|それ|le|les|ello|lo mismo)$/;
const QLEAD = /^(?:it|to|on|lo|la|el|los|las|mi|mis|my|the|cita|citas|reunion|reuniones|evento|eventos|de|del|al|a|con|para|en|un|una|le|les|capri|por favor|porfa|oye|ya|que|es|su|sus)(?:\s+|$)/;
const QTRAIL = /(?:^|\s+)(?:el|la|a|al|de|del|en|para|the|at|on|to|le|um|em|con|lo)$/;
const LEAD = /^(?:capri|agenda|am|um|por favor|porfa|oye|ya|el|la|los|las|un|una|unos|unas|de|del|al|a|para|en|the|an|my|mi|mis|me|le|les|du|des|au|une|der|die|das|ein|eine|mein|meine|il|lo|gli|uno|o|um|uma|os|as|ma|mon|con|y|und|et|e|в|на)(?:\s+|$)/iu;
const TRAIL = /(?:^|\s+)(?:am|um|el|la|los|las|un|una|de|del|al|a|en|para|the|at|on|le|um|em|con|y|and|в|à|lúc|am|na|mi|my)$/iu;

/** Quita del texto de trabajo lo que encontró `re` (se cambia por espacios: las posiciones no se mueven). */
function take(st, re) {
  const m = re.exec(st.work);
  if (!m || !m[0]) return null;
  st.work = st.work.slice(0, m.index) + ' '.repeat(m[0].length) + st.work.slice(m.index + m[0].length);
  return m;
}

/** Lo que queda del texto original, sin lo ya tomado. */
function cleanText(st) {
  let t = '';
  for (let i = 0; i < st.raw.length; i++) t += st.work[i] === st.N[i] ? st.raw[i] : ' ';
  return t.replace(/\s+/g, ' ').trim();
}

/** El título de lo que se agenda: sin relleno al principio ni al final, con mayúscula. */
function titleOf(st) {
  let t = cleanText(st);
  let prev;
  do {
    prev = t;
    t = t.replace(LEAD, '').replace(TRAIL, '').trim();
  } while (t !== prev);
  t = t.replace(/^[\s,.;:!?¡¿"«»'\-]+|[\s,.;:!?¿"«»'\-]+$/g, '');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

/** El nombre de lo que se busca (sin acentos, en minúsculas), o null si era «eso», «lo», «el último». */
function queryOf(st) {
  const whole = fold(cleanText(st));
  let f = whole;
  let prev;
  do {
    prev = f;
    f = f.replace(QLEAD, '').replace(QTRAIL, '').trim();
  } while (f !== prev);
  if (PRON.test(f)) return null;
  if (!f) {
    const noun = /(?:^|\s)(cita|citas|reunion|reuniones|evento|eventos)(?:\s|$)/.exec(whole);
    return noun ? noun[1] : null;
  }
  return f;
}

const hm = (h, m) => (Number.isInteger(h) && h >= 0 && h <= 23 && Number.isInteger(m) && m >= 0 && m <= 59 ? { h, m } : null);

/** La franja del día sobre una hora sin am/pm: mañana 12 → 0, tarde suma 12, noche de 5 a 11 suma 12. */
function applyPeriod(h, p) {
  if (AM_RE.test(p)) return h === 12 ? 0 : h;
  if (PM_RE.test(p)) return h < 12 ? h + 12 : h;
  return h === 12 ? 0 : (h >= 5 && h < 12 ? h + 12 : h);
}

/** Una hora dicha («a las 5», «17:30», «5 pm», «al mediodía»…): { h, m } o null. Quita lo que usó. */
function takeTime(st) {
  let r = take(st, T_PERIOD);
  if (r) {
    const p = r[3];
    const h = applyPeriod(Number(r[1]), p);
    return hm(h, Number(r[2] ?? 0));
  }
  r = take(st, T_AMPM);
  if (r) {
    const n = Number(r[1]);
    const pm = r[3].startsWith('p');
    return hm(pm ? (n === 12 ? 12 : n + 12) : (n === 12 ? 0 : n), Number(r[2] ?? 0));
  }
  r = take(st, T_COLON);
  if (r) return hm(Number(r[1]), Number(r[2] ?? r[3] ?? 0));
  r = take(st, T_JA);
  if (r) return hm(Number(r[1]), Number(r[2] ?? 0));
  r = take(st, T_BARE);
  if (r) {
    const n = /^\d/.test(r[1]) ? Number(r[1]) : NUMW[r[1]];
    const min = r[2] === 'media' || r[2] === 'half' || r[2] === 'demie' ? 30 : r[2] ? 15 : 0;
    const p = take(st, PERIOD_ONLY);
    // sin franja, de 1 a 7 es de la tarde (una cita); con «de la mañana», «de la noche»… se usa la franja
    const h = p ? applyPeriod(n, p[1]) : (n >= 1 && n <= 7 ? n + 12 : n);
    return hm(h, min);
  }
  if (take(st, NOON)) return hm(12, 0);
  if (take(st, MIDNIGHT)) return hm(0, 0);
  take(st, PERIOD_ONLY); // «por la mañana» sin hora: se quita para que no sea «mañana»
  return null;
}

/** (1.17 audit) Japanese has no spaces: the date and time words get their own, so the word patterns of the other languages see them. */
const JA_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const jaPad = (t) => String(t ?? '')
  .replace(/(\d{1,2})月(\d{1,2})日/gu, (_, m, d) => ` ${d} ${JA_MONTHS[Number(m) - 1] || ''} `)
  .replace(/(\d{1,2})日/gu, ' el $1 ')
  .replace(/([月火水木金土日])曜日?/gu, ' $1曜 ')
  .replace(/(明後日|明日(?!の?予定)|今日(?!の?予定)|今夜|今晩|来週|今週|月末|真夜中|正午|終日|全日|\d{1,2}時半|\d{1,2}時(?:\d{1,2}分?)?)/gu, ' $1 ')
  .replace(/\s+/g, ' ');

/** El día dicho: { ms (inicio del día), label: 'today'|'tomorrow'|'day'|'week' } o null. Quita lo que usó. */
function takeDay(st, now) {
  const t0 = startOfDay(now);
  const y0 = new Date(t0);
  const DAY = 24 * 3600 * 1000;
  const labelOf = (ms) => {
    const n = Math.round((ms - t0) / DAY);
    return n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'day';
  };
  const nextMonday = () => addDays(t0, ((1 - y0.getDay() + 7) % 7) || 7);
  let r = take(st, MONTH_A);
  if (r) {
    const mo = monthIdx(r[2]);
    const ms = mo >= 0 ? dateInMonth(now, mo, Number(r[1])) : null;
    return ms == null ? null : { ms, label: labelOf(ms) };
  }
  r = take(st, MONTH_B);
  if (r) {
    const mo = monthIdx(r[1]);
    const ms = mo >= 0 ? dateInMonth(now, mo, Number(r[2])) : null;
    return ms == null ? null : { ms, label: labelOf(ms) };
  }
  r = take(st, IN_DAYS);
  if (r) {
    const n = /^\d/.test(r[1]) ? Number(r[1]) : NUMW[r[1]];
    return n ? { ms: addDays(t0, n), label: labelOf(addDays(t0, n)) } : null;
  }
  if (take(st, END_MONTH)) { // (1.17 audit) «fin de mes»: the last day of this month (today if it is the last one)
    const last = new Date(y0.getFullYear(), y0.getMonth() + 1, 0).getTime();
    return { ms: last, label: labelOf(last) };
  }
  if (take(st, PASADO)) return { ms: addDays(t0, 2), label: 'day' };
  if (take(st, MANANA)) return { ms: addDays(t0, 1), label: 'tomorrow' };
  if (take(st, HOY)) return { ms: t0, label: 'today' };
  if (take(st, NEXT_WEEK)) return { ms: nextMonday(), label: 'week' };
  if (take(st, THIS_WEEK)) return { ms: t0, label: 'week' };
  r = take(st, DOM);
  if (r) {
    const ms = dateOfMonth(now, Number(r[1]));
    return ms == null ? null : { ms, label: labelOf(ms) };
  }
  r = take(st, WEEK_RE);
  if (r) {
    const w = r.slice(1).findIndex((g) => g !== undefined);
    const diff = ((w - y0.getDay() + 7) % 7) || 7; // «el jueves» es el próximo jueves, nunca hoy
    const ms = addDays(t0, diff);
    return { ms, label: labelOf(ms) };
  }
  return null;
}

/** Un día del mes dado; si ya pasó este año, el del año que viene. */
function dateInMonth(now, mo, day) {
  const t0 = startOfDay(now);
  const y = new Date(t0).getFullYear();
  let d = new Date(y, mo, day);
  if (d.getMonth() !== mo) return null;
  if (d.getTime() < t0) {
    d = new Date(y + 1, mo, day);
    if (d.getMonth() !== mo) return null;
  }
  return d.getTime();
}

/** «el 15»: el de este mes, o el del mes que viene si ya pasó. */
function dateOfMonth(now, day) {
  const t0 = startOfDay(now);
  const n = new Date(t0);
  let d = new Date(n.getFullYear(), n.getMonth(), day);
  if (d.getDate() !== day) return null;
  if (d.getTime() < t0) {
    d = new Date(n.getFullYear(), n.getMonth() + 1, day);
    if (d.getDate() !== day) return null;
  }
  return d.getTime();
}

/** Lo que dice el usuario, en una sola lectura. Ver el encabezado del archivo. */
export function parse(text, { now = Date.now(), lang = 'es' } = {}) {
  void lang; // los patrones oyen los 9 idiomas; el idioma solo importa al contestar (addLine…)
  const raw = jaPad(text);
  const N = fold(raw);
  if (!N.trim() || EXCLUDE.test(N)) return null;
  const t0 = startOfDay(now);
  const fresh = () => ({ raw, N, work: N });

  // planea mi día / organiza mañana
  if (PLAN_VERB.test(N) && (PLAN_NOUN.test(N) || !AGENDA_NOUN.test(N))) {
    const s = fresh();
    take(s, PLAN_VERB);
    const d = takeDay(s, now);
    if (d || PLAN_NOUN.test(N)) return { kind: 'plan', day: d ? d.ms : t0 };
  }

  // ¿estoy libre el jueves a las 5?
  if (FREE.test(N)) {
    const s = fresh();
    take(s, FREE);
    const t = takeTime(s);
    const d = takeDay(s, now);
    if (t || d) {
      const day = d ? d.ms : t0;
      if (t) {
        const at = atOn(day, t.h, t.m);
        return { kind: 'free', at, end: at + DEF_MS };
      }
      return { kind: 'free', at: day, end: addDays(day, 1) };
    }
  }

  // muévelo al viernes / pasa el dentista a las 6
  if (MOVE.test(N)) {
    const s = fresh();
    take(s, MOVE);
    const t = takeTime(s);
    const d = takeDay(s, now);
    if (t || d) {
      return { kind: 'move', query: queryOf(s), day: d ? d.ms : null, h: t ? t.h : null, m: t ? t.m : null };
    }
  }

  // cancela el dentista
  if (CANCEL.test(N) && !NOT_AGENDA.test(N)) { // (a list, a routine, a habit, her memory, an alarm or a reminder is not a date)
    const s = fresh();
    take(s, CANCEL);
    takeTime(s);
    const d = takeDay(s, now);
    return { kind: 'cancel', query: queryOf(s), day: d ? d.ms : null };
  }

  // ponme dentista el jueves a las 5: con palabra de agenda o verbo de poner, y día Y hora
  if (AGENDA_NOUN.test(N) || VERB_TAKE.test(N)) {
    const s = fresh();
    while (take(s, VERB_TAKE)) { /* quita cada verbo de poner o de agendar */ }
    take(s, IN_AGENDA);
    const t = takeTime(s);
    const allDay = !!take(s, ALLDAY);
    const d = takeDay(s, now);
    const title = titleOf(s);
    if (d && (t || allDay) && title) {
      const at = allDay ? d.ms : atOn(d.ms, t.h, t.m);
      const end = allDay ? addDays(d.ms, 1) : at + DEF_MS;
      return { kind: 'add', title, at, end, allDay };
    }
  }

  // qué tengo mañana / mi agenda
  const own = LIST_OWN.test(N);
  if (own || LIST_Q.test(N) || DAY_OWN.test(N)) {
    const s = fresh();
    takeTime(s);
    const d = takeDay(s, now);
    if (d) return { kind: 'list', from: d.ms, to: addDays(d.ms, d.label === 'week' ? 7 : 1), label: d.label };
    if (DAY_OWN.test(N)) return { kind: 'list', from: t0, to: addDays(t0, 1), label: 'today' };
    if (own) return { kind: 'list', from: t0, to: addDays(t0, 7), label: 'week' };
  }
  return null;
}

// ---------- lo que dice ella (9 idiomas; si falta algo, cae a inglés) ----------

const T = {
  es: { on: 'el', at: 'a las', tail: '', allDay: 'todo el día', add: 'Listo, {t} {w}', moved: 'Listo, {t} queda {w}', clash: 'Ojo: se encima con {x}. Dime «muévelo al viernes» si quieres cambiarlo', cancelAsk: '¿Cancelo {t}?', cancelDone: 'Listo, cancelé {t}', none: { today: 'No tienes nada para hoy', tomorrow: 'No tienes nada para mañana', week: 'No tienes nada esta semana', day: 'No tienes nada ese día' }, more: 'y {n} más', freeYes: 'Sí, estás libre', freeNo: 'No, tienes {x} ahí', noneFound: 'No encuentro eso en tu agenda', needTime: '¿A qué hora?', needDay: '¿Qué día?', clashPair: 'Ojo: {a} se encima con {b}', planHead: 'Tu día' },
  en: { on: 'on', at: 'at', tail: '', allDay: 'all day', add: 'Done, {t} {w}', moved: 'Done, {t} is now {w}', clash: 'Heads up: it overlaps with {x}. Say "move it to Friday" if you want to change it', cancelAsk: 'Cancel {t}?', cancelDone: 'Done, I cancelled {t}', none: { today: 'You have nothing today', tomorrow: 'You have nothing tomorrow', week: 'You have nothing this week', day: 'You have nothing that day' }, more: 'and {n} more', freeYes: "Yes, you're free", freeNo: 'No, you have {x} then', noneFound: "I can't find that in your calendar", needTime: 'What time?', needDay: 'Which day?', clashPair: 'Heads up: {a} overlaps {b}', planHead: 'Your day' },
  fr: { on: 'le', at: 'à', tail: '', allDay: 'toute la journée', add: "C'est noté, {t} {w}", moved: "C'est noté, {t} est maintenant {w}", clash: 'Attention : ça chevauche {x}. Dis « déplace-le à vendredi » si tu veux le changer', cancelAsk: "J'annule {t} ?", cancelDone: "C'est annulé : {t}", none: { today: "Tu n'as rien aujourd'hui", tomorrow: "Tu n'as rien demain", week: "Tu n'as rien cette semaine", day: "Tu n'as rien ce jour-là" }, more: 'et {n} de plus', freeYes: 'Oui, tu es libre', freeNo: 'Non, tu as {x} à ce moment-là', noneFound: "Je ne trouve pas ça dans ton agenda", needTime: 'À quelle heure ?', needDay: 'Quel jour ?', clashPair: 'Attention : {a} chevauche {b}', planHead: 'Ta journée' },
  pt: { on: 'na', at: 'às', tail: '', allDay: 'o dia inteiro', add: 'Pronto, {t} {w}', moved: 'Pronto, {t} agora é {w}', clash: 'Cuidado: se sobrepõe a {x}. Fale "muda para sexta" se quiser trocar', cancelAsk: 'Cancelo {t}?', cancelDone: 'Pronto, cancelei {t}', none: { today: 'Você não tem nada hoje', tomorrow: 'Você não tem nada amanhã', week: 'Você não tem nada esta semana', day: 'Você não tem nada nesse dia' }, more: 'e mais {n}', freeYes: 'Sim, você está livre', freeNo: 'Não, você tem {x} nesse horário', noneFound: 'Não encontro isso na sua agenda', needTime: 'A que horas?', needDay: 'Que dia?', clashPair: 'Cuidado: {a} se sobrepõe a {b}', planHead: 'Seu dia' },
  ru: { on: 'в', at: 'в', tail: '', allDay: 'весь день', add: 'Готово, {t}: {w}', moved: 'Готово, {t} теперь {w}', clash: 'Внимание: пересекается с {x}. Скажи «перенеси на пятницу», если хочешь поменять', cancelAsk: 'Отменить {t}?', cancelDone: 'Готово, {t} отменено', none: { today: 'На сегодня ничего нет', tomorrow: 'На завтра ничего нет', week: 'На эту неделю ничего нет', day: 'В этот день ничего нет' }, more: 'и ещё {n}', freeYes: 'Да, у тебя свободно', freeNo: 'Нет, там {x}', noneFound: 'Не нахожу это в твоём расписании', needTime: 'Во сколько?', needDay: 'Какой день?', clashPair: 'Внимание: {a} пересекается с {b}', planHead: 'Твой день' },
  vi: { on: '', at: 'lúc', tail: '', allDay: 'cả ngày', add: 'Xong rồi, {t} {w}', moved: 'Xong rồi, {t} đã chuyển sang {w}', clash: 'Lưu ý: trùng với {x}. Nói «dời sang thứ sáu» nếu muốn đổi', cancelAsk: 'Hủy {t} nhé?', cancelDone: 'Xong, đã hủy {t}', none: { today: 'Hôm nay bạn không có gì', tomorrow: 'Ngày mai bạn không có gì', week: 'Tuần này bạn không có gì', day: 'Ngày đó bạn không có gì' }, more: 'và {n} việc nữa', freeYes: 'Có, bạn đang rảnh', freeNo: 'Không, lúc đó bạn có {x}', noneFound: 'Mình không tìm thấy việc đó trong lịch', needTime: 'Mấy giờ?', needDay: 'Ngày nào?', clashPair: 'Lưu ý: {a} trùng với {b}', planHead: 'Ngày của bạn' },
  ja: { on: '', at: '', tail: 'に', allDay: '終日', add: 'わかった、{t}は{w}', moved: '{t}は{w}になったよ', clash: '注意：{x}と重なってるよ。変えるなら「金曜に変えて」と言ってね', cancelAsk: '{t}をキャンセルする？', cancelDone: '{t}をキャンセルしたよ', none: { today: '今日の予定はないよ', tomorrow: '明日の予定はないよ', week: '今週の予定はないよ', day: 'その日の予定はないよ' }, more: 'ほか{n}件', freeYes: '空いてるよ', freeNo: 'その時間は{x}があるよ', noneFound: 'その予定は見つからないよ', needTime: '何時？', needDay: '何日？', clashPair: '注意：{a}と{b}が重なってるよ', planHead: '今日の予定' },
  de: { on: 'am', at: 'um', tail: '', allDay: 'ganztägig', add: 'Erledigt, {t} {w}', moved: 'Erledigt, {t} ist jetzt {w}', clash: 'Achtung: überschneidet sich mit {x}. Sag „verschieb es auf Freitag“, wenn du es ändern willst', cancelAsk: '{t} absagen?', cancelDone: '{t} ist abgesagt', none: { today: 'Heute hast du nichts vor', tomorrow: 'Morgen hast du nichts vor', week: 'Diese Woche hast du nichts vor', day: 'An dem Tag hast du nichts vor' }, more: 'und {n} weitere', freeYes: 'Ja, du bist frei', freeNo: 'Nein, da hast du {x}', noneFound: 'Das finde ich nicht in deinem Kalender', needTime: 'Um wie viel Uhr?', needDay: 'Welcher Tag?', clashPair: 'Achtung: {a} überschneidet sich mit {b}', planHead: 'Dein Tag' },
  it: { on: 'il', at: 'alle', tail: '', allDay: 'tutto il giorno', add: 'Fatto, {t} {w}', moved: 'Fatto, {t} ora è {w}', clash: 'Attenzione: si sovrappone a {x}. Dì «spostalo a venerdì» se vuoi cambiarlo', cancelAsk: 'Annullo {t}?', cancelDone: 'Fatto, ho annullato {t}', none: { today: 'Oggi non hai niente', tomorrow: 'Domani non hai niente', week: 'Questa settimana non hai niente', day: 'Quel giorno non hai niente' }, more: 'e altri {n}', freeYes: 'Sì, sei libero', freeNo: 'No, in quel momento hai {x}', noneFound: 'Non trovo questo nella tua agenda', needTime: 'A che ora?', needDay: 'Che giorno?', clashPair: 'Attenzione: {a} si sovrappone a {b}', planHead: 'La tua giornata' },
};

/** Las palabras de un idioma (cae a inglés). */
export function words_(lang) {
  return T[lang] || T.en;
}

const fill = (s, vals) => Object.entries(vals).reduce((out, [k, v]) => out.replace(`{${k}}`, String(v)), s);
const endDot = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
const fmt = (loc, ms, opts) => {
  try {
    return new Intl.DateTimeFormat(loc, opts).format(ms);
  } catch {
    return new Intl.DateTimeFormat('en-US', opts).format(ms);
  }
};
const locOf = (lang, locale) => locale || LOCALE[lang] || 'en-US';
const clock = (lang, locale, ms) => fmt(locOf(lang, locale), ms, { hour: 'numeric', minute: '2-digit' });

/** «el jueves a las 5:00 p. m.» (o «todo el día»). */
function whenOf(lang, locale, ev) {
  const s = words_(lang);
  const loc = locOf(lang, locale);
  const dayPart = [s.on, fmt(loc, ev.at, { weekday: 'long' })].filter(Boolean).join(' ');
  if (ev.allDay) return `${dayPart}, ${s.allDay}`;
  const timePart = [s.at, clock(lang, locale, ev.at)].filter(Boolean).join(' ');
  return `${dayPart} ${timePart}${s.tail}`;
}

/** «Listo, Dentista el jueves a las 5:00 p. m.» + el aviso si se encima con algo. */
export function addLine(lang, locale, ev, clashes = []) {
  const s = words_(lang);
  const head = endDot(fill(s.add, { t: ev.title, w: whenOf(lang, locale, ev) }));
  if (!clashes || !clashes.length) return head;
  return `${head} ${endDot(fill(s.clash, { x: clashes.map((c) => c.title).join(', ') }))}`;
}

/** «Listo, Dentista queda el viernes a las 6:00 p. m.» (y el aviso, si hay choque). */
export function moveLine(lang, locale, ev, clashes = []) {
  const s = words_(lang);
  const head = endDot(fill(s.moved, { t: ev.title, w: whenOf(lang, locale, ev) }));
  if (!clashes || !clashes.length) return head;
  return `${head} ${endDot(fill(s.clash, { x: clashes.map((c) => c.title).join(', ') }))}`;
}

/** «¿Cancelo Dentista?» */
export function cancelAsk(lang, ev) {
  return fill(words_(lang).cancelAsk, { t: ev.title });
}

/** «Listo, cancelé Dentista.» */
export function cancelDone(lang, ev) {
  return endDot(fill(words_(lang).cancelDone, { t: ev.title }));
}

/** Una línea por evento: «5:00 p. m. · Dentista». Máximo 8 y «y N más». Sin nada: «No tienes nada para hoy». */
export function listLines(lang, locale, events, label = 'day') {
  const s = words_(lang);
  const list = Array.isArray(events) ? events : [];
  if (!list.length) return endDot(s.none[label] || s.none.day);
  const lines = list.slice(0, 8).map((e) => `${e.allDay ? s.allDay : clock(lang, locale, e.at)} · ${e.title}`);
  if (list.length > 8) lines.push(fill(s.more, { n: list.length - 8 }));
  return lines.join('\n');
}

/** «Tu día:» y la lista de hoy (o «No tienes nada para hoy»). */
export function planLine(lang, locale, events) {
  const s = words_(lang);
  const list = Array.isArray(events) ? events : [];
  if (!list.length) return endDot(s.none.today);
  return `${s.planHead}:\n${listLines(lang, locale, list, 'today')}`;
}

/** «Sí, estás libre» o «No, tienes Gimnasio ahí». */
export function freeLine(lang, locale, busyWith = null) {
  const s = words_(lang);
  if (!busyWith) return endDot(s.freeYes);
  return endDot(fill(s.freeNo, { x: busyWith.title }));
}

/** Aviso de un choque viejo: «Ojo: Gimnasio a las 6:00 p. m. se encima con Dentista a las 6:30 p. m.» */
export function clashLine(lang, locale, a, b) {
  const s = words_(lang);
  const left = `${a.title} ${words_(lang).at} ${clock(lang, locale, a.at)}`.trim();
  const right = `${b.title} ${words_(lang).at} ${clock(lang, locale, b.at)}`.trim();
  return endDot(fill(s.clashPair, { a: left, b: right }));
}

export const noneFound = (lang) => endDot(words_(lang).noneFound);
export const needTime = (lang) => endDot(words_(lang).needTime);
export const needDay = (lang) => endDot(words_(lang).needDay);

/**
 * (1.17 audit) The day and the time inside a sentence, for a reminder («el viernes a las 3», «pasado mañana», «el 15», «fin de mes»,
 * the 9 languages of the agenda): { day (ms, start of that day) | null, h, m (or null), rest (the text without them) }, or null when it says no day.
 */
export function whenIn(text, now = Date.now()) {
  const raw = jaPad(text);
  const N = fold(raw);
  if (!N.trim()) return null;
  const st = { raw, N, work: N };
  const t = takeTime(st);
  const d = takeDay(st, now);
  if (!d) return null;
  // what is left, with the little words that hung on the day or the time («el», «on», «à», «giờ») gone with them
  let marked = '';
  for (let i = 0; i < raw.length; i++) marked += st.work[i] === st.N[i] ? raw[i] : '\u0001';
  const PART = '(?:el|la|los|las|on|at|a|à|al|um|em|am|le|the|next|proximo|próximo|prochain|prochaine|de|of|en|in|vao|lúc|в|o|y|and|alle|als|für)';
  marked = marked
    .replace(new RegExp(`(?:(?<![\\p{L}])${PART}\\s+)+(?=\u0001)`, 'giu'), '')
    .replace(new RegExp(`(?<=\u0001)\\s*(?:(?<![\\p{L}])(?:of|de|giờ|giờ|h|uhr)(?![\\p{L}])\\s*)+`, 'giu'), ' ')
    .replace(/\u0001/g, ' ');
  return { day: d.ms, h: t ? t.h : null, m: t ? t.m : null, rest: marked.replace(/\s+/g, ' ').trim() };
}
