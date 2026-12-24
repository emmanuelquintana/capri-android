// «Deshacer» (1.17), end to end with a fake localStorage: what she saves by voice or in chat can be taken back once, in reverse order;
// a later change protects it; reminders are removed or restored by id; what cannot be undone (a sent mail) says so; the button shows
// once and for 4 s; and the undo itself is never recorded as a change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const A = '../../app/src/main/assets/android/';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.window = { dev: { panel: { say() {}, setActions() {}, stream() {}, setFace() {} }, chat: { open: false } } };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
const { createUndo } = await import(A + 'undo.js');
const uc = await import(A + 'undo-core.js');
const { expenseAsk } = await import(A + 'expenses.js');
const { habits } = await import(A + 'habits.js');

const clock = { t: 1_000_000 };
const now = () => clock.t;
const fakeReminders = () => ({
  list: [],
  saves: 0,
  sync(l) { this.list = l.map((x) => ({ ...x })); },
  save() { this.saves += 1; },
  add(at, text) { const r = { id: `r${this.list.length + 1}${at}`, at, text }; this.list = [...this.list, r]; this.save(); return r; },
  remove(id) { this.list = this.list.filter((x) => x.id !== id); this.save(); },
});
const setup = (opts = {}) => {
  const reminders = opts.reminders ?? fakeReminders();
  const undo = createUndo({ lang: () => opts.lang ?? 'es', storage: globalThis.localStorage, getReminders: () => reminders, now, ...(opts.restore ? { restore: opts.restore } : {}) });
  return { undo, reminders };
};
// one change made the way asks.js makes it: begin, the handler, end
const change = (undo, fn) => { const t = undo.begin(); const r = fn(); undo.end(t); return r; };
const LINE = (lang, kind) => uc.undoneLine(lang, kind);

test('a expense added, then «deshacer»: the book is as before and she says so', () => {
  mem.clear();
  const { undo } = setup();
  const before = mem.get('capri.expenses') ?? null;
  change(undo, () => expenseAsk('gasté 120 en comida', 'es'));
  assert.ok(mem.get('capri.expenses').includes('120'));
  const r = undo.ask('deshacer');
  assert.equal(r.private, true);
  assert.equal(r.face, 'smug');
  assert.equal(r.line, LINE('es', 'expenses'));
  assert.equal(mem.get('capri.expenses') ?? null, before);
});

test('a correction of the last expense is recorded too, and «deshacer» puts back the one before it', () => {
  mem.clear();
  const { undo } = setup();
  change(undo, () => expenseAsk('gasté 120 en comida', 'es'));
  const with120 = mem.get('capri.expenses');
  const r = change(undo, () => expenseAsk('corrige el último gasto a 300', 'es'));
  assert.match(r.line, /300/);
  assert.match(mem.get('capri.expenses'), /300/);
  assert.equal(undo.ask('deshacer').line, LINE('es', 'expenses'));
  assert.equal(mem.get('capri.expenses'), with120);
});

test('a second «deshacer» with nothing left says so, and a sentence that is not an undo is not answered here', () => {
  mem.clear();
  const { undo } = setup();
  change(undo, () => expenseAsk('gasté 50 en transporte', 'es'));
  undo.ask('deshacer');
  assert.equal(undo.ask('deshacer').line, uc.nothingLine('es'));
  assert.equal(undo.ask('deshacer').face, 'aside');
  assert.equal(undo.ask('qué hora es'), null);
});

test('habits: a habit created and a glass of water logged, then «deshacer» twice', () => {
  mem.clear();
  const { undo } = setup();
  const h = habits({ lang: () => 'es' });
  const before = mem.get('capri.habits') ?? null;
  change(undo, () => h.ask('crea el hábito de meditar'));
  assert.ok(mem.get('capri.habits').includes('Meditar'));
  const created = mem.get('capri.habits');
  change(undo, () => { h.ask('tomé un vaso de agua'); return h.ask('sí'); });
  assert.notEqual(mem.get('capri.habits'), created);
  assert.equal(undo.ask('deshacer').line, LINE('es', 'habits'));
  assert.equal(mem.get('capri.habits'), created);
  assert.equal(undo.ask('deshacer').line, LINE('es', 'habits'));
  assert.equal(mem.get('capri.habits') ?? null, before);
});

