// «Resumen de partida», «Ideas para videos» y «Subtítulos» (1.18) de punta a punta, con un teléfono y una IA falsos:
// gamesession.js, creator.js y subtitles.js hablan con el puente (HostBridge.kt) y con window.host como en la app.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const calls = [];
const saved = new Map();
let vitals = { temp: 33, percent: 80, thermal: 0, game: 'Genshin Impact' };
let pickResult = { name: 'Mi video épico.mp4', chunks: 2, seconds: 100 };
globalThis.CapriNative = {
  locked: () => false,
  invoke(id, method, json) {
    const args = JSON.parse(json);
    calls.push({ method, args });
    let out = null;
    if (method === 'game:vitals') out = vitals;
    if (method === 'image:save') { saved.set(args.name, Buffer.from(args.b64, 'base64').toString('utf8')); out = { ok: true, saved: true, file: args.name }; }
    if (method === 'subs:pick') { out = { started: true }; setTimeout(() => window.__capri.emit('subs:ready', JSON.stringify(pickResult)), 5); }
    if (method === 'subs:chunk') out = 'UklGRg==';
    if (id) queueMicrotask(() => window.__capri.reply(id, true, JSON.stringify(out)));
  },
};

const said = [];
window.dev = { panel: { say: (m) => said.push(m.line) } };
window.host = {
  getConfig: async () => ({ keys: ['gemini'] }),
  chatSend: async ({ messages }) => ({ ok: true, text: `1. Idea uno\n2. Idea dos (${messages[1].content.includes('speedruns') ? 'con tu canal' : 'sin canal'})` }),
  hearSay: async ({ prompt }) => {
    const n = Number(/piece (\d+) of/.exec(prompt)[1]);
    return n === 1
      ? { ok: true, text: '```json\n[{"s":0.5,"e":3,"t":"Hola a todos"},{"s":3.2,"e":6,"t":"bienvenidos"}]\n```' }
      : { ok: true, text: '[{"s":1,"e":4,"t":"seguimos"}]' };
  },
};

