// Agenda de Capri (1.17.0): el recordatorio de cada evento propio con hora (reminders.js, con el campo `ev` = id del evento).
// Puro (sin pantalla ni puente): lo prueba tools/tests/calendar.test.mjs. calendar.js lo usa para mantener los recordatorios al día.
//   LEAD_MS                              30 min antes del evento
//   clockOf(lang, locale, ms)            «5:00 p. m.»
//   reminderFor(ev, now, lang, locale)   { at, text } | null (null si el evento ya pasó o es de día entero)
//   linkStep({ ev, linked, seen, now, lang, locale }) → { act: 'none'|'add'|'edit'|'remove', id?, at?, text? }
//   findLinked(list, evId)               el recordatorio ligado a ese evento (sin los de temporizador)
//   fromDevice(raw, from, to)            el calendario del teléfono, solo lectura → eventos con id «dev:N» (máx. 60)
//   snapshotOf(list)                     { at, text, ev } de cada recordatorio (la página «Mi agenda» lo lee de localStorage)

export const LEAD_MS = 30 * 60 * 1000;
const DEF_MS = 60 * 60 * 1000;
const LOCALE = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

/** La hora de un instante, como se dice en el idioma: «5:00 p. m.». */
export function clockOf(lang, locale, ms) {
  const loc = locale || LOCALE[lang] || 'en-US';
  try {
    return new Intl.DateTimeFormat(loc, { hour: 'numeric', minute: '2-digit' }).format(ms);
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(ms);
  }
}

/** Cuándo suena el recordatorio de `ev` y su texto. 30 min antes; si ya pasó ese momento, a la hora del evento. */
export function reminderFor(ev, now = Date.now(), lang = 'es', locale = '') {
  if (!ev || ev.allDay || !(ev.at > now)) return null;
  const lead = ev.at - LEAD_MS;
  const at = lead > now ? lead : ev.at;
  return { at, text: `${ev.title} · ${clockOf(lang, locale, ev.at)}` };
}

/**
 * Qué hacer con el recordatorio de un evento. `seen` es la clave con la que se le puso el último (su inicio y su texto):
 * si no cambió, no se toca (así no se mueve uno que ya sonó, aunque la hora de aviso pase), y si la persona lo cerró con
 * «ya lo hice», no vuelve. Sin registro (p. ej. al arrancar), uno con el mismo texto se queda. `key` hay que guardarla.
 */
export function linkStep({ ev, linked = null, seen = '', now = Date.now(), lang = 'es', locale = '' } = {}) {
  const want = reminderFor(ev, now, lang, locale);
  if (!want) return linked ? { act: 'remove', id: linked.id } : { act: 'none', key: '' };
  const key = `${ev.at}|${want.text}`;
  if (seen === key) return { act: 'none', key };
  if (!seen && linked && linked.text === want.text) return { act: 'none', key };
  if (linked) return { act: 'edit', id: linked.id, at: want.at, text: want.text, key };
  return { act: 'add', at: want.at, text: want.text, key };
}

/** El recordatorio ligado a un evento (los de temporizador no cuentan). */
export function findLinked(list, evId) {
  return (Array.isArray(list) ? list : []).find((r) => r && r.ev === evId && !r.timer) || null;
}

/** Lo que dice el calendario del teléfono entre from y to → eventos con id «dev:N». Sin fechas válidas, se quitan. */
export function fromDevice(raw, from, to) {
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const at = Number(e.at);
    if (!Number.isFinite(at)) continue;
    const allDay = e.allDay === true;
    const end0 = Number(e.end);
    const end = Number.isFinite(end0) && end0 > at ? end0 : at + DEF_MS;
    if (!(at < to && end > from)) continue;
    out.push({ id: `dev:${out.length}`, title: String(e.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || '…', at, end, allDay, src: 'device' });
    if (out.length >= 60) break;
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Los recordatorios que la página lee: sin temporizadores. */
export function snapshotOf(list) {
  return (Array.isArray(list) ? list : [])
    .filter((r) => r && !r.timer && Number.isFinite(r.at))
    .map((r) => ({ at: r.at, text: String(r.text ?? ''), ev: r.ev || null }));
}
