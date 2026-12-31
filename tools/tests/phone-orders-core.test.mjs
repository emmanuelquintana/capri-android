// node tools/tests/phone-orders-core.test.mjs   (Voice orders on the phone: volume, status, clipboard, settings pages, chained orders)
import test from 'node:test';
import assert from 'node:assert/strict';
import { askedPhone, phoneLine, splitPhoneChain } from '../../app/src/main/assets/android/phone-orders-core.js';

// ---- volume: a number, a level, or a step ("un poco", "mucho")
const VOLUME = [
  ['volumen al 50', { what: 'volume', level: 50 }],
  ['pon el volumen al 30 por ciento', { what: 'volume', level: 30 }],
  ['pon el volumen a la mitad', { what: 'volume', level: 50 }],
  ['volumen al máximo', { what: 'volume', level: 100 }],
  ['volumen al mínimo', { what: 'volume', level: 5 }],
  ['sube un poco el volumen', { what: 'volume', delta: 5 }],
  ['baja mucho el volumen', { what: 'volume', delta: -25 }],
  ['baja un poco el volumen', { what: 'volume', delta: -5 }],
  ['set volume to fifty', { what: 'volume', level: 50 }],
  ['volume at max', { what: 'volume', level: 100 }],
  ['turn the volume down a little', { what: 'volume', delta: -5 }],
  ['turn up the volume a lot', { what: 'volume', delta: 25 }],
  ['monte un peu le volume', { what: 'volume', delta: 5 }],
  ['baisse le volume à 30', { what: 'volume', level: 30 }],
  ['aumenta o volume para 70', { what: 'volume', level: 70 }],
  ['Lautstärke auf 40', { what: 'volume', level: 40 }],
  ['Lautstärke ein bisschen leiser', { what: 'volume', delta: -5 }],
  ['громкость на 30', { what: 'volume', level: 30 }],
  ['alza il volume al massimo', { what: 'volume', level: 100 }],
];
for (const [said, want] of VOLUME) {
  test(`volumen: «${said}»`, () => { assert.deepEqual(askedPhone(said), want); });
}

// the plain ones stay with the media keys (chat.js), and a negation or a question is not an order
const NOT_VOLUME = ['sube el volumen', 'baja el volumen', 'mute', 'silencia', '¿cuál es el volumen?', 'no subas el volumen mucho', 'volumen 150', 'tengo mucho sueño', 'dame un temporizador de 5 minutos'];
for (const said of NOT_VOLUME) {
  test(`no es volumen: «${said}»`, () => { assert.equal(askedPhone(said), null, JSON.stringify(askedPhone(said))); });
}

// ---- status: battery, storage, memory, the whole phone
const STATUS = [
  ['cómo está mi teléfono', { what: 'status', info: 'all' }],
  ['estado del teléfono', { what: 'status', info: 'all' }],
  ['cuánta batería me queda', { what: 'status', info: 'battery' }],
  ['cuanta bateria me queda', { what: 'status', info: 'battery' }],
  ['cuánto espacio libre tengo', { what: 'status', info: 'storage' }],
  ['cuánta memoria', { what: 'status', info: 'ram' }],
  ['how much battery do I have left', { what: 'status', info: 'battery' }],
  ['how much free storage', { what: 'status', info: 'storage' }],
  ['combien de batterie il me reste', { what: 'status', info: 'battery' }],
  ['quanta bateria eu tenho', { what: 'status', info: 'battery' }],
  ['wie viel Akku habe ich noch', { what: 'status', info: 'battery' }],
];
for (const [said, want] of STATUS) {
  test(`estado: «${said}»`, () => { assert.deepEqual(askedPhone(said), want); });
}
// a reminder about the battery, a saver mode, a plain statement: not a question for the phone
const NOT_STATUS = ['avísame cuando la batería esté al 20', 'ahorro de batería', 'la batería del teléfono está al 20 por ciento', 'cuánto cuesta una batería para mi carro', 'how much is a battery for a Tesla'];
for (const said of NOT_STATUS) {
  test(`no es estado: «${said}»`, () => { assert.equal(askedPhone(said), null, JSON.stringify(askedPhone(said))); });
}

// ---- clipboard: asked for, not pasted, not explained
const CLIP = ['qué copié', 'qué tengo en el portapapeles', 'lee el portapapeles', 'what did I copy', "what's in my clipboard"];
for (const said of CLIP) {
  test(`portapapeles: «${said}»`, () => { assert.deepEqual(askedPhone(said), { what: 'clipboard' }); });
}
for (const said of ['pega lo que copié', 'qué es el portapapeles']) {
  test(`no es portapapeles: «${said}»`, () => { assert.equal(askedPhone(said), null); });
}

// ---- settings pages, opened (Actions.kt settings())
const SETTINGS = [
  ['abre el wifi', { what: 'settings', page: 'wifi' }],
  ['abre los ajustes de bluetooth', { what: 'settings', page: 'bluetooth' }],
  ['abre el modo avión', { what: 'settings', page: 'airplane' }],
  ['ajustes de pantalla', { what: 'settings', page: 'display' }],
  ['ajustes de sonido', { what: 'settings', page: 'sound' }],
  ['abre ajustes de batería', { what: 'settings', page: 'battery' }],
  ['open the wifi settings', { what: 'settings', page: 'wifi' }],
  ['open battery settings', { what: 'settings', page: 'battery' }],
  ['abre ajustes de fecha y hora', { what: 'settings', page: 'date' }],
];
for (const [said, want] of SETTINGS) {
  test(`ajustes: «${said}»`, () => { assert.deepEqual(askedPhone(said), want); });
}
for (const said of ['abre WhatsApp', 'abre la pantalla de Netflix', 'modo avión', '¿qué es el wifi?']) {
  test(`no es un ajuste: «${said}»`, () => { assert.equal(askedPhone(said), null, JSON.stringify(askedPhone(said))); });
}

