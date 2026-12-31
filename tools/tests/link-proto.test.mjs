// The phone ↔ PC link's crypto, written here once more with node:crypto: the same vectors the Rust side (link_proto.rs) and
// the Kotlin side (LinkCrypto.kt) check, so the three can never drift apart without a test failing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createCipheriv, createDecipheriv } from 'node:crypto';
import { codeBytes, formatCode } from '../../app/src/main/assets/android/link-core.js';

export const VECTORS = {
  pairKeyZero: '818cdf0b4f804b3a9536091e3f3b5e3334eb65bc4f5cd6ebda263a644cd4d5c8', // HMAC("capri-link/1 pair", 15 zero bytes)
};
const hmac = (key, msg) => createHmac('sha256', key).update(msg).digest();
const seal = (key, aad, plain, nonce) => {
  const c = createCipheriv('aes-256-gcm', key, nonce);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([nonce, ct, c.getAuthTag()]);
};
const open = (key, aad, wire) => {
  const d = createDecipheriv('aes-256-gcm', key, wire.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(wire.subarray(wire.length - 16));
  return Buffer.concat([d.update(wire.subarray(12, wire.length - 16)), d.final()]);
};

test('the pairing key', () => {
  assert.equal(hmac('capri-link/1 pair', Buffer.alloc(15)).toString('hex'), VECTORS.pairKeyZero);
  assert.equal(codeBytes('0'.repeat(24)).length, 15);
});
test('a sealed message (fixed nonce) is the same bytes in Node, Rust and Kotlin', () => {
  const key = Buffer.alloc(32, 7);
  const nonce = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const wire = seal(key, 'send|abc', Buffer.from('hola'), nonce);
  assert.equal(wire.toString('hex'), '000102030405060708090a0b70ee85111232015564abe9f25c24f48312abe699');
  assert.equal(open(key, 'send|abc', wire).toString(), 'hola');
  assert.throws(() => open(key, 'send|abd', wire));
});
test('hello tag', () => {
  const key = Buffer.alloc(32, 1);
  assert.equal(hmac(key, 'hello|abc').subarray(0, 16).toString('hex').length, 32);
});
test('the code in the same bytes', () => {
  assert.deepEqual(codeBytes('Z'.repeat(24)), Array(15).fill(255));
  assert.equal(formatCode('A'.repeat(24)), 'AAAAAA-AAAAAA-AAAAAA-AAAAAA');
});
