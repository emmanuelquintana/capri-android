// Her initiative (1.17): she asks about real things in your life ("¿cómo te fue en el examen?"), once per
// thing, at a fitting moment. The pure part (initiative.js has the rest), tested with node alone
// (tools/tests/initiative-core.test.mjs).
//
// Cheap on purpose: the calendar part is one local sentence with no AI at all; the memory part is ONE small
// question to her AI at most every ~20 hours, and only if a safe note of yours looks like an event.
// Never about health, grief, money or breakups unless YOU bring them up (then it is never her who asks),
// and never to make you feel guilty for being away.

export const LEVELS = ['off', 'low', 'normal', 'high'];
export const DEFAULT_LEVEL = 'low';
// the least time between two of her questions
export const GAP_H = { low: 36, normal: 18, high: 8 };
export const AI_GAP_H = 20; // between two questions to her AI to look for something to ask
export const FROM_HOUR = 10;
export const TO_HOUR = 21;
export const MAX_DONE = 40;

// subjects she never raises first (stems, 9 languages)
export const SENSITIVE = new RegExp([
  // health
  'm[eé]dic', 'doctor', 'doutor', 'dentista', 'hospital', 'enferm', 'c[aá]ncer', '\\bcancer', 'terapi', 'psic[oó]log', 'psycholog', 'psychi', 'psiqui', 'depre', 'ansied', 'anxi', 'suicid', 'diagn', 'medicin', 'medicat', 'pastill', 'embaraz', 'pregnan', 'enceinte', 'gravid', 'cirug', 'surger', 'operaci', 'chirurg', 'tratamiento', 'treatment', 'trauma', 'adicci', 'addict', 'rehab', 'врач', 'больниц', 'болезн', 'депресс', 'bệnh', 'bác sĩ', '病院', '病気', '医者', 'arzt', 'krank', 'ospedale', 'malatt', 'médecin', 'maladie',
  // grief
  'muri[oó]', 'muerte', 'falleci', 'funeral', 'velorio', 'luto', 'duelo', 'died', 'death', 'passed away', 'grief', 'mourning', 'décès', 'deuil', 'enterro', 'morreu', 'faleceu', 'умер', 'смерт', 'похорон', '\\btod\\b', 'gestorben', 'beerdigung', 'morto', 'funerale', 'chết', 'tang lễ', '死', '葬',
  // money
  'deuda', 'debt', 'dinero', 'money', 'pr[eé]stamo', 'loan', 'sueldo', 'salario', 'salary', 'banco', '\\bbank', 'cr[eé]dit', 'impuesto', '\\btax', 'hipoteca', 'mortgage', 'quiebra', 'bankrupt', 'dette', 'argent', 'dívida', 'dinheiro', 'долг', 'деньг', 'кредит', 'schulden', 'geld', 'debito', 'soldi', 'tiền', 'nợ', '借金', 'お金',
  // breakups, family trouble, abuse
  'ruptura', 'rompi', 'termin[oó] con', 'breakup', 'broke up', 'break up', 'divorc', 'separaci', 'separ[oó]', 'infiel', 'cheat', 'rupture', 'quitt[eé]', 'término', 'terminou', 'расста', 'развод', 'trennung', 'scheidung', 'rottura', 'chia tay', '別れ', '離婚', 'abus', 'violaci', 'acoso', 'harass', 'bullying', 'maltrat', 'violence', 'violencia', 'amenaz', 'threat', 'ex novi', 'ex-novi', 'my ex', 'mi ex\\b',
  // legal, secrets
  'demanda', 'lawsuit', 'juicio', 'tribunal', '\\bcourt\\b', 'polic', 'arrest', 'carcel', 'cárcel', 'prison', 'contraseñ', 'password', 'secreto', 'secret',
].join('|'), 'iu');

// the kinds of event whose outcome is worth asking about (titles and notes)
export const EVENT = new RegExp([
  'examen', 'exam\\b', 'exams\\b', 'parcial', 'prueba', 'quiz', 'test\\b', 'entrevista', 'interview', 'entretien', 'présentation', 'presentaci', 'exposici', 'apresenta', 'pitch', 'defensa', 'tesis', 'thesis', 'concierto', 'concert', 'recital', 'audici', 'audition', 'torneo', 'tournament', 'competencia', 'competition', 'compétition', 'campeonato', 'partido', '\\bmatch\\b', 'game day', 'carrera\\b', '\\brace\\b', 'viaje', 'viajar', '\\btrip\\b', 'vacacion', 'vacation', 'holiday', 'vacances', 'viagem', 'fiesta', 'party', 'fête', 'festa', 'boda', 'wedding', 'mariage', 'casamento', 'cumple', 'birthday', 'anniversaire', 'aniversário', 'graduaci', 'graduation', 'formatura', 'mudanza', 'moving', 'déménag', 'mudança', 'primer d[ií]a', 'first day', 'premier jour', 'primeiro dia', 'entrega', 'deadline', 'proyecto', 'project', 'projet', 'projeto', 'estreno', 'premiere', 'convenci', 'convention', 'evento', 'event\\b', 'экзамен', 'собеседован', 'концерт', 'поездк', 'путешеств', 'вечеринк', 'свадьб', 'prüfung', 'vorstellungsgespräch', 'konzert', 'reise', 'esame', 'colloquio', 'concerto', 'viaggio', 'festa', 'kỳ thi', 'phỏng vấn', 'buổi hòa nhạc', 'chuyến đi', 'tiệc', '試験', '面接', 'コンサート', '旅行', '発表', '大会', 'パーティー',
].join('|'), 'iu');

