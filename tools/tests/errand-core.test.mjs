// Encargos completos (1.18), errand-core.js: las frases que lo piden (9 idiomas), el día, el catálogo, el plan del día,
// lo que se propone y se dice, «sí / no / quita el 2», y lo que la IA propone (solo lo válido).
// El paso se prueba de punta a punta: cada comando que se dice por dentro lo leen los analizadores de verdad
// (clock-core, reminders.js, calendar-core, lists-core, phone-act-core) y sale la misma hora, texto, cita o mensaje.
import test from 'node:test';
import assert from 'node:assert/strict';

// un navegador mínimo, antes de importar nada de la app (reminders.js y calendar-core leen la hora de pared)
globalThis.window ??= globalThis;

const C = await import('../../app/src/main/assets/android/errand-core.js');
const { parseClock } = await import('../../app/src/main/assets/android/clock-core.js');
const { parse: parseAgenda, addDays, startOfDay } = await import('../../app/src/main/assets/android/calendar-core.js');
const { parse: parseList } = await import('../../app/src/main/assets/android/lists-core.js');
const { parseMessage } = await import('../../app/src/main/assets/android/phone-act-core.js');
const { parseReminder } = await import('../../app/src/main/assets/capri/src/renderer/js/reminders.js');

const { ERRAND_ASK, STEP_KINDS, wantDay, cmdFor, buildErrand, proposalLines, proposalSpeech, doneLine, parseEdit, aiPrompt, parseAi, stepLine, hhmm } = C;

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const NOW = new Date(2026, 11, 23, 6, 0).getTime(); // miércoles 23 de diciembre de 2026, 06:00 local
const D0 = startOfDay(NOW);
const D1 = addDays(D0, 1);
const D2 = addDays(D0, 2);
const at = (day, h, m = 0) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); };

// ---------- las frases que lo piden ----------
const POS = {
  es: ['prepárame para mañana', 'prepárame para el lunes', 'prepara mi día', 'encárgate de mañana', 'déjame listo para mañana'],
  en: ['get me ready for tomorrow', 'prepare my day', 'set me up for tomorrow', 'prepare me for the trip'],
  fr: ['prépare-moi pour demain', 'prépare ma journée', 'prépare mon demain'],
  pt: ['prepara-me para amanhã', 'prepara meu dia', 'encarrega-te de amanhã'],
  ru: ['подготовь меня к завтра', 'подготовь мой день', 'подготовь меня на завтра'],
  vi: ['chuẩn bị cho ngày mai', 'chuan bi cho ngay mai', 'chuẩn bị giúp tôi cho ngày mai'],
  ja: ['明日の準備をして', '今日の準備して', '明日に備えて'],
  de: ['bereite mich auf morgen vor', 'mach mich bereit für morgen', 'bereite meinen Tag vor'],
  it: ['preparami per domani', 'prepara la giornata', 'preparami la giornata'],
};
const NEG = {
  es: ['planea mi día', 'prepara un café', 'prepárame un mensaje', 'resumen del día', 'crea la rutina modo estudio: prepara mi mañana'],
  en: ['plan my day', 'prepare a coffee', 'get me a coffee'],
  fr: ['prépare un café', 'prépare-moi un café', 'planifie ma journée'],
  pt: ['prepara um café', 'prepara-me um café', 'planeja meu dia'],
  ru: ['подготовь кофе', 'приготовь кофе', 'подготовь документы'],
  vi: ['chuẩn bị cà phê', 'pha cà phê', 'lên kế hoạch cho ngày mai'],
  ja: ['コーヒーを準備して', '明日の予定は？', '今日の予定'],
  de: ['bereite einen Kaffee vor', 'mach mir einen Kaffee', 'plane meinen Tag'],
  it: ['preparami un caffè', 'prepara un caffè', 'pianifica la mia giornata'],
};

