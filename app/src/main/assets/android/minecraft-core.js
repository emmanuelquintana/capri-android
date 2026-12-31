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

const EXAMPLE = '{"name":"Fire Sword","description":"A sword that burns","rp":true,"files":{'
  + '"BP/items/fire_sword.json":{"format_version":"1.21.0","minecraft:item":{"description":{"identifier":"capri:fire_sword","menu_category":{"category":"equipment","group":"itemGroup.name.sword"}},'
  + '"components":{"minecraft:icon":"fire_sword","minecraft:max_stack_size":1,"minecraft:hand_equipped":true,"minecraft:damage":8,"minecraft:durability":{"max_durability":300}}}},'
  + '"RP/textures/item_texture.json":{"format_version":"1.10.0","resource_pack_name":"capri","texture_name":"atlas.items","texture_data":{"fire_sword":{"textures":"textures/items/fire_sword"}}},'
  + '"RP/textures/items/fire_sword.png":{"png":{"shape":"sword","colors":["#ff6a13","#f5c518"]}},'
  + '"RP/texts/en_US.lang":"item.capri:fire_sword=Fire Sword"}}';

const RULES = [
  'You write Minecraft Bedrock (1.21) addons as ONE JSON object and nothing else: no prose, no markdown fences.',
  'Shape: {"name":"Short Name","description":"one line","rp":true,"files":{"BP/path.json":{...},"RP/path.png":{"png":{...}},"RP/texts/en_US.lang":"text"}}',
  'Rules:',
  '- Behavior files go under BP/, resource files under RP/. Every item and block needs RP/ files (icon and texture), so rp is true for them.',
  '- Allowed BP folders: items, blocks, entities, recipes, loot_tables, trading, functions, spawn_rules, texts.',
  '- Allowed RP folders: textures, models, entity, attachables, animations, render_controllers, sounds, texts. No ui, no scripts.',
  '- Every JSON file except sounds needs "format_version" as a string, for example "1.21.0" (item_texture.json and terrain_texture.json: "1.10.0").',
  '- Every new identifier uses the namespace capri:, for example "capri:fire_sword". Never redefine a minecraft: item.',
  '- No JavaScript, no scripts, no manifest.json (the app writes it), no binary files. Images are only {"png": {...}} objects, in this order of preference:',
  '  {"png":{"shape":"sword","colors":["#main","#accent"]}} draws a finished 16x16 icon with outline and shading. Shapes: sword, axe, pickaxe, shovel, hoe, bow, wand, gem, ingot, apple, potion, orb, block (for a block face). Prefer this.',
  '  {"png":{"rows":[16 strings of 16 chars],"palette":{"a":"#rrggbb"}}} is hand pixel art, "." is transparent. Never use a flat {"color"} square for an item.',
  '- EVERY item needs: "minecraft:icon":"short_name" in its components, an entry "short_name":{"textures":"textures/items/short_name"} in RP/textures/item_texture.json, and the png at that path.',
  '- EVERY item needs "menu_category" in its description ({"category":"equipment"|"items"|"construction"|"nature"}), or it never shows in the creative menu.',
  '- A weapon or tool also needs "minecraft:max_stack_size":1, "minecraft:hand_equipped":true, "minecraft:damage" (swords 5-9) and "minecraft:durability":{"max_durability":N}.',
  '- A block needs "minecraft:geometry":"minecraft:geometry.full_block" and "minecraft:material_instances":{"*":{"texture":"short_name","render_method":"opaque"}} with its image listed in RP/textures/terrain_texture.json.',
  '- A recipe uses "minecraft:recipe_shaped" with "tags":["crafting_table"], a pattern of up to 3 lines of up to 3 letters, a key for every letter and a result item that exists.',
  '- Names for players: RP/texts/en_US.lang as ONE string with lines like item.capri:fire_sword=Fire Sword (blocks: tile.capri:x=Name).',
  '- Keep it small and correct: at most 12 files. The addon must really work.',
  `Complete example for "a fire sword" (follow this structure): ${EXAMPLE}`,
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
  if (p.shape !== undefined) {
    if (!SHAPES.includes(p.shape)) return `shape must be one of: ${SHAPES.join(', ')}`;
    if (p.colors !== undefined && (!Array.isArray(p.colors) || p.colors.length > 2 || p.colors.some((c) => !HEX.test(c)))) return 'colors must be a list of one or two #rrggbb';
    return null;
  }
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
  const spec = { name, description, files: clean, rp: hasRP };
  if (errors.length === 0) errors.push(...crossChecks(spec));
  out.spec = spec;
  out.ok = errors.length === 0 && (hasBP || hasRP);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Pixel art Capri draws herself (1.16). A model that only gives {"color":"#ff8800"} makes every item a flat orange
// square, and one that draws 16 rows by hand rarely gets the shape right. So an image can also be
// {"png":{"shape":"sword","colors":["#ff8800","#ffd23f"]}}: she draws that shape with an outline and shading.

export const SHAPES = ['sword', 'axe', 'pickaxe', 'shovel', 'hoe', 'bow', 'wand', 'gem', 'ingot', 'apple', 'potion', 'orb', 'block'];

const mix = (hex, to, k) => {
  const n = (i) => parseInt(hex.slice(1 + i, 3 + i), 16);
  const m = (i) => Math.round(n(i) + (to - n(i)) * k).toString(16).padStart(2, '0');
  return `#${m(0)}${m(2)}${m(4)}`;
};
const lighter = (c, k = 0.45) => mix(c, 255, k);
const darker = (c, k = 0.4) => mix(c, 0, k);

function grid() {
  const g = Array.from({ length: 16 }, () => Array(16).fill('.'));
  const set = (x, y, r) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = r; };
  const line = (x0, y0, x1, y1, r) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) set(Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1)), r);
  };
  const disc = (cx, cy, rx, ry, r, shade) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1) set(x, y, shade ? (d > 0.62 && x + y > cx + cy ? 's' : d < 0.22 && x + y < cx + cy ? 'h' : r) : r);
    }
  };
  return { g, set, line, disc };
}

