// Effects around her (1.13.0, Emma: «añade nuevos efectos»): snow, Christmas lights, stars, hearts, petals,
// Matrix code, glitch. Drawn on a small canvas that sits on top of her sprite inside her own box (so it
// moves, turns and shrinks with her), 20 frames a second, and not at all while the page is hidden, her battery
// saver is on or the phone asks for less motion. The same drawing paints the little picture on each tile
// of her wardrobe (drawSample).

import { makeFx, sanitize } from './fx-community.js';

const COLORS = ['#ff1744', '#08f467', '#00e5ff', '#ffc21a', '#8a3cff'];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// each effect: init(w, h) → state; step(st, dt, w, h) moves it; draw(g, st, w, h) paints it.
// w × h is the box around her (her picture sits in the middle: about 62% wide, 86% tall).
const FX = {
  snow: {
    init: (w, h) => ({ p: Array.from({ length: 26 }, () => ({ x: rnd(0, w), y: rnd(0, h), r: rnd(1, 2.8), v: rnd(14, 34), s: rnd(0, 6.28) })) }),
    step(st, dt, w, h) {
      for (const f of st.p) {
        f.y += f.v * dt;
        f.s += dt * 1.4;
        f.x += Math.sin(f.s) * 10 * dt;
        if (f.y > h + 4) { f.y = -4; f.x = rnd(0, w); }
      }
    },
    draw(g, st) {
      g.fillStyle = '#ffffff';
      g.shadowColor = '#bfe9ff';
      g.shadowBlur = 4;
      for (const f of st.p) { g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.2832); g.fill(); }
    },
  },
  lights: {
    // a string of Christmas bulbs hung around her, blinking in turns
    init: (w, h) => ({ t: 0, w, h }),
    step(st, dt) { st.t += dt; },
    draw(g, st, w, h) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = i / (n - 1);
        // two strings: one around her head and shoulders, one down each side
        const x = w * (0.16 + a * 0.68);
        const y = h * (0.1 + Math.sin(a * Math.PI) * 0.06 + (i % 2) * 0.012);
        const on = (Math.floor(st.t * 2.4) + i) % 3 !== 0;
        g.fillStyle = on ? COLORS[i % COLORS.length] : '#2a2a38';
        g.shadowColor = on ? COLORS[i % COLORS.length] : 'transparent';
        g.shadowBlur = on ? 8 : 0;
        g.beginPath();
        g.ellipse(x, y, 2.6, 3.4, 0, 0, 6.2832);
        g.fill();
      }
      g.shadowBlur = 0;
      g.strokeStyle = '#1a1024';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = i / (n - 1);
        const x = w * (0.16 + a * 0.68);
        const y = h * (0.1 + Math.sin(a * Math.PI) * 0.06) - 2;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      // and two hanging bulbs on each side
      for (const [fx, c] of [[0.14, '#ff1744'], [0.22, '#ffc21a'], [0.86, '#08f467'], [0.78, '#00e5ff']]) {
        const on = (Math.floor(st.t * 2.4) + Math.round(fx * 10)) % 2 === 0;
        g.fillStyle = on ? c : '#2a2a38';
        g.shadowColor = on ? c : 'transparent';
        g.shadowBlur = on ? 8 : 0;
        g.beginPath();
        g.ellipse(w * fx, h * (0.3 + (fx % 0.1) * 2), 2.6, 3.4, 0, 0, 6.2832);
        g.fill();
      }
      g.shadowBlur = 0;
    },
  },
  stars: {
    init: (w, h) => ({ p: Array.from({ length: 16 }, () => ({ x: rnd(0, w), y: rnd(0, h), r: rnd(2, 5), t: rnd(0, 6.28), v: rnd(1.5, 3.5), c: pick(['#fff36a', '#ffffff', '#00e5ff', '#ff8fb8']) })) }),
    step(st, dt) { for (const s of st.p) s.t += dt * s.v; },
    draw(g, st) {
      for (const s of st.p) {
        const k = 0.35 + 0.65 * Math.abs(Math.sin(s.t));
        const r = s.r * k;
        g.fillStyle = s.c;
        g.shadowColor = s.c;
        g.shadowBlur = 6;
        g.beginPath();
        g.moveTo(s.x, s.y - r * 1.8); g.lineTo(s.x + r * 0.4, s.y - r * 0.4);
        g.lineTo(s.x + r * 1.8, s.y); g.lineTo(s.x + r * 0.4, s.y + r * 0.4);
        g.lineTo(s.x, s.y + r * 1.8); g.lineTo(s.x - r * 0.4, s.y + r * 0.4);
        g.lineTo(s.x - r * 1.8, s.y); g.lineTo(s.x - r * 0.4, s.y - r * 0.4);
        g.closePath();
        g.fill();
      }
    },
  },
  hearts: {
    init: (w, h) => ({ p: Array.from({ length: 10 }, () => ({ x: rnd(w * 0.1, w * 0.9), y: rnd(0, h), r: rnd(3, 6), v: rnd(14, 30), s: rnd(0, 6.28) })) }),
    step(st, dt, w, h) {
      for (const f of st.p) {
        f.y -= f.v * dt;
        f.s += dt * 2;
        f.x += Math.sin(f.s) * 8 * dt;
        if (f.y < -8) { f.y = h + 6; f.x = rnd(w * 0.1, w * 0.9); }
      }
    },
    draw(g, st, w, h) {
      for (const f of st.p) {
        g.globalAlpha = Math.max(0, Math.min(1, f.y / (h * 0.25), (h - f.y) / 20));
        g.fillStyle = '#ff4d8d';
        g.shadowColor = '#ff1744';
        g.shadowBlur = 6;
        const r = f.r;
        g.beginPath();
        g.moveTo(f.x, f.y + r);
        g.bezierCurveTo(f.x - r * 2, f.y - r * 0.4, f.x - r * 0.8, f.y - r * 1.6, f.x, f.y - r * 0.5);
        g.bezierCurveTo(f.x + r * 0.8, f.y - r * 1.6, f.x + r * 2, f.y - r * 0.4, f.x, f.y + r);
        g.fill();
      }
      g.globalAlpha = 1;
    },
  },
  petals: {
    init: (w, h) => ({ p: Array.from({ length: 18 }, () => ({ x: rnd(0, w), y: rnd(0, h), r: rnd(2, 4), v: rnd(12, 26), s: rnd(0, 6.28), a: rnd(0, 6.28) })) }),
    step(st, dt, w, h) {
      for (const f of st.p) {
        f.y += f.v * dt;
        f.s += dt * 1.8;
        f.a += dt * 2;
        f.x += Math.sin(f.s) * 14 * dt + 6 * dt;
        if (f.y > h + 4 || f.x > w + 6) { f.y = -4; f.x = rnd(-10, w); }
      }
    },
    draw(g, st) {
      g.fillStyle = '#ffb3d1';
      g.shadowColor = '#ff6fa8';
      g.shadowBlur = 3;
      for (const f of st.p) {
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.a);
        g.beginPath();
        g.ellipse(0, 0, f.r * 1.5, f.r * 0.8, 0, 0, 6.2832);
        g.fill();
        g.restore();
      }
    },
  },
  matrix: {
    init: (w, h) => ({ cols: Array.from({ length: 12 }, (_, i) => ({ x: (i + 0.5) * (w / 12), y: rnd(-h, h), v: rnd(40, 90), n: Math.floor(rnd(5, 10)) })), t: 0 }),
    step(st, dt, w, h) {
      st.t += dt;
      for (const c of st.cols) { c.y += c.v * dt; if (c.y - c.n * 9 > h) c.y = rnd(-40, 0); }
    },
    draw(g, st) {
      g.font = '9px monospace';
      g.textAlign = 'center';
      const set = 'ｱｲｳｴｵｶｷｸｹｺ01ｻｼｽｾｿ';
      for (const [ci, c] of st.cols.entries()) {
        for (let k = 0; k < c.n; k++) {
          g.globalAlpha = (1 - k / c.n) * 0.9;
          g.fillStyle = k === 0 ? '#d8ffe8' : '#08f467';
          g.fillText(set[(Math.floor(st.t * 8) + ci * 3 + k * 7) % set.length], c.x, c.y - k * 9);
        }
      }
      g.globalAlpha = 1;
    },
  },
  glitch: {
    // thin cyan and magenta slices flickering across her, and (android.css .is-glitch) her jolting sideways
    init: () => ({ bars: [], t: 0, next: 0 }),
    step(st, dt, w, h) {
      st.t += dt;
      st.bars = st.bars.filter((b) => (b.life -= dt) > 0);
      if (st.t >= st.next) {
        st.next = st.t + rnd(0.15, 0.7);
        for (let i = 0, n = Math.floor(rnd(1, 4)); i < n; i++) {
          st.bars.push({ x: rnd(w * 0.12, w * 0.5), y: rnd(h * 0.08, h * 0.92), w: rnd(w * 0.2, w * 0.55), h: rnd(2, 7), life: rnd(0.06, 0.22), c: pick(['#00e5ff', '#ff1744', '#08f467', '#ffffff']) });
        }
      }
    },
    draw(g, st) {
      for (const b of st.bars) {
        g.globalAlpha = 0.5;
        g.fillStyle = b.c;
        g.fillRect(b.x, b.y, b.w, b.h);
        g.globalAlpha = 0.25;
        g.fillRect(b.x + 6, b.y + b.h, b.w * 0.7, 1);
      }
      g.globalAlpha = 1;
    },
  },
};

