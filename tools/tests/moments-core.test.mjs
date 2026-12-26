// Momentos y recuerdos (1.18): fechas especiales, días juntas, álbum y lo que toca hoy (moments-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_DATES, MAX_ALBUM, MAX_NAME, MAX_NOTE, MILESTONES, makeBook, normalize, withFirst, addDate, removeDate, addMemory, removeAlbum,
  addAuto, markDone, dueToday, dueTomorrow, nextUp, daysTogether, albumSorted, validDate,
} from '../../app/src/main/assets/android/moments-core.js';

// local noon: the same calendar day in every time zone
const at = (y, m, d, hh = 12, mm = 0) => new Date(y, m - 1, d, hh, mm).getTime();
const withDate = (book, name, m, d, y) => addDate(book, { name, m, d, y }, at(2026, 1, 1)).book;

test('forma del libro y lectura de datos basura', () => {
  assert.deepEqual(makeBook(), { v: 1, first: 0, dates: [], album: [], done: {} });
  assert.deepEqual(normalize('no es json {'), makeBook());
  assert.deepEqual(normalize(null), makeBook());
  assert.deepEqual(normalize('[1,2,3]'), makeBook());
  assert.deepEqual(normalize({ dates: 'x', album: 7, done: [] }), makeBook());
  const b = normalize(JSON.stringify({ first: -5, dates: [{ id: 'a', name: 'Mamá', m: 5, d: 3 }, { id: 'b', name: '', m: 5, d: 3 }, { id: 'c', name: 'Bad', m: 2, d: 30 }], album: [{ id: 'x', ts: 5, kind: 'nope', title: 'x' }], done: { k: 'NaN', ok: 2026 } }));
  assert.equal(b.first, 0, 'un primer día negativo no cuenta');
  assert.deepEqual(b.dates.map((x) => x.name), ['Mamá'], 'sin nombre o con día imposible, fuera');
  assert.deepEqual(b.album, [], 'un tipo de recuerdo que no existe, fuera');
  assert.deepEqual(b.done, { ok: 2026 });
});

test('día real: 29 de febrero solo con año bisiesto; sin año se guarda', () => {
  assert.equal(validDate(2, 29, null), true);
  assert.equal(validDate(2, 29, 2024), true);
  assert.equal(validDate(2, 29, 2019), false);
  assert.equal(validDate(4, 31), false);
  assert.equal(validDate(13, 1), false);
  const r = addDate(makeBook(), { name: 'Ana', m: 2, d: 29, y: 2019 }, at(2026, 1, 1));
  assert.equal(r.error, 'day');
  const ok = addDate(makeBook(), { name: 'Ana', m: 2, d: 29 }, at(2026, 1, 1));
  assert.equal(ok.error, null);
  assert.deepEqual(ok.item && { m: ok.item.m, d: ok.item.d }, { m: 2, d: 29 });
});

test('fechas: nombre, duplicados, tope de 12, quitar', () => {
  assert.equal(addDate(makeBook(), { name: '   ', m: 5, d: 3 }).error, 'name');
  assert.equal(addDate(makeBook(), { name: '\u0007\n', m: 5, d: 3 }).error, 'name', 'los caracteres de control no cuentan');
  const one = addDate(makeBook(), { name: 'Mamá', m: 5, d: 3 }, at(2026, 1, 1));
  assert.equal(addDate(one.book, { name: 'mamá', m: 5, d: 3 }).error, 'dup', 'mismo nombre y día (sin mayúsculas) es duplicado');
  assert.equal(addDate(one.book, { name: 'Mamá', m: 5, d: 4 }).error, null, 'otro día no es duplicado');
  let b = makeBook();
  for (let i = 0; i < MAX_DATES; i++) b = withDate(b, `F${i}`, 1, i + 1);
  assert.equal(b.dates.length, MAX_DATES);
  assert.equal(addDate(b, { name: 'Una más', m: 6, d: 6 }).error, 'full');
  const id = b.dates[0].id;
  assert.equal(removeDate(b, id).dates.length, MAX_DATES - 1);
});

test('nombres y títulos a 40 caracteres, notas a 140, sin caracteres de control', () => {
  const long = 'ñ'.repeat(60);
  const r = addDate(makeBook(), { name: long, m: 1, d: 1 });
  assert.equal(r.item.name.length, MAX_NAME);
  const m = addMemory(makeBook(), { title: `  hola\u0000\u001b ${long} `, note: 'n'.repeat(300) }, at(2026, 1, 1));
  assert.equal(m.item.title.length, MAX_NAME);
  assert.equal(m.item.note.length, MAX_NOTE);
  assert.equal(/[\u0000-\u001f]/.test(m.item.title), false);
  assert.equal(addMemory(makeBook(), { title: '   ' }).error, 'title');
});

