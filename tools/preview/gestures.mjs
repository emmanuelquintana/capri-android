// Her touches, tried with real touch events on her real page (Chromium, a phone's size, with a stand-in for the
// Kotlin side): held, petted, tapped twice, dragged; as she stands and while she's in one of her drawings (poses.js).
//
//   node tools/preview/gestures.mjs [assets dir]      (SHARD=1/2 and SHARD=2/2 at once: half the wait; ONLY='two taps')
//
// Says what passed and what didn't; ends with 1 if something didn't. What Android does with the windows under the finger
// (Overlay.kt, TouchPads) isn't here: tools/ci/ui-shots.sh runs on the emulator.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(process.argv[2] || path.join(here, '..', '..', 'app', 'src', 'main', 'assets'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, locale: 'es-ES' });
await context.route('https://appassets.androidplatform.net/**', (route) => {
  const file = path.join(ASSETS, decodeURIComponent(new URL(route.request().url()).pathname));
  if (!file.startsWith(ASSETS) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
  return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
});
await context.addInitScript({ path: path.join(here, 'mock-native.js') });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
await page.goto('https://appassets.androidplatform.net/capri/src/renderer/index.html?quiet=1');
await page.waitForFunction(() => window.dev?.poses && window.dev?.community && !window.dev.capri.hidden && window.dev.capri.p.alpha === 1 && !window.dev.capri.busy, null, { timeout: 60000 });
await page.waitForTimeout(2000);

const cdp = await context.newCDPSession(page);
const wait = (ms) => page.waitForTimeout(ms);
const send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });

// her standing where a finger can go around her, nothing open, nothing on her mind; what happens is counted
const reset = async () => {
  await page.evaluate(async () => {
    const { capri, panel, poses, guide, chat } = window.dev;
    document.querySelector('.qmenu-shade')?.click();
    poses.end();
    try { guide.stop?.(); } catch {}
    try { chat.close?.(); } catch {}
    panel.hide?.();
    await new Promise((r) => setTimeout(r, 350));
    capri.wander = false;
    capri.petRefuseUntil = 0;
    capri.refuseUntil = 0;
    capri.busy = false;
    capri.endAct?.(false);
    capri.throwHer = () => { window.__g.thrown += 1; capri.setStance('stand'); };
    capri.setStance('stand');
    capri.pos = { x: 200, y: 640 };
    capri.fall = () => {};
    capri.place();
    window.__g = { pets: 0, grabs: 0, thrown: 0, says: 0 };
    if (!capri.__spied) {
      capri.__spied = true;
      const pet = capri.onPet; capri.onPet = (p, ...a) => { if (p === 'start') window.__g.pets += 1; return pet?.call(capri, p, ...a); };
      const up = capri.pickUp.bind(capri); capri.pickUp = (...a) => { window.__g.grabs += 1; return up(...a); };
      const st = window.dev.brain.status.bind(window.dev.brain); window.dev.brain.status = (...a) => { window.__g.says += 1; return st(...a); };
    }
  });
  await wait(1200); // (two tests in a row aren't a double tap)
};
const at = () => page.evaluate(() => {
  const c = window.dev.capri; const h = c.head(); const s = c.scale;
  const { x, y } = c.pos;
  // a point of her legs that is really her
  let legs = null;
  for (let d = 0; d < 40 && !legs; d += 2) for (const k of [1, -1]) if (!legs && c.hit(x + k * d, y - 60 * s)) legs = [x + k * d, y - 60 * s];
  return { head: [h.x, h.y], legs, scale: s, pos: { ...c.pos } };
});
const got = () => page.evaluate(() => ({ ...window.__g, menu: !document.querySelector('.qmenu').hidden, pose: window.dev.poses.active, stuck: window.dev.capri.dragging || Boolean(window.dev.petting?.active), pos: { ...window.dev.capri.pos } }));
const hold = async ([x, y], ms = 1100, wobble = 0) => {
  await send('touchStart', [x, y]);
  const n = Math.round(ms / 50);
  for (let i = 0; i < n; i++) {
    await wait(50);
    if (wobble) await send('touchMove', [x + Math.sin(i) * wobble, y + Math.cos(i) * wobble]);
  }
  await send('touchEnd');
  await wait(350);
};
const rub = async ([x, y], { turns = 6, reach = 20, two = false } = {}) => {
  const f = (dx) => (two ? [[x + dx, y], [x + dx + 18, y + 30]] : [[x + dx, y]]);
  await send('touchStart', ...f(0));
  for (let t = 0; t < turns; t++) for (let i = 1; i <= 8; i++) {
    const k = t % 2 ? 1 - (2 * i) / 8 : -1 + (2 * i) / 8;
    await send('touchMove', ...f(k * reach));
    await wait(16);
  }
  await send('touchEnd');
  await wait(200);
};
const tap = async ([x, y]) => { await send('touchStart', [x, y]); await wait(40); await send('touchEnd'); };
const drag = async ([x, y], [tx, ty], before = 0) => {
  await send('touchStart', [x, y]);
  if (before) await wait(before);
  for (let i = 1; i <= 20; i++) { await send('touchMove', [x + ((tx - x) * i) / 20, y + ((ty - y) * i) / 20]); await wait(16); }
  await wait(250);
  await send('touchEnd');
  await wait(300);
};
const inPose = async (name = 'float') => {
  const on = await page.evaluate(async (n) => {
    const { capri, poses } = window.dev;
    const ok = await poses.play(n, { hold: 0, now: true, chat: true });
    return ok || JSON.stringify({ hidden: capri.hidden, stowed: capri.stowed, dormant: capri.dormant, busy: capri.busy, lounge: capri.lounge, stance: capri.stance, mode: capri.mode, active: poses.active, anim: poses.has(n), saving: window.capriSaving });
  }, name);
  if (on !== true) throw new Error(`the drawing didn't start: ${on}`);
  await wait(300);
};

