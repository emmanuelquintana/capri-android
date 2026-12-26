import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../app/src/main/assets/android/automations-core.js';
import { parseCreate as parseRoutine } from '../../app/src/main/assets/android/routines-core.js';
import { askedPhone } from '../../app/src/main/assets/android/phone-orders-core.js';

const knowsRoutine = (k) => k === 'estudio';
const knows = (s) => Boolean(askedPhone(s)) || /^(?:pon|play|abre|open|baja|lower|turn on)\b/i.test(s) || /temporizador|timer/i.test(s);
const deps = { knowsRoutine, knows };
const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi);

test('es: headphones connect, with the steps', () => {
  const r = A.parseCreate('Capri, cuando conecte los audífonos, pon mi música', deps);
  assert.deepEqual(r.when, { type: 'headphones' });
  assert.deepEqual(r.then, { steps: ['pon mi música'] });
});
test('es: headphones disconnect and charger on/off', () => {
  assert.equal(A.parseCreate('cuando se desconecten los audífonos, pausa la música', deps).when.type, 'headphones_off');
  assert.equal(A.parseCreate('cuando enchufe el cargador, pon música', deps).when.type, 'charger');
  assert.equal(A.parseCreate('cuando termine de cargar el teléfono, avisa', deps).when.type, 'charger_off');
});
test('es: battery below a level, default 20', () => {
  const r = A.parseCreate('cuando la batería baje de 15, baja el volumen al 10', deps);
  assert.equal(r.when.type, 'battery_low');
  assert.equal(r.when.level, 15);
  assert.equal(A.parseCreate('cuando la batería baje, pon música', deps).when.level, 20);
});
test('en: headphones, battery percent and charger', () => {
  assert.equal(A.parseCreate('when headphones connect, play music', deps).when.type, 'headphones');
  const b = A.parseCreate('when battery drops below 15 percent, lower the volume', deps);
  assert.equal(b.when.type, 'battery_low');
  assert.equal(b.when.level, 15);
});
test('time: es "a las 10 de la noche" is 22:00 and the steps follow the comma', () => {
  const r = A.parseCreate('a las 10 de la noche, modo sueño', deps);
  assert.deepEqual(r.when, { type: 'time', minute: 1320 });
  assert.deepEqual(r.then, { steps: ['modo sueño'] });
});
test('time: am/pm, colon, half hour and 24h', () => {
  assert.equal(A.parseCreate('a las 7:30 am, pon música lofi', deps).when.minute, 450);
  assert.equal(A.parseCreate('at 7:30 pm, play music', deps).when.minute, 1170);
  assert.equal(A.parseCreate('a las 10 y media de la noche, pon música', deps).when.minute, 1350);
  assert.equal(A.parseCreate('at 22:00, pon música', deps).when.minute, 1320);
  assert.equal(A.parseCreate('a las 12 de la noche, pon música', deps).when.minute, 0);
});
test('time: days, weekly and daily', () => {
  const lunes = A.parseCreate('los lunes a las 8, pon modo estudio', deps);
  assert.deepEqual(lunes.when, { type: 'time', minute: 480, days: [1] });
  assert.deepEqual(lunes.then, { routine: 'estudio' });
  assert.equal(A.parseCreate('todos los días a las 7, pon música', deps).when.days, undefined);
  assert.deepEqual(A.parseCreate('a las 9 de lunes a viernes, pon música', deps).when.days, [1, 2, 3, 4, 5]);
});
test('night: "de noche" on charger and headphones only', () => {
  assert.equal(A.parseCreate('Capri, cuando enchufe el cargador de noche, no molestar', deps).when.night, true);
  assert.equal(A.parseCreate('when I plug in the charger at night, turn on do not disturb', deps).when.night, true);
  assert.equal(A.parseCreate('cuando conecte los audífonos, pon música', deps).when.night, undefined);
});
test('action: a saved routine by name, else steps', () => {
  assert.deepEqual(A.parseCreate('cuando conecte los audífonos, pon modo estudio', deps).then, { routine: 'estudio' });
  assert.deepEqual(A.parseCreate('cuando conecte los audífonos, pon modo estudio', { knowsRoutine: () => false, knows }).then, { steps: ['pon modo estudio'] });
  assert.deepEqual(A.parseCreate('cuando conecte los audífonos, pon música lofi', deps).then, { steps: ['pon música lofi'] });
});
test('the trigger alone asks what to do; a clock time alone is not a rule', () => {
  assert.deepEqual(A.parseCreate('cuando conecte los audífonos', deps), { when: { type: 'headphones' }, then: null });
  assert.equal(A.parseCreate('a las 7', deps), null);
});
test('the action first, the trigger after ("pon mi música cuando conecte los audífonos")', () => {
  const r = A.parseCreate('pon mi música cuando conecte los audífonos', deps);
  assert.equal(r.when.type, 'headphones');
  assert.deepEqual(r.then, { steps: ['pon mi música'] });
});
test('false positives: "pon mi música" and other commands are not automations', () => {
  assert.equal(A.parseCreate('pon mi música', deps), null);
  assert.equal(A.parseCreate('qué rutinas tengo', deps), null);
  assert.equal(A.parseCreate('crea la rutina modo estudio: baja el volumen al 20', deps), null);
  assert.equal(A.parseManage('pon mi música'), null);
});
test('other languages: best effort on the trigger words', () => {
  assert.equal(A.parseCreate('quand je branche les écouteurs, mets de la musique', deps).when.type, 'headphones');
  assert.equal(A.parseCreate('wenn die Kopfhörer verbunden werden, spiel Musik', deps).when.type, 'headphones');
  assert.equal(A.parseCreate('quando collego le cuffie, metti musica', deps).when.type, 'headphones');
  assert.equal(A.parseCreate('khi cắm tai nghe thì mở nhạc', deps).when.type, 'headphones');
  assert.equal(A.parseCreate('充電器をつないだら音楽をかけて', deps).when.type, 'charger');
  assert.equal(A.parseCreate('когда подключу наушники, включи музыку', deps).when.type, 'headphones');
});
test('parseAction: routine or steps, at most 8', () => {
  assert.deepEqual(A.parseAction('modo estudio', deps), { routine: 'estudio' });
  assert.deepEqual(A.parseAction('la rutina estudio', deps), { routine: 'estudio' });
  assert.equal(A.parseAction('   ', deps), null);
  const many = A.parseAction(Array.from({ length: 12 }, (_, i) => `pon la música ${i}`).join(', '), deps);
  assert.equal(many.steps.length, 8);
});
test('parseManage: list, pause, resume, delete, describe, all', () => {
  assert.deepEqual(A.parseManage('mis automatizaciones'), { what: 'list' });
  assert.deepEqual(A.parseManage('qué automatizaciones tengo'), { what: 'list' });
  assert.equal(A.parseManage('pausa la automatización de los audífonos').what, 'pause');
  assert.equal(A.parseManage('reanuda la automatización de los audífonos').what, 'resume');
  assert.equal(A.parseManage('borra la automatización del cargador').key, 'cargador');
  assert.equal(A.parseManage('pausa todas mis automatizaciones').all, true);
  assert.equal(A.parseManage('que hace la automatización de los audífonos').what, 'describe');
  assert.equal(A.parseManage('pause all my automations').all, true);
  assert.equal(A.parseManage('delete the charger automation').what, 'delete');
});
test('matchAuto: by trigger words, the off form, the routine name, all', () => {
  const list = [
    { id: '1', when: { type: 'headphones' }, then: { steps: ['pon música'] } },
    { id: '2', when: { type: 'headphones_off' }, then: { steps: ['pausa'] } },
    { id: '3', when: { type: 'time', minute: 600 }, then: { routine: 'estudio' } },
  ];
  assert.deepEqual(A.matchAuto(list, { key: 'audifonos' }).map((a) => a.id), ['1', '2']);
  assert.deepEqual(A.matchAuto(list, { key: 'desconectar audifonos' }).map((a) => a.id), ['2']);
  assert.deepEqual(A.matchAuto(list, { key: 'estudio' }).map((a) => a.id), ['3']);
  assert.equal(A.matchAuto(list, { all: true }).length, 3);
  assert.equal(A.matchAuto(list, { key: '' }).length, 0);
});
test('describe: es and en sentences, other languages fall back to en', () => {
  const h = { when: { type: 'headphones' }, then: { routine: 'estudio' } };
  assert.equal(A.describe(h, 'es'), 'Al conectar audífonos → rutina «Estudio»');
  assert.equal(A.describe({ when: { type: 'time', minute: 1320, days: [1, 2, 3, 4, 5] }, then: { steps: ['pon música'] } }, 'en'), 'On weekdays at 22:00 → “pon música”');
  assert.equal(A.describe(h, 'fr'), A.describe(h, 'en'));
  assert.equal(A.describeWhen({ type: 'battery_low', level: 15 }, 'es'), 'Cuando la batería baje de 15%');
});
test('shouldFire: cooldown of two minutes, and paused', () => {
  const now = at(2026, 6, 1, 12);
  const base = { when: { type: 'headphones' }, then: { steps: ['x'] }, on: true, last: 0 };
  assert.equal(A.shouldFire(base, { type: 'headphones' }, { now }).fire, true);
  assert.equal(A.shouldFire({ ...base, last: now.getTime() - 60000 }, { type: 'headphones' }, { now }).fire, false);
  assert.equal(A.shouldFire({ ...base, last: now.getTime() - 3 * 60000 }, { type: 'headphones' }, { now }).fire, true);
  assert.equal(A.shouldFire({ ...base, on: false }, { type: 'headphones' }, { now }).fire, false);
  assert.equal(A.shouldFire(base, { type: 'charger' }, { now }).fire, false);
});
test('shouldFire: battery fires once below the level, rearms at level+3 or on charge, never on the first reading', () => {
  const now = at(2026, 6, 1, 12);
  let a = { when: { type: 'battery_low', level: 20 }, then: { steps: ['x'] }, on: true, last: 0, armed: true };
  const apply = (r) => { a = { ...a, ...r.patch }; return r.fire; };
  assert.equal(apply(A.shouldFire(a, { type: 'battery', percent: 50, charging: false, first: true }, { now })), false);
  assert.equal(apply(A.shouldFire(a, { type: 'battery', percent: 19, charging: false }, { now: at(2026, 6, 1, 13) })), true);
  assert.equal(apply(A.shouldFire(a, { type: 'battery', percent: 18, charging: false }, { now: at(2026, 6, 1, 14) })), false);
  assert.equal(apply(A.shouldFire(a, { type: 'battery', percent: 23, charging: false }, { now: at(2026, 6, 1, 15) })), false);
  assert.equal(a.armed, true);
  assert.equal(apply(A.shouldFire(a, { type: 'battery', percent: 19, charging: false }, { now: at(2026, 6, 1, 16) })), true);
});
test('shouldFire: a battery that starts low does not fire until it rearms', () => {
  const now = at(2026, 6, 1, 12);
  const a = { when: { type: 'battery_low', level: 20 }, then: { steps: ['x'] }, on: true, last: 0, armed: true };
  const r = A.shouldFire(a, { type: 'battery', percent: 10, charging: false, first: true }, { now });
  assert.equal(r.fire, false);
  assert.equal(r.patch.armed, false);
});
test('shouldFire: night window 21:00 to 06:00 for "de noche"', () => {
  const night = { when: { type: 'charger', night: true }, then: { steps: ['x'] }, on: true, last: 0 };
  assert.equal(A.isNight(at(2026, 6, 1, 23)), true);
  assert.equal(A.isNight(at(2026, 6, 1, 12)), false);
  assert.equal(A.shouldFire(night, { type: 'charger' }, { now: at(2026, 6, 1, 12) }).fire, false);
  assert.equal(A.shouldFire(night, { type: 'charger' }, { now: at(2026, 6, 1, 23) }).fire, true);
});
test('shouldFire: time fires once per calendar day, on its minute and day', () => {
  const auto = { when: { type: 'time', minute: 600, days: [1] }, then: { steps: ['x'] }, on: true, last: 0, lastDay: '' };
  const monday = at(2026, 6, 1, 10); // 2026-06-01 is a Monday
  assert.equal(A.timeMatches(auto, monday), true);
  assert.equal(A.timeMatches(auto, at(2026, 6, 2, 10)), false);
  assert.equal(A.timeMatches(auto, at(2026, 6, 1, 10, 1)), false);
  const first = A.shouldFire(auto, { type: 'time' }, { now: monday });
  assert.equal(first.fire, true);
  assert.equal(A.shouldFire({ ...auto, ...first.patch, last: 0 }, { type: 'time' }, { now: at(2026, 6, 1, 10, 0) }).fire, false);
});
test('cleanAutomations: keeps the good ones, caps the list, drops garbage', () => {
  const good = { id: 'x', when: { type: 'time', minute: 1320, days: [1, 1, 9] }, then: { routine: 'estudio' } };
  const [c] = A.cleanAutomations([good]);
  assert.deepEqual(c.when, { type: 'time', minute: 1320, days: [1] });
  assert.equal(A.cleanAutomations([{ when: { type: 'time', minute: 99999 }, then: { steps: ['x'] } }]).length, 0);
  assert.equal(A.cleanAutomations([{ when: { type: 'nope' }, then: { steps: ['x'] } }]).length, 0);
  assert.equal(A.cleanAutomations(Array.from({ length: 20 }, () => good)).length, A.MAX_AUTOMATIONS);
  assert.deepEqual(A.cleanAutomations(null), []);
});
test('LINES: the same keys in all 9 languages', () => {
  const langs = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
  const keys = Object.keys(A.LINES.es).sort();
  assert.ok(keys.includes('created') && keys.includes('needThen') && keys.includes('fired') && keys.includes('headNote'));
  for (const l of langs) assert.deepEqual(Object.keys(A.LINES[l]).sort(), keys, l);
  assert.match(A.fill(A.LINES.es.fired, { name: 'X' }), /Automatización: X/);
});
test('garbage and empty input never crash', () => {
  for (const g of ['', '   ', null, undefined, '😀😀', '!!!??? ,,, ;;', 'cuando', 'cuando ,', 12]) {
    assert.doesNotThrow(() => A.parseCreate(g, deps));
    assert.doesNotThrow(() => A.parseManage(g));
  }
  assert.equal(A.shouldFire(null, { type: 'charger' }).fire, false);
  assert.equal(A.shouldFire({ when: { type: 'nope' } }, { type: 'charger' }).fire, false);
  assert.equal(A.matchAuto(undefined, { key: 'x' }).length, 0);
});
test('routines-core is unchanged: "crea la rutina modo estudio: …" still parses the same', () => {
  const r = parseRoutine('crea la rutina modo estudio: baja el volumen al 20 y pon música', (s) => /^(?:baja|pon)\b/i.test(s));
  assert.equal(r.name, 'modo estudio');
  assert.deepEqual(r.steps, ['baja el volumen al 20', 'pon música']);
});

test('«a las 7, despiértame» sigue siendo alarma, no regla', async () => {
  const { parseCreate } = await import('../../app/src/main/assets/android/automations-core.js');
  const d = { knowsRoutine: () => false, knows: () => true };
  assert.equal(parseCreate('a las 7, despiértame', d), null);
  assert.equal(parseCreate('at 8, remind me to drink water', d), null);
  assert.equal(parseCreate('a las 10 de la noche, modo sueño', d)?.when.type, 'time');
});
