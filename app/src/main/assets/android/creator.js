// «Ideas para videos» (1.18): «Capri, dame ideas para un video de Minecraft», «hazme un guion de 1 minuto», «un título y una
// descripción para mi video». She asks YOUR AI (the one you already use) with the profile of your channel («mi canal es de…»,
// «mi estilo es…», «mis últimos títulos son…») so the words come out like yours. The profile stays on this device
// (localStorage «capri.creator») and goes to your AI only inside that request; the text is also saved in Descargas/Capri.
// The rules and the words are in creator-core.js.
//   creatorMode({ lang }) → { ask(said) }   registered as window.dev.creator (host.js)

import { call } from './native.js';
import * as K from './creator-core.js';

const KEY = 'capri.creator';
let busy = false;

function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}
function save(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* full or blocked: it just isn't kept */ }
}

const b64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

export function creatorMode({ lang, now = () => Date.now() }) {
  const t = () => K.wordsOf(lang());

  async function make(q) {
    const messages = K.buildPrompt(q.kind, q.topic, load(), lang(), q.minutes, q.platform);
    const res = await new Promise((r) => r(window.host.chatSend({ id: now(), background: true, messages }))).catch(() => null);
    const body = res?.ok ? String(res.text || '').trim() : '';
    if (!body) return { text: t().ai, spoken: t().ai };
    let text = `${t().head[q.kind]}${q.topic ? ` · ${q.topic}` : ''}\n${body}`;
    if (K.isEmpty(load())) text += `\n\n${t().note}`;
    // a copy in Descargas/Capri (best effort: an old phone or a full disk just goes without it)
    const file = `capri-${q.kind}-${now()}.txt`;
    const saved = await call('image:save', { name: file, b64: b64(`${text}\n`) }).catch(() => null);
    if (saved?.saved) text += `\n${K.fill(t().saved, { file: saved.file || file })}`;
    return { text, spoken: `${t().head[q.kind]}${q.topic ? ` · ${q.topic}` : ''}.` };
  }

  return {
    /** What she answers to this line: { line, face, later?, say? } or null when it isn't about your videos. */
    ask(said) {
      const q = K.askedCreator(said);
      if (!q) return null;
      if (q.kind === 'profile') {
        const p = K.mergeProfile(load(), q.set);
        save(p);
        const line = q.set.niche !== undefined ? K.fill(t().niche, { v: p.niche }) : q.set.style !== undefined ? K.fill(t().style, { v: p.style }) : K.fill(t().titles, { n: q.set.titles.length });
        return { line, face: 'smug', private: true };
      }
      if (q.kind === 'profile-show') return { line: K.showProfile(load(), lang()), face: 'look', private: true };
      if (q.kind === 'profile-clear') { try { localStorage.removeItem(KEY); } catch { /* ignore */ } return { line: t().cleared, face: 'look', private: true }; }
      if (busy) return null;
      busy = true;
      const job = make(q).finally(() => { busy = false; });
      return { line: t().looking, face: 'look', later: job.then((r) => r.text), say: job.then((r) => r.spoken), private: true };
    },
  };
}