export const FX_IDS = Object.keys(FX);
export const FX_NAMES = {
  es: { snow: 'Nieve', lights: 'Luces navideñas', stars: 'Estrellas', hearts: 'Corazones', petals: 'Pétalos', matrix: 'Código', glitch: 'Glitch' },
  en: { snow: 'Snow', lights: 'Christmas lights', stars: 'Stars', hearts: 'Hearts', petals: 'Petals', matrix: 'Code rain', glitch: 'Glitch' },
  fr: { snow: 'Neige', lights: 'Lumières de Noël', stars: 'Étoiles', hearts: 'Cœurs', petals: 'Pétales', matrix: 'Pluie de code', glitch: 'Glitch' },
  pt: { snow: 'Neve', lights: 'Luzes de Natal', stars: 'Estrelas', hearts: 'Corações', petals: 'Pétalas', matrix: 'Chuva de código', glitch: 'Glitch' },
  ru: { snow: 'Снег', lights: 'Гирлянда', stars: 'Звёзды', hearts: 'Сердца', petals: 'Лепестки', matrix: 'Код', glitch: 'Глитч' },
  vi: { snow: 'Tuyết', lights: 'Đèn Giáng sinh', stars: 'Ngôi sao', hearts: 'Trái tim', petals: 'Cánh hoa', matrix: 'Mưa mã', glitch: 'Glitch' },
  ja: { snow: '雪', lights: 'イルミネーション', stars: '星', hearts: 'ハート', petals: '花びら', matrix: 'コード', glitch: 'グリッチ' },
  de: { snow: 'Schnee', lights: 'Lichterkette', stars: 'Sterne', hearts: 'Herzen', petals: 'Blütenblätter', matrix: 'Code-Regen', glitch: 'Glitch' },
  it: { snow: 'Neve', lights: 'Luci di Natale', stars: 'Stelle', hearts: 'Cuori', petals: 'Petali', matrix: 'Pioggia di codice', glitch: 'Glitch' },
};

