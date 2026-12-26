// (1.18) widgets-view.js: the card's layout (sizes, battery null, the 9 languages, hostile text, contrast) and the page's ids.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const ANDROID = join(here, '..', '..', 'app', 'src', 'main', 'assets', 'android');
const { layoutOf, render, tick } = await import(join(ANDROID, 'widgets-view.js'));
const { THEMES, LANGS, contrast, normalize } = await import(join(ANDROID, 'widgets-core.js'));

const NOW = new Date(2026, 11, 25, 9, 5); // 25 Dec 2026, 09:05 local
const DATA = { now: NOW, battery: 83, next: 'Cálculo 10:00', line: 'Hoy es un buen día', on: true };

// A tiny DOM: enough for render() (createElement, className, textContent, style, children, listeners). It throws on innerHTML.
class FakeNode {
  constructor(doc, tag) {
    this.doc = doc; this.tagName = tag; this.children = []; this.attrs = {}; this.listeners = {};
    this.className = ''; this.disabled = false; this.type = ''; this.id = ''; this._text = '';
    this.style = { setProperty(k, v) { this[k] = String(v); } };
    this.ownerDocument = doc;
  }
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text; }
  set innerHTML(v) { throw new Error('innerHTML must not be used (got ' + String(v).slice(0, 40) + ')'); }
  get innerHTML() { return ''; }
  appendChild(c) { this.children.push(c); return c; }
  append(...cs) { this.children.push(...cs); }
  replaceChildren(...cs) { this.children = [...cs]; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(t, f) { this.listeners[t] = f; }
}
function fakeDoc() {
  const doc = { head: null, documentElement: null };
  doc.createElement = (tag) => new FakeNode(doc, tag);
  doc.getElementById = () => null;
  doc.head = doc.createElement('head');
  doc.documentElement = doc.createElement('html');
  return doc;
}
const container = (doc) => new FakeNode(doc, 'div');
const rowsOf = (card) => card.children.filter((c) => c.className.startsWith('wv-row'));
const btnsOf = (card) => card.children.find((c) => c.className === 'wv-btns')?.children ?? [];

const spec = (over = {}) => ({ v: 1, name: 'Mi día', size: 'm', theme: 'rosa', rows: [{ m: 'clock' }, { m: 'date' }, { m: 'battery' }], buttons: ['talk', 'look'], ...over });

test('s, m and l keep their row and button counts', () => {
  const s = layoutOf({ v: 1, name: 'S', size: 's', theme: 'cyber', rows: [{ m: 'clock' }, { m: 'line' }, { m: 'status' }], buttons: [] }, DATA, 'es');
  assert.equal(s.size, 's');
  assert.equal(s.rows.length, 2, 's keeps at most 2 rows');
  assert.equal(s.buttons.length, 0);
  const m = layoutOf(spec(), DATA, 'es');
  assert.equal(m.size, 'm');
  assert.equal(m.rows.length, 3);
  assert.deepEqual(m.buttons.map((b) => b.k), ['talk', 'look']);
  const l = layoutOf({ v: 1, name: 'L', size: 'l', theme: 'noche', rows: [{ m: 'clock' }, { m: 'date' }, { m: 'battery' }, { m: 'next' }, { m: 'line' }], buttons: ['talk', 'look', 'dress', 'app'] }, DATA, 'en');
  assert.equal(l.rows.length, 5);
  assert.equal(l.buttons.length, 4);
  assert.equal(l.face, true);
});

test('the clock is HH:mm, the date is a long localized date, the battery is a percent', () => {
  const L = layoutOf(spec(), DATA, 'es');
  assert.equal(L.rows[0].text, '09:05');
  assert.equal(L.rows[0].big, true);
  assert.match(L.rows[1].text, /diciembre/i);
  assert.equal(L.rows[2].text, '⚡ 83 %');
  const en = layoutOf(spec(), DATA, 'en');
  assert.match(en.rows[1].text, /December/);
});

test('a null battery hides its row, and a percent is kept in 0..100', () => {
  const none = layoutOf(spec(), { ...DATA, battery: null }, 'es');
  assert.equal(none.rows.some((r) => r.m === 'battery'), false);
  assert.equal(none.rows.length, 2);
  const over = layoutOf(spec(), { ...DATA, battery: 140 }, 'es');
  assert.equal(over.rows.find((r) => r.m === 'battery').text, '⚡ 100 %');
  const nan = layoutOf(spec(), { ...DATA, battery: NaN }, 'es');
  assert.equal(nan.rows.some((r) => r.m === 'battery'), false);
});

test('next, status and button labels are in all 9 languages', () => {
  const withNext = spec({ rows: [{ m: 'next' }, { m: 'status' }], buttons: ['talk', 'look', 'dress', 'app'], size: 'l' });
  const seen = new Map();
  for (const lang of LANGS) {
    const none = layoutOf(withNext, { ...DATA, next: null, on: true }, lang);
    const off = layoutOf(withNext, { ...DATA, next: null, on: false }, lang);
    const next = none.rows[0].text;
    const on = none.rows[1].text;
    const outOff = off.rows[1].text;
    assert.ok(next && next.length > 0, `${lang}: next fallback`);
    assert.ok(on && outOff && on !== outOff, `${lang}: on and off differ`);
    assert.ok(none.buttons.every((b) => b.label && b.label.length > 0), `${lang}: button labels`);
    assert.equal(new Set(none.buttons.map((b) => b.label)).size, 4, `${lang}: four distinct button labels`);
    seen.set(lang, { next, on, labels: none.buttons.map((b) => b.label) });
  }
  assert.equal(seen.get('es').next, 'sin clases');
  assert.equal(seen.get('en').next, 'no classes');
  assert.equal(seen.get('es').on, 'Encendida');
  assert.equal(seen.get('es').labels[0], 'Hablar');
  // a language Capri does not have falls back to Spanish
  assert.equal(layoutOf(withNext, { ...DATA, next: null }, 'xx').rows[0].text, 'sin clases');
});

