// Correos de punta a punta (auditoría 1.17) con un teléfono falso: «¿qué correos tengo?», «contesta ese correo» → borrador → «sí» → se abre tu correo.
import test from 'node:test';
import assert from 'node:assert/strict';
const calls = [];
let mails = [];
let state = { on: true, reply: true, allowed: true, ai: false, control: false };
let composed = null;
globalThis.window = {
  CapriNative: {
    invoke(id, method, json) {
      calls.push(method);
      const args = JSON.parse(json);
      const out = method === 'mail:state' ? state : method === 'mail:last' ? mails : method === 'mail:compose' ? (composed = args, 'opened') : null;
      queueMicrotask(() => globalThis.window.__capri.reply(id, true, JSON.stringify(out)));
    },
  },
};
const { mailReplyMode } = await import('../../app/src/main/assets/android/mail-reply.js');
const mode = () => mailReplyMode({ lang: () => 'es' });
const mail = (sender, subject, text = '') => ({ sender, subject, text, app: 'Gmail', pkg: 'com.google.android.gm' });

test('«qué correos tengo»: remitente y asunto, nunca el texto; los sensibles solo se cuentan', async () => {
  mails = [mail('Ana López <ana@x.com>', 'Reunión mañana', 'TEXTO PRIVADO'), mail('Mi banco', 'Tu código 123456')];
  const r = mode().ask('qué correos tengo');
  assert.equal(r.private, true);
  const line = await r.later;
  assert.match(line, /Ana/); assert.match(line, /Reunión mañana/);
  assert.doesNotMatch(line, /TEXTO PRIVADO|123456/);
});

test('sin correos o con la función apagada, dice qué hacer', async () => {
  mails = [];
  assert.match(await mode().ask('tengo correos nuevos').later, /No he visto correos/);
  state = { ...state, reply: false };
  assert.match(await mode().ask('qué correos tengo').later, /Responder correos/);
  state = { ...state, reply: true };
});

test('contestar: borrador, «sí» abre tu correo con destinatario, asunto y texto; «no» no abre nada', async () => {
  mails = [mail('Ana López <ana@x.com>', 'Reunión mañana', '¿Vienes?')];
  composed = null;
  let m = mode();
  const draft = await m.ask('contesta ese correo diciendo que sí').later;
  assert.match(draft, /Ana/); assert.match(draft, /¿La preparo en tu correo\?/);
  const yes = m.answer('sí');
  assert.ok(yes); await yes.later;
  assert.equal(composed.to, 'ana@x.com');
  assert.match(composed.subject, /^Re: /i);
  assert.ok(composed.body.length > 3);
  // «no»
  composed = null;
  m = mode();
  await m.ask('contesta ese correo').later;
  assert.match(m.answer('no').line, /no la preparo/i);
  assert.equal(composed, null);
});
