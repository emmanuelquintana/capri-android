// (1.12.0, community: "que a Capri possa falar as notícias do dia, tipo um Jarvis do Tony Stark") "Capri, ¿qué
// noticias hay?": the day's top headlines from Google News, in your language and country, said by her. Only the
// headlines' list is asked for (no account, nothing of yours sent); a tap on her panel opens the full page.
//
// (1.16.0, Emma: "que deje seleccionar varios temas… hoy se estrenó Doomsday y eso me importa a mí pero no a todos…
// añade varias fuentes") Ajustes › Noticias: the topics you pick (news-catalog.js), your own interests (any words:
// "Doomsday", "One Piece") and the sources you read from. They live in config.json as
//   news: { topics: ['geek', 'anime'], interests: ['Doomsday'], sources: ['ign.com', 'xataka.com'] }
// No topics and no interests = the day's top stories; no sources = every source Google News has. Each topic or
// interest is one Google News feed (a section, or a search limited to your sources with «site:»), and their
// headlines are dealt in turns so one topic doesn't take them all. "Capri, noticias de anime" asks for that one.

import { nativeFetch } from './fetch.js';
import { NEWS_CATALOG } from './news-catalog.js';

export const NEWS_ASK = /(?:^|[^\p{L}])(?:noticias|las noticias|qu[ée] (?:hay de )?nuevo en el mundo|news|headlines|what'?s happening|nouvelles|actualit[ée]s|infos du jour|not[ií]cias|новости|tin tức|nachrichten|neuigkeiten|was gibt(?:['’]s| es) neues|notizie)(?![\p{L}])|ニュース/iu;

const FEEDS = {
  es: 'hl=es-419&gl=MX&ceid=MX:es-419', en: 'hl=en-US&gl=US&ceid=US:en', fr: 'hl=fr&gl=FR&ceid=FR:fr', pt: 'hl=pt-BR&gl=BR&ceid=BR:pt-419',
  ru: 'hl=ru&gl=RU&ceid=RU:ru', vi: 'hl=vi&gl=VN&ceid=VN:vi', ja: 'hl=ja&gl=JP&ceid=JP:ja', de: 'hl=de&gl=DE&ceid=DE:de', it: 'hl=it&gl=IT&ceid=IT:it',
};
const SAY = {
  es: { intro: 'Lo más sonado de hoy:', mine: 'Lo que te interesa hoy:', about: 'Noticias de {x}:', none: 'No pude traer las noticias. ¿Tienes internet?' },
  en: { intro: 'Today’s top stories:', mine: 'What you’re into today:', about: 'News on {x}:', none: 'I couldn’t get the news. Are you online?' },
  fr: { intro: 'Les gros titres du jour :', mine: 'Ce qui t’intéresse aujourd’hui :', about: 'Les infos sur {x} :', none: 'Je n’ai pas pu récupérer les infos. Tu as internet ?' },
  pt: { intro: 'As principais de hoje:', mine: 'O que te interessa hoje:', about: 'Notícias de {x}:', none: 'Não consegui pegar as notícias. Você tá com internet?' },
  ru: { intro: 'Главное за сегодня:', mine: 'Что тебе интересно сегодня:', about: 'Новости: {x}.', none: 'Не получилось загрузить новости. Есть интернет?' },
  vi: { intro: 'Tin nổi bật hôm nay:', mine: 'Tin bạn quan tâm hôm nay:', about: 'Tin về {x}:', none: 'Mình không lấy được tin. Bạn có mạng không?' },
  ja: { intro: '今日の主なニュース：', mine: '今日の気になるニュース：', about: '{x}のニュース：', none: 'ニュースを取れなかった。ネットにつながってる？' },
  de: { intro: 'Die Top-Meldungen von heute:', mine: 'Was dich heute interessiert:', about: 'Nachrichten zu {x}:', none: 'Ich konnte die Nachrichten nicht laden. Bist du online?' },
  it: { intro: 'Le notizie principali di oggi:', mine: 'Quello che ti interessa oggi:', about: 'Notizie su {x}:', none: 'Non sono riuscita a prendere le notizie. Sei online?' },
};

const TOPICS = new Map(NEWS_CATALOG.topics.map((t) => [t.id, t]));
const SITE = /^(?=.{3,80}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:\/[\w\-./]*)?$/;

