// "Capri, ponme una alarma a las 7" / "temporizador de 5 minutos" (1.14.0, Emma: "que funcione perfecto como un Google
// Assistant"): this understands WHEN, in her 9 languages and in the many ways people say it ("despiértame a las 6 y
// media", "wake me up at 7 am", "réveille-moi à 7h30", "stell einen Wecker auf 7 Uhr", "7時にアラーム"). It only reads the
// words; the phone's own clock app sets it (Actions.kt). No window and no network in here (runs in Node too,
// see tools/tests/clock-core.test.mjs).

import { norm } from './home-core.js';

const ALARM = /(?:alarma|despiert|despert|wake me|wake up|alarm|reveil|reveille|acorda|desperta|alarme|будильник|разбуди|bao thuc|danh thuc|goi toi day|アラーム|起こして|目覚まし|wecker|weck|wach|sveglia|svegli)/u;
const TIMER = /(?:temporizador|cron[oó]metro|timer|minuteur|minuterie|таймер|dat gio|hen gio|bam gio|タイマー|kurzzeitwecker|cuenta atras|countdown|conto alla rovescia|compte a rebours|contagem regressiva)/u;
const VERB_SET = /(?:pon|ponme|poner|programa|programame|activa|crea|configura|set|put|create|start|make|mets|mettre|programme|lance|metti|imposta|avvia|stell|stelle|starte|setz|coloca|coloque|define|inicia|ligue|ajuste|поставь|установи|запусти|включи|đặt|hẹn|cài|bat|セット|設定|かけて|して|ちょうだい)/u;

// number words (0-60 where it matters) per language, to digits
const WORD = {
  es: { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60 },
  en: { zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60 },
  fr: { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, 'dix-sept': 17, 'dix-huit': 18, 'dix-neuf': 19, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 },
  pt: { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60 },
  de: { null: 0, ein: 1, eine: 1, einen: 1, eins: 1, zwei: 2, drei: 3, vier: 4, funf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwolf: 12, zwoelf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15, fuenfzehn: 15, zwanzig: 20, dreissig: 30, vierzig: 40, fuenfzig: 50, sechzig: 60 },
  it: { zero: 0, un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60 },
  ru: { один: 1, одну: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12, пятнадцать: 15, двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50 },
  vi: { một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10 },
};
const TENS = new Set([20, 30, 40, 50]);
// "un/una/a/an…" are a number only in front of a unit ("una hora", "an hour"), not "una alarma" or "a las"
const ARTICLE = new Set(['un', 'una', 'a', 'an', 'um', 'uma', 'une', 'ein', 'eine', 'einen', 'uno']);
const UNIT_WORD = /^(?:horas?|hours?|hrs?|heures?|heure|minutos?|minutes?|minute|minuti|minuto|minuten|stunden?|stunde|ore|ora|hora|segundos?|seconds?|secondes?|secondi|sekunden?|часа?|час|минуту|секунду|giờ|phut)$/u;
const JOIN = new Set(['y', 'and', 'et', 'e', 'und', 'и', 'i']);
const WORDS = {};
for (const table of Object.values(WORD)) for (const [w, n] of Object.entries(table)) { const k = norm(w); if (!(k in WORDS) || n > WORDS[k]) WORDS[k] = n; }

/** "cinco" → 5, "twenty five" → 25 (only the words that are numbers; the rest is left as it was). */
function digits(t) {
  const tokens = t.split(' ');
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    if (ARTICLE.has(w) && (!UNIT_WORD.test(tokens[i + 1] || '') || /^(?:half|quarter|of)$/.test(tokens[i - 1] || ''))) { out.push(w); continue; }
    if (w in WORDS && !/^\d/.test(w)) {
      let n = WORDS[w];
      if (TENS.has(n)) {
        // "treinta y cinco", "twenty five", "vingt cinq": the unit after
        let j = i + 1;
        if (JOIN.has(tokens[j]) && tokens[j + 1] in WORDS && WORDS[tokens[j + 1]] < 10) j++;
        if (tokens[j] in WORDS && WORDS[tokens[j]] < 10 && WORDS[tokens[j]] > 0) { n += WORDS[tokens[j]]; i = j; }
      }
      out.push(String(n));
    } else out.push(w);
  }
  return out.join(' ');
}

