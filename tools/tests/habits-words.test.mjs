// Hábitos con rachas: lo que se entiende en los 9 idiomas (habits-words.js) y lo que dice Capri.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, habitIn, words, lineCreated, lineLog, lineAsk, lineNone, lineDeleteAsk, lineDeleted, lineKept, lineUndo, lineOfferCreate, lineMax, lineExists, lineNotFound } from '../../app/src/main/assets/android/habits-words.js';
import { makeHabit, logHabit, summary } from '../../app/src/main/assets/android/habits-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const H = [
  { id: 'w1', name: 'Agua', key: 'water', kind: 'count', goal: 8, unit: 'vasos', days: null, made: 0, log: {}, best: 0 },
  { id: 'm1', name: 'Meditar', key: '', kind: 'check', goal: 1, unit: '', days: null, made: 0, log: {}, best: 0 },
  { id: 'r1', name: 'Lectura', key: 'reading', kind: 'check', goal: 1, unit: '', days: null, made: 0, log: {}, best: 0 },
];

// ~6 phrases per language and kind, as people write them (the recognizer's accents and capitals included)
const PHRASES = {
  create: {
    es: ['crea el hábito leer', 'nuevo hábito: meditar 10 minutos', 'quiero un hábito de tomar agua', 'crea un hábito de ejercicio', 'nuevo hábito de lectura', 'haz un hábito de meditar'],
    en: ['create the habit read', 'new habit: meditate 10 minutes', 'I want a habit of drinking water', 'add a habit called stretch', 'new habit exercise', 'make a habit of journaling'],
    fr: ['crée l’habitude lire', 'nouvelle habitude : méditer 10 minutes', 'je veux une habitude de boire de l’eau', 'ajoute une habitude de sport', 'crée une habitude de yoga', 'nouvelle habitude de lecture'],
    pt: ['cria o hábito ler', 'novo hábito: meditar 10 minutos', 'quero um hábito de beber água', 'crie um hábito de exercício', 'adicione um hábito de leitura', 'novo hábito de academia'],
    ru: ['создай привычку читать', 'новая привычка: медитация 10 минут', 'хочу новую привычку пить воду', 'добавь привычку зарядка', 'создай привычку спорт', 'новая привычка чтение'],
    vi: ['tạo thói quen đọc sách', 'thêm thói quen thiền', 'mình muốn một thói quen uống nước', 'tạo thói quen tập thể dục', 'thêm thói quen làm yoga', 'tạo thói quen tập gym'],
    ja: ['新しい習慣：水を飲む', '新しい習慣 読書', '新しい習慣：ジム', '新しい習慣：瞑想', '新しい習慣 ランニング', '新しい習慣：ストレッチ'],
    de: ['erstelle die Gewohnheit Lesen', 'neue Gewohnheit: meditieren 10 Minuten', 'ich möchte eine Gewohnheit von Wasser trinken', 'füge eine Gewohnheit Sport hinzu', 'erstelle eine Gewohnheit Yoga', 'neue Gewohnheit Lektüre'],
    it: ['crea l’abitudine leggere', 'nuova abitudine: meditare 10 minuti', 'voglio un’abitudine di bere acqua', 'aggiungi un’abitudine di yoga', 'crea un’abitudine di corsa', 'nuova abitudine di lettura'],
  },
  log: {
    es: ['tomé un vaso de agua', 'me tomé 2 vasos de agua', 'hice ejercicio', 'fui al gym', 'ya leí hoy', 'leí 20 minutos'],
    en: ['I drank water', 'I drank a glass of water', 'I worked out', 'I went to the gym', 'I read today', 'I read 20 minutes'],
    fr: ['j’ai bu de l’eau', 'j’ai fait du sport', 'je suis allé au gym', 'j’ai lu aujourd’hui', 'j’ai lu 20 minutes', 'j’ai bu un verre d’eau'],
    pt: ['bebi água', 'fiz exercício', 'fui à academia', 'li hoje', 'li 20 minutos', 'bebi um copo de água'],
    ru: ['выпила воду', 'я занимался спортом', 'я сделал зарядку', 'я прочитал книгу сегодня', 'я читал 20 минут', 'я выпил стакан воды'],
    vi: ['mình uống nước', 'mình đã uống nước rồi', 'mình tập gym', 'mình tập thể dục', 'mình đọc sách hôm nay', 'mình đọc 20 phút'],
    ja: ['水を飲んだ', '運動した', 'ジムに行った', '本を読んだ', '水を2杯飲んだ', 'ヨガをした'],
    de: ['ich habe Wasser getrunken', 'ich habe ein Glas Wasser getrunken', 'ich habe trainiert', 'ich bin ins Fitnessstudio gegangen', 'ich habe heute gelesen', 'ich habe 20 Minuten gelesen'],
    it: ['ho bevuto acqua', 'ho bevuto un bicchiere d’acqua', 'ho fatto sport', 'sono andato in palestra', 'ho letto oggi', 'ho letto per 20 minuti'],
  },
  ask: {
    es: ['¿cómo voy con mis hábitos?', 'mis hábitos', 'mi racha de agua', 'cuántas rachas tengo', 'cómo van mis hábitos', 'racha de lectura'],
    en: ['how are my habits', 'my habits', 'what is my streak', 'how am I doing with my habits', 'show my streak', 'habit streaks'],
    fr: ['comment vont mes habitudes ?', 'mes habitudes', 'où en sont mes habitudes', 'mes habitudes du jour', 'montre mes habitudes', 'où en est mon habitude de lecture'],
    pt: ['como estão meus hábitos?', 'meus hábitos', 'minha sequência de água', 'como vão meus hábitos', 'mostra meus hábitos', 'qual é minha sequência'],
    ru: ['как мои привычки?', 'мои привычки', 'покажи мои привычки', 'какие у меня привычки', 'как идут мои привычки', 'привычки на сегодня'],
    vi: ['thói quen của mình thế nào?', 'thói quen của mình', 'cho mình xem thói quen', 'thói quen hôm nay', 'chuỗi ngày của mình', 'mình đang làm thói quen gì'],
    ja: ['習慣はどう？', '私の習慣', '習慣を見せて', '連続記録は？', '今日の習慣', 'ストリークは'],
    de: ['wie laufen meine Gewohnheiten?', 'meine Gewohnheiten', 'zeig meine Gewohnheiten', 'mein Streak', 'wie steht meine Strähne', 'Gewohnheiten heute'],
    it: ['come vanno le mie abitudini?', 'le mie abitudini', 'mostrami le abitudini', 'la mia striscia', 'come va la mia striscia', 'abitudini di oggi'],
  },
  delete: {
    es: ['borra el hábito leer', 'elimina el hábito meditar', 'quita mi hábito de agua', 'borra mi hábito de meditar', 'borra el hábito de lectura', 'elimina mi hábito de ejercicio'],
    en: ['delete the habit Meditar', 'remove my habit water', 'erase the habit reading', 'delete my habit of exercise', 'remove the habit Meditar', 'delete habit Water'],
    fr: ['supprime l’habitude lecture', 'efface mon habitude d’eau', 'supprime mon habitude de sport', 'supprime l’habitude de yoga', 'efface l’habitude de lecture', 'supprimer mon habitude de méditer'],
    pt: ['apaga o hábito leitura', 'exclui meu hábito de água', 'remove meu hábito de meditar', 'apague o hábito de exercício', 'excluir o hábito de academia', 'tire o hábito de leitura'],
    ru: ['удали привычку читать', 'убери привычку воду', 'удали мою привычку медитировать', 'удалить привычку спорт', 'убрать привычку зарядка', 'удали привычку чтения'],
    vi: ['xoá thói quen đọc sách', 'xóa thói quen nước', 'bỏ thói quen tập gym', 'xóa thói quen thiền', 'xoá thói quen yoga', 'bỏ thói quen đọc'],
    ja: ['削除 習慣 読書', '削除 習慣 水', '習慣 ジム 削除', '習慣 ヨガ 消して', '習慣 読書 消す', '削除 習慣 瞑想'],
    de: ['lösch die Gewohnheit Lesen', 'entferne meine Gewohnheit Wasser', 'lösche die Gewohnheit Meditieren', 'entferne die Gewohnheit Sport', 'lösche meine Gewohnheit Yoga', 'lösche die Gewohnheit Lektüre'],
    it: ['cancella l’abitudine lettura', 'elimina la mia abitudine di acqua', 'rimuovi l’abitudine di yoga', 'togli la mia abitudine di corsa', 'cancella l’abitudine meditare', 'elimina l’abitudine di palestra'],
  },
  undo: {
    es: ['deshaz el hábito', 'deshacer el último hábito', 'me equivoqué con el agua', 'me equivoqué con la lectura', 'deshaz el registro de agua', 'me equivoqué con el ejercicio'],
    en: ['undo my habit', 'undo the water', 'I made a mistake with water', 'undo my exercise habit', 'I made a mistake with reading', 'undo my habit of reading'],
    fr: ['annule mon habitude', 'annule l’habitude d’eau', 'je me suis trompé avec l’eau', 'je me suis trompé avec la lecture', 'annuler mon habitude de sport', 'annule l’habitude de lecture'],
    pt: ['desfaz o hábito', 'desfazer o hábito de água', 'me enganei com a água', 'me enganei com o exercício', 'desfaça o hábito de leitura', 'desfaz a leitura de hoje'],
    ru: ['отмени привычку', 'отмени последнюю воду', 'я ошиблась с водой', 'я ошибся с чтением', 'отменить привычку чтения', 'отмени мою привычку спорта'],
    vi: ['hoàn tác thói quen', 'hoàn tác nước', 'mình nhầm với nước', 'mình nhầm với tập gym', 'hoàn tác đọc sách', 'mình nhầm với thói quen đọc'],
    ja: ['習慣を取り消し', '水を取り消し', '間違えた、水', '元に戻して読書', '運動を取消', '習慣を元に戻す'],
    de: ['mach die Gewohnheit rückgängig', 'ich habe mich beim Wasser vertan', 'mach das Wasser rückgängig', 'ich habe mich beim Sport vertan', 'mach die Gewohnheit Yoga rückgängig', 'mach die Lektüre rückgängig'],
    it: ['annulla l’abitudine', 'annulla l’acqua', 'ho sbagliato con la lettura', 'mi sono sbagliato con l’acqua', 'annulla la palestra', 'annulla la mia abitudine di corsa'],
  },
};
const KIND = { create: 'create', log: 'log', ask: 'ask', delete: 'delete', undo: 'undo' };

