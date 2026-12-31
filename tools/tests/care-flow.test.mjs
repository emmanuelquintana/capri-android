// «Cuidar mi dinero» de punta a punta (1.18): decir la frase, que se guarde, que queden los recordatorios y que siga ahí al reabrir.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const rem = { list: [], add(at, text, extra = {}) { const r = { id: `r${this.list.length}${Math.random()}`, at, text, ...extra }; this.list.push(r); return r; }, remove(id) { this.list = this.list.filter((r) => r.id !== id); }, edit(id, p) { this.list = this.list.map((r) => (r.id === id ? { ...r, ...p } : r)); } };
const said = [];
globalThis.window = { dev: { reminders: rem } };
globalThis.document = { hidden: true };
const { care } = await import('../../app/src/main/assets/android/care.js');
const open = () => care({ lang: () => 'es', say: (l) => said.push(l) });
const D = 86400000;

test('a goal: made, filled, asked, finished, and its Monday reminder follows', () => {
  let c = open();
  assert.equal(c.ask('ahorré 200'), null); // no goals yet: not ours
  const a = c.ask('quiero juntar 3000 para mi laptop en junio');
  assert.match(a.line, /Meta «Laptop»/);
  assert.equal(a.private, true);
  assert.equal(rem.list.filter((r) => r.mc?.startsWith('g:')).length, 1);
  c = open(); // reopen
  assert.match(c.ask('ahorré 1000').line, /llevas/);
  assert.match(c.ask('cómo va mi meta').line, /Laptop/);
  assert.match(c.ask('saqué 100 de mi meta').line, /Quité/);
  assert.match(c.ask('ahorré 5000').line, /lograste/);
  assert.equal(rem.list.filter((r) => r.mc?.startsWith('g:')).length, 0); // a finished goal asks for nothing
});

test('a warranty: kept, warned 30/7/1 days before, listed, removed', () => {
  const c = open();
  const when = new Date(Date.now() + 100 * D);
  const text = `la garantía de la lavadora vence el ${when.getDate()}/${when.getMonth() + 1}/${when.getFullYear()}`;
  assert.match(c.ask(text).line, /Lavadora/);
  assert.equal(rem.list.filter((r) => r.mc?.startsWith('w:')).length, 3);
  assert.match(c.ask('qué garantías tengo').line, /Lavadora/);
  assert.match(c.ask('borra la garantía de la lavadora').line, /Quité/);
  assert.equal(rem.list.filter((r) => r.mc?.startsWith('w:')).length, 0);
});

test('subscriptions: she asks about the one that repeats and keeps your answer', () => {
  const t = Date.now();
  store['capri.expenses'] = JSON.stringify({ v: 1, currency: 'MXN', limit: null, budgets: {}, items: [95, 64, 33, 2].map((d, i) => ({ id: `n${i}`, t: t - d * D, a: 199, c: 'MXN', k: 'fun', n: 'Netflix' })) });
  const c = open();
  const a = c.ask('qué suscripciones tengo');
  assert.match(a.line, /Netflix/);
  assert.match(a.line, /¿Todavía lo usas\?/);
  const no = c.ask('no');
  assert.match(no.line, /Cancélalo/);
  assert.ok(rem.list.some((r) => r.mc === 's:netflix'), 'a reminder the day before the next charge');
  assert.equal(c.ask('ya no uso mi bici'), null); // not one of her subscriptions
  assert.match(c.ask('cancelé Netflix').line, /cancelada/);
  assert.equal(rem.list.some((r) => r.mc === 's:netflix'), false);
});

test('warranty photo: offered after saving, kept only in the local store, shown back, removed with the warranty', async () => {
  const photo = await import('../../app/src/main/assets/android/care-photo.js');
  const kept = new Map();
  photo.useStore({ get: async (id) => kept.get(id), put: async (id, v) => { kept.set(id, v); }, del: async (id) => { kept.delete(id); }, count: async () => kept.size });
  photo.useShrink(async (img) => (img === 'bad' ? null : 'data:image/jpeg;base64,QUJD'));
  const c = open();
  const when = new Date(Date.now() + 200 * D);
  const a = c.ask(`la garantía de la tele vence el ${when.getDate()}/${when.getMonth() + 1}/${when.getFullYear()}`);
  assert.match(a.line, /mándame la foto/);
  assert.equal(c.wantsPhoto('te mando algo'), true); // she just asked: the next picture is the warranty's
  assert.match((await c.attachPhoto('bad')).line, /No pude guardar/);
  assert.equal(kept.size, 0);
  assert.match(c.ask('agrega la foto a la garantía de la tele').line, /mándame la foto/);
  assert.match((await c.attachPhoto('xyz')).line, /guardé la foto de Tele/);
  assert.equal(kept.size, 1);
  assert.equal(JSON.parse(store['capri.care']).warr.find((w) => w.name === 'Tele').photo, true);
  assert.equal(JSON.stringify(Object.values(store)).includes('QUJD'), false, 'the picture never goes in localStorage');
  assert.equal(c.wantsPhoto('hola'), false);
  assert.match(c.ask('borra la garantía de la tele').line, /Quité/);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(kept.size, 0);
});
