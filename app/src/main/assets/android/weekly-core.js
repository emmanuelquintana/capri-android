// "Tu semana con Capri" (weekly card and its Sunday note): the sums and the streaks of the last 7 days, from what
// the phone already keeps (sleep nights, zen days and sessions, finished activities). Pure: arrays in, a summary out,
// no window and no network (runs in Node too, see tools/tests/weekly-core.test.mjs). The Kotlin side (Weekly.kt)
// has the same rules; if one changes, change both.
//
// Days are local calendar days (yyyy-mm-dd). The week is the last 7 days, today included. A night belongs to the
// day you woke up. A streak counts back from today, or from yesterday when today has nothing yet.

export const SLEEP_GOAL_H = 7;
const HOUR = 3600 * 1000;

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12).getTime()); // (noon: a DST change can't move it to another day)
}

/** The day streak: counted back from today (or from yesterday, if today has none yet). */
export function dayStreak(days, today) {
  let k = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(k)) { n++; k = addDays(k, -1); }
  return n;
}

/** The clean zen sessions in a row, from the last one back (a session with an opening breaks it). */
export function cleanStreak(sessions) {
  const list = [...sessions].sort((a, b) => (a.end || 0) - (b.end || 0));
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    if (!list[i].clean) break;
    n++;
  }
  return n;
}

/**
 * summarizeWeek({ now, nights, zenDays, zenSessions, acts, best })
 * - nights: [{ start, end, awakeMs }] (ms): slept = end - start - awakeMs
 * - zenDays: { 'yyyy-mm-dd': { u, o } } unlocks and openings of your list, per day
 * - zenSessions: [{ end, unlocks, opens, clean }]
 * - acts: [{ k, min, at }] finished activities (kind, focus minutes, when)
 * - best: { activity, sleep, zen } the best streaks kept so far
 */
export function summarizeWeek({ now, nights = [], zenDays = {}, zenSessions = [], acts = [], best = {} }) {
  const today = dayKey(now);
  const keys = [];
  for (let i = 6; i >= 0; i--) keys.push(addDays(today, -i));
  const inWeek = new Set(keys);

  // sleep, by the day you woke up (the last night of that day if there are two)
  const sleepByDay = {};
  for (const n of nights) {
    if (!n || !(n.end > 0)) continue;
    sleepByDay[dayKey(n.end)] = Math.max(0, n.end - (n.start || 0) - (n.awakeMs || 0)) / HOUR;
  }

  // finished activities, all the kept history for the streak; the week's for the sums
  const actDays = new Set();
  const byKind = {};
  let done = 0;
  let minutes = 0;
  const minByDay = {};
  const doneByDay = {};
  for (const a of acts) {
    if (!a || !(a.at > 0)) continue;
    const k = dayKey(a.at);
    actDays.add(k);
    if (!inWeek.has(k)) continue;
    const min = Math.max(0, Number(a.min) || 0);
    done++;
    minutes += min;
    minByDay[k] = (minByDay[k] || 0) + min;
    doneByDay[k] = (doneByDay[k] || 0) + 1;
    byKind[a.k || 'other'] = (byKind[a.k || 'other'] || 0) + min;
  }

  // zen: unlocks and openings of the week, and its sessions
  let unlocks = 0;
  let opens = 0;
  const unlocksByDay = {};
  for (const k of keys) {
    const r = zenDays[k];
    if (!r) continue;
    unlocks += Number(r.u) || 0;
    opens += Number(r.o) || 0;
    unlocksByDay[k] = Number(r.u) || 0;
  }
  const weekSessions = zenSessions.filter((s) => s && s.end > 0 && inWeek.has(dayKey(s.end)));
  const clean = weekSessions.filter((s) => s.clean).length;

  // the week's nights
  const weekNights = keys.filter((k) => k in sleepByDay).map((k) => [k, sleepByDay[k]]);
  let avgH = null;
  let bestNight = null;
  let worstNight = null;
  if (weekNights.length) {
    avgH = weekNights.reduce((s, [, h]) => s + h, 0) / weekNights.length;
    bestNight = weekNights.reduce((b, x) => (x[1] > b[1] ? x : b));
    worstNight = weekNights.reduce((b, x) => (x[1] < b[1] ? x : b));
  }

  const sleepGood = new Set(Object.keys(sleepByDay).filter((k) => sleepByDay[k] >= SLEEP_GOAL_H));
  const streaks = {
    activity: dayStreak(actDays, today),
    sleep: dayStreak(sleepGood, today),
    zen: cleanStreak(zenSessions),
  };
  const bestNow = {
    activity: Math.max(Number(best.activity) || 0, streaks.activity),
    sleep: Math.max(Number(best.sleep) || 0, streaks.sleep),
    zen: Math.max(Number(best.zen) || 0, streaks.zen),
  };

  const days = keys.map((k) => ({
    key: k,
    focusMin: minByDay[k] || 0,
    done: doneByDay[k] || 0,
    sleepH: k in sleepByDay ? sleepByDay[k] : null,
    unlocks: unlocksByDay[k] || 0,
  }));
  const activeDays = days.filter((d) => d.done > 0 || d.sleepH !== null).length;
  const tone = activeDays >= 5 && (avgH === null || avgH >= SLEEP_GOAL_H) ? 'good' : activeDays <= 2 ? 'low' : 'normal';

  return {
    today,
    days,
    sleep: {
      count: weekNights.length,
      avgH,
      bestNight: bestNight ? { key: bestNight[0], h: bestNight[1] } : null,
      worstNight: worstNight ? { key: worstNight[0], h: worstNight[1] } : null,
    },
    zen: {
      unlocks,
      unlocksAvg: unlocks / 7,
      opens,
      sessions: weekSessions.length,
      clean,
      streak: streaks.zen,
    },
    focus: { minutes, done, byKind },
    activeDays,
    streaks,
    best: bestNow,
    tone,
  };
}
