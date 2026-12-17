// Shared interval policy: values are seconds; the free AI (free-ai.js) gets at least 20 s between automatic looks.
export function lookInterval(value, provider, fallback = 300) {
  const requested = Number(value);
  const seconds = Number.isFinite(requested) && requested >= 10 && requested <= 3600 ? requested : fallback;
  return Math.max(seconds, provider === 'pollinations' ? 20 : 10) * 1000;
}
