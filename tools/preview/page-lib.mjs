import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ASSETS=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..','..','app','src','main','assets');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
export async function open(file,{store={},lang='es-ES'}={}) {
  const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await b.newContext({viewport:{width:412,height:915},locale:lang,hasTouch:true});
  await ctx.route('https://appassets.androidplatform.net/**',r=>{const rel=decodeURIComponent(new URL(r.request().url()).pathname);const f=path.join(ASSETS,rel);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:'nf'});r.fulfill({status:200,contentType:TYPES[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)});});
  await ctx.addInitScript({path:path.join(path.dirname(new URL(import.meta.url).pathname),'mock-native.js')});
  const errs=[]; const pg=await ctx.newPage();
  pg.on('pageerror',e=>errs.push('pageerror: '+e.message));
  pg.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push('console: '+m.text().slice(0,200));});
  pg.on('dialog',d=>d.accept());
  await pg.goto('https://appassets.androidplatform.net/android/'+file);
  await pg.waitForTimeout(1200);
  return {b,ctx,pg,errs,reload:async()=>{await pg.reload();await pg.waitForTimeout(1200);}};
}
export const dump=(pg)=>pg.evaluate(()=>[...document.querySelectorAll('button,input,select,textarea,a')].filter(e=>e.offsetParent!==null).map(e=>`${e.tagName.toLowerCase()}${e.id?'#'+e.id:''}${e.type&&e.tagName==='INPUT'?'['+e.type+']':''} «${(e.innerText||e.value||e.placeholder||e.getAttribute('aria-label')||'').trim().slice(0,40)}»`));
export const body=(pg)=>pg.evaluate(()=>document.body.innerText);
