// (1.18) Draws a designed widget (widgets-core.js spec) as a rounded card in HTML. Shared by the «Mis widgets» page
// (widgets.html, on the phone and on the PC) and by the PC's floating desktop cards. Two parts:
//   layoutOf(spec, data, lang)   pure: the card's name, size, colors and rows/buttons as plain strings (testable in node)
//   render(el, spec, data, lang, { onButton })   fills el with the card. Only textContent is used for anything from the
//                                spec or the data, never innerHTML, so a hostile name or text stays plain letters.
//   tick(el, spec, lang, dataOf, opts)   renders now and again every few seconds (clock, date); returns a stop function.
// data = { now: Date, battery: number|null, next: string|null, line: string, on: boolean }. A null battery hides its row.
import { normalize, toNative } from './widgets-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };
const NO_NEXT = { es: 'sin clases', en: 'no classes', fr: 'pas de cours', pt: 'sem aulas', ru: 'нет занятий', vi: 'không có lớp', ja: '授業なし', de: 'keine Kurse', it: 'nessuna lezione' };
const STATUS = {
  es: ['Encendida', 'Apagada'], en: ['On', 'Off'], fr: ['Allumée', 'Éteinte'], pt: ['Ligada', 'Desligada'], ru: ['Включена', 'Выключена'],
  vi: ['Đang bật', 'Đang tắt'], ja: 'オン/オフ'.split('/'), de: ['An', 'Aus'], it: ['Accesa', 'Spenta'],
};
const BUTTON = {
  es: { talk: 'Hablar', look: 'Ver', dress: 'Vestir', app: 'App' }, en: { talk: 'Talk', look: 'Look', dress: 'Dress', app: 'App' },
  fr: { talk: 'Parler', look: 'Voir', dress: 'Habiller', app: 'Appli' }, pt: { talk: 'Falar', look: 'Ver', dress: 'Vestir', app: 'App' },
  ru: { talk: 'Говорить', look: 'Смотреть', dress: 'Одеть', app: 'Приложение' }, vi: { talk: 'Nói', look: 'Xem', dress: 'Mặc', app: 'Ứng dụng' },
  ja: { talk: '話す', look: '見る', dress: '着替え', app: 'アプリ' }, de: { talk: 'Reden', look: 'Sehen', dress: 'Anziehen', app: 'App' },
  it: { talk: 'Parla', look: 'Guarda', dress: 'Vestire', app: 'App' },
};
const ASPECT = { s: '1 / 1', m: '2 / 1', l: '1 / 1' };
const ALT = (lang) => (LANGS.includes(lang) ? lang : 'es');

