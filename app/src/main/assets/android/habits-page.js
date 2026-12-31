// (1.17.0) The page where your habits are kept and counted (habits.html): a card per habit with today's count, the streak, the last
// seven days, a big button to count it, and a small «Ajustes» for the goal, the days, undo and delete. The same book Capri counts by
// voice (habits.js, localStorage capri.habits). It is a help to keep your own count, never medical advice.
import { loadBook, saveBook, templateName, unitFor } from './habits.js';
import { dayKey, makeHabit, logHabit, undoLast, summary, streakOf, weekStrip, isScheduled, countOn, metOn, TEMPLATES, MAX_HABITS, MAX_NAME } from './habits-core.js';
import { lineLog } from './habits-words.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const I18N = {
  es: { title: 'Hábitos', kicker: '// TUS HÁBITOS', intro: 'Lleva la cuenta de lo que quieres hacer cada día. La racha son los días seguidos que cumples.', how: 'También por voz: «Capri, tomé un vaso de agua», «hice ejercicio», «¿cómo voy con mis hábitos?».', disclaimer: 'Es una ayuda para llevar tu cuenta, no un dispositivo médico.', add: '+ Nuevo hábito', addTitle: 'Nuevo hábito', nameLabel: 'Nombre', kindLabel: 'Cómo se cuenta', kindCheck: 'Sí o no', kindCount: 'Contar', goalLabel: 'Meta', unitLabel: 'Unidad (ej. vasos)', unitDefault: 'veces', goalDown: 'Meta, menos uno', goalUp: 'Meta, más uno', save: 'Crear', cancel: 'Cancelar', templates: 'Para empezar', custom: '+ Hábito propio', todayTitle: 'Hoy', todayText: '{done} de {total} listos', todayNone: 'Aún no tienes hábitos.', todayRest: 'Hoy no toca ninguno.', todayAll: '¡Todos listos por hoy, choom!', streak: 'racha', streakLabel: 'Racha de {n} días', best: 'mejor: {n}', offDay: 'hoy no toca', doneCheck: '✓ Hecho hoy', markDone: 'Marcar hecho', plus: '+1', undo: 'Deshacer', edit: 'Ajustes', editClose: 'Cerrar ajustes', days: 'Días', everyDay: 'Todos los días', del: 'Borrar', sure: '¿Borrar? Toca otra vez', deleted: 'Borrado.', saved: 'Listo, guardado.', undone: 'Deshecho.', nothingUndo: 'No hay nada que deshacer hoy.', empty: 'Aún no tienes hábitos.', emptyText: 'Empieza con uno de estos o crea el tuyo. Cada día que cumplas suma a tu racha.', full: 'Ya tienes {n} hábitos, el máximo. Borra uno para añadir otro.', needName: 'Ponle un nombre.', exists: 'Ya tienes un hábito así.', needDay: 'Elige al menos un día.', countText: '{n} de {m} {unit}', progressOf: '{n} de {m} {unit}', pending: 'Pendiente', weekLabel: 'Últimos 7 días', weekMet: 'cumplido', weekPlan: 'programado', weekOff: 'no programado', footer: 'Es una ayuda para llevar tu cuenta, no un dispositivo médico.', back: 'Volver' },
  en: { title: 'Habits', kicker: '// YOUR HABITS', intro: 'Keep count of what you want to do each day. The streak is the days in a row you get it done.', how: 'By voice too: “Capri, I drank a glass of water”, “I worked out”, “how are my habits?”.', disclaimer: 'It’s a help to keep your own count, not a medical device.', add: '+ New habit', addTitle: 'New habit', nameLabel: 'Name', kindLabel: 'How it counts', kindCheck: 'Yes or no', kindCount: 'Count', goalLabel: 'Goal', unitLabel: 'Unit (e.g. glasses)', unitDefault: 'times', goalDown: 'Goal, minus one', goalUp: 'Goal, plus one', save: 'Create', cancel: 'Cancel', templates: 'To start', custom: '+ My own habit', todayTitle: 'Today', todayText: '{done} of {total} done', todayNone: 'You have no habits yet.', todayRest: 'Nothing is due today.', todayAll: 'All done for today, choom!', streak: 'streak', streakLabel: 'Streak of {n} days', best: 'best: {n}', offDay: 'not due today', doneCheck: '✓ Done today', markDone: 'Mark done', plus: '+1', undo: 'Undo', edit: 'Settings', editClose: 'Close settings', days: 'Days', everyDay: 'Every day', del: 'Delete', sure: 'Delete? Tap again', deleted: 'Deleted.', saved: 'Done, saved.', undone: 'Undone.', nothingUndo: 'Nothing to undo today.', empty: 'You have no habits yet.', emptyText: 'Start with one of these or make your own. Every day you get it done adds to your streak.', full: 'You have {n} habits, the maximum. Delete one to add another.', needName: 'Give it a name.', exists: 'You already have one like this.', needDay: 'Pick at least one day.', countText: '{n} of {m} {unit}', progressOf: '{n} of {m} {unit}', pending: 'Pending', weekLabel: 'Last 7 days', weekMet: 'done', weekPlan: 'scheduled', weekOff: 'not scheduled', footer: 'It’s a help to keep your own count, not a medical device.', back: 'Back' },
  fr: { title: 'Habitudes', kicker: '// TES HABITUDES', intro: 'Compte ce que tu veux faire chaque jour. La série, ce sont les jours d’affilée où tu y arrives.', how: 'Aussi à la voix : « Capri, j’ai bu un verre d’eau », « j’ai fait du sport », « comment vont mes habitudes ? ».', disclaimer: 'C’est une aide pour tenir ton propre compte, pas un dispositif médical.', add: '+ Nouvelle habitude', addTitle: 'Nouvelle habitude', nameLabel: 'Nom', kindLabel: 'Comment on compte', kindCheck: 'Oui ou non', kindCount: 'Compter', goalLabel: 'Objectif', unitLabel: 'Unité (ex. verres)', unitDefault: 'fois', goalDown: 'Objectif, moins un', goalUp: 'Objectif, plus un', save: 'Créer', cancel: 'Annuler', templates: 'Pour commencer', custom: '+ Habitude perso', todayTitle: 'Aujourd’hui', todayText: '{done} sur {total} faites', todayNone: 'Tu n’as pas encore d’habitudes.', todayRest: 'Rien de prévu aujourd’hui.', todayAll: 'Tout est fait pour aujourd’hui, choom !', streak: 'série', streakLabel: 'Série de {n} jours', best: 'record : {n}', offDay: 'pas prévu aujourd’hui', doneCheck: '✓ Fait aujourd’hui', markDone: 'Marquer fait', plus: '+1', undo: 'Annuler', edit: 'Réglages', editClose: 'Fermer les réglages', days: 'Jours', everyDay: 'Tous les jours', del: 'Supprimer', sure: 'Supprimer ? Touche encore', deleted: 'Supprimée.', saved: 'C’est fait, enregistré.', undone: 'Annulé.', nothingUndo: 'Rien à annuler aujourd’hui.', empty: 'Tu n’as pas encore d’habitudes.', emptyText: 'Commence par une de celles-ci ou crée la tienne. Chaque jour réussi ajoute à ta série.', full: 'Tu as {n} habitudes, le maximum. Supprimes-en une pour en ajouter une autre.', needName: 'Donne-lui un nom.', exists: 'Tu as déjà une habitude comme celle-ci.', needDay: 'Choisis au moins un jour.', countText: '{n} sur {m} {unit}', progressOf: '{n} sur {m} {unit}', pending: 'À faire', weekLabel: '7 derniers jours', weekMet: 'fait', weekPlan: 'prévu', weekOff: 'non prévu', footer: 'C’est une aide pour tenir ton propre compte, pas un dispositif médical.', back: 'Retour' },
  pt: { title: 'Hábitos', kicker: '// SEUS HÁBITOS', intro: 'Conte o que você quer fazer todo dia. A sequência são os dias seguidos em que você cumpre.', how: 'Também por voz: «Capri, tomei um copo de água», «fiz exercício», «como estão meus hábitos?».', disclaimer: 'É uma ajuda para manter a sua própria contagem, não um dispositivo médico.', add: '+ Novo hábito', addTitle: 'Novo hábito', nameLabel: 'Nome', kindLabel: 'Como contar', kindCheck: 'Sim ou não', kindCount: 'Contar', goalLabel: 'Meta', unitLabel: 'Unidade (ex. copos)', unitDefault: 'vezes', goalDown: 'Meta, menos um', goalUp: 'Meta, mais um', save: 'Criar', cancel: 'Cancelar', templates: 'Para começar', custom: '+ Hábito próprio', todayTitle: 'Hoje', todayText: '{done} de {total} prontos', todayNone: 'Você ainda não tem hábitos.', todayRest: 'Nada para hoje.', todayAll: 'Tudo pronto por hoje, choom!', streak: 'sequência', streakLabel: 'Sequência de {n} dias', best: 'melhor: {n}', offDay: 'hoje não', doneCheck: '✓ Feito hoje', markDone: 'Marcar feito', plus: '+1', undo: 'Desfazer', edit: 'Ajustes', editClose: 'Fechar ajustes', days: 'Dias', everyDay: 'Todos os dias', del: 'Apagar', sure: 'Apagar? Toque de novo', deleted: 'Apagado.', saved: 'Pronto, salvo.', undone: 'Desfeito.', nothingUndo: 'Nada para desfazer hoje.', empty: 'Você ainda não tem hábitos.', emptyText: 'Comece com um destes ou crie o seu. Cada dia cumprido soma à sequência.', full: 'Você já tem {n} hábitos, o máximo. Apague um para adicionar outro.', needName: 'Dê um nome.', exists: 'Você já tem um hábito assim.', needDay: 'Escolha pelo menos um dia.', countText: '{n} de {m} {unit}', progressOf: '{n} de {m} {unit}', pending: 'Pendente', weekLabel: 'Últimos 7 dias', weekMet: 'cumprido', weekPlan: 'programado', weekOff: 'não programado', footer: 'É uma ajuda para manter a sua própria contagem, não um dispositivo médico.', back: 'Voltar' },
  ru: { title: 'Привычки', kicker: '// ТВОИ ПРИВЫЧКИ', intro: 'Веди учёт того, что хочешь делать каждый день. Серия — это дни подряд, когда ты справляешься.', how: 'Можно и голосом: «Капри, я выпил(а) стакан воды», «я позанимался», «как мои привычки?».', disclaimer: 'Это помощь для ведения собственного учёта, а не медицинское устройство.', add: '+ Новая привычка', addTitle: 'Новая привычка', nameLabel: 'Название', kindLabel: 'Как считать', kindCheck: 'Да или нет', kindCount: 'Считать', goalLabel: 'Цель', unitLabel: 'Единица (напр. стаканов)', unitDefault: 'раз', goalDown: 'Цель, минус один', goalUp: 'Цель, плюс один', save: 'Создать', cancel: 'Отмена', templates: 'Чтобы начать', custom: '+ Своя привычка', todayTitle: 'Сегодня', todayText: 'Готово {done} из {total}', todayNone: 'Пока нет привычек.', todayRest: 'Сегодня ничего не нужно.', todayAll: 'Всё на сегодня готово, чум!', streak: 'серия', streakLabel: 'Серия из {n} дней', best: 'лучшая: {n}', offDay: 'сегодня не нужно', doneCheck: '✓ Сделано сегодня', markDone: 'Отметить', plus: '+1', undo: 'Отменить', edit: 'Настройки', editClose: 'Закрыть настройки', days: 'Дни', everyDay: 'Каждый день', del: 'Удалить', sure: 'Удалить? Нажми ещё раз', deleted: 'Удалено.', saved: 'Готово, сохранено.', undone: 'Отменено.', nothingUndo: 'Сегодня отменять нечего.', empty: 'Пока нет привычек.', emptyText: 'Начни с одной из этих или создай свою. Каждый выполненный день добавляет к серии.', full: 'У тебя {n} привычек, это максимум. Удали одну, чтобы добавить другую.', needName: 'Дай название.', exists: 'Такая привычка уже есть.', needDay: 'Выбери хотя бы один день.', countText: '{n} из {m} {unit}', progressOf: '{n} из {m} {unit}', pending: 'Не сделано', weekLabel: 'Последние 7 дней', weekMet: 'сделано', weekPlan: 'запланировано', weekOff: 'не запланировано', footer: 'Это помощь для ведения собственного учёта, а не медицинское устройство.', back: 'Назад' },
  vi: { title: 'Thói quen', kicker: '// THÓI QUEN CỦA BẠN', intro: 'Ghi lại những việc bạn muốn làm mỗi ngày. Chuỗi là số ngày liên tiếp bạn làm được.', how: 'Cũng có thể nói: «Capri, mình đã uống một ly nước», «mình đã tập thể dục», «thói quen của mình thế nào?».', disclaimer: 'Đây là công cụ giúp bạn tự ghi chép, không phải thiết bị y tế.', add: '+ Thói quen mới', addTitle: 'Thói quen mới', nameLabel: 'Tên', kindLabel: 'Cách đếm', kindCheck: 'Có hoặc không', kindCount: 'Đếm', goalLabel: 'Mục tiêu', unitLabel: 'Đơn vị (vd. ly)', unitDefault: 'lần', goalDown: 'Mục tiêu, bớt một', goalUp: 'Mục tiêu, thêm một', save: 'Tạo', cancel: 'Huỷ', templates: 'Bắt đầu nhanh', custom: '+ Thói quen riêng', todayTitle: 'Hôm nay', todayText: 'Xong {done} / {total}', todayNone: 'Bạn chưa có thói quen nào.', todayRest: 'Hôm nay không có việc nào.', todayAll: 'Hôm nay xong hết rồi, choom!', streak: 'chuỗi', streakLabel: 'Chuỗi {n} ngày', best: 'cao nhất: {n}', offDay: 'hôm nay không cần', doneCheck: '✓ Xong hôm nay', markDone: 'Đánh dấu xong', plus: '+1', undo: 'Hoàn tác', edit: 'Cài đặt', editClose: 'Đóng cài đặt', days: 'Ngày', everyDay: 'Mỗi ngày', del: 'Xoá', sure: 'Xoá? Chạm lần nữa', deleted: 'Đã xoá.', saved: 'Xong, đã lưu.', undone: 'Đã hoàn tác.', nothingUndo: 'Hôm nay chưa có gì để hoàn tác.', empty: 'Bạn chưa có thói quen nào.', emptyText: 'Bắt đầu với một cái trong số này hoặc tự tạo. Mỗi ngày làm được sẽ cộng vào chuỗi.', full: 'Bạn có {n} thói quen, đã đến mức tối đa. Xoá một cái để thêm cái khác.', needName: 'Hãy đặt tên.', exists: 'Bạn đã có thói quen như vậy.', needDay: 'Chọn ít nhất một ngày.', countText: '{n} / {m} {unit}', progressOf: '{n} / {m} {unit}', pending: 'Chưa làm', weekLabel: '7 ngày gần đây', weekMet: 'xong', weekPlan: 'có lịch', weekOff: 'không có lịch', footer: 'Đây là công cụ giúp bạn tự ghi chép, không phải thiết bị y tế.', back: 'Quay lại' },
  ja: { title: '習慣', kicker: '// あなたの習慣', intro: '毎日やりたいことを数えるよ。連続した日数がストリーク（連続記録）になるよ。', how: '声でも話しかけてね：「Capri、水を一杯飲んだよ」「運動したよ」「習慣どう？」。', disclaimer: 'ご自身で記録するための手助けで、医療機器ではありません。', add: '+ 新しい習慣', addTitle: '新しい習慣', nameLabel: '名前', kindLabel: '数え方', kindCheck: 'はい・いいえ', kindCount: '回数で数える', goalLabel: '目標', unitLabel: '単位（例：杯）', unitDefault: '回', goalDown: '目標を1減らす', goalUp: '目標を1増やす', save: '作成', cancel: 'やめる', templates: 'はじめの例', custom: '+ 自分の習慣', todayTitle: '今日', todayText: '{total}つ中{done}つ完了', todayNone: 'まだ習慣がないよ。', todayRest: '今日はやることがないよ。', todayAll: '今日は全部できたね、チューム！', streak: '連続', streakLabel: '{n}日連続', best: 'ベスト：{n}', offDay: '今日は予定なし', doneCheck: '✓ 今日は完了', markDone: '完了にする', plus: '+1', undo: '取り消す', edit: '設定', editClose: '設定を閉じる', days: '曜日', everyDay: '毎日', del: '削除', sure: '削除する？もう一度タップしてね', deleted: '削除したよ。', saved: '保存したよ。', undone: '取り消したよ。', nothingUndo: '今日は取り消すものがないよ。', empty: 'まだ習慣がないよ。', emptyText: 'このどれかから始めるか、自分で作ってね。できた日は連続記録に足されていくよ。', full: '習慣が上限の{n}個になってるよ。1つ削除してから追加してね。', needName: '名前をつけてね。', exists: '同じ習慣がもうあるよ。', needDay: '曜日を1つ以上選んでね。', countText: '{n}/{m} {unit}', progressOf: '{n}/{m} {unit}', pending: '未完了', weekLabel: '直近7日間', weekMet: '完了', weekPlan: '予定あり', weekOff: '予定なし', footer: 'ご自身で記録するための手助けで、医療機器ではありません。', back: '戻る' },
  de: { title: 'Gewohnheiten', kicker: '// DEINE GEWOHNHEITEN', intro: 'Zähl, was du jeden Tag tun willst. Die Serie sind die Tage in Folge, an denen du es schaffst.', how: 'Auch per Sprache: „Capri, ich habe ein Glas Wasser getrunken“, „ich habe Sport gemacht“, „wie laufen meine Gewohnheiten?“.', disclaimer: 'Das ist eine Hilfe, um deine eigene Zählung zu führen, kein Medizinprodukt.', add: '+ Neue Gewohnheit', addTitle: 'Neue Gewohnheit', nameLabel: 'Name', kindLabel: 'Wie gezählt wird', kindCheck: 'Ja oder nein', kindCount: 'Zählen', goalLabel: 'Ziel', unitLabel: 'Einheit (z. B. Gläser)', unitDefault: 'Mal', goalDown: 'Ziel, eins weniger', goalUp: 'Ziel, eins mehr', save: 'Erstellen', cancel: 'Abbrechen', templates: 'Zum Einstieg', custom: '+ Eigene Gewohnheit', todayTitle: 'Heute', todayText: '{done} von {total} erledigt', todayNone: 'Du hast noch keine Gewohnheiten.', todayRest: 'Heute ist nichts fällig.', todayAll: 'Heute alles erledigt, Choom!', streak: 'Serie', streakLabel: 'Serie von {n} Tagen', best: 'Bestwert: {n}', offDay: 'heute nicht fällig', doneCheck: '✓ Heute erledigt', markDone: 'Als erledigt markieren', plus: '+1', undo: 'Rückgängig', edit: 'Einstellungen', editClose: 'Einstellungen schließen', days: 'Tage', everyDay: 'Jeden Tag', del: 'Löschen', sure: 'Löschen? Nochmal tippen', deleted: 'Gelöscht.', saved: 'Fertig, gespeichert.', undone: 'Rückgängig gemacht.', nothingUndo: 'Heute gibt es nichts rückgängig zu machen.', empty: 'Du hast noch keine Gewohnheiten.', emptyText: 'Fang mit einer davon an oder erstelle deine eigene. Jeder erledigte Tag zählt für deine Serie.', full: 'Du hast {n} Gewohnheiten, das Maximum. Lösche eine, um eine neue hinzuzufügen.', needName: 'Gib ihr einen Namen.', exists: 'Du hast schon so eine Gewohnheit.', needDay: 'Wähle mindestens einen Tag.', countText: '{n} von {m} {unit}', progressOf: '{n} von {m} {unit}', pending: 'Offen', weekLabel: 'Letzte 7 Tage', weekMet: 'erledigt', weekPlan: 'geplant', weekOff: 'nicht geplant', footer: 'Das ist eine Hilfe, um deine eigene Zählung zu führen, kein Medizinprodukt.', back: 'Zurück' },
  it: { title: 'Abitudini', kicker: '// LE TUE ABITUDINI', intro: 'Tieni il conto di ciò che vuoi fare ogni giorno. La serie sono i giorni di fila in cui ci riesci.', how: 'Anche a voce: «Capri, ho bevuto un bicchiere d’acqua», «ho fatto sport», «come vanno le mie abitudini?».', disclaimer: 'È un aiuto per tenere il tuo conto, non un dispositivo medico.', add: '+ Nuova abitudine', addTitle: 'Nuova abitudine', nameLabel: 'Nome', kindLabel: 'Come si conta', kindCheck: 'Sì o no', kindCount: 'Conta', goalLabel: 'Obiettivo', unitLabel: 'Unità (es. bicchieri)', unitDefault: 'volte', goalDown: 'Obiettivo, meno uno', goalUp: 'Obiettivo, più uno', save: 'Crea', cancel: 'Annulla', templates: 'Per iniziare', custom: '+ Abitudine mia', todayTitle: 'Oggi', todayText: '{done} di {total} fatte', todayNone: 'Non hai ancora abitudini.', todayRest: 'Oggi non ce n’è nessuna.', todayAll: 'Tutto fatto per oggi, choom!', streak: 'serie', streakLabel: 'Serie di {n} giorni', best: 'migliore: {n}', offDay: 'oggi no', doneCheck: '✓ Fatto oggi', markDone: 'Segna fatto', plus: '+1', undo: 'Annulla', edit: 'Impostazioni', editClose: 'Chiudi impostazioni', days: 'Giorni', everyDay: 'Tutti i giorni', del: 'Elimina', sure: 'Eliminare? Tocca ancora', deleted: 'Eliminata.', saved: 'Fatto, salvata.', undone: 'Annullata.', nothingUndo: 'Oggi non c’è nulla da annullare.', empty: 'Non hai ancora abitudini.', emptyText: 'Inizia con una di queste o creane una tua. Ogni giorno riuscito si aggiunge alla serie.', full: 'Hai {n} abitudini, il massimo. Eliminane una per aggiungerne un’altra.', needName: 'Dalle un nome.', exists: 'Hai già un’abitudine così.', needDay: 'Scegli almeno un giorno.', countText: '{n} di {m} {unit}', progressOf: '{n} di {m} {unit}', pending: 'Da fare', weekLabel: 'Ultimi 7 giorni', weekMet: 'fatto', weekPlan: 'previsto', weekOff: 'non previsto', footer: 'È un aiuto per tenere il tuo conto, non un dispositivo medico.', back: 'Indietro' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
// the days in the page's language: Sunday is day 0, as in the book (Jan 4 2026 is a Sunday)
const dayName = (d, style = 'narrow') => new Intl.DateTimeFormat(LOCALE, { weekday: style }).format(new Date(2026, 0, 4 + d));
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const ARM_MS = 4000;

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#footer').textContent = W.footer;
$('#add').textContent = W.add;
$('#addTitle').textContent = W.addTitle;
$('#addNameLabel').textContent = W.nameLabel;
$('#kindLabel').textContent = W.kindLabel;
$('#kindCheck').textContent = W.kindCheck;
$('#kindCount').textContent = W.kindCount;
$('#goalLabel').textContent = W.goalLabel;
$('#unitLabel').textContent = W.unitLabel;
$('#addGoalDown').textContent = '−';
$('#addGoalDown').setAttribute('aria-label', W.goalDown);
$('#addGoalUp').textContent = '+';
$('#addGoalUp').setAttribute('aria-label', W.goalUp);
$('#addSave').textContent = W.save;
$('#addCancel').textContent = W.cancel;
$('#todayTitle').textContent = W.todayTitle;
$('#templatesTitle').textContent = W.templates;
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });

