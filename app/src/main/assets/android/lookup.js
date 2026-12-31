// "Busca en Wikipedia a …" (1.17.0): the words are in lookup-core.js. Only the search words go to Wikipedia (no account, no key).
import { nativeFetch } from './fetch.js';
import { askedLookup, shorten, lines } from './lookup-core.js';

const HOST = { es: 'es', en: 'en', fr: 'fr', pt: 'pt', ru: 'ru', vi: 'vi', ja: 'ja', de: 'de', it: 'it' };

function deliver(line, face) {
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 12000 });
}

async function json(url) {
  const res = await nativeFetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** { title, text } of the best Wikipedia article for these words, or null. */
export async function wikiAnswer(query, lang) {
  const w = HOST[lang] || 'en';
  const found = await json(`https://${w}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json&origin=*`);
  const title = found?.query?.search?.[0]?.title;
  if (!title) return null;
  const sum = await json(`https://${w}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
  const text = shorten(sum?.extract);
  return text ? { title, text } : null;
}

/** Her answer to a lookup sentence ({ line, face }, the answer comes after), or null when it is not one. */
export function lookupAsk(said, lang) {
  const q = askedLookup(said);
  if (!q) return null;
  const l = lines(lang);
  wikiAnswer(q, lang)
    .then((r) => deliver(r ? `${l.src}${r.text}` : l.none, r ? 'smug' : 'aside'))
    .catch(() => deliver(l.none, 'aside'));
  return { line: l.wait, face: 'look' };
}
