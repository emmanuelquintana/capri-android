// (1.18) The page where «Hora de salir» is set (leave.html): the switch for the notice, the steppers (prepare, arrive early, notice
// lead), the rush-hour switch, your trips (the places and their minutes, the way you go), today's plan, and the undo for a deletion.
// The same book leave.js counts (localStorage capri.leave). It never reads your location and never shows it to anyone: it is a count
// of the minutes you said. It is a calculation, not live traffic, and not a medical device.
import { loadBook, saveBook, todayPlans } from './leave.js';
import { addPlace, removePlace, findPlace, MAX_PLACES, LIMITS } from './leave-core.js';
import { modeName } from './leave-words.js';
import { clockOf } from './calendar-link-core.js';
import { lockedLine } from './lock.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const MODES = ['car', 'bus', 'walk', 'bike', 'other'];
const I18N = {
  es: { title: 'Hora de salir', kicker: '// CUÁNDO SALIR', intro: 'Te digo a qué hora salir para llegar a tu cita, con los tiempos que me das por lugar.', how: 'También por voz: «¿a qué hora tengo que salir?», «de aquí a la escuela son 40 minutos».', estimate: 'Es un cálculo con tus tiempos; Capri no ve el tráfico en vivo.', switchTitle: 'Avisarme cuándo salir', onTxt: 'Activado', offTxt: 'Apagado', prep: 'Minutos para arreglarme', buffer: 'Llegar antes (min)', lead: 'Avisarme con antelación (min)', rush: 'Hora pico: subo el tiempo en coche y bus (L–V 7:00–9:30 y 17:00–20:00)', defaultLabel: 'Trayecto por defecto (min, vacío = ninguno)', min: 'min', todayTitle: 'Hoy', todayNone: 'Hoy no tienes citas con lugar.', todayLate: 'ya deberías haber salido', todayNoTrip: 'sin trayecto guardado', todayAt: 'salir a las {t}', todayEst: '≈{n} min, estimado', add: '+ Nuevo trayecto', addTitle: 'Nuevo trayecto', addName: 'Lugar (ej. Escuela)', addMin: 'Minutos de camino', addMode: 'Cómo vas', save: 'Guardar', cancel: 'Cancelar', placesTitle: 'Mis trayectos', empty: 'Aún no tienes trayectos.', emptyText: 'Dile a Capri: «de aquí a la escuela son 40 minutos». O crea uno aquí.', del: 'Borrar', sure: '¿Borrar? Toca otra vez', deleted: 'Borrado.', undo: 'Deshacer', undone: 'Deshecho.', saved: 'Listo, guardado.', needName: 'Ponle un nombre.', needMin: 'Pon unos minutos (1 a 600).', needDefault: 'Pon minutos entre 1 y 600, o déjalo vacío.', full: 'Ya tienes {n} trayectos, el máximo.', exists: 'Ya tienes un trayecto con ese nombre.', back: 'Volver', less: 'Menos 5 minutos', more: 'Más 5 minutos', lessPrep: 'Menos minutos', morePrep: 'Más minutos', modeLabel: 'Cómo vas' },
  en: { title: 'Leave time', kicker: '// WHEN TO LEAVE', intro: 'I tell you when to leave to get to your appointment, with the times you give me per place.', how: 'By voice too: “when do I need to leave?”, “school is 40 minutes away”.', estimate: 'It’s a count with your own times; Capri doesn’t see live traffic.', switchTitle: 'Remind me when to leave', onTxt: 'On', offTxt: 'Off', prep: 'Minutes to get ready', buffer: 'Arrive early (min)', lead: 'Notice before leaving (min)', rush: 'Rush hour: I add time by car and bus (Mon–Fri 7:00–9:30 and 17:00–20:00)', defaultLabel: 'Default trip (min, empty = none)', min: 'min', todayTitle: 'Today', todayNone: 'You have no appointments with a place today.', todayLate: 'you should have left already', todayNoTrip: 'no trip saved', todayAt: 'leave at {t}', todayEst: '≈{n} min, estimate', add: '+ New trip', addTitle: 'New trip', addName: 'Place (e.g. School)', addMin: 'Minutes of travel', addMode: 'How you go', save: 'Save', cancel: 'Cancel', placesTitle: 'My trips', empty: 'You have no trips yet.', emptyText: 'Tell Capri: “school is 40 minutes away”. Or make one here.', del: 'Delete', sure: 'Delete? Tap again', deleted: 'Deleted.', undo: 'Undo', undone: 'Undone.', saved: 'Done, saved.', needName: 'Give it a name.', needMin: 'Put some minutes (1 to 600).', needDefault: 'Put minutes between 1 and 600, or leave it empty.', full: 'You have {n} trips, the maximum.', exists: 'You already have a trip with that name.', back: 'Back', less: 'Minus 5 minutes', more: 'Plus 5 minutes', lessPrep: 'Fewer minutes', morePrep: 'More minutes', modeLabel: 'How you go' },
  fr: { title: 'Heure de départ', kicker: '// QUAND PARTIR', intro: 'Je te dis à quelle heure partir pour arriver à ton rendez-vous, avec les temps que tu me donnes par lieu.', how: 'Aussi à la voix : « à quelle heure je dois partir ? », « l’école est à 40 minutes ».', estimate: 'C’est un calcul avec tes temps ; Capri ne voit pas le trafic en direct.', switchTitle: 'Me prévenir quand partir', onTxt: 'Activé', offTxt: 'Désactivé', prep: 'Minutes pour me préparer', buffer: 'Arriver en avance (min)', lead: 'Préavis avant de partir (min)', rush: 'Heure de pointe : j’ajoute du temps en voiture et bus (lun–ven 7h–9h30 et 17h–20h)', defaultLabel: 'Trajet par défaut (min, vide = aucun)', min: 'min', todayTitle: 'Aujourd’hui', todayNone: 'Tu n’as pas de rendez-vous avec un lieu aujourd’hui.', todayLate: 'tu aurais déjà dû partir', todayNoTrip: 'aucun trajet enregistré', todayAt: 'partir à {t}', todayEst: '≈{n} min, estimation', add: '+ Nouveau trajet', addTitle: 'Nouveau trajet', addName: 'Lieu (ex. École)', addMin: 'Minutes de trajet', addMode: 'Comment tu y vas', save: 'Enregistrer', cancel: 'Annuler', placesTitle: 'Mes trajets', empty: 'Tu n’as pas encore de trajets.', emptyText: 'Dis à Capri : « l’école est à 40 minutes ». Ou crée-en un ici.', del: 'Supprimer', sure: 'Supprimer ? Touche encore', deleted: 'Supprimé.', undo: 'Annuler', undone: 'Rétabli.', saved: 'C’est fait, enregistré.', needName: 'Donne-lui un nom.', needMin: 'Mets quelques minutes (1 à 600).', needDefault: 'Mets des minutes entre 1 et 600, ou laisse vide.', full: 'Tu as {n} trajets, le maximum.', exists: 'Tu as déjà un trajet à ce nom.', back: 'Retour', less: 'Moins 5 minutes', more: 'Plus 5 minutes', lessPrep: 'Moins de minutes', morePrep: 'Plus de minutes', modeLabel: 'Comment tu y vas' },
  pt: { title: 'Hora de sair', kicker: '// QUANDO SAIR', intro: 'Eu digo a que horas sair para chegar ao seu compromisso, com os tempos que você me der por lugar.', how: 'Também por voz: «a que horas eu tenho que sair?», «a escola fica a 40 minutos».', estimate: 'É uma conta com os seus tempos; a Capri não vê o trânsito ao vivo.', switchTitle: 'Me avisar quando sair', onTxt: 'Ativado', offTxt: 'Desligado', prep: 'Minutos para me arrumar', buffer: 'Chegar antes (min)', lead: 'Aviso antes de sair (min)', rush: 'Hora do rush: somo tempo de carro e ônibus (seg–sex 7h–9h30 e 17h–20h)', defaultLabel: 'Trajeto padrão (min, vazio = nenhum)', min: 'min', todayTitle: 'Hoje', todayNone: 'Hoje você não tem compromissos com lugar.', todayLate: 'você já deveria ter saído', todayNoTrip: 'sem trajeto salvo', todayAt: 'sair às {t}', todayEst: '≈{n} min, estimado', add: '+ Novo trajeto', addTitle: 'Novo trajeto', addName: 'Lugar (ex. Escola)', addMin: 'Minutos de caminho', addMode: 'Como você vai', save: 'Salvar', cancel: 'Cancelar', placesTitle: 'Meus trajetos', empty: 'Você ainda não tem trajetos.', emptyText: 'Diga à Capri: «a escola fica a 40 minutos». Ou crie um aqui.', del: 'Apagar', sure: 'Apagar? Toque de novo', deleted: 'Apagado.', undo: 'Desfazer', undone: 'Desfeito.', saved: 'Pronto, salvo.', needName: 'Dê um nome.', needMin: 'Coloque uns minutos (1 a 600).', needDefault: 'Coloque minutos entre 1 e 600, ou deixe vazio.', full: 'Você já tem {n} trajetos, o máximo.', exists: 'Você já tem um trajeto com esse nome.', back: 'Voltar', less: 'Menos 5 minutos', more: 'Mais 5 minutos', lessPrep: 'Menos minutos', morePrep: 'Mais minutos', modeLabel: 'Como você vai' },
  ru: { title: 'Время выходить', kicker: '// КОГДА ВЫХОДИТЬ', intro: 'Скажу, во сколько выйти, чтобы успеть на встречу, по временам, которые ты дашь для каждого места.', how: 'Можно и голосом: «когда мне выходить?», «до школы 40 минут».', estimate: 'Это подсчёт по твоим временам; Capri не видит пробки в реальном времени.', switchTitle: 'Напоминать, когда выходить', onTxt: 'Вкл', offTxt: 'Выкл', prep: 'Минут на сборы', buffer: 'Прийти заранее (мин)', lead: 'Предупредить заранее (мин)', rush: 'Час пик: добавляю время на машине и автобусе (пн–пт 7:00–9:30 и 17:00–20:00)', defaultLabel: 'Маршрут по умолчанию (мин, пусто = нет)', min: 'мин', todayTitle: 'Сегодня', todayNone: 'Сегодня встреч с местом нет.', todayLate: 'тебе уже надо было выйти', todayNoTrip: 'маршрут не сохранён', todayAt: 'выйти в {t}', todayEst: '≈{n} мин, примерно', add: '+ Новый маршрут', addTitle: 'Новый маршрут', addName: 'Место (напр. Школа)', addMin: 'Минут в пути', addMode: 'Как едешь', save: 'Сохранить', cancel: 'Отмена', placesTitle: 'Мои маршруты', empty: 'Маршрутов пока нет.', emptyText: 'Скажи Капри: «до школы 40 минут». Или создай здесь.', del: 'Удалить', sure: 'Удалить? Нажми ещё раз', deleted: 'Удалено.', undo: 'Отменить', undone: 'Отменено.', saved: 'Готово, сохранено.', needName: 'Дай название.', needMin: 'Укажи минуты (от 1 до 600).', needDefault: 'Минуты от 1 до 600, или оставь пусто.', full: 'У тебя {n} маршрутов, это максимум.', exists: 'Маршрут с таким названием уже есть.', back: 'Назад', less: 'Минус 5 минут', more: 'Плюс 5 минут', lessPrep: 'Меньше минут', morePrep: 'Больше минут', modeLabel: 'Как едешь' },
  vi: { title: 'Giờ đi', kicker: '// KHI NÀO ĐI', intro: 'Mình sẽ báo giờ đi để kịp cuộc hẹn, theo thời gian bạn cho mình ở từng nơi.', how: 'Cũng có thể nói: «mình phải đi lúc nào?», «trường cách 40 phút».', estimate: 'Đây là tính theo thời gian của bạn; Capri không xem kẹt xe trực tiếp.', switchTitle: 'Nhắc mình khi nào đi', onTxt: 'Bật', offTxt: 'Tắt', prep: 'Số phút chuẩn bị', buffer: 'Đến sớm (phút)', lead: 'Báo trước khi đi (phút)', rush: 'Giờ cao điểm: cộng thêm thời gian đi xe hơi và xe buýt (T2–T6 7:00–9:30 và 17:00–20:00)', defaultLabel: 'Chuyến đi mặc định (phút, để trống = không có)', min: 'phút', todayTitle: 'Hôm nay', todayNone: 'Hôm nay không có cuộc hẹn nào có địa điểm.', todayLate: 'lẽ ra phải đi rồi', todayNoTrip: 'chưa lưu chuyến đi', todayAt: 'đi lúc {t}', todayEst: '≈{n} phút, ước tính', add: '+ Chuyến đi mới', addTitle: 'Chuyến đi mới', addName: 'Địa điểm (vd. Trường)', addMin: 'Số phút đi đường', addMode: 'Bạn đi bằng gì', save: 'Lưu', cancel: 'Huỷ', placesTitle: 'Chuyến đi của tôi', empty: 'Bạn chưa có chuyến đi nào.', emptyText: 'Nói với Capri: «trường cách 40 phút». Hoặc tạo ở đây.', del: 'Xoá', sure: 'Xoá? Chạm lần nữa', deleted: 'Đã xoá.', undo: 'Hoàn tác', undone: 'Đã hoàn tác.', saved: 'Xong, đã lưu.', needName: 'Hãy đặt tên.', needMin: 'Ghi số phút (1 đến 600).', needDefault: 'Ghi số phút từ 1 đến 600, hoặc để trống.', full: 'Bạn có {n} chuyến đi, tối đa rồi.', exists: 'Bạn đã có chuyến đi với tên đó.', back: 'Quay lại', less: 'Bớt 5 phút', more: 'Thêm 5 phút', lessPrep: 'Bớt phút', morePrep: 'Thêm phút', modeLabel: 'Bạn đi bằng gì' },
  ja: { title: '出発の時間', kicker: '// いつ出るか', intro: '場所ごとに教えてくれた時間で、予定に間に合う出発時刻を知らせるよ。', how: '声でも聞けるよ：「いつ出ればいい？」「学校まで40分」。', estimate: 'あなたの時間で数えた目安だよ。Capri はリアルタイムの渋滞は見ていないよ。', switchTitle: '出発の時間を知らせて', onTxt: 'オン', offTxt: 'オフ', prep: '支度にかかる分', buffer: '早めに着く（分）', lead: '出発の何分前に知らせるか（分）', rush: 'ラッシュ時：車とバスは時間を増やすよ（平日7:00〜9:30と17:00〜20:00）', defaultLabel: '既定の移動時間（分、空欄 = なし）', min: '分', todayTitle: '今日', todayNone: '今日は場所のある予定はないよ。', todayLate: 'もう出発しないと間に合わないよ', todayNoTrip: '移動時間は未登録', todayAt: '{t}に出発', todayEst: '約{n}分、目安', add: '+ 新しい経路', addTitle: '新しい経路', addName: '場所（例：学校）', addMin: '移動の分数', addMode: '移動手段', save: '保存', cancel: 'やめる', placesTitle: 'あなたの経路', empty: 'まだ経路がないよ。', emptyText: '「学校まで40分」と話しかけるか、ここで作ってね。', del: '削除', sure: '削除する？もう一度タップしてね', deleted: '削除したよ。', undo: '元に戻す', undone: '元に戻したよ。', saved: '保存したよ。', needName: '名前をつけてね。', needMin: '分数を入れてね（1〜600）。', needDefault: '1〜600の分数を入れるか、空欄にしてね。', full: '経路が{n}個で上限だよ。', exists: '同じ名前の経路がもうあるよ。', back: '戻る', less: '5分減らす', more: '5分増やす', lessPrep: '分を減らす', morePrep: '分を増やす', modeLabel: '移動手段' },
  de: { title: 'Losgehzeit', kicker: '// WANN LOSGEHEN', intro: 'Ich sage dir, wann du losgehen musst, um pünktlich zu sein, mit den Zeiten, die du mir pro Ort gibst.', how: 'Auch per Sprache: „Wann muss ich los?“, „Die Schule ist 40 Minuten entfernt“.', estimate: 'Das ist eine Rechnung mit deinen Zeiten; Capri sieht keinen Live-Verkehr.', switchTitle: 'Mich erinnern, wann ich losgehe', onTxt: 'An', offTxt: 'Aus', prep: 'Minuten zum Fertigmachen', buffer: 'Früher da sein (Min.)', lead: 'Vorwarnung vorher (Min.)', rush: 'Stoßzeit: Auto und Bus bekommen mehr Zeit (Mo–Fr 7:00–9:30 und 17:00–20:00)', defaultLabel: 'Standardweg (Min., leer = keiner)', min: 'Min.', todayTitle: 'Heute', todayNone: 'Heute hast du keine Termine mit Ort.', todayLate: 'du hättest schon losgehen müssen', todayNoTrip: 'kein Weg gespeichert', todayAt: 'los um {t}', todayEst: '≈{n} Min., geschätzt', add: '+ Neuer Weg', addTitle: 'Neuer Weg', addName: 'Ort (z. B. Schule)', addMin: 'Minuten Fahrt', addMode: 'Wie du hinkommst', save: 'Speichern', cancel: 'Abbrechen', placesTitle: 'Meine Wege', empty: 'Du hast noch keine Wege.', emptyText: 'Sag Capri: „Die Schule ist 40 Minuten entfernt“. Oder leg hier einen an.', del: 'Löschen', sure: 'Löschen? Nochmal tippen', deleted: 'Gelöscht.', undo: 'Rückgängig', undone: 'Rückgängig gemacht.', saved: 'Fertig, gespeichert.', needName: 'Gib ihm einen Namen.', needMin: 'Gib Minuten an (1 bis 600).', needDefault: 'Minuten zwischen 1 und 600, oder leer lassen.', full: 'Du hast {n} Wege, das Maximum.', exists: 'Du hast schon einen Weg mit diesem Namen.', back: 'Zurück', less: '5 Minuten weniger', more: '5 Minuten mehr', lessPrep: 'Weniger Minuten', morePrep: 'Mehr Minuten', modeLabel: 'Wie du hinkommst' },
  it: { title: 'Ora di uscire', kicker: '// QUANDO USCIRE', intro: 'Ti dico a che ora uscire per arrivare al tuo appuntamento, con i tempi che mi dai per ogni luogo.', how: 'Anche a voce: «quando devo uscire?», «la scuola è a 40 minuti».', estimate: 'È un conto con i tuoi tempi; Capri non vede il traffico in tempo reale.', switchTitle: 'Avvisami quando uscire', onTxt: 'Attivo', offTxt: 'Spento', prep: 'Minuti per prepararmi', buffer: 'Arrivare prima (min)', lead: 'Avviso prima di uscire (min)', rush: 'Ora di punta: aggiungo tempo in auto e bus (lun–ven 7:00–9:30 e 17:00–20:00)', defaultLabel: 'Tragitto predefinito (min, vuoto = nessuno)', min: 'min', todayTitle: 'Oggi', todayNone: 'Oggi non hai appuntamenti con un luogo.', todayLate: 'avresti già dovuto uscire', todayNoTrip: 'nessun tragitto salvato', todayAt: 'esci alle {t}', todayEst: '≈{n} min, stima', add: '+ Nuovo tragitto', addTitle: 'Nuovo tragitto', addName: 'Luogo (es. Scuola)', addMin: 'Minuti di strada', addMode: 'Come ci vai', save: 'Salva', cancel: 'Annulla', placesTitle: 'I miei tragitti', empty: 'Non hai ancora tragitti.', emptyText: 'Di’ a Capri: «la scuola è a 40 minuti». Oppure creane uno qui.', del: 'Elimina', sure: 'Eliminare? Tocca ancora', deleted: 'Eliminato.', undo: 'Annulla', undone: 'Annullato.', saved: 'Fatto, salvato.', needName: 'Dagli un nome.', needMin: 'Metti dei minuti (da 1 a 600).', needDefault: 'Minuti tra 1 e 600, o lascia vuoto.', full: 'Hai {n} tragitti, il massimo.', exists: 'Hai già un tragitto con quel nome.', back: 'Indietro', less: 'Meno 5 minuti', more: 'Più 5 minuti', lessPrep: 'Meno minuti', morePrep: 'Più minuti', modeLabel: 'Come ci vai' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const fill = (tpl, o) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const UNDO_MS = 6000;
const ARM_MS = 4000;
const ui = { armed: null, adding: false, mode: 'car', lastDeleted: null, undoTimer: null, gen: 0 };
let book = loadBook();

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#estimate').textContent = W.estimate;
$('#switchTitle').textContent = W.switchTitle;
$('#prepLabel').textContent = W.prep;
$('#bufferLabel').textContent = W.buffer;
$('#leadLabel').textContent = W.lead;
$('#rushLabel').textContent = W.rush;
$('#defaultLabel').textContent = W.defaultLabel;
$('#todayTitle').textContent = W.todayTitle;
$('#add').textContent = W.add;
$('#addTitle').textContent = W.addTitle;
$('#addNameLabel').textContent = W.addName;
$('#addMinLabel').textContent = W.addMin;
$('#addModeLabel').textContent = W.addMode;
$('#addSave').textContent = W.save;
$('#addCancel').textContent = W.cancel;
$('#placesTitle').textContent = W.placesTitle;
$('#back').setAttribute('aria-label', W.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
document.querySelectorAll('button[data-set]').forEach((b) => {
  const d = Number(b.dataset.d);
  b.textContent = d < 0 ? '−' : '+';
  b.setAttribute('aria-label', d < 0 ? W.lessPrep : W.morePrep);
});

const notice = (text) => { $('#notice').textContent = text; };
const save = (next, msg = '') => { book = next; saveBook(book); if (msg) notice(msg); render(); };
const replacePlace = (p) => ({ ...book, places: book.places.map((x) => (x.id === p.id ? p : x)) });
const full = () => book.places.length >= MAX_PLACES;

function paint(id, n, unit) { $(id).textContent = `${n}${unit ? ` ${unit}` : ''}`; }

function renderSettings() {
  $('#onSwitch').textContent = `${W.switchTitle}: ${book.on ? W.onTxt : W.offTxt}`;
  $('#onSwitch').setAttribute('aria-pressed', String(book.on));
  paint('#prepOut', book.prep, W.min);
  paint('#bufferOut', book.buffer, W.min);
  paint('#leadOut', book.lead, W.min);
  $('#rushSwitch').textContent = book.rush ? W.onTxt : W.offTxt;
  $('#rushSwitch').setAttribute('aria-pressed', String(book.rush));
  const dm = $('#defaultMin');
  if (document.activeElement !== dm) dm.value = book.defaultMin ?? '';
}

async function renderToday() {
  const gen = ++ui.gen;
  const box = $('#today');
  let rows = [];
  try { rows = await todayPlans(Date.now()); } catch { rows = []; }
  if (gen !== ui.gen) return;
  const withPlace = rows.filter((r) => r.plan || r.place);
  if (!withPlace.length) {
    const p = el('p', 'muted');
    p.textContent = W.todayNone;
    box.replaceChildren(p);
    return;
  }
  box.replaceChildren(...withPlace.map((r) => {
    const row = el('div', 'lv-row');
    const name = el('b');
    name.textContent = r.ev.title;
    row.append(name);
    if (r.plan) {
      const at = el('span');
      at.textContent = r.plan.late ? W.todayLate : fill(W.todayAt, { t: clockOf(lang, LOCALE, r.plan.leaveAt) });
      const est = el('span', 'muted');
      est.textContent = `· ${fill(W.todayEst, { n: r.plan.travelMin })}`;
      row.append(at, est);
    } else {
      const none = el('span', 'muted');
      none.textContent = W.todayNoTrip;
      row.append(none);
    }
    return row;
  }));
}

function placeCard(p) {
  const art = el('article', 'habit');
  art.dataset.id = p.id;
  const head = el('div', 'hhead');
  const name = el('h2', 'hname');
  name.textContent = p.name;
  head.append(name);
  const meta = el('div', 'meta');
  meta.textContent = modeName(lang, p.mode);
  const stepper = el('div', 'stepper');
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', W.placesTitle);
  const less = el('button', 'btn step');
  less.type = 'button';
  less.dataset.act = 'less';
  less.textContent = '−';
  less.setAttribute('aria-label', W.less);
  const out = el('output');
  out.textContent = `${p.min} ${W.min}`;
  const more = el('button', 'btn step');
  more.type = 'button';
  more.dataset.act = 'more';
  more.textContent = '+';
  more.setAttribute('aria-label', W.more);
  stepper.append(less, out, more);
  const modes = el('div', 'toggle-row');
  for (const m of MODES) {
    const b = el('button', 'btn');
    b.type = 'button';
    b.dataset.act = 'mode';
    b.dataset.m = m;
    b.setAttribute('aria-pressed', String(p.mode === m));
    b.textContent = modeName(lang, m);
    modes.append(b);
  }
  const tools = el('div', 'actions');
  const del = el('button', 'btn danger');
  del.type = 'button';
  del.dataset.act = 'del';
  const armed = ui.armed?.id === p.id && Date.now() - ui.armed.at < ARM_MS;
  del.textContent = armed ? W.sure : W.del;
  tools.append(del);
  art.append(head, meta, stepper, modes, tools);
  return art;
}

function renderPlaces() {
  const sorted = [...book.places].sort((a, b) => a.name.localeCompare(b.name));
  $('#list').replaceChildren(...sorted.map(placeCard));
  $('#empty').hidden = book.places.length > 0;
  $('#empty').replaceChildren();
  if (!book.places.length) {
    const head = el('p');
    const strong = el('b');
    strong.textContent = W.empty;
    head.append(strong);
    const p = el('p', 'muted');
    p.textContent = W.emptyText;
    $('#empty').append(head, p);
  }
  const add = $('#add');
  add.disabled = full();
  add.setAttribute('aria-expanded', String(ui.adding));
  $('#addForm').hidden = !ui.adding;
  $('#addModes').replaceChildren(...MODES.map((m) => {
    const b = el('button', 'btn');
    b.type = 'button';
    b.dataset.addMode = m;
    b.setAttribute('aria-pressed', String(ui.mode === m));
    b.textContent = modeName(lang, m);
    return b;
  }));
  const live = ui.lastDeleted && Date.now() < ui.lastDeleted.until;
  if (live) {
    const box = el('div', 'lv-undo');
    const said = el('span');
    said.textContent = W.deleted;
    const undo = el('button', 'btn');
    undo.type = 'button';
    undo.dataset.act = 'undo';
    undo.textContent = W.undo;
    box.append(said, undo);
    $('#notice').replaceChildren(box);
  } else if ($('#notice').querySelector('button')) {
    $('#notice').textContent = '';
  }
}

function render() {
  const lock = lockedLine();
  $('#body').hidden = !!lock;
  $('#lockBox').hidden = !lock;
  if (lock) $('#lockBox').textContent = lock;
  if (lock) return;
  renderSettings();
  renderPlaces();
  renderToday();
}

// ---- the switch, the steppers, the rush hour
$('#onSwitch').addEventListener('click', () => save({ ...book, on: !book.on }, book.on ? W.offTxt : W.onTxt));
$('#rushSwitch').addEventListener('click', () => save({ ...book, rush: !book.rush }));
document.querySelectorAll('button[data-set]').forEach((b) => {
  b.addEventListener('click', () => {
    const key = b.dataset.set;
    const [lo, hi] = key === 'prep' ? LIMITS.prep : key === 'buffer' ? LIMITS.buffer : LIMITS.lead;
    const next = Math.min(hi, Math.max(lo, book[key] + Number(b.dataset.d)));
    save({ ...book, [key]: next });
  });
});
$('#defaultMin').addEventListener('change', (e) => {
  const v = String(e.target.value).trim();
  if (!v) return save({ ...book, defaultMin: null }, W.saved);
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < LIMITS.min[0] || n > LIMITS.min[1]) { notice(W.needDefault); e.target.value = book.defaultMin ?? ''; return; }
  save({ ...book, defaultMin: n }, W.saved);
});

// ---- your trips
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = b.closest('[data-id]')?.dataset.id;
  const p = book.places.find((x) => x.id === id);
  if (!p) return;
  const t = Date.now();
  switch (b.dataset.act) {
    case 'less':
    case 'more': {
      const min = Math.min(LIMITS.min[1], Math.max(LIMITS.min[0], p.min + (b.dataset.act === 'more' ? 5 : -5)));
      return save(replacePlace({ ...p, min }));
    }
    case 'mode':
      return save(replacePlace({ ...p, mode: b.dataset.m }));
    case 'del': {
      if (ui.armed?.id === p.id && t - ui.armed.at < ARM_MS) {
        ui.armed = null;
        const idx = book.places.findIndex((x) => x.id === p.id);
        ui.lastDeleted = { place: p, index: idx, until: t + UNDO_MS };
        clearTimeout(ui.undoTimer);
        ui.undoTimer = setTimeout(() => { ui.lastDeleted = null; render(); }, UNDO_MS + 50);
        return save(removePlace(book, p.id));
      }
      ui.armed = { id: p.id, at: t };
      notice(W.sure);
      return render();
    }
    default:
  }
});
$('#notice').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act="undo"]');
  if (!b || !ui.lastDeleted) return;
  const { place } = ui.lastDeleted;
  ui.lastDeleted = null;
  clearTimeout(ui.undoTimer);
  if (book.places.some((x) => x.id === place.id) || full()) return render();
  save({ ...book, places: [...book.places, place] }, W.undone);
});

