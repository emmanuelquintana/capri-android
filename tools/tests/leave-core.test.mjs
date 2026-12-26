// Hora de salir (1.18): el cálculo de la hora de salir (leave-core.js): los tiempos por lugar, la hora pico, la medianoche, los
// lugares, lo que dice cada cita, y el libro de localStorage cuando está dañado. Lo que se dice lo prueba leave-words.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../app/src/main/assets/android/leave-core.js';

const MIN = 60 * 1000;
// local times: the same clock in every time zone (March 2026 has no DST change in Spain or in the US before the 29th)
const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const TUE = (h, mi = 0) => at(2026, 3, 10, h, mi); // a Tuesday (rush hour applies)
const SAT = (h, mi = 0) => at(2026, 3, 14, h, mi); // a Saturday (never rush)
const ev = (title, start, extra = {}) => ({ id: `e-${title}`, title, at: start, end: start + 60 * MIN, allDay: false, src: 'own', ...extra });
const book = (o = {}) => C.readBook({ on: true, prep: 10, buffer: 5, lead: 5, rush: true, places: [{ id: 'esc', name: 'Escuela', min: 40, mode: 'car' }], ...o });

test('el libro dañado se lee como el libro por defecto, nunca lanza', () => {
  const def = C.emptyBook();
  assert.deepEqual(C.readBook('{roto'), def);
  assert.deepEqual(C.readBook(undefined), def);
  assert.deepEqual(C.readBook(null), def);
  assert.deepEqual(C.readBook('[]'), def);
  assert.deepEqual(C.readBook('"hola"'), def);
  assert.deepEqual(C.readBook({ places: 'x' }).places, []);
  assert.equal(def.prep, 10);
  assert.equal(def.buffer, 5);
  assert.equal(def.lead, 5);
  assert.equal(def.rush, true);
  assert.equal(def.on, false);
  assert.equal(def.defaultMin, null);
});

test('el libro guardado se limpia: márgenes con tope, lugares malos fuera, máximo 20 lugares', () => {
  const b = C.readBook(JSON.stringify({
    on: 'si', prep: 999, buffer: -4, lead: 'abc', rush: false, defaultMin: 0,
    places: [
      { id: 'a', name: 'Casa', min: 10, mode: 'walk' },
      { id: 'b', name: '', min: 10, mode: 'car' },        // sin nombre
      { id: 'c', name: 'Escuela', min: 0, mode: 'car' },  // menos de 1 minuto
      { id: 'd', name: 'Gym', min: 20, mode: 'avion' },   // modo raro: 'other'
      { id: 'a', name: 'Repetido', min: 5, mode: 'bus' }, // id repetido
      null,
    ],
  }));
  assert.equal(b.on, false, 'on solo es true si es true');
  assert.equal(b.prep, 60);
  assert.equal(b.buffer, 0);
  assert.equal(b.lead, 5, 'un valor que no es número vuelve al de por defecto');
  assert.equal(b.rush, false);
  assert.equal(b.defaultMin, null, 'defaultMin 0 no es un trayecto');
  assert.deepEqual(b.places.map((p) => [p.id, p.mode]), [['a', 'walk'], ['d', 'other']]);
  const many = C.readBook({ places: Array.from({ length: 25 }, (_, i) => ({ id: `p${i}`, name: `L${i}`, min: 5, mode: 'car' })) });
  assert.equal(many.places.length, C.MAX_PLACES);
  assert.equal(C.MAX_PLACES, 20);
});

