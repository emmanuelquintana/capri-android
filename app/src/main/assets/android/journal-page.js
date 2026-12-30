// Diario por voz (1.18): the page where your diary is read, written and searched (journal.html). Today's card with a large
// text area that autosaves every second (nothing is lost), «Guardar» (also Ctrl+Enter), three starter lines to tap, then the past
// days by month, newest first: each one opens, can be edited, copied, or deleted with a two-tap confirm and an undo for 6 s.
// A search box and «Copiar» / «Exportar todo» (to the clipboard). The same book Capri writes by voice (journal.js, localStorage
// capri.journal). Nothing leaves the phone. No streak is shown: there is no pressure here. A line that reads as a crisis shows
// a care card with the free helpline directory (wellbeing-core.js), and the entry is still kept exactly as written.
import { loadBook, saveBook } from './journal.js';
import { dayKey, shiftDay, addEntry, saveDay, editEntry, deleteEntry, entryOn, search, byMonth, summary, exportText, nearLimit, MAX_CHARS, MAX_ENTRIES } from './journal-core.js';
import { isCrisis, careLine, careUrl } from './wellbeing-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const I18N = {
  es: { title: 'Diario', kicker: '// TU DIARIO', intro: 'Escribe lo que quieras recordar. Solo se queda en este teléfono.', how: 'También por voz: «Capri, querido diario, hoy me fue bien». Di «mi diario» para abrirlo.', disclaimer: 'Es tu espacio personal. No es terapia ni consejo médico.', todayTitle: 'Hoy', prompts: ['¿Qué quieres recordar de hoy?', '¿Cómo fue tu día, de verdad?', '¿Qué quieres contarle a tu diario?'], starters: ['Algo que me hizo sonreír', 'Algo que me costó', 'Algo que agradezco'], placeholder: 'Escribe aquí…', save: 'Guardar', saved: 'Guardado en este teléfono.', autosaved: 'Guardado automáticamente.', counter: '{n} de {max}', daysWriting: '{n} días escribiendo', searchLabel: 'Buscar en mi diario', searchPh: 'Una palabra o frase', listTitle: 'Días anteriores', empty: 'Aún no has escrito en tu diario.', emptyText: 'Empieza arriba con una línea, o di «Capri, querido diario, hoy…».', noMatches: 'Nada coincide con tu búsqueda.', copy: 'Copiar entrada', copyAll: 'Exportar todo como texto', copied: 'Copiado al portapapeles.', copyFail: 'No pude copiarlo. Selecciona el texto y cópialo.', open: 'Abrir', close: 'Cerrar', edit: 'Editar', editSave: 'Guardar cambios', editCancel: 'Cancelar', edited: 'editado', del: 'Borrar', sure: '¿Borrar? Toca otra vez', deleted: 'Borrado.', undo: 'Deshacer', undone: 'Deshecho.', near: 'Tu diario se acerca al límite de {max} días. Al llegar, se quita el día más antiguo; exporta antes si quieres conservarlo.', careTitle: 'Estoy aquí contigo', careOpen: 'Ver líneas de ayuda', careUrlShown: 'Puedes buscar ayuda aquí:', back: 'Volver', footer: 'Tu diario se guarda solo en este teléfono. Nunca se envía a la IA ni a tu cuenta.', tooLong: 'Llegaste al máximo de {max} letras para este día.', wroteAll: 'Exportado.' },
  en: { title: 'Diary', kicker: '// YOUR DIARY', intro: 'Write whatever you want to remember. It stays on this phone only.', how: 'By voice too: “Capri, dear diary, today I felt good”. Say “my diary” to open it.', disclaimer: 'It’s your personal space. It’s not therapy or medical advice.', todayTitle: 'Today', prompts: ['What do you want to remember from today?', 'How was your day, really?', 'What do you want to tell your diary?'], starters: ['Something that made me smile', 'Something that was hard', 'Something I’m grateful for'], placeholder: 'Write here…', save: 'Save', saved: 'Saved on this phone.', autosaved: 'Saved automatically.', counter: '{n} of {max}', daysWriting: '{n} days writing', searchLabel: 'Search my diary', searchPh: 'A word or phrase', listTitle: 'Past days', empty: 'You haven’t written in your diary yet.', emptyText: 'Start above with a line, or say “Capri, dear diary, today…”.', noMatches: 'Nothing matches your search.', copy: 'Copy entry', copyAll: 'Export everything as text', copied: 'Copied to the clipboard.', copyFail: 'I couldn’t copy it. Select the text and copy it.', open: 'Open', close: 'Close', edit: 'Edit', editSave: 'Save changes', editCancel: 'Cancel', edited: 'edited', del: 'Delete', sure: 'Delete? Tap again', deleted: 'Deleted.', undo: 'Undo', undone: 'Undone.', near: 'Your diary is close to the limit of {max} days. When it gets there, the oldest day is removed; export first if you want to keep it.', careTitle: 'I’m here with you', careOpen: 'See help lines', careUrlShown: 'You can look for help at:', back: 'Back', footer: 'Your diary is kept only on this phone. It is never sent to the AI or to your account.', tooLong: 'You reached the limit of {max} characters for this day.', wroteAll: 'Exported.' },
  fr: { title: 'Journal', kicker: '// TON JOURNAL', intro: 'Écris ce que tu veux garder en mémoire. Ça reste sur ce téléphone.', how: 'Aussi à la voix : « Capri, cher journal, aujourd’hui je me suis senti bien ». Dis « mon journal » pour l’ouvrir.', disclaimer: 'C’est ton espace personnel. Ce n’est ni une thérapie ni un avis médical.', todayTitle: 'Aujourd’hui', prompts: ['Qu’est-ce que tu veux retenir de ta journée ?', 'Comment s’est passée ta journée, vraiment ?', 'Qu’est-ce que tu veux confier à ton journal ?'], starters: ['Quelque chose qui m’a fait sourire', 'Quelque chose qui m’a coûté', 'Quelque chose pour lequel je suis reconnaissant'], placeholder: 'Écris ici…', save: 'Enregistrer', saved: 'Enregistré sur ce téléphone.', autosaved: 'Enregistré automatiquement.', counter: '{n} sur {max}', daysWriting: '{n} jours d’écriture', searchLabel: 'Chercher dans mon journal', searchPh: 'Un mot ou une phrase', listTitle: 'Jours passés', empty: 'Tu n’as pas encore écrit dans ton journal.', emptyText: 'Commence ci-dessus avec une ligne, ou dis « Capri, cher journal, aujourd’hui… ».', noMatches: 'Rien ne correspond à ta recherche.', copy: 'Copier l’entrée', copyAll: 'Exporter tout en texte', copied: 'Copié dans le presse-papiers.', copyFail: 'Je n’ai pas pu copier. Sélectionne le texte et copie-le.', open: 'Ouvrir', close: 'Fermer', edit: 'Modifier', editSave: 'Enregistrer les modifications', editCancel: 'Annuler', edited: 'modifié', del: 'Supprimer', sure: 'Supprimer ? Appuie encore', deleted: 'Supprimé.', undo: 'Annuler', undone: 'Rétabli.', near: 'Ton journal approche de la limite de {max} jours. Quand il l’atteindra, le jour le plus ancien sera retiré ; exporte avant si tu veux le garder.', careTitle: 'Je suis là avec toi', careOpen: 'Voir les lignes d’écoute', careUrlShown: 'Tu peux chercher de l’aide sur :', back: 'Retour', footer: 'Ton journal reste uniquement sur ce téléphone. Il n’est jamais envoyé à l’IA ni à ton compte.', tooLong: 'Tu as atteint la limite de {max} caractères pour ce jour.', wroteAll: 'Exporté.' },
  pt: { title: 'Diário', kicker: '// SEU DIÁRIO', intro: 'Escreva o que quiser lembrar. Fica só neste celular.', how: 'Também por voz: «Capri, querido diário, hoje me senti bem». Diga «meu diário» para abrir.', disclaimer: 'É o seu espaço pessoal. Não é terapia nem conselho médico.', todayTitle: 'Hoje', prompts: ['O que você quer lembrar de hoje?', 'Como foi seu dia, de verdade?', 'O que você quer contar ao seu diário?'], starters: ['Algo que me fez sorrir', 'Algo que foi difícil', 'Algo pelo que sou grato'], placeholder: 'Escreva aqui…', save: 'Salvar', saved: 'Salvo neste celular.', autosaved: 'Salvo automaticamente.', counter: '{n} de {max}', daysWriting: '{n} dias escrevendo', searchLabel: 'Buscar no meu diário', searchPh: 'Uma palavra ou frase', listTitle: 'Dias anteriores', empty: 'Você ainda não escreveu no seu diário.', emptyText: 'Comece acima com uma linha, ou diga «Capri, querido diário, hoje…».', noMatches: 'Nada corresponde à sua busca.', copy: 'Copiar registro', copyAll: 'Exportar tudo como texto', copied: 'Copiado para a área de transferência.', copyFail: 'Não consegui copiar. Selecione o texto e copie.', open: 'Abrir', close: 'Fechar', edit: 'Editar', editSave: 'Salvar alterações', editCancel: 'Cancelar', edited: 'editado', del: 'Apagar', sure: 'Apagar? Toque de novo', deleted: 'Apagado.', undo: 'Desfazer', undone: 'Desfeito.', near: 'Seu diário está perto do limite de {max} dias. Ao chegar lá, o dia mais antigo é removido; exporte antes se quiser guardá-lo.', careTitle: 'Estou aqui com você', careOpen: 'Ver linhas de apoio', careUrlShown: 'Você pode procurar ajuda em:', back: 'Voltar', footer: 'Seu diário fica só neste celular. Nunca é enviado para a IA nem para a sua conta.', tooLong: 'Você chegou ao limite de {max} letras para este dia.', wroteAll: 'Exportado.' },
  ru: { title: 'Дневник', kicker: '// ТВОЙ ДНЕВНИК', intro: 'Пиши всё, что хочешь запомнить. Это хранится только на этом телефоне.', how: 'Можно и голосом: «Капри, дорогой дневник, сегодня мне было хорошо». Скажи «мой дневник», чтобы открыть.', disclaimer: 'Это твоё личное пространство. Это не терапия и не медицинский совет.', todayTitle: 'Сегодня', prompts: ['Что ты хочешь запомнить из сегодняшнего дня?', 'Каким был твой день, честно?', 'Что ты хочешь рассказать дневнику?'], starters: ['Что-то, что меня рассмешило', 'Что-то, что далось трудно', 'За что я благодарен'], placeholder: 'Пиши здесь…', save: 'Сохранить', saved: 'Сохранено на этом телефоне.', autosaved: 'Сохранено автоматически.', counter: '{n} из {max}', daysWriting: 'дней записей: {n}', searchLabel: 'Поиск в дневнике', searchPh: 'Слово или фраза', listTitle: 'Прошлые дни', empty: 'В дневнике пока нет записей.', emptyText: 'Начни сверху с одной строки или скажи «Капри, дорогой дневник, сегодня…».', noMatches: 'Ничего не нашлось.', copy: 'Копировать запись', copyAll: 'Экспорт всего в текст', copied: 'Скопировано в буфер обмена.', copyFail: 'Не получилось скопировать. Выдели текст и скопируй.', open: 'Открыть', close: 'Закрыть', edit: 'Изменить', editSave: 'Сохранить изменения', editCancel: 'Отмена', edited: 'изменено', del: 'Удалить', sure: 'Удалить? Нажми ещё раз', deleted: 'Удалено.', undo: 'Отменить', undone: 'Восстановлено.', near: 'Дневник близок к пределу в {max} дней. Когда он наступит, самый старый день будет удалён; экспортируй заранее, если хочешь сохранить.', careTitle: 'Я рядом с тобой', careOpen: 'Посмотреть линии помощи', careUrlShown: 'Помощь можно найти здесь:', back: 'Назад', footer: 'Дневник хранится только на этом телефоне. Он никогда не отправляется ИИ или в твой аккаунт.', tooLong: 'Ты достиг лимита в {max} символов на этот день.', wroteAll: 'Экспортировано.' },
  vi: { title: 'Nhật ký', kicker: '// NHẬT KÝ CỦA BẠN', intro: 'Viết những gì bạn muốn nhớ. Chỉ được giữ trên điện thoại này.', how: 'Cũng có thể nói: «Capri, nhật ký thân mến, hôm nay mình thấy vui». Nói «nhật ký của tôi» để mở.', disclaimer: 'Đây là không gian riêng của bạn. Không phải trị liệu hay tư vấn y tế.', todayTitle: 'Hôm nay', prompts: ['Hôm nay bạn muốn nhớ điều gì?', 'Ngày của bạn thực sự thế nào?', 'Bạn muốn kể gì với nhật ký?'], starters: ['Điều làm mình mỉm cười', 'Điều khiến mình vất vả', 'Điều mình biết ơn'], placeholder: 'Viết ở đây…', save: 'Lưu', saved: 'Đã lưu trên điện thoại này.', autosaved: 'Đã tự động lưu.', counter: '{n} / {max}', daysWriting: '{n} ngày đã viết', searchLabel: 'Tìm trong nhật ký', searchPh: 'Một từ hoặc cụm từ', listTitle: 'Những ngày trước', empty: 'Bạn chưa viết gì trong nhật ký.', emptyText: 'Bắt đầu phía trên bằng một dòng, hoặc nói «Capri, nhật ký thân mến, hôm nay…».', noMatches: 'Không có gì khớp với tìm kiếm.', copy: 'Sao chép mục', copyAll: 'Xuất tất cả thành văn bản', copied: 'Đã sao chép.', copyFail: 'Không sao chép được. Hãy chọn văn bản và sao chép.', open: 'Mở', close: 'Đóng', edit: 'Sửa', editSave: 'Lưu thay đổi', editCancel: 'Hủy', edited: 'đã sửa', del: 'Xóa', sure: 'Xóa? Chạm lần nữa', deleted: 'Đã xóa.', undo: 'Hoàn tác', undone: 'Đã hoàn tác.', near: 'Nhật ký sắp đạt giới hạn {max} ngày. Khi đến nơi, ngày cũ nhất sẽ bị xóa; hãy xuất trước nếu muốn giữ.', careTitle: 'Mình ở đây với bạn', careOpen: 'Xem đường dây hỗ trợ', careUrlShown: 'Bạn có thể tìm trợ giúp tại:', back: 'Quay lại', footer: 'Nhật ký chỉ được giữ trên điện thoại này. Không bao giờ gửi cho AI hay tài khoản của bạn.', tooLong: 'Bạn đã đạt giới hạn {max} ký tự cho ngày này.', wroteAll: 'Đã xuất.' },
  ja: { title: '日記', kicker: '// あなたの日記', intro: '覚えておきたいことを書いてね。この端末にだけ残るよ。', how: '声でもOK：「カプリ、日記に書いて、今日は良かった」。「私の日記」と言うと開くよ。', disclaimer: 'あなたの個人的なスペースだよ。治療や医療的なアドバイスではないよ。', todayTitle: '今日', prompts: ['今日のこと、何を覚えておきたい？', '今日はほんとうはどんな日だった？', '日記に何を話したい？'], starters: ['笑顔になれたこと', '大変だったこと', '感謝していること'], placeholder: 'ここに書いてね…', save: '保存', saved: 'この端末に保存したよ。', autosaved: '自動で保存したよ。', counter: '{n} / {max}', daysWriting: '{n} 日分書いたよ', searchLabel: '日記を検索', searchPh: '言葉やフレーズ', listTitle: '過去の日', empty: 'まだ日記に書いてないよ。', emptyText: '上に一行書くか、「カプリ、日記に書いて、今日は…」と言ってみてね。', noMatches: '検索に一致するものはないよ。', copy: 'この日をコピー', copyAll: 'ぜんぶテキストで書き出す', copied: 'クリップボードにコピーしたよ。', copyFail: 'コピーできなかった。文字を選んでコピーしてね。', open: '開く', close: '閉じる', edit: '編集', editSave: '変更を保存', editCancel: 'キャンセル', edited: '編集済み', del: '削除', sure: '削除する？もう一度タップ', deleted: '削除したよ。', undo: '元に戻す', undone: '元に戻したよ。', near: '日記が{max}日の上限に近づいているよ。いっぱいになると、いちばん古い日が消えるから、残したいなら先に書き出してね。', careTitle: 'ここにいるよ', careOpen: '相談窓口を見る', careUrlShown: '助けを探せる場所：', back: '戻る', footer: '日記はこの端末にだけ残るよ。AIやアカウントに送られることはないよ。', tooLong: 'この日は{max}文字の上限に達したよ。', wroteAll: '書き出したよ。' },
  de: { title: 'Tagebuch', kicker: '// DEIN TAGEBUCH', intro: 'Schreib auf, was du dir merken willst. Es bleibt nur auf diesem Handy.', how: 'Auch per Sprache: „Capri, liebes Tagebuch, heute war es gut“. Sag „mein Tagebuch“, um es zu öffnen.', disclaimer: 'Das ist dein persönlicher Raum. Keine Therapie und kein medizinischer Rat.', todayTitle: 'Heute', prompts: ['Was willst du dir von heute merken?', 'Wie war dein Tag, ehrlich gesagt?', 'Was willst du deinem Tagebuch erzählen?'], starters: ['Etwas, das mich zum Lächeln gebracht hat', 'Etwas, das mir schwerfiel', 'Etwas, wofür ich dankbar bin'], placeholder: 'Hier schreiben…', save: 'Speichern', saved: 'Auf diesem Handy gespeichert.', autosaved: 'Automatisch gespeichert.', counter: '{n} von {max}', daysWriting: '{n} Tage geschrieben', searchLabel: 'In meinem Tagebuch suchen', searchPh: 'Ein Wort oder Satz', listTitle: 'Vergangene Tage', empty: 'Du hast noch nichts in dein Tagebuch geschrieben.', emptyText: 'Fang oben mit einer Zeile an oder sag „Capri, liebes Tagebuch, heute…“.', noMatches: 'Nichts passt zu deiner Suche.', copy: 'Eintrag kopieren', copyAll: 'Alles als Text exportieren', copied: 'In die Zwischenablage kopiert.', copyFail: 'Ich konnte es nicht kopieren. Markiere den Text und kopiere ihn.', open: 'Öffnen', close: 'Schließen', edit: 'Bearbeiten', editSave: 'Änderungen speichern', editCancel: 'Abbrechen', edited: 'bearbeitet', del: 'Löschen', sure: 'Löschen? Nochmal tippen', deleted: 'Gelöscht.', undo: 'Rückgängig', undone: 'Rückgängig gemacht.', near: 'Dein Tagebuch nähert sich dem Limit von {max} Tagen. Dann wird der älteste Tag entfernt; exportiere vorher, wenn du ihn behalten willst.', careTitle: 'Ich bin hier bei dir', careOpen: 'Hilfsangebote ansehen', careUrlShown: 'Hilfe findest du unter:', back: 'Zurück', footer: 'Dein Tagebuch bleibt nur auf diesem Handy. Es wird nie an die KI oder dein Konto gesendet.', tooLong: 'Du hast das Limit von {max} Zeichen für diesen Tag erreicht.', wroteAll: 'Exportiert.' },
  it: { title: 'Diario', kicker: '// IL TUO DIARIO', intro: 'Scrivi quello che vuoi ricordare. Resta solo su questo telefono.', how: 'Anche a voce: «Capri, caro diario, oggi mi sono sentita bene». Di’ «il mio diario» per aprirlo.', disclaimer: 'È il tuo spazio personale. Non è terapia né consiglio medico.', todayTitle: 'Oggi', prompts: ['Cosa vuoi ricordare di oggi?', 'Com’è andata la giornata, davvero?', 'Cosa vuoi raccontare al tuo diario?'], starters: ['Qualcosa che mi ha fatto sorridere', 'Qualcosa che mi è costato', 'Qualcosa per cui sono grato'], placeholder: 'Scrivi qui…', save: 'Salva', saved: 'Salvato su questo telefono.', autosaved: 'Salvato automaticamente.', counter: '{n} di {max}', daysWriting: '{n} giorni scritti', searchLabel: 'Cerca nel mio diario', searchPh: 'Una parola o una frase', listTitle: 'Giorni passati', empty: 'Non hai ancora scritto nel tuo diario.', emptyText: 'Inizia qui sopra con una riga, o di’ «Capri, caro diario, oggi…».', noMatches: 'Niente corrisponde alla ricerca.', copy: 'Copia la voce', copyAll: 'Esporta tutto come testo', copied: 'Copiato negli appunti.', copyFail: 'Non sono riuscita a copiarlo. Seleziona il testo e copialo.', open: 'Apri', close: 'Chiudi', edit: 'Modifica', editSave: 'Salva modifiche', editCancel: 'Annulla', edited: 'modificato', del: 'Elimina', sure: 'Eliminare? Tocca di nuovo', deleted: 'Eliminato.', undo: 'Annulla', undone: 'Ripristinato.', near: 'Il tuo diario si avvicina al limite di {max} giorni. Quando ci arriva, si toglie il giorno più vecchio; esporta prima se vuoi conservarlo.', careTitle: 'Sono qui con te', careOpen: 'Vedi le linee di ascolto', careUrlShown: 'Puoi cercare aiuto su:', back: 'Indietro', footer: 'Il tuo diario resta solo su questo telefono. Non viene mai inviato all’IA né al tuo account.', tooLong: 'Hai raggiunto il limite di {max} caratteri per questo giorno.', wroteAll: 'Esportato.' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const MAX_UNDO_MS = 6000;
const ARM_MS = 4000;
const PREVIEW = 90;

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#footer').textContent = W.footer;
$('#todayTitle').textContent = W.todayTitle;
$('#text').placeholder = W.placeholder;
$('#text').maxLength = MAX_CHARS;
$('#save').textContent = W.save;
$('#searchLabel').textContent = W.searchLabel;
$('#search').placeholder = W.searchPh;
$('#listTitle').textContent = W.listTitle;
$('#copyAll').textContent = W.copyAll;
$('#back').setAttribute('aria-label', W.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });

