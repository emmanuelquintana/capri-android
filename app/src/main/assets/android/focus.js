// Modo foco de tus actividades (Agenda.kt): while a focus block runs, she keeps quiet. She doesn't talk on her own
// (her thoughts, her idle lines, the news and update alerts, the notifications' phrases, the Christmas ones), but her
// reminders still come, and she still says when a block changes and when it ends (agenda.js).
// Asked once as her page starts (focus:state), then kept up to date by Agenda.kt (focus:set).

import { call, on } from './native.js';

export function focusMode() {
  let quiet = false;
  call('focus:state').then((s) => { quiet = Boolean(s?.on); }).catch(() => {});
  on('focus:set', ({ on: is } = {}) => { quiet = Boolean(is); });
  return { on: () => quiet };
}
