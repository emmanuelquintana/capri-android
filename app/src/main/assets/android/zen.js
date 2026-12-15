// Modo Zen (Zen.kt): her focus mode. "Capri, modo zen" / "modo concentración" / "focus mode", with or without a
// time ("30 minutos", "2 horas"), and "apaga el modo zen". Off, nothing here runs. On, Zen.kt does the counting
// and sends her words back (the apps you chose, the end of the session); she says them in her bubble.

import { on, send } from './native.js';

const T = {
  es: { on: ['Modo zen. Yo cuido la pantalla contigo.', 'Listo, a concentrarse. Cuento lo que abras.', 'Modo zen encendido. Nada de distracciones, choom.'], off: ['Modo zen apagado. A ver cómo te fue.', 'Listo, apagado. Ahora te digo cómo te portaste.', 'Apagué el modo zen.'], ios: 'En iPhone no puedo ver tus apps, así que no cuento lo que abres.' },
  en: { on: ['Zen mode. I’ll keep watch on the screen with you.', 'Okay, let’s focus. I’m counting what you open.', 'Zen mode on. No distractions, choom.'], off: ['Zen mode off. Let’s see how you did.', 'Done, it’s off. Now I’ll tell you how you did.', 'Zen mode is off.'], ios: 'On iPhone I can’t see your apps, so I can’t count what you open.' },
  fr: { on: ['Mode zen. Je veille sur l’écran avec toi.', 'D’accord, on se concentre. Je compte ce que tu ouvres.', 'Mode zen activé. Pas de distractions, choom.'], off: ['Mode zen désactivé. Voyons comment ça s’est passé.', 'C’est fait, c’est éteint. Je te dis comment tu t’en es sorti·e.', 'Mode zen désactivé.'], ios: 'Sur iPhone je ne peux pas voir tes applis, donc je ne compte pas ce que tu ouvres.' },
  pt: { on: ['Modo zen. Eu cuido da tela com você.', 'Beleza, foco. Eu conto o que você abrir.', 'Modo zen ligado. Nada de distração, choom.'], off: ['Modo zen desligado. Vamos ver como foi.', 'Pronto, desligado. Agora te conto como você foi.', 'Modo zen desligado.'], ios: 'No iPhone não consigo ver seus apps, então não conto o que você abre.' },
  ru: { on: ['Дзен-режим. Я присмотрю за экраном вместе с тобой.', 'Ладно, сосредоточимся. Я считаю, что ты открываешь.', 'Дзен-режим включён. Никаких отвлечений, чумба.'], off: ['Дзен-режим выключен. Посмотрим, как прошло.', 'Готово, выключила. Сейчас скажу, как ты справился(ась).', 'Дзен-режим выключен.'], ios: 'На iPhone я не вижу твои приложения, так что не могу считать, что ты открываешь.' },
  vi: { on: ['Chế độ Zen. Mình sẽ canh màn hình cùng bạn.', 'Được rồi, tập trung nào. Mình đếm những gì bạn mở.', 'Chế độ Zen đã bật. Không xao nhãng nhé, choom.'], off: ['Đã tắt chế độ Zen. Xem bạn làm thế nào nào.', 'Xong, tắt rồi. Giờ mình kể bạn đã làm thế nào.', 'Chế độ Zen đã tắt.'], ios: 'Trên iPhone mình không thấy các ứng dụng của bạn, nên không đếm được bạn mở gì.' },
  ja: { on: ['禅モードだよ。画面を一緒に見守るね。', 'よし、集中しよう。開いたものは数えてるよ。', '禅モードオン。よそ見しないでね、チューム。'], off: ['禅モードオフ。どうだったか見てみようか。', 'オフにしたよ。どうだったか、今から教えるね。', '禅モードをオフにしたよ。'], ios: 'iPhoneではアプリが見えないから、開いたものは数えられないよ。' },
  de: { on: ['Zen-Modus. Ich pass mit dir auf den Bildschirm auf.', 'Okay, konzentrieren wir uns. Ich zähle, was du öffnest.', 'Zen-Modus an. Keine Ablenkung, Choom.'], off: ['Zen-Modus aus. Mal sehen, wie es lief.', 'Erledigt, ausgeschaltet. Jetzt sag ich dir, wie du dich geschlagen hast.', 'Zen-Modus ist aus.'], ios: 'Auf dem iPhone sehe ich deine Apps nicht, also zähle ich nicht, was du öffnest.' },
  it: { on: ['Modalità Zen. Vigilo sullo schermo con te.', 'Ok, concentriamoci. Conto quello che apri.', 'Modalità Zen attiva. Niente distrazioni, choom.'], off: ['Modalità Zen spenta. Vediamo come è andata.', 'Fatto, spenta. Adesso ti dico come te la sei cavata.', 'Modalità Zen spenta.'], ios: 'Su iPhone non riesco a vedere le tue app, quindi non conto quello che apri.' },
};

