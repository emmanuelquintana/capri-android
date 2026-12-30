// Her wardrobe: what you put on her. Outfits (a whole drawing of her in other clothes, in the same
// pose, so she moves in them as she does in her own), things on top (a crown, cat ears, glasses, a
// halo…), an aura, how see-through she is. Her own colors (her mane, her mask) are hers: they
// don't change. Easy to use: one sheet, three tabs, a tap puts it on her and a second tap takes it off. Opened from her quick menu
// (holding her) and from her menu.
//
// It all goes into her picture itself (the texture her shader draws, capri-full.png's 240x420), so
// a hat tilts with her head and a dress swings with her legs. Outfits are drawings of her
// (assets/capri/wardrobe/outfit-<id>.png, fitted by tools/fit-assets.py): until one is there, it
// shows a padlock, "soon". Things on top come from acc-<id>.png, or are drawn here.
//
// And one thing that isn't in any list: ask her to marry you (wedding.js).

import { FACES } from '../capri/src/renderer/js/panel.js';
import { bothArms } from './arms.js';
import './icons.js';
import { masterAccess } from './master.js';
import { FX_IDS, FX_NAMES, communityFx, drawSample, fxLayer, loadCommunityFx } from './wardrobe-fx.js';

const WARDROBE = new URL('../capri/assets/capri/wardrobe/', import.meta.url).href; // (from her page and from the app's closet.html)
// (1.13.0) her community skins: the ones you added from the community store (store.js), kept by the app
// (Skins.kt on Android) and served by her pages as /skins/index.json (their credits) and /skins/<id>.png.
// In her wardrobe they're outfits like hers, with the id "c-<id>".
const SKINS = new URL('../skins/', import.meta.url).href;
const COMMUNITY_WORDS = {
  es: { title: 'De la comunidad', by: 'por', ia: 'IA', mano: 'a mano' },
  en: { title: 'From the community', by: 'by', ia: 'AI', mano: 'hand-drawn' },
  fr: { title: 'De la communauté', by: 'par', ia: 'IA', mano: 'à la main' },
  pt: { title: 'Da comunidade', by: 'por', ia: 'IA', mano: 'à mão' },
  ru: { title: 'От сообщества', by: 'автор', ia: 'ИИ', mano: 'от руки' },
  vi: { title: 'Từ cộng đồng', by: 'bởi', ia: 'AI', mano: 'vẽ tay' },
  ja: { title: 'コミュニティから', by: '作:', ia: 'AI', mano: '手描き' },
  de: { title: 'Aus der Community', by: 'von', ia: 'KI', mano: 'handgezeichnet' },
  it: { title: 'Dalla community', by: 'di', ia: 'IA', mano: 'a mano' },
};
// a text of the store: one string, or one per language
export const textIn = (t, lang) => (t == null ? '' : typeof t === 'string' ? t : t[lang] || t.es || t.en || Object.values(t)[0] || '');

// ---------- what there is ----------
// (1.13.0, Emma: que lo nuevo salga solo) the lists of outfits and accessories are in wardrobe/catalog.json, one
// row each with its category (cat), the version it came in (since), its slot (accessories), whether it's a secret
// and its name in every language. Whatever drawing is in wardrobe/ (index.json) and has no row there is shown
// too, as one of hers. The Personalizar card in the app (MainActivity) counts and shows them from the same files.
const catalog = { outfits: [], accessories: [] };
const nameOf = (e, lang) => e?.n?.[lang] || e?.n?.en || e?.n?.es || e?.id || '';
const verKey = (v) => String(v || '0').split('.').reduce((n, p) => n * 1000 + (parseInt(p, 10) || 0), 0);
// the newest version any row came in (what «Nuevo» means)
const newest = () => [...catalog.outfits, ...catalog.accessories].reduce((m, e) => (verKey(e.since) > verKey(m) ? e.since : m), '0');
const accRow = (id) => catalog.accessories.find((a) => a.id === id);
const slotOf = (id) => accRow(id)?.slot;
const CAT_WORDS = {
  es: { all: 'Todo', new: 'Nuevo', casual: 'Diario', anime: 'Anime', fantasia: 'Fantasía', cyberpunk: 'Cyberpunk', navidad: 'Navidad', gamer: 'Gamer', community: 'Comunidad' },
  en: { all: 'All', new: 'New', casual: 'Everyday', anime: 'Anime', fantasia: 'Fantasy', cyberpunk: 'Cyberpunk', navidad: 'Christmas', gamer: 'Gamer', community: 'Community' },
  fr: { all: 'Tout', new: 'Nouveau', casual: 'Quotidien', anime: 'Anime', fantasia: 'Fantaisie', cyberpunk: 'Cyberpunk', navidad: 'Noël', gamer: 'Gamer', community: 'Communauté' },
  pt: { all: 'Tudo', new: 'Novo', casual: 'Dia a dia', anime: 'Anime', fantasia: 'Fantasia', cyberpunk: 'Cyberpunk', navidad: 'Natal', gamer: 'Gamer', community: 'Comunidade' },
  ru: { all: 'Все', new: 'Новое', casual: 'Повседневное', anime: 'Аниме', fantasia: 'Фэнтези', cyberpunk: 'Киберпанк', navidad: 'Рождество', gamer: 'Геймер', community: 'Сообщество' },
  vi: { all: 'Tất cả', new: 'Mới', casual: 'Thường ngày', anime: 'Anime', fantasia: 'Giả tưởng', cyberpunk: 'Cyberpunk', navidad: 'Giáng sinh', gamer: 'Game thủ', community: 'Cộng đồng' },
  ja: { all: 'すべて', new: '新着', casual: 'デイリー', anime: 'アニメ', fantasia: 'ファンタジー', cyberpunk: 'サイバーパンク', navidad: 'クリスマス', gamer: 'ゲーマー', community: 'コミュニティ' },
  de: { all: 'Alle', new: 'Neu', casual: 'Alltag', anime: 'Anime', fantasia: 'Fantasy', cyberpunk: 'Cyberpunk', navidad: 'Weihnachten', gamer: 'Gamer', community: 'Community' },
  it: { all: 'Tutti', new: 'Nuovo', casual: 'Quotidiano', anime: 'Anime', fantasia: 'Fantasy', cyberpunk: 'Cyberpunk', navidad: 'Natale', gamer: 'Gamer', community: 'Community' },
};
const CAT_ORDER = ['casual', 'anime', 'fantasia', 'gamer', 'cyberpunk', 'navidad'];
const AURA_NAMES = {
  es: { red: 'Rojo', green: 'Verde', cyan: 'Cian', violet: 'Violeta', gold: 'Dorado', white: 'Blanco' },
  en: { red: 'Red', green: 'Green', cyan: 'Cyan', violet: 'Violet', gold: 'Gold', white: 'White' },
  fr: { red: 'Rouge', green: 'Vert', cyan: 'Cyan', violet: 'Violet', gold: 'Or', white: 'Blanc' },
  pt: { red: 'Vermelho', green: 'Verde', cyan: 'Ciano', violet: 'Violeta', gold: 'Dourado', white: 'Branco' },
  ru: { red: 'Красный', green: 'Зелёный', cyan: 'Голубой', violet: 'Фиолетовый', gold: 'Золотой', white: 'Белый' },
  vi: { red: 'Đỏ', green: 'Xanh lá', cyan: 'Lục lam', violet: 'Tím', gold: 'Vàng kim', white: 'Trắng' },
  ja: { red: '赤', green: '緑', cyan: 'シアン', violet: '紫', gold: '金', white: '白' },
  de: { red: 'Rot', green: 'Grün', cyan: 'Cyan', violet: 'Violett', gold: 'Gold', white: 'Weiß' },
  it: { red: 'Rosso', green: 'Verde', cyan: 'Ciano', violet: 'Viola', gold: 'Oro', white: 'Bianco' },
};

