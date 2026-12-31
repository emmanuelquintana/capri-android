// (1.17.0, «Mi agenda») The page where your agenda is seen and edited (calendar.html): your own events (kept on this device,
// localStorage capri.calendar), your phone's calendar (read only, through CapriPage.calendarBetween) and the .ics you import on
// the PC. The same book Capri uses by voice (calendar.js); a reminder for each of your timed events is put by her in the app.
import { readBook, addEvent, updateEvent, removeEvent, eventsBetween, overlaps, startOfDay, addDays } from './calendar-core.js';
import { plan, planLines } from './dayplan-core.js';
import { fromDevice } from './calendar-link-core.js';
import { parseIcs } from './ics-core.js';
import { KEY, SNAP_KEY } from './calendar.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const locale = navigator.language && navigator.language.startsWith(lang) ? navigator.language : lang;
const I18N = {
  es: { title: 'Mi agenda', kicker: '// TU AGENDA', intro: 'Tus eventos y los de tu calendario, por día. Cada evento con hora te avisa 30 minutos antes.', how: 'Por voz: «Capri, ponme dentista el jueves a las 5», «muévelo al viernes», «qué tengo mañana», «planea mi día».', days: 'Día', nothing: 'Nada ese día.', plan: 'Planear mi día', add: 'Agregar', lblTitle: 'Título', lblDay: 'Día', lblTime: 'Hora', addBtn: 'Agregar evento', needTitle: 'Ponle un título.', needWhen: 'Elige el día y la hora.', added: 'Listo, lo agregué.', own: 'Tuyo', device: 'Calendario', ics: 'Archivo', clash: 'Se encima con {x}', move: 'Mover o borrar', save: 'Guardar cambio', del: 'Borrar', sure: '¿Borrar? Toca otra vez', saved: 'Cambiado.', deleted: 'Borrado.', importTag: 'Calendario', phoneOn: 'Tu calendario del teléfono se lee desde Ajustes › Agenda, en solo lectura. Lo ves aquí y Capri también lo usa.', phoneOff: 'Tu calendario del teléfono está apagado: actívalo en Ajustes › Agenda para verlo aquí.', importBtn: 'Importar calendario (.ics)', importNote: 'No es una conexión en vivo: vuelve a importar para actualizar. Sustituye lo que importaste antes (hasta 120 días).', importDone: 'Importados {n} eventos. No es una conexión en vivo: vuelve a importar para actualizar.', importNone: 'No encontré eventos en ese archivo.', back: 'Volver', example: 'Dile: «Capri, ponme dentista el jueves a las 5»' },
  en: { title: 'My agenda', kicker: '// YOUR AGENDA', intro: 'Your events and your calendar’s, by day. Each timed event reminds you 30 minutes before.', how: 'By voice: “Capri, put dentist on Thursday at 5”, “move it to Friday”, “what do I have tomorrow”, “plan my day”.', days: 'Day', nothing: 'Nothing that day.', plan: 'Plan my day', add: 'Add', lblTitle: 'Title', lblDay: 'Day', lblTime: 'Time', addBtn: 'Add event', needTitle: 'Give it a title.', needWhen: 'Pick the day and the time.', added: 'Done, I added it.', own: 'Yours', device: 'Calendar', ics: 'File', clash: 'Overlaps {x}', move: 'Move or delete', save: 'Save change', del: 'Delete', sure: 'Delete? Tap again', saved: 'Changed.', deleted: 'Deleted.', importTag: 'Calendar', phoneOn: 'Your phone calendar is read from Settings › Agenda, read only. You see it here and Capri uses it too.', phoneOff: 'Your phone calendar is off: turn it on in Settings › Agenda to see it here.', importBtn: 'Import calendar (.ics)', importNote: 'Not a live connection: import again to update. It replaces what you imported before (up to 120 days).', importDone: 'Imported {n} events. Not a live connection: import again to update.', importNone: 'I found no events in that file.', back: 'Back', example: 'Say: “Capri, put dentist on Thursday at 5”' },
  fr: { title: 'Mon agenda', kicker: '// TON AGENDA', intro: 'Tes événements et ceux de ton agenda, par jour. Chaque événement avec heure te prévient 30 minutes avant.', how: 'À la voix : « Capri, mets dentiste jeudi à 5 h », « déplace-le à vendredi », « qu’est-ce que j’ai demain », « planifie ma journée ».', days: 'Jour', nothing: 'Rien ce jour-là.', plan: 'Planifier ma journée', add: 'Ajouter', lblTitle: 'Titre', lblDay: 'Jour', lblTime: 'Heure', addBtn: 'Ajouter l’événement', needTitle: 'Donne-lui un titre.', needWhen: 'Choisis le jour et l’heure.', added: 'C’est noté, je l’ai ajouté.', own: 'Tien', device: 'Agenda', ics: 'Fichier', clash: 'Chevauche {x}', move: 'Déplacer ou supprimer', save: 'Enregistrer', del: 'Supprimer', sure: 'Supprimer ? Touche encore', saved: 'Modifié.', deleted: 'Supprimé.', importTag: 'Agenda', phoneOn: 'L’agenda de ton téléphone se lit dans Réglages › Agenda, en lecture seule. Tu le vois ici et Capri l’utilise aussi.', phoneOff: 'L’agenda de ton téléphone est désactivé : active-le dans Réglages › Agenda pour le voir ici.', importBtn: 'Importer un agenda (.ics)', importNote: 'Ce n’est pas une connexion en direct : réimporte pour mettre à jour. Remplace ce que tu as importé avant (jusqu’à 120 jours).', importDone: '{n} événements importés. Ce n’est pas une connexion en direct : réimporte pour mettre à jour.', importNone: 'Je ne trouve aucun événement dans ce fichier.', back: 'Retour', example: 'Dis : « Capri, mets dentiste jeudi à 5 h »' },
  pt: { title: 'Minha agenda', kicker: '// SUA AGENDA', intro: 'Seus eventos e os do seu calendário, por dia. Cada evento com hora avisa você 30 minutos antes.', how: 'Por voz: «Capri, marca dentista na quinta às 5», «muda para sexta», «o que tenho amanhã», «planeja meu dia».', days: 'Dia', nothing: 'Nada nesse dia.', plan: 'Planejar meu dia', add: 'Adicionar', lblTitle: 'Título', lblDay: 'Dia', lblTime: 'Hora', addBtn: 'Adicionar evento', needTitle: 'Dê um título.', needWhen: 'Escolha o dia e a hora.', added: 'Pronto, adicionei.', own: 'Seu', device: 'Calendário', ics: 'Arquivo', clash: 'Se sobrepõe a {x}', move: 'Mover ou apagar', save: 'Salvar mudança', del: 'Apagar', sure: 'Apagar? Toque de novo', saved: 'Alterado.', deleted: 'Apagado.', importTag: 'Calendário', phoneOn: 'O calendário do seu celular é lido em Ajustes › Agenda, só para leitura. Você vê aqui e a Capri também usa.', phoneOff: 'O calendário do seu celular está desligado: ative em Ajustes › Agenda para ver aqui.', importBtn: 'Importar calendário (.ics)', importNote: 'Não é uma conexão ao vivo: importe de novo para atualizar. Substitui o que você importou antes (até 120 dias).', importDone: 'Importados {n} eventos. Não é uma conexão ao vivo: importe de novo para atualizar.', importNone: 'Não encontrei eventos nesse arquivo.', back: 'Voltar', example: 'Diga: «Capri, marca dentista na quinta às 5»' },
  ru: { title: 'Моя агенда', kicker: '// ТВОЯ АГЕНДА', intro: 'Твои события и события календаря по дням. Каждое событие со временем напомнит за 30 минут.', how: 'Голосом: «Капри, запиши дантиста в четверг на 5», «перенеси на пятницу», «что у меня завтра», «спланируй мой день».', days: 'День', nothing: 'В этот день ничего нет.', plan: 'Спланировать день', add: 'Добавить', lblTitle: 'Название', lblDay: 'День', lblTime: 'Время', addBtn: 'Добавить событие', needTitle: 'Дай название.', needWhen: 'Выбери день и время.', added: 'Готово, добавила.', own: 'Твоё', device: 'Календарь', ics: 'Файл', clash: 'Пересекается с {x}', move: 'Перенести или удалить', save: 'Сохранить', del: 'Удалить', sure: 'Удалить? Нажми ещё раз', saved: 'Изменено.', deleted: 'Удалено.', importTag: 'Календарь', phoneOn: 'Календарь телефона читается в Настройки › Агенда, только для чтения. Ты видишь его здесь, и Капри его тоже использует.', phoneOff: 'Календарь телефона выключен: включи в Настройки › Агенда, чтобы видеть его здесь.', importBtn: 'Импорт календаря (.ics)', importNote: 'Это не живое подключение: импортируй снова, чтобы обновить. Заменяет то, что импортировано раньше (до 120 дней).', importDone: 'Импортировано событий: {n}. Это не живое подключение: импортируй снова, чтобы обновить.', importNone: 'В этом файле нет событий.', back: 'Назад', example: 'Скажи: «Капри, запиши дантиста в четверг на 5»' },
  vi: { title: 'Lịch của tôi', kicker: '// LỊCH CỦA BẠN', intro: 'Việc của bạn và việc trong lịch, theo ngày. Mỗi việc có giờ sẽ nhắc bạn trước 30 phút.', how: 'Bằng giọng nói: «Capri, đặt nha sĩ thứ năm lúc 5 giờ», «dời sang thứ sáu», «mai tôi có gì», «lên kế hoạch cho ngày của tôi».', days: 'Ngày', nothing: 'Ngày đó không có gì.', plan: 'Lên kế hoạch ngày', add: 'Thêm', lblTitle: 'Tên', lblDay: 'Ngày', lblTime: 'Giờ', addBtn: 'Thêm việc', needTitle: 'Hãy đặt tên.', needWhen: 'Chọn ngày và giờ.', added: 'Xong, mình đã thêm.', own: 'Của bạn', device: 'Lịch', ics: 'Tệp', clash: 'Trùng với {x}', move: 'Dời hoặc xoá', save: 'Lưu thay đổi', del: 'Xoá', sure: 'Xoá? Chạm lần nữa', saved: 'Đã đổi.', deleted: 'Đã xoá.', importTag: 'Lịch', phoneOn: 'Lịch điện thoại được đọc trong Cài đặt › Agenda, chỉ để xem. Bạn thấy ở đây và Capri cũng dùng.', phoneOff: 'Lịch điện thoại đang tắt: bật trong Cài đặt › Agenda để xem ở đây.', importBtn: 'Nhập lịch (.ics)', importNote: 'Không phải kết nối trực tiếp: nhập lại để cập nhật. Thay thế những gì đã nhập trước (tối đa 120 ngày).', importDone: 'Đã nhập {n} việc. Không phải kết nối trực tiếp: nhập lại để cập nhật.', importNone: 'Không tìm thấy việc nào trong tệp này.', back: 'Quay lại', example: 'Nói: «Capri, đặt nha sĩ thứ năm lúc 5 giờ»' },
  ja: { title: 'マイアジェンダ', kicker: '// あなたの予定', intro: '自分の予定とカレンダーの予定を日ごとに表示するよ。時間のある予定は30分前に知らせるね。', how: '声で：「Capri、木曜の5時に歯医者入れて」「金曜に変えて」「明日なにある？」「今日の予定を組んで」。', days: '日', nothing: 'この日は予定がないよ。', plan: '今日を組み立てる', add: '追加', lblTitle: 'タイトル', lblDay: '日', lblTime: '時刻', addBtn: '予定を追加', needTitle: 'タイトルを入れてね。', needWhen: '日と時刻を選んでね。', added: 'わかった、追加したよ。', own: '自分', device: 'カレンダー', ics: 'ファイル', clash: '{x}と重なってる', move: '移動か削除', save: '変更を保存', del: '削除', sure: '削除する？もう一度タップ', saved: '変更したよ。', deleted: '削除したよ。', importTag: 'カレンダー', phoneOn: '携帯のカレンダーは 設定 › アジェンダ で読み取り専用で見られるよ。ここでも見えて、Capriも使うよ。', phoneOff: '携帯のカレンダーはオフだよ。ここで見るには 設定 › アジェンダ でオンにしてね。', importBtn: 'カレンダーを読み込む (.ics)', importNote: 'リアルタイムではないよ。更新するには読み込み直してね。前に読み込んだものは置き換わるよ（120日まで）。', importDone: '{n}件読み込んだよ。リアルタイムではないから、更新するには読み込み直してね。', importNone: 'そのファイルに予定が見つからないよ。', back: '戻る', example: '「Capri、木曜の5時に歯医者入れて」と言ってね' },
  de: { title: 'Meine Agenda', kicker: '// DEINE AGENDA', intro: 'Deine Termine und die deines Kalenders, nach Tag. Jeder Termin mit Uhrzeit erinnert dich 30 Minuten vorher.', how: 'Per Sprache: „Capri, Zahnarzt Donnerstag um 5“, „verschieb es auf Freitag“, „was habe ich morgen“, „plane meinen Tag“.', days: 'Tag', nothing: 'An diesem Tag nichts.', plan: 'Meinen Tag planen', add: 'Hinzufügen', lblTitle: 'Titel', lblDay: 'Tag', lblTime: 'Uhrzeit', addBtn: 'Termin hinzufügen', needTitle: 'Gib einen Titel ein.', needWhen: 'Wähle Tag und Uhrzeit.', added: 'Erledigt, ich habe ihn hinzugefügt.', own: 'Eigene', device: 'Kalender', ics: 'Datei', clash: 'Überschneidet sich mit {x}', move: 'Verschieben oder löschen', save: 'Änderung speichern', del: 'Löschen', sure: 'Löschen? Nochmal tippen', saved: 'Geändert.', deleted: 'Gelöscht.', importTag: 'Kalender', phoneOn: 'Der Kalender deines Telefons wird unter Einstellungen › Agenda nur gelesen. Du siehst ihn hier, und Capri nutzt ihn auch.', phoneOff: 'Der Kalender deines Telefons ist aus: aktiviere ihn unter Einstellungen › Agenda, um ihn hier zu sehen.', importBtn: 'Kalender importieren (.ics)', importNote: 'Keine Live-Verbindung: importiere erneut, um zu aktualisieren. Ersetzt das vorher Importierte (bis 120 Tage).', importDone: '{n} Termine importiert. Keine Live-Verbindung: importiere erneut, um zu aktualisieren.', importNone: 'In dieser Datei habe ich keine Termine gefunden.', back: 'Zurück', example: 'Sag: „Capri, Zahnarzt Donnerstag um 5“' },
  it: { title: 'La mia agenda', kicker: '// LA TUA AGENDA', intro: 'I tuoi eventi e quelli del calendario, per giorno. Ogni evento con orario ti avvisa 30 minuti prima.', how: 'A voce: «Capri, metti dentista giovedì alle 5», «spostalo a venerdì», «cosa ho domani», «pianifica la mia giornata».', days: 'Giorno', nothing: 'Niente quel giorno.', plan: 'Pianifica la mia giornata', add: 'Aggiungi', lblTitle: 'Titolo', lblDay: 'Giorno', lblTime: 'Ora', addBtn: 'Aggiungi evento', needTitle: 'Dagli un titolo.', needWhen: 'Scegli giorno e ora.', added: 'Fatto, l’ho aggiunto.', own: 'Tuo', device: 'Calendario', ics: 'File', clash: 'Si sovrappone a {x}', move: 'Sposta o elimina', save: 'Salva modifica', del: 'Elimina', sure: 'Eliminare? Tocca ancora', saved: 'Modificato.', deleted: 'Eliminato.', importTag: 'Calendario', phoneOn: 'Il calendario del telefono si legge in Impostazioni › Agenda, solo in lettura. Lo vedi qui e lo usa anche Capri.', phoneOff: 'Il calendario del telefono è spento: attivalo in Impostazioni › Agenda per vederlo qui.', importBtn: 'Importa calendario (.ics)', importNote: 'Non è una connessione in diretta: importa di nuovo per aggiornare. Sostituisce ciò che hai importato prima (fino a 120 giorni).', importDone: 'Importati {n} eventi. Non è una connessione in diretta: importa di nuovo per aggiornare.', importNone: 'Non ho trovato eventi in quel file.', back: 'Indietro', example: 'Di’: «Capri, metti dentista giovedì alle 5»' },
};
const T = I18N[lang];
const DAYS = 7;
const DEFAULT_MS = 60 * 60 * 1000;
const $ = (s) => document.querySelector(s);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const notice = (text) => { $('#notice').textContent = text; };
const clock = (ms) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(ms);
const dayName = (ms, opts) => new Intl.DateTimeFormat(locale, opts).format(ms);
const rtf = (() => { try { return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }); } catch { return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }); } })();
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const isoDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isoTime = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