let book = loadBook();
let dirty = false; // text typed since the last autosave
let undo = null; // { book, label, until } for the toast
let armed = null; // the entry id waiting for its second tap to be deleted
let armedTimer = 0;
let openId = null; // the entry expanded in the list

const todayKey = () => dayKey(Date.now());
const monthName = (m) => new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));
const dayName = (k) => { const [y, m, d] = k.split('-').map(Number); return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d)); };
const notice = (text) => { $('#notice').textContent = text; };

// the three starter lines and the rotating question, by day (never random, so the page is calm and predictable)
function renderPrompts() {
  const day = Math.floor(Date.now() / 86400000);
  $('#prompt').textContent = W.prompts[day % W.prompts.length];
  const box = $('#starters');
  box.replaceChildren();
  W.starters.forEach((s) => {
    const b = el('button', 'jbtn');
    b.type = 'button';
    b.textContent = s;
    b.addEventListener('click', () => {
      const t = $('#text');
      const sep = t.value && !/\n$/.test(t.value) ? '\n' : '';
      t.value = `${t.value}${sep}${s}: `.slice(0, MAX_CHARS);
      t.focus();
      t.setSelectionRange(t.value.length, t.value.length);
      markDirty();
    });
    box.append(b);
  });
}

function markDirty() {
  dirty = true;
  const n = Array.from($('#text').value).length;
  $('#counter').textContent = fill(W.counter, { n, max: MAX_CHARS });
}

