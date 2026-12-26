// Widgets a tu medida (1.18): "hazme un widget con la hora y la batería en rosa". Her AI writes the design as JSON (never code);
// widgets-core.js checks it and builds a clean design from Capri's own pieces. This file asks the AI (90 s, one repair round),
// falls back to keywords when there is no AI or it fails (and says so), saves the designs on this phone (localStorage
// capri.widgets) and in the account copy (memory.json, key `widgets`), tells the Android side (widget:sync), and offers to put
// the new widget on the Home screen (widget:pin). The only thing the AI gets is the person's sentence (promptFor).

import { call, send } from './native.js';
import { yesNo } from './phone-act-core.js';
import {
  parse, promptFor, repairPrompt, validate, fallbackSpec, emptyBook, readBook, prune, addDesign, removeDesign, findByName,
  toNative, describe, normalize, MAX_DESIGNS,
} from './widgets-core.js';

export const KEY = 'capri.widgets';
const TIMEOUT_MS = 90 * 1000; // the AI takes 20-60 s; past this it is a failure, not a wait
const PENDING_MS = 25 * 1000; // after "¿qué widget?", the next thing you say is the idea
const PIN_MS = 60 * 1000; // after "¿lo pongo en tu pantalla?", a «sí» pins it
const RECENT_MS = 3 * 60 * 1000; // after a make or an edit, «hazlo más grande» is about that widget
const MAX_WORDS = 30;
const RESTORE_MS = 4000; // the account copy (memory.json) may not be read yet on the first tick

// What the change words mean for an edit without AI (fallbackEdit): bigger, smaller, and taking something out.
const BIGGER = /grand|bigger|larger|größer|grosso|大き|lớn|больш|крупн|maior|più grand|to hơn|mas grand|más grand/iu;
const SMALLER = /peque|chic|small|smaller|petit|klein|piccol|小さ|nhỏ|меньш|menor|meno|moins/iu;
const TAKE_OUT = /quít|elimin|borr|remov|retir|supprim|enlev|rimuov|togli|entfern|lösch|удал|убер|xóa|xoá|bỏ|gỡ|削除|消し|外し|tira|apaga|erase|delete|drop|trash/iu;
const SIZE_UP = { s: 'm', m: 'l', l: 'l' };
const SIZE_DOWN = { s: 's', m: 's', l: 'm' };
const DEFAULT_ROWS = 'clock,date,line';

