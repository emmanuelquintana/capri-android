// Efectos de la comunidad (motor v2): el que dibuja una «receta» (JSON, nunca código) alrededor de Capri.
// MISMO archivo en la web (public/), en Android (assets/) y en PC. Sin dependencias, sin eval, sin texto de red.
// La receta se valida con sanitize(): lo que sobra se ignora, lo que falta toma su valor por defecto y lo fuera de
// rango se acota. El servidor usa la MISMA lógica en src/lib/fx-spec.ts: si cambias una, cambia la otra
// (hay un script de paridad en /tmp, fuera del repo, que lo comprueba con casos límite).
//
// Unidades: 1 unidad = 1/160 del ancho del lienzo, así un efecto se ve igual en un lienzo pequeño y en uno grande.
// API:
//   sanitize(spec)                      → receta v2 limpia { v:2, layers:[...] } o null. Acepta también la v1 (sin `v`).
//   makeFx(spec)                        → { front, behind, needsSprite }. front/behind son { init, step, draw } o null.
//                                          init(w, h) → st;  step(st, dt, w, h, sprite?);  draw(g, st, w, h, sprite?)
//   sprite                              → { canvas, x, y, w, h }: el dibujo de Capri y dónde está dentro de la caja
//                                          (en píxeles del lienzo). Solo lo usan las capas afterimage (estela de fantasmas).
//   drawSample(canvas, spec, opts?)     → una imagen fija (miniatura). opts.silhouette: dibuja la silueta de prueba (true).
//   makePreview(canvas, spec, opts?)    → vista previa animada: { frame(dt), sprite }. Para el editor y el panel.
//   fakeSprite(w, h)                    → silueta de prueba de Capri (un canvas) para la vista previa.
//   checkPng(s)                         → la data: URI PNG si es válida (prefijo, base64, ≤ 8192 bytes, cabecera ≤ 64×64).

export const SHAPES = ['circle', 'star', 'heart', 'petal', 'spark', 'drop', 'square', 'ring', 'diamond', 'triangle', 'line', 'custom', 'image'];
export const AREAS = ['screen', 'capri', 'point', 'ring', 'top', 'bottom', 'left', 'right'];
export const LIMITS = {
  layers: 6, // capas por receta (las que sobren se ignoran)
  budget: 240, // suma de `max` de todas las capas de partículas
  images: 4, // imágenes por receta
  imageBytes: 8192, // PNG decodificado
  imageSide: 64, // ancho y alto máximos de una imagen
  bytes: 49152, // la receta serializada
  points: [3, 24], // vértices de una forma propia
  colors: 5,
  v1Bytes: 600, // la receta v1 (la de antes) tenía este tope
};

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const HEX = /^#[0-9a-f]{6}$/i;
const PNG_PREFIX = 'data:image/png;base64,';
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round2 = (v) => Math.round(v * 100) / 100;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v, lo, hi, d) => (fin(v) ? round2(clamp(v, lo, hi)) : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const hex = (v) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : null);
function pair(v, lo, hi, d) {
  if (!Array.isArray(v) || v.length < 2) return [...d];
  let a = num(v[0], lo, hi, d[0]), b = num(v[1], lo, hi, d[1]);
  if (a > b) [a, b] = [b, a];
  return [a, b];
}
const colorsOf = (v) => (Array.isArray(v) ? v.slice(0, LIMITS.colors).map(hex).filter((c) => c !== null) : []);