test('a given next class replaces the fallback', () => {
  const L = layoutOf(spec({ rows: [{ m: 'next' }] }), DATA, 'es');
  assert.equal(L.rows[0].text, 'Cálculo 10:00');
});

test('hostile spec text stays plain strings and render never uses innerHTML', () => {
  const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
  const hostile = spec({ name: evil, rows: [{ m: 'text', text: evil }, { m: 'clock' }], buttons: [] });
  const L = layoutOf(hostile, { ...DATA, line: evil, next: evil }, 'es');
  for (const v of [L.name, ...L.rows.map((r) => r.text), ...L.buttons.map((b) => b.label)]) assert.equal(typeof v, 'string');
  const doc = fakeDoc();
  const host = container(doc);
  render(host, hostile, { ...DATA, line: evil, next: evil }, 'es');
  const card = host.children[0];
  assert.equal(card.children[0].textContent, normalize(hostile, 'es').name, 'the name is text, not markup');
  for (const r of rowsOf(card)) assert.equal(r.children.length, 0, 'no child elements inside a row');
  assert.ok(!host.children.some((c) => c.tagName === 'img' || c.tagName === 'script'));
});

test('contrast is kept: accent falls back when it is too close to the background, text passes 4.5:1', () => {
  const dark = layoutOf(spec({ theme: 'cyber', accent: '#0B0A11' }), DATA, 'es');
  assert.equal(dark.colors.accent, THEMES.cyber.accent, 'a near-background accent is dropped');
  const ok = layoutOf(spec({ theme: 'noche', accent: '#FFD000' }), DATA, 'es');
  assert.equal(ok.colors.accent, '#FFD000');
  for (const [name, t] of Object.entries(THEMES)) {
    const c = layoutOf(spec({ theme: name }), DATA, 'es').colors;
    assert.ok(contrast(c.text, c.bg) >= 4.5, `${name}: text on bg`);
    assert.ok(contrast(c.text, c.panel) >= 4.5, `${name}: text on panel`);
    assert.ok(contrast(c.accent, c.bg) >= 3, `${name}: accent on bg`);
    assert.equal(c.bg, t.bg);
  }
});

test('render: aspect ratio per size, buttons off without onButton, onButton gets the key', () => {
  const doc = fakeDoc();
  const host = container(doc);
  render(host, spec({ size: 's', rows: [{ m: 'clock' }], buttons: [] }), DATA, 'es');
  assert.equal(host.children[0].style.aspectRatio, '1 / 1');
  render(host, spec({ size: 'm' }), DATA, 'es');
  assert.equal(host.children[0].style.aspectRatio, '2 / 1');
  const pressed = [];
  render(host, spec({ size: 'l', rows: [{ m: 'clock' }], buttons: ['talk', 'app'] }), DATA, 'es', { onButton: (k) => pressed.push(k) });
  assert.equal(host.children[0].style.aspectRatio, '1 / 1');
  const btns = btnsOf(host.children[0]);
  assert.equal(btns.length, 2);
  btns[1].listeners.click();
  assert.deepEqual(pressed, ['app']);
  render(host, spec({ buttons: ['talk'] }), DATA, 'es');
  assert.equal(btnsOf(host.children[0])[0].disabled, true);
  assert.equal(host.children[0].style['--wv-accent'], THEMES.rosa.accent);
});

test('tick draws at once and its stop function clears the timer', () => {
  const doc = fakeDoc();
  const host = container(doc);
  let calls = 0;
  const stop = tick(host, spec({ rows: [{ m: 'clock' }], buttons: [] }), 'es', () => { calls++; return DATA; }, { every: 60000 });
  assert.equal(calls, 1);
  assert.equal(rowsOf(host.children[0])[0].textContent, '09:05');
  assert.equal(typeof stop, 'function');
  stop();
});

test('widgets-page.js only uses ids that widgets.html has, and never innerHTML', () => {
  const html = readFileSync(join(ANDROID, 'widgets.html'), 'utf8');
  const js = readFileSync(join(ANDROID, 'widgets-page.js'), 'utf8');
  const have = new Set([...html.matchAll(/\sid="([\w-]+)"/g)].map((m) => m[1]));
  const used = new Set([
    ...[...js.matchAll(/\$\(\s*['"]#([\w-]+)['"]\s*\)/g)].map((m) => m[1]),
    ...[...js.matchAll(/getElementById\(\s*['"]([\w-]+)['"]\s*\)/g)].map((m) => m[1]),
    ...[...js.matchAll(/querySelector\(\s*['"]#([\w-]+)['"]\s*\)/g)].map((m) => m[1]),
  ]);
  assert.ok(used.size >= 10, 'the page uses its ids');
  for (const id of used) assert.ok(have.has(id), `#${id} is used by widgets-page.js but not in widgets.html`);
  assert.equal(/innerHTML/.test(js), false, 'the page writes text only');
});
