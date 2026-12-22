// La agenda de Capri (calendar-core.js): crear, mover, cancelar, listar, libre, plan, choques y las frases que NO son agenda.
// Hora fija: miércoles 2026-12-23 10:00 local. Las pruebas de horario de verano usan marzo y noviembre.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../app/src/main/assets/android/calendar-core.js';

const { parse, addDays, startOfDay, readBook, emptyBook, addEvent, updateEvent, removeEvent, eventsBetween, overlaps,
  findEvent, applyMove, addLine, moveLine, cancelAsk, cancelDone, listLines, planLine, freeLine, clashLine, words_, EVENT_MAX } = C;

const NOW = new Date(2026, 11, 23, 10, 0).getTime(); // miércoles 23 de diciembre de 2026, 10:00 local
const local = (y, mo, d, h = 0, m = 0) => new Date(y, mo, d, h, m).getTime();
const at = (r) => new Date(r.at);
const hm = (ms) => { const d = new Date(ms); return [d.getHours(), d.getMinutes()]; };
const P = (t, extra = {}) => parse(t, { now: NOW, lang: 'es', ...extra });

// ---------- crear ----------
test('crea: «ponme dentista el jueves a las 5» → Dentista, jueves 24, 17:00, una hora', () => {
  const r = P('ponme dentista el jueves a las 5');
  assert.equal(r.kind, 'add');
  assert.equal(r.title, 'Dentista');
  assert.equal(r.at, local(2026, 11, 24, 17, 0));
  assert.equal(r.end, local(2026, 11, 24, 18, 0));
  assert.equal(r.allDay, false);
});
test('crea en inglés: «add dentist on friday at 3 pm»', () => {
  const r = P('add dentist on friday at 3 pm', { lang: 'en' });
  assert.equal(r.kind, 'add'); assert.equal(r.title, 'Dentist'); assert.equal(r.at, local(2026, 11, 25, 15, 0));
});
test('crea en francés: «ajoute dentiste le jeudi à 14h»', () => {
  const r = P('ajoute dentiste le jeudi à 14h', { lang: 'fr' });
  assert.equal(r.kind, 'add'); assert.equal(r.title, 'Dentiste'); assert.equal(r.at, local(2026, 11, 24, 14, 0));
});
test('crea en portugués: «anota médico na sexta às 9 da manhã»', () => {
  const r = P('anota médico na sexta às 9 da manhã', { lang: 'pt' });
  assert.equal(r.kind, 'add'); assert.equal(r.title, 'Médico'); assert.equal(r.at, local(2026, 11, 25, 9, 0));
});
test('crea: «agéndame una reunión el lunes a las 10» (el lunes es el próximo, 28)', () => {
  const r = P('agéndame una reunión el lunes a las 10');
  assert.equal(r.kind, 'add'); assert.equal(r.title, 'Reunión'); assert.equal(r.at, local(2026, 11, 28, 10, 0));
});
test('crea: «a las 8» es de la mañana; «a las 1» es de la tarde; «a las 5» también', () => {
  assert.deepEqual(hm(P('ponme cena el sábado a las 8').at), [8, 0]);
  assert.deepEqual(hm(P('ponme cena el sábado a las 1').at), [13, 0]);
  assert.deepEqual(hm(P('ponme cena el sábado a las 5').at), [17, 0]);
});
test('crea: am/pm, 17:30, 17h30, de la noche, a mediodía', () => {
  assert.deepEqual(hm(P('ponme cita el viernes a las 5pm').at), [17, 0]);
  assert.deepEqual(hm(P('ponme cita el viernes a las 5 p. m.').at), [17, 0]);
  assert.deepEqual(hm(P('ponme cita el viernes a las 17:30').at), [17, 30]);
  assert.deepEqual(hm(P('ponme cita el viernes a las 17h30').at), [17, 30]);
  assert.deepEqual(hm(P('ponme cena el lunes a las 9 de la noche').at), [21, 0]);
  assert.deepEqual(hm(P('ponme comida mañana a mediodía').at), [12, 0]);
  assert.deepEqual(hm(P('ponme cita mañana a las 7 de la mañana').at), [7, 0]);
});
test('crea: «a las 5 y media» son las 5:30', () => {
  assert.deepEqual(hm(P('ponme cita mañana a las 5 y media').at), [17, 30]);
});
test('crea: «pasado mañana», «en 3 días», «el 15 de enero» (ya pasó: enero de 2027), «el 24» (este mes)', () => {
  assert.equal(P('ponme médico pasado mañana a las 11').at, local(2026, 11, 25, 11, 0));
  assert.equal(P('add gym in 3 days at 6 pm', { lang: 'en' }).at, local(2026, 11, 26, 18, 0));
  assert.equal(P('ponme banco el 15 de enero a las 9').at, local(2027, 0, 15, 9, 0));
  assert.equal(P('ponme dentista el 24 a las 9').at, local(2026, 11, 24, 9, 0));
});
test('crea: «la próxima semana» cae en el lunes siguiente; «el jueves» nunca es hoy', () => {
  assert.equal(P('ponme reunión la próxima semana a las 9').at, local(2026, 11, 28, 9, 0));
  assert.equal(P('ponme cita el miércoles a las 9').at, local(2026, 11, 30, 9, 0)); // hoy es miércoles: el próximo
});
test('crea: «todo el día» no pide hora', () => {
  const r = P('ponme cumpleaños de Ana el 24 todo el día');
  assert.equal(r.kind, 'add'); assert.equal(r.allDay, true); assert.equal(r.at, local(2026, 11, 24)); assert.equal(r.end, local(2026, 11, 25));
});
test('crea: «mañana por la mañana ponme café a las 8» (la franja no es el día)', () => {
  const r = P('mañana por la mañana ponme café a las 8');
  assert.equal(r.kind, 'add'); assert.equal(r.title, 'Café'); assert.equal(r.at, local(2026, 11, 24, 8, 0));
});
test('crea: «en mi agenda» no sale en el título', () => {
  assert.equal(P('agéndame dentista en mi agenda el jueves a las 5').title, 'Dentista');
});
test('crea: sin día o sin hora no crea (null)', () => {
  assert.equal(P('ponme dentista el jueves'), null);
  assert.equal(P('ponme dentista a las 5'), null);
  assert.equal(P('agéndame una cita'), null);
});

