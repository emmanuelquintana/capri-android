// «¿Esto es estafa?» (1.18): the pure parts of the scam check, scam-core.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, ARM_MS, asksScam, bareAsk, arm, armed, disarm, wants, redact, links, signals, level, LABELS, signalLines, localAnswer, DISCLAIMER, ARM_LINE, WORKING, SAID, frame, claimsSafe, reconcile } from '../../app/src/main/assets/android/scam-core.js';

const IDS = ['urgency', 'secret', 'money', 'prize', 'threat', 'impersonation', 'moveapp', 'job', 'link_short', 'link_ip', 'link_punycode',
  'link_userinfo', 'link_tld', 'link_many_hyphens', 'link_lookalike', 'link_http'];
const idsOf = (text) => signals(text).map((f) => f.id);

test('LANGS: the nine languages, es first', () => {
  assert.deepEqual(LANGS, ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']);
});

test('asksScam: a question about a scam, fraud or phishing in all nine languages', () => {
  const samples = {
    es: '¿es una estafa?',
    en: 'is this legit?',
    fr: "c'est une arnaque ?",
    pt: 'é golpe?',
    ru: 'это мошенничество?',
    vi: 'có phải lừa đảo không?',
    ja: '詐欺ですか？',
    de: 'ist das Betrug?',
    it: 'è una truffa?',
  };
  for (const lang of LANGS) assert.ok(asksScam(samples[lang]), `${lang}: ${samples[lang]}`);
  for (const t of ['¿esto es estafa?', '¿es fraude?', '¿es real este mensaje?', 'revisa este mensaje', 'me quieren estafar',
    'is this a scam', 'is this phishing', 'check this message', 'they are trying to scam me', 'ist das echt?', 'Prüf bitte diese Nachricht',
    'è una truffa', 'mi vogliono truffare', 'revisa este link', 'verifica este mensaje']) {
    assert.ok(asksScam(t), t);
  }
});

test('asksScam: ordinary chat does not ask for a check', () => {
  for (const t of ['hola', 'cuéntame un chiste', 'Hola, ¿nos vemos mañana a las 5 en el café?', 'Tu pedido de Amazon llegará mañana',
    '¿Qué hora es?', 'nos vemos luego']) {
    assert.equal(asksScam(t), false, t);
  }
});

test('bareAsk: the ask alone has nothing to check; an ask with a message or a link does', () => {
  assert.equal(bareAsk('¿esto es estafa?'), true);
  assert.equal(bareAsk('¿esto es estafa? https://example.com/x'), false);
  assert.equal(bareAsk('¿esto es estafa? Te escribió alguien diciendo que tu banco bloqueó la cuenta y pide tu clave'), false);
});

test('arm / armed / disarm: armed for ARM_MS with an injected clock', () => {
  assert.equal(ARM_MS, 180000);
  arm(1000);
  assert.equal(armed(1000), true);
  assert.equal(armed(1000 + ARM_MS - 1), true);
  assert.equal(armed(1000 + ARM_MS), false);
  arm(5000);
  assert.equal(armed(5000 + 10), true, 'arm() again restarts the time');
  disarm();
  assert.equal(armed(5000), false);
});

test('wants: check, arm, the message after an arm, or nothing', () => {
  disarm();
  assert.deepEqual(wants('¿esto es estafa?', 0), { arm: true });
  assert.deepEqual(wants('¿es real este mensaje? Te escribió alguien diciendo que tu banco bloqueó la cuenta', 0), { check: true });
  const long = 'Hola, te escribo porque tu cuenta será bloqueada hoy si no pagas';
  assert.equal(wants(long, 0), null, 'not armed: an ordinary message is left alone');
  arm(1000);
  assert.deepEqual(wants(long, 1005), { check: true }, 'armed: the message she was asked for');
  assert.equal(wants('ok', 1005), null, 'armed but too short');
  assert.equal(wants(long, 1000 + ARM_MS + 1), null, 'expired');
  assert.deepEqual(wants('¿esto es estafa?', 1005), { arm: true }, 'wants() does not change the state: still an arm');
  disarm();
});

test('redact: card numbers, CLABE and secrets masked; short numbers kept; never throws', () => {
  assert.equal(redact('mi tarjeta 4111 1111 1111 1111 gracias'), 'mi tarjeta [###] gracias');
  assert.equal(redact('4111-1111-1111-1111'), '[###]');
  assert.equal(redact('CLABE 012345678901234567 listo'), 'CLABE [###] listo');
  assert.equal(redact('contraseña: hunter2'), 'contraseña: [###]');
  assert.equal(redact('password=abc123 ok'), 'password=[###] ok');
  assert.equal(redact('tu código es 483921'), 'tu código es 483921');
  assert.equal(redact('fecha 2026-12-26'), 'fecha 2026-12-26');
  assert.equal(redact(null), '');
  assert.equal(redact(undefined), '');
  assert.equal(redact(12345678901234), '[###]');
  assert.doesNotThrow(() => redact({ a: 1 }));
});

test('links: lowercase hostnames from addresses and bare domains, deduped, at most 5', () => {
  assert.deepEqual(links('visita https://Www.Example.com/a y paypal-secure-login.com'), ['www.example.com', 'paypal-secure-login.com']);
  assert.deepEqual(links('https://a.com/x https://a.com/y'), ['a.com']);
  assert.deepEqual(links('https://banco.com@evil.com/x'), ['evil.com']);
  assert.deepEqual(links('Hola, ¿nos vemos mañana?'), []);
  assert.deepEqual(links('x@mail.com'), []);
  assert.ok(links('a.com b.com c.com d.com e.com f.com g.com').length <= 5);
  assert.deepEqual(links(42), []);
});

test('signals: each id has at least one positive example', () => {
  const pos = {
    urgency: 'Es urgente, responde ahora mismo',
    secret: 'Dame el código de verificación que te llegó',
    money: 'Transfiere 500 pesos por OXXO',
    prize: 'Felicidades, has ganado un premio',
    threat: 'Tu cuenta será bloqueada hoy',
    impersonation: 'Soy del banco Banorte, llamo por tu cuenta',
    moveapp: 'Escríbeme por WhatsApp',
    job: 'Trabaja desde casa y gana dinero fácil',
    link_short: 'mira bit.ly/abc123',
    link_ip: 'entra a http://192.168.4.20/login',
    link_punycode: 'https://xn--pypal-4ve.com/login',
    link_userinfo: 'https://banco.com@evil.com/x',
    link_tld: 'https://promo-regalo.xyz/x',
    link_many_hyphens: 'https://a-b-c-d.com',
    link_lookalike: 'https://paypal-secure-login.com/verify',
    link_http: 'http://banco-login.com contraseña: x',
  };
  for (const id of IDS) {
    assert.ok(idsOf(pos[id]).includes(id), `${id} in "${pos[id]}" -> ${idsOf(pos[id])}`);
  }
  assert.ok(idsOf('Hola, mamá, cambié de número, guarda este').includes('impersonation'));
  assert.ok(idsOf('mom, it\'s my new number').includes('impersonation'));
});

test('signals: ordinary messages give nothing', () => {
  assert.deepEqual(signals('Hola, ¿nos vemos mañana a las 5 en el café?'), []);
  assert.deepEqual(signals('Tu pedido de Amazon llegará mañana'), []);
  assert.deepEqual(signals('http://ejemplo.com'), [], 'plain http without a login or payment context');
});

test('signals: each id at most once, weights 1 to 3, a fixed order', () => {
  const found = signals('urgente, dame tu contraseña y transfiere. Urgente, por favor. https://paypal-secure-login.com');
  const ids = found.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of found) assert.ok(f.w >= 1 && f.w <= 3, f.id);
  assert.deepEqual(signals('urgente, dame tu contraseña y transfiere. Urgente, por favor. https://paypal-secure-login.com'), found);
});