const DRAW = {
  sword({ set, line }) {
    for (let i = 0; i <= 6; i++) { set(12 - i, 2 + i, 'h'); set(13 - i, 2 + i, 'b'); set(14 - i, 2 + i, i === 0 ? '.' : 's'); }
    set(13, 1, 'h'); set(14, 1, 'b'); set(14, 2, 'b');
    line(4, 7, 8, 11, 'g'); line(5, 7, 9, 11, 'g');
    line(5, 10, 2, 13, 'w'); line(4, 10, 2, 12, 'W'); set(1, 14, 'g');
  },
  axe({ set, line, disc }) {
    line(3, 13, 10, 6, 'w'); line(4, 13, 11, 6, 'W');
    disc(10.5, 5, 3.4, 3.2, 'b', true);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (x < 8 && y > 4) set(x, y, '.');
    line(3, 13, 9, 7, 'w'); line(4, 13, 10, 7, 'W');
  },
  pickaxe({ set, line }) {
    line(3, 13, 11, 5, 'w'); line(4, 13, 12, 5, 'W');
    const arc = [[3, 6], [4, 4], [6, 3], [8, 2], [10, 2], [12, 3], [13, 5], [14, 7]];
    for (let i = 0; i < arc.length - 1; i++) { line(...arc[i], ...arc[i + 1], 'b'); line(arc[i][0], arc[i][1] + 1, arc[i + 1][0], arc[i + 1][1] + 1, 's'); }
    set(8, 2, 'h'); set(10, 2, 'h'); set(6, 3, 'h');
  },
  shovel({ set, line, disc }) {
    line(2, 14, 10, 6, 'w'); line(3, 14, 11, 6, 'W');
    disc(11.5, 4.5, 2.6, 3.2, 'b', true);
    set(10, 8, 'w'); set(11, 7, 'W');
  },
  hoe({ set, line }) {
    line(3, 14, 11, 6, 'w'); line(4, 14, 12, 6, 'W');
    line(8, 3, 13, 3, 'b'); line(8, 4, 13, 4, 's'); line(8, 3, 8, 6, 'b'); set(9, 3, 'h'); set(11, 3, 'h');
    line(12, 5, 12, 7, 'W');
  },
  bow({ line }) {
    const arc = [[4, 2], [8, 3], [11, 6], [11, 9], [8, 12], [4, 13]];
    for (let i = 0; i < arc.length - 1; i++) { line(...arc[i], ...arc[i + 1], 'w'); line(arc[i][0] - 1, arc[i][1], arc[i + 1][0] - 1, arc[i + 1][1], 'W'); }
    line(4, 2, 4, 13, 'h');
  },
  wand({ set, line }) {
    line(2, 14, 10, 6, 'w'); line(3, 14, 11, 6, 'W');
    for (const [x, y] of [[12, 3], [11, 4], [12, 4], [13, 4], [12, 5], [12, 2], [14, 4], [10, 4]]) set(x, y, 'b');
    set(12, 3, 'h'); set(12, 4, 'h'); set(11, 3, 'g'); set(13, 3, 'g'); set(11, 5, 'g'); set(13, 5, 'g'); set(12, 1, 'g');
  },
  gem({ set }) {
    const rows = [[6, 9], [4, 11], [3, 12], [3, 12], [4, 11], [5, 10], [6, 9], [7, 8]];
    rows.forEach(([a, b], i) => { for (let x = a; x <= b; x++) set(x, 3 + i, x < 8 - (i < 3 ? 0 : 1) && i < 4 ? (x < a + 2 ? 'h' : 'b') : x > b - 2 ? 's' : 'b'); });
    set(7, 5, 'h'); set(8, 5, 'h'); set(5, 6, 'h'); set(7, 4, 'h');
  },
  ingot({ set }) {
    for (let y = 5; y <= 10; y++) for (let x = 3 + (10 - y) ; x <= 11 + (10 - y) - 2; x++) set(x, y, y === 5 ? 'h' : y >= 9 ? 's' : 'b');
    for (let x = 6; x <= 12; x++) set(x, 4, 'h');
  },
  apple({ set, disc }) {
    disc(8, 9, 5, 4.6, 'b', true); set(8, 4, 's'); set(8, 3, 'w'); set(8, 2, 'w'); set(9, 2, 'g'); set(10, 2, 'g'); set(9, 3, 'g');
    set(6, 7, 'h'); set(6, 8, 'h');
  },
  potion({ set, disc, line }) {
    line(6, 2, 9, 2, 'w'); line(7, 3, 8, 6, 'g'); line(7, 3, 7, 6, 'g'); set(8, 3, 'g'); set(8, 4, 'g'); set(8, 5, 'g');
    disc(7.5, 10, 4.4, 4, 'b', true);
    for (let y = 7; y < 10; y++) for (let x = 4; x < 12; x++) if (y < 8 && (x < 5 || x > 10)) set(x, y, '.');
  },
  orb({ disc, set }) {
    disc(8, 8, 5.4, 5.4, 'b', true); set(6, 6, 'h'); set(7, 6, 'h'); set(6, 7, 'h');
  },
  block({ set }) {
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = rnd(); set(x, y, r < 0.18 ? 'h' : r < 0.45 ? 's' : 'b'); }
  },
};

