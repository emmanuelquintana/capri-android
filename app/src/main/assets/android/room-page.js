// (1.18) Her room (room.html): what she is doing now, what you are to each other, what you can put in her room (what the days
// together have opened), and the switch for her to dress and look out the window for the weather. All on this phone
// (localStorage capri.room); the weather asks a free service only when you turn it on (room.js does the asking).
import { loadBook } from './moments.js';
import { daysTogether } from './moments-core.js';
import { unlockDays } from './master.js';
import { loadState, saveState } from './room.js';
import { GROUPS, ITEMS, catalogOf, syncStore, poseChoice, itemsIn, addPiece, setView, updatePiece, layer, removePiece, resetRoom, rankOf, nextUnlock, sceneFor, unlocked, newlyUnlocked, markSeen, MAX_PIECES, WEATHER_STALE } from './room-core.js';
import { nameOf, slotName, rankName, doingLine } from './room-words.js';
import { drawRoom, drawThing, available, pieceTransform } from './room-art.js';
import { getPrank } from './friends-store.js';
import { prankDraw, prankTag } from './friends-room-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const row = (s) => Object.fromEntries(s.split('|').map((v, i) => [LANGS[i], v]));
const T = Object.fromEntries(Object.entries({
  title: 'Su cuarto|Her room|Sa chambre|O quarto dela|Её комната|Phòng của cô ấy|彼女の部屋|Ihr Zimmer|La sua stanza',
  kicker: '// SU CUARTO|// HER ROOM|// SA CHAMBRE|// O QUARTO DELA|// ЕЁ КОМНАТА|// PHÒNG CỦA CÔ ẤY|// 彼女の部屋|// IHR ZIMMER|// LA SUA STANZA',
  intro: 'Aquí vive Capri cuando no la usas. Decórala a tu gusto: con los días juntas se abren cosas nuevas.|Capri lives here when you are not using her. Decorate it your way: new things open as the days together add up.|Capri vit ici quand tu ne l’utilises pas. Décore-la à ton goût : de nouvelles choses s’ouvrent avec les jours passés ensemble.|A Capri vive aqui quando você não está usando. Decore do seu jeito: coisas novas se abrem com os dias juntas.|Здесь Capri живёт, когда ты ей не пользуешься. Обставь комнату как хочешь: с каждым днём вместе открываются новые вещи.|Capri sống ở đây khi bạn không dùng cô ấy. Trang trí theo ý bạn: càng nhiều ngày bên nhau càng mở ra đồ mới.|使っていないとき、Capriはここに住んでるよ。好きに飾ってね。いっしょに過ごした日が増えると、新しいものが開くよ。|Hier wohnt Capri, wenn du sie nicht benutzt. Richte es nach deinem Geschmack ein: mit den gemeinsamen Tagen öffnen sich neue Dinge.|Capri vive qui quando non la usi. Arredala a modo tuo: con i giorni insieme si aprono cose nuove.',
  how: 'Por voz: «Capri, muéstrame tu cuarto», «¿qué me falta por desbloquear?», «vístete según el clima».|By voice: “Capri, show me your room”, “what is next to unlock?”, “dress for the weather”.|À la voix : « Capri, montre-moi ta chambre », « qu’est-ce qui se débloque ensuite ? », « habille-toi selon la météo ».|Por voz: «Capri, me mostra o seu quarto», «o que falta desbloquear?», «se vista pelo clima».|Голосом: «Capri, покажи свою комнату», «что ещё откроется?», «одевайся по погоде».|Bằng giọng nói: «Capri, cho mình xem phòng của bạn», «còn gì để mở khoá?», «mặc đồ theo thời tiết».|声でも：「Capri、部屋を見せて」「次に解放されるのは？」「天気に合わせて着替えて」。|Per Sprache: „Capri, zeig mir dein Zimmer“, „was kommt als Nächstes?“, „zieh dich nach dem Wetter an“.|A voce: «Capri, mostrami la tua stanza», «cosa si sblocca?», «vestiti in base al meteo».',
  disclaimer: 'Todo se queda en este teléfono. El clima es opcional y solo sale el nombre de tu ciudad.|It all stays on this phone. The weather is optional and only your city’s name goes out.|Tout reste sur ce téléphone. La météo est facultative et seul le nom de ta ville sort.|Tudo fica neste telefone. O clima é opcional e só sai o nome da sua cidade.|Всё остаётся на этом телефоне. Погода необязательна, уходит только название города.|Mọi thứ ở trên điện thoại này. Thời tiết là tuỳ chọn và chỉ gửi tên thành phố của bạn.|すべてこの端末に残るよ。天気は任意で、送るのは街の名前だけ。|Alles bleibt auf diesem Telefon. Das Wetter ist optional, nur der Name deiner Stadt wird gesendet.|Tutto resta su questo telefono. Il meteo è facoltativo e esce solo il nome della tua città.',
  back: 'Volver|Back|Retour|Voltar|Назад|Quay lại|戻る|Zurück|Indietro',
  now: 'Ahora mismo|Right now|En ce moment|Agora|Сейчас|Bây giờ|いま|Gerade|Adesso',
  daysTitle: 'Con Capri|With Capri|Avec Capri|Com a Capri|С Capri|Cùng Capri|Capriと|Mit Capri|Con Capri',
  daysLine: 'Llevamos {n} días juntas. Hoy somos «{r}».|We have been together {n} days. Today we are “{r}”.|On est ensemble depuis {n} jours. Aujourd’hui : « {r} ».|Estamos juntas há {n} dias. Hoje somos «{r}».|Мы вместе {n} дн. Сегодня мы — «{r}».|Chúng mình bên nhau {n} ngày. Hôm nay là «{r}».|一緒に{n}日目。いまは「{r}」だね。|Wir sind seit {n} Tagen zusammen. Heute: „{r}“.|Siamo insieme da {n} giorni. Oggi: «{r}».',
  nextLine: 'Lo que sigue: «{x}», en {d} días.|Next: “{x}”, in {d} days.|La suite : « {x} », dans {d} jours.|O próximo: «{x}», em {d} dias.|Следующее: «{x}», через {d} дн.|Món tiếp theo: «{x}», sau {d} ngày.|次は「{x}」、あと{d}日。|Als Nächstes: „{x}“, in {d} Tagen.|La prossima: «{x}», tra {d} giorni.',
  allLine: 'Ya tiene todo en su cuarto.|Her room has everything now.|Sa chambre a tout maintenant.|O quarto dela já tem tudo.|В её комнате уже всё есть.|Phòng của cô ấy đã có đủ.|部屋にはもう全部そろってるよ。|Ihr Zimmer hat jetzt alles.|La sua stanza ha già tutto.',
  decor: 'Decorar|Decorate|Décorer|Decorar|Обстановка|Trang trí|飾る|Einrichten|Arredare',
  lockedDay: 'Día {n}|Day {n}|Jour {n}|Dia {n}|День {n}|Ngày {n}|{n}日目|Tag {n}|Giorno {n}',
  lockedMsg: 'Todavía no: se abre el día {n} juntas.|Not yet: it opens on day {n} together.|Pas encore : ça s’ouvre au jour {n}.|Ainda não: abre no dia {n} juntas.|Пока нельзя: откроется на {n}-й день вместе.|Chưa được: mở vào ngày thứ {n} bên nhau.|まだだよ：いっしょの{n}日目に開くよ。|Noch nicht: öffnet sich am gemeinsamen Tag {n}.|Non ancora: si apre al giorno {n} insieme.',
  placedMsg: 'Listo, ya está en su cuarto: {x}.|Done, it is in her room: {x}.|C’est fait, c’est dans sa chambre : {x}.|Pronto, já está no quarto dela: {x}.|Готово, это в её комнате: {x}.|Xong, đã ở trong phòng: {x}.|できた、部屋に置いたよ：{x}。|Erledigt, es steht in ihrem Zimmer: {x}.|Fatto, è nella sua stanza: {x}.',
  weatherTitle: 'Clima|Weather|Météo|Clima|Погода|Thời tiết|天気|Wetter|Meteo',
  weatherText: 'Si lo prendes, Capri mira el clima de tu ciudad: la ventana lo muestra y se pone abrigo si hace frío o llueve; cuando pasa, vuelve a su ropa. Lo revisa cada rato, no al instante.|If you turn it on, Capri checks your city’s weather: the window shows it and she puts on a coat when it is cold or rainy, then goes back to her clothes. She checks every so often, not instantly.|Si tu l’actives, Capri regarde la météo de ta ville : la fenêtre l’affiche et elle met un manteau s’il fait froid ou pleut, puis remet ses vêtements. Elle vérifie de temps en temps.|Se você ligar, a Capri olha o clima da sua cidade: a janela mostra e ela veste um casaco se estiver frio ou chovendo, depois volta à roupa dela. Ela confere de tempos em tempos.|Если включить, Capri смотрит погоду в твоём городе: окно её показывает, а при холоде или дожде она надевает тёплое, потом возвращает свою одежду. Проверяет время от времени.|Nếu bật, Capri xem thời tiết thành phố bạn: cửa sổ hiển thị và cô ấy mặc áo ấm khi lạnh hoặc mưa, rồi mặc lại đồ cũ. Cô ấy kiểm tra theo định kỳ.|オンにすると、Capriが街の天気を見るよ。窓に映って、寒いや雨のときは上着を着て、終わったら元の服に戻るよ。ときどき確認するよ。|Wenn du es einschaltest, schaut Capri nach dem Wetter deiner Stadt: das Fenster zeigt es, sie zieht bei Kälte oder Regen etwas Warmes an und danach wieder ihre Sachen. Sie prüft immer mal wieder.|Se lo attivi, Capri guarda il meteo della tua città: la finestra lo mostra e lei mette il cappotto con freddo o pioggia, poi torna ai suoi vestiti. Controlla ogni tanto.',
  community: 'Decoraciones de la comunidad|Community decorations|Décorations de la communauté|Decorações da comunidade|Украшения сообщества|Đồ trang trí của cộng đồng|コミュニティのデコ|Dekos der Community|Decorazioni della community',
  weatherBtn: 'Vestirse según el clima|Dress for the weather|S’habiller selon la météo|Se vestir pelo clima|Одеваться по погоде|Mặc đồ theo thời tiết|天気に合わせて着替える|Nach dem Wetter anziehen|Vestirsi in base al meteo',
  on: 'Prendido|On|Activé|Ligado|Вкл|Bật|オン|An|Attivo',
  off: 'Apagado|Off|Désactivé|Desligado|Выкл|Tắt|オフ|Aus|Spento',
  weatherNote: 'Solo sale el nombre de tu ciudad (o un lugar aproximado) hacia un servicio de clima gratis, sin cuenta ni claves.|Only your city’s name (or a rough place) goes to a free weather service, no account or keys.|Seul le nom de ta ville (ou un lieu approximatif) part vers un service météo gratuit, sans compte ni clés.|Só sai o nome da sua cidade (ou um lugar aproximado) para um serviço de clima grátis, sem conta nem chaves.|Уходит только название города (или примерное место) в бесплатный сервис погоды, без аккаунта и ключей.|Chỉ tên thành phố (hoặc vị trí gần đúng) được gửi đến dịch vụ thời tiết miễn phí, không cần tài khoản hay khoá.|無料の天気サービスに送るのは、街の名前（またはおおよその場所）だけ。アカウントもキーもいらないよ。|Nur der Name deiner Stadt (oder ein grober Ort) geht an einen kostenlosen Wetterdienst, ohne Konto oder Schlüssel.|Esce solo il nome della tua città (o un luogo approssimativo) verso un servizio meteo gratuito, senza account né chiavi.',
  sky_clear: 'despejado|clear|dégagé|limpo|ясно|trời quang|晴れ|klar|sereno',
  sky_cloud: 'nublado|cloudy|nuageux|nublado|облачно|nhiều mây|曇り|bewölkt|nuvoloso',
  sky_rain: 'lluvia|rain|pluie|chuva|дождь|mưa|雨|Regen|pioggia',
  sky_storm: 'tormenta|storm|orage|tempestade|гроза|giông|雷雨|Gewitter|temporale',
  sky_snow: 'nieve|snow|neige|neve|снег|tuyết|雪|Schnee|neve',
  sky_fog: 'niebla|fog|brouillard|neblina|туман|sương mù|霧|Nebel|nebbia',
  skyNow: 'Por tu ventana: {s}.|Outside your window: {s}.|Par ta fenêtre : {s}.|Pela sua janela: {s}.|За твоим окном: {s}.|Ngoài cửa sổ bạn: {s}.|窓の外：{s}。|Draußen: {s}.|Fuori dalla finestra: {s}.',
  footer: 'Lo que se abre con los días nunca bloquea nada de lo que ya tenías.|What the days open never locks anything you already had.|Ce qui s’ouvre avec les jours ne bloque jamais ce que tu avais déjà.|O que se abre com os dias nunca bloqueia o que você já tinha.|То, что открывается со временем, никогда не закрывает то, что у тебя уже было.|Những gì mở ra theo ngày không bao giờ khoá thứ bạn đã có.|日数で開くものが、もう持っているものをロックすることはないよ。|Was sich mit den Tagen öffnet, sperrt nie etwas, das du schon hattest.|Ciò che si apre con i giorni non blocca mai ciò che avevi già.',
  edit: 'Editar cuarto|Edit room|Modifier la chambre|Editar quarto|Редактировать|Chỉnh sửa phòng|部屋を編集|Zimmer bearbeiten|Modifica stanza',
  more: 'Más|More|Plus|Mais|Ещё|Thêm|もっと|Mehr|Altro',
  close: 'Cerrar|Close|Fermer|Fechar|Закрыть|Đóng|閉じる|Schließen|Chiudi',
  add: 'Agregar|Add|Ajouter|Adicionar|Добавить|Thêm|追加|Hinzufügen|Aggiungi',
  editDone: 'Listo|Done|Terminé|Pronto|Готово|Xong|完了|Fertig|Fatto',
  hintEdit: 'Toca una cosa para elegirla y arrástrala para moverla. Con los botones la haces grande o chica, la giras, la pones delante o detrás, o la quitas.|Tap a piece to select it and drag to move it. With the buttons you make it bigger or smaller, turn it, bring it forward or send it back, or remove it.|Touche une pièce pour la choisir et fais-la glisser. Avec les boutons, agrandis-la ou réduis-la, tourne-la, avance-la ou recule-la, ou retire-la.|Toque numa peça para escolher e arraste para mover. Com os botões você aumenta ou diminui, gira, põe na frente ou atrás, ou remove.|Нажми на предмет и перетащи его. Кнопками можно увеличить, уменьшить, повернуть, переместить вперёд или назад и убрать.|Chạm vào một món để chọn và kéo để di chuyển. Bằng các nút bạn phóng to, thu nhỏ, xoay, đưa lên trước, ra sau hoặc xoá.|アイテムをタップして選び、ドラッグで動かせるよ。ボタンで大きく・小さく、回転、前へ・後ろへ、削除ができるよ。|Tippe ein Teil an und ziehe es. Mit den Tasten machst du es größer oder kleiner, drehst es, holst es nach vorn oder hinten oder entfernst es.|Tocca un pezzo per sceglierlo e trascinalo. Con i pulsanti lo ingrandisci o rimpicciolisci, lo ruoti, lo porti avanti o indietro, o lo rimuovi.',
  hintView: 'Toca «Editar cuarto» para mover, cambiar de tamaño, girar o quitar lo que hay.|Tap “Edit room” to move, resize, turn or remove what is there.|Touche « Modifier la chambre » pour déplacer, redimensionner, tourner ou retirer ce qui s’y trouve.|Toque em «Editar quarto» para mover, redimensionar, girar ou remover o que está lá.|Нажми «Редактировать», чтобы перемещать, менять размер, поворачивать или убирать вещи.|Chạm «Chỉnh sửa phòng» để di chuyển, đổi cỡ, xoay hoặc xoá đồ.|「部屋を編集」で、動かす・大きさを変える・回す・消すができるよ。|Tippe „Zimmer bearbeiten“, um Dinge zu verschieben, zu skalieren, zu drehen oder zu entfernen.|Tocca «Modifica stanza» per spostare, ridimensionare, ruotare o rimuovere ciò che c’è.',
  smaller: 'Más chico|Smaller|Plus petit|Menor|Меньше|Nhỏ hơn|小さく|Kleiner|Più piccolo',
  bigger: 'Más grande|Bigger|Plus grand|Maior|Больше|Lớn hơn|大きく|Größer|Più grande',
  turnL: 'Girar a la izquierda|Turn left|Tourner à gauche|Girar à esquerda|Повернуть влево|Xoay trái|左に回す|Nach links drehen|Ruota a sinistra',
  turnR: 'Girar a la derecha|Turn right|Tourner à droite|Girar à direita|Повернуть вправо|Xoay phải|右に回す|Nach rechts drehen|Ruota a destra',
  flip: 'Espejo|Flip|Miroir|Espelhar|Отразить|Lật|反転|Spiegeln|Specchia',
  front: 'Al frente|Bring forward|Avancer|Para frente|Вперёд|Lên trước|前へ|Nach vorn|Porta avanti',
  back: 'Hacia atrás|Send back|Reculer|Para trás|Назад|Ra sau|後ろへ|Nach hinten|Porta indietro',
  remove: 'Quitar|Remove|Retirer|Remover|Убрать|Xoá|削除|Entfernen|Rimuovi',
  removeSure: '¿Quitar? Toca otra vez|Remove? Tap again|Retirer ? Touche encore|Remover? Toque de novo|Убрать? Нажми ещё раз|Xoá? Chạm lần nữa|削除する？もう一度タップ|Entfernen? Nochmal tippen|Rimuovere? Tocca ancora',
  prev: 'Pieza anterior|Previous piece|Pièce précédente|Peça anterior|Предыдущий|Món trước|前のもの|Vorheriges Teil|Pezzo precedente',
  next: 'Pieza siguiente|Next piece|Pièce suivante|Próxima peça|Следующий|Món sau|次のもの|Nächstes Teil|Pezzo successivo',
  reset: 'Volver al cuarto de inicio|Back to the starting room|Revenir à la chambre de départ|Voltar ao quarto inicial|Вернуть начальную комнату|Về phòng ban đầu|最初の部屋に戻す|Zurück zum Startzimmer|Torna alla stanza iniziale',
  resetSure: '¿Seguro? Toca otra vez|Sure? Tap again|Sûr ? Touche encore|Certeza? Toque de novo|Точно? Нажми ещё раз|Chắc chứ? Chạm lần nữa|本当に？もう一度タップ|Sicher? Nochmal tippen|Sicuro? Tocca ancora',
  full: 'El cuarto está lleno ({n} cosas). Quita una para poner otra.|The room is full ({n} things). Remove one to add another.|La chambre est pleine ({n} éléments). Retire-en un pour en ajouter un autre.|O quarto está cheio ({n} coisas). Remova uma para pôr outra.|Комната заполнена ({n} предметов). Убери один, чтобы добавить другой.|Phòng đã đầy ({n} món). Xoá một món để thêm món khác.|部屋がいっぱいだよ（{n}個）。ひとつ削除してから追加してね。|Das Zimmer ist voll ({n} Dinge). Entferne eins, um ein anderes hinzuzufügen.|La stanza è piena ({n} cose). Rimuovine una per aggiungerne un’altra.',
  removedMsg: 'Quitado: {x}.|Removed: {x}.|Retiré : {x}.|Removido: {x}.|Убрано: {x}.|Đã xoá: {x}.|削除したよ：{x}。|Entfernt: {x}.|Rimosso: {x}.',
  resetMsg: 'Listo, el cuarto volvió al inicio.|Done, the room is back to the start.|C’est fait, la chambre est revenue au départ.|Pronto, o quarto voltou ao início.|Готово, комната вернулась к началу.|Xong, phòng đã về ban đầu.|最初の状態に戻したよ。|Erledigt, das Zimmer ist wieder am Anfang.|Fatto, la stanza è tornata all’inizio.',
  selected: 'Elegido: {x}.|Selected: {x}.|Choisi : {x}.|Escolhido: {x}.|Выбрано: {x}.|Đã chọn: {x}.|選択中：{x}。|Ausgewählt: {x}.|Selezionato: {x}.',
  artSoon: 'Hay piezas que aparecen cuando llegan sus dibujos nuevos.|Some pieces appear when their new drawings arrive.|Certaines pièces apparaissent quand leurs nouveaux dessins arrivent.|Algumas peças aparecem quando chegam os desenhos novos.|Некоторые предметы появятся, когда придут новые рисунки.|Một số món sẽ xuất hiện khi có hình vẽ mới.|新しい絵が届くと出てくるものもあるよ。|Manche Teile erscheinen, wenn ihre neuen Zeichnungen da sind.|Alcuni pezzi compaiono quando arrivano i nuovi disegni.',
}).map(([k, v]) => [k, row(v)[lang]]));
const ONE_DAY = { 'días': 'día', 'dias': 'dia', 'days': 'day', 'jours': 'jour', 'Tagen': 'Tag', 'giorni': 'giorno' };
const oneDay = (s) => s.replace(/\b1 (días|dias|days|jours|Tagen|giorni)\b/g, (_, w) => `1 ${ONE_DAY[w]}`);
const fill = (t, o) => oneDay(t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? ''));
const $ = (s) => document.querySelector(s);
const POSE = (p) => `../capri/assets/capri/poses/pose-${p}.png`;
const ART = '../capri/assets/capri/room/';
const W = 1080;
const H = 1920;