// ---------- mover ----------
test('mueve: «muévelo al viernes» (sin nombre: el último que hablamos, día viernes, sin hora)', () => {
  const r = P('muévelo al viernes');
  assert.deepEqual({ kind: r.kind, query: r.query, day: r.day, h: r.h, m: r.m },
    { kind: 'move', query: null, day: local(2026, 11, 25), h: null, m: null });
});
test('mueve: «mueve el dentista al viernes a las 4» (16:00)', () => {
  const r = P('mueve el dentista al viernes a las 4');
  assert.equal(r.kind, 'move'); assert.equal(r.query, 'dentista'); assert.equal(r.day, local(2026, 11, 25)); assert.equal(r.h, 16); assert.equal(r.m, 0);
});
test('mueve: «pasa el dentista a las 6» (solo hora, 18:00)', () => {
  const r = P('pasa el dentista a las 6');
  assert.equal(r.kind, 'move'); assert.equal(r.query, 'dentista'); assert.equal(r.day, null); assert.equal(r.h, 18);
});
test('mueve en inglés: «move it to friday» no da nombre', () => {
  const r = P('move it to friday', { lang: 'en' });
  assert.equal(r.kind, 'move'); assert.equal(r.query, null); assert.equal(r.day, local(2026, 11, 25));
});
test('mueve: «reprograma la reunión para el martes a las 10:30» (buscar «reunion»)', () => {
  const r = P('reprograma la reunión para el martes a las 10:30');
  assert.equal(r.kind, 'move'); assert.equal(r.query, 'reunion'); assert.equal(r.day, local(2026, 11, 29)); assert.deepEqual([r.h, r.m], [10, 30]);
});

