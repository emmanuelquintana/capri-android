// node --test tools/tests/   (1.14.0: "escucha este video" for how long, and the video links: video-core.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { listenSeconds, videoLink } from '../../app/src/main/assets/android/video-core.js';

test('listenSeconds: 30 when you do not say how long', () => {
  assert.equal(listenSeconds('escucha este video'), 30);
  assert.equal(listenSeconds(''), 30);
  assert.equal(listenSeconds(undefined), 30);
});

test('listenSeconds: a number followed by a seconds word, clamped 5..60', () => {
  assert.equal(listenSeconds('escucha este video 20 segundos'), 20);
  assert.equal(listenSeconds('escucha este video 45 s'), 45);
  assert.equal(listenSeconds('escucha este video 15 seg'), 15);
  assert.equal(listenSeconds('listen to this video 12 sec'), 12);
  assert.equal(listenSeconds('listen to this video for 25 seconds'), 25);
  assert.equal(listenSeconds('écoute cette vidéo 40 secondes'), 40);
  assert.equal(listenSeconds('ouve este vídeo 18 segundos'), 18);
  assert.equal(listenSeconds('послушай видео 25 секунд'), 25);
  assert.equal(listenSeconds('nghe video này 20 giây'), 20);
  assert.equal(listenSeconds('この動画を聞いて 20秒'), 20);
  assert.equal(listenSeconds('höre das video an 30 Sekunden'), 30);
  assert.equal(listenSeconds('ascolta questo video 35 secondi'), 35);
  assert.equal(listenSeconds('escucha este video 2 segundos'), 5);
  assert.equal(listenSeconds('escucha este video 300 segundos'), 60);
});

test('listenSeconds: a letter right after the number is not a seconds word', () => {
  assert.equal(listenSeconds('escucha este video 5 sueños'), 30);
  assert.equal(listenSeconds('escucha este video 3 superheroes'), 30);
});

test('listenSeconds: "to the end" in her languages is 60', () => {
  const phrases = [
    'escucha este video hasta el final',
    'escucha este video completo',
    'escucha este video entero',
    'escucha este video, todo el video',
    'listen to this video to the end',
    'listen to the whole video',
    'listen to the entire video',
    'listen to the full video',
    'écoute cette vidéo jusqu’à la fin',
    'escuta este vídeo até o fim',
    'послушай видео до конца',
    'nghe video này đến hết',
    'この動画を最後まで聞いて',
    'höre das Video bis zum Ende an',
    'ascolta questo video fino alla fine',
  ];
  for (const p of phrases) assert.equal(listenSeconds(p), 60, p);
});

test('videoLink: the platform of a http(s) link to a video site', () => {
  assert.equal(videoLink('mira https://www.tiktok.com/@ana/video/123'), 'tiktok');
  assert.equal(videoLink('https://vm.tiktok.com/ZMabc123/'), 'tiktok');
  assert.equal(videoLink('https://www.youtube.com/watch?v=abc'), 'youtube');
  assert.equal(videoLink('https://youtu.be/abc'), 'youtube');
  assert.equal(videoLink('http://instagram.com/reel/xyz'), 'instagram');
  assert.equal(videoLink('https://www.facebook.com/watch/?v=1'), 'facebook');
  assert.equal(videoLink('https://fb.watch/abc/'), 'facebook');
  assert.equal(videoLink('https://x.com/user/status/1'), 'x');
  assert.equal(videoLink('https://twitter.com/user/status/1'), 'x');
  assert.equal(videoLink('https://www.twitch.tv/videos/1'), 'twitch');
  assert.equal(videoLink('https://vimeo.com/123'), 'other');
});

test('videoLink: the first video link wins, and text without one is empty', () => {
  assert.equal(videoLink('https://example.com/a https://youtu.be/abc'), 'youtube');
  assert.equal(videoLink('hola, ¿qué tal?'), '');
  assert.equal(videoLink(''), '');
  assert.equal(videoLink(undefined), '');
});

test('videoLink: other sites and fake hosts are not video links', () => {
  assert.equal(videoLink('https://example.com/watch?v=tiktok.com'), '');
  assert.equal(videoLink('https://tiktok.com.evil.net/video'), '');
  assert.equal(videoLink('youtube.com/watch?v=abc'), '');
  assert.equal(videoLink('https://notyoutube.com/x'), '');
  assert.equal(videoLink('https://github.com/acme/app'), '');
});
