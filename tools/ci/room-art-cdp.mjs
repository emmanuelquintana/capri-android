// Looks at the room with Emma's drawings inside the real app: the room at several hours (day, dusk, night, dawn), which
// pictures it loaded (background, her pose, furniture), that none failed to load, and a small shot of each into the log.
const port = process.argv[2] || '9222';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list = [];
for (let i = 0; i < 20; i++) {
  try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some((t) => /room\.html/.test(t.url))) break; } catch { /* not yet */ }
  await sleep(1000);
}
const tab = list.find((t) => /room\.html/.test(t.url));
if (!tab) { console.log('ART FAIL: the room page is not a DevTools target', JSON.stringify(list.map((t) => t.url))); process.exit(2); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); setTimeout(() => { if (wait.has(i)) { wait.delete(i); r({ error: 'timeout' }); } }, 20000); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.text : r.result?.result?.value; };
let bad = 0;
const check = (name, ok, extra = '') => { console.log(`ART ${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) bad++; };
await send('Runtime.enable'); await send('Page.enable');
let shim = null;
for (const [hour, want] of [[12, 'day'], [19, 'dusk'], [23, 'night'], [7, 'day']]) {
  if (shim) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: shim });
  const src = `(()=>{const R=Date;const h=${hour};const fix=(d)=>{const x=new R(d.getTime());x.setHours(h,15,0,0);return x};class D extends R{constructor(...a){if(a.length){super(...a)}else{const n=fix(new R());super(n.getTime())}}static now(){return fix(new R()).getTime()}};window.Date=D})()`;
  const r = await send('Page.addScriptToEvaluateOnNewDocument', { source: src });
  shim = r.result?.identifier;
  await send('Page.reload', { ignoreCache: true });
  await sleep(4500);
  const info = await ev(`(()=>{const imgs=[...document.querySelectorAll('#stage image, #stage img, img')];const hrefs=imgs.map(i=>i.getAttribute('href')||i.getAttribute('src')||'').filter(Boolean);const broken=[...document.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth===0).length;return {h:new Date().getHours(),n:hrefs.length,bg:hrefs.filter(x=>/room-(day|dusk|night|dawn)/.test(x)),poses:hrefs.filter(x=>/pose/.test(x)).map(x=>x.split('/').pop()),things:hrefs.filter(x=>/room\\/room-/.test(x)&&!/room-(day|dusk|night|dawn)/.test(x)).length,broken}})()`);
  console.log('ART info', hour, JSON.stringify(info));
  check(`hour ${hour}: the page sees it as ${hour}`, info && info.h === hour);
  check(`hour ${hour}: background drawing for ${want} is loaded`, info && Array.isArray(info.bg) && info.bg.some((x) => x.includes(want)), JSON.stringify(info?.bg));
  check(`hour ${hour}: no picture failed to load`, info && info.broken === 0, `(${info?.broken})`);
  if (hour === 12) check('hour 12: the Capri in the middle is one of Emma\'s new room drawings', info && info.poses && info.poses.some((x) => /^pose-room-/.test(x)), JSON.stringify(info?.poses));
  check(`hour ${hour}: her pose is drawn`, info && info.poses && info.poses.length > 0, JSON.stringify(info?.poses));
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 55, clip: { x: 0, y: 0, width: 412, height: 700, scale: 0.55 } });
  if (shot.result?.data) console.log(`===SHOT room-art-${hour}===\n${shot.result.data}\n===END room-art-${hour}===`);
  else check(`hour ${hour}: screenshot`, false, JSON.stringify(shot.error || shot).slice(0, 100));
}
if (shim) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: shim });
// the add sheet: the new plushies are there and every picture in it loads
await send('Page.reload', { ignoreCache: true }); await sleep(3500);
await ev(`document.querySelector('#editBtn')?.click()`); await sleep(500);
await ev(`document.querySelector('#addBtn')?.click()`); await sleep(2500);
const sheet = await ev(`(()=>{const bs=[...document.querySelectorAll('#slots .btn')];const locked=bs.filter(b=>b.getAttribute('aria-disabled')==='true').length;const names=bs.map(b=>b.textContent.trim().slice(0,28));const imgs=[...document.querySelectorAll('#slots img, #sheet img, #slots image')];const broken=imgs.filter(i=>i.complete===false||(i.naturalWidth===0&&i.tagName==='IMG')).length;return {n:bs.length,locked,names,imgs:imgs.length,broken}})()`);
console.log('ART sheet', JSON.stringify(sheet));
check('the add sheet lists pieces', sheet && sheet.n > 8, `(${sheet?.n})`);
if (process.env.EXPECT_MASTER === '1') check('master access: nothing is locked in the add sheet (a new install has 0 days together)', sheet && sheet.locked === 0, `(${sheet?.locked} locked of ${sheet?.n})`);
check('the plushies are in the add sheet', sheet && Array.isArray(sheet.names) && sheet.names.filter((x) => /peluche|plush|osito|conejo|gato/i.test(x)).length >= 1, JSON.stringify(sheet?.names));
const sh2 = await send('Page.captureScreenshot', { format: 'jpeg', quality: 55, clip: { x: 0, y: 0, width: 412, height: 842, scale: 0.55 } });
if (sh2.result?.data) console.log(`===SHOT room-art-sheet===\n${sh2.result.data}\n===END room-art-sheet===`);
await send('Page.reload', { ignoreCache: true }); await sleep(2500);
console.log(bad ? `ART RESULT: ${bad} FAILED` : 'ART RESULT: all ok');
ws.close();
process.exit(bad ? 1 : 0);
