// YouTube live chat: the caller supplies an encrypted-at-rest user key and an HTTPS fetch adapter.
// No user-provided URL is ever fetched directly.
export function youtubeVideoId(value) {
  try {
    const u = new URL(String(value || '').trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    let id = null;
    if (host === 'youtu.be') id = u.pathname.split('/').filter(Boolean)[0];
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      const parts = u.pathname.split('/').filter(Boolean);
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else if (parts.length === 2 && parts[0] === 'live') id = parts[1];
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}

export function youtubeChat({ fetchJson, key }) {
  let chatId = '', token = '', primed = false;
  const headers = { 'x-goog-api-key': key, accept: 'application/json' };
  const api = 'https://www.googleapis.com/youtube/v3/';
  return {
    async read(videoId) {
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error('link');
      if (!chatId) {
        const video = await fetchJson(`${api}videos?part=liveStreamingDetails&id=${encodeURIComponent(videoId)}`, headers);
        chatId = String(video?.items?.[0]?.liveStreamingDetails?.activeLiveChatId || '');
        if (!chatId || chatId.length > 256) throw new Error('offline');
      }
      let url = `${api}liveChat/messages?part=snippet%2CauthorDetails&maxResults=200&liveChatId=${encodeURIComponent(chatId)}`;
      if (token) url += `&pageToken=${encodeURIComponent(token)}`;
      const data = await fetchJson(url, headers);
      if (typeof data?.nextPageToken !== 'string' || data.nextPageToken.length > 2048) throw new Error('response');
      token = data.nextPageToken;
      const items = (Array.isArray(data.items) ? data.items : []).slice(-20).map((it) => ({
        user: String(it?.authorDetails?.displayName || '').slice(0, 40),
        text: String(it?.snippet?.displayMessage || '').slice(0, 180),
      })).filter((it) => it.user && it.text);
      const fresh = primed ? items : []; // do not react to a backlog when joining
      primed = true;
      return { comments: fresh, wait: Math.max(45000, Number(data.pollingIntervalMillis) || 0) };
    },
  };
}

// ---- Twitch (1.14.0, Emma: "usa principalmente Twitch"): anonymous read-only chat, no account and no key.
// Twitch's chat is IRC; a read-only visitor ("justinfan…") needs no sign-in. Only this one host is reachable
// (index.html's connect-src), and nothing from the chat is ever run: it is text for her to react to.
export const TWITCH_CHAT_URL = 'wss://irc-ws.chat.twitch.tv:443';

/** "https://www.twitch.tv/somebody" (or "twitch.tv/somebody", "@somebody") → "somebody" | null. */
export function twitchChannel(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let name = null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    if (!['twitch.tv', 'www.twitch.tv', 'm.twitch.tv', 'go.twitch.tv'].includes(host)) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    // twitch.tv/name, twitch.tv/popout/name/chat, twitch.tv/embed/name/chat
    name = (['popout', 'embed', 'moderator'].includes(parts[0]) ? parts[1] : parts[0]) || null;
  } catch { return null; }
  name = String(name || '').toLowerCase();
  return /^[a-z0-9_]{3,25}$/.test(name) && !['videos', 'directory', 'settings', 'downloads', 'jobs', 'store', 'turbo'].includes(name) ? name : null;
}

/** One IRC line → { user, text } for a chat message, else null. */
export function twitchLine(line) {
  const m = /^(?:@\S+ )?:([A-Za-z0-9_]{1,25})![^ ]+ PRIVMSG #[a-z0-9_]{3,25} :(.*)$/.exec(String(line).replace(/\r$/, ''));
  if (!m) return null;
  // eslint-disable-next-line no-control-regex
  const text = m[2].replace(/^\u0001ACTION /, '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 180);
  return text ? { user: m[1].slice(0, 40), text } : null;
}

/**
 * Her view of one channel's chat. `socket(url)` makes a WebSocket (the page's own, or a fake in tests).
 * read() → { comments: [...new since last time], wait } and joins on the first call (the backlog isn't replayed by
 * Twitch, so nothing old is answered); it rejoins by itself if the connection dropped.
 */
export function twitchChat({ socket }) {
  let ws = null, channel = '', buf = [], openedAt = 0, up = false;
  const close = () => { try { ws?.close(); } catch { /* already closed */ } ws = null; up = false; };
  const join = (name) => {
    close();
    channel = name;
    buf = [];
    openedAt = Date.now();
    ws = socket(TWITCH_CHAT_URL);
    ws.onopen = () => {
      up = true;
      ws.send('PASS SCHMOOZE');
      ws.send(`NICK justinfan${Math.floor(10000 + Math.random() * 89999)}`);
      ws.send(`JOIN #${name}`);
    };
    ws.onmessage = (ev) => {
      for (const line of String(ev.data).split('\n')) {
        if (line.startsWith('PING')) { try { ws.send(`PONG ${line.slice(5).trim() || ':tmi.twitch.tv'}`); } catch { /* reconnects on the next read */ } continue; }
        const c = twitchLine(line);
        if (c) { buf.push(c); if (buf.length > 60) buf.shift(); }
      }
    };
    ws.onclose = () => { up = false; };
    ws.onerror = () => { up = false; };
  };
  return {
    async read(name) {
      if (!twitchChannel(`twitch.tv/${name}`)) throw new Error('link');
      if (!ws || channel !== name || (!up && Date.now() - openedAt > 10000)) join(name);
      // the first read after joining: wait a moment for the connection (and report a dead one)
      if (!up && Date.now() - openedAt < 10000) await new Promise((r) => setTimeout(r, 2500));
      if (!up && Date.now() - openedAt > 10000) throw new Error('offline');
      const comments = buf.splice(0).slice(-20);
      return { comments, wait: 0 };
    },
    close,
  };
}

// ---- Kick (1.14.0, Emma): like Twitch, read-only and with no account or key.
// Kick's chat travels over a public Pusher socket; the one thing to ask first is the channel's chat-room number,
// which Kick's public channel page answers (`fetchJson` is the app's native fetch, with no CORS). Only text comes
// back: nothing in it is ever run.
export const KICK_CHAT_URL = 'wss://ws-us2.pusher.com/app/32cbd69e4b950bf97679?protocol=7&client=js&version=8.4.0&flash=false';

/** "https://kick.com/somebody" (or "kick.com/somebody", "@somebody") → "somebody" | null. */
export function kickChannel(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let name = null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    if (!['kick.com', 'www.kick.com'].includes(u.hostname.toLowerCase())) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    name = (['popout', 'embed'].includes(parts[0]) ? parts[1] : parts[0]) || null;
  } catch { return null; }
  name = String(name || '').toLowerCase();
  return /^[a-z0-9_-]{3,25}$/.test(name) && !['categories', 'category', 'browse', 'search', 'dashboard', 'following', 'api', 'video', 'videos', 'clips'].includes(name) ? name : null;
}

/** One Pusher frame → { user, text } for a chat message, else null. Emotes "[emote:123:KEKW]" become their name. */
export function kickFrame(raw) {
  try {
    const frame = JSON.parse(String(raw));
    if (frame?.event !== 'App\\Events\\ChatMessageEvent') return null;
    const data = typeof frame.data === 'string' ? JSON.parse(frame.data) : frame.data;
    const user = String(data?.sender?.username || '').slice(0, 40);
    const text = String(data?.content || '').replace(/\[emote:\d+:([^\]]*)\]/g, '$1').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 180); // eslint-disable-line no-control-regex
    return user && text ? { user, text } : null;
  } catch { return null; }
}

