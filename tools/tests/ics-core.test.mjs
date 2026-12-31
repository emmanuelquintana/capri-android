// Importar un .ics (assets/android/ics-core.js): eventos simples, zonas, todo el día, repeticiones, basura y límites.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs } from '../../app/src/main/assets/android/ics-core.js';

const DAY = 864e5;
const UTC = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);
const LOC = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
// ventana de prueba: del 20 al 31 de diciembre de 2026, UTC
const FROM = UTC(2026, 12, 20);
const TO = UTC(2026, 12, 31);
const W = { from: FROM, to: TO };
// envuelve VEVENTs en un calendario
const cal = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//ES', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');

test('evento simple en UTC (Z)', () => {
  const r = parseIcs(cal(ev('SUMMARY:Dentista', 'DTSTART:20261222T090000Z', 'DTEND:20261222T100000Z')), W);
  assert.deepEqual(r, [{ title: 'Dentista', at: UTC(2026, 12, 22, 9), end: UTC(2026, 12, 22, 10), allDay: false }]);
});

test('hora flotante es hora local', () => {
  const r = parseIcs(cal(ev('SUMMARY:Local', 'DTSTART:20261222T140000', 'DTEND:20261222T150000')), W);
  assert.equal(r[0].at, LOC(2026, 12, 22, 14));
  assert.equal(r[0].end, LOC(2026, 12, 22, 15));
});

test('TZID con nombre IANA: la hora de pared se convierte en esa zona', () => {
  const madrid = parseIcs(cal(ev('SUMMARY:Reunión', 'DTSTART;TZID=Europe/Madrid:20261222T100000', 'DTEND;TZID=Europe/Madrid:20261222T110000')), W);
  assert.equal(madrid[0].at, UTC(2026, 12, 22, 9)); // CET = UTC+1 en diciembre
  assert.equal(madrid[0].end, UTC(2026, 12, 22, 10));
  const mx = parseIcs(cal(ev('SUMMARY:Junta', 'DTSTART;TZID=America/Mexico_City:20261222T100000', 'DTEND;TZID=America/Mexico_City:20261222T103000')), W);
  assert.equal(mx[0].at, UTC(2026, 12, 22, 16)); // sin horario de verano desde 2022: UTC-6
  assert.equal(mx[0].end - mx[0].at, 30 * 60e3);
});

test('TZID que no es IANA se trata como hora local', () => {
  const r = parseIcs(cal(ev('SUMMARY:Raro', 'DTSTART;TZID=Mars Standard Time:20261222T080000', 'DTEND;TZID=Mars Standard Time:20261222T090000')), W);
  assert.equal(r[0].at, LOC(2026, 12, 22, 8));
});