/** A domain as you'd type it ("https://www.IGN.com/news") made into what «site:» takes ("ign.com/news"), or ''. */
export function cleanSite(s) {
  const t = String(s || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  return SITE.test(t) ? t : '';
}

/** Your news settings as they may be kept: known topics, up to 10 short interests, up to 20 sources. */
export function cleanNewsPrefs(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const list = (v) => (Array.isArray(v) ? v : []);
  const topics = [...new Set(list(p.topics).filter((id) => TOPICS.has(id)))];
  const seen = new Set();
  const interests = list(p.interests).map((x) => String(x ?? '').replace(/["\s]+/g, ' ').trim().slice(0, 40))
    .filter((x) => x.length >= 2 && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 10);
  const sources = [...new Set(list(p.sources).map(cleanSite).filter(Boolean))].slice(0, 20);
  return { topics, interests, sources };
}

// (host.js tells news.js where your settings are, so listen.js and moods.js needn't pass them)
let prefsOf = () => null;
export function useNewsPrefs(get) { prefsOf = typeof get === 'function' ? get : () => null; }
const prefsNow = () => cleanNewsPrefs(prefsOf());

/** Whether you chose anything beyond the default (top stories from every source). */
const chosen = (p) => p.sources.length > 0 || p.interests.length > 0 || p.topics.some((id) => id !== 'top');

const rss = (lang, path) => `https://news.google.com/rss${path}${path.includes('?') ? '&' : '?'}${FEEDS[lang] || FEEDS.en}`;
const search = (lang, q) => rss(lang, `/search?q=${encodeURIComponent(`${q} when:2d`)}`);
const phrase = (x) => (/\s/.test(x) ? `"${x}"` : x);

/** The feeds to read for [p]: one or more per topic and interest (sources go 6 to a search), at most 10. */
function feeds(lang, p) {
  const chunks = [];
  for (let i = 0; i < p.sources.length; i += 6) chunks.push(p.sources.slice(i, i + 6).map((s) => `site:${s}`).join(' OR '));
  const groups = [];
  const topics = p.topics.length || p.interests.length ? p.topics : ['top'];
  for (const id of topics) {
    const t = TOPICS.get(id);
    const q = t.q ? t.q[lang] || t.q.en : '';
    if (!chunks.length) groups.push([t.section ? rss(lang, `/headlines/section/topic/${t.section}`) : q ? search(lang, q) : rss(lang, '')]);
    else groups.push(chunks.map((c) => search(lang, q ? `(${q}) (${c})` : c)));
  }
  for (const x of p.interests) groups.push(chunks.length ? chunks.map((c) => search(lang, `${phrase(x)} (${c})`)) : [search(lang, phrase(x))]);
  // (each topic gets its first feed before any gets a second)
  const out = [];
  for (let round = 0; out.length < 10 && groups.some((g) => g.length > round); round++) {
    for (const g of groups) if (g[round] && out.length < 10) out.push(g[round]);
  }
  return out;
}

/** One feed's headlines, without the source's name at the end ("… - El Universal"). */
async function readFeed(url) {
  const res = await nativeFetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`news ${res.status}`);
  const xml = new DOMParser().parseFromString(await res.text(), 'text/xml');
  return [...xml.querySelectorAll('item > title')].map((e) => e.textContent.replace(/\s+[-–|]\s+[^-–|]{2,60}$/, '').trim()).filter(Boolean);
}

/** The first [n] headlines for [prefs] (your settings when not given), the feeds' lists dealt in turns. */
export async function headlines(lang, n = 4, prefs = null) {
  const p = prefs ? cleanNewsPrefs(prefs) : prefsNow();
  const results = await Promise.allSettled(feeds(lang, p).map(readFeed));
  const lists = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!lists.length) throw new Error('news offline');
  const out = [];
  const seen = new Set();
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) {
    for (const l of lists) {
      const h = l[i];
      const key = h?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 60);
      if (!h || seen.has(key)) continue;
      seen.add(key);
      out.push(h);
      if (out.length >= n) break;
    }
  }
  // your sources had nothing on it today: every source, rather than nothing to say
  if (!out.length && p.sources.length) return headlines(lang, n, { ...p, sources: [] });
  return out;
}