/** `socket(url)` makes a WebSocket; `fetchJson(url, headers)` reads a JSON page. read() → { comments, wait: 0 }. */
export function kickChat({ socket, fetchJson }) {
  let ws = null, channel = '', room = 0, buf = [], openedAt = 0, up = false;
  const close = () => { try { ws?.close(); } catch { /* already closed */ } ws = null; up = false; };
  async function roomOf(name) {
    const headers = { accept: 'application/json' };
    for (const url of [`https://kick.com/api/v2/channels/${name}`, `https://kick.com/api/v1/channels/${name}`]) {
      try {
        const id = Number((await fetchJson(url, headers))?.chatroom?.id);
        if (Number.isInteger(id) && id > 0) return id;
      } catch { /* the next address */ }
    }
    throw new Error('offline');
  }
  const join = (name, id) => {
    close();
    channel = name; room = id; buf = []; openedAt = Date.now();
    ws = socket(KICK_CHAT_URL);
    ws.onmessage = (ev) => {
      let frame = null;
      try { frame = JSON.parse(String(ev.data)); } catch { return; }
      if (frame?.event === 'pusher:connection_established') {
        up = true;
        ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel: `chatrooms.${id}.v2` } }));
      } else if (frame?.event === 'pusher:ping') {
        try { ws.send(JSON.stringify({ event: 'pusher:pong', data: {} })); } catch { /* reconnects on the next read */ }
      } else {
        const c = kickFrame(ev.data);
        if (c) { buf.push(c); if (buf.length > 60) buf.shift(); }
      }
    };
    ws.onclose = () => { up = false; };
    ws.onerror = () => { up = false; };
  };
  return {
    async read(name) {
      if (!kickChannel(`kick.com/${name}`)) throw new Error('link');
      if (channel !== name) { room = 0; close(); }
      if (!room) room = await roomOf(name);
      if (!ws || (!up && Date.now() - openedAt > 10000)) join(name, room);
      if (!up && Date.now() - openedAt < 10000) await new Promise((r) => setTimeout(r, 2500));
      if (!up && Date.now() - openedAt > 10000) throw new Error('offline');
      return { comments: buf.splice(0).slice(-20), wait: 0 };
    },
    close,
  };
}

