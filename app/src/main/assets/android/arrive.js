// «Llegué bien» (1.18): when Kotlin (ArriveWatch.kt) says the phone is back on the Wi-Fi you saved as home after being
// away, she asks in her bubble «¿Le aviso a Mamá que llegaste bien?». Only your tap on «Sí» goes on: it opens the chat
// with the message written and she asks «¿Lo envío?» (phone-act.js), and only a spoken or typed «sí» sends it.
// Off unless you switch it on in Ajustes. Never while she's hidden, asleep, in a call, gaming, focusing or locked: she keeps
// trying for 15 minutes and then lets the moment go (no pile of notices). Android only (a home Wi-Fi needs the phone).
import { on, send } from './native.js';
import * as K from './arrive-core.js';
import { messageAsk } from './phone-act.js';
import { lockedLine } from './lock.js';

export function arrive({ cfg, lang }) {
  const dev = () => window.dev;
  let waiting = 0;
  const free = () => {
    const d = dev();
    const { capri, panel, chat } = d || {};
    return Boolean(capri && panel && chat) && !capri.hidden && !capri.stowed && !capri.dormant && !capri.busy && !chat.open && !chat.turn
      && !panel.current && !d.wardrobe?.isOpen && !cfg().gamer && !cfg().streaming && !window.capriSaving && !d.focus?.on()
      && !d.callmode?.active && !d.car?.on && !lockedLine();
  };

  function offer(status) {
    const d = dev();
    const lg = lang();
    d.capri.perform?.('hop');
    d.panel.say({
      kind: 'done',
      face: 'smug',
      line: K.line(lg, 'offer', { who: status.who }),
      hold: 30000,
      actions: [{ id: 'yes', label: K.line(lg, 'yes'), primary: true }, { id: 'no', label: K.line(lg, 'no') }],
      onAction: (id) => {
        if (id !== 'yes') return;
        const r = messageAsk(K.message(status, lg), lg); // her line at once; the chat opens with the text and she asks «¿Lo envío?»
        d.panel.say({ kind: 'info', face: r.face, line: r.line, hold: 8000 });
      },
    });
  }

  on('arrive:home', (status) => {
    if (!K.canOffer(status)) return;
    const started = Date.now();
    clearInterval(waiting);
    const tryNow = () => {
      if (Date.now() - started > K.PATIENCE_MS) return clearInterval(waiting);
      if (!free()) return;
      clearInterval(waiting);
      offer(status);
    };
    waiting = setInterval(tryNow, 30000);
    tryNow();
  });

  return { offer };
}
