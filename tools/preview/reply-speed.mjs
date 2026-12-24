// How long her answer takes, step by step, on the real page (Chromium, a stand-in phone and a stand-in AI
// whose delays are fixed): from the message to the first word written, the first piece handed to her voice and
// the whole answer. The AI's own delays are the same in every run, so what changes is Capri's part.
//
//   node tools/preview/reply-speed.mjs [assets dir] [--json] [--only=part of a scene name]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const ASSETS = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(here, '..', '..', 'app', 'src', 'main', 'assets'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// ai: how each model behaves; `bad`: the first models truly asked, in turn (whatever they are); `any`: the rest. first: ms to the first word, every: ms between pieces.
const ANSWER = 'Marte tiene el volcán más alto que conocemos. Se llama Olympus Mons y mide casi tres veces el Everest. ¿Te cuento otro dato, choom?';
async function scene(name, { config = {}, ai, how, text, models, stale }) {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, locale: 'es-ES' });
  await context.route('https://appassets.androidplatform.net/**', (route) => {
    const file = path.join(ASSETS, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!file.startsWith(ASSETS) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  await context.addInitScript({ path: path.join(here, 'mock-native.js') });
  await context.addInitScript(({ config, ai, answer, models }) => {
    const m = window.__mock;
    m.state.config = { welcomed: true, setupDone: true, lang: 'es', ...config };
    m.asks = [];
    m.says = [];
    const native = window.CapriNative;
    const invoke = native.invoke.bind(native);
    native.invoke = (id, method, json) => {
      if (method === 'voice:say') m.says.push({ at: performance.now(), ...JSON.parse(json) });
      if (method === 'appchat:partial' || method === 'appchat:reply') (m.app ??= []).push({ at: performance.now(), method, ...JSON.parse(json) });
      return invoke(id, method, json);
    };
    const live = new Map();
    native.fetchAbort = (id) => { const l = live.get(id); if (l) { l.forEach(clearTimeout); live.delete(id); } };
    native.fetchStart = (id, url, method, headers, body) => {
      const timers = [];
      live.set(id, timers);
      const at = (ms, fn) => timers.push(setTimeout(() => live.has(id) && fn(), ms));
      const send = (s) => { let b = ''; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); m.emit('fetch:chunk', { id, data: btoa(b) }); };
      const end = () => { m.emit('fetch:end', { id }); live.delete(id); };
      if (!/chat\/completions/.test(url)) {
        return at(/models/.test(url) ? (ai.list ?? 300) : 50, () => { m.emit('fetch:head', { id, status: 200, headers: {} }); send(JSON.stringify({ data: models.map((x) => ({ id: x })) })); end(); });
      }
      const req = JSON.parse(body);
      m.asks.push({ at: performance.now(), url, model: req.model, chars: body.length, system: String(req.messages[0]?.content || '').length, effort: req.reasoning_effort });
      const nth = [...new Set(m.asks.map((a) => a.model))].indexOf(req.model);
      const how = ai.bad?.[nth] || ai.any;
      if (how.status) return at(how.first, () => { m.emit('fetch:head', { id, status: how.status, headers: {} }); send(JSON.stringify({ error: { message: how.message } })); end(); });
      if (how.never) return at(80, () => m.emit('fetch:head', { id, status: 200, headers: {} }));
      at(Math.min(80, how.first), () => m.emit('fetch:head', { id, status: 200, headers: {} }));
      const words = answer.split(/(?<= )/);
      words.forEach((w, i) => at(how.first + i * how.every, () => { send(`data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`); if (i === words.length - 1) { send('data: [DONE]\n\n'); end(); } }));
    };
  }, { config, ai, answer: ANSWER, models: models || ['capri-gratis'] });
  const page = await context.newPage();
  await page.goto('https://appassets.androidplatform.net/capri/src/renderer/index.html');
  await page.waitForFunction(() => window.dev?.chat && window.dev?.chatVoice && window.dev?.brain, null, { timeout: 60000 });
  await page.waitForTimeout(9000);
  const out = await page.evaluate(async ({ how, text, stale }) => {
    const m = window.__mock;
    // (the model list read 11 minutes ago)
    if (stale) { const now = Date.now; Date.now = () => now() + 11 * 60e3; }
    const deltas = [];
    window.host.onChatDelta(() => deltas.push(performance.now()));
    if (how === 'bubble') { await window.dev.chat.start(); await new Promise((r) => setTimeout(r, 400)); }
    m.asks.length = 0; m.says.length = 0; m.app = [];
    const seen = [];
    const t0 = performance.now();
    if (how === 'voice') m.emit('capri:heard', { text: `Capri, ${text}`, alts: [], live: false });
    else if (how === 'app') m.emit('app:chat', { id: 'x1', text });
    else window.dev.chat.send(text);
    let first = null, last = null, still = '';
    const body = () => String(window.dev.panel?.line?.textContent || '');
    while (performance.now() - t0 < 75000) {
      await new Promise((r) => setTimeout(r, 20));
      const now = performance.now();
      const shown = how === 'app' ? (m.app.at(-1)?.text || '') : body();
      if (shown !== still) { still = shown; seen.push({ at: Math.round(now - t0), text: shown.slice(0, 70) }); }
      if (first == null && /Marte/.test(shown)) first = now - t0;
      if (/otro dato/.test(shown)) { last = now - t0; await new Promise((r) => setTimeout(r, 400)); break; }
    }
    const ms = (x) => (x == null ? null : Math.round(x));
    const says = m.says.filter((s) => s.at >= t0 && s.text);
    return {
      asked: ms(m.asks[0]?.at - t0), aiFirst: deltas.length ? ms(deltas[0] - t0) : null, shown: ms(first), whole: ms(last),
      voice: says.map((s) => ({ at: ms(s.at - t0), part: s.part || '', text: s.text.slice(0, 40) })),
      asks: m.asks.map((a) => ({ at: ms(a.at - t0), model: a.model, chars: a.chars, system: a.system, effort: a.effort })), seen: seen.slice(0, 6),
    };
  }, { how, text, stale });
  await context.close();
  return { name, ...out };
}

const ok = { first: 600, every: 70 };
const gem = { provider: 'gemini', apiKeys: { gemini: 'plain:AIzaTESTTESTTESTTEST' } };
const GEM = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro'];
const ASK = 'dime un dato de Marte';
const list = [
  ['voz, IA gratis sana', { how: 'voice', text: ASK, ai: { any: ok } }],
  ['chat de la app, IA gratis sana', { how: 'app', text: ASK, ai: { any: ok } }],
  ['burbuja, IA gratis sana', { how: 'bubble', text: ASK, ai: { any: ok } }],
  ['voz, la 1.ª IA gratis se cuelga', { how: 'voice', text: ASK, ai: { bad: [{ never: true }], any: ok } }],
  ['voz, las 2 primeras gratis se cuelgan', { how: 'voice', text: ASK, ai: { bad: [{ never: true }, { never: true }], any: ok } }],
  ['voz, clave propia sana (Gemini)', { how: 'voice', text: ASK, config: gem, models: GEM, ai: { any: ok } }],
  ['voz, Gemini: su 1.er modelo saturado (503)', { how: 'voice', text: ASK, config: gem, models: GEM, ai: { bad: [{ first: 300, status: 503, message: 'The model is overloaded. Please try again later.' }], any: ok } }],
  ['voz, Gemini: su 1.er modelo sin cupo (429)', { how: 'voice', text: ASK, config: gem, models: GEM, ai: { bad: [{ first: 300, status: 429, message: 'You exceeded your current quota. Please retry in 40s.' }], any: ok } }],
  ['voz, Gemini: su 1.er modelo se cuelga', { how: 'voice', text: ASK, config: gem, models: GEM, ai: { bad: [{ never: true }], any: ok } }],
  ['voz, Gemini lento en dar su lista (3 s)', { how: 'voice', text: ASK, config: gem, models: GEM, stale: true, ai: { list: 3000, any: ok } }],
];
const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const rows = [];
for (const [name, o] of list) {
  if (only && !name.includes(only)) continue;
  const r = await scene(name, o).catch((e) => ({ name, error: e.message }));
  rows.push(r);
  if (args.includes('--json')) console.log(JSON.stringify(r));
  else console.log(`${name.padEnd(46)} pide ${r.asked} · 1.ª palabra ${r.aiFirst} · se ve ${r.shown} · voz ${r.voice?.find((v) => /Marte/.test(v.text))?.at} (${r.voice?.find((v) => /Marte/.test(v.text))?.part || 'entera'}) · completa ${r.whole} ms ${r.error || ''}`);
}
await browser.close();
