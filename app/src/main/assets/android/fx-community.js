// Efectos de la comunidad (1.15.0): el motor que dibuja una «receta» (JSON, nunca código) alrededor de Capri.
// MISMO archivo en la web (public/), en Android (assets/android/) y en PC. Sin dependencias, sin eval, sin texto.
// Cada receta se valida con sanitize(): lo que sobre se ignora, lo que falte toma su valor por defecto y lo que
// esté fuera de rango se acota. El servidor usa la MISMA lógica en src/lib/fx-spec.ts: si cambias una, cambia la otra.
// makeFx(spec) devuelve { init(w, h), step(st, dt, w, h), draw(g, st, w, h) }, la misma forma que cada FX de
// wardrobe-fx.js. Las medidas de la receta son «unidades de lienzo»: 1 unidad = 1/160 del ancho del lienzo, así
// el efecto se ve igual en un lienzo pequeño (la app) que en uno grande (el editor).

export const SHAPES = ['circle', 'star', 'heart', 'petal', 'spark', 'drop', 'square', 'ring', 'diamond'];
export const DIRS = ['down', 'up', 'left', 'right', 'out', 'float', 'orbit'];
export const LIMITS = {
  count: [6, 60],
  size: [1, 10],
  speed: [0, 120],
  sway: [0, 20],
  spin: [0, 6],
  glow: [0, 12],
  alpha: [0.3, 1],
  colors: 5,
  bytes: 600,
};
const HEX = /^#[0-9a-f]{6}$/i;
const UNIT = 160; // el ancho de referencia del lienzo (ver arriba)

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round2 = (v) => Math.round(v * 100) / 100;
const num = (v, lo, hi, d) => (typeof v !== 'number' || !Number.isFinite(v) ? d : round2(clamp(v, lo, hi)));
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
function pair(v, lo, hi, d) {
  if (!Array.isArray(v) || v.length < 2) return [...d];
  let a = num(v[0], lo, hi, d[0]), b = num(v[1], lo, hi, d[1]);
  if (a > b) [a, b] = [b, a];
  return [a, b];
}

/**
 * La receta limpia y acotada (en el orden fijo de siempre, para que su huella no cambie), o null si no sirve
 * (sin forma válida o sin ningún color válido, o si ocupa más de 600 bytes).
 */
export function sanitize(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return null;
  if (!SHAPES.includes(spec.shape)) return null;
  const colors = (Array.isArray(spec.colors) ? spec.colors.slice(0, LIMITS.colors) : [])
    .filter((c) => typeof c === 'string' && HEX.test(c))
    .map((c) => c.toLowerCase());
  if (!colors.length) return null;
  const out = {
    shape: spec.shape,
    colors,
    count: Math.round(num(spec.count, LIMITS.count[0], LIMITS.count[1], 18)),
    size: pair(spec.size, LIMITS.size[0], LIMITS.size[1], [2, 4]),
    speed: pair(spec.speed, LIMITS.speed[0], LIMITS.speed[1], [20, 40]),
    dir: DIRS.includes(spec.dir) ? spec.dir : 'down',
    sway: num(spec.sway, LIMITS.sway[0], LIMITS.sway[1], 0),
    spin: num(spec.spin, LIMITS.spin[0], LIMITS.spin[1], 0),
    glow: num(spec.glow, LIMITS.glow[0], LIMITS.glow[1], 0),
    alpha: num(spec.alpha, LIMITS.alpha[0], LIMITS.alpha[1], 1),
    fade: bool(spec.fade, false),
    twinkle: bool(spec.twinkle, false),
  };
  if (JSON.stringify(out).length > LIMITS.bytes) return null;
  return out;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const TAU = Math.PI * 2;

// Pone una partícula en su sitio de salida según la dirección (o en cualquier lugar, al empezar).
function place(p, s, w, h, first) {
  const u = w / UNIT, pad = 6 * u;
  p.age = 0;
  p.life = rnd(2.5, 5);
  if (first) p.age = rnd(0, p.life);
  switch (s.dir) {
    case 'down': p.x = rnd(0, w); p.y = first ? rnd(0, h) : -pad; break;
    case 'up': p.x = rnd(0, w); p.y = first ? rnd(0, h) : h + pad; break;
    case 'left': p.y = rnd(0, h); p.x = first ? rnd(0, w) : w + pad; break;
    case 'right': p.y = rnd(0, h); p.x = first ? rnd(0, w) : -pad; break;
    case 'out': p.ang = rnd(0, TAU); p.d = first ? rnd(0, Math.hypot(w, h) / 2) : 0; break;
    case 'float': p.x = rnd(0, w); p.y = rnd(0, h); p.vx = rnd(-1, 1); p.vy = rnd(-1, 1); break;
    case 'orbit': p.a = rnd(0, TAU); p.rk = rnd(0.45, 1); p.rky = rnd(0.45, 1); break;
  }
}

/** Una pieza sobre el lienzo: forma `shape` centrada en (0,0) con radio r. Devuelve true si es un trazo. */
function paint(g, shape, r) {
  g.beginPath();
  switch (shape) {
    case 'circle': g.arc(0, 0, r, 0, TAU); break;
    case 'ring': g.arc(0, 0, r, 0, TAU); g.lineWidth = Math.max(1, r * 0.35); g.stroke(); return;
    case 'square': g.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6); break;
    case 'diamond': g.moveTo(0, -r * 1.4); g.lineTo(r * 0.8, 0); g.lineTo(0, r * 1.4); g.lineTo(-r * 0.8, 0); g.closePath(); break;
    case 'petal': g.ellipse(0, 0, r * 1.5, r * 0.8, 0, 0, TAU); break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
        i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
      break;
    case 'spark':
      g.moveTo(0, -r * 1.6); g.lineTo(r * 0.35, -r * 0.35); g.lineTo(r * 1.6, 0); g.lineTo(r * 0.35, r * 0.35);
      g.lineTo(0, r * 1.6); g.lineTo(-r * 0.35, r * 0.35); g.lineTo(-r * 1.6, 0); g.lineTo(-r * 0.35, -r * 0.35);
      g.closePath();
      break;
    case 'heart': {
      const k = r * 0.6;
      g.moveTo(0, k);
      g.bezierCurveTo(-2 * k, -0.4 * k, -0.8 * k, -1.6 * k, 0, -0.5 * k);
      g.bezierCurveTo(0.8 * k, -1.6 * k, 2 * k, -0.4 * k, 0, k);
      break;
    }
    case 'drop':
      // (una gota: el círculo de abajo y la punta, cada uno con su relleno)
      g.arc(0, r * 0.3, r * 0.8, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r * 0.7, r * 0.2); g.lineTo(-r * 0.7, r * 0.2); g.closePath();
      break;
  }
  g.fill();
}

