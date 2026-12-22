// «Capri, ¿qué me perdí?» (1.17): the pure part (no DOM, no host). Given the notices that came while you were away
// (a game, study mode, sleep), it says which ones matter and writes the summary on the device. Nothing here sends
// anything anywhere: missed.js decides whether an AI may see a cleaned copy (only if the person turned that on).

export const MISSED_ASK = /qu[eé] me perd[ií]|qu[eé] pas[oó] mientras|res[uú]me(?:me)? (?:mis |las )?(?:notificaciones|avisos)|(?:tengo|hay) (?:algo|avisos|notificaciones) (?:nuevo|nuevas|importante)|what did i miss|catch me up|summari[sz]e (?:my )?notifications|anything (?:new|important) (?:i missed|while i)|o que (?:eu )?perdi|resum(?:e|a) (?:minhas )?notifica[cç][õo]es|qu['’]ai-je (?:rat[ée]|manqu[ée])|r[ée]sume(?:-moi)? (?:mes )?notifications|was habe ich verpasst|fasse (?:meine )?(?:benachrichtigungen|meldungen) zusammen|cosa mi sono perso|riassumi (?:le )?(?:mie )?notifiche|что я пропустил|что мне пришло|t[ôo]i ?(?:đã )?b[ỏo] l[ỡo] g[ìi]|私が見逃した|何か通知/iu;

// words that make a notice matter / not matter, whatever app sent it
const URGENT = /urgente|importante|urgent|asap|llam(?:ada|ó)|missed call|llamada perdida|c[oó]digo|code|pedido|entrega|delivery|livraison|lieferung|consegna|reuni[oó]n|meeting|cita|appointment|vence|vencimiento|due|pago|payment|alarma|alarm|recordatorio|reminder|t[ée]l[ée]phone|срочно|緊急|khẩn/iu;
const NOISE = /oferta|promo|descuento|cup[oó]n|% ?(?:off|dto)|sale\b|deal|sorteo|gana |win |nuevo (?:video|episodio)|new (?:video|episode)|suscr|subscribe|recomend|recommend|te puede interesar/iu;
const HIGH_CATEGORIES = new Set(['msg', 'call', 'email', 'event', 'alarm', 'reminder', 'missed_call']);
const LOW_CATEGORIES = new Set(['promo', 'recommendation', 'social', 'progress', 'status', 'service', 'sys']);

/** A person's name or app title that looks like a bank/payment is never summarized (the app side already drops them). */
export const BANKY = /\b(nu|banco|bank|banca|banque|банк|nubank|bbva|santander|banorte|banamex|paypal|mercado ?pago|revolut|nequi|yape|spei|tarjeta|card)\b/iu;

/** Strips what a stranger must never see: long numbers (codes, cards) and e-mail addresses. */
export function scrub(text) {
  return String(text || '').replace(/\b\d{4,}\b/g, '#').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '@').replace(/\s+/g, ' ').trim();
}

/** { level: 'high' | 'normal' | 'low' } for one notice { app, title, text, category }. */
export function rate(n) {
  const cat = String(n.category || '').toLowerCase();
  const blob = `${n.title || ''} ${n.text || ''}`;
  if (HIGH_CATEGORIES.has(cat) || URGENT.test(blob)) return 'high';
  if (LOW_CATEGORIES.has(cat) || NOISE.test(blob)) return 'low';
  return 'normal';
}

/** Drops notices a bank could have sent, anything blank, and the very old ones; newest last. */
export function usable(list, { now = Date.now(), since = 0, maxAgeMs = 12 * 3600e3 } = {}) {
  return (Array.isArray(list) ? list : [])
    .filter((n) => n && (n.title || n.text || n.app) && !BANKY.test(`${n.app || ''} ${n.title || ''}`))
    .filter((n) => (n.at || 0) >= Math.max(since, now - maxAgeMs))
    .sort((a, b) => (a.at || 0) - (b.at || 0));
}

/** Groups by app: [{ app, items: [...], level }] with the app's highest level, important first, then by count. */
export function group(list) {
  const by = new Map();
  for (const n of list) {
    const key = n.app || n.pkg || '?';
    if (!by.has(key)) by.set(key, { app: key, items: [], level: 'low' });
    const g = by.get(key);
    const lv = n.level || rate(n);
    g.items.push({ ...n, level: lv });
    if (lv === 'high' || (lv === 'normal' && g.level === 'low')) g.level = lv;
  }
  const order = { high: 0, normal: 1, low: 2 };
  return [...by.values()].sort((a, b) => order[a.level] - order[b.level] || b.items.length - a.items.length);
}