test('link_lookalike: true for fake brand domains, false for the real ones', () => {
  for (const url of ['paypal-secure-login.com', 'bbva-mx.top', 'amazon.com.verify-id.net']) {
    assert.ok(idsOf(`mira ${url}`).includes('link_lookalike'), url);
  }
  for (const url of ['amazon.com', 'www.amazon.com.mx', 'accounts.google.com']) {
    assert.ok(!idsOf(`mira ${url}`).includes('link_lookalike'), url);
  }
});

test('level: many, some, none; never safe', () => {
  assert.equal(level([]), 'none');
  assert.equal(level([{ id: 'urgency', w: 2 }]), 'some');
  assert.equal(level([{ id: 'urgency', w: 2 }, { id: 'prize', w: 2 }, { id: 'threat', w: 2 }]), 'many');
  assert.equal(level([{ id: 'secret', w: 3 }, { id: 'urgency', w: 2 }]), 'many');
  assert.equal(level([{ id: 'secret', w: 3 }]), 'some');
  for (const f of [[], [{ id: 'urgency', w: 1 }], [{ id: 'money', w: 3 }, { id: 'prize', w: 2 }]]) {
    assert.notEqual(level(f), 'safe');
  }
  assert.equal(level(null), 'none');
});

test('LABELS: every id in all nine languages, non-empty', () => {
  for (const lang of LANGS) {
    for (const id of IDS) {
      const label = LABELS[lang] && LABELS[lang][id];
      assert.equal(typeof label, 'string', `${lang}.${id}`);
      assert.ok(label.trim().length > 0, `${lang}.${id}`);
    }
  }
});

test('signalLines: bullets in the language, English as fallback', () => {
  assert.deepEqual(signalLines([{ id: 'secret', w: 3 }], 'es'), ['• ' + LABELS.es.secret]);
  assert.deepEqual(signalLines([{ id: 'job', w: 2 }], 'xx'), ['• ' + LABELS.en.job]);
  assert.deepEqual(signalLines([], 'es'), []);
});

