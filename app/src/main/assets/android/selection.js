// «Texto seleccionado» (1.17.0): the shortcut (PC, selection.rs) or the select-text menu (phone, ProcessTextActivity.kt) hands her the text on the
// channel «selection:text». She shows it and asks what to do; her AI sees it only after you pick a button. The words are in selection-core.js.
import { on } from './native.js';
import { KINDS, labels, intro, prompt } from './selection-core.js';

let busy = false;
const langOf = () => { const l = window.dev?.brain?.lang; return typeof l === 'string' ? l : 'en'; };

function say(line, face, actions = [], onAction = null, hold = 30000) {
  window.dev?.panel?.say({ kind: 'info', face, line, hold, actions, onAction });
}

async function ask(kind, text, lang) {
  const l = labels(lang);
  say(l.wait, 'look', [], null, 8000);
  const res = await window.host?.chatSend?.({ id: Date.now(), background: true, messages: prompt(kind, lang, text) }).catch(() => null);
  const out = String(res?.text || '').trim();
  if (!res?.ok || !out) return say(l.fail, 'aside');
  say(out, 'smug', [{ id: 'copy', label: l.copy, primary: true }, { id: 'done', label: l.done }], async (id) => {
    if (id !== 'copy') return;
    let ok = false;
    try { await navigator.clipboard.writeText(out); ok = true; } catch { /* the page can't write it: she says so below */ }
    say(ok ? l.copied : out, ok ? 'smug' : 'aside', [], null, 5000);
  });
}

/** The text arrived: ask what to do with it. */
export function offer(text, lang = langOf()) {
  const l = labels(lang);
  const t = String(text || '').trim();
  if (!t) return say(l.none, 'aside', [], null, 6000);
  if (busy) return;
  say(intro(lang, t), 'look', [
    ...KINDS.map((k, i) => ({ id: k, label: l[k], primary: i === 0 })),
    { id: 'no', label: l.done },
  ], (id) => {
    if (!KINDS.includes(id)) return;
    busy = true;
    ask(id, t, lang).finally(() => { busy = false; });
  });
}

on('selection:text', (p) => offer(p?.text));
