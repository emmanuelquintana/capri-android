// (1.17) The app lock, seen from her page (AppLock.kt): while the app is locked, what hands something of yours over (her chat, expenses, history,
// memory, notices, messages, calls, clipboard, her AI) answers one line instead; music, volume, timers, the weather and her moves go on.
// The phone answers synchronously (CapriNative.locked), so there is nothing to keep in sync.

/** Her line when the app is locked, or null when it isn't (or this isn't the phone: the PC has its own, lock.rs). */
export function lockedLine() {
  try {
    const native = window.CapriNative;
    if (native && native.locked && native.locked()) return String(native.lockLine ? native.lockLine() : '') || 'Estoy bloqueada.';
  } catch { /* no lock */ }
  return null;
}