let book = loadBook();
const ui = { editing: new Set(), armed: null, adding: false, kind: 'check', goal: 8 };
const notice = (text) => { $('#notice').textContent = text; };
const today = () => dayKey(Date.now());
const sameKey = (name) => book.habits.some((h) => fold(h.name) === fold(name));
const full = () => book.habits.length >= MAX_HABITS;

function commit(next, msg = '') {
  book = { ...book, habits: next };
  saveBook(book);
  if (msg) notice(msg);
  render();
}
const replaceHabit = (h) => book.habits.map((x) => (x.id === h.id ? h : x));

// ---- one habit as a card
function card(h, t) {
  const day = dayKey(t);
  const n = countOn(h, day);
  const met = metOn(h, day);
  const { current, best } = streakOf(h, t);
  const unit = h.kind === 'count' ? h.unit : '';
  const art = el('article', 'habit');
  art.dataset.id = h.id;

  const head = el('div', 'hhead');
  const name = el('h2', 'hname');
  name.id = `n-${h.id}`;
  name.textContent = h.name;
  const streak = el('div', 'streak');
  streak.setAttribute('role', 'img');
  streak.setAttribute('aria-label', fill(W.streakLabel, { n: current }));
  const bolt = el('span');
  bolt.textContent = '⚡';
  bolt.setAttribute('aria-hidden', 'true');
  const num = el('b');
  num.textContent = String(current);
  num.setAttribute('aria-hidden', 'true');
  const lbl = el('small');
  lbl.textContent = W.streak;
  lbl.setAttribute('aria-hidden', 'true');
  streak.append(bolt, num, lbl);
  head.append(name, streak);

  const meta = el('div', 'meta');
  const bestTag = el('span');
  bestTag.textContent = fill(W.best, { n: best });
  meta.append(bestTag);
  if (!isScheduled(h, t)) {
    const off = el('span', 'off-tag');
    off.textContent = W.offDay;
    meta.append(off);
  }

  const goal = Number(h.goal) || 1;
  let prog = null;
  if (h.kind === 'count') {
    const shown = Math.min(n, goal);
    if (goal <= 12) {
      prog = el('div', 'prog');
      prog.setAttribute('role', 'img');
      prog.setAttribute('aria-label', fill(W.progressOf, { n: shown, m: goal, unit }));
      for (let i = 0; i < goal; i++) prog.append(el('span', i < shown ? 'seg on' : 'seg'));
    } else {
      prog = el('div', 'bar');
      prog.setAttribute('role', 'img');
      prog.setAttribute('aria-label', fill(W.progressOf, { n: shown, m: goal, unit }));
      const fillBar = el('i');
      fillBar.style.width = `${Math.min(100, (shown / goal) * 100)}%`;
      prog.append(fillBar);
    }
  }
  const count = el('p', 'count');
  count.textContent = h.kind === 'count' ? fill(W.countText, { n, m: goal, unit }) : (met ? W.doneCheck : W.pending);

  const bigBtn = el('button', 'btn big');
  bigBtn.type = 'button';
  bigBtn.dataset.act = h.kind === 'count' ? 'plus' : 'toggle';
  if (h.kind === 'count') {
    bigBtn.classList.add('plus');
    bigBtn.textContent = W.plus;
  } else {
    bigBtn.classList.add(met ? 'met' : 'todo');
    bigBtn.setAttribute('aria-pressed', String(met));
    bigBtn.textContent = met ? W.doneCheck : W.markDone;
  }

  const week = el('ul', 'week');
  week.setAttribute('aria-label', W.weekLabel);
  for (const d of weekStrip(h, t)) {
    const li = el('li');
    const dot = el('span', `dot ${d.met ? 'met' : d.scheduled ? 'plan' : 'off'}`);
    dot.setAttribute('aria-hidden', 'true');
    const dow = new Date(`${d.key}T12:00:00`).getDay();
    const letter = el('span');
    letter.textContent = dayName(dow);
    letter.setAttribute('aria-hidden', 'true');
    const sr = el('span', 'sr');
    sr.textContent = `${dayName(dow, 'long')}: ${d.met ? W.weekMet : d.scheduled ? W.weekPlan : W.weekOff}`;
    li.append(dot, letter, sr);
    if (d.key === day) li.classList.add('today');
    week.append(li);
  }

  const tools = el('div', 'tools');
  if (h.kind === 'count') {
    const undo = el('button', 'btn');
    undo.type = 'button';
    undo.dataset.act = 'undo';
    undo.textContent = W.undo;
    undo.disabled = n === 0;
    tools.append(undo);
  }
  const edit = el('button', 'btn');
  edit.type = 'button';
  edit.dataset.act = 'edit';
  const open = ui.editing.has(h.id);
  edit.setAttribute('aria-expanded', String(open));
  edit.textContent = open ? W.editClose : W.edit;
  tools.append(edit);

  const editor = el('div', 'editor');
  editor.hidden = !open;
  if (h.kind === 'count') {
    const gl = el('label');
    gl.textContent = W.goalLabel;
    const st = el('div', 'stepper');
    const down = el('button', 'btn step');
    down.type = 'button';
    down.dataset.act = 'goal-down';
    down.textContent = '−';
    down.setAttribute('aria-label', W.goalDown);
    const out = el('output');
    out.textContent = String(goal);
    const up = el('button', 'btn step');
    up.type = 'button';
    up.dataset.act = 'goal-up';
    up.textContent = '+';
    up.setAttribute('aria-label', W.goalUp);
    st.append(down, out, up);
    editor.append(gl, st);
  }
  const dl = el('label');
  dl.textContent = W.days;
  const every = el('div', 'toggle-row');
  const all = el('button', 'btn');
  all.type = 'button';
  all.dataset.act = 'every';
  all.setAttribute('aria-pressed', String(h.days === null));
  all.textContent = W.everyDay;
  every.append(all);
  for (const d of DAY_ORDER) {
    const b = el('button', 'btn');
    b.type = 'button';
    b.dataset.act = 'day';
    b.dataset.d = String(d);
    const on = h.days === null || h.days.includes(d);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', dayName(d, 'long'));
    b.textContent = dayName(d);
    every.append(b);
  }
  const del = el('button', 'btn danger');
  del.type = 'button';
  del.dataset.act = 'del';
  const armed = ui.armed?.id === h.id && t - ui.armed.at < ARM_MS;
  del.textContent = armed ? W.sure : W.del;
  const delRow = el('div', 'actions');
  delRow.append(del);
  editor.append(dl, every, delRow);

  art.append(head, meta);
  if (prog) art.append(prog);
  art.append(count, bigBtn, week, tools, editor);
  return art;
}