for (const type of Object.keys(PHRASES)) {
  for (const lang of LANGS) {
    test(`${lang}: frases de ${type} (${PHRASES[type][lang].length})`, () => {
      const list = PHRASES[type][lang];
      assert.ok(list.length >= 6);
      for (const said of list) {
        const got = parse(said, H, lang);
        assert.ok(got, `no se entendió: «${said}»`);
        assert.equal(got.kind, KIND[type], `«${said}» → ${JSON.stringify(got)}`);
      }
    });
  }
}

test('la palabra de agua, ejercicio o lectura decide el hábito, y sin hábito no se crea solo', () => {
  assert.deepEqual(parse('tomé un vaso de agua', H, 'es'), { kind: 'log', id: 'w1', key: 'water', add: 1 });
  assert.deepEqual(parse('me tomé 2 vasos de agua', H, 'es'), { kind: 'log', id: 'w1', key: 'water', add: 2 });
  assert.deepEqual(parse('tomé un vaso de agua', [], 'es'), { kind: 'log', id: null, key: 'water', add: 1 });
  assert.deepEqual(parse('hice ejercicio', [], 'es'), { kind: 'log', id: null, key: 'exercise', add: 1 });
  assert.deepEqual(parse('ya leí hoy', H, 'es'), { kind: 'log', id: 'r1', key: 'reading', add: 1 });
  assert.deepEqual(parse('i drank water', H, 'en'), { kind: 'log', id: 'w1', key: 'water', add: 1 });
});

