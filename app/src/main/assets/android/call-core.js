// "Capri, llama a mamá" (1.14.0, Emma: "le pedí llamar por teléfono y no jalo"): this understands WHO you want to call,
// in her 9 languages and in the many ways people say it ("llámale a Ana", "quiero llamar al doctor", "hazle una llamada a
// mi mamá", "give Sam a call", "ruf Mama an", "お母さんに電話して"), and picks the right person out of your contacts,
// forgiving what the recognizer gets wrong ("llama a Anna", "marca a Jose Luiz", "mama" for "Mamá ❤"). No window and no
// network in here (it runs in Node too, see tools/tests/call-core.test.mjs): the phone's contacts are given to it.

import { norm, PURE } from './home-core.js';

const POLITE = '(?:capri|oye|ok|hey|por favor|please|s il te plait|s il vous plait|quiero|necesito|puedes|podrias|me puedes|me podrias|me ayudas a|can you|could you|would you|will you|i want to|i wanna|i need to|i d like to|i would like to|let s|veux tu|peux tu|pouvez vous|pourrais tu|je veux|j aimerais|quero|preciso|voce pode|pode|vamos|bitte|kannst du|konntest du|ich will|ich mochte|ich moechte|potresti|puoi|voglio|vorrei|ya|ahora|now|please|тебе нужно|пожалуйста|хочу|можешь|ты можешь|ты не мог бы|мне нужно|ban co the|vui long|lam on|toi muon|minh muon|hay)';
const LEAD = new RegExp(`^(?:${POLITE}\\s+)*`);

// each: [regex over the normalized text, group index of who]. Tried in order; the first that fits wins.
const PREP = '(?:(?:a|al|a la|a los|con|para|pra|pro|to|up|au|aux|a l|an|bei|mit|per|cho|toi|den)\\s+)?';
const FORMS = [
  // español
  [new RegExp(`^(?:llama(?:le|les|r)?|llamen?|marca(?:le|r)?|telefonea(?:le|r)?|echale una llamada|dale una llamada|haz(?:le|me)? una llamada|hazle una llamada|hacer(?:le)? una llamada|realiza(?:r)? una llamada|haz un llamado|comunicame|comunicanos|conectame|ponme|pasame)\\s+(?:a la|a los|a las|a|al|con)\\s+(.+)$`), 1],
  [new RegExp(`^(?:llama(?:le|r)?|marca(?:le|r)?|telefonea(?:r)?)\\s+(?:el\\s+|al\\s+)?((?:numero\\s+)?[\\d+][\\d\\s+().-]{2,}.*)$`), 1],
  [new RegExp(`^(?:llamada|una llamada)\\s+(?:a|al)\\s+(.+)$`), 1],
  // English
  [new RegExp(`^give\\s+(.+?)\\s+a\\s+(?:call|ring|buzz)$`), 1],
  [new RegExp(`^(?:make|place)\\s+a\\s+(?:phone\\s+)?call\\s+(?:to|with)\\s+(.+)$`), 1],
  [new RegExp(`^(?:call(?:\\s+up)?|phone|ring|dial|telephone|contact|get\\s+me)\\s+(?:to\\s+)?(.+)$`), 1],
  // français
  [new RegExp(`^(?:appelle|appeler|appelez|telephone|telephoner|passe un appel a|fais un appel a|faire un appel a|joins|contacte)\\s+(?:a\\s+|au\\s+|aux\\s+)?(.+)$`), 1],
  // português
  [new RegExp(`^(?:liga|ligar|ligue|telefona|telefonar|disca|discar|chama|chamar|faca uma ligacao|fazer uma ligacao|faz uma ligacao)\\s+(?:para\\s+|pra\\s+|pro\\s+|a\\s+|ao\\s+|pa\\s+)?(.+)$`), 1],
  // русский
  [/^(?:позвони|позвоните|звони|набери|наберите|вызови|дозвонись до|позвонить|набрать|позвони по номеру)\s+(.+)$/u, 1],
  // tiếng Việt (norm() already took the tones off)
  [new RegExp(`^(?:goi dien thoai|goi dien|goi dt|goi|quay so|alo)\\s+${PREP}(.+)$`), 1, 'vi'],
  // deutsch
  [/^(?:ruf|rufe|ruft)\s+(.+?)\s+an$/, 1],
  [/^(?:ruf an|rufe an|anrufen|telefoniere mit|telefonier mit|waehle|ruf|rufe)\s+(.+)$/, 1],
  [/^(?:mach|mache|machen)\s+(?:einen\s+)?anruf\s+(?:bei|an|zu)\s+(.+)$/, 1],
  // italiano
  [new RegExp(`^(?:chiama|chiamare|chiamami|telefona|telefonare|contatta|componi|fai una chiamata|fare una chiamata)\\s+(?:a\\s+|al\\s+|alla\\s+)?(.+)$`), 1],
];
// 日本語: "お母さんに電話して", "田中さんに電話", "0312345678に電話をかけて"
const JA = /^(.+?)(?:さん|ちゃん|くん)?(?:に|へ|を)?(?:電話(?:を)?(?:して|かけて|する|発信|お願い|したい|かけたい|してください|してくれ)?|でんわ(?:して|かけて)?|コール)$/u;
const JA2 = /^電話(?:を)?(?:して|かけて|する)?\s*(.+)$/u;

