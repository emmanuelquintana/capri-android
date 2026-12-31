// Hábitos con rachas (1.17.0): her words for your habits, in the 9 languages, understood HERE with patterns (never the AI).
// "tomé un vaso de agua", "hice ejercicio", "ya leí hoy", "i drank water", "мои привычки", "習慣", "Gewohnheiten"… all work
// whatever language the sentence is in; the language only picks the words she answers with. Pure, no window, so it runs in
// Node too (tools/tests/habits-words.test.mjs). Reminders and reading mode keep their own words: "recuérdame tomar agua"
// and "estoy leyendo Dune" are NOT habits.
//   parse(text, habits, lang):   null | { kind:'create', name, key, goal, unit, days }
//                                      | { kind:'log', id, key, add } (id null: habits.js offers to create it)
//                                      | { kind:'ask', id, key } | { kind:'delete', id, name } | { kind:'undo', id, key }
//   habitIn(text, habits):       the habit a reminder's text names (by name or by its water/exercise/reading word), or null
//   words(lang):                 her words in that language
//   lineCreated / lineLog / lineAsk / lineNone / lineDeleteAsk / lineDeleted / lineKept / lineUndo / lineOfferCreate /
//   lineMax / lineExists / lineNotFound: her lines; each takes an optional pick(list) that chooses the variant (default: first)

import { MAX_HABITS, MILESTONES, TEMPLATES, dayKey, streakOf, countOn, metOn } from './habits-core.js';

const first = (l) => l[0];
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');

