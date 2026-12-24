// "Busca en Wikipedia a Frida Kahlo" / "investiga qué es la fotosíntesis" (1.17.0): she reads the answer from Wikipedia (free, no key,
// only the search words go out) instead of opening a web search, and says where it came from. Pure: no window, no bridge, so it runs
// in Node too (tools/tests/lookup-core.test.mjs). lookup.js does the asking.
//   askedLookup(text): the search words or null.   shorten(extract): the first two sentences.   lines(lang)

const VERB = '(?:busca(?:me)?|investiga|dime(?: algo)? (?:sobre|de)|cu[eé]ntame (?:sobre|de)|search|look up|research|tell me about|cherche|recherche|parle[- ]moi de|procura|pesquisa|me fale sobre|suche|recherchiere|erz[aä]hl mir (?:etwas )?(?:ueber|über)|cerca|ricerca|parlami di|найди|расскажи (?:мне )?о|tìm|tra cứu|調べて)';
const WHERE = '(?:en wikipedia|en internet|en la web|en linea|on wikipedia|on the web|online|on the internet|sur wikipedia|sur internet|no wikipedia|na internet|auf wikipedia|im internet|su wikipedia|su internet|в википедии|в интернете|trên wikipedia|trên mạng|ウィキペディアで|ネットで)';
const ASK = new RegExp(`^(?:capri[, ]+)?${VERB}\\s+(?:${WHERE}\\s+)?(?:(?:a|sobre|de|about|on|about the|sur|à|über|di|о|об)\\s+)?(.{2,80}?)(?:\\s+${WHERE})?$`, 'iu');
const ONLY_WEB = /^(?:capri[, ]+)?(?:busca|search|cherche|suche|cerca|procura)\s+(?:en google|on google|sur google|auf google|su google)/iu;

export function askedLookup(text) {
  const t = String(text || '').trim().replace(/[¿?¡!.]+$/u, '');
  if (!t || t.split(/\s+/).length > 10 || ONLY_WEB.test(t)) return null;
  const m = ASK.exec(t);
  if (!m) return null;
  // «busca zapatos en amazon», music, apps and maps are other orders: only with the web or wikipedia named, or a research verb
  const named = new RegExp(WHERE, 'iu').test(t) || /^(?:capri[, ]+)?(?:investiga|research|recherche|recherchiere|ricerca|pesquisa|tra cứu|調べて|dime (?:algo )?(?:sobre|de)|cu[eé]ntame|tell me about|parle[- ]moi|me fale|erz[aä]hl|parlami|расскажи)/iu.test(t);
  if (!named) return null;
  const q = m[1].replace(/^(?:el |la |los |las |the |le |les |l'|um |uma |der |die |das )/iu, '').trim();
  return q.length >= 2 ? q : null;
}

/** The first two sentences, without brackets and notes. */
export function shorten(extract) {
  const s = String(extract || '').replace(/\s*\([^)]{0,80}\)/g, '').replace(/\s+/g, ' ').trim();
  const parts = s.match(/[^.!?。]+[.!?。]+(?=\s|$)/gu) || [s];
  return parts.slice(0, 2).map((p) => p.trim()).join(' ').slice(0, 420);
}

const L = {
  es: { wait: 'Lo busco en Wikipedia…', none: 'No encontré nada claro sobre eso.', src: 'Según Wikipedia: ' },
  en: { wait: 'Looking it up on Wikipedia…', none: "I couldn't find anything clear about that.", src: 'According to Wikipedia: ' },
  fr: { wait: 'Je cherche sur Wikipédia…', none: "Je n'ai rien trouvé de clair là-dessus.", src: 'Selon Wikipédia : ' },
  pt: { wait: 'Vou buscar na Wikipédia…', none: 'Não achei nada claro sobre isso.', src: 'Segundo a Wikipédia: ' },
  ru: { wait: 'Ищу в Википедии…', none: 'Ничего внятного не нашла.', src: 'По Википедии: ' },
  vi: { wait: 'Mình tra Wikipedia nhé…', none: 'Mình không tìm thấy gì rõ ràng.', src: 'Theo Wikipedia: ' },
  ja: { wait: 'ウィキペディアで調べるね…', none: 'はっきりしたものは見つからなかったよ。', src: 'ウィキペディアによると: ' },
  de: { wait: 'Ich schaue bei Wikipedia nach…', none: 'Dazu habe ich nichts Klares gefunden.', src: 'Laut Wikipedia: ' },
  it: { wait: 'Cerco su Wikipedia…', none: 'Non ho trovato nulla di chiaro.', src: 'Secondo Wikipedia: ' },
};
export const lines = (lang) => L[lang] || L.en;
