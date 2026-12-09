// Checks the wardrobe's catalog (assets/capri/assets/capri/wardrobe/catalog.json) against the drawings in that
// folder: node tools/wardrobe-catalog.mjs
//
// A new official outfit or accessory only needs its picture (outfit-<id>.png / acc-<id>.png, from
// tools/fit-assets.py) in that folder: the app lists it, counts it and marks it «Nuevo» by itself. A row in
// catalog.json is only for its category («cat»: casual, anime, fantasia, gamer, cyberpunk, navidad), the
// version it came in («since») and its names in every language («n»). Without a row it shows as an everyday one, in English.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'src', 'main', 'assets', 'capri', 'assets', 'capri', 'wardrobe');
const cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8'));
const files = fs.readdirSync(dir);
const LANGS = ['es', 'en', 'fr', 'pt', 'ru'];
let bad = 0;
const say = (m) => { bad++; console.log(m); };
for (const [kind, prefix, rows] of [['outfit', 'outfit-', cat.outfits], ['acc', 'acc-', cat.accessories]]) {
  for (const f of files.filter((x) => x.startsWith(prefix) && x.endsWith('.png'))) {
    const id = f.slice(prefix.length, -4);
    if (!rows.some((r) => r.id === id)) say(`sin fila en catalog.json: ${f} (se verá como uno de diario, en inglés)`);
  }
  for (const r of rows) {
    if (!files.includes(`${prefix}${r.id}.png`) && !(kind === 'outfit' && r.id === 'default') && kind === 'outfit') say(`sin dibujo: ${prefix}${r.id}.png (saldrá como «pronto»)`);
    for (const l of LANGS) if (!r.n?.[l]) say(`${kind} ${r.id}: falta el nombre en ${l}`);
    if (!r.cat || !r.since) say(`${kind} ${r.id}: falta cat o since`);
  }
}
console.log(bad ? `${bad} aviso(s)` : `todo en orden: ${cat.outfits.length} conjuntos, ${cat.accessories.length} accesorios`);