document.documentElement.lang = lang;
document.title = T.title;
$('#title').textContent = T.title;
$('#kicker').textContent = T.kicker;
$('#intro').textContent = T.intro;
$('#how').textContent = T.how;
$('#disclaimer').textContent = T.disclaimer;
$('#back').setAttribute('aria-label', T.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
$('#daysTitle').textContent = T.daysTitle;
$('#decorTitle').textContent = T.decor;
$('#weatherTitle').textContent = T.weatherTitle;
$('#weatherText').textContent = T.weatherText;
$('#weatherBtn').textContent = T.weatherBtn;
$('#weatherNote').textContent = T.weatherNote;
$('#footer').textContent = T.footer;
$('#resetBtn').textContent = T.reset;
$('#tools').setAttribute('aria-label', T.edit);
const TOOLS = { smaller: '−', bigger: '+', turnL: '↺', turnR: '↻', flip: '⇋', front: '▲', back: '▼', prev: '‹', next: '›', remove: '✕' };
for (const [k, glyph] of Object.entries(TOOLS)) {
  const b = $(`#t-${k}`);
  b.textContent = glyph;
  b.setAttribute('aria-label', T[k]);
  b.title = T[k];
}

const days = () => daysTogether(loadBook(), Date.now());
let notice;
const say = (t) => { $('#notice').textContent = t; clearTimeout(notice); notice = setTimeout(() => { $('#notice').textContent = ''; }, 4000); };
const skyKind = (state) => (state.weatherOn && state.last && Date.now() - state.last.at < WEATHER_STALE ? state.last.kind : null);

let art = new Set(); // the ids whose drawing exists (room/index.json lists them)
let editing = false;
let selected = '';
let armed = '';
let armTimer;
const state = () => loadState();
const nameOf2 = (it) => (it.custom ? (it.name?.[lang] || it.name?.en || Object.values(it.name || {})[0] || it.id) : nameOf(it.id, lang));
// (her room poses, when drawn, take turns with the ones she already had: by the hour)
const poseFor = (scene) => { const c = poseChoice(scene, art, new Date().getHours()); return c.file ? `${ART}${c.file}.png` : POSE(c.old); };
const pics = new Map(); // id → picture of the decorations of the community
const decorSrc = (id) => {
  try { const u = bridge?.decorPicture?.(id); if (typeof u === 'string' && u.startsWith('data:image/png')) return u; } catch { /* the url one */ }
  return new URL(`/decor/${encodeURIComponent(id)}.png`, location.href).href;
};
const srcOf = (it) => (it.custom ? (pics.get(it.id) || (it.store ? decorSrc(it.id) : it.src)) : `${ART}${it.file}.png`);
/** What the person has from the community store goes into the room's list (null when this build has no store). */
function readDecor() {
  try { const l = JSON.parse(bridge?.decorList?.() || 'null'); return Array.isArray(l) ? l : null; } catch { return null; }
}
function syncDecor() {
  const list = readDecor();
  if (!list) return false;
  const s = loadState();
  const n = syncStore(s, list);
  if (n !== s) saveState(n);
  return n !== s;
}

async function loadArt() {
  try {
    const res = await fetch(`${ART}index.json`);
    if (!res.ok) return;
    const files = new Set((await res.json())?.files || []);
    art = new Set([...ITEMS.filter((i) => files.has(i.file)).map((i) => i.id), ...[...files].filter((f) => f.startsWith('pose-room-')).map((f) => `pose:${f}`), ...['day', 'dusk', 'night'].filter((p) => files.has(`room-${p}`)).map((p) => `bg-${p}`)]);
  } catch { /* no drawings yet: the shapes are drawn */ }
}

function drawStage() {
  const st = state();
  const sky = skyKind(st);
  const scene = sceneFor(new Date(), sky ? { sky } : null);
  if (selected && !st.pieces.some((p) => p.u === selected)) selected = '';
  const prank = !editing && getPrank(); // (1.18) a friend's raid won: messed up on screen only, for a few minutes
  $('#stage').innerHTML = (prank ? (svg) => prankTag(svg, prank.name) : (svg) => svg)(drawRoom(prank ? prankDraw(st) : st, scene, { art, src: srcOf, bgSrc: (ph) => `${ART}room-${ph}.png`, poseSrc: poseFor(scene), selected: editing ? selected : '', label: doingLine(scene.what, lang) }));
  $('#doing').textContent = '';
  const b = document.createElement('b');
  b.textContent = T.now;
  $('#doing').append(b, document.createTextNode(doingLine(scene.what, lang)));
  const cur = st.pieces.find((p) => p.u === selected);
  const on = Boolean(editing && cur);
  for (const k of Object.keys(TOOLS)) $(`#t-${k}`).disabled = !editing || (!on && k !== 'prev' && k !== 'next');
  $('#t-remove').textContent = armed === 'remove' ? '?' : TOOLS.remove;
  $('#hint').textContent = !editing ? '' : (cur ? fill(T.selected, { x: nameOf2(catalogOf(st).get(cur.id)) }) + ' ' + T.hintEdit : T.hintEdit);
  $('#skyNow').textContent = sky ? fill(T.skyNow, { s: T[`sky_${sky}`] || T.sky_clear }) : '';
}

const openGroups = new Set();
function renderPicker() {
  const d = days();
  const st = state();
  $('#daysNum').textContent = String(d);
  $('#rankLine').textContent = fill(T.daysLine, { n: d, r: rankName(rankOf(d), lang) });
  const next = nextUnlock(d);
  $('#nextLine').textContent = next ? fill(T.nextLine, { x: nameOf(next.id, lang), d: next.inDays }) : T.allLine;
  $('#barFill').style.width = `${Math.round((unlocked(d).length / ITEMS.length) * 100)}%`;
  const host = $('#slots');
  host.textContent = '';
  const cat = catalogOf(st);
  let hidden = 0;
  for (const group of [...GROUPS, 'custom']) {
    const list = group === 'custom' ? [...cat.values()].filter((i) => i.custom) : itemsIn(group);
    const shown = list.filter((it) => available(it, art));
    hidden += list.length - shown.length;
    if (!shown.length) continue;
    const sec = document.createElement('details');
    sec.className = 'slot';
    sec.dataset.group = group;
    sec.open = openGroups.size ? openGroups.has(group) : group === (GROUPS[0] || group);
    sec.addEventListener('toggle', () => { if (sec.open) openGroups.add(group); else openGroups.delete(group); });
    const tag = document.createElement('summary');
    tag.className = 'tag';
    tag.textContent = `${slotName(group, lang)} · ${shown.length}`;
    const box = document.createElement('div');
    box.className = 'choices';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', slotName(group, lang));
    for (const it of shown) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      const locked = it.days > unlockDays(d); // (betas: everything open)
      if (it.kind === 'view') btn.setAttribute('aria-pressed', String(st.view === it.id));
      btn.innerHTML = drawThing(it, { art, src: srcOf });
      const label = document.createElement('span');
      label.className = 'txt';
      label.textContent = nameOf2(it);
      btn.append(label);
      if (locked) {
        btn.setAttribute('aria-disabled', 'true');
        btn.style.opacity = '.55';
        const sm = document.createElement('small');
        sm.textContent = fill(T.lockedDay, { n: it.days });
        label.append(sm);
      }
      btn.addEventListener('click', () => choose(it));
      box.append(btn);
    }
    sec.append(tag, box);
    host.append(sec);
  }
  $('#artSoon').textContent = hidden ? T.artSoon : '';
  const on = st.weatherOn;
  $('#weatherBtn').setAttribute('aria-pressed', String(on));
  $('#weatherState').textContent = on ? T.on : T.off;
  $('#editBtn').textContent = editing ? T.editDone : T.edit;
  $('#editBtn').setAttribute('aria-pressed', String(editing));
  $('#tools').hidden = !editing;
  $('#stage').classList.toggle('editing', editing);
  document.body.classList.toggle('editing', editing);
  $('#addBtn').hidden = !editing;
}
const render = () => { renderPicker(); drawStage(); };

