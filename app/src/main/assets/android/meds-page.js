// (1.18) The page where your medicines are kept (meds.html): a card per medicine with today's times (tap «Tomar» or «Omitir», and
// undo), the stock with −/+ and «Compré…», the last seven days («tomaste 12 de 14»), and a small «Ajustes» for the name, the dose, the
// times, the days, the stock and the warning. The same book Capri reminds by (meds.js, localStorage capri.meds). Capri only reminds and
// counts: it never says which dose to take and it is not a medical device. Locked like the rest of your private things (lock.js).
import { loadBook, saveBook } from './meds.js';
import {
  dayKey, makeMed, cleanMed, logDose, undoLast, clearSlot, statusOf, adherence, daysLeft, needsRefill, slotOf, parseSlot,
  MAX_MEDS, MAX_NAME, MAX_DOSE, MAX_TIMES,
} from './meds-core.js';
import { lockedLine } from './lock.js';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const dayName = (d, style = 'short') => new Intl.DateTimeFormat(LOCALE, { weekday: style }).format(new Date(2026, 0, 4 + d));
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const fill = (tpl, o) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const clock = (h, m) => {
  const mm = String(m).padStart(2, '0');
  if (lang === 'en') return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'am' : 'pm'}`;
  return `${String(h).padStart(2, '0')}:${mm}`;
};

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const ARM_MS = 3000;
const UNDO_MS = 6000;
const I18N = {
  es: { title: 'Medicinas', kicker: '// TUS MEDICINAS', intro: 'Tus horarios, lo que te queda en la caja y cuándo conviene comprar más. Tomas y omisiones se anotan aquí.', how: 'También por voz: «Capri, agrega mi medicina X a las 8», «tomé mi pastilla», «me quedan 20 pastillas».', disclaimer: 'Capri solo te recuerda y cuenta. No es un dispositivo médico ni da consejos médicos.', add: '+ Agregar medicina', formNew: 'Medicina nueva', formEdit: 'Ajustes de la medicina', nameLabel: 'Nombre', doseLabel: 'Dosis (como tú la escribes, ej. 1 pastilla)', perLabel: 'Pastillas que sacas cada vez', timesLabel: 'Horas', addTime: '+ Hora', removeTime: 'Quitar hora', daysLabel: 'Días', everyDay: 'Todos los días', stockLabel: 'Pastillas que tienes (vacío = no llevo la cuenta)', warnLabel: 'Avisar cuando falten (días)', save: 'Guardar', cancel: 'Cancelar', edit: 'Ajustes', editClose: 'Cerrar ajustes', del: 'Borrar', sure: '¿Borrar? Toca otra vez', deleted: 'Borrada.', undo: 'Deshacer', undone: 'Deshecho.', saved: 'Listo, guardado.', needName: 'Ponle un nombre.', needTime: 'Pon al menos una hora.', needDay: 'Elige al menos un día.', full: 'Ya tienes {n} medicinas, el máximo.', empty: 'Aún no tienes medicinas.', emptyText: 'Agrega la primera y Capri te avisa a cada hora que pongas.', emptyAdd: 'Agregar medicina', take: 'Tomar', skip: 'Omitir', taken: 'Tomada', skipped: 'Omitida', due: 'ahora', later: 'después', missed: 'no tomada', undoDose: 'Deshacer', todayTitle: 'Hoy', todayText: '{done} de {total} tomadas', todayNone: 'Hoy no te toca ninguna.', todayAll: '¡Todas tomadas por hoy!', stockLeft: 'Quedan {n}', stockDays: 'unos {n} días', stockNone: 'No llevo la cuenta de las pastillas.', stockCount: 'Contar', minus: 'Una menos', plus: 'Una más', buyLabel: 'Compré…', buyBtn: 'Sumar', bought: 'Sumadas {n}.', adherence: 'Últimos 7 días: tomaste {taken} de {expected}.', perDose: '{n} por toma', footer: 'Capri solo te recuerda y cuenta. No es un dispositivo médico ni da consejos médicos.', back: 'Volver', stockSet: 'Anotado: quedan {n}.', stockNeg: 'No puede ser menos de cero.', warnDays: 'Avisar a {n} días' },
  en: { title: 'Medicines', kicker: '// YOUR MEDICINES', intro: 'Your times, what is left in the box and when to buy more. Doses and misses are noted here.', how: 'By voice too: “Capri, add my medicine X at 8”, “I took my pill”, “I have 20 pills left”.', disclaimer: 'Capri only reminds and counts. It is not a medical device and gives no medical advice.', add: '+ Add medicine', formNew: 'New medicine', formEdit: 'Medicine settings', nameLabel: 'Name', doseLabel: 'Dose (as you write it, e.g. 1 pill)', perLabel: 'Pills you take each time', timesLabel: 'Times', addTime: '+ Time', removeTime: 'Remove time', daysLabel: 'Days', everyDay: 'Every day', stockLabel: 'Pills you have (empty = not counting)', warnLabel: 'Warn when this many days are left', save: 'Save', cancel: 'Cancel', edit: 'Settings', editClose: 'Close settings', del: 'Delete', sure: 'Delete? Tap again', deleted: 'Deleted.', undo: 'Undo', undone: 'Undone.', saved: 'Done, saved.', needName: 'Give it a name.', needTime: 'Add at least one time.', needDay: 'Pick at least one day.', full: 'You have {n} medicines, the maximum.', empty: 'No medicines yet.', emptyText: 'Add the first one and Capri will remind you at each time you set.', emptyAdd: 'Add medicine', take: 'Take', skip: 'Skip', taken: 'Taken', skipped: 'Skipped', due: 'now', later: 'later', missed: 'missed', undoDose: 'Undo', todayTitle: 'Today', todayText: '{done} of {total} taken', todayNone: 'Nothing is due today.', todayAll: 'All taken for today!', stockLeft: '{n} left', stockDays: 'about {n} days', stockNone: 'I’m not counting the pills.', stockCount: 'Count', minus: 'One less', plus: 'One more', buyLabel: 'I bought…', buyBtn: 'Add', bought: 'Added {n}.', adherence: 'Last 7 days: you took {taken} of {expected}.', perDose: '{n} per dose', footer: 'Capri only reminds and counts. It is not a medical device and gives no medical advice.', back: 'Back', stockSet: 'Logged: {n} left.', stockNeg: 'It can’t be less than zero.', warnDays: 'Warn at {n} days' },
  fr: { title: 'Médicaments', kicker: '// TES MÉDICAMENTS', intro: 'Tes horaires, ce qu’il reste dans la boîte et quand racheter. Les prises et les oublis sont notés ici.', how: 'Aussi à la voix : « Capri, ajoute mon médicament X à 8 h », « j’ai pris ma pilule », « il me reste 20 pilules ».', disclaimer: 'Capri te rappelle et compte seulement. Ce n’est pas un dispositif médical et il ne donne aucun conseil médical.', add: '+ Ajouter un médicament', formNew: 'Nouveau médicament', formEdit: 'Réglages du médicament', nameLabel: 'Nom', doseLabel: 'Dose (comme tu l’écris, ex. 1 pilule)', perLabel: 'Pilules prises à chaque fois', timesLabel: 'Heures', addTime: '+ Heure', removeTime: 'Retirer l’heure', daysLabel: 'Jours', everyDay: 'Tous les jours', stockLabel: 'Pilules que tu as (vide = je ne compte pas)', warnLabel: 'Prévenir quand il reste (jours)', save: 'Enregistrer', cancel: 'Annuler', edit: 'Réglages', editClose: 'Fermer', del: 'Supprimer', sure: 'Supprimer ? Touche encore', deleted: 'Supprimé.', undo: 'Annuler', undone: 'Annulé.', saved: 'C’est fait, enregistré.', needName: 'Donne-lui un nom.', needTime: 'Mets au moins une heure.', needDay: 'Choisis au moins un jour.', full: 'Tu as {n} médicaments, le maximum.', empty: 'Pas encore de médicaments.', emptyText: 'Ajoute le premier et Capri te préviendra à chaque heure choisie.', emptyAdd: 'Ajouter un médicament', take: 'Prendre', skip: 'Passer', taken: 'Prise', skipped: 'Passée', due: 'maintenant', later: 'plus tard', missed: 'manquée', undoDose: 'Annuler', todayTitle: 'Aujourd’hui', todayText: '{done} sur {total} prises', todayNone: 'Rien de prévu aujourd’hui.', todayAll: 'Tout est pris pour aujourd’hui !', stockLeft: 'Il en reste {n}', stockDays: 'environ {n} jours', stockNone: 'Je ne compte pas les pilules.', stockCount: 'Compter', minus: 'Une de moins', plus: 'Une de plus', buyLabel: 'J’ai acheté…', buyBtn: 'Ajouter', bought: 'Ajouté {n}.', adherence: '7 derniers jours : tu as pris {taken} sur {expected}.', perDose: '{n} par prise', footer: 'Capri te rappelle et compte seulement. Ce n’est pas un dispositif médical et il ne donne aucun conseil médical.', back: 'Retour', stockSet: 'Noté : il en reste {n}.', stockNeg: 'Ça ne peut pas être négatif.', warnDays: 'Prévenir à {n} jours' },
  pt: { title: 'Remédios', kicker: '// SEUS REMÉDIOS', intro: 'Seus horários, o que sobra na caixa e quando convém comprar mais. As tomadas e as falhas são anotadas aqui.', how: 'Também por voz: «Capri, adiciona meu remédio X às 8», «tomei meu remédio», «me restam 20 comprimidos».', disclaimer: 'A Capri só lembra e conta. Não é um dispositivo médico e não dá conselhos médicos.', add: '+ Adicionar remédio', formNew: 'Remédio novo', formEdit: 'Ajustes do remédio', nameLabel: 'Nome', doseLabel: 'Dose (como você escreve, ex. 1 comprimido)', perLabel: 'Comprimidos por vez', timesLabel: 'Horas', addTime: '+ Hora', removeTime: 'Tirar hora', daysLabel: 'Dias', everyDay: 'Todos os dias', stockLabel: 'Comprimidos que você tem (vazio = não conto)', warnLabel: 'Avisar quando faltarem (dias)', save: 'Salvar', cancel: 'Cancelar', edit: 'Ajustes', editClose: 'Fechar ajustes', del: 'Apagar', sure: 'Apagar? Toque de novo', deleted: 'Apagado.', undo: 'Desfazer', undone: 'Desfeito.', saved: 'Pronto, salvo.', needName: 'Dê um nome.', needTime: 'Coloque pelo menos uma hora.', needDay: 'Escolha pelo menos um dia.', full: 'Você já tem {n} remédios, o máximo.', empty: 'Você ainda não tem remédios.', emptyText: 'Adicione o primeiro e a Capri avisa em cada horário que você marcar.', emptyAdd: 'Adicionar remédio', take: 'Tomar', skip: 'Pular', taken: 'Tomado', skipped: 'Pulado', due: 'agora', later: 'depois', missed: 'perdido', undoDose: 'Desfazer', todayTitle: 'Hoje', todayText: '{done} de {total} tomados', todayNone: 'Hoje não tem nenhum.', todayAll: 'Tudo tomado por hoje!', stockLeft: 'Restam {n}', stockDays: 'uns {n} dias', stockNone: 'Não conto os comprimidos.', stockCount: 'Contar', minus: 'Uma a menos', plus: 'Uma a mais', buyLabel: 'Comprei…', buyBtn: 'Somar', bought: 'Somados {n}.', adherence: 'Últimos 7 dias: tomou {taken} de {expected}.', perDose: '{n} por vez', footer: 'A Capri só lembra e conta. Não é um dispositivo médico e não dá conselhos médicos.', back: 'Voltar', stockSet: 'Anotado: restam {n}.', stockNeg: 'Não pode ser menos que zero.', warnDays: 'Avisar com {n} dias' },
  ru: { title: 'Лекарства', kicker: '// ТВОИ ЛЕКАРСТВА', intro: 'Твои часы приёма, сколько осталось в упаковке и когда пора покупать ещё. Приёмы и пропуски записываются здесь.', how: 'Можно и голосом: «Капри, добавь лекарство X в 8», «я принял(а) таблетку», «осталось 20 таблеток».', disclaimer: 'Капри только напоминает и считает. Это не медицинское устройство и не даёт медицинских советов.', add: '+ Добавить лекарство', formNew: 'Новое лекарство', formEdit: 'Настройки лекарства', nameLabel: 'Название', doseLabel: 'Дозировка (как ты пишешь, напр. 1 таблетка)', perLabel: 'Таблеток за раз', timesLabel: 'Время', addTime: '+ Время', removeTime: 'Убрать время', daysLabel: 'Дни', everyDay: 'Каждый день', stockLabel: 'Сколько таблеток есть (пусто = не считаю)', warnLabel: 'Напомнить, когда останется (дней)', save: 'Сохранить', cancel: 'Отмена', edit: 'Настройки', editClose: 'Закрыть настройки', del: 'Удалить', sure: 'Удалить? Нажми ещё раз', deleted: 'Удалено.', undo: 'Отменить', undone: 'Отменено.', saved: 'Готово, сохранено.', needName: 'Дай название.', needTime: 'Добавь хотя бы одно время.', needDay: 'Выбери хотя бы один день.', full: 'У тебя {n} лекарств, это максимум.', empty: 'Лекарств пока нет.', emptyText: 'Добавь первое, и Капри напомнит в каждое выбранное время.', emptyAdd: 'Добавить лекарство', take: 'Принять', skip: 'Пропустить', taken: 'Принято', skipped: 'Пропущено', due: 'сейчас', later: 'позже', missed: 'не принято', undoDose: 'Отменить', todayTitle: 'Сегодня', todayText: 'Принято {done} из {total}', todayNone: 'Сегодня ничего не нужно.', todayAll: 'Всё на сегодня принято!', stockLeft: 'Осталось {n}', stockDays: 'примерно {n} дн.', stockNone: 'Таблетки я не считаю.', stockCount: 'Считать', minus: 'Одну меньше', plus: 'Одну больше', buyLabel: 'Купил(а)…', buyBtn: 'Прибавить', bought: 'Прибавлено {n}.', adherence: 'Последние 7 дней: принято {taken} из {expected}.', perDose: '{n} за раз', footer: 'Капри только напоминает и считает. Это не медицинское устройство и не даёт медицинских советов.', back: 'Назад', stockSet: 'Записала: осталось {n}.', stockNeg: 'Не может быть меньше нуля.', warnDays: 'Напомнить за {n} дн.' },
  vi: { title: 'Thuốc', kicker: '// THUỐC CỦA BẠN', intro: 'Giờ uống, số còn lại trong hộp và lúc nên mua thêm. Lần uống và lần bỏ qua được ghi ở đây.', how: 'Cũng có thể nói: «Capri, thêm thuốc X lúc 8 giờ», «mình đã uống thuốc», «còn 20 viên».', disclaimer: 'Capri chỉ nhắc và đếm. Không phải thiết bị y tế và không đưa ra lời khuyên y tế.', add: '+ Thêm thuốc', formNew: 'Thuốc mới', formEdit: 'Cài đặt thuốc', nameLabel: 'Tên', doseLabel: 'Liều (bạn ghi sao thì hiện vậy, vd. 1 viên)', perLabel: 'Số viên mỗi lần uống', timesLabel: 'Giờ', addTime: '+ Giờ', removeTime: 'Bỏ giờ', daysLabel: 'Ngày', everyDay: 'Mỗi ngày', stockLabel: 'Số viên đang có (để trống = không đếm)', warnLabel: 'Nhắc khi còn (ngày)', save: 'Lưu', cancel: 'Huỷ', edit: 'Cài đặt', editClose: 'Đóng cài đặt', del: 'Xoá', sure: 'Xoá? Chạm lần nữa', deleted: 'Đã xoá.', undo: 'Hoàn tác', undone: 'Đã hoàn tác.', saved: 'Xong, đã lưu.', needName: 'Hãy đặt tên.', needTime: 'Thêm ít nhất một giờ.', needDay: 'Chọn ít nhất một ngày.', full: 'Bạn có {n} thuốc, là tối đa.', empty: 'Chưa có thuốc nào.', emptyText: 'Thêm cái đầu tiên, Capri sẽ nhắc bạn vào mỗi giờ đã đặt.', emptyAdd: 'Thêm thuốc', take: 'Uống', skip: 'Bỏ qua', taken: 'Đã uống', skipped: 'Đã bỏ', due: 'bây giờ', later: 'để sau', missed: 'quên uống', undoDose: 'Hoàn tác', todayTitle: 'Hôm nay', todayText: 'Đã uống {done} / {total}', todayNone: 'Hôm nay không có lịch.', todayAll: 'Hôm nay đã uống đủ!', stockLeft: 'Còn {n}', stockDays: 'khoảng {n} ngày', stockNone: 'Mình không đếm viên thuốc.', stockCount: 'Đếm', minus: 'Bớt một', plus: 'Thêm một', buyLabel: 'Mình vừa mua…', buyBtn: 'Cộng', bought: 'Đã cộng {n}.', adherence: '7 ngày qua: đã uống {taken} / {expected}.', perDose: '{n} mỗi lần', footer: 'Capri chỉ nhắc và đếm. Không phải thiết bị y tế và không đưa ra lời khuyên y tế.', back: 'Quay lại', stockSet: 'Đã ghi: còn {n}.', stockNeg: 'Không thể nhỏ hơn 0.', warnDays: 'Nhắc khi còn {n} ngày' },
  ja: { title: 'お薬', kicker: '// あなたのお薬', intro: '飲む時間、箱に残っている数、買い足す時期を管理するよ。飲んだ・飲み忘れはここに記録されるよ。', how: '声でも話しかけてね：「Capri、薬Xを8時に追加して」「薬飲んだよ」「あと20個だよ」。', disclaimer: 'Capriは通知と数えるだけだよ。医療機器ではなく、医療上のアドバイスもしません。', add: '+ お薬を追加', formNew: '新しいお薬', formEdit: 'お薬の設定', nameLabel: '名前', doseLabel: '用量（書いたとおりに表示）', perLabel: '1回に飲む数', timesLabel: '時間', addTime: '+ 時間', removeTime: '時間を消す', daysLabel: '曜日', everyDay: '毎日', stockLabel: '今ある数（空欄＝数えない）', warnLabel: '残りが何日分になったら知らせるか', save: '保存', cancel: 'やめる', edit: '設定', editClose: '設定を閉じる', del: '削除', sure: '削除する？もう一度タップしてね', deleted: '削除したよ。', undo: '取り消す', undone: '取り消したよ。', saved: '保存したよ。', needName: '名前をつけてね。', needTime: '時間を1つ以上入れてね。', needDay: '曜日を1つ以上選んでね。', full: 'お薬はもう{n}個で上限だよ。', empty: 'まだお薬がないよ。', emptyText: '最初のひとつを追加すると、決めた時間に知らせるよ。', emptyAdd: 'お薬を追加', take: '飲んだ', skip: '飲まない', taken: '飲んだ', skipped: '飲まなかった', due: 'いま', later: 'あとで', missed: '飲み忘れ', undoDose: '取り消す', todayTitle: '今日', todayText: '{total}回中{done}回飲んだ', todayNone: '今日は飲む予定がないよ。', todayAll: '今日の分は全部飲んだよ！', stockLeft: 'あと{n}個', stockDays: 'だいたい{n}日分', stockNone: 'お薬の数は数えていないよ。', stockCount: '数える', minus: '1個減らす', plus: '1個増やす', buyLabel: '買ってきた…', buyBtn: '足す', bought: '{n}個足したよ。', adherence: '直近7日間：{expected}回中{taken}回飲んだ。', perDose: '1回{n}個', footer: 'Capriは通知と数えるだけだよ。医療機器ではなく、医療上のアドバイスもしません。', back: '戻る', stockSet: '記録したよ：あと{n}個。', stockNeg: 'マイナスにはできないよ。', warnDays: '残り{n}日で知らせる' },
  de: { title: 'Medikamente', kicker: '// DEINE MEDIKAMENTE', intro: 'Deine Zeiten, was in der Packung noch übrig ist und wann du nachkaufen solltest. Einnahmen und Ausfälle werden hier notiert.', how: 'Auch per Sprache: „Capri, füge mein Medikament X um 8 hinzu“, „ich habe meine Tablette genommen“, „ich habe noch 20 Tabletten“.', disclaimer: 'Capri erinnert und zählt nur. Es ist kein Medizinprodukt und gibt keine medizinischen Ratschläge.', add: '+ Medikament hinzufügen', formNew: 'Neues Medikament', formEdit: 'Einstellungen des Medikaments', nameLabel: 'Name', doseLabel: 'Dosis (so, wie du sie schreibst, z. B. 1 Tablette)', perLabel: 'Tabletten pro Mal', timesLabel: 'Uhrzeiten', addTime: '+ Uhrzeit', removeTime: 'Uhrzeit entfernen', daysLabel: 'Tage', everyDay: 'Jeden Tag', stockLabel: 'Tabletten, die du hast (leer = nicht zählen)', warnLabel: 'Warnen, wenn so viele Tage übrig sind', save: 'Speichern', cancel: 'Abbrechen', edit: 'Einstellungen', editClose: 'Einstellungen schließen', del: 'Löschen', sure: 'Löschen? Nochmal tippen', deleted: 'Gelöscht.', undo: 'Rückgängig', undone: 'Rückgängig gemacht.', saved: 'Fertig, gespeichert.', needName: 'Gib ihm einen Namen.', needTime: 'Gib mindestens eine Uhrzeit an.', needDay: 'Wähle mindestens einen Tag.', full: 'Du hast {n} Medikamente, das Maximum.', empty: 'Noch keine Medikamente.', emptyText: 'Füge das erste hinzu, dann erinnert Capri dich zu jeder Uhrzeit.', emptyAdd: 'Medikament hinzufügen', take: 'Genommen', skip: 'Auslassen', taken: 'Genommen', skipped: 'Ausgelassen', due: 'jetzt', later: 'später', missed: 'verpasst', undoDose: 'Rückgängig', todayTitle: 'Heute', todayText: '{done} von {total} genommen', todayNone: 'Heute ist nichts fällig.', todayAll: 'Heute alles genommen!', stockLeft: 'Noch {n}', stockDays: 'etwa {n} Tage', stockNone: 'Ich zähle die Tabletten nicht.', stockCount: 'Zählen', minus: 'Eine weniger', plus: 'Eine mehr', buyLabel: 'Ich habe gekauft…', buyBtn: 'Dazu', bought: '{n} dazugezählt.', adherence: 'Letzte 7 Tage: {taken} von {expected} genommen.', perDose: '{n} pro Mal', footer: 'Capri erinnert und zählt nur. Es ist kein Medizinprodukt und gibt keine medizinischen Ratschläge.', back: 'Zurück', stockSet: 'Notiert: noch {n}.', stockNeg: 'Es kann nicht unter null sein.', warnDays: 'Warnen bei {n} Tagen' },
  it: { title: 'Medicine', kicker: '// LE TUE MEDICINE', intro: 'I tuoi orari, quanto resta nella scatola e quando conviene ricomprare. Prese e saltate si annotano qui.', how: 'Anche a voce: «Capri, aggiungi la medicina X alle 8», «ho preso la pastiglia», «me ne restano 20».', disclaimer: 'Capri ricorda e conta soltanto. Non è un dispositivo medico e non dà consigli medici.', add: '+ Aggiungi medicina', formNew: 'Nuova medicina', formEdit: 'Impostazioni della medicina', nameLabel: 'Nome', doseLabel: 'Dose (come la scrivi, es. 1 pastiglia)', perLabel: 'Pastiglie per volta', timesLabel: 'Orari', addTime: '+ Orario', removeTime: 'Togli orario', daysLabel: 'Giorni', everyDay: 'Tutti i giorni', stockLabel: 'Pastiglie che hai (vuoto = non conto)', warnLabel: 'Avvisa quando restano (giorni)', save: 'Salva', cancel: 'Annulla', edit: 'Impostazioni', editClose: 'Chiudi impostazioni', del: 'Elimina', sure: 'Eliminare? Tocca ancora', deleted: 'Eliminata.', undo: 'Annulla', undone: 'Annullato.', saved: 'Fatto, salvata.', needName: 'Dalle un nome.', needTime: 'Metti almeno un orario.', needDay: 'Scegli almeno un giorno.', full: 'Hai {n} medicine, il massimo.', empty: 'Non hai ancora medicine.', emptyText: 'Aggiungi la prima e Capri ti ricorda a ogni orario che hai impostato.', emptyAdd: 'Aggiungi medicina', take: 'Presa', skip: 'Salta', taken: 'Presa', skipped: 'Saltata', due: 'ora', later: 'dopo', missed: 'persa', undoDose: 'Annulla', todayTitle: 'Oggi', todayText: '{done} su {total} prese', todayNone: 'Oggi non c’è nulla.', todayAll: 'Tutte prese per oggi!', stockLeft: 'Ne restano {n}', stockDays: 'circa {n} giorni', stockNone: 'Non conto le pastiglie.', stockCount: 'Conta', minus: 'Una in meno', plus: 'Una in più', buyLabel: 'Ho comprato…', buyBtn: 'Aggiungi', bought: 'Aggiunte {n}.', adherence: 'Ultimi 7 giorni: hai preso {taken} su {expected}.', perDose: '{n} per volta', footer: 'Capri ricorda e conta soltanto. Non è un dispositivo medico e non dà consigli medici.', back: 'Indietro', stockSet: 'Segnato: ne restano {n}.', stockNeg: 'Non può essere meno di zero.', warnDays: 'Avvisa a {n} giorni' },
};
const W = I18N[lang];

const ui = { formFor: null, adding: false, times: [], days: null, per: 1, warn: 7, armed: null };
let book = loadBook();
let msgTimer = 0;

function notice(text, undo = null) {
  const n = $('#notice');
  n.replaceChildren();
  const p = el('span');
  p.textContent = text;
  n.append(p);
  if (undo) {
    const b = el('button', 'btn');
    b.type = 'button';
    b.textContent = W.undo;
    b.addEventListener('click', () => { undo(); n.replaceChildren(); clearTimeout(msgTimer); });
    n.append(' ', b);
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => n.replaceChildren(), UNDO_MS);
  } else {
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => n.replaceChildren(), 4000);
  }
}
/** Saves a new book and draws it again. `undo` (optional) takes the change back for a few seconds. */
function commit(next, msg = '', undo = null) {
  const before = book;
  book = { ...next, meds: next.meds.slice() };
  saveBook(book);
  render();
  if (msg) notice(msg, undo ? () => { book = before; saveBook(book); render(); } : null);
}
const withMed = (med) => ({ ...book, meds: book.meds.map((m) => (m.id === med.id ? med : m)) });
const medOf = (node) => {
  const id = node.closest('[data-id]')?.dataset.id;
  return book.meds.find((x) => x.id === id) || null;
};
const slotLabel = (slot) => {
  const { h, m } = parseSlot(slot);
  return clock(h, m);
};

// ---- one card per medicine
function slotRow(s) {
  const row = el('div', 'md-slot');
  const when = el('span', 'when');
  when.textContent = slotLabel(s.slot);
  const state = el('span', `state ${s.status}`);
  state.textContent = s.status === 'done' ? W.taken : s.status === 'skipped' ? W.skipped : { due: W.due, later: W.later, missed: W.missed }[s.status] || '';
  row.append(when, state);
  if (s.status === 'done' || s.status === 'skipped') {
    const undo = el('button', 'btn');
    undo.type = 'button';
    undo.dataset.act = 'undo-slot';
    undo.dataset.slot = s.slot;
    undo.textContent = W.undoDose;
    row.append(undo);
    return row;
  }
  const take = el('button', 'btn primary');
  take.type = 'button';
  take.dataset.act = 'take';
  take.dataset.slot = s.slot;
  take.textContent = W.take;
  take.setAttribute('aria-label', `${W.take} ${slotLabel(s.slot)}`);
  const skip = el('button', 'btn');
  skip.type = 'button';
  skip.dataset.act = 'skip';
  skip.dataset.slot = s.slot;
  skip.textContent = W.skip;
  skip.setAttribute('aria-label', `${W.skip} ${slotLabel(s.slot)}`);
  row.append(take, skip);
  return row;
}

function stockBox(med) {
  const stock = el('div', 'md-stock');
  const num = el('span', 'num');
  const lbl = el('span', 'lbl');
  if (med.stock === null || med.stock === undefined) {
    num.textContent = '—';
    lbl.textContent = W.stockNone;
    const count = el('button', 'btn');
    count.type = 'button';
    count.dataset.act = 'settings';
    count.textContent = W.stockCount;
    stock.append(num, lbl, count);
    return stock;
  }
  num.textContent = String(med.stock);
  const n = daysLeft(med);
  lbl.textContent = `${fill(W.stockLeft, { n: med.stock })}${n !== null ? ` · ${fill(W.stockDays, { n })}` : ''}`;
  if (needsRefill(med)) lbl.style.color = 'var(--h-gold)';
  const down = el('button', 'btn step');
  down.type = 'button';
  down.dataset.act = 'stock-down';
  down.textContent = '−';
  down.setAttribute('aria-label', W.minus);
  const up = el('button', 'btn step');
  up.type = 'button';
  up.dataset.act = 'stock-up';
  up.textContent = '+';
  up.setAttribute('aria-label', W.plus);
  stock.append(num, lbl, down, up);
  return stock;
}

function card(med, now) {
  const art = el('article', 'habit');
  art.dataset.id = med.id;
  const head = el('div', 'hhead');
  const name = el('div', 'hname');
  name.textContent = med.name;
  head.append(name);
  const meta = el('div', 'meta');
  if (med.dose) meta.append(Object.assign(el('span'), { textContent: med.dose }));
  if (med.per > 1) meta.append(Object.assign(el('span'), { textContent: fill(W.perDose, { n: med.per }) }));
  meta.append(Object.assign(el('span'), { textContent: med.days ? med.days.map((d) => dayName(d)).join(' · ') : W.everyDay }));
  art.append(head, meta);

  const today = el('div', 'md-today');
  const slots = statusOf(med, now);
  for (const s of slots) today.append(slotRow(s));
  if (!slots.length) today.append(Object.assign(el('p', 'muted'), { textContent: W.todayNone }));
  art.append(today);

  art.append(stockBox(med));
  if (med.stock !== null && med.stock !== undefined) {
    const buy = el('div', 'md-buy');
    const inp = el('input');
    inp.type = 'number';
    inp.min = '1';
    inp.max = '9999';
    inp.inputMode = 'numeric';
    inp.placeholder = W.buyLabel;
    inp.setAttribute('aria-label', W.buyLabel);
    inp.dataset.role = 'buy';
    const go = el('button', 'btn');
    go.type = 'button';
    go.dataset.act = 'buy';
    go.textContent = W.buyBtn;
    buy.append(inp, go);
    art.append(buy);
  }

  const ad = adherence(med, 7, now);
  art.append(Object.assign(el('p', 'md-adh'), { textContent: fill(W.adherence, { taken: ad.taken, expected: ad.expected }) }));

  const tools = el('div', 'tools');
  const undoBtn = el('button', 'btn');
  undoBtn.type = 'button';
  undoBtn.dataset.act = 'undo-last';
  undoBtn.textContent = W.undoDose;
  const settings = el('button', 'btn');
  settings.type = 'button';
  settings.dataset.act = 'settings';
  settings.textContent = W.edit;
  tools.append(undoBtn, settings);
  art.append(tools);
  return art;
}

// ---- the page
function render() {
  const now = Date.now();
  const locked = lockedLine();
  $('#locked').hidden = !locked;
  $('#locked').textContent = locked || '';
  for (const id of ['#list', '#todayBox', '#addBox', '#empty']) $(id).hidden = Boolean(locked) || (id === '#empty' && book.meds.length > 0);
  if (locked) return;

  const slots = book.meds.flatMap((m) => statusOf(m, now));
  const done = slots.filter((s) => s.status === 'done').length;
  $('#todayNum').textContent = slots.length ? `${done}/${slots.length}` : '—';
  $('#todayText').textContent = !slots.length ? W.todayNone : done === slots.length ? W.todayAll : fill(W.todayText, { done, total: slots.length });
  const segs = $('#todaySegs');
  segs.replaceChildren(...slots.map((s) => el('span', s.status === 'done' ? 'seg on' : 'seg')));
  segs.hidden = !slots.length;

  $('#list').replaceChildren(...book.meds.map((m) => card(m, now)));
  $('#empty').replaceChildren();
  if (!book.meds.length) {
    const head = el('p');
    const strong = el('b');
    strong.textContent = W.empty;
    head.append(strong);
    const p = el('p', 'muted');
    p.textContent = W.emptyText;
    const go = el('button', 'btn primary');
    go.type = 'button';
    go.id = 'emptyAdd';
    go.textContent = W.emptyAdd;
    go.addEventListener('click', () => openForm(null));
    $('#empty').append(head, p, go);
  }
  $('#add').disabled = book.meds.length >= MAX_MEDS;
}

$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const med = medOf(b);
  if (!med) return;
  const now = Date.now();
  const day = dayKey(now);
  switch (b.dataset.act) {
    case 'take':
      return commit(withMed(logDose(med, b.dataset.slot, 'taken', now, day)));
    case 'skip':
      return commit(withMed(logDose(med, b.dataset.slot, 'skipped', now, day)));
    case 'undo-slot':
      return commit(withMed(clearSlot(med, b.dataset.slot, now, day)), W.undone);
    case 'undo-last':
      return commit(withMed(undoLast(med)), W.undone);
    case 'stock-down':
    case 'stock-up': {
      if (med.stock === null || med.stock === undefined) return;
      const stock = Math.max(0, Math.min(9999, med.stock + (b.dataset.act === 'stock-up' ? 1 : -1)));
      return commit(withMed({ ...med, stock }));
    }
    case 'buy': {
      const inp = b.closest('.md-buy')?.querySelector('input[data-role="buy"]');
      const n = Math.floor(Number(inp?.value));
      if (!Number.isFinite(n) || n < 1) return notice(W.stockNeg);
      const add = Math.min(9999, n);
      if (inp) inp.value = '';
      return commit(withMed({ ...med, stock: Math.min(9999, (med.stock ?? 0) + add) }), fill(W.bought, { n: add }));
    }
    case 'settings':
      return openForm(med);
    default:
  }
});

// ---- add / edit form
function setPer(n) {
  ui.per = Math.min(99, Math.max(1, n));
  $('#fPerOut').textContent = String(ui.per);
}
function setWarn(n) {
  ui.warn = Math.min(60, Math.max(1, n));
  $('#fWarnOut').textContent = String(ui.warn);
}
function renderTimes() {
  $('#times').replaceChildren(...ui.times.map((t, i) => {
    const row = el('div', 'row');
    const inp = el('input');
    inp.type = 'time';
    inp.value = t;
    inp.dataset.idx = String(i);
    inp.setAttribute('aria-label', `${W.timesLabel} ${i + 1}`);
    const rm = el('button', 'btn');
    rm.type = 'button';
    rm.dataset.act = 'time-remove';
    rm.dataset.idx = String(i);
    rm.textContent = '✕';
    rm.setAttribute('aria-label', W.removeTime);
    row.append(inp, rm);
    return row;
  }));
  $('#addTime').textContent = W.addTime;
  $('#addTime').disabled = ui.times.length >= MAX_TIMES;
}
function renderDays() {
  const box = $('#days');
  box.replaceChildren();
  const every = el('button', 'btn');
  every.type = 'button';
  every.dataset.act = 'every';
  every.setAttribute('aria-pressed', String(ui.days === null));
  every.textContent = W.everyDay;
  box.append(every);
  for (const d of DAY_ORDER) {
    const b = el('button', 'btn');
    b.type = 'button';
    b.dataset.act = 'day';
    b.dataset.d = String(d);
    b.setAttribute('aria-pressed', String(ui.days === null || ui.days.includes(d)));
    b.textContent = dayName(d);
    box.append(b);
  }
}
function openForm(med) {
  ui.formFor = med ? med.id : null;
  ui.times = med ? med.times.map((t) => slotOf(t)) : ['08:00'];
  ui.days = med && med.days ? [...med.days] : null;
  setPer(med ? med.per : 1);
  setWarn(med ? med.warnDays : 7);
  $('#formTitle').textContent = med ? W.formEdit : W.formNew;
  $('#fName').value = med ? med.name : '';
  $('#fDose').value = med ? med.dose : '';
  $('#fStock').value = med && med.stock !== null && med.stock !== undefined ? String(med.stock) : '';
  $('#formWarn').textContent = '';
  $('#formDelete').hidden = !med;
  $('#formDelete').textContent = W.del;
  $('#form').hidden = false;
  renderTimes();
  renderDays();
  $('#fName').focus();
}
function closeForm() {
  $('#form').hidden = true;
  ui.formFor = null;
  ui.armed = null;
  $('#add').focus();
}
$('#add').addEventListener('click', () => {
  if (book.meds.length >= MAX_MEDS) return notice(fill(W.full, { n: MAX_MEDS }));
  openForm(null);
});
$('#addTime').addEventListener('click', () => {
  if (ui.times.length >= MAX_TIMES) return;
  ui.times = [...ui.times, '08:00'];
  renderTimes();
});
$('#times').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act="time-remove"]');
  if (!b) return;
  ui.times = ui.times.filter((_, i) => i !== Number(b.dataset.idx));
  renderTimes();
});
$('#times').addEventListener('input', (e) => {
  const i = Number(e.target.dataset.idx);
  if (Number.isInteger(i)) ui.times[i] = e.target.value;
});
$('#days').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  if (b.dataset.act === 'every') ui.days = ui.days === null ? [1, 2, 3, 4, 5] : null;
  else {
    const d = Number(b.dataset.d);
    const cur = ui.days ?? [0, 1, 2, 3, 4, 5, 6];
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((x, y) => x - y);
    if (!next.length) { $('#formWarn').textContent = W.needDay; return; }
    ui.days = next.length === 7 ? null : next;
  }
  $('#formWarn').textContent = '';
  renderDays();
});
$('#perDown').addEventListener('click', () => setPer(ui.per - 1));
$('#perUp').addEventListener('click', () => setPer(ui.per + 1));
$('#warnDown').addEventListener('click', () => setWarn(ui.warn - 1));
$('#warnUp').addEventListener('click', () => setWarn(ui.warn + 1));
$('#formCancel').addEventListener('click', closeForm);
// delete: armed by a second tap, then undone for a few seconds
$('#formDelete').addEventListener('click', () => {
  const med = book.meds.find((m) => m.id === ui.formFor);
  if (!med) return closeForm();
  const now = Date.now();
  if (ui.armed?.id === med.id && now - ui.armed.at < ARM_MS) {
    ui.armed = null;
    $('#form').hidden = true;
    ui.formFor = null;
    return commit({ ...book, meds: book.meds.filter((m) => m.id !== med.id) }, W.deleted, true);
  }
  ui.armed = { id: med.id, at: now };
  $('#formDelete').textContent = W.sure;
  $('#formWarn').textContent = W.sure;
});
$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#fName').value.trim().slice(0, MAX_NAME);
  if (!name) { $('#formWarn').textContent = W.needName; return; }
  const times = ui.times.map(fromInput).filter(Boolean);
  if (!times.length) { $('#formWarn').textContent = W.needTime; return; }
  const stockRaw = $('#fStock').value.trim();
  const stockN = stockRaw === '' ? null : Math.floor(Number(stockRaw));
  if (stockN !== null && (!Number.isFinite(stockN) || stockN < 0)) { $('#formWarn').textContent = W.stockNeg; return; }
  const dose = $('#fDose').value.trim().slice(0, MAX_DOSE);
  const fields = { name, dose, per: ui.per, times, days: ui.days, stock: stockN, warnDays: ui.warn };
  if (ui.formFor) {
    const med = book.meds.find((m) => m.id === ui.formFor);
    const next = med && cleanMed({ ...med, ...fields });
    if (!next) return closeForm();
    $('#form').hidden = true;
    ui.formFor = null;
    return commit(withMed(next), W.saved);
  }
  if (book.meds.length >= MAX_MEDS) return notice(fill(W.full, { n: MAX_MEDS }));
  const med = makeMed(fields, Date.now());
  if (!med) { $('#formWarn').textContent = W.needName; return; }
  $('#form').hidden = true;
  commit({ ...book, meds: [...book.meds, med] }, W.saved);
});
const fromInput = (v) => {
  const r = /^(\d{1,2}):(\d{2})$/.exec(String(v || ''));
  return r ? { h: Number(r[1]), m: Number(r[2]) } : null;
};

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { book = loadBook(); render(); }
});
$('#back').addEventListener('click', () => { history.back(); });
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#add').textContent = W.add;
$('#formSave').textContent = W.save;
$('#formCancel').textContent = W.cancel;
$('#nameLabel').textContent = W.nameLabel;
$('#doseLabel').textContent = W.doseLabel;
$('#perLabel').textContent = W.perLabel;
$('#timesLabel').textContent = W.timesLabel;
$('#daysLabel').textContent = W.daysLabel;
$('#stockLabel').textContent = W.stockLabel;
$('#warnLabel').textContent = W.warnLabel;
$('#todayTitle').textContent = W.todayTitle;
$('#fDose').placeholder = W.doseLabel;
$('#footer').textContent = W.footer;
$('#disclaimer').textContent = W.disclaimer;
render();
