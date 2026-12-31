import test from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../../app/src/main/assets/android/carmode-core.js');

const confirming = { phase: 'confirming', who: 'Ana', app: 'WhatsApp', body: 'ya voy', retried: false, until: 1e12 };
const offered = { phase: 'offered', who: 'Ana', app: 'WhatsApp', text: 'ya llegué', canReply: true, hidden: false, locked: false, until: 1e12 };
const dictating = { phase: 'dictating', who: 'Ana', app: 'WhatsApp', until: 1e12 };
const heard = (said, lang, state = confirming, carOn = true) => C.next(state, { type: 'heard', said, lang, carOn }, 1000);
const msg = (item, extra = {}) => C.next(C.idle(), { type: 'message', item: { who: 'Ana', app: 'WhatsApp', text: 'ya llegué', canReply: true, ...item }, lang: 'es', ...extra }, 0);

test('every language has every line, and the lines are filled in', () => {
  const keys = Object.keys(C.T.es);
  for (const lg of Object.keys(C.T)) {
    assert.deepEqual(Object.keys(C.T[lg]).sort(), keys.slice().sort(), lg);
    for (const k of keys) assert.ok(C.T[lg][k].length > 0, `${lg}.${k}`);
  }
  assert.equal(Object.keys(C.T).length, 9);
  assert.equal(C.line('es', 'confirm', { body: 'ya voy' }), 'Le digo: «ya voy». ¿Lo envío?');
  assert.equal(C.line('xx', 'sent'), 'Sent.'); // unknown language: English
  assert.equal(C.line('en', 'sent'), 'Sent.');
});

const SAMPLES = {
  es: { yes: 'sí', no: 'no', dictate: 'contesta', reply: 'dile que ya voy', body: 'ya voy', read: 'léeme los mensajes', change: 'cámbialo' },
  en: { yes: 'yes', no: 'no', dictate: 'reply', reply: 'tell him that I am on my way', body: 'i am on my way', read: 'read my messages', change: 'change it' },
  fr: { yes: 'oui', no: 'non', dictate: 'réponds', reply: 'dis-lui que j arrive', body: 'j arrive', read: 'lis mes messages', change: 'change ça' },
  pt: { yes: 'sim', no: 'não', dictate: 'responde', reply: 'diz pra ana que já vou', body: 'já vou', read: 'lê as mensagens', change: 'muda isso' },
  ru: { yes: 'да', no: 'нет', dictate: 'ответь', reply: 'скажи что я уже иду', body: 'я уже иду', read: 'прочитай мои сообщения', change: 'другое' },
  vi: { yes: 'ừ', no: 'không', dictate: 'trả lời', reply: 'nhắn cho ana là tôi tới', body: 'tôi tới', read: 'đọc tin nhắn', change: 'đổi' },
  ja: { yes: 'はい', no: 'いいえ', dictate: '返信して', reply: '明日行くって伝えて', body: '明日行く', read: 'メッセージを読んで', change: '変えて' },
  de: { yes: 'ja', no: 'nein', dictate: 'antworte', reply: 'sag ihm dass ich komme', body: 'ich komme', read: 'lies mir meine Nachrichten vor', change: 'ändere das' },
  it: { yes: 'sì', no: 'no', dictate: 'rispondi', reply: 'dille che arrivo', body: 'arrivo', read: 'leggimi i messaggi', change: 'cambialo' },
};

test('the nine languages: yes, no, dictate, reply-with, read, change', () => {
  for (const [lg, s] of Object.entries(SAMPLES)) {
    assert.equal(C.parseTurn(confirming, s.yes, lg).kind, 'yes', `${lg} yes`);
    assert.equal(C.parseTurn(confirming, s.no, lg).kind, 'no', `${lg} no`);
    assert.equal(C.parseTurn(offered, s.yes, lg).kind, 'dictate', `${lg} yes in offered = dictate`);
    assert.equal(C.parseTurn(confirming, s.dictate, lg).kind, 'dictate', `${lg} dictate`);
    const r = C.parseTurn(offered, s.reply, lg);
    assert.equal(r.kind, 'reply-with', `${lg} reply-with`);
    assert.equal(r.body, s.body, `${lg} body`);
    assert.equal(C.parseTurn(confirming, s.read, lg).kind, 'read', `${lg} read`);
    assert.equal(C.parseTurn(confirming, s.change, lg).kind, 'change', `${lg} change`);
  }
});

