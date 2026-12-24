import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, stageOf, waitLine, cancelLabel, cancelledLine, fixLabel, failLine, planFor, planFromProblem, isCancelSay, micKind } from '../../app/src/main/assets/android/waiting-core.js';

const FIXES = ['ai_free', 'retry', 'wifi', 'mic', 'voice_on', 'volume', 'overlay', 'battery', 'notify'];
const KINDS = ['key', 'busy', 'freebusy', 'offline', 'mic', 'ears', 'other'];

test('stageOf boundaries', () => {
  assert.equal(stageOf(3.9), null);
  assert.equal(stageOf(4), 'thinking');
  assert.equal(stageOf(12), 'still');
  assert.equal(stageOf(30), 'long');
});

test('every language has the waiting lines', () => {
  assert.equal(LANGS.length, 9);
  for (const lang of LANGS) {
    for (const stage of ['thinking', 'still', 'long']) {
      const line = waitLine(lang, stage);
      assert.ok(typeof line === 'string' && line.length > 0, `${lang} ${stage}`);
    }
    const fell = waitLine(lang, null, { fell: true, name: 'Gemini' });
    assert.ok(fell.includes('Gemini'), `${lang} fell`);
    assert.ok(cancelLabel(lang).length > 0, `${lang} cancel`);
    assert.ok(cancelledLine(lang).length > 0, `${lang} cancelled`);
  }
});

test('unknown stage gives nothing, unknown language falls back to English', () => {
  assert.equal(waitLine('es', 'nope'), '');
  assert.equal(waitLine('xx', 'thinking'), waitLine('en', 'thinking'));
});

test('every language has every fix label and every fail line', () => {
  for (const lang of LANGS) {
    for (const fix of FIXES) assert.ok(fixLabel(lang, fix).length > 0, `${lang} ${fix}`);
    for (const kind of KINDS) assert.ok(failLine(lang, kind).length > 0, `${lang} ${kind}`);
  }
  assert.equal(fixLabel('es', 'unknown'), '');
  assert.equal(failLine('es', 'unknown'), '');
});

test('the free AI label differs between es and en', () => {
  assert.notEqual(fixLabel('es', 'ai_free'), fixLabel('en', 'ai_free'));
});

test('planFor picks the kind and the fix', () => {
  assert.deepEqual(planFor({ ok: false, code: 'busy' }, { free: true }), { kind: 'freebusy', fix: 'retry' });
  assert.deepEqual(planFor({ ok: false, code: 'busy' }, { free: false }), { kind: 'busy', fix: 'ai_free' });
  assert.deepEqual(planFor({ ok: false, error: '401 Unauthorized' }), { kind: 'key', fix: 'ai_free' });
  assert.deepEqual(planFor({ ok: false, error: '401 Unauthorized' }, { free: true }), { kind: 'key', fix: 'retry' });
  assert.deepEqual(planFor({ ok: false, error: 'fetch failed' }), { kind: 'offline', fix: 'wifi' });
  assert.deepEqual(planFor({ ok: false, error: 'whatever' }, { online: false }), { kind: 'offline', fix: 'wifi' });
  assert.equal(planFor({ ok: false, error: 'stopped' }), null);
  assert.equal(planFor({ ok: false, code: 'too_long', error: 'long' }), null);
  assert.deepEqual(planFor({ ok: false, code: 'gone' }, { free: false }), { kind: 'busy', fix: 'ai_free' });
  assert.deepEqual(planFor({ ok: false, error: 'boom' }), { kind: 'other', fix: 'retry' });
});

test('planFromProblem maps selfcheck problems', () => {
  assert.deepEqual(planFromProblem({ id: 'mic', fix: 'mic' }), { kind: 'mic', fix: 'mic' });
  assert.equal(planFromProblem({ id: 'nomic', fix: '' }), null);
  assert.equal(planFromProblem({ id: 'ears', fix: '' }), null);
  assert.deepEqual(planFromProblem({ id: 'ears', fix: 'voice_on' }), { kind: 'ears', fix: 'voice_on' });
  assert.deepEqual(planFromProblem({ id: 'offline', fix: 'wifi' }), { kind: 'offline', fix: 'wifi' });
  assert.equal(planFromProblem({ id: 'volume', fix: 'volume' }), null);
});

test('isCancelSay is true only for a whole cancel phrase', () => {
  for (const said of ['cancela', 'Capri, cancela', 'oye capri cancela', 'never mind', 'cancel', 'laisse tomber', 'отмена', 'キャンセル', 'abbrechen', 'annulla', 'hủy', 'para', 'cancela.']) {
    assert.equal(isCancelSay(said), true, said);
  }
  for (const said of ['cancela mi cita de mañana', 'pon música', 'para qué sirve esto', 'cancel my subscription to the news', '']) {
    assert.equal(isCancelSay(said), false, said);
  }
});

test('micKind tells only a real microphone or ears problem while voice is on', () => {
  assert.equal(micKind({ voiceOn: false, mic: false }), null);
  assert.deepEqual(micKind({ voiceOn: true, mic: false }), { kind: 'mic', fix: 'mic' });
  assert.deepEqual(micKind({ voiceOn: true, mic: true, ears: 'silenced' }), { kind: 'mic', fix: 'mic' });
  assert.deepEqual(micKind({ voiceOn: true, mic: true, ears: 'error:3' }), { kind: 'ears', fix: 'voice_on' });
  assert.equal(micKind({ voiceOn: true, mic: true, ears: 'listening' }), null);
  assert.equal(micKind({ voiceOn: true, mic: false, busy: 'call' }), null);
});
