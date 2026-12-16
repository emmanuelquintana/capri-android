// Tu recap (1.16.1): the core of the recap. An ES module with no bridge: it turns the numbers of a snapshot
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

// her animation for each persona (anims/ in her assets; recap-anim.js falls back to wave when one isn't drawn)
const PERSONA_ANIM = { chat: 'talk', voice: 'listen', games: 'gamer-play', focus: 'keyboard', music: 'guitar', pets: 'love', new: 'wave' };

/**
 * The slides of your recap (design §2, 1.16.1: always at least six, and never a picture of a face: her animations).
 * Always these nine, in this order: intro, know (how well she knows you), days, chat (messages and times we talked),
 * play, focus (activities and music), streak, persona, share. A slide with nothing yet (a zero, a new user) is not
 * left out: it says so warmly («Aún no…, ¿empezamos?»).
 * Each slide: { id, kind, anim (her strip's name), tpl (text with {n}…), vars, sub, lines (more paragraphs), name,
 * event (her phrase's eventId, when she has one), say (the words, shown when the pack has no recording) }.
 */
export function buildSlides(snap, { lang = 'es', name = '' } = {}) {
  const L = langOf(lang);
  const n = (k) => num(snap[k]);
  const who = String(name || '').trim();
  const fresh = n('daysUsed') < 2; // (opened on fewer than two days: the words say «apenas empezamos»)
  const slides = [];

  const hi = who ? tr(L, 'intro.hi', { name: who }) : tr(L, 'intro.hiNone');
  slides.push({
    id: 'intro', kind: 'intro', anim: 'wave', tpl: tr(L, 'intro.head'), vars: {}, sub: `${hi} ${tr(L, 'intro.sub')}`,
    name: who, event: 'recap.intro_1', say: tr(L, 'say.intro_1'),
  });

  // what she knows about you: the facts she keeps (CapriSettings.facts), three of them as «Recuerdo que…»
  const knowCount = n('factsCount');
  const facts = (Array.isArray(snap.facts) ? snap.facts : []).map((f) => String(f || '').trim()).filter(Boolean).slice(0, 3);
  slides.push({
    id: 'know', kind: 'know', anim: 'listen', name: who,
    tpl: knowCount > 0 ? tr(L, 'know.head') : tr(L, 'know.headNone'), vars: { n: knowCount },
    sub: who ? tr(L, 'know.call', { name: who }) : tr(L, 'know.noName'),
    lines: knowCount > 0 ? facts.map((f) => tr(L, 'know.fact', { f })) : [tr(L, 'know.none')],
    event: '', say: '',
  });

  slides.push({
    id: 'days', kind: 'stat', anim: 'love', tpl: tr(L, 'days.head'), vars: { n: n('daysTogether') },
    sub: fresh ? tr(L, 'newUser') : tr(L, 'days.sub', { n: fmt(n('daysUsed'), L) }),
    event: 'recap.days', say: tr(L, 'say.days'),
  });

  // messages and the times we talked (by voice) in one slide
  const chats = n('chat');
  const talks = n('voice');
  const convos = n('convos');
  // (an empty slide has no phrase of hers: her lines are about what there is, so none would contradict «aún no»)
  let chatSlide;
  if (chats > 0) {
    const extra = [talks > 0 ? tr(L, 'chat.sub', { v: fmt(talks, L) }) : '', convos > 0 ? tr(L, 'chat.convos', { c: fmt(convos, L) }) : ''];
    chatSlide = { tpl: tr(L, 'chat.head'), vars: { n: chats }, sub: extra.filter(Boolean).join(' '), event: 'recap.chat', say: tr(L, 'say.chat') };
  } else if (talks > 0) {
    chatSlide = { tpl: tr(L, 'voice.head'), vars: { n: talks }, sub: tr(L, 'chat.onlyVoice'), event: 'recap.voice', say: tr(L, 'say.voice') };
  } else {
    chatSlide = { tpl: tr(L, 'chat.none'), vars: {}, sub: tr(L, 'chat.noneSub'), event: '', say: '' };
  }
  slides.push({ id: 'chat', kind: 'stat', anim: 'talk', ...chatSlide });

  const games = n('games');
  slides.push(games > 0
    ? {
      id: 'play', kind: 'stat', anim: 'game-cheer', tpl: tr(L, 'play.head'), vars: { n: games },
      sub: snap.topGame ? tr(L, 'play.sub', { game: gameName(snap.topGame, L), k: fmt(n('topGameTimes'), L) }) : '',
      event: 'recap.play', say: tr(L, 'say.play'),
    }
    : {
      id: 'play', kind: 'stat', anim: 'game-cheer', tpl: tr(L, 'play.noneHead'), vars: {}, sub: tr(L, 'play.noneSub'),
      event: '', say: '',
    });

  const acts = n('acts');
  const mins = n('focusMin');
  const music = n('music');
  let focus;
  if (acts > 0) {
    focus = {
      anim: 'keyboard', tpl: tr(L, 'focus.head'), vars: { n: acts },
      sub: mins > 0 ? tr(L, 'focus.sub', { m: fmt(mins, L) }) : '',
      lines: music > 0 ? [tr(L, 'music.head', { n: fmt(music, L) })] : [],
    };
  } else if (music > 0) {
    focus = {
      anim: 'guitar', tpl: tr(L, 'music.head'), vars: { n: music },
      sub: mins > 0 ? tr(L, 'focus.sub', { m: fmt(mins, L) }) : '', lines: [],
    };
  } else {
    focus = {
      anim: 'keyboard', tpl: tr(L, 'focus.none'), vars: {}, sub: tr(L, 'focus.noneSub'),
      lines: mins > 0 ? [tr(L, 'focus.sub', { m: fmt(mins, L) })] : [],
    };
  }
  if (acts > 0 || music > 0) Object.assign(focus, { event: 'recap.focus', say: tr(L, 'say.focus') });
  else Object.assign(focus, { event: '', say: '' });
  slides.push({ id: 'focus', kind: 'stat', ...focus });

  const streak = n('streak');
  slides.push(streak >= 2
    ? {
      id: 'streak', kind: 'stat', anim: 'dance', tpl: tr(L, 'streak.head'), vars: { n: streak }, sub: tr(L, 'streak.sub'),
      event: 'recap.streak', say: tr(L, 'say.streak'),
    }
    : {
      id: 'streak', kind: 'stat', anim: 'idle-stretch', tpl: tr(L, 'streak.none'), vars: {}, sub: tr(L, 'streak.noneSub'),
      event: '', say: '',
    });

  const p = persona(snap);
  slides.push({
    id: 'persona', kind: 'persona', anim: PERSONA_ANIM[p.key] || 'wave', tpl: tr(L, 'persona.head'),
    vars: { p: WORDS_RECAP[L].persona.names[p.key] || tr(L, `persona.names.${p.key}`) }, sub: '',
    personaKey: p.key, event: `recap.persona_${p.key}`, say: tr(L, `say.persona_${p.key}`),
  });

  slides.push({
    id: 'share', kind: 'share', anim: 'party', tpl: tr(L, 'share.head'), vars: {}, sub: tr(L, 'share.reminder'),
    event: 'recap.share', say: tr(L, 'say.share'),
  });
  return slides;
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

/**
 * The share card: 1080 × 1920, drawn on [canvas]. [data]: { lang, name, snap, face (her picture, a canvas or an image:
 * one cel of her animation, no frame; optional) }. Its words are the same in every language the app has; the numbers
 * are the ones of the snapshot.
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
    wrap(ctx, String(name), 80, 545, w - 160, 84); // (below a title of two lines, as in English)
  }

  // her, big, on the right (one cel of her animation: no frame, no square)
  if (face) {
    const fh = 520;
    const fw = ((face.naturalWidth || face.width) / (face.naturalHeight || face.height)) * fh || fh;
    ctx.drawImage(face, w - fw - 40, 420, fw, fh);
  }

  // the four numbers, in a dark panel
  ctx.fillStyle = 'rgba(13,12,9,0.88)';
  ctx.fillRect(60, 1130, w - 120, 530); // (the numbers' tops sit inside it)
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