// (1.15.0, Emma: «que también puedan generar efectos… su sección en la tienda») the effects the community made:
// their recipes, kept by the app (fx.json, Skins.kt) and served by her pages as /skins/fx.json. Drawn by
// fx-community.js (the same file the website uses for its preview). Their id in her look is c-<id>.
const COMMUNITY_FX = new URL('../skins/fx.json', import.meta.url).href;
const FX_TTL = 5000; // (a short cache: the list is read again soon after one is added)
let community = [];
let communityLoaded = false;
let communityAt = -Infinity;
let communityLoading = null;
const made = new Map(); // id → { key, fx }: a recipe's drawing, made once (again only if its recipe changed)

/** Reads the community's effects (the same list again, if it was read a moment ago, unless `force`). */
export function loadCommunityFx({ force = false } = {}) {
  if (!force && communityLoading && Date.now() - communityAt < FX_TTL) return communityLoading;
  communityAt = Date.now();
  communityLoading = fetch(COMMUNITY_FX, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])
    .then((arr) => {
      community = (Array.isArray(arr) ? arr : []).filter((e) => e && /^fx-[a-z0-9][a-z0-9-]{1,36}$/.test(e.id) && sanitize(e.spec));
      communityLoaded = true;
      return community;
    });
  return communityLoading;
}
/** The community's effects on this phone: [{ id, name, author, spec, … }]. */
export const communityFx = () => community;

