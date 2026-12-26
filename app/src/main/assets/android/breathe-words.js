// Respirar juntas (1.18.0): her words for breathing together, in the 9 languages, understood HERE with patterns (never the AI).
// "respiremos", "respira conmigo", "técnica 4-7-8", "let's breathe", "давай подышим", "深呼吸しよう", "atmen wir"… work whatever
// language the sentence is in; the language only picks the words she answers with. Pure, no window, so it runs in Node too
// (tools/tests/breathe-words.test.mjs). Two kinds of sentence:
//  - an INVITATION («respiremos», «tengo ansiedad», «necesito calmarme»): she answers with one line and opens the page;
//  - an OFFER («estoy nerviosa», «estoy estresada»): she only asks «¿Quieres respirar un poco juntas?» and waits for a yes or
//    a no (never starts by herself). Her «no» is a warm close, her «yes» opens the page.
//   fold(raw):                  the sentence as the recognizer writes it: accents and capitals folded, punctuation as spaces
//   parse(text):                null | { kind:'open', pick } | { kind:'offer', pick }; pick is the exercise kind named, or null
//   pickIn(text):               the exercise kind a sentence names («caja», «4-7-8», «suspiro», «coherente», «hombros»), or null
//   yesNo(text):                'yes' | 'no' | null (a short answer to her offer)
//   exerciseName(kind, lang):   the exercise's name in her language
//   lineOpen / lineOffer / lineYes / lineNo: her lines; each takes an optional pick(list) (default: the first)

const first = (l) => l[0];
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');
const MAX_WORDS = 14; // a long paragraph is not an invitation: it goes to her AI

// ---------- the words, as the recognizer writes them ----------
// accents and capitals folded (đ too), punctuation (¿?¡!.,;: quotes, dashes, apostrophes) turned into spaces
export const fold = (raw) =>
  String(raw ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// the same folding as the sentence (fold), applied to the patterns, so «й» («мной») and «ボ» (ボックス) match on both sides
const key = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gu, 'd');

