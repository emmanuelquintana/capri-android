// "Cambia la música a X" y parecidos: la canción que se extrae (node tools/test-music-ask.mjs)
import assert from 'node:assert/strict';
import { changeSong } from '../app/src/main/assets/capri/src/renderer/js/music-choice.js';
const cases = [
  ['Cambia la música a Bohemian Rhapsody', 'Bohemian Rhapsody'], ['cambia la canción por Daft Punk', 'Daft Punk'],
  ['cámbiale a Shakira', 'Shakira'], ['quiero escuchar Hotel California', 'Hotel California'],
  ['change the song to Numb', 'Numb'], ['I want to listen to Radiohead', 'Radiohead'],
  ['change la musique pour Stromae', 'Stromae'], ['troca a música para Anitta', 'Anitta'],
  ['cambia a modo oscuro', null], ['pon otra canción', null], ['cambia la música', null],
];
for (const [text, song] of cases) assert.equal(changeSong(text), song, text);
console.log('ok');
