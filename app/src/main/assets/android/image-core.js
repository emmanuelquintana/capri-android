// Capri makes pictures from chat (1.17.0): "dibuja un círculo azul", "crea una imagen de un dragón para ibisPaint".
// This is the part that needs no window and no network: it reads the request in her 9 languages, decides whether it is
// a simple shape she draws herself (circle, square, triangle, star, heart… in one colour) or something elaborate that
// goes to an image AI, draws the simple ones pixel by pixel, and writes the files an art app opens: a PNG and a layered
// PSD (ibisPaint opens both). Pure and self-contained (no imports, no DOM), so it runs the same in the WebView and in
// node --test (tools/tests/image-core.test.mjs). The PC app has the same file.

// ---------------------------------------------------------------------------------------------------------------
// Words, per language. Latin / Cyrillic words must stand alone ("haz" is not "hazaña"); Japanese has no spaces, so
// its words are looked for anywhere.

const VERBS = {
  es: ['dibuja', 'dibújame', 'dibujame', 'dibujar', 'crea', 'créame', 'creame', 'crear', 'haz', 'hazme', 'hacer', 'genera', 'generame', 'genérame', 'generar', 'pinta', 'píntame', 'diseña', 'diseñame', 'quiero', 'necesito', 'dame', 'hazlo'],
  en: ['draw', 'make', 'create', 'generate', 'paint', 'design', 'sketch', 'give me', 'i want', 'i need', 'render'],
  fr: ['dessine', 'dessine-moi', 'dessiner', 'crée', 'crée-moi', 'créer', 'fais', 'fais-moi', 'faire', 'génère', 'générer', 'peins', 'je veux', "j'ai besoin", 'donne-moi'],
  pt: ['desenha', 'desenhe', 'desenhar', 'cria', 'crie', 'criar', 'faz', 'faça', 'fazer', 'gera', 'gere', 'gerar', 'pinta', 'quero', 'preciso', 'me dá', 'me dê'],
  ru: ['нарисуй', 'нарисуйте', 'нарисовать', 'создай', 'создайте', 'создать', 'сделай', 'сделайте', 'сделать', 'сгенерируй', 'сгенерировать', 'хочу', 'мне нужен', 'мне нужна', 'мне нужно'],
  vi: ['vẽ', 'tạo', 'làm', 'cho mình', 'mình muốn', 'tôi muốn', 'cần'],
  ja: ['描いて', '描く', '書いて', '作って', '作成して', '作成', '生成して', '生成', '出して', 'ください', '欲しい', 'ほしい'],
  de: ['zeichne', 'zeichnen', 'erstelle', 'erstell', 'erstellen', 'mach', 'mache', 'machen', 'generiere', 'erzeuge', 'male', 'gestalte', 'ich will', 'ich möchte', 'ich brauche', 'gib mir'],
  it: ['disegna', 'disegnami', 'disegnare', 'crea', 'creami', 'creare', 'fai', 'fammi', 'fare', 'genera', 'generami', 'generare', 'dipingi', 'voglio', 'vorrei', 'mi serve', 'dammi'],
};

const NOUNS = {
  es: ['imagen', 'imágenes', 'imagenes', 'dibujo', 'dibujos', 'ilustración', 'ilustracion', 'ilustraciones', 'arte', 'pintura', 'fondo de pantalla', 'wallpaper', 'logo', 'ícono', 'icono', 'portada', 'boceto', 'sticker', 'pegatina', 'figura', 'forma'],
  en: ['image', 'images', 'picture', 'pictures', 'drawing', 'drawings', 'illustration', 'art', 'artwork', 'painting', 'wallpaper', 'logo', 'icon', 'cover', 'sketch', 'sticker', 'shape'],
  fr: ['image', 'images', 'dessin', 'dessins', 'illustration', 'art', 'peinture', 'fond d’écran', "fond d'écran", 'logo', 'icône', 'icone', 'couverture', 'croquis', 'sticker', 'forme'],
  pt: ['imagem', 'imagens', 'desenho', 'desenhos', 'ilustração', 'ilustracao', 'arte', 'pintura', 'papel de parede', 'wallpaper', 'logo', 'ícone', 'icone', 'capa', 'esboço', 'figurinha', 'forma'],
  ru: ['картинку', 'картинка', 'картинки', 'изображение', 'изображения', 'рисунок', 'рисунка', 'иллюстрацию', 'иллюстрация', 'арт', 'обои', 'логотип', 'иконку', 'набросок', 'стикер', 'фигуру'],
  vi: ['hình ảnh', 'hình', 'ảnh', 'bức tranh', 'tranh', 'hình vẽ', 'minh họa', 'hình nền', 'logo', 'biểu tượng', 'phác thảo', 'nhãn dán'],
  ja: ['画像', 'イラスト', '絵', '写真', 'アート', '壁紙', 'ロゴ', 'アイコン', 'スケッチ', 'ステッカー', '図形'],
  de: ['bild', 'bilder', 'zeichnung', 'illustration', 'kunst', 'gemälde', 'hintergrundbild', 'wallpaper', 'logo', 'symbol', 'cover', 'skizze', 'sticker', 'form'],
  it: ['immagine', 'immagini', 'disegno', 'disegni', 'illustrazione', 'arte', 'dipinto', 'sfondo', 'wallpaper', 'logo', 'icona', 'copertina', 'schizzo', 'sticker', 'forma'],
};

