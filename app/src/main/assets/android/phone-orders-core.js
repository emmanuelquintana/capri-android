// Voice orders on the phone (1.16.0, the PC’s pc-orders.js of 1.15.0): what you ask of your phone, out loud ("Capri, …")
// or in her chat, answered at once without her AI: the volume to a number or a level ("volumen al 50", "sube un poco
// el volumen"), how the phone is doing (battery, storage, memory), what you copied, a settings page ("abre el wifi"),
// and orders chained in one sentence ("abre WhatsApp y sube el volumen"). Words only: no window, no bridge, so it runs
// in Node too (tools/tests/phone-orders-core.test.mjs). listen.js does the phone part (pc:do, clipboard:read).
//   askedPhone(raw):                 { what:'volume', level | delta } | { what:'size', dir, steps | level } | { what:'status', info }
//                                    | { what:'clipboard' } | { what:'settings', page } | null
//   phoneLine(lang, result):         { line, face }: her line for what came back from the phone (or a miss)
//   splitPhoneChain(text, isCommand): the 2 or 3 parts of a chained order, when every part is an order; else null

import { askedSize } from './size-order-core.js'; // (1.17) «hazte más grande»: her own size (Mini…Enorme), after the volume ("sube el volumen" is never a size)

// ---------- the words, as the recognizer writes them: accents and capitals folded away (Latin, Cyrillic, Vietnamese) ----------
// (Japanese, Chinese characters and kana are kept as they are: the CJK alternatives come after each boundary group)
const clean = (raw) => {
  let t = String(raw ?? '')
    .normalize('NFD')
    .replace(/([\u0000-ɏЀ-ӿḀ-ỿ])\p{M}+/gu, '$1')
    .replace(/[’`´]/g, "'")
    .replace(/[¿?¡!.,;:«»“”"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
  for (;;) {
    const next = t.replace(LEAD, '').replace(TAIL, '').trim();
    if (next === t) return t;
    t = next;
  }
};
const LEAD = /^(?:(?:capri|kapri|капри|カプリ|oye|hey|ey|ok|okay|ya|bueno|vamos|porfa|por favor|please|pls|s'il te plait|pour favor|bitte|por favour|пожалуйста|onegai)\s+)/u;
const TAIL = /\s+(?:por favor|porfa|por fa|please|pls|s'il te plait|pour favor|bitte|por favour|пожалуйста|onegai)$/u;

// a word, on its own (Latin, Cyrillic), or a Japanese/Chinese one as it is
const B = (latin, cjk = '') => new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${cjk ? `|${cjk}` : ''}`, 'u');

// ---------- volume ----------
const VOL = B('volumen|volume|lautst\\p{L}*|громкост\\p{L}*|am luong|sonido|sound|som|volumi', '音量');
const MAX = B('maxim\\p{L}*|al tope|a tope|au max\\p{L}*|max|full|voll|massim\\p{L}*|максим\\p{L}*|toi (?:da|đa)|tope', '最大');
const MIN = B('minim\\p{L}*|lowest|le plus bas|минимум\\p{L}*|toi thieu', '最小');
const HALF = B('mitad|half|moitie|metade|halfte|halb|наполовин\\p{L}*|половин\\p{L}*|mot nua', '半分');
const A_BIT = B('poquito|un poco|poco|a bit|a little|slightly|un peu|peu|um pouco|pouco|ein bisschen|bisschen|etwas|un po|немного|чуть|mot chut', '少し|ちょっと|ちょい');
const A_LOT = B('mucho|mucha|bastante|a lot|much|beaucoup|muito|viel|molto|сильно|намного|nhieu', 'かなり|たくさん|すごく');
const UP = B('sub\\p{L}*|aument\\p{L}*|alz\\p{L}*|levant\\p{L}*|incrementa\\p{L}*|increase|raise|louder|mas alto|mas fuerte|mas|plus|mais|augment\\p{L}*|monte|monter|lauter|hoch|erhoh\\p{L}*|erhoeh\\p{L}*|piu|громч\\p{L}*|прибав\\p{L}*|увелич\\p{L}*|tang\\p{L}*|up', '上げ|あげ|大きく|増');
const DOWN = B('baj\\p{L}*|reduc\\p{L}*|disminu\\p{L}*|quit\\p{L}*|down|lower|quieter|softer|baiss\\p{L}*|moins|menos|abaiss\\p{L}*|abaix\\p{L}*|abbass\\p{L}*|piu piano|leiser|runter|niedriger|senk\\p{L}*|weniger|ruhiger|тише|убав\\p{L}*|уменьш\\p{L}*|понизь|понижа\\p{L}*|giam\\p{L}*|nho', '下げ|さげ|小さく|減');
// "no subas el volumen": a negation means no order at all
const NEG = B('no|ne|pas|nicht|nao|nein|не|khong', 'ない|じゃ');
// the digits of a level: not "20 kilos", "5 minutos" (those are something else)
const DIGITS = /(?<!\d)(\d{1,3})(?!\d)(?!\s*(?:kilo|kg|gram|metr|cm\b|km\b|a[nñ]os|anos|euro|peso|dolar|dollar|persona|vez|veces|times?\b|minut|min\b|seg|sec\b|hora|hour|heure|stund|uhr|ora\b|giay|gio\b|ч|分))/u;
// spelled-out levels (the common ones), longest first so "veinticinco" wins over "cinco"
const WORD_NUM = Object.entries({
  zero: 0, cero: 0, cinco: 5, five: 5, cinq: 5, diez: 10, ten: 10, dix: 10, dez: 10, zehn: 10,
  quince: 15, fifteen: 15, quinze: 15, veinte: 20, twenty: 20, vingt: 20, vinte: 20, zwanzig: 20,
  veinticinco: 25, 'twenty-five': 25, 'vingt-cinq': 25, treinta: 30, thirty: 30, trente: 30, trinta: 30, dreissig: 30,
  cuarenta: 40, forty: 40, quarante: 40, quarenta: 40, vierzig: 40, cincuenta: 50, fifty: 50, cinquante: 50,
  cinquenta: 50, funfzig: 50, sesenta: 60, sixty: 60, soixante: 60, sessenta: 60, sechzig: 60, setenta: 70,
  seventy: 70, siebzig: 70, ochenta: 80, eighty: 80, oitenta: 80, achtzig: 80, noventa: 90, ninety: 90,
  neunzig: 90, cien: 100, ciento: 100, cem: 100, cent: 100, hundred: 100, hundert: 100,
}).sort((a, b) => b[0].length - a[0].length).map(([w, n]) => [new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, 'u'), n]);
// "y", "luego", "then"…: a chain of orders, not one (askedPhone leaves those to splitPhoneChain)
const CHAIN_WORD = B('y|e|and|et|und|luego|then|ensuite|dann|depois|despues|entonces|puis|dopo|poi|потом|затем');

// ---------- status ----------
const BAT = B('batt?eri\\p{L}*|battery|akku|батаре\\p{L}*|pin', '電池|バッテリー');
const STO = B('espacio|almacenamiento|storage|armazenamento|espace|speicher\\p{L}*|spazio|хранилищ\\p{L}*|dung luong', 'ストレージ|容量');
const RAM = B('memori\\p{L}*|memory|ram|memoire|arbeitsspeicher|памят\\p{L}*|bo nho', 'メモリ|記憶');
const PHONE = B('telefon\\p{L}*|celular|movil|phone|telephone|smartphone|handy|телефон\\p{L}*|đien thoai|cellulare', 'スマホ|携帯');
const STATE = B("estado\\p{L}*|status|como (?:esta|va|anda)|how'?s|how is|etat|comment (?:va|est)|estado do|stato|zustand|wie geht|состояни\\p{L}*|как (?:дела|там)|tinh trang|cach", '状態|調子');
// a question, or asked for ("cuánta batería me queda", "how much storage", "dame la memoria")
const QUEST = B("cuant\\p{L}*|cual\\p{L}*|como|que|how|what\\p{L}*|quant\\p{L}*|combien|quel\\p{L}*|wie|сколько|как|bao nhieu|queda\\p{L}*|reste|resta|restan|left|libre\\p{L}*|disponible|free|available|tengo|tiene|tenh\\p{L}*|dame|dime|dis|tell|give|muestra\\p{L}*|check|revisa|mira|estado|status|quanto|quanti", 'どれ|残り|何');
// a reminder, a saver, a warning: not a question about how it is
// (and a price: "cuánto cuesta una batería", "how much is a battery for a Tesla")
const NOT_STATUS = B('avis\\p{L}*|recuerd\\p{L}*|cuando|cuand|when|quand|wenn|quando|alert\\p{L}*|notif\\p{L}*|ahorr\\p{L}*|saver|economi\\p{L}*|economy|optimi\\p{L}*|aviso\\p{L}*|warn\\p{L}*|cuest\\p{L}*|vale|costo|costar|cost\\p{L}*|price|precio|prix|preis|costa\\p{L}*|стоит|giá|値段|how much is an?|combien (?:co[uû]te|est)|wie viel kostet|cuanto (?:es|vale) (?:un|una)', 'アラート|通知|値段');

// ---------- clipboard ----------
const CLIP_NOUN = B('portapapeles|clipboard|presse-papiers|area de transferencia|zwischenablage|appunti|буфер обмена|bo nho tam', 'クリップボード');
const CLIP_Q = B("que (?:copie|tengo copiado|copiei)|what did i copy|what'?s (?:in )?(?:my |the )?clipboard|qu'ai-je copie|qu'ai je copie|was habe ich kopiert|cosa ho copiato|что (?:я )?скопировал\\p{L}*|toi da copy|toi đa copy|toi da sao chep", '何.*コピー');
// "pega lo que copié": a paste, not a question
const PASTE = B('pega\\p{L}*|pegar|paste\\p{L}*|coller|colle\\p{L}*|colar|einfugen|einfuegen|вставь\\p{L}*|вставить|dan', '貼り付け|貼って');
// "qué es el portapapeles": an explanation, not the words on it
const DEF = B("que es|que son|que significa|what is|what are|what'?s a|c'?est quoi|o que e|was ist|что такое|la gi", 'とは');

// ---------- settings pages (Actions.kt settings()) ----------
const SET = B('ajust\\p{L}*|configura\\p{L}*|settings?|reglage\\p{L}*|parametre\\p{L}*|einstellung\\p{L}*|impostazion\\p{L}*|настро\\p{L}*|cai ?[đd]at', '設定');
const OPEN = B('abre|abrir|abra|abreme|abri|abrime|ouvre|ouvrir|open|offne\\p{L}*|oeffne\\p{L}*|apri|aprir|mostra\\p{L}*|muestra\\p{L}*|muestrame|montre\\p{L}*|zeig\\p{L}*|открой\\p{L}*|покажи\\p{L}*|mo', '開いて|開く|見せて');
const PAGES = [
  ['airplane', B('modo aviao|modo avion|airplane|avion mode|mode avion|flight mode|flugmodus|modalita aereo|rezhim poleta|режим полета|che do may bay|may bay', '機内モード')],
  ['wifi', B('wi-?fi|wlan|вай-?фай|вайфай', 'ワイファイ')],
  ['bluetooth', B('bluetooth|блютуз\\p{L}*|блутуз\\p{L}*', 'ブルートゥース')],
  ['nfc', B('nfc')],
  ['location', B('ubicacion|location|localisation|localizacion|localizacao|geolocalisation|standort|posizione|gps|geolocal\\p{L}*|геолокац\\p{L}*|vi tri', '位置情報')],
  ['battery', B('bateria|batt?eri\\p{L}*|battery|akku|батаре\\p{L}*', 'バッテリー|電池')],
  ['storage', B('almacenamiento|storage|espacio|espace|speicher\\p{L}*|spazio|хранилищ\\p{L}*|dung luong', 'ストレージ')],
  ['date', B('fecha|hora|datum|uhrzeit|heure|date|дата|ngay', '日付|時刻')],
  ['sound', B('sonido|sound|som|suono|звук\\p{L}*|am thanh|tieng', 'サウンド')],
  ['display', B('pantalla|display|ecran|bildschirm|schermo|tela|экран\\p{L}*|man hinh', 'ディスプレイ|画面')],
];
// pages a plain "abre …" is enough for; the others need the word "ajustes" / "settings" as well
const PLAIN_OK = new Set(['airplane', 'wifi', 'bluetooth', 'nfc', 'location', 'battery', 'storage', 'sound']);

// ---------- what she can say back ----------
const L = {
  es: { volume: 'Volumen al {n}.', battery: 'Tienes {p} % de batería.', charging: 'Tienes {p} % de batería, cargando.', noBattery: 'No puedo leer la batería de este teléfono.', storage: 'Te quedan {free} GB libres de {total} GB.', ram: 'Memoria libre: {free} GB de {total} GB.', clip: 'Copiaste: «{text}».', clipNone: 'No puedo leer el portapapeles con la app en segundo plano.', settings: 'Abro {name}.', settingsPlain: 'Abro los ajustes.', cant: 'No pude hacerlo en tu teléfono.', page: { wifi: 'el Wi-Fi', bluetooth: 'el Bluetooth', airplane: 'el modo avión', display: 'los ajustes de pantalla', sound: 'los ajustes de sonido', battery: 'los ajustes de batería', location: 'la ubicación', nfc: 'el NFC', storage: 'el almacenamiento', date: 'la fecha y hora' } },
  en: { volume: 'Volume at {n}.', battery: 'You have {p}% battery.', charging: 'You have {p}% battery, charging.', noBattery: 'I can’t read the battery on this phone.', storage: '{free} GB free of {total} GB.', ram: 'Free memory: {free} GB of {total} GB.', clip: 'You copied: “{text}”.', clipNone: 'I can’t read the clipboard with the app in the background.', settings: 'Opening {name}.', settingsPlain: 'Opening the settings.', cant: 'I couldn’t do that on your phone.', page: { wifi: 'Wi-Fi', bluetooth: 'Bluetooth', airplane: 'airplane mode', display: 'display settings', sound: 'sound settings', battery: 'battery settings', location: 'location', nfc: 'NFC', storage: 'storage', date: 'date and time' } },
  fr: { volume: 'Volume à {n}.', battery: 'Il te reste {p} % de batterie.', charging: 'Il te reste {p} % de batterie, en charge.', noBattery: 'Je ne peux pas lire la batterie de ce téléphone.', storage: '{free} Go libres sur {total} Go.', ram: 'Mémoire libre : {free} Go sur {total} Go.', clip: 'Tu as copié : « {text} ».', clipNone: 'Je ne peux pas lire le presse-papiers avec l’appli en arrière-plan.', settings: 'J’ouvre {name}.', settingsPlain: 'J’ouvre les réglages.', cant: 'Je n’ai pas pu le faire sur ton téléphone.', page: { wifi: 'le Wi-Fi', bluetooth: 'le Bluetooth', airplane: 'le mode avion', display: 'les réglages de l’écran', sound: 'les réglages du son', battery: 'les réglages de la batterie', location: 'la localisation', nfc: 'le NFC', storage: 'le stockage', date: 'la date et l’heure' } },
  pt: { volume: 'Volume em {n}.', battery: 'Você tem {p}% de bateria.', charging: 'Você tem {p}% de bateria, carregando.', noBattery: 'Não consigo ler a bateria deste celular.', storage: '{free} GB livres de {total} GB.', ram: 'Memória livre: {free} GB de {total} GB.', clip: 'Você copiou: «{text}».', clipNone: 'Não consigo ler a área de transferência com o app em segundo plano.', settings: 'Abrindo {name}.', settingsPlain: 'Abrindo os ajustes.', cant: 'Não consegui fazer isso no seu celular.', page: { wifi: 'o Wi-Fi', bluetooth: 'o Bluetooth', airplane: 'o modo avião', display: 'os ajustes de tela', sound: 'os ajustes de som', battery: 'os ajustes de bateria', location: 'a localização', nfc: 'o NFC', storage: 'o armazenamento', date: 'a data e hora' } },
  de: { volume: 'Lautstärke auf {n}.', battery: 'Du hast noch {p} % Akku.', charging: 'Du hast {p} % Akku, es lädt.', noBattery: 'Den Akku kann ich auf diesem Handy nicht lesen.', storage: '{free} GB frei von {total} GB.', ram: 'Freier Arbeitsspeicher: {free} GB von {total} GB.', clip: 'Du hast kopiert: „{text}“.', clipNone: 'Ich kann die Zwischenablage nicht lesen, wenn die App im Hintergrund ist.', settings: 'Ich öffne {name}.', settingsPlain: 'Ich öffne die Einstellungen.', cant: 'Das konnte ich auf deinem Handy nicht machen.', page: { wifi: 'das WLAN', bluetooth: 'Bluetooth', airplane: 'den Flugmodus', display: 'die Bildschirmeinstellungen', sound: 'die Toneinstellungen', battery: 'die Akkueinstellungen', location: 'den Standort', nfc: 'NFC', storage: 'den Speicher', date: 'Datum und Uhrzeit' } },
  it: { volume: 'Volume al {n}.', battery: 'Hai il {p}% di batteria.', charging: 'Hai il {p}% di batteria, in carica.', noBattery: 'Non riesco a leggere la batteria di questo telefono.', storage: '{free} GB liberi su {total} GB.', ram: 'Memoria libera: {free} GB su {total} GB.', clip: 'Hai copiato: «{text}».', clipNone: 'Non riesco a leggere gli appunti con l’app in background.', settings: 'Apro {name}.', settingsPlain: 'Apro le impostazioni.', cant: 'Non sono riuscita a farlo sul tuo telefono.', page: { wifi: 'il Wi-Fi', bluetooth: 'il Bluetooth', airplane: 'la modalità aereo', display: 'le impostazioni dello schermo', sound: 'le impostazioni del suono', battery: 'le impostazioni della batteria', location: 'la posizione', nfc: 'l’NFC', storage: 'l’archiviazione', date: 'data e ora' } },
  ru: { volume: 'Громкость {n}.', battery: 'Заряд {p}%.', charging: 'Заряд {p}%, заряжается.', noBattery: 'Не могу прочитать батарею на этом телефоне.', storage: 'Свободно {free} ГБ из {total} ГБ.', ram: 'Свободно памяти {free} ГБ из {total} ГБ.', clip: 'Ты скопировал: «{text}».', clipNone: 'Не могу прочитать буфер обмена, когда приложение в фоне.', settings: 'Открываю {name}.', settingsPlain: 'Открываю настройки.', cant: 'Не получилось сделать это на телефоне.', page: { wifi: 'Wi-Fi', bluetooth: 'Bluetooth', airplane: 'режим полёта', display: 'настройки экрана', sound: 'настройки звука', battery: 'настройки батареи', location: 'геолокацию', nfc: 'NFC', storage: 'хранилище', date: 'дату и время' } },
  vi: { volume: 'Âm lượng ở {n}.', battery: 'Pin còn {p}%.', charging: 'Pin còn {p}%, đang sạc.', noBattery: 'Mình không đọc được pin của điện thoại này.', storage: 'Còn trống {free} GB trên {total} GB.', ram: 'Bộ nhớ trống: {free} GB trên {total} GB.', clip: 'Bạn đã sao chép: «{text}».', clipNone: 'Mình không đọc được bộ nhớ tạm khi ứng dụng ở nền.', settings: 'Mình mở {name}.', settingsPlain: 'Mình mở cài đặt.', cant: 'Mình không làm được việc đó trên điện thoại của bạn.', page: { wifi: 'Wi-Fi', bluetooth: 'Bluetooth', airplane: 'chế độ máy bay', display: 'cài đặt màn hình', sound: 'cài đặt âm thanh', battery: 'cài đặt pin', location: 'vị trí', nfc: 'NFC', storage: 'bộ nhớ', date: 'ngày giờ' } },
  ja: { volume: '音量は{n}にしたよ。', battery: 'バッテリーは{p}%だよ。', charging: 'バッテリーは{p}%、充電中だよ。', noBattery: 'このスマホのバッテリーが読めないの。', storage: '空きは{free}GB、全部で{total}GBだよ。', ram: '空きメモリは{free}GB、全部で{total}GBだよ。', clip: 'コピーしたのは「{text}」だよ。', clipNone: 'アプリがバックグラウンドだとクリップボードが読めないの。', settings: '{name}を開くね。', settingsPlain: '設定を開くね。', cant: 'あなたのスマホではそれができなかった。', page: { wifi: 'Wi-Fi', bluetooth: 'Bluetooth', airplane: '機内モード', display: 'ディスプレイの設定', sound: 'サウンドの設定', battery: 'バッテリーの設定', location: '位置情報', nfc: 'NFC', storage: 'ストレージ', date: '日付と時刻' } },
};
const fill = (line, vars) => line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const gb = (bytes) => {
  const g = Number(bytes) / 1024 ** 3;
  return String(g >= 10 ? Math.round(g) : Math.round(g * 10) / 10);
};

// ---------- what is asked ----------
const DIGIT_OR_WORD = (t) => {
  const d = DIGITS.exec(t);
  if (d) return Number(d[1]);
  const w = WORD_NUM.find(([re]) => re.test(t));
  return w ? w[1] : null;
};

function volumeOf(t, count) {
  if (count > 9 || !VOL.test(t) || NEG.test(t)) return null;
  const level = DIGIT_OR_WORD(t);
  if (level != null) return level <= 100 ? { what: 'volume', level } : null;
  if (MAX.test(t)) return { what: 'volume', level: 100 };
  if (MIN.test(t)) return { what: 'volume', level: 5 };
  if (HALF.test(t)) return { what: 'volume', level: 50 };
  // a step: "sube un poco el volumen" (5), "baja mucho el volumen" (25); without "un poco" or "mucho" it's the media keys' (chat.js)
  const size = A_LOT.test(t) ? 25 : A_BIT.test(t) ? 5 : 0;
  const up = UP.test(t), down = DOWN.test(t);
  if (!size || up === down) return null;
  return { what: 'volume', delta: up ? size : -size };
}

function sizeOf(raw) {
  const o = askedSize(raw);
  return o ? { what: 'size', ...o } : null;
}

function clipboardOf(t, count) {
  if (PASTE.test(t) || DEF.test(t)) return null;
  if (count <= 9 && CLIP_NOUN.test(t)) return { what: 'clipboard' };
  if (count <= 7 && CLIP_Q.test(t)) return { what: 'clipboard' };
  return null;
}

function statusOf(t, count) {
  if (NOT_STATUS.test(t)) return null;
  const cats = [BAT.test(t) && 'battery', STO.test(t) && 'storage', RAM.test(t) && 'ram'].filter(Boolean);
  const all = PHONE.test(t) && STATE.test(t);
  if (!all && cats.length === 0) return null;
  if (!all && count > 3 && !QUEST.test(t)) return null;
  const info = cats.length === 1 && !all ? cats[0] : 'all';
  return { what: 'status', info };
}

function settingsOf(t, count) {
  if (count > 7) return null;
  const page = PAGES.find(([, re]) => re.test(t))?.[0];
  if (!page || !OPEN.test(t) && !SET.test(t)) return null;
  if (SET.test(t) || (OPEN.test(t) && PLAIN_OK.has(page))) return { what: 'settings', page };
  return null;
}

/** What you ask of your phone, read off your words: { what, … } or null (not one of these, or part of a longer order). */
export function askedPhone(raw) {
  const t = clean(raw);
  if (!t) return null;
  const count = t.split(' ').length;
  // "fecha y hora" is one settings page, not two orders
  if (count > 9 || CHAIN_WORD.test(t.replace(/(?:fecha|date|datum|data) (?:y|and|und|e) (?:hora|time|uhrzeit)/g, 'fecha'))) return null;
  return volumeOf(t, count) || sizeOf(raw) || clipboardOf(t, count) || settingsOf(t, count) || statusOf(t, count) || null;
}

// ---------- her line for it ----------
/**
 * What came back from the phone, said by her: result = { what:'volume', ok, level } | { what:'status', info, battery,
 * storage, ram, … } | { what:'clipboard', text } | { what:'settings', page, ok }, or null (a miss). { line, face }.
 */
export function phoneLine(lang, res) {
  const t = L[lang] || L.en;
  if (!res) return { line: t.cant, face: 'aside' };
  if (res.what === 'volume') {
    return res.ok ? { line: fill(t.volume, { n: res.level }), face: 'smug' } : { line: t.cant, face: 'aside' };
  }
  if (res.what === 'settings') {
    if (!res.ok) return { line: t.cant, face: 'aside' };
    const name = t.page[res.page];
    return { line: name ? fill(t.settings, { name }) : t.settingsPlain, face: 'smug' };
  }
  if (res.what === 'clipboard') {
    const text = String(res.text || '').replace(/\s+/g, ' ').trim();
    if (!text) return { line: t.clipNone, face: 'aside' };
    return { line: fill(t.clip, { text: text.length > 300 ? `${text.slice(0, 300)}…` : text }), face: 'look' };
  }
  if (res.what === 'status') {
    const want = (k) => res.info === 'all' || res.info === k;
    const parts = [];
    if (want('battery')) parts.push(res.battery ? fill(res.battery.charging ? t.charging : t.battery, { p: res.battery.percent }) : t.noBattery);
    if (want('storage') && res.storage) parts.push(fill(t.storage, { free: gb(res.storage.freeBytes), total: gb(res.storage.totalBytes) }));
    if (want('ram') && res.ram) parts.push(fill(t.ram, { free: gb(res.ram.availBytes), total: gb(res.ram.totalBytes) }));
    return parts.length ? { line: parts.join(' '), face: 'look' } : { line: t.cant, face: 'aside' };
  }
  return { line: t.cant, face: 'aside' };
}

// ---------- chained orders ----------
// "abre WhatsApp y sube el volumen", "abre el wifi y luego baja un poco el volumen", "abre Discord, sube el volumen"
const SEP = /\s+(?:y luego|y después|y despues|y entonces|y a continuaci[oó]n|and then|luego|después|despues|entonces|then|ensuite|puis|dann|depois|poi|dopo|потом|затем|y|and|et|und|e)\s+|\s*[,;]\s*|\s*(?:そして|それから)\s*/iu;

/**
 * The parts of a chained order (2 or 3), or null. Chained only when EVERY part is an order: isCommand(part) says so
 * (askedPhone, or her chat's own instant commands). "Tusa y Karol G" stays one sentence: its parts aren't orders.
 */
export function splitPhoneChain(text, isCommand) {
  const src = String(text ?? '').trim().replace(/[.!?¡¿]+$/u, '').trim();
  if (!src || src.split(/\s+/).length > 24) return null;
  const parts = src.split(SEP).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return null;
  return parts.every((p) => isCommand(p)) ? parts : null;
}
