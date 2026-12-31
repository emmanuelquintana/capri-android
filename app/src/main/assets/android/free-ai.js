// «IA gratis» (1.16.2): several free, keyless AIs that take turns, instead of one that makes her wait.
//
// Until 1.16.1 the free AI was Pollinations alone: one reply every 45 s per network, held up to 45 s
// before the first word, and in December 2026 it turned down every model by name ("Invalid model or
// alias"), so she only ever said "la IA gratis está muy ocupada". Measured from CI (tools/ci/free-ai-probe.sh):
// - BlockRun's free models: first word in 1-3 s, 10 asks a minute per network (429 "Retry after Ns"),
//   a busy model is answered by another of its free ones, and its omni model sees pictures.
// - LLM7 without a key: a token allowance per network (429 "retry in N seconds"); gemma4 sees.
// - Pollinations: last, one ask at a time, in case it comes back.
// - (December 2026, with her whole prompt) the Nemotrons think before writing: first word in 5-18 s, 10 s on average,
//   and nothing turns that off (the gateway drops every such option). Laguna doesn't think: 0.2-0.9 s. So a quick chat
//   goes to Laguna, a question that needs thought to the big one, and Laguna answers if the big one takes too long.
// A service that says "wait" rests for as long as it says; a model that's gone rests an hour; the next
// one answers at once. Shared by Android, iOS (same page) and PC (web/android/free-ai.js).

// her one «model» to the rest of the app (her config, menus): which AI answers is chosen here
import { askWeight, asksDates, lastAsk, NOTE, LIGHT, THINK, HEAVY } from './ask-weight.js'; // (1.16.6) a quick chat goes to the quickest AI, a question that needs thought to the biggest

export const FREE_MODEL = 'capri-gratis';

// the way to the first one, opened while you type (host.js warmLink)
export const FREE_WARM_URL = 'https://blockrun.ai/api/v1/models';

const ROUTES = [
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3.5-bolt' },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3.5-lightning' },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3-super-120b', big: true },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'poolside/laguna-xs-2.1', quick: true },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', sees: true },
  { host: 'llm7', url: 'https://api.llm7.io/v1', key: 'unused', model: 'gpt-oss:20b', big: true },
  { host: 'llm7', url: 'https://api.llm7.io/v1', key: 'unused', model: 'gemma4:31b', sees: true, big: true },
  { host: 'llm7', url: 'https://api.llm7.io/v1', key: 'unused', model: 'mistral-Nemo-Instruct-2407' },
  { host: 'pollinations', url: 'https://text.pollinations.ai/openai', model: 'openai-fast', single: true },
];

const FIRST_WORD_MS = 5000; // no first word by then from one that doesn't think: the next one
const FIRST_WORD_THINKS_MS = 20000; // the others think first (5-18 s): cut at 7 or 12 s, she started over with another just as slow
const FIRST_WORD_LAST_MS = 30000; // the last one left gets longer
const MAX_TRIES = 5;
const TOTAL_MS = 40000; // (1.17.1) all of it, from her message: after this no new AI is tried and the one in flight is cut, so «muy ocupada» comes in under a minute
const WAIT_OUT_MS = 30000; // every one resting, but one is back within this: she waits for it instead of giving up

const resting = new Map(); // host or host|model -> until (ms)
const restingNow = (k) => (resting.get(k) || 0) > Date.now();
const usable = (r) => !restingNow(r.host) && !restingNow(`${r.host}|${r.model}`);
let singleBusy = false; // Pollinations takes one ask at a time per network
const speed = new Map(); // host|model -> ms to first word, averaged (the quickest lately goes first)

// the quick one is small: cooler and told to mind its words, it makes far fewer up
const TIDY = "Write correct, natural sentences in the user's language: real words only, spelled right. Answer what they asked first, and don't make up facts. "
  + 'The only slang allowed is choom, preem, nova, gonk, neta, chido, spelled exactly like that and at most one per answer. '
  + 'End with a [[tag]] only if their last message asks you to do that very thing.';
