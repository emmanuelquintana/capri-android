// Diario por voz (1.18): the book (journal-core.js): one entry per day, limits, damaged data, search, months, export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readBook, emptyBook, addEntry, saveDay, editEntry, deleteEntry, entryOn, search, byMonth, summary, exportText, nearLimit, shiftDay, cleanText, MAX_CHARS, MAX_ENTRIES } from '../../app/src/main/assets/android/journal-core.js';

const at = (y, m, d, hh = 9) => new Date(y, m - 1, d, hh, 0).getTime();

test('constants', () => {
  assert.equal(MAX_CHARS, 3000);
  assert.equal(MAX_ENTRIES, 2000);
  assert.deepEqual(emptyBook(), { v: 1, entries: [] });
});

test('readBook tolerates anything and never throws', () => {
  assert.deepEqual(readBook('{roto'), emptyBook());
  assert.deepEqual(readBook(null), emptyBook());
  assert.deepEqual(readBook({ entries: 'no' }), emptyBook());
  const b = readBook({ entries: [
    { id: 'a', day: '2026-03-01', at: at(2026, 3, 1), text: 'hola' },
    { id: 'b', day: '2026-3-2', at: 1, text: 'fecha mala' },
    { id: 'c', day: '2026-03-03', at: 1, text: '   ' },
    { id: '', day: '2026-03-04', at: 1, text: 'sin id' },
    null,
    { id: 'a', day: '2026-03-05', at: 1, text: 'repetido' },
    { id: 'd', day: '2026-03-06', at: 'x', text: 'ok', edited: 'si' },
  ] });
  assert.deepEqual(b.entries.map((e) => e.id), ['a', 'd']);
  assert.equal(b.entries[1].at, 0);
  assert.equal(b.entries[1].edited, undefined);
});

test('readBook merges a day kept twice, in time order', () => {
  const b = readBook({ entries: [
    { id: 'x1', day: '2026-03-01', at: 200, text: 'segundo' },
    { id: 'x0', day: '2026-03-01', at: 100, text: 'primero' },
  ] });
  assert.equal(b.entries.length, 1);
  assert.equal(b.entries[0].text, 'primero\nsegundo');
  assert.equal(b.entries[0].at, 200);
});

test('readBook keeps the newest days when there are too many', () => {
  const many = Array.from({ length: MAX_ENTRIES + 5 }, (_, i) => ({ id: `e${i}`, day: shiftDay('2020-01-01', i), at: i + 1, text: `d${i}` }));
  const b = readBook({ entries: many });
  assert.equal(b.entries.length, MAX_ENTRIES);
  assert.equal(b.entries[0].day, shiftDay('2020-01-01', 5));
});

test('addEntry creates today and appends to the same day', () => {
  let b = emptyBook();
  const r1 = addEntry(b, { day: '2026-12-26', text: '  hoy me fue bien  ', at: at(2026, 12, 26) });
  assert.equal(r1.book.entries.length, 1);
  assert.equal(r1.book.entries[0].text, 'hoy me fue bien');
  assert.equal(r1.dropped, null);
  const r2 = addEntry(r1.book, { day: '2026-12-26', text: 'y el café estuvo rico', at: at(2026, 12, 26, 18) });
  assert.equal(r2.book.entries.length, 1);
  assert.equal(r2.book.entries[0].text, 'hoy me fue bien\ny el café estuvo rico');
  assert.equal(r1.book.entries[0].text, 'hoy me fue bien', 'the input is never changed');
});

test('addEntry ignores empty text and bad days', () => {
  const b = emptyBook();
  assert.equal(addEntry(b, { day: '2026-12-26', text: '   ' }).book, b);
  assert.equal(addEntry(b, { day: 'ayer', text: 'hola' }).book, b);
});

test('addEntry stops at 3,000 characters a day and says it is full', () => {
  let b = addEntry(emptyBook(), { day: '2026-12-26', text: 'a'.repeat(2990) }).book;
  const r = addEntry(b, { day: '2026-12-26', text: 'b'.repeat(50) });
  assert.equal(entryOn(r.book, '2026-12-26').text.length, MAX_CHARS);
  assert.equal(r.full, true);
  const again = addEntry(r.book, { day: '2026-12-26', text: 'c' });
  assert.equal(again.full, true);
  assert.equal(again.book, r.book);
});

