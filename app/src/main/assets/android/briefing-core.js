// "Capri, mi resumen del día" (1.17.0): what she says when you ask for your day in one go: a greeting for the hour, the date,
// the weather and a couple of headlines. Words only: no window, no bridge, so it runs in Node too (tools/tests/briefing-core.test.mjs).
// briefing.js does the asking (weather.js, news.js).
//   BRIEF_ASK:                       what you say ("buenos días Capri", "mi resumen del día", "daily brief"). Lo de la agenda («qué tengo hoy») es de calendar-core.js.
//   compose(lang, { hour, date, weather, news, name, agenda }): her line (the parts she could not get are left out; agenda = things today)

export const BRIEF_ASK = /(?:^|[^\p{L}])(?:(?:mi |el )?resumen (?:del d[ií]a|de hoy|matutino)|c[oó]mo (?:viene|pinta) (?:mi |el )?d[ií]a|ponme al d[ií]a|buenos d[ií]as capri|my (?:daily )?brief(?:ing)?|daily (?:brief|briefing|summary)|morning (?:brief|briefing|summary)|catch me up|r[ée]sum[ée] (?:de ma journ[ée]e|du jour)|mon point du jour|meu resumo (?:do dia)?|resumo do dia|мо[ёе] (?:утреннее )?резюме|сводка дня|итоги дня|t[oó]m t[aắ]t (?:ng[aà]y|h[oô]m nay)|今日のまとめ|朝のまとめ|tages(?:übersicht|überblick|rückblick)|(?:meine )?tages(?:zusammenfassung)|riassunto (?:del giorno|di oggi)|il mio riassunto|com'?[eè] la mia giornata)(?![\p{L}])/iu;

// Una línea corta cuando hay cosas en la agenda de hoy (la cuenta la pone briefing.js desde calendar-core.js).
const AGENDA = {
  es: (n) => `Hoy tienes ${n} en tu agenda; dime «planea mi día».`,
  en: (n) => `You have ${n} on your calendar today; say "plan my day".`,
  fr: (n) => `Tu as ${n} au programme aujourd'hui ; dis « planifie ma journée ».`,
  pt: (n) => `Você tem ${n} na agenda hoje; diga «planeja meu dia».`,
  ru: (n) => `Сегодня у тебя ${n} в расписании; скажи «спланируй мой день».`,
  vi: (n) => `Hôm nay bạn có ${n} việc trong lịch; nói «lên kế hoạch ngày của tôi».`,
  ja: (n) => `今日は予定が${n}件あるよ。「今日の計画を立てて」と言ってね。`,
  de: (n) => `Heute hast du ${n} im Kalender; sag „plane meinen Tag“.`,
  it: (n) => `Oggi hai ${n} in agenda; dì «organizza la mia giornata».`,
};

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
 * [news] is a list of headlines. At most two headlines. [agenda] is how many things she has today (0 or missing: nothing said).
 */
export function compose(lang, { hour, date = '', weather = '', news = [], name = '', agenda = 0 } = {}) {
  const s = S[lang] || S.en;
  const hello = `${s[part(hour)]}${name ? `, ${name}` : ''}.`;
  const out = [hello];
  if (date) out.push(s.today.replace('{date}', date));
  const w = String(weather || '').replace(/\s+/g, ' ').trim();
  if (w) out.push(w);
  const n = Math.floor(Number(agenda));
  if (n > 0) out.push((AGENDA[lang] || AGENDA.en)(n));
  const heads = (Array.isArray(news) ? news : []).map((h) => String(h).trim()).filter(Boolean).slice(0, 2);
  if (heads.length) out.push(`${s.news} ${heads.map((h) => h.replace(/[.!?]+$/, '')).join('. ')}.`);
  if (!w && !heads.length) out.push(s.none);
  return out.join(' ');
}
