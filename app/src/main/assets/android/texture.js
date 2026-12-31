// Textures for Minecraft (1.17.x): "hazme una textura de espada de fuego" draws one real pixel-art PNG, and an addon
// gets its own textures instead of a flat square (addonTextures, used by minecraft.js). Her AI (text, free) draws the
// grid of characters with a palette; with an image key the picture is reduced to 16 or 32 pixels; if both fail, the
// shape she already draws (minecraft-core.js) is the texture, so nothing gets worse. The rules are in texture-core.js
// (tested in Node, tools/tests/texture-core.test.mjs); this file is the part that talks to the AI and the phone.

import { call } from './native.js';
import * as core from './texture-core.js';
import { polish, validate, build, colorFor, toBase64, SHAPES } from './minecraft-core.js';

const AI_MS = 90 * 1000; // one texture: the AI takes a while; past this it is a failure
const ADDON_MS = 60 * 1000; // the addon's textures: after the addon itself, so less time (then the addon has none)
const COLOR_MS = 30 * 1000; // only the colors of a name that has a kind but no color: a short question
const PENDING_MS = 25 * 1000; // after "¿qué textura?", the next thing you say is the idea
const FRESH_MS = 10 * 60 * 1000; // "más roja" means the texture on the table, for ten minutes
const FREE_MS = 3 * 60 * 1000; // a free change ("ponle una gema") only right after a texture, and only when it is short
const FREE_WORDS = 6;
const PICTURE_CAP = 4_000_000; // pixels: a bigger picture from the image AI is not reduced (the phone's memory)

