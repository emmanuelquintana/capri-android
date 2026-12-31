// (1.18.0, Emma: «tienda de rutinas») The rules for a routine that comes from, or goes to, the community store. A routine is only
// text (a name and up to 8 of her instant commands, never code and never her AI), but a stranger's steps still run on HER phone, so
// the store is stricter than her own routines: no step may send, call, delete, buy, pay or install (isRisky), and none may carry
// a link, an email, a phone/account number or a secret, because a shared routine must never take somebody's personal data along.
// Pure (no window, no bridge): it runs in Node too (tools/tests/routine-store-core.test.mjs).
// capri-web has the SAME rules in src/lib/routine-spec.ts (they check it on the way up; this checks it again on the way down).
//   textProblem(text):            '' | 'link' | 'email' | 'number' | 'secret'   (a name or a description)
//   problemOf(step):              '' | 'short' | 'long' | 'risky' | 'link' | 'email' | 'number' | 'secret'
//   sanitize(raw):                { name, steps[] } | null     (null when anything is wrong: nothing is "fixed", it is refused)
//   whyNot(raw):                  the first problem as a code, '' when it is fine
//   canInstall(entry, list, knows): { ok, why: 'bad'|'reserved'|'exists'|'full'|'', unknown[] }
import { fold, isRisky, reservedName, nameKey, MAX_ROUTINES, MAX_STEPS, MAX_NAME } from './routines-core.js';

export const MIN_NAME = 2;
export const MAX_STEP = 80;
export const MIN_STEP = 3;
export { MAX_STEPS, MAX_NAME };

const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

const LINK = /(?:https?:|www\.|ftp:|[a-z0-9-]+\.(?:com|net|org|io|app|dev|me|ly|co|mx|es|ar|cl|us|uk|xyz|gg|tv|ru|br|fr|de|it|jp)\b|\/\/)/i;
const EMAIL = /@|(?:arroba|\bat\b)\s*\w+\s*(?:punto|dot)/i;
// words that name a secret (the step could carry one): a password, a PIN, a card, a token…
const SECRET = /(?<![\p{L}])(?:contrasena\p{L}*|clave\p{L}*|password\p{L}*|passcode|pin|cvv|cvc|token|tarjeta\p{L}*|card|cuenta bancaria|iban|clabe|curp|rfc|nip|api key|secret\p{L}*|wifi password|mot de passe|senha|passwort|пароль|パスワード|mat khau)(?![\p{L}])/iu;

/** A free text (name, description): no link, email, long number or secret word. Same as textProblem in capri-web. */
export function textProblem(text) {
  const s = clip(text, 400);
  if (EMAIL.test(s)) return 'email';
  if (LINK.test(s)) return 'link';
  if ((s.match(/\d/g) || []).length >= 7) return 'number';
  if (SECRET.test(fold(s))) return 'secret';
  return '';
}

/** The first problem of one step, or '' */
export function problemOf(step) {
  const s = clip(step, 400);
  if (s.length < MIN_STEP) return 'short';
  if (s.length > MAX_STEP) return 'long';
  if (isRisky(s)) return 'risky';
  return textProblem(s);
}

/** First problem of a whole routine as a code ('' = fine). */
export function whyNot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'bad';
  const name = clip(raw.name, 120);
  if (name.length < MIN_NAME || name.length > MAX_NAME) return 'name';
  if (textProblem(name)) return 'name';
  if (!Array.isArray(raw.steps) || raw.steps.length < 1 || raw.steps.length > MAX_STEPS) return 'steps';
  for (const s of raw.steps) {
    if (typeof s !== 'string') return 'steps';
    const p = problemOf(s);
    if (p) return p;
  }
  return '';
}

/** The clean routine, or null when anything is wrong. */
export function sanitize(raw) {
  if (whyNot(raw)) return null;
  return { name: clip(raw.name, MAX_NAME), steps: raw.steps.map((s) => clip(s, MAX_STEP)) };
}

/**
 * Can this store routine be added to her own list? list = her routines; knows(step) = one of her commands (unknown steps still go in,
 * but the page says which ones she won't understand).
 */
export function canInstall(entry, list, knows = () => true) {
  const clean = sanitize(entry);
  if (!clean) return { ok: false, why: 'bad', unknown: [] };
  if (reservedName(clean.name)) return { ok: false, why: 'reserved', unknown: [] };
  if (list.some((r) => nameKey(r.name) === nameKey(clean.name))) return { ok: false, why: 'exists', unknown: [] };
  if (list.length >= MAX_ROUTINES) return { ok: false, why: 'full', unknown: [] };
  return { ok: true, why: '', unknown: clean.steps.filter((s) => !knows(s)), clean };
}

/** A step list to put in the share form's address (only the text; the web page shows it and asks her to read it). */
export const shareFragment = (r) => encodeURIComponent(JSON.stringify({ n: clip(r.name, MAX_NAME), s: (r.steps || []).slice(0, MAX_STEPS).map((s) => clip(s, MAX_STEP)) }));