const T = {
  es: {
    ask: '¿Qué widget quieres? Dime, por ejemplo: «hora, batería y una frase en rosa».',
    working: 'Lo estoy diseñando, tarda entre 20 y 60 segundos…',
    noAi: 'No tengo una IA conectada, así que lo armé con palabras clave. Puede no quedar exacto.',
    noAnswer: 'Mi IA no respondió a tiempo, así que lo armé con palabras clave. Puede no quedar exacto.',
    badAi: 'La IA no me dio un diseño que pueda usar, así que lo armé con palabras clave. Puede no quedar exacto.',
    made: 'Listo, hice «{name}» ({desc}).',
    askPin: '¿Lo pongo en tu pantalla?',
    dropped: 'Algunas cosas no caben en un widget así y las dejé fuera.',
    unsupported: 'No puedo mostrar {what} todavía.',
    and: ' y ',
    pinned: 'Listo, ya lo puse en tu pantalla.',
    manual: 'Tu lanzador no me deja ponerlo sola. Mantén pulsada la pantalla de inicio › Widgets › Capri › «Widget a tu medida» y elígelo ahí.',
    keep: 'Vale, queda guardado en Mis widgets. Cuando quieras, dime «ponlo en mi pantalla».',
    notFound: 'No encuentro ningún widget que se llame «{name}».',
    which: '¿Cuál? Tienes: {names}.',
    none: 'Todavía no tienes widgets. Pídeme uno: «hazme un widget con la hora en rosa».',
    deleted: 'Listo, borré «{name}». Si lo tenías en tu pantalla, quítalo a mano.',
    open: 'Aquí están tus widgets.',
    edited: 'Listo, «{name}» ahora es {desc}. Si ya lo tienes en tu pantalla, se actualiza solo.',
    editNone: 'No sé a cuál widget te refieres. Dime su nombre o pídeme uno nuevo.',
    full: 'Ya tienes {max} widgets, que es el máximo. Borra uno si quieres otro.',
    noRows: 'Un widget necesita al menos una fila: hora, fecha, batería, frase o una clase.',
  },
  en: {
    ask: 'What widget do you want? Tell me, for example: “clock, battery and a quote in pink”.',
    working: 'I’m designing it, it takes 20 to 60 seconds…',
    noAi: 'I don’t have an AI connected, so I built it with keywords. It may not be exact.',
    noAnswer: 'My AI didn’t answer in time, so I built it with keywords. It may not be exact.',
    badAi: 'The AI didn’t give me a design I can use, so I built it with keywords. It may not be exact.',
    made: 'Done, I made “{name}” ({desc}).',
    askPin: 'Shall I put it on your screen?',
    dropped: 'Some things don’t fit in a widget like that, so I left them out.',
    unsupported: 'I can’t show {what} yet.',
    and: ' and ',
    pinned: 'Done, it’s on your screen now.',
    manual: 'Your launcher won’t let me place it myself. Long-press your home screen › Widgets › Capri › “Custom widget” and pick it there.',
    keep: 'Okay, it stays saved in My widgets. Whenever you want, say “put it on my screen”.',
    notFound: 'I can’t find a widget called “{name}”.',
    which: 'Which one? You have: {names}.',
    none: 'You don’t have any widgets yet. Ask me for one: “make me a widget with the clock in pink”.',
    deleted: 'Done, I deleted “{name}”. If it was on your screen, remove it by hand.',
    open: 'Here are your widgets.',
    edited: 'Done, “{name}” is now {desc}. If it’s already on your screen, it updates by itself.',
    editNone: 'I’m not sure which widget you mean. Tell me its name or ask me for a new one.',
    full: 'You already have {max} widgets, the most. Delete one if you want another.',
    noRows: 'A widget needs at least one row: clock, date, battery, quote or a class.',
  },
  fr: {
    ask: 'Quel widget veux-tu ? Dis-moi, par exemple : « heure, batterie et une phrase en rose ».',
    working: 'Je le dessine, ça prend 20 à 60 secondes…',
    noAi: 'Je n’ai pas d’IA connectée, alors je l’ai fait avec des mots-clés. Il n’est peut-être pas exact.',
    noAnswer: 'Mon IA n’a pas répondu à temps, alors je l’ai fait avec des mots-clés. Il n’est peut-être pas exact.',
    badAi: 'L’IA ne m’a pas donné de modèle utilisable, alors je l’ai fait avec des mots-clés. Il n’est peut-être pas exact.',
    made: 'C’est fait, j’ai créé « {name} » ({desc}).',
    askPin: 'Je le mets sur ton écran ?',
    dropped: 'Certaines choses ne tiennent pas dans un widget comme ça, je les ai laissées de côté.',
    unsupported: 'Je ne peux pas encore afficher {what}.',
    and: ' et ',
    pinned: 'C’est fait, il est sur ton écran.',
    manual: 'Ton lanceur ne me laisse pas le poser moi-même. Appuie longuement sur l’écran d’accueil › Widgets › Capri › « Widget sur mesure » et choisis-le là.',
    keep: 'D’accord, il reste enregistré dans Mes widgets. Quand tu veux, dis-moi « mets-le sur mon écran ».',
    notFound: 'Je ne trouve aucun widget qui s’appelle « {name} ».',
    which: 'Lequel ? Tu as : {names}.',
    none: 'Tu n’as pas encore de widget. Demande-m’en un : « fais-moi un widget avec l’heure en rose ».',
    deleted: 'C’est fait, j’ai supprimé « {name} ». S’il était sur ton écran, enlève-le à la main.',
    open: 'Voici tes widgets.',
    edited: 'C’est fait, « {name} » est maintenant {desc}. S’il est déjà sur ton écran, il se met à jour tout seul.',
    editNone: 'Je ne sais pas lequel tu veux dire. Dis-moi son nom ou demande-m’en un nouveau.',
    full: 'Tu as déjà {max} widgets, c’est le maximum. Supprimes-en un si tu veux en ajouter un autre.',
    noRows: 'Un widget a besoin d’au moins une ligne : heure, date, batterie, phrase ou un cours.',
  },
  pt: {
    ask: 'Qual widget você quer? Me diga, por exemplo: “hora, bateria e uma frase em rosa”.',
    working: 'Estou desenhando, leva de 20 a 60 segundos…',
    noAi: 'Não tenho uma IA conectada, então montei com palavras-chave. Pode não ficar exato.',
    noAnswer: 'Minha IA não respondeu a tempo, então montei com palavras-chave. Pode não ficar exato.',
    badAi: 'A IA não me deu um desenho que eu possa usar, então montei com palavras-chave. Pode não ficar exato.',
    made: 'Pronto, fiz “{name}” ({desc}).',
    askPin: 'Eu coloco na sua tela?',
    dropped: 'Algumas coisas não cabem num widget assim e deixei de fora.',
    unsupported: 'Ainda não consigo mostrar {what}.',
    and: ' e ',
    pinned: 'Pronto, já está na sua tela.',
    manual: 'Seu launcher não me deixa colocar sozinha. Segure a tela inicial › Widgets › Capri › “Widget sob medida” e escolha ali.',
    keep: 'Tudo bem, fica salvo em Meus widgets. Quando quiser, diga “coloca na minha tela”.',
    notFound: 'Não encontro nenhum widget chamado “{name}”.',
    which: 'Qual? Você tem: {names}.',
    none: 'Você ainda não tem widgets. Me peça um: “me faz um widget com a hora em rosa”.',
    deleted: 'Pronto, apaguei “{name}”. Se ele estava na sua tela, tire à mão.',
    open: 'Aqui estão seus widgets.',
    edited: 'Pronto, “{name}” agora é {desc}. Se já está na sua tela, ela se atualiza sozinha.',
    editNone: 'Não sei qual widget você quer dizer. Diga o nome dele ou me peça um novo.',
    full: 'Você já tem {max} widgets, que é o máximo. Apague um se quiser outro.',
    noRows: 'Um widget precisa de pelo menos uma linha: hora, data, bateria, frase ou uma aula.',
  },
  ru: {
    ask: 'Какой виджет сделать? Скажи, например: «время, батарея и фраза розовым».',
    working: 'Рисую, это займёт 20–60 секунд…',
    noAi: 'ИИ не подключён, так что я сделала виджет по ключевым словам. Он может выйти не совсем точным.',
    noAnswer: 'Мой ИИ не ответил вовремя, так что я сделала виджет по ключевым словам. Он может выйти не совсем точным.',
    badAi: 'ИИ не дал мне годный дизайн, так что я сделала виджет по ключевым словам. Он может выйти не совсем точным.',
    made: 'Готово, сделала «{name}» ({desc}).',
    askPin: 'Поставить его на твой экран?',
    dropped: 'Некоторые вещи в виджет такого размера не поместились, я их убрала.',
    unsupported: 'Пока не могу показать: {what}.',
    and: ' и ',
    pinned: 'Готово, он на твоём экране.',
    manual: 'Лаунчер не даёт мне поставить его самой. Зажми главный экран › Виджеты › Capri › «Виджет на заказ» и выбери его там.',
    keep: 'Хорошо, он сохранён в «Мои виджеты». Когда захочешь, скажи «поставь на мой экран».',
    notFound: 'Не нахожу виджет с названием «{name}».',
    which: 'Какой? У тебя есть: {names}.',
    none: 'Виджетов пока нет. Попроси: «сделай виджет с часами розовым».',
    deleted: 'Готово, я удалила «{name}». Если он был на экране, убери его вручную.',
    open: 'Вот твои виджеты.',
    edited: 'Готово, «{name}» теперь {desc}. Если он уже на экране, он обновится сам.',
    editNone: 'Не понимаю, о каком виджете речь. Скажи его название или попроси новый.',
    full: 'Уже есть {max} виджетов, это максимум. Удали один, если хочешь другой.',
    noRows: 'Виджету нужна хотя бы одна строка: время, дата, батарея, фраза или занятие.',
  },
  vi: {
    ask: 'Bạn muốn widget thế nào? Ví dụ: “giờ, pin và một câu màu hồng”.',
    working: 'Mình đang thiết kế, mất khoảng 20 đến 60 giây…',
    noAi: 'Mình chưa kết nối AI nên đã làm bằng từ khóa. Có thể chưa đúng ý bạn.',
    noAnswer: 'AI của mình không trả lời kịp nên mình làm bằng từ khóa. Có thể chưa đúng ý bạn.',
    badAi: 'AI không đưa được thiết kế dùng được nên mình làm bằng từ khóa. Có thể chưa đúng ý bạn.',
    made: 'Xong, mình đã làm “{name}” ({desc}).',
    askPin: 'Mình đặt lên màn hình của bạn nhé?',
    dropped: 'Một số thứ không vừa với widget kiểu này nên mình đã bỏ ra.',
    unsupported: 'Hiện mình chưa hiển thị được {what}.',
    and: ' và ',
    pinned: 'Xong, widget đã nằm trên màn hình của bạn.',
    manual: 'Trình chạy của máy không cho mình tự đặt. Giữ màn hình chính › Widget › Capri › “Widget tùy chỉnh” rồi chọn ở đó.',
    keep: 'Được, widget được lưu trong Widget của tôi. Khi nào muốn, bạn nói “đặt lên màn hình của tôi”.',
    notFound: 'Mình không tìm thấy widget nào tên “{name}”.',
    which: 'Cái nào? Bạn có: {names}.',
    none: 'Bạn chưa có widget nào. Hãy nhờ mình: “làm widget giờ màu hồng”.',
    deleted: 'Xong, mình đã xóa “{name}”. Nếu nó đang ở màn hình, bạn hãy gỡ tay nhé.',
    open: 'Đây là các widget của bạn.',
    edited: 'Xong, “{name}” giờ là {desc}. Nếu đang ở màn hình thì nó sẽ tự cập nhật.',
    editNone: 'Mình không rõ bạn muốn nói widget nào. Hãy cho mình tên của nó hoặc nhờ làm cái mới.',
    full: 'Bạn đã có {max} widget, đó là tối đa. Xóa bớt một cái nếu muốn thêm.',
    noRows: 'Widget cần ít nhất một dòng: giờ, ngày, pin, câu hoặc một lớp học.',
  },
  ja: {
    ask: 'どんなウィジェットにする？ たとえば「時計とバッテリーとピンクのフレーズ」みたいに教えて。',
    working: '作ってるね。20〜60秒くらいかかるよ…',
    noAi: 'AIがつながっていないので、キーワードで作ったよ。思い通りでないかもしれない。',
    noAnswer: 'AIが間に合わなかったので、キーワードで作ったよ。思い通りでないかもしれない。',
    badAi: 'AIが使えるデザインをくれなかったので、キーワードで作ったよ。思い通りでないかもしれない。',
    made: '「{name}」を作ったよ（{desc}）。',
    askPin: '画面に置こうか？',
    dropped: 'ウィジェットに収まらないものがあったので、外したよ。',
    unsupported: '{what}はまだ表示できないよ。',
    and: 'と',
    pinned: '画面に置いたよ。',
    manual: 'ランチャーが自動では置かせてくれないみたい。ホーム画面を長押し › ウィジェット › Capri › 「カスタムウィジェット」から選んでね。',
    keep: 'わかった、「マイウィジェット」に残しておくね。置きたくなったら「画面に置いて」と言ってね。',
    notFound: '「{name}」という名前のウィジェットは見つからないよ。',
    which: 'どれ？ あるのは: {names}。',
    none: 'まだウィジェットがないよ。「ピンクの時計のウィジェットを作って」と頼んでね。',
    deleted: '「{name}」を削除したよ。画面に置いていたら、手で外してね。',
    open: 'これがあなたのウィジェットだよ。',
    edited: '「{name}」を{desc}にしたよ。画面に置いてあれば、自動で更新されるよ。',
    editNone: 'どのウィジェットのことかわからないよ。名前を教えるか、新しいのを頼んでね。',
    full: 'ウィジェットはもう{max}個で上限だよ。別のを作るなら、どれか消してね。',
    noRows: 'ウィジェットには少なくとも1行必要だよ：時計、日付、バッテリー、フレーズ、授業のどれか。',
  },
  de: {
    ask: 'Welches Widget soll es sein? Sag zum Beispiel: „Uhr, Akku und ein Satz in Rosa“.',
    working: 'Ich entwerfe es, das dauert 20 bis 60 Sekunden…',
    noAi: 'Ich habe keine KI verbunden, also habe ich es mit Stichwörtern gebaut. Es ist vielleicht nicht genau.',
    noAnswer: 'Meine KI hat nicht rechtzeitig geantwortet, also habe ich es mit Stichwörtern gebaut. Es ist vielleicht nicht genau.',
    badAi: 'Die KI hat mir keinen brauchbaren Entwurf gegeben, also habe ich es mit Stichwörtern gebaut. Es ist vielleicht nicht genau.',
    made: 'Erledigt, ich habe „{name}“ gemacht ({desc}).',
    askPin: 'Soll ich es auf deinen Bildschirm legen?',
    dropped: 'Manche Sachen passen so nicht in ein Widget, die habe ich weggelassen.',
    unsupported: 'Ich kann {what} noch nicht anzeigen.',
    and: ' und ',
    pinned: 'Erledigt, es ist auf deinem Bildschirm.',
    manual: 'Dein Launcher lässt mich es nicht selbst platzieren. Halte den Startbildschirm gedrückt › Widgets › Capri › „Eigenes Widget“ und wähle es dort aus.',
    keep: 'Gut, es bleibt in Meine Widgets gespeichert. Wenn du willst, sag „stell es auf meinen Bildschirm“.',
    notFound: 'Ich finde kein Widget namens „{name}“.',
    which: 'Welches? Du hast: {names}.',
    none: 'Du hast noch keine Widgets. Bitte mich um eins: „Mach mir ein Widget mit der Uhr in Rosa“.',
    deleted: 'Erledigt, ich habe „{name}“ gelöscht. Falls es auf deinem Bildschirm war, entfern es von Hand.',
    open: 'Hier sind deine Widgets.',
    edited: 'Erledigt, „{name}“ ist jetzt {desc}. Wenn es schon auf deinem Bildschirm ist, aktualisiert es sich von selbst.',
    editNone: 'Ich weiß nicht, welches Widget du meinst. Sag mir den Namen oder bitte um ein neues.',
    full: 'Du hast schon {max} Widgets, das ist das Maximum. Lösch eins, wenn du ein anderes willst.',
    noRows: 'Ein Widget braucht mindestens eine Zeile: Uhr, Datum, Akku, Satz oder einen Termin.',
  },
  it: {
    ask: 'Quale widget vuoi? Dimmelo, per esempio: «ora, batteria e una frase in rosa».',
    working: 'Lo sto disegnando, ci vogliono 20-60 secondi…',
    noAi: 'Non ho un’IA collegata, quindi l’ho fatto con parole chiave. Potrebbe non essere esatto.',
    noAnswer: 'La mia IA non ha risposto in tempo, quindi l’ho fatto con parole chiave. Potrebbe non essere esatto.',
    badAi: 'L’IA non mi ha dato un progetto utilizzabile, quindi l’ho fatto con parole chiave. Potrebbe non essere esatto.',
    made: 'Fatto, ho creato «{name}» ({desc}).',
    askPin: 'Lo metto sulla tua schermata?',
    dropped: 'Alcune cose non entrano in un widget così, le ho lasciate fuori.',
    unsupported: 'Non posso ancora mostrare {what}.',
    and: ' e ',
    pinned: 'Fatto, è sulla tua schermata.',
    manual: 'Il tuo launcher non mi lascia metterlo da sola. Tieni premuta la schermata home › Widget › Capri › «Widget su misura» e scegline uno lì.',
    keep: 'Va bene, resta salvato in I miei widget. Quando vuoi, dimmi «mettilo sulla mia schermata».',
    notFound: 'Non trovo nessun widget che si chiami «{name}».',
    which: 'Quale? Hai: {names}.',
    none: 'Non hai ancora widget. Chiedimene uno: «fammi un widget con l’ora in rosa».',
    deleted: 'Fatto, ho eliminato «{name}». Se era sulla schermata, toglilo a mano.',
    open: 'Ecco i tuoi widget.',
    edited: 'Fatto, «{name}» ora è {desc}. Se è già sulla schermata, si aggiorna da solo.',
    editNone: 'Non so a quale widget ti riferisci. Dimmi il nome o chiedimene uno nuovo.',
    full: 'Hai già {max} widget, il massimo. Eliminane uno se ne vuoi un altro.',
    noRows: 'Un widget ha bisogno di almeno una riga: ora, data, batteria, frase o una lezione.',
  },
};

