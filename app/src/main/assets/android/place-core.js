// "¿Dónde dejé…?" (1.17.0): Emma tells Capri where she put something ("guardé el pasaporte en el cajón") and asks later.
// The pure part (place.js keeps it in localStorage): what is meant, the matching and her words. What you say is understood HERE,
// with patterns, and never sent to an AI. We store WHERE things are, never secrets (sensitive() refuses those).
// No window, no bridge, so it runs in Node too (tools/tests/place-core.test.mjs).
//   parse(text):      { kind: 'put', what, where } | { kind: 'find', what, explicit } | { kind: 'list' }
//                     | { kind: 'forget', what, explicit } | { kind: 'forgetAll' } | null
//   normalize / bestMatch: how "las llaves" finds "mis llaves"; ties come back as `others`
//   emptyBook / readBook / putItem / removeItem: the book { v: 1, items: [{ what, where, t }] }, capped at 200
//   ageText / words_: when she was told, and her lines in the 9 languages

const MAX = 200;
const DAY = 86_400_000;

// ---- the words that are never part of what a thing is ("el pasaporte" = "pasaporte")
const DROP = new Set([
  // es
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'de', 'del', 'al', 'lo', 'a',
  // en
  'the', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'some',
  // fr
  'le', 'les', 'l', 'd', 'un', 'une', 'des', 'du', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'nos', 'votre', 'vos', 'leur', 'leurs',
  // pt
  'o', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'seus', 'suas', 'do', 'da', 'dos', 'das', 'em',
  // it
  'il', 'gli', 'i', 'mio', 'mia', 'miei', 'mie', 'tuo', 'tua', 'tuoi', 'tue', 'suo', 'sua', 'suoi', 'sue', 'della', 'dello', 'dei', 'degli', 'delle',
  // de
  'der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen', 'einem', 'einer', 'mein', 'meine', 'meinen', 'meinem', 'meiner', 'dein', 'deine', 'deinen', 'sein', 'seine', 'unser', 'unsere', 'ihr', 'ihre',
  // ru
  'мой', 'моя', 'моё', 'мое', 'мои', 'моего', 'моей', 'моим', 'моих', 'мою',
  // vi
  'của', 'cái', 'chiếc', 'những', 'các', 'tôi', 'mình',
]);

