// Petting her, however it's done: a finger back and forth on her head, two fingers, or two quick taps
// (touch.js, community.js). She leans into it (her drawing of it when she has one for what she wears,
// else her own move), purrs, little hearts come up where your finger is, and your bond grows (app.js:
// capri.onPet). Nonstop for a while and she's had enough, as with a pointer (capri.js: stroke).

import { send } from './native.js';
import { reducedMotion } from '../capri/src/renderer/js/util.js';

const ENOUGH_MS = 8000;
const REFUSE_MS = 30000;
const PURR_MS = 1500;
const HEART_MS = 260;
const DRAWING = 'ghost-pet';

export function petting() {
  const dev = window.dev;
  const { capri } = dev;
  let on = null; // { since, purred, heart, timer }

  const can = () => !capri.hidden && !capri.stowed && !capri.dormant && !capri.dragging && !capri.sky;

  function heart(at) {
    if (!at || reducedMotion.still || reducedMotion.matches) return;
    const el = document.createElement('i');
    el.className = 'pet-heart';
    el.style.left = `${Math.round(at.x + (Math.random() - 0.5) * 36)}px`;
    el.style.top = `${Math.round(at.y - 18)}px`;
    document.body.append(el);
    setTimeout(() => el.remove(), 900);
  }

  // her drawing of it, or her own move when it isn't drawn for her outfit (or drawings are off)
  async function act(hold) {
    const drawn = await dev.poses?.cue(DRAWING, { hold, chat: true }).catch(() => false);
    if (!drawn && (on || hold < ENOUGH_MS) && capri.act?.player.name !== 'petted') capri.perform('petted', capri.towardCenter?.() || 1);
    if (drawn && !on && hold >= ENOUGH_MS && dev.poses.active === DRAWING) dev.poses.end(); // (you stopped while it loaded)
  }

  // She starts being petted. false: she can't be now (put away, asleep…), or she's had enough.
  function start(at, hold = ENOUGH_MS + 1000) {
    if (on) return true;
    if (dev.poses?.active) dev.poses.release();
    if (!can() || capri.busy) return false;
    const now = performance.now();
    if (now < capri.petRefuseUntil) {
      capri.perform('huff', capri.towardCenter?.() || 1);
      return false;
    }
    on = { since: now, purred: now, heart: now };
    send('recap:bump', { k: 'pets' }); // (1.16.0) Tu recap: a pat
    dev.panel?.hide?.();
    try { capri.voice?.play('purr'); } catch {}
    act(hold);
    heart(at);
    capri.onPet?.('start'); // her usual words, and she grows fonder of you
    return true;
  }

  // the finger is still at it
  function stroke(at) {
    if (!on) return;
    const now = performance.now();
    if (now - on.since > ENOUGH_MS) {
      capri.petRefuseUntil = now + REFUSE_MS;
      end();
      capri.onPet?.('enough');
      return;
    }
    if (now - on.heart > HEART_MS) {
      on.heart = now;
      heart(at);
    }
    if (now - on.purred > PURR_MS) {
      on.purred = now;
      try { capri.voice?.play('purr'); } catch {}
      if (dev.poses?.active !== DRAWING && capri.act?.player.name !== 'petted') capri.perform('petted', capri.towardCenter?.() || 1);
    }
  }

  function end() {
    if (!on) return;
    clearTimeout(on.timer);
    on = null;
    if (dev.poses?.active === DRAWING) dev.poses.end();
    capri.onPet?.('end');
  }

  // two quick taps: a moment of it
  function once(at = null) {
    if (on || !start(at, 2000)) return false;
    on.timer = setTimeout(end, 2200);
    return true;
  }

  return { start, stroke, end, once, get active() { return Boolean(on); } };
}