// the simple shapes she draws herself: id -> words per language (singular, and plural where it differs)
export const SHAPES = ['circle', 'square', 'rectangle', 'triangle', 'star', 'heart', 'diamond', 'hexagon', 'line', 'ring', 'cross'];
const SHAPE_WORDS = {
  circle: { es: ['círculo', 'circulo', 'círculos', 'circulos', 'redondel'], en: ['circle', 'circles', 'dot'], fr: ['cercle', 'cercles', 'rond'], pt: ['círculo', 'circulo', 'círculos', 'bola'], ru: ['круг', 'круга', 'кружок', 'окружность'], vi: ['hình tròn', 'vòng tròn'], ja: ['円', '丸'], de: ['kreis', 'kreise', 'kreises'], it: ['cerchio', 'cerchi'] },
  square: { es: ['cuadrado', 'cuadro', 'cuadrados'], en: ['square', 'squares'], fr: ['carré', 'carre', 'carrés'], pt: ['quadrado', 'quadrados'], ru: ['квадрат', 'квадрата'], vi: ['hình vuông'], ja: ['正方形', '四角'], de: ['quadrat', 'quadrate'], it: ['quadrato', 'quadrati'] },
  rectangle: { es: ['rectángulo', 'rectangulo', 'rectángulos'], en: ['rectangle', 'rectangles'], fr: ['rectangle', 'rectangles'], pt: ['retângulo', 'retangulo', 'retângulos'], ru: ['прямоугольник', 'прямоугольника'], vi: ['hình chữ nhật'], ja: ['長方形'], de: ['rechteck', 'rechtecke'], it: ['rettangolo', 'rettangoli'] },
  triangle: { es: ['triángulo', 'triangulo', 'triángulos'], en: ['triangle', 'triangles'], fr: ['triangle', 'triangles'], pt: ['triângulo', 'triangulo', 'triângulos'], ru: ['треугольник', 'треугольника'], vi: ['hình tam giác', 'tam giác'], ja: ['三角'], de: ['dreieck', 'dreiecke'], it: ['triangolo', 'triangoli'] },
  star: { es: ['estrella', 'estrellas'], en: ['star', 'stars'], fr: ['étoile', 'etoile', 'étoiles'], pt: ['estrela', 'estrelas'], ru: ['звезду', 'звезда', 'звезды', 'звёзды', 'звёздочку'], vi: ['ngôi sao', 'sao'], ja: ['星'], de: ['stern', 'sterne'], it: ['stella', 'stelle'] },
  heart: { es: ['corazón', 'corazon', 'corazones'], en: ['heart', 'hearts'], fr: ['cœur', 'coeur', 'cœurs'], pt: ['coração', 'coracao', 'corações'], ru: ['сердце', 'сердечко', 'сердца'], vi: ['trái tim', 'tim'], ja: ['ハート'], de: ['herz', 'herzen'], it: ['cuore', 'cuori'] },
  diamond: { es: ['rombo', 'diamante', 'rombos'], en: ['diamond', 'rhombus', 'diamonds'], fr: ['losange', 'losanges'], pt: ['losango', 'diamante', 'losangos'], ru: ['ромб', 'ромба'], vi: ['hình thoi', 'kim cương'], ja: ['ひし形', 'ダイヤ'], de: ['raute', 'rhombus', 'diamant'], it: ['rombo', 'diamante', 'rombi'] },
  hexagon: { es: ['hexágono', 'hexagono', 'hexágonos'], en: ['hexagon', 'hexagons'], fr: ['hexagone', 'hexagones'], pt: ['hexágono', 'hexagono'], ru: ['шестиугольник', 'шестиугольника'], vi: ['hình lục giác', 'lục giác'], ja: ['六角形', '六角'], de: ['sechseck', 'hexagon'], it: ['esagono', 'esagoni'] },
  line: { es: ['línea', 'linea', 'raya', 'líneas', 'lineas'], en: ['line', 'lines', 'stripe'], fr: ['ligne', 'lignes', 'trait'], pt: ['linha', 'linhas', 'risco'], ru: ['линию', 'линия', 'линии', 'полоску'], vi: ['đường thẳng', 'đường kẻ'], ja: ['線', '直線'], de: ['linie', 'linien', 'strich'], it: ['linea', 'linee', 'riga'] },
  ring: { es: ['anillo', 'aro', 'anillos'], en: ['ring', 'rings', 'donut', 'doughnut'], fr: ['anneau', 'anneaux', 'couronne'], pt: ['anel', 'aro', 'anéis'], ru: ['кольцо', 'кольца'], vi: ['vòng', 'nhẫn'], ja: ['リング', '輪'], de: ['ring', 'ringe'], it: ['anello', 'anelli'] },
  cross: { es: ['cruz', 'cruces', 'signo más', 'más'], en: ['cross', 'plus', 'crosses'], fr: ['croix', 'plus'], pt: ['cruz', 'cruzes', 'mais'], ru: ['крест', 'плюс'], vi: ['chữ thập', 'dấu cộng'], ja: ['十字', 'プラス'], de: ['kreuz', 'plus'], it: ['croce', 'croci', 'più'] },
};