test('hábitos propios: solo con su nombre y un verbo de hecho o de marcar', () => {
  assert.deepEqual(parse('hice meditar', H, 'es'), { kind: 'log', id: 'm1', key: '', add: 1 });
  assert.equal(parse('completé mi hábito de meditar', H, 'es').id, 'm1');
  assert.equal(parse('marca meditar', H, 'es').id, 'm1');
  assert.equal(parse('meditar', H, 'es'), null, 'el nombre solo no es un registro');
});

test('lo que NO es hábito: «ya lo hice», «listo», «done», recordatorios, lectura, «hice la tarea»', () => {
  for (const said of ['ya lo hice', 'listo', 'hecho', 'done', 'recuérdame tomar agua cada día a las 8', 'estoy leyendo Dune', 'modo lectura', 'hice la tarea', 'voy en la página 120']) {
    assert.equal(parse(said, H, 'es'), null, said);
  }
});

test('los ids de borrar y deshacer salen del libro; sin nombre no adivina', () => {
  assert.deepEqual(parse('borra el hábito leer', H, 'es'), { kind: 'delete', id: 'r1', name: 'Lectura' });
  assert.deepEqual(parse('borra el hábito de tarea', H, 'es'), { kind: 'delete', id: null, name: 'tarea' });
  assert.deepEqual(parse('me equivoqué con el agua', H, 'es'), { kind: 'undo', id: 'w1', key: 'water' });
  assert.deepEqual(parse('deshaz el hábito', H, 'es'), { kind: 'undo', id: null, key: '' });
  assert.equal(parse('borra el hábito', H, 'es'), null);
  assert.equal(parse('deshaz el último gasto', H, 'es'), null, 'deshacer un gasto es de gastos');
});

