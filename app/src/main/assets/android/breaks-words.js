// Pausas activas (1.18, idea 16): her words for the breaks, in the 9 languages, understood HERE with patterns (never the AI).
// «activa las pausas activas», «desactiva las pausas», «pausas cada 45 minutos», «no más pausas hoy», «¿cuántas pausas llevo?»,
// «hazme una pausa ahora», «recuérdame estirarme cada hora» (the only «recuérdame» it takes). Pure, no window, so it runs in
// Node too (tools/tests/breaks-words.test.mjs). Any other sentence is null, so the alarms, reminders, habits and calendar keep theirs.
//   parse(text, lang):            null | { kind:'on', everyMin? } | { kind:'off' } | { kind:'interval', everyMin }
//                                       | { kind:'skipToday' } | { kind:'count' } | { kind:'now' }
//   answerPending(text):          'done' | 'later' | 'skip' | null  («ya estiré», «listo», «luego», «hoy no»: only while a break is showing)
//   lineOn / lineExplain / lineOff / lineInterval / lineSkipToday / lineCount / linePraise / lineLater / lineSkipped / lineNoKinds / lineNotOn
//   lineNow / lineBadWindow
//   LABEL[lang]:                  the three buttons of the notice: done, later, skip
//   norm(text):                   the folded words (no accents, no punctuation), as parse reads them

import { clampEvery } from './breaks-core.js';

// the words as the recognizer writes them: accents and capitals folded (Latin, Cyrillic, Vietnamese), punctuation as spaces
const fold = (raw) =>
  Array.from(String(raw ?? ''), (c) => {
    const base = /[\u0000-\u024F\u1E00-\u1EFF]/u.test(c) ? c.normalize('NFD')[0] : c; // Latin and Vietnamese only: й stays й
    const low = base.toLowerCase();
    return low.length === 1 ? low : base;
  }).join('');
export const norm = (raw) => fold(raw).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// a word with word edges; Japanese has no spaces, so its words are matched anywhere
const W = (latin, jp = '') => new RegExp(`(?<!\\p{L})(?:${latin})(?!\\p{L})${jp ? `|${jp}` : ''}`, 'u');

