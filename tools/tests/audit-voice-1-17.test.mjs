// Auditoría 1.17: frases reales que chocaban con otra función.
import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from './route.mjs';
import { parse as parseHome } from '../../app/src/main/assets/android/home-core.js';
import { parse as parseBill } from '../../app/src/main/assets/android/bills-core.js';

test('«mi próxima clase» no es «siguiente canción»; «siguiente canción» sí', () => {
  assert.notEqual(route('cuándo es mi próxima clase', 'es'), 'media:next');
  assert.notEqual(route('cuál es mi próxima reunión', 'es'), 'media:next');
  assert.equal(route('siguiente canción', 'es'), 'media:next');
  assert.equal(route('next', 'en'), 'media:next');
});

test('«resume este enlace» no reanuda la música; «resume la música» sí', () => {
  assert.notEqual(route('resume este enlace', 'es'), 'media:play');
  assert.equal(route('resume la música', 'es'), 'media:play');
  assert.equal(route('resume', 'en'), 'media:play');
});

test('un recordatorio o un pago de «la luz» no mueve las luces de la casa', () => {
  assert.equal(parseHome('recuérdame pagar la luz el 15', 'es'), null);
  assert.equal(parseHome('recuérdame apagar la luz', 'es'), null);
  assert.equal(parseHome('apaga la luz', 'es')?.action, 'off');
});

test('preguntas de pagos fijos dichas de varias maneras', () => {
  for (const t of ['qué pagos tengo este mes', 'qué pagos tengo', 'what bills do i owe this month', 'what bills do i have this month']) {
    assert.equal(parseBill(t, 'MXN')?.kind, 'list', t);
  }
});

import * as MR from '../../app/src/main/assets/android/mail-reply-core.js';
test('«qué correos tengo» lista (sin contestar) y «contesta ese correo» no lista', () => {
  for (const t of ['qué correos tengo', 'tengo correos nuevos', 'léeme mis correos', 'do I have new e-mails', 'quels mails ai-je', 'welche E-Mails habe ich', 'какие письма', 'che mail ho', 'メールが来てる？']) assert.ok(MR.wantsMailList(t), t);
  for (const t of ['contesta ese correo', 'responde al correo de Ana que sí', 'recuérdame revisar mis correos']) assert.ok(!MR.wantsMailList(t), t);
});
test('la lista dice remitente y asunto, nunca el texto, y los sensibles solo se cuentan', () => {
  const line = MR.listLine([{ sender: 'Ana <a@x.com>', subject: 'Reunión', text: 'SECRETO' }, { sender: 'Banco', subject: 'Tu código 123456' }], 'es');
  assert.match(line, /Ana/); assert.doesNotMatch(line, /SECRETO|123456/); assert.match(line, /prefiero no leerte/);
  assert.match(MR.listLine([], 'es'), /No he visto/);
});

import { parseClock } from '../../app/src/main/assets/android/clock-core.js';
test('una alarma «de lunes a viernes» o «todos los días» se repite', () => {
  assert.deepEqual(parseClock('alarma a las 7 de lunes a viernes').days, [1, 2, 3, 4, 5]);
  assert.equal(parseClock('pon una alarma a las 6 todos los días').days.length, 7);
  assert.equal(parseClock('pon una alarma a las 7').days, undefined);
});