/** Lower case, accents out, split into words, the articles and possessives out; Japanese particles at the end out. */
export function normalize(s) {
  const base = String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’`]/g, "'");
  return base.split(/[^\p{L}\p{N}]+/u)
    .map((t) => t.replace(/(?:は|を|が|に|で|の|と|へ|も|って)+$/u, ''))
    .filter((t) => t && !DROP.has(t))
    .join(' ');
}

/** The stems of a thing's words: 4 letters, the plural "s"/"es" out ("llaves" → "llav", "keys" → "key"). */
export const stems = (s) => [...new Set(normalize(s).split(' ').filter(Boolean).map((t) => (t.length > 3 ? t.replace(/(?:es|s)$/u, '') : t).slice(0, 4)))];

// ---- what you say
const R = (strings, ...vals) => new RegExp(strings.raw.reduce((a, p, i) => a + p + (i < vals.length ? vals[i] : ''), ''), 'iu');

// the articles of each language, then a word (the stored what keeps them)
const DET_ES = '(?:el|la|los|las|mis?|tus?|sus?|nuestr[oa]s?|un|una|unos|unas|este|esta|estos|estas|ese|esa|esos|esas)';
const DET_FR = '(?:leurs|leur|les|le|la|l|mon|ma|mes|ton|ta|tes|ses|son|sa|notre|nos|votre|vos|un|une|des|du|ce|cette|ces)';
const DET_PT = '(?:os|as|um|uma|uns|umas|o|a|meu|minha|meus|minhas|seu|sua|seus|suas|nosso|nossa|nossos|nossas)';
const DET_IT = '(?:gli|il|lo|la|le|i|l|un|una|uno|mio|mia|miei|mie|tuo|tua|tuoi|tue|suo|sua|suoi|sue)';
const DET_DE = '(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|mein|meine|meinen|meinem|meiner|dein|deine|deinen|sein|seine|unser|unsere|ihr|ihre)';
// a what that starts with its article: "el pasaporte", "l'arbre", "un'auto"
const ART = (det) => `${det}(?:\\s|['’])\\S.*?`;

// the prepositions a place starts with (the where keeps it: "en el cajón", "dans le tiroir", "в ящике")
const ES_PREP = '(?:en|dentro de|debajo de|abajo de|bajo|encima de|sobre|detr[aá]s de|junto a|al lado de|cerca de|con|entre)';
const EN_PREP = '(?:in|inside|on|under|underneath|behind|near|next to|beside|with|between|into|above|below|by)';
const FR_PREP = '(?:dans|sur|sous|chez|derri[eè]re|devant|pr[eè]s de|[aà] c[oô]t[eé] de|avec|[aà]|au|aux|en|entre)';
const PT_PREP = '(?:em|dentro de|debaixo de|embaixo de|sob|atr[aá]s de|perto de|com|no|na|nos|nas|sobre|em cima de)';
const RU_PREP = '(?:в|во|на|под|за|у|около|рядом с|возле|внутри|между|среди|над)';
const VI_PREP = '(?:trong|dưới|trên|cạnh|sau|bên|ở|cùng với|với|giữa)';
const DE_PREP = '(?:in|im|auf|unter|hinter|neben|bei|zwischen|an|unterm|überm)';
const IT_PREP = '(?:in|nel|nella|nei|nelle|nello|sul|sulla|sui|sulle|sotto|sopra|dentro|dietro|accanto a|vicino a|con|da)';

// «acuérdate que…», «recuerda que…», «ojo, …» in front of a sentence
const LEAD = String.raw`(?:capri[,\s]+)?(?:(?:acu[eé]rdate|acu[eé]rdalo|recuerda|recu[eé]rdalo|ojo|oye|lembra|lembre|souviens[- ]toi|rappelle[- ]toi|ricordati|ricorda|merk dir|merke dir|denk daran|запомни)(?:\s+que|\s+de que|\s+dass|\s+che|,?\s+что)?[,\s]+)?`;

// the place, said by her in her own words (put) and then the words that ask for it (find)
const PUT = [
  // es: "guardé el pasaporte en el cajón", "dejé las llaves debajo de la planta", "mi pasaporte lo guardé en el cajón"
  R`^${LEAD}(?:yo\s+)?(?:ya\s+)?(?:guard[eé]|dej[eé]|puse|met[ií]|escond[ií]|coloqu[eé])\s+(?<what>${ART(DET_ES)})\s+(?<where>${ES_PREP}\s.+)$`,
  R`^(?<what>${ART(DET_ES)})\s+(?:lo|la|los|las)?\s*(?:guard[eé]|dej[eé]|puse|met[ií]|escond[ií])\s+(?<where>${ES_PREP}\s.+)$`,
  // es: "el pasaporte está en el cajón"
  R`^(?<what>${ART(DET_ES)})\s+(?:est[aá]n?|qued[oó]|qued[aá]ron?)\s+(?<where>${ES_PREP}\s.+)$`,
  // en: "I put my passport in the drawer", "I left my keys under the plant", "the spare key is under the plant"
  R`^${LEAD}(?:i(?:'|’)?ve\s+|i\s+)?(?:just\s+|also\s+|already\s+)?(?:put|left|stored|hid|kept|placed|stashed|saved|dropped)\s+(?<what>.+?)\s+(?<where>${EN_PREP}\s.+)$`,
  R`^(?<what>(?:the|my|our|your|his|her|their|a|an|some)\s.+?)\s+(?:is|are|was|were|'s)\s+(?:now\s+|still\s+)?(?<where>${EN_PREP}\s.+)$`,
  // fr: "j'ai mis mon passeport dans le tiroir", "mon passeport est dans le tiroir"
  R`^${LEAD}(?:j['’]ai)\s+(?:juste\s+|d[ée]j[aà]\s+)?(?:mis|laiss[eé]e?|rang[eé]e?|cach[eé]e?|pos[eé]e?|gard[eé]e?)\s+(?<what>${ART(DET_FR)})\s+(?<where>${FR_PREP}\s.+)$`,
  R`^(?<what>${ART(DET_FR)})\s+(?:est|sont)\s+(?<where>${FR_PREP}\s.+)$`,
  // pt: "guardei o passaporte na gaveta", "o passaporte está na gaveta"
  R`^${LEAD}(?:eu\s+)?(?:j[aá]\s+)?(?:guardei|deixei|coloquei|pus|escondi|botei)\s+(?<what>${ART(DET_PT)})\s+(?<where>${PT_PREP}\s.+)$`,
  R`^(?<what>${ART(DET_PT)})\s+(?:est[aá]|est[aã]o|ficou|ficaram)\s+(?<where>${PT_PREP}\s.+)$`,
  // ru: "я положила паспорт в ящик", "паспорт лежит в ящике" (no article in Russian)
  R`^${LEAD}(?:я\s+)?(?:вот\s+)?(?:положил[аи]?|положила|оставил[аи]?|оставила|спрятал[аи]?|спрятала|убрал[аи]?|убрала|сохранил[аи]?|сохранила)\s+(?<what>[\p{L}\s-]+?)\s+(?<where>${RU_PREP}\s[\p{L}\s\d-]+)$`,
  R`^(?<what>[\p{L}\s-]+?)\s+(?:лежит|лежат|находится|находятся|хранится|хранятся)\s+(?<where>${RU_PREP}\s[\p{L}\s\d-]+)$`,
  // vi: "tôi để hộ chiếu trong ngăn kéo", "chìa khóa nằm dưới chậu cây"
  R`^${LEAD}(?:(?:hôm nay|hôm qua|lúc nãy)\s+)?(?:tôi|mình|em)?\s*(?:đã\s+)?(?:để|cất|giấu|đặt|bỏ)\s+(?<what>.+?)\s+(?<where>${VI_PREP}\s.+)$`,
  R`^(?<what>.+?)\s+(?:đang\s+)?(?:nằm|được để|được cất|được giấu)\s+(?<where>${VI_PREP}\s.+)$`,
  // ja: "パスポートを引き出しに置いた", "パスポートは引き出しにあります"
  /^(?:(?:覚えて|おぼえて)[、,\s]*)?(?<what>.+?)を(?<where>.+?(?:に|の中に|の下に|の上に|の横に|の隣に|の裏に))(?:置いた|置いたよ|置きました|しまった|しまいました|入れた|入れました|おいた|おきました|隠した|隠しました|預けた|預けました)$/u,
  /^(?<what>.+?)は(?<where>.+?(?:に|の中に|の下に|の上に|の横に|の隣に|の裏に))(?:あります|ある|あるよ|ありました|あったよ)$/u,
  // de: "Ich habe den Pass in die Schublade gelegt", "Der Ersatzschlüssel ist unter der Pflanze"
  R`^${LEAD}(?:ich\s+)?(?:habe|hab|hatte)\s+(?<what>${ART(DET_DE)})\s+(?<where>${DE_PREP}\s.+?)\s+(?:gelegt|gestellt|gesteckt|versteckt|aufbewahrt|abgelegt|verstaut|hingelegt|hingestellt)$`,
  R`^(?<what>${ART(DET_DE)})\s+(?:ist|liegt|steht|sind|liegen|stehen)\s+(?<where>${DE_PREP}\s.+)$`,
  // it: "ho messo il passaporto nel cassetto", "le chiavi sono sul tavolo"
  R`^${LEAD}(?:ho|l['’]ho)\s+(?:messo|lasciato|nascosto|riposto|tenuto)\s+(?<what>${ART(DET_IT)})\s+(?<where>${IT_PREP}\s.+)$`,
  R`^(?<what>${ART(DET_IT)})\s+(?:è|sono|si trova|si trovano)\s+(?<where>${IT_PREP}\s.+)$`,
];

// «¿dónde dejé…?» (explicit: she put it somewhere, you want it back) and «¿dónde está…?» (generic: any question about a thing)
const FIND_EXPLICIT = [
  R`^(?:capri[,\s]+)?(?:(?:sabes|te acuerdas|recuerdas|me acuerdo)\s+(?:de\s+)?)?d[oó]nde\s+(?:dej[eé]|guard[eé]|puse|met[ií]|escond[ií]|coloqu[eé]|dejaste|guardaste|pusiste|met[ií]ste|escondiste|hab[ií]a (?:dejado|guardado|puesto|escondido)|tengo guardad[oa]|ten[ií]a guardad[oa])\s+(?<what>.+)$`,
  R`^(?:capri,?\s+)?(?:do you (?:remember|know) )?where (?:did|do|have|had) i (?:put|leave|left|store|stored|keep|kept|hide|hid|hidden|place|placed|save|saved|stash|stashed|drop|dropped) (?<what>.+)$`,
  R`^(?:capri[,\s]+)?o[uù] (?:(?:est-ce que )?j['’](?:ai|avais)|ai-je|avais-je)\s+(?:bien\s+|donc\s+)?(?:mis|laiss[eé]|rang[eé]|cach[eé]|pos[eé]|gard[eé]|fourr[eé])\s*(?<what>.+)$`,
  R`^(?:capri[,\s]+)?onde (?:é que )?(?:eu )?(?:coloquei|deixei|guardei|pus|escondi|botei|larguei)\s+(?<what>.+)$`,
  R`^(?:капри[,\s]+)?(?:где|куда)\s+(?:же\s+)?(?:я\s+)?(?:положил[аи]?|положила|оставил[аи]?|оставила|спрятал[аи]?|спрятала|убрал[аи]?|убрала|сохранил[аи]?|сохранила)\s+(?<what>.+)$`,
  R`^(?:(?:hôm qua|hôm trước|lúc nãy)\s+)?(?:tôi|mình|em)?\s*(?:đã\s+)?(?:để|cất|giấu|đặt|bỏ)\s+(?<what>.+?)\s+(?:ở đâu|chỗ nào)\s*(?:nhỉ|vậy|thế|rồi|nữa)?$`,
  /^(?<what>.+?)(?:を|は)?どこに(?:置いた|しまった|入れた|隠した|預けた)(?:っけ|か|の)?$/u,
  R`^wo\s+(?:habe|hab|hatte)\s+ich\s+(?<what>.+?)(?:\s+(?:habe|hab|hingelegt|hingestellt|versteckt|abgelegt|gelassen|verstaut|aufbewahrt|gelegt|gestellt))*\s*$`,
  R`^dove\s+(?:ho|avrei)\s+(?:messo|lasciato|riposto|nascosto|tenuto)\s+(?<what>.+)$`,
];
const FIND_GENERIC = [
  R`^(?:capri[,\s]+)?(?:(?:sabes|te acuerdas|recuerdas)\s+(?:de\s+)?)?d[oó]nde\s+(?:est[aá]n?|anda[n]?|queda[n]?|qued[oó]|qued[aá]ron|se encuentran?|se mete[n]?)\s+(?<what>.+)$`,
  R`^(?:capri[,\s]+)?(?:do you (?:know|remember) )?where(?:'s|’s| is| are) (?<what>.+)$`,
  R`^(?:capri[,\s]+)?o[uù] (?:est|sont|se trouve|se trouvent|se cache|se cachent)\s+(?<what>.+)$`,
  R`^(?:capri[,\s]+)?(?:onde (?:est[aá]|est[aã]o|fica|ficou|ficaram)|cad[eê])\s+(?<what>.+)$`,
  R`^(?:где|куда)\s+(?:же\s+)?(?:находится|находятся|лежит|лежат|сейчас)?\s*(?<what>.+)$`,
  R`^(?:(?:bây giờ|giờ)\s+)?(?<what>.+?)\s+(?:đang\s+)?(?:ở đâu|đâu rồi|nằm đâu)\s*(?:nhỉ|vậy|thế|rồi)?$`,
  /^(?<what>.+?)は(?:どこ|どこに)(?:ある|あるの|あったっけ|だっけ|でしたっけ|ですか|いる)?$/u,
  R`^wo\s+(?:ist|sind|liegt|liegen|steckt|stecken|bleibt)\s+(?<what>.+)$`,
  R`^dov(?:'|’)(?:è|e|sono)\s+(?<what>.+)$`,
  R`^dove\s+(?:sono|è|si trova|si trovano)\s+(?<what>.+)$`,
];

// «olvida dónde dejé el pasaporte» (explicit) and «ya saqué el pasaporte» / «I took the passport out» (the thing is no longer there)
const FORGET_EXPLICIT = [
  R`^(?:capri[,\s]+)?(?:olv[ií]date|olvida|borra)\s+(?:de\s+)?(?:d[oó]nde|donde)\s+(?:dej[eé]|guard[eé]|puse|met[ií]|escond[ií]|coloqu[eé]|tengo)\s+(?<what>.+)$`,
  R`^(?:capri,?\s+)?forget (?:where|about where) (?:i )?(?:put|left|stored|store|hid|kept|placed|saved)\s+(?<what>.+)$`,
  R`^forget where (?<what>.+?)(?: is| are)?$`,
  R`^(?:oublie|oublies)\s+o[uù] (?:j['’]ai|ai-je)\s+(?:mis|laiss[eé]|rang[eé]|cach[eé]|pos[eé]|gard[eé])\s+(?<what>.+)$`,
  R`^esque[cç]e\s+onde (?:eu )?(?:coloquei|deixei|guardei|pus|escondi|botei)\s+(?<what>.+)$`,
  R`^забудь,?\s*(?:где|куда)\s+(?:я\s+)?(?:положил[аи]?|положила|оставил[аи]?|оставила|спрятал[аи]?|спрятала|убрал[аи]?|убрала|сохранил[аи]?|сохранила)\s+(?<what>.+)$`,
  R`^dimentica\s+dove\s+(?:ho|l['’]ho)\s+(?:messo|lasciato|nascosto|riposto)\s+(?<what>.+)$`,
  R`^vergiss,?\s+wo\s+(?:ich\s+)?(?<what>.+?)(?:\s+(?:habe|hab|versteckt|hingelegt|gelegt|abgelegt|verstaut|aufbewahrt|hingestellt|gestellt))*\s*$`,
  /^(?<what>.+?)は?どこに(?:置いた|しまった|入れた|隠した|預けた)(?:か|っけ)?(?:忘れて|わすれて|忘れる|忘れよう)$/u,
];
const FORGET_STATEMENT = [
  R`^(?:ya\s+)?(?:saqu[eé]|quit[eé]|sac[eé])\s+(?<what>${ART(DET_ES)})(?:\s+(?:de|del|de la|de los|de las)\s.+)?$`,
  R`^(?:ya\s+)?no\s+(?:est[aá]n?)\s+(?<what>${ART(DET_ES)})(?:\s+(?:en|dentro de|debajo de|bajo|encima de|sobre|con)\s.+)?$`,
  R`^(?<what>${ART(DET_ES)})\s+ya no\s+(?:est[aá]n?)(?:\s.+)?$`,
  R`^(?:i\s+)?(?:already\s+)?(?:took|pulled|removed|got)\s+(?:out\s+)?(?<what>(?:the|my|our|your|his|her|their|a|an)\s.+?)(?:\s+out)?(?:\s+of\s.+)?$`,
  R`^(?<what>(?:the|my|our|your|his|her|their|a|an)\s.+?)\s+(?:is|are)\s+no longer\s+.+$`,
  R`^(?:j['’]ai\s+)?(?:d[ée]j[aà]\s+)?(?:sorti|retir[eé]|pris)\s+(?<what>${ART(DET_FR)})(?:\s+d[eu]s?\s.+)?$`,
  R`^(?<what>${ART(DET_FR)})\s+n['’]est (?:plus|pas)\s+.+$`,
  R`^(?:eu\s+)?(?:j[aá]\s+)?(?:tirei|peguei|retirei)\s+(?<what>${ART(DET_PT)})(?:\s+d[oa]s?\s.+)?$`,
  R`^(?:я\s+)?(?:уже\s+)?(?:вытащил[аи]?|вынул[аи]?|достал[аи]?|вытащила|достала|вынула)\s+(?<what>[\p{L}\s-]+?)(?:\s+(?:из|с)\s.+)?$`,
  R`^(?:ho\s+|l['’]ho\s+)?(?:già\s+)?(?:tirato fuori|preso|tolto)\s+(?<what>${ART(DET_IT)})(?:\s+(?:da|dal|dalla|dai|dalle)\s.+)?$`,
  R`^(?:ich\s+)?(?:habe\s+)?(?:den|die|das|meinen|meine|mein)\s+(?<what>.+?)\s+(?:herausgenommen|rausgenommen|rausgeholt|herausgeholt|entnommen)`,
  R`^(?<what>${ART(DET_DE)})\s+(?:ist|sind)\s+nicht mehr\s+.+$`,
  /^(?<what>.+?)を(?:取り出した|取り出しました|出した|出しました|持ち出した|持ち出しました)$/u,
];

// «borra todo lo que te dije que guardé» / «forget everything I told you I stored»: the lookahead keeps "todo lo que te dije de mi madre" out
const FORGET_ALL = [
  R`^(?:capri[,\s]+)?(?:borra|olvida|elimina|quita|olv[ií]date de)\s+(?:todo|todas?|todos)\b(?=.*(?:guard|dej|puse|pus|met[ií]|escond|coloc)).*$`,
  R`^(?:capri,?\s+)?(?:please\s+)?(?:forget|delete|erase|clear)\s+(?:all|everything)\b(?=.*\b(?:stored|store|put|left|hid|hide|kept|keep|placed|saved)\b).*$`,
  R`^(?:oublie|efface|supprime)\s+tout(?:e|es)?\b(?=.*(?:rang|mis|laiss|cach|pos|gard)).*$`,
  R`^(?:esque[cç]a|esquece|apague|apaga)\s+tudo\b(?=.*(?:guard|deix|coloc|pus|escond|botei)).*$`,
  R`^(?:забудь|удали|сотри)\s+(?:всё|все)\b(?=.*(?:полож|остав|спрят|убра|сохран)).*$`,
  R`^(?:quên|xóa)\s+(?:hết|tất cả)\b(?=.*(?:để|cất|giấu|đặt)).*$`,
  /^(?=.*(?:置いた|しまった|入れた|隠した|預けた)).*(?:全部|すべて|ぜんぶ)(?:忘れて|消して|削除して|忘れる).*$/u,
  R`^vergiss\s+(?:alles|alle)\b(?=.*(?:gelegt|versteckt|abgelegt|verstaut|aufbewahrt|hingelegt)).*$`,
  R`^(?:dimentica|cancella|elimina)\s+(?:tutto|tutte)\b(?=.*(?:messo|lasciato|nascosto|riposto)).*$`,
];

// «qué cosas guardé», «mis cosas guardadas», «what did I put away», «lista de lo que guardé»
const LIST = [
  R`^(?:capri[,\s]+)?(?:qu[eé] cosas? (?:te )?(?:guard[eé]|dej[eé]|puse|met[ií]|escond[ií]|coloqu[eé])|qu[eé] (?:guard[eé]|dej[eé]|puse|escond[ií])|qu[eé] (?:tengo|he) (?:guardado|escondido)|(?:mis )?cosas (?:guardadas|escondidas)|mis (?:escondites|lugares|guardados)|lista de (?:lo que|las cosas que|lo que te) (?:guard[eé]|dej[eé]|puse|met[ií]|escond[ií])\w*)$`,
  R`^(?:capri,? )?(?:what (?:did|have) i (?:put|stored|store|left|hid|hidden|kept)(?: (?:away|anywhere|somewhere))?|(?:list|show) (?:me )?(?:of )?(?:what|everything|the things) (?:i )?(?:put|stored|left|hid|kept)|my (?:stored|hidden|saved) (?:things|stuff|places))$`,
  R`^(?:capri[,\s]+)?(?:qu['’]est-ce que j['’]ai (?:rang[eé]|laiss[eé]|cach[eé]|gard[eé]|mis)|mes (?:affaires|choses) (?:rang[eé]es|cach[eé]es|gard[eé]es)|liste de ce que j['’]ai (?:rang[eé]|laiss[eé]|cach[eé]|gard[eé]|mis))$`,
  R`^(?:capri[,\s]+)?(?:o que (?:eu )?(?:guardei|deixei|escondi|coloquei|pus)|minhas coisas (?:guardadas|escondidas)|lista do que (?:eu )?(?:guardei|deixei|escondi))$`,
  R`^(?:капри[,\s]+)?(?:что я (?:спрятал[аи]?|спрятала|положил[аи]?|положила|оставил[аи]?|оставила|убрал[аи]?|убрала|сохранил[аи]?|сохранила)|мои (?:спрятанные|сохранённые|сохраненные) (?:вещи|места)|список (?:того|всего),?\s+что я (?:спрятал|положил|оставил|убрал|сохранил)\w*)$`,
  R`^(?:mình\s+)?(?:đã\s+)?(?:cất|giấu|để) (?:những )?(?:gì|cái gì|đồ gì)(?:\s+rồi)?$`,
  R`^danh sách (?:những )?(?:thứ|đồ|chỗ) (?:đã )?(?:cất|giấu|để)`,
  /^(?:今まで|私が)?(?:何を|なにを)(?:しまった|置いた|隠した|入れた|預けた)(?:っけ|か)?$/u,
  /^(?:しまった|置いた|隠した|入れた|預けた)(?:もの|物)(?:の)?(?:一覧|リスト)$/u,
  R`^(?:was habe ich (?:wo )?(?:versteckt|aufbewahrt|abgelegt|gelegt|verstaut|hingelegt)|liste (?:meiner |aller )?(?:verstecke|sachen|verstauten sachen))$`,
  R`^(?:cosa ho (?:messo|lasciato|nascosto|riposto)(?: via)?|(?:lista|elenco) (?:di )?(?:quello|ciò) che ho (?:messo|lasciato|nascosto|riposto)|le mie cose (?:nascoste|riposte|messe via))$`,
];

const QWORD = /d[oó]nde|donde|where|\bwo\b|\bdove\b|\bonde\b|où|где|куда|đâu|どこ/iu;
const QUESTION = /^\s*[¿]|[?？]\s*$/u;
const TIME_RX = /^(?:a las?|a la|à|at|um|alle|às?|a)\s+\d/iu;
const IDIOM_RX = /^(?:en paz|en prisa|en silencio|a tiempo|de nuevo|in a hurry|in a rush|on purpose|on time|à temps|en retard|em paz|com pressa|в спешке|на всякий)/iu;
const PRONOUNS = new Set(['lo', 'la', 'los', 'las', 'le', 'les', 'eso', 'esto', 'it', 'that', 'this', 'ça', 'cela', 'isso', 'isto', 'questo', 'quello', 'это', 'то', 'それ', 'これ', 'đó', 'cái đó', 'ihn', 'sie', 'es', 'das', 'lo']);

const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^[¿¡\s]+/u, '').replace(/[\s?？!！.。…]+$/u, '').trim();
const okPhrase = (x) => { const t = String(x || '').trim(); return t.length >= 2 && t.length <= 80 && !QWORD.test(t) && normalize(t) !== ''; };
const okWhere = (x) => okPhrase(x) && !TIME_RX.test(x) && !IDIOM_RX.test(x);
const okThing = (x) => okPhrase(x) && !PRONOUNS.has(String(x).trim().toLowerCase());

/**
 * What a sentence means for her place book, or null (then it is anything else). A question is find or list, never a put.
 * `explicit` on find/forget: the words said «dónde dejé» / «where did I put» (not just «dónde está»).
 */
export function parse(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 200) return null;
  const question = QUESTION.test(raw);
  const s = clean(raw);
  if (!s) return null;
  const hit = (list) => { for (const re of list) { const m = re.exec(s); if (m) return m; } return null; };
  if (hit(FORGET_ALL)) return { kind: 'forgetAll' };
  if (hit(LIST)) return { kind: 'list' };
  let m = hit(FORGET_EXPLICIT);
  if (m && okThing(m.groups.what)) return { kind: 'forget', what: m.groups.what.trim(), explicit: true };
  m = hit(FIND_EXPLICIT);
  if (m && okThing(m.groups.what)) return { kind: 'find', what: m.groups.what.trim(), explicit: true };
  m = hit(FIND_GENERIC);
  if (m && okThing(m.groups.what)) return { kind: 'find', what: m.groups.what.trim(), explicit: false };
  if (question) return null;
  m = hit(PUT);
  if (m && okPhrase(m.groups.what) && okWhere(m.groups.where) && stems(m.groups.what).length) {
    return { kind: 'put', what: m.groups.what.trim(), where: m.groups.where.trim() };
  }
  m = hit(FORGET_STATEMENT);
  if (m && okThing(m.groups.what)) return { kind: 'forget', what: m.groups.what.trim(), explicit: false };
  return null;
}

// ---- secrets: we store where a thing is, never the thing itself (a password, a PIN, a card)
const DIGITS = /\d{6,}|(?:\d[ -]?){7,}\d/;
const SECRET_WORD = /contrase[ñn]|passwor|passwort|mot de passe|\bsenha\b|парол|mật khẩu|パスワード|暗証|\bpin\b|\bcvv\b|passcode|\bclave\b|tarjeta|card number|número de tarjeta/iu;
const VALUE_CUE = /(?:\b(?:es|is|est|ist|sind|son|é)\b|это|là|は|:|=)/iu;
/** A run of 6+ digits, or a password/PIN/card that is said with its value ("mi contraseña es…"). */
export function sensitive(text) {
  const s = String(text || '');
  return DIGITS.test(s) || (SECRET_WORD.test(s) && VALUE_CUE.test(s));
}
/** A sentence that gives a secret's value (used when parse() has nothing to store). */
export const secretTalk = (text) => SECRET_WORD.test(String(text || '')) && sensitive(text);

// ---- the book
export const emptyBook = () => ({ v: 1, items: [] });

export function readBook(raw) {
  try {
    const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!b || b.v !== 1 || !Array.isArray(b.items)) return emptyBook();
    const items = b.items
      .filter((i) => i && typeof i.what === 'string' && typeof i.where === 'string' && i.what.trim() && i.where.trim() && Number.isFinite(i.t))
      .map((i) => ({ what: i.what.slice(0, 80), where: i.where.slice(0, 80), t: i.t }));
    return { v: 1, items: items.slice(-MAX) };
  } catch { return emptyBook(); }
}

