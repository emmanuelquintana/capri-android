// Her feelings (1.14.0): four hidden bars, 0 to 100, that move with how you treat her. Joy, anger, sadness and
// boredom. The one that is high enough sets her mood (feelings.js): how she talks, how she looks, a line now and then.
// Only numbers in here (no DOM, no imports): tests/feelings.test.mjs runs it in Node.
//
// state: { joy, anger, sad, bored, at, seen, pen, gmark }
//   at    the last time the bars were drifted (ms)
//   seen  the last thing you did with her (ms): being ignored is counted from here
//   pen   how many whole days ignored were already counted into sad and bored
//   gmark the point up to which boredom for not playing was counted (ms)

export const TICK = 10 * 60 * 1000;     // the bars drift back to normal every 10 minutes
export const DRIFT = 3;                 // …by this much per tick, never past their normal
export const DAY = 24 * 60 * 60 * 1000;
export const PLAY_TICK = 30 * 60 * 1000; // boredom grows a little per 30 minutes without a game

export const BASE = { joy: 50, anger: 0, sad: 0, bored: 0 };
const KEYS = ['joy', 'anger', 'sad', 'bored'];

// what each thing you do is worth (joy, anger, sad, bored)
export const EVENTS = {
  chat: { joy: 4, sad: -6, bored: -8 },
  game: { joy: 8, bored: -20, sad: -4 },
  pet: { joy: 2, anger: -3 },
  hit: { anger: 10, joy: -4 },
  rude: { anger: 12, joy: -6 },
  kind: { joy: 5, anger: -8, sad: -4 },
};

const clamp = (v) => Math.min(100, Math.max(0, Math.round(v)));
const toward = (v, base, by) => (v > base ? Math.max(base, v - by) : Math.min(base, v + by));

export function fresh(now = Date.now()) {
  return { joy: 60, anger: 0, sad: 0, bored: 20, at: now, seen: now, pen: 0, gmark: now };
}

// a saved state, checked (anything odd starts her over)
export function restore(saved, now = Date.now()) {
  if (!saved || typeof saved !== 'object') return fresh(now);
  const s = fresh(now);
  for (const k of KEYS) if (Number.isFinite(saved[k])) s[k] = clamp(saved[k]);
  for (const k of ['at', 'seen', 'gmark']) if (Number.isFinite(saved[k]) && saved[k] > 0 && saved[k] <= now) s[k] = saved[k];
  if (Number.isFinite(saved.pen) && saved.pen >= 0) s.pen = Math.floor(saved.pen);
  return s;
}

// time passing, tick by tick (every 10 minutes): the bars drift to normal; being ignored a whole day makes her sad
// and bored; every 30 minutes without a game makes her a little more bored. Ticks, not jumps, so one long gap and
// many short checks end up the same.
export function decay(state, now = Date.now()) {
  const s = { ...state };
  for (let t = s.at + TICK; t <= now; t += TICK) {
    // being ignored must last: sadness only fades while you are around, boredom only while she gets played with
    for (const k of KEYS) {
      if (k === 'sad' && t - s.seen >= DAY) continue;
      if (k === 'bored' && (t - s.seen >= DAY || t - s.gmark >= 3 * 3600000)) continue;
      s[k] = toward(s[k], BASE[k], DRIFT);
    }
    const days = Math.floor((t - s.seen) / DAY);
    if (days > s.pen) {
      s.sad += 6 * (days - s.pen);
      s.bored += 8 * (days - s.pen);
      s.pen = days;
    }
    while (t - s.gmark >= PLAY_TICK) {
      s.bored += 2;
      s.gmark += PLAY_TICK;
    }
    for (const k of KEYS) s[k] = clamp(s[k]);
    s.at = t;
  }
  return s;
}

// one thing that happened with her: the bars move, and it counts as a talk (or a game)
export function apply(state, event, now = Date.now()) {
  const s = decay(state, now);
  const d = EVENTS[event];
  if (!d) return s;
  for (const k of KEYS) if (d[k]) s[k] = clamp(s[k] + d[k]);
  s.seen = now;
  s.pen = 0;
  if (event === 'game') s.gmark = now;
  return s;
}

// her mood: 'angry' | 'sad' | 'bored' when one feeling is high and clearly ahead, else 'happy'
export function dominant(state) {
  const neg = [['angry', state.anger], ['sad', state.sad], ['bored', state.bored]].sort((a, b) => b[1] - a[1]);
  const [name, top] = neg[0];
  const second = neg[1][1];
  if (top >= 60 && top - second >= 10) return name;
  return 'happy';
}

// what you wrote, read for an insult or for thanks (in es, en, fr, pt, ru; a few more words of each)
const word = (list) => new RegExp(`(?<!\\p{L})(?:${list})(?!\\p{L})`, 'iu');
const RUDE = word('idiota|idiotas|idiote|estúpid[oa]|estupid[oa]|cállate|callate|cala a boca|inútil|burr[oa]|te odio|stupid|shut up|useless|hate you|dumb|ferme-la|заткнись|тупая');
const KIND = /gracias|te quiero|eres genial|thank|love you|you're great|merci|obrigad|спасибо|❤/iu;
export const isRude = (text) => RUDE.test(String(text || ''));
export const isKind = (text) => KIND.test(String(text || ''));
