// node --test tools/tests/   (the live chat by link: Twitch, read-only and anonymous)
import test from 'node:test';
import assert from 'node:assert/strict';
import { twitchChannel, twitchLine, twitchChat, TWITCH_CHAT_URL } from '../../app/src/main/assets/android/stream-link.js';

for (const [link, name] of [
  ['https://www.twitch.tv/Kiritor23', 'kiritor23'], ['https://twitch.tv/some_user', 'some_user'], ['twitch.tv/emma180516', 'emma180516'],
  ['https://m.twitch.tv/abcd', 'abcd'], ['https://www.twitch.tv/popout/streamer1/chat?popout=', 'streamer1'], ['https://www.twitch.tv/embed/streamer1/chat', 'streamer1'],
  ['  https://twitch.tv/Streamer_9/  ', 'streamer_9'], ['https://go.twitch.tv/gamer_x', 'gamer_x'], ['https://www.twitch.tv/gamer_x?sr=a', 'gamer_x'],
]) test(`canal: ${link}`, () => assert.equal(twitchChannel(link), name));

for (const bad of ['', 'https://www.twitch.tv/', 'https://www.twitch.tv/videos/123', 'https://twitch.tv/directory', 'http://twitch.tv/abcd', 'https://evil.example/twitch.tv/abcd',
  'https://twitch.tv.evil.com/abcd', 'https://user:pw@twitch.tv/abcd', 'https://twitch.tv:8080/abcd', 'https://youtube.com/watch?v=aaaaaaaaaaa', 'https://twitch.tv/ab', 'https://twitch.tv/a b c', 'javascript:alert(1)'])
  test(`no es un canal: ${bad}`, () => assert.equal(twitchChannel(bad), null));

test('líneas de chat', () => {
  assert.deepEqual(twitchLine(':ana!ana@ana.tmi.twitch.tv PRIVMSG #emma :hola Capri!\r'), { user: 'ana', text: 'hola Capri!' });
  assert.deepEqual(twitchLine('@badge-info=;color=#FF0000 :bob!bob@bob.tmi.twitch.tv PRIVMSG #emma :\u0001ACTION se ríe'), { user: 'bob', text: 'se ríe', role: { mod: false, sub: false } });
  assert.deepEqual(twitchLine('@badges=moderator/1,subscriber/6;mod=1;subscriber=1 :ana!ana@ana.tmi.twitch.tv PRIVMSG #emma :hola').role, { mod: true, sub: true });
  assert.deepEqual(twitchLine('@badges=broadcaster/1 :emma!emma@emma.tmi.twitch.tv PRIVMSG #emma :hola').role, { mod: true, sub: false });
  assert.deepEqual(twitchLine('@badges=vip/1,subscriber/0 :v!v@v.tmi.twitch.tv PRIVMSG #emma :hola').role, { mod: false, sub: true });
  assert.equal(twitchLine(':tmi.twitch.tv 001 justinfan1 :Welcome, GLHF!'), null);
  assert.equal(twitchLine('PING :tmi.twitch.tv'), null);
  assert.equal(twitchLine(':ana!ana@ana.tmi.twitch.tv PRIVMSG #emma :   '), null);
  assert.equal(twitchLine(':ana!ana@ana.tmi.twitch.tv PRIVMSG #emma :' + 'x'.repeat(500)).text.length, 180);
});

class FakeSocket {
  constructor(url) { this.url = url; this.sent = []; FakeSocket.last = this; setTimeout(() => this.onopen?.(), 0); }
  send(t) { this.sent.push(t); }
  close() { this.closed = true; }
}
test('se une de forma anónima y entrega solo lo nuevo', async () => {
  const chat = twitchChat({ socket: (u) => new FakeSocket(u) });
  const first = await chat.read('emma');
  assert.equal(FakeSocket.last.url, TWITCH_CHAT_URL);
  assert.equal(FakeSocket.last.sent[0], 'PASS SCHMOOZE');
  assert.match(FakeSocket.last.sent[1], /^NICK justinfan\d+$/);
  assert.equal(FakeSocket.last.sent[2], 'CAP REQ :twitch.tv/tags');
  assert.equal(FakeSocket.last.sent[3], 'JOIN #emma');
  assert.deepEqual(first.comments, []);
  FakeSocket.last.onmessage({ data: ':a!a@a.tmi.twitch.tv PRIVMSG #emma :uno\r\n:b!b@b.tmi.twitch.tv PRIVMSG #emma :dos\r\nPING :tmi.twitch.tv\r\n' });
  assert.ok(FakeSocket.last.sent.includes('PONG :tmi.twitch.tv'));
  const next = await chat.read('emma');
  assert.deepEqual(next.comments.map((c) => c.text), ['uno', 'dos']);
  assert.deepEqual((await chat.read('emma')).comments, []);
  chat.close();
  assert.ok(FakeSocket.last.closed);
});
test('un canal inválido no se une', async () => {
  const chat = twitchChat({ socket: () => { throw new Error('no debía abrir'); } });
  await assert.rejects(chat.read('../x'), /link/);
});