const WOOD = '#8b5a2b';
const KEYWORDS = [
  [/sword|espada|épée|espada|schwert|spada|меч|剣|kiếm|blade|katana|daga|dagger/i, 'sword'],
  [/pickaxe|pico|piolet|pioche|picareta|spitzhacke|piccone|кирк|ツルハシ|cuốc chim/i, 'pickaxe'],
  [/\baxe\b|hacha|hache|machado|axt|ascia|топор|斧|rìu/i, 'axe'],
  [/shovel|pala\b|pelle|pá\b|schaufel|pala|лопат|シャベル|xẻng/i, 'shovel'],
  [/\bhoe\b|azada|houe|enxada|hacke|zappa|мотыг|クワ|cuốc\b/i, 'hoe'],
  [/\bbow\b|arco|arc\b|bogen|лук\b|弓|cung/i, 'bow'],
  [/wand|varita|baguette|varinha|zauberstab|bacchetta|палоч|杖|đũa|staff|bastón|cetro|sceptre/i, 'wand'],
  [/apple|manzana|pomme|maçã|apfel|mela|яблок|りんご|táo|food|comida|fruit|fruta/i, 'apple'],
  [/potion|poción|pocion|potion|poção|trank|pozione|зель|ポーション|thuốc/i, 'potion'],
  [/ingot|lingote|lingot|barra|barren|lingotto|слиток|インゴット|thỏi/i, 'ingot'],
  [/gem|gema|joyau|diamond|diamante|emerald|esmeralda|crystal|cristal|rubí|ruby|ダイヤ|алмаз|kim cương/i, 'gem'],
  [/orb|orbe|esfera|sphere|pearl|perla|bola|ball/i, 'orb'],
];

