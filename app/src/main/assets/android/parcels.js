// «Capri, seguir mis paquetes» (1.18): the shipping notices that already arrive on the phone, kept as a short status
// list (parcels-core.js). Optional and off until you turn it on in Ajustes › Notificaciones. The list lives on the
// phone (localStorage, no tracking number, no raw text) and nothing leaves it. Banks are never kept (CapriNotifications.kt).

import { call, on } from './native.js';
import { PARCEL_ASK, looksLikeParcel, parse, merge, summary, shouldAnnounce } from './parcels-core.js';

const KEY = 'capri.parcels';

const LINES = {
  es: { nosys: 'En este sistema no puedo ver los avisos de otras apps (solo Windows, Linux y Android lo permiten).', off: 'Eso lo puedo hacer, pero lo tienes apagado: actívalo en Ajustes › Notificaciones › «Seguir mis paquetes».', noaccess: 'Necesito el acceso a las notificaciones (Ajustes › Notificaciones) para ver tus envíos.', out: 'Tu paquete de {what} sale hoy a reparto.', problem: 'Hay un problema con tu paquete de {what}.' },
  en: { nosys: 'On this system I can’t see other apps’ notices (only Windows, Linux and Android allow it).', off: 'I can do that, but it’s off: turn it on in Settings › Notifications › “Follow my parcels”.', noaccess: 'I need notification access (Settings › Notifications) to see your shipments.', out: 'Your parcel from {what} goes out for delivery today.', problem: 'There is a problem with your parcel from {what}.' },
  pt: { nosys: 'Neste sistema não consigo ver os avisos de outros apps (só Windows, Linux e Android permitem).', off: 'Eu posso, mas está desligado: ative em Ajustes › Notificações › «Acompanhar meus pacotes».', noaccess: 'Preciso do acesso às notificações (Ajustes › Notificações) para ver suas encomendas.', out: 'Sua encomenda de {what} sai hoje para entrega.', problem: 'Há um problema com sua encomenda de {what}.' },
  fr: { nosys: 'Sur ce système je ne peux pas voir les notifications des autres applis (seuls Windows, Linux et Android le permettent).', off: 'Je peux, mais c’est désactivé : active-le dans Réglages › Notifications › « Suivre mes colis ».', noaccess: 'J’ai besoin de l’accès aux notifications (Réglages › Notifications) pour voir tes envois.', out: 'Ton colis de {what} part en livraison aujourd’hui.', problem: 'Il y a un problème avec ton colis de {what}.' },
  ru: { nosys: 'В этой системе я не вижу уведомления других приложений (это возможно только в Windows, Linux и Android).', off: 'Могу, но это выключено: включи в Настройки › Уведомления › «Следить за посылками».', noaccess: 'Нужен доступ к уведомлениям (Настройки › Уведомления), чтобы видеть отправления.', out: 'Посылка из {what} сегодня едет на доставку.', problem: 'С посылкой из {what} проблема.' },
  vi: { nosys: 'Trên hệ thống này mình không xem được thông báo của app khác (chỉ Windows, Linux và Android cho phép).', off: 'Mình làm được, nhưng đang tắt: bật ở Cài đặt › Thông báo › «Theo dõi bưu kiện của tôi».', noaccess: 'Mình cần quyền truy cập thông báo (Cài đặt › Thông báo) để xem các đơn hàng.', out: 'Gói hàng từ {what} hôm nay được giao.', problem: 'Gói hàng từ {what} đang có vấn đề.' },
  ja: { nosys: 'このシステムでは他のアプリの通知は見られないよ（Windows、Linux、Androidだけ可能）。', off: 'できるけど今はオフだよ。設定›通知›「荷物を追跡する」でオンにしてね。', noaccess: '荷物を見るには通知へのアクセスが必要だよ（設定›通知）。', out: '{what}からの荷物、今日配達に出たよ。', problem: '{what}からの荷物に問題があるよ。' },
  de: { nosys: 'Auf diesem System sehe ich die Meldungen anderer Apps nicht (nur Windows, Linux und Android erlauben das).', off: 'Kann ich, aber es ist aus: Schalte es in Einstellungen › Benachrichtigungen › „Meine Pakete verfolgen“ ein.', noaccess: 'Ich brauche Zugriff auf Benachrichtigungen (Einstellungen › Benachrichtigungen), um deine Sendungen zu sehen.', out: 'Dein Paket von {what} geht heute in die Zustellung.', problem: 'Mit deinem Paket von {what} gibt es ein Problem.' },
  it: { nosys: 'Su questo sistema non posso vedere le notifiche di altre app (solo Windows, Linux e Android lo permettono).', off: 'Posso, ma è spento: attivalo in Impostazioni › Notifiche › «Seguire i miei pacchi».', noaccess: 'Mi serve l’accesso alle notifiche (Impostazioni › Notifiche) per vedere le spedizioni.', out: 'Il tuo pacco di {what} esce oggi per la consegna.', problem: 'C’è un problema con il tuo pacco di {what}.' },
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function save(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full or blocked: the list just isn't kept */ }
}

export function parcelsMode({ lang }) {
  const t = () => LINES[lang()] || LINES.en;
  const say = (line, face = 'look', hold = 12000) => window.dev?.panel?.say({ kind: 'info', face, line, hold });

  async function state() {
    const s = await call('parcels:state').catch(() => null);
    // no Android bridge: a PC's own system (the desktop app) gives no way to read other apps' notices
    return s || { on: false, allowed: false, supported: !window.capriDesktop };
  }

  /** The answer to «¿qué paquetes me llegan?»: the status list, or why she can't say it. */
  async function answer() {
    const s = await state();
    if (s.supported === false) return t().nosys;
    if (!s.on) return t().off;
    if (!s.allowed) return t().noaccess;
    const now = Date.now();
    return summary(merge(load(), null, now), lang(), now);
  }

  // a notice that may be a parcel (Kotlin already dropped banks and hidden ones; looksLikeParcel decides the rest)
  on('parcel:notice', (n) => {
    if (!looksLikeParcel(n)) return;
    const now = Date.now();
    const p = parse(n, now);
    if (!p) return;
    const list = load();
    const prev = list.find((x) => x.key === p.key) || null;
    save(merge(list, p, now));
    if (!shouldAnnounce(p, prev)) return;
    const what = p.item || p.carrier || '';
    say(fill(t()[p.status === 'problem' ? 'problem' : 'out'], { what: what || '…' }));
  });

  return {
    /** "¿qué paquetes me llegan?" -> { line, face, later } or null; the callers wait for `later` (the answer). */
    ask(text) {
      if (!PARCEL_ASK.test(text)) return null;
      return { line: '…', face: 'look', later: answer() };
    },
  };
}
