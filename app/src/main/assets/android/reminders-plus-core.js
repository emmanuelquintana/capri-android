// Recordatorios que se repiten e insisten (1.17). Puro (sin pantalla ni Android): lo prueban los tests de Node
// y lo usan reminders.js, chat.js, app.js y el menú. Lo que se guarda en cada recordatorio:
//   rep:    { k: 'day', h, m } | { k: 'days', days: [0..6] (0 = domingo), h, m } | { k: 'every', ms }
//   insist: { every: minutos entre avisos, max: avisos de más }   (hasta que digas «ya lo hice»)
//   nags:   cuántos avisos de más ya dio · due0: la hora original de esta vuelta
// `at` siempre es la próxima vez que suena (la hora original, o el siguiente aviso). Kotlin (Agenda.kt) solo
// lee `at`, `rep` e `insist`: el reloj de pared (h, m) se guarda, no milisegundos, así que un cambio de huso
// horario o de horario de verano no mueve «a las 8» a las 7 o a las 9.
// Nunca da consejos médicos: solo repite lo que la persona pidió.

export const INSIST_DEFAULT = { every: 10, max: 6 };
export const INSIST_LIMITS = { minEvery: 2, maxEvery: 60, maxMax: 12, windowMs: 3 * 3600 * 1000 };
export const MIN_EVERY_MS = 15 * 60 * 1000; // «cada N» nunca baja de 15 min
export const MAX_EVERY_MS = 7 * 24 * 3600 * 1000;

// ---------- leer lo que pidió ----------

const L = (list) => `(?<![\\p{L}])(?:${list})(?![\\p{L}])`;
const re = (list, flags = 'giu') => new RegExp(L(list), flags);

// Si pidió una alarma, un temporizador o un cronómetro, es del reloj del teléfono, no un recordatorio.
const CLOCKISH = /(?<![\p{L}])(?:alarma|despertador|temporizador|cron[oó]metro|alarm|timer|stopwatch|minuterie|r[eé]veil|chronom[eè]tre|temporizad|будильник|таймер|секундомер|wecker|sveglia|cronometro|báo thức|hẹn giờ|アラーム|タイマー)(?![\p{L}])/iu;

const DAILY = re('todos los d[ií]as|cada d[ií]a|diari[oa]mente|diario|every ?day|daily|each day|tous les jours|chaque jour|quotidien(?:nement)?|todos os dias|todo dia|cada dia|каждый день|ежедневно|jeden tag|täglich|taeglich|ogni giorno|tutti i giorni|quotidianamente|mỗi ngày|hàng ngày|毎日');
const WEEKDAYS = re('entre semana|de lunes a viernes|lunes a viernes|weekdays|every weekday|monday to friday|monday through friday|en semaine|du lundi au vendredi|dias? [uú]teis|de segunda a sexta|por?\\s*будням|в будни|с понедельника по пятницу|werktags|von montag bis freitag|montags? bis freitags?|nei giorni feriali|dal luned[ìi] al venerd[ìi]|các ngày trong tuần|平日');
const WEEKLY = re('cada semana|todas las semanas|semanal(?:mente)?|every week|weekly|chaque semaine|toutes les semaines|toda semana|todas as semanas|каждую неделю|еженедельно|jede woche|wöchentlich|woechentlich|ogni settimana|settimanalmente|mỗi tuần|毎週');

// domingo = 0 … sábado = 6
const DAY_NAMES = [
  'domingos?|sundays?|dimanches?|воскресень[ея]|воскресеньям|sonntags?|domeniche?|chủ nhật|日曜日?',
  'lunes|mondays?|lundis?|segundas?(?:-feiras?)?|понедельник\\p{L}*|montags?|luned[ìi]|thứ hai|月曜日?',
  'martes|tuesdays?|mardis?|ter[çc]as?(?:-feiras?)?|вторник\\p{L}*|dienstags?|marted[ìi]|thứ ba|火曜日?',
  'mi[ée]rcoles|wednesdays?|mercredis?|quartas?(?:-feiras?)?|сред[аыу]|средам|mittwochs?|mercoled[ìi]|thứ tư|水曜日?',
  'jueves|thursdays?|jeudis?|quintas?(?:-feiras?)?|четверг\\p{L}*|donnerstags?|gioved[ìi]|thứ năm|木曜日?',
  'viernes|fridays?|vendredis?|sextas?(?:-feiras?)?|пятниц\\p{L}*|freitags?|venerd[ìi]|thứ sáu|金曜日?',
  's[áa]bados?|saturdays?|samedis?|s[áa]bados?|суббот\\p{L}*|samstags?|sonnabends?|sabati?|thứ bảy|土曜日?',
];
const DAY_RES = DAY_NAMES.map((n) => re(n));
const DAY_ONE = DAY_NAMES.map((n) => new RegExp(`(?:(?<![\\p{L}])(?:el|este|pr[oó]ximo|next|on|this|le|am|no|nel|в|во)\\s+)?(?<![\\p{L}])(?:${n})(?![\\p{L}])`, 'iu'));
/** (1.17 audit) «el viernes a las 3»: one weekday (not «los viernes») with the article before it: { d: 0..6, match } or null. */
export function weekdayIn(text) {
  const src = String(text || '');
  for (let d = 0; d < 7; d++) { const m = DAY_ONE[d].exec(src); if (m) return { d, match: m }; }
  return null;
}
// lo que hace que «el lunes» sea «todos los lunes»
const DAYS_MARK_WORDS = 'cada|todos|todas|los|every|each|chaque|tous|toutes|toda|todo|por|по|каждый|каждую|каждое|jeden|jede|ogni|mỗi';
const DAYS_MARK = /(?<![\p{L}])(?:cada|todos|todas|los|every|each|chaque|tous|toutes|toda|todo|por|по|каждый|каждую|каждое|jeden|jede|ogni|mỗi)(?![\p{L}])|毎|(?:s[áa]bados|domingos|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)(?![\p{L}])/iu;

