// Su cuarto (1.18): her room as a picture, piece by piece. Every piece is drawn with its real drawing (room/<file>.png) when that
// exists and with shapes when it does not (so the room works before the drawings arrive). The room is 1080x1920 units: see room-core.js
// and docs/room-format.md. Pure strings, tested by room-art.test.mjs; the page (room-page.js) puts them on the screen.
import { ROOM_W as W, ROOM_H as H, FLOOR_TOP, WINDOW, CAPRI_Z, drawOrder, ITEMS, itemOf } from './room-core.js';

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


const BED = `<rect x="0" y="22" width="100" height="32" fill="${C.ink}" stroke="${C.vi}" stroke-width="2"/><rect x="0" y="4" width="12" height="50" fill="#14111c" stroke="${C.cy}" stroke-width="2"/><path d="M12 26h88v20H12z" fill="${C.rd}"/><path d="M30 26l8 20M54 26l8 20M78 26l8 20" stroke="${C.pk}" stroke-width="2"/><rect x="14" y="14" width="24" height="12" fill="${C.gn}" stroke="${C.ink}" stroke-width="1.5"/><rect x="6" y="54" width="6" height="6" fill="${C.ink}"/><rect x="88" y="54" width="6" height="6" fill="${C.ink}"/>`;
const DESK = `<rect x="2" y="2" width="38" height="26" fill="${C.ink}" stroke="${C.cy}" stroke-width="2"/><rect x="44" y="6" width="34" height="22" fill="${C.ink}" stroke="${C.cy}" stroke-width="2"/><path d="M8 10l10 12 6-8M50 12h20M50 18h14" stroke="${C.pk}" stroke-width="2" fill="none"/><path d="M20 28v6M60 28v6" stroke="${C.cy}" stroke-width="2"/><rect x="0" y="34" width="100" height="6" fill="${C.pk}"/><rect x="4" y="40" width="10" height="42" fill="#14111c" stroke="${C.vi}" stroke-width="1.5"/><rect x="86" y="40" width="10" height="42" fill="#14111c" stroke="${C.vi}" stroke-width="1.5"/><rect x="24" y="42" width="52" height="14" fill="#14111c" stroke="${C.vi}" stroke-width="1.5"/><rect x="48" y="46" width="4" height="6" fill="${C.gd}"/><rect x="30" y="30" width="26" height="4" fill="${C.cy}" opacity=".7"/>`;
const CHAIR = `<rect x="8" y="0" width="24" height="34" fill="${C.ink}" stroke="${C.rd}" stroke-width="2"/><path d="M14 6l12 0M14 14h12" stroke="${C.gn}" stroke-width="2"/><rect x="2" y="34" width="36" height="9" fill="${C.ink}" stroke="${C.rd}" stroke-width="2"/><path d="M20 43v10M6 56h28" stroke="${C.vi}" stroke-width="3"/>`;
// the drawing of each one with shapes: [markup, [x0, y0, x1, y1] = where it sits in its own drawing]
const FB = {
  bed: [BED, [0, 4, 100, 60]], desk: [DESK, [0, 2, 100, 82]], chair: [CHAIR, [0, 0, 40, 58]],
  ...Object.fromEntries(Object.entries(POSTER).map(([k, v]) => [k, [v, [0, 0, 60, 80]]])),
  ...Object.fromEntries(Object.entries(RUG).map(([k, v]) => [k, [v, [-112, -20, 112, 20]]])),
  plant: [CORNER.plant, [-18, -52, 18, 0]], cactus: [CORNER.cactus, [-14, -52, 14, 0]], robot: [CORNER.robot, [-14, -68, 14, 0]], plush: [CORNER.plush, [-18, -46, 18, 0]],
  books: [SHELF.books, [4, -32, 50, 0]], figures: [SHELF.figures, [9, -30, 74, 0]], trophies: [SHELF.trophies, [8, -30, 54, 0]], vinyl: [SHELF.vinyl, [0, -42, 67, 0]],
  ...Object.fromEntries(Object.entries(LAMP).map(([k, v]) => [k, [`<path d="M0 0V-72" stroke="${C.cy}" stroke-width="3"/><path d="M-12 0h24" stroke="${C.cy}" stroke-width="4"/>${v.shade}`, [-16, -96, 16, 0]]])),
};
const GLOW = Object.fromEntries(Object.entries(LAMP).map(([k, v]) => [k, v.glow]));
const fitOf = (it) => (it.kind === 'floor' ? 'xMidYMax meet' : 'xMidYMid meet'); // (a floor thing sits on its bottom edge; rugs and wall things are centered)
const anchor = (it) => (it.kind === 'floor' ? [0.5, 1] : [0.5, 0.5]);
/** The box of one thing in its own units, with its anchor at 0,0: { x, y, w, h }. */
export const boxOf = (it) => { const [ax, ay] = anchor(it); return { x: -it.w * ax, y: -it.h * ay, w: it.w, h: it.h }; };
/** Whether this thing can be drawn now: the new ones wait for their drawing; the community's ones always bring theirs. */
export const available = (it, art) => !it.art || it.custom || Boolean(art?.has?.(it.id));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** One thing, inside its box (anchor at 0,0): its drawing, or its shapes, or nothing. */
export function pieceInner(it, { art, src } = {}) {
  const b = boxOf(it);
  if (it.custom) {
    const href = (src && src(it)) || it.src;
    return href ? `<image href="${esc(href)}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" preserveAspectRatio="${fitOf(it)}"/>` : '';
  }
  if (art?.has?.(it.id) && src) return `<image href="${esc(src(it))}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" preserveAspectRatio="${fitOf(it)}"/>`;
  const fb = FB[it.id];
  if (!fb) return '';
  const [markup, [x0, y0, x1, y1]] = fb;
  const sc = Math.min(b.w / (x1 - x0), b.h / (y1 - y0));
  const ty = it.kind === 'floor' ? b.y + b.h - y1 * sc : b.y + b.h / 2 - ((y0 + y1) / 2) * sc;
  return `<g transform="translate(${r1(b.x + b.w / 2 - ((x0 + x1) / 2) * sc)} ${r1(ty)}) scale(${r3(sc)})">${markup}</g>`;
}
const r1 = (n) => Math.round(n * 10) / 10;
const r3 = (n) => Math.round(n * 1000) / 1000;

