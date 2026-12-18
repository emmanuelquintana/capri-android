// "Escucha este video" (1.14.0): how long she listens to a video's sound, and whether a shared link is a video.
// Pure: no DOM, no imports. listen.js passes the words as they are; share.js asks here for the seconds.

const DEFAULT_SECONDS = 30; // (1.14.0) when you don't say how long
const MIN_SECONDS = 5;
const MAX_SECONDS = 60;

// (1.14.0) "15 segundos", "30 s", "20 sec", "10 seconds", "30 Sekunden", "20秒"…
const NUMBER_SECONDS = /(\d{1,3})\s*(?:秒|(?:секунд\p{L}*|giây|segundos|seconds|secondes|secondi|sekunden|seg|sec|s)(?!\p{L}))/iu;
// (1.14.0) "hasta el final", "to the end", "до конца"…: as long as the video goes (up to 60 s)
const TO_THE_END = /hasta el final|completo|entero|todo el v[ií]deo|to the end|whole|entire|full|jusqu['’]à la fin|até o fim|до конца|đến hết|最後まで|bis zum ende|fino alla fine/iu;

/** Seconds she listens to a video, from what you said: 5..60, 30 when you don't say. */
export function listenSeconds(text) {
  const said = String(text || '');
  const n = NUMBER_SECONDS.exec(said);
  if (n) return Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, Number(n[1])));
  if (TO_THE_END.test(said)) return MAX_SECONDS;
  return DEFAULT_SECONDS;
}

// (1.14.0) the sites whose videos she can't open: a link to one, said or shared with her
const PLATFORMS = [
  ['tiktok', /(^|\.)tiktok\.com$/],
  ['youtube', /(^|\.)youtube\.com$|^youtu\.be$/],
  ['instagram', /(^|\.)instagram\.com$/],
  ['facebook', /(^|\.)facebook\.com$|^fb\.watch$/],
  ['x', /(^|\.)x\.com$|(^|\.)twitter\.com$/],
  ['twitch', /(^|\.)twitch\.tv$/],
  ['other', /(^|\.)vimeo\.com$/],
];

/** The video platform of the first http(s) link in the text ('tiktok', 'youtube', …, 'other'), or '' when there is none. */
export function videoLink(text) {
  const links = String(text || '').match(/https?:\/\/[^\s<>"']+/giu) || [];
  for (const link of links) {
    let host = '';
    try { host = new URL(link).hostname.toLowerCase(); } catch { continue; }
    const hit = PLATFORMS.find(([, re]) => re.test(host));
    if (hit) return hit[0];
  }
  return '';
}
