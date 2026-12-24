// «Listas por voz» de punta a punta con un localStorage falso: se agrega, se tacha, se pide «sí» para borrar una lista, se guarda
// en la copia de la cuenta (memory.json) y se manda en silencio a la PC por el enlace. Nada sale a una IA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const mem = new Map();
globalThis.window = {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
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

// ---- dos aparatos (el celular y la PC) con reloj virtual, cola de la PC y enlace de mentira ----
// Cada aparato es una instancia propia de lists.js (import con ?boot=). Los temporizadores son de un reloj virtual, y la
// cola de la PC se vacía cada 45 s como el celular la pide (y como link.rs la reemplaza: un solo libro por celular).
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LISTS_HEAD = 'capri-lists/1\n';

async function world() {
  const real = { now: Date.now, st: globalThis.setTimeout, si: globalThis.setInterval, ct: globalThis.clearTimeout, ci: globalThis.clearInterval, ls: globalThis.localStorage };
  const w = { now: real.now(), tasks: [], cur: null, seq: 0, boots: 0, devs: {}, outbox: [], sends: 0 };
  const add = (dev, ms, fn, every = 0) => { const t = { id: ++w.seq, at: w.now + ms, every, fn, dev, dead: false }; w.tasks.push(t); return t; };
  const store = () => w.devs[w.cur].store;
  globalThis.setTimeout = (fn, ms = 0) => add(w.cur, ms, fn);
  globalThis.setInterval = (fn, ms = 0) => add(w.cur, ms, fn, ms);
  globalThis.clearTimeout = globalThis.clearInterval = (t) => { if (t && typeof t === 'object') t.dead = true; };
  Date.now = () => w.now;
  globalThis.localStorage = {
    getItem: (k) => store().get(k) ?? null,
    setItem: (k, v) => { store().set(k, String(v)); },
    removeItem: (k) => { store().delete(k); },
  };
  w.restore = () => {
    globalThis.setTimeout = real.st; globalThis.setInterval = real.si;
    globalThis.clearTimeout = real.ct; globalThis.clearInterval = real.ci;
    Date.now = real.now; globalThis.localStorage = real.ls;
  };
  w.as = (name, fn) => { const prev = w.cur; w.cur = name; try { return fn(); } finally { w.cur = prev; } };
  w.deliver = (name, text) => w.as(name, () => w.devs[name].receive?.({ k: 'lists', text }));
  const callFor = (name) => async (fn, payload) => {
    if (fn === 'link:state') return { on: true, devices: [{ name: 'x' }] };
    if (fn === 'link:pull') return { got: false };
    if (fn !== 'link:send') return null;
    w.sends++;
    if (name === 'pc') { // la PC lo pone en su cola para el celular: reemplaza al libro que esperaba (como link.rs)
      w.outbox = w.outbox.filter((o) => !o.text.startsWith(LISTS_HEAD));
      w.outbox.push({ at: w.now, text: payload.text });
      return { queued: 1 };
    }
    if (!w.devs.pc?.up) throw new Error('la PC está apagada'); // el celular manda directo a la PC
    w.deliver('pc', payload.text);
    return { name: 'PC' };
  };
  w.boot = async (name, pc = false) => {
    const dev = w.devs[name] || (w.devs[name] = { name, store: new Map(), mem: {}, handlers: {}, api: null, receive: null });
    dev.up = true;
    dev.receive = (p) => dev.handlers['link:received']?.(p);
    const mod = await import(`../../app/src/main/assets/android/lists.js?boot=${name}-${++w.boots}`);
    w.as(name, () => {
      globalThis.window.capriDesktop = pc;
      dev.api = mod.initLists({
        readMemory: () => dev.mem, saveMemory: (patch) => Object.assign(dev.mem, patch), lang: () => 'es',
        call: callFor(name), on: (ev, fn) => { dev.handlers[ev] = fn; }, openPage: () => null,
      });
    });
    return dev;
  };
  w.down = (name) => { w.devs[name].up = false; w.devs[name].receive = null; for (const t of w.tasks) if (t.dev === name) t.dead = true; };
  w.flag = (name, key) => w.devs[name].store.get(key) ?? null;
  w.items = (name) => w.as(name, () => w.devs[name].api.openItems().map((i) => `${i.list}:${i.text}`).sort());
  w.run = async (ms) => {
    const end = w.now + ms;
    for (;;) {
      w.tasks = w.tasks.filter((t) => !t.dead);
      const due = w.tasks.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      w.now = Math.max(w.now, due.at);
      if (due.every) due.at = w.now + due.every; else due.dead = true;
      const prev = w.cur; w.cur = due.dev;
      try { due.fn(); await new Promise((r) => setImmediate(r)); } finally { w.cur = prev; }
    }
    w.now = end;
  };
  // el enlace: la cola de la PC se vacía cada 45 s si el celular está encendido; lo que pasa de un día se pierde
  add('net', 45 * 1000, () => {
    w.outbox = w.outbox.filter((o) => w.now - o.at < DAY);
    if (!w.devs.phone?.up) return;
    const items = w.outbox;
    w.outbox = [];
    for (const it of items) w.deliver('phone', it.text);
  }, 45 * 1000);
  return w;
}

test('celular y PC convergen: nada se pierde si uno está apagado, y al final ya no se manda nada', async () => {
  const w = await world();
  try {
    await w.boot('phone');
    w.as('phone', () => w.devs.phone.api.ask('agrega leche'));
    await w.run(5 * MIN); // la PC está apagada: el cambio queda pendiente (dirty) y se reintenta
    assert.equal(w.flag('phone', 'capri.lists.dirty'), '1');
    await w.boot('pc', true);
    await w.run(10 * MIN);
    assert.equal(w.flag('phone', 'capri.lists.dirty'), null);
    assert.equal(w.flag('pc', 'capri.lists.dirty'), null);
    assert.equal(w.flag('pc', 'capri.lists.unconfirmed'), null, 'el celular contestó lo de la PC');
    assert.deepEqual(w.items('phone'), ['Súper:leche']);
    assert.deepEqual(w.items('pc'), ['Súper:leche']);
    const settled = w.sends;
    await w.run(2 * HOUR);
    assert.equal(w.sends, settled, 'ya convergieron: no vuelven a mandar');
    assert.ok(settled < 20, `pocos mensajes para converger (${settled})`);

    // la PC cambia mientras el celular está apagado más de un día: la PC la vuelve a poner en la cola cada 15 min
    w.down('phone');
    w.as('pc', () => w.devs.pc.api.ask('agrega pan'));
    await w.run(30 * HOUR);
    await w.boot('phone');
    await w.run(10 * MIN);
    assert.deepEqual(w.items('phone'), ['Súper:leche', 'Súper:pan']);
    assert.equal(w.flag('pc', 'capri.lists.unconfirmed'), null);
    const again = w.sends;
    await w.run(2 * HOUR);
    assert.equal(w.sends, again, 'otra vez en silencio');

    // los dos cambian a la vez
    w.as('phone', () => w.devs.phone.api.ask('agrega huevos'));
    w.as('pc', () => w.devs.pc.api.ask('agrega cebolla'));
    await w.run(10 * MIN);
    const want = ['Súper:cebolla', 'Súper:huevos', 'Súper:leche', 'Súper:pan'];
    assert.deepEqual(w.items('phone'), want);
    assert.deepEqual(w.items('pc'), want);
    const last = w.sends;
    await w.run(2 * HOUR);
    assert.equal(w.sends, last);
    assert.ok(w.sends - again < 30, `pocos mensajes en total (${w.sends - again} para dos cambios)`);
  } finally {
    w.restore();
  }
});

test('lo que llega y no cambia nada: la PC se calla; el celular contesta igual (esa respuesta es la confirmación)', async () => {
  const w = await world();
  try {
    await w.boot('phone');
    await w.boot('pc', true);
    w.as('phone', () => w.devs.phone.api.ask('agrega leche'));
    await w.run(10 * MIN);
    assert.equal(w.flag('pc', 'capri.lists.unconfirmed'), null);
    const text = LISTS_HEAD + JSON.stringify(JSON.parse(w.devs.pc.store.get('capri.lists')));
    const before = w.sends;
    w.deliver('pc', text);
    await w.run(10 * MIN);
    assert.equal(w.sends, before, 'la PC no contesta lo que no le cambia nada');
    w.deliver('phone', text);
    await w.run(10 * MIN);
    assert.equal(w.sends, before + 1, 'el celular contesta siempre');
  } finally {
    w.restore();
  }
});
