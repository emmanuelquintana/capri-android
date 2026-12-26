// (1.14.0, Emma: "hazlo ultra preciso… coincidencia aproximada") A request the recognizer wrote badly ("qué me es hoy",
// "maja el volumen", "alo whatsapp") brought to the closed command it most likely was. Pure text (no window), so it also runs
// in Node (tools/tests/command-snap.test.mjs, tools/ci/asr_bench.py). It only SUGGESTS: listen.js keeps the recognizer's own text
// first and uses the suggestion only when that text isn't understood as a command, so a sentence that was meant for her AI is
// never turned into a command by this.

const plain = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// the commands with no name or number in them, as she says them back (each one is understood by her local commands: the test checks)
const PHRASES = {
  es: ['qué hora es', 'qué día es hoy', 'qué fecha es hoy', 'pausa la música', 'continúa la música', 'siguiente canción', 'canción anterior', 'sube el volumen', 'baja el volumen', 'enciende la linterna', 'apaga la linterna', 'cómo está el clima', 'qué tiempo hace', 'para la música', 'quita la música', 'apaga la música', 'sigue la música', 'más volumen', 'menos volumen', 'dime la hora', 'dime la fecha', 'dime las noticias', 'qué noticias hay', 'silencia la música'],
  en: ['what time is it', 'what day is it', 'what is the date', 'pause the music', 'resume the music', 'next song', 'previous song', 'turn up the volume', 'turn down the volume', 'turn on the flashlight', 'turn off the flashlight', 'what is the weather', 'how is the weather', 'stop the music', 'volume up', 'volume down', 'tell me the time', 'what are the news', 'mute the music'],
  fr: ['quelle heure est-il', 'quel jour sommes-nous', 'quel temps fait-il', 'chanson suivante', 'monte le son', 'baisse le son', 'coupe le son'],
  pt: ['que horas são', 'que dia é hoje', 'próxima música', 'pausa a música', 'aumenta o volume', 'abaixa o volume', 'liga a lanterna', 'desliga a lanterna'],
  de: ['wie spät ist es', 'welcher tag ist heute', 'nächstes lied', 'mach die musik lauter', 'mach die musik leiser', 'wie ist das wetter'],
  it: ['che ore sono', 'che giorno è oggi', 'canzone successiva', 'alza il volume', 'abbassa il volume', 'accendi la torcia', 'spegni la torcia'],
};
// the apps she opens by name ("abre spotify"), and what she is told to open them with
const APPS = ['spotify', 'whatsapp', 'youtube', 'instagram', 'facebook', 'tiktok', 'discord', 'telegram', 'netflix', 'chrome', 'gmail', 'maps', 'twitch', 'camara', 'calculadora', 'ajustes', 'wifi', 'bluetooth', 'snapchat', 'pinterest', 'reddit', 'twitter'];
const OPEN = { es: 'abre', en: 'open', fr: 'ouvre', pt: 'abre', de: 'öffne', it: 'apri' };
// short words the recognizer writes where "abre" was said, in front of an app's name ("alo whatsapp")
const OPEN_JUNK = new Set(['alo', 'ala', 'al', 'ale', 'abe', 'abr', 'abri', 'ave', 'abrir', 'abra', 'ab', 'habre', 'obre']);

const cache = new Map();
const bank = (lang) => {
  if (!cache.has(lang)) cache.set(lang, (PHRASES[lang] || []).map((p) => ({ p, k: plain(p).replace(/ /g, '') })));
  return cache.get(lang);
};

/**
 * The closed command this text most likely was, or null. Only short sentences (up to 7 words, no digits), only when it is
 * clearly nearer to one command than to any other (about a seventh of its letters at most may differ, and the runner-up is farther).
 */
export function snap(text, lang = 'es') {
  const t = plain(text);
  if (!t || /\d/.test(t)) return null;
  // (1.17 audit) «no pongas pan en la lista» / «don't play» say the opposite of the command they sound like
  if (/^(?:no|nunca|ni|don t|dont|do not|never|ne|n|pas|nao|nicht|nie|non|mai|не|khong|chua)\s/.test(t)) return null;
  const words = t.split(' ');
  if (words.length > 7) return null;
  // "alo whatsapp" / "abri spotify": an app's name, nearly right, after a verb that isn't one
  const open = OPEN[lang];
  if (open && words.length <= 3) {
    const last = words[words.length - 1];
    const app = APPS.find((a) => a === last) || (last.length >= 6 ? APPS.find((a) => lev(a, last, 2) <= (last.length >= 8 ? 2 : 1)) : null);
    if (app && words.length >= 2 && (OPEN_JUNK.has(words[0]) || lev(plain(open), words[0], 1) <= 1) && words.length === 2) return `${open} ${app}`;
  }
  const key = t.replace(/ /g, '');
  if (key.length < 6) return null;
  let best = null, bestD = 99, second = 99;
  for (const { p, k } of bank(lang)) {
    const max = Math.floor(k.length * 0.15);
    const d = lev(key, k, max + 1);
    if (d < bestD) { second = bestD; bestD = d; best = { p, max }; } else if (d < second) second = d;
  }
  if (!best || bestD === 0 || bestD > best.max || second <= bestD) return null;
  return best.p;
}

export const SNAP_PHRASES = PHRASES;
