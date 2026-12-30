// Su cuarto (1.18): las palabras en los 9 idiomas y lo que entiende (room-words.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const W = await import('../../app/src/main/assets/android/room-words.js');
const C = await import('../../app/src/main/assets/android/room-core.js');

test('cada cosa, lugar, rango y actividad tiene su nombre en los 9 idiomas', () => {
  const need = (o, what) => W.LANGS.forEach((l) => assert.ok(o?.[l] && o[l].length > 0, `${what} ${l}`));
  C.ITEMS.forEach((i) => need(W.NAMES[i.id], i.id));
  C.GROUPS.forEach((s) => need(W.SLOT_NAMES[s], s)); need(W.SLOT_NAMES.custom, 'custom');
  C.RANKS.forEach((r) => need(W.RANK_NAMES[r.id], r.id));
  for (let h = 0; h < 24; h++) need(W.DOING[C.doingAt(h).what], `doing ${h}`);
  assert.equal(Object.keys(W.NAMES).length, C.ITEMS.length);
});

test('las frases se arman con sus datos en cada idioma, sin llaves sueltas', () => {
  for (const l of W.LANGS) {
    const all = [
      W.lineUnlock(l, ['rug-pink', 'cactus']), W.lineOpen(l, 'watch'), W.lineNext(l, { days: 12, rank: 'friends', next: { id: 'rug-star', inDays: 18 } }),
      W.lineNext(l, { days: 999, rank: 'family', next: null }), W.lineWeather(l, 'rain'), W.lineWeather(l, 'rain', true), W.lineWeather(l, 'cold'),
      W.lineWeather(l, 'hot'), W.lineBack(l), W.lineWeatherSwitch(l, true), W.lineWeatherSwitch(l, false),
    ];
    all.forEach((t) => { assert.ok(t.length > 5, l); assert.ok(!/[{}]/.test(t), `${l}: ${t}`); });
    assert.ok(W.lineUnlock(l, ['rug-pink']).includes(W.nameOf('rug-pink', l)));
  }
  assert.ok(W.lineNext('es', { days: 12, rank: 'friends', next: { id: 'rug-star', inDays: 18 } }).includes('Alfombra de estrellas'));
  assert.equal(W.nameOf('rug-pink', 'zz'), 'Pink rug', 'un idioma raro cae en inglés');
});

const YES = [
  ['es', 'muéstrame tu cuarto', 'room.open'], ['es', 'Capri, ábreme tu habitación', 'room.open'],
  ['en', 'show me your room', 'room.open'], ['en', 'can I see your bedroom?', 'room.open'],
  ['fr', 'montre-moi ta chambre', 'room.open'], ['pt', 'me mostra o seu quarto', 'room.open'],
  ['ru', 'покажи мне свою комнату', 'room.open'], ['vi', 'cho mình xem phòng của bạn', 'room.open'],
  ['ja', '部屋を見せて', 'room.open'], ['de', 'zeig mir dein Zimmer', 'room.open'], ['it', 'mostrami la tua stanza', 'room.open'],
  ['es', '¿qué falta por desbloquear en tu cuarto?', 'room.next'], ['es', 'qué me falta desbloquear', 'room.next'],
  ['en', 'what is next to unlock in your room', 'room.next'], ['pt', 'o que falta desbloquear no quarto', 'room.next'],
  ['de', 'was kommt als Nächstes in deinem Zimmer', 'room.next'], ['it', 'cosa si sblocca', 'room.next'], ['ja', '次に解放されるのは？', 'room.next'],
  ['es', 'vístete según el clima', 'weather.on'], ['en', 'dress for the weather', 'weather.on'], ['fr', 'habille-toi selon la météo', 'weather.on'],
  ['pt', 'se vista pelo clima', 'weather.on'], ['ru', 'одевайся по погоде', 'weather.on'], ['vi', 'mặc đồ theo thời tiết', 'weather.on'],
  ['ja', '天気に合わせて着替えて', 'weather.on'], ['de', 'zieh dich nach dem Wetter an', 'weather.on'], ['it', 'vestiti in base al meteo', 'weather.on'],
  ['es', 'ya no te vistas según el clima', 'weather.off'], ['en', 'stop dressing for the weather', 'weather.off'], ['fr', 'arrête de t’habiller selon la météo', 'weather.off'],
  ['pt', 'para de se vestir pelo clima', 'weather.off'], ['ru', 'хватит одеваться по погоде', 'weather.off'], ['vi', 'đừng mặc đồ theo thời tiết nữa', 'weather.off'],
  ['ja', '天気に合わせなくていい', 'weather.off'], ['de', 'zieh dich nicht mehr nach dem Wetter an', 'weather.off'], ['it', 'non vestirti più in base al meteo', 'weather.off'],
];
test('lo que entiende, en los 9 idiomas', () => {
  for (const [l, said, kind] of YES) assert.equal(W.parse(said)?.kind, kind, `${l}: ${said}`);
});
test('lo que NO es suyo: el clima, el cuarto de otra persona, charla normal', () => {
  for (const said of ['¿qué clima hace?', 'what is the weather', 'mi cuarto está sucio', 'limpia tu cuarto de correo', 'pon una alarma', 'show me the room service menu', 'my room is a mess', '', null,
    'abre tu cuarto de baño y también el garaje y luego la cocina y después el jardín de atrás por favor ahora mismo']) assert.equal(W.parse(said), null, String(said));
});

test('los textos de la pantalla del cuarto (room-page.js) están completos en los 9 idiomas', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../app/src/main/assets/android/room-page.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const T = Object.fromEntries'), src.indexOf('}).map(([k, v]) => [k, row(v)[lang]]));'));
  const rows = [...block.matchAll(/^ {2}(\w+): '((?:[^'\\]|\\.)*)',?$/gm)];
  assert.ok(rows.length > 45, `filas leídas: ${rows.length}`);
  for (const [, key, text] of rows) {
    const parts = text.split('|');
    assert.equal(parts.length, 9, `${key}: ${parts.length} idiomas`);
    parts.forEach((p, i) => assert.ok(p.trim().length > 0, `${key} idioma ${i}`));
    const vars = (t) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    parts.forEach((p, i) => assert.equal(vars(p), vars(parts[0]), `${key}: variables en el idioma ${i}`));
  }
});
