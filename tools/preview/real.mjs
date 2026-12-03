// Runs the Android page in Chromium at a phone's size, with a stand-in for the Kotlin side, and
// takes screenshots: her intro, a Claude session (the desktop's demo), her menu, a drag.
//
//   node tools/preview/run.mjs [out dir]
//
// Served from https://appassets.androidplatform.net like the app serves it (HostBridge.kt), so paths match.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// playwright from the project, or from wherever node finds it (NODE_PATH)
const { chromium } = createRequire(import.meta.url)('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(here, '..', '..', 'app', 'src', 'main', 'assets');
const OUT = path.resolve(process.argv[2] || path.join(here, 'out'));
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({
  viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: false, hasTouch: true, locale: 'es-ES',
});
const SKD = process.env.SKINS_DIR; // folder with <id>.png community skins (tools/preview/closet.mjs does the same)
const SKIN_IDS = SKD ? fs.readdirSync(SKD).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)) : [];
await context.route('https://appassets.androidplatform.net/**', (route) => {
  const rel = decodeURIComponent(new URL(route.request().url()).pathname);
  if (SKD && rel === '/skins/index.json') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SKIN_IDS.map((id) => ({ id, name: { es: id }, author: 'x', method: 'mano', own2: id !== 'ichigo', category: 'anime', added: '2026-11-27T00:00:00Z' }))) });
  const sk = SKD && rel.match(/^\/skins\/([a-z0-9-]+)\.png$/);
  if (sk && fs.existsSync(path.join(SKD, sk[1] + '.png'))) return route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(SKD, sk[1] + '.png')) });
  const file = path.join(ASSETS, rel);
  if (!file.startsWith(ASSETS) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
  route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
});
await context.addInitScript({ path: path.join(here, 'mock-native.js') });

const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) errors.push(`${msg.type()}: ${msg.text()}`);
});
// a phone's wallpaper behind her, as the overlay sits over your apps
await page.goto('https://appassets.androidplatform.net/capri/src/renderer/index.html');
await page.evaluate(() => { document.documentElement.style.background = 'linear-gradient(160deg, #2b3a55, #13131c)'; });

const shot = async (name, wait = 0) => {
  if (wait) await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log('shot', name);
};


await page.waitForTimeout(14000);
await page.evaluate(() => window.__capri.emit('config:changed', '{}'));
if (process.env.KB) {
  const st = () => page.evaluate(() => { const e = document.getElementById('sprite'); return [e.style.getPropertyValue('opacity'), e.style.getPropertyValue('visibility'), getComputedStyle(e).opacity]; });
  console.log('KB before', await st());
  await page.evaluate(() => window.__capri.emit('ime:change', JSON.stringify({ height: 600 })));
  await page.waitForTimeout(300);
  console.log('KB up 0.3s', await st());
  await page.waitForTimeout(2500);
  console.log('KB up 2.8s', await st());
  await page.evaluate(() => window.__capri.emit('ime:change', JSON.stringify({ height: 0 })));
  await page.waitForTimeout(1000);
  console.log('KB down', await st()); await page.waitForTimeout(3000); console.log('KB down+3s', await st());
}
const names = (process.argv[3] || 'sirvienta').split(',');
for (const n of names) {
  await page.evaluate((n) => { const w = window.dev.wardrobe; w.wear({ outfit: n }); }, n);
  await page.waitForTimeout(2500);
  const box = await page.locator('#sprite').boundingBox();
  await page.evaluate(() => { document.querySelectorAll('.bubble, #bubble, .capri__bubble').forEach((e) => { e.style.visibility = 'hidden'; }); });
  await page.locator('#sprite').screenshot({ path: path.join(OUT, `real-${n}.png`), omitBackground: true });
  console.log('shot', n, JSON.stringify(box));
}
console.log(errors.join('\n'));
await browser.close();
