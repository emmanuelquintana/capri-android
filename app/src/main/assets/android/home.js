// Her house (1.14.0, Emma: "apaga las luces", "conexión a Alexa o Google Home"): what you say out loud or write to her
// about the lights, a fan, the AC, the TV, the blinds, a plug or a scene turns into a call to Home Assistant, which
// is how Alexa, Google Home, Hue, IKEA, Tuya, Xiaomi, Matter… all end up in one place she can talk to (Alexa and
// Google don't give apps a way in, Home Assistant does, and it can also be reached from outside with Nabu Casa).
// The address and the token are set in Ajustes › Casa inteligente and live on the phone (HomeAssistant.kt), sealed;
// here is only what to ask for. home-core.js understands the sentence and picks the devices (also tested in Node).

import { call, on } from './native.js';
import { parse, choose, plan, vet, HA_DOMAINS } from './home-core.js';

const SYSTEM = ['light', 'switch', 'input_boolean', 'fan', 'climate', 'cover', 'media_player', 'scene', 'script'];
const CACHE_MS = 4 * 60 * 1000;
const TAG = /\[\[\s*home\s*:\s*(\{[\s\S]*?\})\s*\]\]/i;

const T = {
  es: {
    setup: 'Para encender y apagar cosas de tu casa conéctame a Home Assistant: Ajustes › Casa inteligente. Con él funcionan tus focos, Alexa, Google Home y más.',
    down: 'No pude hablar con tu casa. Revisa que Home Assistant esté prendido y la dirección en Ajustes › Casa inteligente.',
    badToken: 'Home Assistant no aceptó mi llave. Crea otra en tu perfil de Home Assistant y pégala en Ajustes › Casa inteligente.',
    none: 'No encuentro {kind} en tu casa.', which: '¿Cuál? Tengo: {list}.',
    failed: 'Home Assistant no pudo hacerlo con {what}.',
    kinds: { light: 'luces', fan: 'ventiladores', ac: 'aire o calefacción', tv: 'televisiones', cover: 'persianas', plug: 'enchufes', scene: 'esa escena' },
    all: 'todas las luces', allOf: 'todo ({n})',
    on: 'Listo, encendí {what}.', off: 'Listo, apagué {what}.', set: 'Listo, ajusté {what}{detail}.', up: 'Listo, subí {what}.', down: 'Listo, bajé {what}.',
    open: 'Listo, abrí {what}.', close: 'Listo, cerré {what}.', scene: 'Listo, activé {what}.',
    states: { on: 'encendido', off: 'apagado', open: 'abierto', closed: 'cerrado', opening: 'abriéndose', closing: 'cerrándose', playing: 'encendido', idle: 'encendido', paused: 'encendido', standby: 'apagado', unavailable: 'sin conexión', cool: 'enfriando', heat: 'calentando', heat_cool: 'encendido', auto: 'encendido', dry: 'encendido', fan_only: 'solo ventilador', unknown: 'sin datos' },
    temp: ' a {n}°', pct: ' al {n} %', color: ' de color {c}',
    colors: { red: 'rojo', blue: 'azul', green: 'verde', yellow: 'amarillo', orange: 'naranja', purple: 'morado', pink: 'rosa', cyan: 'cian' },
    brain: 'Puedes controlar la casa del usuario (Home Assistant). Solo si te pide encender, apagar o ajustar algo de la casa, termina tu respuesta con UNA etiqueta: [[home: {"service":"light.turn_off","entity_id":"light.sala","data":{}}]] (data opcional: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Usa solo estos entity_id exactos: {list}. Nunca digas que ya está hecho antes de la etiqueta; cualquier otro caso, sin etiqueta.',
  },
  en: {
    setup: 'To switch things on and off at home, connect me to Home Assistant: Settings › Smart home. With it your lights, Alexa, Google Home and more work.',
    down: 'I couldn\'t reach your home. Check that Home Assistant is on and the address in Settings › Smart home.',
    badToken: 'Home Assistant didn\'t accept my key. Make a new one in your Home Assistant profile and paste it in Settings › Smart home.',
    none: 'I can\'t find any {kind} in your home.', which: 'Which one? I have: {list}.',
    failed: 'Home Assistant couldn\'t do that with {what}.',
    kinds: { light: 'lights', fan: 'fans', ac: 'AC or heating', tv: 'TVs', cover: 'blinds', plug: 'plugs', scene: 'that scene' },
    all: 'all the lights', allOf: 'everything ({n})',
    on: 'Done, {what} on.', off: 'Done, {what} off.', set: 'Done, I set {what}{detail}.', up: 'Done, turned {what} up.', down: 'Done, turned {what} down.',
    open: 'Done, opened {what}.', close: 'Done, closed {what}.', scene: 'Done, {what} is on.',
    states: { on: 'on', off: 'off', open: 'open', closed: 'closed', opening: 'opening', closing: 'closing', playing: 'on', idle: 'on', paused: 'on', standby: 'off', unavailable: 'offline', cool: 'cooling', heat: 'heating', heat_cool: 'on', auto: 'on', dry: 'on', fan_only: 'fan only', unknown: 'unknown' },
    temp: ' to {n}°', pct: ' to {n}%', color: ' to {c}',
    colors: { red: 'red', blue: 'blue', green: 'green', yellow: 'yellow', orange: 'orange', purple: 'purple', pink: 'pink', cyan: 'cyan' },
    brain: 'You can control the user\'s home (Home Assistant). Only when they ask you to turn something on, off or adjust it, end your answer with ONE tag: [[home: {"service":"light.turn_off","entity_id":"light.living_room","data":{}}]] (data optional: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Use only these exact entity_id values: {list}. Never say it is already done before the tag; any other time, no tag.',
  },
  fr: {
    setup: 'Pour allumer et éteindre des choses chez toi, connecte-moi à Home Assistant : Réglages › Maison connectée. Avec lui, tes lampes, Alexa, Google Home et plus marchent.',
    down: 'Je n\'ai pas pu joindre ta maison. Vérifie que Home Assistant est allumé et l\'adresse dans Réglages › Maison connectée.',
    badToken: 'Home Assistant n\'a pas accepté ma clé. Crée-en une autre dans ton profil Home Assistant et colle-la dans Réglages › Maison connectée.',
    none: 'Je ne trouve pas de {kind} chez toi.', which: 'Laquelle ? J\'ai : {list}.',
    failed: 'Home Assistant n\'a pas pu le faire avec {what}.',
    kinds: { light: 'lumières', fan: 'ventilateurs', ac: 'clim ou chauffage', tv: 'télés', cover: 'volets', plug: 'prises', scene: 'cette scène' },
    all: 'toutes les lumières', allOf: 'tout ({n})',
    on: 'C\'est fait, j\'ai allumé {what}.', off: 'C\'est fait, j\'ai éteint {what}.', set: 'C\'est fait, j\'ai réglé {what}{detail}.', up: 'C\'est fait, j\'ai augmenté {what}.', down: 'C\'est fait, j\'ai baissé {what}.',
    open: 'C\'est fait, j\'ai ouvert {what}.', close: 'C\'est fait, j\'ai fermé {what}.', scene: 'C\'est fait, j\'ai activé {what}.',
    states: { on: 'allumé', off: 'éteint', open: 'ouvert', closed: 'fermé', opening: 'en ouverture', closing: 'en fermeture', playing: 'allumé', idle: 'allumé', paused: 'allumé', standby: 'éteint', unavailable: 'hors ligne', cool: 'en refroidissement', heat: 'en chauffe', heat_cool: 'allumé', auto: 'allumé', dry: 'allumé', fan_only: 'ventilation seule', unknown: 'inconnu' },
    temp: ' à {n}°', pct: ' à {n} %', color: ' en {c}',
    colors: { red: 'rouge', blue: 'bleu', green: 'vert', yellow: 'jaune', orange: 'orange', purple: 'violet', pink: 'rose', cyan: 'cyan' },
    brain: 'Tu peux contrôler la maison de l\'utilisateur (Home Assistant). Seulement s\'il te demande d\'allumer, d\'éteindre ou de régler quelque chose, termine ta réponse par UNE étiquette : [[home: {"service":"light.turn_off","entity_id":"light.salon","data":{}}]] (data facultatif : brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Utilise seulement ces entity_id exacts : {list}. Ne dis jamais que c\'est déjà fait avant l\'étiquette ; sinon, pas d\'étiquette.',
  },
  pt: {
    setup: 'Para ligar e desligar coisas da sua casa, me conecte ao Home Assistant: Ajustes › Casa inteligente. Com ele funcionam suas lâmpadas, Alexa, Google Home e mais.',
    down: 'Não consegui falar com a sua casa. Veja se o Home Assistant está ligado e o endereço em Ajustes › Casa inteligente.',
    badToken: 'O Home Assistant não aceitou minha chave. Crie outra no seu perfil do Home Assistant e cole em Ajustes › Casa inteligente.',
    none: 'Não encontro {kind} na sua casa.', which: 'Qual? Tenho: {list}.',
    failed: 'O Home Assistant não conseguiu fazer isso com {what}.',
    kinds: { light: 'luzes', fan: 'ventiladores', ac: 'ar ou aquecimento', tv: 'TVs', cover: 'persianas', plug: 'tomadas', scene: 'essa cena' },
    all: 'todas as luzes', allOf: 'tudo ({n})',
    on: 'Pronto, liguei {what}.', off: 'Pronto, desliguei {what}.', set: 'Pronto, ajustei {what}{detail}.', up: 'Pronto, aumentei {what}.', down: 'Pronto, diminuí {what}.',
    open: 'Pronto, abri {what}.', close: 'Pronto, fechei {what}.', scene: 'Pronto, ativei {what}.',
    states: { on: 'ligado', off: 'desligado', open: 'aberto', closed: 'fechado', opening: 'abrindo', closing: 'fechando', playing: 'ligado', idle: 'ligado', paused: 'ligado', standby: 'desligado', unavailable: 'sem conexão', cool: 'resfriando', heat: 'aquecendo', heat_cool: 'ligado', auto: 'ligado', dry: 'ligado', fan_only: 'só ventilador', unknown: 'sem dados' },
    temp: ' em {n}°', pct: ' em {n}%', color: ' para {c}',
    colors: { red: 'vermelho', blue: 'azul', green: 'verde', yellow: 'amarelo', orange: 'laranja', purple: 'roxo', pink: 'rosa', cyan: 'ciano' },
    brain: 'Você pode controlar a casa do usuário (Home Assistant). Só se ele pedir para ligar, desligar ou ajustar algo, termine sua resposta com UMA etiqueta: [[home: {"service":"light.turn_off","entity_id":"light.sala","data":{}}]] (data opcional: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Use só estes entity_id exatos: {list}. Nunca diga que já está feito antes da etiqueta; nos outros casos, sem etiqueta.',
  },
  ru: {
    setup: 'Чтобы включать и выключать вещи дома, подключи меня к Home Assistant: Настройки › Умный дом. С ним работают лампы, Alexa, Google Home и другое.',
    down: 'Не смогла достучаться до дома. Проверь, что Home Assistant включён, и адрес в Настройки › Умный дом.',
    badToken: 'Home Assistant не принял мой ключ. Создай новый в профиле Home Assistant и вставь в Настройки › Умный дом.',
    none: 'Не нахожу у тебя дома: {kind}.', which: 'Какой? У меня есть: {list}.',
    failed: 'Home Assistant не смог это сделать: {what}.',
    kinds: { light: 'свет', fan: 'вентиляторы', ac: 'кондиционер или отопление', tv: 'телевизоры', cover: 'шторы', plug: 'розетки', scene: 'такую сцену' },
    all: 'весь свет', allOf: 'всё ({n})',
    on: 'Готово, включила: {what}.', off: 'Готово, выключила: {what}.', set: 'Готово, настроила: {what}{detail}.', up: 'Готово, прибавила: {what}.', down: 'Готово, убавила: {what}.',
    open: 'Готово, открыла: {what}.', close: 'Готово, закрыла: {what}.', scene: 'Готово, включила сцену: {what}.',
    states: { on: 'включено', off: 'выключено', open: 'открыто', closed: 'закрыто', opening: 'открывается', closing: 'закрывается', playing: 'включено', idle: 'включено', paused: 'включено', standby: 'выключено', unavailable: 'не в сети', cool: 'охлаждает', heat: 'греет', heat_cool: 'включено', auto: 'включено', dry: 'включено', fan_only: 'только вентилятор', unknown: 'нет данных' },
    temp: ' на {n}°', pct: ' на {n} %', color: ', цвет: {c}',
    colors: { red: 'красный', blue: 'синий', green: 'зелёный', yellow: 'жёлтый', orange: 'оранжевый', purple: 'фиолетовый', pink: 'розовый', cyan: 'голубой' },
    brain: 'Ты можешь управлять домом пользователя (Home Assistant). Только если он просит включить, выключить или настроить что-то, закончи ответ ОДНИМ тегом: [[home: {"service":"light.turn_off","entity_id":"light.living_room","data":{}}]] (data необязательно: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Используй только эти точные entity_id: {list}. Никогда не говори, что уже сделано, до тега; в остальных случаях без тега.',
  },
  vi: {
    setup: 'Để bật tắt đồ trong nhà, hãy kết nối mình với Home Assistant: Cài đặt › Nhà thông minh. Nhờ nó, đèn, Alexa, Google Home và nhiều thứ khác hoạt động.',
    down: 'Mình không liên lạc được với nhà bạn. Kiểm tra Home Assistant đã bật chưa và địa chỉ trong Cài đặt › Nhà thông minh.',
    badToken: 'Home Assistant không nhận khóa của mình. Tạo khóa mới trong hồ sơ Home Assistant rồi dán vào Cài đặt › Nhà thông minh.',
    none: 'Mình không thấy {kind} trong nhà bạn.', which: 'Cái nào? Mình có: {list}.',
    failed: 'Home Assistant không làm được với {what}.',
    kinds: { light: 'đèn', fan: 'quạt', ac: 'điều hòa hoặc máy sưởi', tv: 'tivi', cover: 'rèm', plug: 'ổ cắm', scene: 'cảnh đó' },
    all: 'tất cả đèn', allOf: 'tất cả ({n})',
    on: 'Xong, mình đã bật {what}.', off: 'Xong, mình đã tắt {what}.', set: 'Xong, mình đã chỉnh {what}{detail}.', up: 'Xong, mình đã tăng {what}.', down: 'Xong, mình đã giảm {what}.',
    open: 'Xong, mình đã mở {what}.', close: 'Xong, mình đã đóng {what}.', scene: 'Xong, mình đã bật cảnh {what}.',
    states: { on: 'đang bật', off: 'đang tắt', open: 'đang mở', closed: 'đang đóng', opening: 'đang mở', closing: 'đang đóng', playing: 'đang bật', idle: 'đang bật', paused: 'đang bật', standby: 'đang tắt', unavailable: 'mất kết nối', cool: 'đang làm mát', heat: 'đang sưởi', heat_cool: 'đang bật', auto: 'đang bật', dry: 'đang bật', fan_only: 'chỉ quạt', unknown: 'không rõ' },
    temp: ' ở {n}°', pct: ' ở {n}%', color: ' màu {c}',
    colors: { red: 'đỏ', blue: 'xanh dương', green: 'xanh lá', yellow: 'vàng', orange: 'cam', purple: 'tím', pink: 'hồng', cyan: 'xanh ngọc' },
    brain: 'Bạn có thể điều khiển ngôi nhà của người dùng (Home Assistant). Chỉ khi họ nhờ bật, tắt hoặc chỉnh thứ gì, hãy kết thúc câu trả lời bằng MỘT thẻ: [[home: {"service":"light.turn_off","entity_id":"light.phong_khach","data":{}}]] (data tùy chọn: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Chỉ dùng đúng các entity_id này: {list}. Đừng nói là đã xong trước thẻ; các trường hợp khác thì không dùng thẻ.',
  },
  ja: {
    setup: '家のものをつけたり消したりするには、Home Assistantにつないでね：設定 › スマートホーム。これで照明、Alexa、Google Homeなどが使えるよ。',
    down: '家とつながらなかったよ。Home Assistantがついているか、設定 › スマートホームのアドレスを確認してね。',
    badToken: 'Home Assistantがこのキーを受け付けなかったよ。プロフィールで新しく作って、設定 › スマートホームに貼ってね。',
    none: '家に{kind}が見つからないよ。', which: 'どれ？ あるのは：{list}。',
    failed: '{what}はHome Assistantでできなかったよ。',
    kinds: { light: '照明', fan: '扇風機', ac: 'エアコン', tv: 'テレビ', cover: 'カーテン', plug: 'コンセント', scene: 'そのシーン' },
    all: 'ぜんぶの照明', allOf: 'ぜんぶ（{n}）',
    on: '{what}をつけたよ。', off: '{what}を消したよ。', set: '{what}を調整したよ{detail}。', up: '{what}を上げたよ。', down: '{what}を下げたよ。',
    open: '{what}を開けたよ。', close: '{what}を閉めたよ。', scene: 'シーン「{what}」にしたよ。',
    states: { on: 'ついてる', off: '消えてる', open: '開いてる', closed: '閉まってる', opening: '開いてる途中', closing: '閉まってる途中', playing: 'ついてる', idle: 'ついてる', paused: 'ついてる', standby: '消えてる', unavailable: 'オフライン', cool: '冷房中', heat: '暖房中', heat_cool: 'ついてる', auto: 'ついてる', dry: 'ついてる', fan_only: '送風のみ', unknown: '不明' },
    temp: '（{n}度）', pct: '（{n}％）', color: '（{c}）',
    colors: { red: '赤', blue: '青', green: '緑', yellow: '黄色', orange: 'オレンジ', purple: '紫', pink: 'ピンク', cyan: '水色' },
    brain: 'あなたはユーザーの家（Home Assistant）を操作できます。ユーザーが何かをつける・消す・調整するよう頼んだときだけ、返事の最後にタグを1つ付けてください：[[home: {"service":"light.turn_off","entity_id":"light.living_room","data":{}}]]（dataは任意：brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position）。次のentity_idだけを正確に使ってください：{list}。タグの前に「もうやった」と言わないこと。それ以外のときはタグなし。',
  },
  de: {
    setup: 'Um Dinge zu Hause ein- und auszuschalten, verbinde mich mit Home Assistant: Einstellungen › Smart Home. Damit funktionieren deine Lampen, Alexa, Google Home und mehr.',
    down: 'Ich komme nicht an dein Zuhause ran. Prüf, ob Home Assistant läuft, und die Adresse unter Einstellungen › Smart Home.',
    badToken: 'Home Assistant hat meinen Schlüssel nicht akzeptiert. Erstelle in deinem Home-Assistant-Profil einen neuen und füge ihn unter Einstellungen › Smart Home ein.',
    none: 'Ich finde keine {kind} bei dir.', which: 'Welche? Ich habe: {list}.',
    failed: 'Home Assistant konnte das mit {what} nicht tun.',
    kinds: { light: 'Lichter', fan: 'Ventilatoren', ac: 'Klima oder Heizung', tv: 'Fernseher', cover: 'Rollläden', plug: 'Steckdosen', scene: 'diese Szene' },
    all: 'alle Lichter', allOf: 'alles ({n})',
    on: 'Erledigt, {what} an.', off: 'Erledigt, {what} aus.', set: 'Erledigt, ich habe {what} eingestellt{detail}.', up: 'Erledigt, {what} hochgedreht.', down: 'Erledigt, {what} runtergedreht.',
    open: 'Erledigt, {what} geöffnet.', close: 'Erledigt, {what} geschlossen.', scene: 'Erledigt, {what} ist aktiv.',
    states: { on: 'an', off: 'aus', open: 'offen', closed: 'zu', opening: 'öffnet', closing: 'schließt', playing: 'an', idle: 'an', paused: 'an', standby: 'aus', unavailable: 'offline', cool: 'kühlt', heat: 'heizt', heat_cool: 'an', auto: 'an', dry: 'an', fan_only: 'nur Lüfter', unknown: 'unbekannt' },
    temp: ' auf {n}°', pct: ' auf {n} %', color: ' auf {c}',
    colors: { red: 'Rot', blue: 'Blau', green: 'Grün', yellow: 'Gelb', orange: 'Orange', purple: 'Lila', pink: 'Pink', cyan: 'Türkis' },
    brain: 'Du kannst das Zuhause des Nutzers steuern (Home Assistant). Nur wenn er darum bittet, etwas ein-, auszuschalten oder einzustellen, beende deine Antwort mit EINEM Tag: [[home: {"service":"light.turn_off","entity_id":"light.wohnzimmer","data":{}}]] (data optional: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Nutze nur diese exakten entity_id: {list}. Sag nie vor dem Tag, es sei schon erledigt; sonst kein Tag.',
  },
  it: {
    setup: 'Per accendere e spegnere le cose di casa, collegami a Home Assistant: Impostazioni › Casa intelligente. Con lui funzionano luci, Alexa, Google Home e altro.',
    down: 'Non sono riuscita a parlare con la tua casa. Controlla che Home Assistant sia acceso e l\'indirizzo in Impostazioni › Casa intelligente.',
    badToken: 'Home Assistant non ha accettato la mia chiave. Creane una nuova nel tuo profilo Home Assistant e incollala in Impostazioni › Casa intelligente.',
    none: 'Non trovo {kind} in casa tua.', which: 'Quale? Ho: {list}.',
    failed: 'Home Assistant non è riuscito a farlo con {what}.',
    kinds: { light: 'luci', fan: 'ventilatori', ac: 'clima o riscaldamento', tv: 'TV', cover: 'tapparelle', plug: 'prese', scene: 'quella scena' },
    all: 'tutte le luci', allOf: 'tutto ({n})',
    on: 'Fatto, ho acceso {what}.', off: 'Fatto, ho spento {what}.', set: 'Fatto, ho regolato {what}{detail}.', up: 'Fatto, ho alzato {what}.', down: 'Fatto, ho abbassato {what}.',
    open: 'Fatto, ho aperto {what}.', close: 'Fatto, ho chiuso {what}.', scene: 'Fatto, ho attivato {what}.',
    states: { on: 'acceso', off: 'spento', open: 'aperto', closed: 'chiuso', opening: 'in apertura', closing: 'in chiusura', playing: 'acceso', idle: 'acceso', paused: 'acceso', standby: 'spento', unavailable: 'offline', cool: 'in raffreddamento', heat: 'in riscaldamento', heat_cool: 'acceso', auto: 'acceso', dry: 'acceso', fan_only: 'solo ventola', unknown: 'sconosciuto' },
    temp: ' a {n}°', pct: ' al {n}%', color: ' su {c}',
    colors: { red: 'rosso', blue: 'blu', green: 'verde', yellow: 'giallo', orange: 'arancione', purple: 'viola', pink: 'rosa', cyan: 'azzurro' },
    brain: 'Puoi controllare la casa dell\'utente (Home Assistant). Solo se chiede di accendere, spegnere o regolare qualcosa, termina la risposta con UN tag: [[home: {"service":"light.turn_off","entity_id":"light.soggiorno","data":{}}]] (data facoltativo: brightness_pct, color_name, color_temp_kelvin, temperature, percentage, position). Usa solo questi entity_id esatti: {list}. Non dire mai che è già fatto prima del tag; negli altri casi, nessun tag.',
  },
};