document.documentElement.lang = lang;
document.title = T.title;
$('#title').textContent = T.title; $('#kicker').textContent = T.kicker; $('#intro').textContent = T.intro; $('#how').textContent = T.how;
$('#daysTitle').textContent = T.days; $('#planBtn').textContent = T.plan; $('#addTitleTag').textContent = T.add;
$('#lblTitle').textContent = T.lblTitle; $('#lblDay').textContent = T.lblDay; $('#lblTime').textContent = T.lblTime; $('#addBtn').textContent = T.addBtn;
$('#importTag').textContent = T.importTag; $('#lblFile').textContent = T.importBtn; $('#importNote').textContent = T.importNote;
$('#back').setAttribute('aria-label', T.back);

// el calendario del teléfono: solo en el teléfono (la PC no tiene); en la PC, importar un .ics
// en la PC esta página va dentro de la app (un iframe): la marca de la PC está en la ventana de arriba
const onPc = Boolean(window.capriDesktop) || (() => { try { return Boolean(window.parent?.capriDesktop); } catch { return false; } })();
const phoneOn = bridge?.calendarOn ? bridge.calendarOn() : false;
// en la PC no hay calendario del teléfono: ahí la nota es un ejemplo de lo que le dices
$('#phoneNote').textContent = onPc ? T.example : (phoneOn ? T.phoneOn : T.phoneOff);
$('#importBox').hidden = !onPc;