test('a change made since is not overwritten: «changed» and the book is untouched, the undo stays for later', () => {
  mem.clear();
  const { undo } = setup();
  change(undo, () => expenseAsk('gasté 120 en comida', 'es'));
  mem.set('capri.expenses', '{"v":1,"currency":"MXN","limit":null,"items":[],"budgets":{"x":1}}'); // you changed the book after it
  const newer = mem.get('capri.expenses');
  assert.equal(undo.ask('deshacer').line, uc.changedLine('es'));
  assert.equal(mem.get('capri.expenses'), newer);
  assert.equal(undo.ask('deshacer').line, uc.changedLine('es')); // still there: nothing was lost
  assert.equal(mem.get('capri.expenses'), newer);
});

test('reminders: an added one is taken away; a removed one comes back as the same object; cancelled by hand: nothing to undo', () => {
  mem.clear();
  const { undo, reminders } = setup();
  change(undo, () => reminders.add(5000, 'tomar agua'));
  assert.equal(reminders.list.length, 1);
  assert.equal(undo.ask('deshacer').line, LINE('es', 'reminders'));
  assert.equal(reminders.list.length, 0);

  const kept = reminders.add(7000, 'llamar a mamá');
  const before = reminders.list.map((x) => ({ ...x }));
  change(undo, () => reminders.remove(kept.id));
  assert.equal(reminders.list.length, 0);
  assert.equal(undo.ask('deshacer').line, LINE('es', 'reminders'));
  assert.deepEqual(reminders.list, before);

  change(undo, () => reminders.add(9000, 'estirar'));
  const cancelled = reminders.list[reminders.list.length - 1];
  reminders.remove(cancelled.id); // her reminder's own «cancel» button, before any undo
  assert.equal(undo.ask('deshacer').line, uc.nothingLine('es'));
  assert.deepEqual(reminders.list, before);
});

test('a mail sent (final) is said to be impossible to undo, and it offers no button', () => {
  mem.clear();
  const { undo } = setup();
  change(undo, () => expenseAsk('gasté 80 en comida', 'es'));
  undo.final('mail');
  assert.equal(undo.takeFresh(), null);
  assert.equal(undo.ask('deshacer').line, uc.finalLine('es', 'mail'));
  // the mail was the last thing: the expense before it is the next one to undo
  assert.equal(undo.ask('deshacer').line, LINE('es', 'expenses'));
});

test('the «Deshacer» button: offered once, within 4 s, with its label in the language, and it undoes the same change', () => {
  mem.clear();
  const { undo } = setup({ lang: 'de' });
  const t = undo.begin();
  expenseAsk('gasté 30 en comida', 'de');
  undo.end(t);
  const offer = undo.takeFresh();
  assert.ok(offer);
  assert.deepEqual(offer.actions, [{ id: 'undo', label: uc.buttonLabel('de') }]);
  assert.equal(undo.takeFresh(), null, 'taken once');
  // the button undoes the change it was made for (through the panel), and the answer goes out
  const r = undo.undoNow();
  assert.equal(r.line, LINE('de', 'expenses'));
  assert.equal(mem.get('capri.expenses') ?? null, null);
});

test('the button expires after 4 s', () => {
  mem.clear();
  const { undo } = setup();
  clock.t = 2_000_000;
  change(undo, () => expenseAsk('gasté 10 en comida', 'es'));
  clock.t += 4001;
  assert.equal(undo.takeFresh(), null);
  change(undo, () => expenseAsk('gasté 11 en comida', 'es'));
  clock.t += 3999;
  assert.ok(undo.takeFresh());
});

