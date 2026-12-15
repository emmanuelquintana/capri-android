// (1.16.0, Emma: "que sea inmersiva con su voz cuando mira tu pantalla… si ve algo aterrador, triste, feliz o aburrido, su voz cambie")
// Her tone when she reacts to the screen (look.js): the model starts its reply with one tone tag from a
// closed list, read from the emotion of what it sees. The tag is taken out here, never shown or kept in her
// chat, and its tone picks her face and her voice (look.js sends `tone` to voice:say).

// the closed list: anything else is ignored (and still taken out of the line)
export const TONES = ['scared', 'sad', 'happy', 'excited', 'bored', 'calm', 'angry', 'whisper'];

// her face for each tone: faces she already has (chat.js mood(): laugh, grin, smug, look, plus calm, aside, wide, many)
const FACE = {
  scared: 'wide',    // round eyes
  sad: 'aside',      // turned away
  happy: 'laugh',    // mouth wide open
  excited: 'grin',
  bored: 'calm',
  calm: 'calm',
  angry: 'many',
  whisper: 'look',   // looking right at you, close
};

// what the model is asked, added to her look prompt (look.js) in every language
export const TONE_NOTE = 'Start your reply with exactly one tone tag, chosen by the emotion of what you see: <tone:scared> (horror, danger, a jump scare), <tone:sad> (something sad or moving), <tone:happy> (something funny, cute or joyful), <tone:excited> (a thrilling moment or a big reveal), <tone:bored> (something dull, empty or idle), <tone:calm> (quiet and peaceful), <tone:angry> (something that makes you mad), <tone:whisper> (a secret or something intimate). Write that one tag first, then your sentences; never write any other tag.';

// any tag or half of one: "<tone:happy>", "< TONE : Happy >", "<tone:sc" (cut off), "<tone"
const TAG = /<\s*tone\s*:\s*([^<>\n]*?)\s*>/gi;
const FRAGMENT = /<\s*\/?\s*tone\b\s*(:\s*[a-z]*)?\s*>?/gi;

// { text, tone }: the line without any tone tag; tone is the first known tone tag that starts within the
// first 20 characters, else null. Unknown tones are ignored; no `<tone` piece is left in the text.
export function parseTone(input) {
  const raw = String(input ?? '');
  let tone = null;
  for (const match of raw.matchAll(TAG)) {
    const name = match[1].trim().toLowerCase();
    if (!tone && match.index < 20 && TONES.includes(name)) tone = name;
  }
  const text = raw.replace(TAG, '').replace(FRAGMENT, '').replace(/^\s+/, '').replace(/[ \t]+$/gm, '');
  return { text: text.trimEnd(), tone };
}

// Strip tone tags from any text without reading the tone (chat.js clean(): a tag must never reach a bubble).
export function stripTone(input) {
  return String(input ?? '').replace(TAG, '').replace(FRAGMENT, '');
}

// Her face for a tone, or null for no (or an unknown) tone.
export function toneMood(tone) {
  return TONES.includes(tone) ? FACE[tone] : null;
}
