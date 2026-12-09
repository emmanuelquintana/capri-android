// Capri makes Minecraft Bedrock addons from chat (1.14.0): "hazme un addon de Minecraft con una espada de fuego".
// This is the part that needs no window and no network. It reads the request in her 9 languages, writes the prompt
// the user's own AI answers with (JSON only), checks what comes back, and builds the .mcaddon / .mcpack zip that
// Minecraft imports. Pure and self-contained (no imports, no Node-only APIs), so it runs the same in the WebView and
// in node --test (see tools/tests/minecraft-core.test.mjs).

const LANG_NAMES = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', ru: 'Russian', vi: 'Vietnamese', ja: 'Japanese', de: 'German', it: 'Italian' };

// ---------------------------------------------------------------------------------------------------------------
// Words, per language. A Latin or Cyrillic word must stand alone ("mod" is not "model"); Japanese has no spaces,
// so it is not boxed in. Longer words are tried first.

const CREATE = {
  es: ['crea', 'creame', 'crear', 'haz', 'hazme', 'hazlo', 'hacer', 'genera', 'generame', 'generar', 'construye', 'construyeme', 'construir', 'diseña', 'diseñame', 'diseñar', 'arma', 'armame'],
  en: ['make', 'create', 'build', 'generate', 'design', 'craft'],
  fr: ['crée', 'crée-moi', 'créer', 'fais', 'fais-moi', 'faire', 'génère', 'générer', 'construis', 'construire', 'fabrique', 'fabriquer'],
  pt: ['cria', 'cria-me', 'criar', 'faz', 'faz-me', 'faça', 'fazer', 'gera', 'gerar', 'constrói', 'construir', 'monta', 'montar'],
  ru: ['создай', 'создайте', 'создать', 'сделай', 'сделайте', 'сделать', 'сгенерируй', 'сгенерировать'],
  vi: ['tạo', 'làm', 'xây', 'dựng'],
  ja: ['作ってください', '作って', '作成してください', '作成して', '作成', '作る', '作れ', 'つくって', '生成'],
  de: ['erstelle', 'erstell', 'mach', 'mach mir', 'mache', 'machen', 'bau', 'baue', 'generiere', 'erzeuge'],
  it: ['crea', 'creami', 'creare', 'fai', 'fammi', 'fare', 'genera', 'generami', 'generare', 'costruisci', 'costruire', 'realizza', 'realizzare'],
};

// "I want" style: only counts when an addon word comes with it ("quiero jugar minecraft" is not a request)
const WANT = {
  es: ['quiero', 'quisiera', 'me gustaría', 'me gustaria', 'necesito'],
  en: ['i want', 'i need', 'i would like', 'want'],
  fr: ['je veux', 'veux', 'voudrais', "j'aimerais"],
  pt: ['quero', 'queria', 'preciso'],
  ru: ['хочу', 'хотел бы', 'хотела бы', 'нужен', 'нужна'],
  vi: ['muốn', 'cần'],
  ja: ['欲しい', 'ほしい', '作りたい', 'つくりたい'],
  de: ['ich will', 'ich möchte', 'möchte', 'will'],
  it: ['voglio', 'vorrei', 'mi serve'],
};

const MC = ['minecraft', 'minecrafts', 'mine craft', 'マイクラ', 'マインクラフト', 'マイクラフト',
  'майнкрафт', 'майнкрафте', 'майнкрафта', 'майнкрафту', 'майнкрафтом', 'майнкрафты', 'майн крафт'];

const ADDON = ['add-on', 'add-ons', 'addon', 'addons', 'add on', 'mod', 'mods', 'modding',
  'complemento', 'complementos', 'paquete', 'paquetes', 'pack', 'packs', 'pacote', 'pacotes', 'pacchetto', 'pacchetti',
  'erweiterung', 'erweiterungen', 'extension', 'extensión', 'extensiones', 'extensions', 'complément', 'compléments',
  'aditamento', 'aditamentos', 'módulo', 'módulos', 'module', 'modules',
  'аддон', 'аддоны', 'аддона', 'аддоне', 'аддоном', 'мод', 'моды', 'мода', 'моду', 'моде', 'модов', 'модом',
  'модификация', 'модификацию', 'アドオン', 'モッド', 'tiện ích', 'bổ sung'];

