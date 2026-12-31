// Her house, said out loud (1.14.0, Emma: "apaga las luces", "conexión a Alexa o Google Home"): this reads WHAT you
// asked for the lights, a fan, the AC, the TV, the blinds, a plug or a scene, in her 9 languages, and works out which
// of your devices it means. No window, no network in here: home.js talks to Home Assistant, this only understands
// (so it runs in Node too, see tools/tests/home-core.test.mjs).
//
// What it does, in order: normalizes what the recognizer wrote (accents, case, punctuation, "por favor", "can you…"),
// finds the action (on / off / brighter / dimmer / open / close / set), the kind of device, and the slots (how bright,
// what color, what temperature, which scene), forgiving a letter or two of the recognizer's mistakes ("apaga la lus",
// "turn of the lights"). Then it matches the rest of the words to your devices' names and rooms.

/** Lowercase, no accents on Latin letters (Russian, Japanese… stay as they are), no punctuation. */
export function norm(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(/đ/g, 'd')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/[¿¡?!.,;:"“”«»()[\]{}…]/g, ' ')
    .replace(/[‘’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const CJK = /[぀-ヿ㐀-鿿]/u;
const words = (s) => norm(s).split(' ').filter(Boolean);

/** Edits between two words, stopping early past `max`. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// words that are one letter from a device word and are never meant as it
const NEVER_FUZZY = new Set(['right', 'night', 'might', 'fight', 'sight', 'tight', 'eight', 'fine', 'line', 'time', 'tune', 'pause', 'passe', 'later', 'water', 'filter', 'center', 'centre', 'mail', 'wake', 'make', 'take', 'cake', 'lake', 'bake']);

/** One word of a list against one word you said: "apag*" is a start, anything else is the word (give or take a letter). */
function sameWord(entry, word) {
  if (entry.endsWith('*')) return word.startsWith(entry.slice(0, -1));
  if (entry === word) return true;
  if (NEVER_FUZZY.has(word)) return false; // real words next to a device word ("right" is not "light")
  const max = entry.length >= 9 ? 2 : entry.length >= 5 ? 1 : 0;
  return max > 0 && distance(entry, word, max) <= max;
}

/** A list entry ("aire acondicionado", "turn off", "apag*", "電気") somewhere in what was said. */
export function has(said, entry, tokens = words(said)) {
  const e = norm(entry.replace(/\*$/, '')) + (entry.endsWith('*') ? '*' : '');
  if (CJK.test(e)) return norm(said).includes(e);
  const parts = e.split(' ');
  for (let i = 0; i + parts.length <= tokens.length; i++) {
    if (parts.every((p, k) => sameWord(p, tokens[i + k]))) return true;
  }
  return false;
}
const any = (said, list, tokens) => list.some((e) => has(said, e, tokens));

// ---------------------------------------------------------------------------------------------------------------
// What she knows how to say, per language. "*" = any ending of that word.

const LEX = {
  es: {
    on: ['enciend*', 'encend*', 'prend*', 'activ*', 'pon', 'pone', 'poner', 'ponme', 'ponla', 'ponlas', 'ponlo', 'ilumin*'],
    off: ['apag*', 'desactiv*', 'quita la', 'quita las', 'corta', 'cortale', 'cierra la luz', 'deten*'],
    up: ['sube', 'subele', 'subir', 'aumenta*', 'mas luz', 'mas fuerte', 'mas brillo', 'mas intens*', 'ilumina mas'],
    down: ['baja', 'bajale', 'bajar', 'reduce*', 'disminuy*', 'menos luz', 'menos brillo', 'atenua*', 'tenue*'],
    open: ['abre', 'abrir', 'abra', 'sube', 'subir', 'levanta*'],
    close: ['cierra', 'cerrar', 'cierre', 'baja', 'bajar'],
    light: ['luz', 'luces', 'foco*', 'lampara*', 'bombilla*', 'iluminacion', 'led', 'leds', 'tira led', 'luminaria*'],
    fan: ['ventilador*', 'abanico*'],
    ac: ['aire', 'aire acondicionado', 'clima', 'climatizador*', 'calefaccion', 'calefactor*', 'termostato', 'minisplit', 'mini split'],
    tv: ['tele', 'television', 'tv', 'televisor*', 'pantalla'],
    cover: ['persiana*', 'cortina*', 'toldo*', 'porton', 'garaje', 'cochera', 'puerta del garaje', 'estor*'],
    plug: ['enchufe*', 'contacto', 'tomacorriente*', 'interruptor*', 'cafetera', 'regadera'],
    scene: ['escena*', 'ambiente*', 'rutina*', 'modo cine', 'modo pelicula', 'modo noche', 'modo fiesta', 'buenas noches', 'buenos dias'],
    all: ['todo', 'todas', 'todos', 'toda la casa', 'toda', 'la casa'],
    percent: ['por ciento', 'porciento', '%'],
    degrees: ['grados', 'grado'],
    half: ['mitad', 'media'], full: ['maximo', 'al maximo', 'al tope', 'a tope', 'full', 'toda'], low: ['minimo', 'tenue', 'poquito', 'bajita', 'bajito'],
    ask: ['esta', 'estan', 'hay', 'sigue', 'siguen', 'queda', 'cual', 'que temperatura'],
    colors: { red: ['rojo', 'roja'], blue: ['azul'], green: ['verde'], yellow: ['amarillo', 'amarilla'], orange: ['naranja', 'anaranjado'], purple: ['morado', 'morada', 'violeta', 'purpura'], pink: ['rosa', 'rosado', 'rosada', 'fucsia'], white: ['blanco', 'blanca'], cyan: ['cian', 'celeste', 'turquesa'], warm: ['calido', 'calida', 'amarillenta', 'calidas'], cool: ['frio', 'fria', 'fresca', 'fresco'], neutral: ['natural', 'neutra', 'neutro'] },
  },
  en: {
    on: ['turn on', 'switch on', 'put on', 'power on', 'start', 'light up', 'activate', 'enable', 'on'],
    off: ['turn off', 'turn of', 'switch off', 'shut off', 'power off', 'kill', 'deactivate', 'disable', 'stop', 'off', 'cut'],
    up: ['brighter', 'brighten', 'increase', 'raise', 'more light', 'higher', 'turn up', 'up'],
    down: ['dimmer', 'dim', 'lower', 'decrease', 'less light', 'darker', 'turn down', 'down', 'reduce'],
    open: ['open', 'raise', 'lift', 'roll up', 'up'],
    close: ['close', 'shut', 'lower', 'roll down', 'down'],
    light: ['light', 'lights', 'lamp', 'lamps', 'bulb', 'bulbs', 'lighting', 'led', 'leds', 'lightbulb'],
    fan: ['fan', 'fans'],
    ac: ['ac', 'a c', 'air conditioner', 'air conditioning', 'aircon', 'thermostat', 'heating', 'heater', 'heat', 'cooling', 'climate'],
    tv: ['tv', 'television', 'telly', 'screen'],
    cover: ['blind', 'blinds', 'curtain', 'curtains', 'shade', 'shades', 'shutter*', 'garage', 'garage door', 'gate'],
    plug: ['plug', 'plugs', 'socket', 'outlet', 'coffee maker', 'kettle'],
    scene: ['scene', 'scenes', 'mood', 'routine', 'movie mode', 'night mode', 'party mode', 'good night', 'good morning'],
    all: ['all', 'every', 'everything', 'whole house', 'entire house'],
    percent: ['percent', 'per cent', '%'],
    degrees: ['degrees', 'degree'],
    half: ['half', 'halfway'], full: ['full', 'max', 'maximum', 'all the way', 'brightest'], low: ['minimum', 'lowest', 'barely', 'dim'],
    ask: ['is', 'are', 'was', 'does', 'did', 'what is', 'whats'],
    colors: { red: ['red'], blue: ['blue'], green: ['green'], yellow: ['yellow'], orange: ['orange'], purple: ['purple', 'violet'], pink: ['pink', 'magenta'], white: ['white'], cyan: ['cyan', 'teal', 'turquoise'], warm: ['warm', 'cozy', 'soft white', 'candle'], cool: ['cool', 'cold', 'daylight'], neutral: ['natural', 'neutral'] },
  },
  fr: {
    on: ['allume*', 'active*', 'mets', 'met', 'mettre', 'demarre*', 'ouvre la lumiere'],
    off: ['eteins', 'eteint', 'eteindre', 'coupe*', 'desactive*', 'arrete*', 'enleve'],
    up: ['augmente*', 'plus fort', 'plus de lumiere', 'plus lumineux', 'monte la lumiere', 'eclaire plus'],
    down: ['baisse*', 'diminue*', 'moins fort', 'moins de lumiere', 'tamise*', 'attenue*'],
    open: ['ouvre', 'ouvrir', 'ouvrez', 'monte', 'monter', 'leve'],
    close: ['ferme', 'fermer', 'fermez', 'descends', 'descend', 'baisse', 'baisser'],
    light: ['lumiere', 'lumieres', 'lampe', 'lampes', 'ampoule*', 'eclairage', 'led', 'luminaire*'],
    fan: ['ventilateur*'],
    ac: ['climatisation', 'clim', 'climatiseur*', 'chauffage', 'thermostat', 'radiateur*', 'climat'],
    tv: ['tele', 'television', 'tv', 'ecran'],
    cover: ['volet*', 'store', 'stores', 'rideau*', 'garage', 'portail', 'porte du garage'],
    plug: ['prise*', 'interrupteur*', 'cafetiere', 'bouilloire'],
    scene: ['scene*', 'ambiance*', 'routine*', 'mode cinema', 'mode film', 'mode nuit', 'mode soiree', 'bonne nuit', 'bonjour'],
    all: ['tout', 'toutes', 'tous', 'toute la maison', 'la maison'],
    percent: ['pour cent', 'pourcent', '%'],
    degrees: ['degres', 'degre'],
    half: ['moitie', 'mi-hauteur'], full: ['maximum', 'a fond', 'au max', 'plein'], low: ['minimum', 'tres peu', 'faible'],
    ask: ['est', 'sont', 'est-ce', 'est ce', 'quelle', 'quel'],
    colors: { red: ['rouge'], blue: ['bleu', 'bleue'], green: ['vert', 'verte'], yellow: ['jaune'], orange: ['orange'], purple: ['violet', 'violette', 'mauve'], pink: ['rose', 'fuchsia'], white: ['blanc', 'blanche'], cyan: ['cyan', 'turquoise'], warm: ['chaud', 'chaude', 'chaleureuse'], cool: ['froid', 'froide', 'frais'], neutral: ['naturel', 'neutre'] },
  },
  pt: {
    on: ['liga*', 'acende*', 'ativa*', 'coloca', 'poe', 'ponha', 'bota', 'abre a luz'],
    off: ['desliga*', 'apaga*', 'desativa*', 'tira', 'corta*'],
    up: ['aumenta*', 'sobe', 'mais luz', 'mais forte', 'mais brilho', 'clareia'],
    down: ['diminui*', 'abaixa*', 'reduz*', 'menos luz', 'menos brilho', 'escurece*', 'baixa'],
    open: ['abre', 'abrir', 'abra', 'sobe', 'subir', 'levanta*'],
    close: ['fecha', 'fechar', 'feche', 'desce', 'descer', 'baixa', 'baixar'],
    light: ['luz', 'luzes', 'lampada*', 'lustre*', 'iluminacao', 'led', 'leds', 'luminaria*', 'abajur'],
    fan: ['ventilador*', 'ventoinha*'],
    ac: ['ar condicionado', 'ar', 'climatizador*', 'aquecedor*', 'aquecimento', 'termostato', 'clima'],
    tv: ['tv', 'televisao', 'televisor', 'tele', 'tela'],
    cover: ['persiana*', 'cortina*', 'toldo*', 'garagem', 'portao', 'porta da garagem'],
    plug: ['tomada*', 'interruptor*', 'cafeteira', 'chaleira'],
    scene: ['cena*', 'ambiente*', 'rotina*', 'modo cinema', 'modo filme', 'modo noite', 'modo festa', 'boa noite', 'bom dia'],
    all: ['tudo', 'todas', 'todos', 'toda a casa', 'toda', 'a casa'],
    percent: ['por cento', 'porcento', '%'],
    degrees: ['graus', 'grau'],
    half: ['metade', 'meio'], full: ['maximo', 'ao maximo', 'no maximo', 'total'], low: ['minimo', 'fraquinha', 'fraquinho'],
    ask: ['esta', 'estao', 'ta', 'tem', 'qual'],
    colors: { red: ['vermelho', 'vermelha'], blue: ['azul'], green: ['verde'], yellow: ['amarelo', 'amarela'], orange: ['laranja'], purple: ['roxo', 'roxa', 'violeta', 'lilas'], pink: ['rosa', 'rosado'], white: ['branco', 'branca'], cyan: ['ciano', 'turquesa'], warm: ['quente', 'amarelada'], cool: ['fria', 'frio', 'fresca'], neutral: ['natural', 'neutra'] },
  },
  ru: {
    on: ['включи*', 'зажги', 'зажечь', 'запусти', 'вруби', 'включить', 'включай', 'открой свет'],
    off: ['выключи*', 'погаси', 'погасить', 'отключи*', 'выруби', 'выключить', 'потуши', 'останови'],
    up: ['ярче', 'увеличь', 'прибавь', 'добавь', 'сделай ярче', 'больше света'],
    down: ['тусклее', 'приглуши', 'убавь', 'уменьши', 'сделай тусклее', 'меньше света', 'темнее'],
    open: ['открой', 'открыть', 'подними', 'подними*'],
    close: ['закрой', 'закрыть', 'опусти', 'опусти*'],
    light: ['свет', 'света', 'лампа', 'лампу', 'лампы', 'лампочк*', 'освещение', 'люстр*', 'подсветк*', 'светильник*', 'торшер*', 'ночник*'],
    fan: ['вентилятор*'],
    ac: ['кондиционер*', 'обогреватель', 'отопление', 'термостат', 'климат', 'батаре*'],
    tv: ['телевизор*', 'телек', 'тв', 'телик'],
    cover: ['штор*', 'жалюзи', 'гараж*', 'ворота', 'рольставни'],
    plug: ['розетк*', 'выключател*', 'чайник', 'кофеварк*'],
    scene: ['сцен*', 'режим', 'сценари*', 'режим кино', 'режим ночь', 'спокойной ночи', 'доброе утро'],
    all: ['всё', 'все', 'всю', 'весь', 'везде', 'во всём доме'],
    percent: ['процент*', '%'],
    degrees: ['градус*'],
    half: ['половин*', 'пополам'], full: ['максимум', 'на максимум', 'полностью', 'на полную'], low: ['минимум', 'на минимум'],
    ask: ['включен', 'включён', 'включена', 'выключен', 'горит', 'сколько', 'какая'],
    colors: { red: ['красн*', 'красный'], blue: ['син*', 'синий'], green: ['зелен*', 'зелён*'], yellow: ['желт*', 'жёлт*'], orange: ['оранжев*'], purple: ['фиолетов*', 'пурпурн*'], pink: ['розов*'], white: ['бел*'], cyan: ['голуб*', 'бирюзов*'], warm: ['тепл*', 'тёпл*'], cool: ['холодн*', 'дневн*'], neutral: ['нейтральн*', 'естественн*'] },
  },
  vi: {
    on: ['bat', 'mo', 'kich hoat'],
    off: ['tat', 'ngat', 'ngung'],
    up: ['sang hon', 'tang', 'lon hon', 'them sang', 'sang len'],
    down: ['toi hon', 'giam', 'mo hon', 'nho hon', 'bot sang', 'dim'],
    open: ['mo', 'keo len', 'nang len', 'mo ra'],
    close: ['dong', 'dong lai', 'keo xuong', 'ha xuong'],
    light: ['den', 'bong den', 'den led', 'anh sang', 'den ngu', 'den ban'],
    fan: ['quat'],
    ac: ['dieu hoa', 'may lanh', 'may dieu hoa', 'may suoi', 'lo suoi', 'dieu hoa nhiet do'],
    tv: ['tivi', 'ti vi', 'tv', 'truyen hinh', 'man hinh'],
    cover: ['rem', 'rem cua', 'cua cuon', 'cua', 'cong', 'gara', 'cua gara'],
    plug: ['o cam', 'cong tac', 'am dun', 'noi com'],
    scene: ['canh', 'kich ban', 'che do', 'che do phim', 'che do dem', 'chuc ngu ngon', 'chao buoi sang'],
    all: ['tat ca', 'moi thu', 'ca nha', 'toan bo'],
    percent: ['phan tram', '%'],
    degrees: ['do', 'do c'],
    half: ['mot nua', 'nua'], full: ['toi da', 'het co', 'het muc', 'sang nhat'], low: ['toi thieu', 'it nhat', 'mo mo'],
    ask: ['co', 'dang', 'phai khong', 'bao nhieu'],
    colors: { red: ['mau do', 'do'], blue: ['xanh duong', 'mau xanh duong'], green: ['xanh la', 'mau xanh la'], yellow: ['vang', 'mau vang'], orange: ['cam', 'mau cam'], purple: ['tim', 'mau tim'], pink: ['hong', 'mau hong'], white: ['trang', 'mau trang'], cyan: ['xanh ngoc', 'xanh lo'], warm: ['am', 'vang am', 'anh sang am'], cool: ['lanh', 'trang lanh'], neutral: ['trung tinh', 'tu nhien'] },
  },
  ja: {
    on: ['つけ', '点け', 'オン', '点灯', '入れて', '付け'],
    off: ['消し', 'けし', '消して', 'オフ', '切って', '切る', '消灯', '消す', 'とめて', '止めて'],
    up: ['明るく', 'あかるく', '上げて', '強く', 'もっと明るく'],
    down: ['暗く', 'くらく', '下げて', '弱く', '落として', '薄暗く'],
    open: ['開けて', '開いて', '開ける', 'あけて', '上げて', '開け'],
    close: ['閉めて', '閉じて', '閉める', 'しめて', '下ろして', '閉め', '下げて'],
    light: ['電気', '照明', 'ライト', '明かり', 'あかり', '灯り', '電球', 'でんき', 'ランプ', 'スタンド'],
    fan: ['扇風機', 'ファン', 'せんぷうき', 'サーキュレーター'],
    ac: ['エアコン', '冷房', '暖房', 'クーラー', 'ヒーター', 'ストーブ', 'れいぼう', 'だんぼう', '空調', 'サーモ'],
    tv: ['テレビ', 'tv', 'てれび', 'ティーヴィー'],
    cover: ['カーテン', 'ブラインド', 'シャッター', 'ガレージ', '雨戸', 'かーてん'],
    plug: ['コンセント', 'プラグ', 'スイッチ', 'ケトル', 'コーヒーメーカー'],
    scene: ['シーン', 'モード', 'おやすみ', 'おはよう', 'ムード', 'ルーティン'],
    all: ['全部', 'すべて', '全て', '全部の', 'ぜんぶ', '家中', '家全体', '全ての'],
    percent: ['パーセント', '%', '％'],
    degrees: ['度', 'ど'],
    half: ['半分', 'はんぶん'], full: ['最大', 'まっくす', '全開', 'フル', '最大に'], low: ['最小', '最低', '常夜灯'],
    ask: ['ついて', 'ついてる', 'つけた', '消えて', '何度', 'いくつ', 'ですか', 'かな'],
    colors: { red: ['赤', 'あか'], blue: ['青', 'あお'], green: ['緑', 'みどり'], yellow: ['黄', 'きいろ'], orange: ['オレンジ', 'だいだい'], purple: ['紫', 'むらさき'], pink: ['ピンク'], white: ['白', 'しろ'], cyan: ['水色', 'みずいろ', 'シアン'], warm: ['暖色', '電球色', 'あたたかい', '温かい'], cool: ['寒色', '昼光色', '冷たい'], neutral: ['昼白色', '自然'] },
  },
  de: {
    on: ['an', 'ein', 'einschalten', 'anschalten', 'anmachen', 'aktivier*', 'starte*'],
    off: ['aus', 'ausschalten', 'ausmachen', 'abschalten', 'deaktivier*', 'stopp*', 'loesch*'],
    up: ['heller', 'aufhellen', 'erhoehe*', 'mehr licht', 'hoch'],
    down: ['dunkler', 'dimm*', 'verringere*', 'weniger licht', 'runter', 'abdunkeln'],
    open: ['oeffne*', 'auf', 'aufmachen', 'hoch', 'hochfahren'],
    close: ['schliess*', 'zu', 'zumachen', 'runter', 'herunterfahren'],
    light: ['licht', 'lichter', 'lampe', 'lampen', 'beleuchtung', 'leuchte*', 'birne*', 'led', 'leds'],
    fan: ['ventilator*', 'luefter'],
    ac: ['klimaanlage', 'klima', 'heizung', 'thermostat', 'heizkoerper', 'ac', 'heizluefter'],
    tv: ['fernseher', 'tv', 'fernsehen', 'bildschirm', 'glotze'],
    cover: ['rolladen', 'rolllaeden', 'rollo', 'rollos', 'jalousie*', 'vorhang', 'vorhaenge', 'garage', 'garagentor', 'tor'],
    plug: ['steckdose*', 'schalter', 'kaffeemaschine', 'wasserkocher'],
    scene: ['szene*', 'stimmung', 'routine*', 'kinomodus', 'nachtmodus', 'partymodus', 'gute nacht', 'guten morgen'],
    all: ['alle', 'alles', 'ueberall', 'das ganze haus', 'ganze haus'],
    percent: ['prozent', '%'],
    degrees: ['grad'],
    half: ['haelfte', 'halb'], full: ['maximal', 'volle', 'voll', 'ganz hell'], low: ['minimal', 'minimum', 'ganz wenig'],
    ask: ['ist', 'sind', 'brennt', 'laeuft', 'wie viel', 'wie hoch'],
    colors: { red: ['rot'], blue: ['blau'], green: ['gruen'], yellow: ['gelb'], orange: ['orange'], purple: ['lila', 'violett'], pink: ['rosa', 'pink'], white: ['weiss'], cyan: ['tuerkis', 'cyan'], warm: ['warm', 'warmweiss'], cool: ['kalt', 'kuehl', 'kaltweiss'], neutral: ['neutral', 'natuerlich'] },
  },
  it: {
    on: ['accendi*', 'attiva*', 'metti', 'mettere', 'dai luce', 'illumina*', 'avvia*'],
    off: ['spegni*', 'disattiva*', 'togli', 'staccare', 'stacca', 'ferma*', 'chiudi la luce'],
    up: ['aumenta*', 'piu luce', 'piu forte', 'piu luminos*', 'alza la luce', 'schiarisci'],
    down: ['abbassa*', 'diminuisci*', 'riduci*', 'meno luce', 'attenua*', 'oscura*', 'soffusa'],
    open: ['apri', 'aprire', 'aprite', 'alza', 'alzare', 'solleva*'],
    close: ['chiudi', 'chiudere', 'chiudete', 'abbassa', 'abbassare', 'cala'],
    light: ['luce', 'luci', 'lampada*', 'lampadin*', 'illuminazione', 'led', 'faretto', 'faretti', 'abat jour', 'lampadario'],
    fan: ['ventilator*', 'ventola*'],
    ac: ['condizionatore*', 'climatizzatore*', 'aria condizionata', 'riscaldamento', 'termosifone*', 'termostato', 'clima', 'stufa'],
    tv: ['tv', 'televisione', 'televisore', 'tele', 'schermo'],
    cover: ['tapparell*', 'tend*', 'serrand*', 'garage', 'cancello', 'basculante', 'veneziana*'],
    plug: ['presa*', 'spina', 'interruttore*', 'caffettiera', 'bollitore'],
    scene: ['scena*', 'ambiente*', 'routine', 'modalita cinema', 'modalita film', 'modalita notte', 'buonanotte', 'buona notte', 'buongiorno'],
    all: ['tutto', 'tutte', 'tutti', 'tutta la casa', 'tutta', 'la casa'],
    percent: ['per cento', 'percento', '%'],
    degrees: ['gradi', 'grado'],
    half: ['meta', 'a meta'], full: ['massimo', 'al massimo', 'al max', 'pieno'], low: ['minimo', 'al minimo', 'pochissimo'],
    ask: ['e', 'sono', 'ce', 'acceso', 'accesa', 'quanti', 'quanto', 'che temperatura'],
    colors: { red: ['rosso', 'rossa'], blue: ['blu'], green: ['verde'], yellow: ['giallo', 'gialla'], orange: ['arancione', 'arancio'], purple: ['viola', 'lilla'], pink: ['rosa', 'fucsia'], white: ['bianco', 'bianca'], cyan: ['azzurro', 'azzurra', 'turchese', 'ciano'], warm: ['caldo', 'calda'], cool: ['freddo', 'fredda', 'fresca'], neutral: ['naturale', 'neutro', 'neutra'] },
  },
};

// Home Assistant's own color names and white temperatures
const COLOR_DATA = {
  red: { color_name: 'red' }, blue: { color_name: 'blue' }, green: { color_name: 'green' }, yellow: { color_name: 'yellow' },
  orange: { color_name: 'orange' }, purple: { color_name: 'purple' }, pink: { color_name: 'hotpink' }, white: { color_temp_kelvin: 4500 },
  cyan: { color_name: 'cyan' }, warm: { color_temp_kelvin: 2700 }, cool: { color_temp_kelvin: 6000 }, neutral: { color_temp_kelvin: 4000 },
};

// Words that carry no meaning for this: "por favor", "can you", "la", "the"… (dropped before looking for a room's name)
const FILLER = {
  es: ['por', 'favor', 'puedes', 'podrias', 'quiero', 'que', 'me', 'te', 'la', 'el', 'los', 'las', 'del', 'de', 'en', 'a', 'al', 'un', 'una', 'mi', 'mis', 'tu', 'si', 'ya', 'ahora', 'oye', 'hey', 'capri', 'y', 'o', 'es'],
  en: ['please', 'can', 'could', 'you', 'would', 'the', 'a', 'an', 'my', 'in', 'of', 'to', 'for', 'me', 'hey', 'capri', 'and', 'it', 'on', 'off', 'at', 'is', 'are', 'now', 'up', 'down'],
  fr: ['s il', 'te', 'plait', 'peux', 'tu', 'pourrais', 'la', 'le', 'les', 'l', 'de', 'du', 'des', 'en', 'dans', 'mon', 'ma', 'mes', 'a', 'au', 'un', 'une', 'et', 'capri', 'maintenant'],
  pt: ['por', 'favor', 'pode', 'voce', 'poderia', 'a', 'o', 'as', 'os', 'da', 'de', 'do', 'das', 'dos', 'na', 'no', 'em', 'um', 'uma', 'meu', 'minha', 'e', 'capri', 'agora', 'pra', 'para'],
  ru: ['пожалуйста', 'можешь', 'мне', 'в', 'на', 'и', 'капри', 'сейчас', 'ка', 'свою', 'мою', 'моей'],
  vi: ['xin', 'vui', 'long', 'giup', 'minh', 'cua', 'o', 'trong', 'phong', 'nhe', 'di', 'giùm', 'capri', 'cho'],
  ja: [],
  de: ['bitte', 'kannst', 'du', 'koenntest', 'die', 'der', 'das', 'den', 'dem', 'im', 'in', 'mein', 'meine', 'mir', 'und', 'capri', 'jetzt', 'mal'],
  it: ['per', 'favore', 'puoi', 'potresti', 'la', 'il', 'lo', 'le', 'i', 'gli', 'del', 'della', 'di', 'in', 'nel', 'nella', 'mia', 'mio', 'un', 'una', 'e', 'capri', 'adesso', 'ora'],
};

const QUESTION_START = {
  es: /^(?:esta|estan|hay|sigue|siguen|queda|queda|cual|que (?:temperatura|luces|esta))\b|\besta (?:prendid|encendid|apagad|abiert|cerrad)\w*|\bestan (?:prendid|encendid|apagad)\w*/,
  en: /^(?:is|are|was|were|does|did|what(?:s| is| are)|which|how (?:warm|hot|cold|bright))\b/,
  fr: /^(?:est ?-?ce|est|sont|quelle|quel|combien)\b|\best (?:allum|eteint|ouvert|ferm)\w*|\bsont (?:allum|eteint)\w*/,
  pt: /^(?:esta|estao|ta|tem|qual|quais)\b|\besta (?:ligad|apagad|acesa|aberta|fechad)\w*/,
  ru: /^(?:включен[аоы]?|горит|какая|сколько|открыт[аоы]?)\b|\b(?:включен[аоы]?|выключен[аоы]?|горит)\s*\??$/,
  vi: /^(?:co|dang)\b|\b(?:co )?(?:dang )?(?:bat|tat|mo|dong) (?:khong|chua)\s*$|\bphai khong\s*$/,
  ja: /(?:ついて(?:る|いる)?(?:\?|？|か)?$|消えて(?:る|いる)?(?:\?|？|か)?$|ですか$|[？?]$|かな$|いくつ|何度)/u,
  de: /^(?:ist|sind|brennt|laeuft|wie (?:warm|hoch|hell|viel)|welche)\b|\bist (?:an|aus|ein|offen|zu)\s*$/,
  it: /^(?:e|sono|c e|ce|quanti|quanto|che|come)\b|\be (?:acces|spent|apert|chius)\w*|\bsono (?:acces|spent)\w*/,
};

const DOMAINS = ['light', 'fan', 'ac', 'tv', 'cover', 'plug'];
// What Home Assistant calls each (a plug might be a switch or an input_boolean)
export const HA_DOMAINS = { light: ['light'], fan: ['fan'], ac: ['climate'], tv: ['media_player'], cover: ['cover'], plug: ['switch', 'input_boolean'], scene: ['scene', 'script'] };
// "the lights" (more than one, so: all of them when no room is named)
const PLURAL = /^(?:luces|lights|lumieres|lampes|luzes|lichter|lampen|luci|лампы|огни|đèn)$/u;

// The same room in every language: "la luz de la sala" is "Living Room Light" in a house set up in English
const ROOMS = [
  ['living', 'sala', 'salon', 'living', 'livingroom', 'lounge', 'wohnzimmer', 'гостиная', 'гостиной', 'khach', 'リビング', 'soggiorno', 'estar', 'sala de estar', 'sejour'],
  ['bedroom', 'cuarto', 'recamara', 'habitacion', 'dormitorio', 'alcoba', 'bedroom', 'chambre', 'quarto', 'спальня', 'спальне', 'ngu', '寝室', 'schlafzimmer', 'camera', 'camera da letto', 'pieza'],
  ['kitchen', 'cocina', 'kitchen', 'cuisine', 'cozinha', 'кухня', 'кухне', 'bep', 'キッチン', '台所', 'kueche', 'cucina'],
  ['bathroom', 'bano', 'bathroom', 'toilet', 'wc', 'salle de bain', 'banheiro', 'ванная', 'ванной', 'phong tam', 'バス', 'お風呂', 'badezimmer', 'bad', 'bagno', 'aseo'],
  ['office', 'oficina', 'escritorio', 'estudio', 'office', 'study', 'bureau', 'escritorio', 'кабинет', 'van phong', '書斎', 'buero', 'ufficio', 'despacho'],
  ['dining', 'comedor', 'dining', 'salle a manger', 'sala de jantar', 'столовая', 'esszimmer', 'sala da pranzo'],
  ['hall', 'pasillo', 'hallway', 'hall', 'corridor', 'couloir', 'corredor', 'коридор', 'hanh lang', '廊下', 'flur', 'corridoio', 'entrada', 'entry', 'entrance'],
  ['garden', 'jardin', 'terraza', 'patio', 'garden', 'balcon', 'balcony', 'jardim', 'varanda', 'сад', 'vuon', '庭', 'garten', 'giardino', 'balcone', 'exterior', 'outside'],
  ['kids', 'ninos', 'nino', 'kids', 'children', 'enfants', 'criancas', 'детская', 'phong be', '子供部屋', 'kinderzimmer', 'bambini', 'infantil'],
  ['garage', 'garaje', 'cochera', 'garage', 'garagem', 'гараж', 'gara', 'ガレージ', 'garagen'],
];
const roomOf = (w) => ROOMS.find((r) => r.slice(1).some((x) => norm(x) === w))?.[0] || w;

const near = (a, b) => {
  if (a === b) return true;
  if (CJK.test(a) || CJK.test(b)) return a.includes(b) || b.includes(a);
  const m = Math.min(a.length, b.length);
  if (m >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  return m >= 5 && distance(a, b, 1) <= 1;
};

/** What was meant: null when it isn't about the house, else { action, domains, all, brightness, color, temp, rest… }. */
// (1.17 audit) «recuérdame apagar la luz» / «recuérdame pagar la luz el 15» is a reminder (or a payment), not an order for the lights
const REMINDER_START = /^(?:(?:capri|oye capri|hey capri)[ ,]+)?(?:por favor[ ,]+)?(?:recu[eé]rda(?:me|nos)?|remind me|rappelle[- ]moi|lembra(?:-me| me)?|erinnere mich|ricordami|напомни(?:ть)?(?: мне)?|nhắc tôi|nhắc mình|リマインド)\b/iu;
const PAYING = /\b(?:pagar|pago|pagu[eé]|pay|paid|payer|payé|bezahl\w*|pagare)\b/iu;
export function parse(text, lang = 'es') {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  if (REMINDER_START.test(raw) || PAYING.test(raw)) return null;
  const order = [lang, ...Object.keys(LEX).filter((l) => l !== lang)];
  let best = null;
  for (const l of order) {
    const got = parseIn(raw, l);
    if (got && (!best || got.score > best.score)) best = got;
    if (best && l === lang && best.score >= 3) break; // said in the app's language: no need to look further
  }
  return best && best.score >= 3 ? best : null;
}

function parseIn(raw, lang) {
  const lex = LEX[lang];
  const said = norm(raw);
  const tokens = said.split(' ').filter(Boolean);
  if (!tokens.length || (tokens.length > 18 && !CJK.test(said))) return null;
  const hits = (list) => any(said, list, tokens);

  const domains = DOMAINS.filter((d) => hits(lex[d]));
  // a scene by its noun ("escena", "scene"), or by a name with "activate": a greeting ("buenas noches") is not one
  const sceneNoun = hits(lex.scene.filter((e) => GENERIC_SCENE.test(norm(e))));
  const scene = sceneNoun || (hits(lex.on) && hits(lex.scene));
  const hasDomain = domains.length > 0;
  if (!hasDomain && !scene) return null;
  const all = hits(lex.all);
  const light = domains.includes('light');

  const colorKey = Object.keys(lex.colors).find((c) => hits(lex.colors[c]));
  const num = /(\d{1,3})(?:[.,]\d+)?\s*(%|％)?/.exec(raw);
  const percentWord = num && lex.percent.map((p) => norm(p)).filter((p) => p !== '%').some((p) => new RegExp(`${num[1]}\\s*${p}`, 'u').test(said));
  const percentSaid = Boolean(num && (num[2] || percentWord));
  const degreesSaid = Boolean(num && lex.degrees.some((d) => new RegExp(`${num[1]}\\s*${norm(d)}`, 'u').test(said) || (CJK.test(d) && said.includes(`${num[1]}${d}`))));
  let brightness = null;
  if (num && percentSaid && Number(num[1]) <= 100) brightness = Number(num[1]);
  else if (hits(lex.half) && (light || domains.includes('fan') || domains.includes('cover'))) brightness = 50;
  else if (hits(lex.full) && light && !all) brightness = 100;
  else if (hits(lex.low) && light && !hits(lex.down)) brightness = 15;
  else if (num && light && !domains.includes('ac') && Number(num[1]) >= 1 && Number(num[1]) <= 100) brightness = Number(num[1]);
  let temp = null;
  if (domains.includes('ac') && num && (degreesSaid || (!percentSaid && Number(num[1]) >= 10 && Number(num[1]) <= 35))) temp = Number(num[1]);

  const on = hits(lex.on);
  const off = hits(lex.off);
  const up = hits(lex.up);
  const down = hits(lex.down);
  const onlyCover = hasDomain && domains.every((d) => d === 'cover');
  let action = null;
  if (onlyCover) {
    const open = hits(lex.open);
    const close = hits(lex.close);
    if (open && !close) action = 'open';
    else if (close && !open) action = 'close';
    else if (open && close) action = lastAt(said, lex.open, tokens) > lastAt(said, lex.close, tokens) ? 'open' : 'close';
    else if (off) action = 'close';
    else if (on) action = 'open';
    else if (brightness != null) action = 'set';
  } else if (!hasDomain) {
    action = 'scene';
  } else {
    if (off && !on) action = 'off';
    else if (on && !off) action = 'on';
    else if (on && off) action = lastAt(said, lex.off, tokens) > lastAt(said, lex.on, tokens) ? 'off' : 'on';
    else if (up && !down) action = 'up';
    else if (down && !up) action = 'down';
    if (!action && (colorKey || brightness != null || temp != null)) action = 'set';
    if (action === 'on' && ((colorKey && light) || brightness != null || temp != null)) action = 'set';
  }
  const asking = QUESTION_START[lang].test(said) || (/[?？¿]/.test(raw) && !on && !off) || (hits(lex.ask) && !on && !off && !up && !down);
  if (asking && (!(on || off) || QUESTION_START[lang].test(said))) action = hasDomain ? 'status' : action;
  if (!action) return null;
  if (!hasDomain && all) return null;

  let score = 2 + (action !== 'status' ? 1 : 0) + (tokens.length <= 8 || CJK.test(said) ? 1 : 0);
  if (!hasDomain) score -= 1; // a scene alone: only when one of yours has that name (home.js decides)
  const kelvin = colorKey && COLOR_DATA[colorKey].color_temp_kelvin;
  return {
    lang, action, domains: hasDomain ? domains : ['scene'], all, brightness, temp,
    color: colorKey && !kelvin ? colorKey : null, kelvin: kelvin || null,
    plural: tokens.some((t) => PLURAL.test(t)),
    sceneOnly: !hasDomain,
    rest: restOf(said, tokens, lex, lang),
    said, score,
  };
}

function lastAt(said, list, tokens) {
  let at = -1;
  for (const e of list) if (has(said, e, tokens)) at = Math.max(at, said.lastIndexOf(norm(e.replace(/\*$/, '')).split(' ').pop()));
  return at;
}

const GENERIC_SCENE = /^(?:escena|scene|scenes|szene|scena|cena|сцен|canh|シーン|routine|rutina|rotina|ambiance|ambiente|mood|stimmung)/u;
function restOf(said, tokens, lex, lang) {
  const known = new Set();
  const stems = [];
  const add = (list) => list.forEach((e) => {
    norm(e.replace(/\*$/, '')).split(' ').forEach((w) => known.add(w));
    if (e.endsWith('*')) stems.push(norm(e.slice(0, -1)));
  });
  ['on', 'off', 'up', 'down', 'open', 'close', 'light', 'fan', 'ac', 'tv', 'cover', 'plug', 'all', 'percent', 'degrees', 'half', 'full', 'low', 'ask'].forEach((k) => add(lex[k]));
  add(lex.scene.filter((e) => GENERIC_SCENE.test(norm(e))));
  Object.values(lex.colors).forEach(add);
  (FILLER[lang] || []).forEach((w) => known.add(norm(w)));
  if (CJK.test(said)) {
    let r = said;
    const every = [...Object.entries(lex).filter(([k]) => k !== 'colors').flatMap(([, v]) => v), ...Object.values(lex.colors).flat()].filter(Boolean).sort((a, b) => b.length - a.length);
    for (const e of every) r = r.split(norm(e.replace(/\*$/, ''))).join(' ');
    r = r.replace(/[をがはにでのもと、。]+/gu, ' ').replace(/capri|カプリ|かぷり/gu, ' ').replace(/\d+/g, ' ');
    return r.split(/\s+/).filter(Boolean);
  }
  return tokens.filter((w) => !known.has(w) && !stems.some((st) => st.length >= 4 && w.startsWith(st)) && !/^\d+%?$/.test(w) && w.length > 1 && !/^(?:capri|kapri|капри)$/.test(w));
}

// ---------------------------------------------------------------------------------------------------------------
// Which of your devices

// words of a device's own name that tell its kind, not which one it is
const KIND_WORDS = new Set(['light', 'lights', 'luz', 'luces', 'lampara', 'lamp', 'switch', 'fan', 'ventilador', 'de', 'la', 'el', 'del', 'the', 'of', 'a', 'en', 'in', 'tv', 'television', 'plug', 'enchufe', 'cover', 'persiana', 'blinds', 'blind', 'curtain', 'cortina', 'climate', 'ac', 'aire', 'luzes', 'lampada', 'licht', 'lampe', 'luce']);

function ownWords(entity) {
  return words(`${entity.name || ''} ${entity.area || ''}`).filter((w) => !KIND_WORDS.has(w) && w.length > 1).map(roomOf);
}

/** How much of this device's name was said (0 = none). */
function matchScore(entity, rest) {
  const own = ownWords(entity);
  if (!own.length) return 0;
  const said = rest.flatMap((r) => words(r)).map(roomOf);
  const hit = own.filter((w) => said.some((s) => near(w, s))).length;
  if (!hit) return 0;
  return hit / own.length + (hit === own.length ? 0.5 : 0);
}

/**
 * Which ones: { ids } (maybe several: "las luces" of a room, or all of them), { ask: [names] } when it isn't clear,
 * { none: true } when you have nothing of that kind.
 */
export function choose(parsed, entities) {
  const kinds = new Set(parsed.domains.flatMap((d) => HA_DOMAINS[d] || []));
  const kind = entities.filter((e) => kinds.has(e.domain));
  if (!kind.length) return { none: true, ids: [] };
  const scored = kind.map((e) => ({ e, s: matchScore(e, parsed.rest) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  if (scored.length) {
    const top = scored[0].s;
    return { ids: scored.filter((x) => x.s >= top - 0.01).map((x) => x.e.id) };
  }
  if (parsed.sceneOnly) return { none: true, ids: [] }; // a scene that none of yours is called that
  // nothing named. All of them, said so ("todas", "the lights") or when it's the only one
  if (parsed.all || parsed.plural || kind.length === 1) return { ids: kind.map((e) => e.id), everything: kind.length > 1 };
  // "la luz" with several: the one that makes sense (the one that's on, to turn off…)
  const wantOff = ['off', 'down', 'close'].includes(parsed.action);
  const wantOn = ['on', 'set', 'up', 'open'].includes(parsed.action);
  const fit = kind.filter((e) => (wantOff ? !['off', 'closed', 'idle', 'unavailable'].includes(e.state) : wantOn ? ['off', 'closed', 'idle'].includes(e.state) : true));
  if (fit.length === 1) return { ids: [fit[0].id] };
  return { ask: kind.map((e) => e.name).slice(0, 8), ids: [] };
}

/** The Home Assistant calls for it: [{ domain, service, data }]. */
export function plan(parsed, ids, entities) {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const groups = new Map();
  for (const id of ids) {
    const e = byId.get(id);
    if (!e) continue;
    groups.set(e.domain, [...(groups.get(e.domain) || []), e]);
  }
  const calls = [];
  for (const [domain, list] of groups) {
    const entity_id = list.map((e) => e.id);
    const call = (service, data = {}, ids = entity_id) => calls.push({ domain, service, data: { entity_id: ids, ...data } });
    const turn = (service) => call(service);
    switch (parsed.action) {
      case 'on': turn('turn_on'); break;
      case 'off': turn('turn_off'); break;
      case 'scene': turn('turn_on'); break;
      case 'up':
        if (domain === 'light') call('turn_on', { brightness_step_pct: 25 });
        else if (domain === 'media_player') call('volume_up');
        else if (domain === 'fan') call('increase_speed');
        else if (domain === 'climate') list.forEach((e) => call('set_temperature', { temperature: Math.round(((e.target ?? e.current ?? 22) + 1) * 2) / 2 }, [e.id]));
        else turn('turn_on');
        break;
      case 'down':
        if (domain === 'light') call('turn_on', { brightness_step_pct: -25 });
        else if (domain === 'media_player') call('volume_down');
        else if (domain === 'fan') call('decrease_speed');
        else if (domain === 'climate') list.forEach((e) => call('set_temperature', { temperature: Math.round(((e.target ?? e.current ?? 22) - 1) * 2) / 2 }, [e.id]));
        else turn('turn_off');
        break;
      case 'open': call(domain === 'cover' ? 'open_cover' : 'turn_on'); break;
      case 'close': call(domain === 'cover' ? 'close_cover' : 'turn_off'); break;
      case 'set':
        if (domain === 'light') {
          const data = {};
          if (parsed.brightness != null) data.brightness_pct = Math.max(1, Math.min(100, parsed.brightness));
          if (parsed.color) Object.assign(data, COLOR_DATA[parsed.color]);
          if (parsed.kelvin) data.color_temp_kelvin = parsed.kelvin;
          call('turn_on', data);
        } else if (domain === 'climate') {
          if (parsed.temp != null) call('set_temperature', { temperature: parsed.temp });
          else turn('turn_on');
        } else if (domain === 'fan' && parsed.brightness != null) call('set_percentage', { percentage: parsed.brightness });
        else if (domain === 'cover' && parsed.brightness != null) call('set_cover_position', { position: parsed.brightness });
        else if (domain === 'media_player' && parsed.brightness != null) call('volume_set', { volume_level: parsed.brightness / 100 });
        else turn('turn_on');
        break;
      default: break;
    }
  }
  return calls;
}

/** What a call from her AI may be: a few services on a few kinds of device, nothing else. */
export const ALLOWED = {
  light: ['turn_on', 'turn_off', 'toggle'], switch: ['turn_on', 'turn_off', 'toggle'], input_boolean: ['turn_on', 'turn_off', 'toggle'],
  fan: ['turn_on', 'turn_off', 'toggle', 'set_percentage', 'increase_speed', 'decrease_speed'],
  climate: ['turn_on', 'turn_off', 'set_temperature', 'set_hvac_mode'],
  cover: ['open_cover', 'close_cover', 'stop_cover', 'set_cover_position', 'toggle'],
  media_player: ['turn_on', 'turn_off', 'volume_up', 'volume_down', 'volume_set', 'media_play', 'media_pause', 'media_next_track'],
  scene: ['turn_on'], script: ['turn_on'],
};

/** A call she was asked to make, kept only if it's one of those, on a device you have. */
export function vet(call, entities) {
  if (!call || typeof call !== 'object') return null;
  const [domain, service] = String(call.service || '').split('.');
  const ids = [].concat(call.entity_id || call.entity || []).map(String);
  if (!ALLOWED[domain]?.includes(service) || !ids.length) return null;
  const known = new Set(entities.map((e) => e.id));
  if (!ids.every((id) => id.startsWith(`${domain}.`) && known.has(id))) return null;
  const data = {};
  const src = call.data && typeof call.data === 'object' ? call.data : {};
  const keep = ['brightness_pct', 'brightness_step_pct', 'color_name', 'color_temp_kelvin', 'rgb_color', 'temperature', 'percentage', 'position', 'volume_level', 'hvac_mode'];
  for (const k of keep) if (src[k] != null) data[k] = src[k];
  return { domain, service, data: { entity_id: ids, ...data } };
}

export const WORDS = LEX;
export const PURE = { words, distance, roomOf };
