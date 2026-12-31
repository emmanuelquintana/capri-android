import test from 'node:test';
import assert from 'node:assert/strict';
import { whenOf } from '../../app/src/main/assets/android/file-when-core.js';

const NOW = new Date(2026, 11, 23, 12).getTime(); // 23 Dec 2026, a Wednesday
const day = (s) => new Date(s * 1000).toISOString().slice(0, 10);
test('months', () => {
  const w = whenOf('encuentra el pdf de la factura de octubre', NOW);
  assert.equal(new Date(w.since * 1000).getMonth(), 9); assert.equal(new Date(w.since * 1000).getFullYear(), 2026);
  assert.ok(!/octubre/.test(w.rest));
  const f = whenOf('find the invoice from march', NOW); assert.equal(new Date(f.since * 1000).getFullYear(), 2026); assert.equal(new Date(f.since * 1000).getMonth(), 2);
  assert.equal(new Date(whenOf('el contrato de febrero de 2025', NOW).since * 1000).getFullYear(), 2025);
});
test('a month still to come is last year', () => {
  assert.equal(new Date(whenOf('mi informe de diciembre', new Date(2026, 5, 1).getTime()).since * 1000).getFullYear(), 2025);
});
test('spans', () => {
  assert.equal(whenOf('lo de ayer', NOW).until - whenOf('lo de ayer', NOW).since, 86400);
  const wk = whenOf('los archivos de esta semana', NOW); assert.equal(new Date(wk.since * 1000).getDay(), 1);
  const lm = whenOf('last month invoices', NOW); assert.equal(new Date(lm.since * 1000).getMonth(), 10);
});
test('newest and nothing', () => {
  assert.equal(whenOf('abre el último pdf', NOW).newest, true);
  assert.equal(whenOf('the most recent download', NOW).newest, true);
  const none = whenOf('factura luz', NOW); assert.equal(none.since, null); assert.equal(none.newest, false); assert.equal(none.rest, 'factura luz');
  void day;
});
