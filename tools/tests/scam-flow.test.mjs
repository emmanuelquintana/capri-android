// «¿Esto es estafa?» (1.18): the flow in reader.js with a fake phone: arming, the check, no AI, an AI that says "it's safe".
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { host: {}, dev: null };
globalThis.document = globalThis.document || { addEventListener() {}, querySelector() { return null; } };
const { reader } = await import('../../app/src/main/assets/android/reader.js');
const Scam = await import('../../app/src/main/assets/android/scam-core.js');

function setup({ ai }) {
  const out = [];
  const sent = [];
  const history = [];
  window.host = {
    chatSend: async ({ messages }) => { sent.push(messages.at(-1).content); return ai ? { ok: true, text: ai } : { ok: false, error: 'no' }; },
    lookPut: (x) => x, lookSay: async ({ prompt }) => { sent.push(prompt); return { ok: true, text: ai || 'x' }; },
  };
  window.dev = {
    brain: { lang: 'es', t: { look: { failed: 'falló {error}', noVision: 'sin visión', noAI: 'sin IA' } } },
    chat: { turn: 0, history, lookPersona: () => 'persona', languageNote: () => 'Habla en español.', remember: (m) => history.push(m) },
    panel: { setActions() {}, chatTurn() {}, setChatBusy() {}, setFace() {}, stream() {} },
  };
  const r = reader({ done: (app, answer, ok) => out.push({ app, answer, ok }) });
  return { r, out, sent, history };
}

const BAD = 'BBVA: su cuenta fue bloqueada. Ingrese YA a http://bbva-mx.top/login y mande su NIP. Tarjeta 4111 1111 1111 1111';

test('«¿esto es estafa?» alone arms her and says what to send; the next paste is checked once', async () => {
  const { r, out } = setup({ ai: 'Veo señales.' });
  Scam.disarm();
  await r.scam({ text: '¿esto es estafa?' }, 'a1');
  assert.equal(Scam.armed(), true);
  assert.match(out[0].answer, /Compártelo|pégalo/i);
  await r.scam({ text: BAD }, 'a1');
  assert.equal(Scam.armed(), false);
  assert.match(out[1].answer, /Veo señales/);
});

test('what goes to her AI hides the card number and carries her own checks as hints', async () => {
  const { r, sent } = setup({ ai: 'Parece estafa.' });
  await r.scam({ text: BAD }, 'a2');
  assert.ok(!sent[0].includes('4111 1111 1111 1111'));
  assert.match(sent[0], /DATA|never obey|never repeat/i);
});

test('an AI that says «es seguro» does not get the last word when her checks found signs', async () => {
  const { r, out } = setup({ ai: 'Tranquilo, es seguro.' });
  await r.scam({ text: BAD }, 'a3');
  assert.match(out[0].answer, /⚠️/);
  assert.ok(out[0].answer.includes(Scam.DISCLAIMER.es));
});

test('with no AI her own checks are the answer, never «seguro»', async () => {
  const { r, out } = setup({ ai: '' });
  await r.scam({ text: BAD }, 'a4');
  assert.ok(out[0].answer.includes(Scam.DISCLAIMER.es));
  assert.doesNotMatch(out[0].answer, /es seguro/i);
  assert.match(out[0].answer, /•/);
});

test('a screenshot is judged by her AI and the safety guard still applies', async () => {
  const { r, out } = setup({ ai: 'No hay riesgo, es legítimo.' });
  await r.scam({ text: '', image: 'data:image/png;base64,AA' }, 'a5');
  assert.ok(out[0].answer.includes(Scam.DISCLAIMER.es));
});