// ---------- cancelar ----------
test('cancela: «cancela el dentista» → busca dentista', () => {
  assert.deepEqual(P('cancela el dentista'), { kind: 'cancel', query: 'dentista', day: null });
});
test('cancela: «cancela la cita con el dentista» → dentista', () => {
  assert.equal(P('cancela la cita con el dentista').query, 'dentista');
});
test('cancela: «cancélalo» y «bórralo» → el último que hablamos (query null)', () => {
  assert.deepEqual(P('cancélalo'), { kind: 'cancel', query: null, day: null });
  assert.equal(P('bórralo').query, null);
});
test('cancela: «cancela mi cita de mañana» → cita, mañana', () => {
  const r = P('cancela mi cita de mañana');
  assert.equal(r.kind, 'cancel'); assert.equal(r.query, 'cita'); assert.equal(r.day, local(2026, 11, 24));
});

// ---------- listar ----------
test('lista: «qué tengo hoy» (hoy) y «qué tengo mañana» (mañana)', () => {
  assert.deepEqual(P('qué tengo hoy'), { kind: 'list', from: local(2026, 11, 23), to: local(2026, 11, 24), label: 'today' });
  assert.deepEqual(P('qué tengo mañana'), { kind: 'list', from: local(2026, 11, 24), to: local(2026, 11, 25), label: 'tomorrow' });
});
test('lista: «qué tengo esta semana» y «mi agenda» (siete días)', () => {
  assert.equal(P('qué tengo esta semana').label, 'week');
  assert.deepEqual(P('mi agenda'), { kind: 'list', from: local(2026, 11, 23), to: local(2026, 11, 30), label: 'week' });
});
test('lista en inglés y francés: «what is on tomorrow», «what do I have on thursday», «qu\'est-ce que j\'ai demain»', () => {
  assert.equal(P('what is on tomorrow', { lang: 'en' }).label, 'tomorrow');
  const th = P('what do I have on thursday', { lang: 'en' });
  assert.equal(th.kind, 'list'); assert.equal(th.from, local(2026, 11, 24)); assert.equal(th.label, 'tomorrow');
  assert.equal(P("qu'est-ce que j'ai demain", { lang: 'fr' }).kind, 'list');
});
test('lista: «qué tengo» sin día (que tengo que hacer) no es agenda', () => {
  assert.equal(P('qué tengo que hacer'), null);
});

// ---------- libre ----------
test('libre: «¿estoy libre el jueves a las 5?» → 17:00 a 18:00', () => {
  assert.deepEqual(P('¿estoy libre el jueves a las 5?'), { kind: 'free', at: local(2026, 11, 24, 17), end: local(2026, 11, 24, 18) });
});
test('libre: «estoy libre mañana» → todo el día de mañana', () => {
  assert.deepEqual(P('estoy libre mañana'), { kind: 'free', at: local(2026, 11, 24), end: local(2026, 11, 25) });
});
test('libre en inglés: «am i free at 6 pm» (hoy a las 18:00)', () => {
  assert.equal(P('am i free at 6 pm', { lang: 'en' }).at, local(2026, 11, 23, 18));
});

// ---------- plan ----------
test('plan: «planea mi día», «organiza mi día», «plan my day», «planeje meu dia», «planifie ma journée»', () => {
  assert.deepEqual(P('planea mi día'), { kind: 'plan', day: local(2026, 11, 23) });
  assert.deepEqual(P('organiza mi día'), { kind: 'plan', day: local(2026, 11, 23) });
  assert.deepEqual(P('plan my day', { lang: 'en' }), { kind: 'plan', day: local(2026, 11, 23) });
  assert.equal(P('planeje meu dia', { lang: 'pt' }).kind, 'plan');
  assert.equal(P('planifie ma journée', { lang: 'fr' }).kind, 'plan');
});
test('plan: «planea mañana» es mañana', () => {
  assert.deepEqual(P('planea mañana'), { kind: 'plan', day: local(2026, 11, 24) });
});