// the effect called `id` (one of hers, or c-<id> from the community), ready to step and draw; null if there's none
function fxOf(id) {
  if (Object.prototype.hasOwnProperty.call(FX, id)) return FX[id];
  if (!id.startsWith('c-')) return null;
  const e = community.find((x) => `c-${x.id}` === id);
  if (!e) return null;
  const key = JSON.stringify(e.spec);
  let hit = made.get(id);
  if (!hit || hit.key !== key) made.set(id, (hit = { key, fx: makeFx(e.spec) }));
  return hit.fx;
}

/** A still of an effect on a canvas (a tile's picture): a few steps in, so it isn't empty. */
export function drawSample(canvas, id) {
  const fx = fxOf(id);
  const g = canvas.getContext('2d');
  if (!fx || !g) return;
  const w = canvas.width, h = canvas.height;
  const st = fx.init(w, h);
  for (let i = 0; i < 12; i++) fx.step(st, 0.09, w, h);
  g.save();
  fx.draw(g, st, w, h);
  g.restore();
}

/**
 * The effect running around her. `host` is her box (#capri, or the closet's stage); `getId()` the effect
 * that's on now; `paused()` true while it shouldn't move (battery saver…).
 */
export function fxLayer(host, { paused = () => false } = {}) {
  let canvas = null, g = null, raf = 0, last = 0, id = 'none', cur = null, st = null, cw = 0, ch = 0, wanted = 'none';
  const reduced = () => matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function ensure() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'capri__fx';
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    g = canvas.getContext('2d');
  }
  function fit() {
    const sprite = host.querySelector('canvas:not(.capri__fx)');
    const r = sprite?.getBoundingClientRect();
    const hw = host.getBoundingClientRect();
    const bw = Math.max(1, Math.round(r?.width || hw.width || 120));
    const bh = Math.max(1, Math.round(r?.height || hw.height || 200));
    // a box 1.2 × as wide and 1.04 × as tall (1.13.0, Emma: they got in the way, so close to her) as she is, in the middle of her
    const w = Math.round(bw * 1.2), h = Math.round(bh * 1.04);
    const k = Math.min(2, window.devicePixelRatio || 1);
    if (cw !== w || ch !== h) {
      cw = w; ch = h;
      canvas.width = Math.round(w * k * 0.6);
      canvas.height = Math.round(h * k * 0.6);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.style.left = `${Math.round((bw - w) / 2)}px`;
      canvas.style.top = `${Math.round((bh - h) / 2)}px`;
      st = cur?.init(canvas.width, canvas.height) || null;
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 50) return; // (about 20 a second)
    const dt = Math.min(0.2, (now - last) / 1000);
    last = now;
    if (document.hidden || paused()) return;
    fit();
    if (!st || !cur) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    cur.step(st, dt, canvas.width, canvas.height);
    g.save();
    cur.draw(g, st, canvas.width, canvas.height);
    g.restore();
  }
  const api = {
    set(next) {
      wanted = String(next || 'none');
      // (a community effect, and its list not read yet: when it is, the one she has on)
      if (wanted.startsWith('c-') && !communityLoaded) {
        const asked = wanted;
        loadCommunityFx().then(() => { if (wanted === asked) api.set(asked); });
        return;
      }
      const fx = fxOf(wanted); // (one that's gone from the community's list is none: nothing to draw)
      const nid = fx ? wanted : 'none';
      if (nid === id && (canvas || nid === 'none')) return;
      id = nid;
      cur = fx || null;
      host.querySelector('canvas:not(.capri__fx)')?.classList.toggle('is-glitch', id === 'glitch' && !reduced());
      if (id === 'none') {
        host.querySelector('canvas:not(.capri__fx)')?.classList.remove('is-glitch');
        cancelAnimationFrame(raf);
        raf = 0;
        canvas?.remove();
        canvas = g = null;
        cw = ch = 0;
        return;
      }
      ensure();
      cw = ch = 0;
      fit();
      if (reduced()) { // (a still one)
        g.clearRect(0, 0, canvas.width, canvas.height);
        if (st) { cur.step(st, 0.5, canvas.width, canvas.height); cur.draw(g, st, canvas.width, canvas.height); }
        return;
      }
      if (!raf) raf = requestAnimationFrame(frame);
    },
    get id() { return id; },
  };
  return api;
}
