// (1.18.0, Emma: «automatizaciones con tu voz») Your own automations: a rule, "when X happens, do Y". "Capri, cuando conecte los
// audífonos, pon mi música"; "a las 10 de la noche, modo sueño"; "cuando enchufe el cargador de noche, no molestar". Y is one of your
// routines (routines.js) or a few steps, and each step is something she already does without her AI, the same as a routine's step.
// The words only (no window, no bridge), so it runs in Node too (tools/tests/automations-core.test.mjs). automations.js keeps the rules
// (localStorage capri.automations), watches the phone and runs them; the page to edit them is automations.html.
//   parseCreate(raw, {knowsRoutine, knows}):  { when, then } | null      "cuando conecte los audífonos, pon mi música"
//   parseAction(text, {knowsRoutine, knows}): { routine } | { steps[] } | null
//   parseManage(raw):                         { what:'list' } | { what:'pause'|'resume'|'delete', key, all } | { what:'describe', key } | null
//   matchAuto(list, manage):                  the automations a manage line is about
//   describe(auto, lang), describeWhen(when, lang): short sentences (es, en; the other languages fall back to en)
//   shouldFire(auto, event, {now}):           { fire, patch }: pure, automations.js applies the patch
//   triggers: headphones, headphones_off, charger, charger_off, battery_low (level 5..50, default 20), time (minute 0..1439, days 0..6)

import { fold, nameKey, splitSteps, fill, MAX_STEPS } from './routines-core.js';

export const MAX_AUTOMATIONS = 12;
export const TYPES = ['headphones', 'headphones_off', 'charger', 'charger_off', 'battery_low', 'time'];
export const DEFAULT_LEVEL = 20;
export const COOLDOWN_MS = 2 * 60 * 1000; // two fires of one automation are at least this far apart
const EVENT_OF = { headphones: 'headphones', headphones_off: 'headphones_off', charger: 'charger', charger_off: 'charger_off', battery_low: 'battery', time: 'time' };

// ---------- words, as the recognizer writes them (folded: accents and capitals gone); a word must stand alone ----------
const W = (latin) => `(?<![\\p{L}])(?:${latin})(?![\\p{L}])`;
const rx = (src) => new RegExp(src, 'u');

const HEAD = rx(`^(?:(?:capri|kapri|капри|カプリ|oye|hey|ey|ok|okay|ya|bueno|porfa|por favor|please|pls|bitte)[\\s,]+)+`);
const INTRO = rx(`^(?:(?:cuando|cada vez que|siempre que|en cuanto|apenas|al|si|a las|a la|todos los dias|todas las|cada|los|las|every|each time|whenever|when|once|as soon as|at|if|quand|lorsque|chaque fois que|des que|tous les|quando|sempre que|sobald|wenn|immer wenn|jedes mal|jeden|alle|ogni volta che|appena|когда|каждый раз|каждое|каждый|khi|moi khi|moi lan)(?=\\s|$)|毎回|とき|もし|夜)`);
const JA_LEAD = /^([^]+?)(?:たら|だら)、?\s*([^]*)$/u; // 充電器をつないだら音楽をかけて
const TAIL = rx(`^([^]+?)\\s+(?:cuando|cada vez que|siempre que|en cuanto|when|whenever|once|as soon as|every time|quand|lorsque|quando|sempre que|wenn|sobald|immer wenn|appena|когда|khi|moi khi)\\s+([^]+)$`);
const ACT_START = `(?:pon|ponme|poner|pone|pongo|haz|hazme|hacer|activa|activame|activar|enciende|prende|inicia|iniciar|empieza|empezar|lanza|lanzar|ejecuta|ejecutar|abre|abrir|pausa|pausar|play|run|start|turn|switch|open|launch|activate|put|do|mets|fais|lance|mach|schalte|starte|avvia|attiva|metti|включи|запусти|bat|mo)`;
const LEAD = rx(`^([^]+?)(?:\\s*[,;]\\s*|\\s+(?:entonces|y luego|luego|despues|then|and then|dann|alors|ensuite|depois|затем|потом|sau do|poi|dopo|そして|それから)\\s+|\\s+(?=${ACT_START}(?:\\s|$)))([^]*)$`);
const ACT_VERB = rx(`^(?:(?:pon|ponme|poner|pone|pongo|haz|hazme|hacer|activa|activame|activar|enciende|prende|inicia|iniciar|empieza|empezar|lanza|lanzar|ejecuta|ejecutar|corre|run|start|turn on|switch on|activate|play|launch|put|do|mets|fais|lance|mach|schalte|starte|avvia|attiva|metti|включи|запусти|bat|mo)\\s+)+`);

