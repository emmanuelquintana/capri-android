// The free AI rotation (free-ai.js) against the real services, from CI: 15 messages in a row as a
// chatty user would send them, and a look at a picture. Prints who answered and how fast.
import { freeChat } from '../../app/src/main/assets/android/free-ai.js';
import zlib from 'node:zlib';
const persona = 'Eres Capri, una compañera de escritorio ciberpunk, juguetona y cariñosa. Responde corto, en español. '.repeat(40);
const asks = ['hola capri', '¿cuánto es 17 por 23?', 'dime un dato curioso de Marte', '¿qué día es Navidad?', 'cuéntame un chiste corto',
  '¿cuál es la capital de Australia?', 'recomiéndame un anime', '¿cómo estás?', 'traduce "good night" al español', '¿cuántos minutos tiene un día?',
  'dime algo bonito', '¿qué es la fotosíntesis? en una frase', '¿quién pintó la Mona Lisa?', 'adiós capri', 'otra vez hola'];
const history = [];
let ok = 0;
for (const ask of asks) {
  const t0 = Date.now();
  let first = null;
  history.push({ role: 'user', content: ask });
  try {
    const text = await freeChat(fetch, [{ role: 'system', content: persona }, ...history.slice(-8)], () => { first ??= Date.now() - t0; }, AbortSignal.timeout(90000), { log: (t) => console.log('   ·', t) });
    history.push({ role: 'assistant', content: text });
    ok++;
    console.log(`${ask} -> first word ${first} ms, total ${Date.now() - t0} ms | ${text.replace(/\s+/g, ' ').slice(0, 120)}`);
  } catch (e) {
    history.pop();
    console.log(`${ask} -> FAILED after ${Date.now() - t0} ms: ${e.code} ${e.message.slice(0, 120)}`);
  }
}
// a red square, as her look sends a screen picture
const w = 64, raw = Buffer.concat(Array.from({ length: w }, () => Buffer.from([0, ...Array(w).fill([0xdd, 0x11, 0x11]).flat()])));
const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(t), d]); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0); return Buffer.concat([len, body, crc]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(w, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
const t0 = Date.now();
try {
  const text = await freeChat(fetch, [{ role: 'user', content: [{ type: 'text', text: '¿De qué color es esta imagen? Una palabra.' }, { type: 'image_url', image_url: { url: `data:image/png;base64,${png.toString('base64')}` } }] }], () => {}, AbortSignal.timeout(90000), { log: (t) => console.log('   ·', t) });
  console.log(`picture -> ${Date.now() - t0} ms | ${text.slice(0, 80)}`);
} catch (e) { console.log(`picture -> FAILED ${e.code} ${e.message.slice(0, 120)}`); }
console.log(`${ok}/${asks.length} answered`);
