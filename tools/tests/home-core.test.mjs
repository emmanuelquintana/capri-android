// node --test tools/tests/   (her house, said out loud: what home-core.js understands, in her 9 languages)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, choose, plan, vet, norm } from '../../app/src/main/assets/android/home-core.js';

// [language, what the recognizer wrote, what it must mean (null = not about the house)]
const SAID = [
  // ---- español
  ['es', 'apaga las luces', { action: 'off', domain: 'light', plural: true }],
  ['es', 'Apaga la luz', { action: 'off', domain: 'light' }],
  ['es', 'enciende la luz de la sala', { action: 'on', domain: 'light', rest: ['sala'] }],
  ['es', 'prende el foco del cuarto', { action: 'on', domain: 'light', rest: ['cuarto'] }],
  ['es', 'por favor puedes apagar las luces de la cocina', { action: 'off', domain: 'light', rest: ['cocina'] }],
  ['es', 'pon la luz al 50%', { action: 'set', domain: 'light', brightness: 50 }],
  ['es', 'pon las luces al 30 por ciento', { action: 'set', domain: 'light', brightness: 30 }],
  ['es', 'baja la luz', { action: 'down', domain: 'light' }],
  ['es', 'sube la luz de la sala', { action: 'up', domain: 'light' }],
  ['es', 'pon la luz roja', { action: 'set', domain: 'light', color: 'red' }],
  ['es', 'cambia la luz a azul', { action: 'set', domain: 'light', color: 'blue' }],
  ['es', 'pon la luz calida', { action: 'set', domain: 'light', kelvin: 2700 }],
  ['es', 'enciende el ventilador', { action: 'on', domain: 'fan' }],
  ['es', 'apaga el ventilador del cuarto', { action: 'off', domain: 'fan' }],
  ['es', 'enciende el aire acondicionado', { action: 'on', domain: 'ac' }],
  ['es', 'pon el aire a 22 grados', { action: 'set', domain: 'ac', temp: 22 }],
  ['es', 'apaga la tele', { action: 'off', domain: 'tv' }],
  ['es', 'prende la televisión de la sala', { action: 'on', domain: 'tv' }],
  ['es', 'abre las persianas', { action: 'open', domain: 'cover' }],
  ['es', 'cierra la cortina', { action: 'close', domain: 'cover' }],
  ['es', 'sube las persianas de la sala', { action: 'open', domain: 'cover' }],
  ['es', 'baja las persianas', { action: 'close', domain: 'cover' }],
  ['es', 'abre el garaje', { action: 'open', domain: 'cover' }],
  ['es', 'enciende el enchufe de la cafetera', { action: 'on', domain: 'plug' }],
  ['es', 'activa la escena cine', { action: 'scene', rest: ['cine'] }],
  ['es', '¿está prendida la luz de la sala?', { action: 'status', domain: 'light' }],
  ['es', 'apagame las luces de la casa', { action: 'off', domain: 'light' }],
  ['es', 'enciende todas las luces', { action: 'on', domain: 'light', all: true }],
  ['es', 'apaga las luzes', { action: 'off', domain: 'light' }], // a slip of the recognizer
  // ---- english
  ['en', 'turn off the lights', { action: 'off', domain: 'light', plural: true }],
  ['en', 'turn on the light in the bedroom', { action: 'on', domain: 'light', rest: ['bedroom'] }],
  ['en', 'switch off the living room lights', { action: 'off', domain: 'light' }],
  ['en', 'please turn the lights on', { action: 'on', domain: 'light' }],
  ['en', 'can you turn the kitchen light off', { action: 'off', domain: 'light', rest: ['kitchen'] }],
  ['en', 'set the lights to 40 percent', { action: 'set', domain: 'light', brightness: 40 }],
  ['en', 'dim the lights', { action: 'down', domain: 'light' }],
  ['en', 'make the lights brighter', { action: 'up', domain: 'light' }],
  ['en', 'turn the light red', { action: 'set', domain: 'light', color: 'red' }],
  ['en', 'set the bedroom light to purple', { action: 'set', domain: 'light', color: 'purple' }],
  ['en', 'turn on the fan', { action: 'on', domain: 'fan' }],
  ['en', 'turn off the air conditioner', { action: 'off', domain: 'ac' }],
  ['en', 'set the thermostat to 21 degrees', { action: 'set', domain: 'ac', temp: 21 }],
  ['en', 'turn on the tv', { action: 'on', domain: 'tv' }],
  ['en', 'turn off the television', { action: 'off', domain: 'tv' }],
  ['en', 'open the blinds', { action: 'open', domain: 'cover' }],
  ['en', 'close the curtains', { action: 'close', domain: 'cover' }],
  ['en', 'open the garage', { action: 'open', domain: 'cover' }],
  ['en', 'turn on the coffee maker', { action: 'on', domain: 'plug' }],
  ['en', 'is the light on in the kitchen', { action: 'status', domain: 'light' }],
  ['en', 'are the lights on', { action: 'status', domain: 'light' }],
  ['en', 'turn up the lights', { action: 'up', domain: 'light' }],
  ['en', 'turn down the lights', { action: 'down', domain: 'light' }],
  ['en', 'activate the movie scene', { action: 'scene', sceneOnly: true }],
  ['en', 'turn of the lights', { action: 'off', domain: 'light' }], // recognizer's slip
  // ---- français
  ['fr', 'éteins la lumière', { action: 'off', domain: 'light' }],
  ['fr', 'allume les lumières du salon', { action: 'on', domain: 'light', rest: ['salon'] }],
  ['fr', 'coupe la lumière de la cuisine', { action: 'off', domain: 'light', rest: ['cuisine'] }],
  ['fr', 'mets la lumière à 50%', { action: 'set', domain: 'light', brightness: 50 }],
  ['fr', 'baisse la lumière', { action: 'down', domain: 'light' }],
  ['fr', 'allume le ventilateur', { action: 'on', domain: 'fan' }],
  ['fr', 'éteins la clim', { action: 'off', domain: 'ac' }],
  ['fr', 'mets le chauffage à 20 degrés', { action: 'set', domain: 'ac', temp: 20 }],
  ['fr', 'éteins la télé', { action: 'off', domain: 'tv' }],
  ['fr', 'ouvre les volets', { action: 'open', domain: 'cover' }],
  ['fr', 'ferme les volets', { action: 'close', domain: 'cover' }],
  ['fr', 'mets la lumière en rouge', { action: 'set', domain: 'light', color: 'red' }],
  // ---- português
  ['pt', 'apaga as luzes', { action: 'off', domain: 'light' }],
  ['pt', 'liga a luz da sala', { action: 'on', domain: 'light', rest: ['sala'] }],
  ['pt', 'desliga a luz do quarto', { action: 'off', domain: 'light', rest: ['quarto'] }],
  ['pt', 'acende as luzes', { action: 'on', domain: 'light' }],
  ['pt', 'coloca a luz em 30 por cento', { action: 'set', domain: 'light', brightness: 30 }],
  ['pt', 'liga o ventilador', { action: 'on', domain: 'fan' }],
  ['pt', 'desliga o ar condicionado', { action: 'off', domain: 'ac' }],
  ['pt', 'desliga a tv', { action: 'off', domain: 'tv' }],
  ['pt', 'abre as persianas', { action: 'open', domain: 'cover' }],
  ['pt', 'fecha a cortina', { action: 'close', domain: 'cover' }],
  ['pt', 'muda a luz para azul', { action: 'set', domain: 'light', color: 'blue' }],
  // ---- русский
  ['ru', 'выключи свет', { action: 'off', domain: 'light' }],
  ['ru', 'включи свет на кухне', { action: 'on', domain: 'light' }],
  ['ru', 'включи лампу в спальне', { action: 'on', domain: 'light' }],
  ['ru', 'включи свет на 50 процентов', { action: 'set', domain: 'light', brightness: 50 }],
  ['ru', 'сделай свет красным', { action: 'set', domain: 'light', color: 'red' }],
  ['ru', 'включи вентилятор', { action: 'on', domain: 'fan' }],
  ['ru', 'выключи кондиционер', { action: 'off', domain: 'ac' }],
  ['ru', 'выключи телевизор', { action: 'off', domain: 'tv' }],
  ['ru', 'открой шторы', { action: 'open', domain: 'cover' }],
  ['ru', 'закрой шторы', { action: 'close', domain: 'cover' }],
  // ---- tiếng Việt
  ['vi', 'bật đèn', { action: 'on', domain: 'light' }],
  ['vi', 'tắt đèn phòng khách', { action: 'off', domain: 'light' }],
  ['vi', 'bật đèn phòng ngủ', { action: 'on', domain: 'light' }],
  ['vi', 'bật quạt', { action: 'on', domain: 'fan' }],
  ['vi', 'tắt điều hòa', { action: 'off', domain: 'ac' }],
  ['vi', 'tắt tivi', { action: 'off', domain: 'tv' }],
  ['vi', 'mở rèm', { action: 'open', domain: 'cover' }],
  ['vi', 'đóng rèm', { action: 'close', domain: 'cover' }],
  ['vi', 'đặt điều hòa 25 độ', { action: 'set', domain: 'ac', temp: 25 }],
  // ---- 日本語
  ['ja', '電気をつけて', { action: 'on', domain: 'light' }],
  ['ja', '電気を消して', { action: 'off', domain: 'light' }],
  ['ja', 'リビングの電気をつけて', { action: 'on', domain: 'light' }],
  ['ja', '照明を消して', { action: 'off', domain: 'light' }],
  ['ja', '扇風機をつけて', { action: 'on', domain: 'fan' }],
  ['ja', 'エアコンを消して', { action: 'off', domain: 'ac' }],
  ['ja', 'テレビを消して', { action: 'off', domain: 'tv' }],
  ['ja', 'カーテンを開けて', { action: 'open', domain: 'cover' }],
  ['ja', 'カーテンを閉めて', { action: 'close', domain: 'cover' }],
  ['ja', '電気を暗くして', { action: 'down', domain: 'light' }],
  // ---- Deutsch
  ['de', 'mach das Licht aus', { action: 'off', domain: 'light' }],
  ['de', 'schalte das Licht ein', { action: 'on', domain: 'light' }],
  ['de', 'schalte das Licht im Wohnzimmer an', { action: 'on', domain: 'light' }],
  ['de', 'mach die Lichter aus', { action: 'off', domain: 'light' }],
  ['de', 'Licht auf 40 Prozent', { action: 'set', domain: 'light', brightness: 40 }],
  ['de', 'mach das Licht heller', { action: 'up', domain: 'light' }],
  ['de', 'schalte den Ventilator an', { action: 'on', domain: 'fan' }],
  ['de', 'schalte die Klimaanlage aus', { action: 'off', domain: 'ac' }],
  ['de', 'schalte den Fernseher aus', { action: 'off', domain: 'tv' }],
  ['de', 'öffne die Rollläden', { action: 'open', domain: 'cover' }],
  ['de', 'schließe die Rollläden', { action: 'close', domain: 'cover' }],
  // ---- italiano
  ['it', 'spegni le luci', { action: 'off', domain: 'light' }],
  ['it', 'accendi la luce della cucina', { action: 'on', domain: 'light', rest: ['cucina'] }],
  ['it', 'accendi il ventilatore', { action: 'on', domain: 'fan' }],
  ['it', 'spegni il condizionatore', { action: 'off', domain: 'ac' }],
  ['it', 'spegni la tv', { action: 'off', domain: 'tv' }],
  ['it', 'apri le tapparelle', { action: 'open', domain: 'cover' }],
  ['it', 'chiudi le tapparelle', { action: 'close', domain: 'cover' }],
  ['it', 'metti la luce al 60 per cento', { action: 'set', domain: 'light', brightness: 60 }],
  ['it', 'abbassa la luce', { action: 'down', domain: 'light' }],
  // ---- said in another language than the app's (the recognizer follows your voice, not the app)
  ['es', 'turn off the lights', { action: 'off', domain: 'light' }],
  ['en', 'apaga las luces de la sala', { action: 'off', domain: 'light' }],
  // ---- NOT about the house: must pass untouched to what she already did
  ['es', 'pon música de Bad Bunny', null],
  ['es', 'enciende la linterna', null],
  ['es', 'qué hora es', null],
  ['es', 'abre WhatsApp', null],
  ['es', 'pon un temporizador de 5 minutos', null],
  ['es', 'sube el volumen', null],
  ['es', 'qué clima hace hoy', null],
  ['es', 'apaga el celular', null],
  ['es', 'buenas noches capri', null],
  ['en', 'play some music', null],
  ['en', 'turn on the flashlight', null],
  ['en', 'what time is it', null],
  ['en', 'open spotify', null],
  ['en', 'set a timer for ten minutes', null],
  ['en', 'turn up the volume', null],
  ['en', 'how are you', null],
  ['fr', 'mets de la musique', null],
  ['fr', 'quelle heure est-il', null],
  ['pt', 'toca uma música', null],
  ['ru', 'включи музыку', null],
  ['ru', 'который час', null],
  ['vi', 'mấy giờ rồi', null],
  ['ja', '音楽をかけて', null],
  ['ja', '今何時', null],
  ['de', 'spiel Musik', null],
  ['de', 'wie spät ist es', null],
  ['it', 'metti della musica', null],
  ['it', 'che ore sono', null],
];

