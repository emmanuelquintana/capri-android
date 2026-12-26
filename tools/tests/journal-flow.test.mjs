// Diario por voz (1.18): the runtime (journal.js) with a fake store: voice lines, the 90 s listening window, crisis, the page opener.
import test from 'node:test';
import assert from 'node:assert/strict';
import { journal, loadBook, LISTEN_MS } from '../../app/src/main/assets/android/journal.js';
import { entryOn, dayKey } from '../../app/src/main/assets/android/journal-core.js';

function setup(start = new Date(2026, 11, 26, 10, 0).getTime()) {
  let mem = null;
  const store = { get: () => mem, set: (s) => { mem = s; } };
  const clock = { now: start };
  let opened = 0;
  const j = journal({ lang: () => 'es', store, clock: () => clock.now, openPage: () => { opened++; } });
  return { j, store, clock, opened: () => opened, book: () => loadBook(store) };
}

test('«querido diario, hoy…» saves today as private text', () => {
  const { j, book, clock } = setup();
  const r = j.ask('querido diario, hoy me fue bien');
  assert.equal(r.private, true);
  assert.equal(r.line, 'Anotado en tu diario.');
  assert.equal(entryOn(book(), dayKey(clock.now)).text, 'hoy me fue bien');
});

test('a second voice line the same day is added, not replaced', () => {
  const { j, book } = setup();
  j.ask('anota en mi diario que salí a caminar');
  j.ask('escribe en mi diario que comí rico');
  assert.equal(book().entries[0].text, 'salí a caminar\ncomí rico', 'the link word «que» is not kept');
});

test('bare «querido diario» waits, saves what comes next, and «listo» ends it', () => {
  const { j, book, clock } = setup();
  assert.equal(j.pendingAsk('algo'), null, 'nothing waiting: nothing to take');
  assert.equal(j.ask('querido diario').line, 'Te escucho, cuéntame.');
  assert.equal(j.waiting(), true);
  assert.equal(j.pendingAsk('hoy fue un día largo').line, 'Anotado en tu diario.');
  assert.equal(j.pendingAsk('y luego llovió').line, 'Anotado en tu diario.');
  assert.equal(j.pendingAsk('listo').line, 'Listo, queda anotado.');
  assert.equal(j.waiting(), false);
  assert.equal(j.pendingAsk('otra cosa'), null);
  assert.match(entryOn(book(), dayKey(clock.now)).text, /hoy fue un día largo\ny luego llovió/);
});

test('«cancela» drops the wait without writing; an empty «listo» says so', () => {
  const { j, book, clock } = setup();
  j.ask('querido diario');
  assert.equal(j.pendingAsk('cancela').line, 'Vale, lo olvido.');
  assert.equal(j.pendingAsk('hola'), null);
  assert.equal(entryOn(book(), dayKey(clock.now)), null);
  j.ask('querido diario');
  assert.equal(j.pendingAsk('listo').line, 'Vale, lo dejamos para otra vez.');
});

test('the listening window closes after 90 s', () => {
  const { j, clock } = setup();
  j.ask('querido diario');
  clock.now += LISTEN_MS + 1;
  assert.equal(j.waiting(), false);
  assert.equal(j.pendingAsk('hola'), null);
});

test('a crisis line is saved exactly as written and answered with care, nothing else is kept', () => {
  const { j, book, clock } = setup();
  const r = j.ask('querido diario, ya no quiero vivir');
  assert.equal(r.care, true);
  assert.equal(r.face, 'aside');
  assert.equal(r.private, true);
  assert.equal(entryOn(book(), dayKey(clock.now)).text, 'ya no quiero vivir');
  assert.equal(Object.keys(book()).sort().join(','), 'entries,v');
  assert.equal(j.careUrl(), 'https://findahelpline.com');
});

test('«mi diario» opens the page; «qué escribí ayer» reads yesterday back or says there is none', () => {
  const { j, opened, clock } = setup();
  assert.equal(j.ask('mi diario').line, 'Abro tu diario.');
  assert.equal(opened(), 1);
  assert.equal(j.ask('qué escribí ayer').line, 'Ese día no escribiste nada en tu diario.');
  j.ask('querido diario, ayer fue lindo');
  clock.now += 24 * 3600 * 1000;
  assert.equal(j.ask('lee mi diario de ayer').line, 'Ayer escribiste: «ayer fue lindo»');
});

test('an empty or foreign sentence is none of hers', () => {
  const { j } = setup();
  assert.equal(j.ask(''), null);
  assert.equal(j.ask('tomé un vaso de agua'), null);
  assert.equal(j.ask('me siento cansada'), null);
});

test('a full day gives the limit line and keeps the text', () => {
  const { j, book, clock } = setup();
  j.ask(`querido diario, ${'a'.repeat(2990)}`);
  const r = j.ask(`querido diario, ${'b'.repeat(100)}`);
  assert.equal(r.line, 'Ese día ya está lleno. Puedes seguir mañana o editarlo en la página.');
  assert.equal(entryOn(book(), dayKey(clock.now)).text.length, 3000);
});

test('a page open without a bridge still answers', () => {
  const j = journal({ lang: () => 'de', store: { get: () => null, set() {} }, openPage: () => { throw new Error('no bridge'); } });
  assert.equal(j.ask('mein Tagebuch').line, 'Ich öffne dein Tagebuch.');
});
