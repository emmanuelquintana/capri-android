// Her face on a second screen (CastScreen.kt): her mask, big, moving while she talks, with what she says under it.
import { drawMask, COLORS } from '../capri/src/renderer/js/fx.js';

const cv = document.getElementById('face');
const ctx = cv.getContext('2d');
const caption = document.getElementById('caption');
let talking = false;
let t0 = performance.now();
let hideAt = 0;

function size() {
  const r = window.devicePixelRatio || 1;
  cv.width = Math.round(innerWidth * r);
  cv.height = Math.round(innerHeight * r);
}
addEventListener('resize', size);
size();

window.capriCast = {
  voice(state, text) {
    if (state === 'VOICE_STARTED' || state === 'VOICE_READY') {
      talking = true;
      if (text) { caption.textContent = text; hideAt = 0; }
    } else if (state === 'VOICE_FINISHED' || state === 'VOICE_CANCELLED' || state === 'VOICE_ERROR' || state === 'VOICE_UNAVAILABLE') {
      talking = false;
      hideAt = performance.now() + 4000;
    }
  },
};

function frame(now) {
  const w = cv.width, h = cv.height;
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, w, h);
  const t = (now - t0) / 1000;
  const k = Math.min(w, h) / 230;
  const bob = talking ? Math.sin(t * 9) * 5 * k : Math.sin(t * 1.4) * 3 * k;
  const blink = (t % 4.2) < 0.14 ? [0, 0] : [1, 1];
  const look = { x: w / 2 + Math.sin(t * 0.6) * w * 0.12, y: h * 0.46 + Math.cos(t * 0.45) * h * 0.06 };
  drawMask(ctx, w / 2, h * 0.46 + bob, k, { eyes: blink, look });
  if (hideAt && now > hideAt) { caption.textContent = ''; hideAt = 0; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
