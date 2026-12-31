// (1.17) «Capri te avisa cuando te llaman»: the pure rules of the call alert (CallAlert.kt does the same on the phone).
// No window and no network in here (Node tests: tools/tests/call-alert-core.test.mjs).
// It reads only the notice the phone already shows (notification access); no call log, contacts or phone state.

export const CALL_CATEGORY = 'call';
export const CALL_TYPE_INCOMING = 1;

/** An incoming call that rings now (not one in progress, not a missed one). From Android 12 by its call type. */
export function isIncoming({ category, callType, sdk, fullScreen = false, ongoing = false, chronometer = false }) {
  if (category !== CALL_CATEGORY || chronometer) return false;
  return sdk >= 31 ? callType === CALL_TYPE_INCOMING : Boolean(fullScreen || ongoing);
}

/** Who is calling, or '' when the name must not be said (hidden on the lock screen, no title, a long number). 40 characters at most. */
export function callWho(title, secret = false) {
  if (secret) return '';
  const t = String(title ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const digits = t.replace(/[\s+()\-.]/g, '');
  if (digits.length >= 7 && /^\d+$/.test(digits)) return '';
  return t.slice(0, 40);
}

/** The next line: one of `lines`, not the same as `last` when there is another one. `rnd` gives 0..1 (tests can pass a fixed one). */
export function pickCallLine(lines, last = '', rnd = Math.random) {
  if (!Array.isArray(lines) || !lines.length) return '';
  const fresh = lines.filter((l) => l !== last);
  const pool = fresh.length ? fresh : lines;
  const i = Math.min(pool.length - 1, Math.floor(rnd() * pool.length));
  return pool[Math.max(0, i)];
}

/** Say it again? Only after the first time, and only while the call still rings (two times at most). */
export function shouldRepeat(timesSaid, stillRinging) {
  return Boolean(stillRinging) && timesSaid === 1;
}
