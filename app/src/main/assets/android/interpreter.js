// Modo intérprete (1.18): see interpreter-core.js. She listens in the language of the turn (Kotlin: interp:lang opens her ears
// in that language), translates what was heard with her AI, says it out loud and shows it as text, then the turn passes.
// Nothing is saved: no chat, no memory. Returns `dev.interp` (listen.js calls `heard` first, before every other command).

import { send, call } from './native.js';
import * as K from './interpreter-core.js';
import { lockedLine } from './lock.js';

export function interpreter({ lang }) {
  let st = K.idle();
  let timer = 0;
  const ui = () => (K.LANGUAGES.some((l) => l.code === lang()) ? lang() : 'en');

  // her line: her panel and her voice (the translation is said in its own language, the same way)
  const say = (text, face, quote, locale) => {
    if (!text) return;
    window.dev?.panel?.say({ kind: 'info', face, line: text, quote: quote || '', hold: Math.max(5000, text.length * 55) });
    send('voice:say', { id: `interp-${Date.now()}`, kind: 'answer', text, lang: locale });
  };

  // one step's result: the mic's language, her lines, the translation, and the one-second tick while on
  function apply(out) {
    st = out.state;
    if (out.listenTag !== undefined) {
      const tag = out.listenTag;
      call('interp:lang', { tag })
        .then((ok) => { if (tag && ok === false && st.phase === 'on') apply(K.next(st, { type: 'noears', lang: ui() }, Date.now())); })
        .catch(() => {});
    }
    if (out.say) say(out.say, out.face || 'smug', '', K.localeFor(ui()));
    if (out.translation) say(out.translation.text, 'smug', out.translation.quote, out.translation.toLocale);
    const on = st.phase !== 'idle';
    if (on && !timer) timer = setInterval(() => apply(K.next(st, { type: 'tick' }, Date.now())), 1000);
    if (!on && timer) { clearInterval(timer); timer = 0; }
  }

  // her AI translates it (background, like docsum.js); the answer comes back as 'translated'. Nothing is kept.
  async function translate(req) {
    const res = await Promise.resolve()
      .then(() => window.host.chatSend({ id: Date.now(), background: true, messages: K.prompt(req.from, req.to, req.text) }))
      .catch(() => null);
    apply(K.next(st, { type: 'translated', ok: Boolean(res?.ok), text: res?.text || '' }, Date.now()));
  }

  return {
    get on() { return st.phase !== 'idle'; },
    /** listen.js: what you said. true when she took it (a start, a command, or speech while on), else false (nothing changes). */
    async heard(text, lg = 'en') {
      const said = String(text ?? '').trim();
      if (!said && st.phase === 'idle') return false;
      const out = K.next(st, { type: 'heard', text: said, lang: lg || ui(), locked: Boolean(lockedLine()) }, Date.now());
      apply(out);
      if (out.translate) translate(out.translate);
      return out.taken;
    },
  };
}