const fill = (line, vars) => String(line).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const joinWith = (list, sep) => list.join(sep);

/**
 * Edit without an AI: the change is read from the sentence with the keyword fallback. Only what the sentence names changes:
 * a size word (bigger, smaller), a theme word, the modules it names (added, or taken out with a remove word).
 */
function fallbackEdit(prev, idea, lang) {
  const fb = fallbackSpec(idea, lang);
  const named = fb.rows.map((r) => r.m);
  const mods = named.join(',') === DEFAULT_ROWS ? [] : named; // the default rows are not something she was told
  let rows = prev.rows.map((r) => ({ ...r }));
  if (mods.length && TAKE_OUT.test(idea)) rows = rows.filter((r) => !mods.includes(r.m));
  else for (const m of mods) if (!rows.some((r) => r.m === m)) rows.push({ m });
  let size = prev.size;
  if (BIGGER.test(idea)) size = SIZE_UP[prev.size];
  else if (SMALLER.test(idea)) size = SIZE_DOWN[prev.size];
  else if (fb.size !== 'm') size = fb.size;
  const theme = fb.theme !== 'cyber' ? fb.theme : prev.theme;
  return validate({ ...prev, size, theme, rows }, lang);
}

// On the PC the widget is a card on the desktop (no launcher): only these three lines change
const DESK = {
  es: { askPin: '¿Lo pongo en tu escritorio?', pinned: 'Listo, ya está en tu escritorio.', manual: 'No pude ponerlo en tu escritorio. Pídemelo otra vez o ábrelo desde Mi Capri › Mis widgets.' },
  en: { askPin: 'Shall I put it on your desktop?', pinned: 'Done, it’s on your desktop now.', manual: 'I couldn’t put it on your desktop. Ask me again or open it from My Capri › My widgets.' },
  fr: { askPin: 'Je le mets sur ton bureau ?', pinned: 'C’est fait, il est sur ton bureau.', manual: 'Je n’ai pas pu le mettre sur ton bureau. Redemande-moi ou ouvre-le depuis Mon Capri › Mes widgets.' },
  pt: { askPin: 'Eu coloco na sua área de trabalho?', pinned: 'Pronto, já está na sua área de trabalho.', manual: 'Não consegui colocar na sua área de trabalho. Peça de novo ou abra em Minha Capri › Meus widgets.' },
  ru: { askPin: 'Поставить его на твой рабочий стол?', pinned: 'Готово, он на твоём рабочем столе.', manual: 'Не получилось поставить на рабочий стол. Попроси ещё раз или открой его в Моя Capri › Мои виджеты.' },
  vi: { askPin: 'Mình đặt lên màn hình nền của bạn nhé?', pinned: 'Xong, widget đã nằm trên màn hình nền của bạn.', manual: 'Mình không đặt được lên màn hình nền. Nhờ mình lại hoặc mở trong Capri của tôi › Widget của tôi.' },
  ja: { askPin: 'デスクトップに置こうか？', pinned: 'デスクトップに置いたよ。', manual: 'デスクトップに置けなかったよ。もう一度頼むか、マイCapri › マイウィジェットから開いてね。' },
  de: { askPin: 'Soll ich es auf deinen Desktop legen?', pinned: 'Erledigt, es ist auf deinem Desktop.', manual: 'Ich konnte es nicht auf deinen Desktop legen. Frag mich noch mal oder öffne es unter Mein Capri › Meine Widgets.' },
  it: { askPin: 'Lo metto sul tuo desktop?', pinned: 'Fatto, è sul tuo desktop.', manual: 'Non sono riuscita a metterlo sul tuo desktop. Chiedimelo di nuovo o aprilo da Il mio Capri › I miei widget.' },
};
const onPc = () => !!globalThis.capriDesktop;
/** The texts of a language: the phone's, with the three desktop lines swapped in on the PC. */
const textsOf = (L) => (onPc() && DESK[L] ? { ...T[L], ...DESK[L] } : T[L]);