const PM = /(?:\bpm\b|\bp m\b|de la (?:tarde|noche)|por la (?:tarde|noche)|en la (?:tarde|noche)|in the (?:afternoon|evening|night)|tonight|this evening|du soir|de l apres midi|de l apres-midi|du soir|da tarde|da noite|a tarde|a noite|abends|nachmittags|nachts|di sera|del pomeriggio|di notte|вечера|дня|buoi toi|buoi chieu|chieu|午後|夜の)/u;
const AM = /(?:\bam\b|\ba m\b|de la manana|por la manana|in the morning|du matin|da manana|de manha|de manha|morgens|vormittags|di mattina|утра|buoi sang|sang|午前|朝の)/u;
const HALF = /(?:y media|y treinta|and a half|and thirty|et demie|et demi|e meia|e trinta|und eine halbe|e mezza|e mezzo|и половина|rưỡi|ruoi|半)/u;
const QUARTER_PAST = /(?:y cuarto|y quince|quarter past|et quart|e um quarto|e quinze|viertel nach|e un quarto|и пятнадцать|и четверть|15 phut)/u;
const QUARTER_TO = /(?:menos cuarto|quarter to|moins le quart|moins quart|menos um quarto|um quarto para|viertel vor|meno un quarto|без пятнадцати|без четверти)/u;

const TIME_CUE = /(?:\ba las\b|\ba la\b|\bpara las\b|\bpara la\b|\bat\b|\bfor\b|\bby\b|\ba\b|\bà\b|\bpour\b|\bas\b|\bàs\b|\bpara as\b|\bpara a\b|\balle\b|\ball\b|\bper le\b|\bore\b|\bum\b|\bauf\b|\bfuer\b|\bfur\b|\bв\b|\bна\b|\bк\b|\blúc\b|\bluc\b|\bvao\b|\bvào\b|\bvao luc\b|に|時|\d\s*[:h]\s*\d|\d\s*(?:am|pm)\b)/u;

function clockTime(t) {
  // 7, 7:30, 7.30, 7h30, 19 00, 07 30
  const m = /(?:^|\s)(\d{1,2})(?:\s*(?:[:.h]|hs|horas?|uhr|giờ|gio|時|часов|час|ч)\s*(\d{2})?|\s(\d{2}))?(?!\d)(?!\s*(?:min|minuto|minutes?|minuti|minuten|минут|phut|分|seg|sec|s\b))/u.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  let min = Number(m[2] ?? m[3] ?? 0);
  // "las siete y veinte", "6 y 15"
  const and = /(?:^|\s)\d{1,2}\s+(?:y|e|et|und)\s+(\d{1,2})(?!\d)/u.exec(t);
  if (and && min === 0 && Number(and[1]) < 60) min = Number(and[1]);
  if (h > 24 || min > 59) return null;
  if (HALF.test(t) && min === 0) min = 30;
  else if (QUARTER_PAST.test(t) && min === 0) min = 15;
  else if (QUARTER_TO.test(t) && min === 0) { min = 45; h = h - 1; }
  if (PM.test(t) && h < 12) h += 12;
  else if (AM.test(t) && h === 12) h = 0;
  if (h < 0) h = 23;
  if (h === 24) h = 0;
  return { hour: h, minute: min };
}