const BREAK = W(String.raw`pausa\p{L}*|pauses?|breaks?|pausen|пауз\p{L}*|giai lao|nghi`, '休憩|休み時間');
// «pausas activas», «pausen aktive»: the adjective after the noun is not a verb (removed before the rules)
const ADJ_AFTER = new RegExp(String.raw`(pausa\p{L}*|pauses?|breaks?|pausen|пауз\p{L}*|giai lao|nghi)\s+(?:activ\p{L}*|ativ\p{L}*|aktiv\p{L}*|actives?|активн\p{L}*|tich cuc)`, 'gu');
// one break, singular: «hazme una pausa ahora»
const SINGLE = W(String.raw`pausa|pause|break|пауз[ауе]|giai lao`, '休憩');
const ACTIVATE = W(String.raw`activ\p{L}*|ativ\p{L}*|attiv\p{L}*|aktivier\p{L}*|enciend\p{L}*|enable\p{L}*|turn on|switch on|allum\p{L}*|anschalt\p{L}*|einschalt\p{L}*|включ\p{L}*|bat|kich hoat\p{L}*`, '有効|オン|つけ|入れ');
const OFF = W(String.raw`desactiv\p{L}*|desativ\p{L}*|disattiv\p{L}*|deaktivier\p{L}*|ausschalt\p{L}*|abschalt\p{L}*|apag\p{L}*|desligu\p{L}*|quit\p{L}*|elimin\p{L}*|deshabilit\p{L}*|disable\p{L}*|turn off|switch off|stop\p{L}*|tat|ngung\p{L}*|отключ\p{L}*|выключ\p{L}*|off`, 'オフ|止め|やめ|消して|無効|消す');
const NEG = W(String.raw`no|nunca|sin|sem|not|non|ne|pas|jamais|nein|nicht|kein\p{L}*|nie|niente|nao|khong|без|нет|не|ни|never`, 'ない|なし|ません|無');
const TODAY = W(String.raw`hoy|today|aujourd hui|hoje|heute|oggi|сегодня|hom nay|今日|きょう`, '今日|きょう');
const COUNT = W(String.raw`cuantas?|cuantos?|quantas?|quantos?|how many|combien|wie viele|quante?|quanti|сколько|bao nhieu`, '何回|いくつ|何個|何度');
const EVERY = W(String.raw`cada|every|each|toutes? les|todas? las|todos los|alle|ogni|каждые?|каждый|moi|jede|jeden|chaque|a cada`, 'ごと|毎');
const HOUR = W(String.raw`horas?|hours?|heures?|stunden?|stunde|ore|ora|hora\p{L}*|час\p{L}*|gio`, '時間');
const MIN = W(String.raw`minut\p{L}*|min|mins|мин\p{L}*|phut\p{L}*`, '分');
const HALF = W(String.raw`media hora|half an hour|demi heure|halbe stunde|meia hora|mezz ora|mezzora|пол часа|nua gio`, '半時間');
const STRETCH = W(String.raw`estir\p{L}*|stretch\p{L}*|etir\p{L}*|along\p{L}*|esticar|растян\p{L}*|размя\p{L}*|разомн\p{L}*|gian\p{L}*|duoi\p{L}*|dehn\p{L}*|allung\p{L}*`, 'ストレッチ|伸ば');
const REMIND = W(String.raw`recuerd\p{L}*|recordatorio\p{L}*|remind\p{L}*|rappel\p{L}*|lembr\p{L}*|erinner\p{L}*|ricord\p{L}*|напомни\p{L}*|nhac\p{L}*|remember`, 'リマインド|思い出');
const NOW = W(String.raw`ahora|ya mismo|now|right now|maintenant|agora|jetzt|adesso|сейчас|bay gio|ngay|sofort`, '今すぐ|今から|今');
// a media pause («pausa la música ahora») is not a break
const MEDIA = W(String.raw`musica\p{L}*|music\p{L}*|video\p{L}*|film\p{L}*|peli\p{L}*|serie\p{L}*|youtube|spotify|netflix|cancion\p{L}*|song\p{L}*|musik\p{L}*|musique|canzone\p{L}*|музык\p{L}*|песн\p{L}*`, '音楽|動画');
// a request for one break now: «hazme una pausa ahora», «tómate una pausa», «prends une pause»: a verb or an article is needed,
// so a bare «pausa ahora» (pause the video now) is not a break
const ASK_ONE = W(String.raw`hazme|haz|dame|dime|toma|tomo|tomar|tomate|tomemos|hacer|hace|hagamos|take|give|make|mach|donne|prends|prendre|fais|faire|faz|fazer|fammi|fai|prendi|сделай|дай|возьми|una|un|une|eine|ein|uma|um|один|одну|mot`, '休憩して|休みたい|とって|取って|作って');
const NUM = /(?<!\d)(\d{1,3})(?!\d)/u;

/** Minutes said with «cada / every / toutes les…» (a number of minutes, or an hour, or half an hour); 0 when none. */
function everyMinutes(f) {
  if (!EVERY.test(f)) return 0;
  const d = Number(NUM.exec(f)?.[1] || 0);
  if (HALF.test(f) && !d) return 30;
  if (HOUR.test(f)) return d > 0 ? d * 60 : 60;
  if (MIN.test(f) && d > 0) return d;
  return 0;
}

/**
 * What she understood about the breaks, or null when the sentence is not about them (or any of the other features).
 * lang is accepted for the same shape as the other words files; the words are understood in all 9 languages.
 */
export function parse(text, lang = 'es') { // eslint-disable-line no-unused-vars
  const f0 = norm(text);
  if (!f0 || f0.split(' ').length > 30) return null;
  const f = f0.replace(ADJ_AFTER, '$1');
  if (MEDIA.test(f) && !REMIND.test(f)) return null; // «pausa la música», «quita la pausa de la serie»: media, not breaks
  if (REMIND.test(f)) {
    // «recuérdame estirarme cada hora» is the only reminder she takes; any other «recuérdame…» stays with the reminders
    const ev = everyMinutes(f);
    return STRETCH.test(f) && ev > 0 ? { kind: 'on', everyMin: clampEvery(ev) } : null;
  }
  if (!BREAK.test(f)) return null;
  if (OFF.test(f)) return { kind: 'off' };
  if (NEG.test(f) && TODAY.test(f)) return { kind: 'skipToday' };
  if (COUNT.test(f)) return { kind: 'count' };
  const ev = everyMinutes(f);
  if (ev > 0) return { kind: 'interval', everyMin: clampEvery(ev) };
  if (ACTIVATE.test(f)) return { kind: 'on' };
  if (SINGLE.test(f) && NOW.test(f) && ASK_ONE.test(f)) return { kind: 'now' };
  return null;
}