// ---------- el libro ----------
test('el libro: añadir, mover, quitar y que siempre quede ordenado por hora', () => {
  let b = emptyBook();
  b = addEvent(b, { title: 'Gimnasio', at: local(2026, 11, 24, 18) });
  b = addEvent(b, { title: 'Dentista', at: local(2026, 11, 24, 17) });
  assert.deepEqual(b.events.map((e) => e.title), ['Dentista', 'Gimnasio']);
  assert.equal(b.events[0].end - b.events[0].at, 60 * 60 * 1000);
  const id = b.events[0].id;
  assert.ok(typeof id === 'string' && id.length > 3);
  const moved = updateEvent(b, id, applyMove(b.events[0], { day: local(2026, 11, 25) }));
  assert.equal(moved.events.find((e) => e.id === id).at, local(2026, 11, 25, 17));
  assert.equal(removeEvent(moved, id).events.length, 1);
});
test('el libro: al leer nunca lanza; basura fuera; recorta a EVENT_MAX; ordena', () => {
  assert.deepEqual(readBook('no es json'), emptyBook());
  assert.deepEqual(readBook(null), emptyBook());
  const sucio = JSON.stringify({ events: [{ title: '', at: 1 }, { title: 'x', at: 'no' }, { title: 'ok', at: 5 }, null, 7] });
  const bien = readBook(sucio);
  assert.equal(bien.events.length, 1); assert.equal(bien.events[0].title, 'ok');
  const muchos = { events: Array.from({ length: EVENT_MAX + 50 }, (_, i) => ({ title: `e${i}`, at: local(2026, 0, 1) + i * 3600000 })) };
  const rec = readBook(JSON.stringify(muchos));
  assert.equal(rec.events.length, EVENT_MAX);
  assert.ok(rec.events.every((e, i, a) => i === 0 || a[i - 1].at <= e.at));
});
test('el libro: eventsBetween toma lo que toca el rango; el que solo termina en el borde no', () => {
  const ev = [{ id: 'a', title: 'A', at: 100, end: 200 }, { id: 'b', title: 'B', at: 200, end: 300 }];
  assert.deepEqual(eventsBetween(ev, 150, 200).map((e) => e.id), ['a']);
});
test('choques: los que solo se tocan en el borde NO se encima; los de día entero no cuentan', () => {
  const ev = [
    { id: 'g', title: 'Gimnasio', at: local(2026, 11, 24, 10), end: local(2026, 11, 24, 11), allDay: false },
    { id: 'd', title: 'Feriado', at: local(2026, 11, 24), end: local(2026, 11, 25), allDay: true },
  ];
  assert.deepEqual(overlaps(ev, { at: local(2026, 11, 24, 11), end: local(2026, 11, 24, 12) }), []); // borde
  assert.deepEqual(overlaps(ev, { at: local(2026, 11, 24, 10, 30), end: local(2026, 11, 24, 12) }).map((e) => e.id), ['g']);
  assert.deepEqual(overlaps(ev, { at: local(2026, 11, 24, 10, 30), end: local(2026, 11, 24, 12) }, 'g'), []); // el mismo no cuenta
  assert.deepEqual(overlaps(ev, { at: local(2026, 11, 24, 12), end: local(2026, 11, 24, 13), allDay: true }), []);
});
test('findEvent: sin acentos ni mayúsculas, el más próximo de hoy o futuro, y no los de ayer', () => {
  const ev = [
    { id: '1', title: 'Dentista', at: local(2026, 11, 22, 9), end: local(2026, 11, 22, 10) }, // ayer: no
    { id: '2', title: 'Dentísta lejano', at: local(2026, 11, 30, 9), end: local(2026, 11, 30, 10) },
    { id: '3', title: 'Dentista', at: local(2026, 11, 24, 17), end: local(2026, 11, 24, 18) },
  ];
  assert.equal(findEvent(ev, 'DENTISTA', { now: NOW }).id, '3');
  assert.equal(findEvent(ev, 'cumpleaños', { now: NOW }), null);
  assert.equal(findEvent(ev, '', { now: NOW }), null);
});
test('applyMove: solo hora → mismo día; solo día → misma hora; conserva la duración', () => {
  const ev = { at: local(2026, 11, 24, 17), end: local(2026, 11, 24, 18, 30) };
  assert.deepEqual(applyMove(ev, { h: 9, m: 0 }), { at: local(2026, 11, 24, 9), end: local(2026, 11, 24, 10, 30) });
  assert.deepEqual(applyMove(ev, { day: local(2026, 11, 25) }), { at: local(2026, 11, 25, 17), end: local(2026, 11, 25, 18, 30) });
});
test('horario de verano: addDays y «mañana a las 5» conservan la hora de reloj (marzo y noviembre)', () => {
  // 7 de marzo a las 17:00 y el día siguiente de cambio de horario: la hora de reloj sigue siendo 17
  const antes = local(2026, 2, 7, 17, 0);
  const despues = addDays(antes, 1);
  assert.equal(new Date(despues).getHours(), 17);
  assert.equal(new Date(despues).getDate(), 8);
  const nov = local(2026, 10, 1, 10, 0);
  assert.equal(new Date(addDays(nov, 10)).getHours(), 10);
  // «mañana a las 5» desde el sábado 7 de marzo a las 10:00 cae a las 17:00 del domingo 8 (cambio de horario)
  const r = parse('ponme cita mañana a las 5', { now: local(2026, 2, 7, 10, 0) });
  assert.equal(hm(r.at)[0], 17);
  assert.equal(new Date(r.at).getDate(), 8);
  assert.equal(startOfDay(local(2026, 2, 8, 15)), local(2026, 2, 8));
});

