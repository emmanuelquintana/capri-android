// node --test tools/tests/   (Capri draws Minecraft textures: texture.js with a fake window.host and a fake phone bridge)
// The rules are in texture-core.test.mjs. Here: what the chat says and saves, the fallbacks when the AI fails, and the
// zero-regression promise: an addon whose AI answer is garbage is built byte for byte as it was before.
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

// the phone's bridge: every call is recorded and answered (native.js reads window.CapriNative and calls window.__capri)
globalThis.window = {};
const phoneCalls = [];
const phoneReplies = {};
window.CapriNative = {
  invoke(id, method, json) {
    const args = JSON.parse(json ?? 'null');
    phoneCalls.push({ method, args });
    const reply = phoneReplies[method] ? phoneReplies[method](args) : null;
    queueMicrotask(() => window.__capri.reply(id, true, JSON.stringify(reply)));
  },
};
phoneReplies['image:save'] = (a) => ({ ok: true, file: a.name, saved: true, path: `/Pictures/Capri/${a.name}` });
phoneReplies['addon:save'] = (a) => ({ saved: true, path: `/Download/Capri/${a.name}` });

// her AI: what it answers (by the messages it gets), and the picture AI (off unless a test turns it on)
let aiAnswer = () => null;
const aiLog = [];
window.host = {
  chatStatus: async () => ({ ok: aiStatus }),
  chatSend: async ({ messages }) => {
    aiLog.push(messages);
    const text = aiAnswer(messages);
    return text == null ? { ok: false, error: 'offline' } : { ok: true, text };
  },
  imageGenerate: async (prompt) => { imageLog.push(prompt); return { ok: false, code: 'offline' }; },
};
let aiStatus = true;
const imageLog = [];

const { textureMaker, addonTextures, textureLine } = await import('../../app/src/main/assets/android/texture.js');
const { minecraft } = await import('../../app/src/main/assets/android/minecraft.js');
const core = await import('../../app/src/main/assets/android/texture-core.js');
const mc = await import('../../app/src/main/assets/android/minecraft-core.js');