/** The shape a name suggests ("Fire Sword" → sword), or null. */
export function shapeFor(text) {
  const s = String(text ?? '');
  for (const [re, shape] of KEYWORDS) if (re.test(s)) return shape;
  return null;
}

const COLOR_WORDS = [
  [/fire|fuego|feu|fogo|feuer|fuoco|огн|火|炎|lửa|lava|magma|llama|flame|blaze/i, '#ff6a13'],
  [/ice|hielo|glace|gelo|eis|ghiaccio|лёд|лед|氷|băng|frost|nieve|snow|freeze/i, '#5fd3f2'],
  [/diamond|diamante|diamant|алмаз|ダイヤ|kim cương/i, '#3ee0d0'],
  [/emerald|esmeralda|émeraude|smaragd|smeraldo|изумруд|エメラルド/i, '#22c55e'],
  [/gold|oro\b|or\b|ouro|golden|dorad|золот|金/i, '#f5c518'],
  [/ruby|rubí|rubi|rubin|rubino|рубин|redstone|rojo|red\b|rouge|vermelh|rot\b|rosso|красн|赤/i, '#e11d48'],
  [/amethyst|amatista|purple|morado|violet|púrpura|lila|ender|void|vacío|shadow|sombra|dark|oscur/i, '#8b3fd9'],
  [/water|agua|eau|água|wasser|acqua|вод|水|blue|azul|bleu|blau|blu\b|син|青|sapphire|zafiro/i, '#2f6fe0'],
  [/iron|hierro|fer\b|ferro|eisen|желез|鉄|silver|plata|steel|acero/i, '#cfd4da'],
  [/poison|veneno|toxic|slime|acid|ácido|green|verde|vert\b|grün|зелен|緑/i, '#6bc12b'],
  [/pink|rosa|rose\b|rosado|розов|ピンク|magic|magia|mágic|unicorn/i, '#ff7ac8'],
  [/wood|madera|bois|madeira|holz|legno|дерев|木|oak|roble/i, '#a8743a'],
  [/stone|piedra|pierre|pedra|stein|pietra|камен|石|rock|roca/i, '#8d8d8d'],
  [/black|negro|noir|preto|schwarz|nero|чёрн|черн|黒|obsidian|obsidiana|netherite/i, '#2d2a3a'],
];

