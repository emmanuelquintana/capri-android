// Capri draws real pixel-art textures for Minecraft addons (1.17): "hazme una textura de espada de fuego" as a PNG, and
// the textures an addon needs instead of a flat square. This is the part that needs no window and no network: it reads
// the request in her 9 languages, writes the prompt the user's own AI answers with (JSON only), checks and cleans what
// comes back, recolors and shades it deterministically, and encodes PNG bytes. Pure and self-contained (imports only
// minecraft-core.js), so it runs the same in the WebView and in node --test (see tools/tests/texture-core.test.mjs).
// Everything here is additive: when a texture is missing or invalid, the caller keeps the shape that polish() draws.

import { extract, renderPng, pngChunk, zlibStored, concat, SHAPES, drawShape, shapeFor } from './minecraft-core.js';

export const MAX_BATCH = 8;

const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LETTER = '\\p{L}\\p{M}';
// Japanese (kana, kanji) has no spaces, so its words are never boxed in; Latin and Cyrillic words must stand alone.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const rxWords = (words, { end = false, flags = 'iu' } = {}) => {
  const boxed = [];
  const free = [];
  for (const w of words) {
    const prefix = w.endsWith('*');
    const s = prefix ? w.slice(0, -1) : w;
    if (CJK.test(s)) free.push(esc(s));
    else boxed.push(prefix ? esc(s) : `${esc(s)}${end ? `(?![${LETTER}])` : ''}`);
  }
  const byLength = (a, b) => b.length - a.length;
  const parts = [];
  if (boxed.length) parts.push(`(?<![${LETTER}])(?:${boxed.sort(byLength).join('|')})`);
  if (free.length) parts.push(`(?:${free.sort(byLength).join('|')})`);
  return new RegExp(parts.join('|'), flags);
};

// ---------------------------------------------------------------------------------------------------------------
// Words, per language (the same 9 as minecraft-core.js). A trailing * means "starts with" (Japanese has no spaces,
// and Russian and German endings change), otherwise the word must stand alone.

const TEXTURE = {
  es: ['textura', 'texturas'], en: ['texture', 'textures'], fr: ['texture', 'textures'], pt: ['textura', 'texturas'],
  ru: ['текстур*'], vi: ['texture', 'kết cấu'], ja: ['テクスチャ*'], de: ['textur', 'texturen'], it: ['texture', 'trama'],
};
const DRAW = {
  es: ['crea', 'créame', 'crear', 'hazme', 'haz', 'hacer', 'genera', 'generame', 'generar', 'dibuja', 'dibújame', 'dibujar', 'diseña', 'hazlo'],
  en: ['make', 'create', 'build', 'generate', 'design', 'draw', 'craft'],
  fr: ['crée', 'crée-moi', 'créer', 'fais', 'fais-moi', 'faire', 'génère', 'dessine', 'dessine-moi', 'dessiner'],
  pt: ['cria', 'cria-me', 'criar', 'faz', 'faz-me', 'fazer', 'gera', 'desenha', 'desenhar'],
  ru: ['создай', 'создайте', 'создать', 'сделай', 'сделайте', 'сделать', 'нарисуй', 'нарисовать', 'сгенерируй'],
  vi: ['tạo', 'làm', 'vẽ'],
  ja: ['作って*', '作成して*', '作る', '描いて*', '生成して*', '作成'],
  de: ['erstelle', 'erstell', 'mach', 'mache', 'machen', 'male', 'zeichne', 'zeichnen', 'generiere'],
  it: ['crea', 'creami', 'creare', 'fai', 'fammi', 'fare', 'disegna', 'disegnami', 'genera', 'generami'],
};
const WANT = {
  es: ['quiero', 'quisiera', 'me gustaría', 'necesito'],
  en: ['i want', 'i need', 'i would like', 'want'],
  fr: ['je veux', 'veux', 'voudrais', "j'aimerais"],
  pt: ['quero', 'queria', 'preciso'],
  ru: ['хочу', 'хотел бы', 'нужна', 'нужен'],
  vi: ['muốn', 'cần'],
  ja: ['欲しい', 'ほしい'],
  de: ['ich will', 'ich möchte', 'möchte'],
  it: ['voglio', 'vorrei', 'mi serve'],
};
const MC = ['minecraft', 'マイクラ*', 'マインクラフト*', 'майнкрафт*', 'майн крафт'];
// a request for an addon or a pack goes to minecraft-core, not here
const ADDON = ['add-on', 'add-ons', 'addon', 'addons', 'add on', 'mod', 'mods', 'complemento', 'complementos', 'paquete',
  'paquetes', 'pack', 'packs', 'pacote', 'pacotes', 'pacchetto', 'pacchetti', 'erweiterung', 'extension', 'extensión',
  'complément', 'módulo', 'module', 'аддон*', 'мод', 'моды', 'модов', 'アドオン', 'モッド', 'tiện ích', 'bổ sung', 'пакет*',
  'ресурспак', 'текстурпак', 'текстур-пак', 'ресурс-пак'];
const SIZE32 = /(?<![\p{L}\d])(?:32\s*[x×]\s*32|32\s*(?:px|pix|pixel|pixels|píxeles?|pixeles|пикс\w*|ピクセル*))(?![\p{L}\d])/iu;
const SIZE_ANY = /(?<![\p{L}\d])(?:(?:16|32)\s*[x×]\s*(?:16|32)|(?:16|32)\s*(?:px|pix|pixel|pixels|píxeles?|pixeles|пикс\w*|ピクセル*))(?![\p{L}\d])/giu;
const FILLER_WORDS = ['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'a', 'al', 'con', 'para', 'me', 'mi',
  'le', 'lo', 'the', 'an', 'of', 'for', 'with', 'some', 'um', 'uma', 'o', 'as', 'ein', 'eine', 'einen', 'einem', 'der', 'die',
  'das', 'des', 'une', 'du', 'di', 'da', 'per', 'mit', 'e', 'y', 'and', 'et', 'und', 'uno', 'della', 'dello', 'для', 'с',
  'мне', 'один', 'одну', 'одна', 'у', 'на', 'cho', 'tôi', 'một', 'có', 'để', 'avec', 'com', 'che', 'mein', 'meine', 'mir',
  'von', 'einer', 'eines'];