// ---- the page
function render() {
  const t = Date.now();
  const focus = document.activeElement;
  const focusInfo = focus && focus.dataset?.act ? { act: focus.dataset.act, id: focus.closest('[data-id]')?.dataset.id, d: focus.dataset.d } : null;
  const items = summary(book, t);
  const sched = items.filter((i) => i.scheduled);
  const done = sched.filter((i) => i.met).length;
  $('#todayNum').textContent = sched.length ? `${done}/${sched.length}` : '—';
  $('#todayText').textContent = !book.habits.length ? W.todayNone : !sched.length ? W.todayRest : done === sched.length ? W.todayAll : fill(W.todayText, { done, total: sched.length });
  const segs = $('#todaySegs');
  segs.setAttribute('aria-label', sched.length ? fill(W.todayText, { done, total: sched.length }) : '');
  segs.replaceChildren(...sched.map((i) => el('span', i.met ? 'seg on' : 'seg')));
  segs.hidden = !sched.length;

  const order = new Map(items.map((i, k) => [i.id, k]));
  const sorted = [...book.habits].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  $('#list').replaceChildren(...sorted.map((h) => card(h, t)));
  $('#empty').hidden = book.habits.length > 0;
  $('#empty').replaceChildren();
  if (!book.habits.length) {
    const head = el('p'); const strong = el('b'); strong.textContent = W.empty; head.append(strong);
    const p = el('p', 'muted'); p.textContent = W.emptyText;
    $('#empty').append(head, p);
  }

  const add = $('#add');
  add.disabled = full();
  add.setAttribute('aria-expanded', String(ui.adding));
  $('#addForm').hidden = !ui.adding;

  const missing = Object.keys(TEMPLATES).filter((k) => !book.habits.some((h) => h.key === k));
  $('#templatesBox').hidden = !missing.length || full();
  $('#templates').replaceChildren(...missing.map((k) => {
    const b = el('button', 'btn tplbtn');
    b.type = 'button';
    b.dataset.tpl = k;
    const tpl = TEMPLATES[k];
    b.textContent = `+ ${templateName(k, lang)}${tpl.kind === 'count' ? ` · ${tpl.goal} ${unitFor(k, lang)}` : ''}`;
    return b;
  }));
  const custom = el('button', 'btn tplbtn');
  custom.type = 'button';
  custom.dataset.tpl = 'own';
  custom.textContent = W.custom;
  $('#templates').append(custom);

  if (focusInfo?.act) {
    const sel = `[data-act="${focusInfo.act}"]${focusInfo.d !== undefined ? `[data-d="${focusInfo.d}"]` : ''}`;
    const back = focusInfo.id ? document.querySelector(`[data-id="${focusInfo.id}"] ${sel}`) : null;
    (back || $('#add')).focus({ preventScroll: true });
  }
}

