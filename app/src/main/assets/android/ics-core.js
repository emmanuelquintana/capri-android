// Importar un calendario .ics (Google, Outlook, Apple) a la agenda propia (1.17). Puro: sin pantalla, sin red y sin cuenta;
// lo prueban los tests de Node (tools/tests/ics-core.test.mjs). El archivo lo abre agenda.js; aquí solo se lee el texto.
//   parseIcs(text, { from, to, max }) → [{ title, at, end, allDay }] ordenados, solo los que tocan [from, to).
// Lo que entiende: líneas dobladas, escapes (\n \, \; \\), DTSTART/DTEND/DURATION en UTC (Z), hora local (flotante),
// ;TZID= (si es un nombre IANA válido; si no, hora local), VALUE=DATE (todo el día, DTEND exclusivo),
// RRULE DAILY/WEEKLY/MONTHLY/YEARLY con INTERVAL, COUNT, UNTIL y BYDAY (solo WEEKLY), y EXDATE.
// Lo que no: VTIMEZONE (se usa el nombre IANA), alarmas (se ignoran), RECURRENCE-ID (esas excepciones se saltan)
// y las reglas raras (BYMONTHDAY, BYSETPOS…): se tratan como si no estuvieran.
// Nunca lanza: con basura devuelve [].

const MAX_TEXT = 2 * 1024 * 1024; // más de 2 MB de texto no se lee
const MAX_EVENTS = 400;           // tope por defecto de eventos que se devuelven
const MAX_OCCURRENCES = 20000;    // iteraciones por evento con RRULE (corta reglas sin fin)
const MAX_TOTAL = 5000;           // tope de ocurrencias que se juntan en total
const DAY = 864e5;
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// ---------- zonas horarias (Intl) ----------

const fmtCache = new Map();
function partsFmt(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return fmtCache.get(tz);
}
const validTz = (tz) => {
  try { partsFmt(tz); return true; } catch { return false; }
};

// Desfase de la zona `tz` en el instante `ms` (ms de «pared» menos ms reales).
function tzOffset(ms, tz) {
  const p = {};
  for (const x of partsFmt(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

// Hora de pared en `tz` → ms reales (dos pasadas para cruzar el cambio de horario).
function tzAbs(y, mo, d, h, mi, s, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const t = guess - tzOffset(guess, tz);
  return guess - tzOffset(t, tz);
}

// Hora de pared (y, mo, d, h, mi, s) en la zona `zone` → ms.
function absOf(w) {
  const { y, mo, d, h, mi, s, zone } = w;
  if (zone.kind === 'utc') return Date.UTC(y, mo - 1, d, h, mi, s);
  if (zone.kind === 'tz') return tzAbs(y, mo, d, h, mi, s, zone.tz);
  return new Date(y, mo - 1, d, h, mi, s).getTime();
}

// ---------- fechas de calendario ----------

const dayNum = (w) => Date.UTC(w.y, w.mo - 1, w.d) / DAY;
const fromDayNum = (n) => {
  const t = new Date(n * DAY);
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const addDays = (w, n) => fromDayNum(dayNum(w) + n);
const weekdayOf = (w) => new Date(Date.UTC(w.y, w.mo - 1, w.d)).getUTCDay();
const daysIn = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
const validDate = (y, mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo);

// ---------- líneas ----------

// Une las líneas dobladas (la continuación empieza por espacio o tabulador).
function unfold(text) {
  const out = [];
  for (const l of text.split(/\r\n|\n|\r/)) {
    if ((l[0] === ' ' || l[0] === '\t') && out.length) out[out.length - 1] += l.slice(1);
    else out.push(l);
  }
  return out;
}

// «NOMBRE;PARAM=V:valor» → { name, params, value }. Los dos puntos dentro de comillas no cuentan.
function splitProp(line) {
  let inQ = false;
  let i = 0;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ':' && !inQ) break;
  }
  if (i >= line.length) return null;
  const parts = line.slice(0, i).split(';');
  const name = parts[0].trim().toUpperCase();
  if (!name) return null;
  const params = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).trim().toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name, params, value: line.slice(i + 1) };
}

// Escapes de texto: \n (salto), \, \; \\.
const unesc = (s) => String(s).replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c))
  .replace(/\s+/g, ' ').trim();

// Los VEVENT de primer nivel; lo que hay dentro de un VALARM (u otro componente) no cuenta.
function vevents(text) {
  const out = [];
  let cur = null;
  let depth = 0;
  for (const line of unfold(text)) {
    const prop = splitProp(line);
    if (!prop) continue;
    const { name, params, value } = prop;
    const v = value.trim().toUpperCase();
    if (name === 'BEGIN') {
      if (cur) depth++;
      else if (v === 'VEVENT') { cur = { props: [] }; depth = 0; }
    } else if (name === 'END') {
      if (!cur) continue;
      if (v === 'VEVENT') { out.push(cur); cur = null; depth = 0; }
      else if (depth > 0) depth--;
    } else if (cur && depth === 0) {
      cur.props.push({ name, params, value });
    }
  }
  return out;
}

