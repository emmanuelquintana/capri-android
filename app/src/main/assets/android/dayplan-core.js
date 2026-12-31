// «Planear mi día» (1.17). Puro (sin pantalla ni Android): junta la agenda, los recordatorios y los pendientes
// de un día y propone un orden con tiempos. NO es el «resumen del día» (clima y noticias: briefing-core.js).
// Lo fijo son los eventos con hora y los recordatorios (hitos de 0 min; los `timer` no cuentan). Los pendientes
// van en los huecos más largos, con `buffer` minutos de respiro entre bloques. Determinista: sin azar ni reloj
// salvo `now`, que se pasa desde fuera.
//   plan(...)                      → { blocks, clashes, left, free, allDay }
//   planLines(lang, locale, p)     → texto para el chat (14 líneas como mucho)
//   planSpeech(lang, locale, p)    → una frase para decir en voz

const MIN = 60000;
const FREE_MIN = 20 * MIN; // un hueco libre solo cuenta si llega a 20 min
const LINE_MAX = 14;
const KIND_ORDER = { event: 0, reminder: 1, task: 2, free: 3 };

// Minuto `min` del día `day`, en hora de pared local: así sigue siendo a las 8 aunque cambie el horario de verano.
function atMinute(day, min) {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, Math.round(min)).getTime();
}

const sameDay = (a, b) => {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};

// Minuto del día de `now`, redondeado hacia arriba al siguiente cuarto de hora.
function quarterAfter(now) {
  const d = new Date(now);
  let m = d.getHours() * 60 + d.getMinutes();
  if (d.getSeconds() || d.getMilliseconds()) m += 1;
  return Math.ceil(m / 15) * 15;
}

// Huecos entre intervalos ocupados dentro de [ws, we). Orden de inicio, sin huecos vacíos.
function gapsOf(busy, ws, we) {
  const out = [];
  let cur = ws;
  for (const b of busy.slice().sort((a, b) => a.s - b.s)) {
    if (cur >= we) break;
    if (b.s > cur) out.push({ s: cur, e: Math.min(b.s, we) });
    cur = Math.max(cur, b.e);
  }
  if (cur < we) out.push({ s: cur, e: we });
  return out.filter((g) => g.e > g.s);
}

const cmpBlocks = (a, b) => a.start - b.start || a.end - b.end || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
  || String(a.title).localeCompare(String(b.title));

/**
 * Propone el día. Tiempos en ms; `day` es cualquier instante del día a planear.
 * Si es hoy, nada empieza antes de `now` (redondeado al siguiente cuarto de hora).
 */
export function plan({ now = Date.now(), day = null, events = [], reminders = [], tasks = [],
  dayStart = 8 * 60, dayEnd = 22 * 60, buffer = 10, taskMins = 30, maxTasks = 6 } = {}) {
  now = Number(now);
  const base = day == null ? atMinute(now, 0) : Number(day);
  const dayFrom = atMinute(base, 0);
  const dayTo = atMinute(base, 24 * 60);
  const today = sameDay(now, base);
  const we = atMinute(base, dayEnd);
  const ws = today ? Math.max(atMinute(base, dayStart), atMinute(base, quarterAfter(now))) : atMinute(base, dayStart);
  const pad = Math.max(0, Number(buffer) || 0) * MIN;

  const blocks = [];
  const allDay = [];
  const evs = [];
  for (const e of Array.isArray(events) ? events : []) {
    if (!e) continue;
    const at = Number(e.at);
    if (!Number.isFinite(at)) continue;
    const title = String(e.title ?? '');
    const end0 = Number(e.end);
    if (e.allDay) {
      const endA = Number.isFinite(end0) && end0 > at ? end0 : at + 24 * 60 * MIN;
      if (at < dayTo && endA > dayFrom) allDay.push(title);
      continue;
    }
    const end = Number.isFinite(end0) && end0 > at ? end0 : at + 60 * MIN;
    if (at >= dayTo || end <= dayFrom) continue;
    if (today && end <= now) continue; // ya pasó
    const blk = { kind: 'event', start: at, end, title };
    if (e.id !== undefined) blk.id = e.id;
    evs.push(blk);
  }
  for (const r of Array.isArray(reminders) ? reminders : []) {
    if (!r || r.timer) continue;
    const at = Number(r.at);
    if (!Number.isFinite(at) || at < dayFrom || at >= dayTo) continue;
    if (today && at < now) continue;
    const blk = { kind: 'reminder', start: at, end: at, title: String(r.text ?? '') };
    if (r.id !== undefined) blk.id = r.id;
    blocks.push(blk);
  }
  evs.sort(cmpBlocks);
  blocks.push(...evs);

  // Choques: pares de eventos que se pisan (tocarse en el borde no cuenta).
  const clashes = [];
  for (let i = 0; i < evs.length; i++) {
    for (let j = i + 1; j < evs.length; j++) {
      if (evs[j].start >= evs[i].end) break;
      clashes.push([evs[i], evs[j]]);
    }
  }

  // Pendientes: en orden de llegada; cada uno al hueco más largo que le quepa (el primero si empatan).
  const busy = evs.map((e) => ({ s: e.start - pad, e: e.end + pad }));
  const placed = [];
  const left = [];
  const list = (Array.isArray(tasks) ? tasks : []).filter((t) => t && String(t.text ?? '').trim());
  for (const t of list) {
    if (placed.length >= maxTasks) { left.push(t); continue; }
    const mins = Number(t.mins) > 0 ? Number(t.mins) : taskMins;
    const need = mins * MIN;
    let best = null;
    for (const g of gapsOf(busy, ws, we)) {
      if (g.e - g.s >= need && (!best || g.e - g.s > best.e - best.s)) best = g;
    }
    if (!best) { left.push(t); continue; }
    const blk = { kind: 'task', start: best.s, end: best.s + need, title: String(t.text).trim() };
    if (t.id !== undefined) blk.id = t.id;
    placed.push(blk);
    busy.push({ s: blk.start - pad, e: blk.end + pad });
  }
  blocks.push(...placed);

  const free = gapsOf(busy, ws, we).filter((g) => g.e - g.s >= FREE_MIN).map((g) => ({ start: g.s, end: g.e }));
  for (const f of free) blocks.push({ kind: 'free', start: f.start, end: f.end, title: '' });

  return { blocks: blocks.sort(cmpBlocks), clashes, left, free, allDay };
}

