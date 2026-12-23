import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_ASK, SELF_ASK, problems, compose, fixLine, kindOf, LANGS } from '../../app/src/main/assets/android/selfcheck-core.js';

test('asks', () => {
  for (const t of ['revísate', 'capri revísate', 'haz un diagnóstico', 'por qué no me escuchas', 'no me escuchas', 'check yourself', 'run a self check', 'why can\'t you hear me', 'vérifie-toi', 'verifique-se', 'проверь себя', 'tự kiểm tra', 'カプリ、チェックして', 'überprüf dich', 'controllati'])
    assert.ok(SELF_ASK.test(t), t);
  for (const t of ['qué hora es', 'revisa mis apps', 'sube el volumen', 'mi resumen del día', 'no me gusta el clima']) assert.ok(!SELF_ASK.test(t), t);
});

test('all fine', () => {
  const facts = { mic: true, voiceOn: true, ears: 'listening', busy: '', volume: 0.5, online: true, overlay: true, saver: false };
  assert.deepEqual(problems(facts, { ok: true, provider: 'groq' }), []);
  assert.equal(compose('es', []).offer, null);
});

test('order and the one offer', () => {
  const facts = { mic: false, voiceOn: false, volume: 0, online: true, overlay: true };
  const list = problems(facts, { ok: false, error: '401 invalid api key', provider: 'gemini' });
  assert.deepEqual(list.map((p) => p.id), ['mic', 'mute', 'ai_key']);
  const { line, offer } = compose('es', list);
  assert.deepEqual(offer, { id: 'mic', fix: 'mic' });
  assert.match(line, /micrófono/);
  assert.match(line, /¿Te abro la pantalla/);
  assert.equal((line.match(/\?/g) || []).length, 1); // one question only
});

test('offline hides AI complaints; busy mic has no fix; stuck ears', () => {
  assert.deepEqual(problems({ online: false }, { ok: false, error: 'offline' }).map((p) => p.id), ['offline']);
  const busy = problems({ mic: true, busy: 'call' }, null);
  assert.deepEqual(busy, [{ id: 'busy', fix: '' }]);
  assert.equal(compose('en', busy).offer, null);
  assert.deepEqual(problems({ mic: true, voiceOn: true, ears: 'error:7' }, null).map((p) => p.id), ['ears']);
});

test('PC: no microphone found says so and offers nothing', () => {
  const list = problems({ online: true, noDevice: true }, null);
  assert.deepEqual(list, [{ id: 'nomic', fix: '' }]);
  for (const l of LANGS) assert.ok(compose(l, list).line.length > 30, l);
});

test('quota, and a voice model never downloaded', () => {
  const q = problems({ online: true }, { ok: false, error: '429 RESOURCE_EXHAUSTED quota', provider: 'gemini' });
  assert.deepEqual(q, [{ id: 'ai_quota', fix: 'ai_free' }]);
  assert.match(compose('es', q).line, /cuota/);
  const m = problems({ online: true, mic: true, noModel: true }, null);
  assert.deepEqual(m, [{ id: 'model', fix: '' }]);
  for (const l of LANGS) assert.ok(compose(l, m).line.length > 30 && compose(l, q).offer?.fix === 'ai_free', l);
  assert.deepEqual(problems({ mic: false, noModel: true }, null).map((p) => p.id), ['mic']); // one cause at a time
});

test('a microphone that only sends silence', () => {
  assert.deepEqual(problems({ mic: true, ears: 'silenced' }, null), [{ id: 'silence', fix: 'mic' }]);
  assert.deepEqual(problems({ mic: true, silent: true }, null).map((p) => p.id), ['silence']);
  for (const l of LANGS) assert.ok(compose(l, [{ id: 'silence', fix: 'mic' }]).offer?.fix === 'mic', l);
});

test('free AI failing has nothing to switch to', () => {
  const list = problems({ online: true }, { ok: false, error: 'busy', provider: 'pollinations' });
  assert.deepEqual(list, [{ id: 'ai_down', fix: '' }]);
});

test('every language says everything', () => {
  assert.deepEqual([...LANGS].sort(), ['de', 'en', 'es', 'fr', 'it', 'ja', 'pt', 'ru', 'vi']);
  const all = problems({ online: false, mic: false, volume: 0, overlay: false, saver: true, unrestricted: false }, null);
  for (const l of LANGS) {
    assert.ok(compose(l, []).line.length > 10);
    assert.ok(compose(l, all).line.length > 40);
    for (const k of ['did', 'opened', 'failed', 'no']) assert.ok(fixLine(l, k).length > 3, `${l} ${k}`);
    for (const id of ['offline', 'mic', 'ears', 'mute', 'overlay', 'ai_key', 'ai_down', 'saver']) assert.match(compose(l, [{ id, fix: 'x' }]).line, /[?？]/, `${l} ${id}`);
  }
  assert.equal(kindOf('mic'), 'opens'); assert.equal(kindOf('volume'), 'does');
});

test('«prueba mi configuración» asks', () => {
  for (const t of ['prueba mi configuración', 'prueba mi micrófono', 'haz las pruebas', 'test my setup', 'run the tests', 'teste ma configuration', 'teste minha configuração', 'проверь мою настройку', 'kiểm tra cấu hình', '設定をテスト', 'teste meine Einstellungen', 'prova la mia configurazione']) assert.ok(TEST_ASK.test(t), t);
  for (const t of ['revísate', 'qué hora es', 'prueba esta canción']) assert.ok(!TEST_ASK.test(t), t);
});
