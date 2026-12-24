import test from 'node:test';
import assert from 'node:assert/strict';

// a page with a fake phone behind it: link.js asks it things through native.js, as on the device
const said = [];
const calls = [];
let paired = { on: true, devices: [{ name: 'Mi PC' }] };
let clip = '';
let fail = null;
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es-MX' }, configurable: true });
globalThis.document = { documentElement: {} };
globalThis.window = globalThis;
window.dev = { panel: { say: (o) => said.push(o.line) } };
window.CapriNative = {
  invoke(id, method, argsJson) {
    const args = JSON.parse(argsJson);
    calls.push([method, args]);
    setTimeout(() => {
      let ok = true, value = null;
      if (method === 'link:state') value = paired;
      else if (method === 'clipboard:read') value = clip;
      else if (method === 'link:send') { if (fail) { ok = false; value = { error: fail }; } else value = { name: 'Mi PC' }; }
      else if (method === 'link:pair') { if (args.code === '0'.repeat(24)) { paired = { on: true, devices: [{ name: 'Casa' }] }; value = { name: 'Casa' }; } else { ok = false; value = { error: 'bad-code' }; } }
      else if (method === 'link:ping') value = { found: true };
      else if (method === 'link:pull') value = { got: 0 };
      else if (method === 'link:forget') { paired = { on: false, devices: [] }; value = true; }
      window.__capri.reply(id, ok, JSON.stringify(value));
    }, 0);
  },
};
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
await import('../../app/src/main/assets/android/native.js');
const { linkAsk } = await import('../../app/src/main/assets/android/link.js');
await wait();

test('not about the link: untouched', () => {
  assert.equal(linkAsk('abre WhatsApp', 'es'), null);
  assert.equal(linkAsk('manda un mensaje a mamá', 'es'), null);
});

test('send with the text after the colon', async () => {
  said.length = 0; calls.length = 0;
  const r = linkAsk('manda a mi compu: https://ejemplo.com/a', 'es');
  assert.equal(r.line, 'Un momento…');
  await wait();
  assert.deepEqual(calls.find((c) => c[0] === 'link:send')[1], { text: 'https://ejemplo.com/a' });
  assert.equal(said.at(-1), 'Enviado a «Mi PC». Le llegó por tu Wi-Fi, cifrado.');
});

test('send "esto": reads what you copied, or says how', async () => {
  said.length = 0; clip = 'hola desde el cel';
  linkAsk('manda esto a mi compu', 'es');
  await wait();
  assert.deepEqual(calls.filter((c) => c[0] === 'link:send').at(-1)[1], { text: 'hola desde el cel' });
  said.length = 0; clip = ''; calls.length = 0;
  linkAsk('send this to my pc', 'en');
  await wait();
  assert.equal(calls.some((c) => c[0] === 'link:send'), false);
  assert.match(said.at(-1), /I don’t know what to send/);
});

test('PC not on the Wi-Fi, and a refusal', async () => {
  said.length = 0; fail = 'not-found';
  linkAsk('manda a mi compu: hola', 'es');
  await wait();
  assert.match(said.at(-1), /No encuentro tu compu/);
  said.length = 0; fail = 'too-big';
  linkAsk('manda a mi compu: hola', 'en');
  await wait();
  assert.equal(said.at(-1), 'I couldn’t send it: it is over 25 MB.');
  fail = null;
});

test('after unpairing nothing is sent, and she says how to pair again', async () => {
  assert.match(linkAsk('desvincula mi compu', 'es').line, /ya no estoy vinculada/);
  await wait();
  calls.length = 0;
  const r = linkAsk('manda a mi compu: hola', 'es');
  await wait();
  assert.match(r.line, /Primero vincula tu compu/);
  assert.equal(calls.some((c) => c[0] === 'link:send'), false);
  assert.match(linkAsk('¿está conectada mi compu?', 'es').line, /Todavía no hay nada vinculado/);
});

test('the code typed in her chat pairs, a wrong one says so', async () => {
  said.length = 0;
  const r = linkAsk('0'.repeat(24), 'es');
  assert.equal(r.line, 'Un momento…');
  await wait();
  assert.match(said.at(-1), /«Casa» quedó vinculada/);
  said.length = 0;
  linkAsk('ABCDEFGHJKMNPQRSTVWXYZ23', 'es');
  await wait();
  assert.match(said.at(-1), /Ese código no sirve/);
});

test('what arrives is said, and the page never opens it', async () => {
  said.length = 0;
  window.__capri.emit('link:received', JSON.stringify({ k: 'link', from: 'Mi PC', text: 'https://x.com' }));
  await wait();
  assert.match(said.at(-1), /te mandó algo: un enlace/);
  assert.equal(calls.some((c) => /open|exec|run/.test(c[0])), false);
});