// ---------- imágenes (PNG en data: URI) ----------
/** La data: URI si es un PNG válido (prefijo, base64, ≤ 8192 bytes y cabecera IHDR de ≤ 64×64). Si no, null. */
export function checkPng(s) {
  if (typeof s !== 'string' || !s.startsWith(PNG_PREFIX)) return null;
  const b64 = s.slice(PNG_PREFIX.length);
  if (b64.length < 44 || b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return null;
  const bytes = (b64.length / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  if (bytes < 33 || bytes > LIMITS.imageBytes) return null;
  const d = [...atob(b64.slice(0, 44))].map((c) => c.charCodeAt(0)); // 33 bytes: firma + cabecera IHDR
  if (PNG_SIG.some((v, i) => d[i] !== v)) return null;
  if (String.fromCharCode(d[12], d[13], d[14], d[15]) !== 'IHDR') return null;
  const w = ((d[16] << 24) | (d[17] << 16) | (d[18] << 8) | d[19]) >>> 0;
  const h = ((d[20] << 24) | (d[21] << 16) | (d[22] << 8) | d[23]) >>> 0;
  if (w < 1 || h < 1 || w > LIMITS.imageSide || h > LIMITS.imageSide) return null;
  return s;
}

// ---------- la receta: validación ----------
function cleanPoints(p) {
  if (!Array.isArray(p)) return null;
  const out = [];
  for (const q of p.slice(0, LIMITS.points[1])) {
    if (Array.isArray(q) && q.length >= 2 && fin(q[0]) && fin(q[1])) out.push([round2(clamp(q[0], -1, 1)), round2(clamp(q[1], -1, 1))]);
  }
  return out.length >= LIMITS.points[0] ? out : null;
}

function cleanParticles(L) {
  if (!SHAPES.includes(L.shape)) return null;
  let points = null, img = null, tint = null;
  if (L.shape === 'custom') { points = cleanPoints(L.points); if (!points) return null; }
  if (L.shape === 'image') { img = checkPng(L.img); if (!img) return null; tint = hex(L.tint); }
  const colors = colorsOf(L.colors);
  if (!colors.length) return null;
  return {
    type: 'particles',
    z: pick(L.z, ['front', 'behind'], 'front'),
    blend: pick(L.blend, ['normal', 'add'], 'normal'),
    alpha: num(L.alpha, 0.1, 1, 1),
    shape: L.shape,
    points,
    img,
    tint,
    colors,
    colorEnd: hex(L.colorEnd),
    rate: num(L.rate, 1, 80, 10),
    max: Math.round(num(L.max, 4, 120, 30)),
    life: pair(L.life, 0.2, 8, [1, 2]),
    burst: Math.round(num(L.burst, 0, 40, 0)),
    area: pick(L.area, AREAS, 'screen'),
    ox: num(L.ox, 0, 1, 0.5),
    oy: num(L.oy, 0, 1, 0.5),
    radius: num(L.radius, 0, 1, 0),
    angle: num(L.angle, 0, 360, 90),
    cone: num(L.cone, 0, 360, 0),
    speed: pair(L.speed, 0, 200, [20, 40]),
    gravity: num(L.gravity, -200, 200, 0),
    drag: num(L.drag, 0, 3, 0),
    sway: num(L.sway, 0, 30, 0),
    spin: num(L.spin, -8, 8, 0),
    spinRand: bool(L.spinRand, false),
    orbit: num(L.orbit, -3, 3, 0),
    size: pair(L.size, 1, 40, [2, 4]),
    sizeEnd: num(L.sizeEnd, 0, 3, 1),
    alphaEnd: num(L.alphaEnd, 0, 1, 1),
    glow: num(L.glow, 0, 16, 0),
    trail: num(L.trail, 0, 1, 0),
    twinkle: bool(L.twinkle, false),
  };
}

function cleanAfterimage(L) {
  return {
    type: 'afterimage',
    z: pick(L.z, ['front', 'behind'], 'behind'),
    blend: pick(L.blend, ['normal', 'add'], 'normal'),
    alpha: num(L.alpha, 0.1, 1, 1),
    ghosts: Math.round(num(L.ghosts, 2, 8, 4)),
    gap: num(L.gap, 0.02, 0.3, 0.06),
    dx: num(L.dx, -80, 80, 0),
    dy: num(L.dy, -80, 80, 0),
    tint: hex(L.tint),
    fade: num(L.fade, 0, 1, 0.5),
    flicker: bool(L.flicker, false),
    scale: num(L.scale, 0.8, 1.4, 1),
  };
}

// La receta v1 (la de antes): se limpia igual que siempre y luego se convierte en una capa de partículas.
function sanitizeV1(spec) {
  const SH = ['circle', 'star', 'heart', 'petal', 'spark', 'drop', 'square', 'ring', 'diamond'];
  const DIRS = ['down', 'up', 'left', 'right', 'out', 'float', 'orbit'];
  if (!SH.includes(spec.shape)) return null;
  const colors = colorsOf(spec.colors);
  if (!colors.length) return null;
  const out = {
    shape: spec.shape,
    colors,
    count: Math.round(num(spec.count, 6, 60, 18)),
    size: pair(spec.size, 1, 10, [2, 4]),
    speed: pair(spec.speed, 0, 120, [20, 40]),
    dir: pick(spec.dir, DIRS, 'down'),
    sway: num(spec.sway, 0, 20, 0),
    spin: num(spec.spin, 0, 6, 0),
    glow: num(spec.glow, 0, 12, 0),
    alpha: num(spec.alpha, 0.3, 1, 1),
    fade: bool(spec.fade, false),
    twinkle: bool(spec.twinkle, false),
  };
  if (JSON.stringify(out).length > LIMITS.v1Bytes) return null;
  return out;
}

function fromV1(s) {
  const layer = {
    type: 'particles', z: 'front', blend: 'normal', alpha: s.alpha, shape: s.shape, points: null, img: null, tint: null,
    colors: s.colors, colorEnd: null, rate: 1, max: s.count, life: [2.5, 5], burst: 0, area: 'screen', ox: 0.5, oy: 0.5,
    radius: 0, angle: 0, cone: 360, speed: s.speed, gravity: 0, drag: 0, sway: s.sway, spin: s.spin, spinRand: true,
    orbit: 0, size: s.size, sizeEnd: 1, alphaEnd: 1, glow: s.glow, trail: 0, twinkle: s.twinkle,
  };
  layer.rate = clamp(Math.round(s.count / 3.75), 1, 80);
  switch (s.dir) {
    case 'down': Object.assign(layer, { area: 'top', angle: 90, cone: 10 }); break;
    case 'up': Object.assign(layer, { area: 'bottom', angle: 270, cone: 10 }); break;
    case 'left': Object.assign(layer, { area: 'right', angle: 180, cone: 10 }); break;
    case 'right': Object.assign(layer, { area: 'left', angle: 0, cone: 10 }); break;
    case 'out': Object.assign(layer, { area: 'point', angle: 0, cone: 360 }); break;
    case 'float': Object.assign(layer, { area: 'screen', angle: 0, cone: 360 }); break;
    case 'orbit': Object.assign(layer, { area: 'ring', radius: 0.45, orbit: 0.8, speed: [0, 0] }); break;
  }
  return layer;
}

/**
 * La receta limpia y acotada (v2), o null si no sirve (sin ninguna capa válida, o más de 49152 bytes).
 * Una receta v1 (sin `v`, con `shape`) se convierte en una capa de partículas.
 */
export function sanitize(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return null;
  let raw = null;
  if (spec.v === 2) raw = Array.isArray(spec.layers) ? spec.layers : null;
  else if (spec.v === undefined && typeof spec.shape === 'string') {
    const v1 = sanitizeV1(spec);
    raw = v1 ? [fromV1(v1)] : null;
  }
  if (!raw) return null;
  const layers = [];
  let budget = 0, images = 0;
  for (const L of raw.slice(0, LIMITS.layers)) {
    if (!L || typeof L !== 'object' || Array.isArray(L)) continue;
    let c = null;
    if (L.type === 'particles') {
      c = cleanParticles(L);
      if (c && c.shape === 'image') {
        if (images >= LIMITS.images) c = null;
        else images++;
      }
      if (c) {
        const room = LIMITS.budget - budget;
        if (room < 4) c = null;
        else {
          c.max = Math.min(c.max, room);
          budget += c.max;
        }
      }
    } else if (L.type === 'afterimage') c = cleanAfterimage(L);
    if (c) layers.push(c);
  }
  if (!layers.length) return null;
  const out = { v: 2, layers };
  if (JSON.stringify(out).length > LIMITS.bytes) return null;
  return out;
}

// ---------- lienzos y dibujo ----------
function newCanvas(w, h) {
  let c = null;
  if (typeof document !== 'undefined' && document.createElement) c = document.createElement('canvas');
  else if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(w, h);
  if (c) {
    c.width = w;
    c.height = h;
  }
  return c;
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const rnd = (a, b) => a + Math.random() * (b - a);

const IMG_CACHE = new Map();
// Una imagen de la receta: se carga una vez (data: URI ya validado). Con tinte, se pinta una copia tintada.
function imageSource(data, tint) {
  const key = `${tint || ''}|${data}`;
  if (IMG_CACHE.has(key)) return IMG_CACHE.get(key);
  const rec = { src: null };
  if (typeof Image !== 'undefined') {
    if (IMG_CACHE.size > 12) IMG_CACHE.clear();
    const im = new Image();
    im.onload = () => {
      if (!tint) { rec.src = im; return; }
      const c = newCanvas(im.naturalWidth || 1, im.naturalHeight || 1);
      if (!c) return;
      const cx = c.getContext('2d');
      cx.drawImage(im, 0, 0);
      cx.globalCompositeOperation = 'source-atop';
      cx.fillStyle = tint;
      cx.fillRect(0, 0, c.width, c.height);
      rec.src = c;
    };
    im.src = data;
    IMG_CACHE.set(key, rec);
  }
  return rec;
}

// Una pieza sobre el lienzo, en (0,0) con radio r (el color y la rotación ya están puestos).
function shapePath(g, shape, r, poly) {
  switch (shape) {
    case 'circle': g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); return;
    case 'ring': g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = Math.max(1, r * 0.35); g.stroke(); return;
    case 'line': g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.lineWidth = Math.max(1, r * 0.3); g.lineCap = 'round'; g.stroke(); return;
    case 'square': g.beginPath(); g.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6); g.fill(); return;
    case 'diamond': g.beginPath(); g.moveTo(0, -r * 1.4); g.lineTo(r * 0.8, 0); g.lineTo(0, r * 1.4); g.lineTo(-r * 0.8, 0); g.closePath(); g.fill(); return;
    case 'triangle': g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r * 1.1, r * 0.8); g.lineTo(-r * 1.1, r * 0.8); g.closePath(); g.fill(); return;
    case 'petal': g.beginPath(); g.ellipse(0, 0, r * 1.5, r * 0.8, 0, 0, TAU); g.fill(); return;
    case 'star':
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
        if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath(); g.fill(); return;
    case 'spark':
      g.beginPath();
      g.moveTo(0, -r * 1.6); g.lineTo(r * 0.35, -r * 0.35); g.lineTo(r * 1.6, 0); g.lineTo(r * 0.35, r * 0.35);
      g.lineTo(0, r * 1.6); g.lineTo(-r * 0.35, r * 0.35); g.lineTo(-r * 1.6, 0); g.lineTo(-r * 0.35, -r * 0.35);
      g.closePath(); g.fill(); return;
    case 'heart': {
      const k = r * 0.6;
      g.beginPath(); g.moveTo(0, k);
      g.bezierCurveTo(-2 * k, -0.4 * k, -0.8 * k, -1.6 * k, 0, -0.5 * k);
      g.bezierCurveTo(0.8 * k, -1.6 * k, 2 * k, -0.4 * k, 0, k);
      g.fill(); return;
    }
    case 'drop':
      g.beginPath(); g.moveTo(0, -r * 1.3);
      g.quadraticCurveTo(r * 0.9, r * 0.2, 0, r * 1.1);
      g.quadraticCurveTo(-r * 0.9, r * 0.2, 0, -r * 1.3);
      g.closePath(); g.fill(); return;
    case 'custom':
      if (!poly) return;
      g.beginPath();
      for (let j = 0; j < poly.length; j += 2) {
        const x = poly[j] * r * 1.25, y = poly[j + 1] * r * 1.25;
        if (j) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.closePath(); g.fill(); return;
  }
}

// Una partícula: se pinta con su forma, color, tamaño y rotación actuales.
function paintParticle(g, L, rs, x, y, rot, r, color, glow) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = color;
  g.strokeStyle = color;
  if (glow > 0) {
    g.shadowColor = color;
    g.shadowBlur = glow;
  }
  if (L.shape === 'image') {
    const src = rs.img.src;
    if (src) {
      const s = r * 2.2;
      g.drawImage(src, -s / 2, -s / 2, s, s);
    }
  } else shapePath(g, L.shape, r, rs.poly);
  g.restore();
}

