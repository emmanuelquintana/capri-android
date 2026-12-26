// Pausas activas (1.18, idea 16): short reminders to stretch, drink water, rest your eyes, sit straight or walk two minutes.
// All on the device (localStorage `capri.breaks`, never the account, never the AI). Pure, no window, no bridge, so it runs in
// Node too (tools/tests/breaks-core.test.mjs). breaks.js keeps the book and talks; breaks-words.js understands what you say.
// Nothing here is medical advice: it only reminds and counts, it never says you must do anything.
//   readBook(raw) / emptyBook():     a clean book from whatever was stored (corrupt text reads as the default), never throws
//   clampEvery(min):                 the interval, 15..180 minutes in steps of 5
//   windowOf(book) / inWindow(book, now): the from–to window (a window with to<=from is no window: the feature is off)
//   nextDue(book, now):              when the next break is due, moved into the window; 0 when it cannot run
//   nextWindowOpen(book, now):       the window's next opening at or after now (now when it is open); 0 with no window
//   pickKind(book, history, now):    the kind to show: rotates, never the same twice in a row, water 90 min apart
//   lineFor(kind, lang, variant):    one of three short lines per language (variant 0..2)
//   record(book, kind, outcome, now): done / later / skipped, kept 30 days; today(book, now) and week(book, now) count them
//   skipToday(book, now) / isOffToday(book, now): «no más pausas hoy» until the day changes
//   setEvery(book, min) / setWindow(book, from, to): changes that keep the book valid

import { dayKey } from './habits-core.js';

export const KINDS = ['stretch', 'eyes', 'water', 'posture', 'walk'];
export const DEFAULT_KINDS = { stretch: true, eyes: true, water: true, posture: true, walk: false };
export const OUTCOMES = ['done', 'later', 'skipped'];
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const MIN_EVERY = 15;
export const MAX_EVERY = 180;
export const EVERY_STEP = 5;
export const DEFAULT_EVERY = 50;
export const DEFAULT_FROM = '09:00';
export const DEFAULT_TO = '21:00';
export const LOG_DAYS = 30;
export const WATER_GAP_MS = 90 * 60 * 1000;
const MIN_MS = 60 * 1000;
const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RX = /^([01]\d|2[0-3]):([0-5]\d)$/;

// ---------- the book ----------
export function emptyBook() {
  return { v: 1, on: false, everyMin: DEFAULT_EVERY, from: DEFAULT_FROM, to: DEFAULT_TO, kinds: { ...DEFAULT_KINDS }, next: 0, log: {}, offToday: '' };
}

/** The interval in minutes: a number from 15 to 180, rounded to steps of 5. Anything else is the default. */
export function clampEvery(x) {
  const n = Number(x);
  if (x === null || x === '' || !Number.isFinite(n)) return DEFAULT_EVERY;
  return Math.min(MAX_EVERY, Math.max(MIN_EVERY, Math.round(n / EVERY_STEP) * EVERY_STEP));
}

