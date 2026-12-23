// Capri draws real pixel-art textures for Minecraft addons (1.17): "hazme una textura de espada de fuego" as a PNG, and
// the textures an addon needs instead of a flat square. This is the part that needs no window and no network: it reads
// the request in her 9 languages, writes the prompt the user's own AI answers with (JSON only), checks and cleans what
// comes back, recolors and shades it deterministically, and encodes PNG bytes. Pure and self-contained (imports only
// minecraft-core.js), so it runs the same in the WebView and in node --test (see tools/tests/texture-core.test.mjs).
// Everything here is additive: when a texture is missing or invalid, the caller keeps the shape that polish() draws.

import { extract, renderPng, pngChunk, zlibStored, concat } from './minecraft-core.js';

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
export function batchPrompt(targets, idea, { lang = 'en', size = 16, variant = 0 } = {}) {
  const list = (targets ?? []).slice(0, MAX_BATCH);
  const n = size === 32 ? 32 : 16;
  const lines = list.map((t) => `- "${t.path}": ${t.kind}, "${t.label}"`).join('\n');
  const system = `${RULES_TEXTURE.replace(/\bN\b/g, String(n))}\n`
    + 'You draw several textures for one addon at once. Answer with ONE JSON object and nothing else: '
    + '{"textures":{"<path>":{"palette":{"a":"#rrggbb"},"rows":[N strings of N characters]}}} with one entry for each path listed. '
    + 'Each texture is a different picture of its own item or block; the whole set must look like one pack (the same style and palette family).';
  const user = `Addon: ${String(idea ?? '').trim() || 'a small addon'}. Size ${n}x${n} for every texture.\n${lines}`
    + (variant ? `\nMake different designs than before (variation ${variant}), same subjects.` : '')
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
    if (!entry) continue;
    const kind = t.kind === 'block' ? 'block' : 'item';
    const checked = validateTexture(normalizeTexture(entry), { kind });
    if (!checked.ok) continue;
    const done = finish(checked.texture, { kind });
    const again = validateTexture(done, { kind });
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
