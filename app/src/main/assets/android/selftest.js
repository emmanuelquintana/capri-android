// «¿Probamos tu configuración?» (1.17.0): the real tests, one after another, and her report. What each one costs:
//   microphone  3 s of listening (nothing leaves the phone)
//   her ears    nothing: what Doctor.kt / ears.rs already know
//   AI          your own key: one request of «Reply with OK only.»; the free AI (one answer per 45 s per IP): none, only its model list
//   Fish        your own key: one word («Hola.»); no key: none
// The words are in selftest-core.js. Started by «Capri, prueba mi configuración» (selfcheck.js), the app's button (Android:
// "selftest:run" → "selftest:result", Doctor.kt) or the PC app's patch (desktop/host.js).

import { call } from './native.js';
import { look } from './selfcheck.js';
import { problemText } from './selfcheck-core.js';
import { micState, aiState, fishState, report } from './selftest-core.js';

export { offer } from './selftest-core.js';

// the problems selfcheck.js finds that belong to her ears (the microphone itself is the first test)
const EARS = ['model', 'ears', 'busy'];
const AI = { ai_key: 'key', ai_quota: 'quota', ai_down: 'down', offline: 'offline' };

let running = null;

/** { ok, bad, lines, line } for the report; [step] is told which test starts ('mic', 'ears', 'ai', 'fish'). */
export function runTests(lang, step = () => {}) {
  if (!running) running = go(lang, step).finally(() => { running = null; });
  return running;
}

async function go(lang, step) {
  const host = window.host;
  const results = [];

  step('mic');
  const rec = await host?.hearRecord?.(3, 'mic').catch(() => null);
  results.push({ id: 'mic', key: `mic.${micState(rec)}` });

  step('ears');
  const list = await look().catch(() => []);
  const ears = list.find((p) => EARS.includes(p.id));
  results.push(ears ? { id: 'ears', key: 'ears.off', extra: problemText(lang, ears.id) } : { id: 'ears', key: 'ears.ok' });

  step('ai');
  const status = await host?.chatStatus?.().catch(() => null);
  const free = status?.provider === 'pollinations';
  const found = list.find((p) => AI[p.id]);
  let ai = found ? AI[found.id] : null;
  let error = '';
  if (!ai && status?.ok && !free) {
    // your own key: one tiny real request, nothing kept
    const res = await host?.chatSend?.({ id: `selftest-${Date.now()}`, messages: [{ role: 'user', content: 'Reply with OK only.' }], background: true }).catch((err) => ({ ok: false, error: err?.message }));
    ai = res?.ok ? 'ok' : res?.code === 'busy' ? 'ok' : aiState(res);
    if (!res?.ok && ai === 'down') error = String(res?.error || '').slice(0, 140);
  }
  if (!ai) ai = status?.ok ? (free ? 'free' : 'ok') : aiState(status);
  results.push({ id: 'ai', key: `ai.${ai}`, ...(error && { extra: error }) });

  step('fish');
  const fish = fishState((await fishTest().catch(() => ({ state: 'net' })))?.state);
  results.push({ id: 'fish', key: `fish.${fish}` });

  return report(lang, results);
}

// your key, tried with one word: the phone through Doctor.kt, the PC through fish.rs
const fishTest = () => call(window.capriDesktop ? 'fish:test' : 'doctor:fish');