// ---- chained orders: every part an order, or the sentence stays as it was
// (listen.js asks her chat too: "abre X" and the plain media keys "sube el volumen" are that chat's; stood in for here)
const isOrder = (part) => Boolean(askedPhone(part)) || /^abre /i.test(part) || /^(?:sube|baja) el volumen$/i.test(part);
test('cadena: «abre WhatsApp y sube el volumen»', () => {
  assert.deepEqual(splitPhoneChain('abre WhatsApp y sube el volumen', isOrder), ['abre WhatsApp', 'sube el volumen']);
});
test('cadena: «abre el wifi y luego baja un poco el volumen»', () => {
  assert.deepEqual(splitPhoneChain('abre el wifi y luego baja un poco el volumen', isOrder), ['abre el wifi', 'baja un poco el volumen']);
});
test('cadena: «abre Discord, sube el volumen»', () => {
  assert.deepEqual(splitPhoneChain('abre Discord, sube el volumen', isOrder), ['abre Discord', 'sube el volumen']);
});
for (const said of ['Tusa y Karol G', 'abre WhatsApp y dile a Ana que llego', 'abre WhatsApp y sube el volumen y baja la luz y más y más']) {
  test(`no es cadena: «${said}»`, () => { assert.equal(splitPhoneChain(said, isOrder), null); });
}
test('una frase con «y» dentro de una orden no se parte: «volumen al 50 y el wifi» queda entera', () => {
  assert.equal(askedPhone('volumen al 50 y el wifi'), null);
});

// ---- her line for what came back
test('frase: volumen', () => { assert.deepEqual(phoneLine('es', { what: 'volume', ok: true, level: 50 }), { line: 'Volumen al 50.', face: 'smug' }); });
test('frase: volumen sin permiso o sin respuesta', () => { assert.equal(phoneLine('en', { what: 'volume', ok: false }).face, 'aside'); });
test('frase: batería cargando', () => {
  const r = phoneLine('en', { what: 'status', info: 'battery', battery: { percent: 80, charging: true } });
  assert.equal(r.line, 'You have 80% battery, charging.');
});
test('frase: todo el teléfono', () => {
  const r = phoneLine('es', { what: 'status', info: 'all', battery: { percent: 64, charging: false }, storage: { freeBytes: 12 * 1024 ** 3, totalBytes: 128 * 1024 ** 3 }, ram: { availBytes: 2.5 * 1024 ** 3, totalBytes: 8 * 1024 ** 3 } });
  assert.equal(r.line, 'Tienes 64 % de batería. Te quedan 12 GB libres de 128 GB. Memoria libre: 2.5 GB de 8 GB.');
});
test('frase: portapapeles vacío o bloqueado', () => {
  assert.equal(phoneLine('es', { what: 'clipboard', text: '' }).line, 'No puedo leer el portapapeles con la app en segundo plano.');
});
test('frase: portapapeles con texto, cortado', () => {
  const r = phoneLine('es', { what: 'clipboard', text: 'a'.repeat(400) });
  assert.equal(r.line, `Copiaste: «${'a'.repeat(300)}…».`);
});
test('frase: ajuste abierto y ajuste que no abrió', () => {
  assert.equal(phoneLine('fr', { what: 'settings', page: 'wifi', ok: true }).line, 'J’ouvre le Wi-Fi.');
  assert.equal(phoneLine('de', { what: 'settings', page: 'wifi', ok: false }).face, 'aside');
});
test('frase: idioma que no conozco cae en inglés', () => {
  assert.equal(phoneLine('xx', { what: 'volume', ok: true, level: 10 }).line, 'Volume at 10.');
});

// ---- (1.17) «hazte más grande»: su tamaño. El volumen y el brillo siguen siendo suyos, y la frase de tamaño no es volumen
test('tamaño: «hazte más grande» y sus niveles, no el volumen', () => {
  assert.deepEqual(askedPhone('hazte más grande'), { what: 'size', dir: 'up', steps: 1 });
  assert.deepEqual(askedPhone('ponte mucho más chica'), { what: 'size', dir: 'down', steps: 2 });
  assert.deepEqual(askedPhone('hazte lo más pequeña posible'), { what: 'size', level: 0.35 });
  assert.deepEqual(askedPhone('tamaño normal'), { what: 'size', level: 0.6 });
});
test('volumen y brillo siguen siendo suyos con «tamaño» cerca', () => {
  assert.deepEqual(askedPhone('sube un poco el volumen'), { what: 'volume', delta: 5 });
  assert.deepEqual(askedPhone('baja un poco el volumen'), { what: 'volume', delta: -5 });
  assert.equal(askedPhone('sube el brillo'), null);
  assert.equal(askedPhone('aumenta el tamaño de la letra'), null);
  assert.equal(askedPhone('más grande'), null);
});