for (const lang of LANGS) {
  test(`${lang}: pide el encargo (3 o más frases)`, () => {
    assert.ok(POS[lang].length >= 3);
    for (const said of POS[lang]) assert.ok(ERRAND_ASK.test(said), `debería pedirlo: «${said}»`);
  });
  test(`${lang}: no lo confunde con lo que no es (3 o más frases)`, () => {
    assert.ok(NEG[lang].length >= 3);
    for (const said of NEG[lang]) assert.ok(!ERRAND_ASK.test(said), `no debería pedirlo: «${said}»`);
  });
}

test('«planea mi día» es de la agenda, no de los encargos; «crea la rutina… prepara…» tampoco', () => {
  assert.equal(ERRAND_ASK.test('planea mi día'), false);
  assert.equal(ERRAND_ASK.test('crea la rutina modo estudio: prepara mi mañana'), false);
});

// ---------- el día ----------
test('wantDay: «mañana», «hoy», «pasado mañana», «el lunes» y «el 30» dicen su día', () => {
  assert.equal(wantDay('prepárame para mañana', NOW), D1);
  assert.equal(wantDay('prepárame para hoy', NOW), D0);
  assert.equal(wantDay('prepárame para pasado mañana', NOW), D2);
  assert.equal(wantDay('prepárame para el lunes', NOW), addDays(D0, 5)); // miércoles → lunes 28
  assert.equal(wantDay('prepárame para el 30', NOW), addDays(D0, 7));
});

test('wantDay: sin día, mañana a partir de las 17 h y hoy antes', () => {
  assert.equal(wantDay('prepárame', at(D0, 10)), D0);
  assert.equal(wantDay('prepárame', at(D0, 17)), D1);
  assert.equal(wantDay('prepara mi día', at(D0, 22)), D1);
});

// ---------- el catálogo y el comando de cada paso (ida y vuelta por los analizadores de verdad) ----------
test('el catálogo: cinco pasos; solo el mensaje pide confirmación aparte', () => {
  assert.deepEqual(Object.keys(STEP_KINDS).sort(), ['agenda_add', 'alarm', 'list_add', 'message', 'reminder']);
  assert.equal(STEP_KINDS.message.risk, 'confirm');
  for (const k of ['alarm', 'reminder', 'agenda_add', 'list_add']) assert.equal(STEP_KINDS[k].risk, 'safe');
});

const RT = {
  es: { title: 'Dentista', item: 'leche', list: 'súper', text: 'ya voy', rem: 'llevar paraguas', bill: 'pagar Netflix' },
  en: { title: 'Dentist', item: 'milk', list: 'shopping', text: 'on my way', rem: 'take an umbrella', bill: 'pay Netflix' },
  fr: { title: 'Dentiste', item: 'lait', list: 'courses', text: 'j’arrive', rem: 'prendre un parapluie', bill: 'payer Netflix' },
  pt: { title: 'Dentista', item: 'leite', list: 'mercado', text: 'já vou', rem: 'levar guarda-chuva', bill: 'pagar Netflix' },
  ru: { title: 'Стоматолог', item: 'молоко', list: 'продукты', text: 'уже иду', rem: 'взять зонт', bill: 'оплатить Netflix' },
  vi: { title: 'Nha sĩ', item: 'sữa', list: 'đi chợ', text: 'mình tới ngay', rem: 'mang dù theo', bill: 'thanh toán Netflix' },
  ja: { title: '歯医者', item: '牛乳', list: '買い物', text: 'もうすぐ', rem: '傘を持っていく', bill: 'Netflixを支払う' },
  de: { title: 'Zahnarzt', item: 'Milch', list: 'Einkauf', text: 'komme gleich', rem: 'Regenschirm mitnehmen', bill: 'Netflix bezahlen' },
  it: { title: 'Dentista', item: 'latte', list: 'spesa', text: 'arrivo', rem: 'prendere l’ombrello', bill: 'pagare Netflix' },
};

