// «Planear mi día» (assets/android/dayplan-core.js): agenda, recordatorios y pendientes en orden, y los textos en los 9 idiomas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, planLines, planSpeech } from '../../app/src/main/assets/android/dayplan-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const DAY = new Date(2026, 11, 22).getTime(); // martes, hora local
const H = (h, m = 0) => new Date(2026, 11, 22, h, m).getTime();
const BEFORE = new Date(2026, 11, 21, 12).getTime(); // ayer: el día no es hoy
const MIN = 60000;
const mins = (x) => Math.round((x.end - x.start) / MIN);
const kinds = (p) => p.blocks.map((b) => b.kind);
const fixed = (p) => p.blocks.filter((b) => b.kind !== 'free');

test('vacío: sin nada, todo el día libre de 8 a 22', () => {
  const p = plan({ now: BEFORE, day: DAY });
  assert.deepEqual(kinds(p), ['free']);
  assert.equal(p.blocks[0].start, H(8));
  assert.equal(p.blocks[0].end, H(22));
  assert.deepEqual(p.left, []);
  assert.deepEqual(p.clashes, []);
  assert.deepEqual(p.allDay, []);
});

test('solo eventos: fijos en su hora y huecos entre medias con 10 min de respiro', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [
    { id: 'a', title: 'Dentista', at: H(9), end: H(10) },
    { id: 'b', title: 'Gimnasio', at: H(12), end: H(13) },
  ] });
  assert.deepEqual(fixed(p).map((b) => b.title), ['Dentista', 'Gimnasio']);
  assert.deepEqual(p.free, [
    { start: H(8), end: H(8, 50) },
    { start: H(10, 10), end: H(11, 50) },
    { start: H(13, 10), end: H(22) },
  ]);
  assert.equal(p.blocks.find((b) => b.id === 'a').start, H(9));
});

test('hoy a media tarde: nada empieza antes de now, redondeado al cuarto de hora', () => {
  const p = plan({ now: H(15, 10), day: DAY, events: [{ title: 'Cita', at: H(16), end: H(17) }] });
  assert.equal(p.free[0].start, H(15, 15));
  assert.ok(p.blocks.every((b) => b.start >= H(15, 15) || b.kind === 'event'));
});

test('now justo en un cuarto de hora no se corre', () => {
  const p = plan({ now: H(15, 30), day: DAY });
  assert.equal(p.free[0].start, H(15, 30));
});

test('now con segundos sube al siguiente cuarto', () => {
  const p = plan({ now: H(15, 30) + 1000, day: DAY });
  assert.equal(p.free[0].start, H(15, 45));
});

test('eventos ya terminados hoy no salen', () => {
  const p = plan({ now: H(15), day: DAY, events: [{ title: 'Comida', at: H(12), end: H(13) }] });
  assert.deepEqual(fixed(p), []);
});

test('tareas que sobran: todas caben, una tras otra con respiro', () => {
  const p = plan({ now: BEFORE, day: DAY, tasks: [{ text: 'A' }, { text: 'B' }, { text: 'C' }] });
  const t = p.blocks.filter((b) => b.kind === 'task');
  assert.deepEqual(t.map((b) => b.title), ['A', 'B', 'C']);
  assert.equal(t[0].start, H(8));
  assert.equal(t[1].start, H(8, 40)); // 30 min + 10 de respiro
  assert.equal(t[2].start, H(9, 20));
  assert.deepEqual(p.left, []);
});

test('tareas que no caben van a left y las siguientes que sí caben entran', () => {
  const p = plan({ now: BEFORE, day: DAY, dayEnd: 9 * 60, tasks: [{ text: 'a' }, { text: 'b' }, { text: 'c', mins: 15 }] });
  assert.deepEqual(p.blocks.filter((b) => b.kind === 'task').map((b) => b.title), ['a', 'c']);
  assert.deepEqual(p.left.map((t) => t.text), ['b']);
});

test('ninguna tarea termina después de dayEnd', () => {
  const p = plan({ now: BEFORE, day: DAY, dayEnd: 10 * 60, tasks: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] });
  for (const b of p.blocks.filter((x) => x.kind === 'task')) assert.ok(b.end <= H(10));
});

test('maxTasks limita las colocadas; el resto va a left', () => {
  const p = plan({ now: BEFORE, day: DAY, maxTasks: 2, tasks: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] });
  assert.equal(p.blocks.filter((b) => b.kind === 'task').length, 2);
  assert.deepEqual(p.left.map((t) => t.text), ['c']);
});

