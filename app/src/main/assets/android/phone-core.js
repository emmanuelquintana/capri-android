// "Capri, llama a mamá" / "call 555 123 4567" / "hazme una llamada a Juan" (1.13.0, Emma: "le pedí llamar por teléfono y
// no jala"): reads a call request in her 9 languages and says who to call: a number written out, or a name to look up
// in your contacts. Pure (no DOM, no phone), so it runs in Node too (tools/tests/phone-core.test.mjs).

// what may come before the verb: "por favor", "quiero", "puedes", "can you", "je veux", "kannst du"…
const LEAD = '(?:(?:por favor|please|oye|ok|okay|hey|capri|favor de|quiero|necesito|puedes|podr[ií]as|me puedes|me podr[ií]as|ay[uú]dame a|can you|could you|would you|will you|i want to|i need to|i(?:’|\')d like to|i would like to|let(?:’|\')s|je veux|je voudrais|peux-tu|tu peux|pouvez-vous|quero|preciso|voc[êe] pode|pode|можешь|пожалуйста|хочу|мне нужно|tôi muốn|mình muốn|cho mình|giúp mình|hãy|vui lòng|ich will|ich möchte|ich muss|kannst du|könntest du|bitte|voglio|devo|puoi|potresti|per favore|vamos a)[\\s,]+)*';
const PREP = '(?:a|al|a la|a los|a las|con|to|with|à|au|aux|avec|para|pra|pro|na|no|à|для|с|cho|với|an|mit|a|al|alla|allo|ai|con)';
const POLITE_TAIL = /[\s,.!?]*(?:por favor|please|s’il te plaît|s'il te plaît|s’il vous plaît|por gentileza|bitte|per favore|пожалуйста|ahora(?: mismo)?|ya|now|right now|maintenant|agora|сейчас|bây giờ|jetzt|adesso|rápido|quickly)[\s,.!?]*$/iu;

// [regex, which group is who] (all tried, whatever the app's language: people mix)
const PATTERNS = [
  // es
  [new RegExp(`^${LEAD}(?:ll[aá]ma(?:r|le|les|lo|la)?|marca(?:r|le)?|m[aá]rcale|telefonea(?:r|le)?|llamar)\\s+(?:por\\s+tel[eé]fono\\s+)?(?:${PREP}\\s+)?(.+)$`, 'iu'), 1],
  [new RegExp(`^${LEAD}(?:haz(?:me|le)?|hacer(?:le)?|realiza|hagas)\\s+una\\s+llamada(?:\\s+telef[oó]nica)?\\s+(?:${PREP}\\s+)?(.+)$`, 'iu'), 1],
  [new RegExp(`^${LEAD}(?:comun[ií]came|p[oó]nme|ponme)\\s+con\\s+(.+)$`, 'iu'), 1],
  // "quiero hacer una llamada", "make a call": the phone, no one yet
  [new RegExp(`^${LEAD}(?:hacer|haz(?:me)?|realizar)\\s+una\\s+llamada$`, 'iu'), 1],
  // en
  [new RegExp(`^${LEAD}(?:call(?:\\s+up)?|phone|ring|dial|give)\\s+(?!me\\b)(.+?)(?:\\s+a\\s+(?:call|ring|buzz))?$`, 'iu'), 1],
  [new RegExp(`^${LEAD}(?:make|do|place)\\s+(?:a\\s+)?(?:phone\\s+)?call\\s+(?:${PREP}\\s+)?(.+)$`, 'iu'), 1],
  // fr
  [new RegExp(`^${LEAD}(?:appelle|t[ée]l[ée]phone|compose|passe\\s+un\\s+appel|fais\\s+un\\s+appel|appeler)\\s+(?!-?moi\\b)(?:${PREP}\\s+)?(.+)$`, 'iu'), 1],
  // pt
  [new RegExp(`^${LEAD}(?:liga(?:r)?|telefona(?:r)?|chama(?:r)?\\s+por\\s+telefone|faz(?:er)?\\s+uma\\s+liga[çc][ãa]o|disca)\\s+(?:(?:para|pra|pro|a|o|à)\\s+)?(.+)$`, 'iu'), 1],
  // ru
  [new RegExp(`^${LEAD}(?:позвони|звони|набери|позвонить|набрать|сделай\\s+звонок)\\s+(?!мне\\b)(?:(?:на|для|по)\\s+)?(.+)$`, 'iu'), 1],
  // vi
  [new RegExp(`^${LEAD}(?:gọi\\s+điện\\s+(?:thoại\\s+)?(?:cho|tới|đến)|gọi\\s+(?:cho|tới|đến)|gọi|bấm\\s+số|quay\\s+số)\\s+(?:cho\\s+)?(.+)$`, 'iu'), 1],
  // de: "ruf Mama an", "ruf mal Mama an", "rufe Mama an", "anrufen"
  [new RegExp(`^${LEAD}(?:ruf|rufe)\\s+(?:(?:mal|bitte)\\s+)*(.+?)\\s+an$`, 'iu'), 1],
  [new RegExp(`^${LEAD}(?:telefoniere\\s+mit|w[äa]hle|wähle)\\s+(.+)$`, 'iu'), 1],
  [new RegExp(`^${LEAD}(?:ruf|rufe)\\s+(?:mal\\s+)?(?:bei|die nummer)\\s+(.+?)(?:\\s+an)?$`, 'iu'), 1],
  // it
  [new RegExp(`^${LEAD}(?:chiama(?:re)?|telefona(?:re)?|componi|fai\\s+una\\s+chiamata|fammi\\s+una\\s+chiamata)\\s+(?!mi\\b)(?:(?:a|al|alla|allo|il|la|lo)\\s+)?(.+)$`, 'iu'), 1],
  // ja: "ママに電話して", "ママに電話をかけて", "電話して ママ"
  [/^(.+?)\s*(?:に|へ)\s*(?:電話|でんわ)(?:を)?\s*(?:して|かけて|かけてくれる|したい|する|ちょうだい|お願い)/u, 1],
  [/^(?:電話|でんわ)(?:を)?\s*(?:して|かけて)\s*(.+)$/u, 1],
];

// "how is she called", "call me Emma"…: not a call
const NOT_A_CALL = /ruf(?:e)?\s+(?:mich|mir|uns|dich)|\bnicht\b|call of duty|call center|call back|callback|ll[aá]mame|(?:c[oó]mo|como)\s+se\s+llama|se\s+llama|te\s+llamas|ll[aá]mame|ll[aá]mame\s+(?:por|\p{L})|me\s+llamo|llamada\s+perdida|call\s+me\b|is\s+called|called\b|s['’]appelle|appelle-moi|chiamami|come\s+si\s+chiama|heißt|nenn\s+mich|как\s+(?:тебя|его|её)\s+зовут|зови\s+меня/iu;

const NUMBER_WORDS = {
  cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  zéro: 0, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 6 /* (placeholder, fixed below) */, huit: 8, neuf: 9,
  dois: 2, quatro: 4, sete: 7, oito: 8, nove: 9,
};
NUMBER_WORDS.sept = 7; NUMBER_WORDS.six = 6; NUMBER_WORDS.sete = 7;

/** "55 1234 5678", "+52 (55) 1234-5678", "cinco cinco uno dos…" → "5512345678", or '' if that isn't a number. */
export function numberOf(text) {
  let said = String(text || '').trim().replace(POLITE_TAIL, '');
  said = said.replace(/^(?:el|al|el n[uú]mero|al n[uú]mero|el tel[eé]fono|the number|the phone|le num[eé]ro|le|o n[uú]mero|o|il|il numero|número)\s+/iu, '');
  const tokens = said.split(/[\s-]+/).filter(Boolean);
  if (!tokens.length) return '';
  let out = '';
  for (const tok of tokens) {
    const low = tok.toLowerCase().replace(/[.,]$/, '');
    if (/^\+?[\d()./]+$/.test(low)) out += low.replace(/[^\d+]/g, '');
    else if (low in NUMBER_WORDS) out += NUMBER_WORDS[low];
    else if (/^(?:extensi[oó]n|ext|x|plus|m[aá]s)$/.test(low)) continue; // "+52" said as "más 52"
    else return '';
  }
  if (/^(?:m[aá]s|plus)\s/i.test(said) && !out.startsWith('+')) out = `+${out}`;
  const digits = out.replace(/\D/g, '');
  return digits.length >= 3 && digits.length <= 16 ? out : '';
}

// what to try for a name said in a family way: a contact may be saved as "Mamá", "Mom", "Mami"…
const FAMILY = [
  [/^(?:mi\s+)?(?:mam[aá]|mami|madre|mamita|mom|mum|mommy|mama|mother|maman|m[eè]re|m[ãa]e|мам[аеуы]?|мама|mẹ|má|ママ|お母さん|mutti|mama|mamma)$/iu, ['mamá', 'mama', 'mami', 'mamita', 'madre', 'mom', 'mum', 'mother', 'maman', 'mãe', 'мама', 'mẹ', 'mutti', 'mamma']],
  [/^(?:mi\s+)?(?:pap[aá]|papi|padre|papito|dad|daddy|father|papa|p[eè]re|pai|папа|bố|ba|パパ|お父さん|vati|babbo|pap[aà])$/iu, ['papá', 'papa', 'papi', 'papito', 'padre', 'dad', 'father', 'père', 'pai', 'папа', 'bố', 'vati', 'babbo']],
  [/^(?:mi\s+)?(?:esposa|mujer|novia|wife|girlfriend|femme|copine|esposa|namorada|жена|vợ|妻|frau|moglie)$/iu, ['esposa', 'mujer', 'novia', 'wife', 'girlfriend', 'amor', 'love', 'mi amor', 'femme', 'namorada']],
  [/^(?:mi\s+)?(?:esposo|marido|novio|husband|boyfriend|mari|copain|namorado|муж|chồng|夫|mann|marito)$/iu, ['esposo', 'marido', 'novio', 'husband', 'boyfriend', 'amor', 'love', 'mi amor', 'mari', 'namorado']],
  [/^(?:mi\s+)?(?:hermana|sister|s[œo]eur|irm[ãa]|сестра|chị|em gái|姉|妹|schwester|sorella)$/iu, ['hermana', 'sister', 'sœur', 'irmã', 'сестра', 'chị', 'schwester', 'sorella']],
  [/^(?:mi\s+)?(?:hermano|brother|fr[eè]re|irm[ãa]o|брат|anh|兄|弟|bruder|fratello)$/iu, ['hermano', 'brother', 'frère', 'irmão', 'брат', 'anh', 'bruder', 'fratello']],
  [/^(?:mi\s+)?(?:abuela|grandma|grandmother|grand-m[eè]re|av[óo]|бабушка|bà|祖母|oma|nonna)$/iu, ['abuela', 'abuelita', 'grandma', 'grandmother', 'mamie', 'avó', 'бабушка', 'bà', 'oma', 'nonna']],
  [/^(?:mi\s+)?(?:abuelo|grandpa|grandfather|grand-p[eè]re|av[ôo]|дедушка|ông|祖父|opa|nonno)$/iu, ['abuelo', 'abuelito', 'grandpa', 'grandfather', 'papi', 'avô', 'дедушка', 'ông', 'opa', 'nonno']],
];

// "mi", "a la", "el", "my", "ma"… before a name
const ARTICLE = /^(?:mi|mis|tu|su|el|la|los|las|al|a la|a|my|the|ma|mon|mes|le|les|l['’]|minha|meu|o|os|as|um|uma|мой|моя|моему|моей|мою|mein|meine|meinen|der|die|das|den|dem|il|lo|i|gli|mio|mia|của tôi|bạn|anh|chị|em)\s+/iu;
const HONORIFIC = /(?:さん|ちゃん|くん|様)$/u;

/**
 * { who, number } for what's said, or null if it isn't a call request.
 * `who` is what to say back ("mamá", "555 123 4567"); `number` is set when the digits were said;
 * `names` (when there's no number) are the names to look for in the contacts, best first.
 */
export function parseCall(text) {
  const said = String(text || '').trim().replace(/[¿¡?!]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!said || said.length > 120 || NOT_A_CALL.test(said)) return null;
  const words = said.split(/\s+/).length;
  if (words > 14) return null;
  for (const [re] of PATTERNS) {
    const m = re.exec(said);
    if (!m) continue;
    let target = String(m[1] || '').replace(POLITE_TAIL, '').replace(/[.,;:!?]+$/, '').trim();
    target = target.replace(/\s+por\s+tel[eé]fono$/iu, '').replace(/^(?:por\s+tel[eé]fono\s+(?:a\s+)?)/iu, '').trim();
    if (!target || /^(?:a|al|to|à|para|pra|con|with|cho|an)$/iu.test(target)) return { who: '', number: '', names: [] };
    const number = numberOf(target);
    if (number) return { who: number, number, names: [] };
    let name = target;
    for (let i = 0; i < 2; i++) name = name.replace(ARTICLE, '');
    name = name.replace(HONORIFIC, '').replace(/[.,;:!?]+$/, '').trim();
    if (!name || name.length > 40) return { who: '', number: '', names: [] };
    if (name.split(/\s+/).length > 4) return null; // (a sentence, not somebody)
    const family = FAMILY.find(([r]) => r.test(name) || r.test(`mi ${name}`));
    const names = family ? [...new Set([name, ...family[1]])] : [name];
    return { who: name, number: '', names };
  }
  return null;
}