// ---------- the answers to a showing notice (by voice): exact phrases, in her 9 languages ----------
const DONE = new Set(['ya estire', 'ya me estire', 'ya', 'listo', 'hecho', 'ya bebi', 'ya me levante', 'ya camine',
  'done', 'did it', 'i did it', 'stretched', 'i stretched', 'ok done', 'fait', 'c est fait', 'j ai fait',
  'feito', 'ja fiz', 'pronto', 'готово', 'сделала', 'сделал', 'уже', 'erledigt', 'fertig', 'habe ich gemacht',
  'fatto', 'ho fatto', 'xong', 'roi', 'できた', 'やった', '終わった'].map(norm));
const LATER = new Set(['luego', 'despues', 'mas tarde', 'en 10 minutos', 'ahora no', 'later', 'in 10 minutes', 'not now',
  'plus tard', 'tout a l heure', 'depois', 'mais tarde', 'daqui a pouco', 'позже', 'потом', 'не сейчас',
  'spater', 'nachher', 'nicht jetzt', 'dopo', 'piu tardi', 'non ora', 'lat nua', 'sau', 'de lat', 'あとで', '後で', 'のちほど'].map(norm));
const SKIP = new Set(['hoy no', 'no hoy', 'hoy no mas', 'paso', 'skip', 'not today', 'skip today', 'pas aujourd hui',
  'aujourd hui non', 'hoje nao', 'nao hoje', 'сегодня нет', 'не сегодня', 'heute nicht', 'heute nicht mehr',
  'oggi no', 'non oggi', 'hom nay khong', 'khong hom nay', '今日はいい', '今日はやめる', '今日はなし'].map(norm));

/** A one-word or short answer to the notice on screen: 'done', 'later', 'skip', or null (anything else). */
export function answerPending(text) {
  const f = norm(text);
  if (!f) return null;
  if (DONE.has(f)) return 'done';
  if (LATER.has(f)) return 'later';
  if (SKIP.has(f)) return 'skip';
  return null;
}