// colours: id -> [r, g, b] and words per language
export const COLORS = {
  red: { rgb: [230, 30, 40], es: ['rojo', 'roja', 'rojos'], en: ['red'], fr: ['rouge'], pt: ['vermelho', 'vermelha'], ru: ['красный', 'красную', 'красная', 'красное'], vi: ['đỏ'], ja: ['赤', 'あか'], de: ['rot', 'rote', 'roter', 'rotes', 'roten'], it: ['rosso', 'rossa'] },
  orange: { rgb: [255, 140, 20], es: ['naranja', 'anaranjado', 'anaranjada'], en: ['orange'], fr: ['orange'], pt: ['laranja'], ru: ['оранжевый', 'оранжевую', 'оранжевая'], vi: ['cam'], ja: ['オレンジ', '橙'], de: ['orange', 'orangene'], it: ['arancione', 'arancio'] },
  yellow: { rgb: [255, 220, 30], es: ['amarillo', 'amarilla'], en: ['yellow'], fr: ['jaune'], pt: ['amarelo', 'amarela'], ru: ['жёлтый', 'желтый', 'жёлтую', 'желтую', 'жёлтая', 'желтая'], vi: ['vàng'], ja: ['黄色', '黄'], de: ['gelb', 'gelbe', 'gelber', 'gelbes', 'gelben'], it: ['giallo', 'gialla'] },
  green: { rgb: [30, 190, 70], es: ['verde', 'verdes'], en: ['green'], fr: ['vert', 'verte'], pt: ['verde'], ru: ['зелёный', 'зеленый', 'зелёную', 'зеленую', 'зелёная', 'зеленая'], vi: ['xanh lá'], ja: ['緑', 'みどり'], de: ['grün', 'gruen', 'grüne', 'grüner', 'grünes', 'grünen'], it: ['verde'] },
  blue: { rgb: [30, 90, 230], es: ['azul', 'azules'], en: ['blue'], fr: ['bleu', 'bleue'], pt: ['azul'], ru: ['синий', 'синюю', 'синяя', 'голубой', 'голубую'], vi: ['xanh dương', 'xanh'], ja: ['青', 'あお'], de: ['blau', 'blaue', 'blauer', 'blaues', 'blauen'], it: ['blu', 'azzurro', 'azzurra'] },
  cyan: { rgb: [20, 210, 230], es: ['celeste', 'cian', 'turquesa'], en: ['cyan', 'turquoise', 'light blue'], fr: ['cyan', 'turquoise', 'bleu clair'], pt: ['ciano', 'turquesa', 'azul claro'], ru: ['бирюзовый', 'бирюзовую'], vi: ['xanh ngọc'], ja: ['水色'], de: ['türkis', 'tuerkis', 'hellblau'], it: ['ciano', 'turchese'] },
  purple: { rgb: [140, 50, 210], es: ['morado', 'morada', 'violeta', 'púrpura', 'purpura'], en: ['purple', 'violet'], fr: ['violet', 'violette', 'pourpre'], pt: ['roxo', 'roxa', 'violeta'], ru: ['фиолетовый', 'фиолетовую', 'фиолетовая'], vi: ['tím'], ja: ['紫', 'むらさき'], de: ['lila', 'violett'], it: ['viola', 'porpora'] },
  pink: { rgb: [255, 105, 180], es: ['rosa', 'rosado', 'rosada', 'rosita'], en: ['pink'], fr: ['rose', 'roses'], pt: ['rosa', 'rosado'], ru: ['розовый', 'розовую', 'розовая'], vi: ['hồng'], ja: ['ピンク', '桃色'], de: ['rosa', 'pink'], it: ['rosa', 'rosato'] },
  black: { rgb: [15, 15, 18], es: ['negro', 'negra'], en: ['black'], fr: ['noir', 'noire'], pt: ['preto', 'preta'], ru: ['чёрный', 'черный', 'чёрную', 'черную', 'чёрная', 'черная'], vi: ['đen'], ja: ['黒', 'くろ'], de: ['schwarz', 'schwarze', 'schwarzer', 'schwarzes', 'schwarzen'], it: ['nero', 'nera'] },
  white: { rgb: [250, 250, 250], es: ['blanco', 'blanca'], en: ['white'], fr: ['blanc', 'blanche'], pt: ['branco', 'branca'], ru: ['белый', 'белую', 'белая'], vi: ['trắng'], ja: ['白', 'しろ'], de: ['weiß', 'weiss', 'weiße', 'weißes', 'weißer'], it: ['bianco', 'bianca'] },
  gray: { rgb: [128, 128, 135], es: ['gris', 'grises'], en: ['gray', 'grey'], fr: ['gris', 'grise'], pt: ['cinza', 'cinzento'], ru: ['серый', 'серую', 'серая'], vi: ['xám'], ja: ['灰色', 'グレー'], de: ['grau', 'graue', 'grauer', 'graues'], it: ['grigio', 'grigia'] },
  brown: { rgb: [120, 72, 40], es: ['café', 'marrón', 'marron', 'castaño'], en: ['brown'], fr: ['marron', 'brun', 'brune'], pt: ['marrom', 'castanho'], ru: ['коричневый', 'коричневую', 'коричневая'], vi: ['nâu'], ja: ['茶色', '茶'], de: ['braun', 'braune'], it: ['marrone', 'bruno'] },
};

