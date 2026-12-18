// node --test tools/tests/   (what the recognizer wrote, said plainly before the commands read it)
import test from 'node:test';
import assert from 'node:assert/strict';
import { tidy } from '../../app/src/main/assets/capri/src/renderer/js/speech-clean.js';

const CASES = [
  ['oye puedes abrir Spotify por favor', 'abre Spotify'], ['por favor abre youtube', 'abre youtube'], ['me puedes poner música', 'pon música'],
  ['podrías apagar la luz por favor', 'apaga la luz'], ['puedes llamar a mamá', 'llama a mamá'], ['dile a mamá que gracias', 'dile a mamá que gracias'], ['let’s talk', 'let’s talk'], ['hola capri', 'hola capri'], ['quiero que me pongas música', 'pon música'],
  ['oye este video qué dice', 'oye este video qué dice'], ['abre spoti fai', 'abre spotify'], ['pon música en espoti fai', 'pon música en spotify'],
  ['abre guasap', 'abre whatsapp'], ['abre you tube', 'abre youtube'], ['abre tik tok', 'abre tiktok'], ['abre dis cord', 'abre discord'],
  ['can you open spotify', 'open spotify'], ['could you please turn off the lights', 'turn off the lights'], ['hey play some music please', 'play some music'], ['tell Sam thanks', 'tell Sam thanks'],
  ['i want you to call mom', 'call mom'], ['go ahead and open chrome', 'open chrome'], ['please set a timer for five minutes', 'set a timer for five minutes'],
  ['peux-tu ouvrir spotify', 'ouvre spotify'], ['s’il te plaît allume la lumière', 'allume la lumière'], ['pourrais-tu mettre de la musique s’il te plaît', 'mets de la musique'],
  ['você pode abrir o youtube', 'abre o youtube'], ['pode ligar a luz por favor', 'liga a luz'], ['por favor desliga a luz', 'desliga a luz'],
  ['kannst du die Lampe anmachen', 'die Lampe anmachen'], ['puoi aprire spotify', 'aprire spotify'], ['можешь включить музыку', 'включить музыку'],
  ['пожалуйста открой ютуб', 'открой youtube'], ['bạn có thể mở nhạc', 'mở nhạc'],
  ['pon pon música', 'pon música'], ['abre abre el chat', 'abre el chat'],
  ['llama a mamá', 'llama a mamá'], ['qué hora es', 'qué hora es'], ['por favor', 'por favor'], ['', ''],
  ['abre el calendario', 'abre el calendario'], ['apaga la luz', 'apaga la luz'],
];
for (const [said, plain] of CASES) test(`«${said}» → «${plain}»`, () => assert.equal(tidy(said), plain));

// ---- the verb mangled by the recognizer (Emma, 2026-12-01: «reproduce dulce soledad» → «produce dulce soledad» / «desde produce dulce soledad»)
import { readFileSync } from 'node:fs';
import { repair, verbOf } from '../../app/src/main/assets/capri/src/renderer/js/speech-clean.js';
import { parseCall } from '../../app/src/main/assets/android/call-core.js';
import { parseClock } from '../../app/src/main/assets/android/clock-core.js';

const chat = readFileSync(new URL('../../app/src/main/assets/capri/src/renderer/js/chat.js', import.meta.url), 'utf8');
const regexOf = (name) => { const m = new RegExp(`^const ${name} = (/.*/[a-z]*);`, 'm').exec(chat); return m ? (0, eval)(m[1]) : null; };
const PLAY_ASK = regexOf('PLAY_ASK');
const OPEN_ASK = regexOf('OPEN_ASK');

const SONGS = [
  ['produce dulce soledad', 'dulce soledad'], ['desde produce dulce soledad', 'dulce soledad'], ['reproduce dulce soledad', 'dulce soledad'], ['roduce dulce soledad', 'dulce soledad'],
  ['reproduse dulce soledad', 'dulce soledad'], ['repoduce dulce soledad', 'dulce soledad'], ['pues reproduce dulce soledad', 'dulce soledad'], ['ya produce enjambre', 'enjambre'],
  ['pom música de Peso Pluma', 'música de Peso Pluma'], ['pone la de Peso Pluma', 'la de Peso Pluma'], ['oye toka bohemian rhapsody', 'bohemian rhapsody'], ['y reproducir flaca de Andrés Calamaro', 'flaca de Andrés Calamaro'],
  ['a ver pon nueva vida', 'nueva vida'], ['eh ponme desfases de Enjambre', 'desfases de Enjambre'], ['entonces toca despacito', 'despacito'], ['reproduces algo de Enjambre', 'algo de Enjambre'],
  ['plei bad bunny', 'bad bunny'], ['play bad bunny', 'bad bunny'], ['so play hotel california', 'hotel california'],
];
for (const [said, song] of SONGS) {
  test(`reproducir: «${said}»`, () => {
    const t = tidy(said);
    const m = PLAY_ASK && PLAY_ASK.exec(t);
    assert.ok(m, `PLAY_ASK no reconoció «${t}»`);
    assert.equal(m[1].trim(), song);
  });
}

const VERBS = [
  ['produce enjambre', 'reproduce'], ['desde apaga la luz', 'apaga'], ['apaja las luces', 'apaga'], ['ensiende la tele', 'enciende'], ['yama a mamá', 'llama'], ['llamale a Ana', 'llama'],
  ['abri spotify', 'abre'], ['habre youtube', 'abre'], ['buska pizza cerca', 'busca'], ['sube el volumen', 'sube'], ['vaja el volumen', 'baja'], ['pauza la música', 'pausa'],
  ['bueno abre el chat', 'abre'], ['ok pon música', 'pon'], ['ya prende el ventilador', 'enciende'],
];
for (const [said, verb] of VERBS) test(`verbo: «${said}» → ${verb}`, () => assert.equal(repair(said).verb, verb));

for (const said of ['la llamada de ayer fue larga', 'un apagón en la ciudad', 'qué canción es esta', 'cuéntame un chiste', 'hola cómo estás', 'me gusta la música']) {
  test(`no es verbo: «${said}»`, () => assert.equal(repair(said).verb, null));
}
test('palabras cortas solo exactas', () => { assert.equal(verbOf('pan'), null); assert.equal(verbOf('pone'), 'pon'); });

// the other commands, after the repair
for (const [said, who] of [['desde yama a mamá', 'mama'], ['ya llamale a Ana', 'ana'], ['oye yama a mi papá', 'papa']]) {
  test(`llamar tras reparar: «${said}»`, () => assert.equal(parseCall(tidy(said))?.who, who));
}
test('alarma tras reparar', () => { assert.deepEqual(parseClock(tidy('desde despiertame a las 7')), { kind: 'alarm', hour: 7, minute: 0 }); });
test('abrir tras reparar', () => { if (OPEN_ASK) assert.ok(OPEN_ASK.test(tidy('ya abri spotify'))); });

test('«recupera» and other look-alikes are not turned into «recuérdame» (1.16.7)', async () => {
  const { tidy } = await import('../../app/src/main/assets/capri/src/renderer/js/speech-clean.js');
  const assert = (await import('node:assert/strict')).default;
  for (const s of ['recupera mi contraseña', 'recuperar el archivo', 'repara el audio', 'recoge la mesa']) assert.equal(tidy(s), s);
  assert.equal(tidy('recordame comprar pan'), 'recuerdame comprar pan');
});
