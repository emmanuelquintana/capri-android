import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCreate, matchRoutine, parseManage, splitSteps, isRisky, reservedName, yesNo, nameKey, LINES, fill } from '../../app/src/main/assets/android/routines-core.js';
import { askedPhone } from '../../app/src/main/assets/android/phone-orders-core.js';

const knows = (s) => Boolean(askedPhone(s)) || /^(?:pon|play|abre|open)\b/i.test(s) || /temporizador|timer/i.test(s);

test('crear con nombre y pasos', () => {
  const r = parseCreate('Capri, crea la rutina modo estudio: baja el volumen al 20, pon música lofi y pon un temporizador de 25 minutos', knows);
  assert.equal(r.name, 'modo estudio');
  assert.deepEqual(r.steps, ['baja el volumen al 20', 'pon música lofi', 'pon un temporizador de 25 minutos']);
});
test('crear en inglés', () => {
  const r = parseCreate('create a routine called study mode that lowers the volume to 20 then play lofi', knows);
  assert.equal(r.name, 'study mode');
});
test('crear en inglés con dos puntos', () => {
  const r = parseCreate('create a routine called night: volume 10, then open spotify', knows);
  assert.equal(r.name, 'night');
  assert.equal(r.steps.length, 2);
});
test('solo el nombre: sin pasos', () => {
  const r = parseCreate('crea una rutina llamada salir de casa', knows);
  assert.deepEqual(r, { name: 'salir de casa', steps: [] });
});
test('no es crear', () => {
  assert.equal(parseCreate('qué rutinas tengo', knows), null);
  assert.equal(parseCreate('borra la rutina estudio', knows), null);
  assert.equal(parseCreate('pon música', knows), null);
});
test('una y no separa canciones', () => {
  assert.deepEqual(splitSteps('pon Tusa y Karol G', knows), ['pon Tusa y Karol G']);
  assert.deepEqual(splitSteps('abre spotify y sube un poco el volumen', knows), ['abre spotify', 'sube un poco el volumen']);
  assert.equal(splitSteps('a, b, c, d, e, f, g, h, i, j').length, 8);
});
const list = [{ name: 'modo estudio', steps: ['x'] }, { name: 'relax', steps: ['y'] }, { name: 'Salir de casa', steps: ['z'] }];
test('decir el nombre', () => {
  for (const t of ['Capri, modo estudio', 'modo estudio', 'activa el modo estudio', 'ejecuta la rutina de estudio', 'rutina estudio por favor', 'start study mode routine'.replace('study mode routine', 'modo estudio')]) {
    assert.equal(matchRoutine(t, list)?.name, 'modo estudio', t);
  }
  assert.equal(matchRoutine('rutina relax', list)?.name, 'relax');
  assert.equal(matchRoutine('activa la rutina salir de casa', list)?.name, 'Salir de casa');
  assert.equal(matchRoutine('salir de casa', list)?.name, 'Salir de casa');
});
test('no se confunde con otras frases', () => {
  assert.equal(matchRoutine('pon relax', list), null);
  assert.equal(matchRoutine('qué es el relax de la vida', list), null);
  assert.equal(matchRoutine('modo zen', list), null);
  assert.equal(matchRoutine('abre estudio', list), null);
});
test('administrar', () => {
  assert.deepEqual(parseManage('mis rutinas'), { what: 'list' });
  assert.deepEqual(parseManage('qué rutinas tengo'), { what: 'list' });
  assert.deepEqual(parseManage('my routines'), { what: 'list' });
  assert.deepEqual(parseManage('borra la rutina de estudio'), { what: 'delete', key: 'estudio' });
  assert.deepEqual(parseManage('qué hace la rutina relax'), { what: 'describe', key: 'relax' });
  assert.equal(parseManage('para'), null);
  assert.deepEqual(parseManage('para', { running: true }), { what: 'stop' });
  assert.deepEqual(parseManage('cancela la rutina'), { what: 'stop' });
});
test('pasos riesgosos', () => {
  for (const s of ['llama a mamá', 'mándale a Ana que ya voy', 'borra mis fotos', 'compra café', 'send a message to Ana', 'instala Spotify']) assert.ok(isRisky(s), s);
  for (const s of ['baja el volumen', 'pon música', 'temporizador de 25 minutos', 'modo zen 25 minutos', 'abre el wifi']) assert.ok(!isRisky(s), s);
});
test('nombres reservados y llaves', () => {
  for (const n of ['zen', 'modo sueño', 'Modo Zen', 'música', 'rutina']) assert.ok(reservedName(n), n);
  for (const n of ['modo estudio', 'relax', 'salir de casa']) assert.ok(!reservedName(n), n);
  assert.equal(nameKey('La rutina de Estudio'), 'estudio');
});
test('sí y no', () => {
  assert.equal(yesNo('sí'), 'yes'); assert.equal(yesNo('Dale'), 'yes'); assert.equal(yesNo('no'), 'no'); assert.equal(yesNo('mejor no'), 'no'); assert.equal(yesNo('el volumen'), null);
});
test('nueve idiomas con las mismas líneas', () => {
  const keys = Object.keys(LINES.es).sort();
  assert.deepEqual(Object.keys(LINES).sort(), ['de', 'en', 'es', 'fr', 'it', 'ja', 'pt', 'ru', 'vi']);
  for (const [l, t] of Object.entries(LINES)) {
    assert.deepEqual(Object.keys(t).sort(), keys, l);
    for (const k of keys) assert.deepEqual([...t[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), [...LINES.es[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), `${l}.${k}`);
  }
  assert.equal(fill(LINES.es.run, { name: 'x', n: 3 }), 'Rutina «x»: 3 pasos.');
});
