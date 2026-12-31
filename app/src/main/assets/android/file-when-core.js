// «Encuentra el PDF de la factura de octubre» (1.17.0): the date part of a file search, understood here with patterns:
// today, yesterday, this / last week, this / last month, a month's name (with or without a year), and «el último / the latest».
// Pure: no window, no bridge, so it runs in Node too (tools/tests/file-when-core.test.mjs).
//   whenOf(text, now): { since, until, newest, rest } — since/until in seconds (or null), `rest` = the text without the date words.

const MONTHS = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre|setiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
  fr: ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[uû]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'],
  pt: ['janeiro', 'fevereiro', 'mar[cç]o', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  de: ['januar', 'februar', 'm[äa]rz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'],
  ru: ['январ[ьяе]', 'феврал[ьяе]', 'март[аe]?', 'апрел[ьяе]', 'ма[йяе]', 'июн[ьяе]', 'июл[ьяе]', 'август[аe]?', 'сентябр[ьяе]', 'октябр[ьяе]', 'ноябр[ьяе]', 'декабр[ьяе]'],
  vi: ['tháng 1(?!\\d)', 'tháng 2(?!\\d)', 'tháng 3(?!\\d)', 'tháng 4(?!\\d)', 'tháng 5(?!\\d)', 'tháng 6(?!\\d)', 'tháng 7(?!\\d)', 'tháng 8(?!\\d)', 'tháng 9(?!\\d)', 'tháng 10', 'tháng 11', 'tháng 12'],
  ja: ['(?<!\\d)1月', '(?<!\\d)2月', '(?<!\\d)3月', '(?<!\\d)4月', '(?<!\\d)5月', '(?<!\\d)6月', '(?<!\\d)7月', '(?<!\\d)8月', '(?<!\\d)9月', '10月', '11月', '12月'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
};
const monthRx = (i) => Object.values(MONTHS).map((m) => m[i]).join('|');
const MONTH_ALT = Array.from({ length: 12 }, (_, i) => `(${monthRx(i)})`);
const MONTH_ANY = new RegExp(`(?:de(?:l| la)?\\s+|of\\s+|in\\s+|en\\s+|d['’]|do\\s+|im\\s+|di\\s+)?(?:${MONTH_ALT.map((x) => x.slice(1, -1)).join('|')})(?:\\s+(?:de(?:l)?\\s+|of\\s+)?(20\\d\\d))?`, 'iu');

const NEWEST = /\b(?:el|la|lo)?\s*(?:[uú]ltim[oa]s?|m[aá]s reciente|reci[eé]n (?:bajad[oa]|descargad[oa])|the (?:latest|last|newest|most recent)|latest|newest|most recent|le plus r[ée]cent|dernier|derni[eè]re|mais recente|[uú]ltimo|neueste[nrs]?|letzte[nrs]?|pi[uù] recente|ultimo|ultima)\b/iu;
const SPANS = [
  [/\b(?:de |del |from |of )?(?:hoy|today|aujourd['’]hui|hoje|heute|oggi)\b/iu, 'today'],
  [/\b(?:de |del |from |of )?(?:ayer|yesterday|hier|ontem|gestern|ieri)\b/iu, 'yesterday'],
  [/\b(?:de |del |from |of )?(?:esta semana|this week|cette semaine|esta semana|diese woche|questa settimana)\b/iu, 'week'],
  [/\b(?:de |del |from |of )?(?:la semana pasada|last week|la semaine derni[eè]re|semana passada|letzte woche|la settimana scorsa)\b/iu, 'lastweek'],
  [/\b(?:de |del |from |of )?(?:este mes|this month|ce mois|este m[eê]s|diesen monat|questo mese)\b/iu, 'month'],
  [/\b(?:de |del |from |of )?(?:el mes pasado|last month|le mois dernier|m[eê]s passado|letzten monat|il mese scorso)\b/iu, 'lastmonth'],
];

const start = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const secs = (d) => Math.floor(d.getTime() / 1000);

/** { since, until, newest, rest } */
export function whenOf(raw, now = Date.now()) {
  let rest = String(raw || '');
  const today = start(now);
  let since = null, until = null, newest = false;
  const n = NEWEST.exec(rest);
  if (n) { newest = true; rest = rest.replace(NEWEST, ' '); }
  for (const [rx, kind] of SPANS) {
    if (!rx.test(rest)) continue;
    rest = rest.replace(rx, ' ');
    const d = new Date(today);
    if (kind === 'today') { since = secs(d); until = secs(new Date(+d + 864e5)); }
    else if (kind === 'yesterday') { since = secs(new Date(+d - 864e5)); until = secs(d); }
    else if (kind === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); since = secs(d); until = secs(new Date(+d + 7 * 864e5)); }
    else if (kind === 'lastweek') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); since = secs(new Date(+d - 7 * 864e5)); until = secs(d); }
    else if (kind === 'month') { d.setDate(1); since = secs(d); until = secs(new Date(d.getFullYear(), d.getMonth() + 1, 1)); }
    else { d.setDate(1); since = secs(new Date(d.getFullYear(), d.getMonth() - 1, 1)); until = secs(d); }
    return { since, until, newest, rest: rest.replace(/\s+/g, ' ').trim() };
  }
  const m = MONTH_ANY.exec(rest);
  if (m) {
    const word = m[0].toLowerCase();
    const idx = MONTH_ALT.findIndex((_, i) => new RegExp(`(?:${monthRx(i)})`, 'iu').test(word));
    if (idx >= 0) {
      const nowD = new Date(now);
      let year = m[1] ? Number(m[1]) : nowD.getFullYear();
      if (!m[1] && idx > nowD.getMonth()) year -= 1; // a month still to come means last year's
      since = secs(new Date(year, idx, 1)); until = secs(new Date(year, idx + 1, 1));
      rest = rest.replace(MONTH_ANY, ' ');
    }
  }
  return { since, until, newest, rest: rest.replace(/\s+/g, ' ').trim() };
}
