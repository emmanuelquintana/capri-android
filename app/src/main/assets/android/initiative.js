// Her initiative (1.17): she asks about real things in your life, like a friend who remembers ("¿cómo te fue en el
// examen?"), once per thing and at a fitting moment. Two sources, both cheap:
//   - your calendar, ONLY if you already gave her the calendar permission and switch (Agenda.kt): what ended a few
//     hours ago and looks like something with an outcome (an exam, an interview, a trip…). One local sentence, no AI.
//   - what she remembers about you (memory.js): ONE small question to her AI at most every ~20 hours, and only if a
//     note looks like an event; her AI never sees notes about health, grief, money or breakups.
// Optional: Ajustes › Personalidad › «Su iniciativa» (off / a little / normal / a lot). Silent while she's hidden, asleep,
// in a call, in gamer, focus or zen mode, streaming, in a chat, over a bank app (she's hidden there) or at night. She never
// asks why you were away or makes you feel bad for it. Her call-mode initiative (callmode.js) is a different thing.

import { call } from './native.js';
import * as K from './initiative-core.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock
import * as M from './plans-core.js'; // (1.18) plans you mention in chat: luck the day of, how it went after
import { readBook } from './calendar-core.js';

const HOUR = 3600 * 1000;

const T = {
  es: { how: '¿Cómo te fue en «{title}»?', talk: 'Te cuento', later: 'Luego', luck: '¡Mucha suerte con «{title}»! Aquí estoy para lo que quieras.', thanks: 'Gracias' },
  en: { how: 'How did “{title}” go?', talk: 'Let me tell you', later: 'Later', luck: 'Good luck with “{title}”! I’m here if you need me.', thanks: 'Thanks' },
  fr: { how: 'Comment s’est passé « {title} » ?', talk: 'Je te raconte', later: 'Plus tard', luck: 'Bonne chance pour « {title} » ! Je suis là si tu as besoin de moi.', thanks: 'Merci' },
  pt: { how: 'Como foi «{title}»?', talk: 'Te conto', later: 'Depois', luck: 'Boa sorte com «{title}»! Estou aqui para o que precisar.', thanks: 'Obrigada' },
  ru: { how: 'Как прошло «{title}»?', talk: 'Расскажу', later: 'Позже', luck: 'Удачи с «{title}»! Я рядом, если что-нибудь понадобится.', thanks: 'Спасибо' },
  vi: { how: '“{title}” thế nào rồi?', talk: 'Mình kể nhé', later: 'Để sau', luck: 'Chúc bạn may mắn với “{title}”! Mình luôn ở đây nếu bạn cần.', thanks: 'Cảm ơn' },
  ja: { how: '「{title}」はどうだった？', talk: '話すね', later: 'あとで', luck: '「{title}」がんばってね！必要なときはいつでもそばにいるよ。', thanks: 'ありがとう' },
  de: { how: 'Wie war „{title}“?', talk: 'Ich erzähl’s dir', later: 'Später', luck: 'Viel Glück bei „{title}“! Ich bin da, wenn du mich brauchst.', thanks: 'Danke' },
  it: { how: 'Com’è andata «{title}»?', talk: 'Te lo racconto', later: 'Dopo', luck: 'In bocca al lupo con «{title}»! Ci sono se ti serve qualcosa.', thanks: 'Grazie' },
};

