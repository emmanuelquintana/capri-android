// «Capri, seguir mis paquetes» (1.18): the pure part (no DOM, no host). The shipping notices that already arrive on the
// phone become a short status list, kept on the device only: never the tracking number, never a bank's notice.
// parcels.js does the host side. Nothing here sends anything anywhere.

import { BANKY, scrub } from './missed-core.js';

/** Asks about parcels, in the 9 languages. Must not catch «qué me perdí», «qué hora es» or «pon música». */
export const PARCEL_ASK = /qu[eé] paquetes me llegan|llega (?:algo|alg[uú]n (?:paquete|pedido)) hoy|d[oó]nde est[aá] mi (?:paquete|pedido|env[ií]o)|c[oó]mo van mis env[ií]os|\bmis paquetes\b|where is my (?:package|parcel|order)|what (?:packages|parcels) are coming|anything arriving today|onde est[aá] (?:meu|minha) (?:pacote|encomenda)|o que (?:est[aá] )?chegando|quels? colis|o[uù] (?:est|sont) mes? (?:colis|paquets?)|wo ist mein (?:paket|bestellung)|welche pakete kommen|dov['’]?è (?:il mio|la mia) (?:pacco|ordine)|cosa arriva oggi|где (?:мой|моя|мои) (?:заказ|посылк)|какие посылки|h[aà]ng c[uủ]a (?:m[iì]nh|t[oô]i) (?:ở đâu|đâu)|荷物はどこ|今日届く/iu;

/** Carriers and shops, by a segment of the app's package name (com.fedex.ida.android → fedex). Mirrors ParcelApps.kt. */
const SHIP_SEGMENTS = new Set(['dhl', 'fedex', 'ups', 'estafeta', 'correos', 'usps', 'aliexpress', 'temu', 'shein', '17track', 'cainiao', 'shopee', 'redpack', 'paquetexpress', 'mercadolibre', 'mshop', 'shopping']);
/** Mail and chat apps: their notices count only when the words talk about a shipment. */
const TALK_SEGMENTS = new Set(['gm', 'gmail', 'outlook', 'mail', 'whatsapp', 'telegram', 'messaging', 'messenger', 'yahoo', 'proton']);
/** Words that talk about a shipment, in the 9 languages. Mirrors ParcelApps.kt. */
export const SHIP_WORDS = /env[ií]o|paquete|pedido|entrega|rastreo|gu[ií]a de|tracking|shipped|shipment|out for delivery|delivered|package|parcel|your order|colis|livraison|paket|lieferung|pacco|consegna|encomenda|посылк|доставк|đơn hàng|荷物|配達|a reparto|llega hoy|sale hoy/iu;
const CARRIER = /\b(DHL|FedEx|UPS|Estafeta|Correos|USPS|Amazon|Mercado ?Libre|AliExpress|Temu|Shein|Shopee|Cainiao|Redpack|Paquetexpress)\b/i;

// status, the first that matches wins (a delivered word beats a shipped one)
const STATUS = [
  ['delivered', /entregad[oa]|entreg[oó] |delivered|livr[ée]|consegnat|zugestellt|geliefert|доставлен|đã giao|配達済|届きました/iu],
  ['problem', /intento fallido|failed (?:delivery|attempt)|problem(?:a)? (?:con|with)|address problem|wrong address|direcci[oó]n incorrecta|retenid[oa]|held at|no pudimos entregar|devuelt|returned|retour|fehlgeschlagen|не удалось|thất bại|問題/iu],
  ['delayed', /retras|delay|demora|verz[oö]gert|retard|ritard|задерж|trễ|遅延/iu],
  ['out', /a reparto|en reparto|sale hoy|out for delivery|on the way today|livraison aujourd|unterwegs zur zustellung|in consegna|saiu para entrega|в доставке|đang giao|派送中|配達中/iu],
  ['shipped', /enviad|despachad|shipped|dispatched|expédi|versand|spedit|despach|отправлен|đã gửi|発送|en camino|on its way|on the way|in transit|en tránsito|unterwegs|in arrivo/iu],
  ['ordered', /pedido (?:confirmad|recibid)|order (?:confirmed|placed)|bestellung|commande|ordine|заказ|đặt hàng|注文/iu],
];

/** Scrubbed, and no token that carries 6 or more digits (a tracking number). */
function clean(s) {
  return scrub(s).replace(/[A-Za-z0-9]*\d{6,}[A-Za-z0-9]*/g, '#').trim();
}

/** A short stable id for a tracking number: the number itself is never kept. */
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

const segmentsOf = (pkg) => String(pkg || '').toLowerCase().split('.');

/** Is this notice about a parcel at all? n = { app, pkg, title, text, category }. Banks never; promos never. */
export function looksLikeParcel(n) {
  if (!n) return false;
  const cat = String(n.category || '').toLowerCase();
  if (cat === 'promo' || cat === 'recommendation') return false;
  if (BANKY.test(`${n.app || ''} ${n.title || ''}`)) return false;
  const blob = `${n.title || ''} ${n.text || ''}`;
  const segs = segmentsOf(n.pkg);
  if (segs.some((s) => SHIP_SEGMENTS.has(s))) return true;
  return SHIP_WORDS.test(blob) && segs.some((s) => TALK_SEGMENTS.has(s));
}

/** { key, carrier, item, status, eta, at } for one notice, or null when its words say no status. */
export function parse(n, now = Date.now()) {
  const blob = `${n.title || ''} ${n.text || ''}`;
  const hit = STATUS.find(([, re]) => re.test(blob));
  if (!hit) return null;
  const status = hit[0];
  const detected = blob.match(CARRIER)?.[1] || '';
  const carrier = clean(detected || n.app || '').slice(0, 30);
  const item = clean(n.title || '').slice(0, 40);
  const eta = /hoy|today|heute|aujourd|oggi|hoje|сегодня|hôm nay|今日/iu.test(blob) ? 'today'
    : /ma[ñn]ana|tomorrow|demain|domani|amanh|morgen|завтра|ngày mai|明日/iu.test(blob) ? 'tomorrow' : '';
  const token = blob.match(/\b[A-Z0-9]{8,30}\b/gi)?.find((t) => (t.match(/\d/g) || []).length >= 6);
  const key = token ? `trk${hash(token.toUpperCase())}` : `${carrier}|${item}`.toLowerCase();
  return { key, carrier, item: item === '#' ? '' : item, status, eta, at: Number(n.at) || now };
}

const RANK = { ordered: 0, shipped: 1, out: 2, delayed: 3, problem: 3, delivered: 4 };
const DAY = 24 * 3600e3;

/**
 * Merges one parsed notice into the list (by key). The status only moves forward; delivered replaces anything;
 * a delayed or problem one can be resolved by out or shipped. Drops delivered older than 2 days, anything older than
 * 21 days, keeps 30 at most. Returns a new array; with parsed = null it only prunes.
 */
export function merge(list, parsed, now = Date.now()) {
  const out = (Array.isArray(list) ? list : []).map((p) => ({ ...p }));
  if (parsed) {
    const i = out.findIndex((p) => p.key === parsed.key);
    if (i < 0) out.push({ ...parsed });
    else {
      const old = out[i];
      const resolved = (old.status === 'delayed' || old.status === 'problem') && (parsed.status === 'out' || parsed.status === 'shipped');
      const moves = parsed.status === 'delivered' || RANK[parsed.status] > RANK[old.status] || resolved;
      out[i] = {
        ...old,
        status: moves ? parsed.status : old.status,
        eta: parsed.eta || old.eta,
        carrier: old.carrier || parsed.carrier,
        item: old.item || parsed.item,
        at: Math.max(old.at || 0, parsed.at || 0),
      };
    }
  }
  return out
    .filter((p) => now - (p.at || 0) <= 21 * DAY)
    .filter((p) => p.status !== 'delivered' || now - (p.at || 0) <= 2 * DAY)
    .sort((a, b) => (a.at || 0) - (b.at || 0))
    .slice(-30);
}

/** Not delivered yet. */
export const coming = (list) => (Array.isArray(list) ? list : []).filter((p) => p.status !== 'delivered');

/** Arrives today: out for delivery, or the words said today. */
export const today = (list) => coming(list).filter((p) => p.status === 'out' || p.eta === 'today');

/** Should she say it out loud now? Once: when it becomes out for delivery, a problem, or shipped for today. */
export function shouldAnnounce(parsed, prev) {
  if (!parsed) return false;
  if (parsed.status === 'problem') return !(prev && prev.status === 'problem');
  if (parsed.status === 'out') return !(prev && prev.status === 'out');
  if (parsed.status === 'shipped' && parsed.eta === 'today') return !(prev && prev.status === 'shipped' && prev.eta === 'today');
  return false;
}

const L = {
  es: { none: 'No veo envíos en camino.', today: 'Hoy llega: {what}.', rest: 'En camino: {n} más.', done: 'Entregado hace poco: {n}.', attn: 'Ojo con {what}.', parcel: 'un paquete', and: 'y' },
  en: { none: 'I don’t see parcels on the way.', today: 'Arrives today: {what}.', rest: 'On the way: {n} more.', done: 'Delivered recently: {n}.', attn: 'Watch out for {what}.', parcel: 'a parcel', and: 'and' },
  pt: { none: 'Não vejo encomendas a caminho.', today: 'Chega hoje: {what}.', rest: 'A caminho: mais {n}.', done: 'Entregue há pouco: {n}.', attn: 'Atenção: {what}.', parcel: 'um pacote', and: 'e' },
  fr: { none: 'Je ne vois pas de colis en route.', today: 'Arrive aujourd’hui : {what}.', rest: 'En route : {n} de plus.', done: 'Livré récemment : {n}.', attn: 'Attention : {what}.', parcel: 'un colis', and: 'et' },
  ru: { none: 'Посылок в пути не вижу.', today: 'Сегодня придёт: {what}.', rest: 'В пути: ещё {n}.', done: 'Недавно доставлено: {n}.', attn: 'Внимание: {what}.', parcel: 'посылка', and: 'и' },
  vi: { none: 'Mình không thấy gói hàng nào đang đến.', today: 'Hôm nay đến: {what}.', rest: 'Đang đến: thêm {n}.', done: 'Mới giao xong: {n}.', attn: 'Chú ý: {what}.', parcel: 'một gói hàng', and: 'và' },
  ja: { none: '届く荷物は見当たらないよ。', today: '今日届くよ：{what}。', rest: '配送中がほかに{n}件。', done: '最近届いたのが{n}件。', attn: '{what}は注意だよ。', parcel: '荷物', and: '、' },
  de: { none: 'Ich sehe keine Pakete unterwegs.', today: 'Heute kommt: {what}.', rest: 'Unterwegs: {n} weitere.', done: 'Kürzlich zugestellt: {n}.', attn: 'Achtung: {what}.', parcel: 'ein Paket', and: 'und' },
  it: { none: 'Non vedo pacchi in arrivo.', today: 'Arriva oggi: {what}.', rest: 'In viaggio: altri {n}.', done: 'Consegnati di recente: {n}.', attn: 'Attenzione: {what}.', parcel: 'un pacco', and: 'e' },
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const join = (parts, and) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}` : parts[0] || '');

/** One parcel's name: «Zapatos (DHL)», «DHL», or «un paquete». */
const what = (p, t) => (p.item ? (p.carrier ? `${p.item} (${p.carrier})` : p.item) : (p.carrier || t.parcel));

/** The status, written here, no AI. Max about 4 short sentences. */
export function summary(list, lang = 'es', now = Date.now()) {
  const t = L[lang] || L.en;
  const live = coming(merge(list, null, now));
  if (!live.length) return t.none;
  const todays = today(live);
  const attn = live.filter((p) => p.status === 'delayed' || p.status === 'problem');
  const rest = live.length - todays.length - attn.length;
  const done = (Array.isArray(list) ? list : []).filter((p) => p.status === 'delivered' && now - (p.at || 0) <= 2 * DAY).length;
  const parts = [];
  if (todays.length) parts.push(fill(t.today, { what: join(todays.map((p) => what(p, t)), t.and) }));
  if (attn.length) parts.push(fill(t.attn, { what: join(attn.map((p) => what(p, t)), t.and) }));
  if (rest > 0) parts.push(fill(t.rest, { n: rest }));
  if (done > 0) parts.push(fill(t.done, { n: done }));
  return parts.join(' ') || t.none;
}