test('álbum: el tope de 200 quita primero los automáticos, nunca un recuerdo tuyo', () => {
  let b = makeBook();
  b = addMemory(b, { title: 'Primero mío' }, at(2025, 1, 1)).book;
  for (let i = 0; i < MAX_ALBUM - 1; i++) b = addAuto(b, { kind: 'date', title: `Auto ${i}`, key: `date-x-${i}`, now: at(2025, 1, 2) + i });
  assert.equal(b.album.length, MAX_ALBUM);
  b = addAuto(b, { kind: 'anniv', title: 'Nuevo automático', key: 'anniv-2026', now: at(2026, 1, 1) });
  assert.equal(b.album.length, MAX_ALBUM, 'sigue en 200');
  assert.equal(b.album[0].title, 'Primero mío', 'el recuerdo tuyo sigue');
  assert.equal(b.album.at(-1).title, 'Nuevo automático');
  assert.equal(b.album.some((e) => e.title === 'Auto 0'), false, 'el automático más viejo se fue');
  // con 200 recuerdos tuyos no cabe otro
  let full = makeBook();
  for (let i = 0; i < MAX_ALBUM; i++) full = addMemory(full, { title: `R${i}` }, at(2025, 1, 1) + i).book;
  assert.equal(addMemory(full, { title: 'No cabe' }).error, 'full');
});

test('álbum automático: una vez por clave; el orden es el más nuevo primero', () => {
  let b = makeBook();
  b = addAuto(b, { kind: 'birthday', title: 'Tu cumpleaños', key: 'birthday-2026', now: at(2026, 5, 3) });
  const again = addAuto(b, { kind: 'birthday', title: 'Tu cumpleaños', key: 'birthday-2026', now: at(2026, 5, 3) });
  assert.equal(again, b, 'la misma clave no entra dos veces');
  assert.equal(b.done['birthday-2026'], 2026);
  b = addMemory(b, { title: 'Después' }, at(2026, 6, 1)).book;
  assert.deepEqual(albumSorted(b).map((e) => e.title), ['Después', 'Tu cumpleaños']);
  assert.equal(removeAlbum(b, b.album[0].id).album.length, 1);
});

test('días juntas: el primer día cuenta como 1; si no hay primer día, 0', () => {
  const now = at(2026, 12, 25);
  assert.equal(daysTogether(makeBook(), now), 0);
  assert.equal(daysTogether({ ...makeBook(), first: at(2026, 12, 25, 1) }, now), 1);
  assert.equal(daysTogether({ ...makeBook(), first: at(2026, 12, 19, 23) }, now), 7);
  assert.equal(daysTogether({ ...makeBook(), first: at(2026, 12, 30) }, now), 0, 'un primer día futuro no cuenta');
});

test('primer día: el más antiguo entre el suyo y el del equipo; sin ninguno, hoy', () => {
  const now = at(2026, 12, 25);
  assert.equal(withFirst(makeBook(), now).first, now);
  const kept = withFirst({ ...makeBook(), first: at(2024, 3, 1) }, now, at(2025, 1, 1));
  assert.equal(kept.first, at(2024, 3, 1), 'el más temprano');
  assert.equal(withFirst({ ...makeBook(), first: at(2024, 3, 1) }, now, at(2023, 1, 1)).first, at(2023, 1, 1));
  assert.equal(withFirst({ ...makeBook(), first: at(2024, 3, 1) }, now).first, at(2024, 3, 1), 'sin el del equipo, el suyo');
});

test('qué toca hoy: fecha, aniversario y días; el 29 de febrero cae el 28 en año no bisiesto', () => {
  const first = at(2024, 3, 10);
  let b = { ...makeBook(), first };
  b = withDate(b, 'Mamá', 5, 3);
  const today = dueToday(b, at(2026, 5, 3, 9));
  assert.deepEqual(today.map((i) => i.kind), ['date']);
  assert.equal(today[0].name, 'Mamá');
  assert.equal(dueToday(b, at(2026, 5, 4)).length, 0);
  // año: con año de nacimiento, los años van por delante
  const withYear = withDate({ ...makeBook(), first }, 'Abuela', 5, 3, 1950);
  assert.equal(dueToday(withYear, at(2026, 5, 3))[0].years, 76);
  // 29 de febrero
  const leapDay = withDate(makeBook(), 'Bisiesta', 2, 29);
  assert.equal(dueToday(leapDay, at(2027, 2, 28)).length, 1, 'no bisiesto: se celebra el 28');
  assert.equal(dueToday(leapDay, at(2027, 3, 1)).length, 0);
  assert.equal(dueToday(leapDay, at(2028, 2, 29)).length, 1, 'bisiesto: el 29');
  assert.equal(dueToday(leapDay, at(2028, 2, 28)).length, 0, 'bisiesto: no el 28');
});

