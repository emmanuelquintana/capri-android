// «IA gratis» (1.16.2): several free, keyless AIs that take turns, instead of one that makes her wait.
//
// Until 1.16.1 the free AI was Pollinations alone: one reply every 45 s per network, held up to 45 s
// before the first word, and in December 2026 it turned down every model by name ("Invalid model or
// alias"), so she only ever said "la IA gratis está muy ocupada". Measured from CI (tools/ci/free-ai-probe.sh):
// - BlockRun's free models: first word in 1-3 s, 10 asks a minute per network (429 "Retry after Ns"),
//   a busy model is answered by another of its free ones, and its omni model sees pictures.
// - LLM7 without a key: a token allowance per network (429 "retry in N seconds"); gemma4 sees.
// - Pollinations: last, one ask at a time, in case it comes back.
// A service that says "wait" rests for as long as it says; a model that's gone rests an hour; the next
// one answers at once. Shared by Android, iOS (same page) and PC (web/android/free-ai.js).

// her one «model» to the rest of the app (her config, menus): which AI answers is chosen here
import { askWeight, LIGHT } from './ask-weight.js'; // (1.16.6) a quick chat goes to the quickest AI, a question that needs thought to the biggest

export const FREE_MODEL = 'capri-gratis';

// the way to the first one, opened while you type (host.js warmLink)
export const FREE_WARM_URL = 'https://blockrun.ai/api/v1/models';

const ROUTES = [
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3.5-bolt' },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3.5-lightning' },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3-super-120b', big: true },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'poolside/laguna-xs-2.1' },
  { host: 'blockrun', url: 'https://blockrun.ai/api/v1', model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', sees: true },
  { host: 'llm7', url: 'https://api.llm7.io/v1', key: 'unused', model: 'gpt-oss:20b', big: true },
  { host: 'llm7', url: 'https://api.llm7.io/v1', key: 'unused', model: 'gemma4:31b', sees: true, big: true },
  { host: 'llm7', url: 'https://api.llm7.io/v1', key: 'unused', model: 'mistral-Nemo-Instruct-2407' },
  { host: 'pollinations', url: 'https://text.pollinations.ai/openai', model: 'openai-fast', single: true },
];

const FIRST_WORD_MS = 7000; // no first word by then: the next one (1.16.6: 12 → 7 s, they say it in 0.3-3 s; BlockRun's slowest seen: 8 s)
const FIRST_WORD_BIG_MS = 12000; // a big model thinking over a harder question
const FIRST_WORD_LAST_MS = 30000; // the last one left gets longer
const MAX_TRIES = 5;
const WAIT_OUT_MS = 30000; // every one resting, but one is back within this: she waits for it instead of giving up

const resting = new Map(); // host or host|model -> until (ms)
const restingNow = (k) => (resting.get(k) || 0) > Date.now();
const usable = (r) => !restingNow(r.host) && !restingNow(`${r.host}|${r.model}`);
let singleBusy = false; // Pollinations takes one ask at a time per network
const speed = new Map(); // host|model -> ms to first word, averaged (the quickest lately goes first)

const hasPicture = (messages) => messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p?.type === 'image_url'));

// whether something here can look at a picture right now (her «ver mi pantalla»)
export const freeSees = () => ROUTES.some((r) => r.sees && usable(r));
// until when every route is resting (0: one can answer now)
export function freeRestingUntil(picture = false) {
  const routes = ROUTES.filter((r) => !picture || r.sees);
  if (routes.some(usable)) return 0;
  return Math.min(...routes.map((r) => Math.max(resting.get(r.host) || 0, resting.get(`${r.host}|${r.model}`) || 0)));
}

function order(picture, weight = LIGHT) {
  const list = ROUTES.filter((r) => (!picture || r.sees) && usable(r) && !(r.single && singleBusy));
  // within a service, the quickest lately first; services keep their order
  const rank = new Map(ROUTES.map((r, i) => [r, i]));
  const ms = (r) => speed.get(`${r.host}|${r.model}`) ?? 4000;
  // (1.16.6) a question that needs thought: the big models of a service first; a quick chat: the quickest
  return list.sort((a, b) => (a.host === b.host
    ? (weight > LIGHT ? (b.big ? 1 : 0) - (a.big ? 1 : 0) : 0) || ms(a) - ms(b) || rank.get(a) - rank.get(b)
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
  try {
    return await turns(fetch, messages, onDelta, signal, log);
  } catch (err) {
    // (a chatty minute: BlockRun takes 10 asks a minute per network) every one rests, but one is back in
    // a few seconds: she waits for it, once, instead of saying she's busy
    const until = freeRestingUntil(hasPicture(messages));
    if (signal?.aborted || err.started || !until || until - Date.now() > (hasPicture(messages) ? 2 * WAIT_OUT_MS : WAIT_OUT_MS)) throw err; // (a look may wait a minute)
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
const HEDGE_BIG_MS = 5000; // (a big model thinking over a harder question gets longer before that)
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
  const weight = askWeight(messages);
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
    const next = (extra = false) => (tried.length >= MAX_TRIES ? null : order(picture, weight).find((r) => !tried.includes(r)
      && !(extra && (r.single || (r.host === 'blockrun' && !blockrunRoom())))));
    const giveUp = () => finish(lastErr || Object.assign(new Error(picture ? 'no free AI can see right now' : 'every free AI is busy'), { code: picture ? 'novision' : 'busy' }));

    async function ask(route) {
      tried.push(route);
      const left = order(picture, weight).filter((r) => !tried.includes(r)).length;
      const me = { route, inner: new AbortController(), at: Date.now(), lost: false, started: false, stuck: false, timer: null };
      running.add(me);
      me.timer = setTimeout(() => { if (!me.started) { me.stuck = true; me.inner.abort(); } }, left ? (route.big && weight > LIGHT ? FIRST_WORD_BIG_MS : FIRST_WORD_MS) : FIRST_WORD_LAST_MS);
      if (route.single) singleBusy = true;
      if (route.host === 'blockrun') blockrunAsks.push(Date.now());
      let failed = null;
      try {
        const res = await fetch(`${route.url}/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(route.key && { authorization: `Bearer ${route.key}` }) },
          body: JSON.stringify({ model: route.model, messages, stream: true, max_tokens: 1500 }),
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
          const text = await readStream(res, (piece) => {
            if (me.lost || signal?.aborted || (winner && winner !== me)) return;
            if (!winner) {
              winner = me;
              me.started = true;
              clearTimeout(hedge);
              heard(route, Date.now() - me.at);
              for (const other of [...running]) if (other !== me) drop(other);
            }
            onDelta(piece);
          });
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
          const second = next(true);
          if (!second) return;
          hedged = true;
          log?.(`free: ${route.model} is slow to start, asking ${second.model} too`);
          ask(second).catch(finish);
        }, route.big && weight > LIGHT ? HEDGE_BIG_MS : HEDGE_MS);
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
