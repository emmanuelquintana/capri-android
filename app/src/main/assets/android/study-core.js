// Modo estudio (study.js): an exam over a document the person shared with her. This file is the pure part (no DOM,
// no bridge, no clock): her questions read as JSON (a tolerant reader), the correction that needs no AI, the score,
// and what a message means during an exam. tools/tests/study-core.test.mjs checks it.

import { LIMITS, clip } from './longtext.js';

export const STUDY = Object.freeze({
  KEEP: Math.floor(LIMITS.DOC_MAX / 4), // the text of a document kept per conversation (memory and localStorage)
  EXCERPT: 12000, // what of the document one question is made from
  DEFAULT_N: 5, // questions in an exam said without a number
  MAX_N: 15,
  ANSWER_MAX: 160, // a reply this short, with no question in it, is taken as an answer
  STORE_KEY: 'capri.study.', // localStorage: capri.study.<conversation>
});

// the kinds mixed through an exam: multiple choice, true or false, short answer
export const TYPE_CYCLE = Object.freeze(['mc', 'tf', 'short', 'mc', 'tf', 'mc', 'short']);

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// lower case, no accents: «Sí», «sí» and «si» are the same word; đ stays (it has no accent to take off)
const fold = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const edges = (s) => fold(s).replace(/^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu, '');

export function stripThink(raw) {
  return String(raw ?? '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '');
}

// ---------- her JSON, read tolerantly ----------

// index of the brace that closes the one at `start` (strings and escapes respected), or -1
function balancedEnd(s, start) {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function tryParse(chunk) {
  const repaired = chunk
    .replace(/[“”]/g, '"') // curly double quotes
    .replace(/,\s*([}\]])/g, '$1'); // trailing commas
  for (const candidate of [chunk, repaired]) {
    try {
      return JSON.parse(candidate);
    } catch {
      // not this one: the next try
    }
  }
  return null;
}

/** The first JSON object in a text (a fence, a sentence before it, a second one after it): the object, or null. */
export function extractJson(raw) {
  const s = stripThink(raw).replace(/[“”]/g, '"'); // curly quotes that some models write around their JSON
  for (let start = s.indexOf('{'); start !== -1; start = s.indexOf('{', start + 1)) {
    const end = balancedEnd(s, start);
    if (end === -1) continue;
    const obj = tryParse(s.slice(start, end + 1));
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
  }
  return null;
}

// ---------- answers: letters, true or false ----------

// «B», «b)», «B.», «Opción B», «Respuesta: B», «Antwort B», «答え B»… (A to D only)
const LETTER_WORD = /(?:opcion|option|respuesta|answer|reponse|resposta|ответ|dap an|dap|lua chon|答え|選択肢|antwort|risposta|scelta|alternativa|letra|lettera)\s*:?\s*\(?\s*([a-d])\b/u;
const LETTER_START = /^\(?\s*([a-d])\s*(?:[).:,!]|$)/u;

/** The letter A to D that a reply gives, in upper case; null when it gives none. */
export function parseLetter(text) {
  const s = fold(text).trim();
  if (!s) return null;
  const m = LETTER_START.exec(s) || LETTER_WORD.exec(s);
  return m ? m[1].toUpperCase() : null;
}

const TRUE_WORDS = ['v', 't', 'w', 'verdadero', 'verdadera', 'cierto', 'si', 'vrai', 'verdadeiro', 'verdadeira', 'vero', 'true', 'wahr', 'richtig', 'correcto', 'correct', 'yes', 'oui', 'sim', 'da', 'sì', 'ja', 'правда', 'верно', 'да', 'đung', 'dung', 'はい', '正しい', '正', '○'];
const FALSE_WORDS = ['f', 'falso', 'falsa', 'faux', 'fausse', 'false', 'falsch', 'incorrecto', 'incorrect', 'wrong', 'no', 'non', 'nao', 'nein', 'ложь', 'неверно', 'нет', 'sai', 'khong', 'いいえ', '誤り', '誤', '×', '✗'];

/** true or false when a reply says so (V, F, verdadero, vrai, Wahr, верно, はい…), else null. */
export function parseTF(text) {
  const raw = clean(text);
  const s = edges(text);
  if (!raw) return null;
  if (TRUE_WORDS.includes(s) || TRUE_WORDS.includes(raw)) return true;
  if (FALSE_WORDS.includes(s) || FALSE_WORDS.includes(raw)) return false;
  return null;
}

/** For a short answer: does the reply carry the words of the expected one (most of its longer words)? */
export function shortMatch(expected, reply) {
  if (!clean(expected)) return false;
  const words = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
  const want = [...new Set(words(expected))];
  if (!want.length) return fold(reply).includes(fold(expected).trim());
  const have = new Set(words(reply));
  return want.filter((w) => have.has(w)).length / want.length >= 0.6;
}

// ---------- her questions ----------

function typeOf(value) {
  const s = fold(value);
  if (/multi|choice|opci|option|^mc$|abcd/.test(s)) return 'mc';
  if (/true|false|\btf\b|^vf$|verdad|bool/.test(s)) return 'tf';
  if (/short|open|text|corta|abiert|respuesta|fill|kurz|breve|aperta|curta/.test(s)) return 'short';
  return '';
}

function optionList(raw) {
  let list = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === 'object') list = ['A', 'B', 'C', 'D'].map((k) => raw[k] ?? raw[k.toLowerCase()]).filter((v) => v !== undefined);
  return list.map((o) => clean(o).replace(/^\(?[A-Da-d1-4][).:]\s+/, '')).filter(Boolean);
}