// ---- actions on a card
function habitOf(node) {
  const id = node.closest('[data-id]')?.dataset.id;
  return book.habits.find((x) => x.id === id) || null;
}
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const h = habitOf(b);
  if (!h) return;
  const t = Date.now();
  const day = dayKey(t);
  switch (b.dataset.act) {
    case 'plus': {
      const after = logHabit(h, 1, t);
      return commit(replaceHabit(after), lineLog(lang, h, after, t));
    }
    case 'toggle': {
      if (metOn(h, day)) return commit(replaceHabit(undoLast(h, t)), W.undone);
      const after = logHabit(h, 1, t);
      return commit(replaceHabit(after), lineLog(lang, h, after, t));
    }
    case 'undo': {
      if (countOn(h, day) === 0) return notice(W.nothingUndo);
      return commit(replaceHabit(undoLast(h, t)), W.undone);
    }
    case 'edit': {
      if (ui.editing.has(h.id)) ui.editing.delete(h.id); else ui.editing.add(h.id);
      return render();
    }
    case 'goal-down':
    case 'goal-up': {
      const g = Math.min(99, Math.max(1, Number(h.goal) + (b.dataset.act === 'goal-up' ? 1 : -1)));
      return commit(replaceHabit({ ...h, goal: g }));
    }
    case 'every': {
      const days = h.days === null ? [1, 2, 3, 4, 5] : null;
      return commit(replaceHabit({ ...h, days }));
    }
    case 'day': {
      const d = Number(b.dataset.d);
      const cur = h.days ?? [0, 1, 2, 3, 4, 5, 6];
      const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((x, y) => x - y);
      if (!next.length) return notice(W.needDay);
      return commit(replaceHabit({ ...h, days: next.length === 7 ? null : next }));
    }
    case 'del': {
      if (ui.armed?.id === h.id && t - ui.armed.at < ARM_MS) {
        ui.armed = null;
        ui.editing.delete(h.id);
        return commit(book.habits.filter((x) => x.id !== h.id), W.deleted);
      }
      ui.armed = { id: h.id, at: t };
      notice(W.sure);
      return render();
    }
    default:
  }
});

