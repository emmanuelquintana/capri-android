// (1.18) Mi Capri › Mis widgets (widgets.html): the widgets she asked for, each drawn as it looks on the screen (widgets-view.js),
// with its name and a short phrase (describe), «Ponerlo en mi pantalla» (the phone; «Mostrar en mi escritorio» on the PC), and «Borrar».
// It reads and writes localStorage 'capri.widgets' (the same book widgets.js keeps; the host syncs it to the widgets on the screen
// when that key changes). The chat makes the widgets: the page only tells her how to ask, it never sends a request to the AI.
// Host calls (optional, the page works without them):
//   Android: window.CapriPage.widgetPin(id) -> boolean  (the host runs widget:pin for that design)
//   PC:      window.capriDesktop.showWidget(id)         (the desktop opens that design's card)
import { readBook, emptyBook, removeDesign, describe, LANGS } from './widgets-core.js';
import { tick } from './widgets-view.js';
import { lockedLine } from './lock.js';

const KEY = 'capri.widgets';
const bridge = window.CapriPage;
const pc = !!window.capriDesktop; // the PC's page: its bridge is window.capriDesktop (an object), not CapriPage
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const I18N = {
  es: { title: 'Mis widgets', kicker: '// TUS WIDGETS', intro: 'Los widgets que me pediste para tu pantalla, tal como salen allí.', how: 'Para crear uno, dile a Capri lo que quieres.', empty: 'Todavía no tienes widgets. Prueba con algo así:', askTitle: 'Descríbele a Capri tu widget', askHow: 'Dile a Capri: «hazme un widget con…» y lo que quieras ver.', examples: 'Ejemplos', ex: ['hazme un widget con la hora y la batería en rosa', 'un widget pequeño con mi frase del día', 'hazme un widget grande con la próxima clase y la fecha'], pin: 'Ponerlo en mi pantalla', pinPc: 'Mostrar en mi escritorio', del: 'Borrar', sure: '¿Borrar este widget?', deleted: 'Borrado.', pinAsked: 'Confírmalo en tu pantalla.', pinNo: 'Tu pantalla no lo deja poner desde aquí. Mantén pulsada la pantalla › Widgets › Capri › Widget a tu medida.', pinNoPc: 'No pude mostrarlo. Pídelo otra vez a Capri.', sample: '«Tu frase del día»' },
  en: { title: 'My widgets', kicker: '// YOUR WIDGETS', intro: 'The widgets you asked me for, as they look on your screen.', how: 'To make one, tell Capri what you want.', empty: 'You don’t have any widgets yet. Try something like:', askTitle: 'Describe your widget to Capri', askHow: 'Tell Capri: “make me a widget with…” and what you want to see.', examples: 'Examples', ex: ['make me a widget with the clock and the battery in pink', 'a small widget with my quote of the day', 'make me a large widget with the next class and the date'], pin: 'Put it on my screen', pinPc: 'Show on my desktop', del: 'Delete', sure: 'Delete this widget?', deleted: 'Deleted.', pinAsked: 'Confirm it on your screen.', pinNo: 'Your launcher doesn’t let me add it from here. Press and hold your home screen › Widgets › Capri › Custom widget.', pinNoPc: 'I couldn’t show it. Ask Capri again.', sample: '“Your quote of the day”' },
  fr: { title: 'Mes widgets', kicker: '// TES WIDGETS', intro: 'Les widgets que tu m’as demandés, tels qu’ils apparaissent sur ton écran.', how: 'Pour en créer un, dis à Capri ce que tu veux.', empty: 'Tu n’as pas encore de widgets. Essaie quelque chose comme :', askTitle: 'Décris ton widget à Capri', askHow: 'Dis à Capri : « fais-moi un widget avec… » et ce que tu veux voir.', examples: 'Exemples', ex: ['fais-moi un widget avec l’heure et la batterie en rose', 'un petit widget avec ma phrase du jour', 'fais-moi un grand widget avec le prochain cours et la date'], pin: 'Le mettre sur mon écran', pinPc: 'Afficher sur mon bureau', del: 'Supprimer', sure: 'Supprimer ce widget ?', deleted: 'Supprimé.', pinAsked: 'Confirme-le sur ton écran.', pinNo: 'Ton lanceur ne me laisse pas l’ajouter d’ici. Appui long sur ton écran › Widgets › Capri › Widget sur mesure.', pinNoPc: 'Je n’ai pas pu l’afficher. Redemande-le à Capri.', sample: '« Ta phrase du jour »' },
  pt: { title: 'Meus widgets', kicker: '// SEUS WIDGETS', intro: 'Os widgets que você me pediu, do jeito que aparecem na sua tela.', how: 'Para criar um, diga à Capri o que você quer.', empty: 'Você ainda não tem widgets. Experimente algo assim:', askTitle: 'Descreva seu widget para a Capri', askHow: 'Diga à Capri: «me faz um widget com…» e o que quer ver.', examples: 'Exemplos', ex: ['me faz um widget com a hora e a bateria em rosa', 'um widget pequeno com minha frase do dia', 'me faz um widget grande com a próxima aula e a data'], pin: 'Pôr na minha tela', pinPc: 'Mostrar na minha área de trabalho', del: 'Apagar', sure: 'Apagar este widget?', deleted: 'Apagado.', pinAsked: 'Confirme na sua tela.', pinNo: 'Seu launcher não deixa colocar daqui. Segure a tela inicial › Widgets › Capri › Widget sob medida.', pinNoPc: 'Não consegui mostrar. Peça de novo à Capri.', sample: '«Sua frase do dia»' },
  ru: { title: 'Мои виджеты', kicker: '// ТВОИ ВИДЖЕТЫ', intro: 'Виджеты, которые ты заказывал, так, как они выглядят на экране.', how: 'Чтобы создать виджет, скажи Капри, что хочешь.', empty: 'Виджетов пока нет. Попробуй что-нибудь такое:', askTitle: 'Опиши Капри свой виджет', askHow: 'Скажи Капри: «сделай виджет с…» и что хочешь видеть.', examples: 'Примеры', ex: ['сделай виджет с временем и батареей в розовом', 'маленький виджет с моей фразой дня', 'сделай большой виджет со следующим занятием и датой'], pin: 'Поставить на экран', pinPc: 'Показать на рабочем столе', del: 'Удалить', sure: 'Удалить этот виджет?', deleted: 'Удалено.', pinAsked: 'Подтверди на экране.', pinNo: 'Лаунчер не даёт добавить отсюда. Зажми главный экран › Виджеты › Capri › Виджет на заказ.', pinNoPc: 'Не получилось показать. Попроси Капри ещё раз.', sample: '«Твоя фраза дня»' },
  vi: { title: 'Widget của tôi', kicker: '// WIDGET CỦA BẠN', intro: 'Những widget bạn nhờ mình làm, đúng như hiện trên màn hình của bạn.', how: 'Để tạo một cái, hãy nói với Capri bạn muốn gì.', empty: 'Bạn chưa có widget nào. Thử một câu như:', askTitle: 'Mô tả widget cho Capri', askHow: 'Nói với Capri: «làm cho mình một widget với…» và điều bạn muốn xem.', examples: 'Ví dụ', ex: ['làm cho mình widget có giờ và pin màu hồng', 'một widget nhỏ có câu hôm nay của mình', 'làm widget lớn có lớp tiếp theo và ngày'], pin: 'Đưa lên màn hình', pinPc: 'Hiện lên màn hình máy tính', del: 'Xoá', sure: 'Xoá widget này?', deleted: 'Đã xoá.', pinAsked: 'Hãy xác nhận trên màn hình.', pinNo: 'Màn hình chính không cho thêm từ đây. Giữ màn hình chính › Widget › Capri › Widget tuỳ chỉnh.', pinNoPc: 'Mình không hiện được. Hãy nhờ Capri làm lại.', sample: '«Câu hôm nay của bạn»' },
  ja: { title: 'マイウィジェット', kicker: '// あなたのウィジェット', intro: 'お願いされたウィジェットを、画面に出るとおりに見せるよ。', how: '作るときは、どんなものがほしいかCapriに言ってね。', empty: 'まだウィジェットがないよ。こんなふうに言ってみてね：', askTitle: 'Capriにウィジェットを説明してね', askHow: 'Capriに「時計とバッテリーをピンクでウィジェットを作って」のように言ってね。', examples: '例', ex: ['時計とバッテリーをピンクで表示するウィジェットを作って', '今日の一言が出る小さなウィジェット', '次の授業と日付が出る大きなウィジェットを作って'], pin: 'ホーム画面に置く', pinPc: 'デスクトップに表示', del: '削除', sure: 'このウィジェットを削除する？', deleted: '削除したよ。', pinAsked: '画面で確認してね。', pinNo: 'ホーム画面ではここから追加できないみたい。ホーム画面を長押し › ウィジェット › Capri › カスタムウィジェット。', pinNoPc: '表示できなかったよ。もう一度Capriに頼んでね。', sample: '「今日の一言」' },
  de: { title: 'Meine Widgets', kicker: '// DEINE WIDGETS', intro: 'Die Widgets, die du mir bestellt hast, so wie sie auf deinem Bildschirm aussehen.', how: 'Zum Erstellen sag Capri einfach, was du willst.', empty: 'Du hast noch keine Widgets. Probier zum Beispiel:', askTitle: 'Beschreib Capri dein Widget', askHow: 'Sag Capri: „Mach mir ein Widget mit …“ und was du sehen willst.', examples: 'Beispiele', ex: ['mach mir ein Widget mit Uhr und Akku in Rosa', 'ein kleines Widget mit meinem Tagesspruch', 'mach mir ein großes Widget mit dem nächsten Kurs und dem Datum'], pin: 'Auf meinen Bildschirm', pinPc: 'Auf meinem Desktop zeigen', del: 'Löschen', sure: 'Dieses Widget löschen?', deleted: 'Gelöscht.', pinAsked: 'Bestätige es auf deinem Bildschirm.', pinNo: 'Dein Launcher lässt es von hier nicht zu. Halte den Startbildschirm gedrückt › Widgets › Capri › Widget nach Wunsch.', pinNoPc: 'Ich konnte es nicht zeigen. Bitte Capri noch einmal.', sample: '„Dein Tagesspruch“' },
  it: { title: 'I miei widget', kicker: '// I TUOI WIDGET', intro: 'I widget che mi hai chiesto, come appaiono sulla tua schermata.', how: 'Per crearne uno, dì a Capri cosa vuoi.', empty: 'Non hai ancora widget. Prova con qualcosa così:', askTitle: 'Descrivi a Capri il tuo widget', askHow: 'Di’ a Capri: «fammi un widget con…» e cosa vuoi vedere.', examples: 'Esempi', ex: ['fammi un widget con l’ora e la batteria in rosa', 'un widget piccolo con la mia frase del giorno', 'fammi un widget grande con la prossima lezione e la data'], pin: 'Mettilo sulla mia schermata', pinPc: 'Mostra sul mio desktop', del: 'Elimina', sure: 'Eliminare questo widget?', deleted: 'Eliminato.', pinAsked: 'Confermalo sulla schermata.', pinNo: 'Il tuo launcher non lo permette da qui. Tieni premuta la schermata › Widget › Capri › Widget su misura.', pinNoPc: 'Non sono riuscita a mostrarlo. Chiedilo di nuovo a Capri.', sample: '«La tua frase del giorno»' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const notice = (text) => { $('#notice').textContent = text; };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title; $('#kicker').textContent = W.kicker; $('#intro').textContent = W.intro; $('#how').textContent = W.how;
$('#empty').textContent = W.empty;
$('#askTitle').textContent = W.askTitle; $('#askHow').textContent = W.askHow; $('#examplesTitle').textContent = W.examples;
for (const phrase of W.ex) $('#askExamples').append(el('li', null, `«${phrase}»`));

const lockLine = lockedLine();
let book = emptyBook();
let armed = null; // the id whose «Borrar» was pressed once (the second press deletes it)
let stops = []; // the preview timers, stopped on every redraw

function load() {
  try { return readBook(localStorage.getItem(KEY)); } catch { return emptyBook(); }
}
function save(next) {
  book = next;
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* a full storage: the page still shows the book it has */ }
}
const previewData = () => ({ now: new Date(), battery: null, next: null, line: W.sample, on: true });

// «Ponerlo en mi pantalla»: the phone asks the host for the widget's pin (the system asks to confirm); the PC opens its card.
function place(id) {
  let ok = false;
  try {
    if (pc) ok = !!window.capriDesktop?.showWidget?.(id);
    else ok = !!bridge?.widgetPin?.(id);
  } catch { ok = false; }
  // (PC) the card appears on the desktop: no line needed
  notice(ok ? (pc ? '' : W.pinAsked) : (pc ? W.pinNoPc : W.pinNo));
}

function card(d) {
  const box = el('section', 'card');
  box.append(el('h2', 'cardname', d.name));
  const holder = el('div', 'preview');
  holder.setAttribute('role', 'img');
  holder.setAttribute('aria-label', d.name);
  box.append(holder);
  stops.push(tick(holder, d, lang, previewData, { every: 20000 }));
  box.append(el('p', 'muted', describe(d, lang)));
  const actions = el('div', 'actions');
  const pin = el('button', 'btn primary', pc ? W.pinPc : W.pin);
  pin.type = 'button';
  pin.addEventListener('click', () => place(d.id));
  const del = el('button', 'btn danger', W.del);
  del.type = 'button';
  del.addEventListener('click', () => {
    if (armed !== d.id) { armed = d.id; del.textContent = W.sure; notice(W.sure); return; }
    armed = null;
    save(removeDesign(book, d.id));
    notice(W.deleted);
    render();
  });
  actions.append(pin, del);
  box.append(actions);
  return box;
}

function render() {
  for (const stop of stops) stop();
  stops = [];
  const locked = !!lockLine;
  $('#lock').hidden = !locked;
  $('#lock').textContent = locked ? (typeof lockLine === 'string' ? lockLine : '') : '';
  $('#main').hidden = locked;
  if (locked) return;
  book = load();
  const board = $('#board');
  board.replaceChildren();
  const list = book.designs || [];
  $('#empty').hidden = list.length > 0;
  for (const d of list) board.append(card(d));
}

window.addEventListener('storage', (e) => { if (e.key === KEY) { armed = null; render(); } });
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
render();