// ---------- texto por idioma (cae a en) ----------

const pl = (n, one, many) => (n === 1 ? one : many);

const TEXT = {
  es: {
    head: 'Tu día, en orden:', empty: 'Hoy no tienes nada anotado; puedes pedirme que apunte algo.',
    emptyOther: 'Ese día no tienes nada anotado; puedes pedirme que apunte algo.',
    task: 'Pendiente', untitled: 'Sin título',
    clash: (a, b) => `⚠ ${a} y ${b} se encima`,
    left: (n) => pl(n, 'y 1 pendiente no cabe hoy', `y ${n} pendientes no caben hoy`),
    more: (n) => `… y ${n} más`,
    count: (n) => pl(n, 'Tienes 1 cosa hoy', `Tienes ${n} cosas hoy`),
    first: (t, tm) => `la primera es ${t} a las ${tm}`,
    clashSp: (a, b) => `Hay un choque entre ${a} y ${b}.`,
    emptySp: 'Hoy no tienes nada anotado.',
    leftSp: (n) => pl(n, 'Tienes 1 pendiente que no cabe hoy.', `Tienes ${n} pendientes que no caben hoy.`),
  },
  en: {
    head: 'Your day, in order:', empty: 'You have nothing noted for today; you can ask me to add something.',
    emptyOther: 'You have nothing noted for that day; you can ask me to add something.',
    task: 'To do', untitled: 'Untitled',
    clash: (a, b) => `⚠ ${a} and ${b} overlap`,
    left: (n) => pl(n, 'and 1 to-do does not fit today', `and ${n} to-dos do not fit today`),
    more: (n) => `… and ${n} more`,
    count: (n) => pl(n, 'You have 1 thing today', `You have ${n} things today`),
    first: (t, tm) => `the first is ${t} at ${tm}`,
    clashSp: (a, b) => `There is a clash between ${a} and ${b}.`,
    emptySp: 'You have nothing noted for today.',
    leftSp: (n) => pl(n, 'You have 1 to-do that does not fit today.', `You have ${n} to-dos that do not fit today.`),
  },
  fr: {
    head: 'Ta journée, dans l’ordre :', empty: "Tu n'as rien noté pour aujourd'hui ; tu peux me demander d'ajouter quelque chose.",
    emptyOther: "Tu n'as rien noté pour ce jour-là ; tu peux me demander d'ajouter quelque chose.",
    task: 'À faire', untitled: 'Sans titre',
    clash: (a, b) => `⚠ ${a} et ${b} se chevauchent`,
    left: (n) => pl(n, 'et 1 tâche ne tient pas aujourd’hui', `et ${n} tâches ne tiennent pas aujourd’hui`),
    more: (n) => `… et ${n} de plus`,
    count: (n) => pl(n, "Tu as 1 chose aujourd'hui", `Tu as ${n} choses aujourd'hui`),
    first: (t, tm) => `la première est ${t} à ${tm}`,
    clashSp: (a, b) => `Il y a un chevauchement entre ${a} et ${b}.`,
    emptySp: "Tu n'as rien noté pour aujourd'hui.",
    leftSp: (n) => pl(n, "Tu as 1 tâche qui ne tient pas aujourd'hui.", `Tu as ${n} tâches qui ne tiennent pas aujourd'hui.`),
  },
  pt: {
    head: 'Seu dia, em ordem:', empty: 'Hoje você não tem nada anotado; pode me pedir para anotar algo.',
    emptyOther: 'Nesse dia você não tem nada anotado; pode me pedir para anotar algo.',
    task: 'Pendente', untitled: 'Sem título',
    clash: (a, b) => `⚠ ${a} e ${b} se sobrepõem`,
    left: (n) => pl(n, 'e 1 pendente não cabe hoje', `e ${n} pendentes não cabem hoje`),
    more: (n) => `… e mais ${n}`,
    count: (n) => pl(n, 'Você tem 1 coisa hoje', `Você tem ${n} coisas hoje`),
    first: (t, tm) => `a primeira é ${t} às ${tm}`,
    clashSp: (a, b) => `Há um choque entre ${a} e ${b}.`,
    emptySp: 'Hoje você não tem nada anotado.',
    leftSp: (n) => pl(n, 'Você tem 1 pendente que não cabe hoje.', `Você tem ${n} pendentes que não cabem hoje.`),
  },
  ru: {
    head: 'Твой день по порядку:', empty: 'На сегодня ничего не записано; можешь попросить меня что-нибудь добавить.',
    emptyOther: 'На этот день ничего не записано; можешь попросить меня что-нибудь добавить.',
    task: 'Дело', untitled: 'Без названия',
    clash: (a, b) => `⚠ ${a} и ${b} накладываются`,
    left: (n) => `и ещё ${n} дел(а) не влезают сегодня`,
    more: (n) => `… и ещё ${n}`,
    count: (n) => `Сегодня запланировано: ${n}`,
    first: (t, tm) => `первое — ${t} в ${tm}`,
    clashSp: (a, b) => `Есть накладка: ${a} и ${b}.`,
    emptySp: 'На сегодня ничего не записано.',
    leftSp: (n) => `${n} дел(а) не влезают сегодня.`,
  },
  vi: {
    head: 'Ngày của bạn, theo thứ tự:', empty: 'Hôm nay bạn chưa ghi gì; bạn có thể nhờ tôi ghi thêm.',
    emptyOther: 'Ngày đó bạn chưa ghi gì; bạn có thể nhờ tôi ghi thêm.',
    task: 'Việc cần làm', untitled: 'Không có tiêu đề',
    clash: (a, b) => `⚠ ${a} và ${b} trùng giờ`,
    left: (n) => `và ${n} việc nữa không vừa hôm nay`,
    more: (n) => `… và ${n} mục nữa`,
    count: (n) => `Hôm nay có ${n} việc`,
    first: (t, tm) => `việc đầu tiên là ${t} lúc ${tm}`,
    clashSp: (a, b) => `Có trùng giờ giữa ${a} và ${b}.`,
    emptySp: 'Hôm nay bạn chưa ghi gì.',
    leftSp: (n) => `Có ${n} việc không vừa hôm nay.`,
  },
  ja: {
    head: '今日の予定（順番どおり）:', empty: '今日は何も予定がありません。追加したいことがあれば言ってね。',
    emptyOther: 'その日は何も予定がありません。追加したいことがあれば言ってね。',
    task: 'タスク', untitled: '無題',
    clash: (a, b) => `⚠ ${a}と${b}が重なっています`,
    left: (n) => `今日に入らないタスクが${n}件あります`,
    more: (n) => `ほか${n}件`,
    count: (n) => `今日は${n}件あります`,
    first: (t, tm) => `最初は${tm}の${t}です`,
    clashSp: (a, b) => `${a}と${b}が重なっています。`,
    emptySp: '今日は何も予定がありません。',
    leftSp: (n) => `今日に入らないタスクが${n}件あります。`,
  },
  de: {
    head: 'Dein Tag, in Reihenfolge:', empty: 'Für heute ist nichts eingetragen; du kannst mich bitten, etwas einzutragen.',
    emptyOther: 'Für diesen Tag ist nichts eingetragen; du kannst mich bitten, etwas einzutragen.',
    task: 'Aufgabe', untitled: 'Ohne Titel',
    clash: (a, b) => `⚠ ${a} und ${b} überschneiden sich`,
    left: (n) => pl(n, 'und 1 Aufgabe passt heute nicht mehr', `und ${n} Aufgaben passen heute nicht mehr`),
    more: (n) => `… und ${n} weitere`,
    count: (n) => pl(n, 'Du hast heute 1 Sache', `Du hast heute ${n} Sachen`),
    first: (t, tm) => `als Erstes: ${t} um ${tm}`,
    clashSp: (a, b) => `Es gibt eine Überschneidung: ${a} und ${b}.`,
    emptySp: 'Für heute ist nichts eingetragen.',
    leftSp: (n) => pl(n, 'Eine Aufgabe passt heute nicht.', `${n} Aufgaben passen heute nicht.`),
  },
  it: {
    head: 'La tua giornata, in ordine:', empty: 'Oggi non hai niente in programma; puoi chiedermi di segnare qualcosa.',
    emptyOther: 'Quel giorno non hai niente in programma; puoi chiedermi di segnare qualcosa.',
    task: 'Da fare', untitled: 'Senza titolo',
    clash: (a, b) => `⚠ ${a} e ${b} si sovrappongono`,
    left: (n) => pl(n, 'e 1 cosa da fare non entra oggi', `e ${n} cose da fare non entrano oggi`),
    more: (n) => `… e altre ${n}`,
    count: (n) => pl(n, 'Oggi hai 1 cosa', `Oggi hai ${n} cose`),
    first: (t, tm) => `la prima è ${t} alle ${tm}`,
    clashSp: (a, b) => `C'è una sovrapposizione tra ${a} e ${b}.`,
    emptySp: 'Oggi non hai niente in programma.',
    leftSp: (n) => pl(n, '1 cosa da fare non entra oggi.', `${n} cose da fare non entrano oggi.`),
  },
};
const tr = (lang) => TEXT[String(lang || 'en').slice(0, 2).toLowerCase()] || TEXT.en;