test('los lugares: añadir (nombre único, sin acentos ni mayúsculas), máximo, cambiar, quitar, buscar', () => {
  const b = book();
  const dup = C.addPlace(b, { name: 'ESCUELA', min: 30, mode: 'bus' });
  assert.equal(dup.error, 'exists', 'Escuela y ESCUELA son el mismo lugar');
  assert.equal(C.addPlace(b, { name: 'Gym', min: 0 }).error, 'bad');
  assert.equal(C.addPlace(b, { name: 'Gym', min: 601 }).error, 'bad');
  assert.equal(C.addPlace(b, { name: '   ', min: 5 }).error, 'bad');
  const ok = C.addPlace(b, { name: 'Clínica Sol', min: 25, mode: 'bike' }, TUE(9));
  assert.equal(ok.book.places.length, 2);
  assert.equal(ok.place.mode, 'bike');
  assert.equal(b.places.length, 1, 'el libro de antes no cambia');
  let full = b;
  for (let i = 0; i < 19; i++) full = C.addPlace(full, { name: `Lugar ${i}`, min: 5 }).book;
  assert.equal(full.places.length, 20);
  assert.equal(C.addPlace(full, { name: 'Uno más', min: 5 }).error, 'full');
  const changed = C.updatePlace(ok.book, ok.place.id, { min: 35 });
  assert.equal(changed.places.find((p) => p.id === ok.place.id).min, 35);
  assert.equal(C.updatePlace(ok.book, 'nope', { min: 1 }), ok.book);
  assert.equal(C.removePlace(ok.book, ok.place.id).places.length, 1);
  assert.equal(C.findPlace(ok.book, 'clinica sol').name, 'Clínica Sol', 'sin acentos ni mayúsculas');
  assert.equal(C.findPlace(ok.book, 'Clin'), null, 'un prefijo no es el lugar');
});

test('nombre del lugar en el texto: palabras enteras, sin acentos, el nombre más largo gana', () => {
  const places = [{ id: 'a', name: 'casa', min: 10, mode: 'car' }, { id: 'b', name: 'casa de mi abuela', min: 30, mode: 'bus' }];
  assert.equal(C.placeIn('Visita en casa de mi abuela', places).min, 30, 'el más largo');
  assert.equal(C.placeIn('Comida en casa', places).min, 10);
  assert.equal(C.placeIn('Cita en Solar', [{ id: 's', name: 'Sol', min: 5, mode: 'car' }]), null, 'Sol no está dentro de Solar');
  assert.equal(C.placeIn('Dentista en clinica', [{ id: 'c', name: 'Clínica', min: 20, mode: 'car' }]).min, 20, 'la tilde no cuenta');
  assert.equal(C.placeIn('', places), null);
  assert.equal(C.placeIn('algo', null), null);
});

test('el cálculo: salir = llegada − margen − trayecto − preparación (sábado, sin hora pico)', () => {
  const p = C.plan(ev('Dentista en Escuela', SAT(10)), book(), SAT(6));
  assert.equal(p.leaveAt, SAT(9, 5), '10:00 − 5 llegar antes − 40 de camino − 10 de arreglarme = 9:05');
  assert.equal(p.arriveBy, SAT(9, 55));
  assert.equal(p.travelMin, 40);
  assert.equal(p.baseMin, 40);
  assert.equal(p.rushApplied, false);
  assert.equal(p.source, 'place');
  assert.equal(p.estimate, true, 'siempre es un cálculo');
  assert.equal(p.late, false);
});

test('hora pico entre semana en coche: ×1.3 redondeado hacia arriba a 5 min (40 → 55)', () => {
  assert.equal(C.rushed(40), 55);
  assert.equal(C.rushed(25), 35);
  assert.equal(C.rushed(30), 40);
  assert.equal(C.rushed(50), 65);
  assert.equal(C.rushed(1), 5);
  assert.equal(C.rushed(39), 55);
  const p = C.plan(ev('Dentista en Escuela', TUE(10)), book(), TUE(6));
  assert.equal(p.rushApplied, true, 'martes a las 9:15 de salida: en hora pico');
  assert.equal(p.travelMin, 55);
  assert.equal(p.leaveAt, TUE(8, 50), '10:00 − 5 − 55 − 10 = 8:50');
});

test('hora pico: solo coche y bus; a pie, en bici u otro medio no sube; con rush apagado no sube', () => {
  const walk = C.plan(ev('Dentista en Escuela', TUE(10)), book({ places: [{ id: 'e', name: 'Escuela', min: 40, mode: 'walk' }] }), TUE(6));
  assert.equal(walk.rushApplied, false);
  assert.equal(walk.travelMin, 40);
  const bike = C.plan(ev('Dentista en Escuela', TUE(10)), book({ places: [{ id: 'e', name: 'Escuela', min: 40, mode: 'bike' }] }), TUE(6));
  assert.equal(bike.rushApplied, false);
  const bus = C.plan(ev('Dentista en Escuela', TUE(10)), book({ places: [{ id: 'e', name: 'Escuela', min: 40, mode: 'bus' }] }), TUE(6));
  assert.equal(bus.rushApplied, true);
  const off = C.plan(ev('Dentista en Escuela', TUE(10)), book({ rush: false }), TUE(6));
  assert.equal(off.rushApplied, false);
  assert.equal(off.travelMin, 40);
});

