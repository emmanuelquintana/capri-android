// Reports texts missing in any of the 9 languages (es en fr pt ru vi ja de it).
//   node tools/i18n-check.mjs            -> prints the gaps, exit 0 (CI shows them as warnings)
//   node tools/i18n-check.mjs --strict   -> exit 1 if anything is missing
// Two places hold her texts:
//  1. Android strings (app/src/main/res and wear/src/main/res, values*/strings*.xml): every <string> of the base
//     values/ must exist in each values-<lang>/ (values/ is the base language itself; es, de, fr, it, ja, pt, ru, vi are the others).
//  2. The page scripts (app/src/main/assets/android/*.js): a table like { es: ..., en: ..., fr: ... } that
//     names some languages must name all 9 (a table with one or two codes is not a translation table).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const strict = process.argv.includes('--strict');
const root = new URL('..', import.meta.url).pathname;
const gaps = [];
// on purpose: Japanese timers are said with digits (3分), so clock-core's number-word table has no ja
const ALLOWED = { 'clock-core.js': ['ja'] };

// 1. strings.xml (the phone's app and the watch's app, :wear)
const readDir = (d) => readdirSync(d).filter((f) => /^strings.*\.xml$/.test(f)).map((f) => readFileSync(join(d, f), 'utf8')).join('\n');
const names = (xml) => new Set([...xml.matchAll(/<(string|plurals|string-array)\s+name="([^"]+)"([^>]*)>/g)].filter((m) => !/translatable="false"/.test(m[3])).map((m) => m[2]));
for (const mod of ['app/src/main/res', 'wear/src/main/res']) {
  const res = join(root, mod);
  const base = names(readDir(join(res, 'values')));
  const baseLang = readdirSync(res).filter((d) => /^values-[a-z]{2}$/.test(d)).map((d) => d.slice(7));
  for (const lang of LANGS) {
    if (!baseLang.includes(lang)) continue; // the base values/ is already that language
    const have = names(readDir(join(res, `values-${lang}`)));
    for (const n of base) if (!have.has(n)) gaps.push(`strings (${mod}): «${n}» falta en ${lang}`);
  }
  for (const lang of baseLang) if (!LANGS.includes(lang)) gaps.push(`strings (${mod}): values-${lang} no es uno de los 9 idiomas`);
}

// 2. page scripts: a block of consecutive lines that start with a language code
const js = join(root, 'app/src/main/assets/android');
const KEY = /(?:^|[\s,{(])['"]?(es|en|fr|pt|ru|vi|ja|de|it)['"]?\s*:/g;
for (const f of readdirSync(js).filter((x) => x.endsWith('.js')).sort()) {
  const lines = readFileSync(join(js, f), 'utf8').split('\n');
  let block = [];
  const flush = () => {
    const seen = new Set([...block.map((b) => b.lang), ...(ALLOWED[f] || [])]);
    if (seen.size >= 3 && seen.size < LANGS.length) {
      gaps.push(`${f}:${block[0].line}: faltan ${LANGS.filter((l) => !seen.has(l)).join(', ')}`);
    }
    block = [];
  };
  lines.forEach((l, i) => {
    // search queries ("q") are meant to be partial, and a line with a `|| 'fallback'` already names its fallback
    const found = /^\s*"q":|\|\|\s*['"]/.test(l) ? [] : [...l.matchAll(KEY)].map((m) => m[1]);
    if (!found.length) { flush(); return; }
    for (const lang of found) {
      if (block.some((b) => b.lang === lang)) flush(); // a second table starts
      block.push({ lang, line: i + 1 });
    }
  });
  flush();
}

if (!gaps.length) console.log('Los 9 idiomas están completos.');
else {
  console.log(`${gaps.length} textos sin traducir:`);
  for (const g of gaps) console.log(` - ${g}`);
}
process.exit(strict && gaps.length ? 1 : 0);
