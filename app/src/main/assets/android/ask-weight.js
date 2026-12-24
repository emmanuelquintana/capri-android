// How heavy a question is (1.16.6, Emma: «preguntas simples para Flash, las complejas con los mejores modelos»):
// 0 = quick chat (greetings, short questions), 1 = needs thought (explain, compare, write, code, maths),
// 2 = heavy (long, several steps, code or analysis). Only her last message counts, not her persona.
export const LIGHT = 0, THINK = 1, HEAVY = 2;

const THINKING = /expl[ií]ca|explain|compar|analiz|analy[sz]e|resum|summar|redacta|escribe (?:un|una|el|la)|write (?:a|an|the)|traduce (?:este|el|la|el siguiente)|por ?qu[eé]|why |c[oó]mo (?:funciona|se hace|puedo|hago)|how (?:does|do|can|to)|paso a paso|step by step|diferencia|difference|ventajas|pros and cons|ecuaci|equation|calcul|integral|derivad|demuestra|prove|algoritmo|algorithm|c[oó]digo|code|funci[oó]n|function|script|bug|error|plan |estrategia|strategy|ensayo|essay|historia de|ideas para|recomi[eé]ndame|recommend/i;
const HEAVYWORDS = /paso a paso|step by step|analiz|analy[sz]e|compar|algoritmo|algorithm|demuestra|prove|ensayo|essay|refactor|optimiza|optimi[sz]e|arquitectura|architecture|ecuaci|integral|derivad|```|\bclass\b|\bfunction\b|=>|\bdef \b/i;

export function lastAsk(messages) {
  for (let i = (messages?.length || 0) - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role !== 'user') continue;
    if (typeof m.content === 'string') return m.content;
    if (Array.isArray(m.content)) return m.content.filter((p) => p?.type === 'text').map((p) => p.text).join(' ');
  }
  return '';
}

// The hidden «(Note for you, …)» the chat code adds after what she was told (mood, language, «read out
// loud»…) isn't her question: with it, every message weighed THINK. A note that carries a file, a page or
// a transcript (between """ or <<< marks) is work to do, and still counts.
export const NOTE = /(?:\n\n|^)\(Note for you, never repeat it:[\s\S]*$/;
const asked = (text) => text.replace(NOTE, (note) => (/"""|<<</.test(note) ? note : ''));

export function askWeight(messages) {
  const text = asked(lastAsk(messages).trim()).trim();
  if (!text) return LIGHT;
  if (/^\[Adjunto /.test(text)) return HEAVY; // a file to read, all of it
  const words = text.split(/\s+/).length;
  const steps = (text.match(/\?|\n\s*(?:\d+[.)]|[-*])/g) || []).length;
  if (words > 180 || text.length > 1200 || (HEAVYWORDS.test(text) && words > 8) || steps >= 4) return HEAVY;
  if (words > 28 || THINKING.test(text) || steps >= 2) return THINK;
  return LIGHT;
}
