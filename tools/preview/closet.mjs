// Opens the app's Vestuario screen (closet.html) in Chromium with a stand-in for ClosetActivity and takes
// pictures: node tools/preview/closet.mjs [out dir] [tab:outfits|things|effects] [outfit,outfit…]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(here, '..', '..', 'app', 'src', 'main', 'assets');
const OUT = path.resolve(process.argv[2] || path.join(here, 'out'));
const TAB = process.argv[3] || 'outfits';
const ONLY = (process.argv[4] || '').split(',').filter(Boolean);
const SKD = process.env.SKINS_DIR; // folder with <id>.png community skins (id.png); ids ending in -1m are «1 mano»
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, locale: 'es-ES' });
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
await context.addInitScript(() => {
  window.__saved = [];
  window.CapriCloset = {
    config: () => JSON.stringify({ appLang: 'es', look: {}, unlocked: [] }),
    save: (l) => window.__saved.push(l), log: () => {}, onScreen: () => {}, done: () => {},
    skins: () => '[]', skinAdd: () => 'ok', skinDrop: () => {},
  };
});
const page = await context.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message, (e.stack||'')));
page.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text()); });
await page.goto('https://appassets.androidplatform.net/android/closet.html');
await page.waitForFunction(() => window.__closet, null, { timeout: 20000 });
await page.waitForTimeout(1500);
if (TAB !== 'outfits') await page.evaluate((t) => window.__closet.tab?.(t), TAB);
if (process.env.WEAR) { await page.evaluate((w) => window.__closet.wear(JSON.parse(w)), process.env.WEAR); await page.waitForTimeout(1200); }
if (process.env.SCROLL) await page.evaluate((y) => { document.querySelector('.wardrobe__body').scrollTop = Number(y); }, process.env.SCROLL);
if (process.env.CLICK) { await (process.env.CLICK.startsWith('#') ? page.locator(process.env.CLICK) : page.getByText(process.env.CLICK, { exact: true })).first().click(); await page.waitForTimeout(500); }
console.log("scrollTop", await page.evaluate(() => document.querySelector(".wardrobe__body").scrollTop));
await page.screenshot({ path: path.join(OUT, `closet-${TAB}${process.env.TAG || ''}.png`) });
for (const id of ONLY) {
  await page.evaluate((o) => window.__closet.wear({ outfit: o }), id);
  await page.waitForTimeout(700);
  await page.locator('.stage').screenshot({ path: path.join(OUT, `outfit-${id}.png`) });
}
await browser.close();