const HP = rx(`${W('audifonos?|auricular(?:es)?|cascos?|headphones?|headset|earphones?|earbuds?|airpods|ecouteurs?|fones?|kopfhorer|cuffie|cuffia|наушник\\p{L}*|tai nghe')}|イヤホン|ヘッドホン|ヘッドフォン|ヘッドセット`);
const CH = rx(`${W('cargador(?:es)?|cargar|cargando|carga|cargue|cargues|charger|chargers|charging|charge|chargeur|chargeurs|carregador|carregar|carregando|ladegerat\\p{L}*|laden|caricabatteria|caricatore|зарядк\\p{L}*|зарядн\\p{L}*|sac')}|充電器|充電|充电`);
const OFF = rx(`${W('desconect\\p{L}*|desenchuf\\p{L}*|quit\\p{L}*|saqu\\p{L}*|disconnect\\p{L}*|unplug\\p{L}*|remov\\p{L}*|take\\s+(?:it\\s+|them\\s+)?off|takes?\\s+off|debranch\\p{L}*|retir\\p{L}*|abgezogen|abziehe\\p{L}*|trenn\\p{L}*|scollegh\\p{L}*|отключ\\p{L}*|отсоедин\\p{L}*|deja\\s+de|dejo\\s+de|termin\\p{L}*|stop\\p{L}*|finish\\p{L}*|acab\\p{L}*|arret\\p{L}*|aufhor\\p{L}*|smett\\p{L}*|finisc\\p{L}*')}|切断|抜|外れ|終わ|止め`);
const BAT = rx(`${W('bateria|baterias|battery|batteries|batterie|akku|batteria|batarei|батаре\\p{L}*|аккумулятор\\p{L}*|pin')}|電池|バッテリー`);
const PCT = rx(`${W('por ?ciento|percent\\p{L}*|pour ?cent|por cento|prozent|процент\\p{L}*|phan tram')}|%|パーセント`);
const LOW = rx(`${W('baj\\p{L}*|menos de|debajo de|por debajo|below|under|drops?|dips?|falls?|lower\\p{L}*|low|less than|descend\\p{L}*|caiga|cae|inferior|abaiss\\p{L}*|moins|baixe\\p{L}*|abaix\\p{L}*|menor|sinke\\p{L}*|sinkt|unter|niedrig|scend\\p{L}*|sotto|ниж\\p{L}*|меньше|упад\\p{L}*|опуст\\p{L}*|giam|thap')}|以下|未満|減|下が`);
const BAJA_N = rx(`^(?:(?:cuando|al|si|when|if|quand|wenn)\\s+)?(?:baj\\p{L}*|menos de|below|under|drops? to|falls? to|sinke\\p{L}*)\\s+(?:de\\s+|a\\s+|to\\s+|at\\s+|under\\s+|below\\s+)?\\d{1,3}(?:\\s*%)?$`);
const NIGHT = rx(`${W('de noche|por la noche|en la noche|de madrugada|at night|by night|tonight|nachts|de nuit|la nuit|a noite|di notte|ночью|ban dem|ban đem')}|夜`);
const WEEKDAYS = rx(W('entre semana|weekdays?|werktags|lunes a viernes|monday to friday|monday through friday|de lunes a viernes'));
const WEEKEND = rx(W('fin de semana|fines de semana|weekends?|wochenenden?|wochenende|fine settimana|fim de semana|cuoi tuan|по выходным'));
const DAY_LIST = [
  [0, 'domingos?|sundays?|dimanches?|sonntags?|domenica|domeniche|воскресень\\p{L}*|chu nhat'],
  [1, 'lunes|mondays?|lundis?|montags?|lunedi|понедельник\\p{L}*|thu hai|segunda feira'],
  [2, 'martes|tuesdays?|mardis?|dienstags?|martedi|вторник\\p{L}*|thu ba|terca feira'],
  [3, 'miercoles|wednesdays?|mercredis?|mittwochs?|mercoledi|среда|среду|среды|thu tu|quarta feira'],
  [4, 'jueves|thursdays?|jeudis?|donnerstags?|giovedi|четверг\\p{L}*|thu nam|quinta feira'],
  [5, 'viernes|fridays?|vendredis?|freitags?|venerdi|пятниц\\p{L}*|thu sau|sexta feira'],
  [6, 'sabados?|saturdays?|samedis?|samstags?|sabato|суббот\\p{L}*|thu bay'],
];
const DAY_RE = DAY_LIST.map(([d, src]) => [d, rx(W(src))]);
const JA_DAY = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const MIDDAY = rx(`${W('mediodia|noon|midi|mittag|полдень|mezzogiorno|trua')}|正午`);
const MIDNIGHT = rx(`${W('medianoche|midnight|minuit|mitternacht|mezzanotte|полночь|nua dem')}|真夜中`);
const TIME_PRE = /(?:^|\s)(?:a las|a la|at|um|as|a|à|alle|kl|las|в|sean las|son las|hacia las|para las)\s*$/u;
const TIME_RE = /(\d{1,2})(?:(?::|\.|h)(\d{2}))?(?:\s*(?:y|and)\s*(media|cuarto|quarter|half))?(?:\s*(a\.?\s?m\b\.?|p\.?\s?m\b\.?|de la manana|de la tarde|de la noche|de la madrugada|por la manana|por la tarde|por la noche|in the morning|in the afternoon|in the evening|at night))?/gu;
const NUMW = [['cinco', 5], ['diez', 10], ['quince', 15], ['veinte', 20], ['veinticinco', 25], ['treinta', 30], ['five', 5], ['ten', 10], ['fifteen', 15], ['twenty', 20], ['thirty', 30]];
const AUTO_SRC = `${W('automatizacion\\p{L}*|automations?|automatisations?|automatisierungs?|automatizac\\p{L}*|automazion\\p{L}*|автоматизаци\\p{L}*|tu dong hoa')}|自動化|オートメーション`;
const AUTO_ANY = rx(AUTO_SRC);
const AUTO_GLOBAL = new RegExp(AUTO_SRC, 'gu');
const AUTO_LIST = rx(`^(?:(?:abre|abrir|muestra\\p{L}*|ensename|ensenia|dime|dame|lista|listar|ver|revisa|open|show|list|see|tell me|what are|what|montre|zeige|mostra|покажи)\\s+)*(?:(?:mis|todas mis|todas las|las|my|all my|all the|meine|alle meine|le mie|tutte le|мои|все|mes|toutes mes|minhas|todas as|tus)\\s+)?(?:${AUTO_SRC})(?:\\s+(?:tengo|hay|tienes|existen|have i|do i have|i have|are there|exist))?$`);
const AUTO_Q = rx(`^(?:que|cuales|cuantas|what|which|how many|quelles|quels|quais|welche|quali|какие)\\s+(?:${AUTO_SRC})\\s+(?:tengo|hay|tienes|have i|do i have|are there|j'ai|tenho|habe ich|ho|есть)$`);
const DESC_V = rx(`^(?:que hace|que hacen|que es|describe|describeme|explica|explicame|explicar|cuentame de|what does|what is|what's|explain|tell me about|was macht|erklar\\p{L}*|cosa fa|che cosa fa|что делает|que fait|o que faz)\\s+(?:(?:la|el|mi|mis|my|the|las|los|die|der|das|mon|ma)\\s+)?(?:${AUTO_SRC})\\s*(?:de|del|of|for|von|du|do|di)?\\s*(.*)$`);
const DEL_V = rx(`^(?:borra|borrar|borre|elimina|eliminar|elimine|quita|quitar|delete|remove|erase|supprime|supprimer|efface|effacer|exclui|excluir|loesch\\p{L}*|entfern\\p{L}*|cancela|cancelar|cancella\\p{L}*|rimuovi|удали\\p{L}*|xoa|削除)\\s+(.*)$`);
const RESUME_V = rx(`^(?:reanuda|reanudar|reactiva|reactivar|activa|activar|resume|enable|turn on|continue|continua|continuar|reprend\\p{L}*|fortsetzen|setze fort|riprendi|riattiva|возобнови\\p{L}*|tiep tuc|再開)\\s+(.*)$`);
const PAUSE_V = rx(`^(?:pausa|pausar|pause|para|parar|deten|detener|suspende|suspender|desactiva|desactivar|disable|turn off|stop|mettez en pause|mets en pause|mettre en pause|suspend|pausiere|pausier\\p{L}*|sospendi|приостанови\\p{L}*|tam dung|一時停止|停止)\\s+(.*)$`);
const ALL_RE = rx(W('todas|todos|todo|all|every|everything|tous|toutes|alle|tutte|tutti|все|tat ca|すべて|全部|全て'));
const ALIAS_TIME = rx(W('hora|horas|horario|horarios|tiempo|time|times|hour|hours|schedule|heure|horaire|uhrzeit|ora|orario|время|gio|tu thoi gian'));

