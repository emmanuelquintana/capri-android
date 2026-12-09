export function musicLink(service, query) {
  const term = encodeURIComponent(String(query || '').trim().slice(0, 200));
  if (service === 'tidal') return term ? `https://listen.tidal.com/search?q=${term}` : 'https://listen.tidal.com/';
  if (service === 'deezer') return term ? `https://www.deezer.com/search/${term}` : 'https://www.deezer.com/';
  return '';
}