const EDGE = /^[\s\-–—,.:;!?¿¡"“”«»'’]+|[\s\-–—,.:;!?¿¡"“”«»'’]+$/g;
const FILLER = new RegExp(`^(?:(?:${FILLER_WORDS.map(esc).join('|')})(?![${LETTER}])[\\s]*)+`, 'iu');
const JA_EDGE = /^[のをでにがはへと、。]+|[のをでにがはへと、。]+$/g;
// a preposition left hanging at the end ("hazme una textura de") is not part of the idea
const TRAIL_FILLER = new RegExp(`(?:^|\\s)(?:${['de', 'del', 'a', 'al', 'con', 'para', 'of', 'for', 'with', 'di', 'von', 'mit', 'pour', 'à', 'для', 'с', 'cho', 'với', 'do', 'da', 'per'].map(esc).join('|')})$`, 'iu');
const tidy = (s) => {
  let prev;
  do {
    prev = s;
    s = s.replace(/\s+/g, ' ').replace(EDGE, '').replace(FILLER, '').replace(TRAIL_FILLER, '').replace(JA_EDGE, '');
  } while (s !== prev);
  return s.trim();
};
const texWords = (lang) => [...(TEXTURE[lang] ?? []), ...TEXTURE.en];
const drawWords = (lang) => [...(DRAW[lang] ?? []), ...DRAW.en];
const wantWords = (lang) => [...(WANT[lang] ?? []), ...WANT.en];

/**
 * "hazme una textura de espada de fuego" → { idea: "espada de fuego", size: 16 }. Only a texture on its own: an addon
 * or a pack (minecraft-core's job) gives null, and so does a sentence with no texture word.
 * @returns {{ idea: string, size: 16 | 32 } | null} idea '' means: ask what to draw.
 */
export function parseTexture(text, lang = 'en') {
  const src = String(text ?? '').normalize('NFC').trim();
  if (!src) return null;
  if (rxWords(ADDON, { end: true }).test(src)) return null;
  const hasTex = rxWords(texWords(lang), { end: true }).test(src);
  const hasDraw = rxWords(drawWords(lang), { end: true }).test(src);
  const hasWish = rxWords(wantWords(lang), { end: true }).test(src);
  if (!hasTex || !(hasDraw || hasWish)) return null;
  const size = SIZE32.test(src) ? 32 : 16;
  const idea = tidy(src
    .replace(SIZE_ANY, ' ')
    .replace(rxWords([...texWords(lang), ...drawWords(lang), ...wantWords(lang), ...MC], { end: true, flags: 'giu' }), ' '));
  return { idea, size };
}

// ---------------------------------------------------------------------------------------------------------------
// What the child says about a texture on the chat ("más roja", "otra versión"): color, shade, again, ok, or free text.

const HUE = {
  red: ['rojo', 'roja', 'rojos', 'rojas', 'red', 'rouge', 'vermelho', 'vermelha', 'rot', 'rosso', 'rossa', 'красн*', 'đỏ', '赤*'],
  orange: ['naranja', 'naranjas', 'orange', 'laranja', 'arancione', 'arancio', 'оранж*', 'cam', 'オレンジ*', '橙*'],
  yellow: ['amarillo', 'amarilla', 'amarillos', 'yellow', 'jaune', 'amarelo', 'amarela', 'gelb', 'giallo', 'gialla', 'желт*', 'vàng', '黄*'],
  green: ['verde', 'verdes', 'green', 'vert', 'verte', 'grün', 'verdi', 'зелен*', 'xanh lá', 'xanh lục', '緑*'],
  cyan: ['cian', 'cyan', 'ciano', 'turquesa', 'turquoise', 'türkis', 'turchese', 'lam', 'голуб*', 'бирюз*', 'シアン', '水色*'],
  blue: ['azul', 'azules', 'blue', 'bleu', 'bleue', 'blau', 'blu', 'azuis', 'син*', 'xanh dương', 'xanh da trời', '青*'],
  purple: ['morado', 'morada', 'morados', 'moradas', 'púrpura', 'purpura', 'violeta', 'purple', 'violet', 'violette', 'violett',
    'roxo', 'roxa', 'pourpre', 'lila', 'фиолет*', 'пурпур*', 'tím', '紫*', 'viola'],
  pink: ['rosa', 'rosas', 'rosado', 'rosada', 'pink', 'rose', 'розов*', 'hồng', 'ピンク*'],
  brown: ['marrón', 'marron', 'marrones', 'café', 'brown', 'brun', 'brune', 'marrom', 'castanho', 'braun', 'marrone',
    'коричнев*', 'nâu', '茶色*', '茶*'],
  white: ['blanco', 'blanca', 'blancos', 'white', 'blanc', 'blanche', 'branco', 'branca', 'weiß', 'weiss', 'bianco', 'bianca',
    'бел*', 'trắng', '白*'],
  black: ['negro', 'negra', 'negros', 'black', 'noir', 'noire', 'preto', 'preta', 'schwarz', 'nero', 'nera', 'черн*', 'чёрн*',
    'đen', '黒*', '黑*'],
  gray: ['gris', 'grises', 'gray', 'grey', 'grau', 'grigio', 'grigia', 'cinza', 'cinzento', 'сер*', 'серый', 'xám', '灰*'],
};
const DARKER = ['oscur*', 'sombr*', 'dark*', 'darker', 'sombre', 'escur*', 'темн*', 'tối*', '暗*', 'dunkel*', 'dunkl*', 'scur*'];
const LIGHTER = ['clar*', 'light*', 'lighter', 'clair*', 'светл*', 'sáng*', '明る*', 'hell*', 'chiar*'];
const AGAIN_PHRASE = ['otra versión', 'otra version', 'otro diseño', 'otra vez', 'de nuevo', 'otra opción', 'otra textura',
  'hazla otra vez', 'hazlo otra vez', 'another version', 'another one', 'one more', 'try again', 'new version', 'different one',
  'do it again', 'une autre', 'autre version', 'encore une fois', 'recommence', 'refais', 'outra versão', 'outra versao',
  'outro design', 'de novo', 'mais uma', 'tenta de novo', 'ещё раз', 'еще раз', 'другой вариант', 'другую версию', 'заново',
  'làm lại', 'phiên bản khác', 'thử lại', '別のバージョン', 'もう一度', 'もう一回', '作り直して', 'やり直して', 'noch mal',
  'nochmal', 'andere version', 'eine andere', 'neu machen', 'un altro', "un'altra", 'altra versione', 'di nuovo', 'riprova',
  'ancora una volta'];
const AGAIN_WORD = ['otra', 'otro', 'another', 'again', 'retry', 'encore', 'autre', 'outra', 'outro', 'novamente', 'снова',
  'заново', 'lại', 'khác', 'nochmal', 'nochmals', 'erneut', 'andere', 'ancora', 'altra', 'altro', 'もう一度'];
const OK_PHRASE = ['está bien', 'esta bien', 'me gusta', 'me encanta', 'gracias', 'perfecta', 'perfecto', 'genial', 'listo',
  'vale', 'ya está', 'déjala así', 'así está', 'bien', 'looks good', 'looks great', 'i like it', 'i love it', 'thanks',
  'thank you', 'perfect', 'great', 'good', 'ok', 'okay', 'that works', 'keep it', 'nice', 'love it', "c'est bon",
  'ça me plaît', 'ça me plait', 'merci', 'parfait', 'super', "je l'aime", "c'est parfait", 'très bien', 'está bom', 'ficou bom',
  'gostei', 'adorei', 'obrigado', 'obrigada', 'perfeito', 'ótimo', 'otimo', 'valeu', 'tá bom', 'fica assim', 'нравится',
  'спасибо', 'отлично', 'хорошо', 'супер', 'годится', 'идеально', 'được rồi', 'đẹp rồi', 'cảm ơn', 'ổn rồi', 'thích', 'tốt rồi',
  'いいね', 'いい感じ', 'ありがとう', '完璧', 'これでいい', 'gefällt mir', 'danke', 'passt', 'perfekt', 'toll', 'gut so',
  'mi piace', 'grazie', 'perfetto', 'va bene', 'ottimo', 'benissimo', 'mi place'];

const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[¡!¿?.,;:…()"“”«»]+/g, ' ').replace(/\s+/g, ' ').trim();
const hasAny = (text, words) => rxWords(words, { end: true, flags: 'u' }).test(text);

/**
 * What the child said about the texture on the table. Order matters: a color or a shade wins over the rest,
 * and a sentence of more than 12 words is never a tweak.
 * @returns {{ kind: 'color', hue: string } | { kind: 'shade', dir: 'darker' | 'lighter' } | { kind: 'again' }
 *   | { kind: 'ok' } | { kind: 'free', text: string } | null}
 */
export function parseTweak(text, lang = 'en') {
  const raw = String(text ?? '').normalize('NFC').trim();
  const t = norm(raw);
  const words = t.split(' ').filter(Boolean);
  if (!t || words.length > 12) return null;
  for (const [hue, list] of Object.entries(HUE)) if (hasAny(t, list)) return { kind: 'color', hue };
  if (hasAny(t, DARKER)) return { kind: 'shade', dir: 'darker' };
  if (hasAny(t, LIGHTER)) return { kind: 'shade', dir: 'lighter' };
  if (AGAIN_PHRASE.some((p) => t.includes(p)) || (words.length <= 3 && words.some((w) => AGAIN_WORD.includes(w)))) return { kind: 'again' };
  if (words.length <= 4 && OK_PHRASE.some((p) => rxWords([p], { end: true, flags: 'u' }).test(t))) return { kind: 'ok' };
  return { kind: 'free', text: raw };
}

// ---------------------------------------------------------------------------------------------------------------
// The prompts (in English, the answer is the picture: no words to translate)

const RULES_TEXTURE = [
  'You draw ONE Minecraft Bedrock texture as pixel art and answer with a single JSON object and nothing else: no prose, no markdown.',
  'Format: {"palette":{"a":"#rrggbb","b":"#rrggbb"},"rows":[N strings, each exactly N characters]} where N is the size given.',
  '- "." is a transparent pixel. Every other character is a palette key (one character). At most 10 colors.',
  '- Minecraft pixel-art style: a 1-pixel dark outline, three tones per material (shadow, base, light), light from the top left.',
  '- An object is centered and fills about 70% of the square, on a transparent background. A block fills the whole square, no transparency.',
  '- ORIGINAL art: design it from scratch. Never copy Minecraft textures or textures from other packs.',
  '- Every row has exactly N characters and every character is "." or a palette key.',
].join('\n');

// the example is drawn here, so it is always valid: a red gem on a 16x16 square
const exampleTexture = () => {
  const rows = [];
  for (let y = 0; y < 16; y++) {
    let r = '';
    for (let x = 0; x < 16; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      r += d > 7 ? '.' : d === 7 ? 'o' : d <= 3 && x < 8 && y < 8 ? 'h' : 'r';
    }
    rows.push(r);
  }
  return { palette: { o: '#3a0a12', r: '#e11d48', h: '#fb7185' }, rows };
};

const jsonLine = (t) => JSON.stringify({ palette: t.palette, rows: t.rows });

/** Chat messages asking the user's AI for one texture of `idea` (size 16 or 32). `variant` asks for another design. */
export function texturePrompt(idea, { size = 16, lang = 'en', variant = 0 } = {}) {
  const n = size === 32 ? 32 : 16;
  const system = `${RULES_TEXTURE.replace(/\bN\b/g, String(n))}\nExample for a 16x16 red gem: ${jsonLine(exampleTexture())}`;
  const user = `Draw: ${String(idea ?? '').trim() || 'a small simple item'}. Size: ${n}x${n}.`
    + (variant ? ` Make a different design than before (variation ${variant}), same subject.` : '')
    + (lang && lang !== 'en' ? ` The player writes in ${lang}; the picture has no text.` : '');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** Chat messages asking the AI to change an existing texture as the child asked ("hazla más roja"). Same size. */
export function textureEditPrompt(texture, instruction, { lang = 'en' } = {}) {
  const t = normalizeTexture(texture) ?? { palette: {}, rows: [] };
  const n = t.rows.length === 32 ? 32 : 16;
  const system = `${RULES_TEXTURE.replace(/\bN\b/g, String(n))}\nChange the texture below as the player asks. Keep the same size and the same overall shape; change only what was asked. Reply with the FULL JSON object only.`;
  const user = `Current texture (${n}x${n}): ${jsonLine(t)}\nChange: ${String(instruction ?? '').trim()}`
    + (lang && lang !== 'en' ? `\n(The player writes in ${lang}.)` : '');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

// ---------------------------------------------------------------------------------------------------------------
// Reading and checking what comes back

const HEX6 = /^#[0-9a-f]{6}$/;
const lowerHex = (c) => {
  if (typeof c !== 'string') return c;
  const h = c.trim().replace(/\s+/g, '');
  return /^[0-9a-fA-F]{6}$/.test(h) ? `#${h.toLowerCase()}` : h.toLowerCase();
};

// {png:{...}} or {palette, rows} → {palette, rows}, or null when there are no rows at all
function normalizeTexture(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const p = input.png && typeof input.png === 'object' ? input.png : input;
  let rows = p.rows;
  if (typeof rows === 'string') rows = rows.split(/\r?\n/);
  if (!Array.isArray(rows)) return null;
  const palette = {};
  if (p.palette && typeof p.palette === 'object' && !Array.isArray(p.palette)) {
    for (const [k, v] of Object.entries(p.palette)) palette[String(k).trim()] = lowerHex(v);
  }
  return { palette, rows: rows.map((r) => String(r).replace(/\s+/g, '')) };
}

/**
 * The texture inside an answer: the JSON object (fenced, with text around, with single quotes or trailing commas),
 * {palette, rows}. Returns null when it is not there.
 */
export function extractTexture(raw) {
  let obj = extract(raw);
  if (!obj && typeof raw === 'string') obj = extract(raw.replace(/'/g, '"'));
  if (!obj) return null;
  if (obj.textures && typeof obj.textures === 'object' && !Array.isArray(obj.textures)) return null; // a batch answer
  return normalizeTexture(obj);
}


/**
 * Free AIs count badly: rows of 15 or 19 characters, 14 or 18 rows, a letter missing from the palette. Instead of throwing the
 * drawing away, fit it to size x size by nearest-neighbor (only when it is within 40% of the size), and turn a character that
 * is not in the palette into its neighbor's (or transparent). A grid that is already right comes back unchanged.
 */
export function repairGrid(input, size = 16) {
  const t = normalizeTexture(input);
  if (!t || !t.rows.length) return t;
  const n = t.rows.length;
  const w = Math.max(...t.rows.map((r) => r.length));
  const near = (v) => v >= size * 0.6 && v <= size * 1.4;
  if (!near(n) || !near(w)) return t;
  const palette = { ...t.palette };
  let rows = t.rows;
  if (n !== size || rows.some((r) => r.length !== size)) {
    rows = Array.from({ length: size }, (_, y) => {
      const src = rows[Math.min(n - 1, Math.floor(((y + 0.5) * n) / size))];
      return Array.from({ length: size }, (_, x) => src[Math.min(w - 1, Math.floor(((x + 0.5) * w) / size))] ?? '.').join('');
    });
  }
  const fixed = rows.map((r, y) => [...r].map((ch, x) => {
    if (ch === '.' || Object.hasOwn(palette, ch)) return ch;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const c = rows[y + dy]?.[x + dx];
      if (c && c !== '.' && Object.hasOwn(palette, c)) return c;
    }
    return '.';
  }).join(''));
  return { palette, rows: fixed };
}

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
const isMagenta = ([r, g, b]) => r >= 190 && g <= 70 && b >= 190;
const isBlack = ([r, g, b]) => r <= 50 && g <= 50 && b <= 50;

/**
 * Checks a texture: 16 or 32 rows of exactly that length, characters in the palette, at most 12 colors, hex colors,
 * at least 12% drawn, not one flat color (a block may be one), not the missing-texture pattern (magenta and black),
 * not noise (more than 60% of the pixels differ from all their neighbors). Uppercase hex is lowercased.
 * @returns {{ ok: boolean, errors: string[], texture: { palette: object, rows: string[] } | null }}
 */
export function validateTexture(input, { kind = 'item' } = {}) {
  const errors = [];
  const t = normalizeTexture(input);
  if (!t) return { ok: false, errors: ['there are no rows'], texture: null };
  const { palette, rows } = t;
  const n = rows.length;
  if (n !== 16 && n !== 32) errors.push('the texture must have 16 or 32 rows');
  if (rows.some((r) => r.length !== n)) errors.push(`every row must have ${n} characters`);
  for (const [k, c] of Object.entries(palette)) {
    if (k.length !== 1 || k === '.') errors.push(`palette key "${k}" must be one character other than .`);
    if (!HEX6.test(c)) errors.push(`color for "${k}" must be #rrggbb`);
  }
  const unknown = new Set();
  const used = new Map(); // char -> count
  let opaque = 0;
  for (const row of rows) for (const ch of row) {
    if (ch === '.') continue;
    opaque++;
    if (!Object.hasOwn(palette, ch)) unknown.add(ch);
    used.set(ch, (used.get(ch) ?? 0) + 1);
  }
  if (unknown.size) errors.push(`characters not in the palette: ${[...unknown].join(' ')}`);
  const colors = new Set([...used.keys()].map((ch) => palette[ch]));
  if (colors.size > 12) errors.push('at most 12 colors');
  if (n === 16 || n === 32) {
    if (opaque / (n * n) < 0.12) errors.push('too empty: draw at least 12% of the square');
  }
  if (opaque && colors.size === 1 && kind !== 'block') errors.push('one flat color is not pixel art');
  let magenta = 0;
  let black = 0;
  for (const [ch, count] of used) {
    const c = palette[ch];
    if (!HEX6.test(c)) continue;
    if (isMagenta(hexRgb(c))) magenta += count;
    if (isBlack(hexRgb(c))) black += count;
  }
  if (magenta && black && (magenta + black) >= 0.6 * opaque) errors.push('looks like the missing-texture square (magenta and black)');
  if (opaque) {
    let distinct = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const ch = rows[y][x];
      if (ch === '.' || ch === undefined) continue;
      let same = false;
      for (let dy = -1; dy <= 1 && !same; dy++) for (let dx = -1; dx <= 1 && !same; dx++) {
        if (!dx && !dy) continue;
        if (rows[y + dy]?.[x + dx] === ch) same = true;
      }
      if (!same) distinct++;
    }
    if (distinct / opaque > 0.6) errors.push('too noisy: the colors change on almost every pixel');
  }
  const ok = errors.length === 0;
  return { ok, errors, texture: ok ? { palette: { ...palette }, rows: rows.slice() } : null };
}

// ---------------------------------------------------------------------------------------------------------------
// Cleaning up what passed (safe: never changes the size)

const KEY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/**
 * A safe automatic touch-up of a texture that passed validateTexture. An item loses loose single pixels and gets a
 * 1-pixel dark outline when its edge is not dark already. A block loses its transparent pixels. Size never changes.
 */
export function finish(texture, { kind = 'item' } = {}) {
  const t = normalizeTexture(texture);
  if (!t) return null;
  const n = t.rows.length;
  // a broken shape (wrong size, unknown character) is not touched: validateTexture says why
  if ((n !== 16 && n !== 32) || t.rows.some((r) => r.length !== n || [...r].some((ch) => ch !== '.' && !Object.hasOwn(t.palette, ch)))) return null;
  const g = t.rows.map((r) => r.split(''));
  const palette = { ...t.palette };
  const opaque = (x, y) => x >= 0 && y >= 0 && x < n && y < n && g[y][x] !== '.';
  if (kind === 'block') {
    const counts = {};
    for (const row of g) for (const ch of row) if (ch !== '.') counts[ch] = (counts[ch] ?? 0) + 1;
    const common = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    if (common) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x] === '.') g[y][x] = common;
    return { palette, rows: g.map((r) => r.join('')) };
  }
  // loose pixels: no opaque neighbor at all (4 directions)
  const loose = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!opaque(x, y)) continue;
    if (!opaque(x + 1, y) && !opaque(x - 1, y) && !opaque(x, y + 1) && !opaque(x, y - 1)) loose.push([x, y]);
  }
  for (const [x, y] of loose) g[y][x] = '.';
  // the edge: opaque pixels touching a transparent one (or the border of the sheet is not an edge)
  const edge = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!opaque(x, y)) continue;
    if (!opaque(x + 1, y) || !opaque(x - 1, y) || !opaque(x, y + 1) || !opaque(x, y - 1)) edge.push(palette[g[y][x]]);
  }
  if (!edge.length) return { palette, rows: g.map((r) => r.join('')) };
  const avg = edge.reduce((s, c) => s + lum(hexRgb(c)), 0) / edge.length;
  if (avg < 90) return { palette, rows: g.map((r) => r.join('')) };
  // the darkest color in use, or a new one darkened from the middle color when the palette has room
  const inUse = [...new Set(g.flat().filter((ch) => ch !== '.'))];
  let outline = inUse.reduce((best, ch) => (best === null || lum(hexRgb(palette[ch])) < lum(hexRgb(palette[best])) ? ch : best), null);
  if (lum(hexRgb(palette[outline])) > 90) {
    if (Object.keys(palette).length < 12) {
      const free = [...KEY_CHARS].find((ch) => !Object.hasOwn(palette, ch));
      const mid = hexRgb(palette[inUse[0]]).map((v) => v * 0.45);
      palette[free] = rgbHex(mid);
      outline = free;
    }
  }
  const ring = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (opaque(x, y)) continue;
    if (opaque(x + 1, y) || opaque(x - 1, y) || opaque(x, y + 1) || opaque(x, y - 1)) ring.push([x, y]);
  }
  for (const [x, y] of ring) g[y][x] = outline;
  return { palette, rows: g.map((r) => r.join('')) };
}