test('hora pico: las ventanas y sus bordes (07:00, 09:30, 17:00, 20:00 cuentan; un minuto fuera no)', () => {
  const at2 = (h, mi) => TUE(h, mi);
  assert.equal(C.rushAt(at2(6, 59), 'car'), false);
  assert.equal(C.rushAt(at2(7, 0), 'car'), true);
  assert.equal(C.rushAt(at2(9, 30), 'car'), true);
  assert.equal(C.rushAt(at2(9, 31), 'car'), false);
  assert.equal(C.rushAt(at2(12, 0), 'car'), false, 'a mediodía no hay hora pico');
  assert.equal(C.rushAt(at2(16, 59), 'bus'), false);
  assert.equal(C.rushAt(at2(17, 0), 'bus'), true);
  assert.equal(C.rushAt(at2(20, 0), 'bus'), true);
  assert.equal(C.rushAt(at2(20, 1), 'bus'), false);
  assert.equal(C.rushAt(SAT(8, 0), 'car'), false, 'sábado no');
  assert.equal(C.rushAt(at(2026, 3, 8, 8, 0), 'car'), false, 'domingo no');
  assert.equal(C.rushAt(at2(8, 0), 'other'), false);
});

test('la hora pico se decide al empezar el viaje (la salida con el tiempo base): los bordes de la plan', () => {
  // la salida base = llegada − margen − 40 min: 07:00 de salida → sí; 06:59 → no
  const yes = C.plan(ev('Dentista en Escuela', TUE(7, 45)), book(), TUE(6));
  assert.equal(yes.rushApplied, true, '7:45 − 5 − 40 = 7:00 exacto');
  const no = C.plan(ev('Dentista en Escuela', TUE(7, 44)), book(), TUE(6));
  assert.equal(no.rushApplied, false, '7:44 − 5 − 40 = 6:59');
});

test('medianoche: una cita a las 00:30 del miércoles sale el martes a las 23:35 (sin cambiar de día mal)', () => {
  const now = TUE(23, 30);
  const wed = at(2026, 3, 11, 0, 30);
  const p = C.plan(ev('Dentista en Escuela', wed), book(), now);
  assert.equal(p.leaveAt, at(2026, 3, 10, 23, 35), '0:30 − 5 − 40 − 10 = 23:35 del martes');
  assert.equal(C.dayKey(p.leaveAt), '2026-03-10');
  assert.equal(p.late, false);
  const list = C.upcoming([ev('Dentista en Escuela', wed)], now);
  assert.equal(list.length, 1, 'sin citas hoy, se mira mañana');
  assert.equal(C.dayKey(at(2026, 3, 10, 23, 59)) !== C.dayKey(at(2026, 3, 11, 0, 1)), true);
});

test('sin lugar o sin trayecto conocido: null (nada inventado)', () => {
  assert.equal(C.plan(ev('Dentista', SAT(10)), book(), SAT(6)), null, 'ni lugar ni trayecto');
  assert.equal(C.plan(ev('Dentista en Consultorio Norte', SAT(10)), book(), SAT(6)), null, 'hay lugar pero no hay tiempo');
  assert.equal(C.plan(ev('Dentista', SAT(10)), book({ defaultMin: 30 }), SAT(6)), null, 'un trayecto por defecto no inventa un lugar');
  assert.equal(C.plan(null, book(), SAT(6)), null);
  assert.equal(C.plan({ title: 'x', at: 'mañana' }, book(), SAT(6)), null);
});

test('trayecto por defecto: cuando la cita nombra un lugar que no está guardado (modo otro: sin hora pico)', () => {
  const b = book({ defaultMin: 30 });
  const p = C.plan(ev('Cita en Consultorio Norte', TUE(10)), b, TUE(6));
  assert.equal(p.source, 'default');
  assert.equal(p.travelMin, 30);
  assert.equal(p.mode, 'other');
  assert.equal(p.rushApplied, false, 'de un tiempo por defecto no se sabe el medio: no sube');
  assert.equal(p.placeName, 'Consultorio Norte');
  assert.equal(C.plan(ev('Cita en Escuela', SAT(10)), b, SAT(6)).source, 'place', 'un lugar guardado gana al por defecto');
});

