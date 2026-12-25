// node --test tools/tests/   (1.18: moments.js, the chat hooks, with a fake window.dev.chat: no DOM)
import test from 'node:test';
import assert from 'node:assert/strict';
import { moments } from '../../app/src/main/assets/android/moments.js';

// a fake chat with the three methods moments.js wraps
function fakeWindow() {
  const calls = { remember: [] };
  const chat = {
    history: [],
    remember(message) { calls.remember.push(message); },
    personal() { return ['base line']; },
  };
  globalThis.window = { dev: { chat } };
  return { chat, calls };
}

function store(initial = {}) {
  let mem = { ...initial };
  return {
    readMemory: () => mem,
    saveMemory: (patch) => { mem = { ...mem, ...patch }; },
    get: () => mem,
  };
}

test('remember: a plan from your own message is kept; hers and non-plans are not', () => {
  const { chat } = fakeWindow();
  const s = store({ soon: [] });
  moments({ cfg: () => ({ provider: 'pollinations' }), readMemory: s.readMemory, saveMemory: s.saveMemory });
  chat.history.push({ role: 'assistant', content: 'mañana tengo examen a las 9' }); chat.personal();
  assert.deepEqual(s.get().soon, []);
  chat.history.push({ role: 'user', content: '¿cuándo es mi examen?' }); chat.personal();
  assert.deepEqual(s.get().soon, []);
  chat.history.push({ role: 'user', content: 'mañana tengo examen de química a las 9' }); chat.personal();
  assert.equal(s.get().soon.length, 1);
  assert.equal(s.get().soon[0].title, 'examen de química');
});

test('remember: off with the Claude provider or the long memory switched off; never throws', () => {
  const { chat } = fakeWindow();
  const s = store({ soon: [] });
  moments({ cfg: () => ({ provider: 'claude' }), readMemory: s.readMemory, saveMemory: s.saveMemory });
  chat.history.push({ role: 'user', content: 'mañana tengo examen a las 9' }); chat.personal();
  assert.deepEqual(s.get().soon, []);

  const s2 = store({ soon: [] });
  moments({ cfg: () => ({ provider: 'pollinations', longMemory: false }), readMemory: s2.readMemory, saveMemory: s2.saveMemory });
  chat.history.push({ role: 'user', content: 'mañana tengo examen a las 9' }); chat.personal();
  assert.deepEqual(s2.get().soon, []);

  const s3 = store({});
  const broken = () => { throw new Error('boom'); };
  moments({ cfg: () => ({ provider: 'pollinations' }), readMemory: broken, saveMemory: s3.saveMemory });
  assert.doesNotThrow(() => { chat.history.push({ role: 'user', content: 'mañana tengo examen a las 9' }); chat.personal(); });
});

test('personal: one line with the plans that are due (yesterday to 7 days ahead), none when the list is empty', () => {
  const { chat } = fakeWindow();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const s = store({ soon: [{ title: 'examen de química', at: tomorrow.getTime(), timed: true, key: 'm:k:x' }] });
  const mom = moments({ cfg: () => ({ provider: 'pollinations' }), readMemory: s.readMemory, saveMemory: s.saveMemory });
  const lines = chat.personal();
  assert.equal(lines.length, 2);
  assert.match(lines[1], /examen de química \(tomorrow\)/);
  assert.deepEqual(mom.list(), s.get().soon);

  const fresh = fakeWindow();
  const empty = store({ soon: [] });
  moments({ cfg: () => ({ provider: 'pollinations' }), readMemory: empty.readMemory, saveMemory: empty.saveMemory });
  assert.deepEqual(fresh.chat.personal(), ['base line']);
});
