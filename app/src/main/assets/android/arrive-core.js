// «Llegué bien» (1.18): the words and the rules, pure (no window, no bridge), so it runs in Node too
// (tools/tests/arrive-core.test.mjs). arrive.js does the rest. Kotlin (ArriveWatch.kt) says when the phone is back on
// the Wi-Fi you saved as home; she only OFFERS to tell the person you chose. The message itself goes through the
// same flow as «mándale a Ana…»: the chat opens with it written, she asks «¿Lo envío?», and only a «sí» sends.
import { APPS } from './phone-act-core.js';

export const T = {
  es: { offer: 'Parece que llegaste a casa. ¿Le aviso a {who} que llegaste bien?', yes: 'Sí, avísale', no: 'Ahora no', body: 'Llegué bien', skip: 'Vale, no le aviso.' },
  en: { offer: 'Looks like you’re home. Should I tell {who} you got there safe?', yes: 'Yes, tell them', no: 'Not now', body: 'I got home safe', skip: 'Okay, I won’t tell them.' },
  fr: { offer: 'On dirait que tu es rentré(e). Je dis à {who} que tu es bien arrivé(e) ?', yes: 'Oui, préviens', no: 'Pas maintenant', body: 'Je suis bien rentré(e)', skip: 'D’accord, je ne préviens pas.' },
  pt: { offer: 'Parece que você chegou em casa. Aviso {who} que você chegou bem?', yes: 'Sim, avisa', no: 'Agora não', body: 'Cheguei bem', skip: 'Beleza, não aviso.' },
  ru: { offer: 'Похоже, ты дома. Сообщить {who}, что ты добрался(лась) благополучно?', yes: 'Да, сообщи', no: 'Не сейчас', body: 'Я добрался(лась) нормально', skip: 'Ладно, не сообщаю.' },
  vi: { offer: 'Có vẻ bạn đã về đến nhà. Mình báo cho {who} là bạn đã về an toàn nhé?', yes: 'Có, báo giúp', no: 'Để sau', body: 'Mình về nhà an toàn rồi', skip: 'Được, mình không báo.' },
  ja: { offer: 'おうちに着いたみたいだね。{who}に無事に着いたって伝える？', yes: 'うん、伝えて', no: '今はいい', body: '無事に着いたよ', skip: 'わかった、伝えないね。' },
  de: { offer: 'Du scheinst zu Hause zu sein. Soll ich {who} sagen, dass du gut angekommen bist?', yes: 'Ja, sag Bescheid', no: 'Jetzt nicht', body: 'Bin gut angekommen', skip: 'Okay, ich sage nichts.' },
  it: { offer: 'Sembra che tu sia a casa. Avviso {who} che sei arrivato bene?', yes: 'Sì, avvisa', no: 'Non ora', body: 'Sono arrivato bene', skip: 'Va bene, non avviso.' },
};

export const line = (lang, key, vars = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, () => String(v)), (T[lang] || T.en)[key]);

/** How long she keeps trying while Capri is busy or hidden before letting the moment go. */
export const PATIENCE_MS = 15 * 60 * 1000;

/** Ready to offer? status = Kotlin's {enabled, home, who, app}. Pure. */
export function canOffer(status) {
  return Boolean(status && status.enabled && status.home && String(status.who || '').trim());
}

/** The message in phone-act's shape ({app, pkg, who, body}) for messageAsk; whatsapp unless «sms» was chosen. */
export function message(status, lang) {
  const app = status?.app === 'sms' ? 'sms' : 'whatsapp';
  const pkg = APPS.find(([id]) => id === app)?.[2] ?? null;
  return { app, pkg, who: String(status?.who || '').trim(), body: line(lang, 'body') };
}