function showCare(text) {
  if (!isCrisis(text)) return;
  $('#careText').textContent = careLine(lang);
  $('#careUrlText').textContent = `${W.careUrlShown} ${careUrl()}`;
  $('#careBox').hidden = false;
  $('#careOpen').textContent = W.careOpen;
  $('#careTitle').textContent = W.careTitle;
}

/** Saves today's text (autosave and «Guardar»). An empty text removes today's entry. */
function saveToday(explicit) {
  const text = $('#text').value;
  const key = todayKey();
  book = loadBook(); // (1.18) a voice line or another page may have written meanwhile: never save over a stale copy
  const next = saveDay(book, key, text, Date.now());
  if (next !== book) { book = next; saveBook(book); }
  dirty = false;
  if (explicit) notice(text.trim() ? W.saved : '');
  else if (text.trim()) notice(W.autosaved);
  if (explicit) showCare(text);
  renderSummary();
  renderList();
}

function renderSummary() {
  const s = summary(book, Date.now());
  $('#days').textContent = fill(W.daysWriting, { n: s.days });
  $('#nearBox').hidden = !nearLimit(book);
  $('#nearBox').textContent = fill(W.near, { max: MAX_ENTRIES });
}

function renderToday() {
  const e = entryOn(book, todayKey());
  const t = $('#text');
  if (!dirty && document.activeElement !== t) t.value = e ? e.text : '';
  markDirty();
  dirty = false;
}