/** What is behind the window, in the 100x90 box of the window. */
function viewInner(id, ph, art, src) {
  const it = itemOf(id);
  if (art?.has?.(id) && src && it) return `<image href="${esc(src(it))}" width="100" height="90" preserveAspectRatio="xMidYMid slice"/>`;
  const space = id === 'view-space';
  return `<rect width="100" height="90" fill="${space ? '#05061a' : SKY[ph]}"/>${ph === 'night' && !space ? stars(10, 3) : ''}${(VIEW[id] || VIEW['view-city'])(ph)}`;
}
function weatherInner(sky) {
  if (sky === 'rain' || sky === 'storm') return `<g class="rain" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<line x1="${6 + i * 8}" y1="${-10 - (i % 4) * 6}" x2="${3 + i * 8}" y2="${(i % 4) * 4}" style="animation-delay:-${(i % 5) * 0.14}s"/>`).join('')}</g>`;
  if (sky === 'snow') return `<g class="snow" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<circle cx="${6 + i * 8}" cy="${-10 - (i % 4) * 8}" r="1.6" style="animation-delay:-${(i % 6) * 0.4}s"/>`).join('')}</g>`;
  if (sky === 'fog' || sky === 'cloud') return `<rect width="100" height="90" fill="#9aa" opacity="${sky === 'fog' ? 0.35 : 0.18}"/>`;
  return '';
}
const WX0 = WINDOW.x0 * W;
const WY0 = WINDOW.y0 * H;
const WW = (WINDOW.x1 - WINDOW.x0) * W;
const WH = (WINDOW.y1 - WINDOW.y0) * H;
const TINT = { day: '', dawn: 'rgba(255,170,120,.16)', dusk: 'rgba(255,110,80,.22)', night: 'rgba(30,14,90,.4)' };

/**
 * The whole room as an SVG string (viewBox 0 0 1080 1920). state = the room state (pieces, view); scene = { phase, pose, what, sky };
 * opts: art (Set of ids whose drawing exists; 'bg-day'… for the backgrounds), src(it|key) → the drawing's address, poseSrc, selected (u),
 * label, rain (false to leave the weather out).
 */
