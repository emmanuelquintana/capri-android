// Hábitos de punta a punta (auditoría 1.17): decir la frase, que se guarde de verdad, que siga ahí al reabrir la app, y que se pueda corregir o borrar.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
globalThis.window = { dev: { panel: { say() {} } } };
const { habits } = await import('../../app/src/main/assets/android/habits.js');
const open = () => habits({ lang: () => 'es' }); // «reabrir la app»: un módulo nuevo con el mismo almacenamiento
const book = () => JSON.parse(store['capri.habits']).habits;
const today = () => Object.values(book().find((h) => h.name === 'Agua').log)[0];

test('crear, anotar, reabrir, corregir y borrar un hábito', () => {
  let h = open();
  assert.match(h.ask('crea el hábito de meditar').line, /Meditar.*creado/);
  assert.match(h.ask('tomé un vaso de agua').line, /¿Lo creo\?/);
  assert.match(h.ask('sí').line, /Agua: 1\/8/);
  assert.match(h.ask('me tomé dos vasos de agua').line, /Agua: 3\/8/);
  h = open(); // reabrir
  assert.equal(today(), 3);
  assert.match(h.ask('cómo van mis hábitos').line, /Agua: 3\/8/);
  // corregir
  assert.match(h.ask('no tomé ese vaso de agua').line, /Deshice|quité/i);
  assert.equal(today(), 2);
  assert.match(h.ask('quita el último vaso de agua').line, /Deshice|quité/i);
  assert.equal(today(), 1);
  // borrar: «no» no borra, «sí» sí
  assert.match(h.ask('borra el hábito de meditar').line, /¿Borro/);
  assert.match(h.ask('no').line, /lo dejo/);
  assert.equal(book().length, 2);
  h.ask('borra el hábito de meditar');
  assert.match(h.ask('sí').line, /borré/);
  assert.deepEqual(open() && book().map((x) => x.name), ['Agua']);
});

test('«no hice ejercicio hoy» nunca cuenta como hecho', () => {
  const h = open();
  const before = JSON.stringify(book());
  assert.equal(h.ask('no hice ejercicio hoy'), null);
  assert.equal(h.ask('no medité'), null);
  assert.equal(JSON.stringify(book()), before);
});
