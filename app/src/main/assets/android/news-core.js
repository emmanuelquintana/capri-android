// (1.16.0) Ajustes › Noticias, the part with no network: what your news settings may hold. news.js uses it, and so do
// the screens that edit them (PC's app/news-prefs.js), which must not load news.js's fetch.

import { NEWS_CATALOG } from './news-catalog.js';

export const TOPICS = new Map(NEWS_CATALOG.topics.map((t) => [t.id, t]));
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