// Interpolación de colores: 16 pasos de c0 a c1 (cadenas ya hechas, sin asignar nada por partícula).
function ramp(a, b) {
  const A = [1, 3, 5].map((i) => parseInt(a.substr(i, 2), 16)), B = [1, 3, 5].map((i) => parseInt(b.substr(i, 2), 16));
  return Array.from({ length: 16 }, (_, k) => {
    const t = k / 15;
    return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
  });
}

// ---------- capa de partículas ----------
const K = 4; // muestras de la estela (trail) por partícula
function particleRunner(L) {
  const n = L.max;
  const cols = L.colors;
  const lut = L.colorEnd ? cols.map((c) => ramp(c, L.colorEnd)) : null;
  const poly = L.shape === 'custom' ? Float32Array.from(L.points.flat()) : null;
  const rs = { poly, img: { src: null } };
  if (L.shape === 'image') rs.img = imageSource(L.img, L.tint);
  const orbitOn = L.orbit !== 0;

  const freeSlot = (st) => {
    for (let i = 0; i < n; i++) if (!st.on[i]) return i;
    return -1;
  };
  // Pone la partícula i en su sitio de salida según la zona (o dentro de la zona, al empezar).
  function spawn(st, i, w, h, age0) {
    const u = w / 160, pad = 6 * u;
    let x = 0, y = 0;
    switch (L.area) {
      case 'screen': x = rnd(0, w); y = rnd(0, h); break;
      case 'capri': x = rnd(w * 0.3, w * 0.7); y = rnd(h * 0.15, h * 0.85); break;
      case 'point': case 'ring': {
        const R = (L.radius * Math.min(w, h)) / 2, cx = L.ox * w, cy = L.oy * h, t = rnd(0, TAU);
        if (L.area === 'ring') { x = cx + Math.cos(t) * R; y = cy + Math.sin(t) * R; }
        else { const rr = R * Math.sqrt(Math.random()); x = cx + Math.cos(t) * rr; y = cy + Math.sin(t) * rr; }
        break;
      }
      case 'top': x = rnd(0, w); y = -pad; break;
      case 'bottom': x = rnd(0, w); y = h + pad; break;
      case 'left': x = -pad; y = rnd(0, h); break;
      case 'right': x = w + pad; y = rnd(0, h); break;
    }
    const ang = (L.angle + rnd(-L.cone / 2, L.cone / 2)) * DEG;
    const sp = rnd(L.speed[0], L.speed[1]) * u;
    st.on[i] = 1;
    st.vx[i] = Math.cos(ang) * sp;
    st.vy[i] = Math.sin(ang) * sp;
    st.life[i] = rnd(L.life[0], L.life[1]);
    st.age[i] = age0 ? rnd(0, st.life[i]) : 0;
    if (age0 && !orbitOn) { // una partícula ya en vuelo: avanza según su edad para no salir toda del origen
      x += st.vx[i] * st.age[i];
      y += st.vy[i] * st.age[i];
    }
    st.x[i] = x;
    st.y[i] = y;
    st.sz[i] = rnd(L.size[0], L.size[1]);
    st.an[i] = rnd(0, TAU);
    st.om[i] = L.spin * rnd(0.5, 1) * (L.spinRand && Math.random() < 0.5 ? -1 : 1);
    st.ph[i] = rnd(0, TAU);
    st.phs[i] = rnd(1.2, 2.2);
    st.tw[i] = rnd(0, TAU);
    st.tws[i] = rnd(1.5, 3.5);
    st.ci[i] = Math.floor(Math.random() * cols.length);
    for (let j = 0; j < K; j++) { st.tx[i * K + j] = x; st.ty[i * K + j] = y; }
  }

  return {
    init(w, h) {
      const st = {
        on: new Uint8Array(n), ci: new Uint8Array(n), x: new Float32Array(n), y: new Float32Array(n),
        vx: new Float32Array(n), vy: new Float32Array(n), age: new Float32Array(n), life: new Float32Array(n),
        sz: new Float32Array(n), an: new Float32Array(n), om: new Float32Array(n), ph: new Float32Array(n),
        phs: new Float32Array(n), tw: new Float32Array(n), tws: new Float32Array(n),
        tx: new Float32Array(n * K), ty: new Float32Array(n * K),
        acc: 0, tacc: 0, th: 0,
      };
      // Al empezar ya hay partículas en vuelo (las de la población en régimen) y sale la ráfaga.
      const pre = Math.min(n, Math.round(L.rate * ((L.life[0] + L.life[1]) / 2)));
      for (let i = 0; i < pre; i++) spawn(st, i, w, h, true);
      for (let b = 0; b < L.burst; b++) {
        const i = freeSlot(st);
        if (i < 0) break;
        spawn(st, i, w, h, false);
      }
      return st;
    },
    step(st, dt, w, h, k) {
      const u = w / 160;
      st.acc += L.rate * k * dt;
      while (st.acc >= 1) {
        st.acc -= 1;
        const i = freeSlot(st);
        if (i < 0) { st.acc = 0; break; }
        spawn(st, i, w, h, false);
      }
      const a = L.orbit * dt, ca = Math.cos(a), sa = Math.sin(a);
      const g = L.gravity * u * dt, kd = Math.max(0, 1 - L.drag * dt);
      const cxo = L.ox * w, cyo = L.oy * h, margin = 24 * u;
      st.tacc += dt;
      let rec = false;
      if (L.trail > 0 && st.tacc >= 0.04) { st.tacc = 0; rec = true; st.th = (st.th + 1) % K; }
      for (let i = 0; i < n; i++) {
        if (!st.on[i]) continue;
        st.age[i] += dt;
        if (st.age[i] >= st.life[i]) { st.on[i] = 0; continue; }
        st.ph[i] += st.phs[i] * dt;
        st.tw[i] += st.tws[i] * dt;
        st.an[i] += st.om[i] * dt;
        if (orbitOn) {
          const rx = st.x[i] - cxo, ry = st.y[i] - cyo, vx = st.vx[i], vy = st.vy[i];
          st.vx[i] = vx * ca - vy * sa;
          st.vy[i] = vx * sa + vy * ca;
          st.x[i] = cxo + rx * ca - ry * sa + st.vx[i] * dt;
          st.y[i] = cyo + rx * sa + ry * ca + st.vy[i] * dt;
        } else {
          st.vy[i] += g;
          st.vx[i] *= kd;
          st.vy[i] *= kd;
          st.x[i] += st.vx[i] * dt;
          st.y[i] += st.vy[i] * dt;
          if (st.x[i] < -margin || st.x[i] > w + margin || st.y[i] < -margin || st.y[i] > h + margin) { st.on[i] = 0; continue; }
        }
        if (!Number.isFinite(st.x[i]) || !Number.isFinite(st.y[i])) { st.on[i] = 0; continue; }
        if (rec) { st.tx[i * K + st.th] = st.x[i]; st.ty[i * K + st.th] = st.y[i]; }
      }
    },
    draw(g, st, w, h) {
      const u = w / 160, glow = L.glow * u;
      g.save();
      if (L.blend === 'add') g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        if (!st.on[i]) continue;
        const age = st.age[i], life = st.life[i];
        const tt = Math.min(1, age / life);
        const env = Math.min(1, age / 0.2, (life - age) / 0.2);
        if (env <= 0) continue;
        const tf = L.twinkle ? 0.35 + 0.65 * Math.abs(Math.sin(st.tw[i])) : 1;
        const al = L.alpha * env * tf * (1 + (L.alphaEnd - 1) * tt);
        if (al <= 0.004) continue;
        const r = Math.max(0.5, st.sz[i] * u * (1 + (L.sizeEnd - 1) * tt));
        const ci = st.ci[i];
        const color = lut ? lut[ci][Math.min(15, Math.floor(tt * 15))] : cols[ci];
        const sv = L.sway * u * Math.sin(st.ph[i]);
        let px = st.x[i], py = st.y[i];
        if (L.sway) { if (Math.abs(st.vx[i]) > Math.abs(st.vy[i])) py += sv; else px += sv; }
        if (L.trail > 0) {
          for (let j = 1; j < K; j++) {
            const idx = i * K + ((st.th - j + K) % K);
            g.globalAlpha = al * L.trail * (1 - j / K) * 0.6;
            paintParticle(g, L, rs, st.tx[idx], st.ty[idx], st.an[i], r, color, 0);
          }
        }
        g.globalAlpha = al;
        paintParticle(g, L, rs, px, py, st.an[i], r, color, glow);
      }
      g.restore();
    },
  };
}

