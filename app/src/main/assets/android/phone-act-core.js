// Capri and your phone, the words part (1.14.0, Emma: "Capri, interactúa con mi celular"). Pure: no window, no bridge,
// so it runs in Node too (tools/tests/phone-act-core.test.mjs). phone-act.js does the phone part.
//   parseMessage: "mándale a Ana por WhatsApp que ya voy", "text Mike saying I'm outside", "dis à Léa sur WhatsApp que j'arrive"…
//   searchParse:  "busca pizzerías en el mapa", "cómo llego a la estación central", "busca zapatos en Amazon"… (engine word required)
//   yesNo:        "sí", "send it", "oui", "да", "はい"… and "no", "cancela", "non", "нет", "いいえ"… (after she asks to send)
import { norm } from './home-core.js';

// (the app's name → its package; sms has none: the default messages app)
export const APPS = [
  ['whatsapp', /whats ?app|wasap|wsp|guasap|\bzap\b|ватсап|вотсап/iu, 'com.whatsapp'],
  ['telegram', /telegram|телеграм/iu, 'org.telegram.messenger'],
  ['messenger', /messenger|мессенджер/iu, 'com.facebook.orca'],
  ['instagram', /instagram|insta\b|инстаграм/iu, 'com.instagram.android'],
  ['signal', /\bsignal\b/iu, 'org.thoughtcrime.securesms'],
  ['sms', /\bsms\b|mensaje de texto|text message|texto|смс/iu, null],
];
export const APP_NAMES = { whatsapp: 'WhatsApp', telegram: 'Telegram', messenger: 'Messenger', instagram: 'Instagram', signal: 'Signal', sms: 'SMS' };

