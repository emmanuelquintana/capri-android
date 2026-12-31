// «Personas importantes» (1.18, Emma: "avísame solo si escribe mi mamá"): you tell her whose messages to announce, and she
// saves it on the phone (ImportantPeople.kt, SharedPreferences only). The other messages are kept for «qué me perdí».
// vip-core.js reads what you said; this file asks the phone and answers. Nothing is sent anywhere.

import { call } from './native.js';
import { parse, lines, DONE_KINDS } from './vip-core.js';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

export function vipMode({ lang }) {
  const t = () => lines(lang());

  /** Does the change, and returns the line she says (the names said as you said them). */
  async function run(p) {
    const L = t();
    const state = await call('vip:state').catch(() => null);
    if (!state || state.supported === false) return L.nosys;
    const allowed = state.allowed !== false;
    // the setting is saved even without the notification access; she says what is needed then
    const set = (args) => call('vip:set', args).catch(() => null);
    const names = (p.names || []).filter(Boolean);
    const said = (line) => (allowed ? line : L.needsAccess);
    switch (p.kind) {
      case 'list': {
        const now = Array.isArray(state.names) ? state.names : [];
        return now.length ? fill(L.list, { names: now.join(', ') }) : L.listNone;
      }
      case 'off':
        await set({ on: false });
        return L.off;
      case 'only': {
        if (!names.length) return L.empty;
        await set({ on: true, names });
        return said(fill(L.only, { names: names.join(', ') }));
      }
      case 'add': {
        if (!names.length) return L.empty;
        for (const name of names) await set({ on: true, add: name });
        return said(fill(L.add, { names: names.join(', ') }));
      }
      case 'remove': {
        if (!names.length) return L.empty;
        const have = (Array.isArray(state.names) ? state.names : []).map((x) => String(x).toLowerCase());
        if (names.length === 1 && !have.includes(names[0].toLowerCase())) return fill(L.none, { name: names[0] });
        for (const name of names) await set({ remove: name });
        return said(fill(L.remove, { names: names.join(', ') }));
      }
      default:
        return L.nosys;
    }
  }

  return {
    /** "avísame solo si escribe mi mamá" -> { line, face, later } or null; the callers wait for `later` and say that. */
    ask(text) {
      const p = parse(text, lang());
      if (!p) return null;
      return { line: '…', face: DONE_KINDS.has(p.kind) ? 'happy' : 'calm', later: run(p).catch(() => t().nosys) };
    },
  };
}