// ---------- fechas del .ics ----------

const DT_RE = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i;

// «20261222», «20261222T100000», «20261222T100000Z» → { y, mo, d, h, mi, s, zone, allDay } o null.
function parseWhen(value, params = {}) {
  const m = DT_RE.exec(String(value).trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const timed = m[4] !== undefined;
  const h = timed ? +m[4] : 0, mi = timed ? +m[5] : 0, s = timed && m[6] ? +m[6] : 0;
  if (!validDate(y, mo, d) || h > 23 || mi > 59 || s > 60) return null;
  const allDay = !timed || String(params.VALUE || '').toUpperCase() === 'DATE';
  let zone;
  if (allDay) zone = { kind: 'local' };
  else if (m[7]) zone = { kind: 'utc' };
  else if (params.TZID && validTz(params.TZID)) zone = { kind: 'tz', tz: params.TZID };
  else zone = { kind: 'local' };
  return { y, mo, d, h: allDay ? 0 : h, mi: allDay ? 0 : mi, s: allDay ? 0 : Math.min(s, 59), zone, allDay };
}

// «PT1H30M», «P1D», «P1W», «-PT15M» → ms (0 si no entiende).
function durationMs(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(v).trim());
  if (!m) return 0;
  const n = (x) => (x ? +x : 0);
  const ms = (n(m[2]) * 7 + n(m[3])) * DAY + n(m[4]) * 3600e3 + n(m[5]) * 60e3 + n(m[6]) * 1000;
  return m[1] === '-' ? -ms : ms;
}

// RRULE → { freq, interval, count, until, days } o null si no es una regla que sepamos leer.
function parseRule(value) {
  const kv = {};
  for (const part of String(value).split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) kv[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim().toUpperCase();
  }
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(kv.FREQ)) return null;
  const interval = /^\d+$/.test(kv.INTERVAL || '') && +kv.INTERVAL >= 1 ? +kv.INTERVAL : 1;
  const count = /^\d+$/.test(kv.COUNT || '') && +kv.COUNT >= 1 ? +kv.COUNT : null;
  const until = kv.UNTIL ? parseWhen(kv.UNTIL, {}) : null;
  // BYDAY solo en semanal: días de la semana en orden lunes = 0 … domingo = 6 (así se recorre cada semana)
  let days = null;
  if (kv.FREQ === 'WEEKLY' && kv.BYDAY) {
    const set = new Set();
    for (const tok of kv.BYDAY.split(',')) {
      const code = tok.trim().slice(-2);
      if (code in WD) set.add((WD[code] + 6) % 7);
    }
    if (set.size) days = [...set].sort((a, b) => a - b);
  }
  return { freq: kv.FREQ, interval, count, until, days };
}

// Fechas candidatas (sin hora), en orden, desde la de inicio. Puede seguir sin fin: el que llama corta.
function* candidates(rule, s) {
  const k = rule.interval;
  if (rule.freq === 'DAILY') {
    for (let i = 0; ; i++) yield addDays(s, i * k);
  } else if (rule.freq === 'WEEKLY') {
    const mon = addDays(s, -((weekdayOf(s) + 6) % 7));
    const offs = rule.days || [(weekdayOf(s) + 6) % 7];
    for (let w = 0; ; w++) {
      for (const off of offs) {
        const dt = addDays(mon, w * 7 * k + off);
        if (dayNum(dt) >= dayNum(s)) yield dt;
      }
    }
  } else if (rule.freq === 'MONTHLY') {
    for (let i = 0; ; i++) {
      const idx = (s.mo - 1) + i * k;
      const y = s.y + Math.floor(idx / 12), mo = (idx % 12) + 1;
      if (s.d <= daysIn(y, mo)) yield { y, mo, d: s.d };
    }
  } else {
    for (let i = 0; ; i++) {
      const y = s.y + i * k;
      if (s.d <= daysIn(y, s.mo)) yield { y, mo: s.mo, d: s.d };
    }
  }
}

// ---------- eventos ----------

const overlaps = (a, b, from, to) => a < to && (b > from || (b === a && a >= from));

