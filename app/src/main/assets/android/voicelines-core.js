// (1.17) «Capri habla más (tú eliges cuánto)»: the pure part of voicelines.js, no window and no network here
// (Node tests: tools/tests/voicelines-talk.test.mjs). cfg().talk is 'low' | 'normal' | 'high'; anything else is 'normal'.
// low: fewer of her phrases (every ×2, chance ×0.6, 20 s between any two); high: more (every ×0.4, chance ×1.3, 7 s).

export const TALK = {
  low: { every: 2, chance: 0.6, gap: 20e3 },
  normal: { every: 0.7, chance: 1.2, gap: 9e3 },
  high: { every: 0.4, chance: 1.3, gap: 7e3 },
};

/** The level she talks at: 'low', 'high', else 'normal' (a missing or odd value is normal). */
export function talkLevel(value) {
  return value === 'low' || value === 'high' ? value : 'normal';
}

/** The factors of a level (never undefined). */
export function talkFactors(level) {
  return TALK[talkLevel(level)];
}

/**
 * A moment's rule for that level: how often (every, ms) and how likely (chance, capped at 1). A moment that is always said
 * (chance 1, every 0: bye, night, news…) stays as it is. The rule passed in is not changed.
 */
export function tuned(rule, level) {
  if (!rule) return rule;
  const f = talkFactors(level);
  const every = Number.isFinite(rule.every) ? rule.every : 0;
  const chance = Number.isFinite(rule.chance) ? rule.chance : 1;
  if (chance === 1 && every === 0) return { ...rule };
  return { ...rule, every: every * f.every, chance: Math.min(1, chance * f.chance) };
}

// (1.17.x, «saluda por su nombre») her greeting with a name: «Buenos días, Ana.» = her recorded greeting (hi.* in her pack,
// its words end in a comma) and her recorded name (name.*). Kotlin joins the two pieces (CapriVoice.compose); here only the
// text: which greeting fits the hour, and the line the two make. Node tests: tools/tests/voicelines-hi.test.mjs.

// the greetings of a birthday or a holiday: not for a plain hello on another day
const SPECIAL_GREETING = /cumplea|birthday|navidad|christmas|ano nuevo|new year|aniversario/;
// the greetings of one part of the day
const MORNING = /buenos dias|good morning/;
const AFTERNOON = /buenas tardes|good afternoon|good evening/;
const NIGHT = /buenas noches|good night/;

/** Her greeting's words without accents, capitals or punctuation ("¡Buenos días,!" → "buenos dias"). */
export function greetingWords(text) {
  return String(text ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The part of the day an hour is: 'morning' (5 to 11), 'afternoon' (12 to 19), else 'night'. */
export function dayPart(hour) {
  return hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 20 ? 'afternoon' : 'night';
}

/**
 * Does greeting [text] fit the hour [hour]? A birthday or holiday greeting never does (it's said on its day only, by its own
 * path). The greeting of this part of the day does; the other parts' don't; the ones that aren't for a time fit any hour.
 */
export function greetingFits(text, hour) {
  const w = greetingWords(text);
  if (!w || SPECIAL_GREETING.test(w)) return false;
  const part = dayPart(hour);
  if (MORNING.test(w)) return part === 'morning';
  if (AFTERNOON.test(w)) return part === 'afternoon';
  if (NIGHT.test(w)) return part === 'night';
  return true;
}

/** The birthday greeting of her pack («Feliz cumpleaños,», «Happy birthday,»), or false. */
export function isBirthdayGreeting(text) {
  return /feliz cumplea|happy birthday/.test(greetingWords(text));
}

/** The line the greeting and the name make: «Buenos días,» + «Ana» → «Buenos días, Ana.». Empty when either is empty. */
export function hiLine(greeting, name) {
  const g = String(greeting ?? '').trim().replace(/[,，]\s*$/, '').trim();
  const n = String(name ?? '').replace(/\s+/g, ' ').trim();
  return g && n ? `${g}, ${n}.` : '';
}