// "texture pack" / "resource pack" / "paquete de texturas": a pack of pictures only, no behavior
const PACK = ['texture pack', 'texture packs', 'texturepack', 'resource pack', 'resource packs', 'resourcepack',
  'paquete de texturas', 'paquetes de texturas', 'pack de texturas', 'paquete de recursos', 'pacote de texturas',
  'pacote de recursos', 'pacchetto di texture', 'pacchetto di risorse', 'pack de ressources', 'pack de textures',
  'texturpack', 'texturpaket', 'resourcepaket', 'ressourcenpaket', 'テクスチャパック', 'リソースパック', 'gói texture',
  'gói tài nguyên', 'пакет текстур', 'пакета текстур', 'пакете текстур', 'пакет ресурсов', 'ресурспак', 'текстурпак', 'текстур-пак', 'ресурс-пак'];

const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BOX = '(?<![\\p{Script=Latin}\\p{Script=Cyrillic}])';
const BOX_END = '(?![\\p{Script=Latin}\\p{Script=Cyrillic}])';
const rx = (words, flags = 'iu') =>
  new RegExp(`${BOX}(?:${[...words].sort((a, b) => b.length - a.length).map(esc).join('|')})${BOX_END}`, flags);

const ALL_CREATE = Object.values(CREATE).flat();
const ALL_WANT = Object.values(WANT).flat();
const FILLER_WORDS = ['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'a', 'al', 'con', 'para', 'me',
  'mi', 'le', 'lo', 'the', 'an', 'of', 'for', 'with', 'some', 'um', 'uma', 'uns', 'umas', 'o', 'os', 'as', 'ein', 'eine',
  'einen', 'einem', 'mir', 'mich', 'der', 'die', 'das', 'des', 'une', 'du', 'di', 'da', 'per', 'mit', 'e', 'y', 'and', 'et',
  'und', 'uno', 'della', 'dello', 'mio', 'mia', 'для', 'с', 'мне', 'один', 'одну', 'одна', 'cho', 'tôi', 'một',
  'có', 'để', 'avec', 'com'];