function letterOf(value, count) {
  const v = typeof value === 'string' && /^\s*\(?\s*\d+\s*[).:]?\s*$/.test(value) ? Number(value.replace(/\D/g, '')) : value;
  let idx = -1;
  if (typeof v === 'number' && Number.isInteger(v)) idx = v >= 1 && v <= count ? v - 1 : v === 0 ? 0 : -1;
  else {
    const l = parseLetter(String(value ?? ''));
    if (l) idx = l.charCodeAt(0) - 65;
  }
  return idx >= 0 && idx < count ? 'ABCD'[idx] : null;
}

/**
 * Her object turned into a question: { ok: true, q: { q, type, options, answer, why } } or { ok: false, error }.
 * mc: 3 or 4 options, answer a letter (or its number). tf: answer true or false. short: answer the expected words.
 * A missing type is guessed from the rest. `why` is kept short, '' when missing.
 */
export function normalizeQuestion(obj) {
  const fail = (error) => ({ ok: false, error });
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('not-object');
  const q = clean(obj.q ?? obj.question ?? obj.pregunta);
  if (q.length < 6 || q.length > 400) return fail('question');
  const options = optionList(obj.options ?? obj.opciones ?? obj.choices);
  let type = typeOf(obj.type ?? obj.kind ?? obj.tipo);
  if (!type) {
    const ans = String(obj.answer ?? '').trim();
    type = options.length >= 3 ? 'mc' : typeof obj.answer === 'boolean' || parseTF(ans) !== null ? 'tf' : 'short';
  }
  const why = clip(clean(obj.why ?? obj.explanation ?? obj.explicacion ?? ''), 300).text;
  if (type === 'mc') {
    if (options.length < 3 || options.length > 4) return fail('options');
    const answer = letterOf(obj.answer, options.length);
    if (!answer) return fail('answer');
    return { ok: true, q: { q, type, options, answer, why } };
  }
  if (type === 'tf') {
    const answer = typeof obj.answer === 'boolean' ? obj.answer : parseTF(String(obj.answer ?? ''));
    if (typeof answer !== 'boolean') return fail('answer');
    return { ok: true, q: { q, type, options: [], answer, why } };
  }
  const answer = clean(obj.answer ?? obj.respuesta ?? '');
  if (!answer || answer.length > 200) return fail('answer');
  return { ok: true, q: { q, type: 'short', options: [], answer, why } };
}

/** The question in a reply of hers (fences, sentences and <think> around it are fine); { ok, q } or { ok: false, error }. */
export function parseQuestion(raw) {
  return normalizeQuestion(extractJson(raw));
}