// ---------- capa de fantasmas (el Sandevistan): instantáneas de Capri que se quedan detrás ----------
function afterRunner(L) {
  const N = L.ghosts;
  return {
    init() {
      return { acc: L.gap, head: 0, count: 0, snaps: new Array(N).fill(null), rx: new Float32Array(N), ry: new Float32Array(N), rw: new Float32Array(N), rh: new Float32Array(N) };
    },
    step(st, dt) {
      st.acc = Math.min(st.acc + dt, 1);
    },
    draw(g, st, w, h, sprite) {
      if (!sprite || !sprite.canvas) return;
      const u = w / 160;
      let guard = 0;
      while (st.acc >= L.gap && guard++ < 4) {
        st.acc -= L.gap;
        capture(st, sprite);
      }
      if (!st.count) return;
      g.save();
      if (L.blend === 'add') g.globalCompositeOperation = 'lighter';
      for (let i = st.count - 1; i >= 0; i--) { // el más viejo primero
        const idx = (st.head - 1 - i + N * 2) % N;
        const snap = st.snaps[idx];
        if (!snap) continue;
        const kk = i + 1;
        let A = L.alpha * (1 - L.fade * (i / N));
        if (L.flicker && Math.random() < 0.5) A *= 0.4;
        if (A <= 0.01) continue;
        const sc = Math.pow(L.scale, kk);
        const cx = st.rx[idx] + st.rw[idx] / 2 + L.dx * u * kk, cy = st.ry[idx] + st.rh[idx] / 2 + L.dy * u * kk;
        const dw = st.rw[idx] * sc, dh = st.rh[idx] * sc;
        g.globalAlpha = A;
        g.drawImage(snap.canvas, cx - dw / 2, cy - dh / 2, dw, dh);
      }
      g.restore();
    },
  };
  function capture(st, sprite) {
    const sw = Math.max(1, sprite.w), sh = Math.max(1, sprite.h);
    const sc = Math.min(1, 160 / sw), W = Math.max(1, Math.round(sw * sc)), H = Math.max(1, Math.round(sh * sc));
    const idx = st.head;
    st.head = (st.head + 1) % N;
    let snap = st.snaps[idx];
    if (!snap) {
      const c = newCanvas(W, H);
      if (!c) return;
      snap = { canvas: c };
      st.snaps[idx] = snap;
    }
    const c = snap.canvas;
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const cx = c.getContext('2d');
    cx.clearRect(0, 0, W, H);
    cx.drawImage(sprite.canvas, 0, 0, sprite.canvas.width, sprite.canvas.height, 0, 0, W, H);
    if (L.tint) {
      cx.globalCompositeOperation = 'source-atop';
      cx.fillStyle = L.tint;
      cx.fillRect(0, 0, W, H);
      cx.globalCompositeOperation = 'source-over';
    }
    st.rx[idx] = sprite.x; st.ry[idx] = sprite.y; st.rw[idx] = sw; st.rh[idx] = sh;
    st.count = Math.min(N, st.count + 1);
  }
}

