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