const SPOKEN = {
  cero: 0, zero: 0, oh: 0, uno: 1, un: 1, one: 1, um: 1, dos: 2, two: 2, deux: 2, dois: 2, tres: 3, three: 3, trois: 3,
  cuatro: 4, four: 4, quatre: 4, quatro: 4, cinco: 5, five: 5, cinq: 5, seis: 6, six: 6, siete: 7, seven: 7, sept: 7, sete: 7,
  ocho: 8, eight: 8, huit: 8, oito: 8, nueve: 9, nine: 9, neuf: 9, nove: 9,
};
const NUMBER_FILLER = /\b(?:el|al|la|le|the|o|um|numero|number|nummer|so|no|phone|telefono|telefon|dt|del|de|at|on)\b/g;

// Words people use for family and the like, in every language: "mamá" finds "Mom ❤", "Madre", "Mami"…
const FAMILY = [
  ['mama', 'mami', 'mamita', 'madre', 'mom', 'mum', 'mommy', 'mother', 'mamma', 'mamie', 'maman', 'mae', 'mamae', 'мама', 'мамa', 'мать', 'mutti', 'mutter', 'me', 'okaasan', 'haha', 'お母さん', 'おかあさん', 'ママ', '母'],
  ['papa', 'papi', 'papito', 'padre', 'dad', 'daddy', 'father', 'pop', 'pere', 'pai', 'папа', 'отец', 'vati', 'vater', 'bo', 'otosan', 'chichi', 'お父さん', 'おとうさん', 'パパ', '父'],
  ['abuela', 'abuelita', 'grandma', 'grandmother', 'granny', 'nana', 'nonna', 'oma', 'grand mere', 'mamie', 'vovo', 'avo', 'бабушка', 'ba', 'おばあちゃん', 'おばあさん'],
  ['abuelo', 'abuelito', 'grandpa', 'grandfather', 'granddad', 'nonno', 'opa', 'grand pere', 'papi', 'vovo', 'avo', 'дедушка', 'ong', 'おじいちゃん', 'おじいさん'],
  ['hermano', 'brother', 'bro', 'frere', 'irmao', 'fratello', 'bruder', 'брат', 'anh', '兄', '弟', 'お兄ちゃん'],
  ['hermana', 'sister', 'sis', 'soeur', 'irma', 'sorella', 'schwester', 'сестра', 'chi', '姉', '妹', 'お姉ちゃん'],
  ['esposa', 'mi esposa', 'wife', 'femme', 'esposa', 'moglie', 'frau', 'жена', 'vo', '妻', '嫁'],
  ['esposo', 'marido', 'husband', 'mari', 'maridо', 'marito', 'mann', 'ehemann', 'муж', 'chong', '夫', '旦那'],
  ['novia', 'girlfriend', 'gf', 'copine', 'namorada', 'fidanzata', 'freundin', 'девушка', 'nguoi yeu', '彼女'],
  ['novio', 'boyfriend', 'bf', 'copain', 'namorado', 'fidanzato', 'freund', 'парень', '彼氏'],
  ['tia', 'aunt', 'auntie', 'tante', 'zia', 'тётя', 'тетя', 'co', 'di', 'おば'],
  ['tio', 'uncle', 'oncle', 'zio', 'onkel', 'дядя', 'chu', 'bac', 'おじ'],
  ['casa', 'home', 'maison', 'lar', 'casa', 'zuhause', 'дом', 'nha', '家', '自宅'],
  ['trabajo', 'work', 'office', 'oficina', 'travail', 'bureau', 'trabalho', 'arbeit', 'buro', 'lavoro', 'работа', 'офис', 'cong ty', '仕事', '会社'],
  ['doctor', 'doctora', 'dr', 'dra', 'doc', 'medico', 'docteur', 'arzt', 'dottore', 'врач', 'доктор', 'bac si', 'お医者さん', '医者'],
  ['michael', 'mike', 'mick', 'miguel', 'mikhail', 'михаил', 'миша'],
  ['william', 'bill', 'billy', 'will', 'guillermo', 'wilhelm'],
  ['robert', 'bob', 'rob', 'roberto', 'robby'],
  ['james', 'jim', 'jimmy', 'santiago', 'diego'],
  ['john', 'johnny', 'juan', 'jean', 'joao', 'johann', 'hans', 'giovanni', 'иван', 'ваня'],
  ['joseph', 'joe', 'jose', 'pepe', 'giuseppe', 'josef'],
  ['francisco', 'paco', 'pancho', 'frank', 'fran', 'francois', 'francesco'],
  ['alejandro', 'alex', 'alexander', 'alexandre', 'alessandro', 'sasha', 'саша', 'александр'],
  ['elizabeth', 'liz', 'beth', 'isabel', 'eli', 'lisa', 'elisabeth', 'elisabetta'],
  ['katherine', 'catherine', 'kate', 'katie', 'catalina', 'cathy', 'caterina', 'katharina'],
  ['margaret', 'maggie', 'margarita', 'marga', 'marguerite', 'greta'],
  ['daniel', 'dani', 'danny'],
  ['antonio', 'tony', 'anthony', 'toni', 'antoine', 'anton', 'antonino'],
  ['manuel', 'manu', 'manolo', 'emmanuel', 'emanuele'],
  ['ricardo', 'richard', 'rick', 'ricky', 'riccardo', 'richie'],
  ['eduardo', 'edward', 'eddie', 'lalo', 'edouard', 'edoardo', 'eduard'],
  ['fernando', 'nando', 'fer', 'ferdinand'],
  ['jorge', 'george', 'georges', 'giorgio', 'jorg', 'georg', 'жорж'],
  ['pedro', 'peter', 'pete', 'pierre', 'pedrito', 'piero', 'pietro', 'petr', 'пётр', 'петр', 'петя'],
  ['carlos', 'charles', 'charlie', 'carl', 'karl', 'carlo', 'карл'],
  ['luis', 'louis', 'luiz', 'lucho', 'luigi', 'ludwig'],
  ['ana', 'anna', 'anne', 'annie', 'ann', 'anita', 'аня', 'анна'],
  ['sofia', 'sophia', 'sophie', 'zofia', 'софия', 'соня'],
  ['sara', 'sarah', 'sally'],
  ['david', 'dave', 'davide'],
  ['andres', 'andrew', 'andy', 'andre', 'andrea', 'andreas', 'андрей'],
  ['nicolas', 'nick', 'nico', 'nicholas', 'nicolo', 'nikolaus', 'николай', 'коля'],
  ['alberto', 'albert', 'beto', 'albrecht'],
  ['maria', 'mary', 'mari', 'marie', 'marta', 'мария', 'маша'],
  ['jesus', 'chuy', 'jesu'],
  ['guadalupe', 'lupe', 'lupita'],
  ['maximiliano', 'max', 'maxi', 'maxime', 'massimo'],
  ['sebastian', 'seba', 'sebastien'],
  ['gabriel', 'gabi', 'gabe'],
  ['rafael', 'rafa', 'raphael', 'raffaele'],
  ['enrique', 'henry', 'henri', 'enrico', 'heinrich', 'quique'],
  ['ignacio', 'nacho', 'ignatius'],
  ['ernesto', 'ernest', 'neto'],
  ['mateo', 'matthew', 'matt', 'mathieu', 'matteo', 'mateus', 'matias'],
  ['tomas', 'thomas', 'tom', 'tommy', 'tomasz', 'tommaso'],
  ['emergencias', 'emergency', 'urgence', 'emergencia', 'notruf', 'emergenza', '911', '112', '999', '065', '066', '911'],
];
const ALIAS = new Map();
FAMILY.forEach((g, i) => g.forEach((w) => { const k = norm(w); if (!ALIAS.has(k)) ALIAS.set(k, new Set()); ALIAS.get(k).add(i); }));

