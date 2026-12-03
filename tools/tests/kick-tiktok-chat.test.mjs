// node --test tools/tests/   (the live chat by link: Kick and TikTok, read-only and with no key)
import test from 'node:test';
import assert from 'node:assert/strict';
import { kickChannel, kickFrame, kickChat, KICK_CHAT_URL, tiktokUser, filterComments, cleanPrefix } from '../../app/src/main/assets/android/stream-link.js';

for (const [link, name] of [['https://kick.com/Emma_Live', 'emma_live'], ['kick.com/abc-def', 'abc-def'], ['https://www.kick.com/streamer1?x=1', 'streamer1'], ['https://kick.com/popout/streamer1/chat', 'streamer1']])
  test(`canal de Kick: ${link}`, () => assert.equal(kickChannel(link), name));
for (const bad of ['', 'https://kick.com/', 'https://kick.com/categories', 'http://kick.com/abcd', 'https://kick.com.evil.com/abcd', 'https://evil.com/kick.com/abcd', 'https://kick.com:81/abcd', 'https://twitch.tv/abcd'])
  test(`no es un canal de Kick: ${bad}`, () => assert.equal(kickChannel(bad), null));

for (const [link, name] of [['@Emma.Live', 'emma.live'], ['https://www.tiktok.com/@emma_live/live', 'emma_live'], ['tiktok.com/@abc', 'abc'], ['https://vm.tiktok.com/@abc', 'abc']])
  test(`usuario de TikTok: ${link}`, () => assert.equal(tiktokUser(link), name));
for (const bad of ['', '@', 'emma', 'https://www.tiktok.com/', 'https://tiktok.com.evil.com/@abc', 'http://tiktok.com/@abc', 'https://youtube.com/@abc', '@a b', '@.abc'])
  test(`no es un usuario de TikTok: ${bad}`, () => assert.equal(tiktokUser(bad), null));

const frame = (content, name = 'ana') => JSON.stringify({ event: 'App\\Events\\ChatMessageEvent', channel: 'chatrooms.9.v2', data: JSON.stringify({ content, sender: { username: name } }) });
test('mensajes de Kick', () => {
  assert.deepEqual(kickFrame(frame('hola [emote:37226:KEKW] Capri')), { user: 'ana', text: 'hola KEKW Capri', role: { mod: false, sub: false } });
  assert.equal(kickFrame(JSON.stringify({ event: 'pusher:ping', data: '{}' })), null);
  assert.equal(kickFrame('no json'), null);
  assert.equal(kickFrame(frame('   ')), null);
  assert.equal(kickFrame(frame('x'.repeat(500))).text.length, 180);
});

class FakeSocket {
  constructor(url) { this.url = url; this.sent = []; FakeSocket.last = this; setTimeout(() => this.onopen?.(), 0); }
  send(t) { this.sent.push(t); }
  close() { this.closed = true; }
}
const R = { mod: false, sub: false };
test('Kick: pide la sala, se suscribe y entrega solo lo nuevo', async () => {
  const urls = [];
  const fetchJson = async (u) => { urls.push(u); return { chatroom: { id: 4242 } }; };
  const chat = kickChat({ socket: (u) => new FakeSocket(u), fetchJson });
  const p = chat.read('emma');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(FakeSocket.last.url, KICK_CHAT_URL);
  FakeSocket.last.onmessage({ data: JSON.stringify({ event: 'pusher:connection_established', data: '{}' }) });
  assert.deepEqual(await p.then((r) => r.comments), []);
  assert.equal(urls[0], 'https://kick.com/api/v2/channels/emma');
  assert.deepEqual(JSON.parse(FakeSocket.last.sent[0]), { event: 'pusher:subscribe', data: { auth: '', channel: 'chatrooms.4242.v2' } });
  FakeSocket.last.onmessage({ data: JSON.stringify({ event: 'pusher:ping', data: '{}' }) });
  assert.equal(JSON.parse(FakeSocket.last.sent[1]).event, 'pusher:pong');
  FakeSocket.last.onmessage({ data: frame('uno') });
  FakeSocket.last.onmessage({ data: frame('dos', 'bob') });
  assert.deepEqual((await chat.read('emma')).comments, [{ user: 'ana', text: 'uno', role: R }, { user: 'bob', text: 'dos', role: R }]);
  assert.deepEqual((await chat.read('emma')).comments, []);
  assert.equal(urls.length, 1);
  chat.close();
  assert.ok(FakeSocket.last.closed);
});
test('Kick: prueba la segunda dirección y falla si ninguna responde', async () => {
  const urls = [];
  const ok = kickChat({ socket: (u) => new FakeSocket(u), fetchJson: async (u) => { urls.push(u); if (u.includes('/v2/')) throw new Error('403'); return { chatroom: { id: 7 } }; } });
  const p = ok.read('emma'); await new Promise((r) => setTimeout(r, 10));
  FakeSocket.last.onmessage({ data: JSON.stringify({ event: 'pusher:connection_established', data: '{}' }) });
  await p; assert.equal(urls.length, 2); ok.close();
  const bad = kickChat({ socket: () => { throw new Error('no debía abrir'); }, fetchJson: async () => { throw new Error('403'); } });
  await assert.rejects(bad.read('emma'), /offline/);
  await assert.rejects(bad.read('../x'), /link/);
});

test('roles de Kick', () => {
  const f = JSON.stringify({ event: 'App\\Events\\ChatMessageEvent', data: JSON.stringify({ content: 'hola', sender: { username: 'ana', identity: { badges: [{ type: 'moderator' }, { type: 'subscriber' }] } } }) });
  assert.deepEqual(kickFrame(f).role, { mod: true, sub: true });
  assert.deepEqual(kickFrame(frame('x')).role, { mod: false, sub: false });
});

const mod = { user: 'm', text: '#hola', role: { mod: true, sub: false } };
const sub = { user: 's', text: '#qué tal', role: { mod: false, sub: true } };
const fan = { user: 'f', text: 'sin prefijo', role: { mod: false, sub: false, follower: true } };
const nobody = { user: 'n', text: '#yo', role: { mod: false, sub: false, follower: false } };
test('filtro: prefijo', () => {
  assert.deepEqual(filterComments([mod, sub, fan], { prefix: '#' }).map((c) => c.text), ['hola', 'qué tal']);
  assert.deepEqual(filterComments([{ user: 'a', text: '#' }, { user: 'a', text: '!CAP hola' }], { prefix: '!cap' }).map((c) => c.text), ['hola']);
  assert.equal(filterComments([mod, fan], {}).length, 2);
  assert.equal(cleanPrefix('  #abcdefghijklmnop '), '#abcdefghijk');
});
test('filtro: audiencia', () => {
  assert.deepEqual(filterComments([mod, sub, fan, nobody], { audience: 'mods' }).map((c) => c.user), ['m']);
  assert.deepEqual(filterComments([mod, sub, fan, nobody], { audience: 'subs' }).map((c) => c.user), ['m', 's']);
  assert.deepEqual(filterComments([mod, sub, fan, nobody], { audience: 'followers' }).map((c) => c.user), ['m', 's', 'f']);
  // Twitch/Kick no dicen quién sigue: seguidores deja pasar a todos
  assert.equal(filterComments([{ user: 'x', text: 'a', role: { mod: false, sub: false } }], { audience: 'followers' }).length, 1);
  assert.deepEqual(filterComments([mod, fan, nobody], { audience: 'mods', prefix: '#' }).map((c) => c.text), ['hola']);
  assert.equal(filterComments([{ user: 'x', text: 'a' }], { audience: 'mods' }).length, 0);
});