// ---------- her lines (Spanish is the reference; {n}, {from}, {to}, {done}, {later}, {skipped} are filled in) ----------
const T = {
  es: { on: 'Pausas activas encendidas. Te aviso cada {n} min entre las {from} y las {to}.', explain: 'Pausas activas: cada rato te pido estirarte, beber agua, descansar la vista o caminar un poco. Solo recuerdo y cuento, no es un dispositivo médico. Ya quedó: cada {n} min, de {from} a {to}.', off: 'Listo, pausas activas apagadas.', interval: 'Pausas activas cada {n} minutos. Ya quedó.', skipToday: 'Vale, hoy no más pausas. Mañana volvemos.', count: 'Hoy: {done} hechas, {later} pospuestas, {skipped} saltadas.', praise: ['¡Así se hace, choom!', 'Anotado. Buena pausa.', 'Hecho. Un poquito menos de sentadera.'], later: 'Vale, te lo recuerdo en 10 minutos.', skipped: 'Vale, la dejamos para otro rato.', noKinds: 'No tengo ninguna pausa elegida. Marca alguna en Pausas activas.', notOn: 'Las pausas están apagadas. Di «activa las pausas activas» para encenderlas.', now: 'Ahí va tu pausa. ¡Venga, choom!', badWindow: 'La franja de horas está mal: «desde» tiene que ser antes que «hasta». Ajústala en Pausas activas.' },
  en: { on: 'Active breaks are on. I’ll nudge you every {n} min between {from} and {to}.', explain: 'Active breaks: now and then I ask you to stretch, drink water, rest your eyes or take a short walk. I only remind and count, it is not a medical device. On now: every {n} min, {from} to {to}.', off: 'Okay, active breaks are off.', interval: 'Active breaks every {n} minutes. Done.', skipToday: 'Okay, no more breaks today. We’ll go on tomorrow.', count: 'Today: {done} done, {later} postponed, {skipped} skipped.', praise: ['Nice one, choom!', 'Logged. Good break.', 'Done. Good break, choom.'], later: 'Okay, I’ll remind you in 10 minutes.', skipped: 'Okay, we’ll leave it for another time.', noKinds: 'No break types are picked. Choose some on the active breaks page.', notOn: 'Breaks are off. Say “turn on the active breaks” to start them.', now: 'Here’s your break. Go on, choom!', badWindow: 'The time window is wrong: “from” has to be before “to”. Fix it on the active breaks page.' },
  fr: { on: 'Pauses actives activées. Je te préviens toutes les {n} min entre {from} et {to}.', explain: 'Pauses actives : de temps en temps je te propose de t’étirer, boire un verre d’eau, reposer tes yeux ou marcher un peu. Je rappelle et je compte, ce n’est pas un dispositif médical. Activé : toutes les {n} min, de {from} à {to}.', off: 'C’est noté, pauses actives désactivées.', interval: 'Pauses actives toutes les {n} minutes. C’est fait.', skipToday: 'D’accord, plus de pauses aujourd’hui. On reprend demain.', count: 'Aujourd’hui : {done} faites, {later} reportées, {skipped} sautées.', praise: ['Bien joué, choom !', 'Noté. Belle pause.', 'Voilà, pause faite. Bien joué.'], later: 'D’accord, je te le rappelle dans 10 minutes.', skipped: 'D’accord, on laisse pour plus tard.', noKinds: 'Aucun type de pause choisi. Coche-en sur la page des pauses actives.', notOn: 'Les pauses sont désactivées. Dis « active les pauses actives » pour les lancer.', now: 'Voilà ta pause. Allez, choom !', badWindow: 'La plage horaire est fausse : « de » doit être avant « à ». Corrige-la sur la page des pauses actives.' },
  pt: { on: 'Pausas ativas ligadas. Aviso a cada {n} min entre {from} e {to}.', explain: 'Pausas ativas: de vez em quando peço para você alongar, beber água, descansar a vista ou dar uma volta. Só lembro e conto, não é um dispositivo médico. Ligado: a cada {n} min, de {from} a {to}.', off: 'Pronto, pausas ativas desligadas.', interval: 'Pausas ativas a cada {n} minutos. Pronto.', skipToday: 'Certo, hoje não tem mais pausas. Amanhã a gente volta.', count: 'Hoje: {done} feitas, {later} adiadas, {skipped} puladas.', praise: ['Isso aí, choom!', 'Anotado. Boa pausa.', 'Feito. Boa, choom.'], later: 'Certo, eu lembro você em 10 minutos.', skipped: 'Certo, deixamos para outra hora.', noKinds: 'Nenhum tipo de pausa escolhido. Marque alguns na página de pausas ativas.', notOn: 'As pausas estão desligadas. Diga «ativa as pausas ativas» para ligar.', now: 'Aí está sua pausa. Vai, choom!', badWindow: 'A faixa de horas está errada: «de» tem que ser antes de «até». Ajuste na página de pausas ativas.' },
  ru: { on: 'Активные паузы включены. Буду напоминать каждые {n} мин с {from} до {to}.', explain: 'Активные паузы: время от времени я предлагаю размяться, выпить воды, дать отдых глазам или немного пройтись. Я только напоминаю и считаю, это не медицинское устройство. Сейчас включено: каждые {n} мин, с {from} до {to}.', off: 'Хорошо, активные паузы выключены.', interval: 'Активные паузы каждые {n} минут. Готово.', skipToday: 'Хорошо, сегодня больше без пауз. Завтра продолжим.', count: 'Сегодня: сделано {done}, отложено {later}, пропущено {skipped}.', praise: ['Так держать, choom!', 'Записала. Хорошая пауза.', 'Готово. Молодец, choom.'], later: 'Хорошо, напомню через 10 минут.', skipped: 'Хорошо, оставим на другой раз.', noKinds: 'Не выбрано ни одной паузы. Отметь их на странице активных пауз.', notOn: 'Паузы выключены. Скажи «включи активные паузы», чтобы начать.', now: 'Вот твоя пауза. Давай, choom!', badWindow: 'Время задано неверно: «с» должно быть раньше «до». Поправь на странице активных пауз.' },
  vi: { on: 'Đã bật nghỉ giải lao. Mình nhắc mỗi {n} phút từ {from} đến {to}.', explain: 'Nghỉ giải lao: thỉnh thoảng mình rủ bạn duỗi người, uống nước, nghỉ mắt hoặc đi bộ một chút. Mình chỉ nhắc và đếm thôi, không phải thiết bị y tế. Đang bật: mỗi {n} phút, từ {from} đến {to}.', off: 'Xong, đã tắt nghỉ giải lao.', interval: 'Nghỉ giải lao mỗi {n} phút. Xong.', skipToday: 'Được, hôm nay thôi không nghỉ nữa. Mai mình làm tiếp nhé.', count: 'Hôm nay: xong {done}, hoãn {later}, bỏ qua {skipped}.', praise: ['Giỏi lắm, choom!', 'Đã ghi. Nghỉ hay đấy.', 'Xong rồi. Giỏi, choom.'], later: 'Được, mình nhắc lại sau 10 phút.', skipped: 'Được, để lúc khác nhé.', noKinds: 'Chưa chọn kiểu nghỉ nào. Chọn vài kiểu ở trang nghỉ giải lao nhé.', notOn: 'Nghỉ giải lao đang tắt. Nói «bật nghỉ giải lao» để bắt đầu.', now: 'Nghỉ đây nhé. Đi nào, choom!', badWindow: 'Khoảng giờ bị sai: «từ» phải trước «đến». Sửa ở trang nghỉ giải lao nhé.' },
  ja: { on: '休憩のお知らせをオンにしたよ。{from}から{to}まで、{n}分ごとにお知らせするね。', explain: '休憩のお知らせ：ときどき、ストレッチ・水分補給・目を休める・ちょっと歩く、のどれかを提案するよ。お知らせと記録だけで、医療機器ではないよ。今オン：{from}〜{to}、{n}分ごと。', off: 'わかった、休憩のお知らせをオフにしたよ。', interval: '{n}分ごとに休憩のお知らせをするね。', skipToday: 'わかった、今日はもう休憩のお知らせはなしにするね。また明日だね。', count: '今日：達成{done}、あとで{later}、スキップ{skipped}。', praise: ['やったね、choom！', '記録したよ。いい休憩だね。', 'お疲れさま、choom。'], later: 'わかった、10分後にまた知らせるね。', skipped: 'わかった、また今度にしよう。', noKinds: '休憩の種類が選ばれていないよ。休憩の設定ページで選んでね。', notOn: '休憩のお知らせはオフだよ。「休憩をオンにして」と言ってね。', now: 'はい、休憩だよ。いってらっしゃい、choom！', badWindow: '時間帯がおかしいよ：「開始」は「終了」より前にしてね。休憩の設定ページで直してね。' },
  de: { on: 'Aktive Pausen sind an. Ich erinnere dich alle {n} Min zwischen {from} und {to}.', explain: 'Aktive Pausen: ab und zu schlage ich vor, sich zu dehnen, ein Glas Wasser zu trinken, die Augen zu entspannen oder kurz zu gehen. Ich erinnere und zähle nur, das ist kein Medizinprodukt. Jetzt an: alle {n} Min, {from} bis {to}.', off: 'Okay, aktive Pausen sind aus.', interval: 'Aktive Pausen alle {n} Minuten. Erledigt.', skipToday: 'Okay, heute keine Pausen mehr. Morgen geht’s weiter.', count: 'Heute: {done} erledigt, {later} verschoben, {skipped} übersprungen.', praise: ['Stark, choom!', 'Notiert. Gute Pause.', 'Fertig. Gut gemacht, choom.'], later: 'Okay, ich erinnere dich in 10 Minuten.', skipped: 'Okay, wir lassen es für später.', noKinds: 'Keine Pausenarten gewählt. Wähl ein paar auf der Seite für aktive Pausen.', notOn: 'Pausen sind aus. Sag „Aktiviere die aktiven Pausen“, um sie zu starten.', now: 'Hier ist deine Pause. Los, choom!', badWindow: 'Das Zeitfenster stimmt nicht: „von“ muss vor „bis“ liegen. Korrigiere es auf der Seite für aktive Pausen.' },
  it: { on: 'Pause attive accese. Ti avviso ogni {n} min tra le {from} e le {to}.', explain: 'Pause attive: ogni tanto ti propongo di allungarti, bere un bicchiere d’acqua, riposare gli occhi o fare due passi. Ricordo e conto soltanto, non è un dispositivo medico. Ora accese: ogni {n} min, dalle {from} alle {to}.', off: 'Fatto, pause attive spente.', interval: 'Pause attive ogni {n} minuti. Fatto.', skipToday: 'Va bene, niente più pause per oggi. Domani riprendiamo.', count: 'Oggi: {done} fatte, {later} rimandate, {skipped} saltate.', praise: ['Così si fa, choom!', 'Segnato. Bella pausa.', 'Fatto. Bravo, choom.'], later: 'Va bene, te lo ricordo tra 10 minuti.', skipped: 'Va bene, la lasciamo per un’altra volta.', noKinds: 'Nessun tipo di pausa scelto. Sceglierne qualcuno nella pagina delle pause attive.', notOn: 'Le pause sono spente. Di’ «attiva le pause attive» per accenderle.', now: 'Ecco la tua pausa. Dai, choom!', badWindow: 'La fascia oraria non va: «dalle» deve venire prima di «alle». Correggila nella pagina delle pause attive.' },
};
/** Her words in a language (Spanish when it is not one of the 9). */
export function words(lang) {
  return T[String(lang ?? 'es').slice(0, 2).toLowerCase()] || T.es;
}
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');
const pickOf = (list, pick) => (typeof pick === 'number' ? list[((Math.floor(pick) % list.length) + list.length) % list.length] : list[0]);