// a word or phrase with word edges (Japanese has no spaces, so its words are matched anywhere)
const RX = (latin, jp = '') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${key(latin)})(?![\\p{L}\\p{N}])${jp ? `|${key(jp)}` : ''}`, 'u');

// invitations: she opens the page with them
const INVITE = RX(
  [
    // es
    'respiremos', 'respira conmigo', 'respiremos juntas', 'ayudame a respirar', 'ejercicio de respiracion', 'tecnica de respiracion',
    'necesito calmarme', 'tengo ansiedad', 'hagamos un ejercicio de respiracion', 'vamos a respirar',
    // en
    'let s breathe', 'lets breathe', 'let us breathe', 'breathe with me', 'help me breathe', 'breathing exercise', 'breathing technique',
    'i need to calm down', 'calm me down', 'i have anxiety',
    // fr
    'respirons', 'respire avec moi', 'aide moi a respirer', 'exercice de respiration', 'technique de respiration', 'j ai besoin de me calmer',
    'j ai de l anxiete', 'respirons ensemble',
    // pt
    'vamos respirar', 'respiremos', 'respire comigo', 'me ajuda a respirar', 'exercicio de respiracao', 'tecnica de respiracao',
    'preciso me acalmar', 'tenho ansiedade', 'respira comigo',
    // ru
    'подышим', 'давай подышим', 'подышим вместе', 'дыши со мной', 'помоги мне дышать', 'дыхательное упражнение', 'дыхательная техника',
    'мне нужно успокоиться', 'у меня тревога',
    // vi
    'hay tho', 'tho voi minh', 'giup minh tho', 'bai tap tho', 'minh can binh tinh', 'tho cung minh',
    // de
    'atmen wir', 'lass uns atmen', 'atme mit mir', 'hilf mir beim atmen', 'atemubung', 'atemtechnik', 'ich muss mich beruhigen',
    // it
    'respiriamo', 'respira con me', 'aiutami a respirare', 'esercizio di respirazione', 'tecnica di respirazione', 'devo calmarmi', 'ho ansia',
  ].join('|'),
  '深呼吸しよう|深呼吸|一緒に呼吸|呼吸法|落ち着きたい',
);

// offers: she asks, never starts by herself (nerves and stress said about herself)
const OFFER = RX(
  [
    'estoy (?:nerviosa|nervioso|estresada|estresado|ansiosa|ansioso)',
    'i am (?:stressed|nervous|anxious)', 'i m (?:stressed|nervous|anxious)',
    'je suis (?:stressee|stresse|nerveuse|nerveux|anxieuse|anxieux)',
    'estou (?:estressada|estressado|nervosa|nervoso|ansiosa|ansioso)',
    'я (?:нервничаю|в стрессе|волнуюсь)',
    'minh lo lang',
    'ich bin (?:gestresst|nervos|angespannt)',
    'sono (?:stressata|stressato|nervosa|nervoso|ansiosa|ansioso)',
  ].join('|'),
  '緊張|ストレス',
);

const TECHNIQUE = RX(
  'tecnica|tecnic\\p{L}*|technique|technik\\p{L}*|техник\\p{L}*|ejercicio|exercicio|exercise|exercice|esercizio|ubung\\p{L}*',
);

// the exercise a sentence names (folded words; the digits of the 4-7-8 are checked apart)
const PICK = [
  ['box', RX('caja|box|boite|quadrato|коробк\\p{L}*|hop|kastchen|scatola', 'ボックス|箱')],
  ['478', /(?<![\p{N}])4 ?7 ?8(?! ?\p{N})(?![\p{N}])/u], // «4 7 8 9» is not the 4-7-8
  ['sigh', RX('suspir\\p{L}*|sospir\\p{L}*|sigh\\p{L}*|soupir\\p{L}*|вздох\\p{L}*|tho dai|seufzer\\p{L}*|sospiro', 'ため息')],
  ['coherent', RX('coherent\\p{L}*|coerente|coherence|cohar\\p{L}*|kohar\\p{L}*|когерентн\\p{L}*|mach lac', 'コヒーレント')],
  ['shoulders', RX('hombro\\p{L}*|shoulder\\p{L}*|epaule\\p{L}*|ombro\\p{L}*|плеч\\p{L}*|ba vai|schulter\\p{L}*|spall\\p{L}*', '肩')],
];

/** The exercise kind a sentence names, or null. */
export function pickIn(text) {
  const t = fold(text);
  if (!t) return null;
  for (const [kind, rx] of PICK) if (rx.test(t)) return kind;
  return null;
}

const YES = ['si', 'vale', 'claro', 'ok', 'okay', 'dale', 'yes', 'yeah', 'sure', 'oui', 'sim', 'da', 'да', 'ja', 'co', 'vang', 'klar', 'sì'];
const NO = ['no', 'nop', 'nope', 'non', 'nao', 'nein', 'net', 'нет', 'khong', 'nee'];
const YES_JP = ['はい', 'うん', 'いいよ'];
const NO_JP = ['いいえ', 'いや', 'やめ'];

/** A short answer to her offer: 'yes', 'no', or null (anything else: the question is dropped). */
export function yesNo(text) {
  const raw = String(text ?? '').trim();
  const t = fold(raw);
  if (!t) return null;
  if (NO_JP.some((w) => raw.includes(w))) return 'no';
  if (YES_JP.some((w) => raw.includes(w))) return 'yes';
  const words = t.split(' ');
  if (words.length > 4) return null;
  if (words.some((w) => NO.includes(w))) return 'no';
  if (words.some((w) => YES.includes(w))) return 'yes';
  return null;
}

/**
 * What a sentence asks of her about breathing:
 *  { kind:'open', pick }  an invitation (she answers and opens the page);
 *  { kind:'offer', pick } she may offer (she asks, waits for yes or no);
 *  null                   it is not about breathing.
 * pick is the exercise named in the sentence («caja», «4-7-8»…), or null.
 */
export function parse(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const t = fold(raw);
  if (!t) return null;
  // Japanese has no spaces, so its sentences are measured in characters
  const japanese = /[\u3040-\u30ff\u4e00-\u9fff]/u.test(t);
  if (japanese ? t.length > 40 : t.split(' ').length > MAX_WORDS) return null;
  const pick = pickIn(raw);
  // «técnica 4-7-8», «ejercicio de suspiro»: a technique word is an invitation only together with an exercise's name
  const kind = INVITE.test(t) || (pick && TECHNIQUE.test(t)) ? 'open' : OFFER.test(t) ? 'offer' : null;
  if (!kind) return null;
  return { kind, pick };
}

/** The exercise's name in her language (English when the language is missing). */
export function exerciseName(kind, lang) {
  const t = NAMES[kind];
  if (!t) return '';
  return t[lang] || t.en;
}

const NAMES = {
  box: { es: 'Caja', en: 'Box', fr: 'Carré', pt: 'Caixa', ru: 'Квадрат', vi: 'Hộp vuông', ja: 'ボックス', de: 'Box', it: 'Quadrato' },
  '478': { es: '4-7-8', en: '4-7-8', fr: '4-7-8', pt: '4-7-8', ru: '4-7-8', vi: '4-7-8', ja: '4-7-8', de: '4-7-8', it: '4-7-8' },
  sigh: { es: 'Suspiro', en: 'Sigh', fr: 'Soupir', pt: 'Suspiro', ru: 'Вздох', vi: 'Thở dài', ja: 'ため息', de: 'Seufzer', it: 'Sospiro' },
  coherent: { es: 'Coherente', en: 'Coherent', fr: 'Cohérente', pt: 'Coerente', ru: 'Когерентное', vi: 'Mạch lạc', ja: 'コヒーレント', de: 'Kohärent', it: 'Coerente' },
  shoulders: { es: 'Relajar los hombros', en: 'Relax the shoulders', fr: 'Détendre les épaules', pt: 'Relaxar os ombros', ru: 'Расслабить плечи', vi: 'Thả lỏng vai', ja: '肩の力を抜く', de: 'Schultern lockern', it: 'Rilassa le spalle' },
};

// her lines, per language (the fixed ones are in tools/voz/pendientes-breathe.md for the recording)
const T = {
  es: {
    open: ['Vale, respiremos juntas. Aquí tienes la pantalla.', 'Ven, respiramos un ratito. Te espero en la pantalla.'],
    openPick: ['Vamos con «{name}». Aquí estoy.', 'Buena elección: «{name}». Respiramos juntas.'],
    offer: ['¿Quieres respirar un poco juntas?', '¿Respiramos un poco juntas?'],
    yes: ['Vale, vamos. Respiramos.', 'Genial, vamos juntas.'],
    no: ['Vale, aquí estoy si me necesitas.', 'Vale. Cuando quieras, respiramos.'],
  },
  en: {
    open: ['Okay, let’s breathe together. Here’s the screen.', 'Come on, a little breathing time. I’m waiting on the screen.'],
    openPick: ['Going with “{name}”. I’m here.', 'Good pick: “{name}”. Let’s breathe together.'],
    offer: ['Want to breathe together for a bit?', 'Shall we breathe for a moment, choom?'],
    yes: ['Okay, let’s go. Breathe with me.', 'Great, let’s do it together.'],
    no: ['Okay, I’m here if you need me.', 'Okay. Whenever you want, we breathe.'],
  },
  fr: {
    open: ['D’accord, on respire ensemble. Voilà l’écran.', 'Viens, on respire un peu. Je t’attends à l’écran.'],
    openPick: ['On y va avec « {name} ». Je suis là.', 'Bon choix : « {name} ». On respire ensemble.'],
    offer: ['Tu veux qu’on respire un peu ensemble ?', 'On respire un moment ensemble, choom ?'],
    yes: ['D’accord, on y va. Respire avec moi.', 'Super, on le fait ensemble.'],
    no: ['D’accord, je suis là si tu as besoin.', 'D’accord. Quand tu veux, on respire.'],
  },
  pt: {
    open: ['Certo, vamos respirar juntas. Aqui está a tela.', 'Vem, respiramos um pouquinho. Te espero na tela.'],
    openPick: ['Vamos com «{name}». Estou aqui.', 'Boa escolha: «{name}». Vamos respirar juntas.'],
    offer: ['Quer respirar um pouco juntas?', 'Respiramos um pouco juntas, choom?'],
    yes: ['Certo, vamos. Respira comigo.', 'Ótimo, vamos juntas.'],
    no: ['Certo, estou aqui se precisar.', 'Certo. Quando quiser, respiramos.'],
  },
  ru: {
    open: ['Хорошо, подышим вместе. Вот экран.', 'Давай, немного подышим. Жду тебя на экране.'],
    openPick: ['Выбираем «{name}». Я рядом.', 'Хороший выбор: «{name}». Дышим вместе.'],
    offer: ['Хочешь немного подышать вместе?', 'Подышим немного вместе, чум?'],
    yes: ['Хорошо, начинаем. Дыши со мной.', 'Отлично, сделаем вместе.'],
    no: ['Хорошо, я рядом, если понадоблюсь.', 'Хорошо. Когда захочешь, подышим.'],
  },
  vi: {
    open: ['Được, mình thở cùng nhau nhé. Màn hình đây rồi.', 'Lại đây, mình thở một chút. Mình đợi bạn ở màn hình.'],
    openPick: ['Mình chọn «{name}» nhé. Mình ở đây.', 'Lựa chọn hay: «{name}». Mình thở cùng nhau.'],
    offer: ['Bạn có muốn thở cùng mình một chút không?', 'Mình thở một lát cùng nhau nhé, choom?'],
    yes: ['Được, mình bắt đầu. Thở với mình nhé.', 'Tuyệt, mình làm cùng nhau.'],
    no: ['Được, mình ở đây nếu bạn cần.', 'Được. Khi nào muốn, mình thở nhé.'],
  },
  ja: {
    open: ['いいよ、一緒に深呼吸しよう。画面を開くね。', 'おいで、少し呼吸しよう。画面で待ってるね。'],
    openPick: ['「{name}」でいこう。そばにいるよ。', '「{name}」いいね。一緒に呼吸しよう。'],
    offer: ['少し一緒に呼吸しない？', 'ちょっと一緒に息を整えようか、チューム？'],
    yes: ['うん、いこう。一緒に息をしよう。', 'いいね、一緒にやろう。'],
    no: ['うん、必要ならそばにいるからね。', 'そっか。したくなったら一緒にやろうね。'],
  },
  de: {
    open: ['Okay, atmen wir zusammen. Hier ist der Bildschirm.', 'Komm, wir atmen ein bisschen. Ich warte auf dem Bildschirm.'],
    openPick: ['Wir nehmen „{name}“. Ich bin da.', 'Gute Wahl: „{name}“. Wir atmen zusammen.'],
    offer: ['Willst du kurz zusammen atmen?', 'Atmen wir kurz zusammen, Choom?'],
    yes: ['Okay, los geht’s. Atme mit mir.', 'Super, machen wir zusammen.'],
    no: ['Okay, ich bin da, wenn du mich brauchst.', 'Okay. Wann immer du willst, atmen wir.'],
  },
  it: {
    open: ['Va bene, respiriamo insieme. Ecco lo schermo.', 'Dai, respiriamo un po’. Ti aspetto sullo schermo.'],
    openPick: ['Andiamo con «{name}». Sono qui.', 'Bella scelta: «{name}». Respiriamo insieme.'],
    offer: ['Vuoi respirare un po’ insieme?', 'Respiriamo un momento insieme, choom?'],
    yes: ['Va bene, andiamo. Respira con me.', 'Perfetto, lo facciamo insieme.'],
    no: ['Va bene, sono qui se mi servi.', 'Va bene. Quando vuoi, respiriamo.'],
  },
};

const tbl = (lang) => T[lang] || T.en;

/** Her line with the exercise she opens (the picked exercise's name fills {name}). */
export function lineOpen(lang, kind = null, pick = first) {
  const t = tbl(lang);
  if (kind && NAMES[kind]) return fill(pick(t.openPick), { name: exerciseName(kind, lang) });
  return pick(t.open);
}
export const lineOffer = (lang, pick = first) => pick(tbl(lang).offer);
export const lineYes = (lang, pick = first) => pick(tbl(lang).yes);
export const lineNo = (lang, pick = first) => pick(tbl(lang).no);