// what is left after the trigger words: spaces, dashes and punctuation at the edges, leading filler words
const EDGE = /^[\s\-–—,.:;!?¿¡"“”«»'’]+|[\s\-–—,.:;!?¿¡"“”«»'’]+$/g;
const FILLER = new RegExp(`^(?:(?:${FILLER_WORDS.map(esc).join('|')})(?![\\p{L}\\p{M}])[\\s]*)+`, 'iu');
const JA_EDGE = /^[のをでにがはへと、。]+|[のをでにがはへと、。]+$/g;

const tidy = (s) => {
  let prev;
  do {
    prev = s;
    s = s.replace(/\s+/g, ' ').replace(EDGE, '').replace(FILLER, '').replace(JA_EDGE, '');
  } while (s !== prev);
  return s.trim();
};

/**
 * What the child (or anyone) asked for, or null when it is not a Minecraft addon request.
 * @returns {{ idea: string, kind: 'addon' | 'pack' } | null} idea '' means: ask what to build.
 */
export function parse(text, lang = 'en') {
  const src = String(text ?? '').normalize('NFC').trim();
  if (!src) return null;
  const create = [...(CREATE[lang] ?? []), ...CREATE.en];
  const wish = [...(WANT[lang] ?? []), ...WANT.en];
  const hasCreate = rx(create).test(src);
  const hasWish = rx(wish).test(src);
  const hasAddon = rx(ADDON).test(src);
  const hasMc = rx(MC).test(src);
  if (!(hasCreate ? hasAddon || hasMc : hasWish && hasAddon)) return null;
  const kind = rx(PACK).test(src) ? 'pack' : 'addon';
  let idea = src
    .replace(rx(PACK, 'giu'), ' ')
    .replace(rx([...ALL_CREATE, ...ALL_WANT, ...MC, ...ADDON], 'giu'), ' ');
  idea = tidy(idea);
  return { idea, kind };
}

// ---------------------------------------------------------------------------------------------------------------
// What the AI is asked (in English, the answer in the player's language)

const RULES = [
  'You write Minecraft Bedrock (1.21) addons as ONE JSON object and nothing else: no prose, no markdown fences.',
  'Shape: {"name":"Short Name","description":"one line","rp":true,"files":{"BP/items/x.json":{...},"RP/textures/items/x.png":{"png":{"color":"#ff8800"}},"RP/texts/en_US.lang":"item.capri:x.name=X"}}',
  'Rules:',
  '- Behavior files go under BP/, resource files under RP/. Set "rp" to false and use only BP/ when no resources are needed.',
  '- Allowed BP folders: items, blocks, entities, recipes, loot_tables, trading, functions, spawn_rules, texts.',
  '- Allowed RP folders: textures, models, entity, attachables, animations, render_controllers, sounds, texts. No ui, no scripts.',
  '- Every JSON file except sounds needs "format_version" as a string, for example "1.21.0" (item_texture.json: "1.10.0").',
  '- Every new identifier uses the namespace capri:, for example "capri:fire_sword". Never redefine a minecraft: item.',
  '- No JavaScript, no scripts, no manifest.json (the app writes it), no binary files. Images are only {"png": {...}} objects:',
  '  {"png":{"color":"#rrggbb"}} gives a solid 16x16 texture; {"png":{"rows":[16 strings of 16 chars],"palette":{"a":"#rrggbb"}}}',
  '  gives pixel art, "." is transparent.',
  '- Item icons: an RP/textures/item_texture.json entry (texture_data: {name: {textures: "textures/items/name"}}) plus the png.',
  '- Names for players: a .lang file as a string with lines like item.capri:fire_sword.name=Fire Sword',
  '- Keep it small and correct: at most 12 files. The item must really work (for example damage and an icon in BP/items).',
].join('\n');

const LANG_LINE = (lang) => `Write "name" and "description" in ${LANG_NAMES[lang] ?? 'English'}, the language of the player.`;

/** Chat messages asking the user's AI for the addon JSON. */
export function promptFor(idea, lang = 'en') {
  return [
    { role: 'system', content: `${RULES}\n${LANG_LINE(lang)}` },
    { role: 'user', content: `Build this addon: ${String(idea ?? '').trim() || 'a small surprise item'}\nReply with the JSON object only.` },
  ];
}

/** Chat messages asking the AI to send the whole JSON again with the listed problems fixed. */
export function repairPrompt(raw, errors) {
  const list = (Array.isArray(errors) ? errors : [String(errors)]).slice(0, 12).map((e) => `- ${e}`).join('\n');
  return [
    { role: 'system', content: `Fix the Minecraft Bedrock addon JSON below. Keep what works. Reply with the FULL corrected JSON object only.\n${RULES}` },
    { role: 'user', content: `Problems found:\n${list}\n\nYour previous answer:\n${String(raw ?? '').slice(0, 12000)}` },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// Reading what the AI wrote

/** The JSON object inside an answer: plain, in a ```json fence, with text around it, or with trailing commas. */
export function extract(text) {
  if (text && typeof text === 'object' && !Array.isArray(text)) return text;
  if (typeof text !== 'string') return null;
  const t = text.trim();
  const candidates = [t];
  for (const m of t.matchAll(/```(?:json|JSON)?\s*\n?([\s\S]*?)```/g)) candidates.push(m[1].trim());
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a >= 0 && b > a) candidates.push(t.slice(a, b + 1));
  for (const c of candidates) {
    for (const variant of [c, c.replace(/,\s*([}\]])/g, '$1')]) {
      try {
        const v = JSON.parse(variant);
        if (v && typeof v === 'object' && !Array.isArray(v)) return v;
      } catch { /* try the next one */ }
    }
  }
  return null;
}