let book = readBook(localStorage.getItem(KEY));
let day = 0; // 0 = hoy, 1 = mañana…
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { notice('—'); } };
const now = () => Date.now();
const dayStart = (n) => addDays(startOfDay(now()), n);

/** Tu calendario del teléfono entre from y to (solo lectura; en la PC o con el calendario apagado, nada). */
function deviceFor(from, to) {
  try { return fromDevice(JSON.parse(bridge?.calendarBetween?.(from, to) || '[]'), from, to); } catch { return []; }
}

function eventsOf(from, to) {
  const own = eventsBetween(book.events, from, to).map((e) => ({ ...e, src: e.src === 'ics' ? 'ics' : 'own' }));
  const dev = deviceFor(from, to);
  return [...own, ...dev].sort((a, b) => a.at - b.at);
}

function renderDays() {
  const box = $('#days');
  box.replaceChildren(...Array.from({ length: DAYS }, (_, n) => {
    const at = dayStart(n);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.setAttribute('aria-pressed', String(n === day));
    b.textContent = n < 2 ? capital(rtf.format(n, 'day')) : dayName(at, { weekday: 'short', day: 'numeric', month: 'short' });
    b.addEventListener('click', () => { day = n; render(); });
    return b;
  }));
}

function evCard(e, all) {
  const box = document.createElement('article');
  box.className = 'ev';
  const time = document.createElement('div'); time.className = 'time';
  time.textContent = e.allDay ? '—' : clock(e.at);
  const what = document.createElement('div'); what.className = 'what';
  const title = document.createElement('div'); title.className = 'title'; title.textContent = e.title;
  const src = document.createElement('span'); src.className = 'src';
  src.textContent = e.src === 'device' ? T.device : e.src === 'ics' ? T.ics : T.own;
  what.append(title, src);
  const others = all.filter((x) => x !== e);
  const hit = overlaps(others, e, e.id);
  if (!e.allDay && hit.length) {
    const c = document.createElement('div'); c.className = 'clash';
    c.textContent = fill(T.clash, { x: hit.map((h) => h.title).join(', ') });
    what.append(c);
  }
  if (e.src === 'own' && !e.allDay) what.append(editBox(e));
  box.append(time, what);
  return box;
}

