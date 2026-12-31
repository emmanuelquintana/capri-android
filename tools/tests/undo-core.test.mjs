// «Capri, deshaz» (1.17): the undo request, the undo stack and her lines in the 9 languages (assets/android/undo-core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  wantsUndo, createStack, diffParts, canRestore, kindOf, STORE_IDS, UNDO_LANGS,
  undoneLine, nothingLine, finalLine, changedLine, buttonLabel,
} from '../../app/src/main/assets/android/undo-core.js';

const ACCEPTED = [
  // es
  'deshacer', 'deshaz', 'deshazlo', 'deshaz eso', 'deshaz esto', 'deshaz lo último', 'deshaz lo ultimo',
  'deshaz lo que hiciste', 'deshaz la última acción', 'deshacer eso', 'deshacer esto', 'deshacer lo último',
  'deshacer la última acción',
  // en
  'undo', 'undo that', 'undo it', 'undo this', 'undo the last one', 'undo the last thing', 'undo the last action',
  'take that back', 'revert that',
  // fr
  'annule ça', 'annule cela', 'annule la dernière action', 'annule le dernier', 'défais ça', 'defais ca',
  'défais la dernière action', 'annuler ça',
  // pt
  'desfazer', 'desfaz', 'desfaz isso', 'desfazer isso', 'desfaz o último', 'desfaz a última ação', 'desfazer a última ação',
  // ru
  'отмени', 'отмени это', 'отмени последнее', 'отменить последнее действие', 'отмени последнее действие', 'верни как было',
  // vi
  'hoàn tác', 'hoan tac', 'hoàn tác đi', 'hoàn tác việc vừa rồi', 'hoan tac viec vua roi', 'hoàn tác cái đó',
  'hoan tac hanh dong cuoi',
  // ja
  '元に戻して', '元に戻す', 'さっきのを取り消して', '取り消して', '今のを取り消して', '最後の操作を元に戻して',
  // de
  'rückgängig', 'ruckgangig', 'mach das rückgängig', 'mach das letzte rückgängig', 'rückgängig machen',
  'mach die letzte aktion rückgängig',
  // it
  'annulla', 'annulla questo', 'annulla quello', "annulla l'ultima azione", 'annulla l ultima azione',
  'annulla ultima azione', "annulla l'ultimo",
];

const LOOKALIKES = [
  'deshaz el último gasto', 'deshaz el hábito de agua', 'undo the last expense', 'cancela el dentista',
  'cancela', 'cancel', 'borra el último gasto', 'borra la última lista', 'cancela mi cita', 'annule le dernier gasto',
  'annule le dernier achat', 'annule', 'отмени подписку', 'annulla la prenotazione', 'hoàn tác hóa đơn của tôi',
  'undo the last one for me right now', 'hola', 'qué tal', 'undone', 'deshacerlo todo con mis amigos',
  'revert', 'take it back to the store', 'annulla il dentista', '', '   ',
];

test('wantsUndo: every accepted phrase is true', () => {
  for (const p of ACCEPTED) assert.equal(wantsUndo(p), true, p);
});

test('wantsUndo: greeting prefix, courtesy suffix and punctuation are ignored', () => {
  for (const p of ['deshaz', 'undo that', 'annule ça', 'отмени', 'hoàn tác', '元に戻して', 'rückgängig', 'annulla']) {
    assert.equal(wantsUndo(`Capri, ${p}`), true, `Capri, ${p}`);
    assert.equal(wantsUndo(`capri ${p} por favor`), true, `capri ${p} por favor`);
    assert.equal(wantsUndo(`Oye Capri, ${p} please!`), true, `Oye Capri, ${p} please!`);
    assert.equal(wantsUndo(`Hey Capri: ${p}, pleaseeeee`), false, 'a word stuck to please is not please');
  }
  assert.equal(wantsUndo('Capri, undo that please'), true);
  assert.equal(wantsUndo('¡Deshaz eso, por favor!'), true);
  assert.equal(wantsUndo("Annule l'ultime action, s'il te plait"), false);
  assert.equal(wantsUndo("Annule la dernière action, s'il te plaît"), true);
  assert.equal(wantsUndo('deshaz, bitte'), true, 'bitte is a courtesy word too');
  assert.equal(wantsUndo('mach das rückgängig bitte'), true);
  assert.equal(wantsUndo('Capri, hoàn tác làm ơn'), true);
  assert.equal(wantsUndo('元に戻して、お願い'), true);
  assert.equal(wantsUndo('annulla per favore'), true);
  assert.equal(wantsUndo('undo the last one bitte'), true);
  assert.equal(wantsUndo('undo the last expense bitte'), false);
});

