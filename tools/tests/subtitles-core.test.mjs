// node --test tools/tests/   (1.18: «Subtítulos»: what she is asked, reading her ear's answer, clean SRT/VTT)
import test from 'node:test';
import assert from 'node:assert/strict';
import { askedSubtitles, targetOf, chunkPrompt, parseTime, parseCues, tidy, wrap, timecode, toSrt, toVtt, plan, wordsOf, fill, baseName, MAX_SECONDS, CHUNK_SECONDS } from '../../app/src/main/assets/android/subtitles-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

test('asks for subtitles in the nine languages, and the language they should be in', () => {
  assert.deepEqual(askedSubtitles('Capri, ponle subtítulos a un video'), { target: '' });
  assert.deepEqual(askedSubtitles('hazme los subtítulos de mi video en inglés'), { target: 'en' });
  assert.deepEqual(askedSubtitles('subtitula este video en español'), { target: 'es' });
  assert.equal(askedSubtitles('make subtitles for my video in French').target, 'fr');
  assert.equal(askedSubtitles('add subtitles to a video').target, '');
  assert.equal(askedSubtitles('crée des sous-titres pour ma vidéo').target, '');
  assert.deepEqual(askedSubtitles('faz legendas para o meu vídeo'), { target: '' });
  assert.ok(askedSubtitles('сделай субтитры для видео'));
  assert.ok(askedSubtitles('tạo phụ đề cho video'));
  assert.ok(askedSubtitles('動画に字幕を作って'));
  assert.ok(askedSubtitles('erstelle Untertitel für mein Video'));
  assert.ok(askedSubtitles('crea i sottotitoli per il mio video'));
  assert.ok(askedSubtitles('subtítulos'));
});

test('turning the phone\'s own captions on or off is not this', () => {
  for (const s of ['activa los subtítulos', 'turn on subtitles', 'apaga los subtítulos', 'quita los subtítulos', 'disable captions', 'hola', 'resume este video', '', null]) assert.equal(askedSubtitles(s), null, String(s));
});

test('targetOf finds the language named', () => {
  assert.equal(targetOf('en inglés'), 'en');
  assert.equal(targetOf('in German please'), 'de');
  assert.equal(targetOf('en español'), 'es');
  assert.equal(targetOf('sin idioma'), '');
});

test('the prompt for a piece: JSON only, times from the start of the piece, the language, the context', () => {
  const p = chunkPrompt({ target: 'en', index: 2, count: 5, last: 'and that is why' });
  assert.match(p, /piece 3 of 5/);
  assert.match(p, /ONLY with a JSON array/);
  assert.match(p, /Write every cue in English/);
  assert.match(p, /and that is why/);
  assert.match(chunkPrompt({}), /in the language that is spoken/);
  assert.doesNotMatch(chunkPrompt({}), /previous piece/);
});

test('parseTime: numbers, mm:ss, hh:mm:ss, commas; junk is null', () => {
  assert.equal(parseTime(12.5), 12.5);
  assert.equal(parseTime('12.5'), 12.5);
  assert.equal(parseTime('1:02.5'), 62.5);
  assert.equal(parseTime('00:01:02,500'), 62.5);
  for (const v of [-1, NaN, 'abc', '', null, undefined, '1:2:3:4', 1e9]) assert.equal(parseTime(v), null, String(v));
});

test('parseCues: a JSON array (also inside a code fence), shifted by the piece start', () => {
  const answer = 'Here you go:\n```json\n[{"s":0.4,"e":2.9,"t":"Hola a todos"},{"s":"0:03.1","e":5.6,"t":"  bienvenidos   al canal "}]\n```';
  const c = parseCues(answer, 60);
  assert.deepEqual(c, [{ s: 60.4, e: 62.9, t: 'Hola a todos' }, { s: 63.1, e: 65.6, t: 'bienvenidos al canal' }]);
});

test('parseCues: lines with times, a missing end, and nothing made up from junk', () => {
  assert.deepEqual(parseCues('[00:01 - 00:03] hola\n[00:04 - 00:06] adiós'), [{ s: 1, e: 3, t: 'hola' }, { s: 4, e: 6, t: 'adiós' }]);
  const open = parseCues('[{"s":10,"t":"sin final"}]');
  assert.equal(open.length, 1);
  assert.ok(open[0].e > 10 && open[0].e <= 15);
  assert.deepEqual(parseCues('Lo siento, no puedo oír nada.'), []);
  assert.deepEqual(parseCues('[]'), []);
  assert.deepEqual(parseCues('[{"s":"x","e":2,"t":"a"},{"s":1,"e":2,"t":""},null,3]'), []);
  assert.deepEqual(parseCues(null), []);
});

