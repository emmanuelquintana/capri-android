// «Listas por voz» de punta a punta con un localStorage falso: se agrega, se tacha, se pide «sí» para borrar una lista, se guarda
// en la copia de la cuenta (memory.json) y se manda en silencio a la PC por el enlace. Nada sale a una IA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
let fetched = 0;
globalThis.fetch = () => { fetched++; throw new Error('sin red'); };
const { initLists, listAsk, load } = await import('../../app/src/main/assets/android/lists.js');
const core = await import('../../app/src/main/assets/android/lists-core.js');
const memCore = await import('../../app/src/main/assets/android/memory-core.js');

// a fake phone: the link, the account copy and the listeners
function phone({ linkOn = false, memory = {} } = {}) {
  const sent = [];
  const handlers = {};
  const saved = [];
  const mem = { ...memory };
  const deps = {
    lang: () => 'es',
    readMemory: () => mem,
    saveMemory: (patch) => { saved.push(patch); Object.assign(mem, patch); },
    call: async (name, payload) => {
      if (name === 'link:state') return { on: linkOn, devices: linkOn ? [{ name: 'PC' }] : [] };
      if (name === 'link:send') { sent.push(payload); return { name: 'PC' }; }
      if (name === 'link:pull') return { got: false };
      return null;
    },
    on: (name, fn) => { handlers[name] = fn; },
    openPage: () => 'opened',
  };
  const dev = initLists(deps);
  return { dev, sent, saved, mem, receive: (p) => handlers['link:received']?.(p), ask: (t) => listAsk(t, 'es') };
}
const reset = () => mem.clear();

test('agregar, mirar, tachar, quitar: en su idioma, privado, y sin salir a la red', () => {
  reset();
  const p = phone();
  const a = p.ask('agrega leche y pan al súper');
  assert.match(a.line, /Anotados en Súper: leche y pan\./);
  assert.equal(a.private, true); // se ve aquí, nunca en la copia del chat de la IA
  assert.match(p.ask('¿qué me falta?').line, /En Súper tienes: leche y pan\./);
  assert.match(p.ask('ya compré la leche').line, /Tachado en Súper: leche\./);
  assert.match(p.ask('¿qué me falta?').line, /En Súper tienes: pan\./);
  assert.match(p.ask('quita el pan del súper').line, /Quité de Súper: pan\./);
  assert.match(p.ask('¿qué me falta?').line, /vacía/);
  assert.equal(p.ask('qué hora es'), null);
  assert.equal(fetched, 0);
  assert.ok(load().lists[core.DEFAULT_KEY]);
});

test('borrar una lista entera pide «sí»; «no» no borra nada; «sí» la borra', () => {
  reset();
  const p = phone();
  p.ask('crea una lista de regalos');
  p.ask('agrega libro a la lista de regalos');
  assert.match(p.ask('borra la lista de regalos').line, /¿Borro toda la lista Regalos\? Di «sí»/);
  assert.match(p.ask('no').line, /no borro nada/);
  assert.deepEqual(p.dev.openItems(), [{ list: 'Regalos', text: 'libro' }]);
  p.ask('borra la lista de regalos');
  assert.match(p.ask('sí').line, /borré la lista Regalos/);
  assert.deepEqual(p.dev.openItems(), []);
});

test('lo que se pide con «sí» no se queda esperando: otra frase lo cancela', () => {
  reset();
  const p = phone();
  p.ask('agrega pan');
  p.ask('borra la lista del súper');
  assert.equal(p.ask('otra cosa distinta'), null); // la confirmación se fue
  assert.equal(p.ask('sí'), null);
  assert.deepEqual(p.dev.openItems(), [{ list: 'Súper', text: 'pan' }]);
});

test('window.dev.lists.openItems() es sincrónico y devuelve [{ list, text }] de lo no tachado', () => {
  reset();
  const p = phone();
  p.ask('agrega leche y huevos');
  p.ask('ya compré huevos');
  const open = p.dev.openItems();
  assert.ok(Array.isArray(open));
  assert.deepEqual(open, [{ list: 'Súper', text: 'leche' }]);
  assert.equal(typeof p.dev.book().lists, 'object');
});

test('la copia de la cuenta: se escribe en memory.json (lists) y se mezcla al empezar', () => {
  reset();
  const p = phone({ memory: { lists: core.merge(core.emptyBook(), core.addItems(core.emptyBook(), { key: core.DEFAULT_KEY, name: 'Súper' }, ['café'], Date.now()).book) } });
  assert.deepEqual(p.dev.openItems(), [{ list: 'Súper', text: 'café' }]); // lo de la cuenta llega a este celular
  p.ask('agrega leche');
  const last = p.saved.at(-1);
  assert.ok(last.lists && last.lists.lists[core.DEFAULT_KEY]);
  assert.ok(JSON.parse(mem.get('capri.lists')).lists[core.DEFAULT_KEY].items.leche);
});

test('el enlace: se manda en silencio con la lista; lo que llega se mezcla sin avisar; lo demás se ignora', async () => {
  reset();
  const p = phone({ linkOn: true });
  p.ask('agrega leche');
  await new Promise((r) => setTimeout(r, 1700));
  assert.equal(p.sent.length, 1);
  assert.ok(p.sent[0].text.startsWith('capri-lists/1\n'));
  // lo que llega igual que lo de aquí: no se vuelve a mandar
  p.receive({ k: 'lists', text: p.sent[0].text });
  // lo que llega de otra cosa no es de las listas
  p.receive({ k: 'otra', text: 'hola' });
  // lo de la PC: una cosa más, se guarda aquí y no se avisa
  const pc = core.addItems(core.unpackLink(p.sent[0].text), { key: core.DEFAULT_KEY, name: 'Súper' }, ['pan'], Date.now() + 1).book;
  p.receive({ k: 'lists', text: core.packLink(pc) });
  assert.deepEqual(p.dev.openItems().map((i) => i.text).sort(), ['leche', 'pan']);
  await new Promise((r) => setTimeout(r, 1700));
  assert.equal(p.sent.length, 2); // mandó el cambio que hizo la mezcla, y ya no vuelve a mandar nada
  assert.match(p.sent[1].text, /pan/);
});

test('el enlace apagado: no manda nada, y lo de la cuenta sigue', async () => {
  reset();
  const p = phone({ linkOn: false });
  p.ask('agrega leche');
  await new Promise((r) => setTimeout(r, 1700));
  assert.equal(p.sent.length, 0);
});

test('la copia del chat y de la memoria: forgetPatch deja `lists` como estaba', () => {
  const m = { facts: ['a'], mine: ['a'], gone: [], lists: { v: 1, lists: {} } };
  const merged = { ...m, ...memCore.forgetPatch(m, 'a') };
  assert.deepEqual(merged.lists, m.lists);
  assert.ok(!('lists' in memCore.forgetPatch(m, 'a')));
});

test('link.js no anuncia lo de las listas (la guarda está en el archivo)', () => {
  const src = readFileSync(new URL('../../app/src/main/assets/android/link.js', import.meta.url), 'utf8');
  assert.match(src, /item\?\.k === 'lists'\) return;/);
});
