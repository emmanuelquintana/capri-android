// Practicar idiomas (1.18): Capri talks in the language the person is practicing, at their level, and corrects one thing
// per turn in their own language. This file is the pure part (no window, no network; Node tests:
// tools/tests/practice-core.test.mjs): what the person says (start, stop, explain, level, progress, forget), the request
// to the AI and its reply, the fixed lines in 9 languages, and the small device-only book of what they struggle with.
import { wantsHangUp } from './callmode-core.js';

export const CODES = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const LOCALES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

// NAMES[ui][code]: the language name as said in the ui language
export const NAMES = {
  es: { es: 'español', en: 'inglés', fr: 'francés', pt: 'portugués', ru: 'ruso', vi: 'vietnamita', ja: 'japonés', de: 'alemán', it: 'italiano' },
  en: { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', ru: 'Russian', vi: 'Vietnamese', ja: 'Japanese', de: 'German', it: 'Italian' },
  fr: { es: 'espagnol', en: 'anglais', fr: 'français', pt: 'portugais', ru: 'russe', vi: 'vietnamien', ja: 'japonais', de: 'allemand', it: 'italien' },
  pt: { es: 'espanhol', en: 'inglês', fr: 'francês', pt: 'português', ru: 'russo', vi: 'vietnamita', ja: 'japonês', de: 'alemão', it: 'italiano' },
  ru: { es: 'испанский', en: 'английский', fr: 'французский', pt: 'португальский', ru: 'русский', vi: 'вьетнамский', ja: 'японский', de: 'немецкий', it: 'итальянский' },
  vi: { es: 'tiếng Tây Ban Nha', en: 'tiếng Anh', fr: 'tiếng Pháp', pt: 'tiếng Bồ Đào Nha', ru: 'tiếng Nga', vi: 'tiếng Việt', ja: 'tiếng Nhật', de: 'tiếng Đức', it: 'tiếng Ý' },
  ja: { es: 'スペイン語', en: '英語', fr: 'フランス語', pt: 'ポルトガル語', ru: 'ロシア語', vi: 'ベトナム語', ja: '日本語', de: 'ドイツ語', it: 'イタリア語' },
  de: { es: 'Spanisch', en: 'Englisch', fr: 'Französisch', pt: 'Portugiesisch', ru: 'Russisch', vi: 'Vietnamesisch', ja: 'Japanisch', de: 'Deutsch', it: 'Italienisch' },
  it: { es: 'spagnolo', en: 'inglese', fr: 'francese', pt: 'portoghese', ru: 'russo', vi: 'vietnamita', ja: 'giapponese', de: 'tedesco', it: 'italiano' },
};

export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const TAGS = ['tense', 'agreement', 'article', 'preposition', 'word-order', 'vocabulary', 'spelling', 'other'];

const BOOK_TAGS = 12;
const BOOK_EXAMPLES = 3;
const BOOK_TEXT = 100;
const BOOK_SESSIONS = 30;
const WORDS_MAX = 14;

// ---- normalization: lower case, accents off for Latin letters, d-stroke and yo folded, punctuation to spaces ----
const base = (ch) => (/\p{Script=Latin}/u.test(ch) ? ch.normalize('NFD').replace(/\p{M}/gu, '') : ch);
const norm = (s) => [...String(s ?? '').toLowerCase()].map(base).join('')
  .replace(/\u0111/g, 'd')
  .replace(/\u0451/g, '\u0435')
  .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();
// a normalized utterance without the name she answers to at the start or end ("Capri, terminar")
const clean = (n) => n.replace(/^capri /u, '').replace(/ capri$/u, '');
const tidy = (s, n = 200) => String(s ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// the language names, in every ui language, as they are matched (Russian: the stem, so the cases match too)
const aliasOf = (name) => {
  const a = norm(name);
  return /\p{Script=Cyrillic}/u.test(a) && a.length > 5 ? a.slice(0, -2) : a;
};
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const ALIASES = [];
for (const ui of CODES) {
  for (const code of CODES) {
    const a = aliasOf(NAMES[ui][code]);
    if (a && !ALIASES.some((x) => x.a === a && x.code === code)) {
      ALIASES.push({ a, code, rx: new RegExp((CJK.test(a) ? '' : '(?<!\\p{L})') + escRx(a), 'u') });
    }
  }
}
// the language named in a normalized text: the one that comes first
function languageIn(n) {
  let best = null;
  for (const { code, rx } of ALIASES) {
    const m = rx.exec(n);
    if (m && (best === null || m.index < best.at)) best = { code, at: m.index };
  }
  return best ? best.code : null;
}

// ---- the start ----------------------------------------------------------------------------------------------------
const PRACTICE_VERB = /(?<!\p{L})(?:pract|prati|\u043f\u0440\u0430\u043a\u0442|luyen|ube|trainier|esercit)|\u7df4\u7fd2/u;
// cheap pre-test on the raw text (listen.js pickHeard): may be a practice start, so it gets the mic
export const PRACTICE_ASK = /pr[aá]ct|pr[aá]tic|pratiq|практ|luy[eệê]n|練習|[uü]be[nst]?(?:\s|$)|trainier|esercit|h[aá]bl\w* en\b|speak in|talk in/i;
const SPEAK_IN =/(?<!\p{L})(?:hablame en|hablemos en|habla en|speak in|talk in|parle moi en|parlons en|fale em|fale comigo em|fala em|parliamo in|parla in|sprich mit mir auf|sprich auf)/u;
// «stop practicing», «ya no quiero practicar», «dejar de practicar»: not a start
const NOT_START = /stop|quit|\bya no\b|no quiero|no quieres|don t|dont|do not|ne pas|nicht|non voglio|nao quero|dejar de|deja de|dejemos de|parar de|para de|terminar de|acabar de|arrete de|pare de|smetti|termin|acab|finaliz|khong muon|\u043d\u0435 \u0445\u043e\u0447\u0443|\u3084\u3081|\u6b62\u3081/u;
const TOPIC = /(?<!\p{L})(?:sobre|about|sur|uber|acerca de|di|sul|su)\s+(\p{L}[\p{L} ]{1,30})$/u;
const LEVEL_RX = {
  beginner: /basic|principian|beginner|debutant|iniciant|anfanger|einsteig|elementar|co ban|so cap|\u521d\u7d1a|\u521d\u5fc3\u8005|\u043d\u0430\u0447\u0438\u043d\u0430\u044e\u0449|\u043d\u0430\u0447\u0430\u043b\u044c\u043d|\u0431\u0430\u0437\u043e\u0432|(?<!\p{L})a1(?!\p{L})/u,
  intermediate: /intermedi|interm|\u0441\u0440\u0435\u0434\u043d|\u043f\u0440\u043e\u043c\u0435\u0436\u0443\u0442\u043e\u0447\u043d|trung cap|\u4e2d\u7d1a|mittelstufe|(?<!\p{L})b[12](?!\p{L})/u,
  advanced: /avanz|avanc|advanc|\u043f\u0440\u043e\u0434\u0432\u0438\u043d|nang cao|\u4e0a\u7d1a|fortgeschritten|(?<!\p{L})c[12](?!\p{L})|superior/u,
};
const levelIn = (n) => LEVELS.find((l) => (l === 'beginner' ? LEVEL_RX.beginner : LEVEL_RX[l]).test(n)) ?? null;
const topicIn = (n) => {
  const m = TOPIC.exec(n);
  if (!m) return null;
  const t = m[1].trim().slice(0, 40);
  return !t || languageIn(t) || levelIn(t) ? null : t;
};

/**
 * «practiquemos inglés», «quiero practicar francés con nivel básico», «let's practice Spanish», «vamos praticar inglês»,
 * «übe mit mir Englisch», «давай практиковать английский», «luyện tiếng Anh với mình», «英語を練習しよう»
 * → { target, level|null, topic|null, native }. Null for anything else (translations, «ponme música en inglés», stops…).
 */
export function parseStart(text, ui) {
  const raw = String(text ?? '');
  const n = norm(raw);
  if (!n || n.split(' ').length > WORDS_MAX) return null;
  if (wantsStop(raw) || wantsForget(raw) || wantsProgress(raw)) return null;
  if (NOT_START.test(n)) return null;
  const target = languageIn(n);
  if (!target || !(PRACTICE_VERB.test(n) || SPEAK_IN.test(n))) return null;
  const uiCode = CODES.includes(ui) ? ui : 'en';
  const native = target === uiCode ? (uiCode === 'en' ? 'es' : 'en') : uiCode;
  return { target, level: levelIn(n), topic: topicIn(n), native };
}

// ---- what she hears during the session -----------------------------------------------------------------------------
// each list is per language, matched on the normalized text (anchored lists: the whole utterance, like «basta»)
const STOP_RX = [
  /^(?:ya )?(?:basta|alto|para|stop|termin(?:a|ar|emos)|acab(?:a|ar|emos)|finaliz(?:a|ar)|cierra|paremos|terminemos)(?: ya| por hoy| la practica| la sesion)?$/u,
  /^(?:ya )?no (?:quiero|quiero mas|quiero seguir) (?:practicar|seguir|estudiar)$|^ya no quiero (?:seguir|practicar)$|^terminar la practica$/u,
  /^(?:stop|enough|that s enough|end|end (?:the )?practice|stop (?:the )?practice|i m done|im done|done|quit|finish)(?: now| please)?$/u,
  /^(?:arrete|stop|ca suffit|assez|termine|finis|fin|j arrete|on arrete|fin de la pratique|on s arrete)(?: maintenant)?$/u,
  /^(?:para|pare|parar|chega|basta|stop|termina|encerra|acaba|ja chega|pare com isso|para com isso|chega de pratica)(?: agora)?$/u,
  /^(?:\u0441\u0442\u043e\u043f|\u0445\u0432\u0430\u0442\u0438\u0442|\u0434\u043e\u0441\u0442\u0430\u0442\u043e\u0447\u043d\u043e|\u0437\u0430\u043a\u043e\u043d\u0447\u0438\u043c|\u0437\u0430\u043a\u043e\u043d\u0447\u0438\u0442\u044c|\u0437\u0430\u043a\u0430\u043d\u0447\u0438\u0432\u0430\u0435\u043c|\u043f\u0440\u0435\u043a\u0440\u0430\u0442\u0438)(?: \u0441\u0435\u0439\u0447\u0430\u0441)?$/u,
  /^(?:dung|dung lai|dung lai di|thoi|thoi du|ket thuc|het roi|stop)(?: di| nhe)?$/u,
  /^(?:\u3084\u3081\u3066|\u3084\u3081\u308b|\u3084\u3081\u3088\u3046|\u6b62\u3081\u3066|\u30b9\u30c8\u30c3\u30d7|\u7d42\u308f\u308a|\u304a\u308f\u308a|\u7d42\u4e86|\u3082\u3046\u3044\u3044|\u304a\u3057\u307e\u3044)$/u,
  /^(?:stopp|stop|halt|genug|schluss|fertig|das reicht|aufhoren|hor auf|beenden|beende|ende|aus)(?: jetzt| bitte)?$|^ich will nicht mehr$/u,
  /^(?:basta|stop|fermati|ferma|finisci|finiamo|smetti|smettiamo|fine|ho finito|finito|chiudiamo)(?: ora)?$/u,
];
const EXPLAIN_RX = [
  /no (?:lo )?entiendo|no (?:lo )?entend|no comprendo|dilo en espanol|dimelo en espanol|que significa|que quiere decir|explicamelo|explicame eso|como se dice/u,
  /don t understand|do not understand|didn t understand|i don t get it|i didn t get it|what does (?:that|it|this) mean|what (?:is|s) that mean|say (?:that |it )?in english|tell me in english|explain (?:that|it|this)|i m lost|what do you mean/u,
  /je ne comprends pas|comprends pas|je n ai pas compris|ca veut dire quoi|qu est ce que ca veut dire|c est quoi|dis le en francais|dis moi en francais|explique/u,
  /nao entendi|nao entendo|nao compreendi|o que significa|que significa|o que quer dizer|diz em portugues|fala em portugues|explica/u,
  /\u043d\u0435 \u043f\u043e\u043d\u0438\u043c\u0430\u044e|\u043d\u0435\u043f\u043e\u043d\u044f\u0442\u043d\u043e|\u043d\u0435 \u043f\u043e\u043d\u044f\u043b|\u0447\u0442\u043e \u0437\u043d\u0430\u0447\u0438\u0442|\u0447\u0442\u043e \u044d\u0442\u043e|\u0441\u043a\u0430\u0436\u0438 \u043f\u043e \u0440\u0443\u0441\u0441\u043a\u0438|\u043e\u0431\u044a\u044f\u0441\u043d\u0438|\u043f\u0435\u0440\u0435\u0432\u0435\u0434\u0438/u,
  /khong hieu|minh khong hieu|nghia la gi|co nghia la gi|nghia la sao|noi bang tieng viet|noi tieng viet|giai thich/u,
  /\u308f\u304b\u3089\u306a\u3044|\u5206\u304b\u3089\u306a\u3044|\u308f\u304b\u308a\u307e\u305b\u3093|\u5206\u304b\u308a\u307e\u305b\u3093|\u610f\u5473|\u65e5\u672c\u8a9e\u3067|\u8aac\u660e\u3057\u3066/u,
  /ich verstehe (?:nicht|das nicht)|verstehe nicht|nicht verstanden|was bedeutet das|was heisst das|auf deutsch|erklar/u,
  /non capisco|non ho capito|cosa significa|che significa|cosa vuol dire|che vuol dire|dillo in italiano|in italiano|spiegami/u,
];
const EASIER_RX = [
  /mas facil|mas despacio|mas lento|mas lenta|mas sencill|mas simple|mas basico|muy dificil|demasiado dificil/u,
  /easier|simpler|slower|more slowly|slow down|less difficult|too hard|too difficult/u,
  /plus facile|plus simple|plus lentement|plus doucement|moins difficile|plus lent/u,
  /mais facil|mais simples|mais devagar|mais lento|mais lenta|muito dificil/u,
  /\u043f\u0440\u043e\u0449\u0435|\u043f\u043e\u043b\u0435\u0433\u0447\u0435|\u043b\u0435\u0433\u0447\u0435|\u043c\u0435\u0434\u043b\u0435\u043d\u043d\u0435\u0435|\u043f\u043e\u043c\u0435\u0434\u043b\u0435\u043d\u043d\u0435\u0435|\u0441\u043b\u0438\u0448\u043a\u043e\u043c \u0441\u043b\u043e\u0436\u043d\u043e/u,
  /de hon|cham hon|don gian hon|qua kho|kho qua/u,
  /\u3082\u3063\u3068\u7c21\u5358|\u3084\u3055\u3057\u304f|\u6613\u3057\u304f|\u3086\u3063\u304f\u308a|\u3082\u3063\u3068\u3086\u3063\u304f\u308a|\u7c21\u5358\u306b|\u96e3\u3057\u3059\u304e/u,
  /einfacher|leichter|langsamer|langsam bitte|zu schwer/u,
  /piu facile|piu semplice|piu lento|piu lentamente|piu piano|troppo difficile/u,
];
const HARDER_RX = [
  /mas dificil|mas reto|mas avanzado|mas rapido|mas rapida|sube el nivel|subele/u,
  /harder|more difficult|more challenging|faster|more advanced|too easy|raise the level/u,
  /plus difficile|plus dur|plus vite|plus rapide|plus avance|trop facile|plus de defi/u,
  /mais dificil|mais rapido|mais avancado|mais desafiador|muito facil|mais rapida/u,
  /\u0441\u043b\u043e\u0436\u043d\u0435\u0435|\u0442\u0440\u0443\u0434\u043d\u0435\u0435|\u0431\u044b\u0441\u0442\u0440\u0435\u0435|\u043f\u043e\u0431\u044b\u0441\u0442\u0440\u0435\u0435|\u043f\u043e\u0441\u043b\u043e\u0436\u043d\u0435\u0435|\u0441\u043b\u0438\u0448\u043a\u043e\u043c \u043b\u0435\u0433\u043a\u043e/u,
  /kho hon|nhanh hon|nang cao hon|qua de|de qua/u,
  /\u3082\u3063\u3068\u96e3\u3057\u304f|\u96e3\u3057\u304f\u3057\u3066|\u3080\u305a\u304b\u3057\u304f|\u3082\u3063\u3068\u901f\u304f|\u901f\u304f|\u306f\u3084\u304f|\u7c21\u5358\u3059\u304e/u,
  /schwerer|schneller|anspruchsvoller|zu einfach|hoher/u,
  /piu difficile|piu veloce|piu rapido|piu avanzato|troppo facile|piu impegnativo/u,
];
const PROGRESS_RX = [
  /como voy(?! a\b)|como vamos|que tal voy|mi progreso|como lo hago/u,
  /how am i doing|how s my|my progress|how do i do|how i m doing|how am i getting on/u,
  /comment je me debrouille|comment ca va avec|ou j en suis|mes progres|comment je progresse/u,
  /como eu estou indo|como estou indo|como eu to indo|como vou com|meu progresso|como estou com/u,
  /\u043a\u0430\u043a \u044f \u0441\u043f\u0440\u0430\u0432\u043b\u044f\u044e\u0441\u044c|\u043a\u0430\u043a \u0443 \u043c\u0435\u043d\u044f (?:\u0434\u0435\u043b\u0430|\u043f\u043e\u043b\u0443\u0447\u0430\u0435\u0442\u0441\u044f|\u0438\u0434\u0435\u0442)|\u043c\u043e\u0439 \u043f\u0440\u043e\u0433\u0440\u0435\u0441\u0441|\u043a\u0430\u043a \u0443\u0441\u043f\u0435\u0445\u0438/u,
  /toi (?:dang )?hoc den dau|tien bo cua toi|toi tien bo|toi dang hoc the nao|toi hoc the nao/u,
  /\u4e0a\u9054|\u9032\u6357|\u9032\u6b69|\u4e0a\u624b\u306b\u306a\u3063\u305f|\u3069\u308c\u304f\u3089\u3044\u4e0a\u624b/u,
  /wie (?:gut )?(?:stehe|mache) ich|wie laufts|mein fortschritt|wie gut bin ich|wie komme ich voran/u,
  /come sto andando|come vado con|come vado|i miei progressi|a che punto sono|come sto con/u,
];
const FORGET_RX = [
  /(?:olvida|olvidate|borra|elimina|reinicia|resetea).*(?:practica|progreso|lo que sabes|mis errores)/u,
  /(?:forget|erase|delete|reset|clear).*(?:practice|progress|what you know|what you learned|my mistakes)/u,
  /(?:oublie|efface|supprime|reinitialise|remets a zero).*(?:pratique|progres|ce que tu sais|mes erreurs)/u,
  /(?:esquece|esqueca|apaga|apague|zera|limpa|reseta).*(?:pratica|progresso|o que voce sabe|meus erros)/u,
  /(?:\u0437\u0430\u0431\u0443\u0434\u044c|\u0443\u0434\u0430\u043b\u0438|\u0441\u043e\u0442\u0440\u0438|\u0441\u0431\u0440\u043e\u0441\u044c).*(?:\u043f\u0440\u0430\u043a\u0442\u0438\u043a|\u043f\u0440\u043e\u0433\u0440\u0435\u0441\u0441|\u0447\u0442\u043e \u0442\u044b \u0437\u043d\u0430\u0435\u0448|\u043e\u0448\u0438\u0431\u043a\u0438)/u,
  /(?:quen|xoa|reset).*(?:luyen|tien do|nhung gi ban biet|loi cua toi)/u,
  /(?:\u5fd8\u308c\u3066|\u308f\u3059\u308c\u3066|\u6d88\u3057\u3066|\u3051\u3057\u3066|\u30ea\u30bb\u30c3\u30c8|\u524a\u9664).*(?:\u7df4\u7fd2|\u9032\u6357|\u5b66\u7fd2|\u9593\u9055\u3044)/u,
  /(?:vergiss|losch|setz zuruck|zurucksetz).*(?:ube|fortschritt|was du|meine fehler)/u,
  /(?:dimentica|dimenticati|cancella|elimina|resetta|azzera).*(?:pratica|progressi|quello che sai|i miei errori)/u,
];

const anyOf = (list, n) => list.some((re) => re.test(n));

/** «terminar la práctica», «basta», «stop», «bye» (wantsHangUp from callmode-core), in the 9 languages. */
export function wantsStop(text) {
  if (wantsHangUp(String(text ?? ''))) return true;
  const n = clean(norm(text));
  return Boolean(n) && n.split(' ').length <= 8 && anyOf(STOP_RX, n);
}

/** «no entiendo», «dilo en español», «what does that mean», «¿qué significa?», in the 9 languages. */
export function wantsExplain(text) {
  return anyOf(EXPLAIN_RX, norm(text));
}

/** 'easier' («más fácil», «más despacio») | 'harder' («más difícil») | null. */
export function wantsLevel(text) {
  const n = norm(text);
  if (anyOf(EASIER_RX, n)) return 'easier';
  if (anyOf(HARDER_RX, n)) return 'harder';
  return null;
}

/** «¿cómo voy con el inglés?» → { target } (target null when no language is named); else null. */
export function wantsProgress(text) {
  const n = norm(text);
  return anyOf(PROGRESS_RX, n) ? { target: languageIn(n) } : null;
}

/** «olvida mi práctica de idiomas» → { target: null }; «borra lo que sabes de mi inglés» → { target: 'en' }; else null. */
export function wantsForget(text) {
  const n = norm(text);
  return anyOf(FORGET_RX, n) ? { target: languageIn(n) } : null;
}

// ---- the AI: the instruction and the reply -------------------------------------------------------------------------
/** The instruction for the AI (English, never said). The reply format is in it: see parseReply. */
export function systemNote({ target, native, level, topic, weak = [], first = false } = {}) {
  const tn = NAMES.en[target] || 'the target language';
  const nn = NAMES.en[native] || 'English';
  const lv = LEVELS.includes(level) ? level : 'beginner';
  const tags = (Array.isArray(weak) ? weak : [])
    .map((w) => (typeof w === 'string' ? w : w && w.tag))
    .filter((t) => TAGS.includes(t))
    .slice(0, 2);
  return [
    `Language practice. The learner is practicing ${tn}; their own language is ${nn}. Level: ${lv}.`,
    topic ? `Topic: ${tidy(topic, 40)}.` : '',
    `Reply ONLY in ${tn}, at most 3 short sentences, simple words for the level, no markdown, no lists, no emojis. End with one easy question.`,
    `If the learner's last message, in ${tn}, has a mistake, add ONE extra last line exactly like this: FIX: <tag> | <the corrected sentence> | <one short reason in ${nn}>. The tag is one of: ${TAGS.join(', ')}. Only one thing per turn, the most important one. No FIX line when the message was fine, or when the difference is only a slip of the speech recognizer: the text comes from speech recognition, so ignore punctuation, capitals and homophones.`,
    `If the learner answers in ${nn}, reply gently in ${tn} with the simple version and ask them to try it in ${tn}.`,
    tags.length ? `Weave a question that needs ${tags.map((t) => t.replace('-', ' ')).join(' or ')}, once, naturally.` : '',
    first ? 'This is the first turn: do not correct anything yet.' : '',
  ].filter(Boolean).join(' ');
}

/** The AI's raw text → { say, fix: null | { tag, better, why } }. Robust: no FIX line → fix null; junk → say ''. */
export function parseReply(raw) {
  const text = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
  let fix = null;
  const keep = [];
  for (const row of text.replace(/\r/g, '').split('\n')) {
    const l = row
      .replace(/\[\[[^\]]*\]\]/g, '')
      .replace(/[*_`~]+/g, '')
      .replace(/^\s*#+\s*/, '')
      .replace(/^\s*[-\u2022]\s+/, '')
      .trim();
    const m = /^FIX\s*:\s*(.*)$/i.exec(l);
    if (m) {
      if (!fix) {
        const p = m[1].split('|').map((s) => s.trim());
        const tag = (p[0] || '').toLowerCase().replace(/[\s_]+/g, '-');
        if (p.length >= 2 && p[1]) fix = { tag: TAGS.includes(tag) ? tag : 'other', better: p[1], why: p.slice(2).join(' | ').trim() };
      }
      continue;
    }
    if (l) keep.push(l);
  }
  return { say: keep.join(' ').replace(/\s+/g, ' ').trim(), fix };
}

// the fix line, shown always and spoken when fixPace allows: «Una cosa: {why}. Mejor: «{better}».» in the native language
const T = {
  es: { fix: 'Una cosa: {why}. Mejor: «{better}».', fixNoWhy: 'Mejor: «{better}».' },
  en: { fix: 'One thing: {why}. Better: “{better}”.', fixNoWhy: 'Better: “{better}”.' },
  fr: { fix: 'Un point : {why}. Mieux : « {better} ».', fixNoWhy: 'Mieux : « {better} ».' },
  pt: { fix: 'Uma coisa: {why}. Melhor: «{better}».', fixNoWhy: 'Melhor: «{better}».' },
  ru: { fix: 'Одно замечание: {why}. Лучше так: «{better}».', fixNoWhy: 'Лучше так: «{better}».' },
  vi: { fix: 'Một điểm nhé: {why}. Nên nói: «{better}».', fixNoWhy: 'Nên nói: «{better}».' },
  ja: { fix: '一つだけ：{why}。こう言うといいよ：「{better}」。', fixNoWhy: 'こう言うといいよ：「{better}」。' },
  de: { fix: 'Eine Sache: {why}. Besser: „{better}“.', fixNoWhy: 'Besser: „{better}“.' },
  it: { fix: 'Una cosa: {why}. Meglio: «{better}».', fixNoWhy: 'Meglio: «{better}».' },
};

/** The correction line in the native language, or '' when there is no fix. */
export function fixLine(native, fix) {
  if (!fix || !fix.better) return '';
  const t = T[native] || T.en;
  return tidy(fix.why ? t.fix.replace('{why}', tidy(fix.why)).replace('{better}', tidy(fix.better)) : t.fixNoWhy.replace('{better}', tidy(fix.better)), 400);
}

// ---- the fixed lines, 9 languages (ui language) -------------------------------------------------------------------
const LINES = {
  es: {
    start: 'Practicamos {name}. Dime «terminar» cuando quieras.',
    startLevel: 'Practicamos {name}, nivel {level}. Dime «terminar» cuando quieras.',
    ended: 'Terminamos la práctica. ¡Buen trabajo!',
    summary: 'Hoy: {minutes} min, {turns} turnos y {fixes} correcciones.',
    stillThere: '¿Sigues ahí?',
    giveUp: 'Parece que te fuiste. Terminamos por ahora, aquí estaré.',
    noAi: 'No tengo una IA conectada, así que no puedo practicar ahora.',
    locked: 'La app está bloqueada, así que no puedo practicar ahora.',
    busy: 'El micrófono está ocupado ahora mismo. Lo intentamos luego.',
    progress: 'Llevas {sessions} sesiones de {name} y {fixes} correcciones.',
    progressNone: 'Todavía no hemos practicado {name}.',
    forgot: 'Listo, olvidé lo que sabía de tu práctica de {name}.',
    forgotAll: 'Listo, olvidé toda tu práctica de idiomas.',
    forgotNone: 'Todavía no tengo nada guardado.',
    easier: 'Vale, más despacio y más fácil.',
    harder: 'Vale, subimos un poco el nivel.',
    explainNone: 'Todavía no hay nada que explicar.',
    weakBack: 'La última vez te costó {tag} en {name}, {count} veces. Hoy lo vemos.',
  },
  en: {
    start: 'We’re practicing {name}. Say “stop” whenever you want.',
    startLevel: 'We’re practicing {name}, {level} level. Say “stop” whenever you want.',
    ended: 'We’re done for today. Nice work!',
    summary: 'Today: {minutes} min, {turns} turns and {fixes} corrections.',
    stillThere: 'Are you still there?',
    giveUp: 'Looks like you left. We’ll stop here, I’ll be around.',
    noAi: 'I don’t have an AI connected, so I can’t practice right now.',
    locked: 'The app is locked, so I can’t practice right now.',
    busy: 'The mic is busy right now. Let’s try again later.',
    progress: 'You’ve had {sessions} sessions of {name} and {fixes} corrections so far.',
    progressNone: 'We haven’t practiced {name} yet.',
    forgot: 'Done, I forgot what I knew about your {name} practice.',
    forgotAll: 'Done, I forgot all your language practice.',
    forgotNone: 'I don’t have anything saved yet.',
    easier: 'Okay, slower and easier.',
    harder: 'Okay, let’s raise the level a bit.',
    explainNone: 'There’s nothing to explain yet.',
    weakBack: 'Last time you struggled with {tag} in {name}, {count} times. Let’s see how it goes today.',
  },
  fr: {
    start: 'On pratique {name}. Dis « arrête » quand tu veux.',
    startLevel: 'On pratique {name}, niveau {level}. Dis « arrête » quand tu veux.',
    ended: 'On termine la pratique. Bien joué !',
    summary: 'Aujourd’hui : {minutes} min, {turns} tours et {fixes} corrections.',
    stillThere: 'Tu es toujours là ?',
    giveUp: 'On dirait que tu es parti. On s’arrête là, je suis là.',
    noAi: 'Je n’ai pas d’IA connectée, donc je ne peux pas pratiquer maintenant.',
    locked: 'L’app est verrouillée, donc je ne peux pas pratiquer maintenant.',
    busy: 'Le micro est occupé pour le moment. On réessaiera plus tard.',
    progress: 'Tu as fait {sessions} séances de {name} et {fixes} corrections jusqu’ici.',
    progressNone: 'On n’a pas encore pratiqué {name}.',
    forgot: 'C’est fait, j’ai oublié ce que je savais de ta pratique de {name}.',
    forgotAll: 'C’est fait, j’ai oublié toute ta pratique des langues.',
    forgotNone: 'Je n’ai encore rien de sauvegardé.',
    easier: 'D’accord, plus lentement et plus facile.',
    harder: 'D’accord, on monte un peu le niveau.',
    explainNone: 'Il n’y a encore rien à expliquer.',
    weakBack: 'La dernière fois, tu as eu du mal avec {tag} en {name}, {count} fois. On voit ça aujourd’hui.',
  },
  pt: {
    start: 'Vamos praticar {name}. Diga “parar” quando quiser.',
    startLevel: 'Vamos praticar {name}, nível {level}. Diga “parar” quando quiser.',
    ended: 'Encerramos a prática. Muito bem!',
    summary: 'Hoje: {minutes} min, {turns} turnos e {fixes} correções.',
    stillThere: 'Você ainda está aí?',
    giveUp: 'Parece que você saiu. Encerramos por enquanto, estou aqui.',
    noAi: 'Não tenho uma IA conectada, então não consigo praticar agora.',
    locked: 'O app está bloqueado, então não consigo praticar agora.',
    busy: 'O microfone está ocupado agora. Tentamos depois.',
    progress: 'Você já teve {sessions} sessões de {name} e {fixes} correções.',
    progressNone: 'Ainda não praticamos {name}.',
    forgot: 'Pronto, esqueci o que eu sabia da sua prática de {name}.',
    forgotAll: 'Pronto, esqueci toda a sua prática de idiomas.',
    forgotNone: 'Ainda não tenho nada guardado.',
    easier: 'Certo, mais devagar e mais fácil.',
    harder: 'Certo, vamos subir um pouco o nível.',
    explainNone: 'Ainda não há nada para explicar.',
    weakBack: 'Da última vez você teve dificuldade com {tag} em {name}, {count} vezes. Vamos ver hoje.',
  },
  ru: {
    start: 'Тренируем {name}. Скажи «стоп», когда захочешь.',
    startLevel: 'Тренируем {name}, уровень: {level}. Скажи «стоп», когда захочешь.',
    ended: 'Заканчиваем практику. Отлично!',
    summary: 'Сегодня: {minutes} мин, {turns} реплик и {fixes} исправлений.',
    stillThere: 'Ты ещё тут?',
    giveUp: 'Похоже, ты ушёл. Заканчиваем, я здесь.',
    noAi: 'ИИ не подключён, поэтому сейчас я не могу заниматься.',
    locked: 'Приложение заблокировано, поэтому сейчас я не могу заниматься.',
    busy: 'Микрофон сейчас занят. Попробуем позже.',
    progress: 'Язык: {name}. Занятий: {sessions}, исправлений: {fixes}.',
    progressNone: 'Язык: {name}. Занятий ещё не было.',
    forgot: 'Готово, сведения о твоей практике ({name}) стёрты.',
    forgotAll: 'Готово, вся практика языков стёрта.',
    forgotNone: 'Пока ничего не сохранено.',
    easier: 'Хорошо, медленнее и проще.',
    harder: 'Хорошо, немного повысим уровень.',
    explainNone: 'Пока нечего объяснять.',
    weakBack: 'В прошлый раз тебе трудно давалось: {tag} ({name}). Посмотрим, как сегодня.',
  },
  vi: {
    start: 'Mình luyện {name} nhé. Muốn dừng thì bạn nói “dừng lại”.',
    startLevel: 'Mình luyện {name}, trình độ {level}. Muốn dừng thì bạn nói “dừng lại”.',
    ended: 'Mình kết thúc buổi luyện tập rồi. Bạn giỏi lắm!',
    summary: 'Hôm nay: {minutes} phút, {turns} lượt nói và {fixes} chỗ sửa.',
    stillThere: 'Bạn còn ở đó không?',
    giveUp: 'Có vẻ bạn đi rồi. Mình dừng ở đây nhé, khi nào muốn thì gọi mình.',
    noAi: 'Chưa kết nối AI nên lúc này mình không luyện tập được.',
    locked: 'Ứng dụng đang bị khóa nên lúc này mình không luyện tập được.',
    busy: 'Micro đang bận lúc này. Mình thử lại sau nhé.',
    progress: 'Bạn đã có {sessions} buổi luyện {name} và {fixes} chỗ sửa.',
    progressNone: 'Chúng ta chưa luyện {name} lần nào.',
    forgot: 'Xong, mình đã quên những gì biết về việc luyện {name} của bạn.',
    forgotAll: 'Xong, mình đã quên toàn bộ việc luyện ngôn ngữ của bạn.',
    forgotNone: 'Hiện mình chưa lưu gì cả.',
    easier: 'Được, nói chậm hơn và dễ hơn nhé.',
    harder: 'Được, mình tăng độ khó lên một chút.',
    explainNone: 'Chưa có gì để giải thích cả.',
    weakBack: 'Lần trước bạn hay gặp khó với {tag} trong {name}, {count} lần. Hôm nay mình xem lại nhé.',
  },
  ja: {
    start: '{name}の練習を始めるね。終わりたいときは「やめて」と言ってね。',
    startLevel: '{name}の練習を始めるね。レベルは{level}。終わりたいときは「やめて」と言ってね。',
    ended: '練習はここまで。よくがんばったね！',
    summary: '今日は{minutes}分、{turns}回のやりとりと{fixes}か所の直しだったよ。',
    stillThere: 'まだいますか？',
    giveUp: '離れちゃったみたいだね。今日はここまでにしよう。',
    noAi: 'AIがつながっていないので、今は練習できないよ。',
    locked: 'アプリがロックされているので、今は練習できないよ。',
    busy: 'マイクが今使われているみたい。あとでまた試そうね。',
    progress: '{name}の練習は{sessions}回、直したところは{fixes}か所だよ。',
    progressNone: '{name}はまだ練習していないよ。',
    forgot: '{name}の練習の記録は消したよ。',
    forgotAll: '言語の練習の記録は全部消したよ。',
    forgotNone: 'まだ何も保存していないよ。',
    easier: 'わかった、ゆっくりやさしくするね。',
    harder: 'わかった、少しレベルを上げるね。',
    explainNone: 'まだ説明するものがないよ。',
    weakBack: '前回は{name}で{tag}がうまくいかなかったね（{count}回）。今日も見てみよう。',
  },
  de: {
    start: 'Wir üben {name}. Sag „Stopp“, wann du willst.',
    startLevel: 'Wir üben {name}, Niveau {level}. Sag „Stopp“, wann du willst.',
    ended: 'Wir beenden die Übung. Super gemacht!',
    summary: 'Heute: {minutes} Min., {turns} Runden und {fixes} Korrekturen.',
    stillThere: 'Bist du noch da?',
    giveUp: 'Du bist wohl weg. Wir hören hier auf, ich bin da, wenn du willst.',
    noAi: 'Es ist keine KI verbunden, deshalb kann ich gerade nicht üben.',
    locked: 'Die App ist gesperrt, deshalb kann ich gerade nicht üben.',
    busy: 'Das Mikrofon ist gerade belegt. Wir versuchen es später.',
    progress: 'Bisher: {sessions} Übungen in {name}, {fixes} Korrekturen.',
    progressNone: 'Wir haben {name} noch nicht geübt.',
    forgot: 'Erledigt, ich habe deine Übungen in {name} vergessen.',
    forgotAll: 'Erledigt, ich habe alle deine Sprachübungen vergessen.',
    forgotNone: 'Ich habe noch nichts gespeichert.',
    easier: 'Okay, langsamer und einfacher.',
    harder: 'Okay, wir machen es etwas schwerer.',
    explainNone: 'Es gibt noch nichts zu erklären.',
    weakBack: 'Letztes Mal hattest du Mühe mit {tag} in {name}, {count}-mal. Mal sehen, wie es heute läuft.',
  },
  it: {
    start: 'Pratichiamo {name}. Di’ “basta” quando vuoi.',
    startLevel: 'Pratichiamo {name}, livello {level}. Di’ “basta” quando vuoi.',
    ended: 'Abbiamo finito la pratica. Bel lavoro!',
    summary: 'Oggi: {minutes} min, {turns} turni e {fixes} correzioni.',
    stillThere: 'Ci sei ancora?',
    giveUp: 'Sembra che ci siamo persi. Fermiamoci qui, ci sentiamo quando vuoi.',
    noAi: 'Non c’è un’IA collegata, quindi ora non posso fare pratica.',
    locked: 'L’app è bloccata, quindi ora non posso fare pratica.',
    busy: 'Il microfono è occupato adesso. Riproviamo più tardi.',
    progress: 'Finora: {sessions} sessioni di {name} e {fixes} correzioni.',
    progressNone: 'Non abbiamo ancora praticato {name}.',
    forgot: 'Fatto, ho dimenticato la tua pratica di {name}.',
    forgotAll: 'Fatto, ho dimenticato tutta la tua pratica delle lingue.',
    forgotNone: 'Non ho ancora niente di salvato.',
    easier: 'Va bene, più piano e più facile.',
    harder: 'Va bene, alziamo un po’ il livello.',
    explainNone: 'Non c’è ancora niente da spiegare.',
    weakBack: 'L’ultima volta hai avuto difficoltà con {tag} in {name}, {count} volte. Vediamo oggi.',
  },
};

const LEVEL_NAMES = {
  es: { beginner: 'básico', intermediate: 'intermedio', advanced: 'avanzado' },
  en: { beginner: 'beginner', intermediate: 'intermediate', advanced: 'advanced' },
  fr: { beginner: 'débutant', intermediate: 'intermédiaire', advanced: 'avancé' },
  pt: { beginner: 'básico', intermediate: 'intermediário', advanced: 'avançado' },
  ru: { beginner: 'начальный', intermediate: 'средний', advanced: 'продвинутый' },
  vi: { beginner: 'cơ bản', intermediate: 'trung cấp', advanced: 'nâng cao' },
  ja: { beginner: '初級', intermediate: '中級', advanced: '上級' },
  de: { beginner: 'Anfänger', intermediate: 'Mittelstufe', advanced: 'Fortgeschritten' },
  it: { beginner: 'principiante', intermediate: 'intermedio', advanced: 'avanzato' },
};

// the tag as a noun phrase, in the ui language (used in weakBack)
const TAG_NAMES = {
  es: { tense: 'los tiempos verbales', agreement: 'la concordancia', article: 'los artículos', preposition: 'las preposiciones', 'word-order': 'el orden de las palabras', vocabulary: 'el vocabulario', spelling: 'la ortografía', other: 'otros detalles' },
  en: { tense: 'verb tenses', agreement: 'agreement', article: 'articles', preposition: 'prepositions', 'word-order': 'word order', vocabulary: 'vocabulary', spelling: 'spelling', other: 'other details' },
  fr: { tense: 'les temps du verbe', agreement: 'l’accord', article: 'les articles', preposition: 'les prépositions', 'word-order': 'l’ordre des mots', vocabulary: 'le vocabulaire', spelling: 'l’orthographe', other: 'd’autres détails' },
  pt: { tense: 'os tempos verbais', agreement: 'a concordância', article: 'os artigos', preposition: 'as preposições', 'word-order': 'a ordem das palavras', vocabulary: 'o vocabulário', spelling: 'a ortografia', other: 'outros detalhes' },
  ru: { tense: 'времена глагола', agreement: 'согласование', article: 'артикли', preposition: 'предлоги', 'word-order': 'порядок слов', vocabulary: 'лексика', spelling: 'орфография', other: 'другие детали' },
  vi: { tense: 'thì của động từ', agreement: 'sự hòa hợp', article: 'mạo từ', preposition: 'giới từ', 'word-order': 'trật tự từ', vocabulary: 'từ vựng', spelling: 'chính tả', other: 'các chi tiết khác' },
  ja: { tense: '動詞の時制', agreement: '一致', article: '冠詞', preposition: '前置詞', 'word-order': '語順', vocabulary: '語彙', spelling: '綴り', other: 'その他' },
  de: { tense: 'den Zeitformen', agreement: 'der Kongruenz', article: 'den Artikeln', preposition: 'den Präpositionen', 'word-order': 'der Wortstellung', vocabulary: 'dem Wortschatz', spelling: 'der Rechtschreibung', other: 'anderen Dingen' },
  it: { tense: 'i tempi verbali', agreement: 'l’accordo', article: 'gli articoli', preposition: 'le preposizioni', 'word-order': 'l’ordine delle parole', vocabulary: 'il vocabolario', spelling: 'l’ortografia', other: 'altri dettagli' },
};

export function tagName(ui, tag) {
  return (TAG_NAMES[ui] || TAG_NAMES.en)[tag] || TAG_NAMES.en[TAGS.includes(tag) ? tag : 'other'];
}

const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => tidy(vars[k]));

/** The fixed line `key` in the ui language, with {vars} filled in (English when the language is unknown). */
export function line(ui, key, vars = {}) {
  const pack = LINES[ui] || LINES.en;
  const tpl = pack[key] ?? LINES.en[key] ?? '';
  const v = { ...vars };
  if (LEVELS.includes(v.level)) v.level = (LEVEL_NAMES[ui] || LEVEL_NAMES.en)[v.level];
  if (v.tag && TAGS.includes(v.tag)) v.tag = tagName(ui, v.tag);
  return fill(tpl, v);
}

// ---- the first thing she says, in the TARGET language ----------------------------------------------------------------
const OPENERS = {
  es: {
    beginner: ['¡Hola! Vamos a practicar español. Empecemos fácil: ¿cómo estás hoy?', '¡Hola! ¿Qué tal tu día? Hablemos despacio, ¿sí?', '¡Buenas! Empecemos. ¿Te gusta el café?'],
    intermediate: ['¡Hola! ¿Qué hiciste ayer por la tarde?', '¡Hola! Hoy hablemos de tus planes. ¿Qué vas a hacer este fin de semana?', '¡Hola! ¿Cuál fue la última película que viste?'],
    advanced: ['¡Hola! ¿Qué opinas de la vida en la ciudad frente al campo?', '¡Hola! Cuéntame, ¿qué noticia te llamó la atención últimamente?', '¡Buenas! Hoy te propongo un tema: ¿crees que el trabajo remoto es mejor? ¿Por qué?'],
    back: '¡Hola de nuevo! ¿Seguimos con lo de la última vez?',
  },
  en: {
    beginner: ['Hi! Let’s practice English. Let’s start easy: how are you today?', 'Hello! How was your day? Let’s talk slowly, okay?', 'Hi there! Let’s start. Do you like coffee?'],
    intermediate: ['Hi! What did you do yesterday afternoon?', 'Hello! Today let’s talk about your plans. What are you doing this weekend?', 'Hi! What was the last movie you watched?'],
    advanced: ['Hi! What do you think about living in a big city compared to the countryside?', 'Hello! Tell me, which news story caught your attention lately?', 'Hi! Let’s try a topic: do you think remote work is better? Why?'],
    back: 'Hi again! Shall we continue from last time?',
  },
  fr: {
    beginner: ['Salut ! On pratique le français. On commence doucement : comment ça va aujourd’hui ?', 'Bonjour ! Ta journée se passe bien ? Parlons lentement, d’accord ?', 'Salut ! Allez, on commence. Tu aimes le café ?'],
    intermediate: ['Salut ! Qu’est-ce que tu as fait hier après-midi ?', 'Bonjour ! Parlons de tes projets. Qu’est-ce que tu fais ce week-end ?', 'Salut ! Quel est le dernier film que tu as vu ?'],
    advanced: ['Bonjour ! Que penses-tu de la vie en ville par rapport à la campagne ?', 'Salut ! Dis-moi, quelle actualité a retenu ton attention ces derniers temps ?', 'Bonjour ! Un sujet pour aujourd’hui : le télétravail, c’est mieux selon toi ? Pourquoi ?'],
    back: 'Re-bonjour ! On reprend là où on s’était arrêtés ?',
  },
  pt: {
    beginner: ['Oi! Vamos praticar português. Começamos fácil: como você está hoje?', 'Oi! Como foi o seu dia? Vamos falar devagar, tá?', 'Oi! Vamos começar. Você gosta de café?'],
    intermediate: ['Oi! O que você fez ontem à tarde?', 'Oi! Hoje vamos falar dos seus planos. O que você vai fazer no fim de semana?', 'Oi! Qual foi o último filme que você viu?'],
    advanced: ['Oi! O que você acha de morar numa cidade grande em vez do interior?', 'Oi! Me conta, qual notícia chamou a sua atenção recentemente?', 'Oi! Um tema pra hoje: você acha que o trabalho remoto é melhor? Por quê?'],
    back: 'Oi de novo! A gente continua de onde parou da última vez?',
  },
  ru: {
    beginner: ['Привет! Давай потренируемся. Начнём просто: как у тебя дела сегодня?', 'Привет! Как прошёл твой день? Давай говорить медленно, хорошо?', 'Привет! Начнём. Ты любишь кофе?'],
    intermediate: ['Привет! Что ты делал вчера вечером?', 'Привет! Сегодня поговорим о твоих планах. Что ты будешь делать в выходные?', 'Привет! Какой фильм ты смотрел последним?'],
    advanced: ['Привет! Что ты думаешь о жизни в большом городе по сравнению с деревней?', 'Привет! Расскажи, какая новость тебя недавно заинтересовала?', 'Привет! Тема на сегодня: как ты думаешь, удалённая работа лучше? Почему?'],
    back: 'Привет снова! Продолжим с того места, где остановились?',
  },
  vi: {
    beginner: ['Chào bạn! Mình cùng luyện tiếng Việt nhé. Bắt đầu đơn giản thôi: hôm nay bạn có khỏe không?', 'Chào bạn! Hôm nay của bạn thế nào? Mình nói chậm thôi nhé, bạn thấy ổn không?', 'Chào bạn! Bắt đầu nào. Bạn có thích cà phê không?'],
    intermediate: ['Chào bạn! Hôm qua buổi chiều bạn đã làm gì?', 'Chào bạn! Hôm nay mình nói về kế hoạch của bạn nhé. Cuối tuần này bạn định làm gì?', 'Chào bạn! Bộ phim cuối cùng bạn xem là phim gì?'],
    advanced: ['Chào bạn! Bạn nghĩ sao về cuộc sống ở thành phố lớn so với ở quê?', 'Chào bạn! Kể mình nghe, dạo này có tin tức nào khiến bạn chú ý không?', 'Chào bạn! Hôm nay thử chủ đề này nhé: bạn có nghĩ làm việc từ xa tốt hơn không? Vì sao?'],
    back: 'Chào bạn, mình gặp lại rồi! Mình tiếp tục chỗ hôm trước nhé?',
  },
  ja: {
    beginner: ['こんにちは！日本語を練習しましょう。まずは簡単に：今日の調子はどうですか？', 'こんにちは！今日はどんな一日でしたか？ゆっくり話しましょうね。', 'こんにちは！始めましょう。コーヒーは好きですか？'],
    intermediate: ['こんにちは！昨日の午後は何をしましたか？', 'こんにちは！今日は予定の話をしましょう。週末は何をする予定ですか？', 'こんにちは！最近見た映画は何ですか？'],
    advanced: ['こんにちは！都会の生活と田舎の生活、どちらが好きですか？', 'こんにちは！最近どんなニュースが気になりましたか？', 'こんにちは！今日はリモートワークについて話しましょう。どう思いますか？'],
    back: 'こんにちは、また会いましたね！前回の続きをしましょうか？',
  },
  de: {
    beginner: ['Hallo! Wir üben Deutsch. Ganz einfach: Wie geht es dir heute?', 'Hallo! Wie war dein Tag? Wir sprechen langsam, okay?', 'Hallo! Fangen wir an. Magst du Kaffee?'],
    intermediate: ['Hallo! Was hast du gestern Nachmittag gemacht?', 'Hallo! Heute sprechen wir über deine Pläne. Was machst du am Wochenende?', 'Hallo! Welchen Film hast du zuletzt gesehen?'],
    advanced: ['Hallo! Was denkst du: Ist das Leben in der Stadt besser als auf dem Land?', 'Hallo! Erzähl mir, welche Nachricht dich in letzter Zeit beschäftigt hat.', 'Hallo! Ein Thema für heute: Ist Homeoffice deiner Meinung nach besser? Warum?'],
    back: 'Hallo, schön dich wiederzuhören! Machen wir da weiter, wo wir aufgehört haben?',
  },
  it: {
    beginner: ['Ciao! Pratichiamo l’italiano. Cominciamo piano: come stai oggi?', 'Ciao! Com’è andata la tua giornata? Parliamo lentamente, va bene?', 'Ciao! Cominciamo. Ti piace il caffè?'],
    intermediate: ['Ciao! Che cosa hai fatto ieri pomeriggio?', 'Ciao! Oggi parliamo dei tuoi progetti. Cosa fai nel fine settimana?', 'Ciao! Qual è l’ultimo film che hai visto?'],
    advanced: ['Ciao! Cosa pensi della vita in città rispetto a quella in campagna?', 'Ciao! Raccontami, quale notizia ti ha colpito ultimamente?', 'Ciao! Un tema per oggi: il lavoro da remoto è meglio, secondo te? Perché?'],
    back: 'Ciao di nuovo! Continuiamo da dove eravamo rimasti?',
  },
};

const STILL_TARGET = {
  es: '¿Sigues ahí?', en: 'Are you still there?', fr: 'Tu es toujours là ?', pt: 'Você ainda está aí?', ru: 'Ты ещё здесь?',
  vi: 'Bạn còn ở đó không?', ja: 'まだいますか？', de: 'Bist du noch da?', it: 'Ci sei ancora?',
};

/** Her first line in the target language: one of 3 per level (rand 0..1); with weakTag, the line that comes back to last time. */
export function opener(target, level, rand = 0.5, weakTag = null) {
  const pack = OPENERS[target] || OPENERS.en;
  if (weakTag && pack.back) return pack.back;
  const pool = pack[LEVELS.includes(level) ? level : 'beginner'];
  const r = Number.isFinite(rand) ? Math.min(0.9999, Math.max(0, rand)) : 0.5;
  return pool[Math.floor(r * pool.length)];
}

/** «Are you still there?» in the target language. */
export function stillThere(target) {
  return STILL_TARGET[target] || STILL_TARGET.en;
}

// ---- the device-only book ------------------------------------------------------------------------------------------
const num = (x) => (Number.isFinite(+x) && +x >= 0 ? Math.floor(+x) : 0);
const text = (x) => tidy(x, BOOK_TEXT);

export function emptyBook() {
  return { v: 1, lang: {} };
}

function ensureLang(book, target) {
  if (!book.lang) book.lang = {};
  if (!book.lang[target]) book.lang[target] = { level: 'beginner', weak: {}, sessions: [] };
  return book.lang[target];
}

/** Any stored value (string, object, garbage) → a valid, clipped book. */
export function normalizeBook(raw) {
  let o = raw;
  if (typeof raw === 'string') {
    try { o = JSON.parse(raw); } catch (e) { return emptyBook(); }
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return emptyBook();
  const book = emptyBook();
  const langs = o.lang && typeof o.lang === 'object' ? o.lang : {};
  for (const code of CODES) {
    const src = langs[code];
    if (!src || typeof src !== 'object') continue;
    const weak = {};
    for (const [key, w] of Object.entries(src.weak && typeof src.weak === 'object' ? src.weak : {})) {
      if (!w || typeof w !== 'object') continue;
      const tag = TAGS.includes(key) ? key : 'other';
      const prev = weak[tag] || { n: 0, last: 0, ex: [] };
      const ex = (Array.isArray(w.ex) ? w.ex : [])
        .filter((e) => e && typeof e === 'object')
        .map((e) => ({ said: text(e.said), better: text(e.better) }));
      weak[tag] = { n: prev.n + num(w.n), last: Math.max(prev.last, num(w.last)), ex: [...prev.ex, ...ex].slice(0, BOOK_EXAMPLES) };
    }
    const kept = Object.keys(weak)
      .sort((a, b) => weak[b].n - weak[a].n || weak[b].last - weak[a].last)
      .slice(0, BOOK_TAGS);
    const weakKept = {};
    for (const k of kept) weakKept[k] = weak[k];
    const sessions = (Array.isArray(src.sessions) ? src.sessions : [])
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({ at: num(s.at), turns: num(s.turns), fixes: num(s.fixes), ms: num(s.ms) }))
      .slice(-BOOK_SESSIONS);
    book.lang[code] = { level: LEVELS.includes(src.level) ? src.level : 'beginner', weak: weakKept, sessions };
  }
  return book;
}

/** One mistake: fix.tag counts (unknown tag → 'other'; no tag → ignored), with the newest examples kept. Mutates and returns book. */
export function record(book, target, fix, said, now) {
  const b = book && typeof book === 'object' ? book : emptyBook();
  const tag = fix && typeof fix.tag === 'string' ? fix.tag.trim().toLowerCase() : '';
  if (!tag || !CODES.includes(target)) return b;
  const key = TAGS.includes(tag) ? tag : 'other';
  const L = ensureLang(b, target);
  const w = L.weak[key] || (L.weak[key] = { n: 0, last: 0, ex: [] });
  w.n += 1;
  w.last = num(now);
  const ex = { said: text(said), better: text(fix.better) };
  if (ex.said || ex.better) w.ex = [ex, ...w.ex].slice(0, BOOK_EXAMPLES);
  const keys = Object.keys(L.weak);
  if (keys.length > BOOK_TAGS) {
    keys.sort((a, c) => L.weak[a].n - L.weak[c].n || L.weak[a].last - L.weak[c].last);
    for (const k of keys.slice(0, keys.length - BOOK_TAGS)) delete L.weak[k];
  }
  return b;
}

/** A finished session: turns, fixes and milliseconds. Mutates and returns book. */
export function endSession(book, target, { turns, fixes, ms } = {}, now) {
  const b = book && typeof book === 'object' ? book : emptyBook();
  if (!CODES.includes(target)) return b;
  const L = ensureLang(b, target);
  L.sessions = [...L.sessions, { at: num(now), turns: num(turns), fixes: num(fixes), ms: num(ms) }].slice(-BOOK_SESSIONS);
  return b;
}

/**
 * What she brings back: [{ tag, n, ex }] by count, newer counts a bit more. Only tags seen 2+ times; when none is, the single top one.
 */
export function weakest(book, target, n = 2) {
  const L = book?.lang?.[target];
  if (!L || !L.weak) return [];
  const items = Object.keys(L.weak).map((tag) => ({ tag, n: L.weak[tag].n, last: L.weak[tag].last || 0, ex: L.weak[tag].ex || [] }));
  if (!items.length) return [];
  const top = Math.max(1, ...items.map((i) => i.last));
  const score = (i) => i.n * (1 + 0.25 * (i.last / top));
  items.sort((a, c) => score(c) - score(a));
  let picked = items.filter((i) => i.n >= 2);
  if (!picked.length) picked = items.slice(0, 1);
  return picked.slice(0, Math.max(0, n)).map((i) => ({ tag: i.tag, n: i.n, ex: i.ex.map((e) => ({ ...e })) }));
}

export function levelFor(book, target) {
  const lv = book?.lang?.[target]?.level;
  return LEVELS.includes(lv) ? lv : 'beginner';
}

export function setLevel(book, target, level) {
  const b = book && typeof book === 'object' ? book : emptyBook();
  if (!CODES.includes(target) || !LEVELS.includes(level)) return b;
  ensureLang(b, target).level = level;
  return b;
}

/** 'easier' | 'harder', one step, clamped to the levels. */
export function stepLevel(level, dir) {
  let i = LEVELS.indexOf(level);
  if (i < 0) i = 0;
  if (dir === 'harder') i += 1;
  else if (dir === 'easier') i -= 1;
  return LEVELS[Math.min(LEVELS.length - 1, Math.max(0, i))];
}

/** Forgets one language, or everything when target is null. Mutates and returns book. */
export function forget(book, target) {
  const b = book && typeof book === 'object' ? book : emptyBook();
  if (target == null) b.lang = {};
  else if (b.lang) delete b.lang[target];
  return b;
}

export function summaryOf(book, target) {
  const L = book?.lang?.[target];
  const sessions = L?.sessions || [];
  const sum = (k) => sessions.reduce((acc, s) => acc + (s[k] || 0), 0);
  return {
    sessions: sessions.length,
    turns: sum('turns'),
    fixes: sum('fixes'),
    minutes: Math.round(sum('ms') / 60000),
    weak: weakest(book, target, 3),
    level: levelFor(book, target),
  };
}

/** Calm pace: a fix may be spoken when at least 2 turns passed since the last spoken one (always shown on screen anyway). */
export function fixPace(state) {
  const s = state?.sinceSpoken;
  return typeof s !== 'number' || s >= 2;
}