// ---------- helpers ----------
export const clampLevel = (n) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(50, Math.max(5, v)) : DEFAULT_LEVEL;
};

/** The words of a sentence with the leading "Capri," taken off: f (folded) and b (as said; the same length as f). */
function view(raw) {
  const b0 = String(raw ?? '').replace(/\s+/g, ' ').trim();
  const f0 = fold(b0);
  const aligned = f0.length === b0.length; // a few letters change length when folded: then the steps are kept folded
  const head = HEAD.exec(f0);
  const cut = head ? head[0].length : 0;
  return { f: f0.slice(cut).trim(), b: (aligned ? b0 : f0).slice(cut).trim() };
}

const levelOf = (f) => {
  const d = /(\d{1,3})/.exec(f);
  if (d) return clampLevel(d[1]);
  for (const [w, n] of NUMW) if (rx(W(w)).test(f)) return n;
  return DEFAULT_LEVEL;
};

function daysOf(f) {
  if (WEEKDAYS.test(f)) return [1, 2, 3, 4, 5];
  if (WEEKEND.test(f)) return [0, 6];
  const days = DAY_RE.filter(([, re]) => re.test(f)).map(([d]) => d);
  for (const m of f.matchAll(/([日月火水木金土])曜/gu)) days.push(JA_DAY[m[1]]);
  const uniq = [...new Set(days)].sort();
  return uniq.length && uniq.length < 7 ? uniq : undefined;
}

/** The minute of the day said: "a las 10 de la noche" 1320, "at 7:30 am" 450, "22:00", "a las 10 y media" 630. Null when none. */
function timeOf(f) {
  const ja = /(\d{1,2})時(?:(\d{1,2})分)?/u.exec(f);
  if (ja) {
    let h = Number(ja[1]);
    const min = ja[2] ? Number(ja[2]) : 0;
    if (/夜|午後|夕方/u.test(f) && h < 12) h += 12;
    if (/朝|午前/u.test(f) && h === 12) h = 0;
    return h <= 23 && min <= 59 ? h * 60 + min : null;
  }
  if (!/\d/.test(f)) {
    if (MIDDAY.test(f)) return 720;
    if (MIDNIGHT.test(f)) return 0;
    return null;
  }
  for (const m of f.matchAll(TIME_RE)) {
    // a bare number is not a time: it needs "a las", a colon, a half/quarter, or am/pm
    if (!m[2] && !m[3] && !m[4] && !TIME_PRE.test(f.slice(0, m.index))) continue;
    let h = Number(m[1]);
    let min = m[2] ? Number(m[2]) : 0;
    if (m[3]) min = m[3] === 'media' || m[3] === 'half' ? 30 : 15;
    const mer = m[4] ? fold(m[4]) : '';
    if (/manana|madrugada|a\.?\s?m\b/.test(mer)) { if (h === 12) h = 0; }
    else if (/noche|night/.test(mer)) { if (h >= 6 && h < 12) h += 12; else if (h === 12) h = 0; }
    else if (/tarde|p\.?\s?m\b|afternoon|evening/.test(mer)) { if (h < 12) h += 12; }
    if (h > 23 || min > 59) continue;
    return h * 60 + min;
  }
  return null;
}

/** The trigger said (folded, no intro needed): { type, … } | null. Battery first, then headphones, charger, the clock. */
function whenOf(f) {
  if (!f || f.length > 160) return null;
  const night = NIGHT.test(f) ? { night: true } : {};
  if (((BAT.test(f) || PCT.test(f)) && LOW.test(f)) || BAJA_N.test(f)) return { type: 'battery_low', level: levelOf(f) };
  if (HP.test(f)) return { type: OFF.test(f) ? 'headphones_off' : 'headphones', ...night };
  if (CH.test(f)) return { type: OFF.test(f) ? 'charger_off' : 'charger', ...night };
  const minute = timeOf(f);
  if (minute === null) return null;
  const days = daysOf(f);
  return { type: 'time', minute, ...(days ? { days } : {}) };
}