// HSL changes. Dark outlines (lightness under 15%) and grays stay as they are, so the edge survives a recolor.
const HUE_CHANGE = {
  red: { h: 0 }, orange: { h: 28 }, yellow: { h: 52 }, green: { h: 120 }, cyan: { h: 180 }, blue: { h: 220 },
  purple: { h: 278 }, pink: { h: 330 }, brown: { h: 25, s: 0.5, l: 0.8 }, white: { gray: true, l: 0.92 },
  black: { gray: true, l: 0.2 }, gray: { gray: true },
};

function toHsl([r, g, b]) {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === R) h = ((G - B) / d + (G < B ? 6 : 0)) * 60;
    else if (max === G) h = ((B - R) / d + 2) * 60;
    else h = ((R - G) / d + 4) * 60;
  }
  return [h, s, l];
}

function fromHsl(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  return [r1 + m, g1 + m, b1 + m].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
}

/** The same texture in another hue ({hue}: red orange yellow green cyan blue purple pink brown white black gray). */
export function recolor(texture, { hue } = {}) {
  const t = normalizeTexture(texture);
  const spec = HUE_CHANGE[hue];
  if (!t || !spec) return t ? { palette: { ...t.palette }, rows: t.rows.slice() } : null;
  const palette = {};
  for (const [ch, c] of Object.entries(t.palette)) {
    if (!HEX6.test(c)) { palette[ch] = c; continue; }
    const [h, s, l] = toHsl(hexRgb(c));
    if (l < 0.15 || (s < 0.12 && !spec.gray)) { palette[ch] = c; continue; }
    if (spec.gray) palette[ch] = rgbHex(fromHsl(0, 0, spec.l ?? l));
    else palette[ch] = rgbHex(fromHsl(spec.h, spec.s !== undefined ? s * spec.s : s, spec.l !== undefined ? l * spec.l : l));
  }
  return { palette, rows: t.rows.slice() };
}

/** The same texture darker or lighter (lightness only). The dark outline stays. */
export function shade(texture, dir = 'darker') {
  const t = normalizeTexture(texture);
  if (!t) return null;
  const palette = {};
  for (const [ch, c] of Object.entries(t.palette)) {
    if (!HEX6.test(c)) { palette[ch] = c; continue; }
    const [h, s, l] = toHsl(hexRgb(c));
    if (l < 0.15) { palette[ch] = c; continue; }
    const nl = dir === 'lighter' ? l + (1 - l) * 0.25 : l * 0.78;
    palette[ch] = rgbHex(fromHsl(h, s, Math.min(0.97, nl)));
  }
  return { palette, rows: t.rows.slice() };
}

