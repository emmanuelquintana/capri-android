// Pausas activas (1.18): her words for the breaks, in the 9 languages, and the sentences that must stay with the others (breaks-words.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, answerPending, norm, words, LABEL, lineOn, lineExplain, lineOff, lineInterval, lineSkipToday, lineCount, linePraise, lineLater, lineSkipped, lineNoKinds, lineNotOn, lineNow, lineBadWindow } from '../../app/src/main/assets/android/breaks-words.js';

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

test('activar, en las 9 lenguas', () => {
  const cases = {
    es: 'activa las pausas activas',
    en: 'turn on the active breaks',
    fr: 'active les pauses actives',
    pt: 'ativa as pausas ativas',
    ru: 'включи активные паузы',
    vi: 'bật nghỉ giải lao',
    ja: '休憩をオンにして',
    de: 'aktiviere die aktiven Pausen',
    it: 'attiva le pause attive',
  };
  for (const [lg, text] of Object.entries(cases)) assert.deepEqual(parse(text, lg), { kind: 'on' }, `${lg}: ${text}`);
});

test('desactivar, en las 9 lenguas', () => {
  const cases = {
    es: 'desactiva las pausas',
    en: 'turn off the breaks',
    fr: 'désactive les pauses',
    pt: 'desativa as pausas',
    ru: 'отключи паузы',
    vi: 'tắt nghỉ giải lao',
    ja: '休憩をオフにして',
    de: 'deaktiviere die Pausen',
    it: 'disattiva le pause',
  };
  for (const [lg, text] of Object.entries(cases)) assert.deepEqual(parse(text, lg), { kind: 'off' }, `${lg}: ${text}`);
});

test('cada N minutos, en las 9 lenguas', () => {
  const cases = {
    es: 'pausas cada 45 minutos',
    en: 'breaks every 45 minutes',
    fr: 'pauses toutes les 45 minutes',
    pt: 'pausas a cada 45 minutos',
    ru: 'паузы каждые 45 минут',
    vi: 'nghỉ mỗi 45 phút',
    ja: '45分ごとに休憩',
    de: 'Pausen alle 45 Minuten',
    it: 'pause ogni 45 minuti',
  };
  for (const [lg, text] of Object.entries(cases)) assert.deepEqual(parse(text, lg), { kind: 'interval', everyMin: 45 }, `${lg}: ${text}`);
});

test('cada hora y media hora', () => {
  assert.deepEqual(parse('pausas cada hora', 'es'), { kind: 'interval', everyMin: 60 });
  assert.deepEqual(parse('pausas cada media hora', 'es'), { kind: 'interval', everyMin: 30 });
  assert.deepEqual(parse('breaks every hour', 'en'), { kind: 'interval', everyMin: 60 });
  assert.deepEqual(parse('pausas cada 2 horas', 'es'), { kind: 'interval', everyMin: 120 });
});

test('el intervalo se ajusta a 15..180 en pasos de 5', () => {
  assert.deepEqual(parse('pausas cada 5 minutos', 'es'), { kind: 'interval', everyMin: 15 });
  assert.deepEqual(parse('pausas cada 400 minutos', 'es'), { kind: 'interval', everyMin: 180 });
  assert.deepEqual(parse('pausas cada 47 minutos', 'es'), { kind: 'interval', everyMin: 45 });
});

