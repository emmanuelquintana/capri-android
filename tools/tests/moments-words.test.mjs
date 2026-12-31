// Momentos y recuerdos (1.18): lo que se entiende en los 9 idiomas (moments-words.js) y lo que dice Capri.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= {}; // (native.js and birthday.js read window when they load)
const { parse, words, lineDateSaved, lineDateError, lineDateRemoved, lineNotFound, lineMemorySaved, lineMemoryNone, lineMemoryFull, lineAnniv, lineAlbumOpen, lineCelebrate, lineSoon, albumTitle, T } = await import('../../app/src/main/assets/android/moments-words.js');
const { addDate, makeBook } = await import('../../app/src/main/assets/android/moments-core.js');

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const BOOK = { ...makeBook(), dates: addDate(makeBook(), { name: 'Cumpleaños de mamá', m: 5, d: 3 }, Date.UTC(2026, 0, 1)).book.dates };

// [lang, said, the intent kind]: what she must understand, in each of the 9 languages
const POSITIVE = [
  // date.add
  ['es', 'apunta una fecha especial: el cumpleaños de mamá es el 3 de mayo', 'date.add'],
  ['es', 'guarda el aniversario con Ana el 12 de junio de 2019', 'date.add'],
  ['en', 'save the date: mom’s birthday is May 3', 'date.add'],
  ['en', 'add a special date: anniversary with Ana on June 12 2019', 'date.add'],
  ['fr', 'enregistre une date spéciale : l’anniversaire de maman est le 3 mai', 'date.add'],
  ['pt', 'anota uma data especial: o aniversário da mamãe é 3 de maio', 'date.add'],
  ['ru', 'запиши особенную дату: день рождения мамы 3 мая', 'date.add'],
  ['vi', 'lưu ngày đặc biệt: sinh nhật mẹ là ngày 3 tháng 5', 'date.add'],
  ['ja', '保存：母の誕生日は5月3日', 'date.add'],
  ['de', 'speichere ein besonderes Datum: Geburtstag von Mama am 3 Mai', 'date.add'],
  ['it', 'salva una data speciale: il compleanno di mamma è il 3 maggio', 'date.add'],
  // memory.add
  ['es', 'guarda este momento: aprobé el examen', 'memory.add'],
  ['es', 'recuerda este momento aprobé el examen', 'memory.add'],
  ['es', 'guarda este recuerdo: primer viaje juntas', 'memory.add'],
  ['en', 'save this moment: I passed the exam', 'memory.add'],
  ['fr', 'garde ce moment : j’ai réussi l’examen', 'memory.add'],
  ['pt', 'guarda este momento: passei na prova', 'memory.add'],
  ['ru', 'сохрани этот момент: сдала экзамен', 'memory.add'],
  ['vi', 'lưu khoảnh khắc này: mình thi đỗ rồi', 'memory.add'],
  ['ja', '覚えて この思い出：試験に受かった', 'memory.add'],
  ['de', 'speichere diesen Moment: Prüfung bestanden', 'memory.add'],
  ['it', 'salva questo ricordo: ho passato l’esame', 'memory.add'],
  // anniv.ask
  ['es', '¿cuándo es nuestro aniversario?', 'anniv.ask'],
  ['es', '¿cuántos días llevamos juntas?', 'anniv.ask'],
  ['es', 'cuánto tiempo llevamos', 'anniv.ask'],
  ['en', 'when is our anniversary?', 'anniv.ask'],
  ['en', 'how many days have we been together?', 'anniv.ask'],
  ['fr', 'quand est notre anniversaire ?', 'anniv.ask'],
  ['pt', 'quando é nosso aniversário?', 'anniv.ask'],
  ['ru', 'сколько дней мы вместе?', 'anniv.ask'],
  ['vi', 'khi nào là ngày kỷ niệm?', 'anniv.ask'],
  ['ja', '記念日はいつ？', 'anniv.ask'],
  ['de', 'wie viele Tage sind wir zusammen?', 'anniv.ask'],
  ['it', 'quanti giorni siamo insieme?', 'anniv.ask'],
  // album.open
  ['es', 'abre mi álbum', 'album.open'],
  ['es', 'mis recuerdos', 'album.open'],
  ['es', 'mis fechas especiales', 'album.open'],
  ['es', 'próximas fechas', 'album.open'],
  ['en', 'open my album', 'album.open'],
  ['en', 'my memories', 'album.open'],
  ['fr', 'ouvre mon album', 'album.open'],
  ['pt', 'abra meu álbum', 'album.open'],
  ['ru', 'открой мой альбом', 'album.open'],
  ['vi', 'mở album của tôi', 'album.open'],
  ['ja', '思い出を見せて', 'album.open'],
  ['de', 'öffne mein Album', 'album.open'],
  ['it', 'apri il mio album', 'album.open'],
  // date.remove (by name, from the book)
  ['es', 'quita la fecha del cumpleaños de mamá', 'date.remove'],
  ['en', 'delete the date mom’s birthday', 'date.remove'],
  ['fr', 'supprime la date de l’anniversaire de maman', 'date.remove'],
  ['pt', 'apague a data do aniversário da mamãe', 'date.remove'],
  ['ru', 'удали дату день рождения мамы', 'date.remove'],
  ['vi', 'xoá ngày sinh nhật mẹ', 'date.remove'],
  ['ja', '日付を削除：母の誕生日', 'date.remove'],
  ['de', 'lösche das Datum Mamas Geburtstag', 'date.remove'],
  ['it', 'cancella la data compleanno di mamma', 'date.remove'],
];