test('the button label follows the language', () => {
  for (const lang of uc.UNDO_LANGS) {
    const { undo } = setup({ lang });
    mem.clear();
    change(undo, () => expenseAsk('gasté 12 en comida', lang));
    const offer = undo.takeFresh();
    assert.ok(offer, lang);
    assert.equal(offer.actions[0].label, uc.buttonLabel(lang), lang);
  }
});

test('the undo itself is not recorded as a change: a second «deshacer» does not redo it', () => {
  mem.clear();
  const { undo } = setup();
  change(undo, () => expenseAsk('gasté 40 en comida', 'es'));
  const t = undo.begin();
  const r = undo.ask('deshacer');
  assert.equal(r.line, LINE('es', 'expenses'));
  assert.equal(undo.end(t), null, 'the restore is not recorded');
  assert.equal(mem.get('capri.expenses') ?? null, null);
  assert.equal(undo.ask('deshacer').line, uc.nothingLine('es'));
  assert.equal(mem.get('capri.expenses') ?? null, null);
});

test('restore overrides go through their module, and after() runs once', () => {
  mem.clear();
  const written = [];
  let after = 0;
  const { undo } = setup({ restore: { 'capri.expenses': (raw) => { written.push(raw); if (raw == null) mem.delete('capri.expenses'); else mem.set('capri.expenses', raw); }, after: () => { after += 1; } } });
  change(undo, () => expenseAsk('gasté 15 en comida', 'es'));
  undo.ask('deshacer');
  assert.deepEqual(written, [null]);
  assert.equal(after, 1);
});

test('clear() empties the stack and the button', () => {
  mem.clear();
  const { undo } = setup();
  change(undo, () => expenseAsk('gasté 16 en comida', 'es'));
  undo.clear();
  assert.equal(undo.takeFresh(), null);
  assert.equal(undo.ask('deshacer').line, uc.nothingLine('es'));
});

test('a broken reminders object never throws out of begin/end', () => {
  mem.clear();
  const { undo } = setup({ reminders: { get list() { throw new Error('boom'); } } });
  const t = undo.begin();
  assert.doesNotThrow(() => undo.end(t));
  assert.equal(undo.end(undefined), null);
});