/**
 * A texture from a picture (RGBA pixels, as a canvas gives them): the picture is cut into size x size boxes (average,
 * a pixel is opaque when its alpha averages 128 or more), then the colors are reduced to at most 12 (k-means, fixed start,
 * so the same picture gives the same texture).
 */
export function fromRgba({ width, height, rgba }, { size = 16 } = {}) {
  const n = size === 32 ? 32 : 16;
  const cells = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x0 = Math.min(width - 1, Math.floor((i * width) / n));
    const x1 = Math.min(width, Math.max(x0 + 1, Math.floor(((i + 1) * width) / n)));
    const y0 = Math.min(height - 1, Math.floor((j * height) / n));
    const y1 = Math.min(height, Math.max(y0 + 1, Math.floor(((j + 1) * height) / n)));
    let total = 0;
    let count = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    let box = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const o = (y * width + x) * 4;
      box++;
      total += rgba[o + 3];
      if (rgba[o + 3] >= 128) { count++; r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; }
    }
    cells.push(!box || total / box < 128 || !count ? null : [r / count, g / count, b / count]);
  }
  // unique colors (rounded), with how many cells have them
  const uniq = new Map();
  for (const c of cells) if (c) { const key = c.map((v) => Math.round(v)).join(','); uniq.set(key, (uniq.get(key) ?? 0) + 1); }
  const list = [...uniq.entries()].map(([key, w]) => ({ key, rgb: key.split(',').map(Number), w })).sort((a, b) => lum(a.rgb) - lum(b.rgb));
  const k = Math.min(12, list.length);
  if (!k) return { palette: {}, rows: Array.from({ length: n }, () => '.'.repeat(n)) };
  let cent = Array.from({ length: k }, (_, i) => list[Math.round((i * (list.length - 1)) / Math.max(1, k - 1))].rgb.slice());
  let assign = new Map();
  for (let it = 0; it < 12; it++) {
    assign = new Map(list.map((u) => {
      let best = 0;
      let bd = Infinity;
      cent.forEach((c, ci) => {
        const d = (u.rgb[0] - c[0]) ** 2 + (u.rgb[1] - c[1]) ** 2 + (u.rgb[2] - c[2]) ** 2;
        if (d < bd) { bd = d; best = ci; }
      });
      return [u.key, best];
    }));
    cent = cent.map((c, ci) => {
      const members = list.filter((u) => assign.get(u.key) === ci);
      const w = members.reduce((s, u) => s + u.w, 0);
      if (!w) return c;
      return [0, 1, 2].map((ch) => members.reduce((s, u) => s + u.rgb[ch] * u.w, 0) / w);
    });
  }
  // the clusters that are used, in order, with their colors
  const usedClusters = [...new Set(assign.values())].sort((a, b) => a - b);
  const charOf = new Map(usedClusters.map((ci, i) => [ci, 'abcdefghijkl'[i]]));
  const palette = Object.fromEntries(usedClusters.map((ci) => [charOf.get(ci), rgbHex(cent[ci])]));
  const keyOf = (c) => c.map((v) => Math.round(v)).join(',');
  const rows = [];
  for (let j = 0; j < n; j++) {
    let row = '';
    for (let i = 0; i < n; i++) {
      const c = cells[j * n + i];
      row += c ? charOf.get(assign.get(keyOf(c))) : '.';
    }
    rows.push(row);
  }
  return { palette, rows };
}

// ---------------------------------------------------------------------------------------------------------------
// PNG bytes

function rgbaOf(t, scale = 1) {
  const n = t.rows.length;
  const w = n * scale;
  const out = new Uint8Array(w * w * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ch = t.rows[y][x];
    if (ch === '.' || !Object.hasOwn(t.palette, ch)) continue;
    const [r, g, b] = hexRgb(t.palette[ch]);
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const o = ((y * scale + dy) * w + (x * scale + dx)) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = 255;
    }
  }
  return { w, out };
}

/** A PNG (RGBA, 8 bit) of w x h pixels from raw RGBA bytes. Stored (uncompressed) zlib, so no deflate is needed. */
export function encodeRgba(w, h, rgba) {
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const o = y * (1 + w * 4);
    raw[o] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), o + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return concat([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlibStored(raw)),
    pngChunk('IEND', new Uint8Array(0)),
  ]);
}

/** The PNG file of a texture as it goes into the addon (N x N). */
export function texturePngBytes(texture) {
  const t = normalizeTexture(texture);
  return renderPng({ rows: t.rows, palette: t.palette });
}

/** The texture enlarged (nearest neighbor) for the chat preview: N*scale pixels a side. */
export function previewPngBytes(texture, scale = 8) {
  const t = normalizeTexture(texture);
  const { w, out } = rgbaOf(t, scale);
  return encodeRgba(w, w, out);
}

/**
 * A contact sheet: several textures on a gray checker board, for the child to see the addon before saving it.
 * Labels are not drawn (no fonts here); the caller says them in the chat.
 */
export function sheetPngBytes(items, { scale = 6, cols } = {}) {
  const list = (items ?? []).map((i) => normalizeTexture(i?.texture ?? i)).filter(Boolean);
  if (!list.length) return null;
  const maxN = Math.max(...list.map((t) => t.rows.length));
  const cell = maxN * scale + 8;
  const c = Math.min(cols ?? 4, list.length);
  const rowsN = Math.ceil(list.length / c);
  const W = c * cell;
  const H = rowsN * cell;
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 74 : 58;
    const o = (y * W + x) * 4;
    out[o] = v; out[o + 1] = v; out[o + 2] = v; out[o + 3] = 255;
  }
  list.forEach((t, idx) => {
    const { w, out: px } = rgbaOf(t, scale);
    const ox = (idx % c) * cell + Math.floor((cell - w) / 2);
    const oy = Math.floor(idx / c) * cell + Math.floor((cell - w) / 2);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const a = px[s + 3] / 255;
      if (!a) continue;
      const d = ((oy + y) * W + (ox + x)) * 4;
      for (let k = 0; k < 3; k++) out[d + k] = Math.round(px[s + k] * a + out[d + k] * (1 - a));
    }
  });
  return encodeRgba(W, H, out);
}

// ---------------------------------------------------------------------------------------------------------------
// ---------------------------------------------------------------------------------------------------------------
// v2: the AI picks a kind and colors ("sword", "#ff6a13"), and Capri draws it. Objects are tone templates (h light,
// b base, s shade, k dark detail, g accent, G accent shade, a accent light, w/W wood) with a 1-pixel outline added;
// blocks fill the square with a pattern that depends only on the seed. Everything is deterministic.

const WOOD_L = '#8b5a2b';
const WOOD_D = '#5c3a1c';
const OKHEX = /^#[0-9a-fA-F]{6}$/;
const okHex = (c) => (typeof c === 'string' && OKHEX.test(c.trim()) ? c.trim().toLowerCase() : null);
const tint = (hex, to, k) => rgbHex(hexRgb(hex).map((v) => v + (to - v) * k));
const lightC = (hex, k = 0.4) => tint(hex, 255, k);
const darkC = (hex, k = 0.4) => tint(hex, 0, k);
const fit16 = (r) => String(r ?? '').padEnd(16, '.').slice(0, 16);

function toPalette(base, accent) {
  return {
    b: base, h: lightC(base, 0.45), s: darkC(base, 0.35), k: darkC(base, 0.6), o: darkC(base, 0.8),
    g: accent, G: darkC(accent, 0.3), a: lightC(accent, 0.45), w: WOOD_L, W: WOOD_D,
  };
}

// a tone canvas for the drawings made with code
function canvas() {
  const g = Array.from({ length: 16 }, () => Array(16).fill('.'));
  const put = (x, y, t) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = t; };
  const each = (fn) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const t = fn(x, y); if (t) put(x, y, t); } };
  return { put, each, rows: () => g.map((r) => r.join('')) };
}

const tpl = (rows) => () => rows;

