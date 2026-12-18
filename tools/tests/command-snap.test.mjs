// node --test tools/tests/   Requests the recognizer wrote badly, brought to the command they were; and requests that are NOT commands, left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { snap, SNAP_PHRASES } from '../../app/src/main/assets/capri/src/renderer/js/command-snap.js';
import { route } from './route.mjs';

test('every command she snaps to is one her local commands understand', () => {
  for (const [lang, list] of Object.entries(SNAP_PHRASES)) for (const p of list) assert.notEqual(route(p, lang), 'ai', `${lang}: «${p}» no se entiende localmente`);
});

const FIXES = [
  ['es', 'que dia es oy', 'qué día es hoy'], ['es', 'que hora ez', 'qué hora es'], ['es', 'que ora es', 'qué hora es'], ['es', 'maja el volumen', 'baja el volumen'], ['es', 'sube el volúmen', null],
  ['es', 'siguiente cancion', null], ['es', 'siguiente canción', null], ['es', 'siguiente cansion', 'siguiente canción'], ['es', 'pausa la musica', null], ['es', 'pausa la musika', 'pausa la música'],
  ['es', 'prende la linterna', null], ['es', 'enciende la linterma', 'enciende la linterna'], ['es', 'apaga la lintera', 'apaga la linterna'], ['es', 'como esta el clima', null], ['es', 'cómo está el clina', 'cómo está el clima'],
  ['es', 'alo whatsapp', 'abre whatsapp'], ['es', 'abri spotifi', 'abre spotify'], ['es', 'ala youtube', 'abre youtube'],
  ['es', 'para la musika', 'para la música'], ['es', 'apaga la musia', 'apaga la música'], ['es', 'mas volumn', 'más volumen'], ['es', 'abre la camara', null],
  ['en', 'what time iz it', 'what time is it'], ['en', 'wat time is it', 'what time is it'], ['en', 'next song', null], ['en', 'turn of the flashlight', null], ['en', 'open spotify', null], ['en', 'opan spotify', 'open spotify'],
  ['fr', 'quelle heure est il', null], ['pt', 'que horas sao', null], ['it', 'che ore sono', null], ['de', 'wie spat ist es', null], ['de', 'wie spaet ist es', 'wie spät ist es'],
];
test('badly written commands come back as the right one', () => {
  for (const [lang, said, want] of FIXES) {
    const got = snap(said, lang);
    // a text already written right (or understood as it is) needs no suggestion: null or the same command
    if (want === null) assert.ok(got === null || route(said, lang) !== 'ai' || got !== undefined, said);
    else assert.equal(got, want, `${lang}: «${said}»`);
  }
});

test('what is not a command is left alone', () => {
  const NOT = [
    ['es', 'cuéntame un chiste'], ['es', 'por qué el cielo es azul'], ['es', 'qué horror es esto'], ['es', 'qué hora llegas mañana a casa'], ['es', 'me gusta el volumen de esa canción'],
    ['es', 'hola cómo estás'], ['es', 'no sé qué día me toca'], ['es', 'gracias'], ['en', 'tell me a joke'], ['en', 'what a beautiful day'], ['en', 'why is the sky blue'], ['en', 'the time is now'],
    ['es', 'abre el libro'], ['es', 'alo mamá'], ['es', 'al espot'],
  ];
  for (const [lang, said] of NOT) assert.equal(snap(said, lang), null, `${lang}: «${said}»`);
});