// …and it likes to add a [[music: …]] or an [[open: …]] nobody asked for («estoy aburrida»), which would really open or
// play something: from it, those only count after a message that asks for something, or says yes to it
const ORDER = new RegExp([
  '\\b(?:[aá]br(?:e|ir|as|a|eme|elo)|ponl?[aeo]?|ponme|p[oó]n(?:me)?l[ao]|poner|reprod[uú]ce\\w*|toca\\w*|toque|escuch\\w*|o[ií]r|pausa\\w*|det[eé]n\\w*|quita\\w*|siguiente|anterior|sube\\w*|baja\\w*|silencia\\w*|entra|ll[eé]vame|mu[eé]strame|busca\\w*|lanza|inicia|ve a|vamos a|contin[uú]a)\\b',
  '\\b(?:open|play|pause|stop|resume|next|previous|skip|volume|louder|quieter|mute|launch|start|go to|take me|show|put on|listen|turn)\\b',
  '\\b(?:ouvr\\w*|lance\\w*|mets|mettre|joue\\w*|[eé]cout\\w*|arr[eê]te|suivant\\w*|pr[eé]c[eé]dent\\w*|monte|baisse|coupe|va sur|montre)',
  '\\b(?:abra|coloc\\w*|bota|p[oõ]e|pr[oó]xim\\w*|aument\\w*|abaix\\w*|diminu\\w*|ouvir|mostr\\w*)',
  'откр|включ|запус|постав|пауз|останов|следующ|предыдущ|громч|тише|послуша|покаж|зайди',
  'mở|phát|bật|nghe|dừng|tiếp|bài trước|tăng|giảm|tắt|vào',
  '開|再生|流し|かけて|聴|聞きた|止め|停止|次の|前の|音量|ミュート|つけて|見せて|起動',
  '(?:[oö]ffne|spiel|start|stopp|n[aä]chst|vorherig|lauter|leiser|stumm|h[oö]r|zeig|mach\\b)',
  '\\b(?:apri\\w*|metti\\w*|riproduc\\w*|suona|ascolt\\w*|ferma|prossim\\w*|successiv\\w*|alza|abbassa|muto|vai su|avvia)',
].join('|'), 'iu');
const YES = /^\W*(?:s[ií]p?|dale|ok(?:ay|ey)?|va|claro|por ?fa(?:vor)?|hazlo|yes|yeah|yep|sure|please|do it|oui|d['’]accord|vas-y|sim|pode|isso|да|давай|ага|ừ|có|được|vâng|はい|うん|お願い|いいよ|ja|klar|bitte|gern|s[iì]|certo|va bene)(?![\p{L}])/iu;
const ACTS = /\[\[\s*(?:open|music|media|site)\s*:/i;
export const wantsTag = (messages) => { const said = lastAsk(messages).replace(NOTE, '').trim(); return ORDER.test(said) || YES.test(said); };
// the answer as it comes, without those tags: what may be one is held until it's known
function untagged(emit) {
  let held = '';
  const flush = (end) => {
    for (;;) {
      const at = held.indexOf('[');
      if (at < 0) { if (held) emit(held); held = ''; return; }
      if (at) { emit(held.slice(0, at)); held = held.slice(at); }
      const close = held.indexOf(']]');
      if (held.length > 1 && held[1] !== '[') { emit('['); held = held.slice(1); continue; }
      if (close < 0) { if (end) { if (!ACTS.test(held)) emit(held); held = ''; } return; }
      const tag = held.slice(0, close + 2);
      held = held.slice(close + 2);
      if (!ACTS.test(tag)) emit(tag);
    }
  };
  return { push: (piece) => { held += piece; flush(false); }, end: () => flush(true) };
}
function tuned(route, messages) {
  if (!route.quick) return { messages };
  const at = messages.findIndex((m) => m.role === 'system' && typeof m.content === 'string');
  return { messages: at < 0 ? messages : messages.map((m, i) => (i === at ? { ...m, content: `${m.content}\n${TIDY}` } : m)), temperature: 0.3 };
}

const hasPicture = (messages) => messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p?.type === 'image_url'));

// whether something here can look at a picture right now (her «ver mi pantalla»)
export const freeSees = () => ROUTES.some((r) => r.sees && usable(r));
// until when every route is resting (0: one can answer now)
export function freeRestingUntil(picture = false) {
  const routes = ROUTES.filter((r) => !picture || r.sees);
  if (routes.some(usable)) return 0;
  return Math.min(...routes.map((r) => Math.max(resting.get(r.host) || 0, resting.get(`${r.host}|${r.model}`) || 0)));
}

function order(picture, weight = LIGHT, counts = false) {
  const list = ROUTES.filter((r) => (!picture || r.sees) && usable(r) && !(r.single && singleBusy));
  // within a service, the quickest lately first; services keep their order
  const rank = new Map(ROUTES.map((r, i) => [r, i]));
  const ms = (r) => speed.get(`${r.host}|${r.model}`) ?? 4000;
  // (1.16.6) a question that needs thought: the big models of a service first; a quick chat: the one that doesn't think, then the quickest
  return list.sort((a, b) => (a.host === b.host
    ? (weight > LIGHT ? (b.big ? 1 : 0) - (a.big ? 1 : 0) : 0) || ((b.quick ? 1 : 0) - (a.quick ? 1 : 0)) * (counts ? -1 : 1) || ms(a) - ms(b) || rank.get(a) - rank.get(b)
    : rank.get(a) - rank.get(b)));
}

function waitSeconds(text) {
  const s = Number(/retry (?:after|in)\s*(\d+)\s*s/i.exec(text)?.[1] || /(?:wait|after)\s*(\d+)\s*sec/i.exec(text)?.[1]);
  return s > 0 ? s : 0;
}

function rest(route, status, text) {
  const wait = waitSeconds(text);
  // (1.16.9) «Free model capacity exhausted — retry shortly»: that ONE model is full right now, not the whole service
  // (her log: it rested all of BlockRun for 30 s and the other four free models were never tried → «muy ocupada»)
  if (/capacity (?:exhausted|reached)|model is (?:busy|overloaded)/i.test(text) && !/allowance|retry (?:after|in)\s*\d+\s*s/i.test(text)) {
    resting.set(`${route.host}|${route.model}`, Date.now() + 45e3);
    return;
  }
  if (status === 429 || status === 402 || /rate limit|allowance|free limit/i.test(text)) {
    // the whole service (its limit is per network, every model): as long as it says, 10 min at most
    resting.set(route.host, Date.now() + Math.min((wait || 30) * 1000 + 1000, 10 * 60e3));
  } else if (status === 400 || status === 404 || status === 410 || /unavailable|invalid model|not found/i.test(text)) {
    resting.set(`${route.host}|${route.model}`, Date.now() + 60 * 60e3); // that model, an hour
  } else {
    resting.set(`${route.host}|${route.model}`, Date.now() + 2 * 60e3); // down a moment (5xx, timeout)
  }
}

// One answer, streamed: onDelta(piece) as it comes, resolves with all of it.
// `streamed()` true once words reached her bubble (then a failure can't move to another AI).
export async function freeChat(fetch, messages, onDelta, signal, { log } = {}) {
  const began = Date.now();
  try {
    return await turns(fetch, messages, onDelta, signal, log);
  } catch (err) {
    // (a chatty minute: BlockRun takes 10 asks a minute per network) every one rests, but one is back in
    // a few seconds: she waits for it, once, instead of saying she's busy
    const until = freeRestingUntil(hasPicture(messages));
    if (signal?.aborted || err.started || !until || Date.now() - began > 20000 || until - Date.now() > (hasPicture(messages) ? 2 * WAIT_OUT_MS : WAIT_OUT_MS)) throw err; // (a look may wait a minute)
    log?.(`free: every one resting, waiting ${Math.ceil((until - Date.now()) / 1000)} s for the first back`);
    await new Promise((resolve) => {
      const t = setTimeout(resolve, until - Date.now() + 300);
      signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
    });
    if (signal?.aborted) throw err;
    return turns(fetch, messages, onDelta, signal, log);
  }
}

const HEDGE_MS = 2500; // no first word by then: a second one is asked too, and the first to speak answers
const HEDGE_THINK_MS = 4000; // (a question that needs thought gives the big model longer before that)
const HEDGE_HEAVY_MS = 12000; // (and real work or counting days, which the quick one gets wrong, longer still)
// BlockRun takes 10 asks a minute per network: with 8 in the last minute, no extra one goes to it
const blockrunAsks = []; // ms
const blockrunRoom = () => {
  while (blockrunAsks.length && Date.now() - blockrunAsks[0] >= 60e3) blockrunAsks.shift();
  return blockrunAsks.length < 8;
};
const heard = (route, ms) => {
  const key = `${route.host}|${route.model}`;
  speed.set(key, speed.has(key) ? Math.round(speed.get(key) * 0.6 + ms * 0.4) : ms);
};

function turns(fetch, messages, onDelta, signal, log) {
  const picture = hasPicture(messages);
  // (with her house or the computer's controls in her prompt, the big one first: «tengo frío» may be an order)
  const weight = Math.max(askWeight(messages), messages.some((m) => m.role === 'system' && /\[\[(?:home|do):/.test(m.content)) ? THINK : LIGHT);
  const counts = asksDates(messages); // counting days: the quick one last, even with the big one full
  const t0 = Date.now();
  const tried = [];
  const running = new Set(); // one, or two while hedged
  let winner = null; // the one whose words reach her bubble
  let lastErr = null;
  let hedged = false;
  let hedge = null; // its timer
  let settled = false;
  const aborted = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
  if (signal?.aborted) return Promise.reject(aborted());

  return new Promise((resolve, reject) => {
    const drop = (one) => { // the slower of the two: stopped, not counted against it
      one.lost = true;
      running.delete(one);
      clearTimeout(one.timer);
      const ms = Date.now() - one.at;
      if (ms >= HEDGE_MS) heard(one.route, ms); // (that slow lately: not the first one asked next time)
      one.inner.abort();
    };
    const onAbort = () => { clearTimeout(hedge); for (const one of running) one.inner.abort(); };
    const finish = (err, text) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedge);
      signal?.removeEventListener('abort', onAbort);
      for (const one of [...running]) if (one !== winner) drop(one);
      if (err) reject(err); else resolve(text);
    };
    const next = (extra = false) => (tried.length >= MAX_TRIES || (tried.length && Date.now() - t0 >= TOTAL_MS) ? null : order(picture, weight, counts).find((r) => !tried.includes(r)
      && !(extra && (r.single || (r.host === 'blockrun' && !blockrunRoom())))));
    const giveUp = () => finish(lastErr || Object.assign(new Error(picture ? 'no free AI can see right now' : 'every free AI is busy'), { code: picture ? 'novision' : 'busy' }));

    async function ask(route) {
      tried.push(route);
      const left = order(picture, weight, counts).filter((r) => !tried.includes(r)).length;
      const me = { route, inner: new AbortController(), at: Date.now(), lost: false, started: false, stuck: false, timer: null };
      running.add(me);
      me.timer = setTimeout(() => { if (!me.started) { me.stuck = true; me.inner.abort(); } }, Math.min(left ? (route.quick ? FIRST_WORD_MS : FIRST_WORD_THINKS_MS) : FIRST_WORD_LAST_MS, Math.max(4000, TOTAL_MS - (Date.now() - t0))));
      if (route.single) singleBusy = true;
      if (route.host === 'blockrun') blockrunAsks.push(Date.now());
      let failed = null;
      try {
        const res = await fetch(`${route.url}/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(route.key && { authorization: `Bearer ${route.key}` }) },
          body: JSON.stringify({ model: route.model, ...tuned(route, messages), stream: true, max_tokens: 1500 }),
          signal: me.inner.signal,
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          if (me.lost) return;
          rest(route, res.status, text);
          // (no status: host.js mustn't ask again as if it were one service's hiccup; the others were tried here)
          failed = Object.assign(new Error(text.slice(0, 200) || `answered ${res.status}`), { code: 'busy' });
          log?.(`free ${route.host} ${route.model}: ${res.status} ${text.slice(0, 100)}`);
        } else {
          let kept = '';
          const give = (piece) => {
            if (me.lost || signal?.aborted || (winner && winner !== me)) return;
            if (!winner) {
              winner = me;
              me.started = true;
              clearTimeout(hedge);
              heard(route, Date.now() - me.at);
              for (const other of [...running]) if (other !== me) drop(other);
            }
            kept += piece;
            onDelta(piece);
          };
          const tags = route.quick && !wantsTag(messages) ? untagged(give) : null;
          const all = await readStream(res, tags ? tags.push : give);
          tags?.end();
          const text = tags ? kept : all;
          if (me.lost) return;
          if (signal?.aborted) return finish(aborted());
          if (text.trim()) return finish(null, text);
          rest(route, 0, 'empty');
          failed = Object.assign(new Error('empty answer'), { code: 'busy' });
        }
      } catch (err) {
        if (me.lost) return;
        if (signal?.aborted || me.started) return finish(Object.assign(err, { started: me.started })); // hers to stop, or words already shown
        rest(route, 0, me.stuck ? 'timeout' : String(err?.message || ''));
        failed = Object.assign(new Error(me.stuck ? 'timeout' : String(err?.message || err)), { code: 'busy' });
        log?.(`free ${route.host} ${route.model}: ${me.stuck ? 'no first word in time' : failed.message.slice(0, 100)}`);
      } finally {
        clearTimeout(me.timer);
        if (route.single) singleBusy = false;
      }
      // this one failed: the other of the pair goes on; alone, the next one at once
      running.delete(me);
      lastErr = failed;
      if (settled || running.size) return;
      clearTimeout(hedge);
      if (signal?.aborted) return finish(aborted());
      start();
    }

    function start() {
      const route = next();
      if (!route) return giveUp();
      ask(route).catch(finish);
      // at most one extra ask per message
      if (!hedged) {
        hedge = setTimeout(() => {
          if (settled || winner || signal?.aborted) return;
          // (the quick one now and then hangs: asked again it answers at once, sooner than one that thinks)
          const second = route.quick && usable(route) && blockrunRoom() ? route : next(true);
          if (!second) return;
          hedged = true;
          log?.(`free: ${route.model} is slow to start, asking ${second.model} too`);
          ask(second).catch(finish);
        }, !route.big || weight === LIGHT ? HEDGE_MS : weight === HEAVY || counts ? HEDGE_HEAVY_MS : HEDGE_THINK_MS);
      }
    }

    signal?.addEventListener('abort', onAbort, { once: true });
    start();
  });
}

// OpenAI-style server-sent events; thinking (reasoning_content) is left out, and so is a <think> block
// a model writes inline.
async function readStream(res, onDelta) {
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let thinking = false;
  const emit = (raw) => {
    let piece = raw;
    if (!text && !thinking && /^\s*<think>/.test(piece)) { thinking = true; piece = piece.replace(/^\s*<think>/, ''); }
    if (thinking) {
      const end = piece.indexOf('</think>');
      if (end < 0) return;
      thinking = false;
      piece = piece.slice(end + 8);
    }
    if (!text) piece = piece.replace(/^\s+/, '');
    if (!piece) return;
    text += piece;
    onDelta(piece);
  };
  for await (const chunk of res.body) {
    buffer += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return text;
      let msg;
      try { msg = JSON.parse(data); } catch { continue; }
      if (msg.error) throw new Error(msg.error.message || msg.error);
      const piece = msg.choices?.[0]?.delta?.content || '';
      if (piece) emit(piece);
    }
  }
  return text;
}