// deterministic 0..1 from a position and a seed (no Math.random: the tests and the "again" variants stay stable)
function hash(x, y, seed) {
  let h = Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(y + 0x7f4a, 0xc2b2ae35) ^ Math.imul(seed + 0x27d4, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// object drawings: a helmet is tones; the rest are drawn by formula. Each returns 16 rows of tones (no outline).
const OBJECT_ART = {
  helmet: tpl([
    '................', '......hhhh......', '....hhhbbbbs....', '...hbbbbbbbbs...', '..hbbbbbbbbbbs..',
    '..hbbbbbbbbbbs..', '..hbbbbbbbbbbs..', '..bkkkkkkkkkks..', '..bbbbbbbbbbbs..', '..bbbbgbbgbbbs..',
    '..bbbbbbbbbbss..', '...bbbbbbbbss...', '....ssssssss....', '................', '................', '................',
  ]),
  chestplate: tpl([
    '................', '..hhhh....hhhh..', '.hbbbbb..bbbbbs.', '.hbbbbbbbbbbbbs.', '.hbbbbbbggbbbbs.',
    '.hbbbbbbggbbbbs.', '.hbbbbbbbbbbbbs.', '.hbbbbbbbbbbbbs.', '.hbbbbbbbbbbbbs.', '.hbbbbbbbbbbbbs.',
    '.hbbbbbbbbbbbbs.', '..bbbbbbbbbbbs..', '..gggggggggggg..', '...sssssssssss..', '................', '................',
  ]),
  leggings: tpl([
    '................', '..gggggggggggg..', '..bbbbbbbbbbbs..', '..bbbbbbbbbbbs..', '..bbbbb..bbbbs..',
    '..bbbbb..bbbbs..', '..bbbbb..bbbbs..', '..bbbbb..bbbbs..', '..bbbbb..bbbbs..', '..bbbbb..bbbbs..',
    '..bbbbb..bbbbs..', '..bbbbb..bbbbs..', '..sssss..sssss..', '................', '................', '................',
  ]),
  boots: tpl([
    '................', '................', '..hhhh....hhhh..', '..bbbb....bbbb..', '..bbbb....bbbb..',
    '..bbbb....bbbb..', '..bbbb....bbbb..', '..bbbb....bbbb..', '.bbbbbb..bbbbbb.', '.bbbbbb..bbbbbb.',
    '.ssssss..ssssss.', '................', '................', '................', '................', '................',
  ]),
  book: tpl([
    '................', '..bbbbbbbbbbbb..', '..bhhhhhhhhhhs..', '..bhbbbbbbbbbs..', '..bhbbbbggbbbs..',
    '..bhbbbbggbbbs..', '..bhbbbbbbbbbs..', '..bhbbbbbbbbbs..', '..bhbbbbbbbbbs..', '..bhbbbbbbbbbs..',
    '..bbbbbbbbbbbs..', '..aaaaaaaaaaas..', '...ssssssssss...', '................', '................', '................',
  ]),
  key: tpl([
    '.....gggg.......', '....gg..gg......', '....gg..gg......', '.....gggg.......', '.......gg.......',
    '.......gg.......', '.......gg.......', '.......ggg......', '.......gg.......', '.......ggg......',
    '.......gg.......', '................', '................', '................', '................', '................',
  ]),
  feather: () => {
    // a quill from the bottom left to the top right, with a vane that swells in the middle and tapers at both ends
    const c = canvas();
    const dx = 12;
    const dy = -12;
    const len2 = dx * dx + dy * dy;
    c.each((x, y) => {
      const px = x - 1;
      const py = y - 14;
      const t = (px * dx + py * dy) / len2;
      if (t < -0.05 || t > 1.05) return null;
      const cross = (px * dy - py * dx) / Math.sqrt(len2);
      const perp = Math.abs(cross);
      if (perp <= 0.6 && t >= 0 && t <= 1) return 'w';
      const width = 4.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.94 + 0.03))) ** 0.6;
      if (perp > width) return null;
      if (cross > 0) return perp < width * 0.5 ? 'h' : 'b';
      return perp < width * 0.45 ? 'b' : 's';
    });
    return c.rows();
  },
  egg: () => {
    const c = canvas();
    c.each((x, y) => {
      const u = (x - 7.5) / 5.2;
      const v = (y - 8.5) / 6.6;
      if (u * u + v * v > 1) return null;
      if ([[6, 6], [10, 10], [5, 11], [11, 5]].some(([sx, sy]) => (x - sx) ** 2 + (y - sy) ** 2 <= 1)) return 'g';
      if (u + v > 0.85) return 's';
      if (u < -0.25 && v < -0.2 && u * u + v * v > 0.2) return 'h';
      return 'b';
    });
    return c.rows();
  },
  coin: () => {
    const c = canvas();
    c.each((x, y) => {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > 6.4) return null;
      if (d > 5.2) return 's';
      if (Math.abs(x - 7.5) <= 0.6 && Math.abs(y - 7.5) <= 2.4 || Math.abs(y - 7.5) <= 0.6 && Math.abs(x - 7.5) <= 2.4) return 'g';
      if (x + y < 9 && d > 3.5) return 'h';
      return 'b';
    });
    return c.rows();
  },
  heart: () => {
    const c = canvas();
    c.each((x, y) => {
      const u = (x - 7.5) / 6.3;
      const v = (7.6 - y) / 6.3;
      const f = (u * u + v * v - 1) ** 3 - u * u * v * v * v;
      if (f > 0) return null;
      if (u < -0.35 && v > 0.1 && f > -0.25) return 'h';
      if (u > 0.2 && v < -0.2) return 's';
      return 'b';
    });
    return c.rows();
  },
  mushroom: () => {
    const c = canvas();
    c.each((x, y) => {
      if (y <= 8 && ((x - 7.5) / 6.8) ** 2 + ((y - 8) / 6) ** 2 <= 1) {
        if ([[5, 4], [10, 5], [8, 3], [12, 7]].some(([sx, sy]) => (x - sx) ** 2 + (y - sy) ** 2 <= 1)) return 'g';
        if (y <= 4 && x <= 7) return 'h';
        return x >= 10 ? 's' : 'b';
      }
      if (y > 8 && y <= 14 && x >= 5 && x <= 10) return x <= 6 ? 'G' : x >= 9 ? 'a' : 'g';
      return null;
    });
    return c.rows();
  },
  shield: () => {
    const c = canvas();
    c.each((x, y) => {
      if (y < 1 || y > 14) return null;
      const half = y <= 8 ? 6.2 : 6.2 * (14 - y) / 6;
      if (Math.abs(x - 7.5) > half) return null;
      if (Math.hypot(x - 7.5, y - 7) <= 1.6) return 'g';
      if (Math.abs(x - 7.5) >= half - 1) return 'G';
      if (x < 6 && y < 8) return 'h';
      return x > 9 ? 's' : 'b';
    });
    return c.rows();
  },
  crown: () => {
    const c = canvas();
    c.each((x, y) => {
      if (y >= 9 && y <= 12 && x >= 2 && x <= 13) return y === 9 ? 'h' : y === 12 ? 's' : 'b';
      for (const px of [3, 7.5, 12]) {
        if (y >= 4 && y <= 8 && Math.abs(x - px) <= (y - 4) * 0.7 + 0.3) return y === 4 ? 'g' : 'b';
      }
      return null;
    });
    return c.rows();
  },
  ring: () => {
    const c = canvas();
    c.each((x, y) => {
      const d = Math.hypot(x - 7.5, y - 9.5);
      if (d < 3.6 || d > 5.8) {
        if (Math.abs(x - 7.5) + Math.abs(y - 2.5) <= 2.2) return (x - 7.5) + (y - 2.5) < 0 ? 'a' : 'g';
        return null;
      }
      if ((x - 7.5) + (y - 9.5) > 3) return 's';
      return (x - 7.5) + (y - 9.5) < -3 ? 'h' : 'b';
    });
    return c.rows();
  },
  crystal: () => {
    const c = canvas();
    c.each((x, y) => {
      if (y < 1 || y > 14) return null;
      const half = y <= 7 ? 4.5 * (y - 1) / 6 : 4.5 * (14 - y) / 7;
      if (Math.abs(x - 7.5) > half + 0.5) return null;
      if (x === 7 || x === 8) return y < 8 ? 'a' : 'b';
      return x < 7 ? (x <= 5 ? 'h' : 'b') : 's';
    });
    return c.rows();
  },
  arrow: () => {
    const c = canvas();
    for (let i = 0; i <= 9; i++) c.put(Math.round(1 + i), Math.round(14 - i), 'w');
    for (const [x, y, t] of [[14, 1, 'h'], [13, 1, 'b'], [13, 2, 'b'], [12, 2, 'h'], [12, 3, 'b'], [11, 3, 'b'], [14, 2, 's'], [13, 3, 's'], [12, 4, 's'], [11, 4, 'b'], [10, 3, 'h']]) c.put(x, y, t);
    for (const [x, y, t] of [[0, 12, 'g'], [0, 13, 'g'], [0, 14, 'G'], [1, 14, 'g'], [2, 14, 'G']]) c.put(x, y, t);
    return c.rows();
  },
  bucket: () => {
    const c = canvas();
    c.each((x, y) => {
      if (y < 3 || y > 14) return null;
      const t = (y - 3) * (2 / 11);
      if (x < 2 + t || x > 13 - t) return null;
      if (y === 3) return 'h';
      if (y === 4 && x > 2 + t && x < 13 - t) return 'g';
      if (x <= 2 + t + 1) return 'h';
      if (x >= 13 - t - 1) return 's';
      return 'b';
    });
    for (const [x, y] of [[2, 2], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1], [13, 2]]) c.put(x, y, 's');
    return c.rows();
  },
  fish: () => {
    const c = canvas();
    c.each((x, y) => {
      const u = (x - 7) / 5.2;
      const v = (y - 8) / 3.4;
      if (u * u + v * v <= 1) {
        if (Math.hypot(x - 4, y - 7) < 0.8) return 'k';
        if (x <= 7 && y <= 7) return 'h';
        if (y >= 9) return 's';
        return 'b';
      }
      if (x >= 12 && Math.abs(y - 8) <= (x - 11) * 1.2) return 'G';
      if (x >= 6 && x <= 8 && y <= 5 && y >= 4) return 'g';
      return null;
    });
    return c.rows();
  },
  scroll: () => {
    const c = canvas();
    c.each((x, y) => {
      if (x >= 2 && x <= 3 && y >= 3 && y <= 12) return 'g';
      if (x >= 12 && x <= 13 && y >= 3 && y <= 12) return 'g';
      if (x >= 4 && x <= 11 && y >= 4 && y <= 11) {
        if ((y === 6 || y === 8 || y === 10) && x >= 5 && x <= 10) return 'G';
        return y === 4 || y === 11 ? 's' : 'b';
      }
      return null;
    });
    return c.rows();
  },
  bone: () => {
    const c = canvas();
    c.each((x, y) => {
      if (x >= 4 && x <= 11 && (y === 7 || y === 8)) return y === 7 ? 'h' : 'b';
      for (const [cx, cy] of [[3, 5], [3, 10], [12, 5], [12, 10]]) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= 4.5) return (x - cx) + (y - cy) < 0 ? 'h' : 'b';
      }
      return null;
    });
    return c.rows();
  },
};

// the default colors a kind gets when the AI (or the words) gave none: [base, accent]
const OBJECT_DEFAULTS = {
  helmet: ['#cfd4da', '#e7c35a'], chestplate: ['#cfd4da', '#e7c35a'], leggings: ['#cfd4da', '#e7c35a'], boots: ['#cfd4da', '#e7c35a'],
  book: ['#8b5a2b', '#e7c35a'], key: ['#f5c518', '#fff3b0'], feather: ['#f2f2f2', '#8b5a2b'], egg: ['#efe6cf', '#e7c35a'],
  coin: ['#f5c518', '#e0a800'], heart: ['#e11d48', '#fb7185'], mushroom: ['#e0433a', '#f2f2f2'], shield: ['#8b5a2b', '#cfd4da'],
  crown: ['#f5c518', '#5ce1e6'], ring: ['#f5c518', '#5ce1e6'], crystal: ['#5ce1e6', '#f2fbff'], arrow: ['#cfd4da', '#e7c35a'],
  bucket: ['#cfd4da', '#5b8def'], fish: ['#4f9bd9', '#f5c518'], scroll: ['#f4e4bc', '#8b5a2b'], bone: ['#efe6cf', '#8d8d8d'],
};