export function drawRoom(state, scene, { art, src, bgSrc, poseSrc, selected = '', label = '', rain = true } = {}) {
  const ph = scene.phase;
  // (1.18) her drawings cover day, dusk and night: the early morning (dawn) uses the day one, with its own warm tint
  const bgPh = ph === 'dawn' ? 'day' : ph;
  const hasBg = Boolean(art?.has?.(`bg-${bgPh}`) && bgSrc);
  const cat = (id) => itemOf(id, state);
  const bed = state.pieces.map((p) => ({ p, it: cat(p.id) })).find((x) => x.it?.id === 'bed');
  const things = state.pieces.map((p) => ({ p, it: cat(p.id) })).filter((x) => x.it && available(x.it, art));
  const items = things.map(({ p, it }) => ({ z: p.z, y: p.y, html: pieceMarkup(p, it, { art, src, selected, label: nameLabel(it) }), glow: GLOW[it.id] ? { x: p.x * W, y: p.y * H - it.h * p.s * 0.8, c: GLOW[it.id] } : null }));
  // Capri: on her own layer; asleep and there is a bed → on the bed, a little smaller
  const sleepy = scene.what === 'sleep' && bed;
  const cs = sleepy ? 0.8 : 1;
  const cx = sleepy ? bed.p.x * W : W / 2;
  const cy = sleepy ? bed.p.y * H - bed.it.h * bed.p.s * 0.28 : 0.93 * H;
  items.push({ z: sleepy ? bed.p.z + 0.5 : CAPRI_Z, y: sleepy ? bed.p.y : 0.93, html: `<image href="${esc(poseSrc || '')}" x="${r1(cx - 240 * cs)}" y="${r1(cy - 520 * cs)}" width="${480 * cs}" height="${520 * cs}" preserveAspectRatio="xMidYMax meet" data-capri="1"/>` });
  const ordered = drawOrder(items.map((x, k) => ({ ...x, u: String(k) }))).map((x) => x.html).join('');
  const lamps = items.filter((x) => x.glow).map((x) => `<circle cx="${r1(x.glow.x)}" cy="${r1(x.glow.y)}" r="120" fill="${x.glow.c}" opacity="${ph === 'night' ? 0.2 : ph === 'day' ? 0.06 : 0.12}" class="flick"/>`).join('');
  const wall = hasBg
    ? `<image href="${esc(bgSrc(bgPh))}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`
    : `<path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z M${r1(WX0)} ${r1(WY0)}h${r1(WW)}v${r1(WH)}h${-r1(WW)}Z" fill="${WALL[ph]}"/>
  <rect x="0" y="${r1(0.7 * H)}" width="${W}" height="14" fill="${C.rd}" opacity=".7"/>
  <rect x="0" y="${r1(FLOOR_TOP * H)}" width="${W}" height="${r1((1 - FLOOR_TOP) * H)}" fill="#0c0b12"/><path d="M0 ${r1(FLOOR_TOP * H)}H${W}" stroke="${C.cy}" stroke-width="5" opacity=".6"/>
  <path d="${[0.25, 0.5, 0.75].map((f) => `M${r1(f * W)} ${r1(FLOOR_TOP * H)}V${H}`).join('')}" stroke="${C.vi}" stroke-width="2" opacity=".25"/>
  <rect x="${r1(WX0)}" y="${r1(WY0)}" width="${r1(WW)}" height="${r1(WH)}" fill="none" stroke="${C.cy}" stroke-width="10"/><path d="M${r1(WX0 + WW / 2)} ${r1(WY0)}v${r1(WH)}M${r1(WX0)} ${r1(WY0 + WH / 2)}h${r1(WW)}" stroke="${C.cy}" stroke-width="5" opacity=".6"/>`;
  const tint = TINT[ph] ? `<rect width="${W}" height="${H}" fill="${TINT[ph]}" style="mix-blend-mode:multiply" pointer-events="none"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${esc(label)}" focusable="false">
  <clipPath id="win"><rect x="${r1(WX0)}" y="${r1(WY0)}" width="${r1(WW)}" height="${r1(WH)}"/></clipPath>
  <g clip-path="url(#win)"><g transform="translate(${r1(WX0)} ${r1(WY0)}) scale(${r3(WW / 100)} ${r3(WH / 90)})">${viewInner(state.view, ph, art, src)}${rain ? weatherInner(scene.sky) : ''}</g></g>
  ${wall}
  ${ordered}${lamps}${tint}
</svg>`;
}
const nameLabel = (it) => (it.custom ? Object.values(it.name || {})[0] || it.id : it.id);
/** The transform of one piece in the room (also used while it is dragged). */
export const pieceTransform = (p) => `translate(${r1(p.x * W)} ${r1(p.y * H)}) rotate(${p.r}) scale(${r3((p.f ? -1 : 1) * p.s)} ${r3(p.s)})`;
function pieceMarkup(p, it, { art, src, selected, label }) {
  const b = boxOf(it);
  const sel = selected === p.u ? `<rect class="sel" x="${b.x - 6}" y="${b.y - 6}" width="${b.w + 12}" height="${b.h + 12}" fill="none" stroke="${C.gd}" stroke-width="${r1(4 / p.s)}" stroke-dasharray="${r1(14 / p.s)} ${r1(8 / p.s)}"/>` : '';
  return `<g class="piece" data-u="${esc(p.u)}" data-id="${esc(it.id)}" transform="${pieceTransform(p)}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="transparent"/>${pieceInner(it, { art, src })}${sel}<title>${esc(label)}</title></g>`;
}
/** A small picture of one thing, for its button (the same drawing as in the room). */
export function drawThing(it, { art, src } = {}) {
  if (it.kind === 'view') return `<svg viewBox="0 0 100 90" width="40" height="36" aria-hidden="true" focusable="false"><rect width="100" height="90" fill="${it.id === 'view-space' ? '#05061a' : SKY.night}"/>${viewInner(it.id, 'night', art, src)}</svg>`;
  const b = boxOf(it);
  return `<svg viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="40" height="40" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">${pieceInner(it, { art, src })}</svg>`;
}
export const COVERED = [...Object.keys(FB), ...Object.keys(VIEW)];
export const ALL_IDS = ITEMS.map((i) => i.id);
