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
