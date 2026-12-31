// (1.18) The page of your moments (moments.html): your days together with Capri and what is next, your special dates (up to 12),
// and the album of memories (the ones you save, and the ones she celebrated). The same book Capri keeps (moments.js, localStorage
// capri.moments). Everything stays on this phone.
import { loadBook, saveBook, KEY } from './moments.js';
import { offerUndo } from './undo-toast.js'; // (1.18) a delete can be taken back for 6 s
import { addDate, removeDate, addMemory, removeAlbum, daysTogether, nextUp, albumSorted, civil, MAX_DATES, MAX_ALBUM, MAX_NAME, MAX_NOTE } from './moments-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const I18N = {
  es: { title: 'Momentos', kicker: '// MOMENTOS Y RECUERDOS', intro: 'Celebramos juntas lo que importa: tu cumpleaños, nuestro aniversario, las fechas que tú pongas y un álbum de recuerdos.', how: 'También por voz: «Capri, guarda este momento: aprobé el examen», «apunta una fecha especial: el cumpleaños de mamá es el 3 de mayo», «¿cuántos días llevamos juntas?».', disclaimer: 'Todo se queda en este teléfono. Nada sale a la cuenta ni a la IA.', back: 'Volver', footer: 'Todo se queda en este teléfono. Nada sale a la cuenta ni a la IA.', together: 'Con Capri', daysLine: 'Llevamos {n} días juntas.', since: 'Desde el {date}.', nextTitle: 'Lo que viene', nextNone: 'Aún no hay nada cerca.', inDays: 'en {n} días', today: 'hoy', yearsN: '{n} años', daysN: '{n} días', datesTitle: 'Fechas especiales', datesEmpty: 'Aún no tienes fechas.', datesEmptyText: 'Guarda el cumpleaños de alguien, un día que te importe o un aniversario. Hasta {n}.', addDate: '+ Nueva fecha', addDateTitle: 'Nueva fecha especial', dName: 'Nombre (ej. Cumpleaños de mamá)', dMonth: 'Mes', dDay: 'Día', dYear: 'Año (opcional)', dSave: 'Guardar', cancel: 'Cancelar', dFull: 'Ya tienes {n} fechas, el máximo. Borra una para añadir otra.', dSaved: 'Listo, guardada.', dRemoved: 'Borrada.', dDup: 'Ya tienes esa fecha.', dBad: 'Ese día no existe en el calendario.', needName: 'Ponle un nombre.', needDay: 'Pon un día.', albumTitle: 'Álbum', albumEmpty: 'El álbum está vacío.', albumEmptyText: 'Aquí caen tus recuerdos juntas y las fechas que Capri celebra. Guarda un momento cuando quieras.', addMem: '+ Guardar un momento', mTitle: 'Título', mNote: 'Nota (opcional)', mSave: 'Guardar', mFull: 'El álbum está lleno. Borra un recuerdo para guardar otro.', mSaved: 'Guardado en tu álbum.', mDeleted: 'Borrado.', needTitle: 'Ponle un título.', sure: '¿Borrar? Toca otra vez', del: 'Borrar', kBirthday: 'CUMPLE', kAnniv: 'ANIVERSARIO', kMilestone: 'DÍAS', kDate: 'FECHA', kMemory: 'RECUERDO', months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] },
  en: { title: 'Moments', kicker: '// MOMENTS AND MEMORIES', intro: 'We celebrate what matters together: your birthday, our anniversary, the dates you add and an album of memories.', how: 'By voice too: “Capri, save this moment: I passed the exam”, “add a special date: mom’s birthday is May 3”, “how many days have we been together?”.', disclaimer: 'It all stays on this phone. Nothing goes to the account or to the AI.', back: 'Back', footer: 'It all stays on this phone. Nothing goes to the account or to the AI.', together: 'With Capri', daysLine: 'We have been together {n} days.', since: 'Since {date}.', nextTitle: 'Coming up', nextNone: 'Nothing is close yet.', inDays: 'in {n} days', today: 'today', yearsN: '{n} years', daysN: '{n} days', datesTitle: 'Special dates', datesEmpty: 'You have no dates yet.', datesEmptyText: 'Keep someone’s birthday, a day that matters or an anniversary. Up to {n}.', addDate: '+ New date', addDateTitle: 'New special date', dName: 'Name (e.g. Mom’s birthday)', dMonth: 'Month', dDay: 'Day', dYear: 'Year (optional)', dSave: 'Save', cancel: 'Cancel', dFull: 'You have {n} dates, the maximum. Delete one to add another.', dSaved: 'Done, saved.', dRemoved: 'Deleted.', dDup: 'You already have that date.', dBad: 'That day doesn’t exist on the calendar.', needName: 'Give it a name.', needDay: 'Enter a day.', albumTitle: 'Album', albumEmpty: 'The album is empty.', albumEmptyText: 'Your memories together and the dates Capri celebrates land here. Save a moment whenever you like.', addMem: '+ Save a moment', mTitle: 'Title', mNote: 'Note (optional)', mSave: 'Save', mFull: 'The album is full. Delete a memory to save another.', mSaved: 'Saved in your album.', mDeleted: 'Deleted.', needTitle: 'Give it a title.', sure: 'Delete? Tap again', del: 'Delete', kBirthday: 'BIRTHDAY', kAnniv: 'ANNIVERSARY', kMilestone: 'DAYS', kDate: 'DATE', kMemory: 'MEMORY', months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] },
  fr: { title: 'Moments', kicker: '// MOMENTS ET SOUVENIRS', intro: 'On fête ensemble ce qui compte : ton anniversaire, notre anniversaire, les dates que tu ajoutes et un album de souvenirs.', how: 'Aussi à la voix : « Capri, garde ce moment : j’ai réussi l’examen », « ajoute une date spéciale : l’anniversaire de maman est le 3 mai », « ça fait combien de jours qu’on est ensemble ? ».', disclaimer: 'Tout reste sur ce téléphone. Rien ne part sur le compte ni vers l’IA.', back: 'Retour', footer: 'Tout reste sur ce téléphone. Rien ne part sur le compte ni vers l’IA.', together: 'Avec Capri', daysLine: 'Ça fait {n} jours qu’on est ensemble.', since: 'Depuis le {date}.', nextTitle: 'À venir', nextNone: 'Rien de proche pour l’instant.', inDays: 'dans {n} jours', today: 'aujourd’hui', yearsN: '{n} ans', daysN: '{n} jours', datesTitle: 'Dates spéciales', datesEmpty: 'Tu n’as pas encore de dates.', datesEmptyText: 'Garde l’anniversaire de quelqu’un, un jour important ou un anniversaire. Jusqu’à {n}.', addDate: '+ Nouvelle date', addDateTitle: 'Nouvelle date spéciale', dName: 'Nom (ex. Anniversaire de maman)', dMonth: 'Mois', dDay: 'Jour', dYear: 'Année (facultatif)', dSave: 'Enregistrer', cancel: 'Annuler', dFull: 'Tu as {n} dates, le maximum. Supprimes-en une pour en ajouter une autre.', dSaved: 'C’est fait, enregistrée.', dRemoved: 'Supprimée.', dDup: 'Tu as déjà cette date.', dBad: 'Ce jour n’existe pas dans le calendrier.', needName: 'Donne-lui un nom.', needDay: 'Indique un jour.', albumTitle: 'Album', albumEmpty: 'L’album est vide.', albumEmptyText: 'Tes souvenirs ensemble et les dates que Capri fête arrivent ici. Garde un moment quand tu veux.', addMem: '+ Garder un moment', mTitle: 'Titre', mNote: 'Note (facultatif)', mSave: 'Enregistrer', mFull: 'L’album est plein. Supprime un souvenir pour en garder un autre.', mSaved: 'Gardé dans ton album.', mDeleted: 'Supprimé.', needTitle: 'Donne-lui un titre.', sure: 'Supprimer ? Touche encore', del: 'Supprimer', kBirthday: 'ANNIV', kAnniv: 'ANNIVERSAIRE', kMilestone: 'JOURS', kDate: 'DATE', kMemory: 'SOUVENIR', months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'] },
  pt: { title: 'Momentos', kicker: '// MOMENTOS E LEMBRANÇAS', intro: 'Celebramos juntas o que importa: seu aniversário, nosso aniversário, as datas que você põe e um álbum de lembranças.', how: 'Também por voz: «Capri, guarda este momento: passei na prova», «anota uma data especial: o aniversário da mamãe é 3 de maio», «quantos dias estamos juntas?».', disclaimer: 'Tudo fica neste telefone. Nada vai para a conta nem para a IA.', back: 'Voltar', footer: 'Tudo fica neste telefone. Nada vai para a conta nem para a IA.', together: 'Com a Capri', daysLine: 'Estamos juntas há {n} dias.', since: 'Desde {date}.', nextTitle: 'Próximos', nextNone: 'Nada perto ainda.', inDays: 'em {n} dias', today: 'hoje', yearsN: '{n} anos', daysN: '{n} dias', datesTitle: 'Datas especiais', datesEmpty: 'Você ainda não tem datas.', datesEmptyText: 'Guarde o aniversário de alguém, um dia importante ou um aniversário. Até {n}.', addDate: '+ Nova data', addDateTitle: 'Nova data especial', dName: 'Nome (ex. Aniversário da mamãe)', dMonth: 'Mês', dDay: 'Dia', dYear: 'Ano (opcional)', dSave: 'Salvar', cancel: 'Cancelar', dFull: 'Você já tem {n} datas, o máximo. Apague uma para adicionar outra.', dSaved: 'Pronto, salva.', dRemoved: 'Apagada.', dDup: 'Você já tem essa data.', dBad: 'Esse dia não existe no calendário.', needName: 'Dê um nome.', needDay: 'Informe um dia.', albumTitle: 'Álbum', albumEmpty: 'O álbum está vazio.', albumEmptyText: 'Suas lembranças juntas e as datas que a Capri celebra aparecem aqui. Guarde um momento quando quiser.', addMem: '+ Guardar um momento', mTitle: 'Título', mNote: 'Nota (opcional)', mSave: 'Salvar', mFull: 'O álbum está cheio. Apague uma lembrança para guardar outra.', mSaved: 'Salvo no seu álbum.', mDeleted: 'Apagado.', needTitle: 'Dê um título.', sure: 'Apagar? Toque de novo', del: 'Apagar', kBirthday: 'ANIV', kAnniv: 'ANIVERSÁRIO', kMilestone: 'DIAS', kDate: 'DATA', kMemory: 'LEMBRANÇA', months: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'] },
  ru: { title: 'Моменты', kicker: '// МОМЕНТЫ И ВОСПОМИНАНИЯ', intro: 'Мы отмечаем вместе то, что важно: твой день рождения, нашу годовщину, даты, которые ты добавишь, и альбом воспоминаний.', how: 'Можно и голосом: «Капри, сохрани этот момент: я сдала экзамен», «добавь особенную дату: день рождения мамы 3 мая», «сколько дней мы вместе?».', disclaimer: 'Всё остаётся на этом телефоне. Ничего не уходит в аккаунт и в ИИ.', back: 'Назад', footer: 'Всё остаётся на этом телефоне. Ничего не уходит в аккаунт и в ИИ.', together: 'С Capri', daysLine: 'Мы вместе {n} дн.', since: 'С {date}.', nextTitle: 'Скоро', nextNone: 'Пока ничего близко.', inDays: 'через {n} дн.', today: 'сегодня', yearsN: '{n} лет', daysN: '{n} дней', datesTitle: 'Особенные даты', datesEmpty: 'Пока нет дат.', datesEmptyText: 'Сохрани день рождения кого-то, важный день или годовщину. До {n}.', addDate: '+ Новая дата', addDateTitle: 'Новая особенная дата', dName: 'Название (напр. День рождения мамы)', dMonth: 'Месяц', dDay: 'День', dYear: 'Год (необязательно)', dSave: 'Сохранить', cancel: 'Отмена', dFull: 'Уже {n} дат, это максимум. Удали одну, чтобы добавить другую.', dSaved: 'Готово, сохранила.', dRemoved: 'Удалено.', dDup: 'Такая дата уже есть.', dBad: 'Такого дня в календаре нет.', needName: 'Дай название.', needDay: 'Укажи день.', albumTitle: 'Альбом', albumEmpty: 'Альбом пуст.', albumEmptyText: 'Здесь появятся наши воспоминания и даты, которые отмечает Capri. Сохрани момент, когда захочешь.', addMem: '+ Сохранить момент', mTitle: 'Название', mNote: 'Заметка (необязательно)', mSave: 'Сохранить', mFull: 'Альбом полон. Удали воспоминание, чтобы сохранить другое.', mSaved: 'Сохранено в альбоме.', mDeleted: 'Удалено.', needTitle: 'Дай название.', sure: 'Удалить? Нажми ещё раз', del: 'Удалить', kBirthday: 'ДР', kAnniv: 'ГОДОВЩИНА', kMilestone: 'ДНИ', kDate: 'ДАТА', kMemory: 'ВОСПОМИНАНИЕ', months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'] },
  vi: { title: 'Khoảnh khắc', kicker: '// KHOẢNH KHẮC VÀ KỶ NIỆM', intro: 'Chúng mình cùng kỷ niệm những điều quan trọng: sinh nhật của bạn, kỷ niệm của chúng mình, các ngày bạn thêm vào và một album kỷ niệm.', how: 'Cũng có thể nói: «Capri, lưu khoảnh khắc này: mình thi đỗ rồi», «thêm ngày đặc biệt: sinh nhật mẹ là ngày 3 tháng 5», «chúng mình bên nhau được bao nhiêu ngày rồi?».', disclaimer: 'Mọi thứ đều ở trên điện thoại này. Không gửi lên tài khoản hay cho AI.', back: 'Quay lại', footer: 'Mọi thứ đều ở trên điện thoại này. Không gửi lên tài khoản hay cho AI.', together: 'Cùng Capri', daysLine: 'Chúng mình đã bên nhau {n} ngày.', since: 'Từ ngày {date}.', nextTitle: 'Sắp tới', nextNone: 'Chưa có gì sắp tới.', inDays: 'còn {n} ngày', today: 'hôm nay', yearsN: '{n} năm', daysN: '{n} ngày', datesTitle: 'Ngày đặc biệt', datesEmpty: 'Bạn chưa có ngày nào.', datesEmptyText: 'Lưu sinh nhật của ai đó, một ngày quan trọng hoặc một kỷ niệm. Tối đa {n}.', addDate: '+ Ngày mới', addDateTitle: 'Ngày đặc biệt mới', dName: 'Tên (vd. Sinh nhật mẹ)', dMonth: 'Tháng', dDay: 'Ngày', dYear: 'Năm (không bắt buộc)', dSave: 'Lưu', cancel: 'Huỷ', dFull: 'Bạn đã có {n} ngày, tối đa rồi. Xoá một ngày để thêm ngày khác.', dSaved: 'Xong, đã lưu.', dRemoved: 'Đã xoá.', dDup: 'Bạn đã có ngày này.', dBad: 'Ngày đó không có trong lịch.', needName: 'Hãy đặt tên.', needDay: 'Nhập ngày.', albumTitle: 'Album', albumEmpty: 'Album còn trống.', albumEmptyText: 'Kỷ niệm của chúng mình và các ngày Capri kỷ niệm sẽ hiện ở đây. Lưu một khoảnh khắc khi bạn muốn.', addMem: '+ Lưu một khoảnh khắc', mTitle: 'Tiêu đề', mNote: 'Ghi chú (không bắt buộc)', mSave: 'Lưu', mFull: 'Album đã đầy. Xoá một kỷ niệm để lưu cái khác.', mSaved: 'Đã lưu vào album.', mDeleted: 'Đã xoá.', needTitle: 'Hãy đặt tiêu đề.', sure: 'Xoá? Chạm lần nữa', del: 'Xoá', kBirthday: 'SINH NHẬT', kAnniv: 'KỶ NIỆM', kMilestone: 'NGÀY', kDate: 'NGÀY', kMemory: 'KỶ NIỆM', months: ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6', 'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12'] },
  ja: { title: '思い出', kicker: '// 思い出とアルバム', intro: '大切な日をいっしょにお祝いするよ。あなたの誕生日、私たちの記念日、あなたが追加する特別な日、それに思い出のアルバム。', how: '声でも話しかけてね：「Capri、この瞬間を保存：試験に受かった」「特別な日を追加：母の誕生日は5月3日」「一緒にいるのは何日？」。', disclaimer: 'すべてこの端末に残るよ。アカウントにもAIにも送られないよ。', back: '戻る', footer: 'すべてこの端末に残るよ。アカウントにもAIにも送られないよ。', together: 'Capriと', daysLine: '一緒にいるのは{n}日目だよ。', since: '{date}から。', nextTitle: 'これから', nextNone: 'まだ近い予定はないよ。', inDays: 'あと{n}日', today: '今日', yearsN: '{n}年', daysN: '{n}日', datesTitle: '特別な日', datesEmpty: 'まだ特別な日がないよ。', datesEmptyText: '誰かの誕生日や大切な日、記念日を残してね。最大{n}件。', addDate: '+ 新しい日', addDateTitle: '新しい特別な日', dName: '名前（例：母の誕生日）', dMonth: '月', dDay: '日', dYear: '年（任意）', dSave: '保存', cancel: 'やめる', dFull: '特別な日が上限の{n}件だよ。ひとつ消せば追加できるよ。', dSaved: 'できたよ、保存したよ。', dRemoved: '削除したよ。', dDup: 'その日はもうあるよ。', dBad: 'その日はカレンダーにないよ。', needName: '名前をつけてね。', needDay: '日を入れてね。', albumTitle: 'アルバム', albumEmpty: 'アルバムはまだ空だよ。', albumEmptyText: 'いっしょの思い出と、Capriがお祝いする日がここに並ぶよ。好きなときに瞬間を保存してね。', addMem: '+ 瞬間を保存', mTitle: 'タイトル', mNote: 'メモ（任意）', mSave: '保存', mFull: 'アルバムがいっぱいだよ。思い出をひとつ消せば保存できるよ。', mSaved: 'アルバムに保存したよ。', mDeleted: '削除したよ。', needTitle: 'タイトルをつけてね。', sure: '削除する？もう一度タップしてね', del: '削除', kBirthday: '誕生日', kAnniv: '記念日', kMilestone: '日数', kDate: '日付', kMemory: '思い出', months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'] },
  de: { title: 'Momente', kicker: '// MOMENTE UND ERINNERUNGEN', intro: 'Wir feiern zusammen, was zählt: deinen Geburtstag, unseren Jahrestag, die Tage, die du hinzufügst, und ein Album voller Erinnerungen.', how: 'Auch per Sprache: „Capri, speichere diesen Moment: ich habe die Prüfung bestanden“, „füge ein besonderes Datum hinzu: Mamas Geburtstag ist am 3. Mai“, „wie viele Tage sind wir schon zusammen?“.', disclaimer: 'Alles bleibt auf diesem Telefon. Nichts geht an das Konto oder an die KI.', back: 'Zurück', footer: 'Alles bleibt auf diesem Telefon. Nichts geht an das Konto oder an die KI.', together: 'Mit Capri', daysLine: 'Wir sind seit {n} Tagen zusammen.', since: 'Seit dem {date}.', nextTitle: 'Demnächst', nextNone: 'Noch nichts in der Nähe.', inDays: 'in {n} Tagen', today: 'heute', yearsN: '{n} Jahre', daysN: '{n} Tage', datesTitle: 'Besondere Daten', datesEmpty: 'Du hast noch keine Daten.', datesEmptyText: 'Speicher den Geburtstag von jemandem, einen wichtigen Tag oder einen Jahrestag. Bis zu {n}.', addDate: '+ Neues Datum', addDateTitle: 'Neues besonderes Datum', dName: 'Name (z. B. Mamas Geburtstag)', dMonth: 'Monat', dDay: 'Tag', dYear: 'Jahr (optional)', dSave: 'Speichern', cancel: 'Abbrechen', dFull: 'Du hast {n} Daten, das Maximum. Lösche eins, um ein anderes hinzuzufügen.', dSaved: 'Fertig, gespeichert.', dRemoved: 'Gelöscht.', dDup: 'Dieses Datum hast du schon.', dBad: 'Diesen Tag gibt es im Kalender nicht.', needName: 'Gib ihm einen Namen.', needDay: 'Gib einen Tag ein.', albumTitle: 'Album', albumEmpty: 'Das Album ist leer.', albumEmptyText: 'Hier landen eure gemeinsamen Erinnerungen und die Tage, die Capri feiert. Speichere einen Moment, wann du willst.', addMem: '+ Moment speichern', mTitle: 'Titel', mNote: 'Notiz (optional)', mSave: 'Speichern', mFull: 'Das Album ist voll. Lösche eine Erinnerung, um eine andere zu speichern.', mSaved: 'In deinem Album gespeichert.', mDeleted: 'Gelöscht.', needTitle: 'Gib einen Titel ein.', sure: 'Löschen? Nochmal tippen', del: 'Löschen', kBirthday: 'GEBURTSTAG', kAnniv: 'JAHRESTAG', kMilestone: 'TAGE', kDate: 'DATUM', kMemory: 'ERINNERUNG', months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'] },
  it: { title: 'Momenti', kicker: '// MOMENTI E RICORDI', intro: 'Festeggiamo insieme ciò che conta: il tuo compleanno, il nostro anniversario, le date che aggiungi e un album di ricordi.', how: 'Anche a voce: «Capri, salva questo momento: ho passato l’esame», «aggiungi una data speciale: il compleanno di mamma è il 3 maggio», «quanti giorni siamo insieme?».', disclaimer: 'Tutto resta su questo telefono. Nulla va sull’account né all’IA.', back: 'Indietro', footer: 'Tutto resta su questo telefono. Nulla va sull’account né all’IA.', together: 'Con Capri', daysLine: 'Siamo insieme da {n} giorni.', since: 'Dal {date}.', nextTitle: 'In arrivo', nextNone: 'Non c’è ancora nulla di vicino.', inDays: 'tra {n} giorni', today: 'oggi', yearsN: '{n} anni', daysN: '{n} giorni', datesTitle: 'Date speciali', datesEmpty: 'Non hai ancora date.', datesEmptyText: 'Salva il compleanno di qualcuno, un giorno importante o un anniversario. Fino a {n}.', addDate: '+ Nuova data', addDateTitle: 'Nuova data speciale', dName: 'Nome (es. Compleanno di mamma)', dMonth: 'Mese', dDay: 'Giorno', dYear: 'Anno (facoltativo)', dSave: 'Salva', cancel: 'Annulla', dFull: 'Hai {n} date, il massimo. Eliminane una per aggiungerne un’altra.', dSaved: 'Fatto, salvata.', dRemoved: 'Eliminata.', dDup: 'Hai già questa data.', dBad: 'Quel giorno non esiste nel calendario.', needName: 'Dagli un nome.', needDay: 'Scrivi un giorno.', albumTitle: 'Album', albumEmpty: 'L’album è vuoto.', albumEmptyText: 'Qui finiscono i vostri ricordi insieme e le date che Capri festeggia. Salva un momento quando vuoi.', addMem: '+ Salva un momento', mTitle: 'Titolo', mNote: 'Nota (facoltativa)', mSave: 'Salva', mFull: 'L’album è pieno. Elimina un ricordo per salvarne un altro.', mSaved: 'Salvato nel tuo album.', mDeleted: 'Eliminato.', needTitle: 'Dagli un titolo.', sure: 'Eliminare? Tocca ancora', del: 'Elimina', kBirthday: 'COMPLEANNO', kAnniv: 'ANNIVERSARIO', kMilestone: 'GIORNI', kDate: 'DATA', kMemory: 'RICORDO', months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'] },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const ONE_DAY = { 'días': 'día', 'dias': 'dia', 'days': 'day', 'jours': 'jour', 'Tagen': 'Tag', 'giorni': 'giorno' };
const oneDay = (s) => s.replace(/\b1 (días|dias|days|jours|Tagen|giorni)\b/g, (_, w) => `1 ${ONE_DAY[w]}`);
const fill = (tpl, o) => oneDay(tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? ''));
const DAY = 86400000;
const ARM_MS = 4000;
const KIND_LABEL = { birthday: W.kBirthday, anniv: W.kAnniv, milestone: W.kMilestone, date: W.kDate, memory: W.kMemory };

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#footer').textContent = W.footer;
$('#back').setAttribute('aria-label', W.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
$('#togetherTitle').textContent = W.together;
$('#nextTitle').textContent = W.nextTitle;
$('#datesTitle').textContent = W.datesTitle;
$('#albumTitle').textContent = W.albumTitle;
$('#addDateBtn').textContent = W.addDate;
$('#addDateTitle').textContent = W.addDateTitle;
$('#dNameLabel').textContent = W.dName;
$('#dMonthLabel').textContent = W.dMonth;
$('#dDayLabel').textContent = W.dDay;
$('#dYearLabel').textContent = W.dYear;
$('#dSave').textContent = W.dSave;
$('#dCancel').textContent = W.cancel;
$('#addMemBtn').textContent = W.addMem;
$('#mTitleLabel').textContent = W.mTitle;
$('#mNoteLabel').textContent = W.mNote;
$('#mSave').textContent = W.mSave;
$('#mCancel').textContent = W.cancel;
$('#dName').maxLength = MAX_NAME;
$('#mTitle').maxLength = MAX_NAME;
$('#mNote').maxLength = MAX_NOTE;
$('#dMonth').replaceChildren(...W.months.map((name, i) => {
  const o = el('option');
  o.value = String(i + 1);
  o.textContent = name;
  return o;
}));

let book = loadBook();
const ui = { addingDate: false, addingMem: false, armed: null };
const notice = (text) => { $('#notice').textContent = text; };
const commit = (next, msg = '') => { book = next; saveBook(book); if (msg) notice(msg); render(); };
const now = () => Date.now();
const fmtDate = (ms) => new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ms));
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Days from today until a special date's next day (0 = today). Feb 29 is kept on Feb 28 in a year without one. */
function inDaysOf(x, t) {
  const c = civil(t);
  const today = new Date(c.y, c.m - 1, c.d).getTime();
  for (const y of [c.y, c.y + 1]) {
    const d = x.m === 2 && x.d === 29 && !isLeap(y) ? 28 : x.d;
    const at = new Date(y, x.m - 1, d).getTime();
    if (at >= today) return Math.round((at - today) / DAY);
  }
  return 0;
}
const dateLabel = (x) => `${x.d} ${W.months[x.m - 1]}${x.y ? ` ${x.y}` : ''}`;

// ---- the days together and what is next
function renderTogether(t) {
  const days = daysTogether(book, t);
  $('#daysNum').textContent = days ? String(days) : '—';
  $('#daysText').textContent = days ? fill(W.daysLine, { n: days }) : W.nextNone;
  $('#sinceText').textContent = book.first ? fill(W.since, { date: fmtDate(book.first) }) : '';
  const items = nextUp(book, t, 4);
  $('#nextList').replaceChildren(...items.map((i) => {
    const li = el('li');
    const k = el('span', `kind k-${i.kind === 'milestone' ? 'anniv' : i.kind}`);
    k.textContent = KIND_LABEL[i.kind] || '';
    const name = el('span');
    name.style.flex = '1';
    name.textContent = i.kind === 'anniv' ? fill(W.yearsN, { n: i.n }) : i.kind === 'milestone' ? fill(W.daysN, { n: i.n }) : (i.name || '');
    const when = el('span', 'soon');
    when.textContent = i.inDays === 0 ? W.today : fill(W.inDays, { n: i.inDays });
    li.append(k, name, when);
    return li;
  }));
  if (!items.length) {
    const li = el('li', 'muted');
    li.textContent = W.nextNone;
    $('#nextList').replaceChildren(li);
  }
}

// ---- special dates
function renderDates(t) {
  const list = [...book.dates].sort((a, b) => inDaysOf(a, t) - inDaysOf(b, t));
  $('#dates').replaceChildren(...list.map((x) => {
    const art = el('article', 'panel item');
    art.dataset.id = x.id;
    const txt = el('div', 'txt');
    const k = el('span', 'kind k-date');
    k.textContent = W.kDate;
    const ttl = el('div', 'ttl');
    ttl.textContent = x.name;
    const sub = el('div', 'sub');
    const n = inDaysOf(x, t);
    sub.textContent = `${dateLabel(x)} · ${n === 0 ? W.today : fill(W.inDays, { n })}`;
    txt.append(k, ttl, sub);
    const del = el('button', 'btn danger');
    del.type = 'button';
    del.dataset.act = 'del-date';
    const armed = ui.armed?.id === x.id && t - ui.armed.at < ARM_MS;
    del.textContent = armed ? W.sure : W.del;
    art.append(txt, del);
    return art;
  }));
  $('#datesEmpty').hidden = book.dates.length > 0;
  $('#datesEmpty').replaceChildren();
  if (!book.dates.length) {
    const head = el('p'); const strong = el('b'); strong.textContent = W.datesEmpty; head.append(strong);
    const p = el('p', 'muted'); p.textContent = fill(W.datesEmptyText, { n: MAX_DATES });
    $('#datesEmpty').append(head, p);
  }
  $('#addDateBtn').disabled = book.dates.length >= MAX_DATES;
  $('#addDateForm').hidden = !ui.addingDate;
}

// ---- the album
function renderAlbum(t) {
  const entries = albumSorted(book);
  $('#album').replaceChildren(...entries.map((e) => {
    const art = el('article', 'panel item');
    art.dataset.id = e.id;
    const txt = el('div', 'txt');
    const k = el('span', `kind k-${e.kind}`);
    k.textContent = KIND_LABEL[e.kind] || '';
    const ttl = el('div', 'ttl');
    ttl.textContent = e.title;
    const sub = el('div', 'sub');
    sub.textContent = fmtDate(e.ts);
    txt.append(k, ttl, sub);
    if (e.note) {
      const note = el('p', 'muted note');
      note.textContent = e.note;
      txt.append(note);
    }
    art.append(txt);
    if (e.kind === 'memory') {
      const del = el('button', 'btn danger');
      del.type = 'button';
      del.dataset.act = 'del-mem';
      const armed = ui.armed?.id === e.id && t - ui.armed.at < ARM_MS;
      del.textContent = armed ? W.sure : W.del;
      art.append(del);
    }
    return art;
  }));
  $('#albumEmpty').hidden = entries.length > 0;
  $('#albumEmpty').replaceChildren();
  if (!entries.length) {
    const head = el('p'); const strong = el('b'); strong.textContent = W.albumEmpty; head.append(strong);
    const p = el('p', 'muted'); p.textContent = W.albumEmptyText;
    $('#albumEmpty').append(head, p);
  }
  $('#addMemBtn').disabled = entries.length >= MAX_ALBUM && !entries.some((e) => e.kind !== 'memory');
  $('#addMemForm').hidden = !ui.addingMem;
}

function render() {
  const t = now();
  renderTogether(t);
  renderDates(t);
  renderAlbum(t);
}

// ---- actions
/** Runs a delete and keeps the book as it was for 6 s: «Deshacer» puts it back. */
function dropWith(run) {
  const before = localStorage.getItem(KEY);
  run();
  offerUndo('', lang, () => { try { if (before == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, before); } catch { /* full */ } book = loadBook(); render(); });
}
$('#dates').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act="del-date"]');
  if (!b) return;
  const id = b.closest('[data-id]')?.dataset.id;
  const t = now();
  if (ui.armed?.id === id && t - ui.armed.at < ARM_MS) {
    ui.armed = null;
    return dropWith(() => commit(removeDate(loadBook(), id), W.dRemoved));
  }
  ui.armed = { id, at: t };
  notice(W.sure);
  render();
});
$('#album').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act="del-mem"]');
  if (!b) return;
  const id = b.closest('[data-id]')?.dataset.id;
  const t = now();
  if (ui.armed?.id === id && t - ui.armed.at < ARM_MS) {
    ui.armed = null;
    return dropWith(() => commit(removeAlbum(loadBook(), id), W.mDeleted));
  }
  ui.armed = { id, at: t };
  notice(W.sure);
  render();
});