const GEM = JSON.stringify({
  palette: { o: '#3a0a12', r: '#e11d48', h: '#fb7185' },
  rows: Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
    const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
    return d > 7 ? '.' : d === 7 ? 'o' : d <= 3 && x < 8 && y < 8 ? 'h' : 'r';
  }).join('')),
});
const isPng = (bytes) => Buffer.from(bytes.slice(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
const b64Bytes = (b64) => Uint8Array.from(Buffer.from(b64, 'base64'));
const pngWidth = (b64) => Buffer.from(b64Bytes(b64)).readUInt32BE(16);
const savedPngs = () => phoneCalls.filter((c) => c.method === 'image:save');
const reset = () => { phoneCalls.length = 0; aiLog.length = 0; imageLog.length = 0; aiStatus = true; aiAnswer = () => null; };

const seeded = (seed) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
const FIXED_NOW = Date.UTC(2026, 11, 9, 12);

// a small addon with a sword: one item, its icon, a shape for its texture (what polish() draws anyway)
const addon = () => ({
  name: 'Fire Sword',
  description: 'A sword that burns',
  rp: true,
  files: {
    'BP/items/fire_sword.json': {
      format_version: '1.21.0',
      'minecraft:item': {
        description: { identifier: 'capri:fire_sword' },
        components: {
          'minecraft:icon': 'fire_sword', 'minecraft:max_stack_size': 1, 'minecraft:hand_equipped': true,
          'minecraft:damage': 8, 'minecraft:durability': { max_durability: 300 },
        },
      },
    },
    'RP/textures/item_texture.json': {
      format_version: '1.10.0',
      texture_data: { fire_sword: { textures: 'textures/items/fire_sword' } },
    },
    'RP/textures/items/fire_sword.png': { png: { shape: 'sword', colors: ['#ff6a13'] } },
    'RP/texts/en_US.lang': 'item.capri:fire_sword.name=Fire Sword\n',
  },
});

// the AI answers a batch (the addon's textures) or the addon itself
const batchAnswer = (paths) => (messages) => (messages[0].content.includes('several textures')
  ? JSON.stringify({ textures: Object.fromEntries(paths.map((p) => [p, JSON.parse(GEM)])) })
  : null);

test('asks which texture when none is named, then the next thing said is the idea', async () => {
  reset();
  const m = textureMaker({ brain: { lang: 'es' } });
  const a = m.asked('hazme una textura');
  assert.equal(a?.kind, 'texture');
  assert.equal(a.parsed.idea, '');
  const r = await m.run(a);
  assert.equal(r.line, textureLine('es', 'ask'));
  const b = m.asked('espada de fuego');
  assert.equal(b?.kind, 'texture');
  assert.equal(b.parsed.idea, 'espada de fuego');
});

test('a texture alone: the PNG and its enlarged picture are saved, and the chat gets the picture', async () => {
  reset();
  aiAnswer = () => GEM;
  const m = textureMaker({ brain: { lang: 'es' } });
  const r = await m.run(m.asked('hazme una textura de espada de fuego'));
  const saves = savedPngs();
  assert.equal(saves.length, 2, 'the texture and its enlarged picture');
  assert.equal(pngWidth(saves[0].args.b64), 16);
  assert.equal(pngWidth(saves[1].args.b64), 256);
  assert.match(saves[1].args.name, /-vista\.png$/);
  assert.equal(r.image, `file:${saves[1].args.name}`);
  assert.match(r.line, /espada de fuego/);
  assert.match(r.line, /¿Te gusta\?/);
  assert.equal(r.preview, undefined, 'the phone shows the file, not a data: URL');
});

test('when the AI cannot draw it, the shape she already draws is the texture (the repair round is asked once)', async () => {
  reset();
  aiAnswer = () => 'no sé dibujarlo, lo siento';
  const m = textureMaker({ brain: { lang: 'es' } });
  const r = await m.run(m.asked('hazme una textura de espada de fuego'));
  assert.equal(aiLog.length, 2, 'one repair round, not more');
  assert.match(r.line, /forma sencilla/);
  assert.ok(r.image?.startsWith('file:'));
  assert.equal(pngWidth(savedPngs()[0].args.b64), 16);
});

test('no AI and no shape for the idea: a plain failure, nothing saved', async () => {
  reset();
  aiStatus = false;
  const m = textureMaker({ brain: { lang: 'en' } });
  const r = await m.run(m.asked('make a texture of xyzzy plugh'));
  assert.equal(savedPngs().length, 0);
  assert.equal(r.image, undefined);
  assert.equal(r.line, textureLine('en', 'noAi'));
});

test('the picture AI is asked when the text AI fails and you have a picture key, and the shape is the last resort', async () => {
  reset();
  aiAnswer = () => null;
  window.host.imageKeyOn = async () => true;
  const m = textureMaker({ brain: { lang: 'en' } });
  const r = await m.run(m.asked('make a texture of a fire sword'));
  delete window.host.imageKeyOn;
  assert.equal(imageLog.length, 1);
  assert.match(imageLog[0], /pixel art Minecraft texture of .*flat, centered, no background/);
  assert.match(r.line, /simple shape/);
});

test('without a picture key of yours the picture service is never asked (the shape is the fallback)', async () => {
  reset();
  aiAnswer = () => null;
  window.host.imageKeyOn = async () => false;
  const m = textureMaker({ brain: { lang: 'en' } });
  const r = await m.run(m.asked('make a texture of a fire sword'));
  delete window.host.imageKeyOn;
  assert.equal(imageLog.length, 0);
  assert.match(r.line, /simple shape/);
});

test('«más roja» recolors the texture on the table: no AI, and two more pictures are saved', async () => {
  reset();
  aiAnswer = () => GEM;
  const m = textureMaker({ brain: { lang: 'es' } });
  await m.run(m.asked('hazme una textura de espada de fuego'));
  const aiBefore = aiLog.length;
  const savesBefore = savedPngs().length;
  const t = m.asked('hazla más roja');
  assert.equal(t?.kind, 'texture-tweak');
  assert.equal(t.tweak.kind, 'color');
  assert.equal(t.tweak.hue, 'red');
  const r = await m.run(t);
  assert.equal(aiLog.length, aiBefore, 'the AI is not asked for a color');
  assert.equal(savedPngs().length, savesBefore + 2);
  assert.match(r.line, /cambié el color/);
});

test('shade and «está bien»: darker goes on, and «está bien» ends the change (then «más roja» is nothing)', async () => {
  reset();
  aiAnswer = () => GEM;
  const m = textureMaker({ brain: { lang: 'es' } });
  await m.run(m.asked('hazme una textura de espada de fuego'));
  const dark = m.asked('más oscura');
  assert.deepEqual(dark.tweak, { kind: 'shade', dir: 'darker' });
  assert.match((await m.run(dark)).line, /más oscura/);
  const ok = m.asked('está bien');
  assert.equal(ok?.tweak?.kind, 'ok');
  assert.match((await m.run(ok)).line, /La dejo así/);
  assert.equal(m.asked('más roja'), null);
});

test('a free change only right after a texture, short, and never for a question', async () => {
  reset();
  aiAnswer = () => GEM;
  const m = textureMaker({ brain: { lang: 'es' } });
  assert.equal(m.asked('ponle una gema brillante'), null, 'no texture yet');
  await m.run(m.asked('hazme una textura de espada de fuego'));
  assert.equal(m.asked('¿qué hora es?'), null, 'a question is not a change');
  assert.equal(m.asked('tráeme un vaso de agua por favor y una manzana verde para comer después del almuerzo hoy'), null);
  assert.equal(m.asked('ponle una gema a la punta')?.tweak?.kind, 'free');
  assert.equal(m.asked('ponle una gema brillante a la punta del mango'), null, 'more than six words is not a change');
});

test('«otra versión» asks the AI for another design (variation 1), and keeps the old one if it fails', async () => {
  reset();
  aiAnswer = () => GEM;
  const m = textureMaker({ brain: { lang: 'es' } });
  await m.run(m.asked('hazme una textura de espada de fuego'));
  await m.run(m.asked('otra versión'));
  const last = aiLog.at(-1);
  assert.match(last[1].content, /variation 1/);
  reset();
  aiAnswer = () => null;
  const m2 = textureMaker({ brain: { lang: 'es' } });
  aiAnswer = () => GEM;
  await m2.run(m2.asked('hazme una textura de espada de fuego'));
  aiAnswer = () => null;
  const failed = await m2.run(m2.asked('otra versión'));
  assert.match(failed.line, /Te dejo la anterior/);
});

test('preview mode (the PC): the picture is a data: URL and only the texture is saved', async () => {
  reset();
  aiAnswer = () => GEM;
  const m = textureMaker({ brain: { lang: 'en' } }, { preview: true });
  const r = await m.run(m.asked('make a texture of a ruby gem'));
  assert.equal(savedPngs().length, 1);
  assert.ok(r.preview.startsWith('data:image/png;base64,'));
  assert.ok(isPng(Uint8Array.from(Buffer.from(r.preview.split(',')[1], 'base64'))));
  assert.equal(pngWidth(Buffer.from(r.preview.split(',')[1], 'base64').toString('base64')), 256);
});

test('the addon textures: an answer that is garbage gives the same spec, made 0, and the same bytes as before', async () => {
  reset();
  const v = mc.validate(addon());
  assert.ok(v.ok, v.errors.join('; '));
  aiAnswer = () => 'lo siento, no puedo';
  const t = await addonTextures(v.spec, { idea: 'fire sword', lang: 'en' });
  assert.equal(t.made, 0);
  assert.equal(t.spec, v.spec, 'the very same spec: nothing to change');
  assert.equal(t.sheet, null);
  // no AI at all, a batch with broken rows: also nothing
  aiAnswer = (messages) => (messages[0].content.includes('several textures') ? '{"textures":{"RP/textures/items/fire_sword.png":{"palette":{"a":"#ff0000"},"rows":["aa"]}}}' : null);
  const t2 = await addonTextures(v.spec, { idea: 'fire sword', lang: 'en' });
  assert.equal(t2.made, 0);
  const rand = seeded(7);
  const before = mc.build(v.spec, { rand, now: FIXED_NOW });
  const after = mc.build(t.spec, { rand: seeded(7), now: FIXED_NOW });
  assert.ok(before.ok);
  assert.deepEqual(Buffer.from(before.bytes), Buffer.from(after.bytes));
});

test('the addon textures: a good batch replaces the shape, the spec still validates and builds, and nothing is missing', async () => {
  reset();
  const v = mc.validate(addon());
  aiAnswer = batchAnswer(['RP/textures/items/fire_sword.png']);
  const t = await addonTextures(v.spec, { idea: 'fire sword', lang: 'en' });
  assert.equal(t.made, 1);
  assert.equal(t.total, 1);
  assert.deepEqual(t.paths, ['RP/textures/items/fire_sword.png']);
  assert.ok(isPng(t.sheet));
  const drawn = t.spec.files['RP/textures/items/fire_sword.png'].png;
  assert.equal(drawn.rows.length, 16, 'the AI texture replaced the shape (finish may touch its edge)');
  assert.ok(Object.values(drawn.palette).includes('#e11d48'));
  assert.ok(mc.validate(t.spec).ok, mc.validate(t.spec).errors.join('; '));
  assert.deepEqual(mc.crossChecks(t.spec), []);
  const b = mc.build(t.spec, { rand: seeded(3), now: FIXED_NOW, idea: 'fire sword' });
  assert.ok(b.ok);
  const names = mc.unzipList(b.bytes).map((e) => e.name);
  for (const path of Object.keys(t.spec.files).filter((p) => p.endsWith('.png'))) {
    assert.ok(names.some((n) => n.endsWith(path)), `${path} is in the addon`);
  }
});

test('minecraft.js: the addon gets its textures, says so, and remembers them for «más roja»', async () => {
  reset();
  const dev = { brain: { lang: 'en' } };
  dev.texture = textureMaker(dev);
  const addonJson = JSON.stringify(addon());
  aiAnswer = (messages) => (messages[0].content.includes('several textures')
    ? JSON.stringify({ textures: { 'RP/textures/items/fire_sword.png': JSON.parse(GEM) } })
    : addonJson);
  const mine = minecraft(dev);
  const r = await mine.run(mine.asked('make a minecraft addon with a fire sword'));
  assert.match(r.line, /I drew 1 textures for the addon/);
  assert.ok(r.image?.startsWith('file:capri-addon-'));
  assert.equal(phoneCalls.filter((c) => c.method === 'addon:save').length, 1);
  // «hazla más roja»: the addon is rebuilt with the same name, through the same phone calls
  const tweak = dev.texture.asked('hazla más roja');
  assert.equal(tweak?.kind, 'texture-tweak');
  const again = await dev.texture.run(tweak);
  assert.match(again.line, /updated the textures of “Fire Sword”/);
  assert.equal(phoneCalls.filter((c) => c.method === 'addon:save').length, 2);
});

test('minecraft.js: with a garbage texture answer the addon line is exactly the one it had before (no picture)', async () => {
  reset();
  const dev = { brain: { lang: 'en' } };
  dev.texture = textureMaker(dev);
  const addonJson = JSON.stringify(addon());
  aiAnswer = (messages) => (messages[0].content.includes('several textures') ? 'nope' : addonJson);
  const mine = minecraft(dev);
  const r = await mine.run(mine.asked('make a minecraft addon with a fire sword'));
  assert.doesNotMatch(r.line, /I drew/);
  assert.equal(r.image, undefined);
  assert.equal(savedPngs().length, 0);
  assert.equal(phoneCalls.filter((c) => c.method === 'addon:save').length, 1);
  assert.match(r.line, /Done, I made “Fire Sword” with \d+ files/);
  assert.equal(dev.texture.asked('hazla más roja'), null, 'nothing to change: no textures were made');
});


// the routes: the bubble (listen.js), the app's Chat tab (appchat.js) and the registration (host.js) use texture.js the
// same way they use minecraft.js and image.js (read as text, like tools/ci/test-image-generation.mjs does)
test('the routes: host.js registers window.dev.texture, listen.js and appchat.js ask it before the rest', async () => {
  const { readFileSync } = await import('node:fs');
  const dir = new URL('../../app/src/main/assets/android/', import.meta.url);
  const read = (f) => readFileSync(new URL(f, dir), 'utf8');
  const host = read('host.js');
  assert.match(host, /import \{ textureMaker \} from '\.\/texture\.js'/);
  assert.match(host, /window\.dev\.texture = textureMaker\(window\.dev\)/);
  const listen = read('listen.js');
  assert.ok(listen.indexOf('dev.texture?.asked') > 0 && listen.indexOf('dev.texture?.asked') < listen.indexOf('dev.minecraft?.asked'));
  assert.match(listen, /dev\.texture\.run\(tx\)/);
  const app = read('appchat.js');
  assert.ok(app.indexOf('window.dev?.texture?.asked') > 0 && app.indexOf('window.dev?.texture?.asked') < app.indexOf('images.ask(text)'));
  assert.match(app, /send\('appchat:reply', \{ id, text: made\.line, face: made\.face \|\| 'smug', ok: Boolean\(made\.image\), \.\.\.\(made\.image \? \{ image: made\.image \} : \{\}\) \}\)/);
  const mine = read('minecraft.js');
  assert.match(mine, /addonTextures\(v\.spec/);
  assert.match(mine, /build\(tex\?\.made \? tex\.spec : v\.spec/);
  assert.match(mine, /if \(!b\?\.ok && tex\?\.made\) b = build\(v\.spec/);
});