// words that put a note in the future or the recent past ("el viernes", "next week", "mañana")
export const WHEN = new RegExp([
  'ma[ñn]ana', 'tomorrow', 'demain', 'amanh', 'завтра', 'morgen', 'domani', 'ngày mai', '明日', 'hoy', 'today', 'esta semana', 'this week', 'pr[oó]xim', 'next', 'prochain', 'seguinte', 'proxima', 'следующ', 'nächste', 'prossim', 'tới', '来週', '今週',
  'lunes', 'martes', 'mi[eé]rcoles', 'jueves', 'viernes', 's[aá]bado', 'domingo', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  '\\b\\d{1,2}\\s?(?:de|/|-)\\s?\\d{1,2}\\b', 'va a', 'tiene que', 'is going to', 'has an', 'has a', 'will have', 'tiene un', 'tiene una', 'tendrá', 'planea', 'plans to', 'prepara', 'preparing', 'studying for', 'estudia para',
].join('|'), 'iu');

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export const sensitive = (text) => SENSITIVE.test(String(text || ''));
/** The same thing, said again with other words around it, gets the same key. */
export function keyOf(text) {
  const words = norm(text).split(' ').filter((w) => w.length > 3).map((w) => w.slice(0, 5));
  return [...new Set(words)].sort().slice(0, 6).join('-') || norm(text).slice(0, 24);
}

/** Notes of yours that look like something with an outcome, and are safe to ask about. */
export function candidates(facts, done = []) {
  const seen = new Set(done);
  return (facts || [])
    .map((f) => String(f || '').trim())
    .filter((f) => f.length > 5 && f.length <= 160 && !sensitive(f) && EVENT.test(f) && WHEN.test(f) && !seen.has(keyOf(f)))
    .slice(0, 12);
}

/** One calendar event that just ended and is worth asking about, never twice (the key is its id and day). */
export function pickEvent(events, done = [], now = Date.now()) {
  const seen = new Set(done);
  return (events || [])
    .filter((e) => e && typeof e.title === 'string' && e.end <= now - 3600_000 && e.end >= now - 30 * 3600_000)
    .filter((e) => !sensitive(e.title) && EVENT.test(e.title) && !seen.has(`cal:${e.id}:${new Date(e.begin).toISOString().slice(0, 10)}`))
    .sort((a, b) => b.end - a.end)[0] || null;
}
export const eventKey = (e) => `cal:${e.id}:${new Date(e.begin).toISOString().slice(0, 10)}`;

/** Is now a fitting moment? `last` is when she last asked (ms), `lastAi` when she last asked her AI for something. */
export function due({ level, now, last = 0, hour }) {
  const gap = GAP_H[level];
  if (!gap) return false;
  if (hour < FROM_HOUR || hour >= TO_HOUR) return false;
  return now - last >= gap * 3600_000;
}
export const aiDue = (now, lastAi = 0) => now - lastAi >= AI_GAP_H * 3600_000;

const LANGUAGE = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', ru: 'Russian', vi: 'Vietnamese', ja: 'Japanese', de: 'German', it: 'Italian' };

/** The one small question to her AI: pick at most one note and word one friendly question about it. */
export function prompt({ notes, today, lang, name }) {
  const language = LANGUAGE[lang] || 'English';
  return [
    { role: 'system', content: 'You help Capri, a warm digital companion, to ask a friendly follow-up about something real in her friend\'s life. You only answer with JSON.' },
    {
      role: 'user',
      content: [
        `Today is ${today}. Notes about ${name || 'the user'}:\n${notes.map((n, i) => `${i}. ${n}`).join('\n')}`,
        'Pick AT MOST ONE note about something that is happening today or tomorrow, or that already happened in the last days and whose outcome the user may want to tell (an exam, an interview, a trip, a party, a match, a presentation…). Skip notes without a clear time, or that are old.',
        `Write ONE short, warm question about it in ${language} (like "¿Cómo te fue en el examen?"): casual, never pressing, no guilt, no emojis, at most 120 characters, and never about health, grief, money, family trouble or relationships.`,
        'Answer with JSON only: {"note": <number>, "question": "..."} or {"note": -1} if nothing fits.',
      ].join('\n\n'),
    },
  ];
}

/** Her AI's answer, checked: { key, question } or null. */
export function parseAnswer(text, notes) {
  const s = String(text || '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const json = JSON.parse(s.slice(a, b + 1));
    const n = Number(json.note);
    if (!Number.isInteger(n) || n < 0 || n >= notes.length) return null;
    const question = String(json.question || '').replace(/\s+/g, ' ').replace(/[*_`#]+/g, '').trim();
    if (question.length < 8 || question.length > 160 || sensitive(question) || !/[?¿？]/.test(question)) return null;
    return { key: keyOf(notes[n]), question };
  } catch {
    return null;
  }
}

export const KEEP = (done, key) => [...new Set([...(done || []), key])].slice(-MAX_DONE);