// "no background": the picture keeps its transparency (a layer, a sticker)
const TRANSPARENT = {
  es: ['sin fondo', 'fondo transparente', 'transparente', 'fondo vacío'],
  en: ['transparent', 'no background', 'without background', 'without a background', 'cutout'],
  fr: ['sans fond', 'fond transparent', 'transparent', 'transparente'],
  pt: ['sem fundo', 'fundo transparente', 'transparente'],
  ru: ['без фона', 'прозрачный фон', 'прозрачным фоном', 'прозрачный'],
  vi: ['không nền', 'nền trong suốt', 'trong suốt'],
  ja: ['背景なし', '透明', '透過'],
  de: ['ohne hintergrund', 'transparenter hintergrund', 'transparent', 'transparenter'],
  it: ['senza sfondo', 'sfondo trasparente', 'trasparente'],
};

const IBIS = ['ibispaint', 'ibis paint', 'ibis', 'アイビス', 'ибиспейнт'];
const LAYERS = {
  es: ['capas', 'capa', 'psd'], en: ['layers', 'layer', 'psd', 'layered'], fr: ['calques', 'calque', 'psd'], pt: ['camadas', 'camada', 'psd'],
  ru: ['слои', 'слоями', 'слой', 'psd'], vi: ['lớp', 'psd'], ja: ['レイヤー', 'psd'], de: ['ebenen', 'ebene', 'psd'], it: ['livelli', 'livello', 'psd'],
};