// block patterns: 16 rows of tones, from the seed alone. main/accent come from BLOCK_DEFAULTS and the colors.
const cells = (x, y, seed, n = 2) => hash(Math.floor(x / n), Math.floor(y / n), seed);
const grid = (fn) => Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => fn(x, y)).join(''));
const BLOCK_ART = {
  ore: (seed) => {
    const veins = Array.from({ length: 6 }, (_, i) => [hash(i, 0, seed + 101) * 13 + 1, hash(i, 1, seed + 101) * 13 + 1]);
    return grid((x, y) => {
      for (const [cx, cy] of veins) if ((x - cx) ** 2 + (y - cy) ** 2 <= 2.4) return (x - cx) + (y - cy) < 0 ? 'a' : 'g';
      const v = cells(x, y, seed);
      return v < 0.2 ? 'h' : v < 0.75 ? 'b' : 's';
    });
  },
  stone_bricks: (seed) => grid((x, y) => {
    if (y % 4 === 0) return 's';
    const row = Math.floor(y / 4);
    const off = (row % 2) * 4;
    if ((x + off) % 8 === 0) return 's';
    const v = hash(Math.floor((x + off) / 8), row, seed);
    return v < 0.22 ? 'h' : v > 0.82 ? 's' : 'b';
  }),
  planks: (seed) => grid((x, y) => {
    const board = Math.floor(y / 4);
    if (y % 4 === 0) return 's';
    const seam = Math.floor(hash(board, 0, seed) * 16);
    if (x === seam || x === (seam + 8) % 16) return 's';
    const grain = (x * 3 + board * 5 + Math.floor(hash(board, x, seed) * 2)) % 9;
    return grain === 0 ? 'h' : grain === 4 ? 's' : 'b';
  }),
  dirt: (seed) => grid((x, y) => {
    const v = cells(x, y, seed);
    return v < 0.22 ? 'h' : v < 0.7 ? 'b' : 's';
  }),
  grass_top: (seed) => grid((x, y) => {
    const v = cells(x, y, seed);
    return v < 0.3 ? 'h' : v < 0.8 ? 'b' : 's';
  }),
  grass_side: (seed) => grid((x, y) => {
    const edge = 3 + Math.floor(hash(x, 0, seed) * 3);
    if (y < edge) {
      const v = cells(x, y, seed);
      return v < 0.3 ? 'h' : v < 0.8 ? 'b' : 's';
    }
    const v = hash(x, y, seed + 7);
    return v < 0.1 ? 'G' : v < 0.2 ? 'a' : 'g';
  }),
  lava: (seed) => grid((x, y) => {
    const v = (x * 2 + y + Math.floor(cells(x, y, seed) * 3)) % 7;
    return v === 0 ? 'g' : v <= 2 ? 'b' : v <= 4 ? 'h' : v === 5 ? 's' : 'G';
  }),
  water: (seed) => grid((x, y) => {
    const wave = (y + (x >> 2) + Math.floor(hash(x >> 3, y >> 2, seed) * 2)) % 4;
    if (wave === 0 && (x + (y >> 1)) % 6 < 3) return 'h';
    if (wave === 2 && (x * 7 + y * 3 + seed) % 11 === 0) return 'a';
    return wave === 3 ? 's' : 'b';
  }),
  glowing: (seed) => grid((x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return 'G';
    if (x % 4 === 2 && y % 4 === 2) return 'h';
    const v = cells(x, y, seed);
    return v < 0.25 ? 's' : 'b';
  }),
  metal_block: () => grid((x, y) => {
    if (x === 0 || y === 0) return 'h';
    if (x === 15 || y === 15) return 's';
    if ((x === 2 || x === 13) && (y === 2 || y === 13)) return 'k';
    if (x === 7 || x === 8 || y === 7 || y === 8) return 's';
    return 'b';
  }),
  crystal_block: (seed) => grid((x, y) => {
    if (hash(x, y, seed) < 0.035) return 'a';
    const d = (x + y + (hash(x >> 2, y >> 2, seed) > 0.5 ? 1 : 0)) % 6;
    return d < 2 ? 'h' : d < 4 ? 'b' : 's';
  }),
  wool: (seed) => grid((x, y) => {
    const v = cells(x, y, seed);
    return v < 0.25 ? 'h' : v < 0.75 ? 'b' : 's';
  }),
  obsidian: (seed) => grid((x, y) => {
    const v = cells(x, y, seed);
    return v < 0.1 ? 'a' : v < 0.3 ? 'h' : v < 0.8 ? 'b' : 'k';
  }),
};
const BLOCK_DEFAULTS = {
  ore: { main: '#8d8d8d', accent: '#e7c35a' }, stone_bricks: { main: '#8d8d8d', accent: '#5c5c5c' },
  planks: { main: '#a8743a', accent: '#5c3a1c' }, dirt: { main: '#8b5a2b', accent: '#5c3a1c' },
  grass_top: { main: '#5fb335', accent: '#3d7a22' }, grass_side: { main: '#5fb335', accent: '#8b5a2b' },
  lava: { main: '#ff6a13', accent: '#ffd23f' }, water: { main: '#2f6fe0', accent: '#9fd8ff' },
  glowing: { main: '#ffd23f', accent: '#fff3b0' }, metal_block: { main: '#cfd4da', accent: '#8d8d8d' },
  crystal_block: { main: '#5ce1e6', accent: '#f2fbff' }, wool: { main: '#f2f2f2', accent: '#8d8d8d' },
  obsidian: { main: '#2a1f3d', accent: '#b57edc' },
};

/** Kinds made of objects (armor, tools without a shape of their own, small items). */
export const EXTRA_KINDS = [...Object.keys(OBJECT_ART), ...Object.keys(BLOCK_ART)];
/** Kinds that fill the square (no transparency). */
export const BLOCK_KINDS = [...Object.keys(BLOCK_ART), 'block'];
/** Every kind the AI may pick: the shapes of minecraft-core first, then EXTRA_KINDS. */
export const KINDS_ALL = [...SHAPES, ...EXTRA_KINDS];
const isBlockKind = (k) => BLOCK_KINDS.includes(k);

const upscale2 = ({ palette, rows }) => ({
  palette,
  rows: rows.flatMap((r) => { const s = [...r].map((c) => c + c).join(''); return [s, s]; }),
});

function paintObject(tones, base, accent) {
  const palette = toPalette(base, accent);
  const g = tones.map((r) => [...fit16(r)]);
  const out = g.map((r) => r.slice());
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (g[y][x] !== '.') continue;
    let edge = false;
    for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1 && !edge; dx++) {
      const c = g[y + dy]?.[x + dx];
      if (c && c !== '.') edge = true;
    }
    if (edge) out[y][x] = 'o';
  }
  return { palette, rows: out.map((r) => r.join('')) };
}

/**
 * A texture for a kind and colors ({palette, rows}, 16x16 or 32x32 with size). Objects get an outline; blocks have no
 * transparency and change with the seed. SHAPES (sword, bow...) are drawn by minecraft-core. null for an unknown kind.
 */
export function drawKind(kind, colors, { size = 16, seed = 0 } = {}) {
  const k = String(kind ?? '');
  const cs = Array.isArray(colors) ? colors.map(okHex).filter(Boolean) : [];
  let out = null;
  if (BLOCK_ART[k]) {
    const d = BLOCK_DEFAULTS[k];
    const main = k === 'ore' ? d.main : cs[0] ?? d.main;
    const accent = k === 'ore' ? cs[0] ?? d.accent : cs[1] ?? d.accent;
    out = { palette: toPalette(main, accent), rows: BLOCK_ART[k](Number(seed) || 0) };
  } else if (OBJECT_ART[k]) {
    const d = OBJECT_DEFAULTS[k] ?? ['#9aa0a6', '#e7c35a'];
    out = paintObject(OBJECT_ART[k](), cs[0] ?? d[0], cs[1] ?? d[1]);
  } else if (SHAPES.includes(k)) {
    out = drawShape(k, cs);
  } else {
    return null;
  }
  return size === 32 ? upscale2(out) : out;
}

/** The same hue turned by `deg` (variants: "otra versión" keeps the kind and turns the colors a little). */
export function shiftHue(hex, deg) {
  const c = okHex(hex);
  if (!c) return hex;
  const [h, s, l] = toHsl(hexRgb(c));
  if (s < 0.08) return c;
  return rgbHex(fromHsl(h + deg, s, l));
}

const KIND_HELP = {
  sword: 'a sword', axe: 'an axe', pickaxe: 'a pickaxe', shovel: 'a shovel', hoe: 'a hoe', bow: 'a bow',
  wand: 'a magic wand or staff', gem: 'a cut gem or diamond', ingot: 'a metal ingot bar', apple: 'an apple or fruit',
  potion: 'a potion bottle or a liquid in a bottle', orb: 'a glowing orb or pearl', block: 'a plain solid block',
  helmet: 'a helmet (armor for the head)', chestplate: 'chest armor (a tunic)', leggings: 'leg armor (pants)', boots: 'boots',
  egg: 'an egg (dragon egg too)', book: 'a book or spellbook', key: 'a key', feather: 'a feather', bone: 'a bone',
  crown: 'a crown', shield: 'a shield', arrow: 'an arrow', ring: 'a ring', crystal: 'a pointed crystal',
  mushroom: 'a mushroom', coin: 'a coin', bucket: 'a bucket', fish: 'a fish', scroll: 'a scroll or parchment', heart: 'a heart',
  ore: 'a stone block with colored ore veins (any mineral)', stone_bricks: 'a stone bricks block', planks: 'a wood planks block',
  dirt: 'a dirt block', grass_top: 'a grass top block', grass_side: 'a grass block (green top, dirt side)', lava: 'a lava block',
  water: 'a water block', glowing: 'a glowing light block', metal_block: 'a polished metal block', crystal_block: 'a crystal block',
  wool: 'a wool block', obsidian: 'an obsidian block',
};

// the answers the AI sometimes gives instead of a kind name
const KIND_SYNONYMS = {
  armor: 'chestplate', shirt: 'chestplate', pants: 'leggings', trousers: 'leggings', shoes: 'boots', hat: 'helmet',
  spellbook: 'book', sphere: 'orb', pearl: 'orb', ball: 'orb', bottle: 'potion', liquid: 'water', magma: 'lava', fire: 'lava',
  diamond: 'gem', emerald: 'gem', ruby: 'gem', brick: 'stone_bricks', bricks: 'stone_bricks', wood: 'planks', log: 'planks',
  grass: 'grass_side', dragon_egg: 'egg', pick: 'pickaxe', staff: 'wand', dagger: 'sword', blade: 'sword', food: 'apple',
  fruit: 'apple', paper: 'scroll', map: 'scroll', metal: 'metal_block', iron_block: 'metal_block', glass: 'crystal_block',
  mineral: 'ore', stone: 'block', glow: 'glowing', sheep_wool: 'wool', fishing: 'fish', pen: 'feather', heart_shape: 'heart',
};