// where things go on her picture (sprite px): her mask is small and tilted up to the right
const MASK = { x: 122, y: 131, rot: -0.32 };
// where a drawing of a thing goes (sprite px). m: from the middle of her mask, along its tilt;
// at: on her body (her arms are left alone: her right one is her left one mirrored, so whatever
// her left hand held, both would). w: its width. behind: only where she isn't (on her back).
const PLACE = {
  crown: { m: [0, -30], w: 44 }, catears: { m: [0, -27], w: 66 }, horns: { m: [0, -27], w: 62 }, halo: { m: [0, -46], w: 58 },
  cowboyhat: { m: [2, -27], w: 76 }, santahat: { m: [4, -28], w: 66 }, witchhat: { m: [0, -40], w: 80 },
  bow: { m: [19, -19], w: 30 }, flower: { m: [-19, -14], w: 26 },
  headphones: { m: [0, -6], w: 54 }, glasses: { m: [1, -2], w: 34 }, visor: { m: [1, -2], w: 38 },
  veil: { m: [0, 52], w: 150, alpha: 0.82 },
  scarf: { at: [118, 170], w: 40 }, choker: { at: [119, 149], w: 22 }, netcable: { at: [124, 170], w: 40 },
  bouquet: { at: [118, 214], w: 34 }, controller: { at: [118, 206], w: 40 }, moon: { at: [118, 206], w: 40 }, filmcam: { at: [118, 206], w: 40 },
  balloon: { at: [200, 176], w: 40 },
  // (1.18, the weather things of her room) the hood goes round her face (the opening is empty), the umbrella is held on her right
  umbrella: { at: [150, 215], w: 95 }, raincoat: { at: [122, 144], w: 84 }, sunglasses: { m: [3, 1], w: 32 }, fan: { at: [118, 206], w: 40 },
  crosschain: { at: [119, 166], w: 30 }, jawmask: { m: [1, 8], w: 30 }, monowire: { at: [118, 210], w: 44 },
  backpack: { at: [118, 200], w: 70, behind: true },
  sword: { at: [118, 196], w: 150, behind: true }, shotgun: { at: [118, 196], w: 150, behind: true },
};

