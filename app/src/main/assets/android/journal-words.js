// Diario por voz (1.18): what you say to your diary, understood HERE with patterns in the 9 languages (never the AI).
// «querido diario, hoy me fue bien» saves «hoy me fue bien» as today's line; «mi diario» opens the page; «lee mi diario de ayer»
// reads yesterday back. A bare «querido diario» (nothing after it) asks her to listen: then the next things you say are kept
// until you say «listo» or «cancela». Pure, no window, so it runs in Node too (tools/tests/journal-words.test.mjs).
// Her lines are PRIVATE (text only, never in the chat's memory); none of them is a fixed spoken phrase that needs a voice
// (they are listed in tools/voz/pendientes-journal.md for a later recording).
//   parse(text):        null | { kind:'write', text } | { kind:'bare' } | { kind:'open' } | { kind:'read', day:'today'|'yesterday' }
//   isCancel(text) / isDone(text):  the words that end a listening window («cancela», «olvídalo», «listo», «ya»…)
//   lineListen / lineSaved / lineOpen / lineFull / lineTrimmed / lineRead / lineReadNone / lineCancelled / lineDone / lineEmpty
//   dayLabel(lang, day): the day's word in her language ('ayer', 'hoy'…)
// Every line takes an optional pick(list) that chooses the variant (default: the first one).

import { fold } from './journal-core.js';

const first = (l) => l[0];
const pickWith = (pick) => (typeof pick === 'function' ? pick : first);
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');
const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const L = (lang) => (LANG_LIST.includes(lang) ? lang : 'en');