const ARTICLES = /^(?:mi|mis|mio|mia|my|ma|mon|mes|meu|minha|mein|meine|meinen|meiner|mio|mia|il|lo|el|la|le|l|los|las|the|o|a|um|uma|der|die|das|dem|den|мой|моя|моей|моему|мою|toi|doctor a)\s+/;
const POLITE_END = /\s+(?:por favor|please|s il te plait|s il vous plait|por fa|ahora|ya|now|bitte|per favore|пожалуйста|nhe|giup minh|ok)$/;
const KIND = [
  ['mobile', /\s+(?:al |a su |a |en el |en su |en mi |on (?:his |her |their |my )?|sur (?:son |son )?|no |em |im |sul )?(?:celular|cel|movil|mobil|mobile|cell|cellphone|handy|portable|telefonino|cellulare)$/],
  ['home', /\s+(?:al |a la |a |de |en |at )?(?:la casa|casa|home|domicilio|fijo|telefono fijo|landline|maison|zuhause|festnetz)$/],
  ['work', /\s+(?:al |a |del |de |en el |en |at |de la )?(?:trabajo|work|oficina|office|bureau|arbeit|ufficio)$/],
];

/** What you said as a call: { who, number, kind } (who '' = "llama" alone) or null when it isn't about calling. */
export function parseCall(text) {
  let t = norm(text).replace(/-/g, ' ').replace(/\s+/g, ' ');
  if (!t) return null;
  t = t.replace(LEAD, '').trim();
  let who = null;
  let vi = false;
  for (const [re, g, lang] of FORMS) {
    const m = re.exec(t);
    if (m) { who = m[g]; vi = lang === 'vi'; break; }
  }
  if (who == null) {
    const jp = JA.exec(t) || JA2.exec(t);
    if (jp && /電話|でんわ|コール/.test(t)) who = jp[1];
  }
  if (who == null) {
    // "llama" / "call" / "ruf an" alone: the dialer, empty
    if (/^(?:llama|llamar|llamada|marca|marcar|call|phone|dial|appelle|appeler|liga|ligar|chiama|ruf an|anrufen|позвони|звони|набери|goi dien|goi|電話|でんわ)$/u.test(t)) return { who: '', number: '', kind: null };
    return null;
  }
  who = who.replace(POLITE_END, '').trim();
  let kind = null;
  for (const [k, re] of KIND) if (re.test(who) && who.replace(re, '').trim()) { kind = k; who = who.replace(re, '').trim(); break; }
  who = who.replace(POLITE_END, '').trim();
  if ((!vi && /^(?:me|mich|moi|mi|myself|us|nos|nosotros|you|ti|te)$/.test(who)) || (!vi && /^(?:me|mich)\s/.test(who)) || /^(?:of duty|of|center|centre|the|back|again|off|out|it a day|a taxi|a cab|an uber|me back)\b/.test(who)) return null;
  const number = numberOf(who);
  if (number) return { who: '', number, kind };
  const bare = who.replace(ARTICLES, '').replace(ARTICLES, '').trim();
  return { who: bare || who, whoRaw: who, number: '', kind };
}