// small words that do not make a request elaborate
const FILLER = {
  es: ['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'en', 'con', 'para', 'por', 'favor', 'porfa', 'porfavor', 'capri', 'me', 'te', 'mi', 'que', 'y', 'e', 'solo', 'simple', 'sencillo', 'sencilla', 'pequeño', 'pequeña', 'grande', 'algo', 'ahora', 'quiero', 'hola', 'oye', 'pueda', 'puedas', 'ibispaint', 'archivo', 'formato', 'color', 'colores', 'abrir', 'abra', 'abrirlo', 'usar', 'usarlo', 'fondo', 'blanco', 'blanca'],
  en: ['a', 'an', 'the', 'of', 'in', 'on', 'with', 'for', 'to', 'please', 'plz', 'capri', 'me', 'my', 'and', 'just', 'simple', 'small', 'big', 'something', 'now', 'hey', 'hi', 'can', 'you', 'that', 'ibispaint', 'file', 'format', 'color', 'colour', 'open', 'use', 'it', 'background', 'white'],
  fr: ['un', 'une', 'le', 'la', 'les', 'de', 'du', 'des', 'en', 'avec', 'pour', 'sur', "s'il", 'te', 'plaît', 'plait', 'capri', 'moi', 'mon', 'et', 'juste', 'simple', 'petit', 'petite', 'grand', 'grande', 'quelque', 'chose', 'maintenant', 'salut', 'ibispaint', 'fichier', 'format', 'couleur', 'ouvrir', 'fond', 'blanc', "d'un", "d'une", "l'"],
  pt: ['um', 'uma', 'o', 'a', 'os', 'as', 'de', 'do', 'da', 'em', 'com', 'para', 'por', 'favor', 'capri', 'me', 'meu', 'minha', 'e', 'só', 'simples', 'pequeno', 'pequena', 'grande', 'algo', 'agora', 'oi', 'ibispaint', 'arquivo', 'formato', 'cor', 'abrir', 'fundo', 'branco'],
  ru: ['а', 'в', 'на', 'с', 'для', 'по', 'мне', 'мой', 'и', 'просто', 'простой', 'простую', 'маленькую', 'большую', 'что-нибудь', 'пожалуйста', 'капри', 'привет', 'ibispaint', 'файл', 'формат', 'цвета', 'открыть', 'фон', 'белый'],
  vi: ['một', 'cái', 'của', 'cho', 'với', 'mình', 'tôi', 'và', 'đơn giản', 'nhỏ', 'lớn', 'giúp', 'nhé', 'đi', 'capri', 'ibispaint', 'tệp', 'định dạng', 'màu', 'mở', 'nền', 'trắng'],
  ja: ['を', 'は', 'の', 'で', 'に', 'と', 'が', 'も', 'や', 'ね', 'よ', 'お願い', 'カプリ', 'capri', 'ibispaint', 'ファイル', '色', '開', '背景', '白'],
  de: ['ein', 'eine', 'einen', 'einem', 'der', 'die', 'das', 'den', 'dem', 'von', 'mit', 'für', 'fur', 'bitte', 'capri', 'mir', 'mein', 'meine', 'und', 'nur', 'einfach', 'einfache', 'einfaches', 'klein', 'kleine', 'groß', 'große', 'etwas', 'jetzt', 'hallo', 'ibispaint', 'datei', 'format', 'farbe', 'öffnen', 'hintergrund', 'weißer', 'weiss'],
  it: ['un', 'una', 'uno', 'il', 'lo', 'la', 'i', 'gli', 'le', 'di', 'del', 'della', 'in', 'con', 'per', 'favore', 'capri', 'mi', 'mio', 'mia', 'e', 'solo', 'semplice', 'piccolo', 'piccola', 'grande', 'qualcosa', 'adesso', 'ciao', 'ibispaint', 'file', 'formato', 'colore', 'aprire', 'sfondo', 'bianco'],
};

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const CJK = /[぀-ヿ㐀-鿿]/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// a list of words as one regular expression: longer words first, Latin/Cyrillic words boxed in
function wordsRe(words, flags = 'giu') {
  const list = [...new Set(words)].sort((a, b) => b.length - a.length);
  const boxed = [];
  const loose = [];
  for (const w of list) (CJK.test(w) ? loose : boxed).push(esc(w));
  const parts = [];
  if (boxed.length) parts.push(`(?<![\\p{L}\\p{N}])(?:${boxed.join('|')})(?![\\p{L}\\p{N}])`);
  if (loose.length) parts.push(`(?:${loose.join('|')})`);
  return new RegExp(parts.join('|') || '(?!)', flags);
}

const all = (dict) => LANGS.flatMap((l) => dict[l] || []);
const RE = {
  verbs: wordsRe(all(VERBS)),
  nouns: wordsRe(all(NOUNS)),
  transparent: wordsRe(all(TRANSPARENT)),
  ibis: wordsRe(IBIS),
  layers: wordsRe(all(LAYERS)),
  filler: wordsRe(all(FILLER)),
  shapes: Object.fromEntries(SHAPES.map((s) => [s, wordsRe(all(SHAPE_WORDS[s]))])),
  colors: Object.fromEntries(Object.keys(COLORS).map((c) => [c, wordsRe(all(Object.fromEntries(LANGS.map((l) => [l, COLORS[c][l]]))))])),
};
const test = (re, text) => { re.lastIndex = 0; return re.test(text); };

const normal = (text) => String(text || '').normalize('NFC').toLowerCase().replace(/[“”«»"¡!¿?,.;:()]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * What she was asked, or null when it is not a picture request.
 * { prompt, shape, color, simple, transparent, ibis, psd }
 *  - shape/color: the simple shape and its colour when there is one
 *  - simple: true when she draws it herself (a shape and nothing else); false goes to an image AI
 */
export function parse(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 400) return null;
  const t = normal(raw);
  if (!test(RE.verbs, t)) return null;
  const shape = SHAPES.find((s) => test(RE.shapes[s], t)) || '';
  const hasNoun = test(RE.nouns, t);
  if (!hasNoun && !shape) return null;
  // «haz un círculo» is a picture; «haz una nota» is not (no picture word, no shape word)
  let color = '';
  for (const c of Object.keys(COLORS)) if (test(RE.colors[c], t)) { color = c; break; }
  // the colour that comes first in the sentence wins ("círculo azul con fondo blanco" -> azul)
  let first = Infinity;
  for (const c of Object.keys(COLORS)) {
    RE.colors[c].lastIndex = 0;
    const m = RE.colors[c].exec(t);
    if (m && m.index < first) { first = m.index; color = c; }
  }
  const transparent = test(RE.transparent, t);
  const ibis = test(RE.ibis, t);
  const psd = ibis || test(RE.layers, t);
  // simple = after taking out every word we know, nothing is left to describe
  let rest = t;
  for (const re of [...Object.values(RE.shapes), ...Object.values(RE.colors), RE.transparent, RE.verbs, RE.nouns, RE.ibis, RE.layers, RE.filler]) rest = rest.replace(re, ' ');
  rest = rest.replace(/[\s\d]+/g, ' ').trim();
  const leftover = CJK.test(rest) ? rest.replace(/\s/g, '').length > 3 : rest.split(' ').filter((w) => w.length > 1).length > 0;
  const simple = Boolean(shape) && !leftover;
  const prompt = cleanPrompt(raw);
  return { prompt, shape, color: color || (shape ? 'blue' : ''), simple, transparent, ibis, psd };
}

// the request without her name, the greeting and the "make me a picture of": what goes to the image AI
function cleanPrompt(raw) {
  let s = String(raw).replace(/\s+/g, ' ').trim();
  s = s.replace(/^(?:hey|hola|oye|hi|hello|salut|oi|ciao|hallo)?[\s,]*capri[\s,:]*/i, '');
  const lead = wordsRe([...all(VERBS), ...all(NOUNS), 'una', 'un', 'a', 'an', 'the', 'una', 'de', 'of', 'del', 'me', 'para mí', 'por favor', 'please']);
  let guard = 0;
  while (guard++ < 6) {
    const next = s.replace(new RegExp(`^[\\s,]*${lead.source}`, 'iu'), '');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/[\s,]+$/, '').trim();
  return (s || raw).slice(0, 600);
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing: signed-distance shapes, 1 pixel of soft edge. RGBA bytes, rows from the top.

const SIZE = 1024;

function polygon(points) {
  return (x, y) => {
    // distance to the polygon (negative inside), exact for any simple polygon
    let d = (x - points[0][0]) ** 2 + (y - points[0][1]) ** 2;
    let s = 1;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ex, ey] = [points[j][0] - points[i][0], points[j][1] - points[i][1]];
      const [wx, wy] = [x - points[i][0], y - points[i][1]];
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
      const [bx, by] = [wx - ex * t, wy - ey * t];
      d = Math.min(d, bx * bx + by * by);
      const c1 = y >= points[i][1];
      const c2 = y < points[j][1];
      const c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}

const ngon = (n, r, cx, cy, turn = -Math.PI / 2) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(turn + (i * 2 * Math.PI) / n), cy + r * Math.sin(turn + (i * 2 * Math.PI) / n)]);

function heartPoints(cx, cy, scale) {
  const out = [];
  for (let i = 0; i < 180; i++) {
    const t = (i / 180) * 2 * Math.PI;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    out.push([cx + x * scale, cy - y * scale]);
  }
  return out;
}

function starPoints(cx, cy, r) {
  const out = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? r * 0.4 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    out.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
  }
  return out;
}