// Varias capas de un mismo lado (delante o detrás) como un solo efecto. Si un paso tarda mucho, se
// reduce la emisión (límite de tiempo por fotograma: una receta pesada no tumba el vestuario).
function composite(list) {
  if (!list.length) return null;
  const runners = list.map((L) => (L.type === 'particles' ? particleRunner(L) : afterRunner(L)));
  return {
    init(w, h) {
      return { r: runners.map((r) => r.init(w, h)), k: 1, ms: 0 };
    },
    step(st, dt, w, h) {
      const t0 = now();
      dt = Math.min(dt, 0.1);
      for (let i = 0; i < runners.length; i++) runners[i].step(st.r[i], dt, w, h, st.k);
      st.ms = st.ms * 0.9 + (now() - t0) * 0.1;
      if (st.ms > 5) st.k = Math.max(0.25, st.k * 0.98);
      else if (st.ms < 2) st.k = Math.min(1, st.k * 1.01);
    },
    draw(g, st, w, h, sprite) {
      for (let i = 0; i < runners.length; i++) runners[i].draw(g, st.r[i], w, h, sprite || null);
    },
  };
}

/**
 * El efecto de la receta `spec` (se valida antes). Si no sirve, no pinta nada (front y behind son null), para que
 * la app nunca se caiga por una receta mala. needsSprite: la receta tiene capas de fantasmas (pasa `sprite`).
 */
