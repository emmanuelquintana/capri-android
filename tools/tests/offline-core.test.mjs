import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, NEEDS, CAN, isOffline, needOf, offlineLine, askedOffline, capabilitiesLine, offlineGate } from '../../app/src/main/assets/android/offline-core.js';

const OFF = { onLine: false };
const ON = { onLine: true };

test('isOffline is true only when onLine is false', () => {
  assert.equal(isOffline(OFF), true);
  assert.equal(isOffline(ON), false);
  assert.equal(isOffline({}), false);
  assert.equal(isOffline(null), false);
  assert.equal(isOffline(undefined), false); // no navigator in Node: not offline
});

test('needOf classifies in several languages', () => {
  const cases = {
    music: ['pon música de Shakira', 'pon la canción de Spotify', 'play music', 'mets de la musique', 'toca una canción', 'spiel Musik', 'metti una canzone', 'включи музыку', 'bật nhạc', '音楽をかけて'],
    web: ['busca en internet cómo funciona un motor', 'busca en Google zapatos', 'investiga la fotosíntesis', 'search the web for volcanoes', 'cherche sur internet la recette', 'suche im Internet nach Katzen', 'ищи в интернете', 'ネットで調べて'],
    news: ['dime las noticias', 'what is the news', 'lis les actualités', 'leia as notícias', 'новости', 'tin tức hôm nay', 'ニュースを教えて', 'zeig mir Nachrichten', 'le notizie di oggi'],
    weather: ['qué clima hace hoy', 'va a llover mañana', 'what is the weather', 'il fera beau', '天気はどう', 'погода', 'hoy hace calor', 'qual é a previsão do tempo'],
    mail: ['contesta el correo de Ana', 'revisa mi email', 'lis mes courriels', 'manda un e-mail', 'почта', 'メールを開いて'],
    image: ['dibuja un gato', 'draw a dragon', 'crea una imagen de un bosque', 'dessine un chat', 'mal ein Bild', 'нарисуй картинку'],
    translate: ['traduce esto al inglés', 'translate this', 'traduis ça', 'traduza isso', 'übersetze das', 'переведи это', 'dịch cái này', '翻訳して'],
    ai: ['qué hora es', 'cuéntame un chiste', 'what time is it', 'ti va un caffè?', '今日はどう？'],
  };
  for (const [need, texts] of Object.entries(cases)) {
    for (const t of texts) assert.equal(needOf(t), need, `${need} <- ${t}`);
  }
  assert.equal(needOf(''), 'ai');
  assert.equal(needOf(undefined), 'ai');
});

test('every language has every need, and each line includes what still works', () => {
  assert.deepEqual(LANGS, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
  for (const lang of LANGS) {
    assert.ok(CAN[lang] && CAN[lang].length > 40, `CAN ${lang}`);
    for (const need of NEEDS) {
      const line = offlineLine(lang, need);
      assert.ok(line.length > 40, `${lang}/${need} line`);
      assert.ok(line.includes(CAN[lang]), `${lang}/${need} includes CAN`);
    }
  }
});

test('es/ai line reads as written in the spec', () => {
  assert.ok(offlineLine('es', 'ai').startsWith('Ahora no tengo internet, así que no puedo pensar con mi IA. Sí puedo seguir con: recordatorios'));
  assert.equal(offlineLine('xx', 'ai'), offlineLine('en', 'ai'));
});

test('askedOffline: questions about working without internet, in the languages', () => {
  const yes = [
    '¿qué puedes hacer sin internet?', 'modo sin internet', '¿funcionas sin conexión?',
    'what can you do offline', 'do you work without internet',
    'tu peux faire quoi sans internet ?', 'o que você consegue fazer sem internet?',
    'что ты можешь без интернета?', 'bạn làm được gì khi không có mạng?', 'インターネットなしで何ができる？',
    'was kannst du ohne Internet?', 'cosa puoi fare senza internet?',
  ];
  for (const t of yes) assert.equal(askedOffline(t), true, t);
  const no = ['qué hora es', 'busca en internet cómo funciona un motor', 'pon música sin internet', 'busca zapatos en amazon', ''];
  for (const t of no) assert.equal(askedOffline(t), false, t);
  assert.equal(askedOffline('¿qué puedes hacer sin internet y sin luz, la verdad, de verdad, ahora mismo, en serio?'), false); // 12+ words
});

test('offlineGate: null when online, when a local AI answers, or when nothing is said', () => {
  assert.equal(offlineGate({ text: 'dibuja un gato', lang: 'es', local: false, nav: ON }), null);
  assert.equal(offlineGate({ text: 'dibuja un gato', lang: 'es', local: true, nav: OFF }), null);
});

test('offlineGate: an object with the need and its line when offline', () => {
  const g = offlineGate({ text: 'traduce esto al inglés', lang: 'es', local: false, nav: OFF });
  assert.equal(g.need, 'translate');
  assert.equal(g.line, offlineLine('es', 'translate'));
  const ai = offlineGate({ text: 'cuéntame un chiste', lang: 'fr', local: undefined, nav: OFF });
  assert.equal(ai.need, 'ai');
  assert.equal(ai.line, offlineLine('fr', 'ai'));
  assert.equal(offlineGate({ text: '', lang: 'de', nav: OFF }).need, 'ai');
});

test('capabilitiesLine: both states', () => {
  const off = capabilitiesLine('es', true);
  assert.ok(off.startsWith('Ahora mismo no tengo internet. Sin internet sigo con: '));
  assert.ok(off.includes(CAN.es));
  assert.ok(off.includes('Lo que sí necesita internet: música en línea'));
  const on = capabilitiesLine('es', false);
  assert.ok(on.startsWith('Sí tengo internet ahora. Sin internet sigo con: '));
  assert.ok(on.includes(CAN.es));
  for (const lang of LANGS) {
    assert.ok(capabilitiesLine(lang, true).includes(CAN[lang]), lang);
    assert.ok(capabilitiesLine(lang, false).includes(CAN[lang]), lang);
  }
});
