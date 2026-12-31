// Su cuarto, el clima y lo que se desbloquea con el tiempo (1.18, Emma: «un espacio que decoras y donde vive cuando no la usas»,
// «paraguas si llueve, abrigo si hace frío», «gestos según el tiempo que llevan juntas»). The rules are in room-core.js, the words in
// room-words.js, the room itself in room.html. Kept on this phone (localStorage capri.room).
//   room({ lang, cfg, weather? }) → { ask, check, weatherCheck, getState, setWeather }
// Her window and her clothes follow the weather ONLY when you switch that on (it asks a free weather service, Open-Meteo, for your
// city: the name or a rough place, nothing else). She puts on what she already has (the winter outfit or the jacket; an umbrella,
// raincoat or sunglasses when those drawings exist) and puts her clothes back when it passes. The unlock check is every 10 minutes,
// only while she is quiet: at most one heads-up, as a bubble (no recorded phrase exists for it).

import { KEY, normalize, makeState, markSeen, newlyUnlocked, nextUnlock, rankOf, weatherKind, planWeather, undoWeather, doingAt, WEATHER_EVERY, WEATHER_STALE } from './room-core.js';
import { parse, lineUnlock, lineOpen, lineNext, lineWeather, lineBack, lineWeatherSwitch } from './room-words.js';
import { currentWeather } from './weather.js';
import { send } from './native.js';
import { lockedLine } from './lock.js';

const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const CHECK_EVERY = 10 * 60000;

export function loadState() {
  try { return normalize(localStorage.getItem(KEY)); } catch { return makeState(); }
}
export function saveState(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or private: it is simply not kept */ }
}

function quiet(cfg) {
  const dev = window.dev || {};
  const { capri, chat, panel } = dev;
  const c = cfg?.() || {};
  return Boolean(
    document.hidden || !capri || capri.hidden || capri.stowed || capri.dormant || c.visible === false
    || chat?.open || chat?.turn || panel?.current || c.gamer || c.streaming || c.perfMode === 'lite'
    || dev.quietNow?.() || dev.callmode?.active || dev.wardrobe?.isOpen || lockedLine(),
  );
}

export function room({ lang, cfg, weather = currentWeather } = {}) {
  const L = () => { const x = lang?.(); return LANG_LIST.includes(x) ? x : 'en'; };
  const dev = () => window.dev || {};
  const say = (line, face = 'smug') => dev().panel?.say?.({ kind: 'info', face, line, hold: 9000 });
  const days = () => { try { return Number(dev().moments?.daysTogether?.()) || 0; } catch { return 0; } };

  /** What she owns to put on: { outfits:Set, things:Set }. A thing is there when its drawing is (acc-<id>.png). */
  function have() {
    const w = dev().wardrobe;
    const outfits = new Set(w?.available?.() || []);
    const things = new Set(['umbrella', 'raincoat', 'sunglasses', 'fan', 'scarf'].filter((id) => w?.has?.(`acc-${id}`)));
    return { outfits, things };
  }

  let busy = false;
  /** The weather now → her clothes (only when switched on and she is quiet). Returns what happened, for the tests. */
  async function weatherCheck({ force = false } = {}) {
    const state = loadState();
    const w = dev().wardrobe;
    if (!w?.look || busy) return 'off';
    if (!state.weatherOn) return state.swap ? release(state, Date.now()) : 'off'; // switched off from the page: her clothes come back
    if (!force && quiet(cfg)) return 'quiet';
    if (!force && state.last && Date.now() - state.last.at < WEATHER_EVERY) return 'recent';
    busy = true;
    try {
      const now = Date.now();
      const kind = weatherKind(await weather(L()));
      if (!kind) {
        // no weather (no connection): a reaction that is already old is let go, so she is never stuck in a coat
        if (state.swap && now - state.swap.at > WEATHER_STALE) return release(state, now);
        return 'none';
      }
      const fresh = loadState(); // (the page may have changed it while we asked)
      const look = w.look();
      const plan = planWeather(kind, have(), { outfit: look.outfit, things: look.things || [] });
      if (plan && !fresh.swap) {
        saveState({ ...fresh, last: { kind: kind.sky, at: now }, swap: { outfit: look.outfit, things: look.things || [], at: now, why: plan.why } });
        w.wear(plan.patch);
        dev().capri?.perform?.('hop');
        say(lineWeather(L(), plan.why, Boolean(plan.patch.things)), plan.why === 'hot' ? 'smug' : 'aside');
        return `wear:${plan.why}`;
      }
      if (!(kind.rain || kind.cold || kind.hot) && fresh.swap) return release({ ...fresh, last: { kind: kind.sky, at: now } }, now);
      saveState({ ...fresh, last: { kind: kind.sky, at: now }, swap: fresh.swap ? { ...fresh.swap, at: plan ? now : fresh.swap.at } : null });
      return 'same';
    } finally {
      busy = false;
    }
  }
  function release(state, now) {
    const w = dev().wardrobe;
    const back = undoWeather(state.swap, w.look());
    saveState({ ...state, swap: null, last: state.last || { kind: 'clear', at: now } });
    if (back) { w.wear(back); say(lineBack(L()), 'smug'); return 'back'; }
    return 'cleared';
  }

  /** The unlock check: at most one heads-up per check, and each thing only once. */
  function check() {
    if (quiet(cfg)) return null;
    const state = loadState();
    const fresh = newlyUnlocked(days(), state.seen);
    if (!fresh.length) return null;
    saveState(markSeen(state, fresh));
    say(lineUnlock(L(), fresh), 'laugh');
    return fresh;
  }

  const did = (line, face = 'smug') => ({ line, face });
  const api = {
    ask(said) {
      const p = parse(said);
      if (!p) return null;
      const l = L();
      if (p.kind === 'room.open') {
        try { send('page:open', { page: 'room' }); } catch { /* no page bridge here: the line is still said */ }
        return did(lineOpen(l, doingAt(new Date().getHours()).what));
      }
      if (p.kind === 'room.next') {
        const d = days();
        return did(lineNext(l, { days: d, rank: rankOf(d), next: nextUnlock(d) }));
      }
      api.setWeather(p.kind === 'weather.on');
      return did(lineWeatherSwitch(l, p.kind === 'weather.on'), 'laugh');
    },
    check,
    weatherCheck,
    getState: loadState,
    /** On or off (the room page does the same through localStorage). On: she looks at the weather soon. */
    setWeather(on) {
      const s = loadState();
      saveState({ ...s, weatherOn: Boolean(on), asked: true, last: null });
      if (on) setTimeout(() => weatherCheck({ force: true }), 800);
      else if (s.swap && dev().wardrobe?.look) release({ ...loadState() }, Date.now());
    },
  };

  const t1 = setTimeout(() => { check(); weatherCheck(); }, 15000);
  const t2 = setInterval(() => { check(); weatherCheck(); }, CHECK_EVERY);
  t1?.unref?.();
  t2?.unref?.();
  return api;
}
