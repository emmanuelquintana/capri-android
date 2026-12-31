// «¿Por qué va lenta mi compu?» (1.17.0): the words are in slow-core.js. Everything is read on the device (pc:do info); nothing is sent anywhere,
// and nothing is closed here: closing a program is its own order, and it asks first.
import { call } from './native.js';
import { SLOW_ASK, slowLine } from './slow-core.js';

function deliver(line, face) {
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 14000 });
}

const got = (what) => call('pc:do', { action: 'info', what }).catch(() => null);

/** Her answer to a «¿por qué va lenta…?» sentence ({ line, face } now, the readings after), or null when it is not one. */
export function slowAsk(said, lang) {
  if (!SLOW_ASK.test(String(said || '')) || String(said).split(/\s+/).length > 14) return null;
  Promise.all([got('processes'), got('ram'), got('disk'), got('battery')]).then(([p, ram, disk, bat]) => {
    const d = {
      cpu: Array.isArray(p?.cpu) ? p.cpu : [],
      mem: Array.isArray(p?.mem) ? p.mem : [],
      ram: typeof ram?.total === 'number' ? { used: ram.used, total: ram.total } : null,
      disk: typeof disk?.total === 'number' ? { free: disk.free, total: disk.total } : null,
      battery: typeof bat?.percent === 'number' ? { percent: bat.percent, charging: bat.charging === true } : null,
    };
    deliver(slowLine(lang, d), 'smug');
  }).catch(() => deliver(slowLine(lang, null), 'aside'));
  return { line: { es: 'Déjame mirar cómo va…', en: 'Let me check how it is going…', fr: 'Je regarde comment ça va…', pt: 'Deixa eu ver como está…', ru: 'Сейчас посмотрю…', vi: 'Để mình xem nhé…', ja: '見てみるね…', de: 'Ich schaue kurz nach…', it: 'Controllo come va…' }[lang] || 'Let me check…', face: 'look' };
}