// ---------- the words, as the recognizer writes them: accents and capitals folded (Latin, Cyrillic, Vietnamese) ----------
export const fold = (raw) =>
  Array.from(String(raw ?? ''), (c) => {
    const base = /[\u0000-\u024F\u0400-\u04FF\u1E00-\u1EFF]/u.test(c) ? c.normalize('NFD')[0] : c;
    const low = base.toLowerCase();
    return low.length === base.length ? low : base;
  }).join('').replace(/[’`´]/g, "'");

const PUNCT = /[¿?¡!.,;:«»“”"()「」『』、。！？：（）]/gu;
/** The sentence with punctuation turned into spaces. Every later index is into this string. */
const tidy = (raw) => String(raw ?? '').replace(PUNCT, ' ').replace(/\s+/gu, ' ').trim();

// a word, in any of the 9 languages, with word edges; Japanese has no spaces, so its words are matched anywhere
const RX = (latin, jp = '') => new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${jp ? `|${jp}` : ''}`, 'iu');

const HABIT = RX(String.raw`habitos?|habitudes?|habits?|привычк\p{L}*|thoi quen|gewohnheit\p{L}*|abitud\p{L}*`, '習慣');
const STREAK = RX(String.raw`rachas?|streaks?|strahne\p{L}*|striscia|strisce|sequenci\p{L}*|chuoi`, '連続|ストリーク');
const REMIND = RX(String.raw`recuerda\p{L}*|recordator\p{L}*|remind\p{L}*|rappel\p{L}*|lembr\p{L}*|erinner\p{L}*|erinnerung|ricord\p{L}*|напомни\p{L}*|nhac\p{L}*`, 'リマインド');

// what each habit is about (the word for the thing itself)
const WATER_KW = RX(String.raw`agua|water|eau|вод\p{L}*|nuoc|wasser|acqua`, '水');
const EX_KW = RX(
  String.raw`ejercicios?|gym|gimnasio|deporte\p{L}*|entrenamiento|correr|pesas|yoga|exercise|exercises|workouts?|training|running|sport\p{L}*|exercice\p{L}*|salle|courir|exercicio\p{L}*|academia|treino|treinar|esporte|corrida|спорт\p{L}*|зарядк\p{L}*|тренировк\p{L}*|упражнен\p{L}*|зал|бег|ioga|the duc|tap luyen|chay bo|fitness\p{L}*|joggen|palestra|allenamento|esercizi\p{L}*|corsa|correre`,
  '運動|ジム|トレーニング|筋トレ|ヨガ|ランニング',
);
const READ_KW = RX(
  String.raw`libros?|lecturas?|leer|book|books|reading|read|livres?|lecture|lire|livro|leitura|ler|чит\p{L}*|чтени\p{L}*|чтен\p{L}*|книг\p{L}*|sach|đoc|lesen|lesung|lektur\p{L}*|leggere|legg\p{L}*|lettura|capitul\p{L}*|chapter|chapitre|capitulo|capítulo`,
  '読書|本|ページ',
);

// a past action in the first person ("tomé", "hice", "ya leí", "i drank", "я выпил", "水を飲んだ")
const WATER_V = RX(String.raw`tome|tomei|bebi|bu|drank|had|getrunken|getrank|trank|bevuto|bevuta|выпил\p{L}*|пил\p{L}*|uong|da uong`, String.raw`飲ん\p{L}*|飲み|飲`);
const EX_V = RX(
  String.raw`hice|fui|entrene|ejercite|fait|fais|alle|allee|did|went|worked|treinei|treinou|fiz|сделал\p{L}*|занимал\p{L}*|тренировал\p{L}*|ходил\p{L}*|trainiert|gegangen|gemacht|ging|fatto|andato|andata|tap|chay|da tap|da chay`,
  String.raw`した|行っ\p{L}*|やっ\p{L}*`,
);
const READ_V = RX(String.raw`lei|leido|leyo|lu|li|read|letto|letta|gelesen|прочита\p{L}*|читал\p{L}*|читала\p{L}*|прочитал\p{L}*|da doc|doc|đoc|da đoc`, String.raw`読ん\p{L}*|読み|読`);
const TIME_TRIG = RX(
  String.raw`hoy|today|aujourd'hui|aujourdhui|hoje|сегодня|hom nay|heute|oggi|minutos?|minutes?|min|minuten|minuti|minut\p{L}*|мин|phut|paginas?|pages?|pagina|pagine|seiten|страниц\p{L}*|trang|page`,
  '今日|分',
);
// exercise said as a whole ("worked out", "trainiert", "ho fatto sport")
const EX_STAND = RX(String.raw`worked out|trainiert|ho fatto sport|j'ai fait du sport|занимался спортом|позанимался|тренировался|тренировалась|tap the duc|da tap the duc|ich bin joggen gegangen|sono andato in palestra`, '運動した|ジムに行った|運動をした');
// a done-word that makes a habit's own name a log ("hice meditar", "completé mi hábito de meditar", "marca meditar")
const OWN_DONE = RX(
  String.raw`hice|complete|termine|marca|marcar|marque|cumpli|did|completed|finished|mark|marked|check|checked|fait|fais|marque|coche|valide|fiz|completei|conclui|terminei|сделал\p{L}*|выполнил\p{L}*|отметь\p{L}*|отметил\p{L}*|lam|hoan thanh|danh dau|gemacht|erledigt|abgeschlossen|markier\p{L}*|ho fatto|ho completato|completato|segna|segnato|fatto`,
  'やった|完了|記録|チェック',
);

// (1.17 audit) said with a «no»: the habit was not done
const NEGATED = RX(
  String.raw`no|nunca|jamas|non|never|not|didnt|didn t|did not|havent|haven t|hasnt|ne|pas|jamais|nao|nicht|nie|kein|keine|не|ни|khong|chua`,
  String.raw`ない|なかった|てない|ません`,
);
const LAST_ONE = RX(
  String.raw`ese|esa|eso|este|esta|ultimo|ultima|lo anterior|that|that last|last one|esse|essa|cet|cette|dernier|derniere|diesen|dieses|letzte|letzten|этот|эту|последн\p{L}*|cai do|cai nay|ultimo|quel|quella`,
  String.raw`それ|最後`,
);
// words for undoing a mistake; the word after it says which habit
const UNDO_V = RX(
  String.raw`deshaz|deshac\p{L}*|undo|undid|annul\p{L}*|desfaz\p{L}*|desfac\p{L}*|ruckgangig|отмен\p{L}*|hoan tac|hoan lai|me equivoqu\p{L}*|equivoqu\p{L}*|me enganei|enganei|trompe\p{L}*|nham|sbagliat\p{L}*|ошиб\p{L}*|vertan|mistake|made a mistake`,
  String.raw`取り消\p{L}*|取消|元に戻\p{L}*|間違\p{L}*|まちがえ\p{L}*`,
);
const DEL_V = RX(
  String.raw`borra\p{L}*|elimina\p{L}*|quita\p{L}*|delete|remove|erase|supprim\p{L}*|efface\p{L}*|enleve|apag\p{L}*|exclu\p{L}*|tire|losch\p{L}*|entfern\p{L}*|cancella\p{L}*|rimuovi|togli|удал\p{L}*|убер\p{L}*|убра\p{L}*|xoa|bo`,
  '削除|消して|消す',
);
const CREATE_V = RX(
  String.raw`crea|crear|creame|nuevo|nueva|agrega|agregar|anade|anadir|haz|hazme|programa|create|make|add|new|cree|creer|ajoute\p{L}*|nouvel|nouvelle|crie|criar|adicione|novo|nova|erstell\p{L}*|neue|neues|neuer|mach|fuge|aggiungi|nuovo|nuova|cria|созда[йи]\p{L}*|добавь\p{L}*|новую|новы[йи]|новая|tao|them`,
  '新しい|作って|作る|追加|作成',
);
const WANT_V = RX(String.raw`quiero|quisiera|want|veux|voudrais|quero|хочу|muon|voglio|vorrei|mochte|moechte|ich will`, '欲しい|したい');
// a habit named "a habit", "un hábito", "eine Gewohnheit" (the article before the word)
const INDEF = /(?:^|\s)(?:un|una|une|um|uma|ein|eine|einen|a|an|new|nuevo|nueva|nouvel|nouvelle|novo|nova|nuovo|nuova|новы[йи]|новую|новая|mot)(?:\s|')$/u;

// ---------- her words, per language ----------
const T = {
  es: {
    names: { water: 'Agua', exercise: 'Ejercicio', reading: 'Lectura' }, unit: 'vasos', metaCheck: 'una vez al día', metWord: 'cumplido hoy', checkDone: 'hecho hoy', pending: 'pendiente', streakWord: 'racha',
    created: ['Listo, hábito «{name}» creado. Meta: {meta}.', 'Hecho, «{name}» ya está en tu lista. Meta: {meta}.'],
    logBase: ['{name}: {progress}.', 'Anotado. {name}, {progress}.'],
    streak: ['Racha: {n} días.', 'Llevas {n} días seguidos.'],
    milestone: ['¡{n} días seguidos! Eso ya es constancia.', '¡Ya van {n} días seguidos, choom!'],
    restart: ['Racha nueva, sin drama.', 'Empezamos otra racha, sin drama.'],
    ask: ['Hoy llevas {done} de {total} listos. {details}', 'Vas {done} de {total} hoy. {details}'],
    none: ['Aún no tienes hábitos. Dime: «crea el hábito leer».', 'Todavía no hay hábitos. Prueba: «nuevo hábito: meditar 10 minutos».'],
    deleteAsk: ['¿Borro el hábito «{name}»? Di sí o no.', '¿Quito «{name}» de tus hábitos? Di sí o no.'],
    deleted: ['Listo, borré el hábito «{name}».', 'Hecho, «{name}» ya no está en tu lista.'],
    kept: ['Vale, lo dejo como estaba.', 'Vale, no lo borro.'],
    undo: ['Deshice el último registro de «{name}».', 'Listo, quité lo último que anoté en «{name}».'],
    offer: ['No tienes un hábito de {name} todavía. ¿Lo creo? Di sí o no.', '¿Creo el hábito «{name}» para ti? Di sí o no.'],
    max: ['Ya tienes {n} hábitos, el máximo. Borra uno para crear otro.', 'Llevas {n} hábitos, que es el tope. Borra uno y creo el nuevo.'],
    exists: ['Ya tienes el hábito «{name}».', 'Ese hábito ya está en tu lista: «{name}».'],
    notFound: ['No encuentro ningún hábito «{name}».', 'No tengo un hábito que se llame «{name}».'],
  },
  en: {
    names: { water: 'Water', exercise: 'Exercise', reading: 'Reading' }, unit: 'glasses', metaCheck: 'once a day', metWord: 'done today', checkDone: 'done today', pending: 'pending', streakWord: 'streak',
    created: ['Done, habit “{name}” created. Goal: {meta}.', 'Nice, “{name}” is on your list. Goal: {meta}.'],
    logBase: ['{name}: {progress}.', 'Logged. {name}, {progress}.'],
    streak: ['Streak: {n} days.', 'You are on {n} days in a row.'],
    milestone: ['{n} days in a row! That is real consistency.', '{n} days straight, choom!'],
    restart: ['New streak, no drama.', 'Starting a new streak, no drama.'],
    ask: ['Today you have {done} of {total} done. {details}', 'So far today: {done} of {total}. {details}'],
    none: ['You have no habits yet. Say: “create the habit read”.', 'No habits yet. Try: “new habit: meditate 10 minutes”.'],
    deleteAsk: ['Delete the habit “{name}”? Say yes or no.', 'Remove “{name}” from your habits? Say yes or no.'],
    deleted: ['Done, I deleted the habit “{name}”.', 'Done, “{name}” is off your list.'],
    kept: ['Okay, I’ll keep it as it is.', 'Okay, I won’t delete it.'],
    undo: ['I undid the last entry for “{name}”.', 'Done, I removed the last thing I logged for “{name}”.'],
    offer: ['You don’t have the habit “{name}” yet. Shall I create it? Say yes or no.', 'Shall I create the habit “{name}” for you? Say yes or no.'],
    max: ['You already have {n} habits, the maximum. Delete one to make another.', 'You have {n} habits, which is the limit. Delete one and I’ll make the new one.'],
    exists: ['You already have the habit “{name}”.', 'That habit is already on your list: “{name}”.'],
    notFound: ['I can’t find a habit “{name}”.', 'I don’t have a habit called “{name}”.'],
  },
  fr: {
    names: { water: 'Eau', exercise: 'Sport', reading: 'Lecture' }, unit: 'verres', metaCheck: 'une fois par jour', metWord: 'fait aujourd’hui', checkDone: 'fait aujourd’hui', pending: 'en attente', streakWord: 'suite',
    created: ['C’est fait, l’habitude « {name} » est créée. Objectif : {meta}.', 'Voilà, « {name} » est sur ta liste. Objectif : {meta}.'],
    logBase: ['{name} : {progress}.', 'Noté. {name}, {progress}.'],
    streak: ['Suite : {n} jours.', 'Tu enchaînes {n} jours.'],
    milestone: ['{n} jours d’affilée ! C’est de la constance.', '{n} jours d’affilée, choom !'],
    restart: ['Nouvelle suite, sans drame.', 'On repart sur une nouvelle suite, sans drame.'],
    ask: ['Aujourd’hui : {done} sur {total} faits. {details}', 'Pour l’instant : {done} sur {total}. {details}'],
    none: ['Tu n’as pas encore d’habitudes. Dis : « crée l’habitude lire ».', 'Aucune habitude pour l’instant. Essaie : « nouvelle habitude : méditer 10 minutes ».'],
    deleteAsk: ['Je supprime l’habitude « {name} » ? Dis oui ou non.', 'J’enlève « {name} » de tes habitudes ? Dis oui ou non.'],
    deleted: ['C’est fait, j’ai supprimé l’habitude « {name} ».', 'Voilà, « {name} » n’est plus dans ta liste.'],
    kept: ['D’accord, je la garde comme elle est.', 'D’accord, je ne la supprime pas.'],
    undo: ['J’ai annulé le dernier enregistrement de « {name} ».', 'C’est fait, j’ai retiré ce que j’avais noté pour « {name} ».'],
    offer: ['Tu n’as pas encore l’habitude « {name} ». Je la crée ? Dis oui ou non.', 'Je crée l’habitude « {name} » pour toi ? Dis oui ou non.'],
    max: ['Tu as déjà {n} habitudes, le maximum. Supprimes-en une pour en créer une autre.', 'Tu as {n} habitudes, la limite. Supprimes-en une et je crée la nouvelle.'],
    exists: ['Tu as déjà l’habitude « {name} ».', 'Cette habitude est déjà sur ta liste : « {name} ».'],
    notFound: ['Je ne trouve aucune habitude « {name} ».', 'Je n’ai pas d’habitude qui s’appelle « {name} ».'],
  },
  pt: {
    names: { water: 'Água', exercise: 'Exercício', reading: 'Leitura' }, unit: 'copos', metaCheck: 'uma vez por dia', metWord: 'feito hoje', checkDone: 'feito hoje', pending: 'pendente', streakWord: 'sequência',
    created: ['Pronto, hábito «{name}» criado. Meta: {meta}.', 'Feito, «{name}» já está na sua lista. Meta: {meta}.'],
    logBase: ['{name}: {progress}.', 'Anotado. {name}, {progress}.'],
    streak: ['Sequência: {n} dias.', 'Você está há {n} dias seguidos.'],
    milestone: ['{n} dias seguidos! Isso já é constância.', '{n} dias seguidos, choom!'],
    restart: ['Sequência nova, sem drama.', 'Começando outra sequência, sem drama.'],
    ask: ['Hoje você já fez {done} de {total}. {details}', 'Até agora: {done} de {total}. {details}'],
    none: ['Você ainda não tem hábitos. Diga: «crie o hábito leitura».', 'Ainda não há hábitos. Experimente: «novo hábito: meditar 10 minutos».'],
    deleteAsk: ['Apago o hábito «{name}»? Diga sim ou não.', 'Tiro «{name}» da sua lista? Diga sim ou não.'],
    deleted: ['Pronto, apaguei o hábito «{name}».', 'Feito, «{name}» saiu da sua lista.'],
    kept: ['Certo, deixo como está.', 'Certo, não apago.'],
    undo: ['Desfiz o último registro de «{name}».', 'Pronto, tirei o que anotei por último em «{name}».'],
    offer: ['Você ainda não tem o hábito «{name}». Eu crio? Diga sim ou não.', 'Crio o hábito «{name}» para você? Diga sim ou não.'],
    max: ['Você já tem {n} hábitos, o máximo. Apague um para criar outro.', 'Você tem {n} hábitos, que é o limite. Apague um e eu crio o novo.'],
    exists: ['Você já tem o hábito «{name}».', 'Esse hábito já está na sua lista: «{name}».'],
    notFound: ['Não encontro nenhum hábito «{name}».', 'Não tenho um hábito chamado «{name}».'],
  },
  ru: {
    names: { water: 'Вода', exercise: 'Спорт', reading: 'Чтение' }, unit: 'стаканов', metaCheck: 'раз в день', metWord: 'готово сегодня', checkDone: 'готово сегодня', pending: 'не сделано', streakWord: 'серия',
    created: ['Готово, привычку «{name}» создала. Цель: {meta}.', 'Отлично, «{name}» теперь в твоём списке. Цель: {meta}.'],
    logBase: ['{name}: {progress}.', 'Записала. {name}, {progress}.'],
    streak: ['Серия: {n} дн.', 'Уже {n} дн. подряд.'],
    milestone: ['{n} дней подряд! Это уже настоящая постоянность.', '{n} дней подряд, choom!'],
    restart: ['Новая серия, без драмы.', 'Начинаем новую серию, без драмы.'],
    ask: ['Сегодня готово {done} из {total}. {details}', 'Пока {done} из {total}. {details}'],
    none: ['Привычек пока нет. Скажи: «создай привычку читать».', 'Привычек пока нет. Попробуй: «новая привычка: медитация 10 минут».'],
    deleteAsk: ['Удалить привычку «{name}»? Скажи да или нет.', 'Убрать «{name}» из твоих привычек? Скажи да или нет.'],
    deleted: ['Удалила привычку «{name}».', 'Готово, «{name}» больше нет в списке.'],
    kept: ['Хорошо, оставляю как есть.', 'Хорошо, не удаляю.'],
    undo: ['Отменила последнюю запись «{name}».', 'Готово, убрала то, что записала последним в «{name}».'],
    offer: ['Привычки «{name}» пока нет. Создать? Скажи да или нет.', 'Создать привычку «{name}» для тебя? Скажи да или нет.'],
    max: ['Уже {n} привычек, это максимум. Удали одну, чтобы создать другую.', 'У тебя {n} привычек, это предел. Удали одну, и я создам новую.'],
    exists: ['Привычка «{name}» уже есть.', 'Такая привычка уже в списке: «{name}».'],
    notFound: ['Не нашла привычку «{name}».', 'Нет привычки с именем «{name}».'],
  },
  vi: {
    names: { water: 'Nước', exercise: 'Thể dục', reading: 'Đọc sách' }, unit: 'ly', metaCheck: 'mỗi ngày một lần', metWord: 'xong hôm nay', checkDone: 'xong hôm nay', pending: 'chưa xong', streakWord: 'chuỗi',
    created: ['Xong, thói quen «{name}» đã được tạo. Mục tiêu: {meta}.', 'Được rồi, «{name}» đã có trong danh sách. Mục tiêu: {meta}.'],
    logBase: ['{name}: {progress}.', 'Đã ghi. {name}, {progress}.'],
    streak: ['Chuỗi: {n} ngày.', 'Bạn đã liền {n} ngày rồi.'],
    milestone: ['{n} ngày liền! Vậy là đều đặn rồi.', '{n} ngày liền, choom ơi!'],
    restart: ['Chuỗi mới, không sao cả.', 'Bắt đầu chuỗi mới, không sao cả.'],
    ask: ['Hôm nay bạn xong {done} trên {total}. {details}', 'Đến giờ: {done} trên {total}. {details}'],
    none: ['Bạn chưa có thói quen nào. Hãy nói: «tạo thói quen đọc sách».', 'Chưa có thói quen nào. Thử: «thói quen mới: thiền 10 phút».'],
    deleteAsk: ['Xoá thói quen «{name}» nhé? Nói có hoặc không.', 'Bỏ «{name}» khỏi danh sách nhé? Nói có hoặc không.'],
    deleted: ['Xong, mình đã xoá thói quen «{name}».', 'Xong, «{name}» không còn trong danh sách.'],
    kept: ['Được, mình giữ nguyên.', 'Được, mình không xoá.'],
    undo: ['Mình đã huỷ lần ghi cuối của «{name}».', 'Xong, mình bỏ lần ghi cuối cùng ở «{name}».'],
    offer: ['Bạn chưa có thói quen «{name}». Mình tạo nhé? Nói có hoặc không.', 'Mình tạo thói quen «{name}» cho bạn nhé? Nói có hoặc không.'],
    max: ['Bạn đã có {n} thói quen, tối đa rồi. Xoá một cái để tạo cái khác.', 'Bạn có {n} thói quen, là giới hạn. Xoá một cái rồi mình tạo cái mới.'],
    exists: ['Bạn đã có thói quen «{name}».', 'Thói quen đó đã có trong danh sách: «{name}».'],
    notFound: ['Mình không tìm thấy thói quen «{name}».', 'Mình không có thói quen nào tên «{name}».'],
  },
  ja: {
    names: { water: '水', exercise: '運動', reading: '読書' }, unit: '杯', metaCheck: '1日1回', metWord: '今日達成', checkDone: '今日達成', pending: '未達成', streakWord: '連続',
    created: ['できたよ。習慣「{name}」を作ったよ。目標：{meta}。', 'いいね、「{name}」をリストに入れたよ。目標：{meta}。'],
    logBase: ['{name}：{progress}。', '記録したよ。{name}、{progress}。'],
    streak: ['連続{n}日だよ。', '{n}日連続だね。'],
    milestone: ['{n}日連続！コツコツが実ってるね。', '{n}日連続だよ、choom！'],
    restart: ['新しい連続記録のスタートだよ。気楽にいこう。', '連続は途切れたけど、また一から。気楽にいこう。'],
    ask: ['今日は{total}個中{done}個達成したよ。{details}', '今のところ{done}/{total}だよ。{details}'],
    none: ['まだ習慣がないよ。「読書の習慣を作って」と言ってみて。', 'まだ習慣はないよ。「新しい習慣：瞑想10分」と言ってみて。'],
    deleteAsk: ['習慣「{name}」を削除する？はいかいいえで答えてね。', '「{name}」をリストから外す？はいかいいえで答えてね。'],
    deleted: ['習慣「{name}」を削除したよ。', '「{name}」はリストから外したよ。'],
    kept: ['わかった、そのまま残すね。', 'わかった、削除はしないね。'],
    undo: ['「{name}」の最後の記録を取り消したよ。', '「{name}」で最後に記録したものを消したよ。'],
    offer: ['まだ「{name}」の習慣がないよ。作る？はいかいいえで答えてね。', '「{name}」の習慣を作ろうか？はいかいいえで答えてね。'],
    max: ['習慣はもう{n}個あって、上限だよ。ひとつ消せば新しく作れるよ。', '習慣が{n}個で上限だよ。ひとつ消せば新しいのを作るね。'],
    exists: ['「{name}」の習慣はもうあるよ。', 'その習慣はリストにもうあるよ：「{name}」。'],
    notFound: ['「{name}」という習慣は見つからないよ。', '「{name}」という名前の習慣はないよ。'],
  },
  de: {
    names: { water: 'Wasser', exercise: 'Sport', reading: 'Lesen' }, unit: 'Gläser', metaCheck: 'einmal am Tag', metWord: 'heute geschafft', checkDone: 'heute geschafft', pending: 'offen', streakWord: 'Serie',
    created: ['Fertig, Gewohnheit „{name}“ ist angelegt. Ziel: {meta}.', 'Super, „{name}“ steht jetzt auf deiner Liste. Ziel: {meta}.'],
    logBase: ['{name}: {progress}.', 'Notiert. {name}, {progress}.'],
    streak: ['Serie: {n} Tage.', 'Du bist schon {n} Tage am Stück dran.'],
    milestone: ['{n} Tage am Stück! Das ist echte Beständigkeit.', '{n} Tage am Stück, choom!'],
    restart: ['Neue Serie, ohne Drama.', 'Wir starten eine neue Serie, ohne Drama.'],
    ask: ['Heute geschafft: {done} von {total}. {details}', 'Bisher: {done} von {total}. {details}'],
    none: ['Du hast noch keine Gewohnheiten. Sag: „Erstelle die Gewohnheit Lesen“.', 'Noch keine Gewohnheiten. Probier: „Neue Gewohnheit: meditieren 10 Minuten“.'],
    deleteAsk: ['Soll ich die Gewohnheit „{name}“ löschen? Sag ja oder nein.', 'Soll ich „{name}“ von deiner Liste nehmen? Sag ja oder nein.'],
    deleted: ['Fertig, ich habe die Gewohnheit „{name}“ gelöscht.', 'Fertig, „{name}“ ist von deiner Liste.'],
    kept: ['Okay, ich lasse sie so, wie sie ist.', 'Okay, ich lösche sie nicht.'],
    undo: ['Ich habe den letzten Eintrag für „{name}“ rückgängig gemacht.', 'Fertig, ich habe das Letzte bei „{name}“ entfernt.'],
    offer: ['Du hast noch keine Gewohnheit „{name}“. Soll ich sie anlegen? Sag ja oder nein.', 'Soll ich die Gewohnheit „{name}“ für dich anlegen? Sag ja oder nein.'],
    max: ['Du hast schon {n} Gewohnheiten, das Maximum. Lösche eine, um eine neue zu machen.', 'Du hast {n} Gewohnheiten, das ist die Grenze. Lösch eine, dann lege ich die neue an.'],
    exists: ['Du hast die Gewohnheit „{name}“ schon.', 'Die Gewohnheit steht schon auf deiner Liste: „{name}“.'],
    notFound: ['Ich finde keine Gewohnheit „{name}“.', 'Ich habe keine Gewohnheit namens „{name}“.'],
  },
  it: {
    names: { water: 'Acqua', exercise: 'Esercizio', reading: 'Lettura' }, unit: 'bicchieri', metaCheck: 'una volta al giorno', metWord: 'fatto oggi', checkDone: 'fatto oggi', pending: 'da fare', streakWord: 'serie',
    created: ['Fatto, abitudine «{name}» creata. Obiettivo: {meta}.', 'Ottimo, «{name}» è nella tua lista. Obiettivo: {meta}.'],
    logBase: ['{name}: {progress}.', 'Segnato. {name}, {progress}.'],
    streak: ['Serie: {n} giorni.', 'Sei a {n} giorni di fila.'],
    milestone: ['{n} giorni di fila! Questa è vera costanza.', '{n} giorni di fila, choom!'],
    restart: ['Serie nuova, senza drammi.', 'Ricominciamo una serie nuova, senza drammi.'],
    ask: ['Oggi hai fatto {done} su {total}. {details}', 'Finora: {done} su {total}. {details}'],
    none: ['Non hai ancora abitudini. Di’: «crea l’abitudine lettura».', 'Nessuna abitudine per ora. Prova: «nuova abitudine: meditare 10 minuti».'],
    deleteAsk: ['Cancello l’abitudine «{name}»? Di’ sì o no.', 'Tolgo «{name}» dalle tue abitudini? Di’ sì o no.'],
    deleted: ['Fatto, ho cancellato l’abitudine «{name}».', 'Fatto, «{name}» non è più nella lista.'],
    kept: ['Va bene, la lascio com’è.', 'Va bene, non la cancello.'],
    undo: ['Ho annullato l’ultimo segno di «{name}».', 'Fatto, ho tolto l’ultima cosa segnata su «{name}».'],
    offer: ['Non hai ancora l’abitudine «{name}». La creo? Di’ sì o no.', 'Creo l’abitudine «{name}» per te? Di’ sì o no.'],
    max: ['Hai già {n} abitudini, il massimo. Cancellane una per crearne un’altra.', 'Hai {n} abitudini, il limite. Cancellane una e creo quella nuova.'],
    exists: ['Hai già l’abitudine «{name}».', 'Questa abitudine è già nella lista: «{name}».'],
    notFound: ['Non trovo nessuna abitudine «{name}».', 'Non ho un’abitudine che si chiama «{name}».'],
  },
};
/** Her words in a language (es when the language is not one of the 9). */
export function words(lang) {
  return T[String(lang ?? 'es').slice(0, 2).toLowerCase()] || T.es;
}

// ---------- the words of a sentence ----------
const NUM = {
  un: 1, uno: 1, una: 1, one: 1, une: 1, um: 1, uma: 1, ein: 1, eine: 1, một: 1, mot: 1,
  dos: 2, two: 2, deux: 2, dois: 2, duas: 2, zwei: 2, due: 2, два: 2, две: 2, hai: 2,
  tres: 3, three: 3, trois: 3, drei: 3, tre: 3, три: 3, ba: 3,
  quatro: 4, four: 4, quatre: 4, vier: 4, quattro: 4, четыре: 4, bon: 4,
  cinco: 5, five: 5, cinq: 5, funf: 5, cinque: 5, пять: 5, nam: 5,
};
/** How many glasses/times were said: "2 vasos", "dos vasos", "un vaso" (1 by default). */
function amountIn(f) {
  const d = /(?<!\d)(\d{1,2})(?!\d)/u.exec(f);
  if (d) return Math.min(99, Math.max(1, Number(d[1])));
  for (const t of f.split(' ')) if (NUM[t]) return NUM[t];
  return 1;
}

const skipWords = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'mi', 'mis', 'my', 'the', 'a', 'an', 'of', 'called', 'named', 'para', 'sobre', 'to', 'for',
  'du', 'des', 'le', 'les', 'une', 'mon', 'ma', 'mes', 'der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen', 'di', 'della', 'il', 'lo', 'gli',
  'o', 'os', 'as', 'meu', 'minha', 'um', 'uma', 'mein', 'meine', 'namens', 'with', 'about', 'on']);
