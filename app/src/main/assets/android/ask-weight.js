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

// counting days or working out a date («¿cuántos días faltan para…?»): short, but the small quick AIs get it wrong
const DATES = new RegExp([
  'cu[aá]nt[oa]s\\s+(?:d[ií]as|semanas|meses|horas|a[nñ]os)', '(?:qu[eé]|cu[aá]l)\\s+(?:es\\s+la\\s+)?(?:d[ií]a|fecha)', 'cu[aá]nto\\s+(?:falta|tiempo)', 'dentro de \\d+ d[ií]as',
  'how many\\s+(?:days|weeks|months|hours|years)', 'how long\\s+(?:until|till|since)', '(?:what|which)\\s+(?:day|date)', '(?:days|weeks|months) (?:until|till|left|between|from now)',
  'combien de\\s+(?:jours|semaines|mois|temps|heures)', "combien d['’](?:heures|ann[eé]es)", 'quel(?:le)?\\s+(?:jour|date)',
  'quant[oa]s\\s+(?:dias|semanas|meses|horas|anos)', 'que\\s+dia', 'quanto\\s+(?:falta|tempo)',
  'сколько\\s+(?:осталось|дн|недел|месяц|час|лет|времени)', 'как(?:ой|ого)\\s+(?:день|дня|числ)', 'какое\\s+число',
  '(?:bao nhiêu|mấy)\\s+(?:ngày|tuần|tháng|năm|giờ)', 'còn bao lâu', 'ngày (?:mấy|nào|bao nhiêu)', 'thứ mấy',
  '何日|何曜日|何週間|何か月|何ヶ月|何時間|あと何|いつまで',
  'wie\\s*viele\\s+(?:tage|wochen|monate|stunden|jahre)', 'wie lange', 'welche[rs]?\\s+(?:tag|datum|wochentag)', 'wievielte',
  'quant[ie]\\s+(?:giorni|settimane|mesi|ore|anni)', 'che\\s+(?:giorno|data)', 'quanto\\s+manca',
].join('|'), 'iu');
export const asksDates = (messages) => DATES.test(asked(lastAsk(messages)));

export function askWeight(messages) {
  const text = asked(lastAsk(messages).trim()).trim();
  if (!text) return LIGHT;
  if (/^\[Adjunto /.test(text)) return HEAVY; // a file to read, all of it
  const words = text.split(/\s+/).length;
  const steps = (text.match(/\?|\n\s*(?:\d+[.)]|[-*])/g) || []).length;
  if (words > 180 || text.length > 1200 || (HEAVYWORDS.test(text) && words > 8) || steps >= 4) return HEAVY;
  if (words > 28 || (THINKING.test(text) || DATES.test(text)) || steps >= 2) return THINK;
  return LIGHT;
}