function clockText(now) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function dateText(now, lang) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  try {
    return new Intl.DateTimeFormat(LOCALE[ALT(lang)], { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  } catch {
    return d.toDateString();
  }
}

/** The card as plain data: { name, size, face, colors:{bg,panel,accent,text,sub}, rows:[{m,text,big}], buttons:[{k,label}] }. */
export function layoutOf(spec, data = {}, lang = 'es') {
  const l = ALT(lang);
  const s = normalize(spec, l);
  const native = toNative(s, l);
  const d = data && typeof data === 'object' ? data : {};
  const rows = [];
  for (const r of s.rows) {
    if (r.m === 'clock') rows.push({ m: 'clock', text: clockText(d.now), big: true });
    else if (r.m === 'date') rows.push({ m: 'date', text: dateText(d.now, l), big: false });
    else if (r.m === 'battery') {
      const b = typeof d.battery === 'number' && Number.isFinite(d.battery) ? Math.max(0, Math.min(100, Math.round(d.battery))) : null;
      if (b !== null) rows.push({ m: 'battery', text: `⚡ ${b} %`, big: false });
    } else if (r.m === 'next') rows.push({ m: 'next', text: d.next ? String(d.next) : NO_NEXT[l], big: false });
    else if (r.m === 'line') rows.push({ m: 'line', text: d.line ? String(d.line) : '', big: false });
    else if (r.m === 'status') rows.push({ m: 'status', text: STATUS[l][d.on === false ? 1 : 0], big: false });
    else if (r.m === 'text') rows.push({ m: 'text', text: r.text ?? '', big: false });
  }
  const buttons = s.buttons.map((k) => ({ k, label: BUTTON[l][k] }));
  return {
    name: s.name,
    size: s.size,
    face: s.face,
    colors: { bg: native.bg, panel: native.panel, accent: native.accent, text: native.text, sub: native.sub },
    rows,
    buttons,
  };
}

/** The card's stylesheet, once per document (the page and the PC card both call it). Classes start with wv- so they never meet capri.css. */
const CSS = `
.wv-card{box-sizing:border-box;width:100%;max-width:360px;border-radius:22px;background:var(--wv-bg);color:var(--wv-text);padding:12px;display:flex;flex-direction:column;gap:6px;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;}
.wv-name{font-size:12px;font-weight:700;letter-spacing:.06em;color:var(--wv-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.wv-row{box-sizing:border-box;background:var(--wv-panel);border-radius:12px;padding:6px 10px;font-size:14px;color:var(--wv-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;}
.wv-row.wv-sub{color:var(--wv-sub);}
.wv-row.wv-big{font-size:30px;font-weight:700;line-height:1.1;color:var(--wv-accent);}
.wv-btns{display:flex;gap:6px;margin-top:auto;}
.wv-btn{flex:1;min-height:32px;min-width:0;border:0;border-radius:10px;background:var(--wv-accent);color:var(--wv-bg);font:700 13px system-ui,sans-serif;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.wv-btn:disabled{cursor:default;}
.wv-btn:focus-visible{outline:2px solid var(--wv-text);outline-offset:2px;}
`;

function ensureStyle(doc) {
  if (!doc || doc.getElementById?.('wv-css')) return;
  const st = doc.createElement('style');
  st.id = 'wv-css';
  st.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(st);
}

/** Draws the card into el (replaces what was there). onButton(k) runs when a button is pressed; without it the buttons are off. */
export function render(el, spec, data = {}, lang = 'es', opts = {}) {
  const doc = el.ownerDocument || globalThis.document;
  ensureStyle(doc);
  const L = layoutOf(spec, data, lang);
  const card = doc.createElement('div');
  card.className = 'wv-card';
  card.setAttribute('data-size', L.size);
  card.style.aspectRatio = ASPECT[L.size];
  card.style.setProperty('--wv-bg', L.colors.bg);
  card.style.setProperty('--wv-panel', L.colors.panel);
  card.style.setProperty('--wv-accent', L.colors.accent);
  card.style.setProperty('--wv-text', L.colors.text);
  card.style.setProperty('--wv-sub', L.colors.sub);
  const name = doc.createElement('div');
  name.className = 'wv-name';
  name.textContent = L.name;
  card.appendChild(name);
  for (const r of L.rows) {
    if (r.m === 'battery' && !r.text) continue;
    const row = doc.createElement('div');
    row.className = 'wv-row' + (r.big ? ' wv-big' : (r.m === 'date' || r.m === 'next' ? ' wv-sub' : ''));
    row.setAttribute('data-m', r.m);
    row.textContent = r.text;
    card.appendChild(row);
  }
  if (L.buttons.length) {
    const bar = doc.createElement('div');
    bar.className = 'wv-btns';
    for (const b of L.buttons) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'wv-btn';
      btn.setAttribute('data-k', b.k);
      btn.textContent = b.label;
      if (typeof opts.onButton === 'function') btn.addEventListener('click', () => opts.onButton(b.k));
      else btn.disabled = true;
      bar.appendChild(btn);
    }
    card.appendChild(bar);
  }
  el.replaceChildren(card);
  return card;
}

/** Draws now and every `opts.every` ms (default 20 s) with fresh data from dataOf(). Returns the function that stops it. */
export function tick(el, spec, lang = 'es', dataOf = () => ({}), opts = {}) {
  const draw = () => render(el, spec, dataOf(), lang, opts);
  draw();
  const id = setInterval(draw, opts.every ?? 20000);
  id?.unref?.(); // (node tests only)
  return () => clearInterval(id);
}

export const LANGUAGES = LANGS;