// ---- adding one: a template, or your own name
function addTemplate(key) {
  if (sameKey(templateName(key, lang)) || book.habits.some((h) => h.key === key)) return notice(W.exists);
  if (full()) return notice(fill(W.full, { n: MAX_HABITS }));
  const tpl = TEMPLATES[key];
  const habit = makeHabit({ name: templateName(key, lang), key, kind: tpl.kind, goal: tpl.goal, unit: tpl.kind === 'count' ? unitFor(key, lang) : '', days: null }, Date.now());
  commit([...book.habits, habit], W.saved);
}
$('#templates').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tpl]');
  if (!b) return;
  if (b.dataset.tpl === 'own') {
    if (full()) return notice(fill(W.full, { n: MAX_HABITS }));
    ui.adding = true;
    render();
    $('#addName').focus();
    return;
  }
  addTemplate(b.dataset.tpl);
});

$('#add').addEventListener('click', () => {
  if (full()) return notice(fill(W.full, { n: MAX_HABITS }));
  ui.adding = !ui.adding;
  render();
  if (ui.adding) $('#addName').focus();
});
function setKind(kind) {
  ui.kind = kind;
  $('#kindCheck').setAttribute('aria-pressed', String(kind === 'check'));
  $('#kindCount').setAttribute('aria-pressed', String(kind === 'count'));
  $('#countBox').hidden = kind !== 'count';
}
$('#kindCheck').addEventListener('click', () => setKind('check'));
$('#kindCount').addEventListener('click', () => setKind('count'));
const setGoal = (g) => { ui.goal = Math.min(99, Math.max(1, g)); $('#addGoal').textContent = String(ui.goal); };
$('#addGoalDown').addEventListener('click', () => setGoal(ui.goal - 1));
$('#addGoalUp').addEventListener('click', () => setGoal(ui.goal + 1));
$('#addCancel').addEventListener('click', () => { ui.adding = false; render(); $('#add').focus(); });
$('#addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#addName').value.trim().slice(0, MAX_NAME);
  if (!name) return notice(W.needName);
  if (sameKey(name)) return notice(W.exists);
  if (full()) return notice(fill(W.full, { n: MAX_HABITS }));
  const kind = ui.kind;
  const unit = kind === 'count' ? ($('#addUnit').value.trim().slice(0, 16) || W.unitDefault) : '';
  const habit = makeHabit({ name, key: '', kind, goal: kind === 'count' ? ui.goal : 1, unit, days: null }, Date.now());
  ui.adding = false;
  $('#addName').value = '';
  $('#addUnit').value = '';
  setKind('check');
  setGoal(8);
  commit([...book.habits, habit], W.saved);
  document.querySelector(`[data-id="${habit.id}"] .hname`)?.focus?.({ preventScroll: true });
});

// a new day while the page is open: the cards are counted again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { book = loadBook(); render(); }
});
setKind('check');
setGoal(8);
render();