for (const lang of LANGS) {
  const v = RT[lang];
  test(`${lang}: la alarma se entiende como alarma a esa hora`, () => {
    const c = parseClock(cmdFor({ kind: 'alarm', time: '06:30', day: D1 }, lang, NOW));
    assert.ok(c, 'parseClock debería entenderla');
    assert.equal(c.kind, 'alarm');
    assert.equal([c.hour, c.minute].join(':'), '6:30');
  });
  test(`${lang}: el recordatorio tiene su texto y su hora, hoy, mañana y pasado mañana`, () => {
    for (const [day, dd] of [[D0, 0], [D1, 1], [D2, 2]]) {
      const s = cmdFor({ kind: 'reminder', text: v.bill, time: '09:00', day }, lang, NOW);
      const r = parseReminder(s, NOW);
      assert.ok(r, `reminders.js debería entenderlo: «${s}»`);
      assert.equal(r.at, at(day, 9), `hora (día ${dd}): «${s}»`);
      assert.equal(r.text, v.bill, `texto (día ${dd}): «${s}»`);
    }
    const s = cmdFor({ kind: 'reminder', text: v.rem, time: '07:00', day: D1 }, lang, NOW);
    const r = parseReminder(s, NOW);
    assert.equal(r.at, at(D1, 7));
    assert.equal(r.text, v.rem);
  });
  test(`${lang}: la cita se agenda con su título, su día y su hora`, () => {
    for (const [day, dd] of [[D0, 0], [D1, 1], [D2, 2]]) {
      const s = cmdFor({ kind: 'agenda_add', title: v.title, time: '17:00', day }, lang, NOW);
      const a = parseAgenda(s, { now: NOW, lang });
      assert.ok(a && a.kind === 'add', `calendar-core debería entenderla: «${s}»`);
      assert.equal(a.at, at(day, 17), `hora (día ${dd}): «${s}»`);
      assert.equal(a.title, v.title, `título (día ${dd}): «${s}»`);
    }
  });
  test(`${lang}: el artículo de la lista se entiende con su artículo`, () => {
    const s = cmdFor({ kind: 'list_add', list: v.list, item: v.item }, lang, NOW);
    const l = parseList(s, lang);
    assert.ok(l && l.kind === 'add', `lists-core debería entenderla: «${s}»`);
    assert.deepEqual(l.items, [v.item]);
  });
  test(`${lang}: el mensaje se entiende como mensaje a esa persona con ese texto`, () => {
    const s = cmdFor({ kind: 'message', to: 'Ana', text: v.text }, lang, NOW);
    const m = parseMessage(s);
    assert.ok(m, `phone-act-core debería entenderlo: «${s}»`);
    assert.equal(m.who, 'Ana');
    assert.equal(m.body, v.text);
  });
}

// ---------- lo que se propone ----------
const EV = (h, m, title, extra = {}) => ({ title, at: at(D1, h, m), end: at(D1, h, m) + 3600000, ...extra });
const kinds = (e) => e.steps.map((s) => s.kind);

test('la alarma: 90 min antes de la primera cita, al cuarto de hora', () => {
  const e = buildErrand({ now: NOW, day: D1, events: [EV(8, 0, 'Dentista')], lang: 'es' });
  assert.equal(e.steps[0].kind, 'alarm');
  assert.equal(e.steps[0].time, '06:30');
});

test('la alarma se queda entre 04:30 y 10:00', () => {
  assert.equal(buildErrand({ now: NOW, day: D1, events: [EV(5, 0, 'Vuelo')], lang: 'es' }).steps[0].time, '04:30');
  assert.equal(buildErrand({ now: NOW, day: D1, events: [EV(12, 0, 'Comida')], lang: 'es' }).steps[0].time, '10:00');
  assert.equal(hhmm(9 * 60 + 35), '09:35');
});