test('a new day past 2,000 drops the oldest day and tells which one', () => {
  let b = readBook({ entries: Array.from({ length: MAX_ENTRIES }, (_, i) => ({ id: `e${i}`, day: shiftDay('2020-01-01', i), at: i + 1, text: 'x' })) });
  const r = addEntry(b, { day: '2030-01-01', text: 'nuevo' });
  assert.equal(r.book.entries.length, MAX_ENTRIES);
  assert.equal(r.dropped, shiftDay('2020-01-01', 0));
  assert.equal(entryOn(r.book, shiftDay('2020-01-01', 0)), null);
  assert.equal(entryOn(r.book, '2030-01-01').text, 'nuevo');
});

test('nearLimit warns 50 days before the limit', () => {
  const near = readBook({ entries: Array.from({ length: MAX_ENTRIES - 50 }, (_, i) => ({ id: `e${i}`, day: shiftDay('2020-01-01', i), at: i + 1, text: 'x' })) });
  assert.equal(nearLimit(near), true);
  assert.equal(nearLimit(emptyBook()), false);
});

test('saveDay sets the text as written, marks edits, and empty text removes the day', () => {
  let b = saveDay(emptyBook(), '2026-12-26', 'primer borrador', at(2026, 12, 26));
  assert.equal(entryOn(b, '2026-12-26').text, 'primer borrador');
  assert.equal(entryOn(b, '2026-12-26').edited, undefined);
  const same = saveDay(b, '2026-12-26', 'primer borrador');
  assert.equal(same, b);
  b = saveDay(b, '2026-12-26', 'versión final');
  assert.equal(entryOn(b, '2026-12-26').text, 'versión final');
  assert.equal(entryOn(b, '2026-12-26').edited, true);
  b = saveDay(b, '2026-12-26', '   ');
  assert.equal(entryOn(b, '2026-12-26'), null);
  assert.equal(saveDay(b, 'mal', 'x'), b);
});

test('editEntry and deleteEntry work by id and never change the input', () => {
  const b = addEntry(emptyBook(), { day: '2026-12-20', text: 'uno' }).book;
  const id = b.entries[0].id;
  const e = editEntry(b, id, 'dos', at(2026, 12, 21));
  assert.equal(e.entries[0].text, 'dos');
  assert.equal(e.entries[0].edited, true);
  assert.equal(b.entries[0].text, 'uno');
  assert.equal(editEntry(b, 'nope', 'x'), b);
  assert.equal(editEntry(b, id, '  ').entries.length, 0);
  assert.equal(deleteEntry(b, id).entries.length, 0);
  assert.equal(deleteEntry(b, 'nope').entries.length, 1);
});

test('search is accent-blind, case-blind and newest first', () => {
  let b = emptyBook();
  b = addEntry(b, { day: '2026-01-10', text: 'Fui al MÉDICO hoy' }).book;
  b = addEntry(b, { day: '2026-02-11', text: 'nada que ver' }).book;
  b = addEntry(b, { day: '2026-03-12', text: 'medico otra vez' }).book;
  assert.deepEqual(search(b, 'medico').map((e) => e.day), ['2026-03-12', '2026-01-10']);
  assert.deepEqual(search(b, '  '), []);
  assert.deepEqual(search(b, 'zzz'), []);
});

test('byMonth groups newest month first, days newest first', () => {
  let b = emptyBook();
  for (const d of ['2026-01-02', '2026-03-01', '2026-03-09', '2025-12-30']) b = addEntry(b, { day: d, text: d }).book;
  const g = byMonth(b);
  assert.deepEqual(g.map((x) => x.month), ['2026-03', '2026-01', '2025-12']);
  assert.deepEqual(g[0].entries.map((e) => e.day), ['2026-03-09', '2026-03-01']);
});

test('summary counts days and today, and exportText is newest first', () => {
  const now = new Date(2026, 11, 26, 12).getTime();
  let b = addEntry(emptyBook(), { day: '2026-12-26', text: 'hoy' }).book;
  b = addEntry(b, { day: '2026-12-01', text: 'antes' }).book;
  const s = summary(b, now);
  assert.equal(s.days, 2);
  assert.equal(s.hasToday, true);
  assert.equal(s.todayChars, 3);
  assert.equal(s.oldest, '2026-12-01');
  assert.equal(exportText(b), '2026-12-26\nhoy\n\n2026-12-01\nantes');
  assert.equal(summary(emptyBook(), now).hasToday, false);
});

test('cleanText drops control characters and caps the length', () => {
  assert.equal(cleanText('a\u0007b\r\nc'), 'ab\nc');
  assert.equal(cleanText('x'.repeat(4000)).length, MAX_CHARS);
  assert.equal(cleanText(undefined), '');
});

test('shiftDay crosses month and year ends', () => {
  assert.equal(shiftDay('2026-01-01', -1), '2025-12-31');
  assert.equal(shiftDay('2026-02-28', 1), '2026-03-01');
});
