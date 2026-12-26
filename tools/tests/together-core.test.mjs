// node --test tools/tests/   (1.18.0: "Ver juntos": how often she comments, the voice, the budget, the prompt for the ear)
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACES, nextDelay, clipSeconds, nextPace, togetherCommand, createBudget, pauseReason, buildPrompt, REACT_ON } from '../../app/src/main/assets/android/together-core.js';
import { readFileSync } from 'node:fs';

test('nextDelay: each pace stays in its range (fake rnd 0 and ~1)', () => {
  assert.equal(nextDelay('rare', () => 0), 150000);
  assert.equal(nextDelay('rare', () => 0.9999999), 240000);
  assert.equal(nextDelay('normal', () => 0), 70000);
  assert.equal(nextDelay('normal', () => 0.9999999), 120000);
  assert.equal(nextDelay('often', () => 0), 35000);
  assert.equal(nextDelay('often', () => 0.9999999), 60000);
  assert.equal(nextDelay('normal', () => 0.5), 95000);
});

test('nextDelay: an unknown pace is normal, and a bad rnd is clamped', () => {
  assert.equal(nextDelay('whatever', () => 0), 70000);
  assert.equal(nextDelay(undefined, () => 0), 70000);
  assert.equal(nextDelay('rare', () => 7), 240000);
  assert.equal(nextDelay('rare', () => -3), 150000);
  const d = nextDelay('often', Math.random);
  assert.ok(d >= 35000 && d <= 60000);
});

test('clipSeconds: the longer the pace, the shorter the clip', () => {
  assert.equal(clipSeconds('rare'), 12);
  assert.equal(clipSeconds('normal'), 10);
  assert.equal(clipSeconds('often'), 8);
  assert.equal(clipSeconds('bogus'), PACES.normal.clip);
});

test('nextPace: moves along rare < normal < often and clamps at the ends', () => {
  assert.equal(nextPace('rare', 'more'), 'normal');
  assert.equal(nextPace('normal', 'more'), 'often');
  assert.equal(nextPace('often', 'more'), 'often');
  assert.equal(nextPace('often', 'less'), 'normal');
  assert.equal(nextPace('normal', 'less'), 'rare');
  assert.equal(nextPace('rare', 'less'), 'rare');
  assert.equal(nextPace('nope', 'more'), 'often');
});

test('togetherCommand: on, in es and en', () => {
  for (const s of ['modo reacción', 'Capri, modo reacción', 'veamos videos', 'veamos un video', 'ver juntos', 'vemos juntas esto', 'mira esto conmigo', 'comenta el video', 'watch videos with me', 'watch together', 'react to this', 'reaction mode']) {
    assert.deepEqual(togetherCommand(s), { act: 'on' }, s);
  }
});

test('togetherCommand: the old phrases still turn it on', () => {
  for (const s of ['modo reacción', 'veamos videos', 'watch videos with me']) assert.equal(togetherCommand(s)?.act, 'on', s);
  // reactmode.js re-exports it (it runs in the page, so it is read as text here)
  assert.match(readFileSync(new URL('../../app/src/main/assets/android/reactmode.js', import.meta.url), 'utf8'), /export \{ REACT_ON \}/);
  assert.ok(REACT_ON.test('veamos videos'));
});

test('togetherCommand: at least one phrase per other language for on', () => {
  for (const s of ['regardons ensemble', 'vamos assistir juntos', 'смотрим вместе', 'xem cùng nhau', '一緒に見よう', 'zusammen schauen', 'guardiamo insieme']) {
    assert.equal(togetherCommand(s)?.act, 'on', s);
  }
});

test('togetherCommand: off, with the old words and «ya no comentes»', () => {
  for (const s of ['quita el modo reacción', 'apaga el modo reacción', 'modo reacción off', 'ya no comentes', 'no comentes más', 'deja de comentar', 'stop commenting']) {
    assert.deepEqual(togetherCommand(s), { act: 'off' }, s);
  }
});

