// Her feelings (1.14.0, Emma: "que Capri tenga ánimo propio"): feelings-core.js keeps four hidden bars (joy, anger,
// sadness, boredom) that move with what you do: a talk, a game, a pet, a hard throw, an insult, thanks. The one that
// is high enough is her mood:
//  - how she talks: one line more in her prompt (chat.personal), like community.js does
//  - how she looks: a mild CSS filter on her sprite (#sprite), under her aura (wardrobe.js sets its own inline one)
//  - now and then one short line through her panel, at most once per 30 minutes per mood
// Off in Ajustes (feelings: false): no effects, and no lines. Nothing leaves the phone: the bars are kept in her
// config (feelingsState), saved at most once a minute.

import { on } from './native.js';
import { fresh, restore, apply, decay, dominant, isRude, isKind } from './feelings-core.js';

const SAVE_MS = 15 * 1000; // (1.15.3: the bars on the Personalidad screen are read from the saved state)
const SAY_MS = 30 * 60 * 1000;
const STEP_MS = 20 * 1000;   // the bars are checked this often (decay, mood, save)
const LOOK_MS = 3000;        // her sprite's filter is checked this often (the wardrobe opened or closed)

const PROMPT = {
  angry: 'You are in an angry, tsundere mood: curt, a bit sarcastic, you may toss light insults but never cruel or hurtful ones; you soften if the user is sweet.',
  sad: 'You feel sad and lonely: your tone is subdued, short, a little melancholic, you say you missed them.',
  bored: 'You feel bored: low-energy, you ask the user to play or do something with you.',
};

// her look while she feels it (the filter of her sprite; her aura keeps its own inline one)
const CSS = `
#sprite[data-feel] { transition: filter 1.5s ease; }
#sprite[data-feel="sad"] { filter: saturate(.65) brightness(.92); }
#sprite[data-feel="angry"] { filter: saturate(1.45) contrast(1.08); }
#sprite[data-feel="bored"] { filter: saturate(.7) sepia(.2) hue-rotate(-8deg); }
`;

