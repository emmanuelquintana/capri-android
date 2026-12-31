// Proves a change to how Capri answers didn't change what already worked. The same 18 scenes run on two copies of
// the page's assets (before and after) in Chromium, with the same stand-in phone (mock-native.js) and a stand-in AI
// whose answers are fixed. For each scene it collects the outcome (what's in her panel, what she says out loud, the
// last two chat messages, the actions she took, the model that answered, how many AI requests she made) and checks
// that before and after match. Expectations on the outcome (e.g. "spoken once, equal to the answer") are checked too:
// a scene that breaks one, in either copy, fails the run.
//
//   NODE_PATH=$(npm root -g) node tools/preview/reply-same.mjs <assets before> <assets after> [--only=part of a scene name]
//
// Her panel is run with reduced motion (the letter-by-letter write is off, the same in both copies): see run().
// Exit code 1 if any scene differs or breaks an expectation. Three pages at a time; each run waits 9 s for the page to settle.
// Like reply-speed.mjs, the stand-in AI is set per scene: `any` is how every AI answers, `rules` pick others (by host,
// by model, the first model asked of a host, or the first n asks), and `models` is the list each service offers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dirs = args.filter((a) => !a.startsWith('--')).map((a) => path.resolve(a));
if (dirs.length !== 2) {
  console.error('usage: node tools/preview/reply-same.mjs <assets before> <assets after> [--only=text]');
  process.exit(2);
}
const COPIES = { before: dirs[0], after: dirs[1] };
for (const [k, dir] of Object.entries(COPIES)) if (!fs.existsSync(path.join(dir, 'capri/src/renderer/index.html'))) { console.error(`no page in ${k}: ${dir}`); process.exit(2); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const SETTLE = 9000;
const CAP = 60000; // the longest a scene may run

const ANSWER = 'Marte tiene el volcán más alto que conocemos. Se llama Olympus Mons y mide casi tres veces el Everest. ¿Te cuento otro dato, choom?';
const MARKUP = '**Hola** [[mood:happy]] amigo. Todo bien.';
// the lines she says while she waits (listen.js, es): never counted as what she answered
const WAITS = ['Déjame pensarlo…', 'Ya casi, la IA va lenta ahorita.'];
const ok = { first: 600, every: 70 };
const ASK = 'dime un dato de Marte';
const ASK2 = 'y cuánto dura un día allí?';
const GEM = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro'];
const gem = { provider: 'gemini', apiKeys: { gemini: 'plain:AIzaTESTTESTTESTTEST' } };
const V = (text) => ({ how: 'voice', text });

// the stand-in AI and phone, set up before her page runs (playwright serializes this: it can't use outer names)
const mockInit = ({ config, ai, answer, models }) => {
    // the same random picks in both copies (her phrase for the time, the retry jitter): a fixed sequence
    let seed = 7;
    Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const m = window.__mock;
    m.state.config = { welcomed: true, setupDone: true, lang: 'es', ...config };
    m.asks = []; m.says = []; m.open = new Set(); m.last = performance.now(); // (m.last: when an AI request last started or ended)
    const native = window.CapriNative;
    const invoke = native.invoke.bind(native);
    native.invoke = (id, method, json) => {
      if (method === 'voice:say' && m.state.config.speak !== false) /* (Ears.kt drops it with her voice off) */  m.says.push({ at: performance.now(), panel: String(window.dev?.panel?.line?.textContent || ''), ...JSON.parse(json) });
      if (method === 'appchat:partial' || method === 'appchat:reply') (m.app ??= []).push({ at: performance.now(), method, ...JSON.parse(json) });
      return invoke(id, method, json);
    };
    const live = new Map();
    const firstModel = {}; // host -> the first model asked of it
    const counts = new Map();
    // the first rule that fits this request (while it has asks left), else `any`
    const plan = (host, model, kind, rules) => {
      if (kind === 'chat' && model && !firstModel[host]) firstModel[host] = model;
      for (const [i, r] of (rules || []).entries()) {
        if (r.host && !host.includes(r.host)) continue;
        if ((r.on || 'chat') !== 'any' && (r.on || 'chat') !== kind) continue;
        if (r.firstModel && model !== firstModel[host]) continue;
        if (r.model && r.model !== model) continue;
        const key = `${i}|${host}|${model}`;
        const c = counts.get(key) || 0;
        if (c >= (r.n || 999)) continue;
        counts.set(key, c + 1);
        return r.how;
      }
      return ai.any;
    };
    native.fetchAbort = (id) => { const l = live.get(id); if (l) { l.forEach(clearTimeout); live.delete(id); } m.open.delete(id); m.last = performance.now(); };
    native.fetchStart = (id, url, method, headers, body) => {
      const timers = [];
      live.set(id, timers);
      m.open.add(id);
      m.last = performance.now();
      const at = (ms, fn) => timers.push(setTimeout(() => live.has(id) && fn(), ms));
      const send = (s) => { let b = ''; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); m.emit('fetch:chunk', { id, data: btoa(b) }); };
      let rec = null;
      const end = () => { m.emit('fetch:end', { id }); live.delete(id); m.open.delete(id); m.last = performance.now(); if (rec) rec.done = rec.ok; };
      const host = new URL(url).hostname;
      if (!/chat\/completions/.test(url)) {
        const how = plan(host, null, 'list', ai.rules);
        if (how?.status) return at(how.first ?? 50, () => { m.emit('fetch:head', { id, status: how.status, headers: {} }); send(JSON.stringify({ error: { message: how.message } })); end(); });
        return at(ai.list ?? 300, () => { m.emit('fetch:head', { id, status: 200, headers: {} }); send(JSON.stringify({ data: models.map((x) => ({ id: x })) })); end(); });
      }
      const req = JSON.parse(body);
      rec = { host, model: req.model, ok: false, done: false, msgs: JSON.stringify(req.messages), at: performance.now() };
      m.asks.push(rec);
      const how = plan(host, req.model, 'chat', ai.rules);
      if (how.status) { rec.ok = false; return at(how.first, () => { m.emit('fetch:head', { id, status: how.status, headers: {} }); send(JSON.stringify({ error: { message: how.message } })); end(); }); }
      if (how.never) return at(80, () => m.emit('fetch:head', { id, status: 200, headers: {} }));
      rec.ok = true;
      at(Math.min(80, how.first), () => m.emit('fetch:head', { id, status: 200, headers: {} }));
      const words = answer.split(/(?<= )/);
      words.forEach((w, i) => at(how.first + i * how.every, () => { send(`data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`); if (i === words.length - 1) { send('data: [DONE]\n\n'); end(); } }));
    };
  };

