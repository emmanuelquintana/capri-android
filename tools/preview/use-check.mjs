// (1.18) Usa de verdad medicinas y diario en el navegador (node tools/preview/use-check.mjs): datos raros, guardar, reabrir.
// Sale con código 1 si algo falla. Cubre: stock negativo en medicinas (avisa), editar una entrada del diario a vacío (no la borra)
// y lo que otra parte escribió en el diario mientras la página estaba abierta (no se pisa).
import { open } from './page-lib.mjs';
let bad = 0;
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'MAL ', what); if (!ok) bad = 1; };

{ // medicinas
  const t = await open('meds.html'); const pg = t.pg;
  await pg.click('#add'); await pg.fill('#fName', 'Losartán'); await pg.fill('#fStock', '-5'); await pg.click('#formSave');
  check((await pg.evaluate(() => document.querySelector('#formWarn').textContent)).length > 0, 'stock negativo: avisa y no guarda');
  check(!(await pg.evaluate(() => localStorage.getItem('capri.meds'))), 'stock negativo: no se guardó nada');
  await pg.fill('#fStock', '20'); await pg.click('#formSave'); await pg.waitForTimeout(300); await t.reload();
  const meds = await pg.evaluate(() => JSON.parse(localStorage.getItem('capri.meds')).meds);
  check(meds.length === 1 && meds[0].stock === 20, 'medicina guardada y sigue al reabrir');
  check(t.errs.length === 0, 'sin errores en la página de medicinas'); await t.b.close();
}
{ // diario
  const t = await open('journal.html'); const pg = t.pg;
  const days = () => pg.evaluate(() => (JSON.parse(localStorage.getItem('capri.journal') || '{"entries":[]}').entries).map((e) => e.day));
  await pg.evaluate(async () => { const c = await import('./journal-core.js'); let b = c.emptyBook(); b = c.addEntry(b, { day: '2026-12-01', text: 'Primer día' }).book; localStorage.setItem('capri.journal', JSON.stringify(b)); });
  await t.reload();
  await pg.locator('.entryhead').first().click(); await pg.locator('button', { hasText: 'Editar' }).first().click();
  await pg.locator('textarea.edit').fill('   '); await pg.locator('button', { hasText: 'Guardar' }).last().click(); await pg.waitForTimeout(300);
  check((await days()).includes('2026-12-01'), 'editar una entrada a vacío no la borra');
  await pg.evaluate(async () => { const c = await import('./journal-core.js'); const b = JSON.parse(localStorage.getItem('capri.journal')); localStorage.setItem('capri.journal', JSON.stringify(c.addEntry(b, { day: '2026-12-03', text: 'POR VOZ' }).book)); });
  await pg.fill('#text', 'texto de hoy'); await pg.waitForTimeout(1500);
  const d = await days(); check(d.includes('2026-12-03') && d.includes('2026-12-01'), 'lo escrito por voz mientras la página estaba abierta sigue ahí');
  check(t.errs.length === 0, 'sin errores en el diario'); await t.b.close();
}