// "modo zen", "modo concentración", "focus mode"… in the nine languages
export const ZEN_ASK = /modo zen|zen mode|mode zen|modo concentraci[oó]n|modo enfoque|modo foco|modo concentra[çc][ãa]o|focus mode|concentration mode|mode concentration|mode focus|modalit[àa] zen|modalit[àa] (?:di )?concentrazione|modalit[àa] focus|zen-modus|konzentrationsmodus|fokusmodus|режим дзен|дзен-режим|режим концентрации|chế độ zen|chế độ tập trung|禅モード|集中モード/iu;
// "apaga el modo zen", "turn off zen mode", "désactive…" (only checked after ZEN_ASK matched)
export const ZEN_OFF_ASK = /apag|desactiv|d[ée]sactiv|quita|termina|acaba|det[ée]n|\bstop\b|turn off|disable|\bend\b|\boff\b|arr[êe]t|выключ|tắt|オフ|止め|ausschalt|beende|spegni|disattiv|ferma|desliga/iu;

/** Minutes said with it ("30 minutos", "2 horas", "media hora"), clamped to 1..720; 0 when there's no time (until it's off). */
export function zenMinutesFrom(text) {
  const s = String(text || '').toLowerCase();
  const clamp = (m) => Math.min(720, Math.max(1, Math.round(m)));
  if (/media hora|half an hour|demi-heure|meia hora|полчаса|nửa giờ|半時間|halbe stunde|mezz['’]?ora/u.test(s)) return 30;
  const h = /(\d{1,3})\s*(?:h|hr|hrs|horas?|hours?|heures?|stunden?|ore|ora|часа?|часов|giờ|時間)(?!\p{Script=Latin})/u.exec(s);
  if (h) return clamp(Number(h[1]) * 60);
  const m = /(\d{1,3})\s*(?:min|mins|minutos?|minutes?|minuten|minuti|мин[а-яё]*|phút|分)(?!\p{Script=Latin})/u.exec(s);
  if (m) return clamp(Number(m[1]));
  if (/\b(?:una?|um|uma|une|one|eine?)\s+(?:hora|hour|heure|stunde|ora)\b/u.test(s)) return 60;
  return 0;
}

/** Her focus mode: { ask(text) } → { line, face } or null. Zen.kt's own words (the veto, the end) show in her bubble. */
export function zenMode({ lang }) {
  const panel = window.dev?.panel;
  if (!panel) return null;
  const t = () => T[lang()] || T.en;
  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  const say = (line, face, hold) => panel.say({ kind: 'info', face, line, hold });
  on('zen:veto', ({ line = '', face = 'look' } = {}) => { if (line) say(line, face, 6500); });
  on('zen:end', ({ line = '', face = 'calm' } = {}) => { if (line) say(line, face, 8000); });
  return {
    ask(text) {
      const said = String(text || '');
      if (!ZEN_ASK.test(said)) return null;
      // (iOS: window.capriPlatform) Capri can't see the apps on the iPhone: she says so, and nothing is sent.
      if (window.capriPlatform === 'ios') return { line: t().ios, face: 'look' };
      if (ZEN_OFF_ASK.test(said)) {
        send('zen:stop');
        return { line: pick(t().off), face: 'calm' };
      }
      send('zen:start', { minutes: zenMinutesFrom(said) });
      return { line: pick(t().on), face: 'calm' };
    },
  };
}
