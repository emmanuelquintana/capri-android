// «Capri, ¿qué me perdí?» (1.17, Emma): the notices that arrived while you played, studied or slept, summed up, with
// the ones that matter first. Optional and off until you turn it on in Ajustes › Notificaciones. The summary is written
// on the phone (missed-core.js). Only if you ALSO turn on «Que una IA lo redacte» does a cleaned copy (app, who, a short
// text without long numbers) go to the AI you already use. Banks are never kept (CapriNotifications.kt + BANKY).

import { call, on } from './native.js';
import { MISSED_ASK, usable, localSummary, aiMessages, shouldOffer } from './missed-core.js';

const LINES = {
  es: { nosys: 'En este sistema no puedo ver los avisos de otras apps (solo Windows, Linux y Android lo permiten).', off: 'Eso lo puedo hacer, pero lo tienes apagado: actívalo en Ajustes › Notificaciones › «¿Qué me perdí?».', noaccess: 'Necesito el acceso a las notificaciones (Ajustes › Notificaciones) para ver qué llegó.', offer: '¿Quieres que te cuente lo que llegó mientras no estabas? Dime «qué me perdí».' },
  en: { nosys: 'On this system I can’t see other apps’ notices (only Windows, Linux and Android allow it).', off: 'I can do that, but it’s off: turn it on in Settings › Notifications › “What did I miss?”.', noaccess: 'I need notification access (Settings › Notifications) to see what came in.', offer: 'Want me to tell you what came in while you were away? Say “what did I miss”.' },
  pt: { nosys: 'Neste sistema não consigo ver os avisos de outros apps (só Windows, Linux e Android permitem).', off: 'Eu posso, mas está desligado: ative em Ajustes › Notificações › «O que perdi?».', noaccess: 'Preciso do acesso às notificações (Ajustes › Notificações) para ver o que chegou.', offer: 'Quer que eu conte o que chegou enquanto você estava fora? Diga «o que perdi».' },
  fr: { nosys: 'Sur ce système je ne peux pas voir les notifications des autres applis (seuls Windows, Linux et Android le permettent).', off: 'Je peux, mais c’est désactivé : active-le dans Réglages › Notifications › « Qu’ai-je raté ? ».', noaccess: 'J’ai besoin de l’accès aux notifications (Réglages › Notifications).', offer: 'Je te raconte ce qui est arrivé pendant ton absence ? Dis « qu’ai-je raté ».' },
  ru: { nosys: 'В этой системе я не вижу уведомления других приложений (это возможно только в Windows, Linux и Android).', off: 'Могу, но это выключено: включи в Настройки › Уведомления › «Что я пропустил?».', noaccess: 'Нужен доступ к уведомлениям (Настройки › Уведомления).', offer: 'Рассказать, что пришло, пока тебя не было? Скажи «что я пропустил».' },
  vi: { nosys: 'Trên hệ thống này mình không xem được thông báo của app khác (chỉ Windows, Linux và Android cho phép).', off: 'Mình làm được, nhưng đang tắt: bật ở Cài đặt › Thông báo › «Mình đã bỏ lỡ gì?».', noaccess: 'Mình cần quyền truy cập thông báo (Cài đặt › Thông báo).', offer: 'Muốn mình kể những gì đến khi bạn vắng không? Hãy nói «mình đã bỏ lỡ gì».' },
  ja: { nosys: 'このシステムでは他のアプリの通知は見られないよ（Windows、Linux、Androidだけ可能）。', off: 'できるけど今はオフだよ。設定›通知›「何を見逃した？」でオンにしてね。', noaccess: '通知へのアクセスが必要だよ（設定›通知）。', offer: '離れてる間に来た通知を教えようか？「何を見逃した？」と言ってね。' },
  de: { nosys: 'Auf diesem System sehe ich die Meldungen anderer Apps nicht (nur Windows, Linux und Android erlauben das).', off: 'Kann ich, aber es ist aus: Schalte es in Einstellungen › Benachrichtigungen › „Was habe ich verpasst?“ ein.', noaccess: 'Ich brauche Zugriff auf Benachrichtigungen (Einstellungen › Benachrichtigungen).', offer: 'Soll ich dir sagen, was reinkam, während du weg warst? Sag „was habe ich verpasst“.' },
  it: { nosys: 'Su questo sistema non posso vedere le notifiche di altre app (solo Windows, Linux e Android lo permettono).', off: 'Posso, ma è spento: attivalo in Impostazioni › Notifiche › «Cosa mi sono persa?».', noaccess: 'Mi serve l’accesso alle notifiche (Impostazioni › Notifiche).', offer: 'Vuoi che ti dica cosa è arrivato mentre non c’eri? Di’ «cosa mi sono perso».' },
};

export function missedMode({ lang }) {
  const t = () => LINES[lang()] || LINES.en;
  let since = Date.now(); // the summary covers what came after you last asked (or since the app started)
  let awaySince = 0;

  const say = (line, face = 'calm', hold = 14000) => window.dev?.panel?.say({ kind: 'info', face, line, hold });

  async function state() {
    return call('missed:state').catch(() => ({ on: false, ai: false, allowed: false }));
  }

  async function aiWrite(list, local) {
    try {
      const res = await window.host?.chatSend?.({ id: `missed${Date.now()}`, messages: aiMessages(list, lang()) });
      const text = res?.ok ? String(res.text || '').trim() : '';
      return text.length > 10 ? text.slice(0, 600) : local;
    } catch { return local; }
  }

  /** Builds and shows the summary. Returns the line. */
  async function summarize() {
    const s = await state();
    if (s.supported === false) return t().nosys; // the PC's Mac: its system gives no way to read other apps' notices
    if (!s.on) return t().off;
    if (!s.allowed) return t().noaccess;
    const raw = await call('missed:get', { since }).catch(() => []);
    const list = usable(raw, { since });
    const local = localSummary(list, lang());
    let line = local.line;
    if (s.ai && list.length >= 2) line = await aiWrite(list, local.line); // only with «Que una IA lo redacte»
    since = Date.now();
    call('missed:clear').catch(() => {});
    return line;
  }

  /** You came back from a game, the exam or sleep: she offers (never reads on her own what you didn't ask for). */
  async function back(kind) {
    const s = await state();
    if (!s.on || !s.allowed) { awaySince = 0; return; }
    const awayMs = awaySince ? Date.now() - awaySince : 0;
    awaySince = 0;
    const raw = await call('missed:get', { since }).catch(() => []);
    if (shouldOffer({ awayMs, count: usable(raw, { since }).length })) say(t().offer, 'look', 9000);
  }

  window.addEventListener('capri:away', () => { awaySince = Date.now(); });
  window.addEventListener('capri:activity-end', (e) => { back(e.detail?.kind || ''); });
  on('missed:offer', (p) => { awaySince = awaySince || Date.now() - (Number(p?.ms) || 0); back(p?.kind || 'game'); });

  return {
    /** "¿qué me perdí?" -> { line, face, later } or null; the callers wait for `later` (the summary) and say that. */
    ask(text) {
      if (!MISSED_ASK.test(text)) return null;
      return { line: '…', face: 'look', later: summarize() };
    },
  };
}
