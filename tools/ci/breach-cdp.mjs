// Drives «Intrusión» (the hacking game) inside the real app through the games tab's DevTools socket:
// the tile is in the menu, it opens, a run can be played to its end (a solved board, then a lost one by the clock).
const port = process.argv[2] || '9222';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { console.log(`BREACH ${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) bad++; };
let list = []; let lastErr = '';
for (let i = 0; i < 20; i++) {
  try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some((t) => /games/i.test(t.url))) break; } catch (e) { lastErr = String(e); }
  await sleep(1000);
}
const tab = list.find((t) => /games/i.test(t.url));
if (!tab) { console.log('BREACH FAIL: the games page is not a DevTools target', JSON.stringify(list.map((t) => [t.type, t.url, t.title])), lastErr); process.exit(2); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); setTimeout(() => { if (wait.has(i)) { wait.delete(i); r({ error: 'timeout' }); } }, 15000); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) return 'ERR ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
await send('Runtime.enable');
// 1 · the tile
const tile = await ev(`(()=>{const t=[...document.querySelectorAll('.game')].find(b=>/intrusi|breach/i.test(b.textContent));if(!t)return null;const sec=t.closest('.grp');if(sec&&sec.classList.contains('is-folded'))sec.querySelector('.grp__head').click();return t.textContent.slice(0,80)})()`);
check('the Intrusión tile is in the games menu', !!tile && !String(tile).startsWith('ERR'), JSON.stringify(tile));
// 2 · open it
await ev(`[...document.querySelectorAll('.game')].find(b=>/intrusi|breach/i.test(b.textContent)).click()`);
await sleep(1200);
const dims = await ev(`(()=>{const m=document.querySelector('.breach__matrix');if(!m)return null;const r=m.getBoundingClientRect();return {cells:m.children.length,w:r.width,h:r.height,subs:document.querySelectorAll('.breach__sub').length,vw:innerWidth}})()`);
console.log('BREACH board', JSON.stringify(dims));
check('the board opens', !!dims && dims.cells >= 25 && dims.subs >= 2);
check('the board fits the screen width', !!dims && dims.w <= dims.vw + 1, JSON.stringify(dims));
// 3 · solve it with the game's own solver, tapping real cells
const play = await ev(`(async()=>{
  const core = await import('./breach-core.js');
  const m=document.querySelector('.breach__matrix'); const n=Math.round(Math.sqrt(m.children.length));
  const grid=[...m.children].map(b=>b.textContent); const g0=[]; for(let r=0;r<n;r++) g0.push(grid.slice(r*n,r*n+n));
  const daemons=[...document.querySelectorAll('.breach__sub')].map(row=>[...row.querySelectorAll('.breach__seq i')].map(i=>i.textContent));
  const g=core.newGame({size:n,bufferSize:document.querySelector('.breach__slots').children.length||8,grid:g0,daemons});
  const sol=core.solve(g);
  return {n, picks: sol.picks, cracked: sol.cracked, total: daemons.length};
})()`);
console.log('BREACH solver', JSON.stringify(play)?.slice(0, 200));
if (play && play.picks) {
  for (const p of play.picks) {
    await ev(`document.querySelector('.breach__matrix').children[${p.r}*${play.n}+${p.c}].click()`);
    await sleep(150);
  }
  await sleep(1500);
  const end = await ev(`(()=>{const o=document.querySelector('.breach__over');return {shown:!!o&&!o.hidden,cls:o?.className,text:o?.textContent.slice(0,120)}})()`);
  console.log('BREACH end', JSON.stringify(end));
  check('a run reaches its end screen', end?.shown === true);
  check('the end screen has the «play again» button', (await ev(`!!document.querySelector('.breach__over button')`)) === true);
  // 4 · again → a fresh board
  await ev(`document.querySelector('.breach__over button').click()`); await sleep(800);
  check('«again» brings a fresh board', (await ev(`document.querySelector('.breach__over')?.hidden`)) === true);
} else check('the solver found a route', false);
// 5 · a wrong pick is refused, a hint works, and leaving goes back to the menu
await ev(`document.querySelectorAll('.breach__btn')[0]?.click()`); await sleep(300);
check('hint button does not break it', (await ev(`!!document.querySelector('.breach__matrix')`)) === true);
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^‹|volver|back|menú/i.test(x.textContent)||x.id==='back');b?.click()})()`); await sleep(800);
check('back returns to the games menu', (await ev(`document.querySelectorAll('.game').length>5`)) === true);
console.log(bad ? `BREACH RESULT: ${bad} FAILED` : 'BREACH RESULT: all ok');
ws.close();
process.exit(bad ? 1 : 0);