export function widgets(dev, deps = {}) {
  let lastMade = null; // { id, at }: the design just made or changed
  let pinAsk = null; // { id, until }: «¿lo pongo en tu pantalla?» waiting for her «sí»
  let nameAsk = null; // { until }: «¿qué widget?» waiting for the idea
  const lang = () => (T[dev.brain?.lang] ? dev.brain.lang : 'en');
  const readMem = () => (deps.readMemory ?? dev.readMemory)?.();
  const writeMem = (patch) => (deps.saveMemory ?? dev.saveMemory)?.(patch);

  /** The saved designs (never throws: a broken copy is an empty book). */
  function load() {
    try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
  }

  /** The native side draws these (Kotlin keeps a copy in SharedPreferences). Never throws. */
  function syncNative() {
    const designs = load().designs.map((d) => toNative(d, lang()));
    return call('widget:sync', { designs }).then(() => true, () => false);
  }

  /** Writes the book here, in the account copy, and to the Android side. */
  function save(book) {
    const clean = prune(book);
    try { localStorage.setItem(KEY, JSON.stringify(clean)); } catch { /* full or private: nothing is kept */ }
    try { writeMem({ widgets: clean }); } catch { /* memory not read yet: it's written after it is */ }
    syncNative();
    return clean;
  }

  /**
   * The account copy (memory.json) and this phone's copy together: a design only the account has is brought here, one only
   * here stays. Saved only when something was brought.
   */
  function restoreRaw(raw) {
    const mirror = readBook(raw);
    const local = load();
    const have = new Set(local.designs.map((d) => d.id));
    const extra = mirror.designs.filter((d) => !have.has(d.id));
    if (extra.length) save({ v: 1, designs: [...local.designs, ...extra] });
  }

  const recent = () => !!lastMade && Date.now() - lastMade.at < RECENT_MS;
  const names = (book) => joinWith(book.designs.map((d) => d.name), ', ');

  /** What she understood: { kind: 'widgets', parsed } for her chat (chat.asked), or null. Reads only. */
  function asked(text) {
    const said = String(text ?? '').trim();
    if (!said) return null;
    const now = Date.now();
    if (pinAsk && now < pinAsk.until) {
      const a = yesNo(said);
      if (a === 'yes') return { kind: 'widgets', parsed: { kind: 'pin-yes' } };
      if (a === 'no') return { kind: 'widgets', parsed: { kind: 'pin-no' } };
    }
    const parsed = parse(said, lang(), { recent: recent() });
    if (parsed) return { kind: 'widgets', parsed };
    if (nameAsk && now < nameAsk.until && said.split(/\s+/).length <= MAX_WORDS) return { kind: 'widgets', parsed: { kind: 'make', idea: said } };
    return null;
  }

  // one message to her AI, with a time limit: the text it answered, or null
  async function askAi(messages) {
    let guard;
    const timedOut = new Promise((r) => { guard = setTimeout(() => r({ ok: false, error: 'timeout' }), TIMEOUT_MS); });
    try {
      const res = await Promise.race([
        window.host.chatSend({ id: Date.now(), messages }).catch((err) => ({ ok: false, error: err.message })),
        timedOut,
      ]);
      return res?.ok ? res.text : null;
    } finally {
      clearTimeout(guard);
    }
  }

  /** A design from her AI (checked, one repair round), or from the keywords when there is no AI or it fails. */
  async function design(idea, prev) {
    const L = lang();
    const status = await Promise.resolve().then(() => window.host.chatStatus()).catch(() => ({ ok: false }));
    const fallback = (note) => ({ ...(prev ? fallbackEdit(prev, idea, L) : { spec: fallbackSpec(idea, L), dropped: [] }), unsupported: [], note });
    if (!status?.ok) return fallback('noAi');
    let raw = await askAi(prev ? promptFor(idea, L, prev) : promptFor(idea, L));
    if (raw == null) return fallback('noAnswer');
    let v = validate(raw, L);
    if (!v.ok) { // one repair round: her AI fixes what the checks listed
      raw = await askAi(repairPrompt(raw, v.errors, L));
      if (raw == null) return fallback('noAnswer');
      v = validate(raw, L);
      if (!v.ok) return fallback('badAi');
    }
    return { spec: v.spec, dropped: v.dropped, unsupported: v.unsupported, note: '' };
  }

  /** The reply's extra lines: what was left out and what she can't show, in plain words. */
  function extrasOf(made, L) {
    const t = textsOf(L);
    const out = [];
    if (made.dropped?.length) out.push(t.dropped);
    if (made.unsupported?.length) out.push(fill(t.unsupported, { what: joinWith(made.unsupported, t.and) }));
    return out.join(' ');
  }

  function say(text, face = 'look') {
    dev.capri?.pulse?.();
    dev.panel?.say?.({ kind: 'info', face, line: text, quote: '', hold: null }); // shown while her AI works
  }

  async function make(idea) {
    const L = lang();
    const t = textsOf(L);
    if (!idea) {
      nameAsk = { until: Date.now() + PENDING_MS };
      return { line: t.ask, face: 'look' };
    }
    nameAsk = null;
    const book = load();
    if (book.designs.length >= MAX_DESIGNS) return { line: fill(t.full, { max: MAX_DESIGNS }), face: 'aside' };
    say(t.working);
    const got = await design(idea, null);
    const r = addDesign(book, { ...got.spec, id: '' }); // a new design: never replaces one by an id the AI made up
    if (!r.spec) return { line: fill(t.full, { max: MAX_DESIGNS }), face: 'aside' };
    save(r.book);
    lastMade = { id: r.spec.id, at: Date.now() };
    pinAsk = { id: r.spec.id, until: Date.now() + PIN_MS };
    const made = fill(t.made, { name: r.spec.name, desc: describe(r.spec, L) });
    const head = got.note ? `${t[got.note]} ` : '';
    const extra = extrasOf(got, L);
    return { line: `${head}${made}${extra ? ` ${extra}` : ''} ${t.askPin}`, face: 'smug' };
  }

  async function edit(idea) {
    const L = lang();
    const t = textsOf(L);
    const book = load();
    const prev = recent() ? book.designs.find((d) => d.id === lastMade.id) : null;
    if (!prev) return { line: t.editNone, face: 'look' };
    say(t.working);
    const got = await design(idea, prev);
    const r = addDesign(book, { ...got.spec, id: prev.id }); // the same design, changed
    if (!r.spec) return { line: t.noRows, face: 'aside' };
    save(r.book);
    lastMade = { id: prev.id, at: Date.now() };
    const head = got.note ? `${t[got.note]} ` : '';
    const extra = extrasOf(got, L);
    return { line: `${head}${fill(t.edited, { name: r.spec.name, desc: describe(r.spec, L) })}${extra ? ` ${extra}` : ''}`, face: 'smug' };
  }

  /** Puts the design on the Home screen: { ok, supported }. The launcher may refuse (supported false). */
  async function pinDesign(id) {
    const res = await call('widget:pin', { id }).catch(() => null);
    return { ok: !!res?.ok && res.supported !== false, supported: res?.supported !== false };
  }

  async function pinNow(id) {
    const t = textsOf(lang());
    pinAsk = null;
    const got = await pinDesign(id);
    return got.ok ? { line: t.pinned, face: 'smug' } : { line: t.manual, face: 'look' };
  }

  async function remove(name) {
    const L = lang();
    const t = textsOf(L);
    const book = load();
    if (!book.designs.length) return { line: t.none, face: 'look' };
    const d = name ? findByName(book, name) : (book.designs.length === 1 ? book.designs[0] : null);
    if (!d) return { line: fill(name ? t.notFound : t.which, { name, names: names(book) }), face: 'aside' };
    save(removeDesign(book, d.id));
    call('widget:remove', { id: d.id }).catch(() => {});
    if (lastMade?.id === d.id) lastMade = null;
    return { line: fill(t.deleted, { name: d.name }), face: 'smug' };
  }

  async function pinNamed(name) {
    const L = lang();
    const t = textsOf(L);
    const book = load();
    const d = name ? findByName(book, name)
      : (recent() ? book.designs.find((x) => x.id === lastMade.id) : null) || (book.designs.length === 1 ? book.designs[0] : null);
    if (!d) {
      if (name) return { line: fill(t.notFound, { name }), face: 'aside' };
      return book.designs.length ? { line: fill(t.which, { names: names(book) }), face: 'look' } : { line: t.none, face: 'look' };
    }
    return pinNow(d.id);
  }

  /** Do it: { line, face }, or null. */
  async function run(want) {
    const t = textsOf(lang());
    const p = want?.parsed ?? {};
    switch (p.kind) {
      case 'make': return make(String(p.idea ?? '').trim());
      case 'edit': return edit(String(p.idea ?? '').trim());
      case 'delete': return remove(p.name || '');
      case 'pin': return pinNamed(p.name || '');
      case 'pin-yes': {
        const id = pinAsk?.id;
        pinAsk = null;
        return id ? pinNow(id) : null;
      }
      case 'pin-no':
        pinAsk = null;
        return { line: t.keep, face: 'aside' };
      case 'open':
        send('page:open', { page: 'widgets' }); // the page: Mi Capri › Mis widgets (PageActivity)
        return { line: t.open, face: 'look' };
      default: return null;
    }
  }

  /** For extraAsk (asks.js, and the app's chat): the same as asked + run; the answer comes as `later` (the AI can take a while). */
  function ask(text) {
    const want = asked(text);
    if (!want) return null;
    return { line: '', face: 'look', later: run(want).then((r) => r?.line ?? '', () => T[lang()].noAnswer) };
  }

  // the account copy may not be read on the first tick: once more, a little later (lists.js does the same)
  const timers = [setTimeout(() => { try { restoreRaw(readMem()?.widgets); } catch { /* no account copy yet */ } }, RESTORE_MS)];
  for (const tm of timers) tm?.unref?.(); // (node tests only: a browser has no unref)
  // the page (another WebView) changed the designs (it deleted one): the phone's copy and the account copy follow, as lists does
  globalThis.addEventListener?.('storage', (e) => { if (e.key === KEY) { try { syncNative(); writeMem({ widgets: load() }); } catch { /* next change */ } } });
  syncNative(); // once at start: the Android side has the designs before anyone asks

  return { asked, run, ask, load, save, restoreRaw, syncNative, pinDesign, list: () => load().designs };
}
