// Su cuarto (1.18): her room drawn with shapes (no new drawings needed: the real ones can replace these later, see the list of
// pieces given to the drawing thread). One function per thing; all in a 360x300 picture. Pure strings, tested by room-art.test.mjs.
import { SLOTS } from './room-core.js';

const C = { cy: '#00f0ff', pk: '#ff5fa2', rd: '#ff2052', gd: '#ffcf40', gn: '#36ff7a', vi: '#8a3cff', ink: '#0d0c12' };
const SKY = { day: '#1d4a73', dawn: '#6a3f6e', dusk: '#6a2f55', night: '#080a1e' };
const WALL = { day: '#1a1822', dawn: '#1c1722', dusk: '#1b1220', night: '#100e17' };

const POSTER = {
  'poster-neon': `<rect width="60" height="80" fill="${C.ink}" stroke="${C.cy}" stroke-width="2"/><path d="M10 56 L24 26 L34 46 L42 30 L52 56" fill="none" stroke="${C.pk}" stroke-width="3"/><path d="M10 66h40" stroke="${C.cy}" stroke-width="2"/>`,
  'poster-city': `<rect width="60" height="80" fill="#14111c" stroke="${C.vi}" stroke-width="2"/><path d="M8 70V44h8V34h10v14h8V26h10v22h8v22z" fill="${C.vi}" opacity=".8"/><circle cx="46" cy="16" r="5" fill="${C.gd}"/>`,
  'poster-moon': `<rect width="60" height="80" fill="#0a0a1f" stroke="${C.gd}" stroke-width="2"/><circle cx="30" cy="34" r="16" fill="${C.gd}"/><circle cx="37" cy="30" r="14" fill="#0a0a1f"/><path d="M10 14h2M48 22h2M16 62h2M44 64h2" stroke="#fff" stroke-width="2"/>`,
  'poster-heart': `<rect width="60" height="80" fill="${C.ink}" stroke="${C.rd}" stroke-width="2"/><path d="M30 58C10 44 14 26 24 26c4 0 6 3 6 6 0-3 2-6 6-6 10 0 14 18-6 32z" fill="${C.rd}"/><path d="M12 70h36" stroke="${C.pk}" stroke-width="2"/>`,
};
const RUG = { // centered at 0,0
  'rug-grid': `<ellipse rx="112" ry="20" fill="rgba(0,240,255,.08)" stroke="${C.cy}" stroke-width="2"/><path d="M-70 -14v28M-35 -18v36M0 -19v38M35 -18v36M70 -14v28M-100 0h200" stroke="${C.cy}" stroke-width="1" opacity=".6"/>`,
  'rug-pink': `<ellipse rx="112" ry="20" fill="rgba(255,95,162,.35)" stroke="${C.pk}" stroke-width="2"/><ellipse rx="80" ry="12" fill="none" stroke="${C.pk}" stroke-width="1.5"/>`,
  'rug-star': `<ellipse rx="112" ry="20" fill="rgba(138,60,255,.35)" stroke="${C.vi}" stroke-width="2"/><path d="M0 -12l3.5 8 8.5 .8-6.4 5.6 2 8.4L0 6l-7.6 4.8 2-8.4-6.4-5.6 8.5-.8z" fill="${C.gd}"/>`,
  'rug-gold': `<ellipse rx="112" ry="20" fill="rgba(255,207,64,.25)" stroke="${C.gd}" stroke-width="3"/><ellipse rx="88" ry="14" fill="none" stroke="${C.gd}" stroke-width="1.5"/><ellipse rx="58" ry="8" fill="none" stroke="${C.gd}" stroke-width="1"/>`,
};
const CORNER = { // origin: its feet, height ~60
  plant: `<path d="M-10 0l3-18h14l3 18z" fill="${C.pk}"/><path d="M0 -18C-18 -30-14 -48-4 -52 0 -40 0 -30 0 -18zM0 -18C16 -30 14 -48 4 -50 0 -40 0 -30 0 -18z" fill="${C.gn}" opacity=".9"/>`,
  cactus: `<path d="M-10 0l3-16h14l3 16z" fill="${C.vi}"/><rect x="-6" y="-52" width="12" height="38" rx="6" fill="none" stroke="${C.gn}" stroke-width="3"/><path d="M-6 -36h-8v-12M6 -30h8v-12" fill="none" stroke="${C.gn}" stroke-width="3"/>`,
  robot: `<rect x="-14" y="-34" width="28" height="24" rx="3" fill="${C.ink}" stroke="${C.cy}" stroke-width="2"/><rect x="-10" y="-60" width="20" height="18" rx="3" fill="${C.ink}" stroke="${C.cy}" stroke-width="2"/><circle cx="-4" cy="-52" r="2.5" fill="${C.pk}"/><circle cx="4" cy="-52" r="2.5" fill="${C.pk}"/><path d="M0 -60v-8M-8 -10v10M8 -10v10" stroke="${C.cy}" stroke-width="2"/>`,
  plush: `<ellipse cx="0" cy="-14" rx="16" ry="14" fill="${C.pk}"/><circle cx="-12" cy="-30" r="6" fill="${C.pk}"/><circle cx="12" cy="-30" r="6" fill="${C.pk}"/><ellipse cx="0" cy="-34" rx="14" ry="12" fill="${C.pk}"/><circle cx="-5" cy="-36" r="1.8" fill="${C.ink}"/><circle cx="5" cy="-36" r="1.8" fill="${C.ink}"/><path d="M-3 -30q3 3 6 0" fill="none" stroke="${C.ink}" stroke-width="1.5"/>`,
};
const SHELF = { // origin: the shelf's left end (the board is drawn by the caller), things stand above it
  books: `<rect x="4" y="-26" width="9" height="26" fill="${C.cy}" opacity=".85"/><rect x="14" y="-32" width="8" height="32" fill="${C.pk}"/><rect x="23" y="-22" width="10" height="22" fill="${C.gd}"/><path d="M36 0l8-26 6 2-8 24z" fill="${C.vi}"/>`,
  figures: `<circle cx="14" cy="-24" r="6" fill="${C.pk}"/><rect x="9" y="-18" width="10" height="18" fill="${C.pk}"/><path d="M34 0V-28l8 10 8-10V0z" fill="${C.cy}" opacity=".9"/><circle cx="64" cy="-10" r="10" fill="${C.gd}"/>`,
  trophies: `<path d="M8 -30h16v10q0 8-8 8t-8-8zM16 -12v10M10 0h12" fill="${C.gd}" stroke="${C.gd}" stroke-width="2"/><path d="M40 -26h12v8q0 6-6 6t-6-6zM46 -12v8M42 0h8" fill="${C.cy}" stroke="${C.cy}" stroke-width="2"/>`,
  vinyl: `<circle cx="20" cy="-22" r="20" fill="${C.ink}" stroke="${C.pk}" stroke-width="2"/><circle cx="20" cy="-22" r="6" fill="${C.pk}"/><circle cx="52" cy="-16" r="15" fill="${C.ink}" stroke="${C.cy}" stroke-width="2"/><circle cx="52" cy="-16" r="4" fill="${C.cy}"/>`,
};
const LAMP = { // origin: its foot
  'lamp-cyan': { shade: `<path d="M-14 -70l28 0 -6 -22h-16z" fill="${C.cy}"/>`, glow: C.cy },
  'lamp-pink': { shade: `<path d="M-14 -70l28 0 -6 -22h-16z" fill="${C.pk}"/>`, glow: C.pk },
  'lamp-lava': { shade: `<rect x="-9" y="-96" width="18" height="30" rx="8" fill="${C.ink}" stroke="${C.rd}" stroke-width="2"/><circle cx="0" cy="-86" r="4" fill="${C.rd}"/><circle cx="2" cy="-74" r="5" fill="${C.gd}"/>`, glow: C.rd },
  'lamp-aurora': { shade: `<rect x="-14" y="-92" width="28" height="22" rx="6" fill="${C.gn}"/><rect x="-14" y="-92" width="28" height="9" rx="4" fill="${C.vi}"/>`, glow: C.gn },
};
const stars = (n, seed = 7) => Array.from({ length: n }, (_, i) => { const x = (i * 37 + seed * 11) % 100; const y = (i * 53 + seed * 7) % 90; return `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.4}" fill="#fff" opacity="${0.5 + (i % 4) * 0.12}"/>`; }).join('');
const VIEW = { // inside the window: 100 x 90
  'view-city': (ph) => `<path d="M0 90V58h10V44h12v18h8V36h14v26h8V50h12v14h10V40h12v50z" fill="#0a0912"/>${ph === 'night' || ph === 'dusk' ? `<path d="M14 50h2M14 56h2M36 44h2M36 52h2M62 56h2M88 50h2" stroke="${C.gd}" stroke-width="2"/>` : ''}`,
  'view-ocean': () => `<rect y="52" width="100" height="38" fill="#0b2a4a"/><path d="M0 60q12-6 25 0t25 0 25 0 25 0M0 72q12-6 25 0t25 0 25 0 25 0" fill="none" stroke="${C.cy}" stroke-width="1.5" opacity=".7"/>`,
  'view-mountain': () => `<path d="M0 90L22 40l14 22 18-34 20 40 12-14 14 36z" fill="#14111f" stroke="${C.vi}" stroke-width="1.5"/>`,
  'view-space': () => `${stars(22)}<circle cx="72" cy="30" r="14" fill="${C.vi}"/><ellipse cx="72" cy="30" rx="22" ry="5" fill="none" stroke="${C.gd}" stroke-width="2"/>`,
};

