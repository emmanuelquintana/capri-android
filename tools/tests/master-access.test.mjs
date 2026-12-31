// «Acceso maestro» (1.18 betas): everything that opens with days or progress is open in a beta, and only there; nothing is saved.
import test from 'node:test';
import assert from 'node:assert/strict';

const setWin = (w) => { globalThis.window = w; globalThis.localStorage = w.__ls || { getItem: () => null }; };
const M = await import('../../app/src/main/assets/android/master.js');

test('sin puente de beta: reglas públicas', () => {
  setWin({});
  assert.equal(M.masterAccess(), false);
  assert.equal(M.unlockDays(12), 12);
});

test('con el puente de la app diciendo beta: todo abierto, sin tocar los días reales', () => {
  setWin({ CapriPage: { beta: () => true } });
  assert.equal(M.masterAccess(), true);
  assert.ok(M.unlockDays(0) >= 365 * 100, 'los días para abrir cosas son muchos');
  setWin({ CapriNative: { beta: () => true } });
  assert.equal(M.masterAccess(), true);
  setWin({ CapriCloset: { beta: () => true } });
  assert.equal(M.masterAccess(), true);
});

test('la versión pública dice que no: nada se abre de más', () => {
  setWin({ CapriPage: { beta: () => false }, CapriNative: { beta: () => false } });
  assert.equal(M.masterAccess(), false);
  assert.equal(M.unlockDays(30), 30);
});

test('una página no puede encenderlo sola en el teléfono (solo la bandera de la PC cuenta, y solo en la PC)', () => {
  setWin({ __ls: { getItem: () => '1' } });
  assert.equal(M.masterAccess(), false, 'sin Tauri la bandera guardada no vale');
  setWin({ __TAURI__: {}, __ls: { getItem: (k) => (k === 'capri.beta' ? '1' : null) } });
  assert.equal(M.masterAccess(), true);
  setWin({ __TAURI__: {}, __ls: { getItem: () => null } });
  assert.equal(M.masterAccess(), false);
});

test('el cuarto y el vestuario usan el acceso maestro y no guardan lo abierto', async () => {
  const fs = await import('node:fs');
  const room = fs.readFileSync(new URL('../../app/src/main/assets/android/room-page.js', import.meta.url), 'utf8');
  assert.match(room, /unlockDays\(d\)/);
  assert.equal((room.match(/unlockDays\(d\)/g) || []).length, 4, 'ver, elegir, poner pieza y poner vista');
  const w = fs.readFileSync(new URL('../../app/src/main/assets/android/wardrobe.js', import.meta.url), 'utf8');
  assert.match(w, /const now = realUnlocked\(\);/, 'lo que se guarda es solo lo que de verdad se abrió');
  assert.match(w, /masterAccess\(\)/);
});