const UNITS = [
  [/^(?:horas?|hours?|hrs?|h|heures?|heure|часа?|часов|час|giờ|gio|時間|stunden?|stunde|ore|ora|hora)$/u, 3600],
  [/^(?:minutos?|mins?|minutes?|minute|минут[ауы]?|phut|分|minuten|minuti|minuto|min)$/u, 60],
  [/^(?:segundos?|seg|seconds?|secs?|секунд[ауы]?|giay|秒|sekunden?|secondi|secondes?|segundo)$/u, 1],
];
const HALF_HOUR = /(?:media hora|half an hour|half hour|une demi heure|demi heure|meia hora|получаса|halbe stunde|halbe std|mezz ora|mezz'ora|mezzora|nua tieng|30分)/u;
const QUARTER_HOUR = /(?:un cuarto de hora|cuarto de hora|quarter of an hour|quart d heure|um quarto de hora|четверть часа|viertelstunde|un quarto d ora)/u;

function duration(t) {
  let total = 0;
  let found = false;
  const re = /(\d+(?:[.,]\d+)?)\s*([\p{L}]+|分|秒|時間)/gu;
  for (const m of t.matchAll(re)) {
    const unit = UNITS.find(([r]) => r.test(m[2]));
    if (!unit) continue;
    total += Number(m[1].replace(',', '.')) * unit[1];
    found = true;
  }
  const withUnits = t.replace(/(\d+)(分|秒|時間)/gu, '$1 $2');
  if (!found && withUnits !== t) return duration(withUnits);
  if (HALF_HOUR.test(t)) { total += 1800; found = true; }
  else if (QUARTER_HOUR.test(t)) { total += 900; found = true; }
  else if (found && HALF.test(t) && /(?:hora|hour|heure|час|giờ|gio|stunde|ora)/u.test(t) && !/minut|минут|phut|分/u.test(t)) total += 1800; // "una hora y media"
  return found ? Math.round(total) : 0;
}

/** What you said as an alarm or a timer: { kind: 'alarm', hour, minute } | { kind: 'timer', seconds } | null. */
export function parseClock(text) {
  const raw = norm(text).replace(/[-–]/g, ' ').replace(/\s+/g, ' ');
  if (!raw) return null;
  // 日本語: 6時30分, 7時半, 5分, 2時間 → the same as everywhere else
  const jp = raw.replace(/([぀-ヿ㐀-鿿])(\d)/gu, '$1 $2').replace(/(\d+)\s*時間/gu, '$1 時間 ').replace(/(\d+)\s*時\s*(\d+)\s*分?/gu, '$1h$2 ').replace(/(\d+)\s*時半/gu, '$1h30 ').replace(/(\d+)\s*時/gu, '$1h ').replace(/(\d+)\s*(分|秒)/gu, '$1 $2 ');
  const t = digits(jp).replace(/\s+/g, ' ').trim();
  if (t.split(' ').length > 18) return null;
  const isTimer = TIMER.test(t) || /(?:avisame|avise me|dime|tell me|remind me|rappelle moi|avise|напомни|nhac)/u.test(t) && false;
  if (isTimer && !ALARM.test(t.replace(/temporizador/u, ''))) {
    const seconds = duration(t);
    if (seconds >= 1 && seconds <= 86400) return { kind: 'timer', seconds };
    return null;
  }
  // "en 10 minutos suena la alarma" / "alarma en 10 minutos": an alarm counted from now is a timer
  if (ALARM.test(t) && /(?:\ben\b|\bin\b|dans|\bem\b|\bin\b|через|sau|後|tra)\s+\d+\s*(?:min|hora|hour|heure|seg|sec|минут|час|phut|gio|分|時間|stunde|ora|minut)/u.test(t) && !TIME_CUE.test(t.replace(/\b(?:en|in|dans|em)\s+\d+/u, ''))) {
    const seconds = duration(t);
    if (seconds >= 1 && seconds <= 86400) return { kind: 'timer', seconds };
  }
  if (!ALARM.test(t)) return null;
  // not "apaga la alarma" / "cancela mi alarma"
  if (/(?:apaga|cancela|quita|borra|elimina|desactiva|turn off|cancel|delete|remove|stop|annule|supprime|desliga|cancele|apague|отмени|удали|выключи|hủy|tắt|消して|キャンセル|löschen|loesche|abbrechen|cancella|spegni|elimina)/u.test(t)) return null;
  if (!(TIME_CUE.test(t) || /\d/.test(t))) return null;
  const time = clockTime(t);
  if (!time) return null;
  const days = alarmDays(t);
  return days ? { kind: 'alarm', ...time, days } : { kind: 'alarm', ...time };
}

// (1.17 audit) «alarma a las 7 de lunes a viernes» / «todos los días»: the phone's alarm repeats (0 = domingo … 6 = sábado). Text already normalized (no accents).
const WEEKDAYS_RX = /(?:de lunes a viernes|lunes a viernes|entre semana|en semana|weekdays|every weekday|monday to friday|monday through friday|en semaine|du lundi au vendredi|dias uteis|de segunda a sexta|segunda a sexta|werktags|montags? bis freitags?|von montag bis freitag|nei giorni feriali|dal lunedi al venerdi|по будням|в будни|平日)/u;
const EVERYDAY_RX = /(?:todos los dias|cada dia|diario|diariamente|every day|daily|everyday|tous les jours|chaque jour|todos os dias|todo dia|jeden tag|taglich|ogni giorno|tutti i giorni|каждый день|ежедневно|毎日|moi ngay)/u;
function alarmDays(t) {
  if (WEEKDAYS_RX.test(t)) return [1, 2, 3, 4, 5];
  if (EVERYDAY_RX.test(t)) return [0, 1, 2, 3, 4, 5, 6];
  return null;
}

/** "7:30" for her answer (the phone's own format). */
export function timeLabel(hour, minute, locale = 'es') {
  try { return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, hour, minute)); }
  catch { return `${hour}:${String(minute).padStart(2, '0')}`; }
}

/** "5 minutos" / "1 h 30 min" for her answer, in numbers (no language needed). */
export function durationLabel(seconds) {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : '', s ? `${s} s` : ''].filter(Boolean).join(' ');
}