const NUMW = {
  un: 1, una: 1, uno: 1, one: 1, a: 1, an: 1, une: 1, um: 1, uma: 1, один: 1, одну: 1, ein: 1, eine: 1,
  dos: 2, two: 2, deux: 2, dois: 2, duas: 2, два: 2, две: 2, zwei: 2, due: 2,
  tres: 3, three: 3, trois: 3, três: 3, три: 3, drei: 3, tre: 3,
  cuatro: 4, four: 4, quatre: 4, quatro: 4, четыре: 4, vier: 4, quattro: 4,
  cinco: 5, five: 5, cinq: 5, пять: 5, fünf: 5, cinque: 5,
  seis: 6, six: 6, sei: 6, шесть: 6, sechs: 6, ocho: 8, eight: 8, huit: 8, oito: 8, acht: 8, otto: 8,
};
const NUM_ALT = Object.keys(NUMW).sort((a, b) => b.length - a.length).join('|');
const EVERY_MARK = '(?:cada|every|toutes les|tous les|a cada|todos os|todas as|каждые|каждый|каждую|alle|ogni|mỗi|jede[rn]?)';
const EVERY_UNIT = '(horas?|hours?|heures?|hrs?|h|minutos?|minutes?|mins?|minuten|stunden?|stunde|ore|ora|minuti|giờ|phút|часа?|часов|минут[уы]?|мин)';
const EVERY = new RegExp(`(?<![\\p{L}])${EVERY_MARK}\\s+(?:(\\d+(?:[.,]\\d+)?|${NUM_ALT})\\s*)?${EVERY_UNIT}(?![\\p{L}])`, 'iu');
const EVERY_JA = /(\d+)\s*(時間|分)ごと(?:に)?/u;

const INSIST = re("insiste(?:s|me)?|ins[ií]steme|insistir|insista|insist|keep (?:reminding|nagging|telling) me|keep on|nag me|don'?t let me forget|relance(?:s)?[- ]moi|insiste(?:z)?|continue de me le rappeler|n[ao] me deixes?|continua(?:r)? a me lembrar|não pare|напоминай настойчиво|настойчиво|продолжай напоминать|bleib dran|wiederhol(?:e|en)|erinnere mich immer wieder|continua a ricordarmelo|insisti|ripeti|nhắc lại|cứ nhắc|しつこく|何度も");
// «hasta que digas ya lo hice»: pide insistir, y la cola ya no es el texto del recordatorio
const UNTIL = /(?<![\p{L}])(?:hasta que|until|jusqu['’]à ce que|jusqu['’]à|até que|até|пока не|пока|bis|finché non|finché|fino a quando|cho đến khi)\s[^,.;!?]*?(?:hice|hizo|tom[eé]|digas|diga|dig[ao]|done|did|say|said|take|took|tell|confirm|fait|fini|dise|dises|dis|fiz|fizer|disser|diga|скажу|сделаю|скажешь|скажу|sage|sagst|gemacht|erledigt|dico|dici|fatto|xong|nói|làm)[^,.;!?]*/iu;
const UNTIL_JA = /(?:やった|済んだ|終わった)(?:と言う|って言う)までずっと|言うまで/u;

