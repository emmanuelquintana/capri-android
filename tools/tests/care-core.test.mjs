// node --test tools/tests/   («Cuidar mi dinero», 1.18: garantías, suscripciones y metas de ahorro)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../../app/src/main/assets/android/care-core.js';

const now = new Date(2026, 11, 26, 12).getTime(); // 26 Dec 2026
const day = (y, m, d) => y * 10000 + m * 100 + d;

test('warranty: name and date in several languages', () => {
  const add = (t, l) => c.parseWarranty(t, l, now);
  assert.deepEqual(add('la garantía de la lavadora vence el 15 de marzo de 2028', 'es'), { kind: 'add', name: 'Lavadora', key: day(2028, 3, 15), doc: false });
  assert.deepEqual(add('guarda la garantía del celular hasta el 3/4/2027', 'es'), { kind: 'add', name: 'Celular', key: day(2027, 4, 3), doc: false });
  assert.deepEqual(add('mi pasaporte vence el 3 de mayo', 'es'), { kind: 'add', name: 'Pasaporte', key: day(2027, 5, 3), doc: true });
  assert.deepEqual(add('the washer warranty expires on March 15, 2028', 'en'), { kind: 'add', name: 'Washer', key: day(2028, 3, 15), doc: false });
  assert.deepEqual(add('la garantie du lave-linge expire le 15 mars 2028', 'fr'), { kind: 'add', name: 'Lave-linge', key: day(2028, 3, 15), doc: false });
  assert.deepEqual(add('die Garantie der Waschmaschine läuft am 15. März 2028 ab', 'de'), { kind: 'add', name: 'Waschmaschine', key: day(2028, 3, 15), doc: false });
  assert.deepEqual(add('la garanzia del frigo scade il 2 giugno 2027', 'it'), { kind: 'add', name: 'Frigo', key: day(2027, 6, 2), doc: false });
  assert.deepEqual(add('гарантия на телефон истекает 15 марта 2028', 'ru'), { kind: 'add', name: 'Телефон', key: day(2028, 3, 15), doc: false });
  assert.deepEqual(add('洗濯機の保証は2028年3月15日まで', 'ja'), { kind: 'add', name: '洗濯機', key: day(2028, 3, 15), doc: false });
  assert.deepEqual(add('bảo hành máy giặt hết hạn ngày 15 tháng 3 năm 2028', 'vi'), { kind: 'add', name: 'Máy giặt', key: day(2028, 3, 15), doc: false });
});
test('warranty: how long it lasts, missing date, list, remove, and things that are not about papers', () => {
  assert.deepEqual(c.parseWarranty('la garantía de la tele dura 2 años', 'es', now), { kind: 'add', name: 'Tele', key: day(2028, 12, 26), doc: false });
  assert.deepEqual(c.parseWarranty('guarda la garantía del celular', 'es', now), { kind: 'needDate', name: 'Celular' });
  assert.deepEqual(c.parseWarranty('qué garantías tengo', 'es', now), { kind: 'list', soon: false });
  assert.deepEqual(c.parseWarranty('qué vence pronto', 'es', now), { kind: 'list', soon: true });
  assert.deepEqual(c.parseWarranty('borra la garantía de la lavadora', 'es', now), { kind: 'remove', name: 'Lavadora' });
  for (const s of ['qué hora es', 'pon música', 'ahorré 200', 'el contrato vence']) assert.equal(c.parseWarranty(s, 'es', now), null, s);
});
test('dates: no year means the next one coming; bad days are refused', () => {
  assert.equal(c.dateIn('2 de febrero', 'es', now).key, day(2027, 2, 2));
  assert.equal(c.dateIn('31 de febrero de 2028', 'es', now), null);
  assert.equal(c.dateIn('5/3/2029', 'en', now).key, day(2029, 5, 3)); // English reads the month first
  assert.equal(c.dateIn('5/3/2029', 'es', now).key, day(2029, 3, 5));
  assert.equal(c.addMonths(day(2026, 1, 31), 1), day(2026, 2, 28));
});

test('goals: add, save, take, progress, list, remove', () => {
  const g = (t, l = 'es') => c.parseGoal(t, l, now, 'MXN');
  assert.deepEqual(g('quiero juntar 3000 para marzo'), { kind: 'add', target: 3000, name: 'Ahorro', due: day(2027, 3, 31), cur: 'MXN' });
  assert.deepEqual(g('quiero ahorrar 5000 pesos para mi viaje en diciembre'), { kind: 'add', target: 5000, name: 'Viaje', due: day(2026, 12, 31), cur: 'MXN' });
  assert.deepEqual(g('I want to save 3000 for March', 'en'), { kind: 'add', target: 3000, name: 'Savings', due: day(2027, 3, 31), cur: 'MXN' });
  assert.deepEqual(g('ich will 3000 bis März sparen', 'de'), { kind: 'add', target: 3000, name: 'Sparziel', due: day(2027, 3, 31), cur: 'MXN' });
  assert.deepEqual(g('ahorré 200'), { kind: 'save', amount: 200, name: '' });
  assert.deepEqual(g('ahorré 200 para la laptop'), { kind: 'save', amount: 200, name: 'Laptop' });
  assert.deepEqual(g('saqué 100 de mi meta'), { kind: 'take', amount: 100, name: '' });
  assert.deepEqual(g('cómo va mi meta de la laptop'), { kind: 'progress', name: 'Laptop' });
  assert.deepEqual(g('mis metas'), { kind: 'list' });
  assert.deepEqual(g('borra mi meta de la laptop'), { kind: 'remove', name: 'Laptop' });
  // a spent or placed thing is never a goal
  for (const s of ['gasté 200 en comida', 'guardé el pasaporte en el cajón', 'qué hora es']) assert.equal(g(s), null, s);
});