test('wantsUndo: look-alikes with a noun, other requests and bad input are false', () => {
  for (const p of LOOKALIKES) assert.equal(wantsUndo(p), false, JSON.stringify(p));
  assert.equal(wantsUndo('Capri, deshaz el último gasto'), false);
  assert.equal(wantsUndo('Capri, cancela mi cita'), false);
  assert.equal(wantsUndo('Capri, hoàn tác hóa đơn của tôi'), false);
  assert.equal(wantsUndo('Capri, undo the last expense please'), false);
  assert.equal(wantsUndo(null), false);
  assert.equal(wantsUndo(undefined), false);
  assert.equal(wantsUndo(42), false);
  assert.equal(wantsUndo({ text: 'undo' }), false);
  assert.equal(wantsUndo(['undo']), false);
});

test('wantsUndo: more than 7 words is false', () => {
  assert.equal(wantsUndo('undo that one thing right now for me'), false);
  assert.equal(wantsUndo('take that back please now thanks a lot'), false);
  assert.equal(wantsUndo('undo the last one please'), true);
});

// ---------- the stack ----------

test('stack: push assigns id and at, top and pop return the newest', () => {
  let t = 1000;
  const s = createStack({ now: () => t });
  assert.equal(s.top(), null);
  assert.equal(s.pop(), null);
  assert.equal(s.size(), 0);
  const a = s.push({ kind: 'expenses', parts: [{ store: 'capri.expenses', before: '[]', after: '[1]' }] });
  assert.equal(a.id, '1');
  assert.equal(a.at, 1000);
  assert.equal(a.kind, 'expenses');
  t = 2000;
  const b = s.push({ kind: 'lists', parts: [] });
  assert.equal(b.id, '2');
  assert.equal(b.at, 2000);
  assert.equal(s.size(), 2);
  assert.deepEqual(s.top(), b);
  assert.deepEqual(s.pop(), b);
  assert.deepEqual(s.top(), a);
  assert.deepEqual(s.pop(), a);
  assert.equal(s.pop(), null);
  assert.equal(s.size(), 0);
});

test('stack: keeps only the newest max entries', () => {
  const s = createStack({ max: 3, now: () => 0 });
  for (let i = 1; i <= 5; i++) s.push({ kind: 'lists', parts: [] });
  assert.equal(s.size(), 3);
  assert.equal(s.top().id, '5');
  assert.equal(s.pop().id, '5');
  assert.equal(s.pop().id, '4');
  assert.equal(s.pop().id, '3');
  assert.equal(s.pop(), null);
});

test('stack: default max is 20', () => {
  const s = createStack({ now: () => 0 });
  for (let i = 0; i < 25; i++) s.push({ kind: 'lists', parts: [] });
  assert.equal(s.size(), 20);
  let oldestId = null;
  while (s.size()) oldestId = s.pop().id;
  assert.equal(oldestId, '6');
});

test('stack: entries older than ttlMs are forgotten, newer ones stay', () => {
  let t = 0;
  const s = createStack({ ttlMs: 1000, now: () => t });
  s.push({ kind: 'habits', parts: [] }); // at 0
  t = 600;
  s.push({ kind: 'bills', parts: [] }); // at 600
  t = 1000;
  assert.equal(s.size(), 2, 'exactly ttlMs old is still alive');
  t = 1001; // entry 1 is 1001 old: gone; entry 2 is 401 old: alive
  assert.equal(s.size(), 1);
  assert.equal(s.top().id, '2');
  t = 1601; // entry 2 is 1001 old: gone too
  assert.equal(s.top(), null);
  assert.equal(s.pop(), null);
  assert.equal(s.size(), 0);
});

