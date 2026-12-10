// node tools/tests/phone-act-core.test.mjs   (Capri and your phone: messages, yes/no after "¿lo envío?", search in other places)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, yesNo, searchParse } from '../../app/src/main/assets/android/phone-act-core.js';

// ---- messages
const MSG = [
  ['mándale a Ana por WhatsApp que ya voy', { app: 'whatsapp', pkg: 'com.whatsapp', who: 'Ana', body: 'ya voy' }],
  ['envíale un SMS a mamá diciendo que llego tarde', { app: 'sms', who: 'mamá', body: 'llego tarde' }],
  ['text Mike saying I\'m outside', { app: 'sms', who: 'Mike', body: 'I\'m outside' }],
  ['dis à Léa sur WhatsApp que j\'arrive', { app: 'whatsapp', who: 'Léa', body: 'j\'arrive' }],
  ['manda pra Ju no zap que cheguei', { app: 'whatsapp', who: 'Ju', body: 'cheguei' }],
  ['dile a Ana que ya voy', { app: 'sms', who: 'Ana', body: 'ya voy' }],
  ['send Anna a message on Telegram saying hi', { app: 'telegram', who: 'Anna', body: 'hi' }],
  ['mándale a Ana por WhatsApp', { app: 'whatsapp', who: 'Ana', body: '' }],
  ['por favor mándale a mi mamá por WhatsApp que llego', { app: 'whatsapp', who: 'mi mamá', body: 'llego' }],
];
for (const [said, want] of MSG) {
  test(`mensaje: «${said}»`, () => {
    const p = parseMessage(said);
    assert.ok(p, 'no entendió que es un mensaje');
    for (const [k, v] of Object.entries(want)) assert.equal(p[k], v, k);
  });
}

// not messages: no body, a question about an app, a mention, a plain chat sentence
for (const said of ['mándame un mensaje de texto', '¿qué es WhatsApp?', 'tell me that it is cold', 'hola Capri, ¿cómo estás?', 'busca recetas', 'dile que llueve', 'abre WhatsApp']) {
  test(`no es mensaje: «${said}»`, () => { assert.equal(parseMessage(said), null, JSON.stringify(parseMessage(said))); });
}

// ---- yes / no
const YES = ['sí', 'Sí, envíalo', 'Ja, schick es', 'oui, envoie-le', 'da, отправляй', 'sí manda ya', 'dale', 'ok', 'send it', 'go ahead', 'oui', 'envoie', 'sim', 'да', 'отправляй', 'gửi đi', 'はい', '送って', 'ja', 'schick es', 'sì', 'yes'];
const NO = ['no', 'cancela', 'déjalo', 'nope', 'cancel', 'non', 'não', 'нет', 'không', 'いいえ', 'nein', 'no lo envíes', 'mejor no'];
const NOT_YN = ['hola', 'sí, pero cuéntame más sobre eso', 'ya voy', 'mándalo mañana por favor de una vez', ''];
for (const s of YES) test(`sí: «${s}»`, () => { assert.equal(yesNo(s), 'yes'); });
for (const s of NO) test(`no: «${s}»`, () => { assert.equal(yesNo(s), 'no'); });
for (const s of NOT_YN) test(`ni sí ni no: «${s}»`, () => { assert.equal(yesNo(s), null); });

// ---- search (the engine word is required)
const SEARCH = [
  ['busca pizzerías en el mapa', { engine: 'maps', query: 'pizzerías' }],
  ['busca Mexican food en Google Maps', { engine: 'maps', query: 'Mexican food' }],
  ['cómo llego a la estación central', { engine: 'maps', query: 'estación central' }],
  ['how do I get to Central Park', { engine: 'maps', query: 'Central Park' }],
  ['comment aller à Montmartre', { engine: 'maps', query: 'Montmartre' }],
  ['como chego na Avenida Paulista', { engine: 'maps', query: 'Avenida Paulista' }],
  ['wie komme ich zum Hauptbahnhof', { engine: 'maps', query: 'Hauptbahnhof' }],
  ['come arrivo a Roma', { engine: 'maps', query: 'Roma' }],
  ['найди кофейню на карте', { engine: 'maps', query: 'кофейню' }],
  ['tìm quán phở trên Google Maps', { engine: 'maps', query: 'quán phở' }],
  ['渋谷を地図で探して', { engine: 'maps', query: '渋谷' }],
  ['busca zapatos en Amazon', { engine: 'amazon', query: 'zapatos' }],
  ['busca Duolingo en Play Store', { engine: 'play', query: 'Duolingo' }],
  ['busca Mozart en Wikipedia', { engine: 'wikipedia', query: 'Mozart' }],
  ['busca gatitos en Instagram', { engine: 'instagram', query: 'gatitos' }],
  ['busca bailes en TikTok', { engine: 'tiktok', query: 'bailes' }],
  ['search for lamps on Amazon', { engine: 'amazon', query: 'lamps' }],
  ['cherche des chaussures sur Amazon', { engine: 'amazon', query: 'des chaussures' }],
];
for (const [said, want] of SEARCH) {
  test(`buscar: «${said}»`, () => {
    const r = searchParse(said);
    assert.ok(r, 'no entendió la búsqueda');
    assert.equal(r.engine, want.engine);
    assert.equal(r.query, want.query);
  });
}
for (const said of ['busca recetas', 'busca recetas en Google', 'busca en YouTube gatos', 'busca Madrid', 'busca el mapa del tesoro', 'cómo llego', 'qué es el mapa de Europa', 'busca en el mapa', 'pon música']) {
  test(`no es búsqueda con motor: «${said}»`, () => { assert.equal(searchParse(said), null, JSON.stringify(searchParse(said))); });
}