// Los datos de un VEVENT sin repetir: título, inicio, duración (ms, o días si es de todo el día) y reglas.
function baseOf(comp) {
  const get = (name) => comp.props.find((p) => p.name === name);
  const dts = get('DTSTART');
  if (!dts) return null;
  const start = parseWhen(dts.value, dts.params);
  if (!start) return null;
  const status = get('STATUS');
  if (status && status.value.trim().toUpperCase() === 'CANCELLED') return null;
  if (get('RECURRENCE-ID')) return null; // excepción de una serie: se salta, no rompe nada

  const dte = get('DTEND');
  const dur = get('DURATION');
  let spanMs = 0;
  let spanDays = 1;
  const end = dte ? parseWhen(dte.value, dte.params) : null;
  if (end && start.allDay) spanDays = Math.max(1, dayNum(end) - dayNum(start));
  else if (end) spanMs = Math.max(0, absOf(end) - absOf(start));
  else if (dur) {
    const ms = Math.max(0, durationMs(dur.value));
    spanMs = ms;
    spanDays = Math.max(1, Math.round(ms / DAY));
  } else if (start.allDay) spanDays = 1;

  const exdates = new Set();
  for (const p of comp.props) {
    if (p.name !== 'EXDATE') continue;
    for (const v of p.value.split(',')) {
      const w = parseWhen(v, p.params);
      if (!w) continue;
      if (w.allDay) exdates.add(`D:${w.y}-${w.mo}-${w.d}`);
      else {
        exdates.add(`T:${absOf(w)}`);
        if (start.allDay) exdates.add(`D:${w.y}-${w.mo}-${w.d}`);
      }
    }
  }
  const rp = get('RRULE');
  const rule = rp ? parseRule(rp.value) : null;
  const sum = get('SUMMARY');
  return {
    title: sum ? unesc(sum.value) : '', start, spanMs, spanDays, exdates, rule,
  };
}

// Las ocurrencias de un evento que tocan [from, to), en orden.
function occurrences(ev, from, to) {
  const { start, rule } = ev;
  const out = [];
  const make = (w) => {
    const at = absOf({ ...w, h: start.h, mi: start.mi, s: start.s, zone: start.zone });
    const end = start.allDay
      ? absOf({ ...addDays(w, ev.spanDays), h: 0, mi: 0, s: 0, zone: { kind: 'local' } })
      : at + ev.spanMs;
    return { at, end };
  };
  const dayKey = (w) => `D:${w.y}-${w.mo}-${w.d}`;
  const keep = (w, at, end) => {
    if (ev.exdates.has(dayKey(w)) || ev.exdates.has(`T:${at}`)) return;
    if (overlaps(at, end, from, to)) out.push({ title: ev.title, at, end, allDay: start.allDay });
  };

  if (!rule) {
    const w = { y: start.y, mo: start.mo, d: start.d };
    const { at, end } = make(w);
    if (at < to) keep(w, at, end);
    return out;
  }

  let untilAbs = null;
  let untilExcl = false;
  if (rule.until) {
    const u = rule.until;
    if (start.allDay || u.allDay) {
      untilAbs = absOf({ ...addDays(u, 1), h: 0, mi: 0, s: 0, zone: { kind: 'local' } });
      untilExcl = true;
    } else untilAbs = absOf(u);
  }
  let n = 0;
  let iter = 0;
  for (const w of candidates(rule, start)) {
    if (++iter > MAX_OCCURRENCES) break;
    n++;
    if (rule.count && n > rule.count) break;
    const { at, end } = make(w);
    if (untilAbs !== null && (untilExcl ? at >= untilAbs : at > untilAbs)) break;
    if (at >= to) break;
    keep(w, at, end);
    if (out.length >= MAX_TOTAL) break;
  }
  return out;
}

/**
 * Lee un .ics y devuelve los eventos (y las repeticiones) que tocan [from, to), ordenados por inicio.
 * Más de 2 MB de texto o cualquier error: []. Como mucho `max` eventos.
 */
export function parseIcs(text, { from = Date.now(), to, max = MAX_EVENTS } = {}) {
  try {
    if (typeof text !== 'string' || !text || text.length > MAX_TEXT) return [];
    from = Number.isFinite(Number(from)) ? Number(from) : Date.now();
    to = Number.isFinite(Number(to)) ? Number(to) : from + 120 * DAY;
    max = Number.isFinite(Number(max)) && Number(max) > 0 ? Math.floor(Number(max)) : MAX_EVENTS;
    if (to <= from) return [];
    const out = [];
    for (const comp of vevents(text)) {
      const ev = baseOf(comp);
      if (!ev) continue;
      out.push(...occurrences(ev, from, to));
      if (out.length >= MAX_TOTAL) break;
    }
    out.sort((a, b) => a.at - b.at || a.end - b.end || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
    return out.slice(0, max);
  } catch {
    return [];
  }
}