const fill = (line, vars) => String(line).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

export function home(dev) {
  let cache = null; // { at, entities }
  let configured = null;
  let brainText = '';
  let pending = null; // a question she asked ("¿cuál?"): what you say next answers it
  const lang = () => (T[dev.brain?.lang] ? dev.brain.lang : 'en');

  async function status() {
    try {
      const s = await call('home:status');
      configured = Boolean(s?.configured);
      return s;
    } catch {
      configured = false;
      return { configured: false };
    }
  }

  async function api(method, path, body) {
    const res = await call('home:request', { method, path, body: body == null ? null : JSON.stringify(body) });
    if (!res) throw Object.assign(new Error('no answer'), { why: 'down' });
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('token'), { why: 'token' });
    if (res.status === 0 || res.status >= 500 || res.error) throw Object.assign(new Error(res.error || `status ${res.status}`), { why: 'down' });
    if (res.status >= 400) throw Object.assign(new Error(`status ${res.status}`), { why: 'failed' });
    try {
      return res.body ? JSON.parse(res.body) : null;
    } catch {
      return res.body;
    }
  }

  /** Your devices, from Home Assistant (kept for a few minutes). */
  async function entities(force = false) {
    if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.entities;
    const states = await api('GET', '/api/states');
    let areas = {};
    try {
      const template = `{% set ns = namespace(l=[]) %}{% for s in states if s.domain in ${JSON.stringify(SYSTEM)} %}{% set a = area_name(s.entity_id) %}{% if a %}{% set ns.l = ns.l + [[s.entity_id, a]] %}{% endif %}{% endfor %}{{ ns.l | tojson }}`;
      const out = await call('home:request', { method: 'POST', path: '/api/template', body: JSON.stringify({ template }) });
      if (out?.status === 200) areas = Object.fromEntries(JSON.parse(out.body));
    } catch { /* no areas: names alone */ }
    const list = [];
    for (const s of states || []) {
      const domain = String(s.entity_id).split('.')[0];
      if (!SYSTEM.includes(domain) || s.attributes?.hidden) continue;
      list.push({
        id: s.entity_id, domain, state: s.state, area: areas[s.entity_id] || '',
        name: s.attributes?.friendly_name || s.entity_id.split('.')[1].replace(/_/g, ' '),
        target: typeof s.attributes?.temperature === 'number' ? s.attributes.temperature : undefined,
        current: typeof s.attributes?.current_temperature === 'number' ? s.attributes.current_temperature : undefined,
      });
    }
    cache = { at: Date.now(), entities: list };
    brainText = introduce(list);
    return list;
  }

  const nameList = (ids, list, t) => {
    const names = ids.map((id) => list.find((e) => e.id === id)?.name).filter(Boolean);
    if (names.length <= 2) return names.join(' / ');
    return fill(t.allOf, { n: names.length });
  };

  const trouble = (err, t) => (err?.why === 'token' ? t.badToken : err?.why === 'failed' ? fill(t.failed, { what: '' }) : t.down);

  /** What she understood of this: { kind: 'home', parsed } for her chat (chat.asked), or null. */
  function asked(text) {
    const parsed = parse(text, lang());
    if (parsed) return { kind: 'home', parsed };
    // she asked which one: the next thing you say is the answer ("la de la sala")
    if (pending && Date.now() < pending.until && String(text).trim().split(/\s+/).length <= 6) {
      return { kind: 'home', parsed: { ...pending.parsed, rest: [...text.toLowerCase().split(/\s+/)], all: /todas|all|toutes|tudo|alle|tutte|все/i.test(text) } };
    }
    return null;
  }

  /** Do it: { line, face }. */
  async function run(want) {
    const t = T[lang()];
    const parsed = want.parsed;
    pending = null;
    if (configured == null) await status();
    if (!configured) return parsed.sceneOnly ? null : { line: t.setup, face: 'aside' };
    let list;
    try {
      list = await entities();
    } catch (err) {
      return { line: trouble(err, t), face: 'wide' };
    }
    const kind = parsed.domains[0];
    const choice = choose(parsed, list);
    if (choice.none) return parsed.sceneOnly ? null : { line: fill(t.none, { kind: t.kinds[kind] || kind }), face: 'aside' };
    if (choice.ask) {
      pending = { parsed, until: Date.now() + 25_000 };
      dev.hearing?.on?.(12_000); // she keeps listening for your answer
      return { line: fill(t.which, { list: choice.ask.join(', ') }), face: 'look' };
    }
    if (parsed.action === 'status') {
      const fresh = await entities(true).catch(() => list);
      const states = choice.ids.map((id) => fresh.find((e) => e.id === id)).filter(Boolean);
      const text = states.slice(0, 5).map((e) => `${e.name}: ${t.states[e.state] || e.state}${e.domain === 'climate' && e.target != null ? ` (${e.target}°)` : ''}`).join('. ');
      return { line: `${text}${states.length > 5 ? '…' : ''}`, face: 'look' };
    }
    const calls = plan(parsed, choice.ids, list);
    if (!calls.length) return { line: fill(t.none, { kind: t.kinds[kind] || kind }), face: 'aside' };
    try {
      await execute(calls);
    } catch (err) {
      return { line: err?.why === 'failed' ? fill(t.failed, { what: nameList(choice.ids, list, t) }) : trouble(err, t), face: 'wide' };
    }
    dev.capri?.pulse?.();
    const what = choice.everything && parsed.domains[0] === 'light' && choice.ids.length === list.filter((e) => e.domain === 'light').length ? t.all : nameList(choice.ids, list, t);
    const detail = parsed.action === 'set'
      ? (parsed.brightness != null ? fill(t.pct, { n: parsed.brightness }) : parsed.temp != null ? fill(t.temp, { n: parsed.temp }) : parsed.color ? fill(t.color, { c: t.colors[parsed.color] || parsed.color }) : '')
      : '';
    return { line: fill(t[parsed.action] || t.on, { what, detail }), face: parsed.action === 'off' ? 'calm' : 'smug' };
  }

  async function execute(calls) {
    for (const c of calls) {
      await api('POST', `/api/services/${c.domain}/${c.service}`, c.data);
    }
    cache = cache && { ...cache, at: 0 }; // the states changed
  }

  /** For her AI: what she knows about the house (the tag she may end her answer with), once the devices are loaded. */
  function introduce(list) {
    const useful = list.slice(0, 60);
    if (!useful.length) return '';
    return fill(T[lang()].brain, { list: useful.map((e) => `${e.id} (${e.name}${e.area && !e.name.includes(e.area) ? `, ${e.area}` : ''})`).join('; ') });
  }

  /** What her AI wrote with a [[home: {…}]] tag: done (if it's an allowed call on a device you have), and what to say. */
  async function fromAnswer(raw) {
    const m = TAG.exec(String(raw || ''));
    if (!m) return null;
    const t = T[lang()];
    let parsed;
    try {
      parsed = JSON.parse(m[1]);
    } catch {
      return null;
    }
    let list;
    try {
      list = await entities();
    } catch (err) {
      return { line: trouble(err, t), face: 'wide' };
    }
    const ok = vet(parsed, list);
    if (!ok) return null;
    try {
      await execute([ok]);
    } catch (err) {
      return { line: err?.why === 'failed' ? fill(t.failed, { what: ok.data.entity_id.join(', ') }) : trouble(err, t), face: 'wide', tag: true };
    }
    dev.capri?.pulse?.();
    return { line: null, face: 'smug', tag: true, done: true };
  }

  on('home:changed', () => { cache = null; brainText = ''; status().then((s) => { if (s?.configured) entities().catch(() => {}); }); }); // (Ajustes › Casa inteligente)
  // set up already: her devices are known before the first thing you ask (and her AI knows of them)
  status().then((s) => { if (s?.configured) entities().catch(() => {}); });
  return { asked, run, fromAnswer, status, entities, refresh: () => entities(true), get brainText() { return brainText; }, get configured() { return Boolean(configured); }, HA_DOMAINS };
}