const minutesOf = (hhmm) => {
  const m = TIME_RX.exec(String(hhmm ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const cleanTime = (s, fallback) => (typeof s === 'string' && TIME_RX.test(s) ? s : fallback);

function cleanLog(x) {
  const out = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
  const cnt = (n) => {
    const q = Math.floor(Number(n));
    return Number.isFinite(q) && q > 0 ? Math.min(9999, q) : 0;
  };
  for (const [k, v] of Object.entries(x)) {
    if (!DATE_RX.test(k) || !v || typeof v !== 'object') continue;
    const kinds = {};
    for (const kd of KINDS) kinds[kd] = cnt(v.kinds?.[kd]);
    out[k] = { done: cnt(v.done), later: cnt(v.later), skipped: cnt(v.skipped), kinds };
  }
  return out;
}

/** The book from its stored text (or an object). Anything broken is replaced by the default, never a crash. */
export function readBook(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return emptyBook();
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return emptyBook();
  const kinds = { ...DEFAULT_KINDS };
  for (const k of KINDS) if (typeof data.kinds?.[k] === 'boolean') kinds[k] = data.kinds[k];
  const next = Number(data.next);
  return {
    v: 1,
    on: data.on === true,
    everyMin: clampEvery(data.everyMin),
    from: cleanTime(data.from, DEFAULT_FROM),
    to: cleanTime(data.to, DEFAULT_TO),
    kinds,
    next: Number.isFinite(next) && next > 0 ? Math.floor(next) : 0,
    log: cleanLog(data.log),
    offToday: typeof data.offToday === 'string' && DATE_RX.test(data.offToday) ? data.offToday : '',
  };
}

// ---------- days (local calendar days, never UTC) ----------
const addDays = (key, n) => {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n).getTime());
};
const minuteOfDay = (ms) => {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
};
// the given day (offset days from t), at a minute of the day; setDate keeps the local clock, so DST does not shift it
const atMinute = (t, addDay, minute) => {
  const d = new Date(t);
  d.setDate(d.getDate() + addDay);
  d.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return d.getTime();
};

/** { a, b } in minutes of the day (a inclusive, b exclusive), or null when the window is broken (to <= from). */
export function windowOf(book) {
  const a = minutesOf(book?.from);
  const b = minutesOf(book?.to);
  return a === null || b === null || b <= a ? null : { a, b };
}
export const anyKind = (book) => KINDS.some((k) => book?.kinds?.[k] === true);

/** Is this moment inside the window (from included, to excluded). A broken window is never inside. */
export function inWindow(book, now = Date.now()) {
  const w = windowOf(book);
  if (!w) return false;
  const m = minuteOfDay(now);
  return m >= w.a && m < w.b;
}

// a moment moved into the window: before it, the same day's start; after it, the next day's start
function intoWindow(t, w) {
  const m = minuteOfDay(t);
  if (m >= w.a && m < w.b) return t;
  return m < w.a ? atMinute(t, 0, w.a) : atMinute(t, 1, w.a);
}

/** The moment the window next opens, at or after now (now itself when it is open). 0 when there is no window. */
export function nextWindowOpen(book, now = Date.now()) {
  const w = windowOf(book);
  return w ? intoWindow(now, w) : 0;
}

/** When the next break is due: one interval after now, moved into the window. 0 when the feature cannot run (off, no kind, broken window). */
export function nextDue(book, now = Date.now()) {
  const w = windowOf(book);
  if (!book?.on || !w || !anyKind(book)) return 0;
  return intoWindow(now + clampEvery(book.everyMin) * MIN_MS, w);
}

/**
 * The kind to show now. It rotates through the enabled kinds in order, never shows the same kind twice in a row,
 * and shows water at most once every 90 minutes, unless water is the only kind.
 * history: [{ kind, at }] the kinds shown, the last one last. Null when nothing may be shown yet.
 */
export function pickKind(book, history = [], now = Date.now()) {
  const enabled = KINDS.filter((k) => book?.kinds?.[k] === true);
  if (!enabled.length) return null;
  if (enabled.length === 1) return enabled[0];
  const past = Array.isArray(history) ? history : [];
  const last = past.length ? past[past.length - 1]?.kind ?? null : null;
  const lastWater = [...past].reverse().find((h) => h?.kind === 'water');
  const waterOk = !lastWater || now - Number(lastWater.at) >= WATER_GAP_MS;
  const allowed = enabled.filter((k) => k !== last && (k !== 'water' || waterOk));
  if (!allowed.length) return null;
  const start = last ? KINDS.indexOf(last) + 1 : 0;
  for (let i = 0; i < KINDS.length; i++) {
    const k = KINDS[(start + i) % KINDS.length];
    if (allowed.includes(k)) return k;
  }
  return null;
}

// ---------- her lines (three per kind and language; NOT medical advice, no health claims, never «you must») ----------
const LINES = {
  es: {
    stretch: ['Estira cuello y hombros un ratito, choom.', 'Gira despacio las muñecas y suelta los hombros.', 'Un estiramiento corto: cuello, hombros, muñecas. Sin prisa.'],
    eyes: ['Mira algo a unos 6 metros durante 20 segundos. Tus ojos lo agradecen.', 'Regla 20-20-20: mira a 6 metros, 20 segundos, lejos de la pantalla.', 'Aparta la vista de la pantalla: algo lejos, unos 20 segundos.'],
    water: ['Un vaso de agua, anda. Ahora mismo.', 'Bebe un vaso de agua, choom.', 'Hora de agua: un vaso y listo.'],
    posture: ['Siéntate recto, baja los hombros y respira.', 'Echa la espalda hacia atrás y suelta los hombros.', 'Revisa tu postura: pecho abierto, hombros abajo.'],
    walk: ['Levántate y camina 2 minutos. Sin pantalla.', 'Ponte de pie y da una vuelta de 2 minutos.', 'Camina un poco, dos minutos bastan.'],
  },
  en: {
    stretch: ['Stretch your neck and shoulders for a bit, choom.', 'Slowly roll your wrists and let your shoulders drop.', 'A quick stretch: neck, shoulders, wrists. No rush.'],
    eyes: ['Look at something about 6 meters (20 feet) away for 20 seconds.', '20-20-20 rule: look 20 feet away, for 20 seconds, away from the screen.', 'Take your eyes off the screen: something far away, about 20 seconds.'],
    water: ['A glass of water, go on. Right now.', 'Drink a glass of water, choom.', 'Water time: one glass and done.'],
    posture: ['Sit up straight, drop your shoulders and breathe.', 'Lean your back against the chair and let your shoulders go.', 'Check your posture: chest open, shoulders down.'],
    walk: ['Stand up and walk for 2 minutes. No screen.', 'Get up and take a 2-minute lap.', 'Walk a little, two minutes is enough.'],
  },
  fr: {
    stretch: ['Étire la nuque et les épaules un moment, choom.', 'Fais tourner tes poignets doucement et relâche les épaules.', 'Un petit étirement : nuque, épaules, poignets. Sans te presser.'],
    eyes: ['Regarde quelque chose à environ 6 mètres pendant 20 secondes.', 'Règle 20-20-20 : regarde à 6 mètres, pendant 20 secondes, loin de l’écran.', 'Détourne les yeux de l’écran : quelque chose de loin, environ 20 secondes.'],
    water: ['Un verre d’eau, allez. Maintenant.', 'Bois un verre d’eau, choom.', 'C’est l’heure de l’eau : un verre et voilà.'],
    posture: ['Redresse-toi, descends les épaules et respire.', 'Recule le dos et relâche les épaules.', 'Vérifie ta posture : poitrine ouverte, épaules basses.'],
    walk: ['Lève-toi et marche 2 minutes. Sans écran.', 'Mets-toi debout et fais un tour de 2 minutes.', 'Marche un peu, deux minutes suffisent.'],
  },
  pt: {
    stretch: ['Estique pescoço e ombros um pouquinho, choom.', 'Gire os pulsos devagar e solte os ombros.', 'Um alongamento rápido: pescoço, ombros, pulsos. Sem pressa.'],
    eyes: ['Olhe para algo a uns 6 metros por 20 segundos.', 'Regra 20-20-20: olhe a 6 metros, por 20 segundos, longe da tela.', 'Tire os olhos da tela: algo distante, uns 20 segundos.'],
    water: ['Um copo de água, vai. Agora.', 'Beba um copo de água, choom.', 'Hora da água: um copo e pronto.'],
    posture: ['Sente direito, solte os ombros e respire.', 'Encoste as costas e solte os ombros.', 'Confira a postura: peito aberto, ombros para baixo.'],
    walk: ['Levante e ande 2 minutos. Sem tela.', 'Fique de pé e dê uma volta de 2 minutos.', 'Ande um pouco, dois minutos bastam.'],
  },
  ru: {
    stretch: ['Потяни шею и плечи, choom.', 'Медленно покрути запястья и расслабь плечи.', 'Короткая растяжка: шея, плечи, запястья. Без спешки.'],
    eyes: ['Посмотри на что-нибудь примерно в 6 метрах 20 секунд.', 'Правило 20-20-20: смотри на 6 метров, 20 секунд, подальше от экрана.', 'Отведи взгляд от экрана: что-то далеко, секунд 20.'],
    water: ['Стакан воды, давай. Прямо сейчас.', 'Выпей стакан воды, choom.', 'Время воды: один стакан, и готово.'],
    posture: ['Выпрями спину, опусти плечи и подыши.', 'Откинься на спинку и расслабь плечи.', 'Проверь осанку: грудь открыта, плечи вниз.'],
    walk: ['Встань и пройдись 2 минуты. Без экрана.', 'Встань и сделай круг минут на 2.', 'Немного пройдись, двух минут хватит.'],
  },
  vi: {
    stretch: ['Duỗi cổ và vai một chút nhé, choom.', 'Xoay cổ tay từ từ và thả lỏng vai.', 'Duỗi nhanh: cổ, vai, cổ tay. Không vội.'],
    eyes: ['Nhìn vật gì đó cách khoảng 6 mét trong 20 giây nhé.', 'Quy tắc 20-20-20: nhìn xa 6 mét, trong 20 giây, rời màn hình.', 'Rời mắt khỏi màn hình: nhìn vật ở xa khoảng 20 giây.'],
    water: ['Uống một ly nước nhé. Ngay bây giờ.', 'Uống một ly nước đi, choom.', 'Đến giờ nước rồi: một ly là xong.'],
    posture: ['Ngồi thẳng lên, thả vai xuống và thở nhé.', 'Ngả lưng ra sau và thả lỏng vai.', 'Kiểm tra tư thế: ngực mở, vai hạ xuống.'],
    walk: ['Đứng dậy đi bộ 2 phút nhé. Không màn hình.', 'Đứng lên đi một vòng khoảng 2 phút.', 'Đi một chút thôi, hai phút là đủ.'],
  },
  ja: {
    stretch: ['首と肩を少しストレッチしよう、choom。', '手首をゆっくり回して、肩の力を抜いてね。', '軽くストレッチ：首、肩、手首。急がなくていいよ。'],
    eyes: ['6メートルくらい先を20秒ほど見てね。目がよろこぶよ。', '20-20-20ルール：6メートル先を20秒、画面から目を離して。', '画面から目を離して、遠くを20秒ほど見よう。'],
    water: ['水を一杯どうぞ。今すぐね。', '水を一杯飲んでね、choom。', '水の時間だよ。一杯でOK。'],
    posture: ['背筋を伸ばして、肩の力を抜いて深呼吸しよう。', '背中を椅子に預けて、肩を下ろしてね。', '姿勢チェック：胸を開いて、肩は下に。'],
    walk: ['立って2分ほど歩こう。画面はなしで。', '立ち上がって2分くらい歩いてみて。', '少し歩こう、2分で十分だよ。'],
  },
  de: {
    stretch: ['Dehn kurz Nacken und Schultern, choom.', 'Dreh die Handgelenke langsam und lass die Schultern sinken.', 'Eine kurze Dehnung: Nacken, Schultern, Handgelenke. Ohne Eile.'],
    eyes: ['Schau etwa 6 Meter weit weg für 20 Sekunden.', '20-20-20-Regel: 6 Meter weit, 20 Sekunden, weg vom Bildschirm.', 'Blick vom Bildschirm weg: etwas in der Ferne, etwa 20 Sekunden.'],
    water: ['Ein Glas Wasser, los. Jetzt gleich.', 'Trink ein Glas Wasser, choom.', 'Wasserzeit: ein Glas, fertig.'],
    posture: ['Setz dich gerade hin, lass die Schultern sinken und atme.', 'Lehn dich zurück und lass die Schultern los.', 'Check deine Haltung: Brust offen, Schultern unten.'],
    walk: ['Steh auf und geh 2 Minuten. Ohne Bildschirm.', 'Steh auf und dreh eine 2-Minuten-Runde.', 'Geh ein bisschen, zwei Minuten reichen.'],
  },
  it: {
    stretch: ['Allunga un po’ collo e spalle, choom.', 'Ruota piano i polsi e lascia andare le spalle.', 'Un allungamento veloce: collo, spalle, polsi. Senza fretta.'],
    eyes: ['Guarda qualcosa a circa 6 metri per 20 secondi.', 'Regola 20-20-20: guarda a 6 metri, per 20 secondi, lontano dallo schermo.', 'Stacca gli occhi dallo schermo: qualcosa di lontano, circa 20 secondi.'],
    water: ['Un bicchiere d’acqua, dai. Adesso.', 'Bevi un bicchiere d’acqua, choom.', 'Ora dell’acqua: un bicchiere e basta.'],
    posture: ['Siediti dritto, lascia andare le spalle e respira.', 'Appoggia la schiena e lascia andare le spalle.', 'Controlla la postura: petto aperto, spalle giù.'],
    walk: ['Alzati e cammina 2 minuti. Senza schermo.', 'Alzati e fai un giro di 2 minuti.', 'Cammina un po’, bastano due minuti.'],
  },
};

/** One short line for a kind in her language (variant 0, 1 or 2; any other number wraps). Spanish when the language is unknown. */
export function lineFor(kind, lang = 'es', variant = 0) {
  const byKind = LINES[LANGS.includes(lang) ? lang : 'es'];
  const list = byKind[kind] || byKind.stretch;
  const v = ((Math.floor(Number(variant)) || 0) % 3 + 3) % 3;
  return list[v];
}

// ---------- the log ----------
const blank = () => ({ done: 0, later: 0, skipped: 0, kinds: Object.fromEntries(KINDS.map((k) => [k, 0])) });
const dayOf = (book, key) => {
  const e = book?.log?.[key];
  if (!e || typeof e !== 'object') return blank();
  return { ...blank(), done: e.done || 0, later: e.later || 0, skipped: e.skipped || 0, kinds: { ...blank().kinds, ...(e.kinds || {}) } };
};
// keeps today and the 29 days before it: anything older is dropped
function trimLog(log, now) {
  const cutoff = addDays(dayKey(now), -(LOG_DAYS - 1));
  const out = {};
  for (const [k, v] of Object.entries(log)) if (k >= cutoff) out[k] = v;
  return out;
}

/** Counts one answer to a break: done (also per kind), later or skipped. The book is not changed; a new one comes back. */
export function record(book, kind, outcome, now = Date.now()) {
  if (!KINDS.includes(kind) || !OUTCOMES.includes(outcome)) return { ...book };
  const key = dayKey(now);
  const cur = dayOf(book, key);
  const day = {
    ...cur,
    [outcome]: cur[outcome] + 1,
    kinds: outcome === 'done' ? { ...cur.kinds, [kind]: cur.kinds[kind] + 1 } : cur.kinds,
  };
  return { ...book, log: trimLog({ ...(book.log || {}), [key]: day }, now) };
}

/** Today's counts: { done, later, skipped, kinds }. */
export function today(book, now = Date.now()) {
  return dayOf(book, dayKey(now));
}

/** The last seven days, oldest first: the number of breaks done on each day. */
export function week(book, now = Date.now()) {
  const key = dayKey(now);
  return Array.from({ length: 7 }, (_, i) => dayOf(book, addDays(key, i - 6)).done);
}

// ---------- changes ----------
/** No more breaks today (the day after, they come back by themselves). */
export function skipToday(book, now = Date.now()) {
  return { ...book, offToday: dayKey(now) };
}
export function isOffToday(book, now = Date.now()) {
  return Boolean(book?.offToday) && book.offToday === dayKey(now);
}
export function setEvery(book, min) {
  return { ...book, everyMin: clampEvery(min) };
}
export function setWindow(book, from, to) {
  return { ...book, from: cleanTime(from, book.from), to: cleanTime(to, book.to) };
}
