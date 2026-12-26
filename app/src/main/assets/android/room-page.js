// (1.18) Her room (room.html): what she is doing now, what you are to each other, what you can put in her room (what the days
// together have opened), and the switch for her to dress and look out the window for the weather. All on this phone
// (localStorage capri.room); the weather asks a free service only when you turn it on (room.js does the asking).
import { loadBook } from './moments.js';
import { daysTogether } from './moments-core.js';
import { loadState, saveState } from './room.js';
import { SLOTS, ITEMS, itemsIn, place, rankOf, nextUnlock, sceneFor, unlocked, newlyUnlocked, markSeen, WEATHER_STALE } from './room-core.js';
import { nameOf, slotName, rankName, doingLine } from './room-words.js';
import { drawRoom, drawThing } from './room-art.js';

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
}).map(([k, v]) => [k, row(v)[lang]]));
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const $ = (s) => document.querySelector(s);
const POSE = (p) => `../capri/assets/capri/poses/pose-${p}.png`;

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

const days = () => daysTogether(loadBook(), Date.now());
let notice;
const say = (t) => { $('#notice').textContent = t; clearTimeout(notice); notice = setTimeout(() => { $('#notice').textContent = ''; }, 4000); };

function skyKind(state) {
  return state.weatherOn && state.last && Date.now() - state.last.at < WEATHER_STALE ? state.last.kind : null;
}

function render() {
  const d = days();
  const state = loadState();
  const sky = skyKind(state);
  const scene = sceneFor(new Date(), sky ? { sky } : null);
  $('#stage').innerHTML = drawRoom(state.placed, scene, { poseSrc: POSE(scene.pose), label: doingLine(scene.what, lang) });
  $('#doing').innerHTML = '';
  const b = document.createElement('b');
  b.textContent = T.now;
  $('#doing').append(b, document.createTextNode(doingLine(scene.what, lang)));
  $('#daysNum').textContent = String(d);
  $('#rankLine').textContent = fill(T.daysLine, { n: d, r: rankName(rankOf(d), lang) });
  const next = nextUnlock(d);
  $('#nextLine').textContent = next ? fill(T.nextLine, { x: nameOf(next.id, lang), d: next.inDays }) : T.allLine;
  const open = unlocked(d).length;
  $('#barFill').style.width = `${Math.round((open / ITEMS.length) * 100)}%`;
  // the pickers: one section per place
  const host = $('#slots');
  host.textContent = '';
  for (const slot of SLOTS) {
    const sec = document.createElement('div');
    sec.className = 'slot';
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = slotName(slot, lang);
    const box = document.createElement('div');
    box.className = 'choices';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', slotName(slot, lang));
    for (const it of itemsIn(slot)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      const locked = it.days > d;
      btn.setAttribute('aria-pressed', String(state.placed[slot] === it.id));
      btn.innerHTML = drawThing(it.id);
      const label = document.createElement('span');
      label.textContent = nameOf(it.id, lang);
      btn.append(label);
      if (locked) {
        btn.setAttribute('aria-disabled', 'true');
        btn.style.opacity = '.55';
        const s = document.createElement('small');
        s.textContent = fill(T.lockedDay, { n: it.days });
        btn.append(s);
      }
      btn.addEventListener('click', () => {
        const r = place(loadState(), it.id, days());
        if (r.error) { say(fill(T.lockedMsg, { n: it.days })); return; }
        saveState(r.state);
        say(fill(T.placedMsg, { x: nameOf(it.id, lang) }));
        render();
        $('#slots').querySelectorAll('button')[ITEMS.findIndex((x) => x.id === it.id)]?.focus?.();
      });
      box.append(btn);
    }
    sec.append(tag, box);
    host.append(sec);
  }
  const on = state.weatherOn;
  $('#weatherBtn').setAttribute('aria-pressed', String(on));
  $('#weatherState').textContent = on ? T.on : T.off;
  $('#skyNow').textContent = sky ? fill(T.skyNow, { s: T[`sky_${sky}`] || T.sky_clear }) : '';
}

$('#weatherBtn').addEventListener('click', () => {
  const s = loadState();
  saveState({ ...s, weatherOn: !s.weatherOn, asked: true, last: null });
  render();
});

// what the days opened is now shown to her too: seeing the room counts as seeing it (no second heads-up for the same things)
saveState(markSeen(loadState(), newlyUnlocked(days(), loadState().seen)));
render();
setInterval(() => { if (!document.hidden) render(); }, 60000);
