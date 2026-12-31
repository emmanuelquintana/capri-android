// Reminders she keeps for you. You ask in her chat, in any of her languages ("rappelle-moi dans
// 20 min de sortir le linge", "remind me at 6pm to call mom", "напомни через 15 минут выключить
// духовку"): parseReminder reads when and what straight off your message, so it works the same on
// the smallest model. They're kept in her settings and survive a restart; one that came due while
// she was off, she brings up when she's back.

import { whenIn } from '../../../../android/calendar-core.js';
import { weekdayIn, parseExtras, withExtras, normalize, onDone, onUnanswered, refresh, mayNag, pastWindow } from '../../../../android/reminders-plus-core.js';

const TRIGGER = /(rappelle[- ]?(?:moi|nous)|fais[- ]moi penser|pense à me (?:le )?(?:rappeler|dire)|n['’]oublie pas de me (?:le )?(?:rappeler|dire)|mets[- ]moi un rappel|remind me|set (?:a|an) (?:reminder|alarm)|recu[eé]rd(?:a|e)me|recordarme|av[ií]same|pon(?:me)? un recordatorio|pon(?:me)? (?:una )?alarma|pon(?:me)? (?:un )?(?:despertador|temporizador)|programa (?:una )?alarma|set (?:the )?timer|me lembr[ae]|lembr[ae][- ]me|me avis[ae]|cri[ae] um lembrete|напомни(?:те)?(?: мне)?|поставь напоминание|(?<![\\p{L}])lembr[ae](?![\\p{L}-])|erinner[et]? mich|erinnere? mich|stell(?:e)? (?:mir )?eine erinnerung|ricordami|ricorda(?:mi)?(?= (?:di|che|domani|alle|fra|tra))|mettimi un promemoria|nhắc (?:tôi|mình|nhở tôi|giúp)|đặt nhắc nhở|リマインド|リマインダー|思い出させて)/iu;

// small numbers said in words (in 5 of her languages)
const WORDS = {
  un: 1, une: 1, a: 1, an: 1, one: 1, uno: 1, una: 1, um: 1, uma: 1, один: 1, одна: 1, одну: 1,
  deux: 2, two: 2, dos: 2, dois: 2, duas: 2, два: 2, две: 2,
  trois: 3, three: 3, tres: 3, três: 3, три: 3,
  quatre: 4, four: 4, cuatro: 4, quatro: 4, четыре: 4,
  cinq: 5, five: 5, cinco: 5, пять: 5,
  dix: 10, ten: 10, diez: 10, dez: 10, десять: 10,
  quinze: 15, fifteen: 15, quince: 15, пятнадцать: 15,
  vingt: 20, twenty: 20, veinte: 20, vinte: 20, двадцать: 20,
  trente: 30, thirty: 30, treinta: 30, trinta: 30, тридцать: 30,
  quarante: 40, forty: 40, cuarenta: 40, quarenta: 40, сорок: 40,
  cinquante: 50, fifty: 50, cincuenta: 50, cinquenta: 50, пятьдесят: 50,
};
const NUM = `(\\d+(?:[.,]\\d+)?|${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})`;
const UNIT = '(d[ií]as?|days?|jours?|дн(?:я|ей)|день|tage?n?|minuten?|stunden?|sekunden?|std|giorn[oi]|minut[oi]|or[ae]|second[oi]|ngày|phút|giờ|giây|secondes?|seconds?|secs?|segundos?|секунд[уы]?|сек|s|minutes?|minutos?|mins?|mn|минут[уы]?|мин|m|heures?|hours?|hrs?|horas?|час(?:а|ов)?|ч|h)';
const SOON = '(?<![\\p{L}])(?:dans|in|en|em|daqui a|dentro de|через|tra|fra|sau|trong)';
// "dans 20 min", "in 1 hour and 30 minutes", "через 2 часа"
const IN = new RegExp(`${SOON}\\s+${NUM}\\s*${UNIT}(?![\\p{L}])(?:\\s*(?:et|and|y|e|и)?\\s*${NUM}\\s*${UNIT}(?![\\p{L}]))?`, 'iu');
// "dans 1h30"
const IN_HM = new RegExp(`${SOON}\\s+(\\d{1,2})\\s*h\\s*(\\d{1,2})(?!\\d)`, 'iu');
// "dans une demi-heure", "in half an hour", "через полчаса", "dans un quart d'heure"
const IN_HALF = new RegExp(`${SOON}\\s+(?:une |a |an |um |uma )?(demi[- ]heure|half an hour|media hora|meia hora|полчаса|quart d['’]heure|quarter of an hour|cuarto de hora|четверть часа)`, 'iu');
// "через час", "через минуту"
const IN_ONE = /через\s+(час|минуту)(?![\p{L}])/iu;
// "à 18h30", "at 6:30 pm", "a las 18:00", "às 18h", "в 18:00", or a bare "18h30" / "18:30" / "6pm"
const AT = /(?:(?:à|a|at|a las|a la|às|as|в|к)\s+)?(?<![\d:])(\d{1,2})(?:\s*(?:h|:|\.)\s*(\d{2})?|\s*(?:heures?|hours?|horas?|час(?:а|ов)?)\b)?\s*(a\.?m\.?|p\.?m\.?)?(?![\d\p{L}])/iu;
// words, start and end, in any alphabet (\b only knows ASCII: not "amanhã", not Cyrillic)
const word = (list, flags = 'iu') => new RegExp(`(?<![\\p{L}])(?:${list})(?![\\p{L}])`, flags);
const NOON = word('(?:(?:à|at|a|al|ao|в)\\s+)?(?:midi|noon|mediod[ií]a|meio-dia|полдень)');
const MIDNIGHT = word('(?:(?:à|at|a|al|в)\\s+)?(?:minuit|midnight|medianoche|meia-noite|полночь)');
const TOMORROW = word('demain|tomorrow|amanh[ãa]|завтра|(?<!de la\\s)mañana');
const PM = word("ce soir|du soir|de l['’]après-midi|cet après-midi|tonight|this evening|in the evening|this afternoon|in the afternoon|de la tarde|de la noche|esta tarde|esta noche|da tarde|da noite|hoje à noite|вечера|дня");
const AM = word('du matin|ce matin|in the morning|de la mañana|da manhã|de manhã|утра');
const POLITE = word("s['’]il te pla[iî]t|stp|svp|please|pls|plz|por favor|пожалуйста", 'giu');
// what comes before what to remind you of, once the rest is gone
const LEAD = new RegExp("^(?:[\\s,:;.!?-]|d['’]|qu['’]|(?:capri|de que|de|que|pour|à|to|that|about|of|for|para|pra|me|о|об|что|чтобы|мне)(?![\\p{L}]))+", 'iu');

const MAX_MS = 7 * 24 * 3600 * 1000;

function number(word) {
  if (!word) return NaN;
  const n = Number(word.replace(',', '.'));
  return Number.isFinite(n) ? n : WORDS[word.toLowerCase()] ?? NaN;
}

function unitMs(unit) {
  const u = unit.toLowerCase();
  if (/^(s|sec|secs|seconde|secondes|second|seconds|segundo|segundos|секунд|секунду|секунды|сек)$/.test(u)) return 1000;
  if (/^(dia|dias|día|días|day|days|jour|jours|дня|дней|день|tag|tage|tagen|giorno|giorni|ngày)$/.test(u)) return 24 * 3600 * 1000;
  if (/^(minute|minuten|minuto|minuti|phút)$/.test(u)) return 60 * 1000;
  if (/^(stunde|stunden|std|ora|ore|giờ)$/.test(u)) return 3600 * 1000;
  if (/^(sekunde|sekunden|secondo|secondi|giây)$/.test(u)) return 1000;
  if (/^(h|hr|hrs|heure|heures|hour|hours|hora|horas|час|часа|часов|ч)$/.test(u)) return 3600 * 1000;
  return 60 * 1000;
}

// When, read off text: { at (ms), spans: the parts of the text that said it }, or null.
export function parseWhen(text, now = Date.now()) {
  let m = IN_HM.exec(text);
  if (m) return { at: now + (Number(m[1]) * 60 + Number(m[2])) * 60000, spans: [m], rel: true };
  m = IN.exec(text);
  if (m) {
    let ms = number(m[1]) * unitMs(m[2]);
    if (m[3] && m[4]) ms += number(m[3]) * unitMs(m[4]);
    if (Number.isFinite(ms) && ms > 0) return { at: now + ms, spans: [m], rel: true };
  }
  m = IN_HALF.exec(text);
  if (m) return { at: now + (/quart|quarter|cuarto|четверть/i.test(m[1]) ? 15 : 30) * 60000, spans: [m], rel: true };
  m = IN_ONE.exec(text);
  if (m) return { at: now + (/час/i.test(m[1]) ? 60 : 1) * 60000, spans: [m], rel: true };

  // a time of day, today or tomorrow
  const spans = [];
  let h = null, min = 0;
  const noon = NOON.exec(text) || MIDNIGHT.exec(text);
  if (noon) {
    h = NOON.test(noon[0]) ? 12 : 0;
    spans.push(noon);
  } else {
    m = AT.exec(text);
    if (m && Number(m[1]) <= 23 && (m[2] === undefined || Number(m[2]) <= 59)) {
      // a bare number only counts as a time with a "h", ":", am/pm or "at" in front
      const said = /[h:.]|heure|hour|hora|час|am|pm|a\.m|p\.m/i.test(m[0].slice(String(m[1]).length)) || /^\s*(à|a|at|a las|a la|às|as|в|к)\s/i.test(m[0]);
      if (said) {
        h = Number(m[1]);
        min = Number(m[2] || 0);
        const ampm = (m[3] || '').toLowerCase().replace(/\./g, '');
        if (ampm === 'pm' && h < 12) h += 12;
        if (ampm === 'am' && h === 12) h = 0;
        if (!ampm && h < 12) {
          if (PM.test(text)) h += 12;
          else if (!AM.test(text) && !TOMORROW.test(text) && h > 0) {
            // "at 6", said in the afternoon: the next 6 o'clock to come
            const at6 = new Date(now);
            at6.setHours(h, min, 0, 0);
            if (at6.getTime() <= now && at6.getTime() + 12 * 3600000 > now) h += 12;
          }
        }
        spans.push(m);
      }
    }
  }
  if (h === null) return null;
  const d = new Date(now);
  d.setHours(h, min, 0, 0);
  const tomorrow = TOMORROW.exec(text);
  // (1.17 audit) «el viernes a las 3»: that weekday (today's own time if it is still ahead), never «today at 3»
  const wd = tomorrow ? null : weekdayIn(text);
  if (wd) {
    let add = (wd.d - d.getDay() + 7) % 7;
    if (add === 0 && d.getTime() <= now) add = 7;
    d.setDate(d.getDate() + add);
    spans.push(wd.match);
  } else if (tomorrow) {
    d.setDate(d.getDate() + 1);
    spans.push(tomorrow);
  } else if (d.getTime() <= now) {
    d.setDate(d.getDate() + 1); // already past today: tomorrow
  }
  return { at: d.getTime(), spans };
}

// A reminder asked for in text: { at (ms, or null if it doesn't say when), text: what to remind
// you of ('' if nothing) }, or null if it isn't asking for one.
export function parseReminder(text, now = Date.now()) {
  const trigger = TRIGGER.exec(text);
  if (!trigger) return null;
  // (1.17) «todos los días», «cada 2 horas», «insiste hasta que diga ya lo hice»: read first, then taken out of the text
  const extras = parseExtras(text);
  const body = extras ? extras.text : text;
  const when = parseWhen(body, now);
  let what = body;
  const t2 = TRIGGER.exec(body);
  for (const m of [t2 || trigger, ...(when?.spans || [])]) what = what.replace(m[0], ' ');
  what = what.replace(PM, ' ').replace(AM, ' ').replace(TOMORROW, ' ').replace(POLITE, ' ');
  what = what.replace(/\s+/g, ' ').replace(LEAD, '').replace(/[\s,;:.!?]+$/, '').trim().slice(0, 140);
  let at = when && when.at - now >= 5000 && when.at - now <= MAX_MS ? when.at : null;
  // «cada 2 horas» doesn't need a time of day: the first one is that long from now
  if (!at && extras?.rep?.k === 'every') at = now + extras.rep.ms;
  // (1.17 audit) a day said as a date («pasado mañana», «el 15», «el 5 de enero», «fin de mes», «el próximo viernes») in the 9 languages of the agenda:
  // that day, at the time said (none: she asks when). A relative time («en 10 minutos») is left as it was.
  if (!when?.rel) {
    const cal = whenIn(body, now);
    if (cal) {
      const base = when ? new Date(when.at) : null;
      const h = cal.h ?? (base ? base.getHours() : null);
      const m = cal.h != null ? cal.m : base ? base.getMinutes() : 0;
      if (h == null) at = null;
      else {
        const d = new Date(cal.day);
        d.setHours(h, m, 0, 0);
        at = d.getTime() - now >= 5000 && d.getTime() - now <= 400 * 24 * 3600 * 1000 ? d.getTime() : null;
      }
      // the words: from the calendar's own cut when it took the time too; else the time was cut above, so only the day is left to take
      const left = cal.h != null || !when ? cal.rest : (whenIn(what, now)?.rest ?? what);
      what = left.replace(TRIGGER, ' ').replace(POLITE, ' ').replace(/\s+/g, ' ').replace(LEAD, '').replace(/[\s,;:.!?]+$/, '').trim().slice(0, 140);
    }
  }
  if (!at && extras?.rep?.k === 'every' && !when) at = now + extras.rep.ms;
  const out = { at, text: what };
  if (extras?.rep) out.rep = extras.rep;
  if (extras?.insist) out.insist = extras.insist;
  return out;
}

// When a reminder is for, as she says it: the time, with the day if it isn't today.
export function clock(at, lang = 'en') {
  const d = new Date(at);
  const sameDay = d.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(lang, sameDay ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

// The ones she keeps: [{ id, at, text, made }], saved in her settings (main.js shows them in her
// menu, where you can cancel one). onDue(reminder) when one comes due, one at a time.
export class Reminders {
  constructor({ host, list = [] }) {
    this.host = host;
    // (1.17) repeating ones are put back by today's wall clock (a changed time zone must not move «at 8»)
    this.list = refresh(Array.isArray(list) ? list.map(normalize) : [], Date.now()).list;
    this.onDue = null;
    this.onGaveUp = null; // (r, nextAt|null) she stopped insisting
    this.isQuiet = () => false; // her sleep, zen or focus (set by app.js)
    this.quietPolicy = () => 'wait'; // 'wait' | 'always' (what the person chose, in her menu)
    this.firing = new Set(); // ids being shown right now
    setInterval(() => this.check(), 5000);
  }

  // the list as saved (after one was cancelled from her menu)
  sync(list) {
    if (Array.isArray(list)) this.list = list.map(normalize);
  }

  get upcoming() {
    return [...this.list].sort((a, b) => a.at - b.at);
  }

  // The ones that are insisting right now (rang and she is waiting for «ya lo hice»)
  get insisting() {
    return this.upcoming.filter((r) => r.insist && (r.nags > 0 || this.firing.has(r.id)));
  }

  // extra: { timer: true } for a timer from her chat (its countdown shows in her ticker);
  // { rep, insist } for one that repeats or insists (reminders-plus-core.js)
  add(at, text, extra = {}) {
    // (1.17.0) a reminder that names one of your habits («tomar agua a las 8») counts toward it when you say «ya lo hice»
    if (!extra.habit) { const hb = globalThis.window?.dev?.habits?.match(text); if (hb) extra = { ...extra, habit: hb.id }; }
    let r = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at, text, made: Date.now(), ...extra };
    if (extra.rep || extra.insist) r = withExtras(r, { rep: extra.rep, insist: extra.insist });
    this.list = [...this.list, r];
    this.save();
    if (!extra.timer) { try { window.dev?.poses?.cue('notes', { times: 1 }); } catch { /* no drawing: nothing */ } } // (1.14) she jots it down
    return r;
  }

  remove(id) {
    this.firing.delete(id);
    this.list = this.list.filter((r) => r.id !== id);
    this.save();
  }

  edit(id, patch = {}) {
    const current = this.list.find((r) => r.id === id);
    if (!current) return null;
    this.list = this.list.map((r) => (r.id === id ? normalize({ ...r, ...patch, due0: patch.at ?? r.due0 }) : r));
    this.save();
    return this.list.find((r) => r.id === id) || current;
  }

  snooze(id, ms) {
    this.firing.delete(id);
    this.list = this.list.map((r) => (r.id === id ? { ...r, at: Date.now() + ms } : r));
    this.save();
  }

  // (1.17) «ya lo hice»: it goes away, or the next round of a repeating one is set
  done(id) {
    this.firing.delete(id);
    const r = this.list.find((x) => x.id === id);
    if (!r) return null;
    const d = onDone(r);
    this.list = d.remove ? this.list.filter((x) => x.id !== id) : this.list.map((x) => (x.id === id ? { ...x, ...d.patch } : x));
    this.save();
    // (1.17.0) a habit's reminder: «ya lo hice» also counts it in the habit (this is still only what it insisted on)
    if (r.habit) globalThis.window?.dev?.habits?.logFromReminder(r.habit);
    // (1.18) a medicine's reminder: «ya lo hice» logs that dose (meds.js; it never counts one twice)
    if (r.med) { const l = globalThis.window?.dev?.meds?.logFromReminder(r.med, r.slot); if (l) try { globalThis.window?.dev?.panel?.say({ kind: 'info', face: 'smug', line: l, hold: 6000 }); } catch { /* no panel */ } }
    return d;
  }

  // (1.17) it rang and nobody answered: it insists (up to its limit), or it lets go
  unanswered(id) {
    this.firing.delete(id);
    const r = this.list.find((x) => x.id === id);
    if (!r || r.at > Date.now() + 1000) return null; // (gone, or already answered elsewhere: the notification's «Ya lo hice» moved it on)
    const d = onUnanswered(r);
    this.list = d.remove ? this.list.filter((x) => x.id !== id) : this.list.map((x) => (x.id === id ? { ...x, ...d.patch } : x));
    this.save();
    if (d.gaveUp) this.onGaveUp?.(r, d.patch?.at ?? null);
    return d;
  }

  // «deja de insistir»: it stays (and repeats), but it no longer nags
  stopInsisting(id) {
    this.firing.delete(id);
    const r = this.list.find((x) => x.id === id);
    if (!r) return null;
    const d = onDone({ ...r, rep: r.rep }); // the round counts as seen
    const base = { ...r, insist: null, nags: 0 };
    this.list = d.remove ? this.list.filter((x) => x.id !== id) : this.list.map((x) => (x.id === id ? { ...base, ...d.patch } : x));
    this.save();
    return d;
  }

  save() {
    this.host.setConfig({ reminders: this.list });
  }

  check() {
    if (this.firing.size || !this.onDue) return;
    const now = Date.now();
    const quiet = this.isQuiet();
    const policy = this.quietPolicy();
    for (const due of this.upcoming) {
      if (due.at > now) break;
      if (!mayNag(due, { quiet, policy, now })) {
        if (pastWindow(due, now)) { this.unanswered(due.id); return; } // the wait outlasted its window: it lets go
        continue; // she is asleep / in zen: the nag waits for her to wake
      }
      this.firing.add(due.id);
      this.onDue(due);
      return;
    }
  }
}
