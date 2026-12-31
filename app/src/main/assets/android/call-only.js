// «Que Capri solo aparezca cuando la llamo» (1.17, community: "que no ande vagando por la pantalla").
// cfg.callOnly:
//   'off'  : as always.
//   'hide' : she's out of sight until you call her ("Capri, …" out loud, her chat, her tile or her notification);
//            she answers, and a few seconds later she goes back.
//   'eyes' : same, but at rest she's only her eyes (her icon mode, the mask with its eyes open); called, she comes
//            out whole, and then back to the eyes.
// It builds on what she already does (stow / icon mode); it only sends her back after a quiet moment.

const IDLE_MS = 12000;   // quiet this long and she goes
const CHECK_MS = 2000;

export function callOnly({ cfg, setConfig, toggleVisible, onConfig }) {
  const dev = window.dev;
  const capri = dev?.capri;
  if (!capri) return { called() {} };
  let lastBusy = Date.now();
  let calledAt = 0;
  let wasMode = cfg().callOnly || 'off';

  const mode = () => (['hide', 'eyes'].includes(cfg().callOnly) ? cfg().callOnly : 'off');
  // she's in the middle of something: a message, her chat, a guide, a look, a drag, a game of hers, her music card
  const busy = () => Boolean(
    dev.panel?.visible || dev.panel?.current || dev.chat?.open || dev.guide?.running || dev.look?.looking
    || capri.busy || capri.dragging || dev.hearing?.active?.() || dev.closet?.isOpen?.() || dev.focus?.on?.(),
  );
  // out = whole and visible (not her eyes, not away)
  const out = () => cfg().visible !== false && !(cfg().icon === true);

  // called by her name, her chat, her tile: out now
  const called = () => {
    if (mode() === 'off') return;
    calledAt = lastBusy = Date.now();
    if (mode() === 'hide' && cfg().visible === false) toggleVisible(true);
    else if (mode() === 'eyes' && cfg().icon === true) setConfig({ icon: false, visible: true });
  };

  const away = () => {
    if (mode() === 'hide') toggleVisible(false);
    else setConfig({ icon: true, visible: true });
  };

  setInterval(() => {
    const m = mode();
    if (m === 'off' || cfg().gamer || cfg().pausedUntil > Date.now()) return;
    if (busy() || document.hidden === true) { lastBusy = Date.now(); return; }
    const resting = m === 'hide' ? cfg().visible === false : cfg().icon === true;
    if (resting) return;
    if (Date.now() - Math.max(lastBusy, calledAt) < IDLE_MS) return;
    away();
  }, CHECK_MS);

  // her own words and her chat count as being called (anything on her panel resets the wait)
  const say = dev.panel?.say?.bind(dev.panel);
  if (say) dev.panel.say = (msg) => { if (msg && msg.kind !== 'idle') lastBusy = Date.now(); return say(msg); };

  // switched on: first she waits her turn; switched off: she's back as she was
  onConfig?.(() => {
    const now = mode();
    if (now === wasMode) return;
    const before = wasMode;
    wasMode = now;
    lastBusy = Date.now();
    if (now === 'off') {
      if (before === 'eyes' && cfg().icon === true) setConfig({ icon: false });
      if (before === 'hide' && cfg().visible === false) toggleVisible(true);
    } else if (before === 'eyes' && now === 'hide' && cfg().icon === true) setConfig({ icon: false });
  });

  return { called, out };
}
