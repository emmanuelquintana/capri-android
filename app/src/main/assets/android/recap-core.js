// Tu recap (1.16.0): the core of the recap. An ES module with no bridge: it turns the numbers of a snapshot
// (Recap.kt) into slides, works out the persona, fills the texts of each language (words-recap.js) and draws the
// share card (1080 × 1920 PNG) on a canvas. recap.js brings the numbers and the buttons; PC and iOS reuse this file.
import { WORDS_RECAP, GAME_NAMES } from './words-recap.js';

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const CARD = { w: 1080, h: 1920 };
export const EMMA = {
  tiktok: 'https://www.tiktok.com/@emma180516_',
  instagram: 'https://www.instagram.com/emmanuel__torre',
};

const LOCALE = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

export const langOf = (code) => (LANGS.includes(code) ? code : 'es');
const num = (v) => Number(v) || 0;

/** A text of the words in [lang], falling back to en, then es. Vars fill {name}, {n}… */
export function tr(lang, path, vars = {}) {
  const get = (l) => path.split('.').reduce((o, k) => o?.[k], WORDS_RECAP[l]);
  const s = [lang, 'en', 'es'].map(get).find((x) => typeof x === 'string');
  if (s == null) return path;
  // (un marcador sin valor se queda: segments() lo cambia por el número, que se cuenta en la pantalla)
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (vars[k] == null ? '' : String(vars[k])) : m));
}

/** Numbers as the phone's language writes them ("1.234" in de, "1,234" in en). */
export const fmt = (n, lang) => num(n).toLocaleString(LOCALE[lang] || 'es-MX');

/** A template ("Llevamos {n} días") as parts: text, and numbers to count up (n is the counted one). */
export function segments(template, vars, counted = ['n', 'p', 'c', 'k', 'm']) {
  const out = [];
  let last = 0;
  const re = /\{(\w+)\}/g;
  let m;
  while ((m = re.exec(template))) {
    if (m.index > last) out.push({ t: 'text', v: template.slice(last, m.index) });
    const key = m[1];
    if (counted.includes(key) && vars[key] != null && !Number.isNaN(Number(vars[key]))) out.push({ t: 'num', v: num(vars[key]) });
    else out.push({ t: 'text', v: vars[key] == null ? '' : String(vars[key]) });
    last = m.index + m[0].length;
  }
  if (last < template.length) out.push({ t: 'text', v: template.slice(last) });
  return out;
}

export function gameName(id, lang) {
  return GAME_NAMES[lang]?.[id] || GAME_NAMES.en[id] || GAME_NAMES.es[id] || id || '';
}

/**
 * The persona: the one counter that's highest. Weights, simple and written down here on purpose:
 * chat 1 per message, voice 1 per time, pets 1 per pat, games 1 per game, music 1 per song, focus = activities
 * + minutes of focus / 25. Under 5 in everything (the sum) she is «Recién llegado/a». Ties go in this order.
 */
export const PERSONAS = ['chat', 'voice', 'games', 'focus', 'music', 'pets'];
export function persona(snap) {
  const scores = {
    chat: num(snap.chat),
    voice: num(snap.voice),
    games: num(snap.games),
    focus: num(snap.acts) + num(snap.focusMin) / 25,
    music: num(snap.music),
    pets: num(snap.pets),
  };
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  if (total < 5) return { key: 'new', score: total };
  let best = PERSONAS[0];
  for (const k of PERSONAS) if (scores[k] > scores[best]) best = k;
  return { key: best, score: scores[best] };
}

/**
 * The slides of your recap (design §2). A slide with nothing to say (a zero) is left out, except intro, days,
 * persona and share. A new user (opened on fewer than two days) gets the short version.
 * Each slide: { id, kind, tpl (text with {n}…), vars, event (her phrase's eventId), say (words), image, ... }.
 */