/** The distance function of a shape in a size x size picture: negative inside, in pixels. */
export function field(shape, size = SIZE) {
  const c = size / 2;
  const r = size * 0.36;
  switch (shape) {
    case 'circle': return (x, y) => Math.hypot(x - c, y - c) - r;
    case 'ring': return (x, y) => Math.abs(Math.hypot(x - c, y - c) - r * 0.82) - r * 0.2;
    case 'square': return (x, y) => Math.max(Math.abs(x - c), Math.abs(y - c)) - r;
    case 'rectangle': return (x, y) => Math.max(Math.abs(x - c) - r * 1.25, Math.abs(y - c) - r * 0.7);
    case 'triangle': return polygon(ngon(3, r * 1.12, c, c + r * 0.12));
    case 'diamond': return polygon([[c, c - r * 1.2], [c + r * 0.8, c], [c, c + r * 1.2], [c - r * 0.8, c]]);
    case 'hexagon': return polygon(ngon(6, r * 1.05, c, c, 0));
    case 'star': return polygon(starPoints(c, c + size * 0.02, r * 1.2));
    case 'heart': return polygon(heartPoints(c, c + size * 0.02, size * 0.0225));
    case 'cross': return (x, y) => Math.min(Math.max(Math.abs(x - c) - r * 0.28, Math.abs(y - c) - r), Math.max(Math.abs(x - c) - r, Math.abs(y - c) - r * 0.28));
    case 'line': {
      // a diagonal stroke, rounded ends
      const [ax, ay, bx, by] = [c - r, c + r, c + r, c - r];
      return (x, y) => {
        const [px, py, dx, dy] = [x - ax, y - ay, bx - ax, by - ay];
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
        return Math.hypot(px - dx * t, py - dy * t) - size * 0.025;
      };
    }
    default: return (x, y) => Math.hypot(x - c, y - c) - r;
  }
}