test('el lugar sale del campo location cuando lo hay, y del título con «en / at» cuando no', () => {
  const b = book();
  assert.equal(C.placeIn('Clase | Escuela Primaria', b.places).name, 'Escuela');
  assert.equal(C.plan({ id: 'x', title: 'Clase', location: 'Escuela Primaria', at: SAT(10), allDay: false, src: 'own' }, b, SAT(6)).source, 'place');
  assert.equal(C.placeTextOf({ title: 'Dentista en Clínica Sol' }), 'Clínica Sol');
  assert.equal(C.placeTextOf({ title: 'Dentista at Sunny Clinic' }), 'Sunny Clinic');
  assert.equal(C.placeTextOf({ title: 'Dentista en la clínica Sol' }), 'clínica Sol', 'quita el artículo');
  assert.equal(C.placeTextOf({ title: 'Cita a las 5' }), '');
  assert.equal(C.placeTextOf({ title: 'Reunión con Ana' }), '');
  assert.equal(C.placeTextOf({ title: 'Dentista en 2 horas' }), '', 'con un número no es un lugar');
  assert.equal(C.placeTextOf({ title: 'Dentista', location: 'Ventanilla 3' }), 'Ventanilla 3');
  assert.equal(C.placeTextOf(null), '');
});

test('todo día y los eventos que empiezan en menos de un minuto no tienen plan', () => {
  const b = book();
  assert.equal(C.plan(ev('Escuela todo el día', SAT(10), { allDay: true }), b, SAT(6)), null);
  assert.equal(C.plan(ev('Escuela', SAT(10)), b, SAT(10) - 30 * 1000), null, 'faltan 30 segundos');
  assert.equal(C.plan(ev('Escuela', SAT(10)), b, SAT(10) - 90 * 1000) !== null, true, 'faltan 90 segundos');
});

test('llegar tarde: leaveAt ya pasó → late, y el cálculo sigue siendo el mismo', () => {
  const p = C.plan(ev('Escuela', SAT(9)), book(), SAT(8, 30));
  assert.equal(p.leaveAt, SAT(8, 5), '9:00 − 5 − 40 − 10 = 8:05, ya pasó a las 8:30');
  assert.equal(p.late, true);
});

test('qué cita se mira: la primera de hoy con plan; la que tiene lugar sin trayecto se pregunta; si no, mañana', () => {
  const b = book();
  const now = SAT(6);
  const sinPlan = ev('Reunión en Oficina Norte', SAT(7));
  const conPlan = ev('Clase en Escuela', SAT(11));
  const r = C.pickAnswer([conPlan, sinPlan], b, now);
  assert.equal(r.kind, 'needTrip', 'la primera con lugar y sin trayecto se pregunta antes');
  assert.equal(r.place, 'Oficina Norte');
  const r2 = C.pickAnswer([ev('Reunión con Ana', SAT(7)), conPlan], b, now);
  assert.equal(r2.kind, 'plan', 'la que no tiene lugar se salta');
  assert.equal(r2.ev, conPlan);
  const tomorrow = ev('Clase en Escuela', at(2026, 3, 15, 10));
  assert.equal(C.pickAnswer([tomorrow], b, now).kind, 'plan', 'sin citas hoy, mañana');
  assert.equal(C.pickAnswer([], b, now).kind, 'none');
  assert.equal(C.pickAnswer([ev('Pasado', SAT(5))], b, now).kind, 'none', 'lo que ya pasó no cuenta');
});

test('avisos: hoy (desde ahora) y mañana antes de las 12:00; no los de todo el día ni los de pasado mañana', () => {
  const now = TUE(20);
  const list = [
    ev('Hoy tarde', TUE(21)),
    ev('Mañana 11:59', at(2026, 3, 11, 11, 59)),
    ev('Mañana 12:00', at(2026, 3, 11, 12, 0)),
    ev('Pasado mañana', at(2026, 3, 12, 8)),
    ev('Día entero', at(2026, 3, 11, 8), { allDay: true }),
    ev('Ya fue', TUE(19)),
  ];
  assert.deepEqual(C.noticeCandidates(list, now).map((e) => e.title), ['Hoy tarde', 'Mañana 11:59']);
});