// what is NOT for her dates and album: birthday.js owns «mi cumpleaños», reminders, memory facts, lists, habits…
const NEGATIVE = [
  ['es', 'mi cumpleaños es el 3 de mayo'],
  ['es', 'recuérdame mañana llamar a mamá'],
  ['es', 'recuerda que me gusta el té'],
  ['es', 'guarda esto en una lista'],
  ['es', 'ya lo hice'],
  ['en', 'remember that I like tea'],
  ['en', 'remind me tomorrow to call mom'],
  ['en', 'my birthday is May 3'],
  ['fr', 'rappelle-moi demain d’appeler maman'],
  ['fr', 'mon anniversaire est le 3 mai'],
  ['fr', 'souviens-toi que j’aime le thé'],
  ['pt', 'lembra que eu gosto de chá'],
  ['pt', 'meu aniversário é 3 de maio'],
  ['ru', 'напомни мне позвонить маме'],
  ['ru', 'мой день рождения 3 мая'],
  ['vi', 'nhắc mình gọi mẹ'],
  ['vi', 'sinh nhật của mình là ngày 3 tháng 5'],
  ['ja', '誕生日は5月3日です'],
  ['ja', '覚えておいて、私は紅茶が好き'],
  ['de', 'erinnere mich morgen an den Anruf'],
  ['de', 'mein Geburtstag ist am 3. Mai'],
  ['it', 'ricordami domani di chiamare mamma'],
  ['it', 'il mio compleanno è il 3 maggio'],
  ['es', 'guarda la lista del súper'],
  ['es', 'apunta tortillas'],
];

for (const [lang, said, kind] of POSITIVE) {
  test(`[${lang}] «${said}» → ${kind}`, () => {
    const p = parse(said, BOOK, lang);
    assert.equal(p?.kind, kind, JSON.stringify(p));
  });
}
for (const [lang, said] of NEGATIVE) {
  test(`[${lang}] «${said}» no es de fechas ni del álbum`, () => {
    assert.equal(parse(said, BOOK, lang), null);
  });
}

