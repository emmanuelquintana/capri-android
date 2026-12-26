// Medicinas (1.18): her words for your medicines, in the 9 languages (meds-words.js): add, took, skipped, stock, list, delete, undo, and
// the collisions that must stay null (habits, reminders, the clock, the calendar, ordinary talk), plus her lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, words, clockText, dayName, lineAdded, lineTook, lineStockAsk, lineList, lineRefill, lineSkipped, slotWord, namedIn } from '../../app/src/main/assets/android/meds-words.js';

const LOS = { id: 'a1', name: 'Losartán', times: [{ h: 8, m: 0 }], days: null, stock: 20 };
const VIT = { id: 'v2', name: 'Vitaminas', times: [{ h: 9, m: 0 }], days: null, stock: null };
const BOOK = [LOS, VIT];
const P = (s, meds = BOOK, lang = 'es') => parse(s, meds, lang);

test('agregar: nombre, horas (a las 8 y a las 20), cada N horas desde una hora, dosis, días y stock', () => {
  const a = P('agrega mi medicina Losartán a las 8 y a las 20');
  assert.equal(a.kind, 'add');
  assert.equal(a.name, 'Losartán');
  assert.deepEqual(a.times, [{ h: 8, m: 0 }, { h: 20, m: 0 }]);
  assert.deepEqual(a.days, null);
  assert.equal(a.per, 1);
  assert.equal(a.stock, null);
  const c = P('crea la medicina Vitamina D cada 8 horas desde las 7');
  assert.equal(c.kind, 'add');
  assert.deepEqual(c.times, [{ h: 7, m: 0 }, { h: 15, m: 0 }, { h: 23, m: 0 }], '«cada 8 horas desde las 7» son tres tomas');
  const d = P('anota mi medicina Ibuprofeno a las 9, 2 pastillas cada vez y tengo 30 pastillas de lunes a viernes');
  assert.equal(d.name, 'Ibuprofeno');
  assert.equal(d.per, 2);
  assert.equal(d.dose, '2 pastillas');
  assert.equal(d.stock, 30);
  assert.deepEqual(d.days, [1, 2, 3, 4, 5]);
  assert.equal(P('agrega mi medicina Ibuprofeno a las 8 pm').times[0].h, 20, 'la tarde se pasa a 24 h');
  assert.equal(P('agrega mi medicina Ibuprofeno a las 8:30').times[0].m, 30);
});

test('agregar sin hora, o sin nombre, no es nada', () => {
  assert.equal(P('agrega mi medicina Losartán'), null, 'sin hora no se agrega');
  assert.equal(P('agrega mi medicina a las 8'), null, 'sin nombre no se agrega');
});

test('tomar: «tomé mi pastilla», «ya me tomé la medicina», «tomé X» (con el nombre de una medicina que existe)', () => {
  assert.deepEqual(P('tomé mi pastilla'), { kind: 'took', id: null, name: '' });
  assert.deepEqual(P('ya me tomé la medicina'), { kind: 'took', id: null, name: '' });
  assert.deepEqual(P('tomé Losartán'), { kind: 'took', id: 'a1', name: 'Losartán' });
  assert.deepEqual(P('tomé mis vitaminas'), { kind: 'took', id: 'v2', name: 'Vitaminas' }, 'una palabra suelta cuenta si la medicina existe');
  assert.equal(P('tomé mis vitaminas', []), null, 'sin esa medicina, «vitaminas» no cuenta');
  assert.deepEqual(P('tomé mi pastilla de Losartán').id, 'a1');
});

test('omitir: «no me tomé la medicina», «me salté la pastilla de X»', () => {
  assert.deepEqual(P('no me tomé la medicina'), { kind: 'skipped', id: null, name: '' });
  assert.deepEqual(P('me salté la pastilla de Losartán'), { kind: 'skipped', id: 'a1', name: 'Losartán' });
});

test('stock: «me quedan 20 pastillas de X», «compré 30 pastillas de X», «¿cuántas pastillas me quedan?»', () => {
  assert.deepEqual(P('me quedan 20 pastillas de Losartán'), { kind: 'stock', mode: 'set', n: 20, id: 'a1', name: 'Losartán' });
  assert.deepEqual(P('compré 30 pastillas de Losartán'), { kind: 'stock', mode: 'buy', n: 30, id: 'a1', name: 'Losartán' });
  assert.equal(P('¿cuántas pastillas me quedan?').kind, 'stockAsk');
  assert.equal(P('¿cuántas pastillas me quedan de Losartán?').id, 'a1');
});