test('stack: default ttl is 15 minutes', () => {
  let t = 0;
  const s = createStack({ now: () => t });
  s.push({ kind: 'lists', parts: [] });
  t = 15 * 60 * 1000;
  assert.notEqual(s.top(), null);
  t = 15 * 60 * 1000 + 1;
  assert.equal(s.top(), null);
});

test('stack: clear empties it', () => {
  const s = createStack({ now: () => 0 });
  s.push({ kind: 'lists', parts: [] });
  s.push({ kind: 'lists', parts: [] });
  s.clear();
  assert.equal(s.size(), 0);
  assert.equal(s.top(), null);
});

test('stack: a final entry has no parts and is kept like any other', () => {
  const s = createStack({ now: () => 5 });
  const mail = s.push({ kind: 'mail', final: true, parts: [{ store: 'capri.lists', before: 'a', after: 'b' }] });
  assert.equal(mail.final, true);
  assert.deepEqual(mail.parts, []);
  assert.equal(mail.kind, 'mail');
  assert.equal(mail.id, '1');
  assert.equal(mail.at, 5);
  assert.equal(canRestore(s.top()), 'ok', 'nothing to compare');
  assert.equal(s.pop().final, true);
  const plain = s.push({ kind: 'lists', parts: [{ store: 'capri.lists', before: 'a', after: 'b' }] });
  assert.equal(plain.final, false);
  assert.equal(plain.parts.length, 1);
});

// ---------- diffParts ----------

test('diffParts: only the stores that changed, with before and after', () => {
  const parts = diffParts(
    { 'capri.expenses': '[1]', 'capri.lists': '[a]', 'capri.bills': null },
    { 'capri.expenses': '[1,2]', 'capri.lists': '[a]', 'capri.bills': '[b]' },
  );
  assert.deepEqual(parts, [
    { store: 'capri.expenses', before: '[1]', after: '[1,2]' },
    { store: 'capri.bills', before: null, after: '[b]' },
  ]);
});

test('diffParts: null and undefined are equal, a removed store shows as null', () => {
  assert.deepEqual(diffParts({ 'capri.lists': undefined }, { 'capri.lists': null }), []);
  assert.deepEqual(diffParts({ 'capri.lists': '[x]' }, {}), [{ store: 'capri.lists', before: '[x]', after: null }]);
  assert.deepEqual(diffParts({}, { reminders: 'r' }), [{ store: 'reminders', before: null, after: 'r' }]);
  assert.deepEqual(diffParts(), []);
});

test('diffParts: order follows after first, then the stores only in before', () => {
  const parts = diffParts({ b: '1', a: '1' }, { c: 'x', a: '2' });
  assert.deepEqual(parts.map((p) => p.store), ['c', 'a', 'b']);
});

// ---------- canRestore ----------

test('canRestore: ok when nothing changed since the action', () => {
  const entry = { parts: [{ store: 'capri.expenses', before: '[]', after: '[1]' }] };
  assert.equal(canRestore(entry, { 'capri.expenses': '[1]' }), 'ok');
  assert.equal(canRestore(entry, { 'capri.expenses': '[1]', 'capri.lists': '[z]' }), 'ok');
});

test('canRestore: changed when a compared store moved on, or went missing', () => {
  const entry = { parts: [{ store: 'capri.expenses', before: '[]', after: '[1]' }] };
  assert.equal(canRestore(entry, { 'capri.expenses': '[1,2]' }), 'changed');
  assert.equal(canRestore(entry, {}), 'changed');
  const cleared = { parts: [{ store: 'capri.lists', before: '[a]', after: null }] };
  assert.equal(canRestore(cleared, {}), 'ok', 'null equals a missing value');
  assert.equal(canRestore(cleared, { 'capri.lists': '[a]' }), 'changed');
});