/**
 * El efecto de la receta `spec` (se valida antes). Si la receta no sirve, devuelve un efecto vacío (no pinta nada),
 * para que la app nunca se caiga por una receta mala.
 */
export function makeFx(spec) {
  const s = sanitize(spec);
  if (!s) return { init: () => ({ p: [] }), step() {}, draw() {} };
  const cx = (w) => w / 2;
  return {
    init(w, h) {
      const n = s.count;
      const p = Array.from({ length: n }, () => ({
        size: rnd(s.size[0], s.size[1]),
        c: pick(s.colors),
        v: rnd(s.speed[0], s.speed[1]),
        ph: rnd(0, TAU), phs: rnd(1.2, 2.2),
        sp: rnd(0, TAU), spd: s.spin * rnd(0.5, 1) * (Math.random() < 0.5 ? -1 : 1),
        tw: rnd(0, TAU), tws: rnd(1.5, 3.5),
        f: 1, tf: 1, px: 0, py: 0,
      }));
      for (const q of p) place(q, s, w, h, true);
      return { p, w, h };
    },
    step(st, dt, w, h) {
      dt = Math.min(dt, 0.1);
      const u = w / UNIT;
      for (const p of st.p) {
        p.ph += p.phs * dt;
        p.sp += p.spd * dt;
        p.tw += p.tws * dt;
        if (s.fade) {
          p.age += dt;
          if (p.age >= p.life) place(p, s, w, h, false);
          p.f = Math.max(0, Math.min(1, p.age / 0.6, (p.life - p.age) / 0.6));
        } else p.f = 1;
        p.tf = s.twinkle ? 0.35 + 0.65 * Math.abs(Math.sin(p.tw)) : 1;
        const v = p.v * u, pad = 6 * u, sway = s.sway * u * Math.sin(p.ph);
        switch (s.dir) {
          case 'down':
            p.y += v * dt;
            if (p.y > h + pad) place(p, s, w, h, false);
            p.px = p.x + sway; p.py = p.y;
            break;
          case 'up':
            p.y -= v * dt;
            if (p.y < -pad) place(p, s, w, h, false);
            p.px = p.x + sway; p.py = p.y;
            break;
          case 'left':
            p.x -= v * dt;
            if (p.x < -pad) place(p, s, w, h, false);
            p.px = p.x; p.py = p.y + sway;
            break;
          case 'right':
            p.x += v * dt;
            if (p.x > w + pad) place(p, s, w, h, false);
            p.px = p.x; p.py = p.y + sway;
            break;
          case 'out':
            p.d += v * dt;
            if (p.d > Math.hypot(w, h) / 2 + pad) place(p, s, w, h, false);
            p.px = cx(w) + Math.cos(p.ang) * p.d; p.py = h / 2 + Math.sin(p.ang) * p.d;
            break;
          case 'float':
            p.x += p.vx * v * dt; p.y += p.vy * v * dt;
            if (p.x < -pad) p.x = w + pad; else if (p.x > w + pad) p.x = -pad;
            if (p.y < -pad) p.y = h + pad; else if (p.y > h + pad) p.y = -pad;
            p.px = p.x + sway; p.py = p.y;
            break;
          case 'orbit': {
            const rx = (p.rk * w) / 2, ry = (p.rky * h) / 2;
            p.a += (v / Math.max(8, rx)) * dt;
            p.px = cx(w) + Math.cos(p.a) * rx; p.py = h / 2 + Math.sin(p.a) * ry;
            break;
          }
        }
      }
    },
    draw(g, st, w, h) {
      const u = w / UNIT;
      for (const p of st.p) {
        g.globalAlpha = s.alpha * p.f * p.tf;
        g.fillStyle = p.c;
        g.strokeStyle = p.c;
        g.shadowColor = p.c;
        g.shadowBlur = s.glow * u;
        g.save();
        g.translate(p.px, p.py);
        g.rotate(p.sp);
        paint(g, s.shape, Math.max(0.5, p.size * u));
        g.restore();
      }
      g.globalAlpha = 1;
      g.shadowBlur = 0;
    },
  };
}

/** Un dibujo fijo de la receta en `canvas` (la miniatura de una tarjeta): unos pasos dentro, para que no salga vacío. */
export function drawSample(canvas, spec) {
  const g = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!g) return;
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  const fx = makeFx(spec);
  const st = fx.init(w, h);
  for (let i = 0; i < 12; i++) fx.step(st, 0.09, w, h);
  g.save();
  fx.draw(g, st, w, h);
  g.restore();
}