// ---------- las palabras con que se dice «ya lo hice» (solo mientras algo insiste) ----------
export const DONE_WORDS = /^(?:capri[,.!\s]*)?(?:ya (?:lo )?(?:hice|tom[eé]|termin[eé]|hecho)|ya est[aá]|ya qued[oó]|listo|hecho|ok(?:ay)? (?:ya|done)|i(?:'ve| have)? (?:did|done|took|taken|finished) it|i did it|i took it|i(?:'ve| have) done it|done|did it|took it|finished|c['’]est (?:fait|bon)|j['’]ai (?:fait|fini|pris)|fait|termin[eé]|já (?:fiz|tomei|terminei)|feito|pronto|tomei|fiz|я (?:сделал[аи]?|принял[аи]?|выпил[аи]?)|готово|сделал[аи]?|erledigt|fertig|ich hab(?:'s| es) (?:gemacht|genommen)|gemacht|fatto|ho fatto|l['’]ho (?:fatto|preso)|preso|đã xong|xong rồi|làm xong rồi|xong|やった|やりました|済んだ|終わった|飲んだ)[\s.!¡]*$/iu;
export const STOP_NAG_WORDS = /(?<![\p{L}])(?:deja de insistir|para de insistir|ya no insistas|no insistas|no me insistas|stop (?:nagging|insisting|reminding)|don'?t nag|arr[êe]te d['’]insister|n['’]insiste plus|pára de insistir|não insista|перестань (?:настаивать|напоминать)|nicht mehr nachhaken|hör auf zu erinnern|smetti di insistere|đừng nhắc nữa|しつこくしないで)(?![\p{L}])/iu;

const spanOf = (r, text) => { r.lastIndex = 0; const m = r.exec(text); r.lastIndex = 0; return m; };
const cut = (text, ms) => {
  // quita los tramos de mayor a menor posición para no correr los demás
  let out = text;
  for (const m of [...ms].sort((a, b) => b.index - a.index)) out = out.slice(0, m.index) + ' ' + out.slice(m.index + m[0].length);
  return out.replace(/\s+/g, ' ').replace(/(?:^|\s)(?:y|e|o|and|et|und|и|và|と)\s*[,.;]?\s*$/iu, '').replace(/[\s,;]+$/, '').trim();
};

function everyMs(m) {
  if (!m) return NaN;
  const nraw = m[1];
  const n = nraw === undefined ? 1 : (Number(String(nraw).replace(',', '.')) || NUMW[String(nraw).toLowerCase()] || NaN);
  const unit = String(m[2]).toLowerCase();
  const hours = /^(?:h|hr|hrs|hora|horas|hour|hours|heure|heures|stunde|stunden|ore|ora|giờ|час|часа|часов)$/.test(unit);
  return n * (hours ? 3600000 : 60000);
}

/**
 * Lo extra de un recordatorio, leído del texto: { rep, insist, text (sin esas palabras) } o null si no hay nada.
 * Una alarma, un temporizador o un cronómetro nunca cuentan (son del reloj del teléfono).
 */
export function parseExtras(text) {
  const src = String(text || '');
  if (CLOCKISH.test(src)) return null;
  const spans = [];
  let rep = null;
  let insist = null;

  const until = UNTIL.exec(src) || UNTIL_JA.exec(src);
  const ins = spanOf(INSIST, src);
  if (until) { insist = { ...INSIST_DEFAULT }; spans.push(until); }
  if (ins) { insist = insist || { ...INSIST_DEFAULT }; spans.push(ins); }

  // «cada 5 minutos» justo tras «insiste»: es cada cuánto insiste, no una repetición
  const everyMatches = [];
  const e1 = EVERY.exec(src);
  if (e1) everyMatches.push(e1);
  const ja = EVERY_JA.exec(src);
  if (ja) everyMatches.push(Object.assign([ja[0], ja[1], ja[2] === '時間' ? 'h' : 'min'], { index: ja.index }));
  for (const e of everyMatches) {
    const ms = everyMs(e);
    if (!Number.isFinite(ms) || ms <= 0) continue;
    const nearInsist = insist && ins && e.index >= ins.index && e.index - (ins.index + ins[0].length) < 30
      || insist && until && e.index >= until.index && e.index < until.index + until[0].length;
    if (nearInsist) {
      if (!(until && e.index >= until.index && e.index < until.index + until[0].length)) spans.push(e);
      insist.every = clamp(Math.round(ms / 60000), INSIST_LIMITS.minEvery, INSIST_LIMITS.maxEvery);
    } else {
      rep = { k: 'every', ms: clamp(ms, MIN_EVERY_MS, MAX_EVERY_MS) };
      spans.push(e);
    }
  }

  if (!rep) {
    const daily = spanOf(DAILY, src);
    const weekdays = spanOf(WEEKDAYS, src);
    const weekly = spanOf(WEEKLY, src);
    if (weekdays) { rep = { k: 'days', days: [1, 2, 3, 4, 5] }; spans.push(weekdays); }
    else if (daily) { rep = { k: 'day' }; spans.push(daily); }
    else {
      const found = [];
      DAY_RES.forEach((r, d) => { const m = spanOf(r, src); if (m) found.push([d, m]); });
      if (found.length && (DAYS_MARK.test(src) || weekly)) {
        rep = { k: 'days', days: found.map(([d]) => d).sort((a, b) => a - b) };
        for (const [, m] of found) spans.push(m);
        // (1.17 audit) the marks («todos los», «cada», «every») and the «y» / «and» between days leave with the rest: no «cada la junta»
        const sorted = found.map(([, m]) => m).sort((a, b) => a.index - b.index);
        const head = src.slice(0, sorted[0].index);
        const lead = new RegExp(`(?:(?<![\\p{L}])(?:${DAYS_MARK_WORDS})\\s+){1,3}$`, 'iu').exec(head);
        if (lead) spans.push(Object.assign([lead[0]], { index: lead.index }));
        for (let i = 1; i < sorted.length; i++) {
          const gapStart = sorted[i - 1].index + sorted[i - 1][0].length;
          const gap = src.slice(gapStart, sorted[i].index);
          if (/^\s*(?:y|e|and|et|und|&|,|и)\s*$/iu.test(gap)) spans.push(Object.assign([gap], { index: gapStart }));
        }
        // «y», «and», «et»… entre los días y la marca («todos los lunes y miércoles») se van con el resto del texto
      } else if (weekly) {
        rep = { k: 'weekly' }; // el día de la semana lo da la hora que dijo
      }
    }
    if (weekly && rep && !spans.includes(weekly)) spans.push(weekly);
    else if (weekly && !rep) spans.push(weekly);
  }
  if (!rep && !insist) return null;
  return { rep, insist, text: cut(src, spans) };
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Le pone la hora del día (de `at`, en ms) a una repetición que aún no la tiene: { k:'day', h, m } … */
export function bindTime(rep, at) {
  if (!rep) return null;
  if (rep.k === 'every') return { ...rep };
  const d = new Date(at);
  const h = d.getHours();
  const m = d.getMinutes();
  if (rep.k === 'weekly') return { k: 'days', days: [d.getDay()], h, m };
  return { ...rep, h, m };
}

/** El primer momento de una repetición después de `after` (ms), o null. Por el reloj de pared de hoy. */
export function nextRepeat(rep, after, anchor = after) {
  if (!rep) return null;
  if (rep.k === 'every') {
    const ms = rep.ms;
    if (!(ms > 0)) return null;
    const base = Number.isFinite(anchor) ? anchor : after;
    if (base > after) return base;
    return base + (Math.floor((after - base) / ms) + 1) * ms;
  }
  if (!Number.isInteger(rep.h) || !Number.isInteger(rep.m)) return null;
  const allowed = rep.k === 'days' && rep.days?.length ? new Set(rep.days) : null;
  const d = new Date(after);
  for (let i = 0; i < 15; i++) {
    const c = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, rep.h, rep.m, 0, 0);
    if (c.getTime() <= after) continue;
    if (allowed && !allowed.has(c.getDay())) continue;
    return c.getTime();
  }
  return null;
}

/** El recordatorio ya listo para guardar (con su repetición y su insistencia puestas). */
export function withExtras(r, extras, now = Date.now()) {
  const out = { ...r };
  if (extras?.rep) {
    const rep = extras.rep.k === 'every' ? extras.rep : bindTime(extras.rep, r.at);
    out.rep = rep;
    if (rep.k !== 'every') {
      const next = nextRepeat(rep, now - 1000);
      if (next && out.at < now) out.at = next; // (la hora de hoy ya pasó: la siguiente)
    }
  }
  if (extras?.insist) out.insist = { ...extras.insist };
  out.due0 = out.at;
  out.nags = 0;
  return out;
}

// ---------- qué pasa con un recordatorio que suena ----------

/** El recordatorio de verdad, ya limpio de valores raros (por si el archivo lo tocó otra versión). */
export function normalize(r) {
  const out = { ...r };
  if (out.insist) {
    const e = clamp(Math.round(Number(out.insist.every) || INSIST_DEFAULT.every), INSIST_LIMITS.minEvery, INSIST_LIMITS.maxEvery);
    const m = clamp(Math.round(Number(out.insist.max) || INSIST_DEFAULT.max), 1, INSIST_LIMITS.maxMax);
    out.insist = { every: e, max: m };
  }
  if (!Number.isFinite(out.due0)) out.due0 = out.at;
  out.nags = Math.max(0, Math.round(Number(out.nags) || 0));
  return out;
}

/** Hecho («ya lo hice» o el botón): lo que se borra, o la repetición que sigue. */
export function onDone(r, now = Date.now()) {
  if (r.rep) {
    const next = nextRepeat(r.rep, now, r.rep.k === 'every' ? r.due0 ?? r.at : undefined);
    if (next) return { patch: { at: next, due0: next, nags: 0 } };
  }
  return { remove: true };
}

/**
 * Sonó y no dijo nada (cerró el aviso, no lo vio, o la app estaba apagada). Si insiste y no pasó el límite,
 * vuelve a sonar dentro de `every` minutos; si no, lo deja: lo borra o pasa a la siguiente vuelta.
 * `gaveUp` avisa que dejó de insistir por el límite (para decírselo).
 */
export function onUnanswered(r, now = Date.now()) {
  const x = normalize(r);
  if (x.insist) {
    const due0 = Number.isFinite(x.due0) ? x.due0 : x.at;
    const spent = x.nags + 1 > x.insist.max || now - due0 > INSIST_LIMITS.windowMs;
    if (!spent) return { patch: { at: now + x.insist.every * 60000, nags: x.nags + 1, due0 }, nag: x.nags + 1 };
    return { ...onDone(x, now), gaveUp: true };
  }
  return onDone(x, now);
}

/** Al abrir la app o cambiar el huso horario: las repeticiones se vuelven a poner por el reloj de pared de ahora. */
export function refresh(list, now = Date.now()) {
  let changed = false;
  const out = (Array.isArray(list) ? list : []).map((r) => {
    if (!r?.rep) return r;
    let at = r.at;
    if (r.rep.k !== 'every' && (r.nags || 0) === 0 && at > now) {
      // aún no suena: que siga cayendo a su h:m en el huso de ahora
      const d = new Date(at);
      if (d.getHours() !== r.rep.h || d.getMinutes() !== r.rep.m) {
        const next = nextRepeat(r.rep, now - 1000);
        if (next) at = next;
      }
    }
    if (at !== r.at) { changed = true; return { ...r, at, due0: at }; }
    return r;
  });
  return { list: out, changed };
}

/** ¿Le toca insistir ahora? (en silencio y con la opción de esperar, no; pasada la ventana, ya no insiste). */
export function mayNag(r, { quiet = false, policy = 'wait', now = Date.now() } = {}) {
  if (!r?.insist || !(r.nags > 0)) return true; // el primer aviso siempre suena: es lo que pidió
  if (policy === 'always') return true;
  return !quiet;
}

/** ¿Pasó la ventana de insistir (3 h) y ya no vale la pena esperar a que acabe el silencio? */
export function pastWindow(r, now = Date.now()) {
  return Boolean(r?.insist) && now - (Number.isFinite(r.due0) ? r.due0 : r.at) > INSIST_LIMITS.windowMs;
}

// ---------- cómo se dice ----------

const T = {
  es: {
    day: 'todos los días a las {time}', days: 'cada {days} a las {time}', every: 'cada {n}', h: 'h', min: 'min', insists: 'insiste hasta que digas «ya lo hice»',
    dayNames: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], and: ' y ', weekdays: 'de lunes a viernes',
    set: 'Listo, {rep}: {text}.', setBare: 'Listo, {rep}.', setInsist: ' Y no te suelto hasta que me digas «ya lo hice» (hasta {max} avisos, cada {every} min).',
    nag: ['Sigo aquí: {text}. Dime «ya lo hice» cuando termines.', 'Todavía falta esto: {text}. ¿Ya lo hiciste?', 'Insisto, choom: {text}. Dime «ya lo hice».'], nagBare: ['Sigo aquí, esperando tu «ya lo hice».'],
    gaveUp: 'Lo dejo por ahora: {text}. Si no es el momento, no pasa nada.', gaveUpRep: ' Te lo recuerdo {next}.',
    done: 'Hecho. ✔', doneAll: 'Anotado. Ya no insisto con eso.', stopped: 'Está bien, ya no insisto con ese recordatorio.', nothing: 'No hay ningún recordatorio insistiendo ahora.',
    noInsist: 'Hecho', stopBtn: 'Dejar de insistir', repeats: 'se repite', insistsOn: 'insiste', none: 'una vez',
    insistOn: 'Insistir hasta decir «ya lo hice»', insistOff: 'No insistir', cancel: 'Cancelar este recordatorio', cancelAll: 'Cancelar este y los que se repiten',
    quietLabel: 'Insistir aunque esté dormida o en modo zen', quietNote: 'Por defecto espera a que termine el sueño o el modo zen.',
    note: 'Es una ayuda para acordarte, no un dispositivo médico: Capri no da consejos médicos ni cambia dosis. Para tus medicinas sigue lo que te dijo tu médico. Con el ahorro de batería el aviso puede tardar unos minutos.',
    noteTitle: 'Importante',
  },
  en: {
    day: 'every day at {time}', days: 'every {days} at {time}', every: 'every {n}', h: 'h', min: 'min', insists: 'keeps at it until you say “done”',
    dayNames: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], and: ' and ', weekdays: 'Monday to Friday',
    set: 'Done, {rep}: {text}.', setBare: 'Done, {rep}.', setInsist: ' And I won’t let go until you say “I did it” (up to {max} nudges, every {every} min).',
    nag: ['Still here: {text}. Say “I did it” when you’re done.', 'This is still pending: {text}. Did you do it yet?', 'Nagging, choom: {text}. Tell me “done”.'], nagBare: ['Still here, waiting for your “done”.'],
    gaveUp: 'I’ll leave it for now: {text}. If it’s not the time, that’s okay.', gaveUpRep: ' I’ll remind you again {next}.',
    done: 'Done. ✔', doneAll: 'Noted. I’ll stop nagging about that.', stopped: 'Okay, I’ll stop nagging about that reminder.', nothing: 'Nothing is nagging you right now.',
    noInsist: 'Done', stopBtn: 'Stop nagging', repeats: 'repeats', insistsOn: 'keeps nagging', none: 'once',
    insistOn: 'Nag until I say “done”', insistOff: 'Don’t nag', cancel: 'Cancel this reminder', cancelAll: 'Cancel this and its repeats',
    quietLabel: 'Keep nagging even when she’s asleep or in zen mode', quietNote: 'By default she waits until sleep or zen mode ends.',
    note: 'This is a help to remember things, not a medical device: Capri gives no medical advice and never changes a dose. For your medicines, follow what your doctor told you. With battery saving, the alert can be a few minutes late.',
    noteTitle: 'Important',
  },
  fr: {
    day: 'tous les jours à {time}', days: 'chaque {days} à {time}', every: 'toutes les {n}', h: 'h', min: 'min', insists: 'insiste jusqu’à ce que tu dises « c’est fait »',
    dayNames: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], and: ' et ', weekdays: 'du lundi au vendredi',
    set: 'C’est noté, {rep} : {text}.', setBare: 'C’est noté, {rep}.', setInsist: ' Et je ne lâche pas avant que tu dises « c’est fait » (jusqu’à {max} relances, toutes les {every} min).',
    nag: ['Toujours là : {text}. Dis « c’est fait » quand tu as fini.', 'Il reste ceci : {text}. Tu l’as fait ?', 'J’insiste, choom : {text}. Dis « c’est fait ».'], nagBare: ['Toujours là, j’attends ton « c’est fait ».'],
    gaveUp: 'Je laisse pour l’instant : {text}. Si ce n’est pas le moment, ce n’est pas grave.', gaveUpRep: ' Je te le rappelle {next}.',
    done: 'C’est fait. ✔', doneAll: 'Noté. J’arrête d’insister là-dessus.', stopped: 'D’accord, j’arrête d’insister sur ce rappel.', nothing: 'Rien n’insiste en ce moment.',
    noInsist: 'C’est fait', stopBtn: 'Arrêter d’insister', repeats: 'se répète', insistsOn: 'insiste', none: 'une fois',
    insistOn: 'Insister jusqu’à « c’est fait »', insistOff: 'Ne pas insister', cancel: 'Annuler ce rappel', cancelAll: 'Annuler celui-ci et ses répétitions',
    quietLabel: 'Insister même si elle dort ou en mode zen', quietNote: 'Par défaut, elle attend la fin du sommeil ou du mode zen.',
    note: 'C’est une aide pour t’en souvenir, pas un dispositif médical : Capri ne donne aucun conseil médical et ne change jamais une dose. Pour tes médicaments, suis ce que ton médecin t’a dit. Avec l’économie de batterie, l’alerte peut avoir quelques minutes de retard.',
    noteTitle: 'Important',
  },
  pt: {
    day: 'todos os dias às {time}', days: 'toda {days} às {time}', every: 'a cada {n}', h: 'h', min: 'min', insists: 'insiste até você dizer «já fiz»',
    dayNames: ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'], and: ' e ', weekdays: 'de segunda a sexta',
    set: 'Pronto, {rep}: {text}.', setBare: 'Pronto, {rep}.', setInsist: ' E não largo até você dizer «já fiz» (até {max} avisos, a cada {every} min).',
    nag: ['Continuo aqui: {text}. Diga «já fiz» quando terminar.', 'Ainda falta isto: {text}. Já fez?', 'Insistindo, choom: {text}. Diga «já fiz».'], nagBare: ['Continuo aqui, esperando seu «já fiz».'],
    gaveUp: 'Vou deixar por agora: {text}. Se não é a hora, tudo bem.', gaveUpRep: ' Lembro de novo {next}.',
    done: 'Feito. ✔', doneAll: 'Anotado. Paro de insistir nisso.', stopped: 'Tudo bem, paro de insistir nesse lembrete.', nothing: 'Nada está insistindo agora.',
    noInsist: 'Feito', stopBtn: 'Parar de insistir', repeats: 'se repete', insistsOn: 'insiste', none: 'uma vez',
    insistOn: 'Insistir até dizer «já fiz»', insistOff: 'Não insistir', cancel: 'Cancelar este lembrete', cancelAll: 'Cancelar este e suas repetições',
    quietLabel: 'Insistir mesmo dormindo ou no modo zen', quietNote: 'Por padrão ela espera o sono ou o modo zen terminar.',
    note: 'É uma ajuda para lembrar, não um dispositivo médico: a Capri não dá conselhos médicos nem muda doses. Para seus remédios, siga o que seu médico disse. Com economia de bateria, o aviso pode atrasar alguns minutos.',
    noteTitle: 'Importante',
  },
  ru: {
    day: 'каждый день в {time}', days: 'каждый {days} в {time}', every: 'каждые {n}', h: 'ч', min: 'мин', insists: 'напоминает, пока не скажешь «готово»',
    dayNames: ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'], and: ' и ', weekdays: 'по будням',
    set: 'Готово, {rep}: {text}.', setBare: 'Готово, {rep}.', setInsist: ' И не отстану, пока не скажешь «готово» (до {max} напоминаний, каждые {every} мин).',
    nag: ['Я всё ещё здесь: {text}. Скажи «готово», когда закончишь.', 'Это ещё не сделано: {text}. Уже сделал(а)?', 'Настаиваю, choom: {text}. Скажи «готово».'], nagBare: ['Я здесь и жду твоё «готово».'],
    gaveUp: 'Пока оставлю: {text}. Если сейчас не время, ничего страшного.', gaveUpRep: ' Напомню снова {next}.',
    done: 'Готово. ✔', doneAll: 'Записала. Больше не настаиваю.', stopped: 'Хорошо, больше не настаиваю на этом напоминании.', nothing: 'Сейчас ничего не напоминает настойчиво.',
    noInsist: 'Готово', stopBtn: 'Не настаивать', repeats: 'повторяется', insistsOn: 'настаивает', none: 'один раз',
    insistOn: 'Напоминать, пока не скажу «готово»', insistOff: 'Не настаивать', cancel: 'Отменить это напоминание', cancelAll: 'Отменить это и повторы',
    quietLabel: 'Настаивать, даже когда она спит или в режиме дзен', quietNote: 'По умолчанию она ждёт конца сна или режима дзен.',
    note: 'Это помощь, чтобы не забыть, а не медицинское устройство: Capri не даёт медицинских советов и не меняет дозы. По лекарствам следуй указаниям врача. При экономии батареи сигнал может опоздать на несколько минут.',
    noteTitle: 'Важно',
  },
  vi: {
    day: 'mỗi ngày lúc {time}', days: 'mỗi {days} lúc {time}', every: 'mỗi {n}', h: 'giờ', min: 'phút', insists: 'nhắc đến khi bạn nói «xong rồi»',
    dayNames: ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'], and: ' và ', weekdays: 'từ thứ Hai đến thứ Sáu',
    set: 'Xong, {rep}: {text}.', setBare: 'Xong, {rep}.', setInsist: ' Và mình sẽ nhắc tới khi bạn nói «xong rồi» (tối đa {max} lần, mỗi {every} phút).',
    nag: ['Mình vẫn ở đây: {text}. Nói «xong rồi» khi bạn làm xong nhé.', 'Việc này còn dang dở: {text}. Bạn làm chưa?', 'Mình nhắc nữa nè, choom: {text}. Nói «xong rồi» nhé.'], nagBare: ['Mình vẫn đợi chữ «xong rồi» của bạn.'],
    gaveUp: 'Tạm dừng nhé: {text}. Nếu chưa đúng lúc thì không sao.', gaveUpRep: ' Mình sẽ nhắc lại {next}.',
    done: 'Xong. ✔', doneAll: 'Đã ghi lại. Mình không nhắc nữa.', stopped: 'Ừm, mình không nhắc lại lời nhắc đó nữa.', nothing: 'Hiện không có gì đang nhắc.',
    noInsist: 'Xong', stopBtn: 'Dừng nhắc', repeats: 'lặp lại', insistsOn: 'nhắc đến khi xong', none: 'một lần',
    insistOn: 'Nhắc đến khi nói «xong rồi»', insistOff: 'Không nhắc lại', cancel: 'Hủy lời nhắc này', cancelAll: 'Hủy lời nhắc này và các lần lặp',
    quietLabel: 'Vẫn nhắc khi cô ấy ngủ hoặc ở chế độ zen', quietNote: 'Mặc định cô ấy chờ hết giấc ngủ hoặc chế độ zen.',
    note: 'Đây là công cụ giúp bạn nhớ, không phải thiết bị y tế: Capri không đưa ra lời khuyên y tế và không đổi liều. Với thuốc, hãy làm theo lời bác sĩ. Khi tiết kiệm pin, thông báo có thể trễ vài phút.',
    noteTitle: 'Lưu ý',
  },
  ja: {
    day: '毎日{time}', days: '毎週{days}の{time}', every: '{n}ごと', h: '時間', min: '分', insists: '「やった」と言うまで何度も知らせる',
    dayNames: ['日曜', '月曜', '火曜', '水曜', '木曜', '金曜', '土曜'], and: '・', weekdays: '月曜から金曜',
    set: '了解、{rep}：{text}。', setBare: '了解、{rep}。', setInsist: ' 「やった」と言うまで知らせ続けるよ（最大{max}回、{every}分ごと）。',
    nag: ['まだここにいるよ：{text}。終わったら「やった」と言ってね。', 'まだ残ってるよ：{text}。もうやった？', 'しつこいよ、choom：{text}。「やった」と言ってね。'], nagBare: ['「やった」を待ってるよ。'],
    gaveUp: '今回はここまでにするね：{text}。今じゃなくても大丈夫。', gaveUpRep: ' {next}にまた知らせるよ。',
    done: '完了。✔', doneAll: '記録したよ。もう催促しないね。', stopped: 'わかった、そのリマインダーはもう催促しないよ。', nothing: '今、催促しているものはないよ。',
    noInsist: '完了', stopBtn: '催促をやめる', repeats: '繰り返し', insistsOn: '催促あり', none: '1回',
    insistOn: '「やった」と言うまで催促', insistOff: '催促しない', cancel: 'このリマインダーを取り消す', cancelAll: 'これと繰り返しを取り消す',
    quietLabel: '寝ている間や禅モード中も催促する', quietNote: '初期設定では、睡眠や禅モードが終わるまで待つよ。',
    note: 'これは忘れないための助けで、医療機器ではありません。Capriは医療アドバイスをせず、用量も変えません。薬は医師の指示に従ってください。バッテリー節約中は通知が数分遅れることがあります。',
    noteTitle: '大切なこと',
  },
  de: {
    day: 'jeden Tag um {time}', days: 'jeden {days} um {time}', every: 'alle {n}', h: 'Std.', min: 'Min.', insists: 'hakt nach, bis du „erledigt“ sagst',
    dayNames: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], and: ' und ', weekdays: 'Montag bis Freitag',
    set: 'Erledigt, {rep}: {text}.', setBare: 'Erledigt, {rep}.', setInsist: ' Und ich lasse nicht locker, bis du „erledigt“ sagst (bis zu {max} Erinnerungen, alle {every} Min.).',
    nag: ['Ich bin noch da: {text}. Sag „erledigt“, wenn du fertig bist.', 'Das steht noch aus: {text}. Schon gemacht?', 'Ich hake nach, choom: {text}. Sag „erledigt“.'], nagBare: ['Ich bin noch da und warte auf dein „erledigt“.'],
    gaveUp: 'Ich lasse es jetzt: {text}. Wenn es gerade nicht passt, ist das okay.', gaveUpRep: ' Ich erinnere dich {next} wieder.',
    done: 'Erledigt. ✔', doneAll: 'Notiert. Ich hake nicht mehr nach.', stopped: 'Okay, bei dieser Erinnerung hake ich nicht mehr nach.', nothing: 'Gerade hakt nichts nach.',
    noInsist: 'Erledigt', stopBtn: 'Nicht mehr nachhaken', repeats: 'wiederholt sich', insistsOn: 'hakt nach', none: 'einmal',
    insistOn: 'Nachhaken, bis ich „erledigt“ sage', insistOff: 'Nicht nachhaken', cancel: 'Diese Erinnerung abbrechen', cancelAll: 'Diese und ihre Wiederholungen abbrechen',
    quietLabel: 'Auch nachhaken, wenn sie schläft oder im Zen-Modus ist', quietNote: 'Standardmäßig wartet sie, bis Schlaf oder Zen-Modus enden.',
    note: 'Das ist eine Gedächtnisstütze, kein Medizinprodukt: Capri gibt keine medizinischen Ratschläge und ändert nie eine Dosis. Bei Medikamenten gilt, was deine Ärztin oder dein Arzt gesagt hat. Mit Energiesparen kann die Meldung einige Minuten später kommen.',
    noteTitle: 'Wichtig',
  },
  it: {
    day: 'ogni giorno alle {time}', days: 'ogni {days} alle {time}', every: 'ogni {n}', h: 'h', min: 'min', insists: 'insiste finché non dici «fatto»',
    dayNames: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'], and: ' e ', weekdays: 'dal lunedì al venerdì',
    set: 'Fatto, {rep}: {text}.', setBare: 'Fatto, {rep}.', setInsist: ' E non mollo finché non dici «fatto» (fino a {max} avvisi, ogni {every} min).',
    nag: ['Sono ancora qui: {text}. Dimmi «fatto» quando hai finito.', 'Manca ancora questo: {text}. L’hai fatto?', 'Insisto, choom: {text}. Dimmi «fatto».'], nagBare: ['Sono ancora qui, aspetto il tuo «fatto».'],
    gaveUp: 'Per ora lascio stare: {text}. Se non è il momento, va bene.', gaveUpRep: ' Te lo ricordo {next}.',
    done: 'Fatto. ✔', doneAll: 'Annotato. Non insisto più.', stopped: 'Va bene, non insisto più su questo promemoria.', nothing: 'Ora nulla sta insistendo.',
    noInsist: 'Fatto', stopBtn: 'Smetti di insistere', repeats: 'si ripete', insistsOn: 'insiste', none: 'una volta',
    insistOn: 'Insisti finché non dico «fatto»', insistOff: 'Non insistere', cancel: 'Annulla questo promemoria', cancelAll: 'Annulla questo e le ripetizioni',
    quietLabel: 'Insisti anche se dorme o in modalità zen', quietNote: 'Per impostazione predefinita aspetta la fine del sonno o della modalità zen.',
    note: 'È un aiuto per ricordare, non un dispositivo medico: Capri non dà consigli medici e non cambia mai una dose. Per i tuoi farmaci segui quanto ti ha detto il medico. Con il risparmio batteria l’avviso può arrivare con qualche minuto di ritardo.',
    noteTitle: 'Importante',
  },
};