/** What she does, as said: a routine by its name ("modo estudio", "pon la rutina estudio") or the steps (max 8). Null when none. */
export function parseAction(text, deps = {}) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!?¡¿]+$/u, '').trim();
  if (!raw) return null;
  const bare = fold(raw).replace(ACT_VERB, '').trim();
  const key = nameKey(bare);
  if (key && bare.split(' ').length <= 6 && typeof deps.knowsRoutine === 'function' && deps.knowsRoutine(key)) return { routine: key };
  const steps = splitSteps(raw, typeof deps.knows === 'function' ? deps.knows : null);
  return steps.length ? { steps } : null;
}

/**
 * "cuando conecte los audífonos, pon mi música" → { when:{type:'headphones'}, then:{steps:['pon mi música']} }
 * "a las 10 de la noche, modo sueño" → { when:{type:'time', minute:1320}, then:{steps:['modo sueño']} }
 * "pon mi música cuando conecte los audífonos" → the same, the other way round. Only a trigger, no action → then null (she asks).
 * "pon mi música" alone, or a time with no action ("a las 7"), is not an automation: null.
 */
// her own alarms, timers and reminders ("a las 7, despiértame") stay hers: a clock time followed by one of these is never a rule
const CLOCK_WORDS = /(?:despiert|alarma|recuerd|recuer|avisa|avisame|temporiz|cronometr|wake me|alarm|remind|timer|r[ée]veill|rappel|acorda|lembr|wecker|erinner|sveglia|promemoria|будильник|напомни|đánh thức|nhắc|アラーム|タイマー)/u;
export function parseCreate(raw, deps = {}) {
  const made = parseCreateRaw(raw, deps);
  if (made?.when?.type === 'time') {
    const text = fold([...(made.then?.steps || []), made.then?.routine || ''].join(' '));
    if (CLOCK_WORDS.test(text)) return null;
  }
  return made;
}
function parseCreateRaw(raw, deps = {}) {
  const { f, b } = view(raw);
  if (!f || f.length > 300) return null;
  if (INTRO.test(f)) {
    const lead = LEAD.exec(f);
    if (lead && lead[1].trim()) {
      const when = whenOf(lead[1].trim());
      if (when) return { when, then: parseAction(b.slice(b.length - lead[2].length), deps) };
    }
    const when = whenOf(f);
    // a clock time alone ("a las 7") is not a rule: she would take her own alarms for one
    return when && when.type !== 'time' ? { when, then: null } : null;
  }
  const ja = JA_LEAD.exec(f);
  if (ja && ja[1].trim() && ja[2].trim()) {
    const when = whenOf(ja[1].trim());
    if (when) return { when, then: parseAction(b.slice(b.length - ja[2].length), deps) };
  }
  const tail = TAIL.exec(f);
  if (!tail) return null;
  const when = whenOf(tail[2].trim());
  return when ? { when, then: parseAction(b.slice(0, tail[1].length), deps) } : null;
}

/** What is asked about your automations: { what:'list' } | { what:'pause'|'resume'|'delete', key, all } | { what:'describe', key } | null */
export function parseManage(raw) {
  const { f } = view(raw);
  if (!f || f.split(' ').length > 14) return null;
  if (AUTO_LIST.test(f) || AUTO_Q.test(f)) return { what: 'list' };
  const d = DESC_V.exec(f);
  if (d) return { what: 'describe', key: nameKey(d[1] || ''), all: false };
  if (!AUTO_ANY.test(f)) return null;
  const aim = (what, rest) => {
    const key = nameKey(rest.replace(AUTO_GLOBAL, ' '));
    const all = ALL_RE.test(rest) || (what !== 'delete' && !key);
    return { what, key, all };
  };
  const del = DEL_V.exec(f);
  if (del) return aim('delete', del[1]);
  const res = RESUME_V.exec(f);
  if (res) return aim('resume', res[1]);
  const pause = PAUSE_V.exec(f);
  if (pause) return aim('pause', pause[1]);
  return null;
}

/** The automations a manage line is about (the same list objects). */
export function matchAuto(list, { key = '', all = false } = {}) {
  const arr = Array.isArray(list) ? list : [];
  if (all) return arr.slice();
  const k = fold(key).trim();
  if (!k) return [];
  const exact = k.replace(/\s+/g, '_');
  const off = OFF.test(k);
  const routineKey = nameKey(k);
  return arr.filter((a) => {
    const type = a.when?.type || '';
    if (type === exact) return true;
    if (a.then?.routine && a.then.routine === routineKey) return true;
    if (HP.test(k) && type.startsWith('headphones')) return off ? type === 'headphones_off' : true;
    if (CH.test(k) && type.startsWith('charger')) return off ? type === 'charger_off' : true;
    if (/bateria|battery|batterie|akku|pin|電池|バッテリー/.test(k) && type === 'battery_low') return true;
    return ALIAS_TIME.test(k) && type === 'time';
  });
}

// ---------- describing them ----------
const NAMES = {
  es: ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'],
  en: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'],
};
const DESC = {
  es: {
    headphones: 'Al conectar audífonos', headphones_off: 'Al desconectar audífonos', charger: 'Al enchufar el cargador', charger_off: 'Al desenchufar el cargador',
    night: ' de noche', battery: 'Cuando la batería baje de {n}%', every: 'Todos los días a las {hm}', weekdays: 'De lunes a viernes a las {hm}', weekend: 'Los fines de semana a las {hm}', on: 'Los {days} a las {hm}', and: ' y ',
    arrow: ' → ', routine: 'rutina', open: '«', close: '»',
  },
  en: {
    headphones: 'When headphones connect', headphones_off: 'When headphones disconnect', charger: 'When the charger is plugged in', charger_off: 'When the charger is unplugged',
    night: ' at night', battery: 'When the battery drops below {n}%', every: 'Every day at {hm}', weekdays: 'On weekdays at {hm}', weekend: 'On weekends at {hm}', on: 'On {days} at {hm}', and: ' and ',
    arrow: ' → ', routine: 'routine', open: '“', close: '”',
  },
};
const pad = (n) => String(n).padStart(2, '0');

