// Picks from the listener's local library. Mood playlists are chosen by their names; no audio
// is analysed. When there is no matching playlist, closeness affects the chance of a favorite.
export const PICK_ASK = /^(?:(?:oye|hey|ok|vale)[, ]+)?(?:(?:elige|escoge|selecciona|pick|choose|choisis|escolhe|escolha|выбери)\b.{0,80}(?:canci[oó]n|m[uú]sica|tema|song|music|track|chanson|musique|песн|музык)|(?:pon(?:me)?|reproduce|play|mets|поставь)\b.{0,80}(?:quieras|tu elecci[oó]n|whatever|your choice|you want|tu veux|quiser)|surprise me with.{0,40}(?:song|music|track)).{0,30}$/iu;
const moodNames = {
  angry: /enojo|enojad|furia|intens|fuerte|angry|rage|intense|rock/i,
  dizzy: /calm|relaj|tranquil|suave|chill|soft/i,
  thrown: /calm|relaj|tranquil|suave|chill|soft/i,
  sulk: /trist|melanc|nostalg|sad|melanchol/i,
  jealous: /trist|melanc|nostalg|sad|jealous/i,
  happy: /feliz|alegr|content|happy|joy|upbeat/i,
  fun: /fiesta|diver|bail|dance|party|fun/i,
  petted: /cari[nñ]o|tierna|romant|amor|love|cozy/i,
  forgiven: /calm|relaj|tranquil|suave|chill|soft/i,
};
let last = '';
export function selectForBond(items, collections, bond, random = Math.random) {
  if (!Array.isArray(items) || !items.length) return null;
  const available = new Map(items.filter((item) => item && typeof item.id === 'string').map((item) => [item.id, item]));
  if (!available.size) return null;
  const usable = (ids) => [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => available.has(id));
  const feeling = bond?.feeling;
  const matcher = moodNames[feeling];
  const matching = (Array.isArray(collections?.playlists) ? collections.playlists : [])
    .filter((list) => list && matcher?.test(String(list.name || '')))
    .flatMap((list) => usable(list.tracks));
  const favorites = usable(collections?.favorites);
  const stage = Math.max(0, Math.min(4, Number(bond?.stage) || 0));
  const preferred = matching.length ? [...new Set(matching)] : (favorites.length && random() < 0.2 + stage * 0.2 ? favorites : [...available.keys()]);
  const candidates = preferred.length > 1 ? preferred.filter((id) => id !== last) : preferred;
  const id = candidates[Math.floor(random() * candidates.length)] || preferred[0];
  last = id;
  return { track: available.get(id), queue: preferred };
}
export async function chooseMusic(call, bond) {
  const data = await call('data', {});
  const choice = selectForBond(data?.items, data?.collections, bond);
  if (!choice) return null;
  await call('play', { id: choice.track.id, queue: choice.queue });
  return choice.track;
}