const T = {
  es: {
    ask: '¿Qué textura quieres? Dime, por ejemplo: «una textura de espada de fuego».',
    noAi: 'Para dibujarla necesito una IA conectada. Conéctala en Ajustes y vuelve a pedírmelo.',
    drew: 'Listo, dibujé «{idea}».', shape: 'Mi IA no logró dibujarla, así que la hice con una forma sencilla.',
    like: '¿Te gusta? Dime «más roja», «más oscura» o «otra versión».',
    saved: 'La guardé en {path}.', kept: 'Quedó en la app (no pude guardarla en la galería).',
    fail: 'No logré dibujar esa textura. Prueba con otra idea o dame más detalles.',
    darker: 'Listo, la hice más oscura.', lighter: 'Listo, la hice más clara.', recolor: 'Listo, le cambié el color.',
    changed: 'Listo, hice el cambio.', again: 'Aquí va otra versión.',
    againFail: 'No pude hacer otra versión ahora. Te dejo la anterior.', freeFail: 'Ese cambio no lo pude hacer. Prueba con un color o con «otra versión».',
    ok: '¡Qué bien! La dejo así.', fresh: 'Ya no tengo una textura a la mano. Pídeme una nueva.',
    addonMade: 'Dibujé {made} texturas para el addon.',
    addonDone: 'Listo, actualicé las texturas de «{name}» y lo guardé en {path}.',
    addonFree: 'En un addon puedo cambiar colores y sombras, o hacer otra versión de las texturas.',
    addonFail: 'No pude rehacer el addon con ese cambio. Lo dejo como estaba.',
    appPlace: 'la app de Capri',
  },
  en: {
    ask: 'What texture do you want? Tell me, for example: “a fire sword texture”.',
    noAi: 'I need a connected AI to draw it. Connect one in Settings and ask me again.',
    drew: 'Done, I drew “{idea}”.', shape: 'My AI couldn’t draw it, so I made it as a simple shape.',
    like: 'Do you like it? Say “more red”, “darker” or “another version”.',
    saved: 'I saved it in {path}.', kept: 'It stayed in the app (I couldn’t save it to the gallery).',
    fail: 'I couldn’t draw that texture. Try another idea or give me more details.',
    darker: 'Done, I made it darker.', lighter: 'Done, I made it lighter.', recolor: 'Done, I changed the color.',
    changed: 'Done, I made the change.', again: 'Here is another version.',
    againFail: 'I couldn’t make another version now. I’m keeping the previous one.', freeFail: 'I couldn’t make that change. Try a color or “another version”.',
    ok: 'Great! I’ll keep it like this.', fresh: 'I don’t have a texture at hand anymore. Ask me for a new one.',
    addonMade: 'I drew {made} textures for the addon.',
    addonDone: 'Done, I updated the textures of “{name}” and saved it in {path}.',
    addonFree: 'In an addon I can change colors and shades, or make another version of the textures.',
    addonFail: 'I couldn’t remake the addon with that change. I’ll leave it as it was.',
    appPlace: 'the Capri app',
  },
  fr: {
    ask: 'Quelle texture veux-tu ? Dis-moi, par exemple : « une texture d’épée de feu ».',
    noAi: 'Il me faut une IA connectée pour la dessiner. Connecte-en une dans Réglages et redemande-moi.',
    drew: 'C’est fait, j’ai dessiné « {idea} ».', shape: 'Mon IA n’a pas réussi, alors je l’ai faite avec une forme simple.',
    like: 'Ça te plaît ? Dis « plus rouge », « plus sombre » ou « une autre version ».',
    saved: 'Je l’ai enregistrée dans {path}.', kept: 'Elle est restée dans l’app (impossible de l’enregistrer dans la galerie).',
    fail: 'Je n’ai pas réussi à dessiner cette texture. Essaie une autre idée ou donne-moi plus de détails.',
    darker: 'C’est fait, plus sombre.', lighter: 'C’est fait, plus clair.', recolor: 'C’est fait, j’ai changé la couleur.',
    changed: 'C’est fait, j’ai fait le changement.', again: 'Voici une autre version.',
    againFail: 'Je n’ai pas pu faire une autre version maintenant. Je garde la précédente.', freeFail: 'Je n’ai pas pu faire ce changement. Essaie une couleur ou « une autre version ».',
    ok: 'Super ! Je la garde comme ça.', fresh: 'Je n’ai plus de texture sous la main. Demande-m’en une nouvelle.',
    addonMade: 'J’ai dessiné {made} textures pour l’addon.',
    addonDone: 'C’est fait, j’ai mis à jour les textures de « {name} » et je l’ai enregistré dans {path}.',
    addonFree: 'Dans un addon, je peux changer les couleurs et les ombres, ou faire une autre version des textures.',
    addonFail: 'Je n’ai pas pu refaire l’addon avec ce changement. Je le laisse comme il était.',
    appPlace: 'l’app Capri',
  },
  pt: {
    ask: 'Qual textura você quer? Me diga, por exemplo: “uma textura de espada de fogo”.',
    noAi: 'Preciso de uma IA conectada para desenhar. Conecte uma em Ajustes e me peça de novo.',
    drew: 'Pronto, desenhei “{idea}”.', shape: 'Minha IA não conseguiu desenhar, então fiz com uma forma simples.',
    like: 'Gostou? Diga “mais vermelha”, “mais escura” ou “outra versão”.',
    saved: 'Salvei em {path}.', kept: 'Ficou no app (não consegui salvar na galeria).',
    fail: 'Não consegui desenhar essa textura. Tente outra ideia ou me dê mais detalhes.',
    darker: 'Pronto, deixei mais escura.', lighter: 'Pronto, deixei mais clara.', recolor: 'Pronto, mudei a cor.',
    changed: 'Pronto, fiz a mudança.', again: 'Aqui vai outra versão.',
    againFail: 'Não consegui fazer outra versão agora. Fico com a anterior.', freeFail: 'Não consegui fazer essa mudança. Tente uma cor ou “outra versão”.',
    ok: 'Que bom! Vou deixar assim.', fresh: 'Não tenho mais uma textura aqui. Me peça uma nova.',
    addonMade: 'Desenhei {made} texturas para o addon.',
    addonDone: 'Pronto, atualizei as texturas de “{name}” e salvei em {path}.',
    addonFree: 'Em um addon eu mudo cores e sombras, ou faço outra versão das texturas.',
    addonFail: 'Não consegui refazer o addon com essa mudança. Deixo como estava.',
    appPlace: 'o app da Capri',
  },
  ru: {
    ask: 'Какую текстуру сделать? Скажи, например: «текстура огненного меча».',
    noAi: 'Чтобы нарисовать, нужен подключённый ИИ. Подключи его в Настройках и попроси снова.',
    drew: 'Готово, нарисовала «{idea}».', shape: 'Мой ИИ не смог нарисовать, поэтому сделала простую форму.',
    like: 'Нравится? Скажи «краснее», «темнее» или «другую версию».',
    saved: 'Сохранила в {path}.', kept: 'Осталась в приложении (не смогла сохранить в галерею).',
    fail: 'Не смогла нарисовать эту текстуру. Попробуй другую идею или расскажи подробнее.',
    darker: 'Готово, сделала темнее.', lighter: 'Готово, сделала светлее.', recolor: 'Готово, сменила цвет.',
    changed: 'Готово, внесла изменение.', again: 'Вот другая версия.',
    againFail: 'Сейчас не смогла сделать другую версию. Оставлю предыдущую.', freeFail: 'Не смогла внести это изменение. Попробуй цвет или «другую версию».',
    ok: 'Отлично! Оставлю так.', fresh: 'Текстуры у меня уже нет. Попроси новую.',
    addonMade: 'Нарисовала {made} текстур для аддона.',
    addonDone: 'Готово, обновила текстуры «{name}» и сохранила в {path}.',
    addonFree: 'В аддоне я могу менять цвета и тени или сделать другую версию текстур.',
    addonFail: 'Не смогла переделать аддон с этим изменением. Оставлю как было.',
    appPlace: 'приложение Capri',
  },
  vi: {
    ask: 'Bạn muốn texture gì? Ví dụ: “texture một thanh kiếm lửa”.',
    noAi: 'Mình cần một AI đã kết nối để vẽ. Kết nối trong Cài đặt rồi nhờ mình lại nhé.',
    drew: 'Xong, mình đã vẽ “{idea}”.', shape: 'AI của mình chưa vẽ được, nên mình làm theo hình đơn giản.',
    like: 'Bạn thích không? Nói “đỏ hơn”, “tối hơn” hoặc “phiên bản khác”.',
    saved: 'Mình đã lưu ở {path}.', kept: 'Nó nằm trong app (mình không lưu được vào thư viện ảnh).',
    fail: 'Mình chưa vẽ được texture đó. Thử ý tưởng khác hoặc kể rõ hơn nhé.',
    darker: 'Xong, mình làm tối hơn.', lighter: 'Xong, mình làm sáng hơn.', recolor: 'Xong, mình đổi màu rồi.',
    changed: 'Xong, mình đã đổi rồi.', again: 'Đây là phiên bản khác.',
    againFail: 'Lúc này mình chưa làm được phiên bản khác. Mình giữ bản trước nhé.', freeFail: 'Mình chưa làm được thay đổi đó. Thử một màu hoặc “phiên bản khác”.',
    ok: 'Tuyệt! Mình giữ nguyên vậy nhé.', fresh: 'Mình không còn texture nào để sửa. Nhờ mình làm cái mới nhé.',
    addonMade: 'Mình đã vẽ {made} texture cho addon.',
    addonDone: 'Xong, mình đã cập nhật texture của “{name}” và lưu vào {path}.',
    addonFree: 'Với addon, mình chỉ đổi màu và độ sáng tối, hoặc làm phiên bản khác của texture.',
    addonFail: 'Mình chưa làm lại được addon với thay đổi đó. Mình để nguyên như cũ.',
    appPlace: 'app Capri',
  },
  ja: {
    ask: 'どんなテクスチャにする？ たとえば「火の剣のテクスチャ」みたいに教えて。',
    noAi: '描くにはつながったAIが必要だよ。設定でつないで、もう一度頼んでね。',
    drew: '「{idea}」を描いたよ。', shape: 'AIがうまく描けなかったから、シンプルな形で作ったよ。',
    like: 'どう？「もっと赤く」「暗く」「別のバージョン」って言ってね。',
    saved: '{path} に保存したよ。', kept: 'アプリの中に残したよ（ギャラリーには保存できなかった）。',
    fail: 'そのテクスチャは描けなかったよ。別のアイデアか、もう少し詳しく教えてね。',
    darker: '暗くしたよ。', lighter: '明るくしたよ。', recolor: '色を変えたよ。',
    changed: '変えてみたよ。', again: '別のバージョンだよ。',
    againFail: '今は別のバージョンを作れなかったよ。前のを残しておくね。', freeFail: 'その変更はできなかったよ。色か「別のバージョン」を試してね。',
    ok: 'よかった！このままにしとくね。', fresh: '今すぐ使えるテクスチャがないよ。新しいのを頼んでね。',
    addonMade: 'アドオンのテクスチャを{made}個描いたよ。',
    addonDone: '「{name}」のテクスチャを直して、{path}に保存したよ。',
    addonFree: 'アドオンでは色や明暗を変えるか、テクスチャの別バージョンを作れるよ。',
    addonFail: 'その変更でアドオンを作り直せなかったよ。そのままにしておくね。',
    appPlace: 'Capriアプリ',
  },
  de: {
    ask: 'Welche Textur soll ich machen? Sag es mir, zum Beispiel: „eine Textur für ein Feuerschwert“.',
    noAi: 'Zum Zeichnen brauche ich eine verbundene KI. Verbinde sie unter Einstellungen und frag mich noch mal.',
    drew: 'Fertig, ich habe „{idea}“ gezeichnet.', shape: 'Meine KI konnte es nicht zeichnen, also habe ich eine einfache Form gemacht.',
    like: 'Gefällt dir das? Sag „roter“, „dunkler“ oder „andere Version“.',
    saved: 'Gespeichert in {path}.', kept: 'Sie blieb in der App (ich konnte sie nicht in der Galerie speichern).',
    fail: 'Diese Textur konnte ich nicht zeichnen. Versuch eine andere Idee oder beschreib sie genauer.',
    darker: 'Fertig, ich habe sie dunkler gemacht.', lighter: 'Fertig, ich habe sie heller gemacht.', recolor: 'Fertig, ich habe die Farbe geändert.',
    changed: 'Fertig, ich habe es geändert.', again: 'Hier ist eine andere Version.',
    againFail: 'Gerade konnte ich keine andere Version machen. Ich behalte die vorherige.', freeFail: 'Diese Änderung konnte ich nicht machen. Probier eine Farbe oder „andere Version“.',
    ok: 'Super! Ich lasse sie so.', fresh: 'Ich habe gerade keine Textur mehr. Frag mich nach einer neuen.',
    addonMade: 'Ich habe {made} Texturen für das Addon gezeichnet.',
    addonDone: 'Fertig, ich habe die Texturen von „{name}“ aktualisiert und in {path} gespeichert.',
    addonFree: 'Im Addon kann ich Farben und Schatten ändern oder eine andere Version der Texturen machen.',
    addonFail: 'Ich konnte das Addon mit dieser Änderung nicht neu machen. Ich lasse es, wie es war.',
    appPlace: 'der Capri-App',
  },
  it: {
    ask: 'Quale texture vuoi? Dimmelo, per esempio: «una texture di spada di fuoco».',
    noAi: 'Per disegnarla mi serve un’IA collegata. Collegala in Impostazioni e chiedimelo di nuovo.',
    drew: 'Fatto, ho disegnato «{idea}».', shape: 'La mia IA non ce l’ha fatta, quindi l’ho fatta con una forma semplice.',
    like: 'Ti piace? Dimmi «più rossa», «più scura» o «un’altra versione».',
    saved: 'L’ho salvata in {path}.', kept: 'È rimasta nell’app (non sono riuscita a salvarla in galleria).',
    fail: 'Non sono riuscita a disegnare quella texture. Prova un’altra idea o dammi più dettagli.',
    darker: 'Fatto, l’ho resa più scura.', lighter: 'Fatto, l’ho resa più chiara.', recolor: 'Fatto, ho cambiato il colore.',
    changed: 'Fatto, ho fatto il cambio.', again: 'Ecco un’altra versione.',
    againFail: 'Ora non sono riuscita a fare un’altra versione. Tengo quella di prima.', freeFail: 'Non sono riuscita a fare quel cambio. Prova un colore o «un’altra versione».',
    ok: 'Bene! La lascio così.', fresh: 'Non ho più una texture a portata di mano. Chiedimene una nuova.',
    addonMade: 'Ho disegnato {made} texture per l’addon.',
    addonDone: 'Fatto, ho aggiornato le texture di «{name}» e l’ho salvato in {path}.',
    addonFree: 'In un addon posso cambiare colori e ombre, o fare un’altra versione delle texture.',
    addonFail: 'Non sono riuscita a rifare l’addon con quel cambio. Lo lascio com’era.',
    appPlace: 'l’app di Capri',
  },
};