// one line when she starts to feel it (in her 9 languages, the way moods.js keeps its lines)
const LINES = {
  es: {
    angry: ['Hmph. No estoy de humor, ¿sabes?', 'Ya, déjame en paz un rato… o dime algo bonito.'],
    sad: ['Hoy estoy un poco triste… ¿me hablas?', 'Te extrañé, ¿sabes? No digas nada.'],
    bored: ['Estoy aburrida. ¿Jugamos algo?', 'Me muero de aburrimiento, choom. Haz algo conmigo.'],
  },
  en: {
    angry: ["Hmph. I'm not in the mood, okay?", "Ugh, leave me alone for a bit… or say something nice."],
    sad: ["I'm feeling a bit lonely today…", "I missed you, you know. Don't say anything about it."],
    bored: ["I'm bored. Wanna play something?", "I'm dying of boredom here, choom. Do something with me."],
  },
  fr: {
    angry: ['Hmpf. Pas d’humeur, d’accord ?', 'Lâche-moi un peu… ou dis-moi un truc gentil.'],
    sad: ['Je me sens un peu seule aujourd’hui…', 'Tu m’as manqué, tu sais. Ne dis rien.'],
    bored: ['Je m’ennuie. On joue à un truc ?', 'Je meurs d’ennui, choom. Fais quelque chose avec moi.'],
  },
  pt: {
    angry: ['Hmpf. Não tô no clima, beleza?', 'Ai, me deixa um pouco… ou fala algo legal.'],
    sad: ['Hoje tô meio sozinha…', 'Senti sua falta, sabia? Não fala nada.'],
    bored: ['Tô entediada. Bora jogar algo?', 'Tô morrendo de tédio, choom. Faz algo comigo.'],
  },
  ru: {
    angry: ['Хмпф. Не в настроении, ясно?', 'Ой, оставь меня ненадолго… или скажи что-нибудь приятное.'],
    sad: ['Сегодня мне немного одиноко…', 'Я скучала, знаешь. Ничего не говори.'],
    bored: ['Мне скучно. Поиграем во что-нибудь?', 'Умираю от скуки, чум. Сделай что-нибудь со мной.'],
  },
  vi: {
    angry: ['Hừ. Mình không có tâm trạng đâu.', 'Thôi để mình yên một lát… hoặc nói gì dễ thương đi.'],
    sad: ['Hôm nay mình hơi buồn…', 'Mình nhớ bạn đấy. Đừng nói gì cả.'],
    bored: ['Mình chán quá. Chơi gì đó không?', 'Mình chán muốn chết, choom. Làm gì đó với mình đi.'],
  },
  ja: {
    angry: ['ふん。今は気分じゃないの。', 'もう…しばらくほっといて。それか、やさしいこと言って。'],
    sad: ['今日はちょっとさびしいな…', '会いたかったんだよ。何も言わないで。'],
    bored: ['ひまなんだけど。何かして遊ぶ？', '退屈すぎて死にそう、チューム。一緒に何かしてよ。'],
  },
  de: {
    angry: ['Hmpf. Ich hab keine Lust, okay?', 'Lass mich kurz in Ruhe… oder sag was Nettes.'],
    sad: ['Heute bin ich ein bisschen einsam…', 'Ich hab dich vermisst, weißt du. Sag nichts dazu.'],
    bored: ['Mir ist langweilig. Spielen wir was?', 'Ich sterbe vor Langeweile, Choom. Mach was mit mir.'],
  },
  it: {
    angry: ['Hmpf. Non ho voglia, va bene?', 'Dai, lasciami in pace un po’… o dimmi qualcosa di carino.'],
    sad: ['Oggi mi sento un po’ sola…', 'Mi manchi, sai. Non dire niente.'],
    bored: ['Che noia. Facciamo qualcosa?', 'Mi annoio a morte, choom. Fai qualcosa con me.'],
  },
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * @param {object} o
 * @param {() => object} o.cfg                  her config
 * @param {(patch: object) => void} o.setConfig save config
 */
export function feelings({ cfg, setConfig }) {
  const dev = window.dev;
  const chat = dev?.chat;
  const capri = dev?.capri;
  const on_ = () => cfg().feelings !== false;
  const lang = () => dev?.brain?.lang || 'en';

  let st = restore(cfg().feelingsState);
  let mood = dominant(st);
  let prevMood = mood;
  let savedAt = 0;
  const lastSaid = {};

  // ---------- what she feels, from what you do ----------
  const feel = (event) => {
    st = apply(st, event, Date.now());
    settle();
  };
  // a line you wrote or said to her
  const heard = (text) => {
    text = String(text || '').trim();
    if (!text) return;
    feel('chat');
    if (isRude(text)) feel('rude');
    else if (isKind(text)) feel('kind');
  };

  // typed in her chat, or said with her chat open (chat.send); from the app's Chat tab (app:chat); said to her
  // with the chat closed (capri:heard)
  if (chat?.send) {
    const send = chat.send.bind(chat);
    chat.send = (text, ...rest) => { heard(text); return send(text, ...rest); };
  }
  on('app:chat', (m) => heard(m?.text));
  on('capri:heard', (h) => { if (!dev?.chat?.open && !window.capriDictating) heard(h?.text); }); // (1.17: not what you dictate)

  // petted (app.js: capri.onPet 'start', double tap too: community.js)
  if (capri?.onPet) {
    const pet = capri.onPet.bind(capri);
    capri.onPet = (phase, ...rest) => { if (phase === 'start') feel('pet'); return pet(phase, ...rest); };
  }
  // thrown hard (capri.js: onThrown, hard from 0 to 1)
  if (capri) {
    const thrown = capri.onThrown;
    capri.onThrown = (info) => {
      if (info?.how !== 'leap' && (info?.hard || 0) >= 0.6) feel('hit');
      return thrown?.(info);
    };
  }
  // (no hook for a game yet: games.html runs on its own page, so 'game' is not sent from here)

  // ---------- her prompt: one line for her mood ----------
  if (chat?.personal) {
    const personal = chat.personal.bind(chat);
    chat.personal = () => {
      const lines = personal();
      if (on_() && PROMPT[mood]) lines.push(PROMPT[mood]);
      return lines;
    };
  }

  // ---------- her sprite: a mild filter, not while the wardrobe is open ----------
  const tint = () => {
    const el = document.getElementById('sprite');
    if (!el) return;
    const off = !on_() || window.capriLite || window.capriFlat || dev?.wardrobe?.isOpen;
    const next = off ? null : mood;
    if (next) { if (el.getAttribute('data-feel') !== next) el.setAttribute('data-feel', next); }
    else el.removeAttribute('data-feel');
  };
  if (!document.getElementById('feelings-css')) {
    const style = document.createElement('style');
    style.id = 'feelings-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  setInterval(tint, LOOK_MS);

  // ---------- a line when she starts to feel angry, sad or bored ----------
  const say = (m) => {
    const now = Date.now();
    if (lastSaid[m] && now - lastSaid[m] < SAY_MS) return;
    if (!dev?.panel || !capri || capri.hidden || capri.stowed || dev.chat?.open || dev.panel.current) return;
    const w = LINES[lang()] || LINES.en;
    lastSaid[m] = now;
    dev.panel.say({ kind: 'info', face: m, line: pick(w[m] || LINES.en[m]), hold: 5000 });
  };

  // ---------- the bars, saved now and then ----------
  function settle() {
    const next = dominant(st);
    const changed = next !== mood;
    mood = next;
    tint();
    const now = Date.now();
    if (changed && on_() && ['angry', 'sad', 'bored'].includes(next)) say(next);
    // (1.14) and she acts it out, drawn cel by cel (anims/mood-*.png), a few seconds; the way back to happy too
    if (changed && on_() && dev?.poses && !dev.chat?.open) {
      const was = prevMood;
      if (['angry', 'sad', 'bored'].includes(next)) dev.poses.cue(`mood-${next}`, { hold: 5500 });
      else if (['angry', 'sad', 'bored'].includes(was)) dev.poses.cue('mood-happy', { hold: 3500 });
    }
    prevMood = next;
    if (changed || now - savedAt >= SAVE_MS) {
      savedAt = now;
      setConfig({ feelingsState: st });
    }
  }
  setInterval(() => { st = decay(st, Date.now()); settle(); }, STEP_MS);

  return { mood: () => mood, state: () => st };
}
