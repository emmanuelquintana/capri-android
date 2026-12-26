// node --test tools/tests/   (1.18: «Resumen de partida»: the numbers kept, the honest words, what she is asked)
import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, sample, finish, keep, report, fpsLine, totals, weekReport, asked, duration, MIN_MS, KEEP, words } from '../../app/src/main/assets/android/gamesession-core.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const T0 = 1_800_000_000_000;

function played(minutes, vitals = []) {
  const s = begin(T0, 'Genshin');
  vitals.forEach((v, i) => sample(s, v, T0 + i * 60000));
  return finish(s, T0 + minutes * 60000);
}

test('a session shorter than 3 minutes is not a match', () => {
  assert.equal(played(2, [{ temp: 30 }]), null);
  assert.equal(finish(null, T0), null);
  assert.ok(played(3, []));
  assert.equal(MIN_MS, 180000);
});

test('sample keeps only totals: max and average, battery first and last', () => {
  const r = played(45, [
    { temp: 31.2, percent: 80, thermal: 0, charging: false },
    { temp: 40.4, percent: 74, thermal: 2 },
    { temp: 38.0, percent: 66, thermal: 1 },
  ]);
  assert.equal(r.tMax, 40.4);
  assert.equal(r.tAvg, 36.5);
  assert.equal(r.thMax, 2);
  assert.equal(r.bat0, 80);
  assert.equal(r.bat1, 66);
  assert.equal(r.game, 'Genshin');
  assert.equal(r.ms, 45 * 60000);
  assert.ok(!('samples' in r));
});

test('a sensor that is not there (0, null, 900, text) is ignored and never invented', () => {
  const r = played(10, [{ temp: 0, cpu: 'a', gpuTemp: 900, percent: 'x' }, {}, null, undefined]);
  assert.equal(r.tMax, undefined);
  assert.equal(r.cpuAvg, undefined);
  assert.equal(r.gpuTMax, undefined);
  assert.equal(r.bat0, undefined);
  const text = report(r, 'es');
  assert.match(text, /Jugaste 10 min a Genshin\./);
  assert.match(text, /no me dio más datos que el tiempo/);
  assert.doesNotMatch(text, /°C/);
});

test('PC numbers: processor and NVIDIA card', () => {
  const r = played(90, [{ cpu: 60, gpuTemp: 70, gpuUtil: 90 }, { cpu: 80, gpuTemp: 79, gpuUtil: 100 }]);
  assert.equal(r.cpuAvg, 70);
  assert.equal(r.cpuMax, 80);
  assert.equal(r.gpuTMax, 79);
  assert.equal(r.gpuUAvg, 95);
  const text = report(r, 'en', { device: 'pc' });
  assert.match(text, /You played for 1 h 30 min of Genshin\./);
  assert.match(text, /graphics card reached 79 °C and worked at 95 % on average/);
  assert.match(text, /warmed up a bit/);
});

test('heat words: a phone battery of 46 °C is hot, thermal state 3 is hot, 31 °C is cool', () => {
  assert.match(report(played(20, [{ temp: 46 }]), 'es'), /Se calentó bastante/);
  assert.match(report(played(20, [{ temp: 33, thermal: 3 }]), 'es'), /Se calentó bastante/);
  assert.match(report(played(20, [{ temp: 31 }]), 'es'), /fresquito/);
  assert.match(report(played(20, [{ temp: 40 }]), 'es'), /un poco, pero normal/);
});

test('battery: down, and charging', () => {
  assert.match(report(played(30, [{ percent: 90 }, { percent: 70 }]), 'es'), /bajó de 90 % a 70 %/);
  assert.match(report(played(30, [{ percent: 50, charging: true }, { percent: 60, charging: true }]), 'es'), /cargando \(50 % → 60 %\)/);
});

test('FPS are never reported: only the honest note, once', () => {
  const r = played(30, [{ temp: 35, fps: 60 }]);
  assert.doesNotMatch(report(r, 'es'), /FPS/);
  assert.match(report(r, 'es', { first: true }), /Los FPS no te los puedo dar/);
  assert.match(fpsLine('en', 'pc'), /neither Windows lets/);
  assert.match(fpsLine('en', 'phone'), /neither Android lets/);
});