const fill = (line, vars) => String(line ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const pick = (lang) => T[lang] || T.en;

/** One line of text for the other modules (minecraft.js): textureLine('fr', 'addonMade', { made: 3 }). */
export function textureLine(lang, key, vars = {}) {
  return fill(pick(lang)[key] ?? T.en[key], vars);
}

const slug = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'textura';

// one message to her AI with a time limit: the text it answered, or null (no AI, an error, or too slow)
async function askAi(messages, ms = AI_MS) {
  let guard;
  const timedOut = new Promise((r) => { guard = setTimeout(() => r(null), ms); });
  try {
    const res = await Promise.race([
      Promise.resolve().then(() => window.host?.chatSend?.({ id: Date.now(), messages })).catch(() => null),
      timedOut,
    ]);
    return res?.ok ? res.text : null;
  } finally {
    clearTimeout(guard);
  }
}

async function aiConnected() {
  const status = await Promise.resolve().then(() => window.host?.chatStatus?.()).catch(() => null);
  return Boolean(status?.ok);
}

// a texture as the AI wrote it (text) or as an object: checked, then cleaned up (finish), checked again
function checkTexture(input) {
  const t = typeof input === 'string' ? core.extractTexture(input) : input;
  if (!t) return { ok: false, errors: ['the answer was not the texture JSON'], texture: null };
  const v = core.validateTexture(core.repairGrid(t, t.rows?.length > 24 ? 32 : 16), { kind: 'item' });
  if (!v.ok) return v;
  return core.validateTexture(core.finish(v.texture, { kind: 'item' }), { kind: 'item' });
}

// the AI picks the kind and colors, and Capri draws it; a free drawing as rows is still taken when it checks out
async function drawWithAi(idea, size, variant, lang) {
  const raw = await askAi(core.kindPrompt(idea, { lang, variant }));
  if (raw == null) return null;
  const pick = core.kindFromAnswer(raw);
  const tex = pick ? core.draftTexture(idea, { kind: pick.kind, colors: pick.colors, seed: variant, size }) : null;
  if (tex) return { texture: tex, kind: pick.kind };
  const v = checkTexture(raw);
  return v.ok ? { texture: v.texture, kind: null } : null;
}

// a picture from the image AI as pixels (the same way image.js reads it); null when this WebView cannot
async function pixelsOf(b64, kind) {
  try {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: kind === 'jpg' ? 'image/jpeg' : `image/${kind || 'png'}` }));
    if (bmp.width * bmp.height > PICTURE_CAP) return null;
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height);
    return { width: bmp.width, height: bmp.height, rgba: new Uint8Array(data.data.buffer) };
  } catch {
    return null;
  }
}