/** The same thing (normalized what) replaces the old one and reports the old item; the cap drops the oldest and reports it as `dropped`. */
export function putItem(book, { what, where }, now = Date.now()) {
  const key = normalize(what);
  const old = book.items.find((i) => normalize(i.what) === key) || null;
  const all = [...book.items.filter((i) => normalize(i.what) !== key), { what, where, t: now }];
  const dropped = all.length > MAX ? all[0] : null;
  return { book: { v: 1, items: all.slice(-MAX) }, old, dropped };
}

export const removeItem = (book, item) => ({ v: 1, items: book.items.filter((i) => i !== item) });

/**
 * The item that matches what she is asked: every word of a short thing must be there (60% of a longer one), the most
 * matching first, ties the most recent. { hit, others }: others are the other equally good ones that differ (ask which).
 */
export function bestMatch(book, what) {
  const q = stems(what);
  if (!q.length) return { hit: null, others: [] };
  const need = q.length <= 2 ? q.length : Math.ceil(q.length * 0.6);
  const found = [];
  for (const it of book.items) {
    const st = stems(it.what);
    const hits = q.filter((x) => st.includes(x)).length;
    if (hits >= need) found.push({ it, score: hits / q.length });
  }
  if (!found.length) return { hit: null, others: [] };
  const top = Math.max(...found.map((f) => f.score));
  const tied = found.filter((f) => f.score === top).map((f) => f.it).sort((a, b) => b.t - a.t);
  const hit = tied[0];
  const others = tied.slice(1).filter((o) => normalize(o.what) !== normalize(hit.what));
  return { hit, others };
}