test('la fecha y el nombre que se entienden', () => {
  assert.deepEqual(parse('apunta una fecha especial: el cumpleaños de mamá es el 3 de mayo', BOOK, 'es'), { kind: 'date.add', name: 'Cumpleaños de mamá', m: 5, d: 3 });
  assert.deepEqual(parse('guarda el aniversario con Ana el 12 de junio de 2019', BOOK, 'es'), { kind: 'date.add', name: 'Aniversario con Ana', m: 6, d: 12, y: 2019 });
  assert.deepEqual(parse('guarda este momento: aprobé el examen', BOOK, 'es'), { kind: 'memory.add', title: 'aprobé el examen' });
  assert.deepEqual(parse('quita la fecha del cumpleaños de mamá', BOOK, 'es'), { kind: 'date.remove', id: BOOK.dates[0].id, name: 'Cumpleaños de mamá' });
  assert.deepEqual(parse('quita la fecha de la boda', BOOK, 'es'), { kind: 'date.remove', id: null, name: 'boda' });
});

test('sin nombre o sin día no se guarda nada: null', () => {
  assert.equal(parse('apunta una fecha especial: 3 de mayo', BOOK, 'es'), null, 'sin nombre');
  assert.equal(parse('guarda la fecha especial: el cumpleaños es hoy', BOOK, 'es'), null, 'sin día');
});

test('recuerdo vacío: título vacío (no se inventa nada)', () => {
  assert.deepEqual(parse('guarda este momento', BOOK, 'es'), { kind: 'memory.add', title: '' });
});

test('cada idioma tiene las mismas palabras (las 9)', () => {
  const keys = Object.keys(T.es).sort();
  for (const l of LANGS) assert.deepEqual(Object.keys(T[l]).sort(), keys, l);
  for (const l of LANGS) assert.equal(words(l), T[l]);
  assert.equal(words('xx'), T.es, 'un idioma desconocido vuelve a es');
});

test('las líneas salen en los 9 idiomas, sin marcas sin rellenar', () => {
  const item = { name: 'Mamá', m: 5, d: 3 };
  for (const l of LANGS) {
    const lines = [
      lineDateSaved(l, item), lineDateError(l, 'name'), lineDateError(l, 'day'), lineDateError(l, 'dup', 'Mamá'), lineDateError(l, 'full'),
      lineDateRemoved(l, 'Mamá'), lineNotFound(l), lineMemorySaved(l, 'Examen'), lineMemoryNone(l), lineMemoryFull(l),
      lineAnniv(l, { days: 120, m: 6, d: 12 }), lineAlbumOpen(l),
      lineCelebrate(l, { kind: 'date', name: 'Mamá' }), lineCelebrate(l, { kind: 'date', name: 'Mamá', years: 3 }),
      lineCelebrate(l, { kind: 'anniv', n: 2 }), lineCelebrate(l, { kind: 'milestone', n: 100 }),
      lineSoon(l, { kind: 'date', name: 'Mamá' }), lineSoon(l, { kind: 'anniv', n: 2 }),
      albumTitle(l, 'anniv', { n: 2 }), albumTitle(l, 'milestone', { n: 30 }), albumTitle(l, 'birthday'), albumTitle(l, 'date', { name: 'Mamá' }),
    ];
    for (const line of lines) {
      assert.equal(typeof line, 'string', l);
      assert.ok(line.length > 0, `${l}: vacía`);
      assert.doesNotMatch(line, /\{\w+\}|undefined|NaN/, `${l}: ${line}`);
    }
    assert.match(lineDateSaved(l, item), /Mamá/, l);
    assert.match(lineCelebrate(l, { kind: 'milestone', n: 100 }), /100/, l);
  }
});

test('lo que dice Capri en español', () => {
  assert.equal(lineDateSaved('es', { name: 'Mamá', m: 5, d: 3 }), 'Listo, guardé «Mamá» el 3 de mayo. Lo celebro cada año, choom.');
  assert.equal(lineAnniv('es', { days: 120, m: 6, d: 12 }), 'Llevamos 120 días juntas. Nuestro aniversario es el 12 de junio.');
  assert.equal(lineCelebrate('es', { kind: 'anniv', n: 2 }), '¡2 años juntas, choom!');
  assert.equal(lineMemorySaved('es', 'Examen'), 'Guardado en tu álbum: «Examen».');
});

test('se celebra con el texto de un recuerdo, sin voz', () => {
  assert.equal(lineCelebrate('en', { kind: 'date', name: 'Mom', years: 3 }), 'Today is Mom, 3 years!');
});