// "noticias de anime", "news about Doomsday": one topic (by its name in your language, or its id) or any words
const ABOUT = /(?:noticias|not[ií]cias|news|nouvelles|infos|actualit[ée]s|nachrichten|notizie|новости|tin(?: tức)?)\s+(?:de la |de los |de las |del |de |sobre (?:el |la )?|acerca de |about |on |of |sur (?:le |la |les )?|du |des |de |über |zu |von |su |sul |sulla |di |do |da |dos |das |о |про |về )(.{2,40}?)[\s?!.¡¿]*$/iu;
const NOT_A_TOPIC = /^(?:hoy|ahora|el d[ií]a|d[ií]a|hoje|today|now|the day|aujourd'hui|aujourd’hui|du jour|jour|heute|oggi|сегодня|hôm nay|la semana|esta semana|this week)$/iu;
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What "noticias de X" asks for: { prefs, name }, or null for the plain "qué noticias hay". */
function askedAbout(text, lang) {
  const m = ABOUT.exec(String(text || ''));
  const x = m?.[1]?.trim();
  if (!x || NOT_A_TOPIC.test(x)) return null;
  const f = fold(x);
  const base = prefsNow();
  for (const t of NEWS_CATALOG.topics) {
    const names = [t.id, t.label[lang] || t.label.en, t.label.en].map(fold);
    if (names.some((nm) => nm === f || nm.split(' ').includes(f) || (f.length >= 4 && nm.startsWith(f)))) {
      return { prefs: { topics: [t.id], interests: [], sources: base.sources }, name: t.label[lang] || t.label.en };
    }
  }
  return { prefs: { topics: [], interests: [x], sources: base.sources }, name: x };
}

/** What she says: her intro and the headlines, one per line. [text] is what you asked ("noticias de anime"). */
export async function newsLine(lang, text = '') {
  const s = SAY[lang] || SAY.en;
  try {
    const about = askedAbout(text, lang);
    const p = about ? cleanNewsPrefs(about.prefs) : prefsNow();
    const list = await headlines(lang, 4, p);
    if (!list.length) return { ok: false, line: s.none };
    const intro = about ? s.about.replace('{x}', about.name) : chosen(p) ? s.mine : s.intro;
    const q = [...p.interests.map(phrase), ...p.topics.map((id) => TOPICS.get(id)?.q).filter(Boolean).map((q) => q[lang] || q.en)][0];
    const url = q ? `https://news.google.com/search?q=${encodeURIComponent(q)}&${FEEDS[lang] || FEEDS.en}` : `https://news.google.com/?${FEEDS[lang] || FEEDS.en}`;
    return { ok: true, line: `${intro}\n${list.map((h) => `• ${h}.`).join('\n')}`, url };
  } catch {
    return { ok: false, line: s.none };
  }
}

// (1.14.0, Emma: "que Capri siempre tenga noticias del día que dar con voz") one headline of the day for her spontaneous
// remarks (moods.js): the list is kept 30 minutes, and each headline is told once.
const DAILY = {
  es: 'Noticia del día: {h}', en: 'News of the day: {h}', fr: 'L’info du jour : {h}', pt: 'Notícia do dia: {h}', ru: 'Новость дня: {h}',
  vi: 'Tin trong ngày: {h}', ja: '今日のニュース：{h}', de: 'Nachricht des Tages: {h}', it: 'Notizia del giorno: {h}',
};
const cache = { key: '', at: 0, list: [] };
const told = new Set();

/** One untold headline of the day as her line, or null (offline, nothing new). Follows your news settings. */
export async function dailyHeadline(lang) {
  try {
    const p = prefsNow();
    const key = `${lang}|${JSON.stringify(p)}`;
    if (cache.key !== key || Date.now() - cache.at > 30 * 60000 || !cache.list.length) {
      cache.list = await headlines(lang, 10, p);
      cache.key = key;
      cache.at = Date.now();
    }
    const fresh = cache.list.filter((h) => !told.has(h));
    if (!fresh.length) return null;
    const h = fresh[Math.floor(Math.random() * Math.min(fresh.length, 5))];
    told.add(h);
    if (told.size > 200) told.clear();
    return (DAILY[lang] || DAILY.en).replace('{h}', h.length > 180 ? `${h.slice(0, 177)}…` : h);
  } catch {
    return null;
  }
}
