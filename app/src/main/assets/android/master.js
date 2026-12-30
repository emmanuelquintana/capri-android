// (1.18) «Acceso maestro» of the betas: in a beta build everything that opens with days, achievements or progress shows open from
// the start, so it can all be looked at. It only changes what is SHOWN and ALLOWED: nothing is written into her real progress
// (days together, what she really unlocked), so going back to the public version leaves her exactly where she was.
// The answer comes from the app itself (BuildConfig: a version with "-beta" in it, never the public/Play build), asked every time,
// not stored: a page cannot turn it on by itself. On the PC the host writes `capri.beta` at start from the build (compiled in
// only for the betas) and removes it in the public build.
export function masterAccess() {
  try {
    for (const name of ['CapriPage', 'CapriNative', 'CapriCloset']) {
      const b = window[name];
      if (b && typeof b.beta === 'function' && b.beta() === true) return true;
    }
    if (window.dev?.beta === true) return true;
    if (window.__TAURI__ || window.__TAURI_INTERNALS__) return localStorage.getItem('capri.beta') === '1';
  } catch { /* no bridge: the public rules */ }
  return false;
}
/** The number of days used to decide what is open: huge in a beta, the real count otherwise. */
export const unlockDays = (days) => (masterAccess() ? 1e6 : days);