/**
 * The shape as RGBA pixels. transparent: nothing behind it (a layer); else on white.
 * Returns { width, height, rgba, shapeOnly } where shapeOnly is the same shape with the transparent background
 * (the layer of the PSD), rgba is what the PNG shows.
 */
export function draw(shape, color = 'blue', { size = SIZE, transparent = false } = {}) {
  const f = field(shape, size);
  const [r, g, b] = (COLORS[color] || COLORS.blue).rgb;
  const layer = new Uint8Array(size * size * 4);
  const flat = new Uint8Array(size * size * 4);
  // when the shape is white, the white background would swallow it: a dark one is used
  const bg = color === 'white' ? [32, 32, 38] : [255, 255, 255];
  let i = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const cov = Math.max(0, Math.min(1, 0.5 - f(x + 0.5, y + 0.5)));
      const a = Math.round(cov * 255);
      layer[i] = r; layer[i + 1] = g; layer[i + 2] = b; layer[i + 3] = a;
      if (transparent) {
        flat[i] = r; flat[i + 1] = g; flat[i + 2] = b; flat[i + 3] = a;
      } else {
        flat[i] = Math.round(bg[0] + (r - bg[0]) * cov);
        flat[i + 1] = Math.round(bg[1] + (g - bg[1]) * cov);
        flat[i + 2] = Math.round(bg[2] + (b - bg[2]) * cov);
        flat[i + 3] = 255;
      }
    }
  }
  return { width: size, height: size, rgba: flat, layer, background: transparent ? null : bg };
}

// ---------------------------------------------------------------------------------------------------------------
// Files: PNG (zlib through CompressionStream when the WebView has it, stored blocks otherwise) and a layered PSD.