test('«recuérdame estirarme cada hora» es la única recordatorio que toma; el resto se queda con los recordatorios', () => {
  assert.deepEqual(parse('recuérdame estirarme cada hora', 'es'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('remind me to stretch every hour', 'en'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('rappelle-moi de m’étirer toutes les heures', 'fr'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('me lembra de alongar a cada hora', 'pt'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('напомни размяться каждый час', 'ru'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('nhắc tôi duỗi người mỗi giờ', 'vi'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('ストレッチを1時間ごとに思い出して', 'ja'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('erinnere mich alle Stunde ans Dehnen', 'de'), { kind: 'on', everyMin: 60 });
  assert.deepEqual(parse('ricordami di allungarmi ogni ora', 'it'), { kind: 'on', everyMin: 60 });
  // no stretch, or no interval: the reminders keep them
  assert.equal(parse('recuérdame tomar la pastilla cada 8 horas', 'es'), null);
  assert.equal(parse('recuérdame llamar a mamá', 'es'), null);
  assert.equal(parse('recuérdame estirarme', 'es'), null, 'estirarme sin cada no es de pausas');
  assert.equal(parse('remind me to call mom', 'en'), null);
  assert.equal(parse('rappelle-moi d’appeler maman', 'fr'), null);
  assert.equal(parse('erinnere mich an den Termin', 'de'), null);
});

test('«no más pausas hoy», en las 9 lenguas', () => {
  const cases = {
    es: 'no más pausas hoy',
    en: 'no more breaks today',
    fr: 'pas de pauses aujourd’hui',
    pt: 'sem pausas hoje',
    ru: 'сегодня без пауз',
    vi: 'hôm nay không nghỉ nữa',
    ja: '今日は休憩なし',
    de: 'keine Pausen heute',
    it: 'niente pause oggi',
  };
  for (const [lg, text] of Object.entries(cases)) assert.deepEqual(parse(text, lg), { kind: 'skipToday' }, `${lg}: ${text}`);
});

test('¿cuántas pausas llevo hoy?, en las 9 lenguas', () => {
  const cases = {
    es: '¿cuántas pausas llevo hoy?',
    en: 'how many breaks have I had today',
    fr: 'combien de pauses aujourd’hui ?',
    pt: 'quantas pausas eu fiz hoje',
    ru: 'сколько пауз сегодня',
    vi: 'hôm nay nghỉ bao nhiêu lần',
    ja: '今日は休憩を何回した？',
    de: 'wie viele Pausen heute',
    it: 'quante pause oggi',
  };
  for (const [lg, text] of Object.entries(cases)) assert.deepEqual(parse(text, lg), { kind: 'count' }, `${lg}: ${text}`);
});

test('«hazme una pausa ahora», en las 9 lenguas', () => {
  const cases = {
    es: 'hazme una pausa ahora',
    en: 'give me a break now',
    fr: 'prends une pause maintenant',
    pt: 'faz uma pausa agora',
    ru: 'сделай паузу сейчас',
    vi: 'cho mình một giải lao ngay',
    ja: '今すぐ休憩して',
    de: 'mach eine Pause jetzt',
    it: 'fammi una pausa adesso',
  };
  for (const [lg, text] of Object.entries(cases)) assert.deepEqual(parse(text, lg), { kind: 'now' }, `${lg}: ${text}`);
});

test('las frases que no son de pausas dan null (los otros features se quedan con ellas)', () => {
  const others = [
    'qué hora es', 'pon una alarma a las 7', 'pon un temporizador de 10 minutos', 'ya lo hice', 'listo', 'llama a mamá',
    'hice ejercicio', 'tomé un vaso de agua', 'tardo 20 minutos', 'pausa la música ahora', 'pon en pausa la serie',
    'pausa ahora', 'quita la pausa de la serie', 'recuérdame tomar la pastilla cada 8 horas', 'ya estiré', 'hola Capri',
    '', '   ', 'pausas',
  ];
  for (const t of others) assert.equal(parse(t, 'es'), null, t);
});

test('las frases largas (más de 30 palabras) dan null', () => {
  const long = 'pausas '.repeat(31).trim();
  assert.equal(parse(long, 'es'), null);
  assert.equal(parse('activa las pausas activas', 'es')?.kind, 'on', '4 palabras');
});

test('la idioma no cambia lo que entiende: una frase en inglés funciona con lang es', () => {
  assert.deepEqual(parse('turn on the active breaks', 'es'), { kind: 'on' });
  assert.deepEqual(parse('activa las pausas activas', 'en'), { kind: 'on' });
});

test('respuestas con la notificación en pantalla: listo, ya estiré, luego, hoy no (y null fuera de eso)', () => {
  assert.equal(answerPending('ya estiré'), 'done');
  assert.equal(answerPending('Ya, listo'), null, 'una frase con más palabras no cuenta');
  assert.equal(answerPending('listo'), 'done');
  assert.equal(answerPending('¡Listo!'), 'done');
  assert.equal(answerPending('ya'), 'done');
  assert.equal(answerPending('luego'), 'later');
  assert.equal(answerPending('en 10 minutos'), 'later');
  assert.equal(answerPending('hoy no'), 'skip');
  assert.equal(answerPending('no hoy'), 'skip');
  assert.equal(answerPending('qué hora es'), null);
  assert.equal(answerPending('ya lo hice'), null, 'ya lo hice es de los recordatorios');
  assert.equal(answerPending(''), null);
});

test('respuestas en las otras lenguas', () => {
  assert.equal(answerPending('fait'), 'done');
  assert.equal(answerPending('feito'), 'done');
  assert.equal(answerPending('готово'), 'done');
  assert.equal(answerPending('xong'), 'done');
  assert.equal(answerPending('erledigt'), 'done');
  assert.equal(answerPending('fatto'), 'done');
  assert.equal(answerPending('できた'), 'done');
  assert.equal(answerPending('plus tard'), 'later');
  assert.equal(answerPending('позже'), 'later');
  assert.equal(answerPending('spater'), 'later');
  assert.equal(answerPending('piu tardi'), 'later');
  assert.equal(answerPending('pas aujourd hui'), 'skip');
  assert.equal(answerPending('не сегодня'), 'skip');
  assert.equal(answerPending('heute nicht'), 'skip');
  assert.equal(answerPending('今日はいい'), 'skip');
});

test('los botones de la notificación, en las 9 lenguas', () => {
  for (const lg of LANGS) {
    assert.ok(LABEL[lg], lg);
    for (const k of ['done', 'later', 'skip']) assert.ok(LABEL[lg][k] && LABEL[lg][k].length > 0, `${lg}.${k}`);
  }
  assert.equal(LABEL.es.later, 'En 10 min');
});

test('las respuestas: cada idioma tiene todas sus frases', () => {
  for (const lg of LANGS) {
    const w = words(lg);
    for (const k of ['on', 'explain', 'off', 'interval', 'skipToday', 'count', 'later', 'skipped', 'noKinds', 'notOn', 'now', 'badWindow']) {
      assert.ok(typeof w[k] === 'string' && w[k].length > 0, `${lg}.${k}`);
    }
    assert.equal(w.praise.length, 3, `${lg}.praise`);
  }
});

test('las respuestas rellenan sus datos y no dicen «debes» ni dan consejos médicos', () => {
  for (const lg of LANGS) {
    const on = lineOn(lg, { n: 45, from: '09:00', to: '21:00' });
    assert.ok(on.includes('45') && on.includes('09:00') && on.includes('21:00'), `${lg} on`);
    const ex = lineExplain(lg, { n: 45, from: '09:00', to: '21:00' });
    assert.ok(ex.includes('45'), `${lg} explain`);
    assert.ok(/dispositi|médic|medic|device|appareil|Gerät|Medizin|устройств|thiết bị|医療/i.test(ex), `${lg} explain dice que no es un dispositivo médico`);
    assert.ok(lineInterval(lg, 60).includes('60'));
    assert.ok(lineOff(lg).length > 0);
    assert.ok(lineSkipToday(lg).length > 0);
    const c = lineCount(lg, { done: 2, later: 1, skipped: 3 });
    assert.ok(c.includes('2') && c.includes('1') && c.includes('3'), `${lg} count`);
    assert.ok(lineLater(lg) && lineSkipped(lg) && lineNoKinds(lg) && lineNotOn(lg) && lineNow(lg) && lineBadWindow(lg));
    for (const v of [0, 1, 2]) assert.ok(linePraise(lg, v).length > 0, `${lg} praise ${v}`);
    for (const t of [on, ex, c, lineNow(lg), lineNotOn(lg), lineNoKinds(lg)]) {
      assert.doesNotMatch(t, /tienes que|debes|hay que|you must|must |\bdoit\b|\bdevi\b|müssen|dovrai|надо|должен|しなければ/i, `${lg}: ${t}`);
      assert.doesNotMatch(t, /\{\w+\}/, `${lg} sin huecos sin rellenar: ${t}`);
    }
  }
});

test('un idioma que no existe usa español; las palabras de español están', () => {
  assert.equal(words('xx').on, words('es').on);
  assert.equal(words(undefined).on, words('es').on);
  assert.match(words('es').on, /Pausas activas/);
});

test('norm: sin acentos, sin signos, en minúsculas', () => {
  assert.equal(norm('¡Qué PAUSA, ¿eh?!'), 'que pausa eh');
  assert.equal(norm('Пауза!'), 'пауза');
});

test('una frase con ruido y mayúsculas se entiende igual', () => {
  assert.deepEqual(parse('¡ACTIVA las PAUSAS activas!', 'es'), { kind: 'on' });
  assert.deepEqual(parse('  desactiva   las pausas  ', 'es'), { kind: 'off' });
});