function copyText(text, okMsg) {
  const done = () => notice(okMsg);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = el('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  notice(ok ? W.copied : W.copyFail);
  if (ok) done();
}

// the toast with «Deshacer» for 6 s
function toast(label, previous) {
  undo = { book: previous, until: Date.now() + MAX_UNDO_MS };
  $('#toastText').textContent = label;
  $('#undoBtn').textContent = W.undo;
  $('#toast').hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { undo = null; $('#toast').hidden = true; }, MAX_UNDO_MS);
}

function renderList() {
  const q = $('#search').value.trim();
  const list = $('#list');
  list.replaceChildren();
  const base = q ? { v: 1, entries: search(book, q) } : { v: 1, entries: book.entries.filter((e) => e.day !== todayKey()) };
  const groups = byMonth(base);
  $('#emptyBox').hidden = !(book.entries.length === 0 || (q && groups.length === 0));
  if (book.entries.length === 0) {
    $('#emptyTitle').textContent = W.empty;
    $('#emptyText').textContent = W.emptyText;
  } else if (q && groups.length === 0) {
    $('#emptyTitle').textContent = W.noMatches;
    $('#emptyText').textContent = '';
  }
  for (const g of groups) {
    const h = el('h2', 'month');
    h.textContent = monthName(g.month);
    list.append(h);
    for (const e of g.entries) list.append(entryRow(e));
  }
}