/** The trigger in words: "Al conectar audífonos de noche", "Cuando la batería baje de 20%", "A las 22:00". */
export function describeWhen(w, lang = 'es') {
  const D = DESC[lang] || DESC.en;
  if (!w) return '';
  if (w.type === 'battery_low') return fill(D.battery, { n: clampLevel(w.level) });
  if (w.type === 'time') {
    const hm = `${pad(Math.floor(w.minute / 60))}:${pad(w.minute % 60)}`;
    const days = Array.isArray(w.days) ? w.days : [];
    const isLang = lang === 'es' || lang === 'en' ? lang : 'en';
    if (!days.length) return fill(D.every, { hm });
    if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return fill(D.weekdays, { hm });
    if (days.length === 2 && days.includes(0) && days.includes(6)) return fill(D.weekend, { hm });
    const names = days.slice().sort().map((d) => NAMES[isLang][d]).join(D.and);
    return fill(D.on, { days: names, hm });
  }
  return (D[w.type] || w.type) + (w.night ? D.night : '');
}

/**
 * One automation in a sentence: "Al conectar audífonos → rutina «Estudio»", "Al enchufar el cargador → «pon música»".
 * quote:false (the spoken lines put it inside quotes already) leaves the routine and the steps without them.
 */
export function describe(auto, lang = 'es', { quote = true } = {}) {
  const D = DESC[lang] || DESC.en;
  const open = quote ? D.open : '';
  const close = quote ? D.close : '';
  const then = auto?.then?.routine
    ? `${D.routine} ${open}${auto.then.routine.charAt(0).toUpperCase()}${auto.then.routine.slice(1)}${close}`
    : (auto?.then?.steps?.length ? auto.then.steps.map((s) => `${open}${s}${close}`).join(', ') : '…');
  return `${describeWhen(auto?.when, lang)}${D.arrow}${then}`;
}

// ---------- when it fires ----------
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
/** Night for «de noche»: 21:00 to 06:00 on this phone's clock. */
export function isNight(date = new Date()) {
  const h = (date instanceof Date ? date : new Date(date)).getHours();
  return h >= 21 || h < 6;
}

/** The clock says this automation's minute (and day, when it has days). */
export function timeMatches(auto, date = new Date()) {
  const w = auto?.when;
  if (!w || w.type !== 'time') return false;
  const d = date instanceof Date ? date : new Date(date);
  if (d.getHours() * 60 + d.getMinutes() !== Number(w.minute)) return false;
  return !Array.isArray(w.days) || !w.days.length || w.days.includes(d.getDay());
}

/**
 * Whether one event fires one automation. Pure: { fire, patch } where patch holds what changes (last, lastDay, armed).
 * event: { type:'headphones'|'headphones_off'|'charger'|'charger_off'|'time' } or { type:'battery', percent, charging, first }.
 * A battery_low fires once when the level goes to the mark or below while not charging, and rearms at mark+3 or when charging.
 * The first reading after start (first:true) never fires: it only sets whether it is armed.
 */
export function shouldFire(auto, ev, state = {}) {
  const none = { fire: false, patch: {} };
  const w = auto?.when;
  if (!w || !EVENT_OF[w.type] || !ev) return none;
  const now = state.now instanceof Date ? state.now : new Date(state.now ?? Date.now());
  const t = now.getTime();
  if (w.type === 'battery_low') {
    if (ev.type !== 'battery') return none;
    const level = clampLevel(w.level);
    const p = Number(ev.percent);
    if (!Number.isFinite(p)) return none;
    const patch = {};
    if (ev.charging || p >= level + 3) patch.armed = true;
    if (ev.first) return { fire: false, patch: { armed: !ev.charging && p > level } };
    const armed = patch.armed ?? auto.armed !== false;
    if (!armed || ev.charging || p > level) return { fire: false, patch };
    if (auto.on === false) return { fire: false, patch: { ...patch, armed: false } };
    if (auto.last && t - Number(auto.last) < COOLDOWN_MS) return { fire: false, patch };
    return { fire: true, patch: { ...patch, armed: false, last: t } };
  }
  if (ev.type !== EVENT_OF[w.type]) return none;
  if (auto.on === false) return none;
  if (w.night && !isNight(now)) return none;
  if (auto.last && t - Number(auto.last) < COOLDOWN_MS) return none;
  if (w.type === 'time') {
    if (!timeMatches(auto, now) || auto.lastDay === dayKey(now)) return none;
    return { fire: true, patch: { lastDay: dayKey(now), last: t } };
  }
  return { fire: true, patch: { last: t } };
}