test('canRestore: skipped stores (reminders by default) are never compared', () => {
  const entry = { parts: [{ store: 'reminders', before: 'a', after: 'b' }] };
  assert.equal(canRestore(entry, { reminders: 'zzz' }), 'ok');
  assert.equal(canRestore(entry, { reminders: 'zzz' }, []), 'changed');
  assert.equal(canRestore(entry, { reminders: 'zzz' }, ['reminders']), 'ok');
  const mixed = {
    parts: [
      { store: 'reminders', before: null, after: 'r' },
      { store: 'capri.habits', before: null, after: 'h' },
    ],
  };
  assert.equal(canRestore(mixed, { reminders: 'other', 'capri.habits': 'h' }), 'ok');
  assert.equal(canRestore(mixed, { reminders: 'r', 'capri.habits': 'changed' }), 'changed');
});

// ---------- kindOf ----------

test('kindOf: one store gives its kind', () => {
  const cases = {
    'capri.expenses': 'expenses', 'capri.lists': 'lists', 'capri.calendar': 'calendar', 'capri.bills': 'bills',
    'capri.habits': 'habits', 'capri.places': 'places', 'capri.routines': 'routines', reminders: 'reminders',
  };
  for (const [store, kind] of Object.entries(cases)) {
    assert.equal(kindOf([{ store, before: null, after: 'x' }]), kind, store);
  }
});

test('kindOf: several parts, the first kind in priority wins', () => {
  const p = (store) => ({ store, before: null, after: 'x' });
  assert.equal(kindOf([p('capri.expenses'), p('capri.bills')]), 'bills');
  assert.equal(kindOf([p('reminders'), p('capri.expenses')]), 'expenses');
  assert.equal(kindOf([p('reminders'), p('capri.routines'), p('capri.places')]), 'places');
  assert.equal(kindOf([p('capri.habits'), p('capri.lists')]), 'lists');
  assert.equal(kindOf([p('capri.calendar'), p('capri.lists')]), 'calendar');
  assert.equal(kindOf([p('capri.routines'), p('capri.habits')]), 'habits');
  assert.equal(kindOf([p('reminders'), p('capri.calendar')]), 'calendar');
});

test('kindOf: unknown store and empty give other', () => {
  assert.equal(kindOf([]), 'other');
  assert.equal(kindOf(), 'other');
  assert.equal(kindOf([{ store: 'capri.whatever', before: null, after: 'x' }]), 'other');
  assert.equal(kindOf([{ store: 'capri.whatever', before: null, after: 'x' }, { store: 'capri.lists', before: null, after: 'x' }]), 'lists');
});

test('STORE_IDS: the 8 stores in kind order', () => {
  assert.deepEqual(STORE_IDS, [
    'capri.expenses', 'capri.lists', 'capri.calendar', 'capri.bills', 'capri.habits', 'capri.places', 'capri.routines', 'reminders',
  ]);
});