/** A base color a name suggests ("fire sword" → orange), or a steady one picked from the name. */
export function colorFor(text) {
  const s = String(text ?? '');
  for (const [re, color] of COLOR_WORDS) if (re.test(s)) return color;
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const [r, g, b] = [0, 8, 4].map((n) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (0.6 - 0.35 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The {rows, palette} of a shape: an outline, shading from the base color, a wood handle where it has one. */
export function drawShape(shape, colors) {
  const draw = DRAW[shape] ?? DRAW.orb;
  const base = /^#[0-9a-fA-F]{6}$/.test(colors?.[0] ?? '') ? colors[0].slice(0, 7) : '#9aa0a6';
  const accent = /^#[0-9a-fA-F]{6}$/.test(colors?.[1] ?? '') ? colors[1].slice(0, 7) : '#e7c35a';
  const art = grid();
  draw(art);
  const g = art.g.map((r) => r.slice());
  const filled = (x, y) => y >= 0 && y < 16 && x >= 0 && x < 16 && art.g[y][x] !== '.';
  if (shape !== 'block') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (art.g[y][x] !== '.') continue;
      outer: for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (filled(x + dx, y + dy)) { g[y][x] = 'o'; break outer; }
    }
  }
  return {
    rows: g.map((r) => r.join('')),
    palette: {
      b: base, h: lighter(base), s: darker(base), o: darker(base, 0.78),
      w: WOOD, W: darker(WOOD, 0.3), g: accent,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Making it work in Minecraft (1.16). Models forget the same things: the item has no icon component, the icon
// has no entry in item_texture.json, the texture file is missing or a flat square, the creative menu has no
// place for it, the name is missing from the .lang file, a block has no look. Those are filled in here, from
// what the addon already says, so the item shows up with a picture instead of a purple-and-black square.

const NAME_OF = (id) => String(id).split(':').pop();
const TITLE_OF = (id) => NAME_OF(id).replace(/[_\-]+/g, ' ').replace(/\b\p{L}/gu, (c) => c.toUpperCase()).trim();
const clone = (o) => JSON.parse(JSON.stringify(o));

// which creative menu group and which default components a kind of item gets
const KINDS = {
  sword: { group: 'itemGroup.name.sword', category: 'equipment', stack: 1, hand: true, damage: 7, durability: 250 },
  axe: { group: 'itemGroup.name.axe', category: 'equipment', stack: 1, hand: true, damage: 9, durability: 250 },
  pickaxe: { group: 'itemGroup.name.pickaxe', category: 'equipment', stack: 1, hand: true, durability: 250 },
  shovel: { group: 'itemGroup.name.shovel', category: 'equipment', stack: 1, hand: true, durability: 250 },
  hoe: { group: 'itemGroup.name.hoe', category: 'equipment', stack: 1, hand: true, durability: 250 },
  bow: { group: 'itemGroup.name.bow', category: 'equipment', stack: 1, hand: false },
  wand: { category: 'equipment', stack: 1, hand: true },
  apple: { category: 'items', group: 'itemGroup.name.miscFood' },
  potion: { category: 'items' },
};

function texturesList(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.filter((v) => typeof v === 'string');
  if (value && typeof value === 'object') return texturesList(value.path ?? value.texture ?? value.textures);
  return [];
}

// the short name an item's icon component points to, or null
function iconName(icon) {
  if (typeof icon === 'string') return icon;
  if (icon && typeof icon === 'object') {
    if (typeof icon.texture === 'string') return icon.texture;
    const d = icon.textures;
    if (typeof d === 'string') return d;
    if (d && typeof d.default === 'string') return d.default;
  }
  return null;
}

const solid = (p) => p && p.rows === undefined && p.shape === undefined && /^#[0-9a-fA-F]{6}/.test(p.color ?? '');

/**
 * The same addon with its gaps filled. Takes the spec of validate() (never changes it) and returns
 * { spec, fixes } with `fixes` a list of plain-English lines of what was added or corrected.
 */
export function polish(spec, { idea = '' } = {}) {
  const files = clone(spec.files);
  const fixes = [];
  const note = (s) => fixes.push(s);
  const hint = `${idea} ${spec.name} ${spec.description}`;

  const json = (path) => (files[path] && typeof files[path] === 'object' && !files[path].png ? files[path] : null);
  const lang = { text: files['RP/texts/en_US.lang'] ?? '' };
  const hasName = (key) => new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\.name)?\\s*=`, 'm').test(lang.text);
  const addName = (key, title) => { if (!hasName(key)) { lang.text = `${lang.text}${lang.text && !lang.text.endsWith('\n') ? '\n' : ''}${key}=${title}\n`; note(`name ${title} added`); } };

  const textures = { items: {}, blocks: {} }; // short name -> path, as item_texture.json / terrain_texture.json say
  const readSheet = (path, bucket) => {
    const sheet = json(path);
    for (const [k, v] of Object.entries(sheet?.texture_data ?? {})) {
      const list = texturesList(v?.textures);
      if (list.length) bucket[k] = list[0];
    }
  };
  readSheet('RP/textures/item_texture.json', textures.items);
  readSheet('RP/textures/terrain_texture.json', textures.blocks);

  const ensurePng = (path, base, bucketKey, shape, label) => {
    const file = `${path.replace(/\.png$/, '')}.png`;
    if (!file.startsWith('RP/')) return;
    const have = files[file];
    if (!have || (solid(have.png) && bucketKey === 'items' && shape && shape !== 'orb')) {
      files[file] = { png: { shape, colors: [have ? have.png.color : base] } };
      note(have ? `${label}: flat color replaced by a drawn ${shape}` : `${label}: texture drawn (${shape})`);
    }
  };

  // ---- items
  for (const path of Object.keys(files)) {
    if (!/^BP\/items\/[^/]+\.json$/.test(path)) continue;
    const doc = json(path);
    const item = doc?.['minecraft:item'];
    if (!item || typeof item !== 'object') continue;
    const id = item.description?.identifier;
    if (typeof id !== 'string' || !id.includes(':')) continue;
    const short = NAME_OF(id);
    const look = `${hint} ${short}`;
    const kind = shapeFor(`${short} ${spec.name}`) ?? shapeFor(hint) ?? 'orb';
    const def = KINDS[kind] ?? {};
    item.description ??= {};
    item.components = item.components && typeof item.components === 'object' ? item.components : {};
    if (!item.description.menu_category) {
      item.description.menu_category = { category: def.category ?? 'items', ...(def.group ? { group: def.group } : {}) };
      note(`${short}: placed in the creative menu`);
    }
    const c = item.components;
    // the icon: whatever the model pointed at, else the item's own short name
    let icon = iconName(c['minecraft:icon']);
    if (!icon) { icon = short; c['minecraft:icon'] = short; note(`${short}: icon component added`); }
    else if (c['minecraft:icon'] && typeof c['minecraft:icon'] === 'object' && c['minecraft:icon'].texture) {
      c['minecraft:icon'] = icon; // "texture" was only 1.20.50; a plain short name works in every version
    }
    if (!textures.items[icon]) {
      const named = Object.keys(files).find((p) => /^RP\/textures\/items\/[^/]+\.png$/.test(p) && NAME_OF(p.replace(/\.png$/, '').split('/').pop()) === icon);
      textures.items[icon] = named ? named.replace(/^RP\//, '').replace(/\.png$/, '') : `textures/items/${icon}`;
      note(`${short}: texture registered`);
    }
    ensurePng(`RP/${textures.items[icon]}`, colorFor(look), 'items', kind, short);
    if (def.stack && c['minecraft:max_stack_size'] === undefined) c['minecraft:max_stack_size'] = def.stack;
    if (def.hand && c['minecraft:hand_equipped'] === undefined) c['minecraft:hand_equipped'] = true;
    if (def.damage && c['minecraft:damage'] === undefined) { c['minecraft:damage'] = def.damage; note(`${short}: damage ${def.damage} added`); }
    if (def.durability && c['minecraft:durability'] === undefined) c['minecraft:durability'] = { max_durability: def.durability };
    addName(`item.${id}`, TITLE_OF(id));
  }

  // ---- blocks
  for (const path of Object.keys(files)) {
    if (!/^BP\/blocks\/[^/]+\.json$/.test(path)) continue;
    const block = json(path)?.['minecraft:block'];
    const id = block?.description?.identifier;
    if (typeof id !== 'string' || !id.includes(':')) continue;
    const short = NAME_OF(id);
    block.components = block.components && typeof block.components === 'object' ? block.components : {};
    const c = block.components;
    if (!block.description.menu_category) { block.description.menu_category = { category: 'construction' }; note(`${short}: placed in the creative menu`); }
    if (!c['minecraft:geometry']) { c['minecraft:geometry'] = 'minecraft:geometry.full_block'; note(`${short}: block shape added`); }
    let key = null;
    const mi = c['minecraft:material_instances'];
    if (mi && typeof mi === 'object') key = Object.values(mi).map((m) => (typeof m === 'string' ? m : m?.texture)).find((t) => typeof t === 'string');
    if (!key) {
      key = short;
      c['minecraft:material_instances'] = { '*': { texture: short, render_method: 'opaque' } };
      note(`${short}: block look added`);
    }
    if (!textures.blocks[key]) { textures.blocks[key] = `textures/blocks/${short}`; }
    ensurePng(`RP/${textures.blocks[key]}`, colorFor(`${hint} ${short}`), 'blocks', 'block', short);
    addName(`tile.${id}`, TITLE_OF(id));
  }

  // ---- the texture sheets and the language list, written back whole
  const needsRp = Object.keys(files).some((p) => p.startsWith('RP/'));
  if (needsRp) {
    if (Object.keys(textures.items).length) {
      const old = json('RP/textures/item_texture.json') ?? {};
      files['RP/textures/item_texture.json'] = {
        resource_pack_name: 'capri', texture_name: 'atlas.items', ...old,
        texture_data: Object.fromEntries(Object.entries(textures.items).map(([k, v]) => [k, { textures: v }])),
      };
    }
    if (Object.keys(textures.blocks).length) {
      const old = json('RP/textures/terrain_texture.json') ?? {};
      files['RP/textures/terrain_texture.json'] = {
        resource_pack_name: 'capri', texture_name: 'atlas.terrain', padding: 8, num_mip_levels: 4, ...old,
        texture_data: Object.fromEntries(Object.entries(textures.blocks).map(([k, v]) => [k, { textures: v }])),
      };
    }
    if (lang.text) {
      files['RP/texts/en_US.lang'] = lang.text;
      if (!files['RP/texts/languages.json']) files['RP/texts/languages.json'] = ['en_US'];
    }
  } else if (lang.text) {
    files['RP/texts/en_US.lang'] = lang.text;
    files['RP/texts/languages.json'] = ['en_US'];
  }

  // ---- recipes: the crafting table tag Minecraft needs
  for (const path of Object.keys(files)) {
    if (!/^BP\/recipes\//.test(path)) continue;
    const doc = json(path);
    const r = doc?.['minecraft:recipe_shaped'] ?? doc?.['minecraft:recipe_shapeless'];
    if (r && !r.tags) { r.tags = ['crafting_table']; note('recipe: crafting table tag added'); }
  }
  return { spec: { ...spec, files, rp: Object.keys(files).some((p) => p.startsWith('RP/')) }, fixes };
}

/** Problems a model must fix itself (a recipe using an item nobody defined). */
export function crossChecks(spec) {
  const errors = [];
  const defined = new Set();
  for (const doc of Object.values(spec.files)) {
    if (!doc || typeof doc !== 'object' || doc.png) continue;
    for (const node of Object.values(doc)) {
      const id = node?.description?.identifier;
      if (typeof id === 'string') defined.add(id);
    }
  }
  const mine = (id) => typeof id === 'string' && id.startsWith('capri:');
  const item = (e) => (typeof e === 'string' ? e : e?.item);
  for (const [path, doc] of Object.entries(spec.files)) {
    if (!/^BP\/recipes\//.test(path) || !doc || typeof doc !== 'object') continue;
    const r = doc['minecraft:recipe_shaped'] ?? doc['minecraft:recipe_shapeless'];
    if (!r) continue;
    const used = [item(r.result)];
    if (r.key) used.push(...Object.values(r.key).map(item));
    if (Array.isArray(r.ingredients)) used.push(...r.ingredients.map(item));
    for (const id of used) if (mine(id) && !defined.has(id)) errors.push(`${path}: uses ${id} but no file defines it`);
    if (doc['minecraft:recipe_shaped']) {
      const pattern = r.pattern;
      if (!Array.isArray(pattern) || pattern.length < 1 || pattern.length > 3 || pattern.some((l) => typeof l !== 'string' || l.length < 1 || l.length > 3)) {
        errors.push(`${path}: pattern must be 1-3 lines of 1-3 characters`);
      } else {
        for (const ch of pattern.join('')) if (ch !== ' ' && !(r.key && Object.hasOwn(r.key, ch))) errors.push(`${path}: pattern letter "${ch}" is not in key`);
      }
    }
  }
  return errors;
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

export function crc32(bytes) {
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

export function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// zlib stream made of stored (uncompressed) blocks: small images, no deflate needed
export function zlibStored(raw) {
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

export function pngChunk(type, data) {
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
export function renderPng(p) {
  if (p.shape !== undefined) p = { ...drawShape(p.shape, p.colors) };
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
export function build(input, { now, rand, idea } = {}) {
  const v = validate(input);
  if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
  const made = polish(v.spec, { idea });
  const { name, description, files } = made.spec;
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
  // every pack gets a pack_icon.png (Minecraft shows a magenta/black «missing texture» square without one): the
  // addon's first drawn texture, or a gem when it has none
  const firstPng = paths.find((p) => p.toLowerCase().endsWith('.png') && files[p]?.png);
  const iconPng = firstPng ? files[firstPng].png : { shape: 'gem', colors: ['#6c5ce7', '#e7c35a'] };
  for (const pack of Object.keys(packs)) {
    if (!paths.includes(`${pack}/pack_icon.png`)) {
      entries.push({ name: single ? 'pack_icon.png' : `${title} ${pack}/pack_icon.png`, data: renderPng(iconPng) });
    }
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
    fixes: made.fixes,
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
