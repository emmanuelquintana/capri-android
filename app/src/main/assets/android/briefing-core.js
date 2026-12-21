// "Capri, mi resumen del día" (1.17.0): what she says when you ask for your day in one go: a greeting for the hour, the date,
// the weather and a couple of headlines. Words only: no window, no bridge, so it runs in Node too (tools/tests/briefing-core.test.mjs).
// briefing.js does the asking (weather.js, news.js).
//   BRIEF_ASK:                       what you say ("buenos días Capri", "mi resumen del día", "what's my day look like")
//   compose(lang, { hour, date, weather, news, name }): her line (the parts she could not get are left out)

export const BRIEF_ASK = /(?:^|[^\p{L}])(?:(?:mi |el )?resumen (?:del d[ií]a|de hoy|matutino)|qu[eé] tengo (?:hoy|para hoy)|c[oó]mo (?:viene|pinta) (?:mi |el )?d[ií]a|ponme al d[ií]a|buenos d[ií]as capri|my (?:daily )?(?:brief(?:ing)?|day)|daily (?:brief|briefing|summary)|morning (?:brief|briefing|summary)|what'?s (?:up )?(?:on )?(?:for )?today|what does my day look like|catch me up|r[ée]sum[ée] (?:de ma journ[ée]e|du jour)|ma journ[ée]e|mon point du jour|meu resumo (?:do dia)?|resumo do dia|como est[aá] meu dia|o que tenho hoje|мо[ёе] (?:утреннее )?резюме|сводка дня|итоги дня|что у меня на сегодня|t[oó]m t[aắ]t (?:ng[aà]y|h[oô]m nay)|ng[aà]y c[uủ]a t[oô]i|今日のまとめ|今日の予定|朝のまとめ|mein tag|tages(?:übersicht|überblick|rückblick)|(?:meine )?tages(?:zusammenfassung)|was steht heute an|riassunto (?:del giorno|di oggi)|il mio riassunto|cosa ho oggi|com'?[eè] la mia giornata)(?![\p{L}])/iu;

const S = {
  es: { morning: 'Buenos días', afternoon: 'Buenas tardes', night: 'Buenas noches', today: 'Hoy es {date}.', news: 'En las noticias:', none: 'No pude traer el clima ni las noticias ahora.' },
  en: { morning: 'Good morning', afternoon: 'Good afternoon', night: 'Good evening', today: 'Today is {date}.', news: 'In the news:', none: "I couldn't get the weather or the news right now." },
  fr: { morning: 'Bonjour', afternoon: 'Bon après-midi', night: 'Bonsoir', today: "Nous sommes le {date}.", news: "Dans l'actualité :", none: "Je n'ai pas pu avoir la météo ni les infos pour le moment." },
  pt: { morning: 'Bom dia', afternoon: 'Boa tarde', night: 'Boa noite', today: 'Hoje é {date}.', news: 'Nas notícias:', none: 'Não consegui trazer o clima nem as notícias agora.' },
  ru: { morning: 'Доброе утро', afternoon: 'Добрый день', night: 'Добрый вечер', today: 'Сегодня {date}.', news: 'В новостях:', none: 'Сейчас не получилось узнать погоду и новости.' },
  vi: { morning: 'Chào buổi sáng', afternoon: 'Chào buổi chiều', night: 'Chào buổi tối', today: 'Hôm nay là {date}.', news: 'Trong tin tức:', none: 'Bây giờ mình chưa lấy được thời tiết và tin tức.' },
  ja: { morning: 'おはよう', afternoon: 'こんにちは', night: 'こんばんは', today: '今日は{date}だよ。', news: 'ニュースです:', none: '今は天気もニュースも取れなかったよ。' },
  de: { morning: 'Guten Morgen', afternoon: 'Guten Tag', night: 'Guten Abend', today: 'Heute ist {date}.', news: 'In den Nachrichten:', none: 'Ich konnte gerade weder Wetter noch Nachrichten holen.' },
  it: { morning: 'Buongiorno', afternoon: 'Buon pomeriggio', night: 'Buonasera', today: 'Oggi è {date}.', news: 'Nelle notizie:', none: 'Non sono riuscita a prendere meteo e notizie ora.' },
};

/** The hour's greeting word. */
export function part(hour) {
  const h = Number.isFinite(hour) ? hour : 12;
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 20 ? 'afternoon' : 'night';
}

/**
 * Her line. [weather] and [news] are the lines the other modules already say (null when they failed);
 * [news] is a list of headlines. At most two headlines.
 */
export function compose(lang, { hour, date = '', weather = '', news = [], name = '' } = {}) {
  const s = S[lang] || S.en;
  const hello = `${s[part(hour)]}${name ? `, ${name}` : ''}.`;
  const out = [hello];
  if (date) out.push(s.today.replace('{date}', date));
  const w = String(weather || '').replace(/\s+/g, ' ').trim();
  if (w) out.push(w);
  const heads = (Array.isArray(news) ? news : []).map((h) => String(h).trim()).filter(Boolean).slice(0, 2);
  if (heads.length) out.push(`${s.news} ${heads.map((h) => h.replace(/[.!?]+$/, '')).join('. ')}.`);
  if (!w && !heads.length) out.push(s.none);
  return out.join(' ');
}
