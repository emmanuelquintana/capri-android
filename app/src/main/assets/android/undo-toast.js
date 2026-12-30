// (1.18) One «Deshacer» bar for the pages that delete with two taps (class notes, album, projects, goals…): a delete is kept
// for 6 seconds and can be taken back. The page gives what it needs to put back (restore); this only shows the bar.
// Text is set with textContent only. One bar at a time: a new delete replaces the one before (that earlier one is final).
const UNDO = { es: 'Deshacer', en: 'Undo', fr: 'Annuler', pt: 'Desfazer', ru: 'Отменить', vi: 'Hoàn tác', ja: '元に戻す', de: 'Rückgängig', it: 'Annulla' };
const GONE = { es: 'Borrado.', en: 'Deleted.', fr: 'Supprimé.', pt: 'Apagado.', ru: 'Удалено.', vi: 'Đã xóa.', ja: '削除したよ。', de: 'Gelöscht.', it: 'Eliminato.' };
const MS = 6000;
let bar = null;
let timer = 0;
let settle = null; // runs when the delete becomes final (the time ran out or another bar took its place), never after an undo

export function undoLabel(lang) { return UNDO[lang] || UNDO.en; }

/** Shows «text [Deshacer]» for 6 s; a tap on the button calls restore() once and hides the bar. `final` (optional) runs when the delete
 *  can no longer be undone. Returns a function that hides it. */
export function offerUndo(text, lang, restore, final) {
  hide();
  settle = typeof final === 'function' ? final : null;
  const doc = globalThis.document;
  if (!doc?.body) return () => {};
  bar = doc.createElement('div');
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:50;display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(17,16,22,.97);border:1px solid #00f0ff;color:#f2f1e8;font:600 14px sans-serif;max-width:536px;margin:0 auto';
  const label = doc.createElement('span');
  label.style.flex = '1';
  label.textContent = text || GONE[lang] || GONE.en;
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.textContent = undoLabel(lang);
  btn.style.cssText = 'min-height:44px;min-width:44px;padding:8px 14px;border:1px solid #36ff7a;background:transparent;color:#36ff7a;font:700 14px sans-serif;cursor:pointer';
  let used = false;
  btn.addEventListener('click', () => { if (used) return; used = true; settle = null; try { restore(); } finally { hide(); } });
  bar.append(label, btn);
  doc.body.append(bar);
  timer = setTimeout(hide, MS);
  return hide;
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', () => hide());

export function hide() {
  clearTimeout(timer);
  const run = settle; settle = null;
  if (run) { try { run(); } catch { /* nothing to settle */ } }
  if (bar) { bar.remove(); bar = null; }
}