// mover o borrar un evento propio: con confirmación (dos toques, porque un diálogo puede no salir en esta página)
function editBox(e) {
  const wrap = document.createElement('div'); wrap.className = 'edit'; wrap.hidden = true;
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'btn'; toggle.textContent = T.move;
  toggle.setAttribute('aria-expanded', 'false');
  const row = document.createElement('div'); row.className = 'row';
  const d = document.createElement('input'); d.type = 'date'; d.value = isoDay(e.at); d.setAttribute('aria-label', T.lblDay);
  const t = document.createElement('input'); t.type = 'time'; t.value = isoTime(e.at); t.setAttribute('aria-label', T.lblTime);
  row.append(d, t);
  const acts = document.createElement('div'); acts.className = 'actions';
  const saveBtn = document.createElement('button'); saveBtn.type = 'button'; saveBtn.className = 'btn primary'; saveBtn.textContent = T.save;
  const del = document.createElement('button'); del.type = 'button'; del.className = 'btn danger'; del.textContent = T.del;
  let armed = 0;
  saveBtn.addEventListener('click', () => {
    const at = toMs(d.value, t.value);
    if (at == null) return notice(T.needWhen);
    const dur = e.end - e.at;
    book = updateEvent(book, e.id, { at, end: at + (dur > 0 ? dur : DEFAULT_MS) });
    save(); notice(T.saved); render();
  });
  del.addEventListener('click', () => {
    if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = T.sure; return; }
    book = removeEvent(book, e.id); save(); notice(T.deleted); render();
  });
  acts.append(saveBtn, del);
  wrap.append(row, acts);
  toggle.addEventListener('click', () => {
    wrap.hidden = !wrap.hidden;
    toggle.setAttribute('aria-expanded', String(!wrap.hidden));
  });
  const box = document.createElement('div');
  box.append(toggle, wrap);
  return box;
}