export function lineOn(lang, { n, from, to }) {
  return fill(words(lang).on, { n, from, to });
}
export function lineExplain(lang, { n, from, to }) {
  return fill(words(lang).explain, { n, from, to });
}
export function lineOff(lang) {
  return words(lang).off;
}
export function lineInterval(lang, n) {
  return fill(words(lang).interval, { n });
}
export function lineSkipToday(lang) {
  return words(lang).skipToday;
}
export function lineCount(lang, c) {
  return fill(words(lang).count, { done: c?.done || 0, later: c?.later || 0, skipped: c?.skipped || 0 });
}
/** A short praise after «done»; pick (0..2) chooses the variant. */
export function linePraise(lang, pick = 0) {
  return pickOf(words(lang).praise, pick);
}
export function lineLater(lang) {
  return words(lang).later;
}
export function lineSkipped(lang) {
  return words(lang).skipped;
}
export function lineNoKinds(lang) {
  return words(lang).noKinds;
}
export function lineNotOn(lang) {
  return words(lang).notOn;
}
/** The answer to «hazme una pausa ahora» (the notice itself shows the break). */
export function lineNow(lang) {
  return words(lang).now;
}
/** A time window that does not run (from is not before to). */
export function lineBadWindow(lang) {
  return words(lang).badWindow;
}

/** The three buttons of the notice (done, later, skip) in her language. */
export const LABEL = {
  es: { done: 'Listo', later: 'En 10 min', skip: 'Hoy no' },
  en: { done: 'Done', later: 'In 10 min', skip: 'Not today' },
  fr: { done: 'Fait', later: 'Dans 10 min', skip: 'Pas aujourd’hui' },
  pt: { done: 'Feito', later: 'Em 10 min', skip: 'Hoje não' },
  ru: { done: 'Готово', later: 'Через 10 мин', skip: 'Не сегодня' },
  vi: { done: 'Xong', later: 'Sau 10 phút', skip: 'Hôm nay thôi' },
  ja: { done: 'できた', later: '10分後', skip: '今日はいい' },
  de: { done: 'Erledigt', later: 'In 10 Min', skip: 'Heute nicht' },
  it: { done: 'Fatto', later: 'Tra 10 min', skip: 'Oggi no' },
};
