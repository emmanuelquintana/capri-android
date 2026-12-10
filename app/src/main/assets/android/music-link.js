export function musicLink(service, query) {
  const term = encodeURIComponent(String(query || '').trim().slice(0, 200));
  if (service === 'tidal') return term ? `https://listen.tidal.com/search?q=${term}` : 'https://listen.tidal.com/';
  if (service === 'deezer') return term ? `https://www.deezer.com/search/${term}` : 'https://www.deezer.com/';
  // (1.14.0, community: "YouTube Music y Apple Music") the same search pages as MusicApps.kt
  if (service === 'ytmusic') return term ? `https://music.youtube.com/search?q=${term}` : 'https://music.youtube.com/';
  if (service === 'applemusic') return term ? `https://music.apple.com/search?term=${term}` : 'https://music.apple.com/';
  if (service === 'amazon') return term ? `https://music.amazon.com/search/${term}` : 'https://music.amazon.com/';
  return '';
}