function choose(it) {
  const cur = state();
  const d = days();
  if (it.days > unlockDays(d)) { say(fill(T.lockedMsg, { n: it.days })); return; }
  if (it.kind === 'view') {
    const r = setView(cur, it.id, unlockDays(d));
    if (r.error) return;
    saveState(r.state);
    say(fill(T.placedMsg, { x: nameOf2(it) }));
    render();
    return;
  }
  const r = addPiece(cur, it.id, unlockDays(d));
  if (r.error === 'full') { say(fill(T.full, { n: MAX_PIECES })); return; }
  if (r.error) return;
  saveState(r.state);
  editing = true; // (putting something in the room is editing it: it is selected so you can place it right away)
  selected = r.piece.u;
  say(fill(T.placedMsg, { x: nameOf2(it) }));
  sheetOpen(false);
  render();
}

function change(fn) {
  if (!selected) return;
  const r = fn(state());
  if (r?.state) { saveState(r.state); drawStage(); }
}
const BTN = {
  smaller: () => change((s) => updatePiece(s, selected, { s: s.pieces.find((p) => p.u === selected).s / 1.12 })),
  bigger: () => change((s) => updatePiece(s, selected, { s: s.pieces.find((p) => p.u === selected).s * 1.12 })),
  turnL: () => change((s) => updatePiece(s, selected, { r: s.pieces.find((p) => p.u === selected).r - 15 })),
  turnR: () => change((s) => updatePiece(s, selected, { r: s.pieces.find((p) => p.u === selected).r + 15 })),
  flip: () => change((s) => updatePiece(s, selected, { f: !s.pieces.find((p) => p.u === selected).f })),
  front: () => change((s) => layer(s, selected, 1)),
  back: () => change((s) => layer(s, selected, -1)),
};
for (const [k, fn] of Object.entries(BTN)) $(`#t-${k}`).addEventListener('click', fn);
const cycle = (dir) => {
  const list = state().pieces;
  if (!list.length) return;
  const k = list.findIndex((p) => p.u === selected);
  selected = list[(k + dir + list.length) % list.length].u;
  drawStage();
};
$('#t-prev').addEventListener('click', () => cycle(-1));
$('#t-next').addEventListener('click', () => cycle(1));
function arm(what, run) {
  if (armed === what) { clearTimeout(armTimer); armed = ''; run(); return; }
  armed = what;
  clearTimeout(armTimer);
  armTimer = setTimeout(() => { armed = ''; drawStage(); $('#resetBtn').textContent = T.reset; }, 4000);
  drawStage();
  if (what === 'reset') $('#resetBtn').textContent = T.resetSure;
  else say(T.removeSure);
}
$('#t-remove').addEventListener('click', () => {
  if (!selected) return;
  arm('remove', () => {
    const st = state();
    const p = st.pieces.find((q) => q.u === selected);
    const it = p && catalogOf(st).get(p.id);
    saveState(removePiece(st, selected));
    selected = '';
    say(fill(T.removedMsg, { x: it ? nameOf2(it) : '' }));
    drawStage();
  });
});
$('#resetBtn').addEventListener('click', () => arm('reset', () => {
  saveState(resetRoom(state()));
  selected = '';
  $('#resetBtn').textContent = T.reset;
  say(T.resetMsg);
  render();
}));
const dockEl = $('#dock');
const fitDock = () => document.documentElement.style.setProperty('--dock', `${dockEl.offsetHeight}px`);
new ResizeObserver(fitDock).observe(dockEl);
fitDock();
$('#addBtn').textContent = T.add;
const sheet = $('#sheet');
function sheetOpen(on, toSlots) {
  sheet.hidden = !on;
  $('#moreBtn').textContent = on ? T.close : T.more;
  $('#moreBtn').setAttribute('aria-expanded', String(on));
  if (on) { sheet.scrollTop = 0; if (toSlots) $('#decorTitle').scrollIntoView?.({ block: 'start' }); }
}
$('#moreBtn').textContent = T.more;
$('#moreBtn').addEventListener('click', () => sheetOpen(sheet.hidden, false));
$('#addBtn').addEventListener('click', () => { if (!editing) { editing = true; render(); } sheetOpen(true, true); });
$('#editBtn').addEventListener('click', () => {
  editing = !editing;
  if (!editing) selected = '';
  render();
  sheetOpen(false);
});