const L = {
  es: { none: 'No te perdiste nada, todo tranquilo.', head: 'Te perdiste {n} avisos.', one: 'Te perdiste 1 aviso.', imp: 'Lo que sí importa:', rest: 'Lo demás son {m} avisos de {apps}.', noimp: 'Nada urgente.', from: '{app}: {what}', more: 'y {k} más', in: 'en', and: 'y' },
  en: { none: 'You didn’t miss anything, all quiet.', head: 'You missed {n} notices.', one: 'You missed 1 notice.', imp: 'What does matter:', rest: 'The other {m} are from {apps}.', noimp: 'Nothing urgent.', from: '{app}: {what}', more: 'and {k} more', in: 'in', and: 'and' },
  pt: { none: 'Você não perdeu nada, tudo tranquilo.', head: 'Você perdeu {n} avisos.', one: 'Você perdeu 1 aviso.', imp: 'O que importa:', rest: 'Os outros {m} são de {apps}.', noimp: 'Nada urgente.', from: '{app}: {what}', more: 'e mais {k}', in: 'em', and: 'e' },
  fr: { none: 'Tu n’as rien raté, tout est calme.', head: 'Tu as raté {n} notifications.', one: 'Tu as raté 1 notification.', imp: 'Ce qui compte :', rest: 'Les {m} autres viennent de {apps}.', noimp: 'Rien d’urgent.', from: '{app} : {what}', more: 'et {k} de plus', in: 'dans', and: 'et' },
  ru: { none: 'Ты ничего не пропустил, всё тихо.', head: 'Ты пропустил уведомлений: {n}.', one: 'Ты пропустил 1 уведомление.', imp: 'Что важно:', rest: 'Остальные ({m}) — из {apps}.', noimp: 'Ничего срочного.', from: '{app}: {what}', more: 'и ещё {k}', in: 'в', and: 'и' },
  vi: { none: 'Bạn không bỏ lỡ gì cả, yên ắng lắm.', head: 'Bạn đã bỏ lỡ {n} thông báo.', one: 'Bạn đã bỏ lỡ 1 thông báo.', imp: 'Điều quan trọng:', rest: '{m} thông báo còn lại là từ {apps}.', noimp: 'Không có gì gấp.', from: '{app}: {what}', more: 'và {k} nữa', in: 'trong', and: 'và' },
  ja: { none: '見逃した通知はないよ。静かだった。', head: '見逃した通知が{n}件あるよ。', one: '見逃した通知が1件あるよ。', imp: '大事なもの：', rest: '残りの{m}件は{apps}からだよ。', noimp: '急ぎのものはないよ。', from: '{app}：{what}', more: 'ほか{k}件', in: '', and: '、' },
  de: { none: 'Du hast nichts verpasst, alles ruhig.', head: 'Du hast {n} Meldungen verpasst.', one: 'Du hast 1 Meldung verpasst.', imp: 'Wichtig ist:', rest: 'Die anderen {m} sind von {apps}.', noimp: 'Nichts Dringendes.', from: '{app}: {what}', more: 'und {k} weitere', in: 'in', and: 'und' },
  it: { none: 'Non ti sei perso niente, tutto tranquillo.', head: 'Ti sei perso {n} notifiche.', one: 'Ti sei perso 1 notifica.', imp: 'Quelle che contano:', rest: 'Le altre {m} sono di {apps}.', noimp: 'Niente di urgente.', from: '{app}: {what}', more: 'e altre {k}', in: 'in', and: 'e' },
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const join = (parts, and) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}` : parts[0] || '');

/** The summary, written here, no AI: { line, high: [notice], n }. */
export function localSummary(list, lang = 'es', { maxHigh = 4 } = {}) {
  const t = L[lang] || L.en;
  const groups = group(list);
  const n = list.length;
  if (!n) return { line: t.none, high: [], n: 0 };
  const high = groups.flatMap((g) => g.items.filter((i) => i.level === 'high'));
  const parts = [n === 1 ? t.one : fill(t.head, { n })];
  if (high.length) {
    const shown = high.slice(-maxHigh).reverse().map((i) => fill(t.from, { app: i.app, what: scrub(i.title || i.text).slice(0, 60) || '…' }));
    if (high.length > maxHigh) shown.push(fill(t.more, { k: high.length - maxHigh }));
    parts.push(`${t.imp} ${shown.join('; ')}.`);
  } else parts.push(t.noimp);
  const others = list.length - high.length;
  if (others > 0 && high.length) {
    const apps = groups.map((g) => g.app).filter((a) => !high.some((h) => h.app === a)).slice(0, 4);
    if (apps.length) parts.push(fill(t.rest, { m: others, apps: join(apps, t.and) }));
  } else if (others > 1 && !high.length) {
    parts.push(fill(t.rest, { m: others, apps: join(groups.map((g) => g.app).slice(0, 4), t.and) }));
  }
  return { line: parts.join(' '), high, n };
}

/** What an AI would receive, only when the person allowed it: app + who/title + a short scrubbed text. Never more. */
export function aiPayload(list, { max = 25 } = {}) {
  return list.slice(-max).map((n) => ({ app: n.app || '', title: scrub(n.title).slice(0, 60), text: scrub(n.text).slice(0, 100) }));
}

export function aiMessages(list, lang = 'es') {
  const rows = aiPayload(list).map((n, i) => `${i + 1}. ${n.app} — ${n.title}${n.text ? `: ${n.text}` : ''}`).join('\n');
  return [
    { role: 'system', content: `You summarize phone notifications for the user in language "${lang}". Be brief (max 4 short sentences), say what needs attention and what can wait. Never invent details. No lists, no markdown.` },
    { role: 'user', content: rows },
  ];
}

/** How long away counts: after this much time away (ms) she offers the summary, if there are at least 3 notices. */
export const OFFER_AFTER_MS = 5 * 60e3;
export const OFFER_MIN_NOTICES = 3;
export const shouldOffer = ({ awayMs, count }) => awayMs >= OFFER_AFTER_MS && count >= OFFER_MIN_NOTICES;