export const LANGS = Object.keys(T);
export const words = (lang) => T[lang] || T.en;
const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

/** «cada 2 h», «cada 30 min». */
export function everyText(ms, lang) {
  const t = words(lang);
  const mins = Math.round(ms / 60000);
  const n = mins % 60 === 0 ? `${mins / 60} ${t.h}` : `${mins} ${t.min}`;
  return fill(t.every, { n });
}

/** Cómo se dice una repetición: «todos los días a las 8:00», «cada lunes y jueves a las 9:30», «cada 2 h». */
export function repText(rep, lang, clockFn) {
  if (!rep) return words(lang).none;
  const t = words(lang);
  if (rep.k === 'every') return everyText(rep.ms, lang);
  const time = clockFn(new Date(2000, 0, 1, rep.h, rep.m).getTime());
  if (rep.k === 'days' && rep.days?.length === 5 && [1, 2, 3, 4, 5].every((d) => rep.days.includes(d))) return `${t.weekdays} · ${time}`;
  if (rep.k === 'days' && rep.days?.length && rep.days.length < 7) {
    return fill(t.days, { days: rep.days.map((d) => t.dayNames[d]).join(t.and), time });
  }
  return fill(t.day, { time });
}

/** Una línea de la lista: «8:00 · tomar pastilla  ↻ todos los días · insiste». */
export function labelOf(r, lang, clockFn) {
  const t = words(lang);
  const bits = [];
  if (r.rep) bits.push(`↻ ${repText(r.rep, lang, clockFn)}`);
  if (r.insist) bits.push(t.insistsOn);
  return bits.join(' · ');
}

/** Lo que dice al confirmar que lo anotó. */
export function setLine(r, lang, clockFn) {
  const t = words(lang);
  const rep = r.rep ? repText(r.rep, lang, clockFn) : '';
  let line = fill(r.text ? t.set : t.setBare, { rep: rep || '', text: r.text });
  if (r.insist) line += fill(t.setInsist, { max: r.insist.max, every: r.insist.every });
  return line;
}

export const nagLine = (r, lang, pickFn = (l) => l[0]) => {
  const t = words(lang);
  return r.text ? fill(pickFn(t.nag), { text: r.text }) : pickFn(t.nagBare);
};

export const gaveUpLine = (r, lang, nextText = '') => {
  const t = words(lang);
  return fill(t.gaveUp, { text: r.text || '' }) + (nextText ? fill(t.gaveUpRep, { next: nextText }) : '');
};