test('mins de cada tarea manda; sin mins usa taskMins', () => {
  const p = plan({ now: BEFORE, day: DAY, taskMins: 20, tasks: [{ text: 'x', mins: 45 }, { text: 'y' }] });
  const [x, y] = p.blocks.filter((b) => b.kind === 'task');
  assert.equal(mins(x), 45);
  assert.equal(mins(y), 20);
});

test('la tarea va al hueco más largo que le quepa', () => {
  // Deja 8:00-8:20 (20 min) y 10:10-22:00: la tarea de 15 min va a la tarde, no al hueco corto de antes.
  const p = plan({ now: BEFORE, day: DAY, events: [{ title: 'Corto', at: H(8, 30), end: H(10) }], tasks: [{ text: 'T', mins: 15 }] });
  const t = p.blocks.find((b) => b.kind === 'task');
  assert.equal(t.start, H(10, 10));
});

test('choques: pares de eventos que se pisan', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [
    { title: 'Dentista', at: H(9), end: H(10) },
    { title: 'Gimnasio', at: H(9, 30), end: H(11) },
  ] });
  assert.equal(p.clashes.length, 1);
  assert.deepEqual(p.clashes[0].map((b) => b.title), ['Dentista', 'Gimnasio']);
});

test('borde que se toca no es choque', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [
    { title: 'A', at: H(9), end: H(10) },
    { title: 'B', at: H(10), end: H(11) },
  ] });
  assert.deepEqual(p.clashes, []);
});

test('recordatorios son hitos de 0 min y no chocan ni quitan hueco', () => {
  const r = plan({ now: BEFORE, day: DAY, reminders: [{ id: 'r', at: H(15), text: 'Llamar a mamá' }, { at: H(15, 0), text: 'Otro' }] });
  const hit = r.blocks.filter((b) => b.kind === 'reminder');
  assert.equal(hit.length, 2);
  assert.equal(hit[0].start, hit[0].end);
  assert.equal(hit[0].title, 'Llamar a mamá');
  assert.deepEqual(r.clashes, []);
  assert.deepEqual(r.free, [{ start: H(8), end: H(22) }]);
});

test('recordatorios de hoy ya pasados no salen', () => {
  const p = plan({ now: H(15), day: DAY, reminders: [{ at: H(10), text: 'Pasado' }, { at: H(18), text: 'Futuro' }] });
  assert.deepEqual(p.blocks.filter((b) => b.kind === 'reminder').map((b) => b.title), ['Futuro']);
});

test('los timers no cuentan', () => {
  const p = plan({ now: BEFORE, day: DAY, reminders: [{ at: H(11), text: 'Pasta', timer: true }] });
  assert.deepEqual(kinds(p), ['free']);
});

test('todo el día: títulos aparte, no ocupan la agenda', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [{ title: 'Cumpleaños de Ana', at: DAY, end: DAY + 864e5, allDay: true }] });
  assert.deepEqual(p.allDay, ['Cumpleaños de Ana']);
  assert.deepEqual(kinds(p), ['free']);
});

test('eventos de otro día no entran', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [{ title: 'Ayer', at: H(10) - 864e5, end: H(11) - 864e5 }] });
  assert.deepEqual(fixed(p), []);
});

test('huecos de menos de 20 min no se listan como libres', () => {
  const p = plan({ now: BEFORE, day: DAY, dayStart: 9 * 60, dayEnd: 10 * 60, events: [
    { title: 'x', at: H(9, 15), end: H(9, 45) }, // con 10 min de respiro quedan 9:00-9:05 y 9:55-10:00: ninguno llega a 20
  ] });
  assert.deepEqual(p.free, []);
});

test('buffer 0: tareas pegadas', () => {
  const p = plan({ now: BEFORE, day: DAY, buffer: 0, tasks: [{ text: 'a' }, { text: 'b' }] });
  const [a, b] = p.blocks.filter((x) => x.kind === 'task');
  assert.equal(b.start, a.end);
});

test('determinista: mismas entradas, misma salida', () => {
  const args = () => ({ now: H(14, 3), day: DAY, events: [{ id: 1, title: 'A', at: H(15), end: H(16) }, { title: 'B', at: H(15, 30), end: H(17) }],
    reminders: [{ at: H(18), text: 'R' }], tasks: [{ text: 'x' }, { text: 'y', mins: 50 }, { text: 'z' }] });
  assert.deepEqual(plan(args()), plan(args()));
});

