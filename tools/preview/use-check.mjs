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
process.exit(bad);