test('the reply words are not a yes on their own and «sí» in offered asks for the text', () => {
  assert.equal(C.parseTurn({ phase: 'offered' }, 'sí', 'es').kind, 'dictate');
  assert.equal(C.parseTurn({ phase: 'confirming' }, 'sí', 'es').kind, 'yes');
  assert.equal(C.parseTurn({ phase: 'offered' }, 'luego', 'es').kind, 'no');
  assert.equal(C.parseTurn({ phase: 'confirming' }, 'cuéntame un chiste', 'es').kind, 'none');
});

test('body cleaning: spaces, punctuation, leading «que», length', () => {
  assert.equal(C.parseTurn(offered, 'dile   que   ya   voy!!', 'es').body, 'ya voy');
  assert.equal(C.parseTurn(offered, 'Capri, dile que Llego a las 5', 'es').body, 'llego a las 5');
  assert.equal(C.parseTurn(offered, 'dile que ' + 'a'.repeat(900), 'es').body.length, 500);
  assert.equal(C.parseTurn(offered, 'dile que sí, ya llegué', 'es').body, 'sí ya llegué');
});

test('a message: read aloud with the question, and the reply is asked for, never sent', () => {
  const o = msg({});
  assert.equal(o.say, 'Ana te escribió por WhatsApp: ya llegué. ¿Le contestas?');
  assert.equal(o.state.phase, 'offered');
  assert.equal(o.send, null);
  const d = C.next(o.state, { type: 'heard', said: 'sí', lang: 'es', carOn: true }, 10);
  assert.equal(d.say, 'Dime qué le digo.');
  assert.equal(d.state.phase, 'dictating');
  const c = C.next(d.state, { type: 'heard', said: 'ya voy', lang: 'es', carOn: true }, 20);
  assert.equal(c.say, 'Le digo: «ya voy». ¿Lo envío?');
  assert.equal(c.state.phase, 'confirming');
  assert.equal(c.send, null); // asked, not sent
  const sent = C.next(c.state, { type: 'heard', said: 'sí', lang: 'es', carOn: true }, 30);
  assert.deepEqual(sent.send, { who: 'Ana', text: 'ya voy' });
  assert.equal(sent.state.phase, 'idle');
});

test('hard rule: a send only from confirming with a yes; every other speech and state never sends', () => {
  const allSaid = ['sí', 'yes', 'envíalo', 'dile que ya voy', 'no', 'cámbialo', 'contesta', 'hmm', 'léeme los mensajes', 'ok'];
  for (const state of [offered, dictating, { phase: 'idle', until: 0 }]) {
    for (const said of allSaid) {
      const r = C.next(state, { type: 'heard', said, lang: 'es', carOn: true }, 5);
      assert.equal(r.send, null, `${state.phase} + ${said}`);
    }
  }
  for (const said of allSaid.filter((s) => !['sí', 'yes', 'envíalo', 'ok'].includes(s))) {
    assert.equal(C.next(confirming, { type: 'heard', said, lang: 'es', carOn: true }, 5).send, null, `confirming + ${said}`);
  }
  assert.ok(C.next(confirming, { type: 'heard', said: 'envíalo', lang: 'es', carOn: true }, 5).send);
  assert.ok(C.next(confirming, { type: 'heard', said: 'ok', lang: 'es', carOn: true }, 5).send);
});

test('a «no» at each step drops it, and nothing is sent', () => {
  assert.equal(heard('no', 'es', offered).say, 'Listo.');
  assert.equal(heard('no', 'es', dictating).say, 'Listo.');
  const c = heard('no', 'es', confirming);
  assert.equal(c.say, 'Vale, no lo envío.');
  assert.equal(c.send, null);
  assert.equal(c.state.phase, 'idle');
});