/** La hora local de un día y una hora (de los campos de fecha y hora), o null. */
function toMs(dayStr, timeStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr || '');
  const h = /^(\d{2}):(\d{2})$/.exec(timeStr || '');
  if (!m || !h) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(h[1]), Number(h[2])).getTime();
}

function render() {
  renderDays();
  const from = dayStart(day);
  const to = addDays(from, 1);
  const list = eventsOf(from, to);
  const box = $('#list');
  if (!list.length) {
    const p = document.createElement('p'); p.className = 'empty card'; p.textContent = T.nothing;
    box.replaceChildren(p);
  } else box.replaceChildren(...list.map((e) => evCard(e, list)));
}

$('#planBtn').addEventListener('click', () => {
  const from = dayStart(day);
  const to = addDays(from, 1);
  const own = eventsBetween(book.events, from, to);
  const dev = deviceFor(from, to);
  let rem = [];
  try { rem = JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); } catch { rem = []; }
  const reminders = (Array.isArray(rem) ? rem : []).filter((r) => r && !r.timer && !r.ev && r.at >= from && r.at < to);
  const p = plan({ now: now(), day: from, events: [...own, ...dev], reminders, tasks: [] });
  const out = $('#plan');
  out.hidden = false;
  out.textContent = planLines(lang, locale, p, { today: day === 0 });
});

$('#addBtn').addEventListener('click', () => {
  const title = $('#addTitle').value.replace(/\s+/g, ' ').trim();
  if (!title) return notice(T.needTitle);
  const at = toMs($('#addDay').value, $('#addTime').value);
  if (at == null) return notice(T.needWhen);
  book = addEvent(book, { title, at, end: at + DEFAULT_MS, src: 'own' });
  save();
  $('#addTitle').value = '';
  day = Math.max(0, Math.min(DAYS - 1, Math.round((startOfDay(at) - startOfDay(now())) / 86400000)));
  notice(T.added);
  render();
});

// importar un .ics (la PC): sustituye los de antes, hasta 120 días; no es en vivo
$('#icsFile').addEventListener('change', async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const list = parseIcs(text, { from: now(), to: addDays(now(), 120) });
    const kept = book.events.filter((e) => e.src !== 'ics');
    let next = { v: 1, events: kept };
    for (const e of list) next = addEvent(next, { title: e.title, at: e.at, end: e.end, allDay: e.allDay, src: 'ics' });
    book = next;
    save();
    notice(list.length ? fill(T.importDone, { n: list.length }) : T.importNone);
    render();
  } catch {
    notice(T.importNone);
  }
  ev.target.value = '';
});

$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
render();