test('crear: el nombre de agua, ejercicio y lectura va en su idioma; el de texto libre se respeta', () => {
  assert.deepEqual(parse('quiero un hábito de tomar agua', H, 'es'), { kind: 'create', name: 'Agua', key: 'water', goal: 8, unit: 'vasos', days: null });
  assert.deepEqual(parse('I want a habit of drinking water', H, 'fr'), { kind: 'create', name: 'Eau', key: 'water', goal: 8, unit: 'verres', days: null });
  assert.deepEqual(parse('nuevo hábito: meditar 10 minutos', H, 'es'), { kind: 'create', name: 'Meditar', key: '', goal: 1, unit: '', days: null });
  assert.equal(parse('crea un hábito', H, 'es'), null);
});

test('lo que se pide de hábitos con otra palabra no es de hábitos', () => {
  assert.equal(parse('pon mi alarma de las 7', H, 'es'), null);
  assert.equal(parse('quiero ver mis hábitos de agua', H, 'es').kind, 'ask', 'sin «un» delante es consultar, no crear');
});

test('habitIn: el texto de un recordatorio nombra un hábito por nombre o por su palabra', () => {
  assert.equal(habitIn('tomar agua cada día a las 8', H).id, 'w1');
  assert.equal(habitIn('meditar 10 minutos', H).id, 'm1');
  assert.equal(habitIn('llamar a mamá', H), null);
  assert.equal(habitIn('tomar agua', []), null);
});

// ---------- her lines ----------
test('cada idioma tiene al menos dos variantes de cada línea', () => {
  const keys = ['created', 'logBase', 'streak', 'milestone', 'restart', 'ask', 'none', 'deleteAsk', 'deleted', 'kept', 'undo', 'offer', 'max', 'exists', 'notFound'];
  for (const lang of LANGS) {
    const t = words(lang);
    for (const k of keys) assert.ok(Array.isArray(t[k]) && t[k].length >= 2, `${lang}.${k}`);
    assert.ok(t.names.water && t.names.exercise && t.names.reading && t.unit, `${lang} nombres`);
  }
});

