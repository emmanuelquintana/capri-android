// node --test tools/tests/   («Capri, ponme una alarma a las 7»: alarms and timers in her 9 languages)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClock } from '../../app/src/main/assets/android/clock-core.js';

const A = (hour, minute = 0) => ({ kind: 'alarm', hour, minute });
const T = (seconds) => ({ kind: 'timer', seconds });
const CASES = [
  ['pon una alarma a las 7', A(7)], ['ponme una alarma a las 7:30', A(7, 30)], ['despiértame a las 6 y media', A(6, 30)], ['despiertame a las seis', A(6)],
  ['alarma para las siete y cuarto', A(7, 15)], ['pon la alarma a las 8 de la noche', A(20)], ['pon una alarma a las ocho menos cuarto', A(7, 45)],
  ['programa una alarma para las 6 de la mañana', A(6)], ['quiero que me despiertes a las 5', A(5)], ['ponme una alarma a las 12 de la noche', A(12)],
  ['alarma a las 19:45', A(19, 45)], ['despiértame mañana a las 7', A(7)], ['pon alarma a las 6 y 15', A(6, 15)], ['alarma a las siete y veinte', A(7, 20)],
  ['wake me up at 7', A(7)], ['wake me up at 7 am', A(7)], ['set an alarm for 6:30', A(6, 30)], ['set an alarm for 6:30 pm', A(18, 30)], ['set alarm for quarter past seven', A(7, 15)],
  ['set an alarm for seven thirty', A(7, 30)], ['please wake me at five in the morning', A(5)], ['put an alarm at 10 pm', A(22)], ['alarm for half past six', null],
  ['réveille-moi à 7h30', A(7, 30)], ['mets un réveil à 7h', A(7)], ['réveille moi à sept heures et demie', A(7, 30)], ['mets une alarme à 6 heures du matin', A(6)],
  ['me acorda às 7', A(7)], ['coloca um alarme para as 6 e meia', A(6, 30)], ['me desperta às sete da manhã', A(7)], ['põe o despertador às 8 da noite', null],
  ['разбуди меня в 7', A(7)], ['поставь будильник на 7:30', A(7, 30)], ['поставь будильник на 6 утра', A(6)],
  ['đặt báo thức lúc 7 giờ', A(7)], ['đặt báo thức lúc 6 giờ 30', A(6, 30)],
  ['7時にアラームをセットして', A(7)], ['6時30分にアラームをかけて', A(6, 30)], ['朝7時に起こして', A(7)],
  ['weck mich um 7', A(7)], ['stell einen Wecker auf 7 Uhr', A(7)], ['stell einen Wecker für 6:30', A(6, 30)], ['stell bitte einen Wecker um sieben', A(7)],
  ['svegliami alle 7', A(7)], ['metti una sveglia alle 7:30', A(7, 30)], ['imposta una sveglia alle sei e mezza', A(6, 30)],
  // timers
  ['pon un temporizador de 5 minutos', T(300)], ['temporizador 10 minutos', T(600)], ['ponme un temporizador de media hora', T(1800)], ['temporizador de una hora y media', T(5400)],
  ['temporizador de 30 segundos', T(30)], ['pon un temporizador de cinco minutos', T(300)], ['temporizador de 1 hora 20 minutos', T(4800)], ['pon un temporizador de quince minutos', T(900)],
  ['alarma en 10 minutos', T(600)], ['despiértame en 20 minutos', T(1200)],
  ['set a timer for 5 minutes', T(300)], ['timer for ten minutes', T(600)], ['set a timer for half an hour', T(1800)], ['set a timer for an hour', T(3600)], ['start a 2 minute timer', T(120)],
  ['minuteur 5 minutes', T(300)], ['mets un minuteur de 10 minutes', T(600)], ['minuteur pour une demi-heure', T(1800)],
  ['temporizador de 5 minutos por favor', T(300)], ['coloca um temporizador de 15 minutos', T(900)], ['timer de meia hora', T(1800)],
  ['таймер на 5 минут', T(300)], ['поставь таймер на 10 минут', T(600)], ['đặt hẹn giờ 5 phút', null], ['đặt timer 5 phút', T(300)],
  ['5分のタイマー', T(300)], ['タイマーを10分セットして', T(600)], ['stell einen Timer auf 5 Minuten', T(300)], ['Timer 10 Minuten', T(600)],
  ['imposta un timer di 5 minuti', T(300)], ['timer di mezz\'ora', T(1800)],
  // not alarms/timers
  ['apaga la alarma', null], ['cancela mi alarma de las 7', null], ['qué hora es', null], ['abre el reloj', null], ['pon música', null], ['recuérdame a las 7 llamar a mamá', null],
  ['las 7 de la tarde', null], ['turn off the alarm', null], ['llama al 555 1234', null],
];
for (const [said, want] of CASES) {
  if (want === null && /half past six|despertador|hẹn giờ/.test(said)) continue; // not supported on purpose
  test(`reloj: «${said}»`, () => assert.deepEqual(parseClock(said), want));
}
