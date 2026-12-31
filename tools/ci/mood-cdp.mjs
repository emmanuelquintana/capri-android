// Drives «Tu ánimo» inside the real app (debug build, emulator) through the WebView's DevTools socket, with real input events:
// picking a face turns «Guardar» on, saving keeps the day, deleting it (two taps) shows «Deshacer», and «Deshacer» brings it back.
// Usage: node tools/ci/mood-cdp.mjs <port>
const port = process.argv[2] || '9222';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list = [];
for (let i = 0; i < 20; i++) {
  try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some((t) => /mood\.html/.test(t.url))) break; } catch { /* not yet */ }
  await sleep(1000);
}
const tab = list.find((t) => /mood\.html/.test(t.url));
if (!tab) { console.log('MOOD FAIL: the mood page is not a DevTools target', JSON.stringify(list.map((t) => t.url))); process.exit(2); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { error: r.result.exceptionDetails.text }; return r.result?.result?.value; };
let bad = 0;
const check = (name, ok, extra = '') => { console.log(`MOOD ${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) bad++; };
// a real tap (touch events) in the middle of the element, scrolled into view first
const tap = async (sel) => {
  const p = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  if (!p || p.error) return false;
  await sleep(250);
  const q = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q.x, y: q.y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(450);
  return true;
};
await send('Runtime.enable'); await send('Page.enable');
await sleep(1500);
const todayText = () => ev(`document.querySelector('#todayCount').textContent`);
const t0 = await todayText();
console.log('MOOD today at start:', JSON.stringify(t0));
check('«Guardar» starts off (no face picked)', (await ev(`document.querySelector('#save').disabled`)) === true);
check('tap a face', await tap('#faces button[data-score="4"]'));
check('«Guardar» turns ON after tapping a face', (await ev(`document.querySelector('#save').disabled`)) === false);
check('the face shows as chosen', (await ev(`document.querySelector('#faces button[data-score="4"]').getAttribute('aria-pressed')`)) === 'true');
check('tap Guardar', await tap('#save'));
const t1 = await todayText();
check('the day was saved (today\'s counter changed)', t1 !== t0, JSON.stringify(t1));
check('its entry shows under the calendar', (await ev(`document.querySelectorAll('#dayBox .entry').length`)) >= 1);
check('«Guardar» is off again', (await ev(`document.querySelector('#save').disabled`)) === true);
const sh1 = await send('Page.captureScreenshot', { format: 'jpeg', quality: 55, scale: 0.5 });
if (sh1.result?.data) console.log(`===SHOT mood-saved===\n${sh1.result.data}\n===END mood-saved===`);
// delete the day: two taps, then undo
check('tap delete (arms)', await tap('#dayBox .danger'));
check('tap delete again (deletes)', await tap('#dayBox .danger'));
check('the «Deshacer» bar is showing', (await ev(`!document.querySelector('#toast').hidden && !document.querySelector('#undo').hidden`)) === true);
check('the day is gone', (await todayText()) === t0, JSON.stringify(await todayText()));
const sh2 = await send('Page.captureScreenshot', { format: 'jpeg', quality: 55, scale: 0.5 });
if (sh2.result?.data) console.log(`===SHOT mood-undo-bar===\n${sh2.result.data}\n===END mood-undo-bar===`);
check('tap Deshacer', await tap('#undo'));
check('«Deshacer» brought the day back', (await todayText()) === t1, JSON.stringify(await todayText()));
console.log(bad ? `MOOD RESULT: ${bad} FAILED` : 'MOOD RESULT: all ok');
process.exit(bad ? 1 : 0);