test('cada línea sale en cada idioma y lleva su dato', () => {
  const now = Date.UTC(2026, 2, 5, 12);
  const h = makeHabit({ name: 'Agua', key: 'water', unit: 'vasos' }, now);
  const after = logHabit(h, 3, now);
  const list = summary({ v: 1, habits: [after] }, now);
  for (const lang of LANGS) {
    assert.ok(lineCreated(lang, h).includes('Agua'), `created ${lang}`);
    assert.ok(lineLog(lang, h, after, now).includes('3/8'), `log ${lang}`);
    assert.ok(lineAsk(lang, list).includes('Agua'), `ask ${lang}`);
    assert.ok(lineNone(lang).length > 10, `none ${lang}`);
    assert.ok(lineDeleteAsk(lang, 'Agua').includes('Agua'), `deleteAsk ${lang}`);
    assert.ok(lineDeleted(lang, 'Agua').includes('Agua'), `deleted ${lang}`);
    assert.ok(lineKept(lang).length > 3, `kept ${lang}`);
    assert.ok(lineUndo(lang, 'Agua').includes('Agua'), `undo ${lang}`);
    assert.ok(lineOfferCreate(lang, 'water').length > 10, `offer ${lang}`);
    assert.ok(lineMax(lang).includes('12'), `max ${lang}`);
    assert.ok(lineExists(lang, 'Agua').includes('Agua'), `exists ${lang}`);
    assert.ok(lineNotFound(lang, 'Agua').includes('Agua'), `notFound ${lang}`);
  }
});

test('pick elige la variante; por defecto es la primera', () => {
  const now = Date.UTC(2026, 2, 5, 12);
  const h = makeHabit({ name: 'Leer', kind: 'check' }, now);
  assert.equal(lineCreated('es', h), lineCreated('es', h, (l) => l[0]));
  assert.notEqual(lineCreated('es', h, (l) => l[1]), lineCreated('es', h, (l) => l[0]));
  assert.equal(lineNone('en', (l) => l[1]), words('en').none[1]);
});

test('lineLog: progreso, racha, hito y «racha nueva, sin drama» tras romperla', () => {
  const t0 = Date.UTC(2026, 2, 5, 12);
  const day = (d) => t0 + (d - 5) * 86400000; // d = 0 is 5 March
  // the 3rd day in a row is a milestone (MILESTONES has 3)
  let h = makeHabit({ name: 'Leer', kind: 'check', made: day(-5) }, day(-5));
  h = logHabit(h, 1, day(-1));
  h = logHabit(h, 1, day(0));
  const third = logHabit(h, 1, day(1));
  assert.match(lineLog('es', h, third, day(1)), /3 días seguidos/);
  // the 4th day is a plain streak
  const fourth = logHabit(third, 1, day(2));
  assert.match(lineLog('es', third, fourth, day(2)), /Racha: 4 días\./);
  // a broken streak that starts again
  let r = makeHabit({ name: 'Leer', kind: 'check', made: day(-10) }, day(-10));
  for (const d of [-9, -8]) r = logHabit(r, 1, day(d));
  const restartBefore = { ...r, best: 2 };
  const restartAfter = logHabit(restartBefore, 1, day(0));
  assert.match(lineLog('es', restartBefore, restartAfter, day(0)), /Racha nueva, sin drama\./);
  assert.match(lineLog('en', restartBefore, restartAfter, day(0)), /New streak, no drama\./);
  // a count habit shows its progress, in the reader's unit
  const w = makeHabit({ name: 'Agua', key: 'water', unit: 'vasos' }, day(1));
  assert.match(lineLog('es', w, logHabit(w, 3, day(2)), day(2)), /Agua: 3\/8 vasos/);
  assert.match(lineLog('es', w, logHabit(w, 8, day(2)), day(2)), /cumplido hoy/);
  assert.match(lineLog('ja', w, logHabit(w, 2, day(2)), day(2)), /2\/8 杯/);
});

test('lineAsk: cuenta lo de hoy y repite la racha de cada uno', () => {
  const now = Date.UTC(2026, 2, 5, 12);
  const list = summary({ v: 1, habits: [makeHabit({ name: 'Agua', key: 'water', unit: 'vasos' }, now), makeHabit({ name: 'Leer', kind: 'check' }, now)] }, now);
  const text = lineAsk('es', list);
  assert.match(text, /0 de 2/);
  assert.match(text, /Agua: 0\/8 vasos, racha 0/);
  assert.equal(lineAsk('es', []), lineNone('es'));
});