test('todo el día: VALUE=DATE, DTEND exclusivo, sin hora', () => {
  const r = parseIcs(cal(ev('SUMMARY:Cumpleaños', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225')), W);
  assert.deepEqual(r, [{ title: 'Cumpleaños', at: LOC(2026, 12, 24), end: LOC(2026, 12, 25), allDay: true }]);
});

test('todo el día de dos días: el fin es el día siguiente al último', () => {
  const r = parseIcs(cal(ev('SUMMARY:Viaje', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261226')), W);
  assert.equal(r[0].end, LOC(2026, 12, 26));
});

test('todo el día sin DTEND dura un día', () => {
  const r = parseIcs(cal(ev('SUMMARY:Festivo', 'DTSTART;VALUE=DATE:20261225')), W);
  assert.equal(r[0].end, LOC(2026, 12, 26));
});

test('DURATION en lugar de DTEND', () => {
  const r = parseIcs(cal(ev('SUMMARY:Corto', 'DTSTART:20261222T090000Z', 'DURATION:PT1H30M')), W);
  assert.equal(r[0].end - r[0].at, 90 * 60e3);
});

test('semanal con BYDAY y EXDATE: solo los días pedidos, sin el excluido', () => {
  // martes y jueves, del 22 de diciembre; sale el 24 (jueves)
  const r = parseIcs(cal(ev('SUMMARY:Clase', 'DTSTART:20261222T180000Z', 'DTEND:20261222T190000Z',
    'RRULE:FREQ=WEEKLY;BYDAY=TU,TH', 'EXDATE:20261224T180000Z')), W);
  assert.deepEqual(r.map((e) => e.at), [
    UTC(2026, 12, 22, 18), UTC(2026, 12, 29, 18), UTC(2026, 12, 31, 18),
  ].filter((t) => t < TO));
  assert.equal(r.length, 2); // 22 y 29 (el 31 no entra: TO es exclusivo)
});

test('semanal con BYDAY sale solo en esos días dentro de la ventana', () => {
  const r = parseIcs(cal(ev('SUMMARY:Gym', 'DTSTART:20261221T180000Z', 'DTEND:20261221T190000Z', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR')),
    { from: UTC(2026, 12, 21), to: UTC(2027, 1, 1) });
  // lunes 21, miércoles 23, viernes 25, lunes 28, miércoles 30
  assert.deepEqual(r.map((e) => new Date(e.at).getUTCDate()), [21, 23, 25, 28, 30]);
});

test('EXDATE de todo el día quita esa repetición', () => {
  const r = parseIcs(cal(ev('SUMMARY:Pago', 'DTSTART;VALUE=DATE:20261220', 'RRULE:FREQ=MONTHLY', 'EXDATE;VALUE=DATE:20261220')),
    { from: UTC(2026, 12, 1), to: UTC(2027, 2, 1) });
  assert.deepEqual(r.map((e) => e.at), [LOC(2027, 1, 20)]);
});

test('COUNT corta la serie (la primera cuenta)', () => {
  const r = parseIcs(cal(ev('SUMMARY:Tres', 'DTSTART:20261222T090000Z', 'DTEND:20261222T100000Z', 'RRULE:FREQ=DAILY;COUNT=3')),
    { from: UTC(2026, 12, 1), to: UTC(2027, 1, 1) });
  assert.equal(r.length, 3);
  assert.equal(r[2].at, UTC(2026, 12, 24, 9));
});

test('UNTIL corta la serie (fecha con hora en UTC, inclusiva)', () => {
  const r = parseIcs(cal(ev('SUMMARY:Hasta', 'DTSTART:20261222T090000Z', 'RRULE:FREQ=DAILY;UNTIL=20261224T090000Z')),
    { from: UTC(2026, 12, 1), to: UTC(2027, 1, 1) });
  assert.deepEqual(r.map((e) => e.at), [UTC(2026, 12, 22, 9), UTC(2026, 12, 23, 9), UTC(2026, 12, 24, 9)]);
});

test('UNTIL de solo fecha incluye ese día', () => {
  const r = parseIcs(cal(ev('SUMMARY:Hasta día', 'DTSTART;VALUE=DATE:20261222', 'RRULE:FREQ=DAILY;UNTIL=20261223')),
    { from: UTC(2026, 12, 1), to: UTC(2027, 1, 1) });
  assert.equal(r.length, 2);
});

test('diario con INTERVAL=2 y ventana que empieza después del inicio', () => {
  const r = parseIcs(cal(ev('SUMMARY:Pastilla', 'DTSTART:20261201T080000Z', 'DTEND:20261201T081000Z', 'RRULE:FREQ=DAILY;INTERVAL=2')),
    { from: UTC(2026, 12, 20), to: UTC(2026, 12, 27) });
  // impares del 1 al 31: 21, 23, 25 (el 27 queda fuera porque TO es exclusivo)
  assert.deepEqual(r.map((e) => new Date(e.at).getUTCDate()), [21, 23, 25]);
});

test('mensual se salta los meses sin ese día', () => {
  const r = parseIcs(cal(ev('SUMMARY:Fin de mes', 'DTSTART;VALUE=DATE:20261031', 'RRULE:FREQ=MONTHLY')),
    { from: UTC(2026, 12, 1), to: UTC(2027, 4, 1) });
  // 31 de diciembre, enero y marzo tienen 31; febrero no
  assert.deepEqual(r.map((e) => e.at), [LOC(2026, 12, 31), LOC(2027, 1, 31), LOC(2027, 3, 31)]);
});

test('anual repite el mismo día cada año', () => {
  const r = parseIcs(cal(ev('SUMMARY:Aniversario', 'DTSTART;VALUE=DATE:20200115', 'RRULE:FREQ=YEARLY')),
    { from: UTC(2026, 1, 1), to: UTC(2028, 1, 1) });
  assert.deepEqual(r.map((e) => e.at), [LOC(2026, 1, 15), LOC(2027, 1, 15)]);
});

test('cancelado se descarta', () => {
  const r = parseIcs(cal(ev('SUMMARY:No va', 'DTSTART:20261222T090000Z', 'STATUS:CANCELLED')), W);
  assert.deepEqual(r, []);
});

test('líneas dobladas se unen (espacio o tabulador)', () => {
  const text = cal('BEGIN:VEVENT', 'SUMMARY:Reunión de', '  equipo muy larga' /* un espacio de plegado + el de verdad */, 'DTSTART:2026122', ' 2T090000Z', 'DTEND:20261222T1000', '\t00Z', 'END:VEVENT');
  const r = parseIcs(text, W);
  assert.equal(r.length, 1);
  assert.equal(r[0].title, 'Reunión de equipo muy larga');
  assert.equal(r[0].at, UTC(2026, 12, 22, 9));
  assert.equal(r[0].end, UTC(2026, 12, 22, 10));
});

test('escapes: \\n, \\, \\; y \\\\', () => {
  const r = parseIcs(cal(ev('SUMMARY:Compras\\, pan\\; leche\\\\fin\\nlinea 2', 'DTSTART:20261222T090000Z')), W);
  assert.equal(r[0].title, 'Compras, pan; leche\\fin linea 2');
});

test('texto sin SUMMARY deja el título vacío', () => {
  const r = parseIcs(cal(ev('DTSTART:20261222T090000Z')), W);
  assert.equal(r[0].title, '');
});

test('evento que solo toca el borde no entra', () => {
  const r = parseIcs(cal(ev('SUMMARY:Antes', 'DTSTART:20261219T090000Z', 'DTEND:20261220T000000Z'),
    ev('SUMMARY:Después', 'DTSTART:20261231T000000Z', 'DTEND:20261231T010000Z')), W);
  assert.deepEqual(r, []);
});

test('basura, vacío y no-texto devuelven []', () => {
  assert.deepEqual(parseIcs('', W), []);
  assert.deepEqual(parseIcs(undefined), []);
  assert.deepEqual(parseIcs(null, W), []);
  assert.deepEqual(parseIcs(42, W), []);
  assert.deepEqual(parseIcs('\u0000\u0001 %%% ::: BEGIN:VEVENT DTSTART:xx END:VEVENT', W), []);
  assert.deepEqual(parseIcs('BEGIN:VEVENT\nSUMMARY:sin fin', W), []);
  assert.deepEqual(parseIcs(cal(ev('SUMMARY:Fecha mala', 'DTSTART:20261342T250000Z')), W), []);
  assert.deepEqual(parseIcs(cal(ev('SUMMARY:Sin inicio')), W), []);
});

test('RECURRENCE-ID se salta sin romper el resto', () => {
  const r = parseIcs(cal(ev('SUMMARY:Serie', 'DTSTART:20261222T090000Z', 'RRULE:FREQ=DAILY;COUNT=2'),
    ev('SUMMARY:Excepción', 'RECURRENCE-ID:20261223T090000Z', 'DTSTART:20261223T100000Z')),
  { from: UTC(2026, 12, 1), to: UTC(2027, 1, 1) });
  assert.deepEqual(r.map((e) => e.title), ['Serie', 'Serie']);
});

test('alarmas dentro del evento no cambian nada', () => {
  const r = parseIcs(cal('BEGIN:VEVENT', 'SUMMARY:Con alarma', 'DTSTART:20261222T090000Z', 'BEGIN:VALARM', 'SUMMARY:Aviso', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT'), W);
  assert.deepEqual(r.map((e) => e.title), ['Con alarma']);
});

test('límite max: se devuelven los primeros en orden', () => {
  const events = Array.from({ length: 10 }, (_, i) => ev(`SUMMARY:E${i}`, `DTSTART:202612${String(20 + i).padStart(2, '0')}T090000Z`));
  const r = parseIcs(cal(...events), { from: FROM, to: UTC(2026, 12, 31), max: 3 });
  assert.deepEqual(r.map((e) => e.title), ['E0', 'E1', 'E2']);
});

test('varios eventos salen ordenados por inicio', () => {
  const r = parseIcs(cal(ev('SUMMARY:B', 'DTSTART:20261223T090000Z'), ev('SUMMARY:A', 'DTSTART:20261222T090000Z')), W);
  assert.deepEqual(r.map((e) => e.title), ['A', 'B']);
});

test('texto demasiado grande (más de 2 MB) devuelve []', () => {
  const big = cal(ev('SUMMARY:Grande', 'DTSTART:20261222T090000Z')) + ' '.repeat(2 * 1024 * 1024);
  assert.deepEqual(parseIcs(big, W), []);
});

test('una regla sin fin se corta por la ventana', () => {
  const r = parseIcs(cal(ev('SUMMARY:Siempre', 'DTSTART:20000101T090000Z', 'RRULE:FREQ=DAILY')), { from: UTC(2026, 12, 20), to: UTC(2026, 12, 23) });
  assert.equal(r.length, 3);
});