const MAX_FILES = 40;
const MAX_BYTES = 400 * 1024;
const BP_DIRS = ['items', 'blocks', 'entities', 'recipes', 'loot_tables', 'trading', 'functions', 'spawn_rules', 'texts'];
const RP_DIRS = ['textures', 'models', 'entity', 'attachables', 'animations', 'render_controllers', 'sounds', 'texts'];
const EXTS = ['.json', '.lang', '.png', '.mcfunction', '.txt'];
const NEEDS_FORMAT = ['items', 'blocks', 'entities', 'entity', 'recipes', 'loot_tables', 'spawn_rules', 'models', 'attachables', 'animations', 'render_controllers'];
const IDENT_DIRS = ['items', 'blocks', 'entities', 'spawn_rules'];
const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

function pathProblem(path) {
  if (typeof path !== 'string') return 'the path must be text';
  if (path.length > 120) return 'the path is longer than 120 characters';
  if (path.includes('\\')) return 'backslashes are not allowed';
  if (path.startsWith('/')) return 'the path must not start with /';
  const seg = path.split('/');
  if (seg.includes('..')) return '.. is not allowed';
  if (seg.includes('')) return 'empty folder name';
  if (seg[0] !== 'BP' && seg[0] !== 'RP') return 'the path must start with BP/ or RP/';
  if (seg.length < 3) return 'the file must be inside a folder, like BP/items/x.json';
  if (!(seg[0] === 'BP' ? BP_DIRS : RP_DIRS).includes(seg[1])) return `the folder ${seg[1]} is not allowed in ${seg[0]}/`;
  const dot = path.lastIndexOf('.');
  if (dot < path.lastIndexOf('/') || !EXTS.includes(path.slice(dot).toLowerCase())) return 'the file extension is not allowed';
  return null;
}

function pngProblem(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'png must be an object';
  if (p.rows !== undefined) {
    if (!Array.isArray(p.rows)) return 'rows must be a list';
    const n = p.rows.length;
    if (n !== 16 && n !== 32) return 'rows must have 16 or 32 lines';
    if (p.rows.some((r) => typeof r !== 'string' || r.length !== n)) return 'every row must be as long as the number of rows';
    const pal = p.palette ?? {};
    if (typeof pal !== 'object' || Array.isArray(pal)) return 'palette must be an object';
    for (const [ch, col] of Object.entries(pal)) if (!HEX.test(col)) return `palette color for "${ch}" must be #rrggbb`;
    for (const r of p.rows) for (const ch of r) if (ch !== '.' && !Object.hasOwn(pal, ch)) return `"${ch}" is not in the palette`;
    return null;
  }
  if (!HEX.test(p.color)) return 'color must be #rrggbb (or give rows and palette)';
  if (p.size !== undefined && p.size !== 16 && p.size !== 32) return 'size must be 16 or 32';
  return null;
}

function identifierProblems(path, obj, errors, warnings) {
  for (const [key, node] of Object.entries(obj)) {
    if (!key.startsWith('minecraft:') || !node || typeof node !== 'object') continue;
    const id = node.description?.identifier;
    if (typeof id !== 'string' || id.startsWith('capri:')) continue;
    if (id.startsWith('minecraft:')) warnings.push(`${path}: redefines ${id}`);
    else errors.push(`${path}: identifier "${id}" must use the capri: namespace`);
  }
}

/**
 * Checks what the AI sent. Returns the cleaned spec (JSON files as objects, manifests dropped) with the problems.
 * @returns {{ ok: boolean, errors: string[], warnings: string[], spec: object | null }}
 */
