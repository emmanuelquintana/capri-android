import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../app/src/main/assets/capri/src/renderer/js/chat.js', import.meta.url), 'utf8');
const m = /^const LOOK_ASK = (\/.*\/[a-z]*);/m.exec(src);
assert.ok(m, 'no encuentro LOOK_ASK');
const LOOK = (0, eval)(m[1]);

test('«explícame este error» looks at the screen', () => {
  for (const t of ['explícame este error', 'qué significa este mensaje', 'explain this error', 'what does this error mean', 'explique-moi cette erreur', 'explica esse erro', 'erkläre mir diesen Fehler',
    'spiegami questo errore', 'объясни эту ошибку', 'giải thích lỗi này', 'このエラーを説明して']) assert.ok(LOOK.test(t), t);
  for (const t of ['explícame la fotosíntesis', 'qué hora es', 'abre spotify', 'explain quantum physics']) assert.ok(!LOOK.test(t), t);
});
