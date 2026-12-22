import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExtras, nextRepeat, bindTime, withExtras, onDone, onUnanswered, refresh, mayNag, pastWindow, DONE_WORDS, STOP_NAG_WORDS, repText, setLine, LANGS, words, INSIST_LIMITS } from '../../app/src/main/assets/android/reminders-plus-core.js';

const clock = (ms) => new Date(ms).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });

test('todos los días + insistir', () => {
  const x = parseExtras('recuérdame todos los días a las 8 tomar mi pastilla e insiste hasta que diga ya lo hice');
  assert.equal(x.rep.k, 'day');
  assert.ok(x.insist);
  assert.ok(!/insiste|todos los d|hasta que/i.test(x.text));
  assert.match(x.text, /tomar mi pastilla/);
});
test('días elegidos', () => {
  const x = parseExtras('recuérdame los lunes y miércoles a las 9 ir al gym');
  assert.deepEqual(x.rep.days, [1, 3]);
  assert.equal(parseExtras('remind me every tuesday and thursday at 7pm to call').rep.days.join(), '2,4');
  assert.equal(parseExtras('rappelle-moi chaque lundi à 9h de faire X').rep.days.join(), '1');
  assert.equal(parseExtras('напомни по понедельникам в 9 позвонить').rep.days.join(), '1');
  assert.equal(parseExtras('erinnere mich jeden Freitag um 8 an Müll').rep.days.join(), '5');
});
test('entre semana y semanal', () => {
  assert.deepEqual(parseExtras('recuérdame de lunes a viernes a las 7 levantarme').rep.days, [1, 2, 3, 4, 5]);
  assert.equal(parseExtras('remind me every week to water the plants').rep.k, 'weekly');
});
test('cada N horas / minutos', () => {
  assert.equal(parseExtras('avísame cada 2 horas de tomar agua').rep.ms, 2 * 3600000);
  assert.equal(parseExtras('remind me every hour to stretch').rep.ms, 3600000);
  assert.equal(parseExtras('remind me every 5 minutes to blink').rep.ms, 15 * 60000); // mínimo 15 min
  assert.equal(parseExtras('rappelle-moi toutes les 3 heures de boire').rep.ms, 3 * 3600000);
});
test('«insiste cada 5 min» es el ritmo de insistir, no una repetición', () => {
  const x = parseExtras('recuérdame a las 9 tomar la pastilla e insiste cada 5 minutos');
  assert.equal(x.rep, null);
  assert.equal(x.insist.every, 5);
  assert.ok(!/minutos/.test(x.text));
});
test('solo insistir', () => {
  const x = parseExtras('remind me at 6pm to call mom and keep reminding me until I say done');
  assert.ok(x.insist);
  assert.equal(x.rep, null);
});
test('alarmas y temporizadores no se tocan', () => {
  assert.equal(parseExtras('ponme una alarma todos los días a las 7'), null);
  assert.equal(parseExtras('pon un temporizador de 10 minutos'), null);
  assert.equal(parseExtras('set a timer every 5 minutes'), null);
  assert.equal(parseExtras('recuérdame mañana a las 8 llamar a mamá'), null);
});
test('nextRepeat: diario y días', () => {
  const now = new Date(2026, 11, 22, 10, 0).getTime(); // martes 22 dic
  assert.equal(new Date(nextRepeat({ k: 'day', h: 8, m: 0 }, now)).getDate(), 23);
  assert.equal(new Date(nextRepeat({ k: 'day', h: 18, m: 30 }, now)).getDate(), 22);
  const fri = nextRepeat({ k: 'days', days: [5], h: 9, m: 0 }, now);
  assert.equal(new Date(fri).getDay(), 5);
  assert.equal(new Date(fri).getHours(), 9);
});
test('nextRepeat: cada N horas avanza sin quedarse atrás', () => {
  const at = 1_000_000;
  const n = nextRepeat({ k: 'every', ms: 3600000 }, at + 5 * 3600000 + 10, at);
  assert.equal(n, at + 6 * 3600000);
});
test('hora de pared: el huso horario no la mueve', () => {
  const prev = process.env.TZ;
  const hour = (tz) => { process.env.TZ = tz; return new Date(nextRepeat({ k: 'day', h: 8, m: 0 }, Date.UTC(2026, 5, 1, 12))).getHours(); };
  assert.equal(hour('America/Mexico_City'), 8);
  assert.equal(hour('Europe/Madrid'), 8);
  process.env.TZ = prev;
});
test('bindTime y withExtras', () => {
  const now = new Date(2026, 11, 22, 10, 0).getTime();
  const at = new Date(2026, 11, 22, 8, 0).getTime(); // 8:00 ya pasó hoy
  const r = withExtras({ id: 'a', at, text: 'x' }, { rep: { k: 'day' }, insist: { every: 10, max: 6 } }, now);
  assert.equal(new Date(r.at).getDate(), 23);
  assert.equal(r.rep.h, 8);
  assert.equal(r.nags, 0);
  assert.equal(bindTime({ k: 'weekly' }, at).days[0], new Date(at).getDay());
});
test('insistir: avisos de más y límite', () => {
  let r = { id: 'a', at: 1000, due0: 1000, text: 'pastilla', insist: { every: 10, max: 2 }, nags: 0 };
  let s = onUnanswered(r, 2000);
  assert.equal(s.nag, 1);
  assert.equal(s.patch.at, 2000 + 600000);
  r = { ...r, ...s.patch };
  s = onUnanswered(r, 700000);
  assert.equal(s.nag, 2);
  r = { ...r, ...s.patch };
  s = onUnanswered(r, 1400000);
  assert.equal(s.remove, true); // se acabó: lo deja
  assert.equal(s.gaveUp, true);
});
test('insistir no pasa de 3 horas', () => {
  const r = { id: 'a', at: 0, due0: 0, insist: { every: 10, max: 12 }, nags: 2 };
  assert.equal(pastWindow(r, INSIST_LIMITS.windowMs + 1), true);
  assert.equal(onUnanswered(r, INSIST_LIMITS.windowMs + 1).gaveUp, true);
});
test('repetir: hecho avanza a la siguiente vuelta', () => {
  const now = new Date(2026, 11, 22, 8, 5).getTime();
  const r = { id: 'a', at: new Date(2026, 11, 22, 8, 0).getTime(), rep: { k: 'day', h: 8, m: 0 }, insist: { every: 10, max: 6 }, nags: 3 };
  const d = onDone(r, now);
  assert.equal(new Date(d.patch.at).getDate(), 23);
  assert.equal(d.patch.nags, 0);
  assert.equal(onDone({ id: 'b', at: 1 }, now).remove, true);
  const u = onUnanswered({ ...r, insist: { every: 10, max: 1 }, nags: 1, due0: r.at }, now);
  assert.equal(new Date(u.patch.at).getDate(), 23);
  assert.equal(u.gaveUp, true);
});
test('refresh: cambio de huso horario', () => {
  const rep = { k: 'day', h: 8, m: 0 };
  const prev = process.env.TZ;
  process.env.TZ = 'America/Mexico_City';
  const now = Date.UTC(2026, 5, 1, 12);
  const at = nextRepeat(rep, now);
  process.env.TZ = 'Europe/Madrid';
  const { list, changed } = refresh([{ id: 'a', at, rep, nags: 0 }], now);
  assert.equal(changed, true);
  assert.equal(new Date(list[0].at).getHours(), 8);
  process.env.TZ = prev;
});
test('en silencio no insiste si así lo eligió; el primer aviso siempre suena', () => {
  const r = { insist: { every: 10, max: 6 }, nags: 2 };
  assert.equal(mayNag(r, { quiet: true, policy: 'wait' }), false);
  assert.equal(mayNag(r, { quiet: true, policy: 'always' }), true);
  assert.equal(mayNag({ ...r, nags: 0 }, { quiet: true, policy: 'wait' }), true);
});
test('«ya lo hice» y «deja de insistir»', () => {
  for (const s of ['ya lo hice', 'Listo', 'done', 'I took it', "c'est fait", 'já fiz', 'готово', 'erledigt', 'fatto', 'xong rồi', 'やった', 'Capri, ya lo tomé']) assert.ok(DONE_WORDS.test(s), s);
  for (const s of ['pon un temporizador', 'qué hora es', 'listo para dormir', 'done with the song list']) assert.ok(!DONE_WORDS.test(s), s);
  for (const s of ['deja de insistir', 'stop nagging', "arrête d'insister"]) assert.ok(STOP_NAG_WORDS.test(s), s);
});
test('9 idiomas con todas las frases', () => {
  const keys = Object.keys(words('en'));
  assert.equal(LANGS.length, 9);
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(words(l)).sort(), keys.slice().sort(), l);
    assert.equal(words(l).dayNames.length, 7);
    assert.match(words(l).note, /.{40}/);
  }
});
test('repText y setLine', () => {
  const r = { text: 'tomar pastilla', rep: { k: 'day', h: 8, m: 0 }, insist: { every: 10, max: 6 } };
  assert.match(setLine(r, 'es', clock), /todos los días/);
  assert.match(setLine(r, 'es', clock), /ya lo hice/);
  assert.match(repText({ k: 'days', days: [1, 3], h: 9, m: 30 }, 'es', clock), /lunes y miércoles/);
  assert.match(repText({ k: 'every', ms: 7200000 }, 'en', clock), /2 h/);
});

