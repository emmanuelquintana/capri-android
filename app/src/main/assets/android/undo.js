// «Deshacer» (1.17): one undo for what she saves by voice or in her chat (expenses, lists, agenda, fixed payments, habits,
// places, routines and reminders). The rules and the words are in undo-core.js (pure); here: the snapshots of this device's
// stores before and after a change, the stack, the one-time «Deshacer» button, and the restore itself.
// A change is recorded by the caller: asks.js (extraAsk) and chat.js (doNow) call begin() before and end(token) after.
// The restore is never recorded as a change of its own. Nothing here goes to an AI or to the account copy.

import {
  STORE_IDS, wantsUndo, createStack, diffParts, canRestore, kindOf,
  undoneLine, nothingLine, finalLine, changedLine, buttonLabel,
} from './undo-core.js';

const FRESH_MS = 4000; // the «Deshacer» button is offered only this long after the change
const PANEL_HOLD = 6000;

// the reminders list as an array of plain objects (anything else reads as empty)
const parseList = (raw) => {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [];
  } catch { return []; }
};

/**
 * lang: a function (or a string) with her language; storage: localStorage; getReminders(): the reminders object (its list, sync, save,
 * remove); restore: { [storeId](raw) } writes a store back through its module (so the screen and the phone see it), and after() runs
 * once after a restore. now(): the clock. Returns { begin, end, ask, takeFresh, final, clear, undoNow, undoById }.
 */