$('#add').addEventListener('click', () => {
  if (full()) return notice(fill(W.full, { n: MAX_PLACES }));
  ui.adding = !ui.adding;
  render();
  if (ui.adding) $('#addName').focus();
});
$('#addModes').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-add-mode]');
  if (!b) return;
  ui.mode = b.dataset.addMode;
  render();
});
$('#addCancel').addEventListener('click', () => { ui.adding = false; render(); $('#add').focus(); });
$('#addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#addName').value.trim().slice(0, 40);
  if (!name) return notice(W.needName);
  const min = Math.floor(Number($('#addMin').value));
  if (!Number.isFinite(min) || min < LIMITS.min[0] || min > LIMITS.min[1]) return notice(W.needMin);
  if (findPlace(book, name)) return notice(W.exists);
  const next = addPlace(book, { name, min, mode: ui.mode }, Date.now());
  if (next.error === 'full') return notice(fill(W.full, { n: MAX_PLACES }));
  if (next.error === 'exists') return notice(W.exists);
  if (next.error) return notice(W.needMin);
  ui.adding = false;
  $('#addName').value = '';
  $('#addMin').value = '';
  ui.mode = 'car';
  save(next.book, W.saved);
  document.querySelector(`[data-id="${next.place.id}"] .hname`)?.focus?.({ preventScroll: true });
});

// a new day while the page is open: today's plan is counted again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { book = loadBook(); render(); }
});
render();