export function validate(input) {
  const errors = [];
  const warnings = [];
  const out = { ok: false, errors, warnings, spec: null };
  const s = typeof input === 'string' ? extract(input) : input;
  if (!s || typeof s !== 'object' || Array.isArray(s)) { errors.push('not a JSON object'); return out; }
  const name = typeof s.name === 'string' ? s.name.trim() : '';
  if (name.length < 1 || name.length > 40) errors.push('name must be 1-40 characters');
  if (s.description !== undefined && typeof s.description !== 'string') warnings.push('description ignored (not text)');
  const description = typeof s.description === 'string' ? s.description.trim().slice(0, 200) : '';
  const files = s.files;
  if (!files || typeof files !== 'object' || Array.isArray(files)) { errors.push('files must be an object'); return out; }
  const entries = Object.entries(files);
  if (entries.length < 1 || entries.length > MAX_FILES) errors.push(`files must have 1-${MAX_FILES} entries`);

  const clean = {};
  let size = 0;
  for (const [path, raw] of entries) {
    if (path === 'BP/manifest.json' || path === 'RP/manifest.json') { warnings.push(`${path} dropped (the app writes the manifests)`); continue; }
    const bad = pathProblem(path);
    if (bad) { errors.push(`${path}: ${bad}`); continue; }
    const [top, dir] = path.split('/');
    const ext = path.slice(path.lastIndexOf('.')).toLowerCase();
    let value = raw;
    if (ext === '.json') {
      if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch { errors.push(`${path}: not valid JSON`); continue; }
      }
      if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${path}: must be a JSON object`); continue; }
      if ((NEEDS_FORMAT.includes(dir) || /\/(item|terrain)_texture\.json$/.test(path)) && !value.format_version) {
        errors.push(`${path}: missing format_version`);
      }
      if (top === 'BP' && IDENT_DIRS.includes(dir)) identifierProblems(path, value, errors, warnings);
    } else if (ext === '.png') {
      const p = pngProblem(value?.png);
      if (p) { errors.push(`${path}: ${p}`); continue; }
    } else if (typeof value !== 'string') {
      errors.push(`${path}: must be text`);
      continue;
    }
    size += typeof value === 'string' ? value.length : JSON.stringify(value).length;
    clean[path] = value;
  }

  const paths = Object.keys(clean);
  const hasBP = paths.some((p) => p.startsWith('BP/'));
  const hasRP = paths.some((p) => p.startsWith('RP/'));
  if (paths.length === 0 && errors.length === 0) errors.push('needs at least one file in BP/ or RP/');
  if (size > MAX_BYTES) errors.push('the addon is larger than 400 KB');
  if (s.rp === true && !hasRP) warnings.push('rp was true but there are no RP/ files');
  out.spec = { name, description, files: clean, rp: hasRP };
  out.ok = errors.length === 0 && (hasBP || hasRP);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Building the zip Minecraft imports

/** A file name Android and Minecraft accept: no path or reserved characters. */
export function safeName(name) {
  const s = String(name ?? '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 60)
    .trim();
  return s || 'Capri addon';
}

/** Base64 of the bytes, in chunks (the WebView bridge takes text). */
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function defaultRand() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) {
    const a = new Uint32Array(1);
    c.getRandomValues(a);
    return a[0] / 4294967296;
  }
  return Math.random();
}

function uuid(rand) {
  const b = [];
  for (let i = 0; i < 16; i++) b.push(Math.floor(rand() * 256) & 255);
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = b.map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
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

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// zlib stream made of stored (uncompressed) blocks: small images, no deflate needed
function zlibStored(raw) {
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const out = new Uint8Array(2 + blocks * 5 + raw.length + 4);
  const dv = new DataView(out.buffer);
  let o = 0;
  out[o++] = 0x78;
  out[o++] = 0x01;
  for (let i = 0; i < blocks; i++) {
    const start = i * 65535;
    const len = Math.min(65535, raw.length - start);
    out[o++] = i === blocks - 1 ? 1 : 0;
    dv.setUint16(o, len, true);
    dv.setUint16(o + 2, ~len & 0xffff, true);
    o += 4;
    out.set(raw.subarray(start, start + len), o);
    o += len;
  }
  dv.setUint32(o, adler32(raw), false);
  return out;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

const hexRgba = (hex) => {
  const h = hex.slice(1);
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255];
};

/** A PNG (RGBA, 8 bit) of a `png` object from validate(): a solid color, or rows of palette characters. */
function renderPng(p) {
  let w;
  let h;
  let pixel;
  if (Array.isArray(p.rows)) {
    const pal = p.palette ?? {};
    h = w = p.rows.length;
    pixel = (x, y) => {
      const ch = p.rows[y][x];
      return ch === '.' || !Object.hasOwn(pal, ch) ? [0, 0, 0, 0] : hexRgba(pal[ch]);
    };
  } else {
    h = w = p.size === 32 ? 32 : 16;
    const c = hexRgba(p.color);
    pixel = () => c;
  }
  const raw = new Uint8Array(h * (1 + w * 4));
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const c = pixel(x, y);
      raw[o++] = c[0];
      raw[o++] = c[1];
      raw[o++] = c[2];
      raw[o++] = c[3];
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return concat([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlibStored(raw)),
    pngChunk('IEND', new Uint8Array(0)),
  ]);
}

/** A zip with STORE (no compression), UTF-8 names, local headers, central directory and end record. */
function makeZip(entries, now) {
  const d = new Date(now ?? Date.now());
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const crc = crc32(e.data);
    const size = e.data.length;
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    parts.push(lh, e.data);

    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + size;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  return concat([...parts, ...central, end]);
}

/**
 * The addon: one .mcaddon when there are BP and RP files, one .mcpack when there is only one pack.
 * `rand` returns numbers in [0, 1) for the UUIDs (tests pass a seeded one), `now` the zip's dates.
 * @returns {{ ok: boolean, name?: string, ext?: 'mcaddon' | 'mcpack', file?: string, bytes?: Uint8Array,
 *   count?: number, packs?: string[], warnings?: string[], errors?: string[] }}
 */
export function build(input, { now, rand } = {}) {
  const v = validate(input);
  if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
  const { name, description, files } = v.spec;
  const r = rand ?? defaultRand;
  const paths = Object.keys(files);
  const hasBP = paths.some((p) => p.startsWith('BP/'));
  const hasRP = paths.some((p) => p.startsWith('RP/'));
  const title = safeName(name);
  const ver = [1, 0, 0];
  const header = (id) => ({ name: title, description: description || title, uuid: id, version: ver, min_engine_version: [1, 21, 0] });

  const packs = {};
  if (hasBP) {
    const headerId = uuid(r);
    const bp = { format_version: 2, header: header(headerId), modules: [{ type: 'data', uuid: uuid(r), version: ver }] };
    packs.BP = { manifest: bp, headerId };
  }
  if (hasRP) {
    const headerId = uuid(r);
    const rp = { format_version: 2, header: header(headerId), modules: [{ type: 'resources', uuid: uuid(r), version: ver }] };
    packs.RP = { manifest: rp, headerId };
  }
  if (packs.BP && packs.RP) packs.BP.manifest.dependencies = [{ uuid: packs.RP.headerId, version: ver }];

  const enc = new TextEncoder();
  const single = !(hasBP && hasRP);
  const ext = single ? 'mcpack' : 'mcaddon';
  const entries = [];
  for (const [pack, { manifest }] of Object.entries(packs)) {
    const root = single ? '' : `${title} ${pack}/`;
    entries.push({ name: `${root}manifest.json`, data: enc.encode(JSON.stringify(manifest, null, 2)) });
  }
  for (const path of paths) {
    const value = files[path];
    const rest = path.slice(path.indexOf('/') + 1);
    const top = path.slice(0, path.indexOf('/'));
    const dot = path.lastIndexOf('.');
    const fileExt = path.slice(dot).toLowerCase();
    let data;
    if (fileExt === '.png') data = renderPng(value.png);
    else if (typeof value === 'string') data = enc.encode(value);
    else data = enc.encode(JSON.stringify(value, null, 2));
    entries.push({ name: single ? rest : `${title} ${top}/${rest}`, data });
  }
  return {
    ok: true,
    name: title,
    ext,
    file: `${title}.${ext}`,
    bytes: makeZip(entries, now),
    count: paths.length,
    packs: Object.keys(packs),
    warnings: v.warnings,
  };
}

/** [{name, size}] from the zip's central directory (tests and self-checks). */
export function unzipList(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= 0 && i >= b.length - 22 - 65535; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) return [];
  const count = dv.getUint16(end + 10, true);
  let p = dv.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const out = [];
  for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
    const size = dv.getUint32(p + 24, true);
    const n = dv.getUint16(p + 28, true);
    const x = dv.getUint16(p + 30, true);
    const c = dv.getUint16(p + 32, true);
    out.push({ name: dec.decode(b.subarray(p + 46, p + 46 + n)), size });
    p += 46 + n + x + c;
  }
  return out;
}