const AURAS = [['none', null], ['red', '#ff1744'], ['green', '#08f467'], ['cyan', '#00e5ff'], ['violet', '#8a3cff'], ['gold', '#ffc21a'], ['white', '#ffffff'], ['sandevistan', 'trail'], ['psycho', 'psycho']];
// the Sandevistan's afterimages (Edgerunners): copies of her trailing behind, green to violet
// Sandevistan: three afterimages behind her, green, cyan, violet, each fainter and a little soft. An SVG
// filter (1.9.0): chained CSS drop-shadows copy each other's copies (8 hard copies in steps, "se ven
// cortados"), these are three, each of her alone.
const TRAIL_COPIES = [['#08f467', 0.55], ['#00e5ff', 0.4], ['#8a3cff', 0.28]];
function trailFilters() {
  if (document.getElementById('capri-trail-r')) return;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  const parts = (dir) => {
    const copies = TRAIL_COPIES.map(([c, a], i) => `<feOffset in="soft" dx="${-dir * 8 * (i + 1)}" result="o${i}"/><feFlood flood-color="${c}" flood-opacity="${a}"/><feComposite in2="o${i}" operator="in" result="c${i}"/>`).reverse().join('');
    const merge = TRAIL_COPIES.map((_, i) => `<feMergeNode in="c${i}"/>`).reverse().join('');
    return `<filter id="capri-trail-${dir > 0 ? 'r' : 'l'}" x="-35%" y="-5%" width="170%" height="110%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="0.7" result="soft"/>${copies}<feMerge>${merge}<feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  };
  svg.innerHTML = parts(1) + parts(-1);
  (document.body || document.documentElement).append(svg);
}
const TRAIL = (dir) => {
  trailFilters();
  return `url(#capri-trail-${dir < 0 ? 'l' : 'r'})`;
};
// cyberpsychosis (Edgerunners, 1.9.0): chrome taking over, red split copies of her twitching around her
// (android.css .is-psycho moves them; this is how it stays on a pose drawing, poses.js)
const PSYCHO = 'drop-shadow(-3px 0 0 #ff1744cc) drop-shadow(3px 0 0 #00e5ff55) drop-shadow(0 0 6px #ff1744aa) contrast(1.12)';
const ALPHAS = [1, 0.85, 0.7, 0.55, 0.4];
// behind her see-through tiles: diagonal stripes, so you see through her
const SEE_THROUGH = 'repeating-linear-gradient(135deg, rgba(242,241,232,0.16) 0 6px, rgba(242,241,232,0.03) 6px 12px)';

const WORDS = {
  es: { title: 'Vestuario', outfits: 'Conjuntos', things: 'Accesorios', colors: 'Colores', effects: 'Efectos', fx: 'Efectos animados', soon: 'pronto', secret: 'secreto', mane: 'Melena', mask: 'Máscara', aura: 'Aura', alpha: 'Transparencia', gamerAlpha: 'En modo gamer', done: 'Listo', reset: 'Quitar todo', none: 'Nada', psycho: 'Ciberpsicosis', tap: 'Toca para ponérselo; otra vez para quitárselo.' },
  en: { title: 'Wardrobe', outfits: 'Outfits', things: 'Accessories', colors: 'Colors', effects: 'Effects', fx: 'Moving effects', soon: 'soon', secret: 'secret', mane: 'Mane', mask: 'Mask', aura: 'Aura', alpha: 'See-through', gamerAlpha: 'In gamer mode', done: 'Done', reset: 'Take it all off', none: 'None', psycho: 'Cyberpsychosis', tap: 'Tap to put it on her; again to take it off.' },
  fr: { title: 'Garde-robe', outfits: 'Tenues', things: 'Accessoires', colors: 'Couleurs', effects: 'Effets', fx: 'Effets animés', soon: 'bientôt', secret: 'secret', mane: 'Crinière', mask: 'Masque', aura: 'Aura', alpha: 'Transparence', gamerAlpha: 'En mode gamer', done: 'OK', reset: 'Tout enlever', none: 'Rien', psycho: 'Cyberpsychose', tap: 'Touche pour le lui mettre ; encore pour l’enlever.' },
  pt: { title: 'Guarda-roupa', outfits: 'Roupas', things: 'Acessórios', colors: 'Cores', effects: 'Efeitos', fx: 'Efeitos animados', soon: 'em breve', secret: 'segredo', mane: 'Juba', mask: 'Máscara', aura: 'Aura', alpha: 'Transparência', gamerAlpha: 'No modo gamer', done: 'Pronto', reset: 'Tirar tudo', none: 'Nada', psycho: 'Ciberpsicose', tap: 'Toque para colocar nela; de novo para tirar.' },
  ru: { title: 'Гардероб', outfits: 'Наряды', things: 'Аксессуары', colors: 'Цвета', effects: 'Эффекты', fx: 'Анимированные эффекты', soon: 'скоро', secret: 'секрет', mane: 'Грива', mask: 'Маска', aura: 'Аура', alpha: 'Прозрачность', gamerAlpha: 'В игровом режиме', done: 'Готово', reset: 'Снять всё', none: 'Нет', psycho: 'Киберпсихоз', tap: 'Нажми, чтобы надеть; ещё раз — снять.' },
  vi: { title: 'Tủ đồ', outfits: 'Trang phục', things: 'Phụ kiện', colors: 'Màu sắc', effects: 'Hiệu ứng', fx: 'Hiệu ứng chuyển động', soon: 'sắp có', secret: 'bí mật', mane: 'Bờm', mask: 'Mặt nạ', aura: 'Hào quang', alpha: 'Trong suốt', gamerAlpha: 'Ở chế độ game', done: 'Xong', reset: 'Cởi hết', none: 'Không', psycho: 'Cyberpsychosis', tap: 'Chạm để mặc cho cô ấy; chạm lần nữa để cởi.' },
  ja: { title: 'ワードローブ', outfits: '衣装', things: 'アクセサリー', colors: 'カラー', effects: 'エフェクト', fx: '動くエフェクト', soon: '近日', secret: 'シークレット', mane: 'たてがみ', mask: 'マスク', aura: 'オーラ', alpha: '透明度', gamerAlpha: 'ゲーマーモード時', done: '完了', reset: '全部外す', none: 'なし', psycho: 'サイバーサイコシス', tap: 'タップで着せて、もう一度で外すよ。' },
  de: { title: 'Kleiderschrank', outfits: 'Outfits', things: 'Accessoires', colors: 'Farben', effects: 'Effekte', fx: 'Bewegte Effekte', soon: 'bald', secret: 'geheim', mane: 'Mähne', mask: 'Maske', aura: 'Aura', alpha: 'Durchsichtig', gamerAlpha: 'Im Gamer-Modus', done: 'Fertig', reset: 'Alles ausziehen', none: 'Keins', psycho: 'Cyberpsychose', tap: 'Tippen zum Anziehen, nochmal zum Ausziehen.' },
  it: { title: 'Guardaroba', outfits: 'Outfit', things: 'Accessori', colors: 'Colori', effects: 'Effetti', fx: 'Effetti animati', soon: 'presto', secret: 'segreto', mane: 'Criniera', mask: 'Maschera', aura: 'Aura', alpha: 'Trasparenza', gamerAlpha: 'In modalità gamer', done: 'Fatto', reset: 'Togli tutto', none: 'Nessuno', psycho: 'Cyberpsicosi', tap: 'Tocca per metterglielo; di nuovo per toglierlo.' },
};

// ---------- drawing what goes on top (until its own drawing is in) ----------

const INK = '#0a0418';
const VIOLET = '#7b3cff';
// a filled polygon with her ink outline and the violet copy a little off it
function shard(g, pts, fill, { line = 1.2, echo = true, alpha = 1 } = {}) {
  const path = () => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  g.save();
  g.globalAlpha = alpha;
  if (echo) {
    g.save();
    g.translate(1.2, 1.2);
    path();
    g.strokeStyle = VIOLET;
    g.lineWidth = line;
    g.stroke();
    g.restore();
  }
  path();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.lineJoin = 'miter';
  g.stroke();
  g.restore();
}
const onMask = (g, fn) => {
  g.save();
  g.translate(MASK.x, MASK.y);
  g.rotate(MASK.rot);
  fn(g);
  g.restore();
};

const DRAW = {
  crown: (g) => shard(g, [[96, 30], [100, 10], [108, 22], [118, 4], [128, 22], [136, 10], [140, 30]], '#ffc21a'),
  catears: (g) => {
    shard(g, [[64, 46], [74, 10], [90, 40]], INK);
    shard(g, [[70, 42], [75, 20], [84, 38]], '#08f467', { echo: false, line: 0.6 });
    shard(g, [[150, 36], [168, 6], [176, 42]], INK);
    shard(g, [[156, 34], [167, 16], [171, 38]], '#08f467', { echo: false, line: 0.6 });
  },
  horns: (g) => {
    shard(g, [[86, 44], [70, 8], [78, 6], [98, 38]], '#1a1024');
    shard(g, [[150, 38], [168, 2], [176, 6], [162, 44]], '#1a1024');
  },
  halo: (g) => {
    g.save();
    g.strokeStyle = '#fff36a';
    g.lineWidth = 3.2;
    g.shadowColor = '#ffe14d';
    g.shadowBlur = 8;
    g.beginPath();
    g.ellipse(120, 10, 34, 6, -0.12, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  },
  bow: (g) => {
    shard(g, [[140, 112], [124, 100], [126, 122]], '#ffffff');
    shard(g, [[140, 112], [158, 98], [156, 124]], '#ffffff');
    shard(g, [[136, 108], [144, 108], [144, 116], [136, 116]], '#ff1744');
  },
  flower: (g) => {
    const cx = 100, cy = 118;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      shard(g, [[cx, cy], [cx + Math.cos(a - 0.35) * 12, cy + Math.sin(a - 0.35) * 12], [cx + Math.cos(a) * 15, cy + Math.sin(a) * 15], [cx + Math.cos(a + 0.35) * 12, cy + Math.sin(a + 0.35) * 12]], '#ffffff', { echo: i === 0 });
    }
    shard(g, [[cx - 3, cy - 3], [cx + 3, cy - 3], [cx + 3, cy + 3], [cx - 3, cy + 3]], '#ffc21a', { echo: false });
  },
  santahat: (g) => {
    shard(g, [[80, 40], [118, 2], [168, 18], [176, 40], [150, 30]], '#e0102f');
    shard(g, [[76, 36], [156, 28], [158, 44], [78, 50]], '#ffffff');
    shard(g, [[170, 34], [180, 30], [184, 40], [174, 46]], '#ffffff');
  },
  witchhat: (g) => {
    shard(g, [[66, 52], [176, 34], [180, 46], [70, 62]], '#1a1024');
    shard(g, [[96, 48], [122, 2], [132, 0], [150, 38]], '#1a1024');
    shard(g, [[98, 46], [150, 38], [151, 44], [99, 52]], '#08f467', { echo: false, line: 0.6 });
  },
  glasses: (g) => onMask(g, (m) => {
    shard(m, [[-15, -4], [-2, -6], [-3, 3], [-13, 4]], INK, { line: 0.8 });
    shard(m, [[2, -6], [16, -6], [14, 3], [3, 3]], INK, { line: 0.8 });
    m.fillStyle = '#ffffff';
    m.fillRect(-10, -4, 3, 1.4);
    m.fillRect(6, -4, 3, 1.4);
    m.fillStyle = INK;
    m.fillRect(-2, -4, 4, 1.4);
  }),
  visor: (g) => onMask(g, (m) => {
    shard(m, [[-20, -6], [20, -7], [22, 1], [-18, 3]], 'rgba(8,244,103,0.55)', { line: 0.8 });
    m.fillStyle = 'rgba(255,255,255,0.7)';
    for (let x = -16; x < 18; x += 5) m.fillRect(x, -3, 2.5, 0.8);
  }),
  headphones: (g) => onMask(g, (m) => {
    m.save();
    m.strokeStyle = INK;
    m.lineWidth = 2.6;
    m.beginPath();
    m.moveTo(-17, -2);
    m.lineTo(-14, -20);
    m.lineTo(14, -22);
    m.lineTo(18, -3);
    m.stroke();
    m.restore();
    shard(m, [[-24, -6], [-15, -8], [-14, 6], [-23, 7]], '#08f467', { line: 0.9 });
    shard(m, [[15, -8], [24, -7], [23, 6], [14, 6]], '#08f467', { line: 0.9 });
  }),
  scarf: (g) => {
    shard(g, [[100, 144], [138, 144], [140, 156], [98, 156]], '#e0102f');
    shard(g, [[124, 154], [134, 154], [138, 196], [126, 192]], '#e0102f');
    g.fillStyle = '#08f467';
    g.fillRect(100, 148, 38, 2);
  },
  choker: (g) => {
    shard(g, [[108, 147], [130, 145], [131, 149], [109, 151]], INK, { echo: false, line: 0.6 });
    shard(g, [[117, 149], [122, 149], [120, 154]], '#ff1744', { echo: false, line: 0.5 });
  },
  veil: (g) => {
    // sheer, falling from her tiara down both sides of her mane, wide
    shard(g, [[112, 112], [80, 120], [36, 190], [20, 262], [70, 246], [96, 210], [112, 160]], '#ffffff', { alpha: 0.5, line: 0.8 });
    shard(g, [[132, 108], [168, 116], [212, 186], [222, 258], [176, 246], [148, 206], [136, 156]], '#ffffff', { alpha: 0.5, line: 0.8 });
    shard(g, [[100, 116], [150, 104], [150, 112], [104, 124]], '#ffffff', { alpha: 0.7, echo: false, line: 0.6 });
    onMask(g, (m) => {
      shard(m, [[-12, -12], [-8, -18], [-4, -13], [0, -21], [4, -13], [8, -18], [12, -12]], '#e8e8f4', { line: 0.7 });
      m.fillStyle = '#08f467';
      m.fillRect(-1.2, -18, 2.4, 2.4);
    });
  },
  // (1.13.0) Christmas ones, to wear over any outfit (Emma: «los gorritos y esas cosas… en cualquier traje»). Drawn
  // on her mask's frame like the hats: x along her tilt, y up from the middle of her mask.
  xantlers: (g) => onMask(g, (m) => {
    m.scale(1.45, 1.45);
    m.translate(0, -2);
    m.save();
    m.strokeStyle = '#6b3b1f';
    m.lineWidth = 3;
    m.beginPath();
    m.arc(0, -8, 27, Math.PI * 1.12, Math.PI * 1.88);
    m.stroke();
    m.restore();
    for (const s of [-1, 1]) {
      shard(m, [[s * 20, -28], [s * 25, -50], [s * 22, -52], [s * 17, -40], [s * 13, -50], [s * 10, -48], [s * 14, -32]], '#e0952c');
      shard(m, [[s * 24, -42], [s * 33, -46], [s * 32, -43], [s * 25, -38]], '#e0952c', { echo: false, line: 0.7 });
    }
    for (const [x, y, c] of [[-26, -48, '#ff1744'], [-14, -50, '#ffc21a'], [14, -50, '#08f467'], [26, -48, '#00e5ff']]) {
      m.fillStyle = c; m.shadowColor = c; m.shadowBlur = 5;
      m.beginPath(); m.arc(x, y, 2.4, 0, 6.2832); m.fill();
    }
  }),
  nutcrackerhat: (g) => onMask(g, (m) => {
    m.scale(1.45, 1.45);
    m.translate(0, -2);
    shard(m, [[-15, -26], [-13, -54], [13, -54], [15, -26]], '#5a0818');
    shard(m, [[-16, -32], [16, -32], [16, -26], [-16, -26]], '#ffc21a', { echo: false, line: 0.7 });
    shard(m, [[-17, -26], [17, -26], [19, -21], [-19, -21]], INK, { echo: false, line: 0.7 });
    shard(m, [[-3, -44], [0, -50], [3, -44], [0, -38]], '#ffc21a', { echo: false, line: 0.5 });
    shard(m, [[8, -54], [24, -70], [21, -52]], '#ffffff', { line: 0.8 });
  }),
  snowcrown: (g) => onMask(g, (m) => {
    m.scale(1.45, 1.45);
    m.translate(0, -2);
    shard(m, [[-23, -30], [23, -30], [23, -25], [-23, -25]], '#cfeeff', { line: 0.9 });
    [-18, -9, 0, 9, 18].forEach((x, i) => shard(m, [[x - 4.5, -30], [x, -30 - (i % 2 ? 11 : 17)], [x + 4.5, -30]], '#9fe4ff', { line: 0.8 }));
    m.fillStyle = '#ffffff';
    for (const x of [-18, 0, 18]) { m.beginPath(); m.arc(x, -27.5, 1.4, 0, 6.2832); m.fill(); }
  }),
  xbeanie: (g) => onMask(g, (m) => {
    m.scale(1.45, 1.45);
    m.translate(0, -2);
    shard(m, [[-20, -28], [-17, -45], [0, -52], [17, -45], [20, -28]], '#e0102f');
    shard(m, [[-21, -32], [21, -32], [21, -24], [-21, -24]], '#ffffff');
    shard(m, [[-5, -53], [0, -60], [6, -55], [4, -48]], '#ffffff', { line: 0.9 });
  }),
  xlights: (g) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const a = i / 8; pts.push([96 + a * 48, 150 + Math.sin(a * Math.PI) * 24 + (i % 2) * 3]); }
    g.save();
    g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y - 2) : g.moveTo(x, y - 2)));
    g.stroke();
    pts.forEach(([x, y], i) => {
      const c = ['#ff1744', '#08f467', '#00e5ff', '#ffc21a'][i % 4];
      g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 6;
      g.beginPath(); g.ellipse(x, y + 2, 3, 4, 0, 0, 6.2832); g.fill();
    });
    g.restore();
  },
  candycane: (g) => {
    g.save();
    g.lineCap = 'round';
    const path = () => { g.beginPath(); g.moveTo(112, 238); g.lineTo(112, 204); g.arc(106, 204, 6, 0, Math.PI, true); };
    g.strokeStyle = INK; g.lineWidth = 7.5; path(); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; path(); g.stroke();
    g.strokeStyle = '#e0102f'; g.lineWidth = 5; g.setLineDash([3.5, 6]); path(); g.stroke();
    g.restore();
  },
  gift: (g) => {
    shard(g, [[100, 206], [134, 206], [134, 232], [100, 232]], '#e0102f');
    shard(g, [[114, 206], [120, 206], [120, 232], [114, 232]], '#ffc21a', { echo: false, line: 0.6 });
    shard(g, [[100, 216], [134, 216], [134, 221], [100, 221]], '#ffc21a', { echo: false, line: 0.6 });
    shard(g, [[117, 206], [108, 198], [112, 206]], '#ffc21a', { echo: false, line: 0.7 });
    shard(g, [[117, 206], [126, 198], [122, 206]], '#ffc21a', { echo: false, line: 0.7 });
  },
  bouquet: (g) => {
    shard(g, [[22, 216], [30, 232], [36, 214]], '#1fa85a', { echo: false });
    for (const [x, y] of [[20, 206], [30, 200], [38, 208], [26, 212], [34, 214]]) {
      shard(g, [[x - 5, y], [x, y - 5], [x + 5, y], [x, y + 5]], '#ff1744', { echo: false, line: 0.6 });
    }
    shard(g, [[28, 214], [34, 214], [36, 226], [26, 226]], '#ffffff', { echo: false, line: 0.5 });
  },
};