test('togetherCommand: more and less, with the volume words left out', () => {
  assert.deepEqual(togetherCommand('comenta más seguido'), { act: 'more' });
  assert.deepEqual(togetherCommand('habla más'), { act: 'more' });
  assert.deepEqual(togetherCommand('comenta menos'), { act: 'less' });
  assert.deepEqual(togetherCommand('habla menos'), { act: 'less' });
  assert.deepEqual(togetherCommand('talk more'), { act: 'more' });
  assert.deepEqual(togetherCommand('comment less'), { act: 'less' });
  assert.equal(togetherCommand('habla más bajo'), null);
  assert.equal(togetherCommand('habla menos fuerte'), null);
  assert.equal(togetherCommand('habla más de tu día'), null);
});

test('togetherCommand: pause and resume', () => {
  assert.deepEqual(togetherCommand('cállate un rato'), { act: 'pause' });
  assert.deepEqual(togetherCommand('espera, no comentes'), { act: 'pause' });
  assert.deepEqual(togetherCommand('pausa'), { act: 'pause' });
  assert.deepEqual(togetherCommand('pausa los comentarios'), { act: 'pause' });
  assert.deepEqual(togetherCommand('sigue comentando'), { act: 'resume' });
  assert.deepEqual(togetherCommand('keep commenting'), { act: 'resume' });
  assert.deepEqual(togetherCommand('weiter kommentieren'), { act: 'resume' });
  assert.deepEqual(togetherCommand('продолжай комментировать'), { act: 'resume' });
});

test('togetherCommand: false positives are null', () => {
  for (const s of ['qué tal el video de ayer', 'ponme música', 'ya vi el modo reacción en tu web', 'pausa el video', 'pausa la automatización de los audífonos', 'cuéntame de tu día', 'qué es el modo reacción', 'hola, ¿cómo estás?', '']) {
    assert.equal(togetherCommand(s), null, s);
  }
});

test('createBudget: allow, note and the sliding window of the last hour', () => {
  const HOUR = 3600000;
  const b = createBudget({ perHour: 2 });
  assert.equal(b.allow(0), true);
  b.note(0);
  b.note(1000);
  assert.equal(b.allow(2000), false);
  assert.equal(b.left(2000), 0);
  // the first call is an hour old: one slot is back
  assert.equal(b.allow(HOUR), true);
  assert.equal(b.left(HOUR), 1);
  // both are old
  assert.equal(b.left(HOUR + 1000), 2);
});

test('createBudget: 30 an hour by default', () => {
  const b = createBudget();
  for (let i = 0; i < 30; i++) { assert.equal(b.allow(i), true); b.note(i); }
  assert.equal(b.allow(31), false);
});

test('pauseReason: battery low and not charging, budget, else nothing', () => {
  assert.equal(pauseReason({ battery: 15, charging: false, budgetOk: true }), 'battery');
  assert.equal(pauseReason({ battery: 10, charging: false }), 'battery');
  assert.equal(pauseReason({ battery: 10, charging: true }), '');
  assert.equal(pauseReason({ battery: 16, charging: false }), '');
  assert.equal(pauseReason({ battery: undefined, charging: false }), '');
  assert.equal(pauseReason({ battery: 50, budgetOk: false }), 'budget');
  assert.equal(pauseReason({ budgetOk: true }), '');
  assert.equal(pauseReason({}), '');
});

test('buildPrompt: includes the language note, asks no screenshot to be mentioned, and fits both calls', () => {
  const note = 'Answer in Portuguese.';
  const p = buildPrompt({ hasAudio: true, hasImage: true, languageNote: note });
  assert.ok(p.includes(note));
  assert.ok(p.endsWith(note));
  assert.ok(p.includes('the last few seconds of its sound and see its screen'));
  assert.ok(p.includes('never mention screenshots, recordings, clips or audio files'));
  assert.ok(!/\bsay (?:that )?(?:this )?(?:is )?(?:a )?screenshot/i.test(p));
  const q = buildPrompt({ hasAudio: true, hasImage: false, languageNote: '' });
  assert.ok(!q.includes('see its screen'));
  assert.ok(q.includes('last few seconds of its sound'));
  assert.equal(q.endsWith(' '), false);
});
