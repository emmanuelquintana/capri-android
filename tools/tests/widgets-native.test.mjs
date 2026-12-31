// (1.18, «Widgets a tu medida») sanity of the native side, read as text (no Android SDK here):
// the three providers are declared and have their xml and layout, the ids and strings the Kotlin uses exist,
// and the page «widgets» is wired in PageActivity and HostBridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const main = join(root, 'app/src/main');
const kt = (name) => join(main, 'java/io/github/emmanuelquintana/capri', name);
const res = (...p) => join(main, 'res', ...p);
const read = (p) => readFileSync(p, 'utf8');

const SIZES = ['s', 'm', 'l'];
const PROVIDERS = SIZES.map((s) => `CapriCustom${s.toUpperCase()}`);
const NATIVE_KT = ['CustomWidgets.kt', 'WidgetPickActivity.kt'];
const LOCALE_DIRS = ['values', 'values-es', 'values-fr', 'values-pt', 'values-ru', 'values-vi', 'values-ja', 'values-de', 'values-it']
  .filter((d) => existsSync(res(d)));

// every string name defined in a res folder (all its strings*.xml files)
function stringNames(dir) {
  const names = new Set();
  for (const f of readdirSync(res(dir))) {
    if (!/^strings.*\.xml$/.test(f)) continue;
    for (const m of read(res(dir, f)).matchAll(/<string\s+name="([^"]+)"/g)) names.add(m[1]);
  }
  return names;
}

// every @+id/x defined in the custom widget layouts
function layoutIds() {
  const ids = new Set();
  for (const s of SIZES) for (const m of read(res('layout', `widget_custom_${s}.xml`)).matchAll(/@\+id\/([A-Za-z0-9_]+)/g)) ids.add(m[1]);
  return ids;
}

test('three custom providers are declared in the manifest, each with its xml and layout', () => {
  const manifest = read(join(main, 'AndroidManifest.xml'));
  for (const s of SIZES) {
    const cls = `CapriCustom${s.toUpperCase()}`;
    const block = manifest.match(new RegExp(`<receiver\\s+android:name="\\.${cls}"[\\s\\S]*?</receiver>`));
    assert.ok(block, `${cls} is declared as a receiver`);
    assert.match(block[0], /android:exported="true"/, `${cls} is exported like the other widgets`);
    assert.match(block[0], /APPWIDGET_UPDATE/, `${cls} listens to APPWIDGET_UPDATE`);
    assert.match(block[0], new RegExp(`@xml/capri_widget_custom_${s}"`), `${cls} points to its provider xml`);
    assert.ok(existsSync(res('xml', `capri_widget_custom_${s}.xml`)), `res/xml/capri_widget_custom_${s}.xml exists`);
    assert.ok(existsSync(res('layout', `widget_custom_${s}.xml`)), `res/layout/widget_custom_${s}.xml exists`);
    const xml = read(res('xml', `capri_widget_custom_${s}.xml`));
    assert.match(xml, new RegExp(`@layout/widget_custom_${s}"`), `the ${s} provider draws its own layout`);
    assert.match(xml, /android:configure="io\.github\.emmanuelquintana\.capri\.WidgetPickActivity"/, `${cls} configures with WidgetPickActivity`);
  }
  const customKt = read(kt('CustomWidgets.kt'));
  for (const cls of PROVIDERS) assert.ok(customKt.includes(`class ${cls} `), `${cls} is a class in CustomWidgets.kt`);
  assert.match(manifest, /android:name="\.WidgetPickActivity"/, 'WidgetPickActivity is declared');
});

test('every R.id used by the native widget code exists in the custom layouts', () => {
  const ids = layoutIds();
  for (const f of NATIVE_KT) {
    for (const m of read(kt(f)).matchAll(/R\.id\.([A-Za-z0-9_]+)/g)) {
      assert.ok(ids.has(m[1]), `R.id.${m[1]} (${f}) is in widget_custom_{s,m,l}.xml`);
    }
  }
});

test('every row and button slot the code can touch exists in its size layout', () => {
  const slots = { s: { rows: 2, buttons: 0 }, m: { rows: 3, buttons: 2 }, l: { rows: 5, buttons: 4 } };
  for (const s of SIZES) {
    const ids = new Set([...read(res('layout', `widget_custom_${s}.xml`)).matchAll(/@\+id\/([A-Za-z0-9_]+)/g)].map((m) => m[1]));
    for (let i = 1; i <= slots[s].rows; i++) {
      for (const suffix of ['', 't', 'c']) assert.ok(ids.has(`cw_r${i}${suffix}`), `widget_custom_${s} has cw_r${i}${suffix}`);
    }
    for (let i = 1; i <= slots[s].buttons; i++) assert.ok(ids.has(`cw_b${i}`), `widget_custom_${s} has cw_b${i}`);
  }
});

test('every R.string used by the native widget code exists in values and in all the locales', () => {
  const used = new Set();
  for (const f of NATIVE_KT) for (const m of read(kt(f)).matchAll(/R\.string\.([A-Za-z0-9_]+)/g)) used.add(m[1]);
  // MainActivity names the entry's title and line too
  for (const m of read(kt('MainActivity.kt')).matchAll(/R\.string\.(widgets_title|p_widgets_how)\b/g)) used.add(m[1]);
  assert.ok(used.size >= 9, 'the native code uses the new strings');
  for (const dir of LOCALE_DIRS) {
    const have = stringNames(dir);
    for (const name of used) assert.ok(have.has(name), `${name} exists in res/${dir}`);
  }
});

test('the custom layouts and drawables the Kotlin names exist', () => {
  for (const f of NATIVE_KT) {
    for (const m of read(kt(f)).matchAll(/R\.layout\.([A-Za-z0-9_]+)/g)) assert.ok(existsSync(res('layout', `${m[1]}.xml`)), `R.layout.${m[1]}`);
    for (const m of read(kt(f)).matchAll(/R\.drawable\.([A-Za-z0-9_]+)/g)) assert.ok(existsSync(res('drawable', `${m[1]}.xml`)) || existsSync(res('drawable', `${m[1]}.png`)), `R.drawable.${m[1]}`);
  }
  for (const n of ['widget_custom_bg', 'widget_custom_border']) assert.ok(existsSync(res('drawable', `${n}.xml`)), n);
});

test('the page «widgets» is wired in PageActivity and in HostBridge page:open', () => {
  const page = read(kt('PageActivity.kt'));
  const pages = page.match(/PAGES = setOf\(([^)]*)\)/);
  assert.ok(pages, 'PageActivity has its PAGES set');
  assert.match(pages[1], /"widgets"/, '"widgets" is in PAGES');
  const bridge = read(kt('HostBridge.kt'));
  assert.match(bridge, /"page:open" -> [\s\S]*?it == "widgets"/, 'page:open allows "widgets"');
});

test('HostBridge answers the four widget calls', () => {
  const bridge = read(kt('HostBridge.kt'));
  for (const method of ['widget:sync', 'widget:pin', 'widget:placed', 'widget:remove']) {
    assert.ok(bridge.includes(`"${method}" ->`), `${method} is a case`);
  }
});

test('CapriWidget.update redraws the custom widgets in both places of its chain', () => {
  const src = read(kt('CapriWidget.kt'));
  const calls = src.match(/CustomWidgets\.updateAll\(app\)/g) || [];
  assert.equal(calls.length, 2, 'updateAll runs in the early return and in the normal chain');
});