const resolveKind = (raw) => {
  const n = String(raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (KINDS_ALL.includes(n)) return n;
  return KIND_SYNONYMS[n] ?? null;
};

/**
 * Chat messages asking the AI for the kind and colors of `idea`. Answer: {"kind":"<one>","colors":["#main","#accent"]}.
 * `block` says the idea is a block; `variant` asks for another pick than before.
 */
export function kindPrompt(idea, { lang = 'en', block = false, variant = 0 } = {}) {
  const list = KINDS_ALL.map((k) => `- ${k}: ${KIND_HELP[k] ?? k}`).join('\n');
  const system = 'Choose how to draw this Minecraft texture. Answer ONLY JSON {"kind":"<one kind from the list>","colors":["#main","#accent"]}.\n'
    + `Kinds:\n${list}\n`
    + 'Pick the CLOSEST kind. Colors must match the idea: fire → orange and yellow, ice → light blue, ruby → red, obsidian → very dark purple. '
    + 'Example: {"kind":"sword","colors":["#ff6a13","#ffd23f"]}';
  const user = `Texture: ${String(idea ?? '').trim() || 'a small simple item'}.`
    + (block ? ' It is a block.' : '')
    + (variant ? ` Pick a different kind or other colors than before (variation ${variant}).` : '')
    + (lang && lang !== 'en' ? ` The player writes in ${lang}.` : '');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** {kind, colors} from the AI's answer (text around it is fine). Bad colors are dropped; null when no kind is there. */
export function kindFromAnswer(raw) {
  let obj = extract(raw);
  if (!obj && typeof raw === 'string') obj = extract(raw.replace(/'/g, '"'));
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    const kind = resolveKind(obj.kind);
    if (!kind) return null;
    const colors = Array.isArray(obj.colors) ? obj.colors.map(okHex).filter(Boolean).slice(0, 3) : [];
    return { kind, colors };
  }
  if (typeof raw !== 'string') return null;
  for (const word of raw.toLowerCase().match(/[a-z_]+/g) ?? []) {
    const kind = resolveKind(word);
    if (kind) return { kind, colors: [] };
  }
  return null;
}

// ---- words, in the 9 languages, for what a name is (kind) and what color it has
const OBJECT_WORDS = [
  ['helmet', ['helmet*', 'helm', 'casco*', 'casque*', 'capacete*', 'шлем', 'mũ bảo hiểm', 'ヘルメット', 'elmo*']],
  ['chestplate', ['chestplate*', 'peto', 'plastron*', 'peitoral*', 'нагрудник', 'áo giáp', 'チェストプレート', 'brustpanzer', 'corazza*']],
  ['leggings', ['leggings', 'legging', 'polainas', 'calças', 'pantalones', 'pantalón', 'поножи', 'quần giáp', 'レギンス', 'beinschutz', 'gambali', 'hosen']],
  ['boots', ['boots', 'boot', 'botas', 'bota', 'bottes', 'botte*', 'stiefel', 'stivali', 'ботинк*', 'сапог*', 'giày', 'ブーツ']],
  ['egg', ['egg', 'eggs', 'huevo*', 'œuf*', 'ovo', 'ovos', 'яйц*', 'trứng', '卵', 'uovo*', 'Ei']],
  ['book', ['book', 'books', 'libro*', 'livre*', 'livro*', 'книг*', 'sách', '本', 'buch', 'libro']],
  ['key', ['key', 'keys', 'llave*', 'clé*', 'clef*', 'chave*', 'ключ*', 'chìa khóa', '鍵', 'schlüssel', 'chiave*']],
  ['feather', ['feather*', 'pluma*', 'plume*', 'pena', 'pena', 'перо', 'lông vũ', '羽', 'feder*', 'piuma*']],
  ['bone', ['bone', 'bones', 'hueso*', 'osso', 'кост*', 'xương', '骨', 'knochen', 'ossa']],
  ['crown', ['crown*', 'corona*', 'couronne*', 'coroa*', 'корона', 'vương miện', '王冠', 'krone*']],
  ['shield', ['shield*', 'escudo*', 'bouclier*', 'scudo*', 'щит', 'khiên', 'シールド', 'schild*']],
  ['arrow', ['arrow*', 'flecha*', 'flèche*', 'freccia*', 'стрел*', 'mũi tên', '矢', 'pfeil*']],
  ['ring', ['ring', 'rings', 'anillo*', 'anneau*', 'anel', 'anel*', 'кольц*', 'nhẫn', '指輪', 'anello*', 'ringe']],
  ['crystal', ['crystal', 'crystals', 'cristal*', 'kristall*', 'cristallo*', 'кристалл*', 'pha lê', 'クリスタル']],
  ['mushroom', ['mushroom*', 'champiñ*', 'hongo*', 'champignon*', 'cogumelo*', 'гриб*', 'nấm', 'キノコ', 'pilz*', 'fungo*']],
  ['coin', ['coin', 'coins', 'moneda*', 'pièce*', 'moeda*', 'монет*', 'đồng xu', 'コイン', 'münze*', 'moneta*']],
  ['bucket', ['bucket*', 'cubeta*', 'balde*', 'seau*', 'ведр*', 'xô', 'バケツ', 'eimer', 'secchio*']],
  ['fish', ['fish', 'fishes', 'pez', 'peces', 'poisson*', 'peixe*', 'рыб*', 'cá', '魚', 'fisch*', 'pesce*']],
  ['scroll', ['scroll*', 'pergamino*', 'parchemin*', 'pergaminho*', 'свиток', 'cuộn', '巻物', 'schriftrolle', 'pergamena*']],
  ['heart', ['heart', 'hearts', 'corazón', 'corazon', 'cœur', 'coração', 'сердц*', 'trái tim', 'ハート', 'herz*', 'cuore']],
];
const ORE_WORDS = ['ore', 'ores', 'mineral*', 'minerai*', 'minério*', 'руда', 'руд*', 'quặng', '鉱石', 'erz*', 'minerale*'];
const BLOCK_WORDS = ['block', 'blocks', 'bloque*', 'bloc', 'bloco*', 'блок*', 'khối', 'ブロック', 'blocco*'];
const MATERIAL_WORDS = [
  ['obsidian', ['obsidian*', 'obsidiana*', 'obsidienne', 'обсидиан*', '黒曜石', 'ossidiana']],
  ['lava', ['lava', 'lave', 'лава', 'dung nham', '溶岩', 'magma']],
  ['glowing', ['glow*', 'luminous*', 'lumineux*', 'luminoso*', 'brilhante*', 'светящ*', 'phát sáng', '発光', 'leucht*', 'lámpara*', 'lampe*', 'lâmpada*', 'lampada*']],
  ['wool', ['wool*', 'lana*', 'laine*', 'lã', 'шерст*', 'len', 'ウール', 'wolle*']],
  ['grass_side', ['grass*', 'pasto*', 'césped*', 'herbe*', 'grama', 'трав*', 'cỏ', '草', 'gras', 'erba*']],
  ['dirt', ['dirt', 'tierra*', 'terre*', 'terra', 'земл*', 'đất', '土', 'erde*']],
  ['planks', ['plank*', 'planche*', 'tablón', 'tablones', 'tabla*', 'madera*', 'wood', 'wooden', 'bois', 'madeira*', 'tábua', 'доск*', 'gỗ', '木板', 'holz*', 'legno', 'assi', 'tavol*']],
  ['stone_bricks', ['brick*', 'ladrillo*', 'brique*', 'tijolo*', 'кирпич*', 'gạch', 'レンガ', 'ziegel*', 'mattone*']],
  ['water', ['water', 'agua*', 'eau*', 'água*', 'wasser', 'acqua*', 'вода*', 'nước', '水']],
  ['metal_block', ['metal*', 'iron', 'hierro*', 'fer', 'ferro', 'eisen', 'железн*', 'sắt', '鉄', 'steel', 'acero*', 'acier*', 'aço']],
];
const COLOR_WORDS = [
  ['#2a1f3d', ['obsidian*', 'obsidiana*', 'obsidienne', 'обсидиан*', '黒曜石', 'ossidiana']],
  ['#e11d48', ['ruby*', 'rubí*', 'rubi', 'rubin*', 'рубин*', 'ルビー', 'rubino']],
  ['#22c55e', ['emerald*', 'esmeralda*', 'émeraude', 'smaragd*', 'smeraldo', 'изумруд*', 'エメラルド', 'ngọc lục bảo']],
  ['#2563eb', ['sapphire*', 'zafiro*', 'saphir', 'safira', 'zaffiro', 'сапфир*', 'サファイア']],
  ['#5ce1e6', ['diamond*', 'diamante*', 'diamant', 'алмаз*', 'ダイヤ*', 'kim cương']],
  ['#ff6a13', ['fire*', 'fuego', 'feu', 'fogo', 'feuer', 'fuoco', 'огон*', 'огн*', '火', '炎', 'lửa', 'flame*', 'llama*', 'blaze*', 'lava', 'лава']],
  ['#7dd3fc', ['ice*', 'hielo*', 'glace*', 'gelo', 'eis', 'ghiaccio', 'лёд', 'лед', '氷', 'băng', 'frost*', 'escarcha*']],
  ['#f5c518', ['gold*', 'oro', 'ouro', 'dorad*', 'doré*', 'золот*', '金', 'vàng', 'golden*']],
  ['#a855f7', ['magic*', 'mágic*', 'magia', 'magique', 'magico', 'магич*', '魔法', 'phép thuật', 'magie', 'zauber*']],
  ['#8b3fd9', ['purple*', 'morad*', 'violet*', 'púrpura', 'purpura', 'roxo', 'lila', 'viola', 'фиолет*', '紫', 'tím']],
  ['#3b2350', ['dragon*', 'dragón*', 'drache*', 'drago*', 'дракон*', 'rồng', 'ドラゴン']],
  ['#dc2626', ['red*', 'rojo*', 'roja*', 'rouge*', 'vermelh*', 'rot', 'rosso', 'красн*', '赤', 'đỏ']],
  ['#ff8c1a', ['orange*', 'naranja*', 'laranja*', 'orangen', 'arancion*', 'оранж*', 'オレンジ', 'cam']],
  ['#ffd23f', ['yellow*', 'amarill*', 'jaune*', 'amarelo*', 'gelb', 'giallo', 'жёлт*', 'желт*', '黄']],
  ['#4caf50', ['green*', 'verde*', 'vert*', 'grün*', 'зелен*', '緑', 'xanh lá']],
  ['#2f6fe0', ['blue*', 'azul*', 'bleu*', 'blau', 'blu', 'синий', 'синего', '青', 'xanh dương']],
  ['#ff7ac8', ['pink*', 'rosa*', 'rose*', 'rosado*', 'розов*', 'ピンク', 'hồng']],
  ['#f2f2f2', ['white*', 'blanc*', 'blanco*', 'branco*', 'weiß', 'weiss', 'bianco*', 'бел*', '白', 'trắng']],
  ['#2d2a3a', ['black*', 'negr*', 'noir*', 'preto*', 'schwarz', 'nero', 'чёрн*', 'черн*', '黒', 'đen']],
  ['#8d8d8d', ['gray*', 'grey*', 'gris*', 'grau', 'grigio', 'сер*', '灰', 'xám']],
  ['#7a4a22', ['brown*', 'marrón', 'marron', 'marrom*', 'braun', 'marrone', 'коричн*', '茶', 'nâu']],
  ['#3ee0d0', ['cyan*', 'cian*', 'turquesa*', 'turquoise', 'türkis', 'бирюз*', 'lục lam']],
];
const OBJECT_RX = OBJECT_WORDS.map(([kind, words]) => [kind, rxWords(words, { end: true })]);
const ORE_RX = rxWords(ORE_WORDS, { end: true });
const BLOCK_RX = rxWords(BLOCK_WORDS, { end: true });
const MATERIAL_RX = MATERIAL_WORDS.map(([kind, words]) => [kind, rxWords(words, { end: true })]);
const COLOR_RX = COLOR_WORDS.map(([hex, words]) => [hex, rxWords(words, { end: true })]);

/** The colors a name says (up to two, in the order they are said): "fire sword" → [orange]. Empty when none. */
function colorsIn(s) {
  const found = [];
  for (const [hex, re] of COLOR_RX) {
    const m = re.exec(s);
    if (m && !found.some((f) => f.hex === hex)) found.push({ at: m.index, hex });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.hex).slice(0, 2);
}

/**
 * The kind a name asks for, with no AI: { kind, colors } where colors is what the name says ([] when it says none),
 * or null when no kind is in it. Works in the 9 languages ("espada de fuego", "mineral de rubí", "casco de obsidiana").
 */
export function localKind(idea) {
  const s = String(idea ?? '').trim();
  if (!s) return null;
  const blockWord = BLOCK_RX.test(s);
  let kind = null;
  if (ORE_RX.test(s)) kind = 'ore';
  if (!kind) for (const [k, re] of OBJECT_RX) if (re.test(s)) { kind = k; break; }
  if (!kind) {
    const shape = shapeFor(s);
    if (shape) kind = shape;
  }
  if (!kind) for (const [k, re] of MATERIAL_RX) if (re.test(s)) { kind = k; break; }
  if (!kind && blockWord) kind = 'block';
  if (!kind) return null;
  if (blockWord && (kind === 'gem' || kind === 'crystal')) kind = 'crystal_block';
  if (blockWord && kind === 'ingot') kind = 'metal_block';
  return { kind, colors: colorsIn(s) };
}

/**
 * A texture drawn from a kind and colors, checked with validateTexture: {palette, rows} or null. `seed` changes the
 * pattern of a block (the "otra versión" of a block); `idea` is only for the error text.
 */
export function draftTexture(idea, { kind, colors = [], seed = 0, size = 16 } = {}) {
  const d = drawKind(kind, colors, { size: size === 32 ? 32 : 16, seed });
  if (!d) return null;
  const checked = validateTexture(d, { kind: isBlockKind(kind) ? 'block' : 'item' });
  return checked.ok ? checked.texture : null;
}

// ---------------------------------------------------------------------------------------------------------------
// The textures of an addon: which of its PNG files are not pixel art yet, one batch for the AI, and back in

const LANG_TITLES = (files) => {
  const titles = {};
  const text = typeof files['RP/texts/en_US.lang'] === 'string' ? files['RP/texts/en_US.lang'] : '';
  for (const line of text.split('\n')) {
    const m = /^([^=]+)=(.*)$/.exec(line.trim());
    if (m) titles[m[1].trim()] = m[2].trim();
  }
  return titles;
};

const iconOf = (node) => {
  const i = node?.components?.['minecraft:icon'];
  if (typeof i === 'string') return i;
  return typeof i?.texture === 'string' ? i.texture : typeof i?.textures === 'string' ? i.textures : null;
};

const materialOf = (node) => {
  const mi = node?.components?.['minecraft:material_instances'];
  if (!mi || typeof mi !== 'object') return null;
  for (const m of Object.values(mi)) {
    const t = typeof m === 'string' ? m : m?.texture;
    if (typeof t === 'string') return t;
  }
  return null;
};

/**
 * The PNG files of a spec that are shapes or flat colors, not hand pixel art: [{path, name, kind, hand:false, label}].
 * `label` is the item's or block's name from the .lang file (or the file name), what the AI draws.
 */
export function textureTargets(spec) {
  const files = spec?.files ?? {};
  const titles = LANG_TITLES(files);
  const byShort = new Map(); // short name -> { id, kind }
  for (const doc of Object.values(files)) {
    if (!doc || typeof doc !== 'object' || doc.png) continue;
    const item = doc['minecraft:item'];
    const block = doc['minecraft:block'];
    const node = item ?? block;
    const id = node?.description?.identifier;
    if (!node || typeof id !== 'string') continue;
    const kind = item ? 'item' : 'block';
    for (const short of [iconOf(node), materialOf(node)]) if (short && !byShort.has(short)) byShort.set(short, { id, kind });
  }
  const out = [];
  for (const [path, value] of Object.entries(files)) {
    if (!path.startsWith('RP/') || !path.endsWith('.png')) continue;
    const p = value?.png;
    if (!p || typeof p !== 'object' || Array.isArray(p.rows)) continue;
    const name = path.split('/').pop().replace(/\.png$/, '');
    const ref = byShort.get(name);
    let kind = ref?.kind ?? 'item';
    if (!ref) {
      if (/\/blocks?\//.test(path)) kind = 'block';
      else if (/\/(entity|entities)\//.test(path)) kind = 'entity';
    }
    const title = ref ? (titles[`item.${ref.id}`] ?? titles[`tile.${ref.id}`]) : undefined;
    out.push({ path, name, kind, hand: false, label: title ?? name.replace(/[_-]+/g, ' ') });
  }
  return out;
}

/** One message asking the AI to draw all the targets (the first MAX_BATCH). Answer: {"textures":{"<path>":{palette,rows}}}. */
export function batchPrompt(targets, idea, { lang = 'en', variant = 0 } = {}) {
  const list = (targets ?? []).slice(0, MAX_BATCH);
  const lines = list.map((t) => `- "${t.path}": ${isBlockKind(t.kind) || t.kind === 'block' ? 'block' : 'item'}, "${t.label}"`).join('\n');
  const system = 'You choose how each of several textures of one Minecraft addon is drawn, all at once. Answer with ONE JSON object and nothing else: '
    + '{"textures":{"<path>":{"kind":"<one kind>","colors":["#main","#accent"]}}} with one entry for each path listed. '
    + `Kinds: ${KINDS_ALL.join(', ')}. Pick the CLOSEST kind for each name (blocks: ${BLOCK_KINDS.join(', ')}). `
    + 'Colors match the name (fire → orange and yellow, ice → light blue, ruby → red). The set should look like one pack.';
  const user = `Addon: ${String(idea ?? '').trim() || 'a small addon'}.\n${lines}`
    + (variant ? `\nPick different kinds or other colors than before (variation ${variant}).` : '')
    + (lang && lang !== 'en' ? `\n(The player writes in ${lang}; the pictures have no text.)` : '');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/**
 * The textures of a batch answer, only those that pass validateTexture and finish: {path: texture}. Anything else is
 * left out (the caller keeps the shape for it).
 */
export function parseBatch(raw, targets) {
  const out = {};
  let obj = extract(raw);
  if (!obj && typeof raw === 'string') obj = extract(raw.replace(/'/g, '"'));
  const map = obj?.textures && typeof obj.textures === 'object' && !Array.isArray(obj.textures) ? obj.textures : null;
  if (!map) return out;
  for (const t of (targets ?? []).slice(0, MAX_BATCH)) {
    const entry = map[t.path];
    if (!entry || typeof entry !== 'object') continue;
    // a kind and colors: drawn here; rows (an explicit free drawing): checked, repaired, cleaned up as before
    const kind = resolveKind(entry.kind);
    if (kind) {
      const colors = Array.isArray(entry.colors) ? entry.colors.map(okHex).filter(Boolean).slice(0, 3) : [];
      const tex = draftTexture(t.label ?? '', { kind, colors });
      if (tex) out[t.path] = tex;
      continue;
    }
    const kindOfPath = t.kind === 'block' ? 'block' : 'item';
    const checked = validateTexture(repairGrid(entry, 16), { kind: kindOfPath });
    if (!checked.ok) continue;
    const done = finish(checked.texture, { kind: kindOfPath });
    const again = validateTexture(done, { kind: kindOfPath });
    if (again.ok) out[t.path] = again.texture;
  }
  return out;
}

/**
 * The spec with those PNG files replaced by the textures of `map`. Only paths that are PNG files of the spec and whose
 * texture passes validateTexture change; the same paths keep every link (item_texture.json, terrain_texture.json).
 */
export function applyTextures(spec, map) {
  const files = { ...spec.files };
  for (const [path, tex] of Object.entries(map ?? {})) {
    if (!files[path] || !files[path].png || !path.endsWith('.png')) continue;
    const checked = validateTexture(tex);
    if (!checked.ok) continue;
    files[path] = { png: { rows: checked.texture.rows, palette: checked.texture.palette } };
  }
  return { ...spec, files };
}