function fmtTime(ms, locale, lang, extra = {}) {
  const o = { hour: 'numeric', minute: '2-digit', ...extra };
  try { return new Intl.DateTimeFormat(locale || lang || 'en', o).format(new Date(ms)); }
  catch { return new Intl.DateTimeFormat('en', o).format(new Date(ms)); }
}
// Para decirlo: «a las 9», «9:30» (24 h, sin «a. m.», que suena raro en voz).
const spoken = (ms) => { const d = new Date(ms); return d.getMinutes() ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : String(d.getHours()); };

const nameOf = (b, T) => b.title || T.untitled;

function lineOf(b, T, locale, lang) {
  if (b.kind === 'reminder') return `⏰ ${fmtTime(b.start, locale, lang)} · ${nameOf(b, T)}`;
  const range = `${fmtTime(b.start, locale, lang)} – ${fmtTime(b.end, locale, lang)}`;
  if (b.kind === 'task') return `→ ${range} · ${T.task}: ${b.title}`;
  return `${range} · ${nameOf(b, T)}`;
}

/** Texto para el chat: encabezado, una línea por bloque, choques, pendientes que no caben (máx. 14 líneas). */
export function planLines(lang, locale, p, { today = true } = {}) {
  const T = tr(lang);
  const items = (p?.blocks || []).filter((b) => b.kind !== 'free');
  const left = (p?.left || []).length;
  if (!items.length) return left ? T.leftSp(left) : (today ? T.empty : T.emptyOther);
  const lines = [T.head, ...items.map((b) => lineOf(b, T, locale, lang))];
  for (const [a, b] of p.clashes || []) lines.push(T.clash(nameOf(a, T), nameOf(b, T)));
  if (left) lines.push(T.left(left));
  if (lines.length > LINE_MAX) {
    const dropped = lines.length - (LINE_MAX - 1);
    lines.length = LINE_MAX - 1;
    lines.push(T.more(dropped));
  }
  return lines.join('\n');
}

/** Una frase para decir en voz: cuántas cosas, la primera, y un choque si lo hay. */
export function planSpeech(lang, locale, p) {
  const T = tr(lang);
  const items = (p?.blocks || []).filter((b) => b.kind !== 'free');
  const left = (p?.left || []).length;
  if (!items.length) return left ? T.leftSp(left) : T.emptySp;
  const out = [`${T.count(items.length)}; ${T.first(nameOf(items[0], T), spoken(items[0].start))}.`];
  const [a, b] = (p.clashes || [])[0] || [];
  if (a && b) out.push(T.clashSp(nameOf(a, T), nameOf(b, T)));
  return out.join(' ');
}