function entryRow(e) {
  const card = el('article', 'entry');
  const open = openId === e.id;
  const head = el('button', 'entryhead');
  head.type = 'button';
  head.setAttribute('aria-expanded', String(open));
  const label = el('span', 'daylbl');
  label.textContent = dayName(e.day);
  const prev = el('span', 'preview');
  prev.textContent = e.text.replace(/\s+/g, ' ').slice(0, PREVIEW) + (e.text.length > PREVIEW ? '…' : '');
  head.append(label, prev);
  head.addEventListener('click', () => { openId = open ? null : e.id; renderList(); });
  card.append(head);
  if (!open) return card;

  const body = el('div', 'entrybody');
  const full = el('p', 'full');
  full.textContent = e.text;
  if (armed === e.id) full.hidden = false;
  body.append(full);
  if (e.edited) {
    const tag = el('span', 'tag');
    tag.textContent = W.edited;
    body.append(tag);
  }
  const editBox = el('div', 'editor');
  editBox.hidden = true;
  const ta = el('textarea', 'edit');
  ta.maxLength = MAX_CHARS;
  ta.value = e.text;
  ta.setAttribute('aria-label', dayName(e.day));
  editBox.append(ta);
  const acts = el('div', 'actions');
  const editBtn = el('button', 'btn');
  editBtn.type = 'button';
  editBtn.textContent = W.edit;
  const saveBtn = el('button', 'btn primary');
  saveBtn.type = 'button';
  saveBtn.textContent = W.editSave;
  saveBtn.hidden = true;
  const cancelBtn = el('button', 'btn');
  cancelBtn.type = 'button';
  cancelBtn.textContent = W.editCancel;
  cancelBtn.hidden = true;
  editBtn.addEventListener('click', () => {
    editBox.hidden = false; editBtn.hidden = true; saveBtn.hidden = false; cancelBtn.hidden = false;
    full.hidden = true;
    ta.focus();
  });
  cancelBtn.addEventListener('click', () => renderList());
  saveBtn.addEventListener('click', () => {
    // (1.18) an edit emptied out is not a delete: that has its own two taps and an undo
    if (!ta.value.trim()) { renderList(); return; }
    book = loadBook();
    const before = book;
    book = editEntry(book, e.id, ta.value, Date.now());
    saveBook(book);
    if (book !== before) notice(W.saved);
    showCare(ta.value);
    renderSummary();
    renderList();
  });
  const copyBtn = el('button', 'btn');
  copyBtn.type = 'button';
  copyBtn.textContent = W.copy;
  copyBtn.addEventListener('click', () => copyText(`${e.day}\n${e.text}`, W.copied));
  const delBtn = el('button', 'btn danger');
  delBtn.type = 'button';
  delBtn.textContent = armed === e.id ? W.sure : W.del;
  delBtn.addEventListener('click', () => {
    if (armed !== e.id) {
      armed = e.id;
      clearTimeout(armedTimer);
      armedTimer = setTimeout(() => { armed = null; renderList(); }, ARM_MS);
      renderList();
      return;
    }
    clearTimeout(armedTimer);
    armed = null;
    book = loadBook();
    const before = book;
    book = deleteEntry(book, e.id);
    saveBook(book);
    openId = null;
    toast(W.deleted, before);
    renderSummary();
    renderList();
    renderToday();
  });
  acts.append(editBtn, saveBtn, cancelBtn, copyBtn, delBtn);
  body.append(editBox, acts);
  card.append(body);
  return card;
}