// with the picture key (if she has one): the picture reduced to size x size and its colors to 12
async function drawWithImage(idea, size) {
  if (typeof window.host?.imageGenerate !== 'function') return null;
  // only with a picture key of yours: the keyless picture service is not used for textures
  if (!(await Promise.resolve().then(() => window.host.imageKeyOn?.()).catch(() => false))) return null;
  const made = await window.host.imageGenerate(`pixel art Minecraft texture of ${idea}, flat, centered, no background`).catch(() => null);
  if (!made?.ok || !made.b64) return null;
  const px = await pixelsOf(made.b64, made.kind);
  if (!px) return null;
  const v = checkTexture(core.fromRgba(px, { size }));
  return v.ok ? v.texture : null;
}

/**
 * The texture of an idea, by the first that works: the words of the name (no AI at all), then the AI (a kind and
 * colors, or a free drawing), then the picture AI (with a key of yours), and last a gem in the color of the name.
 * `variant` (the "otra versión") turns the colors a little, or changes the pattern of a block.
 */
async function drawNew(idea, size, { variant = 0, aiOn = true, lang = 'en' } = {}) {
  const local = core.localKind(idea);
  if (local) {
    let colors = local.colors;
    if (!colors.length && aiOn) colors = core.kindFromAnswer(await askAi(core.kindPrompt(idea, { lang }), COLOR_MS))?.colors ?? [];
    if (!colors.length && SHAPES.includes(local.kind)) colors = [colorFor(idea)];
    if (variant) colors = colors.map((c) => core.shiftHue(c, 40 * variant));
    const tex = core.draftTexture(idea, { kind: local.kind, colors, seed: variant, size });
    if (tex) return { texture: tex, via: 'local', kind: local.kind };
  }
  if (aiOn) {
    const ai = await drawWithAi(idea, size, variant, lang);
    if (ai) return { texture: ai.texture, via: 'ai', kind: ai.kind };
  }
  const img = await drawWithImage(idea, size).catch(() => null);
  if (img) return { texture: img, via: 'image' };
  const gem = core.draftTexture(idea, { kind: 'gem', colors: [colorFor(idea)], seed: variant, size });
  return gem ? { texture: gem, via: 'gem' } : null;
}

