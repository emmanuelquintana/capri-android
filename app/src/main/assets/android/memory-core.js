// What she remembers about you, made editable (1.17): the pure part of memory.js, so it can be tested
// with node alone (tools/tests/memory-core.test.mjs).
//
// memory.json keeps, next to `facts` (what her AI noted down):
//   mine: the notes YOU wrote or corrected by hand or by voice. Her AI keeps them as they are.
//   gone: what you made her forget or replaced (short normalised lines). A note like that never comes
//         back from her AI, from an old chat she hadn't noted yet, or after the account is restored.

export const MAX_FACTS = 60;
export const MAX_GONE = 40;
export const FACT_CHARS = 160;

const STOP = new Set(['que', 'de', 'la', 'el', 'los', 'las', 'un', 'una', 'en', 'y', 'a', 'es', 'su', 'se', 'lo', 'con', 'por', 'para', 'the', 'and', 'for', 'with', 'his', 'her', 'their', 'that', 'this', 'has', 'have', 'was', 'are', 'les', 'des', 'une', 'est', 'pour', 'dans', 'sur', 'aux', 'qui', 'que', 'não', 'uma', 'com', 'para', 'por', 'dos', 'das', 'der', 'die', 'das', 'und', 'ist', 'mit', 'sie', 'del', 'al', 'di', 'il', 'che', 'per', 'con', 'gli', 'и', 'в', 'на', 'с', 'не', 'что', 'они', 'он', 'она']);
// words that only say "no longer" / "forget", never the thing itself
const NOISE = new Set(['ya', 'no', 'mas', 'más', 'olvida', 'olvidate', 'olvídate', 'forget', 'about', 'anymore', 'longer', 'more', 'nunca', 'oublie', 'esquece', 'ahora', 'now', 'actually', 'mejor', 'dejé', 'deje', 'dejo', 'quit', 'stopped', 'plus', 'mais', 'больше', 'забудь', 'vergiss', 'nicht', 'mehr', 'dimentica', 'più', 'non']);

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, FACT_CHARS);
const stem = (w) => (w.length > 5 ? w.slice(0, 5) : w);
export function tokens(s, noise = false) {
  return [...new Set(norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w) && (noise || !NOISE.has(w))).map(stem))];
}

/** 0..1: how much of the SMALLER set of words is in the other (so "trabaja en Oxxo" ≈ "ya no trabajo en Oxxo"). */
export function overlap(a, b) {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.length || !y.length) return 0;
  const set = new Set(y);
  const hit = x.filter((w) => set.has(w)).length;
  return hit / Math.min(x.length, y.length);
}
/** Same line said again (with other words around it), stricter than overlap: both ways. */
export function same(a, b) {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.length || !y.length) return norm(a) === norm(b);
  const set = new Set(y);
  const hit = x.filter((w) => set.has(w)).length;
  return hit / Math.max(x.length, y.length) >= 0.8;
}

export const isGone = (fact, gone = []) => gone.some((g) => same(fact, g));
const toGone = (gone, ...lines) => [...(gone || []).filter((g) => !lines.some((l) => same(g, l))), ...lines.map(norm).filter(Boolean)].slice(-MAX_GONE);

/** The note that best matches some words of yours, or null (needs at least half the words to match). */
export function find(facts, query, min = 0.5) {
  let best = null;
  let score = 0;
  for (const f of facts || []) {
    const s = overlap(query, f);
    if (s > score) { score = s; best = f; }
  }
  return score >= min ? best : null;
}