$('#save').addEventListener('click', () => saveToday(true));
$('#text').addEventListener('input', markDirty);
$('#text').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); saveToday(true); } });
$('#search').addEventListener('input', () => { openId = null; renderList(); });
$('#copyAll').addEventListener('click', () => {
  const text = exportText(book);
  if (!text) { notice(W.empty); return; }
  copyText(text, W.copied);
});
$('#undoBtn').addEventListener('click', () => {
  if (!undo || Date.now() > undo.until) return;
  book = undo.book;
  saveBook(book);
  undo = null;
  $('#toast').hidden = true;
  notice(W.undone);
  renderSummary();
  renderList();
  renderToday();
});
$('#careOpen').addEventListener('click', () => {
  let opened = false;
  try { opened = Boolean(bridge?.openUrl?.(careUrl())); } catch { opened = false; }
  if (!opened) $('#careUrlText').textContent = `${W.careUrlShown} ${careUrl()}`;
});

// autosave: what is typed is kept every second, so a closed page loses nothing
setInterval(() => { if (dirty) saveToday(false); }, 1000);
// (1.18) leaving the page (back, another app, the screen off): what was typed in the last second is kept too
const flush = () => { if (dirty) saveToday(false); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
window.addEventListener('pagehide', flush);
$('#back').addEventListener('click', flush, true);
// when the page comes back to the front, a voice line from today shows up in the text (not while typing)
window.addEventListener('focus', () => { if (!dirty && document.activeElement !== $('#text')) { book = loadBook(); renderToday(); renderSummary(); renderList(); } });

renderPrompts();
renderSummary();
renderToday();
renderList();