async function keepPicture(name, bytes) {
  const saved = await call('image:save', { name, b64: toBase64(bytes) }).catch(() => null);
  return { ok: Boolean(saved?.ok), name: saved?.file || name, path: saved?.saved ? saved.path : '' };
}

async function saveAddon(b) {
  const saved = await call('addon:save', { name: b.file, b64: toBase64(b.bytes) }).catch(() => null);
  await call('addon:open', { name: b.file, path: saved?.path }).catch(() => null); // same as minecraft.js
  return saved?.saved ? saved.path : '';
}

/**
 * Saves a picture and says how the chat shows it: on the phone `image: 'file:<name>'` (the big one as <name>-vista.png);
 * on the PC (preview) a data: URL of the enlarged picture, because the PC page reads it from there.
 */
async function showPicture(name, bytes, vista, preview) {
  const main = await keepPicture(name, bytes);
  if (preview) return { image: `file:${main.name}`, preview: `data:image/png;base64,${toBase64(vista)}`, path: main.path };
  if (vista === bytes) return { image: `file:${main.name}`, path: main.path };
  const big = await keepPicture(name.replace(/\.png$/, '-vista.png'), vista);
  return { image: `file:${big.ok ? big.name : main.name}`, path: main.path };
}

/**
 * The textures of an addon: which PNG files of the spec are not hand pixel art yet, one batch for the AI, and back in.
 * Any failure (no AI, a bad answer, a spec that no longer validates) gives the spec as it was with made: 0, so the addon
 * is built exactly as before. Returns { spec, sheet (PNG of the textures, or null), made, total, paths }.
 */
