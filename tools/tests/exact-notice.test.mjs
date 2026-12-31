// (1.17 audit) Con «Alarmas y recordatorios» apagado, Capri avisa UNA vez que el recordatorio puede llegar unos minutos tarde y
// ofrece abrir el ajuste; con «no» se guarda igual y no vuelve a preguntar. En PC (sin ese permiso) no dice nada.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.window = globalThis.window || { dev: {} };
globalThis.matchMedia = globalThis.window.matchMedia = () => ({ matches: false, addEventListener() {} });
const { Chat } = await import('../../app/src/main/assets/capri/src/renderer/js/chat.js');
const lines = await import('../../app/src/main/assets/capri/src/renderer/js/lines.js');

const mkChat = (host, lang = 'es') => {
  const actions = [];
  const chat = Object.create(Chat.prototype);
  chat.host = host;
  chat.panel = { setActions: (a, cb) => actions.push({ a, cb }) };
  chat.brain = { lang, t: { remind: { exactLate: 'tarde', exactOpen: 'Abrir', exactSkip: 'Ahora no' } } };
  return { chat, actions };
};
const later = () => Date.now() + 10 * 60 * 1000;

test('permiso apagado: avisa una vez y ofrece abrir el ajuste', async () => {
  mem.clear();
  let opened = 0;
  const { chat, actions } = mkChat({ exactAlarm: async () => false, exactOpen: async () => { opened++; return true; } });
  assert.match(await chat.exactNotice(later()), /tarde/);
  assert.equal(actions.length, 1);
  assert.deepEqual(actions[0].a.map((x) => x.id), ['yes', 'no']);
  await actions[0].cb('no'); // se guarda igual y no abre nada
  assert.equal(opened, 0);
  assert.equal(await chat.exactNotice(later()), ''); // no insiste
});

test('«abrir» lleva al ajuste', async () => {
  mem.clear();
  let opened = 0;
  const { chat, actions } = mkChat({ exactAlarm: async () => false, exactOpen: async () => { opened++; return true; } });
  await chat.exactNotice(later());
  await actions[0].cb('yes');
  assert.equal(opened, 1);
});

test('con el permiso, en PC o con un aviso inmediato no dice nada', async () => {
  mem.clear();
  assert.equal(await mkChat({ exactAlarm: async () => true }).chat.exactNotice(later()), '');
  assert.equal(await mkChat({}).chat.exactNotice(later()), ''); // PC: sin ese permiso
  assert.equal(await mkChat({ exactAlarm: async () => false }).chat.exactNotice(Date.now() + 30_000), ''); // en 30 s no importa
  assert.equal(mem.get('capri.exactAsked'), undefined); // y no gasta la única vez
});

test('el aviso existe en los 9 idiomas, con sus dos botones', () => {
  for (const l of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) {
    const r = lines.LINES[l]?.remind;
    assert.ok(r?.exactLate && r.exactOpen && r.exactSkip, l);
  }
});
