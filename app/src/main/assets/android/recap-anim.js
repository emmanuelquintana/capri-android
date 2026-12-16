// Tu recap (1.16.1): Capri's own animations for the slides and the share card, cel by cel from the strips the app
// already has (assets/capri/anims/<name>.png: the cels in a row; anims.json says how many, how fast, whether it loops).
// No frame and no square around her: a transparent canvas as tall as the slide asks. Reduced motion: one still cel.
// A strip that isn't drawn falls back to «wave», and if that isn't either, nothing is drawn (the words still show).
const ANIMS = '../capri/assets/capri/anims/';
const FALLBACK = 'wave';

let metaP = null;
const meta = () => {
  if (!metaP) metaP = fetch(`${ANIMS}anims.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return metaP;
};

const strips = new Map();
function image(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function load(name) {
  const a = (await meta())?.[name];
  if (!a) return null;
  const img = await image(`${ANIMS}${name}.png`);
  if (!img || !img.naturalWidth) return null;
  const n = Math.max(1, Number(a.n) || 1);
  return { name, img, n, fw: img.naturalWidth / n, fh: img.naturalHeight, fps: Number(a.fps) || 6, loop: a.loop !== false };
}

/** The strip for [name] (cached), or the fallback's, or null. */
export function strip(name) {
  if (!strips.has(name)) strips.set(name, load(name));
  return strips.get(name).then((s) => s || (name !== FALLBACK ? strip(FALLBACK) : null));
}

/** One cel of a strip as a canvas, [h] pixels tall (the share card's picture: no frame, only her). */
export function celCanvas(s, index = Math.floor(s.n / 2), h = 520) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((h * s.fw) / s.fh));
  c.height = h;
  const g = c.getContext('2d');
  if (g) g.drawImage(s.img, index * s.fw, 0, s.fw, s.fh, 0, 0, c.width, c.height);
  return c;
}

/** The share card's picture: the middle cel of [name] (or of the fallback), or null. */
export async function figure(name, h = 520) {
  const s = await strip(name);
  return s ? celCanvas(s, Math.floor(s.n / 2), h) : null;
}

/**
 * An animated Capri for a slide: a box (class [cls]) with her strip played cel by cel at its fps, looping as the strip
 * says. It stops by itself when its slide is gone. [still]: one cel (the middle one), no timer.
 */
export function mountAnim(name, { still = false, cls = 'slide__anim' } = {}) {
  const box = document.createElement('div');
  box.className = cls;
  box.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  box.appendChild(canvas);
  strip(name).then((s) => {
    if (!s || !box.isConnected) return;
    box.style.aspectRatio = `${s.fw} / ${s.fh}`;
    // a wide strip (a keyboard, a game) is as tall as the slide's width allows, never cut off at the edges
    const room = (box.parentElement?.clientWidth || 390) - 52;
    if (box.clientHeight && (box.clientHeight * s.fw) / s.fh > room) box.style.height = `${Math.floor((room * s.fh) / s.fw)}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const h = Math.max(1, Math.round((box.clientHeight || 300) * dpr));
    canvas.height = h;
    canvas.width = Math.max(1, Math.round((h * s.fw) / s.fh));
    const g = canvas.getContext('2d');
    if (!g) return;
    const draw = (i) => {
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(s.img, i * s.fw, 0, s.fw, s.fh, 0, 0, canvas.width, canvas.height);
    };
    if (still || s.n < 2) { draw(Math.floor(s.n / 2)); return; }
    let i = 0;
    draw(i);
    const timer = setInterval(() => {
      if (!box.isConnected) { clearInterval(timer); return; }
      if (document.hidden) return;
      if (!s.loop && i >= s.n - 1) { clearInterval(timer); return; } // (stays on its last cel)
      i = (i + 1) % s.n;
      draw(i);
    }, 1000 / s.fps);
  });
  return box;
}
