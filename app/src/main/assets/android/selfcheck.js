// «Capri, revísate» (1.17.0): her microphone, ears, permissions, volume, internet and AI, looked at and said in plain words,
// with ONE fix at a time that waits for your «sí» (90 s). Voice, her chat bubble and the app's Chat tab all come through
// selfAsk(); the words and the order of the checks are in selfcheck-core.js, what is seen on the phone is Doctor.kt.

import { call, send, on } from './native.js';
import { yesNo } from './phone-act-core.js';
import { SELF_ASK, TEST_ASK, problems, compose, fixLine, kindOf } from './selfcheck-core.js';
import { runTests } from './selftest.js';
import { LANGS } from './selftest-core.js';

export { SELF_ASK, TEST_ASK } from './selfcheck-core.js';

let pending = null; // { fix, until }

/** What is wrong right now: [{ id, fix }]. Each part she cannot look at is simply not counted against her. */
export async function look() {
  const [facts, ai] = await Promise.all([
    factsNow(),
    Promise.race([window.host?.chatStatus?.() ?? null, new Promise((r) => setTimeout(() => r({ ok: false, error: 'timeout' }), 12000))]).catch(() => null),
  ]);
  const list = problems(facts || {}, ai);
  // the PC can't open the system's pages for her: what only a system page fixes is said, not offered
  if (window.capriDesktop) for (const p of list) if (p.fix !== 'voice_on' && p.fix !== 'ai_free') p.fix = '';
  return list;
}

// what she sees in herself: the phone through Doctor.kt; the PC through her ears (ears.rs) and the network
const EARS_OK = ['listening', 'silent', 'locked', 'paused', 'nomic', 'heard', 'speaking', ''];
async function factsNow() {
  if (!window.capriDesktop) return call('doctor:facts').catch(() => ({}));
  const e = await call('ears:state').catch(() => null);
  const facts = { online: navigator.onLine !== false };
  if (e?.on) {
    if (e.status === 'nomic') facts.noDevice = true;
    else if (e.ready === false && !e.busy) facts.noModel = true;
    else if (e.status === 'silent') facts.silent = true;
    else if (!EARS_OK.includes(String(e.status)) && !e.busy) facts.ears = 'error:' + e.status;
  }
  return facts;
}

export async function run(fix) {
  if (fix === 'ai_free') {
    const res = await window.host?.useProvider?.({ provider: 'pollinations' }).catch(() => null);
    return Boolean(res?.ok);
  }
  if (window.capriDesktop) return Boolean(fix === 'voice_on' && window.capriEarsOn?.());
  return Boolean(await call('doctor:fix', { id: fix }).catch(() => false));
}

async function report(lang, prefix = '') {
  const list = await look();
  const { line, offer } = compose(lang, list);
  pending = offer ? { fix: offer.fix, until: Date.now() + 90_000 } : null;
  return { line: prefix ? `${prefix} ${line}` : line, face: list.length ? 'aside' : 'smug' };
}

/** Her answer ({ line, face }) to «revísate», or to your «sí» / «no» after her offer; null when it is neither. */
export async function selfAsk(text, lang) {
  const said = String(text || '').trim();
  if (!said) return null;
  const waiting = pending;
  if (waiting) {
    pending = null; // any other sentence clears it
    if (Date.now() <= waiting.until) {
      const answer = yesNo(said);
      if (answer === 'no') return { line: fixLine(lang, 'no'), face: 'aside' };
      if (answer === 'yes') {
        const ok = await run(waiting.fix);
        if (!ok) return { line: fixLine(lang, 'failed'), face: 'aside' };
        // a fix she did herself: she looks again, and offers the next thing if there is one; a screen she opened: you come back
        if (kindOf(waiting.fix) === 'opens') return { line: fixLine(lang, 'opened'), face: 'smug' };
        return report(lang, fixLine(lang, 'did'));
      }
    }
  }
  // «prueba mi configuración»: the real tests (microphone, AI, Fish), then her report
  if (said.split(/\s+/).length <= 8 && TEST_ASK.test(said)) {
    const done = await runTests(lang);
    return { line: done.line, face: done.ok ? 'smug' : 'aside' };
  }
  if (said.split(/\s+/).length <= 8 && SELF_ASK.test(said)) return report(lang);
  return null;
}

// the app's «Probar» (Android: MainActivity's popup; the PC app does it through a patch in desktop/host.js): the tests run here
// and the report goes back as «selftest:result»
on('selftest:run', async (msg = {}) => {
  const lang = LANGS.includes(msg?.lang) ? msg.lang : LANGS.includes(window.dev?.brain?.lang) ? window.dev.brain.lang : 'en';
  const done = await runTests(lang).catch((err) => ({ ok: false, bad: 1, lines: [], line: String(err?.message || err) }));
  send('selftest:result', done);
});