/** What the notes become when one is forgotten. Returns a memory.json patch. */
export function forgetPatch(mem, fact) {
  return {
    facts: (mem.facts || []).filter((f) => f !== fact),
    mine: (mem.mine || []).filter((f) => f !== fact),
    gone: toGone(mem.gone, fact),
  };
}
/** A note of yours (typed, or said: "recuerda que…"): it is kept as it is, first in the list. */
export function addPatch(mem, text) {
  const line = clean(text);
  if (line.length < 3) return null;
  const facts = [line, ...(mem.facts || []).filter((f) => !same(f, line))].slice(0, MAX_FACTS);
  return { facts, mine: [line, ...(mem.mine || []).filter((f) => !same(f, line))].slice(0, MAX_FACTS), gone: (mem.gone || []).filter((g) => !same(g, line)) };
}
/** One note changed into another (the old version never comes back). */
export function editPatch(mem, old, text) {
  const line = clean(text);
  if (line.length < 3) return null;
  if (line === old) return null;
  const facts = (mem.facts || []).map((f) => (f === old ? line : f)).filter((f, i, all) => all.findIndex((g) => same(g, f)) === i);
  return {
    facts: facts.includes(line) ? facts : [line, ...facts].slice(0, MAX_FACTS),
    mine: [line, ...(mem.mine || []).filter((f) => f !== old && !same(f, line))].slice(0, MAX_FACTS),
    gone: toGone((mem.gone || []).filter((g) => !same(g, line)), old),
  };
}

/**
 * Her AI's new list of notes, put together with yours: yours stay as they are (and first), what you made her
 * forget doesn't come back, repeats go.
 */
export function mergeNotes(mem, fromAi) {
  const gone = mem.gone || [];
  const mine = (mem.mine || []).filter((f) => !isGone(f, gone));
  const out = [...mine];
  for (const f of fromAi || []) {
    if (isGone(f, gone) || out.some((g) => same(g, f))) continue;
    out.push(f);
  }
  return out.slice(0, MAX_FACTS);
}

// ---------- what you say ----------

// "olvida que…", "forget that…", "oublie que…", "esquece que…", "забудь, что…", "vergiss, dass…", "dimentica che…", "quên rằng…"
const FORGET = /^\s*(?:capri,?\s+|please,?\s+|por favor,?\s+)?(?:olv[ií]dat?e?(?:\s+(?:de|del|que|lo\s+de))?|olv[ií]da(?:lo)?\s+(?:que|lo de)|forget(?:\s+(?:that|about))?|oublie(?:\s+(?:que|de|le fait que))?|esquece(?:-te)?(?:\s+(?:que|de|do que))?|забудь(?:,?\s+что)?|vergiss(?:,?\s+(?:dass|das|über))?|dimentica(?:\s+(?:che|di|del fatto che))?|qu[eê]n(?:\s+(?:rằng|đi))?)\s+(.{3,200})/iu;
// something that stopped being true: "ya no trabajo ahí", "I don't work there anymore", "je ne … plus", "não … mais"
const STOPPED = /\bya no\b|\bdej[eé] de\b|\bno\b.{0,30}\b(?:m[aá]s|todav[ií]a)\b|\b(?:no longer|not anymore|anymore|stopped|quit|used to)\b|\bnot\b.{0,25}\bany ?more\b|\bne\b.{0,30}\bplus\b|\bn[aã]o\b.{0,30}\bmais\b|\bj['’]ai arr[eê]t[eé]\b|\bparei de\b|больше не|перестал[аи]?\b|\bnicht mehr\b|\bnon\b.{0,30}\bpi[uù]\b|\bkhông còn\b|\bkhông .{0,20} nữa\b|もう.{0,12}(?:ない|ません|やめ)/iu;
// "that's not true / I was wrong / actually …": the note was wrong
const WRONG = /\b(?:no es (?:cierto|verdad)|eso no es as[ií]|me equivoqu[eé]|en realidad|corrige|corrijo|that(?:'s| is) not (?:true|right)|i was wrong|actually|correction|ce n['’]est pas vrai|en fait|n[aã]o [eé] verdade|na verdade|на самом деле|nicht wahr|eigentlich|non [eè] vero|in realt[aà]|thực ra|実は)\b/iu;

/** What you said, if it is about what she remembers: { op: 'forget', query } | { op: 'fix' } | null. Only reads. */
export function understand(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 280 || /\?\s*$/.test(s)) return null;
  const forget = FORGET.exec(s)?.[1]?.trim();
  if (forget) return { op: 'forget', query: forget };
  if (STOPPED.test(s) || WRONG.test(s)) return { op: 'fix', query: s };
  return null;
}
