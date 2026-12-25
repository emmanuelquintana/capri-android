// Moments (1.18): plans you mention in chat ("mañana tengo examen a las 9"). Capri keeps them in memory.json
// (`soon`), says one line about them in her chat when it fits, wishes you luck the day of and asks how it went
// after (initiative.js). The wording and the choices are in moments-core.js (tested with node alone).
// Off with the long memory (Ajustes) and with the Claude provider, the same as memory.js.

import { spot, add, lines } from './moments-core.js';

export function moments({ cfg, readMemory, saveMemory }) {
  const dev = window.dev;
  const chat = dev?.chat;
  if (!chat || typeof chat.personal !== 'function') return undefined;

  const enabled = () => cfg().longMemory !== false && !['claude'].includes(cfg().provider);
  const soon = () => (Array.isArray(readMemory().soon) ? readMemory().soon : []);

  // your own last message (never hers): a plan worth keeping goes on the list. Looked at when her answer is being
  // prepared (chat.personal runs for every answer, typed or out loud, and by then your message is in chat.history).
  let lastSeen = '';
  function scan() {
    const hist = Array.isArray(chat.history) ? chat.history : [];
    let mine = null;
    for (let i = hist.length - 1; i >= 0 && i >= hist.length - 3; i--) {
      if (hist[i]?.role === 'user' && typeof hist[i].content === 'string') { mine = hist[i].content; break; }
    }
    if (!mine || mine === lastSeen) return;
    lastSeen = mine;
    const m = spot(mine, Date.now());
    if (m && !soon().some((x) => x.key === m.key && x.at === m.at)) saveMemory({ soon: add(soon(), m) });
  }

  // what is coming up, for her answers: one line, only when there is something
  const personal = chat.personal.bind(chat);
  chat.personal = () => {
    const out = personal();
    if (!enabled()) return out;
    try {
      scan();
      const list = lines(soon(), Date.now());
      if (list.length && Array.isArray(out)) {
        out.push(`Plans the user told you about (bring one up only if it fits naturally, like a friend who remembers; never push, never list them all, and never ask twice about the same thing):\n${list.map((p) => `- ${p.title} (${p.when})`).join('\n')}`);
      }
    } catch {
      // never breaks the chat
    }
    return out;
  };

  return { list: () => soon() };
}