export async function addonTextures(spec, { idea = '', lang = 'en', variant = 0 } = {}) {
  const none = { spec, sheet: null, made: 0, total: 0, paths: [] };
  try {
    if (!spec || typeof spec !== 'object') return none;
    const p = polish(spec, { idea }).spec; // the shapes it would draw anyway, so every PNG is known
    const targets = core.textureTargets(p);
    if (!targets.length) return none;
    // a name that says its kind (the file's item, from its title) is drawn here at once; the AI gets only the rest
    const map = {};
    const rest = [];
    for (const t of targets) {
      const local = core.localKind(t.label);
      let colors = local?.colors ?? [];
      if (local && !colors.length && SHAPES.includes(local.kind)) colors = [colorFor(t.label)];
      if (variant) colors = colors.map((c) => core.shiftHue(c, 40 * variant));
      const tex = local ? core.draftTexture(t.label, { kind: local.kind, colors, seed: variant }) : null;
      if (tex) map[t.path] = tex;
      else rest.push(t);
    }
    if (rest.length) {
      const raw = await askAi(core.batchPrompt(rest, idea, { lang, variant }), ADDON_MS);
      if (raw != null) Object.assign(map, core.parseBatch(raw, rest));
    }
    const paths = Object.keys(map);
    if (!paths.length) return none;
    // polish() adds RP/texts/languages.json as a plain list, which validate() does not take as a file; build() adds it
    // back after its own check, so it is left out here and the spec validates like the one it came from
    const files = { ...core.applyTextures(p, map).files };
    if (Array.isArray(files['RP/texts/languages.json'])) delete files['RP/texts/languages.json'];
    const next = { ...p, files };
    if (!validate(next).ok) return none;
    const sheet = core.sheetPngBytes(paths.map((k) => map[k]));
    return { spec: next, sheet, made: paths.length, total: targets.length, paths };
  } catch {
    return none;
  }
}