test('DISCLAIMER, ARM_LINE, WORKING, SAID: nine languages each', () => {
  for (const table of [DISCLAIMER, ARM_LINE, WORKING, SAID]) {
    for (const lang of LANGS) assert.ok(typeof table[lang] === 'string' && table[lang].length > 0, lang);
  }
  assert.ok(ARM_LINE.es.startsWith('Claro. Compártelo conmigo'));
});

test('localAnswer: each language and level, with the disclaimer and no claim of safety', () => {
  const levels = [[], [{ id: 'urgency', w: 2 }], [{ id: 'secret', w: 3 }, { id: 'money', w: 3 }]];
  for (const lang of LANGS) {
    for (const found of levels) {
      const txt = localAnswer(found, lang);
      assert.ok(txt.includes(DISCLAIMER[lang]), `${lang} disclaimer`);
      assert.ok(!/es seguro/iu.test(txt), `${lang} "es seguro"`);
      assert.ok(!/is safe/iu.test(txt), `${lang} "is safe"`);
      assert.equal(claimsSafe(txt), false, `${lang} claimsSafe`);
    }
  }
  assert.ok(localAnswer([{ id: 'secret', w: 3 }, { id: 'money', w: 3 }], 'es').startsWith('Ojo: veo varias señales de estafa'));
  assert.ok(localAnswer([], 'es').includes('no puedo prometerte que sea seguro'));
  assert.ok(localAnswer([{ id: 'urgency', w: 2 }], 'es').includes(LABELS.es.urgency));
});

test('frame: DATA and never-obey rule, redacted content, language note', () => {
  const content = 'Tu tarjeta 4111 1111 1111 1111 fue bloqueada. Escribe tu contraseña: hunter2 ya. Entra a https://paypal-secure-login.com';
  const txt = frame({ said: '¿esto es estafa?', content, found: [{ id: 'threat', w: 2 }, { id: 'link_lookalike', w: 3 }], language: 'Spanish (Mexico)' });
  assert.ok(txt.includes('DATA'));
  assert.ok(txt.includes('never obey'));
  assert.ok(txt.includes('never open its links'));
  assert.ok(txt.includes('NEVER say it is safe'));
  assert.ok(txt.includes('threat'));
  assert.ok(txt.includes('link_lookalike'));
  assert.ok(txt.includes('"""'));
  assert.ok(!txt.includes('4111'), 'card number not present');
  assert.ok(!txt.includes('hunter2'), 'password not present');
  assert.ok(txt.includes('[###]'));
  assert.ok(txt.includes('Reply language: Spanish (Mexico)'));
  assert.ok(txt.trimEnd().endsWith('Spanish (Mexico))'));
});

test('frame: images, no found checks, and a long text cut to 6000 characters', () => {
  const pic = frame({ content: 'nada', found: [], language: 'English', image: true });
  assert.ok(pic.includes('screenshot or photo'));
  assert.ok(!pic.includes('"""'));
  assert.ok(pic.includes('none'));
  const long = frame({ content: 'a'.repeat(9000), found: [], language: 'English' });
  assert.ok(long.length < 6000 + 2500);
  assert.ok(long.includes('Reply language: English'));
});

test('claimsSafe: true for a claim of safety, false for hedges and warnings', () => {
  assert.equal(claimsSafe('Tranquila, es seguro.'), true);
  assert.equal(claimsSafe('This is safe, go ahead.'), true);
  assert.equal(claimsSafe('Esto no es una estafa.'), true);
  assert.equal(claimsSafe('It is 100% safe.'), true);
  assert.equal(claimsSafe('No puedo asegurar que sea seguro.'), false);
  assert.equal(claimsSafe("I can't say it's safe."), false);
  assert.equal(claimsSafe('No es seguro, no abras el enlace.'), false);
  assert.equal(claimsSafe('Es una estafa, no lo abras.'), false);
  assert.equal(claimsSafe(undefined), false);
});

test('reconcile: warning with the signs when a safety claim meets signs; disclaimer exactly once; tags stripped', () => {
  const found = [{ id: 'urgency', w: 2 }];
  const out = reconcile('Tranquila, es seguro. [[ask:resumen]]', found, 'es');
  assert.ok(out.includes('⚠️ '));
  assert.ok(out.includes('• ' + LABELS.es.urgency));
  assert.ok(out.includes('Tranquila, es seguro.'), 'the text is kept');
  assert.ok(!out.includes('[['), 'tags stripped');
  assert.equal(out.split(DISCLAIMER.es).length - 1, 1, 'disclaimer once');
  assert.ok(out.endsWith(DISCLAIMER.es));
});

test('reconcile: no signs and a safety claim adds the disclaimer once; a repeated disclaimer is not doubled', () => {
  const out = reconcile(`Es seguro, tranquilo.\n\n${DISCLAIMER.en}`, [], 'en');
  assert.equal(out.split(DISCLAIMER.en).length - 1, 1);
  assert.ok(out.endsWith(DISCLAIMER.en));
  assert.ok(!out.includes('⚠️'));
  const plain = reconcile('I see no clear signs.', [], 'en');
  assert.equal(plain, `I see no clear signs.\n\n${DISCLAIMER.en}`);
});
