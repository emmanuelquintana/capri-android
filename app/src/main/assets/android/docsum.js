// «Resume el último PDF que bajé» (1.17.0, PC): finds the newest matching document in your folders (pc.rs files:search), reads it on the PC
// (pc.rs files:readPath, only your own folders and only text documents) and asks her AI for the summary. She says it first: the text goes to
// your AI only for this. The words are in docsum-core.js.
import { call } from './native.js';
import { askedDoc, lines, fill, prompt } from './docsum-core.js';

function deliver(line, face) {
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 30000 });
}

let busy = false;

async function run(want, lang) {
  const l = lines(lang);
  try {
    const found = await call('files:search', { query: want.query, exts: want.exts });
    const file = Array.isArray(found) ? found[0] : null;
    if (!file) return deliver(l.none, 'aside');
    deliver(fill(l.say, file.name), 'look');
    const doc = await call('files:readPath', { path: file.path }).catch(() => null);
    if (!doc?.text) return deliver(fill(l.fail, file.name), 'aside');
    const res = await window.host.chatSend({ id: Date.now(), background: true, messages: prompt(lang, file.name, doc.text) }).catch(() => null);
    if (!res?.ok || !String(res.text || '').trim()) return deliver(l.ai, 'aside');
    deliver(`${fill(l.head, file.name)}\n${String(res.text).trim()}`, 'smug');
  } finally {
    busy = false;
  }
}

/** Her answer to «resume el último PDF…» ({ line, face } now, the summary after), or null when it is not one. PC only (no file search on the phone). */
export function docAsk(said, lang) {
  if (!window.capriDesktop) return null;
  const want = askedDoc(said);
  if (!want) return null;
  if (busy) return null;
  busy = true;
  run(want, lang);
  return { line: { es: 'Busco el documento…', en: 'Looking for the document…', fr: 'Je cherche le document…', pt: 'Procurando o documento…', ru: 'Ищу документ…', vi: 'Đang tìm tài liệu…', ja: 'ファイルを探すね…', de: 'Ich suche das Dokument…', it: 'Cerco il documento…' }[lang] || 'Looking for the document…', face: 'look' };
}