// ---- TikTok Live (1.14.0, Emma: "como TikFinity, que no pide clave"): only the @username, no key, no login.
// TikTok signs its live connection, so (as TikFinity and the open "TikTok-Live-Connector" do) the connection goes
// through a relay that does that signing and hands the chat back as JSON. Read-only: it is text for her to react to.
export const TIKTOK_CHAT_URL = 'wss://ws.eulerstream.com';

/** "@user", "tiktok.com/@user/live", "https://www.tiktok.com/@user" → "user" | null. */
export function tiktokUser(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let name = null;
  if (/^@[A-Za-z0-9_.]{2,24}$/.test(raw)) name = raw.slice(1);
  else {
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
      if (!['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com'].includes(u.hostname.toLowerCase())) return null;
      const first = u.pathname.split('/').filter(Boolean)[0] || '';
      if (first.startsWith('@')) name = first.slice(1);
    } catch { return null; }
  }
  name = String(name || '').toLowerCase();
  return /^[a-z0-9_.]{2,24}$/.test(name) && !/^\.|\.$/.test(name) ? name : null;
}

/** One relay message → [{ user, text }]: the chat comments in it (it may hold several events, or be one). */
export function tiktokMessages(raw) {
  let data = null;
  try { data = JSON.parse(String(raw)); } catch { return []; }
  const list = Array.isArray(data?.messages) ? data.messages : [data];
  const out = [];
  for (const m of list) {
    const type = String(m?.type || m?.event || '');
    if (!/chat/i.test(type)) continue;
    const d = m?.data ?? m;
    const text = String(d?.comment ?? d?.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 180); // eslint-disable-line no-control-regex
    const user = String(d?.user?.uniqueId || d?.user?.nickname || d?.uniqueId || d?.nickname || '').slice(0, 40);
    if (user && text) out.push({ user, text });
  }
  return out;
}

export function tiktokChat({ socket }) {
  let ws = null, user = '', buf = [], openedAt = 0, up = false;
  const close = () => { try { ws?.close(); } catch { /* already closed */ } ws = null; up = false; };
  const join = (name) => {
    close();
    user = name; buf = []; openedAt = Date.now();
    ws = socket(`${TIKTOK_CHAT_URL}?uniqueId=${encodeURIComponent(name)}`);
    ws.onopen = () => { up = true; };
    ws.onmessage = (ev) => { for (const c of tiktokMessages(ev.data)) { buf.push(c); if (buf.length > 60) buf.shift(); } };
    ws.onclose = () => { up = false; };
    ws.onerror = () => { up = false; };
  };
  return {
    async read(name) {
      if (!tiktokUser(`@${name}`)) throw new Error('link');
      if (!ws || user !== name || (!up && Date.now() - openedAt > 10000)) join(name);
      if (!up && Date.now() - openedAt < 10000) await new Promise((r) => setTimeout(r, 2500));
      if (!up && Date.now() - openedAt > 10000) throw new Error('offline');
      return { comments: buf.splice(0).slice(-20), wait: 0 };
    },
    close,
  };
}