// moving a piece: the drag changes its picture as it goes and is kept when the finger lifts
const stageEl = $('#stage');
let drag = null;
stageEl.addEventListener('pointerdown', (e) => {
  if (!editing) return;
  const g = e.target.closest?.('.piece');
  const u = g?.dataset.u || '';
  if (u !== selected) { selected = u; drawStage(); }
  if (!u) return;
  // the room keeps its 9:16 shape inside the screen: the pieces' fractions are of that drawing, not of the whole screen
  const sv = stageEl.querySelector('svg').getBoundingClientRect();
  const k = Math.min(sv.width / 1080, sv.height / 1920);
  const rect = { left: sv.left + (sv.width - 1080 * k) / 2, top: sv.top + (sv.height - 1920 * k) / 2, width: 1080 * k, height: 1920 * k };
  const p = state().pieces.find((q) => q.u === u);
  drag = { u, rect, dx: p.x - (e.clientX - rect.left) / rect.width, dy: p.y - (e.clientY - rect.top) / rect.height, x: p.x, y: p.y, moved: false };
  try { stageEl.setPointerCapture(e.pointerId); } catch { /* no capture here */ }
  e.preventDefault();
});
stageEl.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.x = Math.min(1, Math.max(0, drag.dx + (e.clientX - drag.rect.left) / drag.rect.width));
  drag.y = Math.min(1, Math.max(0, drag.dy + (e.clientY - drag.rect.top) / drag.rect.height));
  drag.moved = true;
  const g = stageEl.querySelector(`.piece[data-u="${drag.u}"]`);
  const p = state().pieces.find((q) => q.u === drag.u);
  if (g && p) g.setAttribute('transform', pieceTransform({ ...p, x: drag.x, y: drag.y }));
});
const endDrag = () => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.moved) return;
  const r = updatePiece(state(), d.u, { x: d.x, y: d.y });
  if (r.state) saveState(r.state);
  drawStage();
};
stageEl.addEventListener('pointerup', endDrag);
stageEl.addEventListener('pointercancel', endDrag);
stageEl.addEventListener('keydown', (e) => {
  if (!editing || !selected) return;
  const step = e.shiftKey ? 0.05 : 0.01;
  const map = { ArrowLeft: { x: -step }, ArrowRight: { x: step }, ArrowUp: { y: -step }, ArrowDown: { y: step } };
  if (e.key === 'Delete' || e.key === 'Backspace') { $('#t-remove').click(); e.preventDefault(); return; }
  if (e.key === '+' || e.key === '=') { BTN.bigger(); e.preventDefault(); return; }
  if (e.key === '-') { BTN.smaller(); e.preventDefault(); return; }
  const d = map[e.key];
  if (!d) return;
  e.preventDefault();
  change((s) => { const p = s.pieces.find((q) => q.u === selected); return updatePiece(s, selected, { x: p.x + (d.x || 0), y: p.y + (d.y || 0) }); });
});

$('#weatherBtn').addEventListener('click', () => {
  const s = loadState();
  saveState({ ...s, weatherOn: !s.weatherOn, asked: true, last: null });
  render();
});

// what the days opened is now shown to her too: seeing the room counts as seeing it (no second heads-up for the same things)
saveState(markSeen(loadState(), newlyUnlocked(days(), loadState().seen)));
syncDecor();
if (bridge?.openPage) {
  $('#communityBtn').hidden = false;
  $('#communityBtn').textContent = T.community;
  $('#communityBtn').addEventListener('click', () => bridge.openPage('decor'));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && syncDecor()) render(); });
render();
loadArt().then(render);
setInterval(() => { if (!document.hidden && !drag && !editing) render(); }, 60000);