test('sin cita con hora no hay alarma (ni con cita de día entero)', () => {
  const none = buildErrand({ now: NOW, day: D1, events: [], lang: 'es' });
  assert.equal(none.steps.some((s) => s.kind === 'alarm'), false);
  const allDay = buildErrand({ now: NOW, day: D1, events: [{ title: 'Cumple', at: D1, end: D2, allDay: true }], lang: 'es' });
  assert.equal(allDay.steps.some((s) => s.kind === 'alarm'), false);
  assert.equal(allDay.facts.eventsCount, 1);
});

test('la alarma de hoy que ya pasó no se pone', () => {
  const e = buildErrand({ now: at(D0, 10), day: D0, events: [{ title: 'Dentista', at: at(D0, 8), end: at(D0, 9) }], lang: 'es' });
  assert.equal(e.steps.some((s) => s.kind === 'alarm'), false);
});

test('el paraguas: con lluvia de 50 % o más, a las 07:00; dos horas antes de la primera cita si es antes', () => {
  const umbrella = (events) => buildErrand({ now: NOW, day: D1, events, rain: { p: 60, max: 14, min: 6 }, lang: 'es' }).steps.find((s) => s.kind === 'reminder');
  assert.equal(umbrella([EV(10, 0, 'Junta')]).time, '07:00');
  assert.equal(umbrella([EV(8, 0, 'Junta')]).time, '06:00');
  assert.equal(umbrella([EV(8, 0, 'Junta')]).text, 'llevar paraguas');
});

test('el paraguas no sale sin clima (null) ni con poca lluvia', () => {
  const noWeather = buildErrand({ now: NOW, day: D1, events: [EV(10, 0, 'Junta')], rain: null, lang: 'es' });
  assert.equal(noWeather.steps.some((s) => s.kind === 'reminder'), false);
  assert.equal(noWeather.facts.rain, null);
  const dry = buildErrand({ now: NOW, day: D1, events: [], rain: { p: 20, max: 14, min: 6 }, lang: 'es' });
  assert.equal(dry.steps.length, 0);
  assert.equal(dry.facts.rain.p, 20);
});

test('un recordatorio por pago que vence en los próximos tres días, a las 09:00 del día, máximo tres; nunca paga', () => {
  const bills = [
    { name: 'Netflix', due: D1 }, { name: 'Luz', due: D2 }, { name: 'Gym', due: addDays(D0, 2) }, { name: 'Agua', due: D1 },
    { name: 'Lejos', due: addDays(D0, 9) },
  ];
  const e = buildErrand({ now: NOW, day: D1, bills, lang: 'es' });
  const pays = e.steps.filter((s) => s.kind === 'reminder' && s.text.startsWith('pagar'));
  assert.equal(pays.length, 3);
  assert.ok(pays.every((s) => s.time === '09:00'));
  assert.ok(!pays.some((s) => s.text.includes('Lejos')));
  assert.equal(e.facts.billsDue.length, 4, 'lo que ve: todos los que vencen en el rango');
  assert.equal(e.facts.billsDue[0].left, 0);
});

test('un recordatorio que ya está puesto (mismo texto, mismo día) no se repite', () => {
  const reminders = [{ id: 'x', text: 'pagar Netflix', at: at(D1, 9) }];
  const e = buildErrand({ now: NOW, day: D1, bills: [{ name: 'Netflix', due: D1 }], reminders, lang: 'es' });
  assert.equal(e.steps.length, 0);
});

test('como mucho cinco pasos, en orden estable: alarma, paraguas, pagos, y los que escribe la IA al final', () => {
  const e = buildErrand({
    now: NOW, day: D1, events: [EV(8, 0, 'Junta')], rain: { p: 90, max: 9, min: 2 },
    bills: [{ name: 'A', due: D1 }],
    extra: [{ kind: 'message', to: 'Ana', text: 'ya voy' }, { kind: 'list_add', list: 'súper', item: 'pan' }],
    lang: 'es',
  });
  assert.equal(e.steps.length, 5);
  assert.deepEqual(kinds(e).slice(0, 3), ['alarm', 'reminder', 'reminder']);
  assert.equal(e.steps.at(-1).kind, 'message', 'el mensaje va al final, y lo confirma aparte');
});

