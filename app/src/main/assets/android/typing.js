// While you type (1.10.0): "a la hora de escribir, Capri se acueste arriba del teclado, y dentro de
// juegos se siente con su celular en las manos". The keyboard up in another app: she lies along its
// top edge (her floor is already right above it); in a game (gamer mode), she sits with her phone in
// her hands. Drawn when the animations are in (assets/capri/anims: `keyboard`, `type-phone`; until
// then her nearest ones: lying bored, on her phone). The keyboard down: she gets up.

import { on, send } from './native.js';

export function typing({ cfg }) {
  const dev = window.dev;
  const capri = dev?.capri;
  const poses = dev?.poses;
  if (!capri || !poses) return;
  let mine = null; // the animation that's on because you're typing
  let timer = 0;

  const first = (...names) => names.find((n) => poses.has(n));
  // (1.13.11, Emma: «cuando escribo no me deja ver el mensaje») standing on the keyboard's top edge she covered the
  // text field you were typing in (her mane is as tall as a text box). While the keyboard of another app is up and
  // she isn't lying on it, she fades to a ghost (and the touches pass through) until the keys go away.
  // (her page's CSP allows no <style>: the CSSOM it is)
  let kept = null;
  const ghost = (on) => {
    const el = document.getElementById('sprite');
    if (!el) return;
    if (on && kept === null) {
      kept = [el.style.getPropertyValue('opacity'), el.style.getPropertyPriority('opacity'), el.style.getPropertyValue('pointer-events')];
      el.style.setProperty('transition', 'opacity .25s');
      el.style.setProperty('opacity', '0.1', 'important');
      el.style.setProperty('pointer-events', 'none');
    } else if (!on && kept !== null) {
      el.style.setProperty('opacity', kept[0], kept[1]);
      if (!kept[0]) el.style.removeProperty('opacity');
      el.style.setProperty('pointer-events', kept[2]);
      if (!kept[2]) el.style.removeProperty('pointer-events');
      kept = null;
    }
  };
  on('ime:change', ({ height = 0 } = {}) => {
    clearTimeout(timer);
    const up = Number(height) > 0;
    if (up && !dev.chat?.open) ghost(true);
    if (!up) {
      ghost(false);
      if (mine && poses.active === mine) poses.end();
      mine = null;
      return;
    }
    // (her own chat has the keyboard: she's talking with you, not lying on it)
    timer = setTimeout(() => {
      if (dev.chat?.open) ghost(false);
      // (1.12.0, Emma: "no veo que Capri se acueste en mi teclado") why not, in her log
      // (whatever she was doing a while, she leaves it for your keyboard: only her sleep stays)
      if (!dev.chat?.open && !mine && poses.active && !/sleep|night|nap/.test(poses.active)) poses.end();
      const why = dev.chat?.open ? 'her chat is open' : mine ? '' : poses.active ? `busy with ${poses.active}` : cfg().icon ? 'she is an icon' : '';
      if (why) return void send('log', { level: 'I', text: `keyboard up (${height}): not lying, ${why}` });
      if (mine) return;
      const gamer = Boolean(cfg().gamer);
      const name = gamer ? first('phone') : first('keyboard', 'bored-tap');
      if (!name) return void send('log', { level: 'I', text: 'keyboard up: no keyboard animation' });
      ghost(false); // (the pose keeps her opacity as it finds it and gives it back after: it must find it normal)
      poses.play(name, { hold: 120000, lying: true, ...(gamer ? { at: 'top' } : {}) }).then((ok) => {
        if (ok) mine = name; // (lying along the keys' edge she's low: no need to fade)
        else if (Number(height) > 0 && !dev.chat?.open) ghost(true);
        const c = capri;
        send('log', { level: 'I', text: `keyboard up (${height}): ${name} ${ok ? 'on' : `refused (stance ${c.stance}, hidden ${!!c.hidden}, busy ${!!c.busy}, act ${!!c.act}, lounge ${!!c.lounge}, dormant ${!!c.dormant})`}` });
      });
    }, 700);
  });
}