test('lista: «mis medicinas», «¿tomé mi medicina?»', () => {
  assert.deepEqual(P('mis medicinas'), { kind: 'list' });
  assert.deepEqual(P('¿tomé mi medicina?'), { kind: 'list' });
  assert.deepEqual(P('¿qué medicinas tengo?'), { kind: 'list' });
});

test('borrar y deshacer: «borra la medicina X», «deshaz la última toma»', () => {
  assert.deepEqual(P('borra la medicina Losartán'), { kind: 'delete', id: 'a1', name: 'Losartán' });
  assert.equal(P('borra la medicina').kind, 'delete', 'sin nombre: meds.js pregunta cuál');
  assert.deepEqual(P('deshaz la última toma'), { kind: 'undo', id: null, name: '' });
  assert.equal(P('deshaz la última toma de Losartán').id, 'a1', 'con el nombre, la de esa medicina');
});

test('los colores de la casa no se confunden: hábitos (agua), «ya lo hice», «listo», recordatorios, calendario, alarmas, llamadas', () => {
  const none = [
    'tomé un vaso de agua', 'tomé un café', 'ya lo hice', 'listo', 'hecho', 'ya', 'llama a mamá', 'qué hora es',
    'pon una alarma a las 7', 'pon una alarma para tomar la pastilla a las 7', 'recuérdame tomar la medicina a las 8',
    'recuérdame tomar agua cada día a las 8', 'agenda una cita a las 8', 'agrega una cita con el doctor a las 8',
    'mueve mi evento a las 5', 'no recuerdo si me tomé la pastilla', 'hola Capri', '',
  ];
  for (const s of none) assert.equal(P(s), null, `«${s}» no es de medicinas`);
  // the water habit with a medicine named Agua present: the habit wins
  assert.equal(P('tomé un vaso de agua', [{ id: 'w', name: 'Agua', times: [{ h: 8, m: 0 }] }]), null);
  // a medicine word with a habit word: the medicine is the one
  assert.equal(P('tomé mi pastilla con agua').kind, 'took');
});

test('una frase de más de 30 palabras no se entiende', () => {
  const long = Array.from({ length: 31 }, () => 'hola').join(' ') + ' tomé mi pastilla';
  assert.equal(P(long), null);
});

test('español, inglés, francés, portugués, ruso, vietnamita, japonés, alemán e italiano: agregar, tomar, stock', () => {
  const add = {
    es: 'agrega mi medicina Losartán a las 8 y a las 20',
    en: 'add my medicine Losartán at 8 and at 20',
    fr: 'ajoute mon médicament Losartán à 8 h et 20 h',
    pt: 'adiciona meu remédio Losartán às 8 e às 20',
    ru: 'добавь лекарство Losartán в 8 и в 20',
    vi: 'thêm thuốc Losartán lúc 8 giờ và lúc 20 giờ',
    ja: '薬Losartánを8時と20時に追加して',
    de: 'füge mein Medikament Losartán um 8 Uhr und um 20 Uhr hinzu',
    it: 'aggiungi la medicina Losartán alle 8 e alle 20',
  };
  for (const [lang, s] of Object.entries(add)) {
    const p = P(s, [], lang);
    assert.ok(p && p.kind === 'add', `${lang}: «${s}» es agregar`);
    assert.deepEqual(p.times.map((t) => t.h), [8, 20], `${lang}: las dos horas`);
  }
  const took = {
    es: 'tomé mi pastilla', en: 'I took my pill', fr: 'j’ai pris mon médicament', pt: 'tomei meu remédio', ru: 'я принял лекарство',
    vi: 'mình đã uống thuốc', ja: '薬を飲みました', de: 'ich habe meine Medizin genommen', it: 'ho preso la medicina',
  };
  for (const [lang, s] of Object.entries(took)) assert.equal(P(s, [], lang)?.kind, 'took', `${lang}: «${s}» es tomar`);
  const stock = {
    es: 'me quedan 20 pastillas', en: 'I have 20 pills left', fr: 'il me reste 20 pilules', pt: 'me restam 20 comprimidos', ru: 'осталось 20 таблеток',
    vi: 'còn 20 viên', ja: 'あと20錠', de: 'ich habe noch 20 Tabletten', it: 'me ne restano 20 pastiglie',
  };
  for (const [lang, s] of Object.entries(stock)) {
    const p = P(s, [], lang);
    assert.ok(p && p.kind === 'stock' && p.n === 20 && p.mode === 'set', `${lang}: «${s}» es poner el stock`);
  }
  const buy = {
    es: 'compré 30 pastillas', en: 'I bought 30 pills', fr: 'j’ai acheté 30 pilules', pt: 'comprei 30 comprimidos', ru: 'купил 30 таблеток',
    vi: 'mình mua 30 viên', ja: '30錠買った', de: 'ich habe 30 Tabletten gekauft', it: 'ho comprato 30 pastiglie',
  };
  for (const [lang, s] of Object.entries(buy)) {
    const p = P(s, [], lang);
    assert.ok(p && p.kind === 'stock' && p.n === 30 && p.mode === 'buy', `${lang}: «${s}» es sumar`);
  }
});

