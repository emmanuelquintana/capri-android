// Conversación seguida (1.18): after she answers a request you made by voice, her ears stay open for your next words
// without her name (FollowUp.kt, Ears.kt). While that window is open, a faint «Te sigo escuchando» pill says so.
// It is never in the chat, never said aloud, and nothing here is sent or kept. Its look is the call pill's (callmode.js).

import { on } from './native.js';

const LOCALES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };
const WORD = {
  es: 'Te sigo escuchando', en: 'Still listening', fr: 'Je continue d’écouter', pt: 'Ainda te escuto',
  ru: 'Слушаю тебя', vi: 'Vẫn đang nghe bạn', ja: '聞いています', de: 'Ich höre noch zu', it: 'Ti ascolto ancora',
};

export function followUp({ lang }) {
  const L = () => (LOCALES[lang()] ? lang() : 'en');
  let timer = 0;

  const pill = document.createElement('div');
  pill.className = 'capri-followup';
  pill.hidden = true;
  pill.setAttribute('aria-live', 'off');
  pill.innerHTML = '<span class="dot"></span><b></b>';
  document.body.append(pill);
  const label = pill.querySelector('b');

  const hide = () => {
    clearTimeout(timer);
    timer = 0;
    pill.hidden = true;
  };

  // the window: on for ms (Ears.kt tells the end too; the timer is only a safety for a page that missed it)
  on('followup:window', ({ on: open, ms } = {}) => {
    if (!open) return hide();
    label.textContent = WORD[L()] || WORD.en;
    pill.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(hide, Math.max(1000, Number(ms) || 0) + 500);
  });

  return {
    get open() { return !pill.hidden; },
    hide,
  };
}
