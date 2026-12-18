// Your classes and your calendar (1.9.0, Agenda.kt): when her reminder goes out and she's on your
// screen, she says it herself too, in her bubble, with a little jump. The phone already got her
// notification; nothing here goes anywhere else (no AI, no network).

import { on } from './native.js';

export function agenda() {
  const dev = window.dev;
  const { panel, capri } = dev || {};
  if (!panel || !capri) return null;
  // (activities, kind 'act': phase start | focus | break | end; the end is her small congratulation)
  on('agenda:remind', ({ kind, phase, title, text } = {}) => {
    if (!title || capri.hidden || capri.stowed || capri.dormant) return; // (her notification already went out)
    capri.wake?.();
    const happy = kind === 'class' || phase === 'end';
    const anim = happy ? 'wave' : 'listen';
    if (dev.poses?.has(anim)) dev.poses.play(anim, { times: 2 });
    else capri.perform?.(happy ? 'victory' : 'alarm', capri.towardCenter?.() || 1);
    // (1.16.0) an activity's focus / break / end: her recorded phrase from the voice pack (when she has it)
    if (kind === 'act' && phase) dev.voicelines?.focus?.(phase);
    panel.say({ kind: 'info', face: happy ? 'wide' : 'look', line: `${title}\n${text || ''}`.trim(), hold: 10000 });
  });
  return {};
}