test('la clave de un evento: la de la agenda propia es su id; la del teléfono es su hora y su título (no cambia si se reordena)', () => {
  assert.equal(C.eventKey({ id: 'abc', src: 'own', at: 1, title: 'X' }), 'own:abc');
  assert.equal(C.eventKey({ id: 'dev:0', src: 'device', at: 5, title: 'Clase' }), 'dev:5:Clase');
  assert.equal(C.eventKey({ id: 'dev:9', src: 'device', at: 5, title: 'Clase' }), 'dev:5:Clase');
  assert.equal(C.eventKey(null), '');
});

test('los avisos: noticeActions crea uno por cita con plan, lo recalcula si cambia, y quita los que sobran (sin tocar los ajenos)', () => {
  const now = TUE(20);
  const tomorrow = at(2026, 3, 11, 10);
  const e = ev('Clase en Escuela', tomorrow);
  const textOf = (x, p) => `aviso ${x.title} ${p.travelMin}`;
  const b = book({ lead: 5 });
  const adds = C.noticeActions({ events: [e], book: b, list: [], now, textOf });
  assert.equal(adds.length, 1);
  assert.equal(adds[0].act, 'add');
  const plan = C.plan(e, b, now);
  assert.equal(adds[0].at, plan.leaveAt - 5 * MIN);
  assert.equal(adds[0].text, `aviso Clase en Escuela ${plan.travelMin}`);
  assert.equal(adds[0].key, C.eventKey(e));
  // el mismo estado: nada que hacer
  const have = [{ id: 'r1', at: adds[0].at, text: adds[0].text, leave: adds[0].key }];
  assert.deepEqual(C.noticeActions({ events: [e], book: b, list: have, now, textOf }), []);
  // un recordatorio ajeno (sin `leave`) no se toca
  const ajeno = { id: 'x', at: 1, text: 'Pastilla', ev: null };
  assert.deepEqual(C.noticeActions({ events: [e], book: b, list: [...have, ajeno], now, textOf }), []);
  // la cita se mueve: se reajusta el mismo recordatorio
  const moved = ev('Clase en Escuela', tomorrow + 60 * MIN);
  const re = C.noticeActions({ events: [moved], book: b, list: have, now, textOf });
  assert.equal(re.length, 1);
  assert.equal(re[0].act, 'edit');
  assert.equal(re[0].id, 'r1');
  // la cita se quita: se quita su recordatorio
  assert.deepEqual(C.noticeActions({ events: [], book: b, list: have, now, textOf }), [{ act: 'remove', id: 'r1' }]);
  // el aviso apagado: se quitan todos los suyos
  assert.deepEqual(C.noticeActions({ events: [e], book: book({ on: false }), list: have, now, textOf }), [{ act: 'remove', id: 'r1' }]);
  // un aviso cuya hora ya pasó no se crea
  const tarde = C.noticeActions({ events: [ev('Escuela', TUE(21))], book: book({ lead: 30 }), list: [], now, textOf });
  assert.equal(tarde.length, 0, 'leaveAt − 30 min ya pasó');
  // dos recordatorios con la misma clave: uno se conserva y el otro se quita
  const dos = [{ id: 'a', leave: adds[0].key, at: adds[0].at, text: adds[0].text }, { id: 'b', leave: adds[0].key, at: 1, text: 'viejo' }];
  assert.deepEqual(C.noticeActions({ events: [e], book: b, list: dos, now, textOf }), [{ act: 'remove', id: 'b' }]);
});

test('lo que se hace con los avisos se aplica a un objeto de recordatorios (add / edit / remove)', () => {
  const calls = [];
  const rem = {
    list: [],
    add(at, text, extra) { calls.push(['add', at, text, extra]); },
    edit(id, patch) { calls.push(['edit', id, patch]); },
    remove(id) { calls.push(['remove', id]); },
  };
  const n = C.applyNotices(rem, [
    { act: 'add', key: 'own:1', at: 5, text: 'a' },
    { act: 'edit', id: 'r', key: 'own:2', at: 6, text: 'b' },
    { act: 'remove', id: 'q' },
    { act: 'otra' },
  ]);
  assert.equal(n, 3);
  assert.deepEqual(calls[0], ['add', 5, 'a', { leave: 'own:1' }]);
  assert.deepEqual(calls[1], ['edit', 'r', { at: 6, text: 'b' }]);
  assert.deepEqual(calls[2], ['remove', 'q']);
  assert.equal(C.applyNotices(null, []), 0);
});