// Latin and Cyrillic words are matched folded (no accents); Japanese keeps its own spelling.
const tidy = (raw) =>
  fold(raw)
    .replace(/[’`´]/g, "'")
    .replace(/[¿?¡!.,;:«»“”"()「」『』、。！？：（）…~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// The ways to say «write in my diary», in front of the sentence. Folded here, once.
const WRITE_LATIN = [
  'querido diario', 'anota en mi diario', 'escribe en mi diario', 'cuentale a mi diario', 'apunta en mi diario',
  'dear diary', 'note in my diary', 'write in my diary', 'tell my diary',
  'cher journal', 'ecris dans mon journal', 'note dans mon journal', 'raconte a mon journal',
  'querido diario', 'escreve no meu diario', 'anota no meu diario', 'conta pro meu diario',
  'дорогой дневник', 'запиши в дневник', 'напиши в дневник',
  'nhat ky than men', 'ghi vao nhat ky', 'viet vao nhat ky',
  'liebes tagebuch', 'schreib in mein tagebuch', 'notiere in meinem tagebuch',
  'caro diario', 'scrivi nel mio diario', 'annota nel mio diario',
].map(tidy);
const WRITE_JA = ['日記に書いて', '日記につけて', '日記に記録して', '日記を書いて'];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
// «capri» may come first; the prefix must end at a word edge (Latin) or anywhere (Japanese has no spaces)
const WRITE_RX = new RegExp(
  `^(?:capri[ ,]+)?(?:(?:${WRITE_LATIN.map(escapeRe).sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}])|(?:${WRITE_JA.join('|')}))[ ,:'、：。-]*(.*)$`,
  'u',
);
const WRITE_LEAD = /^(que|that|dass|che)\s+/i; // «cuéntale a mi diario que…» keeps the sentence, not the link word

const DIARY_WORD = /(^|\s)(mi diario|el diario|diario|my diary|my journal|diary|journal|mon journal|mon carnet|meu diario|diario|tagebuch|дневник|nhat ky|日記)(?=\s|$)/u;
const READ_WORD = /(lee|leer|lees|read|lis|lire|le|ler|le|lesen|lies|leggi|leggere|lesen|читай|прочитай|прочти|đọc|読んで|読み|読んで)/u;
const READ_ASK = /(qu[eé]|que) escrib[ií]|what did i write|what i wrote|qu'est-ce que j'ai ecrit|qu'ai-je ecrit|o que eu escrevi|o que escrevi|что я (писал|писала|написал|написала)|mình đã viết|何を書いた|was habe ich (geschrieben|gestern)|cosa ho scritto|cosa ho scritto|che cosa ho scritto/u;
const DAY_YESTERDAY = /(ayer|yesterday|hier|ontem|вчера|hom qua|昨日|gestern|ieri|d'hier)/u;
const DAY_TODAY = /(hoy|today|aujourd'hui|hoje|сегодня|hom nay|今日|heute|oggi)/u;
const OPEN_SHORT = 6; // «mi diario», «abre mi diario», «open my diary» are short; long sentences are not the page

/** Her words for the day, in her language. */
const DAY_TEXT = {
  es: { yesterday: 'ayer', today: 'hoy' }, en: { yesterday: 'yesterday', today: 'today' }, fr: { yesterday: 'hier', today: 'aujourd’hui' },
  pt: { yesterday: 'ontem', today: 'hoje' }, ru: { yesterday: 'вчера', today: 'сегодня' }, vi: { yesterday: 'hôm qua', today: 'hôm nay' },
  ja: { yesterday: '昨日', today: '今日' }, de: { yesterday: 'gestern', today: 'heute' }, it: { yesterday: 'ieri', today: 'oggi' },
};
export const dayLabel = (lang, day) => DAY_TEXT[L(lang)][day === 'yesterday' ? 'yesterday' : 'today'];

// words that end a listening window (the whole sentence, folded)
const CANCEL = new Set([
  'cancela', 'cancelar', 'olvidalo', 'olvida', 'no importa', 'mejor no',
  'cancel', 'forget it', 'never mind', 'nevermind',
  'annule', 'oublie', 'laisse tomber',
  'esquece', 'deixa pra la', 'deixa',
  'отмена', 'забудь', 'не надо',
  'huy', 'thoi', 'quen di',
  'キャンセル', 'やめ', 'やめて', 'いいや',
  'abbrechen', 'vergiss es', 'egal',
  'annulla', 'dimentica', 'lascia stare',
].map(tidy));
const DONE = new Set([
  'listo', 'ya', 'eso es todo', 'ya esta',
  'done', 'that s all', 'that is all', 'that s it',
  'fini', 'c est tout', 'voila',
  'pronto', 'e isso', 'acabei',
  'готово', 'всё', 'все',
  'xong', 'xong roi',
  'おわり', '終わり', 'できた',
  'fertig', 'das wars',
  'basta', 'fatto', 'finito',
].map(tidy));

/** «cancela» / «olvídalo» (any of the 9 languages): drop the listening window. */
export function isCancel(text) {
  return CANCEL.has(tidy(text));
}
/** «listo» / «ya» / «done»: end the listening window and keep what was said. */
export function isDone(text) {
  return DONE.has(tidy(text));
}

/**
 * What she does for a diary sentence, or null when it is none of hers. Order matters: a write phrase wins over the
 * words of the page ("escribe en mi diario" is a write, not an open).
 */
export function parse(text) {
  const raw = String(text ?? '').trim();
  if (!raw || raw.length > 4000) return null;
  const t = tidy(raw);
  if (!t) return null;
  // (1) the writing phrases, with what follows them: the entry, or nothing (then she listens). The match runs on a
  // folded copy with the same number of characters as the original, so the entry keeps its own accents and capitals.
  const chars = Array.from(raw);
  const folded = chars.map((c) => { const b = c.normalize('NFD')[0] || c; const lo = b.toLowerCase(); return lo.length === 1 ? lo : c; }).join('');
  const m = WRITE_RX.exec(folded.replace(/\s+/g, ' ').replace(/^\s+/, ''));
  if (m) {
    const k = Array.from(m[1] || '').length;
    const body = chars.slice(chars.length - k).join('').replace(/^[\s,:、：。-]+/, '').trim().replace(WRITE_LEAD, '').trim();
    return /[\p{L}\p{N}]/u.test(body) ? { kind: 'write', text: body } : { kind: 'bare' };
  }
  const words = t.split(' ').length;
  // (2) «lee mi diario de ayer», «qué escribí ayer» (only when the sentence is about the diary)
  if (words <= 12 && (READ_ASK.test(t) || (READ_WORD.test(t) && DIARY_WORD.test(t)))) {
    return { kind: 'read', day: DAY_YESTERDAY.test(t) ? 'yesterday' : 'today' };
  }
  // (3) «mi diario», «abre mi diario», «open my diary»: the page, for a short sentence about it
  if ((words <= OPEN_SHORT && DIARY_WORD.test(t)) || (words <= OPEN_SHORT && /日記/.test(raw))) return { kind: 'open' };
  return null;
}

const CHOOSE = (list, pick) => pickWith(pick)(list);
const T = {
  es: {
    listen: ['Te escucho, cuéntame.'],
    saved: ['Anotado en tu diario.', 'Listo, queda en tu diario.'],
    open: ['Abro tu diario.'],
    full: ['Ese día ya está lleno. Puedes seguir mañana o editarlo en la página.'],
    trimmed: ['Tu diario ya tiene muchos días, así que quité el más antiguo ({day}). Puedes exportarlo antes.'],
    read: ['{day} escribiste: «{text}»'],
    readNone: ['Ese día no escribiste nada en tu diario.'],
    cancelled: ['Vale, lo olvido.'],
    done: ['Listo, queda anotado.'],
    empty: ['Vale, lo dejamos para otra vez.'],
  },
  en: {
    listen: ['I’m listening. Tell me.'],
    saved: ['Written in your diary.', 'Done, it’s in your diary.'],
    open: ['Opening your diary.'],
    full: ['That day is full. You can go on tomorrow or edit it on the page.'],
    trimmed: ['Your diary has a lot of days, so I removed the oldest one ({day}). You can export it first.'],
    read: ['{day} you wrote: “{text}”'],
    readNone: ['You didn’t write anything in your diary that day.'],
    cancelled: ['Okay, I’ll forget it.'],
    done: ['Done, it’s written down.'],
    empty: ['Okay, we’ll leave it for another time.'],
  },
  fr: {
    listen: ['Je t’écoute, raconte-moi.'],
    saved: ['Noté dans ton journal.', 'C’est noté, dans ton journal.'],
    open: ['J’ouvre ton journal.'],
    full: ['Ce jour-là est plein. Tu peux continuer demain ou le modifier sur la page.'],
    trimmed: ['Ton journal a beaucoup de jours, alors j’ai retiré le plus ancien ({day}). Tu peux l’exporter avant.'],
    read: ['{day} tu as écrit : « {text} »'],
    readNone: ['Tu n’as rien écrit dans ton journal ce jour-là.'],
    cancelled: ['D’accord, je l’oublie.'],
    done: ['Voilà, c’est noté.'],
    empty: ['D’accord, on laisse ça pour une autre fois.'],
  },
  pt: {
    listen: ['Tô te ouvindo, me conta.'],
    saved: ['Anotado no seu diário.', 'Pronto, ficou no seu diário.'],
    open: ['Abrindo seu diário.'],
    full: ['Esse dia já está cheio. Você pode continuar amanhã ou editar na página.'],
    trimmed: ['Seu diário tem muitos dias, então tirei o mais antigo ({day}). Você pode exportar antes.'],
    read: ['{day} você escreveu: «{text}»'],
    readNone: ['Você não escreveu nada no seu diário nesse dia.'],
    cancelled: ['Beleza, esqueço.'],
    done: ['Pronto, ficou anotado.'],
    empty: ['Beleza, deixamos para outra hora.'],
  },
  ru: {
    listen: ['Слушаю, рассказывай.'],
    saved: ['Записала в твой дневник.', 'Готово, это в дневнике.'],
    open: ['Открываю твой дневник.'],
    full: ['Этот день уже заполнен. Можно продолжить завтра или отредактировать на странице.'],
    trimmed: ['В дневнике много дней, поэтому я убрала самый старый ({day}). Сначала можно экспортировать.'],
    read: ['{day} ты написал: «{text}»'],
    readNone: ['В этот день в дневнике ничего не записано.'],
    cancelled: ['Ладно, забыли.'],
    done: ['Готово, записано.'],
    empty: ['Ладно, оставим на потом.'],
  },
  vi: {
    listen: ['Mình đang nghe, kể đi.'],
    saved: ['Đã ghi vào nhật ký của bạn.', 'Xong, đã có trong nhật ký.'],
    open: ['Mình mở nhật ký của bạn.'],
    full: ['Ngày đó đã đầy. Bạn có thể viết tiếp ngày mai hoặc sửa trên trang.'],
    trimmed: ['Nhật ký có nhiều ngày quá, nên mình đã xóa ngày cũ nhất ({day}). Bạn có thể xuất ra trước.'],
    read: ['{day} bạn đã viết: «{text}»'],
    readNone: ['Ngày đó bạn không viết gì trong nhật ký.'],
    cancelled: ['Được, mình quên nhé.'],
    done: ['Xong, đã ghi lại.'],
    empty: ['Được, để lần sau nhé.'],
  },
  ja: {
    listen: ['聞いてるよ、話して。'],
    saved: ['日記に書いたよ。', 'うん、日記に残したよ。'],
    open: ['日記を開くね。'],
    full: ['その日はもういっぱいだよ。明日続けるか、ページで直してね。'],
    trimmed: ['日記の日数が多いから、いちばん古い日（{day}）を消したよ。先に書き出しておいてね。'],
    read: ['{day}書いたのは：「{text}」'],
    readNone: ['その日は日記に何も書いてないよ。'],
    cancelled: ['うん、忘れるね。'],
    done: ['うん、書いておいたよ。'],
    empty: ['じゃあ、また今度にしよう。'],
  },
  de: {
    listen: ['Ich höre zu, erzähl.'],
    saved: ['In dein Tagebuch geschrieben.', 'Okay, steht in deinem Tagebuch.'],
    open: ['Ich öffne dein Tagebuch.'],
    full: ['Dieser Tag ist voll. Du kannst morgen weitermachen oder ihn auf der Seite ändern.'],
    trimmed: ['Dein Tagebuch hat viele Tage, deshalb habe ich den ältesten ({day}) entfernt. Du kannst vorher exportieren.'],
    read: ['{day} hast du geschrieben: „{text}“'],
    readNone: ['An diesem Tag hast du nichts in dein Tagebuch geschrieben.'],
    cancelled: ['Okay, ich vergesse es.'],
    done: ['Fertig, steht drin.'],
    empty: ['Okay, dann später.'],
  },
  it: {
    listen: ['Ti ascolto, raccontami.'],
    saved: ['Annotato nel tuo diario.', 'Fatto, è nel tuo diario.'],
    open: ['Apro il tuo diario.'],
    full: ['Quel giorno è pieno. Puoi continuare domani o modificarlo nella pagina.'],
    trimmed: ['Il tuo diario ha molti giorni, quindi ho tolto il più vecchio ({day}). Puoi esportarlo prima.'],
    read: ['{day} hai scritto: «{text}»'],
    readNone: ['Quel giorno non hai scritto niente nel tuo diario.'],
    cancelled: ['Va bene, lo dimentico.'],
    done: ['Fatto, è annotato.'],
    empty: ['Va bene, lo lasciamo per un’altra volta.'],
  },
};

export function lineListen(lang, pick) { return CHOOSE(T[L(lang)].listen, pick); }
export function lineSaved(lang, pick) { return CHOOSE(T[L(lang)].saved, pick); }
export function lineOpen(lang, pick) { return CHOOSE(T[L(lang)].open, pick); }
export function lineFull(lang, pick) { return CHOOSE(T[L(lang)].full, pick); }
export function lineTrimmed(lang, day, pick) { return fill(CHOOSE(T[L(lang)].trimmed, pick), { day }); }
export function lineRead(lang, day, text, pick) {
  const label = dayLabel(lang, day);
  return fill(CHOOSE(T[L(lang)].read, pick), { day: label.charAt(0).toUpperCase() + label.slice(1), text });
}
export function lineReadNone(lang, pick) { return CHOOSE(T[L(lang)].readNone, pick); }
export function lineCancelled(lang, pick) { return CHOOSE(T[L(lang)].cancelled, pick); }
export function lineDone(lang, pick) { return CHOOSE(T[L(lang)].done, pick); }
export function lineEmpty(lang, pick) { return CHOOSE(T[L(lang)].empty, pick); }