/** "555 123 4567", "cinco cinco cinco uno dos tres…", "+52 33-1234-5678" → "+523312345678"; '' when it isn't a number. */
export function numberOf(s) {
  let t = String(s || '').toLowerCase().replace(NUMBER_FILLER, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const parts = t.split(' ').filter(Boolean);
  // spoken digits: only when they're all digits (three or more)
  if (parts.length >= 3 && parts.every((p) => p in SPOKEN || /^\+?\d+$/.test(p))) {
    t = parts.map((p) => (p in SPOKEN ? String(SPOKEN[p]) : p)).join('');
  }
  const compact = t.replace(/[\s().-]/g, '');
  if (/^\+?\d{3,15}$/.test(compact)) return compact;
  if (/^\+?[\d#*]{3,15}$/.test(compact)) return compact; // *123#
  return '';
}

const phon = (s) => s
  .replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/qu/g, 'k').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
  .replace(/z/g, 's').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/h/g, '').replace(/w/g, 'u')
  .replace(/(.)\1+/g, '$1').replace(/y/g, 'i').replace(/j/g, 'x').replace(/g(?=[ei])/g, 'x');

const tolerance = (len) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);
const tok = (s) => norm(s).replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);

function tokenScore(w, nameTokens) {
  let best = 0;
  const pw = phon(w);
  for (const n of nameTokens) {
    if (n === w) best = Math.max(best, 100);
    else if (w.length >= 3 && n.startsWith(w)) best = Math.max(best, 85);
    else if (n.length >= 3 && w.startsWith(n) && w.length - n.length <= 2) best = Math.max(best, 70);
    else {
      const d = PURE.distance(w, n, tolerance(Math.max(w.length, n.length)));
      if (d <= tolerance(Math.max(w.length, n.length)) && Math.min(w.length, n.length) >= 3) best = Math.max(best, 80 - d * 10);
      else if (pw.length >= 3 && phon(n) === pw) best = Math.max(best, 70);
      else if (pw.length >= 4 && PURE.distance(pw, phon(n), 1) <= 1) best = Math.max(best, 55);
    }
    const a = ALIAS.get(w), b = ALIAS.get(n);
    if (a && b && [...a].some((x) => b.has(x))) best = Math.max(best, 88);
  }
  return best;
}

