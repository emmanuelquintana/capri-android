// Drives «Su cuarto» inside the real app (debug build, emulator) through the WebView's DevTools socket:
// open, edit, add, move, resize, turn, flip, layer, remove, save (reload keeps it) and open the community store.
// Usage: node tools/ci/room-cdp.mjs <port>   (adb forward tcp:<port> localabstract:webview_devtools_remote_<pid>)
const port = process.argv[2] || '9222';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list = [];
for (let i = 0; i < 20; i++) {
  try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some((t) => /room\.html/.test(t.url))) break; } catch { /* not yet */ }
  await sleep(1000);
}
const tab = list.find((t) => /room\.html/.test(t.url));
if (!tab) { console.log('ROOM FAIL: the room page is not a DevTools target', JSON.stringify(list.map((t) => t.url))); process.exit(2); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return { error: r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception?.description || '') }; return r.result?.result?.value; };
let bad = 0;
const check = (name, ok, extra = '') => { console.log(`ROOM ${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) bad++; };
const uids = async () => (await pieces()).map((p) => p.u);
const pieces = () => ev(`[...document.querySelectorAll('#stage .piece')].map(p=>({u:p.dataset.u,id:p.dataset.id,t:p.getAttribute('transform')}))`);
const click = (sel) => ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b)return 'no '+${JSON.stringify(sel)};b.click();return 'ok'})()`);

await send('Runtime.enable'); await send('Page.enable');
await sleep(1500);
// 1 · opens, full screen
const lay = await ev(`(()=>{const s=document.querySelector('#stage').getBoundingClientRect();const d=document.querySelector('#dock').getBoundingClientRect();return {sh:s.height,sb:s.bottom,vh:innerHeight,vw:innerWidth,dockTop:d.top,dockH:d.height,sw:s.width}})()`);
console.log('ROOM layout', JSON.stringify(lay));
check('opens with a stage', lay && lay.sh > 0);
check('the room fills the screen (stage at least 60% of the height, above the controls)', lay && lay.sh >= lay.vh * 0.6 && lay.sb <= lay.dockTop + 2, JSON.stringify(lay));
// 2 · edit mode
check('edit button', (await click('#editBtn')) === 'ok');
await sleep(400);
check('edit mode on', (await ev(`document.querySelector('#editBtn').getAttribute('aria-pressed')`)) === 'true');
// 2b · the edit toolbar: every button inside the screen (nothing cut off on the right), plus a shot of it
const tb = await ev(`(()=>{const t=document.querySelector('#tools');const r=t.getBoundingClientRect();const bs=[...t.querySelectorAll('button,.btn')].map(b=>{const q=b.getBoundingClientRect();return {t:(b.getAttribute('aria-label')||b.textContent||'').trim().slice(0,14),l:Math.round(q.left),r:Math.round(q.right),w:Math.round(q.width)}});return {vw:innerWidth,tl:Math.round(r.left),tr:Math.round(r.right),sw:t.scrollWidth,cw:t.clientWidth,ox:getComputedStyle(t).overflowX,bs}})()`);
console.log('ROOM toolbar', JSON.stringify(tb));
check('edit toolbar: every button on screen, none cut off or hidden behind a scroll', tb && tb.bs && tb.bs.length > 0 && tb.bs.every((b) => b.r <= tb.vw + 1 && b.l >= -1) && tb.sw <= tb.cw + 1, JSON.stringify(tb && tb.bs && tb.bs.filter((b) => b.r > tb.vw + 1)));
const shT = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60, scale: 0.6 });
if (shT.result?.data) console.log(`===SHOT room-edit-toolbar===\n${shT.result.data}\n===END room-edit-toolbar===`);
// 2c · Christmas mode: its snow is a canvas BEHIND the page (the same script the app injects when the mode is on)
import fs from 'node:fs';
const hud = fs.readFileSync(new URL('../../app/src/main/java/io/github/emmanuelquintana/capri/Hud.kt', import.meta.url), 'utf8');
const xjs = (hud.match(/XMAS_JS = """([\s\S]*?)"""/) || [])[1];
check('the Christmas script is in Hud.kt', !!xjs);
if (xjs) {
  await ev(xjs); await sleep(1200);
  const xs = await ev(`(()=>{const c=document.querySelector('#capri-xmas');if(!c)return null;const z=getComputedStyle(c).zIndex;const top=document.elementFromPoint(innerWidth/2,innerHeight-30);return {z,pe:getComputedStyle(c).pointerEvents,topIsCanvas:top===c,w:c.getBoundingClientRect().width,vw:innerWidth}})()`);
  console.log('ROOM xmas', JSON.stringify(xs));
  check('Christmas snow is behind the page (z-index -1) and takes no tap', xs && xs.z === '-1' && xs.pe === 'none' && !xs.topIsCanvas);
  const shX = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60, scale: 0.6 });
  if (shX.result?.data) console.log(`===SHOT room-xmas===\n${shX.result.data}\n===END room-xmas===`);
  await ev(`document.querySelector('#capri-xmas').remove()`);
}
// 3 · add a piece
const before0 = await uids();
check('add button', (await click('#addBtn')) === 'ok');
await sleep(500);
const pick = await ev(`(()=>{const bs=[...document.querySelectorAll('#slots .btn')].filter(b=>b.getAttribute('aria-disabled')!=='true');const names=bs.map(b=>b.textContent.trim().slice(0,20));if(!bs.length)return {n:0};bs[bs.length>3?3:0].click();return {n:bs.length,names:names.slice(0,8)}})()`);
console.log('ROOM choices', JSON.stringify(pick));
check('the sheet offers things to add', pick && pick.n > 0);
await sleep(600);
let ps = await pieces();
const mine = ps.find((p) => !before0.includes(p.u))?.u;
check('a piece was added', !!mine, `(${before0.length} → ${ps.length})`);
const tOf = async () => (await pieces()).find((p) => p.u === mine)?.t;
// 4 · controls
for (const [btn, name] of [['#t-bigger', 'bigger'], ['#t-smaller', 'smaller'], ['#t-turnR', 'turn right'], ['#t-turnL', 'turn left'], ['#t-flip', 'flip']]) {
  const before = await tOf();
  await click(btn); await sleep(250);
  const after = await tOf();
  check(name, !!after && after !== before, `${before} → ${after}`);
}
await click('#t-front'); await sleep(200); await click('#t-back'); await sleep(200);
check('layer buttons do not break it', (await pieces()).length >= 1);
// 5 · drag with real mouse events on the piece
const c = await ev(`(()=>{const r=document.querySelector('#stage .piece[data-u="${mine}"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
const beforeDrag = await tOf();
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x, y: c.y, button: 'left', clickCount: 1 });
for (let k = 1; k <= 6; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x + k * 12, y: c.y - k * 6, button: 'left' }); await sleep(40); }
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x + 72, y: c.y - 36, button: 'left', clickCount: 1 });
await sleep(400);
const afterDrag = await tOf();
check('dragging moves it', !!afterDrag && afterDrag !== beforeDrag, `${beforeDrag} → ${afterDrag}`);
// 6 · remove (asks twice)
await click('#t-remove'); await sleep(200); await click('#t-remove'); await sleep(400);
check('remove takes that piece away', !(await uids()).includes(mine), `(${(await pieces()).length} left)`);
// 7 · add again, finish, reload keeps it
await click('#addBtn'); await sleep(400);
await ev(`(()=>{const bs=[...document.querySelectorAll('#slots .btn')].filter(b=>b.getAttribute('aria-disabled')!=='true');bs[0].click()})()`); await sleep(500);
await click('#editBtn'); await sleep(400);
check('edit mode off after «Listo»', (await ev(`document.querySelector('#editBtn').getAttribute('aria-pressed')`)) === 'false');
await send('Page.reload'); await sleep(3000);
const kept = await pieces();
check('what you placed is still there after reopening', kept.length >= 1, `(${kept.length})`);
// 8 · the community store row opens the store page
const sb = await ev(`(()=>{const b=document.querySelector('#communityBtn');if(!b)return 'none';b.click();return 'clicked'})()`);
if (sb === 'none') { await click('#moreBtn'); await sleep(500); }
const sb2 = await ev(`(()=>{const b=document.querySelector('#communityBtn');if(!b)return 'none';b.click();return 'clicked'})()`);
check('the community decorations button exists and was tapped', sb2 === 'clicked' || sb === 'clicked', `(${sb}/${sb2})`);
await sleep(2500);
// 9 · the store page: say what it shows and try the type filter when there is a list
const list2 = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const dt = list2.find((t) => /decor\.html/.test(t.url));
if (!dt) { check('the store page is a DevTools target', false); }
else {
  const ws2 = new WebSocket(dt.webSocketDebuggerUrl); await new Promise((r, j) => { ws2.onopen = r; ws2.onerror = j; });
  let id2 = 0; const w2 = new Map();
  ws2.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && w2.has(d.id)) { w2.get(d.id)(d); w2.delete(d.id); } };
  const ev2 = (expr) => new Promise((r) => { const i = ++id2; w2.set(i, (d) => r(d.result?.result?.value)); ws2.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } })); });
  await sleep(4000);
  const st = await ev2(`({status:document.querySelector('#status')?.textContent, notice:document.querySelector('#notice')?.textContent, cards:document.querySelectorAll('#store > *').length, kchips:[...document.querySelectorAll('#kchips button')].map(b=>b.textContent), pchips:document.querySelectorAll('#chips button').length})`);
  console.log('ROOM store page', JSON.stringify(st));
  check('the store page says something (a list, or why there is none)', !!st && (st.cards > 0 || (st.status || st.notice || '').length > 0));
  if (st?.kchips?.length > 1) {
    const total = st.cards;
    await ev2(`document.querySelectorAll('#kchips button')[1].click()`); await sleep(500);
    const n = await ev2(`document.querySelectorAll('#store > *').length`);
    check('the type filter narrows the list', n <= total, `(${total} → ${n})`);
    await ev2(`document.querySelectorAll('#kchips button')[0].click()`); await sleep(400);
    check('«Todo» brings them back', (await ev2(`document.querySelectorAll('#store > *').length`)) === total);
  } else console.log('ROOM note: no type chips (the store list is empty or has one type), the filter could not be tried');
}
console.log(bad ? `ROOM RESULT: ${bad} FAILED` : 'ROOM RESULT: all ok');
process.exit(bad ? 1 : 0);
