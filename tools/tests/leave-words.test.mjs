// Hora de salir (1.18): lo que dice la persona sobre sus trayectos y la hora de salir, en las 9 lenguas (leave-words.js), y sus
// líneas. Lo que no es de aquí (recordatorios, alarmas, hábitos, la agenda, la hora) tiene que dar null: una frase, una respuesta.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../../app/src/main/assets/android/leave-words.js';
import { clockOf } from '../../app/src/main/assets/android/calendar-link-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const TS = new Date(2026, 2, 10, 16, 35).getTime();

test('preguntar a qué hora salir, en las 9 lenguas', () => {
  const phrases = [
    '¿a qué hora tengo que salir?', '¿cuándo debo salir para mi cita?', 'when do I need to leave?', 'à quelle heure dois-je partir ?',
    'a que horas eu tenho que sair?', 'во сколько мне выходить?', 'mấy giờ mình phải đi?', 'いつ出ればいい？',
    'wann muss ich losgehen?', 'a che ora devo uscire?',
  ];
  for (const p of phrases) assert.deepEqual(W.parse(p), { kind: 'ask' }, p);
});

test('un viaje guardado: el tiempo, el lugar y el medio, en 9 lenguas', () => {
  const cases = [
    ['de aquí a la escuela son 40 minutos', 'escuela', 40, 'other'],
    ['tardo 25 minutos en llegar a casa de mi abuela', 'casa de mi abuela', 25, 'other'],
    ['el trayecto a Oficina es de 30 min en camión', 'Oficina', 30, 'bus'],
    ['de aquí a la escuela son 40 minutos en coche', 'escuela', 40, 'car'],
    ['it takes 25 minutes to get to my grandma\'s house', 'grandma\'s house', 25, 'other'],
    ['I take 40 minutes to get to school by bus', 'school', 40, 'bus'],
    ['il faut 30 minutes pour aller à la gare', 'gare', 30, 'other'],
    ['je mets une heure et demie pour aller à la gare', 'gare', 90, 'other'],
    ['levo 20 minutos para a escola', 'escola', 20, 'other'],
    ['дорога до школы занимает 25 минут на автобусе', 'школы', 25, 'bus'],
    ['Der Weg zur Schule dauert 20 Minuten mit dem Bus', 'Schule', 20, 'bus'],
    ['ich brauche 30 minuten zu fuß nach hause', 'hause', 30, 'walk'],
    ['ci vuole 40 minuti per arrivare a casa', 'casa', 40, 'other'],
    ['mất 30 phút đến trường bằng xe buýt', 'trường', 30, 'bus'],
    ['学校まで40分かかる', '学校', 40, 'other'],
    ['de aquí a casa son 1 hora y media', 'casa', 90, 'other'],
  ];
  for (const [text, name, min, mode] of cases) {
    assert.deepEqual(W.parse(text), { kind: 'trip', name, min, mode }, text);
  }
});

test('el tiempo suelto: 40 minutos, una hora y media, 1h30, 40分, 1時間半 (solo si TODA la frase es el tiempo)', () => {
  const cases = [
    ['40 minutos', 40], ['40 min', 40], ['una hora y media', 90], ['1 hora y media', 90], ['40', 40], ['dos horas', 120],
    ['media hora', 30], ['1h30', 90], ['40分', 40], ['1時間半', 90], ['une heure et demie', 90], ['eine Stunde und eine halbe', 90],
    ['40 min en coche', 40],
  ];
  for (const [text, min] of cases) assert.equal(W.parseMinutes(text)?.min, min, text);
  assert.equal(W.parseMinutes('40 min en coche').mode, 'car');
  assert.equal(W.parseMinutes('una hora').mode, null, 'sin medio: null, no «otro»');
  for (const bad of ['hola', '', '0', '700 minutos', 'a las 5', 'tengo que salir ya']) assert.equal(W.parseMinutes(bad), null, bad);
});

test('preparar: «tardo X en prepararme» es el tiempo de arreglarse, no un trayecto', () => {
  assert.deepEqual(W.parse('tardo 10 minutos en prepararme'), { kind: 'prep', min: 10 });
  assert.deepEqual(W.parse('tardo 15 min en arreglarme'), { kind: 'prep', min: 15 });
});

test('el aviso: activar y desactivar «el aviso de hora de salir»; la lista «mis trayectos»; borrar un trayecto', () => {
  assert.deepEqual(W.parse('activa el aviso de hora de salir'), { kind: 'on' });
  assert.deepEqual(W.parse('desactiva el aviso de hora de salir'), { kind: 'off' });
  assert.deepEqual(W.parse('quita el aviso de hora de salir'), { kind: 'off' });
  assert.deepEqual(W.parse('mis trayectos'), { kind: 'list' });
  assert.deepEqual(W.parse('MIS TRAYECTOS'), { kind: 'list' }, 'sin importar mayúsculas');
  assert.deepEqual(W.parse('my trips'), { kind: 'list' });
  assert.deepEqual(W.parse('borra el trayecto a casa de mi abuela'), { kind: 'delete', name: 'casa de mi abuela' });
  assert.deepEqual(W.parse('elimina la ruta de la escuela'), { kind: 'delete', name: 'escuela' });
  assert.equal(W.parse('borra el trayecto'), null, 'sin nombre no se borra nada');
});