const { gameSession } = await import('../../app/src/main/assets/android/gamesession.js');
const { creatorMode } = await import('../../app/src/main/assets/android/creator.js');
const { subtitlesMode } = await import('../../app/src/main/assets/android/subtitles.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(cond, ms = 4000) { const end = Date.now() + ms; while (!cond() && Date.now() < end) await sleep(10); assert.ok(cond(), 'timed out'); }

test('Resumen de partida: gamer mode on, a minute passes, off → one recap, kept on the device, FPS note only the first time', async () => {
  let clock = 1_800_000_000_000;
  const ticks = [];
  const gs = gameSession({ lang: () => 'es', now: () => clock, timers: { every: (fn) => { ticks.push(fn); return ticks.length; }, clear() {}, after: (fn) => fn() } });
  gs.gamer(true);
  await sleep(20);
  assert.equal(gs.active, true);
  clock += 20 * 60000; vitals = { temp: 41.5, percent: 70, thermal: 1, game: 'Genshin Impact' };
  ticks[0]();
  await sleep(20);
  clock += 25 * 60000; vitals = { temp: 39, percent: 61, thermal: 1 };
  gs.gamer(false);
  await sleep(40);
  assert.equal(gs.active, false);
  const line = said.at(-1);
  assert.match(line, /Jugaste 45 min a Genshin Impact\./);
  assert.match(line, /llegó a 41\.5 °C/);
  assert.match(line, /bajó de 80 % a 61 %/);
  assert.match(line, /Los FPS no te los puedo dar/);
  const history = JSON.parse(store.get('capri.gameSessions'));
  assert.equal(history.length, 1);
  assert.ok(!('samples' in history[0]));
  // a second one: no FPS note again
  clock += 3600000; gs.gamer(true); await sleep(20); clock += 10 * 60000; gs.gamer(false); await sleep(40);
  assert.doesNotMatch(said.at(-1), /FPS/);
  // asking
  assert.match(gs.ask('resumen de mi partida').line, /Jugaste 10 min/);
  assert.match(gs.ask('cuánto jugué esta semana').line, /2 partidas y 55 min/);
  assert.match(gs.ask('¿puedes ver mis FPS?').line, /no te los puedo dar/);
  assert.equal(gs.ask('hola'), null);
  // no recap when she was told not to; a quick look at gamer mode is not a match
  gs.ask('apaga el resumen de partida');
  const before = said.length;
  clock += 3600000; gs.gamer(true); await sleep(20); clock += 10 * 60000; gs.gamer(false); await sleep(40);
  assert.equal(said.length, before);
  gs.ask('dame el resumen de partida al terminar');
  clock += 3600000; gs.gamer(true); await sleep(20); clock += 60000; gs.gamer(false); await sleep(40);
  assert.equal(said.length, before);
});

test('Ideas para videos: the profile is kept on the device and used; the text is saved in Descargas/Capri', async () => {
  const c = creatorMode({ lang: () => 'es', now: () => 1_800_000_000_123 });
  assert.match(c.ask('mi canal es de speedruns de Zelda').line, /tu canal es de speedruns de Zelda/);
  assert.match(c.ask('mi estilo es sarcástico').line, /tu estilo es sarcástico/);
  assert.match(c.ask('qué sabes de mi canal').line, /speedruns de Zelda/);
  const r = c.ask('dame ideas para un video de Minecraft');
  assert.equal(r.face, 'look');
  const text = await r.later;
  assert.match(text, /^Ideas · Minecraft\n1\. Idea uno/);
  assert.match(text, /con tu canal/);
  assert.match(text, /Guardado en Descargas\/Capri: capri-ideas-1800000000123\.txt/);
  assert.equal(await r.say, 'Ideas · Minecraft.');
  assert.match(saved.get('capri-ideas-1800000000123.txt'), /Idea dos/);
  assert.equal(r.private, true);
  assert.equal(c.ask('qué hora es'), null);
  assert.match(c.ask('olvida lo de mi canal').line, /olvidé/);
  assert.equal(store.get('capri.creator'), undefined);
  // a second ask while the first runs is not started twice
  const a = c.ask('dame ideas para un video de Mario');
  assert.equal(c.ask('dame ideas para un video de Zelda'), null);
  await a.later;
});

test('Subtítulos: you pick, each minute is heard, the cues are shifted, .srt and .vtt are saved', async () => {
  const s = subtitlesMode({ lang: () => 'es' });
  const r = s.ask('Capri, ponle subtítulos a un video');
  assert.match(r.line, /Elige el video/);
  assert.match(s.ask('ponle subtítulos a un video').line, /Ya estoy haciendo unos subtítulos/);
  await until(() => saved.has('capri-subs-Mi-video-epico.srt') && saved.has('capri-subs-Mi-video-epico.vtt'));
  const srt = saved.get('capri-subs-Mi-video-epico.srt');
  assert.match(srt, /^1\n00:00:00,500 --> 00:00:03,000\nHola a todos\n\n2\n00:00:03,200 --> 00:00:06,000\nbienvenidos\n\n3\n00:01:01,000 --> 00:01:04,000\nseguimos\n$/);
  assert.match(saved.get('capri-subs-Mi-video-epico.vtt'), /^WEBVTT\n\n00:00:00\.500 --> 00:00:03\.000/);
  await until(() => /Listo: 3 subtítulos de «Mi video épico\.mp4»/.test(said.at(-1)));
  assert.ok(calls.some((c) => c.method === 'subs:clear'));
  assert.equal(calls.filter((c) => c.method === 'subs:chunk').length, 2);
});

test('Subtítulos: no Gemini key, a cancelled window, an unreadable file, nobody speaking', async () => {
  const s = subtitlesMode({ lang: () => 'en' });
  window.host.getConfig = async () => ({ keys: ['openai'] });
  s.ask('make subtitles for my video');
  await until(() => /free Gemini key/.test(said.at(-1)));
  window.host.getConfig = async () => ({ keys: ['gemini'] });
  pickResult = { cancelled: true, chunks: 0 };
  s.ask('make subtitles for my video');
  await until(() => /did not pick a video/.test(said.at(-1)));
  pickResult = { error: 'sound', name: 'x.webm' };
  s.ask('make subtitles for my video');
  await until(() => /could not read the sound/.test(said.at(-1)));
  pickResult = { name: 'quiet.mp4', chunks: 1, seconds: 30 };
  window.host.hearSay = async () => ({ ok: true, text: '[]' });
  s.ask('make subtitles for my video');
  await until(() => /did not hear anyone speaking/.test(said.at(-1)));
  window.host.hearSay = async () => ({ ok: false, code: 'noear' });
  s.ask('make subtitles for my video');
  await until(() => /free Gemini key/.test(said.at(-1)) && said.length > 4);
});
