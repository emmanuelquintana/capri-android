// Medicinas (1.18): her words for your medicines, understood HERE with patterns (never the AI), in the 9 languages.
// «agrega mi medicina Losartán a las 8 y a las 20», «cada 8 horas desde las 7», «tomé mi pastilla», «me quedan 20 pastillas de X»,
// «compré 30», «mis medicinas», «borra la medicina X», «deshaz la última toma»… whatever the language, the language only picks
// the words she answers with. Pure, no window, so it runs in Node too (tools/tests/meds-words.test.mjs). Capri only REMINDS and
// COUNTS: she never says which dose to take, never «take double», never judges a medicine. Habits (habits-words.js) and reminders
// keep their own words: «tomé un vaso de agua» is a habit, «recuérdame tomar…» a reminder, «pon una alarma» the clock.
//   parse(text, meds, lang):   null | { kind:'add', name, dose, per, times:[{h,m}], days, stock }
//                                   | { kind:'took', id, name } | { kind:'skipped', id, name } | { kind:'list' }
//                                   | { kind:'stock', mode:'set'|'buy', n, id, name } | { kind:'stockAsk', id, name }
//                                   | { kind:'delete', id, name } | { kind:'undo', id, name }   (id null: not named, meds.js decides)
//   words(lang), clockText(lang, h, m), dayName(key, lang)
//   the lines: lineAdded / lineTook / lineAgain / lineAgainYes / lineAgainNo / lineSkipped / lineWhich / lineNoneDue / lineStockSet /
//   lineStockBuy / lineStockAsk / lineStockUnknown / lineList / lineListEmpty / lineDeleteAsk / lineDeleted / lineKept / lineUndo /
//   lineUndoNone / lineNotFound / lineMax / lineExists / lineRefill / lineRefillZero (each takes the values it needs)

import { MAX_NAME, MAX_MEDS, MAX_TIMES, timesEvery } from './meds-core.js';
import { parse as habitParse } from './habits-words.js';

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };
const CONNECT = { es: 'y', en: 'and', fr: 'et', pt: 'e', ru: 'и', vi: 'và', ja: '、', de: 'und', it: 'e' };

