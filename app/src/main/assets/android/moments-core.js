// Moments (1.18): plans you mention in passing ("mañana tengo examen de química a las 9"). Capri remembers them
// and, later, wishes you luck or asks how it went. The pure part, with no screen and no localStorage: tested with
// node alone (tools/tests/moments-core.test.mjs). The wording lives in the page that uses it, not here.
//   spot(text, now)            -> { title, at, timed, key } or null (what the user said, if it is a plan worth keeping)
//   add / prune                -> the list kept (pruned, deduplicated, sorted by `at`, at most MAX)
//   luckDue / howDue           -> is it the moment to wish luck / to ask how it went
//   pick(list, done, now)      -> { kind:'luck'|'how', m, key } or null
//   pickBook(events, done, now)-> the same, for Capri's own agenda events
//   lines(list, now)           -> what is coming up, for her AI: [{ title, when }]

import { whenIn } from './calendar-core.js';
import { EVENT, sensitive, keyOf, norm } from './initiative-core.js';

export const MAX = 12;
export const HOUR = 3600000;
const DAY = 24 * HOUR;
const MIN = 60000;
const SPOT_CHARS = 400;
const TITLE_MAX = 50;
const MAX_DAYS_AHEAD = 45;

// the cues that say "I have …" in the 9 languages, longest first so that «tengo que» wins over «tengo»
const CUES = [
  'tengo que', 'voy a tener', 'tengo', 'tiene', 'tenemos', 'i have a', 'i have', "i've got", 'i am having',
  "j['’]ai", 'je passe', 'tenho', 'у меня есть', 'ich habe', 'ho', 'tôi có', '私は',
].sort((a, b) => b.length - a.length);
const ARTICLES = ['un', 'una', 'mi', 'el', 'la', 'a', 'an', 'my', 'the', 'mon', 'ma', 'um', 'uma', 'meu', 'minha', 'ein', 'eine', 'mein', 'il', 'lo', 'una'];
const CUE_RE = new RegExp(
  `^\\s*(?:${CUES.join('|')})(?!\\p{Script=Latin})\\s*(?:(?:${ARTICLES.join('|')})(?![\\p{L}])\\s*)?`,
  'iu',
);
const QUESTION = /[?¿？]/;
const PUNCT_EDGE = /^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu;

/** The number of the local calendar day of `ms` (days since 1970, so two days can be subtracted exactly). */
function dayNum(ms) {
  const d = new Date(ms);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}

