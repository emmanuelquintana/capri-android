// Her touches on a real Android (CI, touch-test.yml): fingers from adb go through the windows under them (Overlay.kt,
// TouchPads) to her page, and her page says what they did (its devtools socket). What tools/preview/gestures.mjs can't see.
//
//   node tools/ci/touch-test.mjs app.apk

import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PKG = 'io.github.emmanuelquintana.capri';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 90000 });
const sh = (cmd) => adb('shell', cmd);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

adb('install', '-r', process.argv[2]);
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS || true`);
sh(`appops set ${PKG} SYSTEM_ALERT_WINDOW allow`);
sh('settings put global hide_error_dialogs 1'); // (the home screen here stops answering now and then: Android's notice about it sits on top of her)
sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; input keyevent KEYCODE_HOME');
sh(`am start-foreground-service -n ${PKG}/.CapriService -a capri.MENU`);

let ws, id = 0, app = 0, lost = 0;
const calls = new Map();
const connect = async () => {
  for (let i = 0; i < 40; i++) {
    await wait(3000);
    try {
      const pid = sh(`pidof ${PKG}`).trim().split(' ')[0];
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
      const page = pages.find((p) => p.url.includes('/capri/src/renderer/'));
      if (!page) continue;
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = ws.onclose = () => no(new Error('no line to her page')); setTimeout(ws.onclose, 10000); });
      app ||= pid;
      if (pid !== app) {
        // Android takes her down with Google Play services when those restart on their own, as they do on a new emulator:
        // all of it again, once. Any other reason is hers, and a failure.
        const why = sh(`dumpsys activity exit-info ${PKG} | grep -E "pid=${app} |reason=|description=|trace=" | head -6; true`).trim();
        console.log('     (her app went down)', why);
        console.log(sh('logcat -d -v time | grep -E "F/DEBUG|E/AndroidRuntime|F/libc|lowmemorykiller|has died|Killing" | tail -60; logcat -b crash -d -v time | tail -40; free -m; true'));
        if (/reason=12 |DEPENDENCY DIED/.test(why) && !process.env.AGAIN) {
          process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, AGAIN: '1' } }).status ?? 1);
        }
        throw Object.assign(new Error('her app went down and came back'), { fatal: true });
      }
      ws.onclose = () => { // (the line to her page, cut: what was going on, and what was asked fails)
        lost += 1;
        console.log('     (the line to her page was cut)');
        try { console.log(sh('logcat -d -v time | grep -E "AndroidRuntime|F/DEBUG|libc +\\(|Killing|has died|renderer|Render|capri|adbd" | tail -40; true')); } catch (err) { console.log(err.message?.slice(0, 300)); }
        ws = null;
        for (const [n, fn] of calls) { calls.delete(n); fn(null); }
      };
      ws.onmessage = (m) => { const r = JSON.parse(m.data); calls.get(r.id)?.(r); calls.delete(r.id); };
      return;
    } catch (err) { if (err.fatal) throw err; if (i % 5 === 0) console.log('waiting for her page:', err.message?.split('\n')[0]); }
  }
  throw new Error('her page never came up');
};
const ask = (expression) => new Promise((ok, no) => {
  const n = ++id;
  calls.set(n, (r) => (!r || r.result?.exceptionDetails ? no(new Error(r?.result.exceptionDetails.exception?.description || (r ? 'error' : 'cut'))) : ok(r.result?.result?.value)));
  ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true } }));
});
// adb drops its lines now and then: asked again on a new one, twice at most, and never if her app went down
const ev = async (expression) => {
  for (;;) {
    if (!ws) {
      if (lost > 2) throw new Error('her page went away again and again');
      await connect();
    }
    try { return await ask(expression); } catch (err) { if (err.message !== 'cut') throw err; }
  }
};

await connect();
const up = async () => {
  for (let i = 0; i < 40; i++) {
    if (await ev('const c = window.dev?.capri; return Boolean(window.dev?.poses && c && !c.hidden && c.p.alpha === 1 && !c.busy)').catch(() => false)) return;
    await wait(2000);
  }
};
await up();
// Before giving up: is her page alive (drawing, seen, its effects going), and who else is on the screen.
const state = async () => {
  try {
    console.log('her page:', JSON.stringify(await ev(`
      let n = 0, on = true;
      const f = () => { n += 1; if (on) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      await new Promise((r) => setTimeout(r, 2000));
      on = false;
      const c = window.dev?.capri;
      return { frames: n, visible: document.visibilityState, hidden: c?.hidden, alpha: c?.p.alpha, busy: c?.busy, pose: window.dev?.poses?.active, fx: c?.fx?.running, items: c?.fx?.items?.map((i) => i.type + ' ' + Math.round(performance.now() - i.born) + '/' + Math.round(i.life)), touch: window.__g?.touch };
    `)));
    console.log(sh(`dumpsys window | grep -E "mCurrentFocus|Not Responding|Application Error" | head; logcat -d -v time | grep -E "capri-js|ANR|InputDispatcher|AndroidRuntime|Killing" | tail -25; true`));
  } catch (err) { console.log(err.message); }
};
// past her welcome, and nothing on her own mind: a fresh page
await ev('window.host.setConfig({ welcomed: true, spontaneous: false, wander: false }); await new Promise((r) => setTimeout(r, 2500)); setTimeout(() => location.reload(), 200)');
await wait(6000);
await up();
console.log('screen', await ev('return [innerWidth, innerHeight, window.screenDpr?.() || devicePixelRatio].join(" ")'), '·', sh('getprop ro.build.version.release').trim());

const place = () => ev(`
  const { capri, panel, poses, guide, chat } = window.dev;
  if (!capri.__still && (capri.p.alpha !== 1 || (capri.busy && !poses.active))) { // (still coming in: nothing of hers is stopped halfway)
    await new Promise((r) => setTimeout(r, 2000));
    return { not: { arriving: true, alpha: capri.p.alpha, busy: capri.busy, stance: capri.stance } };
  }
  document.querySelector('.qmenu-shade')?.click();
  poses.end();
  try { guide.stop?.(); } catch {}
  try { chat.close?.(); } catch {}
  panel.hide?.();
  await new Promise((r) => setTimeout(r, 500));
  capri.wander = false; capri.busy = false; capri.petRefuseUntil = 0; capri.refuseUntil = 0;
  capri.endAct?.(false);
  capri.setStance('stand');
  capri.fall = () => {};
  if (!capri.__still) { capri.__still = true; const p = capri.perform.bind(capri); capri.perform = (n, ...a) => (['grabbed', 'petted'].includes(n) ? p(n, ...a) : Promise.resolve()); }
  capri.throwHer = () => capri.setStance('stand');
  capri.pos = { x: innerWidth / 2, y: innerHeight * 0.7 };
  capri.place();
  if (!capri.__spied) {
    capri.__spied = true;
    const pet = capri.onPet; capri.onPet = (p, ...a) => { if (p === 'start') window.__g.pets += 1; return pet?.call(capri, p, ...a); };
    const up = capri.pickUp.bind(capri); capri.pickUp = (...a) => { window.__g.grabs += 1; return up(...a); };
    for (const t of ['touchstart', 'touchend', 'touchcancel']) window.addEventListener(t, (e) => {
      if (t === 'touchstart') window.__g.on = [e.target.tagName, e.target.className, capri.hit(e.touches[0].clientX, e.touches[0].clientY), capri.p?.alpha, capri.stance, capri.mode, poses.active, capri.busy].join(' ');
      window.__g.touch.push(t.slice(5) + '@' + Math.round(performance.now()) + ' ' + Math.round(e.timeStamp));
    }, true);
    window.addEventListener('touchmove', (e) => window.__g.heard.push([Math.round(performance.now()), Math.round(e.timeStamp), Math.round(e.touches[0].clientX)].join(' ')), true);
  }
  window.__g = { pets: 0, grabs: 0, touch: [], heard: [] };
  await new Promise((r) => setTimeout(r, 1500));
  const h = capri.head(), s = capri.scale, k = window.screenDpr?.() || devicePixelRatio;
  let legs = null;
  for (let d = 0; d < 40 && !legs; d += 2) for (const m of [1, -1]) if (!legs && capri.hit(capri.pos.x + m * d, capri.pos.y - 60 * s)) legs = [capri.pos.x + m * d, capri.pos.y - 60 * s];
  if (!legs || !capri.hit(h.x, h.y) || capri.busy || poses.active) return { not: { legs, head: capri.hit(h.x, h.y), at: h, busy: capri.busy, pose: poses.active, hidden: capri.hidden, alpha: capri.p?.alpha, dormant: capri.dormant, stowed: capri.stowed, lounge: capri.lounge, mode: capri.mode, stance: capri.stance } }; // (she was up to something)
  return { head: [h.x * k, h.y * k].map(Math.round), legs: legs.map((v) => Math.round(v * k)), k };
`);
// Are her touch windows where she is? Her page says where, and Android moves them after: on this emulator that can take two
// seconds, and a finger that comes down before lands on the home screen under her, as it should. It has to happen, though.
const PADS = `dumpsys input | grep -E "name=.*${PKG}"`;
const covered = async (...points) => {
  for (let i = 0; i < 30; i++) {
    const pads = sh(`${PADS}; true`).split('\n').filter((l) => !/NOT_TOUCHABLE|NOT_VISIBLE/.test(l))
      .map((l) => l.match(/touchableRegion=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/)?.slice(1).map(Number)).filter(Boolean);
    if (points.every(([x, y]) => pads.some(([l, t, rr, b]) => x > l && x < rr && y > t && y < b))) return true;
    await wait(300);
  }
  return false;
};
const reset = async () => {
  // (only getting ready, nothing is tried yet: just after the emulator starts she can take a good while)
  for (let i = 0; i < 25; i++) {
    const at = await place();
    if (!at.not && await covered(at.head, at.legs)) return at;
    if (at.not ? i % 4 === 3 : true) console.log('     (not ready yet)', JSON.stringify(at.not || 'her touch windows are not on her'));
  }
  await state();
  throw new Error('she never stood still');
};
const got = () => ev('return { ...window.__g, heard: undefined, on: undefined, menu: !document.querySelector(".qmenu").hidden, x: Math.round(window.dev.capri.pos.x - innerWidth / 2) }');
const hold = ([x, y]) => sh(`input swipe ${x} ${y} ${x} ${y} 1300`);
const drag = ([x, y]) => sh(`input swipe ${x} ${y} ${x + 250} ${y - 300} 900`);
// (a move per `input` command takes too long here: one script, replayed at its own pace)
const rub = ([x, y], k) => {
  const d = Math.round(24 * k);
  const line = (action, t, px) => `DispatchPointer(1000,${1000 + t},${action},${px},${y},1.0,1.0,0,1.0,1.0,0,0)`;
  const out = ['type= raw events', 'count= 1', 'speed= 1.0', 'start data >>', line(0, 0, x)];
  for (let i = 1; i <= 60; i++) out.push('UserWait(30)', line(2, i * 30, Math.round(x + Math.sin((i / 8) * Math.PI) * d)));
  out.push(line(1, 1830, x));
  writeFileSync('/tmp/rub.txt', `${out.join('\n')}\n`);
  adb('push', '/tmp/rub.txt', '/data/local/tmp/rub.txt');
  sh('monkey -f /data/local/tmp/rub.txt 1 >/dev/null');
};

let bad = 0;
// `lasts`: ms the finger is down. This emulator sometimes stops for a second and hands the whole gesture over at once:
// a rub or a hold that reached her page in a fraction of its time says nothing, so it's done again (and it says so).
const check = async (name, run, ok, lasts = 0) => {
  let g, at, began;
  for (let i = 0; i < 6; i++) {
    at = await reset();
    sh('logcat -c');
    began = sh('date +%T.%N').trim();
    await run(at);
    for (let k = 0; k < 20 && !await ev('return window.__g.touch.some((t) => /^(end|cancel)/.test(t))'); k++) await wait(500); // (it can be seconds late here)
    await wait(1000);
    g = await got();
    const [from, to] = [g.touch[0], g.touch.at(-1)].map((t) => Number(t?.split('@')[1].split(' ')[0]));
    if (ok(g) || !lasts || !(to - from < lasts * 0.7)) break;
    console.log(`     (the emulator stalled: ${lasts} ms of finger in ${to - from}; again) ${JSON.stringify(g)}`);
  }
  if (!ok(g)) {
    bad += 1;
    console.log(JSON.stringify(at));
    console.log('moves heard (at, made, x):', await ev('return window.__g.heard.join(" · ")'));
    console.log('began', began, '· under the finger:', await ev('return window.__g.on'));
    console.log(sh('dumpsys window | grep -E "mCurrentFocus|Not Responding|mInputMethodTarget" | head -5; logcat -d -v time | grep -E "ANR in|E/AndroidRuntime|InputDispatcher|InputReader|WindowManager" | tail -12; date +%T.%N; true'));
    console.log('her windows:', sh(`${PADS} | grep -oE "name='[^']*'|flags=[A-Z_| ]*|frame=[^ ]*|touchableRegion=[^ ]*|inputConfig=[A-Z_| ]*|visible=[a-z]*" | head -60; true`).replace(/\n(?!name)/g, ' '));
    console.log(sh('logcat -d -v time capri:D *:S').split('\n').slice(-8).join('\n'));
  }
  console.log(`${ok(g) ? 'ok  ' : 'FAIL'} ${name}  ${JSON.stringify(g)}`);
};
// Just started, Android is still opening and closing things of its own for a while, and a touch can go to them: nothing is
// tried until one tap has reached her. Said out loud, and only here: after this, a touch that doesn't reach her is a failure.
for (let i = 1; ; i++) {
  const at = await reset();
  sh(`input tap ${at.legs[0]} ${at.legs[1]}`);
  let heard = false;
  for (let k = 0; k < 16 && !heard; k++) { await wait(500); heard = await ev('return window.__g.touch.some((t) => t.startsWith("end"))'); }
  if (heard) { console.log(`ready: tap ${i} reached her`); break; }
  await state();
  if (i === 5) throw new Error('five taps and none reached her');
}
await wait(3000); // (what she says to a tap)

await check('held by the head: her menu', (p) => hold(p.head), (g) => g.menu, 1300);
await check('held by the legs: her menu', (p) => hold(p.legs), (g) => g.menu, 1300);
await check('held while she floats: her menu', async (p) => { await ev('return window.dev.poses.play("float", { hold: 0, now: true, chat: true })'); await wait(1500); if (!await covered(p.head)) throw new Error('no touch window on her drawing'); hold(p.head); }, (g) => g.menu, 1300);
await check('a finger back and forth on her head: petted', (p) => rub(p.head, p.k), (g) => g.pets === 1 && !g.grabs, 1830);
await check('dragged by the head', (p) => drag(p.head), (g) => g.grabs === 1 && g.x > 40);
await check('dragged by the legs', (p) => drag(p.legs), (g) => g.grabs === 1 && g.x > 40);
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