/** The words after a habit word, minus the little ones ("de", "the", "called"): the name she hears. */
function nameAfter(src, f, end) {
  const rest = src.slice(end);
  const re = /\S+/gu;
  let m;
  while ((m = re.exec(f.slice(end)))) {
    const tok = m[0].replace(/^[-–—:,.'"]+|[.!?]+$/gu, '');
    if (skipWords.has(tok)) continue;
    return rest.slice(m.index).replace(/[\s.!?]+$/u, '').replace(/\s+\d+(?:[.,]\d+)?(?:\s+\p{L}+)?$/u, '').trim();
  }
  return '';
}

/** Which of the three starter habits a text is about, by its word ("agua", "gym", "leer"…), or ''. */
function keyOf(text) {
  const f = fold(text);
  if (WATER_KW.test(f)) return 'water';
  if (EX_KW.test(f)) return 'exercise';
  if (READ_KW.test(f)) return 'reading';
  return '';
}
const nameKey = (s) => fold(s).replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The unit to show: a starter habit's in her words, a habit of your own in the unit you gave it. */
const unitOf = (h, t) => (h.key ? t.unit : h.unit || t.unit);
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const clip = (s) => String(s ?? '').slice(0, 40);

/** The habit whose name is this text, or the one of its starter word. */
function habitByName(list, name) {
  const k = nameKey(name);
  if (!k) return null;
  const byName = list.find((h) => nameKey(h.name) === k);
  if (byName) return byName;
  const key = keyOf(k);
  return (key && list.find((h) => h.key === key)) || null;
}
/** A habit whose own name is said in the sentence, as a whole word (for "hice meditar"). */
function ownMatch(f, list) {
  for (const h of list) {
    const k = nameKey(h.name);
    if (k.length >= 2 && new RegExp(`(?<![\\p{L}])${escapeRe(k)}(?![\\p{L}])`, 'u').test(f)) return h;
  }
  return null;
}
const keyWordIn = (f) => (WATER_KW.test(f) ? 'water' : EX_KW.test(f) ? 'exercise' : READ_KW.test(f) ? 'reading' : '');

function keyLog(key, f, list) {
  const h = list.find((x) => x.key === key) || null;
  return { kind: 'log', id: h ? h.id : null, key, add: key === 'water' ? amountIn(f) : 1 };
}
function logIn(f, list) {
  if (WATER_V.test(f) && WATER_KW.test(f)) return keyLog('water', f, list);
  if ((EX_V.test(f) && EX_KW.test(f)) || EX_STAND.test(f)) return keyLog('exercise', f, list);
  if (READ_V.test(f) && (READ_KW.test(f) || TIME_TRIG.test(f))) return keyLog('reading', f, list);
  if (OWN_DONE.test(f)) {
    const h = ownMatch(f, list);
    if (h) return { kind: 'log', id: h.id, key: h.key || '', add: 1 };
  }
  return null;
}

/**
 * What she understood about your habits, or null when it is not about them.
 * habits: the book's habits; lang: the language she answers in (the words are understood in all 9).
 */
export function parse(text, habits = [], lang = 'es') {
  const src = tidy(text);
  if (!src || src.split(' ').length > 30) return null;
  const f = fold(src);
  const list = Array.isArray(habits) ? habits : [];
  const hab = HABIT.exec(f);
  // a reminder ("recuérdame tomar agua cada día a las 8") is only a habit when it names one
  if (!hab && REMIND.test(f)) return null;
  const own = ownMatch(f, list);
  const kw = keyWordIn(f);

  // «quita el último vaso de agua»: the last entry, not the habit
  if (!hab && DEL_V.test(f) && LAST_ONE.test(f) && (kw || own) && !CREATE_V.test(f)) {
    const h = own || (kw && list.find((x) => x.key === kw)) || null;
    return { kind: 'undo', id: h ? h.id : null, key: h ? h.key : kw };
  }
  if (UNDO_V.test(f) && (hab || kw || own)) {
    const h = own || (kw && list.find((x) => x.key === kw)) || null;
    return { kind: 'undo', id: h ? h.id : null, key: h ? h.key : kw };
  }
  if (hab && DEL_V.test(f)) {
    const name = nameAfter(src, f, hab.index + hab[0].length);
    if (!name) return null;
    const h = habitByName(list, name);
    return { kind: 'delete', id: h ? h.id : null, name: h ? h.name : clip(name) };
  }
  if (hab) {
    const before = f.slice(0, hab.index);
    if (CREATE_V.test(before) || (WANT_V.test(f) && INDEF.test(before))) {
      const name = nameAfter(src, f, hab.index + hab[0].length);
      if (!name) return null;
      const key = keyOf(name);
      if (key) {
        const tpl = TEMPLATES[key];
        return { kind: 'create', name: words(lang).names[key], key, goal: tpl.goal, unit: key === 'water' ? words(lang).unit : '', days: null };
      }
      return { kind: 'create', name: clip(capital(name)), key: '', goal: 1, unit: '', days: null };
    }
  }
  const lg = logIn(f, list);
  if (lg && NEGATED.test(f)) {
    // (1.17 audit) «no hice ejercicio hoy» / «no tomé ese vaso»: it was NOT done. Never counted as done; «ese / el último» takes the last one back.
    if (LAST_ONE.test(f) && lg.id) return { kind: 'undo', id: lg.id, key: lg.key };
    return null;
  }
  if (lg) return lg;
  if (hab || STREAK.test(f)) {
    const h = own || (kw && list.find((x) => x.key === kw)) || null;
    return { kind: 'ask', id: h ? h.id : null, key: h ? h.key : kw };
  }
  return null;
}

/** The habit a reminder's text is about: its name ("meditar") or its starter word ("tomar agua" → water). Null when none. */
export function habitIn(text, habits = []) {
  const f = fold(tidy(text));
  const list = Array.isArray(habits) ? habits : [];
  const own = ownMatch(f, list);
  if (own) return own;
  const kw = keyWordIn(f);
  return (kw && list.find((h) => h.key === kw)) || null;
}

// ---------- her lines ----------
const pickWith = (pick) => (typeof pick === 'function' ? pick : first);

/** "Listo, hábito «Agua» creado. Meta: 8 vasos." */
export function lineCreated(lang, h, pick = first) {
  const t = words(lang);
  const meta = h.kind === 'count' ? `${h.goal} ${unitOf(h, t)}` : t.metaCheck;
  return fill(pickWith(pick)(t.created), { name: h.name, meta });
}

/**
 * After a log: "Agua: 3/8 vasos." plus the streak, a milestone (MILESTONES) or "racha nueva, sin drama" after a broken one.
 * before/after: the habit before and after logHabit; now: the moment.
 */
export function lineLog(lang, before, after, now = Date.now(), pick = first) {
  const t = words(lang);
  const p = pickWith(pick);
  const key = dayKey(now);
  const n = countOn(after, key);
  const met = metOn(after, key);
  const counted = after.kind === 'count';
  const progress = met ? (counted ? t.metWord : t.checkDone) : counted ? `${n}/${after.goal} ${unitOf(after, t)}` : t.pending;
  const parts = [fill(p(t.logBase), { name: after.name, progress })];
  const cur = streakOf(after, now).current;
  const prev = before ? streakOf(before, now).current : 0;
  const bestBefore = before ? Number(before.best) || 0 : 0;
  if (cur === 1 && prev === 0 && bestBefore >= 2) parts.push(p(t.restart));
  else if (MILESTONES.includes(cur) && cur > prev) parts.push(fill(p(t.milestone), { n: cur }));
  else if (cur >= 2) parts.push(fill(p(t.streak), { n: cur }));
  return parts.join(' ');
}

/** "Hoy llevas 1 de 2 listos. Agua: 3/8 vasos, racha 3; Lectura: hecho hoy, racha 1." Empty list: lineNone. */
export function lineAsk(lang, list, pick = first) {
  if (!Array.isArray(list) || !list.length) return lineNone(lang, pick);
  const t = words(lang);
  const due = list.filter((x) => x.scheduled);
  const done = due.filter((x) => x.met).length;
  const details = list
    .map((x) => {
      const prog = x.met ? (x.kind === 'count' ? t.metWord : t.checkDone) : x.kind === 'count' ? `${x.count}/${x.goal} ${x.key ? t.unit : x.unit || t.unit}` : t.pending;
      return `${x.name}: ${prog}, ${t.streakWord} ${x.streak}`;
    })
    .join('; ');
  return fill(pickWith(pick)(t.ask), { done, total: due.length, details });
}

export function lineNone(lang, pick = first) {
  return pickWith(pick)(words(lang).none);
}
export function lineDeleteAsk(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).deleteAsk), { name });
}
export function lineDeleted(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).deleted), { name });
}
export function lineKept(lang, pick = first) {
  return pickWith(pick)(words(lang).kept);
}
export function lineUndo(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).undo), { name });
}
/** "¿Creo el hábito de agua?" for a starter word she heard but the book does not have yet. */
export function lineOfferCreate(lang, key, pick = first) {
  const t = words(lang);
  return fill(pickWith(pick)(t.offer), { name: t.names[key] || key });
}
export function lineMax(lang, pick = first) {
  return fill(pickWith(pick)(words(lang).max), { n: MAX_HABITS });
}
export function lineExists(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).exists), { name });
}
export function lineNotFound(lang, name, pick = first) {
  return fill(pickWith(pick)(words(lang).notFound), { name });
}