export function initiative({ cfg, setConfig, lang, readMemory, saveMemory, soonList = () => [] }) {
  const dev = window.dev;
  const { capri, panel, chat } = dev || {};
  if (!capri || !panel || !chat) return null;
  const level = () => (K.LEVELS.includes(cfg().initiative) ? cfg().initiative : K.DEFAULT_LEVEL);
  const done = () => (Array.isArray(readMemory().asked) ? readMemory().asked : []);
  let busy = false;

  const free = () => !capri.hidden && !capri.stowed && !capri.dormant && !capri.busy && !chat.open && !chat.turn && !panel.current
    && !dev.wardrobe?.isOpen && !cfg().gamer && !cfg().streaming && cfg().perfMode !== 'lite' && !window.capriSaving
    && !dev.focus?.on() && !dev.callmode?.active && !window.capriCooking // (1.18) no nags while she cooks with you && !window.capriPracticing // (1.18) no nags while she practices with you
    && !lockedLine(); // (1.17) locked: she asks nothing from your memory or calendar

  const ask = (line, key) => {
    setConfig({ initiativeAt: Date.now() });
    saveMemory({ asked: K.KEEP(done(), key) }); // once per thing, whatever you answer
    capri.perform?.('hop');
    const t = T[lang()] || T.en;
    panel.say({
      kind: 'done',
      face: 'look',
      line,
      hold: 25000,
      actions: [{ id: 'talk', label: t.talk, primary: true }, { id: 'later', label: t.later }],
      onAction: async (id) => {
        if (id !== 'talk') return;
        await chat.start?.();
        chat.opening = line; // her question is how the chat begins: her AI knows what she asked
      },
    });
  };

  // (1.18) the plans you mentioned (plans.js) and the events of your own agenda; never throws
  const soon = () => {
    try {
      const list = soonList();
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  const ownEvents = () => {
    try {
      return readBook(localStorage.getItem('capri.calendar')).events;
    } catch {
      return [];
    }
  };

  // (1.18) «¡Mucha suerte!»: she wishes you luck the day of a plan. Her line only, no chat opened, no AI.
  const wish = (line, key) => {
    setConfig({ initiativeAt: Date.now() });
    saveMemory({ asked: K.KEEP(done(), key) }); // once per plan, whatever you answer
    capri.perform?.('hop');
    const t = T[lang()] || T.en;
    panel.say({ kind: 'done', face: 'happy', line, hold: 20000, actions: [{ id: 'ok', label: t.thanks, primary: true }] });
  };

  // (1.18) the luck check, before the gap gate: 7:00 to 21:59, 3 h after her last word, and only a wish of luck
  async function luckTick(now) {
    const hour = new Date(now).getHours();
    if (level() === 'off' || hour < 7 || hour > 21 || now - (Number(cfg().initiativeAt) || 0) < 3 * HOUR || !free()) return false;
    const p = [M.pick(soon(), done(), now), M.pickBook(ownEvents(), done(), now)].find((x) => x?.kind === 'luck');
    if (!p) return false;
    busy = true;
    try {
      // zen mode (Zen.kt): she doesn't talk on her own, not even to wish you luck
      const zen = await call('zen:state').catch(() => null);
      if (zen?.on || !free()) return false;
      const t = T[lang()] || T.en;
      wish(t.luck.replace('{title}', p.m.title), p.key);
      return true;
    } finally {
      busy = false;
    }
  }

  async function tick() {
    if (busy || document.hidden || level() === 'off') return;
    const now = Date.now();
    if (await luckTick(now)) return;
    if (!K.due({ level: level(), now, last: Number(cfg().initiativeAt) || 0, hour: new Date(now).getHours() }) || !free()) return;
    busy = true;
    try {
      // zen mode (Zen.kt): she doesn't talk on her own
      const zen = await call('zen:state').catch(() => null);
      if (zen?.on || !free()) return;
      const t = T[lang()] || T.en;
      // 1. the calendar: nothing without the permission and switch you gave (the answer is empty then)
      const events = await call('agenda:recent').catch(() => []);
      const event = K.pickEvent(Array.isArray(events) ? events : [], done(), now);
      if (event) {
        const title = event.title.replace(/\s+/g, ' ').trim().slice(0, 50);
        return ask(t.how.replace('{title}', title), K.eventKey(event));
      }
      // 1b. (1.18) a plan you mentioned, or your own agenda: how did it go (its luck was wished above, if it was due)
      const how = [M.pick(soon(), done(), now), M.pickBook(ownEvents(), done(), now)].find((x) => x?.kind === 'how');
      if (how) return ask(t.how.replace('{title}', how.m.title), how.key);
      // 2. what she remembers: one small question to her AI, at most every ~20 h
      if (cfg().longMemory === false || ['claude'].includes(cfg().provider)) return;
      if (!K.aiDue(now, Number(cfg().initiativeAiAt) || 0)) return;
      const notes = K.candidates(readMemory().facts, done());
      if (!notes.length) return;
      const status = await window.host.chatStatus().catch(() => ({ ok: false }));
      if (!status.ok) return; // (tried again at the next tick)
      setConfig({ initiativeAiAt: now });
      const day = new Intl.DateTimeFormat('en', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(now));
      const res = await window.host.chatSend({ id: `initiative-${now}`, messages: K.prompt({ notes, today: day, lang: dev.brain?.lang || lang(), name: cfg().userName }), background: true }).catch(() => null);
      if (!res?.ok || !free()) return;
      const got = K.parseAnswer(res.text, notes);
      if (got) ask(got.question, got.key);
    } finally {
      busy = false;
    }
  }

  // the first time a while after she starts, never right away
  if (!cfg().initiativeAt) setConfig({ initiativeAt: Date.now() - 6 * 3600 * 1000 });
  setInterval(tick, 5 * 60 * 1000);
  return { tick };
}
