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

// Twitch chat (1.13.0, Emma: "usa principalmente Twitch"): no key needed. The channel name is read from the link and the
// last messages come from the public recent-messages service (robotty), which listens to the channel's IRC chat.
export function twitchChannel(value) {
  try {
    const u = new URL(String(value || '').trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    if (!['twitch.tv', 'www.twitch.tv', 'm.twitch.tv'].includes(host)) return null;
    const name = u.pathname.split('/').filter(Boolean)[0] || '';
    return /^[A-Za-z0-9_]{3,25}$/.test(name) ? name.toLowerCase() : null;
  } catch { return null; }
}

const unescapeTag = (v) => String(v || '').replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\');

export function twitchChat({ fetchJson }) {
  const seen = new Set();
  let primed = false;
  return {
    async read(channel) {
      if (!/^[a-z0-9_]{3,25}$/.test(channel)) throw new Error('link');
      const data = await fetchJson(`https://recent-messages.robotty.de/api/v2/recent-messages/${encodeURIComponent(channel)}?limit=40&hide_moderation_messages=true`, { accept: 'application/json' });
      const lines = Array.isArray(data?.messages) ? data.messages : [];
      const items = [];
      for (const raw of lines.slice(-40)) {
        const line = String(raw).slice(0, 1200);
        const m = /^@(\S+) :([^!\s]+)![^ ]* PRIVMSG #\S+ :(.*)$/.exec(line);
        if (!m) continue;
        const tags = Object.fromEntries(m[1].split(';').map((kv) => { const i = kv.indexOf('='); return [kv.slice(0, i), kv.slice(i + 1)]; }));
        const id = tags.id || `${tags['tmi-sent-ts']}:${m[2]}`;
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({ user: unescapeTag(tags['display-name'] || m[2]).slice(0, 40), text: String(m[3]).replace(/^\u0001ACTION /, '').replace(/\u0001$/, '').slice(0, 180) });
      }
      if (seen.size > 400) [...seen].slice(0, 200).forEach((k) => seen.delete(k));
      const fresh = primed ? items.filter((it) => it.user && it.text).slice(-20) : []; // not the backlog when joining
      primed = true;
      return { comments: fresh, wait: 20000 };
    },
  };
}
