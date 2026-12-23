// "Capri, mi resumen del día" (1.17.0): the greeting, the date, the weather and two headlines, said in one go. Everything
// she says comes from what she already has (weather.js, news.js): nothing new goes out. The words are in briefing-core.js.

import { compose } from './briefing-core.js';
import { weatherLine } from './weather.js';
import { headlines } from './news.js';
import { agendaToday } from './calendar.js'; // (1.17.0) tus eventos de hoy y los del calendario del teléfono

export { BRIEF_ASK } from './briefing-core.js';

/** { line, ok }: her day in one line; each part she can't get is simply left out. */
export async function briefLine(lang, locale, name = '') {
  const now = new Date();
  let date = '';
  try { date = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now); } catch { /* the date is left out */ }
  const [w, list, agenda] = await Promise.all([
    weatherLine('', lang).catch(() => null),
    headlines(lang, 2).catch(() => []),
    agendaToday().catch(() => 0), // (1.17.0) cuántas cosas tienes hoy (calendar.js)
  ]);
  const weather = w?.ok ? w.line : '';
  return { ok: Boolean(weather) || list.length > 0, line: compose(lang, { hour: now.getHours(), date, weather, news: list, name, agenda }) };
}
