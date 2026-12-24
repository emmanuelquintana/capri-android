// Recordatorios de punta a punta (auditoría 1.17): la frase se entiende, se guarda en los ajustes, sigue ahí al reabrir, se corrige y se borra.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.setInterval = () => 0; // el reloj de la app no corre en la prueba
globalThis.window = { dev: {} };
const { parseReminder, Reminders } = await import('../../app/src/main/assets/capri/src/renderer/js/reminders.js');
const NOW = new Date(2026, 11, 23, 10, 0, 0).getTime(); // miércoles 23 de diciembre, 10:00
const at = (r) => new Date(r.at);

test('frases reales: cuándo y qué', () => {
  const t = (s) => parseReminder(s, NOW);
  assert.equal(t('recuérdame en 10 minutos sacar la pizza').at - NOW, 10 * 60000);
  assert.equal(t('recuérdame en 10 minutos sacar la pizza').text, 'sacar la pizza');
  assert.equal(t('recuérdame en media hora llamar a mamá').at - NOW, 30 * 60000);
  assert.equal(t('remind me in 5 minutes to call mom').text, 'call mom');
  assert.equal(at(t('recuérdame mañana a las 8 llamar al dentista')).getDate(), 24);
  assert.equal(at(t('recuérdame mañana a las 8 llamar al dentista')).getHours(), 8);
  assert.equal(t('recuérdame llamar a Ana').at, null); // sin hora: ella pregunta cuándo
  assert.equal(t('recuérdame en 2 días entregar la tarea').at - NOW, 2 * 86400000);
});

test('«el viernes a las 3» es ese viernes y una sola vez; «todos los viernes» se repite', () => {
  const one = parseReminder('recuérdame el viernes a las 3 la junta', NOW);
  assert.equal(at(one).getDay(), 5);
  assert.equal(at(one).getDate(), 25);
  assert.equal(one.text, 'la junta');
  assert.equal(one.rep, undefined);
  const many = parseReminder('recuérdame todos los viernes a las 5 sacar la basura', NOW);
  assert.deepEqual(many.rep.days, [5]);
  assert.equal(many.text, 'sacar la basura'); // sin «todos los» pegado
  assert.equal(parseReminder('recuérdame los lunes y jueves a las 8 el gym', NOW).text, 'el gym');
  assert.equal(parseReminder('remind me every friday at 5 to take out trash', NOW).text, 'take out trash');
});

test('guardar, reabrir, corregir, posponer, terminar y borrar', () => {
  const saved = [];
  const host = { setConfig: (c) => saved.push(JSON.parse(JSON.stringify(c.reminders))) };
  let r = new Reminders({ host, list: [] });
  const p = parseReminder('recuérdame en 10 minutos sacar la pizza', NOW);
  const a = r.add(p.at, p.text);
  assert.equal(saved.at(-1).length, 1);
  // reabrir la app: la lista guardada vuelve
  r = new Reminders({ host, list: saved.at(-1) });
  assert.equal(r.upcoming.length, 1);
  assert.equal(r.upcoming[0].text, 'sacar la pizza');
  // corregir la hora
  r.edit(a.id, { at: NOW + 3600000 });
  assert.equal(saved.at(-1)[0].at, NOW + 3600000);
  // posponer
  const before = Date.now();
  r.snooze(a.id, 5 * 60000);
  assert.ok(saved.at(-1)[0].at >= before + 5 * 60000 - 50);
  // «ya lo hice» en uno que no se repite: se va
  r.done(a.id);
  assert.equal(saved.at(-1).length, 0);
  // borrar
  const b = r.add(NOW + 60000, 'otro');
  assert.equal(r.upcoming.length, 1);
  r.remove(b.id);
  assert.equal(saved.at(-1).length, 0);
});

test('uno que se repite sigue ahí al terminar: pasa a la siguiente vez', () => {
  const saved = [];
  const host = { setConfig: (c) => saved.push(JSON.parse(JSON.stringify(c.reminders))) };
  const r = new Reminders({ host, list: [] });
  const p = parseReminder('recuérdame todos los días a las 8 tomar mi pastilla', NOW);
  assert.equal(p.rep.k, 'day');
  const x = r.add(p.at, p.text, { rep: p.rep });
  r.done(x.id);
  assert.equal(saved.at(-1).length, 1);
  assert.ok(saved.at(-1)[0].at > Date.now());
});