// ---- el recordatorio completo (reminders.js) ----
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = (...a) => { const t = realSetInterval(...a); t.unref?.(); return t; };
const { Reminders, parseReminder } = await import('../../app/src/main/assets/capri/src/renderer/js/reminders.js');
const mk = (list = []) => { const saved = []; const host = { setConfig: (c) => saved.push(c) }; return { r: new Reminders({ host, list }), saved }; };

test('parseReminder: diario con insistencia y sin que se cuele en el texto', () => {
  const x = parseReminder('recuérdame todos los días a las 8 tomar mi pastilla e insiste hasta que diga ya lo hice');
  assert.equal(x.text, 'tomar mi pastilla');
  assert.equal(x.rep.k, 'day');
  assert.ok(x.insist);
  const y = parseReminder('recuérdame cada 2 horas tomar agua');
  assert.equal(y.rep.ms, 7200000);
  assert.ok(y.at > Date.now());
  const z = parseReminder('recuérdame en 20 min sacar la ropa');
  assert.equal(z.rep, undefined);
  assert.equal(parseReminder('pon un temporizador de 10 minutos')?.rep, undefined);
});
test('Reminders: insiste, «ya lo hice» pasa a la siguiente vuelta y se guarda', () => {
  const { r, saved } = mk();
  const at = Date.now() - 1000;
  const x = r.add(at, 'pastilla', { rep: { k: 'day' }, insist: { every: 10, max: 2 } });
  assert.equal(x.rep.k, 'day');
  assert.equal(r.insisting.length, 0); // aún no sonó
  r.list[0].at = Date.now() - 1000; // ya le toca
  r.unanswered(x.id);
  assert.equal(r.list[0].nags, 1);
  assert.equal(r.insisting.length, 1);
  r.done(x.id);
  assert.equal(r.list.length, 1); // se repite: queda el de mañana
  assert.equal(r.list[0].nags, 0);
  assert.ok(r.list[0].at > Date.now());
  assert.ok(saved.length >= 3);
});
test('Reminders: sin repetir ni insistir, todo como antes', () => {
  const { r } = mk();
  const x = r.add(Date.now() + 60000, 'llamar');
  assert.equal(x.rep, undefined);
  r.list[0].at = Date.now() - 1000;
  r.unanswered(x.id);
  assert.equal(r.list.length, 0);
  const y = r.add(Date.now() + 60000, 'otro');
  r.unanswered(y.id); // contestó en otro lado y ya no le toca: no pasa nada
  assert.equal(r.list.length, 1);
  r.list.length = 0;
  assert.equal(r.list.length, 0);
});
test('Reminders: al llegar al límite avisa que lo deja', () => {
  const { r } = mk();
  const x = r.add(Date.now() - 5000, 'agua', { insist: { every: 2, max: 1 } });
  let gave = 0;
  r.onGaveUp = () => { gave++; };
  r.unanswered(x.id); // aviso 1
  r.list[0].at = Date.now() - 1000;
  r.unanswered(x.id); // se acabó
  assert.equal(gave, 1);
  assert.equal(r.list.length, 0);
});
test('Reminders: en silencio espera (y con «siempre» suena)', () => {
  const { r } = mk();
  const x = r.add(Date.now() - 1000, 'pastilla', { insist: { every: 2, max: 3 } });
  r.unanswered(x.id);
  r.list[0].at = Date.now() - 1000; // le toca otra vez
  let rang = 0;
  r.onDue = () => { rang++; };
  r.isQuiet = () => true;
  r.check();
  assert.equal(rang, 0);
  r.quietPolicy = () => 'always';
  r.check();
  assert.equal(rang, 1);
});
test('Reminders: stopInsisting deja el recordatorio sin insistir', () => {
  const { r } = mk();
  const x = r.add(Date.now() - 1000, 'x', { rep: { k: 'day' }, insist: { every: 10, max: 6 } });
  r.stopInsisting(x.id);
  assert.equal(r.list[0].insist, null);
  assert.equal(r.list[0].nags, 0);
});