// ---------- the words, as the recognizer writes them: accents and capitals folded (Latin, Cyrillic, Vietnamese) ----------
export const fold = (raw) =>
  Array.from(String(raw ?? ''), (c) => {
    const base = /[\u0000-\u024F\u0400-\u04FF\u1E00-\u1EFF]/u.test(c) ? c.normalize('NFD')[0] : c;
    const low = base.toLowerCase();
    return low.length === base.length ? low : base;
  }).join('').replace(/[’`´]/g, "'");

// punctuation becomes spaces, but a time keeps its colon and «a.m.» / «p.m.» become «am» / «pm»
const tidy = (raw) => String(raw ?? '')
  .replace(/(^|\s)([ap])\.\s?m\./giu, '$1$2m')
  .replace(/[¿?¡!,;:«»“”"()「」『』、。！？（）.]/gu, (c) => (c === ':' ? ':' : ' '))
  .replace(/\s+/gu, ' ')
  .trim();
const nameKey = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clip = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

// a word in any of the 9 languages, with word edges; Japanese has no spaces, so its words are matched anywhere
const RX = (latin, jp = '') => new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${jp ? `|${jp}` : ''}`, 'iu');

const MEDW = RX(String.raw`medicin\p{L}*|medicament\p{L}*|medikament\p{L}*|medizin\p{L}*|medicine\p{L}*|medication\p{L}*|medicinal\p{L}*|pastill\p{L}*|pildor\p{L}*|pilul\p{L}*|pilule\p{L}*|pill\p{L}*|tablet\p{L}*|comprimid\p{L}*|remedi\p{L}*|capsul\p{L}*|pastigli\p{L}*|pillol\p{L}*|lekarstv\p{L}*|лекарств\p{L}*|таблет\p{L}*|thuoc\p{L}*|vien`, '薬|錠|くすり|カプセル');
const ADD_V = RX(String.raw`agreg\p{L}*|anot\p{L}*|crea|crear|creame|anade|anadir|anadi\p{L}*|registr\p{L}*|guard\p{L}*|pon|poner|pone|mete|ajout\p{L}*|enregistr\p{L}*|crie|criar|adicion\p{L}*|erstell\p{L}*|anleg\p{L}*|hinzufug\p{L}*|fuge|fuege|aggiung\p{L}*|annot\p{L}*|добав\p{L}*|созда\p{L}*|запиш\p{L}*|them|tao|ghi|add|create|record|save|put|nouvelle?|nouveau|neue|nuevo|nueva|novo|nova|nuovo|nuova|новая|новую|новое|nouvel`, '追加|作って|作成|登録|記録|入れ');
const TOOK_V = RX(String.raw`tome|tomei|tomo|tomad[oa]\p{L}*|tomou|tomaram|took|taken|pris|prise|prend\p{L}*|nahm|genommen|nehme|preso|presa|presi|prese|prendi|uong|принял\p{L}*|приняла|выпил\p{L}*|выпила|bu`, '飲んだ|飲みました|服用|飲んで');
const NEG = RX(String.raw`no|nunca|jamas|non|never|not|pas|jamais|nao|nicht|nie|kein|ne|не|ни|khong|chua`, 'ない|なかった|ません|てない');
const SKIP_V = RX(String.raw`salte|saltar|saltarme|salt\p{L}*|olvid\p{L}*|skip\p{L}*|skipp\p{L}*|forgot|forgotten|missed|oubli\p{L}*|saut\p{L}*|vergess\p{L}*|ausgelassen|dimentic\p{L}*|esquec\p{L}*|saltei|пропуст\p{L}*|забы\p{L}*|quen|bo qua`, '忘れ|スキップ|飲み忘れ');
const STOCK_SRC = String.raw`pastill\p{L}*|pildor\p{L}*|pilul\p{L}*|pill\p{L}*|tablet\p{L}*|comprimid\p{L}*|capsul\p{L}*|pilule\p{L}*|pastiglie|pillole|tabletten|kapsel\p{L}*|таблет\p{L}*|капсул\p{L}*|vien|cap`;
const STOCK = RX(STOCK_SRC, '錠|粒|カプセル|個');
const PER_SRC = String.raw`cada vez|cada toma|cada dosis|a la vez|a cada toma|a chaque fois|chaque fois|par prise|each time|at a time|per dose|jedes mal|ogni volta|каждый раз|за раз|moi lan`;
const PERNUM = new RegExp(`(?<![\\d:.,])(\\d{1,2})\\s*(?:${STOCK_SRC})\\s*(?:${PER_SRC}|毎回)`, 'iu');
const NUMUNIT = new RegExp(`(?<![\\d:.,])(\\d{1,3})\\s*(?:${STOCK_SRC}|錠|粒|カプセル|個)`, 'giu');
const SET_V = RX(String.raw`quedan|queda|quedo|tengo|tenia|tenho|restam|restan|restano|rimangono|rimane|rest\p{L}*|left|remain\p{L}*|reste|restent|ubrig\p{L}*|bleib\p{L}*|осталос\p{L}*|остал\p{L}*|con lai|con|habe|noch`, '残り|のこり|あと');
const BUY_V = RX(String.raw`compr(?:e|ei|o|a|ar|ado|amos|aron|aste|ato|ai)|achet\p{L}*|kauf\p{L}*|gekauf\p{L}*|acquist\p{L}*|bought|buy|buying|купил\p{L}*|покуп\p{L}*|mua|購入|買った|買い`, '買う|買っ');
const QUANT = RX(String.raw`cuant\p{L}*|how many|how much|combien|quant|quante|wie viel\p{L}*|wieviel\p{L}*|сколько|bao nhieu|bao nhiu`, 'いくつ|何個|何錠|何粒|何');
const LIST_POSS = RX(String.raw`mis|mi|my|mes|meine|meinen|meiner|mie|mio|miei|mei|meus|minha|minhas|мои|моя|мой|mine|mon|ma|của tôi|cua toi|của mình|cua minh`, '私の|僕の');
const QWH = RX(String.raw`que|cual|cuales|what|which|quel|quelle|quels|quelles|welche|welcher|welches|quale|quali|что|какие|какой|какая|gi|nao`, 'どの|どれ|何');
const DEL_V = RX(String.raw`borr\p{L}*|elimin\p{L}*|quit\p{L}*|delet\p{L}*|remov\p{L}*|supprim\p{L}*|enlev\p{L}*|efface\p{L}*|losch\p{L}*|entfern\p{L}*|cancel\p{L}*|rimuov\p{L}*|удал\p{L}*|убер\p{L}*|xoa\p{L}*`, '削除|消して|消す|消せ');
const UNDO_V = RX(String.raw`deshaz\p{L}*|deshac\p{L}*|desfaz\p{L}*|undo|undid|annul\p{L}*|annuler|rückgängig|ruckgangig|отмен\p{L}*|hoan tac|hoan lai|me equivoq\p{L}*|equivoq\p{L}*|me enganei|sbagliat\p{L}*|ошиб\p{L}*|mistake`, '取り消|取消|元に戻|間違');
const TOMA = RX(String.raw`toma|tomas|tomada|dosis|dose|doses|dosi|prise|presa|lieu|liều`, '服用|回');
const ALARM = RX(String.raw`alarm\p{L}*|despertador\p{L}*|temporizador\p{L}*|cronometro|timer|timers|stopwatch|minuterie|reveil\p{L}*|chronometre|wecker|sveglia\p{L}*|будильник\p{L}*|таймер\p{L}*|секундомер\p{L}*|bao thuc|hen gio|alarme`, 'アラーム|タイマー|目覚まし');
const CAL = RX(String.raw`agenda|agendas|cita|citas|evento|eventos|calendar\p{L}*|reunion\p{L}*|meeting\p{L}*|appointment\p{L}*|appt|rendez-vous|rendez|termin|appunt\p{L}*|compromis\p{L}*|lich|встреч\p{L}*|rdv|event\p{L}*|lich`, '予定|アジェンダ');
const REMIND = RX(String.raw`recuerd\p{L}*|recordator\p{L}*|recordatorio\p{L}*|recordar|remind\p{L}*|rappel\p{L}*|lembr\p{L}*|erinner\p{L}*|erinnerung\p{L}*|ricord\p{L}*|напомн\p{L}*|nhac\p{L}*|nhắc`, 'リマインド|リマインダー|思い出');
const EVERY_DAY = RX(String.raw`todos los dias|cada dia|diario|diariamente|every day|daily|tous les jours|chaque jour|quotidien\p{L}*|taglich|taeglich|tutti i giorni|ogni giorno|todos os dias|каждый день|ежедневно|moi ngay|hang ngay`, '毎日');
const WEEKEND = RX(String.raw`fin de semana|fines de semana|weekends?|wochenende\p{L}*|fine settimana|fim de semana|cuoi tuan|week ends?|fin de semaine|выходн\p{L}*`, '週末');
const CADA = new RegExp(`(?<![\\p{L}])(?:cada|every|alle|ogni|toutes? les|tous les|jede[rns]?|каждые|mỗi|moi|毎)\\s+(\\d{1,2})\\s*(?:horas?|hours?|heures?|std|stunden?|stunde|ore|ora|часа?|часов|gio|時間|h)(?![\\p{L}])`, 'iu');
const FROM = new RegExp(`(?<![\\p{L}])(?:desde las|desde la|desde|from|a partir de|ab|dalle|dal|depuis|von|с|от|从|từ|kara|から|vanaf)\\s+(\\d{1,2})(?:[:h](\\d{2}))?(?!\\d)`, 'iu');
// «a las 8», «at 8», «um 8», «à 8», «в 8», «lúc 8», «8時», with am/pm and «y media»
const TIME_RE = new RegExp(`(?<![\\p{L}\\d])(?:a las|a la|a|as|at|um|ab|alle|ore|luc|vao|в|во|kl)\\s+(\\d{1,2})(?:[:h](\\d{2}))?(?!\\d)(?:\\s*(am|pm|hs|h|uhr|часов|ч|de la manana|de la tarde|de la noche|da sera|sera|tarde|noche))?(?![\\p{L}])(\\s+y media)?`, 'giu');
const JP_TIME = /(\d{1,2})時(半)?/gu;
const CONT_RE = new RegExp(`(?<![\\p{L}\\d])(?:y|et|and|und|e|и|và|or)\\s+(a las|a la|a|as|at|um|à|alle|в|ore)?\\s*(\\d{1,2})(?:[:h](\\d{2}))?(?!\\d)\\s*(am|pm|hs|h|uhr|часов)?(?![\\p{L}])`, 'giu');
/** 12-hour suffixes to 24 h: «8 pm» → 20, «12 am» → 0; a plain hour is kept. */
const to24 = (h, suffix) => (suffix === 'pm' && h < 12 ? h + 12 : suffix === 'am' && h === 12 ? 0 : h);
const PM_WORDS = new Set(['pm', 'tarde', 'noche', 'de la tarde', 'de la noche', 'da sera', 'sera', 'noche', 'часов', 'ч']);
const DAYS = [
  RX(String.raw`domingos?|sundays?|dimanches?|sonntags?|domenica|domeniche|воскресень\p{L}*|воскресен\p{L}*`, '日曜'),
  RX(String.raw`lunes|mondays?|lundis?|montags?|luned[iì]|понедельник\p{L}*`, '月曜'),
  RX(String.raw`martes|tuesdays?|mardis?|terca|tercas|dienstags?|marted[iì]|вторник\p{L}*`, '火曜'),
  RX(String.raw`miercoles|wednesdays?|mercredis?|quarta|quartas|mittwochs?|mercoled[iì]|сред[аеуы]\p{L}*`, '水曜'),
  RX(String.raw`jueves|thursdays?|jeudis?|quinta|quintas|donnerstags?|gioved[iì]|четверг\p{L}*`, '木曜'),
  RX(String.raw`viernes|fridays?|vendredis?|sexta|sextas|freitags?|venerd[iì]|пятниц\p{L}*`, '金曜'),
  RX(String.raw`sabados?|saturdays?|samedis?|samstags?|sonnabends?|sabato|суббот\p{L}*`, '土曜'),
];
const ANY_DAY = new RegExp(DAYS.map((r) => r.source).join('|'), 'iu');
const RANGE_BETWEEN = /^(a|to|al|bis|au|до|den|から|-|à|und|a)$/u;
const LEAD = new Set(['mi', 'mis', 'la', 'el', 'los', 'las', 'my', 'the', 'a', 'an', 'un', 'una', 'de', 'del', 'le', 'les', 'der', 'die', 'das',
  'ein', 'eine', 'mon', 'ma', 'mes', 'il', 'lo', 'gli', 'o', 'os', 'as', 'meu', 'minha', 'mein', 'meine', 'di', 'della', 'dei', 'da', 'von', 'of',
  'para', 'pour', 'fur', 'для', 'của', 'cua', 'd']);
const STOP = new Set(['a', 'al', 'cada', 'desde', 'de', 'tengo', 'con', 'every', 'at', 'from', 'um', 'chaque', 'tous', 'alle', 'ogni', 'ab',
  'dal', 'y', 'and', 'und', 'et', 'e', 'mit', 'avec', 'и', 'va', 'tomar', 'tome', 'todos', 'todas', 'each', 'jeden', 'jede', 'manana', 'tarde',
  'noche', 'morning', 'evening', 'matin', 'soir', 'sera', 'por', 'per', 'para', 'pour', 'hora', 'horas', 'hour', 'hours', 'uhr', 'en', 'in',
  'me', 'quedan', 'queda', 'te', 'hay', 'left', 'reste']);

// ---------- her words, per language (the lines she says) ----------
const T = {
  es: { added: '{name}, a las {times}. Te lo recuerdo.', took: 'Anotado: {name}, {time}.', again: '¿Ya lo habías anotado? ¿La anoto otra vez?', againYes: 'Listo, anotada otra vez.', againNo: 'Vale, no la anoto.',
    skipped: 'Anotado: no te la tomaste ({name}). Sin drama. Si tienes dudas, consulta a tu médico o farmacia.', which: '¿Cuál? Tienes: {names}. Dime el nombre.',
    noneDue: 'Ahorita no te toca ninguna medicina.', stockSet: 'Anotado: te quedan {n} de {name}.', stockBuy: 'Sumé {n} a {name}: ahora tienes {total}.',
    stockAsk: 'Te quedan {n} de {name}, unos {days} días; mejor comprar antes del {day}.', stockUnknown: 'No llevo la cuenta de {name}. Dime cuántas te quedan.',
    list: 'Hoy llevas {done} de {total}. {details}', listEmpty: 'Aún no tienes medicinas. Di: «agrega mi medicina X a las 8».', deleteAsk: '¿Borro «{name}»? Di sí o no.',
    deleted: 'Listo, borré «{name}».', kept: 'Vale, la dejo como está.', undo: 'Deshice la última toma de «{name}».', undoNone: 'No hay ninguna toma que deshacer.',
    notFound: 'No encuentro ninguna medicina «{name}».', max: 'Ya tienes {n} medicinas, el máximo. Borra una para agregar otra.', exists: 'Ya tienes «{name}».',
    refill: 'Te quedan ~{n} días de {name}. Conviene comprar más.', refillZero: 'Se te acabaron las de {name}. Cuando puedas, consíguelas.', open: 'Abrir', later: 'Después',
    none: 'Ninguna', noTime: 'Dime a qué hora la tomas, por ejemplo «a las 8».' },
  en: { added: '{name}, at {times}. I’ll remind you.', took: 'Logged: {name}, {time}.', again: 'Didn’t you already log it? Should I log it again?', againYes: 'Done, logged again.', againNo: 'Okay, I won’t log it.',
    skipped: 'Logged: you didn’t take it ({name}). No drama. If you have doubts, ask your doctor or pharmacist.', which: 'Which one? You have: {names}. Tell me the name.',
    noneDue: 'Nothing is due for you right now.', stockSet: 'Logged: {n} left of {name}.', stockBuy: 'Added {n} to {name}: you have {total} now.',
    stockAsk: '{n} of {name} left, about {days} days; better buy before {day}.', stockUnknown: 'I’m not counting {name}. Tell me how many you have left.',
    list: 'Today: {done} of {total}. {details}', listEmpty: 'No medicines yet. Say: “add my medicine X at 8”.', deleteAsk: 'Delete “{name}”? Say yes or no.',
    deleted: 'Done, I deleted “{name}”.', kept: 'Okay, I’ll keep it as it is.', undo: 'I undid the last dose of “{name}”.', undoNone: 'There’s no dose to undo.',
    notFound: 'I can’t find a medicine called “{name}”.', max: 'You have {n} medicines, the maximum. Delete one to add another.', exists: 'You already have “{name}”.',
    refill: 'About {n} days left of {name}. Time to buy more.', refillZero: 'You’re out of {name}. Get more when you can.', open: 'Open', later: 'Later',
    none: 'None', noTime: 'Tell me what time you take it, for example “at 8”.' },
  fr: { added: '{name}, à {times}. Je te le rappellerai.', took: 'Noté : {name}, {time}.', again: 'Tu ne l’avais pas déjà noté ? Je le note encore ?', againYes: 'C’est fait, noté encore.', againNo: 'D’accord, je ne le note pas.',
    skipped: 'Noté : tu ne l’as pas prise ({name}). Pas de drame. Si tu as un doute, demande à ton médecin ou à ton pharmacien.', which: 'Laquelle ? Tu as : {names}. Dis-moi le nom.',
    noneDue: 'Rien n’est prévu pour toi maintenant.', stockSet: 'Noté : il t’en reste {n} de {name}.', stockBuy: 'J’ai ajouté {n} à {name} : tu en as {total} maintenant.',
    stockAsk: 'Il te reste {n} de {name}, environ {days} jours ; mieux vaut acheter avant {day}.', stockUnknown: 'Je ne compte pas {name}. Dis-moi combien il t’en reste.',
    list: 'Aujourd’hui : {done} sur {total}. {details}', listEmpty: 'Pas encore de médicaments. Dis : « ajoute mon médicament X à 8 h ».', deleteAsk: 'Je supprime « {name} » ? Dis oui ou non.',
    deleted: 'C’est fait, j’ai supprimé « {name} ».', kept: 'D’accord, je la garde comme elle est.', undo: 'J’ai annulé la dernière prise de « {name} ».', undoNone: 'Il n’y a aucune prise à annuler.',
    notFound: 'Je ne trouve aucun médicament « {name} ».', max: 'Tu as {n} médicaments, le maximum. Supprimes-en un pour en ajouter un autre.', exists: 'Tu as déjà « {name} ».',
    refill: 'Il te reste environ {n} jours de {name}. Il faut en racheter.', refillZero: 'Il ne te reste plus de {name}. Rachète-en quand tu peux.', open: 'Ouvrir', later: 'Plus tard',
    none: 'Aucun', noTime: 'Dis-moi à quelle heure tu la prends, par exemple « à 8 h ».' },
  pt: { added: '{name}, às {times}. Eu te lembro.', took: 'Anotado: {name}, {time}.', again: 'Você não tinha anotado já? Anoto de novo?', againYes: 'Pronto, anotei de novo.', againNo: 'Certo, não anoto.',
    skipped: 'Anotado: você não tomou ({name}). Sem drama. Se tiver dúvidas, consulte seu médico ou farmacêutico.', which: 'Qual? Você tem: {names}. Diga o nome.',
    noneDue: 'Agora não tem nenhum remédio para tomar.', stockSet: 'Anotado: restam {n} de {name}.', stockBuy: 'Somei {n} a {name}: agora são {total}.',
    stockAsk: 'Restam {n} de {name}, uns {days} dias; melhor comprar antes de {day}.', stockUnknown: 'Não estou contando {name}. Diga quantos restam.',
    list: 'Hoje: {done} de {total}. {details}', listEmpty: 'Ainda não tem remédios. Diga: «adiciona meu remédio X às 8».', deleteAsk: 'Apago «{name}»? Diga sim ou não.',
    deleted: 'Pronto, apaguei «{name}».', kept: 'Certo, deixo como está.', undo: 'Desfiz a última tomada de «{name}».', undoNone: 'Não há nenhuma tomada para desfazer.',
    notFound: 'Não encontro nenhum remédio «{name}».', max: 'Você já tem {n} remédios, o máximo. Apague um para adicionar outro.', exists: 'Você já tem «{name}».',
    refill: 'Restam uns {n} dias de {name}. Hora de comprar mais.', refillZero: 'Acabou {name}. Compre quando puder.', open: 'Abrir', later: 'Depois',
    none: 'Nenhuma', noTime: 'Diga a que horas você toma, por exemplo «às 8».' },
  ru: { added: '{name}, в {times}. Напомню.', took: 'Записала: {name}, {time}.', again: 'Ты уже записывал(а)? Записать ещё раз?', againYes: 'Готово, записала ещё раз.', againNo: 'Ладно, не записываю.',
    skipped: 'Записала: ты не принял(а) ({name}). Ничего страшного. Если есть сомнения, спроси врача или фармацевта.', which: 'Какое? Есть: {names}. Скажи название.',
    noneDue: 'Сейчас принимать ничего не нужно.', stockSet: 'Записала: осталось {n} — {name}.', stockBuy: 'Прибавила {n} к «{name}»: теперь {total}.',
    stockAsk: 'Осталось {n} «{name}», примерно на {days} дн.; лучше купить до {day}.', stockUnknown: 'Я не считаю «{name}». Скажи, сколько осталось.',
    list: 'Сегодня принято {done} из {total}. {details}', listEmpty: 'Лекарств пока нет. Скажи: «добавь лекарство X в 8».', deleteAsk: 'Удалить «{name}»? Скажи да или нет.',
    deleted: 'Готово, удалила «{name}».', kept: 'Ладно, оставляю как есть.', undo: 'Отменила последний приём «{name}».', undoNone: 'Отменять нечего.',
    notFound: 'Не нашла лекарство «{name}».', max: 'Уже {n} лекарств, это максимум. Удали одно, чтобы добавить другое.', exists: 'Лекарство «{name}» уже есть.',
    refill: 'Осталось примерно {n} дн. «{name}». Пора купить ещё.', refillZero: '«{name}» закончилось. Купи, когда сможешь.', open: 'Открыть', later: 'Позже',
    none: 'Нет', noTime: 'Скажи, в какое время ты принимаешь, например «в 8».' },
  vi: { added: '{name}, lúc {times}. Mình sẽ nhắc bạn.', took: 'Đã ghi: {name}, {time}.', again: 'Bạn đã ghi rồi mà? Mình ghi lại nhé?', againYes: 'Xong, mình ghi lại rồi.', againNo: 'Được, mình không ghi.',
    skipped: 'Đã ghi: bạn chưa uống ({name}). Không sao đâu. Nếu có thắc mắc, hỏi bác sĩ hoặc dược sĩ nhé.', which: 'Thuốc nào? Bạn có: {names}. Nói tên nhé.',
    noneDue: 'Lúc này bạn không có thuốc nào cần uống.', stockSet: 'Đã ghi: còn {n} {name}.', stockBuy: 'Đã cộng {n} vào {name}: giờ có {total}.',
    stockAsk: 'Còn {n} {name}, khoảng {days} ngày; nên mua trước {day}.', stockUnknown: 'Mình chưa đếm {name}. Cho mình biết còn bao nhiêu nhé.',
    list: 'Hôm nay: đã uống {done} / {total}. {details}', listEmpty: 'Chưa có thuốc nào. Hãy nói: «thêm thuốc X lúc 8 giờ».', deleteAsk: 'Xoá «{name}» nhé? Nói có hoặc không.',
    deleted: 'Xong, mình đã xoá «{name}».', kept: 'Được, mình giữ nguyên.', undo: 'Mình đã huỷ lần uống gần nhất của «{name}».', undoNone: 'Không có lần uống nào để huỷ.',
    notFound: 'Mình không tìm thấy thuốc «{name}».', max: 'Bạn có {n} thuốc, là tối đa rồi. Xoá một cái để thêm cái khác.', exists: 'Bạn đã có «{name}».',
    refill: 'Còn khoảng {n} ngày của {name}. Nên mua thêm.', refillZero: 'Hết {name} rồi. Khi nào tiện thì mua nhé.', open: 'Mở', later: 'Để sau',
    none: 'Không có', noTime: 'Bạn uống lúc mấy giờ? Ví dụ «lúc 8 giờ».' },
  ja: { added: '{name}、{times}に飲む時間を入れたよ。お知らせするね。', took: '記録したよ：{name}、{time}。', again: 'もう記録してあったかな？もう一度記録する？', againYes: 'いいよ、もう一度記録したよ。', againNo: 'わかった、記録しないね。',
    skipped: '記録したよ：{name}は飲まなかったんだね。気にしないでね。心配なことがあれば、お医者さんか薬剤師さんに聞いてね。', which: 'どれ？今は{names}があるよ。名前を教えてね。',
    noneDue: '今は飲む時間のお薬はないよ。', stockSet: '記録したよ：{name}があと{n}個だね。', stockBuy: '{name}に{n}個足したよ。今は{total}個だよ。',
    stockAsk: '{name}はあと{n}個、だいたい{days}日分だよ。{day}までに買うと安心だよ。', stockUnknown: '{name}の数は数えていないよ。あと何個あるか教えてね。',
    list: '今日は{total}回中{done}回飲んだよ。{details}', listEmpty: 'まだお薬がないよ。「薬Xを8時に追加して」と言ってみて。', deleteAsk: '「{name}」を削除する？はいかいいえで答えてね。',
    deleted: '「{name}」を削除したよ。', kept: 'わかった、そのまま残すね。', undo: '「{name}」の最後の記録を取り消したよ。', undoNone: '取り消す記録がないよ。',
    notFound: '「{name}」という薬は見つからないよ。', max: 'お薬はもう{n}個で上限だよ。ひとつ消せば新しく追加できるよ。', exists: '「{name}」はもうあるよ。',
    refill: '{name}はあと約{n}日分だよ。買い足す時期だよ。', refillZero: '{name}がなくなっちゃったみたい。手に入ったら買ってね。', open: '開く', later: 'あとで',
    none: 'なし', noTime: '何時に飲むか教えてね。例：「8時」。' },
  de: { added: '{name} um {times}. Ich erinnere dich daran.', took: 'Notiert: {name}, {time}.', again: 'Hattest du das nicht schon notiert? Soll ich es noch einmal notieren?', againYes: 'Fertig, noch einmal notiert.', againNo: 'Okay, ich notiere es nicht.',
    skipped: 'Notiert: du hast es nicht genommen ({name}). Kein Drama. Bei Fragen frag bitte deine Ärztin, deinen Arzt oder deine Apotheke.', which: 'Welches? Du hast: {names}. Sag den Namen.',
    noneDue: 'Gerade ist nichts fällig.', stockSet: 'Notiert: noch {n} von {name}.', stockBuy: '{n} zu {name} dazugezählt: jetzt sind es {total}.',
    stockAsk: 'Noch {n} von {name}, etwa {days} Tage; besser vor {day} nachkaufen.', stockUnknown: 'Ich zähle {name} nicht. Sag mir, wie viele noch da sind.',
    list: 'Heute: {done} von {total}. {details}', listEmpty: 'Noch keine Medikamente. Sag: „Füge mein Medikament X um 8 hinzu“.', deleteAsk: '„{name}“ löschen? Sag ja oder nein.',
    deleted: 'Fertig, ich habe „{name}“ gelöscht.', kept: 'Okay, ich lasse es, wie es ist.', undo: 'Ich habe die letzte Einnahme von „{name}“ rückgängig gemacht.', undoNone: 'Es gibt nichts rückgängig zu machen.',
    notFound: 'Ich finde kein Medikament „{name}“.', max: 'Du hast schon {n} Medikamente, das Maximum. Lösche eins, um ein neues hinzuzufügen.', exists: 'Du hast „{name}“ schon.',
    refill: 'Noch etwa {n} Tage von {name}. Zeit, nachzukaufen.', refillZero: 'Von {name} ist nichts mehr da. Besorg es, sobald du kannst.', open: 'Öffnen', later: 'Später',
    none: 'Keine', noTime: 'Um wie viel Uhr nimmst du es? Zum Beispiel „um 8“.' },
  it: { added: '{name} alle {times}. Te lo ricordo io.', took: 'Segnato: {name}, {time}.', again: 'Non l’avevi già segnato? Lo segno di nuovo?', againYes: 'Fatto, segnato di nuovo.', againNo: 'Va bene, non lo segno.',
    skipped: 'Segnato: non l’hai presa ({name}). Niente drammi. Se hai dubbi, chiedi al medico o al farmacista.', which: 'Quale? Hai: {names}. Dimmi il nome.',
    noneDue: 'Per ora non c’è nessuna medicina da prendere.', stockSet: 'Segnato: ne restano {n} di {name}.', stockBuy: 'Ho aggiunto {n} a {name}: ora sono {total}.',
    stockAsk: 'Ne restano {n} di {name}, circa {days} giorni; meglio comprare prima di {day}.', stockUnknown: 'Non conto {name}. Dimmi quante ne restano.',
    list: 'Oggi: {done} su {total}. {details}', listEmpty: 'Non hai ancora medicine. Di’: «aggiungi la medicina X alle 8».', deleteAsk: 'Elimino «{name}»? Di’ sì o no.',
    deleted: 'Fatto, ho eliminato «{name}».', kept: 'Va bene, la lascio com’è.', undo: 'Ho annullato l’ultima presa di «{name}».', undoNone: 'Non c’è nessuna presa da annullare.',
    notFound: 'Non trovo nessuna medicina «{name}».', max: 'Hai {n} medicine, il massimo. Eliminane una per aggiungerne un’altra.', exists: 'Hai già «{name}».',
    refill: 'Restano circa {n} giorni di {name}. È ora di ricomprarla.', refillZero: 'Sono finite quelle di {name}. Ricomprale quando puoi.', open: 'Apri', later: 'Dopo',
    none: 'Nessuna', noTime: 'A che ora la prendi? Per esempio «alle 8».' },
};
/** Her words in a language (es when the language is not one of the 9). */
export function words(lang) {
  return T[String(lang ?? 'es').slice(0, 2).toLowerCase()] || T.es;
}
const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');
const langOf = (lang) => (LANGS.includes(String(lang ?? '').slice(0, 2)) ? String(lang).slice(0, 2) : 'es');

/** A clock time as she says it: «8:00» (24 h), «8:00 am» in English. */
export function clockText(lang, h, m) {
  const mm = String(m).padStart(2, '0');
  if (langOf(lang) === 'en') return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'am' : 'pm'}`;
  return `${String(h).padStart(2, '0')}:${mm}`;
}
/** The weekday of a day key ('YYYY-MM-DD') in her language: «jueves». */
export function dayName(key, lang) {
  const [y, mo, d] = String(key).split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(LOCALE[langOf(lang)], { weekday: 'long' }).format(new Date(y, mo - 1, d));
  } catch {
    return String(key);
  }
}

// ---------- the words of a sentence ----------
const DAYS_SAME = (ftok) => ANY_DAY.test(ftok);
/** The name that follows token `start`: the words after it, minus the little ones, up to a stop word, a number or a weekday. */
function tailName(toks, ft, start) {
  let i = start;
  while (i < ft.length && LEAD.has(ft[i])) i++;
  const out = [];
  for (; i < ft.length; i++) {
    const t = ft[i];
    if (!t || STOP.has(t) || /^\d/u.test(t) || DAYS_SAME(t) || PM_WORDS.has(t) || TOOK_V.test(t) || SKIP_V.test(t) || SET_V.test(t)) break;
    out.push(toks[i].replace(/[^\p{L}\p{N}'’. -]+/gu, ''));
    if (out.length >= 5) break;
  }
  return clip(out.filter(Boolean).join(' '));
}
/** The medicine whose name is said in a text (for «¿cuál?» answers), or null. */
export const namedIn = (text, list) => medIn(fold(tidy(String(text ?? ''))), Array.isArray(list) ? list : []);
/** The medicine whose name is said in the text (3+ letters, a whole name), the longest one; null when none. */
function medIn(f, list) {
  const hay = ` ${nameKey(f)} `;
  let best = null;
  for (const m of list) {
    const k = nameKey(m.name);
    if (k.length >= 3 && hay.includes(` ${k} `) && (!best || k.length > nameKey(best.name).length)) best = m;
  }
  return best;
}
function pick(list, named, nm) {
  if (named) return { id: named.id, name: named.name };
  const k = nameKey(nm);
  const m = k ? list.find((x) => nameKey(x.name) === k) : null;
  return { id: m ? m.id : null, name: m ? m.name : clip(nm) };
}
/** The clock times said, as {h,m} (sorted, unique, at most MAX_TIMES). «cada N horas desde las H» → timesEvery. */
function timesIn(f, src) {
  const cada = CADA.exec(f);
  if (cada) {
    const from = FROM.exec(f);
    const start = from ? { h: Number(from[1]) % 24, m: Number(from[2] || 0) % 60 } : { h: 8, m: 0 };
    return timesEvery(Number(cada[1]), start);
  }
  const seen = new Map();
  const add = (h, m) => {
    if (Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) seen.set(`${h}:${m}`, { h, m });
  };
  for (const x of f.matchAll(TIME_RE)) {
    let h = Number(x[1]);
    let m = Number(x[2] || 0);
    const suffix = (x[3] || '').trim();
    if (x[4]) m = 30;
    if (PM_WORDS.has(suffix) && h < 12) h += 12;
    if (suffix === 'am' && h === 12) h = 0;
    add(h, m);
  }
  // a second time after «y» / «et» / «and»: «a las 8 y a las 20», «à 8 h et 20 h» (a bare «y 20» is not a time: it needs a prefix or am/pm/h)
  for (const x of f.matchAll(CONT_RE)) if (x[1] || x[4]) add(to24(Number(x[2]), x[4]), Number(x[3] || 0));
  for (const x of src.matchAll(JP_TIME)) add(Number(x[1]), x[2] ? 30 : 0);
  return [...seen.values()].sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m)).slice(0, MAX_TIMES);
}
/** The weekdays said: «de lunes a viernes» → [1..5], «los lunes y miércoles» → [1,3], «fines de semana» → [0,6]; null = every day. */
function daysIn(f) {
  if (EVERY_DAY.test(f)) return null;
  const hits = [];
  DAYS.forEach((re, d) => {
    const m = re.exec(f);
    if (m) hits.push({ d, i: m.index, end: m.index + m[0].length });
  });
  if (!hits.length) return WEEKEND.test(f) ? [0, 6] : null;
  hits.sort((a, b) => a.i - b.i);
  if (hits.length === 2 && RANGE_BETWEEN.test(f.slice(hits[0].end, hits[1].i).trim())) {
    const out = [];
    for (let d = hits[0].d; ; d = (d + 1) % 7) {
      out.push(d);
      if (d === hits[1].d) break;
    }
    return out.sort((a, b) => a - b);
  }
  const set = [...new Set(hits.map((h) => h.d))].sort((a, b) => a - b);
  return set.length === 7 ? null : set;
}
/** «agrega mi medicina X a las 8 y a las 20, 2 pastillas cada vez, tengo 30 pastillas» → an add, or null (no name, no time). */
function parseAdd(toks, ft, f, src, medTok) {
  const times = timesIn(f, src);
  if (!times.length) return null;
  // Japanese has no spaces: «薬Losartánを8時に追加して» names the medicine right after 薬
  const jp = /(?:薬|お薬)\s*([A-Za-z\u00C0-\u024F\u30A0-\u30FF\u4E00-\u9FFF]+)/u.exec(src);
  const name = tailName(toks, ft, medTok + 1) || clip(jp ? jp[1] : '');
  if (!name) return null;
  const per = PERNUM.exec(f);
  const perAt = per ? per.index : -1;
  let stock = null;
  if (SET_V.test(f)) {
    for (const x of f.matchAll(NUMUNIT)) {
      if (x.index !== perAt) { stock = Math.min(9999, Number(x[1])); break; }
    }
  }
  // the dose is kept as she typed it: «2 pastillas» (the words «cada vez» are said about it, not part of it)
  const unit = per ? per[0].replace(/^\d+\s*/u, '').split(' ')[0] : '';
  const dose = per ? `${per[1]} ${unit}`.slice(0, 40) : '';
  return { kind: 'add', name, dose, per: per ? Math.min(99, Math.max(1, Number(per[1]))) : 1, times, days: daysIn(f), stock };
}

/**
 * What she understood about your medicines, or null when it is not about them (habits, reminders, the clock, the calendar and
 * ordinary talk all give null). meds: the book's medicines; lang: the language she answers in (understood in all 9).
 */
export function parse(text, meds = [], lang = 'es') {
  const raw = String(text ?? '');
  const src = tidy(raw);
  if (!src || src.split(' ').length > 30) return null;
  const toks = src.split(' ');
  const ft = toks.map(fold);
  const f = ft.join(' ');
  const question = /[?¿]/u.test(raw);
  const list = Array.isArray(meds) ? meds : [];
  if (ALARM.test(f) || CAL.test(f) || REMIND.test(f)) return null;
  const hasMedWord = MEDW.test(f);
  const medTok = ft.findIndex((t) => MEDW.test(t));
  const named = medIn(f, list);
  const undoToma = UNDO_V.test(f) && TOMA.test(f);
  if (!hasMedWord && !undoToma) {
    // «tomé un vaso de agua» (a habit) and «ya lo hice» never become a medicine; a bare name only counts when that medicine exists
    if (!named || habitParse(src, [], lang)) return null;
  }
  const took = TOOK_V.test(f) || /[飲]/u.test(src);
  const neg = NEG.test(f);
  const add = ADD_V.test(f);
  const skip = SKIP_V.test(f);
  const del = DEL_V.test(f);
  const undo = UNDO_V.test(f);
  const buy = BUY_V.test(f);
  const setv = SET_V.test(f);
  const quant = QUANT.test(f);
  const qwh = QWH.test(f);
  const poss = LIST_POSS.test(f);
  const perAt = PERNUM.exec(f)?.index ?? -1; // «2 pastillas cada vez» is a dose, not a stock count
  const nu = [...f.matchAll(NUMUNIT)].find((x) => x.index !== perAt) || null;
  const unitTok = ft.findIndex((t) => STOCK.test(t));
  const unitName = unitTok >= 0 ? tailName(toks, ft, unitTok + 1) : '';

  if (del && hasMedWord) {
    return { kind: 'delete', ...pick(list, named, tailName(toks, ft, medTok + 1)) };
  }
  if (undo && (hasMedWord || TOMA.test(f))) {
    return { kind: 'undo', ...pick(list, named, '') };
  }
  if (add && hasMedWord && medTok >= 0) {
    const a = parseAdd(toks, ft, f, src, medTok);
    if (a) return a;
  }
  if (question && quant && STOCK.test(f)) {
    return { kind: 'stockAsk', ...pick(list, named, unitName) };
  }
  if (question && took && !neg && hasMedWord) return { kind: 'list' };
  if (hasMedWord && !add && !took && !skip && !del && !undo && !buy && !nu && (poss || (question && qwh))) return { kind: 'list' };
  if (nu && !took && !skip && !add && (buy || setv) && (unitTok >= 0 || hasMedWord || named)) {
    const n = Math.min(9999, Number(nu[1]));
    return { kind: 'stock', mode: buy ? 'buy' : 'set', n, ...pick(list, named, unitName) };
  }
  if (skip || (neg && took)) {
    return { kind: 'skipped', ...pick(list, named, medTok >= 0 ? tailName(toks, ft, medTok + 1) : '') };
  }
  if (took) {
    return { kind: 'took', ...pick(list, named, medTok >= 0 ? tailName(toks, ft, medTok + 1) : '') };
  }
  return null;
}

// ---------- her lines ----------
const join = (lang, parts) => parts.filter(Boolean).join(` ${CONNECT[langOf(lang)]} `);
/** «Ibuprofeno, a las 8:00 y a las 20:00. Te lo recuerdo.» */
export function lineAdded(lang, name, times) {
  const l = langOf(lang);
  const at = join(lang, times.map((t) => clockText(l, t.h, t.m)));
  return fill(words(l).added, { name, times: at });
}
export function lineTook(lang, name, h, m) {
  return fill(words(lang).took, { name, time: clockText(langOf(lang), h, m) });
}
export const lineAgain = (lang) => words(lang).again;
export const lineAgainYes = (lang) => words(lang).againYes;
export const lineAgainNo = (lang) => words(lang).againNo;
export const lineSkipped = (lang, name) => fill(words(lang).skipped, { name });
export const lineWhich = (lang, names) => fill(words(lang).which, { names: names.join(', ') });
export const lineNoneDue = (lang) => words(lang).noneDue;
export const lineStockSet = (lang, name, n) => fill(words(lang).stockSet, { name, n });
export const lineStockBuy = (lang, name, n, total) => fill(words(lang).stockBuy, { name, n, total });
export const lineStockAsk = (lang, name, n, days, day) => fill(words(lang).stockAsk, { name, n, days, day });
export const lineStockUnknown = (lang, name) => fill(words(lang).stockUnknown, { name });
export const lineListEmpty = (lang) => words(lang).listEmpty;
/** «Hoy llevas 1 de 2. Losartán: 8:00 tomada, 20:00 ahora.» rows: [{ name, slots: [{ text, status }] }] */
export function lineList(lang, done, total, rows) {
  const details = rows.map((r) => `${r.name}: ${r.slots.join(', ')}`).join('. ');
  return fill(words(lang).list, { done, total, details });
}
export const lineDeleteAsk = (lang, name) => fill(words(lang).deleteAsk, { name });
export const lineDeleted = (lang, name) => fill(words(lang).deleted, { name });
export const lineKept = (lang) => words(lang).kept;
export const lineUndo = (lang, name) => fill(words(lang).undo, { name });
export const lineUndoNone = (lang) => words(lang).undoNone;
export const lineNotFound = (lang, name) => fill(words(lang).notFound, { name });
export const lineMax = (lang) => fill(words(lang).max, { n: MAX_MEDS });
export const lineExists = (lang, name) => fill(words(lang).exists, { name });
export const lineRefill = (lang, name, n) => fill(words(lang).refill, { name, n });
export const lineRefillZero = (lang, name) => fill(words(lang).refillZero, { name });
export const lineNoTime = (lang) => words(lang).noTime;
/** The slot word for a list row: «tomada», «omitida», «ahora», «después», «no tomada». */
export const SLOT_WORD = {
  es: { done: 'tomada', skipped: 'omitida', due: 'ahora', later: 'después', missed: 'no tomada' },
  en: { done: 'taken', skipped: 'skipped', due: 'now', later: 'later', missed: 'missed' },
  fr: { done: 'prise', skipped: 'sautée', due: 'maintenant', later: 'plus tard', missed: 'manquée' },
  pt: { done: 'tomado', skipped: 'pulado', due: 'agora', later: 'depois', missed: 'perdido' },
  ru: { done: 'принято', skipped: 'пропущено', due: 'сейчас', later: 'позже', missed: 'не принято' },
  vi: { done: 'đã uống', skipped: 'bỏ qua', due: 'bây giờ', later: 'để sau', missed: 'quên uống' },
  ja: { done: '飲んだ', skipped: 'スキップ', due: 'いま', later: 'あとで', missed: '飲み忘れ' },
  de: { done: 'genommen', skipped: 'ausgelassen', due: 'jetzt', later: 'später', missed: 'verpasst' },
  it: { done: 'presa', skipped: 'saltata', due: 'ora', later: 'dopo', missed: 'persa' },
};
export const slotWord = (lang, status) => (SLOT_WORD[langOf(lang)] || SLOT_WORD.es)[status] || status;