test('planLines: vacío en español', () => {
  const t = planLines('es', 'es-MX', plan({ now: BEFORE, day: DAY }));
  assert.equal(t, 'Hoy no tienes nada anotado; puedes pedirme que apunte algo.');
});

test('planLines: encabezado, líneas con hora, tarea con flecha y hito', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [{ title: 'Dentista', at: H(9), end: H(10) }],
    reminders: [{ at: H(15), text: 'Llamar a mamá' }], tasks: [{ text: 'comprar leche' }] });
  const lines = planLines('es', 'es-MX', p).split('\n');
  assert.equal(lines[0], 'Tu día, en orden:');
  assert.ok(lines[1].includes('Dentista') && lines[1].includes('–') && lines[1].includes('9:00'));
  assert.ok(lines.some((l) => l.startsWith('→') && l.includes('Pendiente: comprar leche')));
  assert.ok(lines.some((l) => l.startsWith('⏰') && l.includes('Llamar a mamá')));
});

test('planLines: choque y pendientes que no caben', () => {
  const p = plan({ now: BEFORE, day: DAY, dayEnd: 10 * 60, events: [
    { title: 'Dentista', at: H(9), end: H(10) }, { title: 'Gimnasio', at: H(9, 30), end: H(10) },
  ], tasks: [{ text: 'a', mins: 60 }] });
  const t = planLines('es', 'es-MX', p);
  assert.ok(t.includes('⚠ Dentista y Gimnasio se encima'));
  assert.ok(t.includes('y 1 pendiente no cabe hoy'));
});

test('planLines: nunca pasa de 14 líneas', () => {
  const events = Array.from({ length: 20 }, (_, i) => ({ title: `E${i}`, at: H(8) + i * 30 * MIN, end: H(8) + i * 30 * MIN + 10 * MIN }));
  const lines = planLines('en', 'en-US', plan({ now: BEFORE, day: DAY, events })).split('\n');
  assert.equal(lines.length, 14);
  assert.match(lines[13], /more/);
});

test('planLines: solo pendientes que no caben', () => {
  const p = plan({ now: BEFORE, day: DAY, dayStart: 8 * 60, dayEnd: 8 * 60 + 5, tasks: [{ text: 'a' }] });
  assert.equal(planLines('en', 'en-US', p), 'You have 1 to-do that does not fit today.');
});

test('planSpeech: cuenta, primera cosa y choque', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [
    { title: 'Dentista', at: H(9), end: H(10) }, { title: 'Gimnasio', at: H(9, 30), end: H(11) },
    { title: 'Cena', at: H(20), end: H(21) },
  ] });
  const s = planSpeech('es', 'es-MX', p);
  assert.equal(s, 'Tienes 3 cosas hoy; la primera es Dentista a las 9. Hay un choque entre Dentista y Gimnasio.');
});

test('planSpeech: vacío y con una sola cosa', () => {
  assert.equal(planSpeech('es', 'es-MX', plan({ now: BEFORE, day: DAY })), 'Hoy no tienes nada anotado.');
  const one = plan({ now: BEFORE, day: DAY, events: [{ title: 'Médico', at: H(11), end: H(12) }] });
  assert.match(planSpeech('es', 'es-MX', one), /^Tienes 1 cosa hoy; la primera es Médico a las 11\./);
});

test('textos en los 9 idiomas: no vacíos, y cae a en si el idioma no existe', () => {
  const p = plan({ now: BEFORE, day: DAY, events: [{ title: 'X', at: H(9), end: H(10) }, { title: 'Y', at: H(9, 30), end: H(10) }],
    reminders: [{ at: H(15), text: 'R' }], tasks: [{ text: 'T' }] });
  const empty = plan({ now: BEFORE, day: DAY });
  for (const l of LANGS) {
    const a = planLines(l, '', p);
    const b = planSpeech(l, '', p);
    const c = planLines(l, '', empty);
    const d = planSpeech(l, '', empty);
    assert.ok(a.length > 0 && b.length > 0 && c.length > 0 && d.length > 0, l);
    assert.ok(a.split('\n').length <= 14, l);
  }
  assert.equal(planLines('xx', 'en-US', empty), planLines('en', 'en-US', empty));
});
