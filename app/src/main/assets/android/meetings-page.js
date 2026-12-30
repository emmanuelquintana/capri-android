// (1.18) The page with your class and meeting notes (meetings.html). It reads and writes the same notes as meeting.js (localStorage
// «capri.meetings», through meeting-core.js). It never records itself and never calls an AI: starting and summarizing are asked of
// Capri through the request key «capri.meetings.req», which the main app takes (meeting.js). Text is shown with textContent only.
import { LANGS, T, fmtClock, loadNotes, deleteNote, deleteAll, exportText } from './meeting-core.js';
import { lockedLine } from './lock.js';
import { offerUndo } from './undo-toast.js'; // (1.18) a delete can be taken back for 6 s

const REQ = 'capri.meetings.req';
const KEY = 'capri.meetings';
const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const W = T[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const notice = (text) => { $('#notice').textContent = text || ''; };
const lockLine = lockedLine();
let openId = null;
let armedAll = 0;   // when «Borrar todas» was asked (4 s to confirm)
let armedDel = null; // { id, at }: the note whose delete was asked; only a second tap on THAT note within 4 s deletes
let kindPick = 'class';
let aiPick = false;

document.documentElement.lang = lang;
document.title = W.pageTitle;
$('#title').textContent = W.pageTitle;
$('#kicker').textContent = W.pageKicker;
$('#intro').textContent = W.pageIntro;
$('#how').textContent = W.pageHow;
$('#start').textContent = W.pageStart;
$('#empty').textContent = W.pageEmpty;
$('#delAll').textContent = W.pageDelAll;
$('#consentBody').textContent = W.consentBody;
$('#agree').textContent = W.agree;
$('#cancel').textContent = W.cancel;
$('#dSum').textContent = W.btnSummarize;
$('#dCopy').textContent = W.pageCopy;
$('#dShare').textContent = W.pageShare;
$('#dDel').textContent = W.pageDel;
$('#dClose').textContent = W.pageBack;
$('#back').setAttribute('aria-label', W.pageBack);
{
  const sel = $('#kindSel');
  for (const k of ['class', 'meeting']) { const o = el('option', '', W.kind[k]); o.value = k; sel.append(o); }
  sel.addEventListener('change', () => { kindPick = sel.value; });
}
const paintAi = () => { $('#aiToggle').textContent = `${aiPick ? '☑' : '☐'} ${W.aiBox}`; $('#aiToggle').setAttribute('aria-pressed', String(aiPick)); };
paintAi();

function when(note) {
  return `${new Date(note.at).toISOString().slice(0, 16).replace('T', ' ')} · ${fmtClock(note.seconds)} · ${W.kind[note.kind] || W.kind.class}`;
}

function render() {
  const locked = !!lockLine;
  $('#lock').hidden = !locked;
  $('#lock').textContent = locked ? (typeof lockLine === 'string' ? lockLine : W.pageEmpty) : '';
  $('#main').hidden = locked;
  if (locked) return;
  const notes = loadNotes();
  const rows = $('#rows');
  rows.replaceChildren();
  $('#empty').hidden = notes.length > 0;
  $('#delAll').hidden = notes.length === 0;
  for (const n of notes) {
    const li = el('li', 'row');
    const meta = el('div', 'meta');
    meta.append(el('div', 'title', n.title || W.resultTitle), el('div', 'muted', when(n)));
    const view = el('button', 'btn', W.pageView); view.type = 'button';
    view.addEventListener('click', () => show(n.id));
    const del = el('button', 'btn danger', W.pageDel); del.type = 'button';
    del.addEventListener('click', () => { if (!sureOf(n.id)) { notice(W.pageAsk); return; } dropNote(n.id); });
    li.append(meta, view, del);
    rows.append(li);
  }
  if (openId && !notes.some((n) => n.id === openId)) hide();
  $('#delAll').textContent = W.pageDelAll;
}

function show(id) {
  const n = loadNotes().find((x) => x.id === id);
  if (!n) return render();
  openId = id;
  $('#detail').hidden = false;
  $('#list').hidden = true;
  $('#start').hidden = true;
  $('#delAll').hidden = true;
  $('#dTitle').textContent = n.title || W.resultTitle;
  $('#dMeta').textContent = when(n);
  const body = $('#dBody');
  body.replaceChildren();
  const block = (head, items) => {
    if (!items.length) return;
    body.append(el('div', 'tag', head));
    const ul = el('ul', 'list');
    for (const it of items) ul.append(el('li', '', typeof it === 'string' ? it : `${it.text}${it.who ? ` (${it.who})` : ''}${it.when ? ` · ${it.when}` : ''}`));
    body.append(ul);
  };
  block(W.summaryH, n.summary || []);
  block(W.decisionsH, n.decisions || []);
  block(W.todosH, n.todos || []);
  if (!(n.todos || []).length) body.append(el('p', 'muted', W.noTodos));
  $('#dText').textContent = n.text || '';
  $('#dSum').hidden = !!n.ai;
  notice('');
  window.scrollTo?.(0, 0);
}
const sureOf = (id) => {
  const ok = armedDel && armedDel.id === id && Date.now() - armedDel.at < 4000;
  armedDel = ok ? null : { id, at: Date.now() };
  return ok;
};
/** Deletes one note and keeps the book as it was for 6 s, so «Deshacer» puts it back. */
function dropNote(id) {
  const before = localStorage.getItem(KEY);
  deleteNote(id);
  if (openId === id) hide(); else render();
  notice('');
  offerUndo('', lang, () => { try { localStorage.setItem(KEY, before ?? '[]'); } catch { /* full */ } render(); });
}
function hide() {
  openId = null;
  $('#detail').hidden = true;
  $('#list').hidden = false;
  $('#start').hidden = false;
  armedDel = null;
  render();
}

function ask(req) {
  try { localStorage.setItem(REQ, JSON.stringify(req)); return true; } catch { return false; }
}

$('#start').addEventListener('click', () => { $('#consent').hidden = false; $('#start').hidden = true; });
$('#cancel').addEventListener('click', () => { $('#consent').hidden = true; $('#start').hidden = false; notice(W.cancel); });
$('#aiToggle').addEventListener('click', () => { aiPick = !aiPick; paintAi(); });
$('#agree').addEventListener('click', () => {
  // «Avisé, empezar»: the request goes to Capri (she records, with her own bar and notification); the page never records
  const ok = ask({ op: 'start', kind: kindPick, ai: aiPick, agreed: true });
  $('#consent').hidden = true;
  $('#start').hidden = false;
  notice(ok ? W.pageSent : W.pageEmpty);
});
$('#delAll').addEventListener('click', () => {
  if (!armedAll || Date.now() - armedAll > 4000) { armedAll = Date.now(); notice(W.pageDelAllAsk); return; }
  armedAll = 0;
  const before = localStorage.getItem(KEY);
  deleteAll();
  hide();
  notice('');
  offerUndo('', lang, () => { try { localStorage.setItem(KEY, before ?? '[]'); } catch { /* full */ } render(); });
});
$('#dSum').addEventListener('click', () => { if (openId && ask({ op: 'summarize', id: openId })) notice(W.pageSent); });
$('#dCopy').addEventListener('click', async () => {
  const n = loadNotes().find((x) => x.id === openId);
  if (!n) return;
  try { await navigator.clipboard.writeText(exportText(n, lang)); notice(W.pageCopied); } catch { notice(W.pageEmpty); }
});
$('#dShare').addEventListener('click', async () => {
  const n = loadNotes().find((x) => x.id === openId);
  if (!n) return;
  const text = exportText(n, lang);
  try { if (navigator.share) await navigator.share({ title: n.title || W.resultTitle, text }); else { await navigator.clipboard.writeText(text); notice(W.pageCopied); } } catch { /* cancelled */ }
});
$('#dDel').addEventListener('click', () => {
  if (!openId) return;
  if (!sureOf(openId)) { notice(W.pageAsk); return; }
  dropNote(openId);
});
$('#dClose').addEventListener('click', () => { if (openId) hide(); else if (bridge?.done) bridge.done(); else history.back(); });
$('#back').addEventListener('click', () => { if (openId) hide(); else if (bridge?.done) bridge.done(); else history.back(); });
window.addEventListener('storage', (e) => { if (e.key === KEY) render(); });
render();