// all of one scene on the page: each turn (voice, app chat or her bubble) from its start to a steady panel.
// Self-contained on purpose: Playwright runs it in the page, where names from this file do not exist.
const scenePage = async ({ turns, answer, waits, cap }) => {
  const m = window.__mock;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const body = () => String(window.dev.panel?.line?.textContent || "");
  const outs = [];
  let prev = null;
  // her panel writes a line letter by letter (panel.js decode): the text it ends on is the one given to decode
  let want = null;
  const pn = window.dev.panel;
  const decode0 = pn.decode?.bind(pn);
  if (decode0) pn.decode = (text, kind) => { want = text; return decode0(text, kind); };
  // her start-up greeting is written when her page has started (it can come late on a busy machine): wait for the panel to be still
  let still = body(), stillAt = performance.now();
  while (performance.now() - stillAt < 3000) { await sleep(50); const b = body(); if (b !== still) { still = b; stillAt = performance.now(); } }
  for (const t of turns) {
    want = null;
    if (t.how === "bubble" && !window.dev.chat.open) { await window.dev.chat.start(); await sleep(400); }
    const a0 = m.asks.length, s0 = m.state.log.length, y0 = m.says.length, p0 = (m.app || []).length;
    const t0 = performance.now();
    if (t.how === "voice") m.emit("capri:heard", { text: `Capri, ${t.text}`, alts: [], live: false });
    else if (t.how === "app") m.emit("app:chat", { id: "x1", text: t.text });
    else window.dev.chat.send(t.text);
    const cur = () => (t.how === "app" ? ((m.app || []).slice(p0).filter((x) => x.method === "appchat:reply").at(-1)?.text || "") : body());
    let shown = "", since = t0;
    const leaks = [];
    let firstLine = null;
    while (performance.now() - t0 < cap) {
      await sleep(20);
      const now = performance.now();
      const c = cur();
      if (c !== shown) { shown = c; since = now; }
      if (firstLine === null && c.trim() && c.trim() !== "…" && !waits.includes(c.trim())) firstLine = c;
      if (/\[\[|\]\]|\*/.test(c) && leaks.length < 3) leaks.push(c.slice(0, 90));
      // steady for 3 s, and no AI request still open
      const line = c.trim();
      const hit = t.until === 'cap' ? false : t.until === 'steady' ? true : c.includes(t.expectText || answer.slice(-25)) && now - since >= 1000;
      const decoded = want === null || c === want || now - since >= 8000; // (mid-letters: not yet the line; the 8 s cap of the steady wait)
      if (hit && now - t0 >= 4000 && (t.until === 'answer' || (now - since >= 3000 && now - m.last >= 3000 && m.open.size === 0 && line && line !== "…" && !waits.includes(line) && decoded))) break; // (a real line, not the dots or a waiting line: she may be between tries)
    }
    const says = m.says.slice(y0).filter((x) => x.text && !String(x.id || "").startsWith("wait-") && !waits.includes(String(x.text).trim()));
    const asks = m.asks.slice(a0);
    const done = asks.filter((x) => x.done).at(-1);
    const out = {
      panel: t.how === "app" ? cur() : body(),
      spoken: says.map((x) => String(x.text)).join(" ").replace(/\s+/g, " ").trim(),
      history: window.dev.chat.history.slice(-2).map(({ role, content }) => ({ role, content })),
      // (as a sorted set: touch:regions, overlay:alive, pc:cpu, link:state, sleep:state and zen:state are timers and reads, and notify:wink is the face wink, throttled by the clock (wink.js), so it comes and goes between runs of the same copy; not what she does; voice:torch and voice:off are actions, the other voice:* is speech)
      actions: [...new Set(m.state.log.slice(s0).filter((x) => !/^(voice:(?!torch$|off$)|log$|config:|keys:|recap:|appchat:|memory:|touch:regions$|overlay:alive$|pc:cpu$|link:state$|sleep:state$|zen:state$|notify:wink$)/.test(x)))].sort(),
      model: done ? `${done.host} ${done.model}` : null,
      requests: asks.length,
      leaks,
      // what her panel showed when she said her last line (before any idle greeting that comes after it)
      panelSaid: says.length ? says.at(-1).panel : null,
      panelFirst: firstLine,
    };
    if (t.memory && prev) {
      const first = m.asks[a0];
      out.remembers = { question: !!first && first.msgs.includes(prev.q), answer: !!first && first.msgs.includes(prev.a) };
    }
    outs.push(out);
    prev = { q: t.text, a: answer };
  }
  return outs;
};