export function buildSlides(snap, { lang = 'es', name = '' } = {}) {
  const L = langOf(lang);
  const n = (k) => num(snap[k]);
  const who = String(name || '').trim();
  const slides = [];
  const hi = who ? tr(L, 'intro.hi', { name: who }) : tr(L, 'intro.hiNone');
  slides.push({
    id: 'intro', kind: 'intro', tpl: tr(L, 'intro.head'), vars: {}, sub: `${hi} ${tr(L, 'intro.sub')}`,
    name: who, event: 'recap.intro_1', say: tr(L, 'say.intro_1'), image: 'capri-full.png',
  });
  const daysTpl = n('daysUsed') < 2 ? tr(L, 'newUser') : tr(L, 'days.head');
  slides.push({
    id: 'days', kind: 'stat', tpl: daysTpl, vars: { n: n('daysTogether') }, sub: n('daysUsed') < 2 ? '' : tr(L, 'days.sub', { n: n('daysUsed') }),
    event: 'recap.days', say: tr(L, 'say.days'), image: 'face-love.png',
  });
  if (n('daysUsed') < 2) {
    slides.push(personaSlide(snap, L));
    slides.push(shareSlide(L));
    return slides;
  }
  if (n('chat') > 0) slides.push({
    id: 'chat', kind: 'stat', tpl: tr(L, 'chat.head'), vars: { n: n('chat') }, sub: n('convos') > 0 ? tr(L, 'chat.sub', { c: n('convos') }) : '',
    event: 'recap.chat', say: tr(L, 'say.chat'), image: 'face-look.png',
  });
  if (n('voice') > 0) slides.push({
    id: 'voice', kind: 'stat', tpl: tr(L, 'voice.head'), vars: { n: n('voice') }, sub: n('pets') > 0 ? tr(L, 'voice.sub', { p: n('pets') }) : '',
    event: 'recap.voice', say: tr(L, 'say.voice'), image: 'face-laugh.png',
  });
  slides.push(n('games') > 0
    ? {
      id: 'play', kind: 'stat', tpl: tr(L, 'play.head'), vars: { n: n('games') },
      sub: n('topGame') ? tr(L, 'play.sub', { game: gameName(snap.topGame, L), k: n('topGameTimes') }) : '',
      event: 'recap.play', say: tr(L, 'say.play'), image: 'face-wink.png',
    }
    : {
      id: 'play', kind: 'stat', tpl: tr(L, 'play.noneHead'), vars: {}, sub: tr(L, 'play.noneSub'),
      event: 'recap.play', say: tr(L, 'say.play'), image: 'face-wink.png',
    });
  if (n('acts') > 0 || n('focusMin') > 0 || n('music') > 0) slides.push({
    id: 'focus', kind: 'stat',
    tpl: n('acts') > 0 ? tr(L, 'focus.head') : tr(L, 'music.head'),
    vars: n('acts') > 0 ? { n: n('acts') } : { n: n('music') },
    sub: n('focusMin') > 0 ? tr(L, 'focus.sub', { m: n('focusMin') }) : '',
    extra: n('acts') > 0 && n('music') > 0 ? tr(L, 'music.head', { n: n('music') }) : '',
    event: 'recap.focus', say: tr(L, 'say.focus'), image: 'face-focus.png',
  });
  if (n('streak') >= 2) slides.push({
    id: 'streak', kind: 'stat', tpl: tr(L, 'streak.head'), vars: { n: n('streak') }, sub: tr(L, 'streak.sub'),
    event: 'recap.streak', say: tr(L, 'say.streak'), image: 'face-surprised.png',
  });
  slides.push(personaSlide(snap, L));
  slides.push(shareSlide(L));
  return slides;
}

function personaSlide(snap, L) {
  const p = persona(snap);
  const label = WORDS_RECAP[L].persona.names[p.key] || tr(L, `persona.names.${p.key}`);
  return {
    id: 'persona', kind: 'persona', tpl: tr(L, 'persona.head'), vars: {}, label, personaKey: p.key,
    sub: '', event: `recap.persona_${p.key}`, say: tr(L, `say.persona_${p.key}`), image: 'face-many.png',
  };
}

function shareSlide(L) {
  return {
    id: 'share', kind: 'share', tpl: tr(L, 'share.head'), vars: {}, sub: tr(L, 'share.reminder'),
    event: 'recap.share', say: tr(L, 'say.share'), image: 'capri-face.png',
  };
}

/** The persona's name for a key (what the card and the persona slide show). */
export function personaName(key, lang) {
  const L = langOf(lang);
  return tr(L, `persona.names.${key}`);
}