export function makeFx(spec) {
  const s = sanitize(spec);
  if (!s) return { front: null, behind: null, needsSprite: false };
  return {
    front: composite(s.layers.filter((L) => L.z === 'front')),
    behind: composite(s.layers.filter((L) => L.z === 'behind')),
    needsSprite: s.layers.some((L) => L.type === 'afterimage'),
  };
}

/** Una silueta de prueba de Capri (un canvas) dentro de una caja w×h: para la vista previa y las miniaturas. */
export function fakeSprite(w, h) {
  const sw = Math.max(8, Math.round(w * 0.5)), sh = Math.max(8, Math.round(h * 0.84));
  const canvas = newCanvas(sw, sh);
  if (!canvas) return null;
  const g = canvas.getContext('2d');
  g.setTransform(sw / 320, 0, 0, sh / 560, 0, 0); // (el dibujo se hizo sobre un lienzo de 320×560)
  g.fillStyle = '#1f1b33';
  g.beginPath(); g.ellipse(160, 150, 104, 118, 0, 0, TAU); g.fill();
  g.fillStyle = '#2c2846';
  g.beginPath(); g.moveTo(112, 250); g.quadraticCurveTo(160, 232, 208, 250); g.lineTo(236, 500); g.quadraticCurveTo(160, 530, 84, 500); g.closePath(); g.fill();
  g.strokeStyle = '#2c2846'; g.lineWidth = 26; g.lineCap = 'round';
  g.beginPath(); g.moveTo(118, 262); g.quadraticCurveTo(92, 330, 100, 400); g.stroke();
  g.beginPath(); g.moveTo(202, 262); g.quadraticCurveTo(238, 320, 226, 370); g.stroke();
  g.fillStyle = '#3a3558';
  g.beginPath(); g.ellipse(160, 160, 62, 72, 0, 0, TAU); g.fill();
  g.fillStyle = '#2c2846';
  g.fillRect(130, 496, 20, 46); g.fillRect(170, 496, 20, 46);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas, x: Math.round((w - sw) / 2), y: Math.round(h - sh - h * 0.03), w: sw, h: sh };
}