// ---- the wiring, read as text (asks.js, listen.js, chat.js and host.js load browser modules, so they are not imported here)
const read = (p) => readFileSync(new URL(A + p, import.meta.url), 'utf8');
const CHAT = readFileSync(new URL('../../app/src/main/assets/capri/src/renderer/js/chat.js', import.meta.url), 'utf8');
test('asks.js: the wrapper records the change, the inner handler answers «deshacer» before the bills', () => {
  const s = read('asks.js');
  assert.match(s, /export function extraAsk\(text, lang\)/);
  assert.match(s, /function extraAskInner\(text, lang\)/);
  assert.match(s, /u\.begin\(\)/);
  assert.match(s, /u\.end\(token\)/);
  assert.match(s, /window\.dev\?\.undo\?\.ask\(said\)/);
  assert.ok(s.indexOf('window.dev?.undo?.ask(said)') < s.indexOf('window.dev?.bills?.ask(said)'));
  assert.match(s, /takeFresh\(\)[\s\S]{0,120}setActions\(offer\.actions, offer\.onAction\)/);
});
test('listen.js: the answer offers the button, and the call marks are there', () => {
  const s = read('listen.js');
  assert.match(s, /window\.dev\?\.undo\?\.takeFresh\(\)/);
  assert.match(s, /actions: offer\?\.actions, onAction: offer\?\.onAction/);
  assert.match(s, /undo\?\.final\?\.\('call'\)/);
});
test('chat.js: doNow records the change through doNowInner; the reminder «cancel» button in after() is still there', () => {
  assert.match(CHAT, /async doNow\(asked\) \{[\s\S]*?this\.doNowInner\(asked\)[\s\S]*?u\?\.end\?\.\(t\)/);
  assert.match(CHAT, /async doNowInner\(asked\)/);
  const after = CHAT.slice(CHAT.indexOf('async after(raw, answer'), CHAT.indexOf('async after(raw, answer') + 900);
  assert.match(after, /id: 'cancel', label: tr\.cancel/);
  assert.match(after, /this\.reminders\.remove\(done\.reminder\)/);
});
test('host.js: createUndo after the modules it restores, with the three store overrides', () => {
  const h = read('host.js');
  assert.match(h, /import \{ createUndo \} from '\.\/undo\.js'/);
  assert.match(h, /window\.dev\.undo = createUndo\(/);
  assert.ok(h.indexOf('window.dev.undo = createUndo(') > h.indexOf('window.dev.calendar = calendarMode('));
  assert.match(h, /'capri\.lists': \(raw\) => restoreListsRaw\(raw\)/);
  assert.match(h, /'capri\.bills': \(raw\) => saveBills\(raw\)/);
  assert.match(h, /'capri\.calendar': \(raw\) => restoreCalendarRaw\(raw\)/);
});
test('mail, message and call: one guarded line each at the success point', () => {
  assert.match(read('mail-reply.js'), /undo\?\.final\?\.\('mail'\)/);
  assert.match(read('phone-act.js'), /undo\?\.final\?\.\('message'\)/);
  assert.match(read('listen.js'), /undo\?\.final\?\.\('call'\)/);
});
test('undoById (1.17, the native Chat tab button): the top change is undone by its id; an older or other id restores nothing', () => {
  mem.clear();
  const { undo } = setup();
  const before = mem.get('capri.expenses') ?? null;
  change(undo, () => expenseAsk('gasté 120 en comida', 'es'));
  const with120 = mem.get('capri.expenses');
  change(undo, () => expenseAsk('gasté 50 en café', 'es'));
  const withBoth = mem.get('capri.expenses');
  const offer = undo.takeFresh();
  assert.equal(offer.entry.id, '2');
  // the first change is not on top: its id does nothing and the book stays as it is
  assert.equal(undo.undoById('1'), null);
  assert.equal(mem.get('capri.expenses'), withBoth);
  assert.equal(undo.undoById('nope'), null);
  assert.equal(mem.get('capri.expenses'), withBoth);
  // the top one: undone, and she says so
  const r = undo.undoById(offer.entry.id);
  assert.deepEqual(r, { line: LINE('es', 'expenses'), face: 'smug' });
  assert.equal(mem.get('capri.expenses'), with120);
  // once taken back, the same id is no longer on top
  assert.equal(undo.undoById('2'), null);
  // the one before is now on top and can be taken back by its own id
  assert.equal(undo.undoById('1').line, LINE('es', 'expenses'));
  assert.equal(mem.get('capri.expenses') ?? null, before);
  assert.ok(Object.keys(undo).includes('undoById'));
});
test('the native Chat tab undo is wired: appchat.js, the bridge, AppChat.kt and ChatTab.kt', () => {
  const ac = read('appchat.js');
  assert.match(ac, /undoId/);
  assert.match(ac, /on\('app:undo'/);
  assert.match(ac, /appchat:undone/);
  assert.match(ac, /takeFresh\?\.\(\)/);
  const kt = (f) => readFileSync(new URL('../../app/src/main/java/io/github/emmanuelquintana/capri/' + f, import.meta.url), 'utf8');
  assert.match(kt('HostBridge.kt'), /"appchat:undone" -> AppChat\.undone\(obj\(args\)\)/);
  assert.match(kt('AppChat.kt'), /undoneListener/);
  assert.match(kt('AppChat.kt'), /"app:undo"/);
  assert.match(kt('ChatTab.kt'), /undoneListener/);
  assert.match(kt('ChatTab.kt'), /undoRow/);
  assert.match(kt('MainActivity.kt'), /AppChat\.undoneListener = null/);
});