test('what she understands of the house, in 9 languages', () => {
  assert.ok(SAID.length >= 100, 'at least 100 sentences');
  const bad = [];
  for (const [lang, text, want] of SAID) {
    const got = parse(text, lang);
    if (want === null) {
      if (got) bad.push(`[${lang}] "${text}": should not be a house command, got ${got.action}/${got.domains}`);
      continue;
    }
    if (!got) { bad.push(`[${lang}] "${text}": not understood`); continue; }
    for (const [k, v] of Object.entries(want)) {
      if (k === 'domain') { if (got.domains[0] !== v) bad.push(`[${lang}] "${text}": domain ${got.domains} != ${v}`); continue; }
      if (k === 'rest') { if (!v.every((w) => got.rest.includes(w))) bad.push(`[${lang}] "${text}": rest ${got.rest} lacks ${v}`); continue; }
      if (got[k] !== v) bad.push(`[${lang}] "${text}": ${k} = ${got[k]}, wanted ${v}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the accents and the punctuation of what the recognizer writes', () => {
  assert.equal(norm('¿Está PRENDIDA la luz?'), 'esta prendida la luz');
  assert.equal(norm('Schließe die Rollläden!'), 'schliesse die rolllaeden');
  assert.equal(norm('Выключи СВЕТ'), 'выключи свет');
  assert.equal(norm('tắt đèn'), 'tat den');
});

// ---------------------------------------------------------------------------------------------------------------
// which device

const HOUSE = [
  { id: 'light.sala', domain: 'light', name: 'Luz sala', area: 'Sala', state: 'on' },
  { id: 'light.cuarto', domain: 'light', name: 'Luz cuarto', area: 'Cuarto', state: 'off' },
  { id: 'light.kitchen', domain: 'light', name: 'Kitchen Light', area: 'Kitchen', state: 'on' },
  { id: 'fan.cuarto', domain: 'fan', name: 'Ventilador cuarto', area: 'Cuarto', state: 'off' },
  { id: 'climate.sala', domain: 'climate', name: 'Aire sala', area: 'Sala', state: 'cool', target: 24 },
  { id: 'media_player.tv', domain: 'media_player', name: 'TV sala', area: 'Sala', state: 'on' },
  { id: 'cover.persiana', domain: 'cover', name: 'Persiana', area: 'Sala', state: 'closed' },
  { id: 'scene.cine', domain: 'scene', name: 'Cine', area: '', state: 'scening' },
  { id: 'switch.cafetera', domain: 'switch', name: 'Cafetera', area: 'Cocina', state: 'off' },
];

const ids = (lang, text) => { const p = parse(text, lang); return p ? choose(p, HOUSE) : null; };

test('which of your devices', () => {
  assert.deepEqual(ids('es', 'apaga la luz de la sala').ids, ['light.sala']);
  assert.deepEqual(ids('es', 'prende la luz del cuarto').ids, ['light.cuarto']);
  assert.deepEqual(ids('en', 'turn off the kitchen light').ids, ['light.kitchen']);
  assert.deepEqual(ids('es', 'apaga la luz de la cocina').ids, ['light.kitchen'], 'cocina = kitchen, said in another language');
  assert.deepEqual(ids('es', 'apaga las luces').ids.sort(), ['light.cuarto', 'light.kitchen', 'light.sala']);
  assert.deepEqual(ids('es', 'enciende todas las luces').ids.length, 3);
  assert.deepEqual(ids('es', 'enciende el ventilador').ids, ['fan.cuarto'], 'the only fan');
  assert.deepEqual(ids('es', 'apaga la tele').ids, ['media_player.tv']);
  assert.deepEqual(ids('es', 'activa la escena cine').ids, ['scene.cine']);
  assert.deepEqual(ids('es', 'enciende el enchufe de la cafetera').ids, ['switch.cafetera']);
  // "la luz" with three of them and none named: the one that is on, when turning off... but two are on: it asks
  assert.ok(ids('es', 'apaga la luz').ask.length === 3);
  // a scene that none of yours is called that, and a greeting that isn't a scene
  assert.equal(ids('es', 'activa la escena fiesta').none, true);
  assert.equal(parse('buenas noches', 'es'), null);
  // nothing of that kind at home
  assert.equal(choose(parse('abre el garaje', 'es'), HOUSE.filter((e) => e.domain !== 'cover')).none, true);
});

test('the calls to Home Assistant', () => {
  const calls = (lang, text) => { const p = parse(text, lang); const c = choose(p, HOUSE); return plan(p, c.ids, HOUSE); };
  assert.deepEqual(calls('es', 'apaga la luz de la sala'), [{ domain: 'light', service: 'turn_off', data: { entity_id: ['light.sala'] } }]);
  assert.deepEqual(calls('es', 'pon la luz de la sala al 40%'), [{ domain: 'light', service: 'turn_on', data: { entity_id: ['light.sala'], brightness_pct: 40 } }]);
  assert.deepEqual(calls('es', 'pon la luz de la sala roja'), [{ domain: 'light', service: 'turn_on', data: { entity_id: ['light.sala'], color_name: 'red' } }]);
  assert.deepEqual(calls('es', 'pon la luz de la sala calida'), [{ domain: 'light', service: 'turn_on', data: { entity_id: ['light.sala'], color_temp_kelvin: 2700 } }]);
  assert.deepEqual(calls('es', 'baja la luz de la sala'), [{ domain: 'light', service: 'turn_on', data: { entity_id: ['light.sala'], brightness_step_pct: -25 } }]);
  assert.deepEqual(calls('es', 'pon el aire a 22 grados'), [{ domain: 'climate', service: 'set_temperature', data: { entity_id: ['climate.sala'], temperature: 22 } }]);
  assert.deepEqual(calls('es', 'sube el aire'), [{ domain: 'climate', service: 'set_temperature', data: { entity_id: ['climate.sala'], temperature: 25 } }]);
  assert.deepEqual(calls('es', 'abre las persianas'), [{ domain: 'cover', service: 'open_cover', data: { entity_id: ['cover.persiana'] } }]);
  assert.deepEqual(calls('es', 'apaga la tele'), [{ domain: 'media_player', service: 'turn_off', data: { entity_id: ['media_player.tv'] } }]);
  assert.deepEqual(calls('es', 'activa la escena cine'), [{ domain: 'scene', service: 'turn_on', data: { entity_id: ['scene.cine'] } }]);
  // two lights at once: one call for both
  assert.deepEqual(calls('es', 'apaga las luces')[0].data.entity_id.length, 3);
});

test('what her AI may ask for, and nothing else', () => {
  assert.deepEqual(vet({ service: 'light.turn_off', entity_id: 'light.sala' }, HOUSE), { domain: 'light', service: 'turn_off', data: { entity_id: ['light.sala'] } });
  assert.deepEqual(vet({ service: 'light.turn_on', entity_id: ['light.sala'], data: { brightness_pct: 30, evil: 1 } }, HOUSE).data, { entity_id: ['light.sala'], brightness_pct: 30 });
  assert.equal(vet({ service: 'lock.unlock', entity_id: 'lock.front' }, HOUSE), null, 'never a lock');
  assert.equal(vet({ service: 'light.turn_off', entity_id: 'light.nope' }, HOUSE), null, 'a device you do not have');
  assert.equal(vet({ service: 'homeassistant.restart', entity_id: 'light.sala' }, HOUSE), null);
  assert.equal(vet({ service: 'light.turn_off', entity_id: 'switch.cafetera' }, HOUSE), null, 'the wrong kind');
});