/** The caption to share (design §3), and the reminder to tag Emma. */
export const caption = (lang) => tr(langOf(lang), 'caption');
export const reminder = (lang) => tr(langOf(lang), 'share.reminder');

/** The timeline of «Cómo hemos crecido»: [{ v, icon, text }], in the order of recap-growth.json. */
export function growthItems(growth, lang) {
  const L = langOf(lang);
  const list = Array.isArray(growth?.milestones) ? growth.milestones : [];
  return list.map((m) => ({
    v: String(m.v),
    icon: m.icon || '',
    text: m.t?.[L] || m.t?.en || m.t?.es || '',
  }));
}

/** Loads the card's pictures (the page gives its own base URL, e.g. '../capri/assets/capri/'). */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image ${src}`));
    img.src = src;
  });
}

/**
 * The share card: 1080 × 1920, drawn on [canvas]. [data]: { lang, name, snap, face (an image, optional), logo (optional) }.
 * Its words are the same in every language the app has; the numbers are the ones of the snapshot.
 */
export function drawCard(canvas, { lang = 'es', name = '', snap = {}, face = null } = {}) {
  const L = langOf(lang);
  const ctx = canvas.getContext('2d');
  const { w, h } = CARD;
  canvas.width = w;
  canvas.height = h;
  const font = (size, weight = 700) => `${weight} ${size}px "Chakra Petch", "Segoe UI", system-ui, sans-serif`;
  const mono = (size) => `500 ${size}px "JetBrains Mono", ui-monospace, Consolas, monospace`;

  // the background: her yellow, her pink, the ink
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#fcee08');
  g.addColorStop(0.42, '#ff3b7f');
  g.addColorStop(1, '#0d0c09');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // a grid of lines, as in her screens
  ctx.strokeStyle = 'rgba(13,12,9,0.08)';
  ctx.lineWidth = 2;
  for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  const ink = '#0d0c09';
  const paper = '#f3f2e9';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  ctx.font = mono(40);
  ctx.fillText('CAPRI', 80, 140);
  ctx.textAlign = 'right';
  ctx.fillText(`v${snap.version || ''}`, w - 80, 140);
  ctx.textAlign = 'left';

  ctx.font = font(104);
  wrap(ctx, tr(L, 'card.title'), 80, 300, w - 160, 116);
  if (name) {
    ctx.font = font(72, 600);
    ctx.fillStyle = paper;
    wrap(ctx, String(name), 80, 470, w - 160, 84);
  }

  // her face, big, in the middle
  if (face) {
    const fh = 520;
    const fw = (face.naturalWidth / face.naturalHeight) * fh || fh;
    ctx.drawImage(face, w - fw - 40, 420, fw, fh);
  }

  // the four numbers, in a dark panel
  ctx.fillStyle = 'rgba(13,12,9,0.88)';
  ctx.fillRect(60, 1180, w - 120, 480);
  const cells = [
    [snap.daysTogether, tr(L, 'card.days')],
    [snap.chat, tr(L, 'card.chats')],
    [snap.voice, tr(L, 'card.voices')],
    [snap.games || snap.streak, snap.games ? tr(L, 'card.games') : tr(L, 'card.streak')],
  ];
  cells.forEach(([value, label], i) => {
    const x = 110 + (i % 2) * 470;
    const y = 1270 + Math.floor(i / 2) * 230;
    ctx.fillStyle = '#fcee08';
    ctx.font = font(150);
    ctx.fillText(fmt(value, L), x, y);
    ctx.fillStyle = paper;
    ctx.font = mono(34);
    wrap(ctx, label, x, y + 60, 420, 42);
  });

  // her persona
  const p = persona(snap);
  ctx.fillStyle = '#fcee08';
  ctx.font = mono(40);
  ctx.fillText(`${tr(L, 'card.persona').toUpperCase()}`, 80, 1730);
  ctx.fillStyle = paper;
  ctx.font = font(78);
  ctx.fillText(personaName(p.key, L), 80, 1812);

  // the tags, at the very bottom (two lines when they don't fit)
  ctx.fillStyle = paper;
  ctx.font = mono(28);
  wrap(ctx, tr(L, 'card.tags'), 80, 1868, w - 160, 36);
  return canvas;
}

// A line of text, broken at the spaces to fit [maxW]; the lines go down by [lh] from (x, y).
function wrap(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}
