// Tu ánimo (1.18.0): her words for your mood, in the 9 languages, understood HERE with patterns (never the AI).
// "hoy me siento bien", "mi ánimo hoy es 4", "registra mi ánimo", "mi ánimo", "i feel good today", "tâm trạng của mình", "気分がいい"…
// work whatever language the sentence is in; the language only picks the words she answers with. Pure, no window, so it runs in
// Node too (tools/tests/mood-words.test.mjs). A sentence is taken ONLY with an explicit mood frame: «me siento cansada» or «estoy
// triste» are NOT a mood log (the free-form feelings belong to other detectors, and to her AI).
//   parse(text):                 null | { kind:'log', score 1..5 } | { kind:'open' } | { kind:'ask' } | { kind:'range' }
//   lineLogged(lang, score, pick) / lineOffer / lineYes / lineNo / lineOpen / lineNone / lineAverage / lineRange / lineInsight:
//                                her lines; each takes an optional pick(list) that chooses the variant (default: first)
//   SCORE_NAMES / TAG_NAMES:     the 9-language names of the scores (1 muy mal … 5 muy bien) and of the tags

import { TAGS } from './mood-core.js';

const first = (l) => l[0];
const pickWith = (pick) => (typeof pick === 'function' ? pick : first);
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');

// the words as the recognizer writes them: accents, capitals and the ’ apostrophe folded (Latin, Cyrillic, Vietnamese)
// (only the marks of Latin and Cyrillic letters go: the dakuten of Japanese kana (ご) is part of the letter)
export const fold = (raw) =>
  String(raw ?? '').normalize('NFD').replace(/(?<=[\p{Script=Latin}\p{Script=Cyrillic}])\p{M}+/gu, '').normalize('NFC').replace(/đ/gu, 'd').toLowerCase().replace(/[’`´]/gu, "'").replace(/\s+/gu, ' ').trim();
// punctuation becomes a space; apostrophes stay (aujourd'hui)
const PUNCT = /[¿?¡!.,;:«»“”"()「」『』、。！？：（）…]/gu;
const tidy = (raw) => fold(String(raw ?? '').replace(PUNCT, ' '));

// a word with word edges (Japanese has no spaces, so its words are matched anywhere)
const W = (latin, jp = '') => new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${jp ? `|${jp}` : ''}`, 'u');

// ---------- the frames: which sentence is about her mood ----------
// «hoy» / «today» / «aujourd'hui» … (the day word a mood log needs with «me siento»)
const TODAY = W(String.raw`hoy|today|aujourd'hui|hoje|сегодня|hom nay|heute|oggi`, '今日');
// «me siento», «i feel», «je me sens», «me sinto», «я чувствую себя», «mình cảm thấy», «ich fühle mich», «mi sento»
const FEEL = W(String.raw`me siento|i feel|je me sens|me sinto|чувствую себя|minh cam thay|ich fuhle mich|fuhle ich mich|mi sento`, '気分');
// «mi ánimo», «my mood», «humeur», «umore», «Stimmung» («humor» is left out: «buen humor» is not a mood log), «настроение», «tâm trạng», «気分»
const ANIMO = W(String.raw`animo|mood|humeur|umore|stimmung|настроени\p{L}*|tam trang`, '気分|ムード');
// «registra», «anota», «apunta», «rate», «log», «record», «запиши», «ghi», «記録», «eintragen»: an explicit «write it down» verb
const REG = W(String.raw`registr\p{L}*|anota\p{L}*|apunta\p{L}*|rate|log|record|enregistr\p{L}*|запиш\p{L}*|ghi|eintrag\p{L}*|regist\p{L}*`, '記録|記入|登録');
// «cómo he estado», «how have I been», «comment je me suis senti», «wie war ich», «come sto»: a question about the month
const HOW = W(String.raw`como he estado|como estado|how have i been|how i have been|comme je me suis senti|comment je me suis senti|como tenho estado|как я был|wie war ich|come sto andando|how was my mood`, '最近の気分|気分はどう|今月');
// a negation: a sentence that says it was NOT good is not a log (it goes to her AI)
const NEG = W(String.raw`no|nunca|not|nicht|pas|jamais|ne|nao|nie|khong|не|ни|never`, 'ない|ません');

// ---------- the mood words, per score (folded, the stronger word first) ----------
// (Vietnamese «tốt» folds to «tot», «rất tệ» to «rat te»; «đau» is pain, not a mood, so it is not listed)
const LEVELS = [
  { score: 5, rx: W(String.raw`muy bien|tres bien|muito bem|very good|great|sehr gut|molto bene|отлично|rat tot`, 'すごく元気|とても元気|最高|すごくいい|とても良い|すごく良い') },
  { score: 1, rx: W(String.raw`muy mal|fatal|muito mal|tres mal|terrible|awful|horrible|pesimo|sehr schlecht|furchtbar|schrecklich|malissimo|terribile|ужасно|отвратительно|rat te`, '最悪|とても悪い|すごく悪い') },
  { score: 2, rx: W(String.raw`mal|bad|muito ruim|schlecht|male|плохо|cam thay te`, '悪い') },
  { score: 3, rx: W(String.raw`regular|normal|mas o menos|so so|ok|okay|meh|comme ci comme ca|mais ou menos|geht so|cosi cosi|нормально|так себе|binh thuong`, 'ふつう|普通|まあまあ') },
  { score: 4, rx: W(String.raw`bien|good|bem|bene|gut|хорошо|tot`, '元気|いい|良い') },
];

/** The score a sentence names with a mood word ("muy bien" → 5), or null. Checked from the strongest word down. */
function moodWord(f) {
  for (const { score, rx } of LEVELS) if (rx.test(f)) return score;
  return null;
}

// a number the mood sentence gives ("mi ánimo hoy es 4", "4/5"): the first one, or null
const DIGIT = /(?<![\p{Script=Latin}\d])(\d{1,2})(?:\s*\/\s*5)?(?![\p{Script=Latin}\d])/u;

/**
 * What the sentence asks for, or null when it is not about her mood at all:
 *  - { kind:'log', score }   «hoy me siento bien», «mi ánimo hoy es 4», «i feel good today»
 *  - { kind:'range' }        «mi ánimo hoy es 7»: the number is not 1 to 5
 *  - { kind:'open' }         «registra mi ánimo»: opens the page
 *  - { kind:'ask' }          «mi ánimo», «cómo he estado»: opens the page and says the month
 */
export function parse(text) {
  const raw = String(text ?? '');
  const f = tidy(raw);
  if (!f) return null;
  const isCjk = /[\u3040-\u30ff\u4e00-\u9fff]/u.test(raw);
  const words = isCjk ? Math.ceil(raw.length / 2) : f.split(' ').length;
  if (words > 10) return null;
  const hasNeg = NEG.test(f);
  const animo = ANIMO.test(f) || HOW.test(f);
  const digit = animo ? f.match(DIGIT) : null;

  // «mi ánimo hoy es 4», «registra mi ánimo 2», «rate my mood 3»: the number is the score
  if (animo && digit) {
    const n = Number(digit[1]);
    return n >= 1 && n <= 5 ? { kind: 'log', score: n } : { kind: 'range' };
  }
  // «hoy me siento bien», «mi ánimo es muy bien», «i feel good today»: a mood frame with a mood word and no «no»
  const word = moodWord(f);
  if (word !== null && !hasNeg && words <= 8) {
    if (FEEL.test(f) && (TODAY.test(f) || isCjk)) return { kind: 'log', score: word };
    if (animo && !HOW.test(f)) return { kind: 'log', score: word };
  }
  if (hasNeg) return null;
  if (HOW.test(f) && words <= 6) return { kind: 'ask' };
  if (animo && REG.test(f) && words <= 7) return { kind: 'open' };
  if (animo && words <= 5) return { kind: 'ask' };
  return null;
}

// ---------- names ----------
/** The 9-language name of a score: 1 «muy mal» … 5 «muy bien». */
export const SCORE_NAMES = {
  1: { es: 'muy mal', en: 'very bad', fr: 'très mal', pt: 'muito mal', ru: 'очень плохо', vi: 'rất tệ', ja: '最悪', de: 'sehr schlecht', it: 'molto male' },
  2: { es: 'mal', en: 'bad', fr: 'mal', pt: 'mal', ru: 'плохо', vi: 'không tốt', ja: '悪い', de: 'schlecht', it: 'male' },
  3: { es: 'regular', en: 'okay', fr: 'comme ci comme ça', pt: 'mais ou menos', ru: 'нормально', vi: 'bình thường', ja: 'ふつう', de: 'geht so', it: 'così così' },
  4: { es: 'bien', en: 'good', fr: 'bien', pt: 'bem', ru: 'хорошо', vi: 'tốt', ja: 'いい感じ', de: 'gut', it: 'bene' },
  5: { es: 'muy bien', en: 'very good', fr: 'très bien', pt: 'muito bem', ru: 'отлично', vi: 'rất tốt', ja: 'すごくいい', de: 'sehr gut', it: 'molto bene' },
};
/** The 9-language name of each tag (the page shows them as chips). */
export const TAG_NAMES = {
  sleep: { es: 'sueño', en: 'sleep', fr: 'sommeil', pt: 'sono', ru: 'сон', vi: 'giấc ngủ', ja: '睡眠', de: 'Schlaf', it: 'sonno' },
  food: { es: 'comida', en: 'food', fr: 'repas', pt: 'comida', ru: 'еда', vi: 'ăn uống', ja: '食事', de: 'Essen', it: 'cibo' },
  exercise: { es: 'ejercicio', en: 'exercise', fr: 'sport', pt: 'exercício', ru: 'спорт', vi: 'tập luyện', ja: '運動', de: 'Sport', it: 'esercizio' },
  work: { es: 'trabajo/escuela', en: 'work/school', fr: 'travail/école', pt: 'trabalho/escola', ru: 'работа/учёба', vi: 'việc/trường', ja: '仕事/学校', de: 'Arbeit/Schule', it: 'lavoro/scuola' },
  friends: { es: 'amigos', en: 'friends', fr: 'amis', pt: 'amigos', ru: 'друзья', vi: 'bạn bè', ja: '友達', de: 'Freunde', it: 'amici' },
  family: { es: 'familia', en: 'family', fr: 'famille', pt: 'família', ru: 'семья', vi: 'gia đình', ja: '家族', de: 'Familie', it: 'famiglia' },
  partner: { es: 'pareja', en: 'partner', fr: 'couple', pt: 'parceiro(a)', ru: 'пара', vi: 'người yêu', ja: 'パートナー', de: 'Partner', it: 'coppia' },
  health: { es: 'salud', en: 'health', fr: 'santé', pt: 'saúde', ru: 'здоровье', vi: 'sức khỏe', ja: '健康', de: 'Gesundheit', it: 'salute' },
  money: { es: 'dinero', en: 'money', fr: 'argent', pt: 'dinheiro', ru: 'деньги', vi: 'tiền bạc', ja: 'お金', de: 'Geld', it: 'soldi' },
  weather: { es: 'clima', en: 'weather', fr: 'météo', pt: 'clima', ru: 'погода', vi: 'thời tiết', ja: '天気', de: 'Wetter', it: 'meteo' },
  other: { es: 'otro', en: 'other', fr: 'autre', pt: 'outro', ru: 'другое', vi: 'khác', ja: 'その他', de: 'Anderes', it: 'altro' },
};
for (const t of TAGS) if (!TAG_NAMES[t]) throw new Error(`mood-words: missing tag name ${t}`);

// ---------- her lines (fixed ones have no {placeholders}: they go to tools/voz/pendientes-mood.md) ----------
const T = {
  es: {
    gentle: ['Anotado. Gracias por decírmelo, choom. Aquí estoy.', 'Anotado. Los días malos también cuentan. Aquí estoy.'],
    neutral: ['Anotado: regular. Está bien que haya días así.', 'Anotado, regular. Un día normal también suma.'],
    happy: ['¡Qué bien, choom! Anotado.', 'Anotado. ¡Me alegra leerlo!'],
    offer: '¿Quieres respirar un poco juntas?', yes: 'Vale, vamos. Respira conmigo.', no: 'Vale, lo dejamos.',
    open: 'Aquí tienes tu ánimo de hoy.', none: 'Todavía no has marcado tu ánimo este mes. Empieza con cómo estás hoy.',
    average: ['Este mes llevas {n} días marcados, con un ánimo medio de {avg} sobre 5.'], range: 'Dime un número del 1 al 5, choom.',
    insight: 'Los días que marcaste «{tag}», tu ánimo fue en promedio {diff} {dir}. Es solo una curiosidad, no un consejo.', up: 'más alto', down: 'más bajo',
  },
  en: {
    gentle: ['Noted. Thanks for telling me, choom. I’m here.', 'Noted. Bad days count too. I’m here.'],
    neutral: ['Noted: okay. Ordinary days count too.', 'Noted: okay. Nothing wrong with an average day.'],
    happy: ['Nice, choom! Noted.', 'Noted. Glad to read that!'],
    offer: 'Want to breathe together for a bit?', yes: 'Okay, let’s go. Breathe with me.', no: 'Okay, we’ll skip it.',
    open: 'Here is your mood for today.', none: 'You haven’t marked your mood this month yet. Start with how you are today.',
    average: ['This month you have {n} days marked, with an average mood of {avg} out of 5.'], range: 'Tell me a number from 1 to 5, choom.',
    insight: 'On the days you marked “{tag}”, your mood was on average {diff} {dir}. Just a curiosity, not advice.', up: 'higher', down: 'lower',
  },
  fr: {
    gentle: ['Noté. Merci de me le dire, choom. Je suis là.', 'Noté. Les mauvais jours comptent aussi. Je suis là.'],
    neutral: ['Noté : comme ci comme ça. Les jours ordinaires comptent aussi.', 'Noté. Une journée moyenne, c’est bien aussi.'],
    happy: ['Trop bien, choom ! Noté.', 'Noté. Ça me fait plaisir à lire !'],
    offer: 'Tu veux qu’on respire un peu ensemble ?', yes: 'D’accord, on y va. Respire avec moi.', no: 'D’accord, on laisse tomber.',
    open: 'Voici ton humeur d’aujourd’hui.', none: 'Tu n’as pas encore noté ton humeur ce mois-ci. Commence par comment tu vas aujourd’hui.',
    average: ['Ce mois-ci, tu as {n} jours notés, avec une humeur moyenne de {avg} sur 5.'], range: 'Dis-moi un chiffre de 1 à 5, choom.',
    insight: 'Les jours où tu as coché « {tag} », ton humeur était en moyenne {diff} {dir}. Juste une curiosité, pas un conseil.', up: 'plus haute', down: 'plus basse',
  },
  pt: {
    gentle: ['Anotado. Obrigada por me contar, choom. Estou aqui.', 'Anotado. Os dias ruins também contam. Estou aqui.'],
    neutral: ['Anotado: mais ou menos. Dias assim também contam.', 'Anotado. Um dia mediano também conta.'],
    happy: ['Que bom, choom! Anotado.', 'Anotado. Que alegria ler isso!'],
    offer: 'Quer respirar um pouco juntas?', yes: 'Certo, vamos. Respira comigo.', no: 'Certo, deixa pra lá.',
    open: 'Aqui está o seu ânimo de hoje.', none: 'Você ainda não marcou seu ânimo este mês. Comece com como está hoje.',
    average: ['Este mês você tem {n} dias marcados, com um ânimo médio de {avg} de 5.'], range: 'Me diga um número de 1 a 5, choom.',
    insight: 'Nos dias em que você marcou «{tag}», seu ânimo foi em média {diff} {dir}. Só uma curiosidade, não um conselho.', up: 'mais alto', down: 'mais baixo',
  },
  ru: {
    gentle: ['Записала. Спасибо, что рассказал(а), чум. Я здесь.', 'Записала. Плохие дни тоже считаются. Я рядом.'],
    neutral: ['Записала: нормально. Обычные дни тоже считаются.', 'Записала. Ровный день — тоже хорошо.'],
    happy: ['Здорово, чум! Записала.', 'Записала. Рада это читать!'],
    offer: 'Подышим вместе немного?', yes: 'Хорошо, давай. Дыши со мной.', no: 'Ладно, не будем.',
    open: 'Вот твоё настроение на сегодня.', none: 'В этом месяце настроение ещё не отмечалось. Начни с того, как ты сегодня.',
    average: ['В этом месяце отмечено дней: {n}, среднее настроение {avg} из 5.'], range: 'Назови число от 1 до 5, чум.',
    insight: 'В дни с отметкой «{tag}» настроение в среднем {dir} на {diff}. Это просто наблюдение, не совет.', up: 'выше', down: 'ниже',
  },
  vi: {
    gentle: ['Mình ghi lại rồi. Cảm ơn bạn đã kể, choom. Mình ở đây.', 'Ghi lại rồi. Những ngày khó khăn cũng được tính. Mình ở đây.'],
    neutral: ['Ghi lại: bình thường. Những ngày bình thường cũng được tính.', 'Ghi lại rồi. Một ngày bình thường cũng ổn.'],
    happy: ['Tuyệt quá, choom! Mình ghi lại rồi.', 'Ghi lại rồi. Mừng quá khi đọc điều này!'],
    offer: 'Mình thở một chút cùng nhau nhé?', yes: 'Được, mình cùng làm nhé. Thở cùng mình.', no: 'Được, thôi vậy.',
    open: 'Đây là tâm trạng hôm nay của bạn.', none: 'Tháng này bạn chưa ghi tâm trạng nào. Bắt đầu bằng hôm nay bạn thế nào nhé.',
    average: ['Tháng này bạn đã ghi {n} ngày, tâm trạng trung bình {avg} trên 5.'], range: 'Nói cho mình một số từ 1 đến 5 nhé, choom.',
    insight: 'Những ngày bạn đánh dấu «{tag}», tâm trạng trung bình {dir} {diff} điểm. Chỉ là điều thú vị, không phải lời khuyên.', up: 'cao hơn', down: 'thấp hơn',
  },
  ja: {
    gentle: ['記録したよ。教えてくれてありがとう、チューム。そばにいるね。', '記録したよ。しんどい日も大事な記録だよ。そばにいるね。'],
    neutral: ['記録したよ：ふつう。そういう日もあっていいよ。', '記録したよ。平穏な日も大事だね。'],
    happy: ['いいね、チューム！記録したよ。', '記録したよ。それを聞けて嬉しい！'],
    offer: 'ちょっと一緒に呼吸しない？', yes: 'うん、いこう。一緒に息をしよう。', no: 'うん、やめておこう。',
    open: '今日の気分はここだよ。', none: '今月はまだ気分を記録していないよ。今日の気分から始めてみてね。',
    average: ['今月は{n}日記録していて、気分の平均は5点中{avg}点だよ。'], range: '1から5までの数字で教えてね、チューム。',
    insight: '「{tag}」を選んだ日は、気分の平均が{diff}点{dir}だったよ。ただの参考で、アドバイスではないよ。', up: '高い', down: '低い',
  },
  de: {
    gentle: ['Notiert. Danke, dass du es mir sagst, Choom. Ich bin da.', 'Notiert. Schwere Tage zählen auch. Ich bin da.'],
    neutral: ['Notiert: geht so. Solche Tage zählen auch.', 'Notiert. Ein ganz normaler Tag ist auch in Ordnung.'],
    happy: ['Super, Choom! Notiert.', 'Notiert. Schön, das zu lesen!'],
    offer: 'Magst du kurz zusammen atmen?', yes: 'Okay, los geht’s. Atme mit mir.', no: 'Okay, lassen wir’s.',
    open: 'Hier ist deine Stimmung für heute.', none: 'Du hast deine Stimmung diesen Monat noch nicht festgehalten. Fang mit heute an.',
    average: ['Diesen Monat hast du {n} Tage markiert, mit einer durchschnittlichen Stimmung von {avg} von 5.'], range: 'Sag mir eine Zahl von 1 bis 5, Choom.',
    insight: 'An den Tagen, an denen du „{tag}“ markiert hast, war deine Stimmung im Schnitt {diff} {dir}. Nur eine Beobachtung, kein Rat.', up: 'höher', down: 'niedriger',
  },
  it: {
    gentle: ['Annotato. Grazie di dirmelo, choom. Sono qui.', 'Annotato. Anche i giorni storti contano. Sono qui.'],
    neutral: ['Annotato: così così. Anche questi giorni contano.', 'Annotato. Una giornata normale va bene.'],
    happy: ['Bello, choom! Annotato.', 'Annotato. Mi fa piacere leggerlo!'],
    offer: 'Vuoi respirare un po’ insieme?', yes: 'Va bene, andiamo. Respira con me.', no: 'Va bene, lasciamo stare.',
    open: 'Ecco il tuo umore di oggi.', none: 'Questo mese non hai ancora segnato il tuo umore. Comincia da come stai oggi.',
    average: ['Questo mese hai {n} giorni segnati, con un umore medio di {avg} su 5.'], range: 'Dimmi un numero da 1 a 5, choom.',
    insight: 'Nei giorni in cui hai segnato «{tag}», l’umore era in media {diff} {dir}. Solo una curiosità, non un consiglio.', up: 'più alto', down: 'più basso',
  },
};
// the score word the lines use and the number format of each language (a decimal comma where the language writes one)
const DECIMAL = { es: ',', en: '.', fr: ',', pt: ',', ru: ',', vi: ',', ja: '.', de: ',', it: ',' };
const words = (lang) => T[lang] || T.en;

/** Her line after a log: by score (1-2 gentle, 3 neutral, 4-5 happy). */
export function lineLogged(lang, score, pick = first) {
  const t = words(lang);
  const group = score <= 2 ? 'gentle' : score === 3 ? 'neutral' : 'happy';
  return pickWith(pick)(t[group]);
}
/** The offer after a low score: she asks if they want to breathe together. */
export const lineOffer = (lang) => words(lang).offer;
export const lineYes = (lang) => words(lang).yes;
export const lineNo = (lang) => words(lang).no;
export const lineOpen = (lang) => words(lang).open;
export const lineNone = (lang) => words(lang).none;
export const lineRange = (lang) => words(lang).range;
/** «Este mes»: the days marked and the average (1 decimal, in the language's own decimal sign). */
export function lineAverage(lang, n, avg, pick = first) {
  const a = Number.isFinite(avg) ? Number(avg).toFixed(1).replace('.', DECIMAL[lang] || '.') : '';
  return fill(pickWith(pick)(words(lang).average), { n, avg: a });
}
/** The pattern sentence of «Este mes»: tag, the difference (signed, 1 decimal) and the direction. */
export function lineInsight(lang, tag, diff) {
  const t = words(lang);
  const name = TAG_NAMES[tag]?.[lang] || TAG_NAMES[tag]?.en || tag;
  const abs = Math.abs(diff);
  const num = String(abs.toFixed(1)).replace('.', DECIMAL[lang] || '.');
  return fill(t.insight, { tag: name, diff: num, dir: diff >= 0 ? t.up : t.down });
}
