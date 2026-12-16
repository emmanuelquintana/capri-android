// Your chat history with her (1.10.0): "un historial de chat, accesible en la app, para ver qué le
// has dicho a Capri y qué te respondió". Each answer of hers, with what you said before it, is kept on
// this phone only (ChatLog.kt, a file in the app's own storage), and the app shows it
// (Tú › Historial de chat), where it can be emptied too. Nothing of it leaves the phone.

import { send } from './native.js';

export function chatLog() {
  const chat = window.dev?.chat;
  if (!chat?.remember) return;
  const remember = chat.remember.bind(chat);
  chat.remember = function (message, ...rest) {
    const out = remember(message, ...rest);
    try {
      if (message?.role === 'assistant' && typeof message.content === 'string') {
        const before = [...this.history].reverse().find((m, i) => i > 0 && m.role === 'user');
        // (1.16.x) long messages and long answers (code, a file's text) are kept up to 20 000 characters each
        const q = String(before?.content || '').replace(/\n\n\(Note for you, never repeat it:[\s\S]*$/, '').slice(0, 20000);
        send('chatlog:add', { q, a: message.content.slice(0, 20000), at: Date.now(), c: window.capriConv });
      }
    } catch {}
    return out;
  };
}