let bad = 0, n = 0;
const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number);
const check = async (name, run, ok) => {
  if (n++ % parts !== part - 1 || !new RegExp(process.env.ONLY || '').test(name)) return;
  await reset();
  try {
    await run(await at());
  } catch (err) {
    bad += 1;
    console.log(`FAIL ${name}  ${err.message}`);
    return;
  }
  const g = await got();
  const pass = ok(g) && !g.stuck;
  if (!pass) bad += 1;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `  ${JSON.stringify(g)}`}`);
};

await check('held by the head: her menu', (p) => hold(p.head), (g) => g.menu && !g.grabs);
await check('held by the legs: her menu', (p) => hold(p.legs), (g) => g.menu && !g.grabs);
await check('held by a finger that trembles: her menu', (p) => hold(p.head, 1100, 7), (g) => g.menu && !g.grabs);
await check('held in one of her drawings: her menu', async (p) => { await inPose(); await hold(p.head); }, (g) => g.menu);
await check('held for a moment and let go: her menu', (p) => hold(p.head, 550), (g) => g.menu);
await check('her menu opens with the finger still down', async (p) => {
  await send('touchStart', p.head); await wait(1000);
  const open = (await got()).menu;
  await send('touchEnd'); await wait(400);
  await page.evaluate((o) => { window.__g.early = o; }, open);
}, (g) => g.early && g.menu);
await check('one finger back and forth on her head: petted, not picked up', (p) => rub(p.head), (g) => g.pets === 1 && !g.grabs && !g.menu);
await check('held just as one of her drawings comes in: her menu', async (p) => {
  await inPose('music');
  await page.evaluate(() => document.querySelector('.capri-pose').classList.remove('is-in')); // (as it is on its first frame)
  await hold(p.legs);
}, (g) => g.menu);
for (const by of ['head', 'legs']) {
  await check(`dragged by the ${by} as one of her drawings begins under the finger`, async (p) => {
    const [x, y] = p[by];
    await send('touchStart', [x, y]);
    await inPose('music');
    for (let i = 1; i <= 10; i++) { await send('touchMove', [x + i * 10, y - i * 20]); await wait(16); }
    await send('touchEnd');
    await wait(300);
  }, (g) => g.grabs === 1 && !g.menu && Math.abs(g.pos.x - 200) > 50);
}
await check('petted in one of her drawings', async (p) => { await inPose(); await rub(p.head); }, (g) => g.pets === 1 && !g.grabs);
for (const pose of [false, true]) {
  await check(`petted${pose ? ' in one of her drawings' : ''}, heard so late that her menu had come up: petted, no menu`, async (p) => {
    if (pose) await inPose();
    await send('touchStart', p.head);
    await wait(1100);
    await page.evaluate(() => { window.__g.early = !document.querySelector('.qmenu').hidden; });
    for (let i = 1; i <= 40; i++) { await send('touchMove', [p.head[0] + Math.sin((i / 8) * Math.PI) * 22, p.head[1]]); await wait(16); }
    await send('touchEnd');
    await wait(400);
  }, (g) => g.early && g.pets === 1 && !g.grabs && !g.menu);
}
await check('two fingers: petted', (p) => rub(p.head, { two: true }), (g) => g.pets === 1 && !g.grabs);
await check('two taps: petted', async (p) => { await tap(p.head); await wait(140); await tap(p.head); await wait(2400); }, (g) => g.pets === 1);
await check('two taps in one of her drawings: petted', async (p) => { await inPose(); await tap(p.head); await wait(140); await tap(p.head); await wait(2400); }, (g) => g.pets === 1);
await check('one tap: what she has to say', async (p) => { await tap(p.head); await wait(700); }, (g) => g.says === 1 && !g.pets && !g.menu);
await check('dragged by the head', (p) => drag(p.head, [300, 300]), (g) => g.grabs === 1 && !g.pets && Math.abs(g.pos.x - 200) > 50);
await check('dragged by the legs', (p) => drag(p.legs, [300, 300]), (g) => g.grabs === 1 && Math.abs(g.pos.x - 200) > 50);
await check('dragged so fast that only the lift is heard', async (p) => page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  const t = (cx, cy) => new Touch({ identifier: 7, target: el, clientX: cx, clientY: cy });
  const go = (type, on, ch) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, changedTouches: ch }));
  go('touchstart', [t(x, y)], [t(x, y)]);
  go('touchend', [], [t(x + 90, y - 110)]);
}, p.legs), (g) => g.grabs === 1 && Math.abs(g.pos.x - 200) > 50);
for (const steps of [[15, 30], [15, 70]]) await check(`dragged ${steps[1]} px, the rest only heard of in the lift: left where the finger left her`, async (p) => {
  await page.evaluate(async ([x, y, steps]) => {
    const el = document.elementFromPoint(x, y);
    const t = (cx, cy) => new Touch({ identifier: 7, target: el, clientX: cx, clientY: cy });
    const go = (type, on, ch) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, changedTouches: ch }));
    go('touchstart', [t(x, y)], [t(x, y)]);
    for (const k of steps) { await new Promise((r) => setTimeout(r, 60)); go('touchmove', [t(x + k, y - k)], [t(x + k, y - k)]); }
    await new Promise((r) => setTimeout(r, 300));
    go('touchend', [], [t(x + 110, y - 110)]);
  }, [...p.head, steps]);
  await wait(400);
}, (g) => g.grabs === 1 && !g.menu && !g.thrown && Math.abs(g.pos.x - 200) > 80);
for (const ms of [550, 1000]) {
  await check(`dragged, but only the lift is heard, ${ms} ms later: moved, no menu`, async (p) => {
    await page.evaluate(async ([x, y, still]) => {
      const el = document.elementFromPoint(x, y);
      const t = (cx, cy) => new Touch({ identifier: 7, target: el, clientX: cx, clientY: cy });
      const go = (type, on, ch) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, changedTouches: ch }));
      go('touchstart', [t(x, y)], [t(x, y)]);
      await new Promise((r) => setTimeout(r, still));
      go('touchend', [], [t(x + 90, y - 110)]);
    }, [...p.head, ms]);
    await wait(400);
  }, (g) => g.grabs === 1 && !g.menu && !g.thrown && Math.abs(g.pos.x - 200) > 50);
}
await check('held while the phone is stuck, heard all at once: her menu', async (p) => {
  const t = Date.now() / 1000;
  const [x, y] = p.head;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp: t });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + 1.3 });
  await wait(400);
}, (g) => g.menu && !g.says);
await check('petted on a phone that hears of it late', async (p) => {
  const [x, y] = p.head;
  const t = Date.now() / 1000 - 0.8;
  const touch = (type, i, dx) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y }], timestamp: t + i * 0.02 });
  await touch('touchStart', 0, 0);
  for (let i = 1; i <= 60; i++) { await touch('touchMove', i, Math.sin((i / 10) * Math.PI) * 22); await wait(20); }
  await touch('touchEnd', 61, 0);
  await wait(300);
}, (g) => g.pets === 1 && !g.grabs);
// (her page stuck now and then while the finger goes on: what it missed comes as one move, or late, all of a sudden)
for (const stuck of [250, 450, 700]) {
  await check(`petted while her page gets stuck ${stuck} ms at a time`, async (p) => {
    const [x, y] = p.head;
    await page.evaluate((ms) => {
      window.__heard = [];
      window.addEventListener('touchmove', (e) => window.__heard.push([Math.round(e.timeStamp), Math.round(performance.now() - e.timeStamp), Math.round(e.touches[0].clientX)]), true);
      let left = Math.ceil(1900 / (ms + 40));
      const block = () => { const t = performance.now(); while (performance.now() - t < ms); if (--left > 0) setTimeout(block, 40); };
      setTimeout(block, 60);
    }, stuck);
    const sent = [send('touchStart', [x, y])];
    const t = Date.now();
    for (let i = 1; i <= 60; i++) {
      await new Promise((r) => setTimeout(r, t + i * 30 - Date.now()));
      sent.push(send('touchMove', [x + Math.sin((i / 8) * Math.PI) * 24, y]));
    }
    sent.push(send('touchEnd'));
    await Promise.all(sent);
    await wait(400);
    if (process.env.HEARD) console.log(JSON.stringify(await page.evaluate(() => window.__heard)));
  }, (g) => g.pets === 1 && !g.grabs);
}
await check('petted, with half a second in which nothing is heard of the finger', async (p) => {
  const [x, y] = p.head;
  await send('touchStart', [x, y]);
  for (const [dx, ms] of [[9, 30], [17, 600], [-22, 30], [-17, 500], [22, 60], [18, 60], [-20, 60], [0, 30]]) { await send('touchMove', [x + dx, y]); await wait(ms); }
  await send('touchEnd');
  await wait(300);
}, (g) => g.pets === 1 && !g.grabs);
await check('moved a little on her head and stopped: picked up all the same', async (p) => {
  const [x, y] = p.head;
  await send('touchStart', [x, y]);
  for (let i = 1; i <= 5; i++) { await send('touchMove', [x + i * 6, y]); await wait(16); }
  await wait(1500);
  await page.evaluate(() => { window.__g.before = window.__g.grabs; });
  await send('touchEnd');
  await wait(300);
}, (g) => g.before === 1 && !g.pets);
await check('held and then dragged: moved, no menu', (p) => drag(p.head, [300, 300], 520), (g) => g.grabs === 1 && !g.menu);
await check('dragged out of one of her drawings', async (p) => { await inPose(); await drag(p.head, [300, 300]); }, (g) => g.grabs === 1 && Math.abs(g.pos.x - 200) > 50);
if (errors.length) console.log('errors:', [...new Set(errors)].join(' | '));
console.log(bad ? `${bad} failed` : 'all passed');
await browser.close();
process.exit(bad ? 1 : 0);