/** The whole scene as an SVG string. place = { wall, floor, corner, shelf, lamp, view }, scene = { phase, pose, sky }. */
export function drawRoom(place, scene, { poseSrc, label = '', rain = true } = {}) {
  const ph = scene.phase;
  const night = ph === 'night';
  const lamp = LAMP[place.lamp] || LAMP['lamp-cyan'];
  const view = VIEW[place.view] || VIEW['view-city'];
  const space = place.view === 'view-space';
  const dim = night ? 0.55 : 0;
  const sky = scene.sky;
  const wx = sky === 'rain' || sky === 'storm' ? `<g class="rain" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<line x1="${6 + i * 8}" y1="${-10 - (i % 4) * 6}" x2="${3 + i * 8}" y2="${(i % 4) * 4}" style="animation-delay:-${(i % 5) * 0.14}s"/>`).join('')}</g>` : sky === 'snow' ? `<g class="snow" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<circle cx="${6 + i * 8}" cy="${-10 - (i % 4) * 8}" r="1.6" style="animation-delay:-${(i % 6) * 0.4}s"/>`).join('')}</g>` : sky === 'fog' || sky === 'cloud' ? `<rect width="100" height="90" fill="#9aa" opacity="${sky === 'fog' ? 0.35 : 0.18}"/>` : '';
  return `<svg viewBox="0 0 360 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <rect width="360" height="300" fill="${WALL[ph]}"/>
  <path d="M0 214h360v86H0z" fill="#0c0b12"/><path d="M0 214h360" stroke="${C.cy}" stroke-width="1.5" opacity=".6"/>
  <g transform="translate(130 28)"><clipPath id="win"><rect width="100" height="90"/></clipPath>
    <g clip-path="url(#win)"><rect width="100" height="90" fill="${space ? '#05061a' : SKY[ph]}"/>${ph === 'night' && !space ? stars(10, 3) : ''}${view(ph)}${rain ? wx : ''}</g>
    <rect width="100" height="90" fill="none" stroke="${C.cy}" stroke-width="3"/><path d="M50 0v90M0 45h100" stroke="${C.cy}" stroke-width="1.5" opacity=".6"/></g>
  <g transform="translate(30 42)">${POSTER[place.wall] || POSTER['poster-neon']}</g>
  <g transform="translate(252 108)"><path d="M0 0h96" stroke="${C.pk}" stroke-width="4"/>${SHELF[place.shelf] || SHELF.books}</g>
  <g transform="translate(180 262)">${RUG[place.floor] || RUG['rug-grid']}</g>
  <g transform="translate(36 262)">${CORNER[place.corner] || CORNER.plant}</g>
  <g transform="translate(322 262)"><path d="M0 0V-70" stroke="${C.cy}" stroke-width="3"/><path d="M-12 0h24" stroke="${C.cy}" stroke-width="4"/><circle cx="0" cy="-82" r="30" fill="${lamp.glow}" opacity="${night ? 0.22 : 0.1}" class="flick"/>${lamp.shade}</g>
  <image href="${poseSrc}" x="100" y="108" width="160" height="156" preserveAspectRatio="xMidYMax meet"/>
  ${dim ? `<rect width="360" height="300" fill="#000" opacity="${dim * 0.35}"/>` : ''}
  <title>${label}</title></svg>`;
}
/** A small drawing of one thing, for its button (same drawing as in the room). */
export function drawThing(id) {
  const body = POSTER[id] ? `<g transform="translate(20 6) scale(.9)">${POSTER[id]}</g>`
    : RUG[id] ? `<g transform="translate(50 50) scale(.42)">${RUG[id]}</g>`
      : CORNER[id] ? `<g transform="translate(50 92) scale(1.2)">${CORNER[id]}</g>`
        : SHELF[id] ? `<g transform="translate(14 76) scale(1)"><path d="M0 0h80" stroke="${C.pk}" stroke-width="4"/>${SHELF[id]}</g>`
          : LAMP[id] ? `<g transform="translate(50 100) scale(.9)">${LAMP[id].shade}<path d="M0 0V-66" stroke="${C.cy}" stroke-width="3"/></g>`
            : VIEW[id] ? `<rect x="10" y="6" width="80" height="80" fill="${id === 'view-space' ? '#05061a' : SKY.night}" stroke="${C.cy}" stroke-width="3"/><g transform="translate(10 6) scale(.8)">${VIEW[id]('night')}</g>` : '';
  return `<svg viewBox="0 0 100 100" width="40" height="40" aria-hidden="true" focusable="false">${body}</svg>`;
}
export const COVERED = Object.keys({ ...POSTER, ...RUG, ...CORNER, ...SHELF, ...LAMP, ...VIEW });
export { SLOTS };