/** The start (00:00 local) of the calendar day of `ms`. */
function startOfDay(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** A plan with its title, its moment and its key; null when the text is not a plan worth keeping. */
export function spot(text, now = Date.now()) {
  const full = String(text || '').slice(0, SPOT_CHARS);
  if (!full.trim() || QUESTION.test(full)) return null;
  // one line only: the rest of the message is not about this plan
  const line = full.split(/\r?\n/)[0];
  const w = whenIn(line, now);
  if (!w) return null;
  const days = dayNum(w.day) - dayNum(now);
  if (days < 0 || days > MAX_DAYS_AHEAD) return null;
  const rest = w.rest || '';
  if (!EVENT.test(rest) || sensitive(full)) return null;

  let title = rest.split(/[.!;\n]/)[0].replace(CUE_RE, '').replace(/\s+/g, ' ').replace(PUNCT_EDGE, '').slice(0, TITLE_MAX).trim();
  if (Array.from(title).length < 3) title = rest.match(EVENT)[0];

  const timed = w.h !== null;
  const at = w.day + (timed ? (w.h * 60 + (w.m || 0)) * MIN : 12 * HOUR);
  if (timed && at < now - 10 * MIN) return null;
  return { title, at, timed, key: 'm:' + keyOf(title) + ':' + new Date(w.day).toISOString().slice(0, 10) };
}

/** The list without the entries that are more than 4 days old. Never changes the list it is given. */
export function prune(list, now = Date.now()) {
  const cut = now - 4 * DAY;
  return (Array.isArray(list) ? list : []).filter((m) => m && m.at >= cut);
}

/** The list with `m` added (replacing an entry with the same key), pruned, sorted by `at`, at most MAX (the latest). */
export function add(list, m, now = Date.now()) {
  const base = prune(list, now).filter((x) => x.key !== m.key);
  const next = [...base, { title: m.title, at: m.at, timed: m.timed, key: m.key }];
  next.sort((a, b) => a.at - b.at);
  return next.slice(-MAX);
}

/** Is it the moment to wish her luck: a timed plan 4 hours to 15 minutes before it, or an untimed one on its day, 7:00 to 17:59. */
export function luckDue(m, now = Date.now()) {
  if (m.timed) return now >= m.at - 4 * HOUR && now <= m.at - 15 * MIN;
  const hour = new Date(now).getHours();
  return dayNum(now) === dayNum(m.at) && hour >= 7 && hour <= 17;
}

/** Is it the moment to ask how it went: a timed plan 2 to 30 hours after it began, or an untimed one the day after, 20:00 to 20:00+24h. */
export function howDue(m, now = Date.now()) {
  if (m.timed) return now >= m.at + 2 * HOUR && now <= m.at + 30 * HOUR;
  const start = startOfDay(m.at);
  return now >= start + 20 * HOUR && now <= start + 44 * HOUR;
}

/** The one thing to say now: a wish of luck first (the earliest), then a question about how it went (the latest). */
export function pick(list, done = [], now = Date.now()) {
  const seen = new Set(done || []);
  const safe = (Array.isArray(list) ? list : []).filter((m) => m && !sensitive(m.title));
  const luck = safe
    .filter((m) => luckDue(m, now) && !seen.has('luck:' + m.key))
    .sort((a, b) => a.at - b.at)[0];
  if (luck) return { kind: 'luck', m: luck, key: 'luck:' + luck.key };
  const how = safe
    .filter((m) => howDue(m, now) && !seen.has(m.key))
    .sort((a, b) => b.at - a.at)[0];
  if (how) return { kind: 'how', m: how, key: how.key };
  return null;
}

/** The same for Capri's own agenda events {id, title, at, end, allDay}: only events with a title that is an event. */
export function pickBook(events, done = [], now = Date.now()) {
  const seen = new Set(done || []);
  const ok = (e) => e && !e.allDay && typeof e.title === 'string' && EVENT.test(e.title) && !sensitive(e.title);
  const dayIso = (e) => new Date(e.at).toISOString().slice(0, 10);
  const list = (Array.isArray(events) ? events : []).filter(ok);
  const luck = list
    .filter((e) => now >= e.at - 4 * HOUR && now <= e.at - 15 * MIN)
    .filter((e) => !seen.has(`luck:cal:${e.id}:${dayIso(e)}`))
    .sort((a, b) => a.at - b.at)[0];
  if (luck) return { kind: 'luck', m: { title: luck.title }, key: `luck:cal:${luck.id}:${dayIso(luck)}` };
  const how = list
    .filter((e) => e.end >= now - 30 * HOUR && e.end <= now - HOUR)
    .filter((e) => !seen.has(`cal:${e.id}:${dayIso(e)}`))
    .sort((a, b) => b.end - a.end)[0];
  if (how) return { kind: 'how', m: { title: how.title }, key: `cal:${how.id}:${dayIso(how)}` };
  return null;
}

/** What is coming up, for her AI: yesterday, today, tomorrow, or in 2 to 7 days. At most 5, the earliest first. */
export function lines(list, now = Date.now()) {
  const today = dayNum(now);
  const out = [];
  const sorted = (Array.isArray(list) ? list : []).filter(Boolean).sort((a, b) => a.at - b.at);
  for (const m of sorted) {
    if (sensitive(m.title)) continue;
    const diff = dayNum(m.at) - today;
    let when = null;
    if (diff === -1) when = 'yesterday';
    else if (diff === 0) when = 'today';
    else if (diff === 1) when = 'tomorrow';
    else if (diff >= 2 && diff <= 7) when = `in ${diff} days`;
    if (!when) continue;
    out.push({ title: m.title, when });
    if (out.length >= 5) break;
  }
  return out;
}