test('«cámbialo» asks what to say again; «dile que X» in confirming replaces the text', () => {
  const c = heard('cámbialo', 'es');
  assert.equal(c.say, 'Dime qué le digo.');
  assert.equal(c.state.phase, 'dictating');
  const r = heard('dile que llego tarde', 'es');
  assert.equal(r.state.phase, 'confirming');
  assert.equal(r.state.body, 'llego tarde');
  assert.equal(r.say, 'Le digo: «llego tarde». ¿Lo envío?');
});

test('ambiguous speech while confirming is asked once, then dropped without a send', () => {
  const first = heard('hmm qué dices', 'es');
  assert.equal(first.say, '¿Lo envío? Di sí o no.');
  assert.equal(first.state.phase, 'confirming');
  assert.equal(first.send, null);
  const second = heard('mmm no sé', 'es', first.state);
  assert.equal(second.say, 'Listo.');
  assert.equal(second.state.phase, 'idle');
  assert.equal(second.send, null);
});

test('expiry: 30 s of silence drops it quietly; a late yes is not a send', () => {
  const s = msg({}).state;
  assert.equal(C.next(s, { type: 'tick' }, s.until - 1).expired, false);
  const t = C.next(s, { type: 'tick' }, s.until);
  assert.equal(t.expired, true);
  assert.equal(t.say, '');
  assert.equal(t.state.phase, 'idle');
  const late = C.next(confirming, { type: 'heard', said: 'sí', lang: 'es', carOn: true }, 1e12 + 1);
  assert.equal(late.send, null);
  assert.equal(late.expired, true);
  assert.equal(late.ignored, true);
});

test('wrong order and idle: nothing is said or sent, ordinary talk goes on as usual', () => {
  const idleOut = C.next(C.idle(), { type: 'heard', said: 'sí', lang: 'es', carOn: true }, 0);
  assert.equal(idleOut.ignored, true);
  assert.equal(idleOut.say, '');
  assert.equal(idleOut.send, null);
  const unrelated = C.next(offered, { type: 'heard', said: '¿qué hora es?', lang: 'es', carOn: true }, 5);
  assert.equal(unrelated.ignored, true);
  assert.equal(unrelated.state.phase, 'offered');
});

test('«léeme los mensajes» reads when car mode is on, and does nothing when it is off', () => {
  const on = C.next(C.idle(), { type: 'heard', said: 'léeme los mensajes', lang: 'es', carOn: true }, 0);
  assert.equal(on.read, true);
  const off = C.next(C.idle(), { type: 'heard', said: 'léeme los mensajes', lang: 'es', carOn: false }, 0);
  assert.equal(off.read, false);
  assert.equal(off.ignored, true);
});

test('readAloud: oldest first, at most 10, hidden ones without the text, none when empty', () => {
  assert.equal(C.readAloud([], 'es'), 'No tienes mensajes nuevos.');
  assert.equal(C.readAloud([{ who: 'Ana', app: 'SMS', text: 'hola' }, { who: 'Luis', app: 'SMS', text: '' }], 'es'), 'Ana te escribió por SMS: hola. Luis te escribió por SMS.');
  const many = Array.from({ length: 14 }, (_, i) => ({ who: `P${i}`, app: 'SMS', text: 'x' }));
  assert.equal(C.readAloud(many, 'en').split('messaged you').length - 1, 10);
});

test('hidden or locked notices: a question with no text, and a locked one is never offered a reply', () => {
  const h = msg({ text: '' });
  assert.equal(h.say, 'Ana te escribió por WhatsApp. ¿Quieres que te lo lea?');
  assert.equal(h.state.hidden, true);
  const yes = C.next(h.state, { type: 'heard', said: 'sí', lang: 'es', carOn: true }, 10);
  assert.equal(yes.say, 'No te lo puedo leer desde aquí. Ábrelo en el teléfono.');
  assert.equal(yes.state.phase, 'idle');
  assert.equal(yes.send, null);
  const locked = msg({}, { locked: true });
  assert.equal(locked.say, 'Ana te escribió por WhatsApp.');
  assert.equal(locked.state.phase, 'idle');
});

test('a message that cannot be answered is only read', () => {
  const o = msg({ canReply: false });
  assert.equal(o.say, 'Ana te escribió por WhatsApp: ya llegué.');
  assert.equal(o.state.phase, 'idle');
});