// ---------- keeping them ----------
/** A new automation, ready to store. */
export function newAutomation(when, then, now = Date.now()) {
  const t = Number(now) || Date.now();
  return { id: `a${t.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, when, then, on: true, at: t, last: 0, lastDay: '', armed: true };
}

/** The stored list, cleaned: only known triggers, a routine or some steps, at most MAX_AUTOMATIONS. */
export function cleanAutomations(all) {
  if (!Array.isArray(all)) return [];
  return all.map(cleanOne).filter(Boolean).slice(0, MAX_AUTOMATIONS);
}
function cleanOne(a) {
  const w = a?.when;
  if (!a || typeof a !== 'object' || !w || !TYPES.includes(w.type)) return null;
  let when;
  if (w.type === 'time') {
    const minute = Math.round(Number(w.minute));
    if (!Number.isFinite(minute) || minute < 0 || minute > 1439) return null;
    const days = Array.isArray(w.days) ? [...new Set(w.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
    when = { type: 'time', minute, ...(days.length && days.length < 7 ? { days } : {}) };
  } else if (w.type === 'battery_low') {
    when = { type: 'battery_low', level: clampLevel(w.level) };
  } else {
    when = { type: w.type, ...(w.night === true ? { night: true } : {}) };
  }
  let then = null;
  if (typeof a.then?.routine === 'string' && a.then.routine.trim()) then = { routine: a.then.routine.trim().slice(0, 60) };
  else if (Array.isArray(a.then?.steps)) {
    const steps = a.then.steps.map((s) => String(s).trim()).filter(Boolean).slice(0, MAX_STEPS);
    if (steps.length) then = { steps };
  }
  if (!then) return null;
  const at = Number(a.at) || 0;
  return {
    id: String(a.id || `a${at}`), when, then, on: a.on !== false, at, last: Number(a.last) || 0,
    lastDay: typeof a.lastDay === 'string' ? a.lastDay : '', armed: a.armed !== false,
  };
}

// ---------- her lines ----------
export const LINES = {
  es: {
    created: 'Listo, guardé la automatización: {what}.',
    risky: 'Ojo: tiene pasos que envían, llaman, borran o compran algo; antes de cada uno te pediré permiso.',
    unknown: 'No entendí bien: {steps}. Los guardé igual; si no salen, cámbialos en Automatizaciones.',
    headNote: 'Ojo: las automatizaciones solo funcionan mientras Capri esté encendida en el teléfono.',
    listEmpty: 'Aún no tienes automatizaciones. Di, por ejemplo: «Capri, cuando conecte los audífonos, pon mi música».',
    list: 'Tus automatizaciones: {names}. Para pausar una di «pausa la automatización de los audífonos».',
    describe: '{what}.',
    paused: 'Pausé «{what}».', pausedAll: 'Pausé todas tus automatizaciones.',
    resumed: 'Reanudé «{what}».', resumedAll: 'Reanudé todas tus automatizaciones.',
    deleted: 'Borré «{what}».', deletedAll: 'Borré todas tus automatizaciones.',
    deleteAsk: '¿Borro «{what}»?', deleteAllAsk: '¿Borro todas tus automatizaciones?',
    kept: 'Vale, la dejo como está.', dropped: 'Vale, no guardo nada.',
    notFound: 'No tengo una automatización así.',
    needThen: 'Entendido: {when}. ¿Qué hago entonces? Dime una rutina o los pasos.',
    fired: 'Automatización: {name}. Lo hago.',
    busy: 'Ahora mismo estoy con una rutina; esta automatización la hago en otro momento.',
    tooMany: 'Ya tienes {n} automatizaciones, el máximo. Borra una para hacer otra.',
    exists: 'Ya tienes esa automatización.',
  },
  en: {
    created: 'Done, I saved the automation: {what}.',
    risky: 'Careful: it has steps that send, call, delete or buy something; I’ll ask your permission before each one.',
    unknown: 'I didn’t quite get: {steps}. I saved them anyway; if they don’t work, change them in Automations.',
    headNote: 'Note: automations only work while Capri is on, on this phone.',
    listEmpty: 'You have no automations yet. Say, for example: “Capri, when my headphones connect, play my music”.',
    list: 'Your automations: {names}. To pause one, say “pause the headphones automation”.',
    describe: '{what}.',
    paused: 'I paused “{what}”.', pausedAll: 'I paused all your automations.',
    resumed: 'I resumed “{what}”.', resumedAll: 'I resumed all your automations.',
    deleted: 'I deleted “{what}”.', deletedAll: 'I deleted all your automations.',
    deleteAsk: 'Delete “{what}”?', deleteAllAsk: 'Delete all your automations?',
    kept: 'Okay, I’ll keep it as it is.', dropped: 'Okay, I won’t save anything.',
    notFound: 'I don’t have an automation like that.',
    needThen: 'Got it: {when}. What should I do then? Tell me a routine or the steps.',
    fired: 'Automation: {name}. On it.',
    busy: 'I’m on a routine right now; I’ll do this automation another time.',
    tooMany: 'You already have {n} automations, the maximum. Delete one to make another.',
    exists: 'You already have that automation.',
  },
  fr: {
    created: 'C’est fait, j’ai enregistré l’automatisation : {what}.',
    risky: 'Attention : elle contient des étapes qui envoient, appellent, suppriment ou achètent ; je te demanderai avant chacune.',
    unknown: 'Je n’ai pas bien compris : {steps}. Je les ai gardées quand même ; sinon, change-les dans Automatisations.',
    headNote: 'Attention : les automatisations ne marchent que pendant que Capri est allumée sur ce téléphone.',
    listEmpty: 'Tu n’as pas encore d’automatisations. Dis par exemple : « Capri, quand je branche mes écouteurs, mets ma musique ».',
    list: 'Tes automatisations : {names}. Pour en mettre une en pause, dis « mets en pause l’automatisation des écouteurs ».',
    describe: '{what}.',
    paused: 'J’ai mis « {what} » en pause.', pausedAll: 'J’ai mis toutes tes automatisations en pause.',
    resumed: 'J’ai repris « {what} ».', resumedAll: 'J’ai repris toutes tes automatisations.',
    deleted: 'J’ai supprimé « {what} ».', deletedAll: 'J’ai supprimé toutes tes automatisations.',
    deleteAsk: 'Je supprime « {what} » ?', deleteAllAsk: 'Je supprime toutes tes automatisations ?',
    kept: 'D’accord, je la laisse telle quelle.', dropped: 'D’accord, je n’enregistre rien.',
    notFound: 'Je n’ai pas d’automatisation comme ça.',
    needThen: 'D’accord : {when}. Que dois-je faire alors ? Dis-moi une routine ou les étapes.',
    fired: 'Automatisation : {name}. Je m’en occupe.',
    busy: 'Je suis sur une routine en ce moment ; je ferai cette automatisation plus tard.',
    tooMany: 'Tu as déjà {n} automatisations, le maximum. Supprimes-en une pour en faire une autre.',
    exists: 'Tu as déjà cette automatisation.',
  },
  pt: {
    created: 'Pronto, salvei a automação: {what}.',
    risky: 'Atenção: tem passos que enviam, ligam, apagam ou compram algo; vou pedir sua permissão antes de cada um.',
    unknown: 'Não entendi bem: {steps}. Salvei mesmo assim; se não funcionarem, mude em Automações.',
    headNote: 'Atenção: as automações só funcionam enquanto a Capri estiver ligada neste celular.',
    listEmpty: 'Você ainda não tem automações. Diga, por exemplo: «Capri, quando conectar os fones, toca minha música».',
    list: 'Suas automações: {names}. Para pausar uma, diga «pausa a automação dos fones».',
    describe: '{what}.',
    paused: 'Pausei «{what}».', pausedAll: 'Pausei todas as suas automações.',
    resumed: 'Retomei «{what}».', resumedAll: 'Retomei todas as suas automações.',
    deleted: 'Apaguei «{what}».', deletedAll: 'Apaguei todas as suas automações.',
    deleteAsk: 'Apago «{what}»?', deleteAllAsk: 'Apago todas as suas automações?',
    kept: 'Certo, deixo como está.', dropped: 'Certo, não salvo nada.',
    notFound: 'Não tenho uma automação assim.',
    needThen: 'Entendido: {when}. E o que eu faço então? Diga uma rotina ou os passos.',
    fired: 'Automação: {name}. Vou fazer.',
    busy: 'Agora estou numa rotina; faço esta automação em outro momento.',
    tooMany: 'Você já tem {n} automações, o máximo. Apague uma para fazer outra.',
    exists: 'Você já tem essa automação.',
  },
  ru: {
    created: 'Готово, сохранила автоматизацию: {what}.',
    risky: 'Внимание: в ней есть шаги, которые отправляют, звонят, удаляют или покупают; перед каждым я спрошу разрешения.',
    unknown: 'Не совсем поняла: {steps}. Всё равно сохранила; если не сработает, поменяй в Автоматизациях.',
    headNote: 'Внимание: автоматизации работают, только пока Capri включена на этом телефоне.',
    listEmpty: 'Автоматизаций пока нет. Скажи, например: «Капри, когда подключу наушники, включи мою музыку».',
    list: 'Твои автоматизации: {names}. Чтобы приостановить одну, скажи «приостанови автоматизацию наушников».',
    describe: '{what}.',
    paused: 'Приостановила «{what}».', pausedAll: 'Приостановила все твои автоматизации.',
    resumed: 'Возобновила «{what}».', resumedAll: 'Возобновила все твои автоматизации.',
    deleted: 'Удалила «{what}».', deletedAll: 'Удалила все твои автоматизации.',
    deleteAsk: 'Удалить «{what}»?', deleteAllAsk: 'Удалить все твои автоматизации?',
    kept: 'Хорошо, оставляю как есть.', dropped: 'Хорошо, ничего не сохраняю.',
    notFound: 'Такой автоматизации у меня нет.',
    needThen: 'Поняла: {when}. Что тогда делать? Назови рутину или шаги.',
    fired: 'Автоматизация: {name}. Делаю.',
    busy: 'Сейчас я выполняю рутину; эту автоматизацию сделаю позже.',
    tooMany: 'У тебя уже {n} автоматизаций, это максимум. Удали одну.',
    exists: 'Такая автоматизация уже есть.',
  },
  vi: {
    created: 'Xong, mình đã lưu tự động hóa: {what}.',
    risky: 'Lưu ý: có bước gửi, gọi, xoá hoặc mua thứ gì đó; mình sẽ hỏi bạn trước mỗi bước đó.',
    unknown: 'Mình chưa hiểu rõ: {steps}. Mình vẫn lưu; nếu không chạy, hãy sửa trong Tự động hóa.',
    headNote: 'Lưu ý: tự động hóa chỉ chạy khi Capri đang bật trên điện thoại này.',
    listEmpty: 'Bạn chưa có tự động hóa nào. Ví dụ hãy nói: «Capri, khi cắm tai nghe thì mở nhạc của tôi».',
    list: 'Các tự động hóa của bạn: {names}. Muốn tạm dừng một cái, hãy nói «tạm dừng tự động hóa tai nghe».',
    describe: '{what}.',
    paused: 'Mình đã tạm dừng «{what}».', pausedAll: 'Mình đã tạm dừng tất cả tự động hóa của bạn.',
    resumed: 'Mình đã chạy lại «{what}».', resumedAll: 'Mình đã chạy lại tất cả tự động hóa của bạn.',
    deleted: 'Mình đã xoá «{what}».', deletedAll: 'Mình đã xoá tất cả tự động hóa của bạn.',
    deleteAsk: 'Xoá «{what}» nhé?', deleteAllAsk: 'Xoá tất cả tự động hóa của bạn nhé?',
    kept: 'Được, mình giữ nguyên.', dropped: 'Được, mình không lưu gì cả.',
    notFound: 'Mình không có tự động hóa nào như vậy.',
    needThen: 'Được, {when}. Vậy mình làm gì? Hãy nói tên một quy trình hoặc các bước.',
    fired: 'Tự động hóa: {name}. Mình làm nhé.',
    busy: 'Lúc này mình đang chạy một quy trình; mình sẽ làm tự động hóa này sau.',
    tooMany: 'Bạn đã có {n} tự động hóa, tối đa rồi. Hãy xoá một cái.',
    exists: 'Bạn đã có tự động hóa này.',
  },
  ja: {
    created: 'できたよ。オートメーション「{what}」を保存したよ。',
    risky: '注意：送信・通話・削除・購入をするステップがあるから、それぞれやる前に確認するね。',
    unknown: 'よく分からなかった：{steps}。とりあえず保存したよ。動かなければオートメーションで直してね。',
    headNote: '注意：オートメーションは、このスマホでCapriがオンのときだけ動くよ。',
    listEmpty: 'まだオートメーションがないよ。例：「Capri、イヤホンをつないだら音楽をかけて」。',
    list: 'あなたのオートメーション：{names}。止めるときは「イヤホンのオートメーションを止めて」って言ってね。',
    describe: '{what}。',
    paused: '「{what}」を止めたよ。', pausedAll: 'オートメーションを全部止めたよ。',
    resumed: '「{what}」を再開したよ。', resumedAll: 'オートメーションを全部再開したよ。',
    deleted: '「{what}」を消したよ。', deletedAll: 'オートメーションを全部消したよ。',
    deleteAsk: '「{what}」を消していい？', deleteAllAsk: 'オートメーションを全部消していい？',
    kept: 'わかった、そのままにするね。', dropped: 'わかった、何も保存しないね。',
    notFound: 'そのオートメーションはないよ。',
    needThen: 'わかった：{when}。そのあと何をする？ ルーティンか、ステップを言ってね。',
    fired: 'オートメーション：{name}。やるね。',
    busy: '今はルーティンの途中だから、このオートメーションは後でやるね。',
    tooMany: 'オートメーションはもう{n}個で上限だよ。1つ消してね。',
    exists: 'そのオートメーションはもうあるよ。',
  },
  de: {
    created: 'Fertig, ich habe die Automatisierung gespeichert: {what}.',
    risky: 'Achtung: Sie hat Schritte, die senden, anrufen, löschen oder kaufen; vor jedem frage ich dich.',
    unknown: 'Das habe ich nicht ganz verstanden: {steps}. Ich habe es trotzdem gespeichert; ändere es sonst unter Automatisierungen.',
    headNote: 'Hinweis: Automatisierungen funktionieren nur, solange Capri auf diesem Telefon an ist.',
    listEmpty: 'Du hast noch keine Automatisierungen. Sag zum Beispiel: „Capri, wenn die Kopfhörer verbunden werden, spiel meine Musik“.',
    list: 'Deine Automatisierungen: {names}. Zum Pausieren sag „pausiere die Kopfhörer-Automatisierung“.',
    describe: '{what}.',
    paused: '„{what}“ pausiert.', pausedAll: 'Alle deine Automatisierungen sind pausiert.',
    resumed: '„{what}“ läuft wieder.', resumedAll: 'Alle deine Automatisierungen laufen wieder.',
    deleted: '„{what}“ gelöscht.', deletedAll: 'Alle deine Automatisierungen gelöscht.',
    deleteAsk: '„{what}“ löschen?', deleteAllAsk: 'Alle deine Automatisierungen löschen?',
    kept: 'Okay, ich lasse sie, wie sie ist.', dropped: 'Okay, ich speichere nichts.',
    notFound: 'Ich habe keine solche Automatisierung.',
    needThen: 'Verstanden: {when}. Was soll ich dann tun? Sag mir eine Routine oder die Schritte.',
    fired: 'Automatisierung: {name}. Mach ich.',
    busy: 'Ich bin gerade bei einer Routine; diese Automatisierung mache ich später.',
    tooMany: 'Du hast schon {n} Automatisierungen, das Maximum. Lösche eine.',
    exists: 'Du hast diese Automatisierung schon.',
  },
  it: {
    created: 'Fatto, ho salvato l’automazione: {what}.',
    risky: 'Attenzione: ha passi che inviano, chiamano, cancellano o comprano qualcosa; prima di ognuno ti chiederò il permesso.',
    unknown: 'Non ho capito bene: {steps}. Li ho salvati comunque; se non funzionano, cambiali in Automazioni.',
    headNote: 'Attenzione: le automazioni funzionano solo mentre Capri è accesa su questo telefono.',
    listEmpty: 'Non hai ancora automazioni. Di’, per esempio: «Capri, quando collego le cuffie, metti la mia musica».',
    list: 'Le tue automazioni: {names}. Per metterne una in pausa di’ «metti in pausa l’automazione delle cuffie».',
    describe: '{what}.',
    paused: 'Ho messo in pausa «{what}».', pausedAll: 'Ho messo in pausa tutte le tue automazioni.',
    resumed: 'Ho ripreso «{what}».', resumedAll: 'Ho ripreso tutte le tue automazioni.',
    deleted: 'Ho cancellato «{what}».', deletedAll: 'Ho cancellato tutte le tue automazioni.',
    deleteAsk: 'Cancello «{what}»?', deleteAllAsk: 'Cancello tutte le tue automazioni?',
    kept: 'Va bene, la lascio com’è.', dropped: 'Va bene, non salvo niente.',
    notFound: 'Non ho un’automazione così.',
    needThen: 'Capito: {when}. Cosa faccio allora? Dimmi una routine o i passi.',
    fired: 'Automazione: {name}. Ci penso io.',
    busy: 'Sono già su una routine; questa automazione la faccio più tardi.',
    tooMany: 'Hai già {n} automazioni, il massimo. Cancellane una.',
    exists: 'Hai già questa automazione.',
  },
};

export { fill };