test('lo que no es de aquí da null: alarmas, recordatorios, hábitos, agenda, y frases cortas de otros', () => {
  const others = [
    'pon una alarma a las 7', 'ya lo hice', 'listo', 'llama a mamá', 'qué hora es', 'tomé un vaso de agua',
    'recuérdame tomar agua a las 8', 'ponme dentista el jueves a las 5', 'qué tengo mañana', 'recuérdame salir en 20 minutos',
    'crea el hábito leer', 'hice ejercicio 30 minutos', 'cancela la cita de mañana', 'mueve la cita a las 6',
    'tardo 10 minutos', 'pon un temporizador de 10 minutos', 'hola, ¿cómo estás?',
  ];
  for (const t of others) assert.equal(W.parse(t), null, t);
});

test('una frase de más de 30 palabras no es de aquí', () => {
  const long = `${'de aquí a la escuela son 40 minutos '.repeat(4)}ok`.trim();
  assert.equal(long.split(' ').length > 30, true);
  assert.equal(W.parse(long), null);
  assert.equal(W.parse(''), null);
  assert.equal(W.parse(null), null);
});

test('el medio por las palabras: coche, camión, a pie, bici (y metro o tren no suben la hora pico: son otro medio)', () => {
  const m = (t) => W.modeOf(t);
  assert.equal(m('en coche'), 'car');
  assert.equal(m('en carro'), 'car');
  assert.equal(m('en camión'), 'bus');
  assert.equal(m('en bus'), 'bus');
  assert.equal(m('caminando'), 'walk');
  assert.equal(m('a pie'), 'walk');
  assert.equal(m('en bici'), 'bike');
  assert.equal(m('en metro'), null, 'metro es otro medio');
  assert.equal(W.parse('de aquí a la escuela son 40 minutos en metro').mode, 'other');
  assert.equal(m('autobús'), 'bus');
  assert.equal(m('automóvil'), 'car');
});

test('las líneas están en las 9 lenguas, con los mismos apartados y sin marcas sin llenar', () => {
  const base = Object.keys(W.words('es')).sort();
  for (const l of LANGS) {
    const w = W.words(l);
    assert.deepEqual(Object.keys(w).sort(), base, `${l}: mismos apartados que es`);
    for (const m of ['car', 'bus', 'walk', 'bike', 'other']) assert.ok(w.modes[m], `${l}: modo ${m}`);
    const lines = [
      W.linePlan(l, 'Dentista', { leaveAt: TS, travelMin: 45 }),
      W.lineLate(l, 'Dentista'),
      W.lineNeedTrip(l, 'Consultorio Norte'),
      W.lineNone(l),
      W.lineSaved(l, 'Escuela', 40, 'car'),
      W.linePrep(l, 15),
      W.lineList(l),
      W.lineListItem(l, { name: 'Escuela', min: 40, mode: 'bus' }),
      W.lineListNone(l),
      W.lineDeleteAsk(l, 'Escuela'),
      W.lineDeleted(l, 'Escuela'),
      W.lineKept(l),
      W.lineNotFound(l, 'Escuela'),
      W.lineOn(l),
      W.lineOff(l),
      W.lineFull(l),
      W.lineBad(l),
      W.lineEstimate(l),
      W.lineNotice(l, 'Dentista', { estimate: true, travelMin: 45 }),
    ];
    for (const s of lines) {
      assert.equal(typeof s, 'string', l);
      assert.ok(s.trim().length > 0, `${l}: una línea vacía`);
      assert.doesNotMatch(s, /\{\w+\}|undefined|NaN/, `${l}: ${s}`);
    }
  }
});

test('las líneas dicen los números y los nombres que deben decir', () => {
  assert.match(W.linePlan('es', 'Dentista', { leaveAt: TS, travelMin: 45 }), new RegExp(`Sal a las ${clockOf('es', '', TS).replace(/[.]/g, '\\.')} para «Dentista»`));
  assert.match(W.linePlan('es', 'Dentista', { leaveAt: TS, travelMin: 45 }), /≈45 min/);
  assert.match(W.lineNotice('es', 'Dentista', { estimate: true, travelMin: 55 }), /🚪 Es hora de salir para Dentista \(≈ 55 min de camino\)/);
  assert.equal(W.lineNotice('es', 'Dentista', null), '🚪 Es hora de salir para Dentista');
  assert.match(W.lineFull('es'), /20 trayectos/);
  assert.match(W.lineNeedTrip('es', 'Consultorio Norte'), /¿Cuánto tardas en llegar a Consultorio Norte\?/);
  assert.match(W.lineSaved('es', 'Escuela', 40, 'car'), /a Escuela son 40 min en coche/);
  assert.match(W.lineSaved('es', 'Escuela', 40, 'bus'), /en camión/, 'camión en español');
  assert.match(W.lineSaved('en', 'School', 40, 'bike'), /40 min by bike/);
  assert.match(W.lineLate('es', 'Escuela'), /Ya deberías haber salido para «Escuela»/);
  assert.equal(W.lineDeleteAsk('es', 'Escuela'), '¿Borro el trayecto a Escuela? Di sí o no.');
});

test('la elección de variante: pick(lista) escoge la línea; por defecto es la primera', () => {
  assert.equal(W.lineNone('es', (l) => l[0]), W.words('es').none[0]);
  const second = (l) => l[1] ?? l[0];
  assert.match(W.linePlan('es', 'Dentista', { leaveAt: TS, travelMin: 45 }, second), /Son ≈45 min, calculado\./);
});

test('una lengua que no es de las 9 se contesta en español; el idioma de la respuesta cambia solo la respuesta', () => {
  assert.equal(W.words('xx').saved[0], W.words('es').saved[0]);
  assert.equal(W.words(undefined).plan[0], W.words('es').plan[0]);
  assert.equal(W.parse('de aquí a la escuela son 40 minutos', 'en').name, 'escuela', 'la frase se entiende igual en cualquier lengua de respuesta');
});