test('UNDO_LANGS: the 9 languages', () => {
  assert.deepEqual(UNDO_LANGS, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
});

// ---------- her lines ----------

const KINDS = ['expenses', 'lists', 'calendar', 'bills', 'habits', 'places', 'routines', 'reminders', 'other'];

const checkLine = (s, label) => {
  assert.equal(typeof s, 'string', label);
  assert.ok(s.trim().length > 0, `${label} is not empty`);
  assert.ok(!s.includes('{') && !s.includes('}'), `${label} has no placeholder left: ${s}`);
};

test('undoneLine: a finished string in all 9 languages for every kind', () => {
  for (const lang of UNDO_LANGS) {
    for (const kind of KINDS) checkLine(undoneLine(lang, kind), `undoneLine ${lang} ${kind}`);
  }
});

test('undoneLine: names the kind in the language, generic for other', () => {
  assert.equal(undoneLine('es', 'expenses'), 'Listo, deshice lo último en tus gastos.');
  assert.equal(undoneLine('es', 'other'), 'Listo, deshice lo último.');
  assert.equal(undoneLine('en', 'lists'), 'Done, I undid the last change in your lists.');
  assert.equal(undoneLine('pt-BR', 'habits').includes('seus hábitos'), true);
  assert.equal(undoneLine('de', 'unknownKind'), 'Erledigt, ich habe die letzte Änderung rückgängig gemacht.');
});

test('nothingLine, changedLine, buttonLabel: non-empty in all 9 languages', () => {
  for (const lang of UNDO_LANGS) {
    checkLine(nothingLine(lang), `nothingLine ${lang}`);
    checkLine(changedLine(lang), `changedLine ${lang}`);
    checkLine(buttonLabel(lang), `buttonLabel ${lang}`);
  }
  assert.equal(nothingLine('es'), 'No tengo nada que deshacer.');
  assert.equal(changedLine('es'), 'Eso cambió después, no quiero pisar lo nuevo. Ábrelo y lo ajustas.');
  assert.equal(buttonLabel('es'), 'Deshacer');
  assert.equal(buttonLabel('en'), 'Undo');
  assert.equal(buttonLabel('fr'), 'Annuler');
  assert.equal(buttonLabel('pt'), 'Desfazer');
  assert.equal(buttonLabel('ru'), 'Отменить');
  assert.equal(buttonLabel('vi'), 'Hoàn tác');
  assert.equal(buttonLabel('ja'), '元に戻す');
  assert.equal(buttonLabel('de'), 'Rückgängig');
  assert.equal(buttonLabel('it'), 'Annulla');
});

test('finalLine: mail, call and message in all 9 languages', () => {
  for (const lang of UNDO_LANGS) {
    for (const kind of ['mail', 'call', 'message']) checkLine(finalLine(lang, kind), `finalLine ${lang} ${kind}`);
  }
  assert.equal(finalLine('es', 'mail'), 'Eso ya no se puede deshacer: el correo ya se envió.');
  assert.equal(finalLine('es', 'call'), 'Eso ya no se puede deshacer: la llamada ya se hizo.');
  assert.equal(finalLine('es', 'message'), 'Eso ya no se puede deshacer: el mensaje ya se envió.');
  assert.notEqual(finalLine('en', 'mail'), finalLine('en', 'call'));
});

test('lines: an unknown language falls back to English', () => {
  assert.equal(undoneLine('xx', 'lists'), undoneLine('en', 'lists'));
  assert.equal(nothingLine('xx'), nothingLine('en'));
  assert.equal(finalLine('xx', 'mail'), finalLine('en', 'mail'));
  assert.equal(changedLine('xx'), changedLine('en'));
  assert.equal(buttonLabel(undefined), 'Undo');
  assert.equal(nothingLine(null), 'I have nothing to undo.');
});

// ---------- the stack and the entry shape, together ----------

test('final entry works with the stack and with canRestore', () => {
  const s = createStack({ now: () => 0 });
  const call = s.push({ kind: 'call', final: true, parts: [{ store: 'capri.calendar', before: null, after: 'x' }] });
  assert.deepEqual(Object.keys(call).sort(), ['at', 'final', 'id', 'kind', 'parts']);
  assert.equal(call.final, true);
  assert.deepEqual(call.parts, []);
  assert.equal(s.top().kind, 'call');
  assert.equal(canRestore(s.top(), {}), 'ok');
  assert.equal(kindOf(s.pop().parts), 'other');
});

test('a diff pushed onto the stack round-trips through canRestore', () => {
  const s = createStack({ now: () => 0 });
  const before = { 'capri.lists': '[]', 'capri.expenses': '[]' };
  const after = { 'capri.lists': '[a]', 'capri.expenses': '[]' };
  const parts = diffParts(before, after);
  const entry = s.push({ kind: kindOf(parts), parts });
  assert.equal(entry.kind, 'lists');
  assert.equal(canRestore(entry, after), 'ok');
  assert.equal(canRestore(entry, { ...after, 'capri.lists': '[a,b]' }), 'changed');
});