test('en otros idiomas: omitir, lista, borrar y deshacer', () => {
  assert.equal(P('I forgot my pill', [], 'en')?.kind, 'skipped');
  assert.equal(P('j’ai oublié ma pilule', [], 'fr')?.kind, 'skipped');
  assert.equal(P('esqueci o remédio', [], 'pt')?.kind, 'skipped');
  assert.equal(P('мои лекарства', [], 'ru')?.kind, 'list');
  assert.equal(P('meine Medikamente', [], 'de')?.kind, 'list');
  assert.equal(P('mie medicine', [], 'it')?.kind, 'list');
  assert.equal(P('delete my medicine Losartán', [], 'en')?.kind, 'delete');
  assert.equal(P('supprime le médicament Losartán', [], 'fr')?.kind, 'delete');
  assert.equal(P('lösche das Medikament Losartán', [], 'de')?.kind, 'delete');
  assert.equal(P('xóa thuốc Losartán', [], 'vi')?.kind, 'delete');
  assert.equal(P('undo the last dose', [], 'en')?.kind, 'undo');
  assert.equal(P('annule la dernière prise', [], 'fr')?.kind, 'undo');
  assert.equal(P('取り消して', [], 'ja'), null, 'sin medicina ni toma: no es de aquí');
});

test('los nombres de medicinas se buscan como palabras enteras, y «¿cuál?» se contesta nombrándola', () => {
  assert.equal(namedIn('el Losartán de la mañana', BOOK).id, 'a1');
  assert.equal(namedIn('la de las vitaminas', BOOK).id, 'v2');
  assert.equal(namedIn('no', BOOK), null, 'una palabra corta no es un nombre');
  assert.equal(namedIn('Losartanxyz', BOOK), null, 'no se cuelan partes de palabras');
});

test('las horas: 24 h, am/pm, y medias horas; el reloj de cada idioma', () => {
  assert.equal(clockText('es', 8, 0), '08:00');
  assert.equal(clockText('en', 8, 5), '8:05 am');
  assert.equal(clockText('en', 20, 0), '8:00 pm');
  assert.equal(clockText('en', 0, 30), '12:30 am');
  assert.equal(dayName('2026-03-10', 'es'), 'martes');
  assert.equal(dayName('2026-03-10', 'en'), 'Tuesday');
});

test('sus líneas: cada una existe en los 9 idiomas y dice lo que tiene que decir', () => {
  for (const lang of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) {
    assert.ok(words(lang).added && words(lang).took && words(lang).skipped, `${lang}: tiene sus frases`);
    assert.ok(lineAdded(lang, 'Losartán', [{ h: 8, m: 0 }]).includes('Losartán'));
    assert.ok(lineTook(lang, 'Losartán', 8, 0).includes('Losartán'));
    assert.ok(lineRefill(lang, 'Losartán', 5).includes('Losartán'));
    assert.ok(lineList(lang, 1, 2, [{ name: 'Losartán', slots: ['08:00 ' + slotWord(lang, 'done')] }]).includes('Losartán'));
  }
  assert.match(lineSkipped('es', 'Losartán'), /consulta a tu médico o farmacia/, 'la omisión manda a su médico o farmacia');
  assert.match(lineSkipped('en', 'Losartán'), /doctor or pharmacist/);
  assert.match(lineStockAsk('es', 'Losartán', 20, 10, 'jueves'), /Te quedan 20 de Losartán, unos 10 días; mejor comprar antes del jueves/);
  assert.match(lineAdded('es', 'Losartán', [{ h: 8, m: 0 }, { h: 20, m: 0 }]), /08:00 y 20:00/);
  assert.match(lineRefill('es', 'Losartán', 5), /Te quedan ~5 días de Losartán/);
});

test('el sí y el no que se preguntan: la omisión y la toma nunca dan consejos (ni dosis)', () => {
  for (const lang of ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']) {
    const line = lineSkipped(lang, 'X');
    assert.ok(!/doble|double|doppi|двойн|gấp đôi|倍|doppelt|raddoppi|dose|dosis|dosage|dose|дозу|liều/iu.test(line), `${lang}: no se dice ninguna dosis`);
  }
});