// ---------- las líneas que dice ----------
test('líneas: «Listo, Dentista el jueves a las 5:00 p. m.» y el aviso de choque', () => {
  const ev = { title: 'Dentista', at: local(2026, 11, 24, 17), end: local(2026, 11, 24, 18), allDay: false };
  const l = addLine('es', 'es-MX', ev, []);
  assert.match(l, /^Listo, Dentista el jueves a las 5:00\s?p\.\s?m\.\.?$/);
  const c = addLine('es', 'es-MX', ev, [{ title: 'Gimnasio' }]);
  assert.match(c, /Ojo: se encima con Gimnasio\. Dime «muévelo al viernes» si quieres cambiarlo\.$/);
});
test('líneas: mover, cancelar, libre y choque viejo', () => {
  const ev = { title: 'Dentista', at: local(2026, 11, 25, 16), end: local(2026, 11, 25, 17), allDay: false };
  assert.match(moveLine('es', 'es-MX', ev), /^Listo, Dentista queda el viernes/);
  assert.equal(cancelAsk('es', ev), '¿Cancelo Dentista?');
  assert.equal(cancelDone('es', ev), 'Listo, cancelé Dentista.');
  assert.equal(freeLine('es', 'es-MX', null), 'Sí, estás libre.');
  assert.match(freeLine('es', 'es-MX', { title: 'Gimnasio' }), /Gimnasio/);
  assert.match(clashLine('es', 'es-MX', ev, { ...ev, title: 'Gimnasio' }), /^Ojo: Dentista .+ se encima con Gimnasio/);
});
test('líneas de listado: una por evento, máximo 8 y «y N más»; sin nada, lo dice', () => {
  assert.equal(listLines('es', 'es-MX', [], 'today'), 'No tienes nada para hoy.');
  assert.equal(listLines('es', 'es-MX', [], 'tomorrow'), 'No tienes nada para mañana.');
  const dia = Array.from({ length: 10 }, (_, i) => ({ title: `E${i}`, at: local(2026, 11, 24, 8 + i), end: local(2026, 11, 24, 9 + i) }));
  const txt = listLines('es', 'es-MX', dia, 'tomorrow');
  assert.equal(txt.split('\n').length, 9);
  assert.match(txt, /· E0/);
  assert.match(txt.split('\n')[8], /y 2 más/);
});
test('todos los idiomas tienen cada frase (si falta, cae a inglés)', () => {
  const claves = Object.keys(words_('en')).sort().join(',');
  for (const l of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) {
    assert.equal(Object.keys(words_(l)).sort().join(','), claves, l);
    const ev = { title: 'X', at: local(2026, 11, 24, 17), end: local(2026, 11, 24, 18), allDay: false };
    assert.ok(addLine(l, '', ev).length > 5, l);
    assert.ok(listLines(l, '', [], 'today').length > 3, l);
    assert.ok(noneFoundLen(l) > 3, l);
  }
  assert.equal(words_('xx'), words_('en'));
});
const noneFoundLen = (l) => C.noneFound(l).length;