$('#addDateBtn').addEventListener('click', () => {
  if (book.dates.length >= MAX_DATES) return notice(fill(W.dFull, { n: MAX_DATES }));
  ui.addingDate = !ui.addingDate;
  render();
  if (ui.addingDate) $('#dName').focus();
});
$('#dCancel').addEventListener('click', () => { ui.addingDate = false; render(); $('#addDateBtn').focus(); });
$('#addDateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#dName').value.trim();
  if (!name) return notice(W.needName);
  const d = Number($('#dDay').value.trim());
  if (!Number.isInteger(d) || d < 1) return notice(W.needDay);
  const yv = $('#dYear').value.trim();
  const r = addDate(book, { name, m: Number($('#dMonth').value), d, y: yv ? Number(yv) : null }, now());
  if (r.error === 'full') return notice(fill(W.dFull, { n: MAX_DATES }));
  if (r.error === 'dup') return notice(W.dDup);
  if (r.error === 'day') return notice(W.dBad);
  if (r.error) return notice(W.needName);
  ui.addingDate = false;
  $('#dName').value = '';
  $('#dDay').value = '';
  $('#dYear').value = '';
  commit(r.book, W.dSaved);
});

$('#addMemBtn').addEventListener('click', () => {
  ui.addingMem = !ui.addingMem;
  render();
  if (ui.addingMem) $('#mTitle').focus();
});
$('#mCancel').addEventListener('click', () => { ui.addingMem = false; render(); $('#addMemBtn').focus(); });
$('#addMemForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('#mTitle').value.trim();
  if (!title) return notice(W.needTitle);
  const r = addMemory(book, { title, note: $('#mNote').value }, now());
  if (r.error) return notice(W.mFull);
  ui.addingMem = false;
  $('#mTitle').value = '';
  $('#mNote').value = '';
  commit(r.book, W.mSaved);
});

// a new day while the page is open: the counts are worked out again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { book = loadBook(); render(); }
});
render();