test('goal math: weekly share, done, taking out', () => {
  let b = c.emptyBook();
  const made = c.addGoal(b, { name: 'Laptop', target: 3000, cur: 'MXN', due: day(2027, 3, 31) }, now);
  b = made.book;
  const id = made.item.id;
  const p0 = c.goalPlan(b.goals[0], now);
  assert.equal(p0.weeks, 14); // 95 days
  assert.equal(p0.weekly, Math.ceil(3000 / 14));
  b = c.moveGoal(b, id, 1000, now).book;
  assert.equal(c.goalPlan(b.goals[0], now).pct, 33);
  const done = c.moveGoal(b, id, 2500, now);
  assert.equal(done.justDone, true);
  assert.equal(done.item.saved, 3500);
  assert.equal(c.moveGoal(done.book, id, -9999, now).item.saved, 0); // never below zero
  assert.equal(c.moveGoal(done.book, id, -9999, now).item.doneAt, 0);
  assert.equal(c.openGoals(done.book).length, 0);
});

test('the stored book is cleaned, never trusted', () => {
  const b = c.readBook(JSON.stringify({ v: 1, goals: [{ id: 'a1', name: 'x', target: -5 }, { id: 'a2', name: 'Casa', target: 10, saved: 'x', cur: 'MXN' }], warr: [{ id: 'w', name: 'Tele', exp: 99 }, { id: 'w2', name: 'Tele', exp: 20280101 }], subs: { netflix: { state: 'stop' }, bad: { state: 'x' }, '../x': { state: 'keep' } } }));
  assert.equal(b.goals.length, 1);
  assert.equal(b.goals[0].saved, 0);
  assert.equal(b.warr.length, 1);
  assert.deepEqual(Object.keys(b.subs), ['netflix']);
  assert.deepEqual(c.readBook('{nope'), c.emptyBook());
});

test('subscriptions: a monthly charge with a name is found; one-offs and stopped ones are not', () => {
  const D = 86400000;
  const mk = (n, a, ago, c_ = 'MXN') => ({ id: n + ago, t: now - ago * D, a, c: c_, k: 'fun', n });
  const items = [
    mk('Netflix', 199, 95), mk('Netflix', 199, 64), mk('Netflix', 199, 33), mk('Netflix', 199, 2),
    mk('Taquería', 120, 40), mk('Taquería', 90, 10),               // not regular
    mk('Gym', 500, 300), mk('Gym', 500, 270), mk('Gym', 500, 240), // stopped months ago
    mk('Dropbox', 1900, 360), mk('Dropbox', 1900, 0),              // yearly
  ];
  const bills = [{ id: 'b1', name: 'Spotify', amount: 129, cur: 'MXN', cat: 'fun', rep: { k: 'month', d: 5 }, paused: false }];
  const list = c.detectSubs(items, bills, { dropbox: { state: 'keep', t: 1 } }, now);
  assert.deepEqual(list.map((s) => s.key), ['dropbox', 'netflix', 'spotify'].sort((a, b) => c.yearly(list.find((s) => s.key === b)) - c.yearly(list.find((s) => s.key === a))));
  const net = list.find((s) => s.key === 'netflix');
  assert.equal(net.every, 'month');
  assert.equal(net.n, 4);
  assert.equal(c.yearly(net), 2388);
  assert.equal(list.find((s) => s.key === 'dropbox').every, 'year');
  assert.equal(list.find((s) => s.key === 'spotify').known, true);
  assert.equal(c.nextToAsk(list, {}, now).key, 'netflix'); // dropbox is answered, spotify has no history yet
  assert.equal(c.nextToAsk(list, { netflix: now - 3 * D }, now), null); // asked this week: not again
});

test('subs: what you say', () => {
  assert.deepEqual(c.parseSubs('qué suscripciones tengo', 'es'), { kind: 'list' });
  assert.deepEqual(c.parseSubs('what subscriptions do I have', 'en'), { kind: 'list' });
  assert.deepEqual(c.parseSubs('ya no uso Netflix', 'es'), { kind: 'stop', name: 'Netflix' });
  assert.deepEqual(c.parseSubs('sigo usando Spotify', 'es'), { kind: 'keep', name: 'Spotify' });
  assert.deepEqual(c.parseSubs('cancelé Netflix', 'es'), { kind: 'cancelled', name: 'Netflix' });
  assert.equal(c.parseSubs('qué hora es', 'es'), null);
});

test('every language has every line (nothing falls to English by accident)', () => {
  const keys = Object.keys(c.T.en);
  for (const l of c.LANGS) assert.deepEqual(Object.keys(c.T[l]).filter((k) => !keys.includes(k)).concat(keys.filter((k) => !(k in c.T[l]))), [], l);
});

test('photo: «agrega la foto a la garantía de…» in every language', () => {
  assert.equal(c.parsePhoto('agrega la foto a la garantía de la lavadora', 'es'), 'Lavadora');
  assert.equal(c.parsePhoto('add the photo to the washer warranty', 'en'), 'Washer');
  assert.equal(c.parsePhoto('ajoute la photo à la garantie du lave-linge', 'fr'), 'Lave-linge');
  assert.equal(c.parsePhoto('洗濯機の保証に写真を追加して', 'ja'), '洗濯機');
  assert.equal(c.parsePhoto('qué hora es', 'es'), null);
  assert.equal(c.mentionsWarranty('esta es la garantía de la tele', 'es'), true);
  assert.equal(c.mentionsWarranty('mi ticket del súper', 'es'), false);
});