test('aniversario con Capri: el mismo día del primero, desde un año', () => {
  const b = { ...makeBook(), first: at(2025, 6, 12) };
  assert.equal(dueToday(b, at(2026, 6, 12)).find((i) => i.kind === 'anniv').n, 1);
  assert.equal(dueToday(b, at(2025, 6, 12)).find((i) => i.kind === 'anniv'), undefined, 'el primer día no es aniversario');
});

test('hitos: día 7 cuenta el primer día como 1, y cada hito se celebra una vez', () => {
  assert.deepEqual(MILESTONES, [7, 30, 100, 200, 365, 500, 1000]);
  const b = { ...makeBook(), first: at(2026, 12, 19) };
  const seven = dueToday(b, at(2026, 12, 25));
  assert.deepEqual(seven.map((i) => [i.kind, i.n]), [['milestone', 7]]);
  const done = markDone(b, seven[0], at(2026, 12, 25));
  assert.equal(dueToday(done, at(2026, 12, 25)).length, 0, 'una vez');
  assert.equal(dueToday({ ...makeBook(), first: at(2026, 12, 18) }, at(2026, 12, 25)).length, 0, 'día 8 no es hito');
});

test('lo de mañana: solo fechas y aniversario, una vez, como aviso', () => {
  let b = { ...makeBook(), first: at(2025, 5, 10) }; // (not a milestone day on May 3 2026)
  b = withDate(b, 'Mamá', 5, 3);
  const soon = dueTomorrow(b, at(2026, 5, 2, 19));
  assert.deepEqual(soon.map((i) => [i.kind, i.key]), [['date', `soon:date-${b.dates[0].id}-2026`]]);
  assert.equal(soon[0].soon, true);
  const kept = markDone(b, soon[0], at(2026, 5, 2, 19));
  assert.equal(dueTomorrow(kept, at(2026, 5, 2, 20)).length, 0, 'ya avisada');
  assert.equal(dueToday(kept, at(2026, 5, 3)).length, 1, 'el aviso no tapa la celebración del día');
  const anniv = dueTomorrow({ ...makeBook(), first: at(2025, 5, 10) }, at(2026, 5, 9, 19));
  assert.deepEqual(anniv.map((i) => [i.kind, i.n]), [['anniv', 1]]);
});

test('próximas fechas: sesenta días, la más cercana primero, sin lo ya celebrado', () => {
  let b = { ...makeBook(), first: at(2026, 6, 1) };
  b = withDate(b, 'Lejos', 12, 25);
  b = withDate(b, 'Cerca', 5, 10);
  b = withDate(b, 'Demasiado', 12, 31);
  const now = at(2026, 5, 1);
  const list = nextUp(b, now, 9);
  assert.ok(list.every((x) => x.inDays <= 60));
  assert.equal(list[0].name, 'Cerca', 'la más cercana primero');
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].inDays <= list[i].inDays, 'ordenada');
  const cerca = list.find((x) => x.name === 'Cerca');
  assert.equal(cerca.inDays, 9);
  assert.equal(list.some((x) => x.name === 'Demasiado'), false);
  const celebrated = markDone(b, cerca, now);
  assert.equal(nextUp(celebrated, now, 9).some((x) => x.name === 'Cerca'), false, 'marcada como hecha, fuera');
});

test('una fecha que no existe en un año no sale como hoy', () => {
  const b = withDate(makeBook(), 'Fin', 12, 31);
  assert.equal(dueToday(b, at(2026, 12, 30)).length, 0);
});

test('el día del calendario no depende de la hora ni de UTC', () => {
  const b = withDate(makeBook(), 'Nochebuena', 12, 24);
  assert.equal(dueToday(b, at(2026, 12, 24, 0, 5)).length, 1);
  assert.equal(dueToday(b, at(2026, 12, 24, 23, 55)).length, 1);
  assert.equal(dueToday(b, at(2026, 12, 23, 23, 59)).length, 0);
});
