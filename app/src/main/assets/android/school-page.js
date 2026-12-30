// (1.18) La pantalla «Escuela» (school.html). Lee y escribe el mismo libro que school.js (localStorage «capri.school», con
// school-core.js): marcar un paso o borrar es directo. Nunca llama a una IA ni escucha: lo que necesita voz se le pide a Capri con
// la clave «capri.school.req» ({ text } como si lo dijeras), que toma la app (school.js). Todo texto se muestra con textContent.
import * as K from './school-core.js';
import { lockedLine } from './lock.js';
import { offerUndo } from './undo-toast.js'; // (1.18) a delete can be taken back for 6 s

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const nav = String(navigator.language).slice(0, 2);
const lang = K.CODES.includes(info.lang) ? info.lang : (K.CODES.includes(nav) ? nav : 'es');
const T = (k, v) => K.pageText(lang, k, v);
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const notice = (t) => { $('#notice').textContent = t || ''; };
const lockLine = lockedLine();
let armedDecks = 0; // when «borrar tarjetas» was asked (4 s to confirm)
/** Keeps the book as it was for 6 s after a delete: «Deshacer» puts it back. */
const withUndo = (run) => { const before = localStorage.getItem(K.KEY); run(); offerUndo('', lang, () => { try { if (before == null) localStorage.removeItem(K.KEY); else localStorage.setItem(K.KEY, before); } catch { /* lleno */ } render(); }); };
const load = () => { try { return K.normalizeBook(localStorage.getItem(K.KEY)); } catch { return K.emptyBook(); } };
const save = (book) => { try { localStorage.setItem(K.KEY, JSON.stringify(book)); } catch { /* lleno */ } };

document.documentElement.lang = lang;
document.title = T('title');
$('#title').textContent = T('title');
$('#kicker').textContent = T('kicker');
$('#intro').textContent = T('intro');
$('#todayH').textContent = T('today');
$('#decksH').textContent = T('decks');
$('#projH').textContent = T('projects');
$('#rehH').textContent = T('rehearsals');
$('#bReview').textContent = T('btnReview');
$('#bMake').textContent = T('btnMake');
$('#bRehearse').textContent = T('btnRehearse');
$('#bInterview').textContent = T('btnInterview');
$('#noDecks').textContent = T('noDecks');
$('#noProj').textContent = T('noProjects');
$('#noReh').textContent = T('noRehearsals');
$('#delDecks').textContent = T('delDecks');
$('#back').setAttribute('aria-label', T('back'));

// pedirle algo a Capri: las palabras valen en cualquier idioma (school-core.js las entiende todas)
function ask(text) {
  try { localStorage.setItem(K.REQ_KEY, JSON.stringify({ text })); notice(T('sent')); } catch { notice(''); }
}

function render() {
  $('#lock').hidden = !lockLine;
  $('#lock').textContent = lockLine ? (typeof lockLine === 'string' ? lockLine : '') : '';
  $('#main').hidden = Boolean(lockLine);
  if (lockLine) return;
  const book = load();
  const n = K.dueCount(book);
  $('#due').textContent = book.decks.length ? T('due', { n }) : T('noDecks');
  $('#bReview').hidden = !n;
  const tutor = K.tutorOn(book);
  $('#bTutor').textContent = T(tutor ? 'tutorOn' : 'tutorOff');
  $('#bTutor').setAttribute('aria-pressed', String(tutor));

  const decks = $('#decks');
  decks.replaceChildren();
  $('#noDecks').hidden = book.decks.length > 0;
  $('#delDecks').hidden = book.decks.length === 0;
  for (const d of book.decks) {
    const li = el('li', 'row');
    const meta = el('div', '');
    meta.style.flex = '1';
    meta.append(el('div', 'title', d.name), el('div', 'muted', T('known', { k: K.knownCount(d), n: d.cards.length })));
    li.append(meta);
    decks.append(li);
  }

  const box = $('#projects');
  box.replaceChildren();
  $('#noProj').hidden = book.projects.length > 0;
  for (const p of [...book.projects].reverse()) {
    const wrap = el('div', '');
    const pr = K.progressOf(p);
    wrap.append(el('h3', 'title', p.title), el('p', 'muted', T('progress', { d: pr.done, n: pr.total })));
    const ul = el('ul', 'rows');
    ul.setAttribute('role', 'list');
    for (const s of p.steps) {
      const li = el('li', `row${s.done ? ' done' : ''}`);
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = s.done;
      cb.id = `s-${s.id}`;
      cb.addEventListener('change', () => { save(K.toggleStep(load(), p.id, s.id)); render(); });
      const lb = el('label', '', `${s.text} · ${K.dateLabel(s.due, lang)}`);
      lb.htmlFor = cb.id;
      li.append(cb, lb);
      ul.append(li);
    }
    const del = el('button', 'btn danger', T('delProject'));
    del.type = 'button';
    del.addEventListener('click', () => { if (!del.dataset.armed || Date.now() - Number(del.dataset.armed) > 4000) { del.dataset.armed = String(Date.now()); notice(T('sure')); return; } withUndo(() => { save(K.removeProject(load(), p.id)); notice(''); render(); }); });
    wrap.append(ul, el('div', 'actions'));
    wrap.lastChild.append(del);
    box.append(wrap);
  }

  const reh = $('#reh');
  reh.replaceChildren();
  $('#noReh').hidden = book.rehearsals.length > 0;
  for (const r of [...book.rehearsals].reverse().slice(0, 8)) {
    reh.append(el('li', 'row', T('rehearsalRow', { d: `${K.dateLabel(r.at, lang)} ${K.fmtClock(r.sec)}`, w: r.wpm, f: r.fillers })));
  }
}

$('#bReview').addEventListener('click', () => ask('repasa mis tarjetas'));
$('#bMake').addEventListener('click', () => ask('hazme tarjetas de mis apuntes'));
$('#bRehearse').addEventListener('click', () => ask('ensayemos mi exposición'));
$('#bInterview').addEventListener('click', () => ask('hazme una entrevista de práctica'));
$('#bTutor').addEventListener('click', () => ask(K.tutorOn(load()) ? 'sal del tutor, ya entendí' : 'sé mi tutora'));
$('#delDecks').addEventListener('click', () => {
  if (!armedDecks || Date.now() - armedDecks > 4000) { armedDecks = Date.now(); notice(T('sure')); return; }
  armedDecks = 0;
  withUndo(() => { save(K.removeDecks(load())); notice(''); render(); });
});
const leave = () => { if (bridge?.done) bridge.done(); else history.back(); };
$('#back').addEventListener('click', leave);
window.addEventListener('storage', (e) => { if (e.key === K.KEY) render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();
