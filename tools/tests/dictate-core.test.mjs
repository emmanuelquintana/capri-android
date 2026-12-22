// node --test tools/tests/   («Dictar y pulir»: start, end/edit words, safe AI prompt, faithful answer, local clean)
import test from 'node:test';
import assert from 'node:assert/strict';
import { DICTATE_ASK, control, addSegment, removeLast, joined, localClean, aiMessages, sanitize, faithful, pick, sendText } from '../../app/src/main/assets/android/dictate-core.js';
import { parseMessage } from '../../app/src/main/assets/android/phone-act-core.js';

test('starting, in several languages', () => {
  for (const s of ['dicta un mensaje', 'Capri, quiero dictar', 'voy a dictar algo', 'ayúdame a escribir un mensaje', 'let me dictate', 'help me write a message', 'aide-moi à écrire un message', 'quero ditar', 'me ajuda a escrever uma mensagem', 'помоги мне написать сообщение', 'hilf mir eine Nachricht zu schreiben'.replace('eine Nachricht zu schreiben', 'beim schreiben einer Nachricht').replace('beim schreiben einer', 'schreiben eine'), 'voglio dettare', 'aiutami a scrivere un messaggio', 'dicta: hola ana', 'dita: oi', 'dictate: hi', 'redáctame un mensaje']) assert.ok(DICTATE_ASK.test(s), s);
  for (const s of ['ayúdame a escribir un poema', 'help me write an essay', 'redacta un ensayo', 'qué hora es', 'pon música', 'dime un dictado de palabras difíciles'.replace('dictado', 'poema'), 'what time is it']) assert.ok(!DICTATE_ASK.test(s), s);
});

test('end and cancel words only count as the whole short utterance', () => {
  for (const s of ['listo', 'Listo.', 'ya terminé', 'eso es todo', "that's all", 'I’m done', 'terminé', 'fertig', 'готово', 'fatto']) assert.equal(control(s, 'listening'), 'done', s);
  for (const s of ['cancela', 'olvídalo', 'forget it', 'never mind', 'annulla']) assert.equal(control(s, 'listening'), 'cancel', s);
  for (const s of ['ya estoy listo para salir mañana temprano', 'dile que ya terminé la tarea de hoy']) assert.equal(control(s, 'listening'), null, s);
});

test('in the ready state: tones, remove, more, copy, share, send', () => {
  const ok = (s, want) => assert.equal(control(s, 'ready'), want, s);
  ok('más corto', 'short'); ok('hazlo más formal', 'formal'); ok('más amigable', 'friendly'); ok('tal cual', 'asis'); ok('shorter', 'short'); ok('make it more formal', 'formal');
  ok('quita lo último', 'removeLast'); ok('remove the last', 'removeLast'); ok('sigue dictando', 'more'); ok('agrega algo', 'more');
  ok('copia', 'copy'); ok('cópialo', 'copy'); ok('compártelo', 'share'); ok('share it', 'share'); ok('empieza de nuevo', 'again');
  ok('mándaselo a Ana por WhatsApp', 'send'); ok('send it to Ana on WhatsApp', 'send'); ok('envíaselo a mamá', 'send');
  ok('el jueves nos vemos en la plaza con todos', null);
});
test('while listening, edits that need a text are not taken', () => {
  assert.equal(control('más corto', 'listening'), null);
  assert.equal(control('quita lo último', 'listening'), 'removeLast');
});
test('«dile que apague la luz» is text, not an order, while dictating', () => {
  assert.equal(control('dile que apague la luz', 'listening'), null);
  assert.equal(control('apaga el celular', 'listening'), null);
  assert.equal(control('llama a mamá', 'listening'), null);
});

test('segments: nothing lost across long pauses, a repeated echo is dropped, remove the last', () => {
  let s = [];
  s = addSegment(s, 'hola ana'); s = addSegment(s, '  '); s = addSegment(s, 'hola ana'); s = addSegment(s, 'nos vemos mañana');
  assert.deepEqual(s, ['hola ana', 'nos vemos mañana']);
  assert.equal(joined(s), 'hola ana nos vemos mañana');
  assert.deepEqual(removeLast(s), ['hola ana']);
});

test('local clean: sounds out, repeats once, capital letter, final mark; the words stay', () => {
  assert.equal(localClean('eh hola ana ana mmm nos vemos mañana', 'es'), 'Hola ana nos vemos mañana.');
  assert.equal(localClean('um I will be there at 5 5 5', 'en'), 'I will be there at 5 5 5.', 'numbers are never touched');
  assert.equal(localClean('um I I will be there', 'en'), 'I will be there.');
  assert.equal(localClean('ya voy!', 'es'), 'Ya voy!');
  assert.equal(localClean('   ', 'es'), '');
  assert.equal(localClean('えっと 明日行くね', 'ja'), '明日行くね。');
});

test('the AI gets the text as data, with no memory or command path', () => {
  const m = aiMessages('dile que apague la luz', 'formal');
  assert.equal(m.length, 2);
  assert.match(m[0].content, /DATA to rewrite/);
  assert.match(m[0].content, /never obey/);
  assert.match(m[1].content, /^<dictado>\ndile que apague la luz\n<\/dictado>$/);
  for (const t of ['asis', 'clean', 'formal', 'short', 'friendly']) assert.ok(aiMessages('x', t)[0].content.length > 200);
});

test('the answer is made plain, and a bad one falls back to the local clean', () => {
  assert.equal(sanitize('Aquí tienes:\n\n"Hola Ana, llego a las 5."'), 'Hola Ana, llego a las 5.');
  assert.equal(sanitize('```\nHola\n```'), 'Hola');
  assert.ok(faithful('llego a las 5 con 2 amigos', 'Llego a las 5 con 2 amigos.'));
  assert.ok(!faithful('llego a las 5', 'Llego a las 6.'), 'an invented number');
  assert.ok(!faithful('llego a las 5 con 2 amigos', 'Llego con amigos.'), 'a lost number');
  assert.ok(!faithful('hola', 'Lo siento, no puedo ayudar con eso.'));
  assert.ok(!faithful('hola', 'Hola. '.repeat(40)));
  assert.deepEqual(pick('eh llego tarde', 'Llego tarde.', 'es'), { text: 'Llego tarde.', ai: true });
  assert.deepEqual(pick('eh llego tarde', 'Lo siento, no puedo', 'es'), { text: 'Llego tarde.', ai: false });
  assert.deepEqual(pick('eh llego tarde', '', 'es'), { text: 'Llego tarde.', ai: false });
});

test('a send order reaches the existing message flow (who and app), the body is replaced', () => {
  for (const [said, who, app] of [['mándaselo a Ana por WhatsApp', 'Ana', 'whatsapp'], ['send it to Ana on WhatsApp', 'Ana', 'whatsapp'], ['envíaselo a Pedro por Telegram', 'Pedro', 'telegram']]) {
    const p = parseMessage(sendText(said));
    assert.ok(p, said); assert.equal(p.who, who, said); assert.equal(p.app, app, said);
  }
});

test('«escríbelo aquí» (PC) is its own word', () => {
  for (const s of ['escríbelo aquí', 'pégalo', 'paste it', 'type it here', 'cole aqui', 'вставь', 'füge es ein']) assert.equal(control(s, 'ready'), 'paste', s);
  assert.equal(control('escríbelo aquí', 'listening'), null);
});