/**
 * The texture maker: textureMaker(window.dev). asked(text) reads a request (or null); run(want) does it and gives
 * { line, face, spoken?, image?, path?, preview? } for the chat. preview: true on the PC (the page reads a data: URL).
 */
export function textureMaker(dev, { preview = false } = {}) {
  const lang = () => (T[dev?.brain?.lang] ? dev.brain.lang : 'en');
  let pending = null; // { size, until }: she asked which texture; the next thing you say is the idea
  let last = null; // the texture on the table: { kind:'texture', idea, size, texture, variant, at } or an addon's

  // a short change or a «está bien» is only heard right after the texture (3 min): «estoy bien» later is not about it
  const quickOk = (said) => Date.now() - last.at < FREE_MS && said.split(/\s+/).length <= FREE_WORDS && !/[?¿]/.test(said);

  /** What she understood: { kind: 'texture', parsed } or { kind: 'texture-tweak', tweak }, or null. Reads only. */
  function asked(text) {
    const said = String(text ?? '').trim();
    if (!said) return null;
    const l = lang();
    const parsed = core.parseTexture(said, l);
    if (parsed) return { kind: 'texture', parsed };
    if (pending && Date.now() < pending.until && said.split(/\s+/).length <= 30 && !/addon|mod|minecraft/i.test(said)) {
      return { kind: 'texture', parsed: { idea: said, size: pending.size } };
    }
    if (last && Date.now() - last.at < FRESH_MS) {
      const tweak = core.parseTweak(said, l);
      const quick = tweak?.kind === 'free' || tweak?.kind === 'ok';
      if (tweak && (!quick || quickOk(said))) return { kind: 'texture-tweak', tweak };
    }
    return null;
  }

  // shows the picture and remembers it, so «más roja» can change it
  async function present(texture, idea, lastKind) {
    const n = texture.rows.length;
    const name = `capri-${slug(idea)}-${Date.now().toString(36)}.png`;
    const out = await showPicture(name, core.texturePngBytes(texture), core.previewPngBytes(texture, n === 32 ? 8 : 16), preview);
    last = { kind: 'texture', idea, size: n, texture, variant: lastKind?.variant ?? 0, at: Date.now() };
    return out;
  }

  // a change to the texture on the table, or an addon whose textures were made
  async function tweakRun(tweak, w) {
    const work = last;
    if (!work) return { line: w.fresh, face: 'look' };
    if (tweak.kind === 'ok') { last = null; return { line: w.ok, face: 'smug' }; }
    if (work.kind === 'addon') return addonTweak(tweak, work, w);
    let texture = null;
    let variant = work.variant;
    if (tweak.kind === 'color' || tweak.kind === 'shade') {
      const next = tweak.kind === 'color' ? core.recolor(work.texture, { hue: tweak.hue }) : core.shade(work.texture, tweak.dir);
      const c = core.validateTexture(next);
      texture = c.ok ? c.texture : null;
    } else if (tweak.kind === 'again') {
      variant = work.variant + 1;
      const d = await drawNew(work.idea, work.size, { variant, aiOn: await aiConnected(), lang: lang() });
      texture = d && d.via !== 'gem' ? d.texture : null; // the gem is the last resort, not another version
    } else if (tweak.kind === 'free') {
      const raw = await askAi(core.textureEditPrompt(work.texture, tweak.text, { lang: lang() }));
      const c = raw == null ? null : checkTexture(raw);
      texture = c?.ok ? c.texture : null;
    }
    const w2 = tweak.kind === 'color' ? w.recolor : tweak.kind === 'shade' ? (tweak.dir === 'lighter' ? w.lighter : w.darker)
      : tweak.kind === 'again' ? w.again : w.changed;
    if (!texture) return { line: tweak.kind === 'again' ? w.againFail : w.freeFail, face: 'aside' };
    const out = await present(texture, work.idea, { variant });
    return finishLine(out, `${w2} ${out.path ? fill(w.saved, { path: out.path }) : w.kept} ${w.like}`, 'laugh');
  }

  // the addon's textures again (same addon, same name): color, shade, or another version of the textures
  async function addonTweak(tweak, work, w) {
    if (tweak.kind === 'free') return { line: w.addonFree, face: 'look' };
    let next;
    let paths = work.paths;
    let variant = work.variant;
    if (tweak.kind === 'again') {
      const t = await addonTextures(work.base, { idea: work.idea, lang: lang(), variant: work.variant + 1 });
      if (!t.made) return { line: w.againFail, face: 'aside' };
      next = t.spec;
      paths = t.paths;
      variant = work.variant + 1;
    } else {
      const map = {};
      for (const path of work.paths) {
        const png = work.spec.files[path]?.png;
        if (!png) continue;
        const cur = { palette: png.palette, rows: png.rows };
        map[path] = tweak.kind === 'color' ? core.recolor(cur, { hue: tweak.hue }) : core.shade(cur, tweak.dir);
      }
      next = core.applyTextures(work.spec, map);
    }
    const b = build(next, { idea: work.idea });
    if (!b?.ok) return { line: w.addonFail, face: 'aside' };
    const path = await saveAddon(b);
    last = { ...work, spec: next, paths, variant, at: Date.now() };
    return { line: fill(w.addonDone, { name: b.name, path: path || pick(lang()).appPlace }), face: 'laugh' };
  }

  // the answer for the chat from a picture: the line, and the picture fields
  function finishLine(out, line, face) {
    return { line, spoken: line, face, image: out.image, path: out.path || '', ...(out.preview ? { preview: out.preview } : {}) };
  }

  /** Do it: a texture (or a change to the one on the table). */
  async function run(want) {
    const w = pick(lang());
    if (want?.kind === 'texture-tweak') return tweakRun(want.tweak, w);
    const parsed = want?.parsed ?? { idea: '', size: 16 };
    pending = null;
    if (!parsed.idea) {
      pending = { size: parsed.size, until: Date.now() + PENDING_MS };
      return { line: w.ask, face: 'look' };
    }
    dev?.capri?.pulse?.();
    const aiOn = await aiConnected();
    const size = parsed.size === 32 ? 32 : 16;
    const d = await drawNew(parsed.idea, size, { aiOn, lang: lang() });
    if (!d) return { line: aiOn ? w.fail : w.noAi, face: 'wide' };
    const out = await present(d.texture, parsed.idea, null);
    const head = d.via === 'gem' ? (aiOn ? w.shape : w.noAi) : fill(w.drew, { idea: parsed.idea });
    return finishLine(out, `${head} ${out.path ? fill(w.saved, { path: out.path }) : w.kept} ${w.like}`, 'laugh');
  }

  /** A picture (a sheet, say) saved and shown the same way as a texture. */
  function picture(name, bytes) {
    return showPicture(name, bytes, bytes, preview);
  }

  /** After an addon was made with its textures: the next «más roja» or «otra versión» changes these. */
  function remember({ base, spec, paths, idea = '' }) {
    if (!paths?.length) return;
    last = { kind: 'addon', base, spec, paths: paths.slice(), idea, variant: 0, at: Date.now() };
  }

  return { asked, run, picture, remember, preview };
}