/** The judge's verdict on a short answer: { correct, why } or null when her reply doesn't say. */
export function parseJudge(raw) {
  const obj = extractJson(raw);
  if (!obj) return null;
  const c = obj.correct ?? obj.correcta ?? obj.right;
  const correct = typeof c === 'boolean' ? c : parseTF(String(c ?? ''));
  if (typeof correct !== 'boolean') return null;
  return { correct, why: clip(clean(obj.why ?? obj.comment ?? obj.explicacion ?? ''), 300).text };
}

/** The part of the document one question is made from: windows spread from its start to its end. */
export function excerptFor(doc, index = 0, total = 1, size = STUDY.EXCERPT) {
  const s = String(doc ?? '');
  if (s.length <= size) return s;
  const steps = Math.max(1, total - 1);
  let start = Math.round((s.length - size) * Math.min(1, Math.max(0, index) / steps));
  const code = s.charCodeAt(start);
  if (code >= 0xdc00 && code <= 0xdfff) start += 1; // never start in the middle of a pair of surrogates
  return s.slice(start, start + size);
}

/** The messages that ask her for one question: JSON only, of the kind wanted, not one of the ones already asked. */
export function questionMessages({ excerpt, index = 0, total = 1, want = 'mc', asked = [], language = 'English', retry = false }) {
  const kind = { mc: '"mc" (multiple choice, four options)', tf: '"tf" (a true or false statement)', short: '"short" (an open answer of a few words)' }[want] || '"mc"';
  const system = [
    'You write ONE exam question about the document the person gives you. Answer with ONLY one JSON object: no text before or after it, no markdown.',
    'Shape: {"q": "the question", "type": "mc" | "tf" | "short", "options": ["…", "…", "…", "…"], "answer": "B", "why": "one short sentence"}',
    `This question must be of type ${kind}.`,
    'mc: exactly four options in order (A, B, C, D), written without the letters, and "answer" is the letter of the right one.',
    'tf: no options; "answer" is true or false, and the statement must be clearly true or clearly false from the text.',
    'short: no options; "answer" is the expected answer in a few words.',
    'Ask only about what the document says. Do not ask again any of these: ' + (asked.length ? asked.map((a) => `"${clip(a, 120).text}"`).join(' | ') : 'none yet') + '.',
    `Write the question, the options and the why in ${language}.`,
    retry ? 'Your last answer was not valid JSON. Answer again with only the JSON object.' : '',
  ].filter(Boolean).join('\n');
  const user = `Document excerpt (question ${index + 1} of ${total}):\n"""\n${excerpt}\n"""`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** The messages that ask her whether a short answer is right. */
export function judgeMessages({ question, expected, reply, language = 'English' }) {
  return [
    {
      role: 'system',
      content: `You judge one short exam answer. Reply with ONLY one JSON object: {"correct": true or false, "why": "one short sentence in ${language}"}. Accept synonyms and paraphrases of the expected answer; a wrong idea or no idea is false. No text outside the JSON.`,
    },
    { role: 'user', content: `Question: ${question}\nExpected: ${expected}\nAnswer given: ${reply}` },
  ];
}

// ---------- correction and score ----------

/**
 * Corrected here when it can be: a letter for mc, V/F for tf. A short answer is for her to judge: { decided: false, judge: true }.
 * An answer that isn't one (a word for mc) is { decided: false } and the question stays.
 */
export function gradeLocal(question, reply) {
  if (question.type === 'mc') {
    const l = parseLetter(reply);
    return l ? { decided: true, correct: l === question.answer } : { decided: false };
  }
  if (question.type === 'tf') {
    const b = parseTF(reply);
    return b === null ? { decided: false } : { decided: true, correct: b === question.answer };
  }
  return { decided: false, judge: true };
}

/** { correct, total, grade } where grade is out of 10 with one decimal. */
export function scoreOf(results) {
  const total = results.length;
  const correct = results.filter((r) => r.correct).length;
  const grade = total ? Math.round((correct / total) * 100) / 10 : 0;
  return { correct, total, grade };
}

export function praiseBand(grade) {
  return grade >= 8 ? 'high' : grade >= 5 ? 'mid' : 'low';
}

export function clampN(n) {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(STUDY.MAX_N, Math.max(1, v)) : STUDY.DEFAULT_N;
}

// ---------- what a message means ----------

const COUNT = /(\d{1,2})\s*(?:[\p{L}]+\s*)?(?:pregunta|question|pergunta|frage|domand|вопрос|câu|問|hỏi|soal|질문)/iu;
// a sentence about an exam she has, not a request for one ("tengo un examen mañana")
const DECLARED = /tengo|tienes|tenemos|ma[ñn]ana|ayer|hoy|tomorrow|yesterday|\bI have\b|j'ai|tenho|\bho un|habe|у меня|tôi có|持って|mon examen|mi examen|mein examen|meu exame|my exam/iu;
// «hazme preguntas», «examen», «quiz me», «teste»… in the nine languages
const START = /hazme (?:\d+ |unas? |un )?(?:preguntas?|examen|prueba|quiz)|^\W*fragen\W*$|preg[uú]ntame|pon(?:me)? a prueba|examen|quiz|ask me (?:questions?|about)|test me|teste|me faz? perguntas|fa[çc]a (?:umas )?perguntas|interroge-moi|pose-moi (?:des )?questions|fais-moi (?:un )?(?:quiz|test|des questions)|interrogami|fammi (?:delle )?domande|fai(?:mi)? (?:un )?quiz|stell mir (?:fragen|eine frage)|frag mich|pr[üu]f mich|fragen an mich|задай (?:мне )?вопрос|проверь меня|экзамен|тест|hỏi tôi|kiểm tra tôi|質問して|テストして|試験|クイズ|퀴즈|질문/iu;
// «salir del examen», «terminar», «quit», «sortir», «sair», «выйти», «thoát», «終了», «beenden», «esci»…
const EXIT = /salir del examen|\bsalir\b|terminar|terminemos|termin[oa]\b|fin del examen|exit (?:the )?(?:exam|quiz|test)|\bquit\b|\bstop\b|end (?:the )?(?:exam|quiz)|\bfinish\b|sortir|arr[êe]t|sair do|\bsair\b|parar|выйти|выход|закончить|стоп|thoát|kết thúc|dừng|終了|やめ|終わり|beenden|aufhören|beende|\besci\b|finire|fermati|\bbasta\b/iu;
// «sí», «vale», «oui», «sim», «да», «có», «はい», «ja», «sì»…
const YES = /^(?:s[ií]|claro|vale|dale|ok(?:ay)?|sip|yes|yeah|sure|oui|bien|s[uû]r|d'accord|sim|bora|da|sì|certo|va|bene|dai|ja|klar|gerne|конечно|да|ага|có|được|ừ|はい|うん)$/iu;

/** { n } when the message asks for an exam (n: the number said, 5 when none), else null. */
export function startIntent(text) {
  const s = clean(text);
  if (!s || s.split(/\s+/).length > 8) return null;
  if (DECLARED.test(s) || !START.test(s)) return null;
  const m = COUNT.exec(s);
  return { n: clampN(m ? m[1] : STUDY.DEFAULT_N) };
}

/** True when the message ends the exam («salir del examen», «terminar», «quit»…). Short messages only. */
export function exitIntent(text) {
  const s = clean(text);
  return Boolean(s) && s.split(/\s+/).length <= 6 && EXIT.test(s);
}

/** True for a «sí» to her offer (a few words, and nothing else). */
export function yesIntent(text) {
  const words = clean(text).split(/[\s,.!?¡¿;:]+/).filter(Boolean);
  return words.length > 0 && words.length <= 4 && words.every((w) => YES.test(w));
}

/** 'letter', 'tf' or 'short' when a message reads as an answer during the exam; null when it doesn't (a question, a long text). */
export function answerKind(text) {
  const s = clean(text);
  if (!s || s.length > STUDY.ANSWER_MAX || /[?¿]/.test(s)) return null;
  if (parseLetter(s) && s.length <= 40) return 'letter';
  if (parseTF(s) !== null) return 'tf';
  return 'short';
}