{ // ánimo: elegir una cara enciende «Guardar»
  const t = await open('mood.html'); const pg = t.pg;
  check(await pg.isDisabled('#save'), 'ánimo: sin cara elegida «Guardar» está apagado');
  await pg.locator('button', { hasText: 'muy bien' }).click();
  check(!(await pg.isDisabled('#save')), 'ánimo: al elegir una cara «Guardar» se enciende');
  await pg.click('#save'); await pg.waitForTimeout(200);
  check((await pg.evaluate(() => Object.keys(localStorage).some((k) => /mood/.test(k)))), 'ánimo: se guardó');
  check(t.errs.length === 0, 'sin errores en ánimo'); await t.b.close();
}
{ // hora de salir: minutos inválidos avisan (el navegador del teléfono no muestra el aviso nativo)
  const t = await open('leave.html'); const pg = t.pg;
  await pg.click('#add'); await pg.fill('#addName', 'Escuela'); await pg.fill('#addMin', '0'); await pg.click('#addSave'); await pg.waitForTimeout(150);
  check(/1 a 600/.test(await pg.evaluate(() => document.querySelector('#notice').textContent)), 'hora de salir: 0 minutos avisa el rango');
  await pg.fill('#addMin', '40'); await pg.click('#addSave'); await pg.waitForTimeout(150);
  check((await pg.evaluate(() => JSON.parse(localStorage.getItem('capri.leave')).places.length)) === 1, 'hora de salir: 40 minutos se guarda');
  check(t.errs.length === 0, 'sin errores en hora de salir'); await t.b.close();
}
{ // notas de clase: borrar una nota no borra otra, y se puede deshacer
  const t = await open('meetings.html'); const pg = t.pg;
  const names = () => pg.evaluate(() => JSON.parse(localStorage.getItem('capri.meetings') || '[]').map((n) => n.title));
  await pg.evaluate(() => { const mk = (i) => ({ id: 'n' + i, title: 'Nota ' + i, kind: 'class', at: Date.now() - i * 1000, seconds: 60, text: 'c', summary: 'r', todos: [] }); localStorage.setItem('capri.meetings', JSON.stringify([1, 2, 3].map(mk))); });
  await t.reload();
  const del = (i) => pg.locator('#rows button', { hasText: 'Borrar' }).nth(i);
  await del(0).click(); await del(1).click(); await pg.waitForTimeout(150);
  check((await names()).length === 3, 'notas: tocar «Borrar» en dos notas distintas no borra ninguna');
  await del(1).click(); await pg.waitForTimeout(150);
  check((await names()).length === 2, 'notas: el segundo toque en la misma nota la borra');
  await pg.locator('button', { hasText: 'Deshacer' }).click(); await pg.waitForTimeout(150);
  check((await names()).length === 3, 'notas: «Deshacer» la devuelve');
  check(t.errs.length === 0, 'sin errores en notas'); await t.b.close();
}
{ // dinero: lo que Capri guardó por voz con la página abierta no se pisa; borrar se deshace
  const t = await open('care.html'); const pg = t.pg;
  const goals = () => pg.evaluate(() => JSON.parse(localStorage.getItem('capri.care')).goals.map((g) => g.name));
  await pg.evaluate(() => localStorage.setItem('capri.care', JSON.stringify({ v: 1, goals: [], warr: [], subs: {} }))); await t.reload();
  await pg.evaluate(async () => { const c = await import('./care-core.js'); const r = c.addGoal(JSON.parse(localStorage.getItem('capri.care')), { name: 'Viaje', target: 500, cur: 'EUR', due: 0 }, Date.now()); localStorage.setItem('capri.care', JSON.stringify(r.book)); });
  await pg.click('#goalAdd'); const ins = pg.locator('#newGoal input'); await ins.nth(0).fill('Laptop'); await ins.nth(1).fill('900'); await pg.locator('#newGoal button', { hasText: 'Guardar' }).click(); await pg.waitForTimeout(200);
  const g = await goals(); check(g.includes('Viaje') && g.includes('Laptop'), 'dinero: la meta dicha por voz sigue después de guardar otra');
  await pg.locator('.item button', { hasText: 'Borrar' }).first().click(); await pg.locator('.item button', { hasText: 'Toca otra vez' }).first().click(); await pg.waitForTimeout(150);
  check((await goals()).length === 1, 'dinero: borrar una meta'); await pg.locator('button', { hasText: 'Deshacer' }).click(); await pg.waitForTimeout(150);
  check((await goals()).length === 2, 'dinero: «Deshacer» devuelve la meta');
  check(t.errs.length === 0, 'sin errores en dinero'); await t.b.close();
}
{ // automatizaciones: lo creado por voz con la página abierta sigue después de guardar
  const t = await open('automations.html'); const pg = t.pg;
  await pg.click('#add'); await pg.selectOption('#trig', 'headphones'); await pg.fill('#steps', 'uno'); await pg.click('#save'); await pg.waitForTimeout(150);
  await pg.evaluate(() => { const l = JSON.parse(localStorage.getItem('capri.automations') || '[]'); l.push({ id: 'avoz', when: { type: 'charger' }, then: { steps: ['x'] }, on: true, at: Date.now(), last: 0, lastDay: '', armed: true }); localStorage.setItem('capri.automations', JSON.stringify(l)); });
  await pg.click('#add'); await pg.selectOption('#trig', 'charger_off'); await pg.fill('#steps', 'dos'); await pg.click('#save'); await pg.waitForTimeout(150);
  check((await pg.evaluate(() => JSON.parse(localStorage.getItem('capri.automations')).length)) === 3, 'automatizaciones: la creada por voz sigue');
  check(t.errs.length === 0, 'sin errores en automatizaciones'); await t.b.close();
}
process.exit(bad);