/**
 * Vista previa animada de una receta en `canvas` (el editor y el panel): delante y detrás, con una silueta de
 * Capri (opts.silhouette, true por defecto) que se mueve de lado a lado (opts.sway, true por defecto).
 * frame(dt) avanza y pinta un fotograma. Devuelve null si el lienzo no tiene contexto 2d.
 */
export function makePreview(canvas, spec, opts = {}) {
  const g = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!g) return null;
  const w = canvas.width, h = canvas.height;
  const fx = makeFx(spec);
  const back = fx.behind ? { fx: fx.behind, st: fx.behind.init(w, h) } : null;
  const front = fx.front ? { fx: fx.front, st: fx.front.init(w, h) } : null;
  const sprite = opts.silhouette === false ? null : fakeSprite(w, h);
  let t = 0;
  return {
    sprite,
    frame(dt) {
      t += dt;
      g.clearRect(0, 0, w, h);
      if (sprite && opts.sway !== false && sprite.canvas) sprite.x = Math.round((w - sprite.w) / 2 + Math.sin(t * 0.9) * w * 0.1);
      if (back) { back.fx.step(back.st, dt, w, h, sprite); back.fx.draw(g, back.st, w, h, sprite); }
      if (sprite && sprite.canvas) g.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
      if (front) { front.fx.step(front.st, dt, w, h, sprite); front.fx.draw(g, front.st, w, h, sprite); }
    },
  };
}

/** Un dibujo fijo de la receta en `canvas` (la miniatura de una tarjeta): unos pasos dentro, para que no salga vacío. */
export function drawSample(canvas, spec, opts = {}) {
  const pv = makePreview(canvas, spec, { silhouette: opts.silhouette !== false, sway: false });
  if (!pv) return;
  for (let i = 0; i < 40; i++) pv.frame(1 / 30);
}