const list = [
  // [name, scene]: turns (voice, app chat or bubble), AI, config, models, expectations
  ['1 voz, IA gratis sana', { turns: [V(ASK)], ai: { any: ok }, expect: ['answer', 'panel'] }],
  ['2 chat de la app, IA gratis sana', { turns: [{ how: 'app', text: ASK }], ai: { any: ok }, expect: ['answer', 'panel'] }],
  ['3 burbuja, IA gratis sana', { turns: [{ how: 'bubble', text: ASK }], ai: { any: ok }, expect: ['answer', 'panel'] }],
  ['4 "qué hora es" sin IA', { turns: [V('qué hora es')], ai: { any: ok }, expect: ['noAI', 'spoken'], digits: true, answerPanel: true, until: 'steady' }],
  ['5 "enciende la linterna" sin IA', { turns: [V('enciende la linterna')], ai: { any: ok }, expect: ['noAI'], answerPanel: true, until: 'steady' }],
  ['6 "sube el volumen" sin IA', { turns: [V('sube el volumen')], ai: { any: ok }, expect: ['noAI'], answerPanel: true, until: 'steady' }],
  ['7 memoria: dos preguntas seguidas', { turns: [V(ASK), { ...V(ASK2), memory: true }], ai: { any: ok }, expect: ['answer', 'memory'] }],
  ['8 Gemini propia: 1.er modelo 503', { turns: [V(ASK)], config: gem, models: GEM, ai: { any: ok, rules: [{ host: 'generativelanguage', firstModel: true, n: 1, how: { first: 300, status: 503, message: 'The model is overloaded. Please try again later.' } }] }, expect: ['answer', 'panel'] }],
  ['9 Gemini propia: 1.er modelo 429 cuota', { turns: [V(ASK)], config: gem, models: GEM, ai: { any: ok, rules: [{ host: 'generativelanguage', firstModel: true, how: { first: 300, status: 429, message: 'You exceeded your current quota. Please retry in 40s.' } }] }, expect: ['answer', 'panel'] }],
  ['10 Gemini propia: todos 429, responde la IA gratis', { turns: [V(ASK)], config: gem, models: GEM, ai: { any: ok, rules: [{ host: 'generativelanguage', how: { first: 300, status: 429, message: 'You exceeded your current quota. Please retry in 40s.' } }] }, expect: ['answer', 'panel', 'freeHost'] }],
  ['11 Gemini propia: clave rechazada (401)', { turns: [V(ASK)], config: gem, models: GEM, until: 'cap', answerPanel: 'said', ai: { any: ok, rules: [{ host: 'generativelanguage', on: 'any', how: { first: 300, status: 401, message: 'API key not valid. Please pass a valid API key.' } }] }, expect: ['filled'] }],
  ['12 Mistral: 429 una vez, luego bien', { turns: [V(ASK)], config: { provider: 'mistral', apiKeys: { mistral: 'plain:TEST' } }, models: ['mistral-small-latest', 'mistral-large-latest'], ai: { any: ok, rules: [{ host: 'api.mistral.ai', firstModel: true, n: 1, how: { first: 300, status: 429, message: 'Requests rate limit exceeded' } }] }, expect: ['answer', 'panel', 'mistral'] }],
  ['13 OpenAI: el modelo elegido (2.º de la lista)', { turns: [V(ASK)], config: { provider: 'openai', apiKeys: { openai: 'plain:sk-TEST' }, models: { openai: 'gpt-4.1-mini' } }, models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'], ai: { any: ok }, expect: ['chosen'] }],
  ['14 speak false: nada en voz', { turns: [V(ASK)], config: { speak: false }, ai: { any: ok }, expect: ['silent'] }],
  ['15 speakChat false: la pregunta de voz se dice', { turns: [V(ASK)], config: { speakChat: false }, ai: { any: ok }, expect: ['answer', 'panel'] }],
  ['16 todas las IA fallan (500)', { turns: [V(ASK)], ai: { any: { first: 300, status: 500, message: 'Internal error' } }, expect: [], until: 'cap', answerPanel: 'said' }],
  ['17 markdown y etiqueta en la respuesta', { turns: [V(ASK)], answer: MARKUP, ai: { any: ok }, expect: ['markup'], expectText: 'amigo. Todo bien.' }],
  ['18 aiFallback false, Gemini propia 503', { turns: [V(ASK)], config: { ...gem, aiFallback: false }, models: GEM, ai: { any: ok, rules: [{ host: 'generativelanguage', how: { first: 300, status: 503, message: 'The model is overloaded. Please try again later.' } }] }, expect: [], until: 'cap' }],
];

// what each scene's expectations say of an outcome (a list of problems, empty when all is well)
function problems(scene, outs) {
  const bad = [];
  const last = outs[outs.length - 1];
  for (const e of scene.expect) {
    if (e === 'answer') outs.forEach((o, i) => { if (o.spoken !== ANSWER) bad.push(`turn ${i + 1} spoken "${o.spoken}"`); });
    if (e === 'panel' && last.panel !== (scene.answer || ANSWER)) bad.push(`panel "${last.panel}"`);
    if (e === 'spoken' && !last.spoken) bad.push('nothing spoken');
    if (e === 'noAI') outs.forEach((o, i) => { if (o.requests !== 0) bad.push(`turn ${i + 1} AI requests ${o.requests}`); if (!o.spoken) bad.push(`turn ${i + 1} nothing spoken`); });
    if (e === 'memory') outs.slice(1).forEach((o, i) => { if (!o.remembers?.question || !o.remembers?.answer) bad.push(`turn ${i + 2} remembers ${JSON.stringify(o.remembers)}`); });
    if (e === 'freeHost') { if (/generativelanguage/.test(last.model || '') || !last.model) bad.push(`answered by ${last.model}`); }
    if (e === 'mistral') { if (!/api\.mistral\.ai/.test(last.model || '')) bad.push(`answered by ${last.model}`); }
    if (e === 'chosen') { if (!/api\.openai\.com gpt-4\.1-mini$/.test(last.model || '')) bad.push(`answered by ${last.model}`); }
    if (e === 'silent') { if (last.spoken) bad.push(`spoke "${last.spoken}"`); }
    if (e === 'filled') { if (!last.panel) bad.push('panel empty'); }
    if (e === 'markup') {
      outs.forEach((o, i) => {
        if (o.leaks.length) bad.push(`turn ${i + 1} panel showed markup ${JSON.stringify(o.leaks)}`);
        if (/\[\[|\]\]|\*/.test(o.spoken)) bad.push(`turn ${i + 1} spoke markup "${o.spoken}"`);
      });
    }
  }
  return bad;
}

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

async function run(assets, scene) {
  // reduced motion: her panel writes each line at once instead of letter by letter with random scrambled letters (panel.js),
  // which would make the random picks depend on timing. The same in both copies.
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, locale: 'es-ES', reducedMotion: 'reduce' });
  await context.route('https://appassets.androidplatform.net/**', (route) => {
    const file = path.join(assets, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!file.startsWith(assets) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  await context.addInitScript({ path: path.join(here, 'mock-native.js') });
  await context.addInitScript(mockInit, { config: scene.config || {}, ai: scene.ai, answer: scene.answer || ANSWER, models: scene.models || ['capri-gratis'] });
  const p = await context.newPage();
  await p.goto('https://appassets.androidplatform.net/capri/src/renderer/index.html');
  await p.waitForFunction(() => window.dev?.chat && window.dev?.chatVoice && window.dev?.brain, null, { timeout: 60000 });
  await p.waitForTimeout(SETTLE);
  const outs = await p.evaluate(scenePage, { turns: scene.turns.map((t) => ({ until: scene.until || 'answer', expectText: scene.expectText, ...t })), answer: scene.answer || ANSWER, waits: WAITS, cap: CAP }).catch((e) => ({ error: e.message }));
  await context.close();
  return outs;
}

// the `digits` scene compares the time with its digits replaced by #
const digitsOff = (outs) => outs.map((o) => ({ ...o, panel: timeOnly(o.panel), spoken: timeOnly(o.spoken), history: o.history.map((h) => ({ ...h, content: timeOnly(h.content) })) }));
// her time line, as the time: her phrase is picked at random (listen.js time: 3 phrases), so only the time is compared
const timeOnly = (t) => String(t).replace(/^(Son las|Mi reloj dice) /, '').replace(/, choom\.?/, '').replace(/\d/g, '#');

const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const scenes = list.filter(([name]) => !only || name.includes(only));
const jobs = scenes.flatMap(([name, scene]) => ['before', 'after'].map((copy) => ({ name, scene, copy })));
const results = new Map();
let next = 0;
// three pages at a time
await Promise.all([0, 1, 2].map(async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    let outs;
    try { outs = await run(COPIES[job.copy], job.scene); } catch (e) { outs = { error: e.message }; }
    results.set(`${job.name}|${job.copy}`, outs);
  }
}));

let failed = 0;
const short = (v) => JSON.stringify(v);
for (const [name, scene] of scenes) {
  const pick = (copy) => {
    const outs = results.get(`${name}|${copy}`);
    if (outs?.error || !Array.isArray(outs)) return { error: outs?.error || 'no outcome' };
    const swapped = scene.answerPanel ? outs.map((o) => ({ ...o, panel: scene.answerPanel === 'first' ? o.panelFirst : o.panelSaid })) : outs;
    const view = scene.digits ? digitsOff(swapped) : swapped;
    return view.map(({ panel, spoken, history, actions, model, leaks, remembers, requests }) => ({ panel, spoken, history, actions, model, leaks, remembers, requests }));
  };
  const b = pick('before'), a = pick('after');
  const bad = [];
  for (const copy of ['before', 'after']) {
    const outs = results.get(`${name}|${copy}`);
    if (!Array.isArray(outs)) { bad.push(`${copy}: ${outs?.error}`); continue; }
    for (const p of problems(scene, outs)) bad.push(`${copy}: ${p}`);
  }
  // the AI request count is printed, not compared (retries were intentionally reduced)
  const noCount = (v) => (Array.isArray(v) ? v.map(({ requests, ...rest }) => rest) : v);
  const same = short(noCount(b)) === short(noCount(a));
  const status = bad.length ? 'BROKEN' : same ? 'ok' : 'DIFFERENT';
  if (status !== 'ok') failed++;
  const requests = (v) => (Array.isArray(v) ? v.map((x) => x.requests).join('/') : '-');
  console.log(`${status.padEnd(9)} ${name}  (AI requests before ${requests(b)}, after ${requests(a)})`);
  console.log(`  before: ${short(b)}`);
  console.log(`  after:  ${short(a)}`);
  if (bad.length) console.log(`  expectations: ${bad.join(' ; ')}`);
}
await browser.close();
console.log(failed ? `${failed} of ${scenes.length} scenes differ or break an expectation` : `all ${scenes.length} scenes match`);
process.exit(failed ? 1 : 0);