test('tidy: sorted, no overlaps, minimum length, long cues split by length, lines wrapped', () => {
  const cues = tidy([
    { s: 5, e: 5.1, t: 'corta' },
    { s: 1, e: 4, t: 'primera' },
    { s: 4.5, e: 20, t: 'Esta es una frase muy larga que dura demasiado tiempo en pantalla y tiene bastantes palabras para leer' },
  ]);
  assert.equal(cues[0].t, 'primera');
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    assert.ok(c.e > c.s, `cue ${i} has length`);
    if (cues[i + 1]) assert.ok(c.e <= cues[i + 1].s, `cue ${i} ends before the next`);
    assert.ok(c.e - c.s <= 6.5, 'at most ~6 s on screen');
    c.t.split('\n').forEach((line) => assert.ok(line.length <= 60, line));
    assert.ok(c.t.split('\n').length <= 2);
  }
  assert.ok(cues.length >= 4);
});

test('tidy: a loop (the same text over and over) is cut after two; the end of the sound is respected', () => {
  const loop = Array.from({ length: 8 }, (_, i) => ({ s: i * 2, e: i * 2 + 1.5, t: 'gracias por ver' }));
  assert.equal(tidy(loop).length, 2);
  const t = tidy([{ s: 1, e: 3, t: 'a' }, { s: 59, e: 70, t: 'fin' }, { s: 90, e: 95, t: 'fuera' }], 60);
  assert.equal(t.length, 2);
  assert.ok(t[1].e <= 60);
});

test('wrap: two balanced lines for long text, none for short', () => {
  assert.equal(wrap('hola'), 'hola');
  const w = wrap('Esta frase tiene unas cuantas palabras y necesita dos renglones para leerse');
  assert.equal(w.split('\n').length, 2);
  assert.ok(Math.abs(w.split('\n')[0].length - w.split('\n')[1].length) < 20);
});

test('SRT and VTT: numbering, times with comma / dot, blank lines between, a header for VTT', () => {
  const cues = [{ s: 1.5, e: 3, t: 'uno' }, { s: 3661.25, e: 3663, t: 'dos\ntres' }];
  assert.equal(timecode(3661.25), '01:01:01,250');
  assert.equal(timecode(0.9996), '00:00:01,000');
  assert.equal(timecode(-5), '00:00:00,000');
  assert.equal(toSrt(cues), '1\n00:00:01,500 --> 00:00:03,000\nuno\n\n2\n01:01:01,250 --> 01:01:03,000\ndos\ntres\n');
  assert.equal(toVtt(cues), 'WEBVTT\n\n00:00:01.500 --> 00:00:03.000\nuno\n\n01:01:01.250 --> 01:01:03.000\ndos\ntres\n');
});

test('plan: 60 s pieces, capped at 15 minutes, and it says when it cut', () => {
  assert.deepEqual(plan(59), { used: 59, count: 1, cut: false });
  assert.deepEqual(plan(61), { used: 61, count: 2, cut: false });
  assert.deepEqual(plan(MAX_SECONDS + 500), { used: MAX_SECONDS, count: 15, cut: true });
  assert.deepEqual(plan(-3), { used: 0, count: 0, cut: false });
  assert.equal(CHUNK_SECONDS, 60);
});

test('baseName: safe for a file name', () => {
  assert.equal(baseName('Mi Video Épico (final).mp4'), 'Mi-Video-Epico-final');
  assert.equal(baseName('../../x.mp4'), 'x');
  assert.equal(baseName(''), 'video');
  assert.equal(baseName('日本語.mp4'), 'video');
  assert.ok(baseName('a'.repeat(100)).length <= 40);
});

test('every language has every line and fills every placeholder', () => {
  const base = Object.keys(wordsOf('es')).sort();
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(wordsOf(l)).sort(), base, l);
    const t = wordsOf(l);
    assert.doesNotMatch(fill(t.done, { n: 12, name: 'v', file: 'a.srt', file2: 'a.vtt' }), /\{\w+\}/, l);
    assert.doesNotMatch(fill(t.progress, { i: 1, n: 3 }), /\{\w+\}/, l);
    assert.doesNotMatch(fill(t.doneNoSave, { n: 1, name: 'x' }), /\{\w+\}/, l);
  }
});
