// «Resumen de partida» (1.18): when your gamer mode ends (or, on a PC, when the game in front goes away) she tells you how it went:
// how long, how hot your phone or card got, how much battery it cost. The rules and words are in gamesession-core.js.
// She looks at the machine's own numbers about once a minute (call('game:vitals'): GameWatch.vitals on Android, game_vitals in
// bridge.rs on a PC) and keeps only totals. The history (last 60 sessions) stays on this device (localStorage), never in the
// account, the chat or her memory. Nothing is read from the game and no FPS is invented (she says why when you ask).
//   gameSession({ lang }) → { gamer(on), game(name), ask(said) }   registered as window.dev.gameSession (host.js)

import { call } from './native.js';
import * as K from './gamesession-core.js';

const KEY = 'capri.gameSessions';
const FLAG = 'capri.gameRecap'; // '0' = she does not give the recap at the end (you can still ask for it)
const TOLD = 'capri.gameFpsTold';
const EVERY_MS = 60000;
const GIVE_UP_MS = 12 * 3600000; // a session left open for 12 h is forgotten, not reported

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or blocked: it just isn't kept */ }
}

export function gameSession({ lang, now = () => Date.now(), timers = { every: setInterval, clear: clearInterval, after: setTimeout } }) {
  const device = () => (window.capriDesktop ? 'pc' : 'phone');
  const l = () => lang();
  let cur = null;
  let handle = null;
  const say = (line, face = 'look', hold = 16000) => window.dev?.panel?.say({ kind: 'info', face, line, hold });

  async function look() {
    if (!cur) return;
    const v = await call('game:vitals').catch(() => null);
    if (cur && v) K.sample(cur, v, now());
  }

  function begin() {
    if (cur) return;
    cur = K.begin(now(), '');
    look();
    handle = timers.every(() => {
      if (cur && now() - cur.start > GIVE_UP_MS) { cur = null; timers.clear(handle); return; }
      look();
    }, EVERY_MS);
  }

  async function end() {
    if (!cur) return;
    timers.clear(handle);
    await look(); // one last look: the battery and the heat at the end
    const rec = K.finish(cur, now());
    cur = null;
    if (!rec) return;
    write(KEY, K.keep(read(KEY, []), rec));
    if (localStorage.getItem(FLAG) === '0') return;
    const first = localStorage.getItem(TOLD) !== '1';
    try { localStorage.setItem(TOLD, '1'); } catch { /* ignore */ }
    // after her "¿qué tal la partida?" line (host.js gamerMode) so the two don't step on each other
    timers.after(() => say(K.report(rec, l(), { device: device(), first }), 'smug', 20000), device() === 'pc' ? 9000 : 4200); // (PC: el juego se fue y ella vuelve a la pantalla unos segundos después)
  }

  /** Answer to what you asked; null when it isn't about this. */
  function ask(said) {
    const q = K.asked(said);
    if (!q) return null;
    const t = K.words(l());
    const list = read(KEY, []);
    if (q.kind === 'fps') return { line: K.fpsLine(l(), device()), face: 'aside' };
    if (q.kind === 'off') { try { localStorage.setItem(FLAG, '0'); } catch { /* ignore */ } return { line: t.off, face: 'look' }; }
    if (q.kind === 'on') { try { localStorage.removeItem(FLAG); } catch { /* ignore */ } return { line: t.on, face: 'smug' }; }
    if (q.kind === 'total') return { line: K.weekReport(list, now(), l(), q.scope), face: 'look' };
    const last = list[list.length - 1];
    if (!last) return { line: t.none, face: 'aside' };
    return { line: K.report(last, l(), { device: device() }), face: 'smug' };
  }

  return {
    /** Gamer mode on or off (host.js gamerMode). */
    gamer(on) { if (on) begin(); else end(); },
    /** A PC: the game in front changed (the name, or null when there is none) (desktop/host.js). */
    game(name) { if (name) begin(); else end(); },
    get active() { return Boolean(cur); },
    ask,
  };
}