/** How well one contact's name fits what you said, 0-100. */
export function nameScore(who, name) {
  const w = tok(who);
  const n = tok(name);
  if (!w.length || !n.length) return 0;
  if (w.join(' ') === n.join(' ')) return 100;
  let sum = 0;
  for (const word of w) {
    const s = tokenScore(word, n);
    if (s < 50) return 0;
    sum += s;
  }
  const extra = Math.max(0, n.length - w.length);
  return Math.max(0, Math.round(sum / w.length) - extra * 2);
}

/**
 * Who, out of the contacts [{ name, nums: [{ n: '+52…', type: 1 home | 2 mobile | 3 work }] }]:
 * { status: 'one', name, number } | { status: 'many', options: [names] } | { status: 'none' }.
 */
export function decide(parsed, contacts) {
  const list = Array.isArray(contacts) ? contacts : [];
  const asks = [parsed.who, parsed.whoRaw].filter(Boolean);
  if (!asks.length) return { status: 'none' };
  const scored = [];
  const seen = new Set();
  for (const c of list) {
    if (!c?.name || !Array.isArray(c.nums) || !c.nums.length) continue;
    const key = norm(c.name);
    if (seen.has(key)) continue;
    seen.add(key);
    const score = Math.max(...asks.map((a) => nameScore(a, c.name)));
    if (score >= 55) scored.push({ c, score });
  }
  scored.sort((a, b) => b.score - a.score || a.c.name.length - b.c.name.length);
  if (!scored.length) return { status: 'none' };
  const top = scored[0];
  const close = scored.filter((s) => s.score >= top.score - 4);
  if (close.length > 1 && top.score < 100) return { status: 'many', options: close.slice(0, 3).map((s) => s.c.name) };
  return { status: 'one', name: top.c.name, number: pick(top.c.nums, parsed.kind) };
}

const KIND_TYPE = { home: 1, mobile: 2, work: 3 };
function pick(nums, kind) {
  const want = KIND_TYPE[kind];
  return (nums.find((x) => x.type === want) || nums.find((x) => x.type === 2) || nums[0]).n;
}