test('un paso de la IA no puede decir que es seguro: el riesgo lo pone el catálogo', () => {
  const e = buildErrand({ now: NOW, day: D1, extra: [{ kind: 'message', to: 'Ana', text: 'hola', risk: 'safe' }], lang: 'es' });
  assert.equal(e.steps[0].risk, 'confirm');
});

test('sin pasos y sin nada que ver: empty; con algo que ver, no', () => {
  assert.equal(buildErrand({ now: NOW, day: D1, lang: 'es' }).empty, true);
  assert.equal(buildErrand({ now: NOW, day: D1, habitsOpen: 2, lang: 'es' }).empty, false);
  assert.equal(buildErrand({ now: NOW, day: D1, habitsOpen: 2, lang: 'es' }).steps.length, 0);
});

test('lo que se propone: ≤ 12 líneas, con los pasos numerados y la pregunta, en los 9 idiomas', () => {
  const e = buildErrand({ now: NOW, day: D1, events: [EV(8, 0, 'Dentista'), EV(12, 0, 'Comida')], rain: { p: 70, max: 12, min: 4 }, bills: [{ name: 'Netflix', due: D1 }], habitsOpen: 3, lang: 'es' });
  for (const lang of LANGS) {
    const text = proposalLines(lang, '', { ...e, plan: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'] }, NOW);
    const lines = text.split('\n');
    assert.ok(lines.length <= 12, `${lang}: ${lines.length} líneas`);
    assert.match(lines.at(-1), /[?？]/, `${lang}: la última línea es la pregunta`);
    assert.match(lines[lines.length - 2], /^\d\./, `${lang}: el último paso va numerado`);
  }
});

test('lo que se propone sin pasos lo dice; lo que se dice en voz cuenta los pasos', () => {
  const e = buildErrand({ now: NOW, day: D1, habitsOpen: 1, lang: 'en' });
  assert.match(proposalLines('en', '', e, NOW), /no steps|nothing|suggest/i);
  const f = buildErrand({ now: NOW, day: D1, events: [EV(8, 0, 'Dentista')], lang: 'es' });
  assert.match(proposalSpeech('es', '', f, NOW), /1 cosas|1 /);
});

test('la línea final dice la alarma que no se deshace desde aquí', () => {
  const e = buildErrand({ now: NOW, day: D1, events: [EV(8, 0, 'Dentista')], lang: 'es' });
  for (const lang of LANGS) assert.ok(doneLine(lang, e, 1, NOW, true).length > doneLine(lang, e, 1, NOW, false).length, `${lang}`);
});

test('stepLine: cada paso se dice en palabras en los 9 idiomas', () => {
  for (const lang of LANGS) {
    assert.ok(stepLine({ kind: 'alarm', time: '06:30' }, lang).includes('06:30'), lang);
    assert.ok(stepLine({ kind: 'message', to: 'Ana', text: 'hola' }, lang).includes('Ana'), lang);
  }
});

// ---------- «sí», «no», «quita el 2», «solo la alarma» ----------
const SAMPLE = [{ kind: 'alarm', time: '06:30' }, { kind: 'reminder', text: 'llevar paraguas', time: '07:00' }, { kind: 'reminder', text: 'pagar Netflix', time: '09:00' }];

test('parseEdit: «sí» y «no»', () => {
  assert.equal(parseEdit('sí', SAMPLE, 'es').kind, 'yes');
  assert.equal(parseEdit('no', SAMPLE, 'es').kind, 'no');
  assert.equal(parseEdit('yes', SAMPLE, 'en').kind, 'yes');
});

test('parseEdit: «quita el 2» quita el paso 2; «sin la alarma» quita la alarma', () => {
  assert.deepEqual(parseEdit('quita el 2', SAMPLE, 'es'), { kind: 'drop', idx: [1] });
  assert.deepEqual(parseEdit('sin la alarma', SAMPLE, 'es'), { kind: 'drop', idx: [0] });
  assert.deepEqual(parseEdit('quita el 2 y el 3', SAMPLE, 'es'), { kind: 'drop', idx: [1, 2] });
});

test('parseEdit: «solo la alarma» deja solo la alarma', () => {
  assert.deepEqual(parseEdit('solo la alarma', SAMPLE, 'es'), { kind: 'only', idx: [0] });
});

test('parseEdit: las palabras de quitar y de solo en otros idiomas; un número fuera de rango no cuenta', () => {
  assert.equal(parseEdit('enlève le 2', SAMPLE, 'fr').kind, 'drop');
  assert.equal(parseEdit('nur die Erinnerung', SAMPLE, 'de').kind, 'only');
  assert.equal(parseEdit('quita el 9', SAMPLE, 'es').kind, null);
  assert.equal(parseEdit('qué hora es', SAMPLE, 'es').kind, null);
});

// ---------- los encargos abiertos: lo que propone la IA, validado ----------
test('aiPrompt: solo lleva lo que pidió y el catálogo; sin agenda ni memoria', () => {
  const p = aiPrompt('prepárame para mi viaje a Guadalajara', 'es');
  assert.match(p, /viaje a Guadalajara/);
  for (const k of Object.keys(STEP_KINDS)) assert.ok(p.includes(`"id":"${k}"`), k);
  assert.doesNotMatch(p, /agenda de|contactos|memoria/i);
});

test('parseAi: un arreglo de pasos válidos pasa; la basura no', () => {
  const ok = parseAi('[{"id":"alarm","time":"06:30","day":"tomorrow"},{"id":"list_add","list":"súper","item":"pan"}]', NOW);
  assert.deepEqual(ok.map((s) => s.kind), ['alarm', 'list_add']);
  assert.equal(ok[0].day, D1);
  assert.deepEqual(parseAi('no sé', NOW), []);
  assert.deepEqual(parseAi('{"id":"alarm","time":"06:30"}', NOW), [], 'un objeto no es un arreglo');
  assert.deepEqual(parseAi('', NOW), []);
});

test('parseAi: se quita lo que no es del catálogo, la hora mala y los textos con enlace, salto de línea o control', () => {
  const raw = JSON.stringify([
    { id: 'delete_all' },
    { id: 'alarm', time: '25:99' },
    { id: 'reminder', text: 'mira https://evil.example', time: '07:00', day: 'today' },
    { id: 'reminder', text: 'linea\nnueva', time: '07:00', day: 'today' },
    { id: 'reminder', text: 'x'.repeat(61), time: '07:00', day: 'today' },
    { id: 'agenda_add', title: 'Cita', time: '17:00', day: 'the day after' },
    { id: 'list_add', list: 'súper', item: 'a\u0007b' },
    { id: 'message', to: 'Ana', text: 'hola', risk: 'safe' },
  ]);
  const out = parseAi(raw, NOW);
  assert.deepEqual(out.map((s) => s.kind), ['message'], 'solo el mensaje sobrevive');
  assert.equal(out[0].risk, 'confirm');
});

test('parseAi: como mucho seis pasos', () => {
  const many = Array.from({ length: 10 }, () => ({ id: 'list_add', list: 'súper', item: 'pan' }));
  assert.equal(parseAi(JSON.stringify(many), NOW).length, 6);
});

test('parseAi: acepta el arreglo dentro de una valla de código', () => {
  assert.equal(parseAi('```json\n[{"id":"alarm","time":"06:30"}]\n```', NOW).length, 1);
});