let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function storedZlib(raw) {
  const blocks = Math.ceil(raw.length / 65535) || 1;
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  out[0] = 0x78; out[1] = 0x01;
  let o = 2;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, Math.min(raw.length, (i + 1) * 65535));
    out[o++] = i === blocks - 1 ? 1 : 0;
    out[o++] = part.length & 255; out[o++] = part.length >> 8;
    out[o++] = ~part.length & 255; out[o++] = (~part.length >> 8) & 255;
    out.set(part, o);
    o += part.length;
  }
  new DataView(out.buffer).setUint32(o, adler32(raw), false);
  return out;
}

async function deflate(raw) {
  try {
    if (typeof CompressionStream === 'function') {
      const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
  } catch { /* the stored blocks below */ }
  return storedZlib(raw);
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** RGBA pixels -> PNG bytes. */
export async function encodePng(width, height, rgba) {
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const head = new Uint8Array(13);
  const dv = new DataView(head.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height);
  head[8] = 8; head[9] = 6; // 8 bits, RGBA
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
  return concat(parts);
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * A PSD (Photoshop file, 8 bits RGB) with layers, bottom first: layers = [{ name, rgba, visible }] all width x height.
 * The merged picture at the end is the layers put together over white, so any program shows it even without layers.
 */
export function encodePsd(width, height, layers) {
  const u16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
  const u32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  const ascii = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
  const pixels = width * height;

  const records = [];
  const data = [];
  for (const layer of layers) {
    const rgba = layer.rgba;
    const planes = [0, 1, 2, 3].map((k) => {
      const p = new Uint8Array(pixels);
      for (let i = 0; i < pixels; i++) p[i] = rgba[i * 4 + k];
      return p;
    });
    const ids = [0, 1, 2, 0xffff]; // R, G, B, transparency (-1)
    const name = String(layer.name || 'Capri').replace(/[^\x20-\x7e]/g, '_').slice(0, 60);
    const pascal = new Uint8Array(Math.ceil((1 + name.length) / 4) * 4);
    pascal[0] = name.length;
    pascal.set(ascii(name), 1);
    const extra = concat([u32(0), u32(0), pascal]); // no mask, no blending ranges, the name
    records.push(concat([
      u32(0), u32(0), u32(height), u32(width), u16(4),
      ...ids.map((id) => concat([u16(id), u32(2 + pixels)])),
      ascii('8BIM'), ascii('norm'), new Uint8Array([255, 0, layer.visible === false ? 2 : 0, 0]), u32(extra.length), extra,
    ]));
    for (const p of planes) data.push(u16(0), p); // raw
  }
  let layerInfo = concat([u16(layers.length), ...records, ...data]);
  if (layerInfo.length % 4) layerInfo = concat([layerInfo, new Uint8Array(4 - (layerInfo.length % 4))]);
  const layerSection = concat([u32(layerInfo.length), layerInfo, u32(0)]); // + no global mask

  // the merged picture: layers over white
  const merged = new Uint8Array(pixels * 3);
  for (let i = 0; i < pixels; i++) {
    let r = 255, g = 255, b = 255;
    for (const layer of layers) {
      if (layer.visible === false) continue;
      const a = layer.rgba[i * 4 + 3] / 255;
      r = r + (layer.rgba[i * 4] - r) * a;
      g = g + (layer.rgba[i * 4 + 1] - g) * a;
      b = b + (layer.rgba[i * 4 + 2] - b) * a;
    }
    merged[i] = Math.round(r); merged[pixels + i] = Math.round(g); merged[2 * pixels + i] = Math.round(b);
  }
  return concat([
    ascii('8BPS'), u16(1), new Uint8Array(6), u16(3), u32(height), u32(width), u16(8), u16(3),
    u32(0), u32(0), // colour mode data, image resources
    u32(layerSection.length), layerSection,
    u16(0), merged,
  ]);
}

/** Looks at the first bytes: 'png' | 'jpg' | 'webp' | ''. */
export function sniff(bytes) {
  if (bytes.length > 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) return 'png';
  if (bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
  if (bytes.length > 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69) return 'webp';
  return '';
}

export function toBase64(bytes) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += abc[(n >> 18) & 63] + abc[(n >> 12) & 63] + (i + 1 < bytes.length ? abc[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? abc[n & 63] : '=');
  }
  return out;
}

export function fromBase64(b64) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A safe file name from the request: «circulo-azul-0421». */
export function fileName(request, ext) {
  const base = String(request?.shape ? `${request.shape}-${request.color || ''}` : request?.prompt || 'capri')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'capri';
  const tag = String(Math.floor(Math.random() * 9000) + 1000);
  return `capri-${base}-${tag}.${ext}`;
}