test('every language has every line and fills every placeholder', () => {
  const base = Object.keys(words('es')).sort();
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(words(l)).sort(), base, l);
    const r = played(95, [{ temp: 41, cpu: 50, gpuTemp: 80, gpuUtil: 70, percent: 80, thermal: 1 }, { temp: 43, percent: 60 }]);
    for (const device of ['phone', 'pc']) {
      const text = report(r, l, { device, first: true });
      assert.doesNotMatch(text, /\{\w+\}/, `${l} ${device}`);
      assert.ok(text.length > 40);
    }
    assert.doesNotMatch(weekReport([played(40, [{ temp: 30 }])], T0 + 60000, l), /\{\w+\}/, l);
    assert.doesNotMatch(duration(3600000 * 2 + 60000 * 5, l), /\{/);
  }
});

test('keep: newest last, capped at 60, junk dropped', () => {
  let list = [];
  for (let i = 0; i < 70; i++) list = keep(list, { t: T0 + i, ms: 1 });
  assert.equal(list.length, KEEP);
  assert.equal(list[list.length - 1].t, T0 + 69);
  assert.deepEqual(keep([{ x: 1 }, null, 'a'], { t: 5, ms: 5 }), [{ t: 5, ms: 5 }]);
  assert.deepEqual(keep('nope', null), []);
});

test('totals: the last 7 days, or today; the game played most', () => {
  const DAY = 86400000;
  const now = T0 + 3 * DAY;
  const list = [
    { t: now - 10 * DAY, ms: 3600000, game: 'Viejo' },
    { t: now - 2 * DAY, ms: 1800000, game: 'A' },
    { t: now - 1 * DAY, ms: 3600000, game: 'B' },
    { t: now - 60000, ms: 600000, game: 'B' },
  ];
  const w = totals(list, now, 'week');
  assert.equal(w.n, 3);
  assert.equal(w.ms, 1800000 + 3600000 + 600000);
  assert.equal(w.top, 'B');
  assert.equal(totals(list, now, 'today').n >= 0, true);
  assert.match(weekReport(list, now, 'es'), /Esta semana jugaste 3 partidas y 1 h 40 min en total\. Lo que más jugaste: B\./);
  assert.match(weekReport([], now, 'es'), /no has jugado nada/);
  assert.match(weekReport([list[1]], now, 'en'), /played 1 match and 30 min/);
});

test('asked: summary, totals, FPS, heat, on and off, in the nine languages', () => {
  assert.deepEqual(asked('Capri, resumen de mi partida'), { kind: 'last' });
  assert.deepEqual(asked('¿cómo me fue en la partida?'), { kind: 'last' });
  assert.deepEqual(asked('¿cuánto jugué esta semana?'), { kind: 'total', scope: 'week' });
  assert.deepEqual(asked('cuánto jugué hoy'), { kind: 'total', scope: 'today' });
  assert.deepEqual(asked('how long did I play today'), { kind: 'total', scope: 'today' });
  assert.deepEqual(asked('game recap'), { kind: 'last' });
  assert.deepEqual(asked('¿puedes ver mis FPS?'), { kind: 'fps' });
  assert.deepEqual(asked('what is my frame rate'), { kind: 'fps' });
  assert.deepEqual(asked('se calentó mi celular jugando'), { kind: 'heat' });
  assert.deepEqual(asked('apaga el resumen de partida'), { kind: 'off' });
  assert.deepEqual(asked('dame el resumen de partida al terminar'), { kind: 'on' });
  assert.deepEqual(asked('résumé de ma partie'), { kind: 'last' });
  assert.deepEqual(asked('resumo da partida'), { kind: 'last' });
  assert.deepEqual(asked('итоги игры'), { kind: 'last' });
  assert.deepEqual(asked('tóm tắt ván chơi'), { kind: 'last' });
  assert.deepEqual(asked('ゲームのまとめ'), { kind: 'last' });
  assert.deepEqual(asked('Spielzusammenfassung'), { kind: 'last' });
  assert.deepEqual(asked('riepilogo della partita'), { kind: 'last' });
});

test('asked: ordinary talk is left alone', () => {
  for (const s of ['hola', 'resume este pdf', 'qué temperatura hace afuera', 'juguemos ajedrez', 'ponme música', '', null, 'esta es una frase muy larga que no pregunta nada de las partidas ni de los juegos y que pasa de catorce palabras sin problema']) {
    assert.equal(asked(s), null, String(s));
  }
});