const MSG_VERB = /m[aá]nd(?:a|ale|ales)|env[ií]a(?:le|les)?|escr[ií]be(?:le|les)?|dile|send|text|message|tell|envoie|[ée]cris|dis(?:-lui)?|envia|escreve|fala|manda|напиши|отправь|скажи|передай/iu;
const MSG_BODY = /(?:\bque\b|diciendo|saying|that|\bque\b|qu['’]|dizendo|falando|что|:)\s*(.+)$/iu;
const MSG_TO = /(?:^|\s)(?:a|to|à|para|pra|к)\s+((?:(?:mi|my|ma|mon|minha|meu)\s+)?[\p{L}'’-]+)/giu;
const NOT_WHO = /^(?:un|una|unos|unas|a|an|um|uma|une|el|la|los|las|le|les|lo|tu|tus|su|sus|te|ti|me|mi|moi|the|to|mensaje|message|mensagem|whatsapp|telegram|sms|texto|text|todos|todas|everyone)$/iu;
const who = (said) => [...said.matchAll(MSG_TO)].map((m) => m[1]).find((w) => !NOT_WHO.test(w.split(/\s+/).pop())) || '';

const LEAD = /^(?:(?:capri|капри|oye|hey|por favor|please|s['’]il te pla[iî]t|pour favor|bitte|por favour|пожалуйста)[,!]?\s+)+/iu;
const VERB_START = new RegExp(`^(?:${MSG_VERB.source})(?=\\s)`, 'iu');
// "text Mike…", "send Anna…": the name right after the verb (not "me", "que", "a"…)
const STOP = /^(?:me|mi|moi|lui|le|la|les|un|une|unos|a|al|à|to|the|that|que|por|pour|mensaje|message|texto|text|sms|se|te|ti|el|los|las|it|this|su|sus|tu|todos|everyone)$/iu;
function verbWho(clean) {
  const m = new RegExp(`^(?:${MSG_VERB.source})\\s+([\\p{L}'’-]+)`, 'iu').exec(clean);
  return m && !STOP.test(m[1]) ? m[1] : '';
}

/**
 * What to send, from a sentence: { app, pkg, who, body } (who '' when none was said; body '' when none) or null.
 * Null when it isn't a message: no verb, "¿qué es WhatsApp?", "mándame un mensaje de texto" (no body), a plain
 * "dile que llueve" without a name (no app named: only "dile a Ana que…" / "text Mike saying…" is SMS by default).
 */
export function parseMessage(text) {
  const said = String(text ?? '').trim();
  if (!said || said.split(/\s+/).length > 40) return null;
  if (!MSG_VERB.test(said)) return null;
  const clean = said.replace(LEAD, '');
  const starts = VERB_START.test(clean);
  const hit = APPS.find(([, re]) => re.test(said));
  const rest = hit ? said.replace(hit[1], ' ') : said;
  // what to say: after "que", "diciendo", ":"…; else what's after the app's name
  let body = MSG_BODY.exec(rest)?.[1] || (hit ? said.split(hit[1])[1] || '' : '');
  body = body.replace(/^[\s,.:;-]+/, '').replace(/^(?:que|diciendo|saying|that|dizendo|что)\s+/iu, '').trim();
  const bodyAt = MSG_BODY.exec(rest);
  const before = bodyAt ? rest.slice(0, bodyAt.index) : rest;
  const name = who(before) || verbWho(clean);
  if (!hit) {
    if (!starts || !name || !body) return null;
    return { app: 'sms', pkg: null, who: name, body };
  }
  const [app, , pkg] = hit;
  if (!starts && !name) return null;
  if (app === 'sms' && !body) return null;
  return { app, pkg, who: name, body };
}

// ---- yes / no, after she asks "¿Lo envío?"
const clean = (s) => norm(s).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const YES_WORDS = [
  'sí', 'si', 'sip', 'claro', 'vale', 'ok', 'okay', 'dale', 'va', 'envíalo', 'envialo', 'mándalo', 'mandalo', 'envía', 'envia', 'manda',
  'adelante', 'hazlo', 'ya envialo', 'ya mandalo', 'si envialo', 'si mandalo', 'dale envialo', 'dale mandalo', 'envialo ya', 'mandalo ya', 'yes', 'yep', 'yeah', 'sure',
  'send it', 'go ahead', 'do it', 'yes send it', 'oui', 'ouais', 'envoie', 'envoie le', 'envoie-le', 'vas-y', 'd accord', 'sim', 'pode',
  'pode mandar', 'manda logo', 'bora', 'envia logo', 'да', 'давай', 'отправляй', 'отправь', 'ага', 'конечно', 'có', 'gửi đi', 'gửi', 'được', 'ừ',
  'はい', 'うん', '送って', '送信して', 'ja', 'klar', 'schick', 'schick es', 'sende es', 'mach', 'mach es', 'sì', 'certo', 'invia', 'inviala', 'invialo',
];
const NO_WORDS = [
  'no', 'no lo envies', 'no lo mandes', 'no lo envío', 'no lo envio', 'no lo mando', 'mejor no', 'cancela', 'cancelar', 'cancélalo', 'cancelalo',
  'déjalo', 'dejalo', 'olvídalo', 'olvidalo', 'nope', 'cancel', 'never mind', 'leave it', 'non', 'annule', 'annuler', 'laisse tomber', 'laisse',
  'não', 'nao', 'deixa', 'deixa pra lá', 'нет', 'отмена', 'отмени', 'не надо', 'không', 'khong', 'thôi', 'hủy', 'huy', 'いいえ', 'いや', 'やめて',
  'キャンセル', 'nein', 'abbrechen', 'lass', 'lass es', 'lass sein', 'annulla', 'lascia stare', 'niente',
];
// a yes word, then the send words: "sí, envíalo", "ja, schick es", "oui, envoie-le", "da, отправляй"
const YES_LEAD = new Set(['si', 'yes', 'oui', 'sim', 'ja', 'da', 'ok', 'okay', 'dale', 'vale', 'claro', 'sip', 'ouais', 'sure', 'klar', 'sì', 'certo', 'да', 'はい', 'có', 'ừ']);
const SEND_WORDS = new Set(['envialo', 'mandalo', 'envia', 'manda', 'envoie', 'envoie le', 'schick es', 'sende es', 'mach es', 'invia', 'inviala', 'invialo', 'envia logo', 'manda logo', 'manda ya', 'envia ya', 'mandalo ya', 'ya', 'ahora', 'jetzt', 'maintenant', 'agora', 'сейчас', 'отправляй', 'отправь', 'ngay', 'gui di', 'gui đi', 'すぐ', '送って']);
const POLITE_TAILS = ['por favor', 'porfa', 'por fa', 'please', 'pls', 's il te plait', 'svp', 'stp', 'bitte', 'per favore', 'пожалуйста', 'nhe', 'onegai'].map(clean);
const YES = new Set(YES_WORDS.map(clean));
const NO = new Set(NO_WORDS.map(clean));

/** 'yes' | 'no' | null: only short answers (≤4 words) count; anything else is not an answer. */
export function yesNo(said) {
  let s = clean(said).replace(/^capri /, '');
  if (!s || s.split(' ').length > 4) return null;
  for (const tail of POLITE_TAILS) if (s.endsWith(` ${tail}`)) s = s.slice(0, -tail.length - 1);
  if (YES.has(s)) return 'yes';
  if (NO.has(s)) return 'no';
  const [lead, ...more] = s.split(' ');
  if (YES_LEAD.has(lead) && (more.length === 0 || SEND_WORDS.has(more.join(' ')))) return 'yes';
  return null;
}

// ---- search in other places (Maps, Play Store, Wikipedia, Amazon, Instagram, TikTok). Google, YouTube and Spotify are not here.
const PREP = '(?:en|on|sur|na|no|auf|su|im|nel|sul|in|bei|в|на|tr[eê]n|trong)';
const ART = '(?:(?:el|la|le|the|der|die|das|il|a|o|на|в)\\s+)?';
const ENGINES = [
  ['maps', new RegExp(`(?<![\\p{L}])(?:${PREP}\\s+${ART}(?:google\\s+)?(?:maps?|mapas?|map|carte|cartes|karte|mappa|карте|карты|b[aả]n\\s+[đd][oồ]|地図|マップ)|google\\s+maps?|maps|地図|マップ|(?:on|in)\\s+(?:the\\s+)?map)(?![\\p{L}])`, 'u')],
  ['play', new RegExp(`(?<![\\p{L}])(?:${PREP}\\s+${ART})?(?:google\\s+play(?:\\s+store)?|play\\s+(?:store|market|маркет\\p{L}*)|playストア|プレイストア)(?![\\p{L}])`, 'u')],
  ['wikipedia', new RegExp(`(?<![\\p{L}])(?:(?:${PREP}\\s+${ART})?(?:wikipedi\\p{L}*|википед\\p{L}*|ウィキペディア)|${PREP}\\s+${ART}wiki)(?![\\p{L}])`, 'u')],
  ['amazon', new RegExp(`(?<![\\p{L}])${PREP}\\s+${ART}(?:amazon|амазон\\p{L}*|アマゾン)(?![\\p{L}])`, 'u')],
  ['instagram', new RegExp(`(?<![\\p{L}])(?:${PREP}\\s+${ART})?(?:instagram|инстаграм\\p{L}*|インスタグラム|インスタ)(?![\\p{L}])`, 'u')],
  ['tiktok', new RegExp(`(?<![\\p{L}])(?:${PREP}\\s+${ART})?(?:tik\\s?tok|тикток\\p{L}*|ティックトック)(?![\\p{L}])`, 'u')],
];
// the search words, at the start: "busca…", "search for…", "найди…", "tìm…", "suche…"
const VERB_S = /^(?:busc[aá](?:me|lo|la)?|buscar|encuentr[aá](?:me)?|search(?:\s+for)?|look(?:\s+up)?|find|cherch(?:e|ez)|recherch(?:e|ez)|proc[uú]r(?:e|a|ar)|pesquis(?:e|ar|a)|найди(?:те)?|найти|поищи|ищи|t[ìi]m(?:\s+ki[ếe]m)?|cerc[aá](?:mi)?|cerchi|such(?:e|en|t)?|sucht?)\s+/u;
// "cómo llego a…", "how do I get to…", "comment aller à…", "как добраться до…", "wie komme ich zu…", "…への行き方": maps
const DIRECTIONS = [
  /^c[oó]mo (?:llego|llegar|voy|puedo llegar|se llega|ir|me voy|llegamos) (?:a|al|a la|a los|a las|hasta|hacia)\s+(.+)$/u,
  /^how (?:do|can) i (?:get|go|drive|walk|travel) to\s+(.+)$/u,
  /^(?:directions|route|navigate) to\s+(.+)$/u,
  /^comment (?:aller|arriver|me rendre|j'arrive|j’arrive|se rendre) (?:à|a|au|aux|chez|jusqu['’]?à)\s+(.+)$/u,
  /^como (?:chego|eu chego|chegar|ir|vou|faço pra chegar|faco pra chegar) (?:a|ao|à|em|no|na|pra|para|pro)\s+(.+)$/u,
  /^как (?:добраться|доехать|дойти|пройти|попасть) до\s+(.+)$/u,
  /^(?:làm sao|làm thế nào|lam sao|lam the nao|đi|di|làm cách nào|lam cach nao)\s+(?:để\s+)?(?:đến|den|tới|toi)\s+(.+?)(?:\s+(?:thế nào|the nao|như thế nào|nhu the nao|bằng cách nào|bang cach nao))?$/u,
  /^wie (?:komme|komm|gelange|fahre) ich (?:zu|zum|zur|nach)\s+(.+)$/u,
  /^come (?:arrivo|posso arrivare|vado|si arriva) (?:a|al|alla|allo|ai|in|nel|nella)\s+(.+)$/u,
  /^(.+?)\s*(?:への行き方|までの行き方|への道|までの道|まで行く道)$/u,
];
// Japanese puts the engine before the verb: "渋谷を地図で探して", "ズボンをAmazonで検索"
const JA_ENGINE = /^(.+?)\s*(?:を)?\s*(地図|マップ|google ?マップ|play ?ストア|ウィキペディア|wikipedia|amazon|アマゾン|インスタグラム|インスタ|instagram|ティックトック|tiktok)\s*で\s*(?:探して|検索して|調べて|検索|探す|調べる|さがして)$/u;
const EDGE_LEAD = /^(?:for|de|del|la|el|los|las|the|about|sobre|sur|pour|über|ueber|nach|um|di|su|a|al|à|của|về|por|para|pra|bitte|svp|stp)\s+/u;
const EDGE_TAIL = /\s+(?:por favor|por fa|porfa|please|pls|svp|stp|bitte|per favore|s il te plait|пожалуйста)$/u;
function cleanQuery(raw) {
  let q = String(raw).trim();
  let prev;
  do {
    prev = q;
    q = q.replace(/^["'«»“”„]+|["'«»“”„]+$/gu, '').trim().replace(EDGE_LEAD, '').replace(EDGE_TAIL, '').replace(/[.,;:!?¿¡]+$/u, '').trim();
  } while (q !== prev);
  return q;
}
const engineOf = (s) => ENGINES.find(([, re]) => re.test(s) || re.test(`en ${s}`))?.[0] || null;

/** { engine: 'maps'|'play'|'wikipedia'|'amazon'|'instagram'|'tiktok', query } or null (no engine word, no query, or not a search). */
export function searchParse(text) {
  const said = String(text ?? '').trim().replace(/[.!¡¿?？。]+$/u, '').trim();
  if (!said || said.split(/\s+/).length > 14) return null;
  const low = said.toLowerCase();
  // the query as you wrote it (its case), when the lowercase text lines up with the original
  const orig = (sub) => { const i = low.indexOf(sub); return low.length === said.length && i >= 0 ? said.slice(i, i + sub.length) : sub; };
  const out = (engine, raw) => {
    const q = cleanQuery(raw);
    if (!q || q.split(/\s+/).length > 8) return null;
    return { engine, query: orig(q) };
  };
  for (const re of DIRECTIONS) {
    const m = re.exec(low);
    if (m) return out('maps', m[1]);
  }
  const ja = JA_ENGINE.exec(low);
  if (ja) {
    const engine = engineOf(ja[2]);
    return engine ? out(engine, ja[1]) : null;
  }
  const verb = VERB_S.exec(low);
  if (!verb) return null;
  const rest = low.slice(verb[0].length);
  for (const [engine, re] of ENGINES) {
    const m = re.exec(rest);
    if (m) return out(engine, `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`);
  }
  return null;
}
