// "¿Llamo a mamá?" (1.17.0): a call is something that leaves your phone, so before she dials she asks and waits for your
// "sí" (90 s). "No", "cancela", "para" or "stop" end it. Any other sentence clears it and goes on as usual. Off in
// Ajustes personales (localStorage capri.confirmCalls = '0'); the PC has no phone, so it never asks there.
import { yesNo } from './phone-act-core.js';

const T = {
  es: { yes: 'Va.', ask: '¿Llamo a {who}?', no: 'Listo, no llamo.', stop: ['para', 'detente', 'alto', 'basta'] },
  en: { yes: 'On it.', ask: 'Should I call {who}?', no: "Okay, I won't call.", stop: ['stop', 'halt', 'wait'] },
  fr: { yes: 'Je m’en occupe.', ask: 'J’appelle {who} ?', no: 'D’accord, je n’appelle pas.', stop: ['stop', 'arrête', 'attends'] },
  pt: { yes: 'Já vai.', ask: 'Ligo para {who}?', no: 'Certo, não ligo.', stop: ['para', 'pare', 'espera'] },
  ru: { yes: 'Звоню.', ask: 'Позвонить {who}?', no: 'Хорошо, не звоню.', stop: ['стоп', 'хватит', 'подожди'] },
  vi: { yes: 'Gọi ngay.', ask: 'Mình gọi cho {who} nhé?', no: 'Ok, mình không gọi.', stop: ['dừng', 'dừng lại', 'khoan'] },
  ja: { yes: 'かけるね。', ask: '{who}に電話する？', no: 'わかった、かけないよ。', stop: ['ストップ', 'やめて', '待って'] },
  de: { yes: 'Mach ich.', ask: 'Soll ich {who} anrufen?', no: 'Okay, ich rufe nicht an.', stop: ['stopp', 'halt', 'warte'] },
  it: { yes: 'Subito.', ask: 'Chiamo {who}?', no: 'Ok, non chiamo.', stop: ['ferma', 'fermati', 'stop', 'aspetta'] },
};
let pending = null;

function deliver(line, face) {
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 8000 });
}

export const confirmCallsOn = () => {
  try { return !window.capriDesktop && localStorage.getItem('capri.confirmCalls') !== '0'; } catch { return !window.capriDesktop; }
};

/** She asks first: her question, and what to do on "sí". [go] dials; it returns her line. */
export function holdCall(who, lang, go) {
  pending = { go, until: Date.now() + 90_000 };
  return (T[lang] || T.en).ask.replace('{who}', who);
}

/** After her question: { line, face } for a yes (the call) or a no / stop; null when this is not an answer (and it clears the call). */
export function confirmCall(said, lang) {
  if (!pending) return null;
  const waiting = pending;
  pending = null;
  if (Date.now() > waiting.until) return null;
  const t = T[lang] || T.en;
  const word = String(said || '').toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^capri /, '');
  if (t.stop.includes(word)) return { line: t.no, face: 'aside' };
  const answer = yesNo(said);
  if (answer === 'yes') {
    // the dial can take a moment (contacts): her line comes when it has an answer, like phone-act.js
    Promise.resolve(waiting.go()).then((r) => r && deliver(r.line, r.face)).catch(() => {});
    return { line: t.yes, face: 'smug' };
  }
  if (answer === 'no') return { line: t.no, face: 'aside' };
  return null;
}