export function createUndo({
  lang, storage = globalThis.localStorage, getReminders = () => globalThis.window?.dev?.chat?.reminders ?? null,
  restore = {}, now = Date.now, ttlMs, max,
} = {}) {
  const stack = createStack({ ...(max ? { max } : {}), ...(ttlMs ? { ttlMs } : {}), now });
  const L = () => {
    try { const v = typeof lang === 'function' ? lang() : lang; return v || 'en'; } catch { return 'en'; }
  };
  let fresh = null; // { entry, at }: the last change, offered once with a button
  let skipNext = false; // set when «deshacer» answers: the caller's end() must not record that restore

  const rawOf = (id) => {
    try { const v = storage.getItem(id); return v == null ? null : String(v); } catch { return null; }
  };
  const remindersObj = () => { try { return getReminders() || null; } catch { return null; } };
  const remindersRaw = () => {
    const r = remindersObj();
    return r ? JSON.stringify(Array.isArray(r.list) ? r.list : []) : null;
  };
  function snapshot() {
    const snap = {};
    for (const id of STORE_IDS) snap[id] = id === 'reminders' ? remindersRaw() : rawOf(id);
    return snap;
  }

  /** Before a change: the snapshot to compare with after it. */
  function begin() {
    skipNext = false;
    try { return snapshot(); } catch { return null; }
  }

  /** After a change: records what changed (nothing changed: null). Never throws. */
  function end(token) {
    if (skipNext) { skipNext = false; return null; }
    try {
      if (!token) return null;
      const parts = diffParts(token, snapshot());
      if (!parts.length) return null;
      const entry = stack.push({ kind: kindOf(parts), parts });
      fresh = { entry, at: now() };
      return entry;
    } catch { return null; }
  }

  // a store of this device back to what it was (through its module when it has one)
  function restoreLocal(id, before) {
    const fn = restore[id];
    if (typeof fn === 'function') { fn(before); return; }
    try { if (before == null) storage.removeItem(id); else storage.setItem(id, before); } catch { /* blocked: nothing kept */ }
  }

  // the reminders the change added are taken away, the ones it removed come back, the ones it edited go back to what they were.
  // Returns true when something was put back (false: every step was already so, e.g. cancelled from the reminder's own button).
  function restoreReminders(beforeRaw, afterRaw) {
    const r = remindersObj();
    if (!r) return false;
    const bMap = new Map(parseList(beforeRaw).map((x) => [x.id, x]));
    const aMap = new Map(parseList(afterRaw).map((x) => [x.id, x]));
    let changed = false;
    for (const id of aMap.keys()) {
      if (!bMap.has(id) && Array.isArray(r.list) && r.list.some((x) => x.id === id)) { r.remove(id); changed = true; }
    }
    const list = Array.isArray(r.list) ? r.list.slice() : [];
    let touched = false;
    for (const [id, obj] of bMap) {
      const at = list.findIndex((x) => x.id === id);
      if (!aMap.has(id)) { if (at < 0) { list.push(obj); touched = true; } } // removed by the change: back
      else if (at >= 0 && JSON.stringify(list[at]) !== JSON.stringify(obj)) { list[at] = obj; touched = true; } // edited: as before
    }
    if (touched) { r.sync(list); r.save(); changed = true; }
    return changed;
  }

  /** The undo of the top change: { line, face }. Used by «deshacer» and by the button. */
  function undoNow() {
    fresh = null;
    const entry = stack.top();
    if (!entry) return { line: nothingLine(L()), face: 'aside' };
    if (entry.final) { stack.pop(); return { line: finalLine(L(), entry.kind), face: 'aside' }; }
    if (canRestore(entry, snapshot()) === 'changed') return { line: changedLine(L()), face: 'aside' }; // it stays on the stack
    stack.pop();
    let did = false;
    for (const part of entry.parts) {
      if (part.store === 'reminders') { if (restoreReminders(part.before, part.after)) did = true; continue; }
      if (rawOf(part.store) === part.before) continue;
      restoreLocal(part.store, part.before);
      did = true;
    }
    if (!did) return { line: nothingLine(L()), face: 'aside' };
    try { restore.after?.(); } catch { /* the agenda catches up on its own */ }
    return { line: undoneLine(L(), entry.kind), face: 'smug' };
  }

  /**
   * (1.17) The native Chat tab's «Deshacer» button: undoes the change only when it is the top of the stack and its id is `id`.
   * Returns { line, face } (the same as undoNow), or null when the id is not the top change (nothing is restored then).
   */
  function undoById(id) {
    try {
      const top = stack.top();
      if (!top || String(top.id) !== String(id)) return null;
      const r = undoNow() || {};
      return { line: String(r.line || ''), face: r.face || 'aside' };
    } catch { return null; }
  }

  /** What she does for a sentence: { line, face, private: true } for «deshacer», otherwise null. */
  function ask(text) {
    let said = false;
    try { said = wantsUndo(String(text || '')); } catch { said = false; }
    if (!said) return null;
    try {
      const r = undoNow();
      skipNext = true; // the caller's end() sees this restore: it is not a change
      return { ...r, private: true };
    } catch { return null; }
  }

  // the answer on screen: her chat when it is open, her panel otherwise
  function show({ line, face }) {
    const dev = globalThis.window?.dev;
    const panel = dev?.panel;
    if (!panel) return;
    if (dev?.chat?.open) {
      panel.stream?.(line, { done: true });
      panel.setActions?.([]);
      panel.setFace?.(face);
    } else panel.say({ kind: 'info', face, line, hold: PANEL_HOLD });
  }

  /** The «Deshacer» button for the last change, once, for 4 s: { actions, onAction, entry }, or null. */
  function takeFresh() {
    try {
      const f = fresh;
      fresh = null;
      if (!f || now() - f.at > FRESH_MS) return null;
      return {
        actions: [{ id: 'undo', label: buttonLabel(L()) }],
        onAction: (id) => {
          if (id !== 'undo') return;
          // only the change it was offered for: a newer one on top is not undone by an old button
          if (stack.top() !== f.entry) { globalThis.window?.dev?.panel?.setActions?.([]); return; }
          show(undoNow());
        },
        entry: f.entry,
      };
    } catch { return null; }
  }

  /** A change that cannot be taken back (a mail sent, a call placed, a message sent): «deshacer» says so. No button. */
  function final(kind) {
    try { fresh = null; stack.push({ kind, parts: [], final: true }); } catch { /* nothing kept */ }
  }

  function clear() {
    try { stack.clear(); } catch { /* nothing */ }
    fresh = null;
  }

  return { begin, end, ask, takeFresh, final, clear, undoNow, undoById };
}