// ---------- the picture ----------

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function wardrobe({ cfg, setConfig, onToggle, community: host = null }) {
  const dev = window.dev;
  const capri = dev?.capri;
  if (!capri?.sprite) return null;
  const original = capri.sprite.image;
  // Which drawings are in comes from wardrobe/index.json (tools/fit-assets.py writes it); a picture is
  // only loaded when it's worn or her sheet is open (1.8.2: loading all ~60 at her start, with her 30
  // animations, was too much memory for some phones, whose WebView then kept restarting her page).
  const listed = new Set();
  const have = {}; // drawings loaded so far: { 'outfit-jinete': Image, 'acc-crown': Image }
  // (a host can give its own community skins: { list() → Promise<[...]>, picture(id) → Promise<URL|null> }, as the PC app does)
  const src = async (k) => (!k.startsWith('outfit-c-') ? `${WARDROBE}${k}.png`
    : host?.picture ? await host.picture(k.slice(9)) : `${SKINS}${k.slice(9)}.png`);
  const need = async (keys) => {
    // a community skin added since (from the store, while she was on): its list again
    // (1.13.11) and one changed since (its drawing replaced in the store: the phone's list says so by its digest): the list, and the new picture
    if (keys.some((k) => k.startsWith('outfit-c-'))) await community.load();
    await Promise.all(keys.filter((k) => listed.has(k) && !have[k]).map((k) =>
      src(k).then((u) => (u ? loadImage(u) : null)).catch(() => null).then((img) => {
        if (img) {
          // (1.13.1) a skin Emma marked «2 manos»: her own two arms stay as drawn
          if (k.startsWith('outfit-c-') && community.list.find((e) => e.id === k.slice(9))?.own2 === true) img.own2 = true;
          if (k.startsWith('outfit-c-')) img.comm = true; // (1.13.11) the stump rule in fitted() is for their drawings: her own outfits keep what they had
          if (k.startsWith('outfit-c-')) img.sha = community.list.find((e) => e.id === k.slice(9))?.sha256 || '';
          have[k] = img;
        } else listed.delete(k);
      })));
  };
  // (1.13.0) her community skins on this phone: [{id, name, author, method, …}]
  const community = {
    list: [],
    load: () => (host?.list ? Promise.resolve().then(() => host.list())
      : fetch(`${SKINS}index.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : []))).catch(() => [])
      .then((arr) => {
        for (const k of [...listed]) if (k.startsWith('outfit-c-')) listed.delete(k);
        community.list = (Array.isArray(arr) ? arr : []).filter((e) => e && /^[a-z0-9][a-z0-9-]{1,40}$/.test(e.id));
        for (const e of community.list) listed.add(`outfit-c-${e.id}`);
        for (const k of Object.keys(have)) {
          if (k.startsWith('outfit-c-') && !listed.has(k)) delete have[k];
          else if (k.startsWith('outfit-c-')) {
            const e = community.list.find((x) => x.id === k.slice(9));
            if (e?.sha256 && have[k].sha !== e.sha256) { delete have[k]; continue; } // (1.13.11) its drawing was replaced: the new one is loaded
            have[k].own2 = e?.own2 === true; // (re-marked since)
          }
        }
      }),
  };
  const worn = (l = look()) => [`outfit-${l.outfit}`, ...l.things.map((id) => `acc-${id}`)];
  const lang = () => (WORDS[dev.brain?.lang] ? dev.brain.lang : 'en');
  const t = () => WORDS[lang()];
  const look = () => ({ outfit: 'default', things: [], aura: 'none', fx: 'none', alpha: 1, gamerAlpha: 0.55, ...(cfg().look || {}), mane: 'default', mask: 'default' }); // (her colors don't change)
  const realUnlocked = () => new Set(cfg().unlocked || []); // what she really opened (the only thing that is ever saved)
  // (1.18 betas: «acceso maestro») everything secret shows open; nothing of it is saved
  const unlocked = () => (masterAccess() ? new Set([...catalog.outfits, ...catalog.accessories].map((x) => x.id)) : realUnlocked());

  // which drawings are in (once)
  const probing = Promise.all([
    fetch(`${WARDROBE}index.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch(`${WARDROBE}catalog.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]).then(([names, cat]) => {
    (Array.isArray(names) ? names : []).forEach((n) => listed.add(String(n)));
    catalog.outfits = Array.isArray(cat.outfits) ? cat.outfits : [];
    catalog.accessories = Array.isArray(cat.accessories) ? cat.accessories : [];
    // a drawing nobody wrote a row for yet is still hers: shown as an everyday one, the newest
    const latest = newest();
    for (const k of listed) {
      if (k.startsWith('outfit-c-') || k.startsWith('outfit-') === false && k.startsWith('acc-') === false) continue;
      const out = k.startsWith('outfit-');
      const id = k.slice(out ? 7 : 4);
      const list = out ? catalog.outfits : catalog.accessories;
      if (!list.some((e) => e.id === id)) list.push({ id, cat: 'casual', since: latest, n: { en: id.replace(/[-_]/g, ' ') }, ...(out ? {} : { slot: 'head' }) });
    }
  }).then(() => community.load());
  // (1.15.0) the community's effects too: drawn again when they're in, if the sheet is open
  loadCommunityFx().then(() => { if (el && !el.hidden) render(); });

  // her picture with all of it, sent to her shader
  let composing = Promise.resolve();
  // (1.13.11, Emma: «Pegasus sin cara… los ojos sí, pero la base de la cara se ve transparente») a community skin whose
  // face has its eyes but a hole under them (the helmet's chin) gets Capri's own dark face base there, so the stage
  // and the sky don't show through. Only when the eyes are drawn (opaque above) and the hole is really empty.
  function faceBase(g, w, h) {
    const kx = w / 240, ky = h / 420;
    const cx = 127 * kx, cy = 145 * ky, rx = 10 * kx, ry = 5.5 * ky;
    const x0 = Math.floor(cx - rx), y0 = Math.floor(cy - ry), bw = Math.ceil(rx * 2) + 1, bh = Math.ceil(ry * 2) + 1;
    const eyes = g.getImageData(Math.round(128 * kx), Math.round(136 * ky), 1, 1).data;
    if (eyes[3] < 200) return; // no face drawn above: not a face with a hole
    const d = g.getImageData(x0, y0, bw, bh);
    let empty = 0, total = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      if (((x + x0 - cx) / rx) ** 2 + ((y + y0 - cy) / ry) ** 2 > 1) continue;
      total++;
      if (d.data[(y * bw + x) * 4 + 3] < 128) empty++;
    }
    if (!total || empty < total * 0.3) return;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      if (((x + x0 - cx) / rx) ** 2 + ((y + y0 - cy) / ry) ** 2 > 1) continue;
      const i = (y * bw + x) * 4;
      if (d.data[i + 3] < 128) { d.data[i] = 20; d.data[i + 1] = 18; d.data[i + 2] = 28; d.data[i + 3] = 255; }
    }
    g.putImageData(d, x0, y0);
  }
  function apply() {
    composing = composing.then(async () => {
      await probing;
      const l = look();
      await need(worn(l));
      const base = have[`outfit-${l.outfit}`] ? fitted(have[`outfit-${l.outfit}`]) : original;
      const w = original.naturalWidth || original.width, h = original.naturalHeight || original.height;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(base, 0, 0, w, h);
      if (l.outfit.startsWith('c-')) faceBase(g, w, h);
      const own = !!base.own2;
      if (base !== original && !own) g.clearRect(220, 0, w - 220, h); // (nothing of an outfit past her cut-out)
      // behind her face first (veil), then the rest
      const order = ['veil', ...catalog.accessories.map((a) => a.id).filter((id) => id !== 'veil')];
      for (const id of order) {
        if (!l.things.includes(id)) continue;
        const pic = have[`acc-${id}`];
        if (pic) drawPicture(g, id, pic);
        else DRAW[id]?.(g);
      }
      c.own2 = own;
      c.raise = !own && l.outfit.startsWith('c-') ? 28 : 0; // (1.13.1) a community skin's arm may be drawn higher than hers
      c.community = l.outfit.startsWith('c-'); // (1.13.4) her red-hair look and mane movement are for HER drawing, not for theirs
      upload(c);
      style();
    }).catch((err) => console.warn('[capri] wardrobe', err));
    return composing;
  }
  // (1.12.0, community: "la ropa nueva… a Capri se le dislocan los brazos", "su brazo se separa") her picture has
  // only her reaching arm, and her shader draws the other one as it mirrored (sprite.js). Many outfits were
  // drawn with their own second arm (or its cuff) hanging on her right: it stood still, doubled, while her
  // mirrored arm moved over it. On her right, beside her body, what an outfit draws where she has nothing goes
  // (her own outline kept, a couple of pixels of margin).
  // (1.13.0, Emma: «algunos trajes están bug, se recortan mal») her reaching arm's band (SPRITE.armL) is what her
  // shader mirrors onto her right side. Pieces of an outfit that fall inside that band without being her arm (a
  // haori's hem, a cape's corner, a belt end) were mirrored too and floated beside her. Here, inside the band,
  // only what is joined to her hand (far left) or to her shoulder (its right edge) stays.
  const ARM_BAND = [[0, 208], [80, 168], [101, 145.8], [101, 184.1], [90, 192.3], [70, 200], [50, 215.8], [50, 264], [0, 264]];
  function pruneArm(d, w, h, kx, ky) {
    const m = document.createElement('canvas');
    m.width = w;
    m.height = h;
    const mg = m.getContext('2d', { willReadFrequently: true });
    mg.beginPath();
    ARM_BAND.forEach(([x, y], i) => (i ? mg.lineTo(x * kx, y * ky) : mg.moveTo(x * kx, y * ky)));
    mg.closePath();
    mg.fill();
    const band = mg.getImageData(0, 0, w, h).data;
    const inBand = (p) => band[p * 4 + 3] > 127 && d[p * 4 + 3] > 24;
    const seen = new Uint8Array(w * h);
    const stack = [];
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || !inBand(s)) continue;
      const cells = [];
      let keep = false;
      seen[s] = 1;
      stack.push(s);
      while (stack.length) {
        const p = stack.pop();
        cells.push(p);
        const x = p % w, y = (p - x) / w;
        if (x <= 36 * kx || x >= 98 * kx) keep = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (!seen[q] && inBand(q)) { seen[q] = 1; stack.push(q); }
        }
      }
      if (!keep) for (const p of cells) d[p * 4 + 3] = 0;
    }
  }
  // (1.13.0, Emma: «sigue el brazo derecho cortado: la mano suelta y falta el antebrazo») after clearing the band, what is
  // left of an outfit's own second arm (its hand, its cuff) floats alone on her right: pieces out there that aren't joined
  // to anything of her own go too.
  function dropIslands(d, w, h, kx, ky) {
    const seen = new Uint8Array(w * h);
    const stack = [];
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || d[s * 4 + 3] <= 24) continue;
      const cells = [];
      let minX = w, minY = h, maxY = 0;
      seen[s] = 1;
      stack.push(s);
      while (stack.length) {
        const p = stack.pop();
        cells.push(p);
        const x = p % w, y = (p - x) / w;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (!seen[q] && d[q * 4 + 3] > 24) { seen[q] = 1; stack.push(q); }
        }
      }
      if (minX >= 128 * kx && minY >= 130 * ky && maxY <= 270 * ky) for (const p of cells) d[p * 4 + 3] = 0;
    }
  }
  const fittedOutfits = new WeakMap();
  function fitted(img) {
    if (img.own2) return img;
    const hit = fittedOutfits.get(img);
    if (hit) return hit;
    let out = img;
    try {
      const w = original.naturalWidth || original.width, h = original.naturalHeight || original.height;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(original, 0, 0, w, h);
      const own = g.getImageData(0, 0, w, h).data;
      g.clearRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h);
      const d = px.data;
      const kx = w / 240, ky = h / 420; // (her picture's own size: SPRITE)
      const mine = (x, y) => own[(y * w + x) * 4 + 3] > 24;
      const near = (x, y) => {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && mine(xx, yy)) return true;
        }
        return false;
      };
      // (1.13.0, «algunos trajes se recortan mal»: Cazadora de demonios quedaba con la falda cortada en un
      // rectángulo) only inside where her shader draws the mirrored arm (the band, mirrored, a little wider),
      // not the whole side of her: a haori or a cape on her right is the outfit's own.
      const zone = document.createElement('canvas');
      zone.width = w;
      zone.height = h;
      const zg = zone.getContext('2d', { willReadFrequently: true });
      zg.beginPath();
      ARM_BAND.forEach(([x, y], i) => (i ? zg.lineTo((234 - x) * kx, y * ky) : zg.moveTo((234 - x) * kx, y * ky)));
      zg.closePath();
      zg.lineWidth = 9 * kx;
      zg.lineJoin = 'round';
      zg.fill();
      zg.stroke();
      const inZone = zg.getImageData(0, 0, w, h).data;
      for (let y = Math.round(140 * ky); y < Math.round(250 * ky); y++) {
        for (let x = Math.round(132 * kx); x < w; x++) {
          const i = (y * w + x) * 4;
          if (d[i + 3] < 8 || inZone[i + 3] < 100 || ((!img.comm || x < 140 * kx) && near(x, y))) continue; // (1.13.11) past her shoulder nothing stays for being near HER mane: a skin's stump of a second shoulder doubled the mirrored arm
          d[i + 3] = 0;
        }
      }
      pruneArm(d, w, h, kx, ky);
      dropIslands(d, w, h, kx, ky);
      g.putImageData(px, 0, 0);
      out = c;
    } catch {}
    fittedOutfits.set(img, out);
    return out;
  }
  // a drawing of a thing (assets): fitted to where the drawn one goes
  function drawPicture(g, id, pic) {
    const p = PLACE[id] || { at: [118, 60], w: 60 };
    const w = p.w, h = (w * pic.naturalHeight) / pic.naturalWidth;
    g.save();
    if (p.alpha) g.globalAlpha = p.alpha;
    if (p.behind) g.globalCompositeOperation = 'destination-over';
    if (p.m) {
      g.translate(MASK.x, MASK.y);
      g.rotate(MASK.rot);
      g.translate(p.m[0], p.m[1]);
    } else g.translate(p.at[0], p.at[1]);
    g.drawImage(pic, -w / 2, -h / 2, w, h);
    g.restore();
  }
  function upload(canvas) {
    const r = capri.sprite;
    const gl = r.gl;
    r.own = canvas.own2 === true;
    r.raise = canvas.raise || 0;
    r.community = canvas.community === true;
    r.image = canvas; // (after a GPU reset, this is the picture that goes back)
    if (!gl) return r.onPicture?.(canvas); // the app's own Vestuario screen (closet.js): no shader, a plain canvas
    const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
    if (!tex) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    // touches find her where she is now (a long dress, a hat)
    try {
      capri.alphaMap = capri.buildAlphaMap(canvas);
    } catch {}
  }
  // an aura and how see-through she is: on her canvas itself
  let fxl = null;
  function style() {
    const el = document.getElementById('sprite');
    if (!el) return;
    const l = look();
    const aura = AURAS.find(([id]) => id === l.aura)?.[1];
    el.style.filter = aura === 'trail' ? TRAIL(capri.facing || 1) : aura === 'psycho' ? PSYCHO : aura ? `drop-shadow(0 0 6px ${aura}) drop-shadow(0 0 2px ${aura})` : '';
    el.classList.toggle('is-psycho', aura === 'psycho');
    // (1.13.0) an effect moving around her
    try {
      const host = el.parentElement;
      if (host) {
        fxl ||= fxLayer(host, { paused: () => Boolean(cfg().saver && cfg().saverOn) });
        fxl.set(l.fx || 'none');
      }
    } catch (err) { console.warn('[capri] fx', err); }
    const alpha = cfg().gamer ? Math.min(l.alpha, l.gamerAlpha) : l.alpha;
    el.style.opacity = alpha < 1 ? String(alpha) : '';
  }

  function set(patch) {
    setConfig({ look: { ...look(), ...patch } });
    apply();
  }
  function toggleThing(id) {
    const l = look();
    const slot = slotOf(id);
    if (l.things.includes(id)) return set({ things: l.things.filter((x) => x !== id) });
    // one per place, except the head can have a hat and a flower… keep it simple: one per place, and the veil with anything
    const keep = l.things.filter((x) => x === 'veil' || id === 'veil' || slotOf(x) !== slot);
    set({ things: [...keep, id] });
  }

  // ---------- her sheet ----------
  let el = null, shade = null, tab = 'outfits';
  const filt = { outfits: 'all', things: 'all' }; // (the category chips)
  let shownKey = ''; // (which tab and filter were drawn last: a redraw of the same one keeps its scroll)
  let from = null; // where she was before she came up onto the sheet
  function open() {
    if (!el) build();
    render();
    // the pictures for its tiles, now that it's open (then shown)
    probing.then(() => need([...listed].filter((k) => !k.startsWith('wedding')))).then(() => { if (el && !el.hidden) render(); });
    el.hidden = false;
    shade.hidden = false;
    document.body.classList.add('is-dressing');
    onToggle?.();
    requestAnimationFrame(() => requestAnimationFrame(onStage));
  }
  function close() {
    if (!el || el.hidden) return;
    el.hidden = true;
    shade.hidden = true;
    document.body.classList.remove('is-dressing');
    onToggle?.();
    offStage();
    // only what she's wearing stays loaded
    const keep = new Set(worn());
    for (const k of Object.keys(have)) if (!keep.has(k)) delete have[k];
  }
  // While you dress her she stands on top of her sheet (or sits on it, when she's too big to stand
  // there), lit above its shade: every tap shows on her at once. She jumps back down when it closes.
  function onStage() {
    const dev = window.dev;
    const capri = dev?.capri;
    from = null;
    if (!capri?.teleport || !el || el.hidden || capri.hidden || capri.stowed || capri.dormant || cfg().icon || cfg().gamer) return;
    dev.notes?.feed(); // the sheet, as a ledge for her (notes.js snapshot)
    const r = { left: (innerWidth - el.offsetWidth) / 2, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
    const win = { id: 'wardrobe', x: r.left, y: r.top, w: r.width, h: r.height, max: false };
    from = { x: capri.pos.x, y: capri.pos.y, stance: capri.stance };
    const dx = r.width * 0.5;
    if (r.top - 420 * capri.scale > 28) {
      capri.teleport({ x: r.left + dx, y: r.top + 2 }, { stance: 'stand', perch: { id: 'wardrobe', dx }, face: 1 });
    } else if (capri.canSit?.(win)) capri.sitOn({ win, dx });
    else from = null;
  }
  function offStage() {
    const dev = window.dev;
    const capri = dev?.capri;
    dev?.notes?.feed();
    if (!capri || !from) return;
    const back = from;
    from = null;
    if (capri.perch?.id === 'wardrobe' || Math.abs(capri.pos.y - back.y) > 4) {
      capri.teleport({ x: back.x, y: capri.floor ?? back.y }, { stance: 'stand', perch: null, face: capri.facing });
    }
  }
  function build() {
    shade = document.createElement('div');
    shade.className = 'cmenu-shade wardrobe-shade';
    shade.hidden = true;
    shade.addEventListener('click', close);
    el = document.createElement('section');
    el.className = 'wardrobe';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    document.body.append(shade, el);
  }
  function render() {
    const w = t();
    const l = look();
    const open = unlocked();
    // (1.13.0, Emma: «te regresa al inicio») a tap redraws the tiles: stay where the list was (same tab and filter)
    const was = el.querySelector('.wardrobe__body');
    const keep = was && shownKey === `${tab}|${filt[tab] || ''}` ? { top: was.scrollTop, chips: was.querySelector('.wardrobe__chips')?.scrollLeft || 0 } : null;
    el.replaceChildren();
    const head = document.createElement('header');
    head.className = 'wardrobe__head';
    head.innerHTML = '<span class="wardrobe__title"></span><button type="button" class="wardrobe__done"></button>';
    head.querySelector('.wardrobe__title').textContent = `// ${w.title}`;
    const done = head.querySelector('.wardrobe__done');
    done.textContent = w.done;
    done.addEventListener('click', close);
    el.append(head);

    const tabs = document.createElement('nav');
    tabs.className = 'wardrobe__tabs';
    for (const [id, label] of [['outfits', w.outfits], ['things', w.things], ['effects', w.effects]]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wardrobe__tab';
      b.classList.toggle('is-on', tab === id);
      b.textContent = label;
      b.addEventListener('click', () => { tab = id; render(); });
      tabs.append(b);
    }
    el.append(tabs);

    const body = document.createElement('div');
    body.className = 'wardrobe__body';
    const tile = ({ label, on = false, locked = null, swatch = null, paint = null, click }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wardrobe__tile';
      b.classList.toggle('is-on', on);
      b.classList.toggle('is-locked', Boolean(locked));
      const pic = document.createElement('span');
      pic.className = 'wardrobe__pic';
      if (swatch) pic.style.background = swatch;
      if (paint) pic.append(paint);
      const name = document.createElement('span');
      name.className = 'wardrobe__name';
      name.textContent = label;
      b.append(pic, name);
      if (locked) {
        const tag = document.createElement('span');
        tag.className = 'wardrobe__lock';
        tag.replaceChildren(CapriIcons.el('lock', 12), ` ${locked}`);
        b.append(tag);
      } else b.addEventListener('click', click);
      return b;
    };
    const grid = (title) => {
      if (title) {
        const h = document.createElement('div');
        h.className = 'wardrobe__label';
        h.textContent = title;
        body.append(h);
      }
      const g = document.createElement('div');
      g.className = 'wardrobe__grid';
      body.append(g);
      return g;
    };

    // (1.13.0) filters by category, and what's new marked
    const cw = CAT_WORDS[lang()] || CAT_WORDS.en;
    const latest = newest();
    const isNew = (e) => e.since === latest && verKey(latest) >= verKey('1.13.0');
    const chips = (kind, rows, withCommunity) => {
      const ids = ['all', ...(rows.some(isNew) ? ['new'] : []), ...CAT_ORDER.filter((c) => rows.some((e) => e.cat === c)), ...(withCommunity && community.list.length ? ['community'] : [])];
      if (!ids.includes(filt[kind])) filt[kind] = 'all';
      const bar = document.createElement('div');
      bar.className = 'wardrobe__chips';
      for (const id of ids) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'wardrobe__chip';
        b.classList.toggle('is-on', filt[kind] === id);
        b.textContent = cw[id] || id;
        b.addEventListener('click', () => { filt[kind] = id; render(); });
        bar.append(b);
      }
      body.append(bar);
      return filt[kind];
    };
    const flag = (b, e) => {
      if (!isNew(e)) return b;
      const n = document.createElement('span');
      n.className = 'wardrobe__new';
      n.textContent = cw.new;
      b.append(n);
      return b;
    };
    const groups = (rows, f, add) => {
      const pick = f === 'new' ? rows.filter(isNew) : f === 'all' || f === 'community' ? rows : rows.filter((e) => e.cat === f);
      if (f === 'community') return;
      if (f === 'all') {
        for (const c of CAT_ORDER) {
          const part = pick.filter((e) => e.cat === c);
          if (!part.length) continue;
          const g = grid(cw[c]);
          part.forEach((e) => add(g, e));
        }
      } else {
        const g = grid(null);
        pick.forEach((e) => add(g, e));
      }
    };

    if (tab === 'outfits') {
      const rows = catalog.outfits.filter((o) => !o.secret || open.has(o.id));
      const f = chips('outfits', rows, true);
      groups(rows, f, (g, o) => {
        const id = o.id;
        const ready = id === 'default' || listed.has(`outfit-${id}`);
        g.append(flag(tile({
          label: nameOf(o, lang()),
          on: l.outfit === id,
          locked: ready ? null : w.soon,
          paint: thumb(ready ? (have[`outfit-${id}`] ? fitted(have[`outfit-${id}`]) : original) : null),
          click: () => { set({ outfit: id }); render(); },
        }), o));
      });
      // (1.13.0) the ones you added from the community store, with who drew them and how
      if (community.list.length && (f === 'all' || f === 'community')) {
        const ccw = COMMUNITY_WORDS[lang()] || COMMUNITY_WORDS.en;
        const g = grid(ccw.title);
        for (const e of community.list) {
          const id = `c-${e.id}`;
          const b = tile({
            label: textIn(e.name, lang()) || e.id,
            on: l.outfit === id,
            paint: thumb(have[`outfit-${id}`] ? fitted(have[`outfit-${id}`]) : original),
            click: () => { set({ outfit: id }); render(); },
          });
          const credit = document.createElement('span');
          credit.className = 'wardrobe__credit';
          credit.textContent = `${ccw.by} ${e.author || '?'} · ${e.method === 'mano' ? ccw.mano : ccw.ia}`;
          b.append(credit);
          g.append(b);
        }
      }
    } else if (tab === 'things') {
      const hint = document.createElement('p');
      hint.className = 'wardrobe__hint';
      hint.textContent = w.tap;
      body.append(hint);
      const rows = catalog.accessories.filter((a) => !a.secret || open.has(a.id));
      const f = chips('things', rows, false);
      groups(rows, f, (g, a) => {
        const id = a.id;
        const ready = listed.has(`acc-${id}`) || DRAW[id];
        g.append(flag(tile({
          label: nameOf(a, lang()),
          on: l.things.includes(id),
          locked: ready ? null : w.soon,
          paint: ready ? thingThumb(id) : null,
          click: () => { toggleThing(id); render(); },
        }), a));
      });
    } else {
      const here = () => (have[`outfit-${look().outfit}`] ? fitted(have[`outfit-${look().outfit}`]) : original);
      const an = AURA_NAMES[lang()] || AURA_NAMES.en;
      const g1 = grid(w.aura);
      for (const [id, color] of AURAS) {
        // (1.13.0) each aura on her herself, with room around her: the old round swatch was cut at its sides
        const pic = thumb(id === 'none' ? null : here());
        if (id === 'none') pic.style.opacity = '0.45';
        else pic.style.filter = color === 'trail' ? TRAIL(1) : color === 'psycho' ? PSYCHO : `drop-shadow(0 0 3px ${color}) drop-shadow(0 0 1px ${color})`;
        g1.append(tile({ label: id === 'none' ? w.none : id === 'sandevistan' ? 'Sandevistan' : id === 'psycho' ? w.psycho : an[id] || '', on: l.aura === id, paint: pic, click: () => { set({ aura: id }); render(); } }));
      }
      // (1.13.0) effects that move around her
      const fn = FX_NAMES[lang()] || FX_NAMES.en;
      const gf = grid(w.fx);
      gf.append(tile({ label: w.none, on: !l.fx || l.fx === 'none', paint: thumb(here()), click: () => { set({ fx: 'none' }); render(); } }));
      for (const id of FX_IDS) gf.append(tile({ label: fn[id], on: l.fx === id, paint: thumb(here(), id), click: () => { set({ fx: id }); render(); } }));
      // (1.15.0, Emma: «efectos de la comunidad… su sección») the ones the community made, after hers: by whom
      if (communityFx().length) {
        const ccw = COMMUNITY_WORDS[lang()] || COMMUNITY_WORDS.en;
        const gc = grid(ccw.title);
        for (const e of communityFx()) {
          const id = `c-${e.id}`;
          const b = tile({ label: textIn(e.name, lang()) || e.id, on: l.fx === id, paint: thumb(here(), id), click: () => { set({ fx: id }); render(); } });
          const credit = document.createElement('span');
          credit.className = 'wardrobe__credit';
          credit.textContent = `${ccw.by} ${e.author || '?'}`;
          b.append(credit);
          gc.append(b);
        }
      }
      // each one shows her as see-through as that, over stripes (1.9.0: they were empty)
      const g2 = grid(w.alpha);
      for (const a of ALPHAS) g2.append(tile({ label: `${Math.round(a * 100)}%`, on: Math.abs(l.alpha - a) < 0.01, swatch: SEE_THROUGH, paint: ghost(a), click: () => { set({ alpha: a }); render(); } }));
      const g3 = grid(w.gamerAlpha);
      for (const a of [1, 0.7, 0.55, 0.4, 0.25]) g3.append(tile({ label: `${Math.round(a * 100)}%`, on: Math.abs(l.gamerAlpha - a) < 0.01, swatch: SEE_THROUGH, paint: ghost(a), click: () => { set({ gamerAlpha: a }); render(); } }));
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'wardrobe__reset';
      reset.textContent = w.reset;
      reset.addEventListener('click', () => { set({ outfit: 'default', things: [], aura: 'none', fx: 'none', alpha: 1 }); render(); });
      body.append(reset);
    }
    el.append(body);
    shownKey = `${tab}|${filt[tab] || ''}`;
    if (keep) {
      body.scrollTop = keep.top;
      const bar = body.querySelector('.wardrobe__chips');
      if (bar) bar.scrollLeft = keep.chips;
    }
  }
  // her in what she wears now, as see-through as `a`
  function ghost(a) {
    const c = thumb(have[`outfit-${look().outfit}`] ? fitted(have[`outfit-${look().outfit}`]) : original);
    c.style.opacity = String(a);
    return c;
  }
  // a small picture of her in an outfit (or a padlock's silhouette)
  function thumb(img, fxId = null) {
    const c = document.createElement('canvas');
    const S = 3; // (drawn at three times its size: «se ven pixelados»)
    c.width = 60 * S;
    c.height = 96 * S;
    c.style.width = '60px';
    c.style.height = '96px';
    const g = c.getContext('2d');
    g.scale(S, S);
    if (img) {
      g.imageSmoothingQuality = 'high';
      g.filter = 'brightness(1.3) saturate(1.2)'; // (as bright as her shader shows it on her)
      g.drawImage(bothArms(img), 0, 0, img.naturalWidth || img.width, img.naturalHeight || img.height, 5, 5, 50, 88); // (1.10.0: both arms; 1.13.10: a margin all round, her mane reaches the picture's edge and the tile cut it)
      g.filter = 'none';
    }
    else {
      g.globalAlpha = 0.25;
      g.drawImage(original, 5, 5, 50, 88);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#9a96a8';
      g.fillRect(0, 0, 60, 96);
    }
    if (fxId) drawSample(c, fxId);
    return c;
  }
  // a thing, on its own, as it goes on her
  function thingThumb(id) {
    const c = document.createElement('canvas');
    c.width = 60;
    c.height = 60;
    const g = c.getContext('2d');
    const pic = have[`acc-${id}`];
    if (pic) {
      const k = Math.min(56 / pic.naturalWidth, 56 / pic.naturalHeight);
      g.drawImage(pic, (60 - pic.naturalWidth * k) / 2, (60 - pic.naturalHeight * k) / 2, pic.naturalWidth * k, pic.naturalHeight * k);
      return c;
    }
    // (1.12.0: "Cannot read properties of undefined (reading '2')" in a report: the things worn on her back had
    // no frame here, and the whole Accesorios list stopped drawing)
    const BOXES = { head: [60, 0, 130, 70], face: [96, 106, 52, 44], neck: [90, 136, 60, 70], hand: [4, 190, 48, 50], back: [0, 40, 240, 220] };
    const box = [...(BOXES[slotOf(id)] || BOXES.head)];
    if (id === 'veil') box.splice(0, 4, 10, 96, 220, 172);
    if (['xantlers', 'nutcrackerhat', 'snowcrown', 'xbeanie'].includes(id)) box.splice(0, 4, 78, 40, 90, 66);
    if (id === 'xlights') box.splice(0, 4, 88, 140, 64, 44);
    if (id === 'candycane') box.splice(0, 4, 90, 196, 40, 46);
    if (id === 'gift') box.splice(0, 4, 94, 194, 46, 44);
    const k = Math.min(60 / box[2], 60 / box[3]);
    g.translate((60 - box[2] * k) / 2, (60 - box[3] * k) / 2);
    g.scale(k, k);
    g.translate(-box[0], -box[1]);
    DRAW[id]?.(g);
    return c;
  }

  // what you put on her last time (nothing to redo when she's as she is)
  const l0 = look();
  if (l0.outfit !== 'default' || l0.things.length) apply();
  else style();
  return {
    open, close, apply, style,
    get isOpen() { return Boolean(el && !el.hidden); },
    // the easter egg's prize (wedding.js): unlocked, and on her
    unlock(ids) {
      const now = realUnlocked();
      ids.forEach((id) => now.add(id));
      setConfig({ unlocked: [...now] });
    },
    wear(patch) { set(patch); },
    // (tools/preview) open a tab
    tab(t) { tab = t; if (el) render(); },
    look,
    // (1.10.0, autodress.js) the outfits she has to put on now, and what one is called
    available: () => catalog.outfits.filter((o) => (o.id === 'default' || listed.has(`outfit-${o.id}`)) && (!o.secret || unlocked().has(o.id))).map((o) => o.id),
    outfitName: (id) => {
      const row = catalog.outfits.find((o) => o.id === id);
      if (!row && id.startsWith('c-')) return textIn(community.list.find((e) => `c-${e.id}` === id)?.name, lang()) || id;
      return row ? nameOf(row, lang()) : id;
    },
    // (1.13.0) the community skins on this phone changed (store.js): their list again, and her in what she wears
    async refreshCommunity() {
      await community.load();
      await loadCommunityFx({ force: true }); // (1.15.0) and the effects
      const l = look();
      const gone = {};
      if (l.outfit.startsWith('c-') && !listed.has(`outfit-${l.outfit}`)) gone.outfit = 'default';
      if (String(l.fx || '').startsWith('c-') && !communityFx().some((e) => `c-${e.id}` === l.fx)) gone.fx = 'none';
      if (Object.keys(gone).length) set(gone);
      else apply();
      if (el && !el.hidden) { await need([...listed].filter((k) => k.startsWith('outfit-c-'))); render(); }
    },
    get refresh() { return this.refreshCommunity; },
    community: () => community.list,
    has: (id) => listed.has(id),
    // a drawing of her (poses.js) as she is: her colors are her own
    paint: () => null,
    ready: () => probing,
    FACES,
  };
}