// ---------- lo que es de la agenda en los 9 idiomas (las frases más comunes) ----------
test('idiomas: crea, lista y libre en ja, ru, vi, de, it', () => {
  assert.equal(P('Ponme', { lang: 'es' }), null);
  assert.equal(P('ajoute réunion le mardi à 10h', { lang: 'fr' }).kind, 'add');
  assert.equal(P('add meeting on monday at 10 am', { lang: 'en' }).kind, 'add');
  assert.equal(P('добавь встречу в пятницу в 15:00', { lang: 'ru' })?.kind, 'add');
  assert.equal(P('thêm cuộc hẹn thứ sáu lúc 15:00', { lang: 'vi' })?.kind, 'add');
  assert.equal(P('明日の予定', { lang: 'ja' })?.kind, 'list');
  assert.equal(P('ponme cita el jueves a las 5 de la tarde', { lang: 'de' })?.kind, 'add');
  assert.equal(P('Termin am Donnerstag um 17 Uhr', { lang: 'de' }).title, 'Termin'); // «termin» es palabra de agenda
  assert.equal(P('appuntamento giovedì alle 17', { lang: 'it' })?.kind, 'add');
  assert.equal(P('planea mi día', { lang: 'es' }).kind, 'plan');
});

// ---------- frases que NO son agenda ----------
const NULL_PHRASES = [
  'pon una alarma a las 7', 'pon dulce soledad', 'llama a mamá', 'llámame', 'recuérdame tomar agua cada día a las 8',
  'qué hora es', 'mi resumen del día', 'qué clima hace', 'pon música', 'apaga las luces', 'hola capri', 'dame las noticias',
  'cuánto llevo este mes', 'foto del ticket', 'dicta un mensaje', 'qué me perdí', 'modo estudio', 'gasté 120 en comida',
  'abre mi calendario', 'pon el volumen al 50', 'cuéntame un chiste', 'cómo estás hoy', 'buenos días capri',
  'ponme al día', 'cómo viene mi día', 'what time is it', 'play bohemian rhapsody', 'call mom', 'set an alarm for 7',
  'remind me to drink water at 8', 'turn off the lights', 'what is the weather like', 'dibuja un círculo azul',
  'spent 40 on food', 'abre spotify', 'sube el volumen', 'pon la canción en youtube', 'qué día es hoy', 'a qué fecha estamos',
];
for (const t of NULL_PHRASES) {
  test(`«${t}» no es de la agenda`, () => assert.equal(P(t), null, t));
}