// ---- her words
/** "hace 3 meses", "ayer", "3 months ago", "今日": when she was told (Intl, the app's language). */
export function ageText(lang, ts, now = Date.now()) {
  try {
    const rtf = new Intl.RelativeTimeFormat(lang || 'en', { numeric: 'auto' });
    const days = Math.min(0, Math.round((ts - now) / DAY));
    const n = Math.abs(days);
    if (n < 7) return rtf.format(days, 'day');
    if (n < 30) return rtf.format(Math.round(days / 7), 'week');
    if (n < 365) return rtf.format(Math.round(days / 30), 'month');
    return rtf.format(Math.round(days / 365), 'year');
  } catch { return ''; }
}

const IS = { es: ['está', 'están'], pt: ['está', 'estão'], fr: ['est', 'sont'], en: ['is', 'are'], it: ['è', 'sono'], de: ['ist', 'ist'], vi: ['nằm', 'nằm'], ru: ['', ''], ja: ['', ''] };
function isPlural(lang, what) {
  const words = normalize(what).split(' ').filter(Boolean);
  const head = words[words.length - 1] || '';
  if (lang === 'en') return /s$/.test(head) && !/(ss|us|is)$/.test(head);
  if (lang === 'es' || lang === 'pt') return /s$/.test(head);
  if (lang === 'fr') return /[sx]$/.test(head);
  if (lang === 'it') return /^(le|i|gli|mie|miei|tuoi|tue|sue|suoi)$/.test(String(what).trim().toLowerCase().split(/\s+/)[0] || '');
  return false;
}
/** The verb for a what in her line: "está"/"están", "is"/"are"… ('' where the line has none). */
export function isWord(lang, what) {
  const pair = IS[lang];
  return pair ? pair[isPlural(lang, what) ? 1 : 0] : '';
}
/** A what starting a sentence: capital letter, and the German nominative ("den Pass" → "der Pass"). */
export function subject(lang, what) {
  let s = String(what || '');
  if (lang === 'de') s = s.replace(/^den /i, 'der ').replace(/^einen /i, 'ein ').replace(/^meinen /i, 'mein ').replace(/^deinen /i, 'dein ').replace(/^seinen /i, 'sein ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** One thing in a list: "el pasaporte en el cajón", "パスポートは引き出しに", "паспорт — в ящике". */
export function itemText(lang, it) {
  if (lang === 'ja') return `${it.what}は${it.where}`;
  if (lang === 'ru') return `${it.what} — ${it.where}`;
  return `${it.what} ${it.where}`;
}
const NUM = { es: ['', '', 'dos', 'tres'], en: ['', '', 'two', 'three'], fr: ['', '', 'deux', 'trois'], pt: ['', '', 'dois', 'três'], de: ['', '', 'zwei', 'drei'], it: ['', '', 'due', 'tre'], ru: ['', '', 'две', 'три'], vi: ['', '', 'hai', 'ba'], ja: ['', '', '2', '3'] };
export const countWord = (lang, n) => NUM[lang]?.[n] || String(n);

const S = {
  es: {
    saved: 'Anotado. {W} {is} {where}.', moved: 'Antes lo tenías {old}.', found: '{W} {is} {where}. Me lo dijiste {when}.',
    ambiguous: 'Tengo {n}: {list}.', notFound: 'No me has dicho dónde está {what}. Dime dónde lo guardaste y lo anoto.',
    list: 'Tengo anotado: {list}.', listEmpty: 'Todavía no me has dicho dónde dejas nada. Prueba con «guardé el pasaporte en el cajón» y lo apunto.', more: 'y {n} más',
    forgot: 'Listo, olvidé dónde está {what}.', nothingToForget: 'No tengo nada anotado de eso.',
    forgetAllAsk: '¿Borro todo lo que me dijiste que guardaste? Di «sí» para confirmar.', forgetAllDone: 'Listo, olvidé todo lo que me dijiste que guardaste.', forgetAllNo: 'Va, no olvido nada.',
    refusedSecret: 'Eso no lo anoto. Solo anoto dónde dejas las cosas, no contraseñas ni números.', full: 'Ya tengo muchas cosas anotadas, así que olvidé la más vieja.',
  },
  en: {
    saved: 'Got it. {W} {is} {where}.', moved: 'Before, you had it {old}.', found: '{W} {is} {where}. You told me {when}.',
    ambiguous: 'I have {n}: {list}.', notFound: 'You haven’t told me where {what} is yet. Tell me where you put it and I’ll note it.',
    list: 'Here’s what I have: {list}.', listEmpty: 'You haven’t told me where you put anything yet. Try “I put my passport in the drawer” and I’ll note it.', more: 'and {n} more',
    forgot: 'Done, I forgot where {what} is.', nothingToForget: 'I don’t have anything noted for that.',
    forgetAllAsk: 'Forget everything you told me you stored? Say “yes” to confirm.', forgetAllDone: 'Done, I forgot everything you told me you stored.', forgetAllNo: 'Okay, I’m not forgetting anything.',
    refusedSecret: 'I won’t keep that. I only note where you leave things, not passwords or numbers.', full: 'I have a lot noted now, so I forgot the oldest one.',
  },
  fr: {
    saved: 'Noté. {W} {is} {where}.', moved: 'Avant, tu l’avais {old}.', found: '{W} {is} {where}. Tu me l’as dit {when}.',
    ambiguous: 'J’en ai {n} : {list}.', notFound: 'Tu ne m’as pas dit où est {what}. Dis-moi où tu l’as mis et je le note.',
    list: 'Voilà ce que j’ai noté : {list}.', listEmpty: 'Tu ne m’as encore rien dit sur l’endroit où tu ranges tes affaires. Dis « j’ai mis mon passeport dans le tiroir » et je note.', more: 'et {n} de plus',
    forgot: 'C’est fait, j’oublie où est {what}.', nothingToForget: 'Je n’ai rien noté de tel.',
    forgetAllAsk: 'J’oublie tout ce que tu m’as dit avoir rangé ? Dis « oui » pour confirmer.', forgetAllDone: 'C’est fait, j’ai tout oublié.', forgetAllNo: 'D’accord, je n’oublie rien.',
    refusedSecret: 'Je ne note pas ça. Je retiens seulement où tu ranges les choses, pas les mots de passe ni les numéros.', full: 'J’ai déjà beaucoup de choses notées, alors j’ai oublié la plus ancienne.',
  },
  pt: {
    saved: 'Anotado. {W} {is} {where}.', moved: 'Antes você tinha {old}.', found: '{W} {is} {where}. Você me disse {when}.',
    ambiguous: 'Tenho {n}: {list}.', notFound: 'Você não me disse onde está {what}. Me diga onde você deixou e eu anoto.',
    list: 'Aqui está o que eu tenho: {list}.', listEmpty: 'Você ainda não me disse onde deixa nada. Experimente «guardei o passaporte na gaveta» e eu anoto.', more: 'e mais {n}',
    forgot: 'Pronto, esqueci onde está {what}.', nothingToForget: 'Não tenho nada anotado disso.',
    forgetAllAsk: 'Esqueço tudo o que você me disse que guardou? Diga «sim» para confirmar.', forgetAllDone: 'Pronto, esqueci tudo o que você me disse que guardou.', forgetAllNo: 'Certo, não esqueço nada.',
    refusedSecret: 'Isso eu não guardo. Só anoto onde você deixa as coisas, não senhas nem números.', full: 'Já tenho muita coisa anotada, então esqueci a mais antiga.',
  },
  ru: {
    saved: 'Запомнила. {W} — {where}.', moved: 'Раньше было {old}.', found: '{W} — {where}. Ты мне сказал(а) {when}.',
    ambiguous: 'Таких несколько: {list}.', notFound: 'Ты мне не сказал(а), где {what}. Скажи, где положила, и я запишу.',
    list: 'Вот что я запомнила: {list}.', listEmpty: 'Ты ещё не сказал(а), где что лежит. Скажи «паспорт в ящике» — и я запишу.', more: 'и ещё {n}',
    forgot: 'Готово, забыла, где {what}.', nothingToForget: 'Тут у меня ничего не записано.',
    forgetAllAsk: 'Забыть всё, что ты мне говорил(а) про вещи? Скажи «да», чтобы подтвердить.', forgetAllDone: 'Готово, всё забыла.', forgetAllNo: 'Хорошо, ничего не забываю.',
    refusedSecret: 'Пароли и номера я не записываю. Я запоминаю только, где лежат вещи.', full: 'Записей уже много, поэтому самую старую я забыла.',
  },
  vi: {
    saved: 'Mình nhớ rồi. {W} {is} {where}.', moved: 'Trước đó bạn để {old}.', found: '{W} {is} {where}. Bạn đã nói với mình {when}.',
    ambiguous: 'Mình có mấy cái: {list}.', notFound: 'Bạn chưa nói mình biết {what} ở đâu. Nói mình nghe nhé, mình sẽ ghi lại.',
    list: 'Mình đã ghi: {list}.', listEmpty: 'Bạn chưa nói mình biết bạn để đồ ở đâu. Thử nói «mình để hộ chiếu trong ngăn kéo» xem.', more: 'và {n} nữa',
    forgot: 'Được, mình quên chỗ {what} rồi.', nothingToForget: 'Mình không ghi gì về chuyện đó.',
    forgetAllAsk: 'Quên hết những gì bạn đã nói là đã cất đồ chứ? Nói «có» để xác nhận.', forgetAllDone: 'Xong, mình đã quên hết.', forgetAllNo: 'Ok, mình không quên gì cả.',
    refusedSecret: 'Mình không ghi mật khẩu hay số. Mình chỉ nhớ chỗ bạn để đồ thôi.', full: 'Mình ghi nhiều rồi, nên đã quên cái cũ nhất.',
  },
  ja: {
    saved: 'わかった、{what}は{where}あります。', moved: '前は{old}置いてたよ。', found: '{what}は{where}あります。{when}、教えてくれたよ。',
    ambiguous: '似たのが他にもあるよ：{list}。', notFound: '{what}がどこにあるか、まだ聞いてないよ。どこに置いたか教えてくれたら覚えておくね。',
    list: '覚えてるのは：{list}。', listEmpty: 'まだどこに何を置いたか教えてもらってないよ。「パスポートは引き出しに置いた」って言ってくれたら覚えるね。', more: 'ほか{n}件',
    forgot: 'わかった、{what}の場所は忘れるね。', nothingToForget: 'それは覚えてないよ。',
    forgetAllAsk: '言ってくれたものの場所を全部忘れる？「うん」と言って確認してね。', forgetAllDone: '全部忘れたよ。', forgetAllNo: 'わかった、何も忘れないよ。',
    refusedSecret: 'パスワードや番号は覚えないよ。どこに置いたかだけ覚えるね。', full: 'たくさん覚えたから、一番古いのは忘れたよ。',
  },
  de: {
    saved: 'Notiert. {W} {is} {where}.', moved: 'Vorher hattest du es {old}.', found: '{W} {is} {where}. Du hast es mir {when} gesagt.',
    ambiguous: 'Ich habe {n}: {list}.', notFound: 'Du hast mir nicht gesagt, wo {what} ist. Sag es mir, dann merke ich es mir.',
    list: 'Das habe ich mir gemerkt: {list}.', listEmpty: 'Du hast mir noch nicht gesagt, wo du etwas hinlegst. Sag „ich habe den Pass in die Schublade gelegt“ und ich merke es mir.', more: 'und {n} weitere',
    forgot: 'Okay, ich vergesse, wo {what} ist.', nothingToForget: 'Dazu habe ich nichts gespeichert.',
    forgetAllAsk: 'Soll ich alles vergessen, was du mir über deine Sachen gesagt hast? Sag „ja“ zur Bestätigung.', forgetAllDone: 'Erledigt, ich habe alles vergessen.', forgetAllNo: 'Okay, ich vergesse nichts.',
    refusedSecret: 'Passwörter und Nummern merke ich mir nicht. Ich merke mir nur, wo du Sachen hinlegst.', full: 'Ich habe schon viel gespeichert, deshalb habe ich das Älteste vergessen.',
  },
  it: {
    saved: 'Segnato. {W} {is} {where}.', moved: 'Prima lo avevi {old}.', found: '{W} {is} {where}. Me l’hai detto {when}.',
    ambiguous: 'Ne ho {n}: {list}.', notFound: 'Non mi hai detto dove si trova {what}. Dimmelo e lo segno.',
    list: 'Ecco cosa ho segnato: {list}.', listEmpty: 'Non mi hai ancora detto dove metti le cose. Dì «ho messo il passaporto nel cassetto» e lo segno.', more: 'e altri {n}',
    forgot: 'Fatto, dimentico dove si trova {what}.', nothingToForget: 'Non ho niente di segnato su questo.',
    forgetAllAsk: 'Cancello tutto quello che mi hai detto di aver messo via? Di’ «sì» per confermare.', forgetAllDone: 'Fatto, ho dimenticato tutto.', forgetAllNo: 'Ok, non dimentico niente.',
    refusedSecret: 'Non segno password né numeri. Segno solo dove lasci le cose.', full: 'Ne ho già tante, quindi ho dimenticato la più vecchia.',
  },
};
/** Her lines in the app's language (English when it has none). */
export const words_ = (lang) => S[lang] || S.en;
export const fill = (tpl, o) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
