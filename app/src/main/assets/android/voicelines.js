// (1.11.0) Capri Voice V8: her own recorded phrases (CapriVoice.kt), on the moments made for them.
//
// The rule (Emma's): a visual moment stays visual; a spoken moment plays its phrase; her AI's answers are
// said word for word as her AI wrote them (Ears.kt plays a phrase for one only if it's exactly the same
// words); her sound effects (voice.js) stay as they are. So only some of the lines she already says here
// (a pat, a throw, back after a while, a goodbye) become one of her phrases, now and then, and when one
// does, the bubble shows the words she really says. Without her packs, or with her voice off, nothing
// changes: the same line as always, shown.
//
// Her phrases are found by the catalog's own ids (eventId, from the V8 pack's manifest), never by file.

import { call, send, on } from './native.js';
import { cutin } from './moods.js';
import { talkLevel, talkFactors, tuned, greetingFits, isBirthdayGreeting, hiLine } from './voicelines-core.js';
export { talkLevel, talkFactors, tuned };

const LOCALES = { es: 'es-MX', en: 'en-US' };

// her moments → the V8 events that fit them (eventId, or its family: "pet" is pet.original-02, -03…),
// how often she says one instead of the usual line, and how long before another of the same
// (1.11.8, Emma: "no se escuchan tan frecuente las voces pregrabadas") more often, and on more of her moments:
// 1.11.7 used 9 of her 100 phrases' kinds, on 4 of 10 pats; now her hello, her idle thoughts, the start and the
// end of a chat, a lost connection, a game and a reminder have theirs too.
const MOMENTS = {
  pet: { events: ['pet'], chance: 0.85, every: 25e3 },
  drag: { events: ['drag'], chance: 0.8, every: 25e3 },
  move: { events: ['move', 'gesture'], chance: 0.7, every: 30e3 },
  anger: { events: ['anger'], chance: 1, every: 60e3 },
  back: { events: ['greeting.return'], chance: 1, every: 5 * 60e3 },
  hello: { events: ['greeting'], chance: 1, every: 30 * 60e3 },
  morning: { events: ['morning'], chance: 1, every: 3 * 3600e3 },
  bye: { events: ['goodbye'], chance: 1, every: 0 },
  night: { events: ['night', 'sleep'], chance: 1, every: 0 },
  idle: { events: ['spontaneous', 'company', 'gesture'], chance: 0.6, every: 3 * 60e3 },
  chatStart: { events: ['chat-start'], chance: 0.8, every: 5 * 60e3, chat: true },
  chatEnd: { events: ['chat-end'], chance: 0.7, every: 5 * 60e3, chat: true },
  // (1.12.0) the app's Chat tab: the first message after a while gets one, then now and then
  chatWait: { events: ['chat-start.original-05', 'company.original-06'], chance: 0.5, every: 3 * 60e3, first: true, chat: true, anywhere: true },
  offline: { events: ['offline.offline', 'offline.original-01'], chance: 1, every: 10 * 60e3 },
  game: { events: ['game.focus'], chance: 1, every: 10 * 60e3 },
  gameBack: { events: ['game.return'], chance: 1, every: 10 * 60e3 },
  reminder: { events: ['reminder.original-01', 'reminder.n113-01', 'reminder.n113-02'], chance: 1, every: 10 * 60e3 },
  done: { events: ['task.done'], chance: 0.8, every: 5 * 60e3 },
  // (1.12.0) called by her name while she dozed: she wakes up ("¿Ya es hora de levantarse?")
  wake: { events: ['wake'], chance: 1, every: 60e3 },
  // (1.11.8, Emma: "añade la frase guardada de vez en cuando de tienes un mensaje o tienes una notificación")
  // (1.12.0, "no he escuchado lo del mensaje"): more often, the first one always, and also with the app open
  message: { events: ['notification.original-04'], chance: 0.6, every: 3 * 60e3, first: true, anywhere: true },
  notice: { events: ['notification.original-01'], chance: 0.5, every: 4 * 60e3, first: true, anywhere: true },
  // (1.15.7) new «Noticias y avances»: always said (she only gets here when something new came)
  news: { events: ['news.new'], chance: 1, every: 0, first: true, anywhere: false },
  // (1.16.0) her reactions to what she sees («Uy, eso se ve feo…»), one family per emotion; not wired to a caller yet
  lookScared: { events: ['look.scared'], chance: 1, every: 2 * 60e3, anywhere: true },
  lookSad: { events: ['look.sad'], chance: 1, every: 2 * 60e3, anywhere: true },
  lookHappy: { events: ['look.happy'], chance: 1, every: 2 * 60e3, anywhere: true },
  lookBored: { events: ['look.bored'], chance: 1, every: 2 * 60e3, anywhere: true },
  // (1.16.0) her concentration timer's lines («A concentrarse, tú puedes», «Pausa, te la ganaste»); not wired yet
  focusStart: { events: ['focus.start'], chance: 1, every: 60e3, anywhere: true },
  focusDone: { events: ['focus.done'], chance: 1, every: 60e3, anywhere: true },
  focusBreak: { events: ['focus.break'], chance: 1, every: 60e3, anywhere: true },
  // (1.17, «Capri te avisa cuando te llaman») her recorded call lines (call.* in the 9.10.0 pack); the Kotlin side plays them
  callIn: { events: ['call'], chance: 1, every: 0, first: true, anywhere: true },
  // (1.17.x, «saluda por su nombre») now and then «Buenos días, Ana.»: her greeting of the hour (hi.* in her pack) and her
  // recorded name, said only, the bubble shows the same words. Only when her pack has her name; made by hiTick below.
  hiName: { events: ['hi'], chance: 0.5, every: 20 * 60e3, first: true, anywhere: false },
};
// (1.16.0) the moment for a tone of her face (scared, sad, happy, bored), or null for anything else
const TONE_MOMENT = { scared: 'lookScared', sad: 'lookSad', happy: 'lookHappy', bored: 'lookBored' };
export function momentFor(tone) {
  return TONE_MOMENT[tone] || null;
}
// the lines of hers that are those moments (lines.js), wherever she says them from
const POOLS = {
  pet: ['pet.high', 'pet.low', 'pet.enough'],
  drag: ['thrown.ow', 'thrown.fun', 'thrown.screen', 'thrown.ledge', 'thrown.feet', 'thrown.again'],
  anger: ['thrown.angry'],
  move: ['thrown.dodge', 'screens.hello'],
  back: ['bond.back', 'bond.missed'],
  hello: ['hello', 'online', 'custom.onlineName'],
  idle: ['idle', 'gaze', 'uplink', 'bond.idle'],
  chatStart: ['chat.hello', 'chat.again'],
  offline: ['pc.offline'],
  game: ['pc.game'],
  gameBack: ['pc.gameBack'],
  reminder: ['remind.nowBare'],
  done: ['remind.doneLine'],
};
// never two of her phrases closer than the level's gap (9 s by default; 20 s when she talks less, 7 s when more)
// (Agenda.kt) the ones she says on her own: quiet while a focus block runs (focus.js). Her answers to you (a pat, a
// chat, a reminder of yours) still come.
const ON_HER_OWN = ['idle', 'morning', 'offline', 'game', 'gameBack', 'message', 'notice', 'news', 'hiName'];
// (1.17) a call ringing (Kotlin: call:incoming / call:ended, from CapriNotifications) counts as quiet for a while, at most 3 min
let ringingAt = 0;
// (1.17) her phone's «No molestar» (voice:quiet, asked at most every 30 s)
let phoneQuietAt = 0;
let phoneQuietOn = false;
const phoneQuiet = () => {
  const now = Date.now();
  if (now - phoneQuietAt > 30e3) {
    phoneQuietAt = now;
    call('voice:quiet').then((v) => { phoneQuietOn = v === true; }).catch(() => {});
  }
  return phoneQuietOn;
};

export function voiceLines({ cfg, lang }) {
  const dev = window.dev;
  if (!dev?.panel) return null;
  const { panel } = dev;
  let catalog = {};
  const load = (c) => { catalog = c && typeof c === 'object' ? c : {}; };
  call('voice:packs').then(load).catch(() => {});
  on('voice:packs', load);

  const last = {};      // moment → when
  const lastClip = {};  // moment → the phrase before (not the same twice in a row)
  let lastAny = 0;
  let seq = 0;

  const locale = () => LOCALES[lang()] || null;
  // (1.17) she says these on her own (ON_HER_OWN) only when she is awake, no call is on, the phone isn't on «No molestar»
  // and she isn't hidden (the words of an answer to you still come)
  const quiet = () => Boolean(dev.capri?.dormant || dev.callmode?.active || (ringingAt && Date.now() - ringingAt < 180e3) || phoneQuiet());
  const allowed = (inChat = false, anywhere = false, own = false) => {
    const c = cfg();
    return c.speak !== false && c.voiceClips !== false && !c.gamer && (inChat || !dev.chat?.open)
      && (own ? !dev.capri?.hidden && !quiet() : anywhere || !dev.capri?.hidden);
  };
  // (1.12.0) her catalog in her log once it's here (how many phrases per language)
  const counted = () => Object.entries(catalog).map(([k, v]) => `${k} ${v?.length || 0}`).join(', ') || 'none';
  setTimeout(() => send('log', { level: 'I', text: `voice: her phrases ${counted()}` }), 4000);

  // one phrase for that moment, if her pack for this language has one (and now is a good time)
  // (1.17.x) pick: an optional filter on the clips that fit (hiName: the greeting of this hour)
  const phrase = (moment, force = false, pick = null) => {
    const base = MOMENTS[moment];
    const loc = locale();
    const list = loc && catalog[loc];
    if (!base || !list?.length) return null;
    const own = ON_HER_OWN.includes(moment);
    if (!allowed(base.chat, base.anywhere, own)) return null;
    if (own && dev.focus?.on()) return null;
    // (1.17) how often she talks: the setting's level (Poco / Normal / Mucho)
    const rule = tuned(base, cfg().talk);
    const gap = talkFactors(cfg().talk).gap;
    const now = Date.now();
    const firstTime = rule.first && !last[moment];
    if (!force && !firstTime && (now - lastAny < gap || now - (last[moment] || 0) < rule.every || Math.random() > rule.chance)) return null;
    // (1.13.0) with Christmas mode on, now and then a pat gets her Christmas one
    const events = moment === 'pet' && cfg().xmas && Math.random() < 0.4 ? ['xmas.pet'] : rule.events;
    const fits = list.filter((c) => events.some((e) => c.eventId === e || c.eventId.startsWith(`${e}.`)) && (!pick || pick(c)));
    const fresh = fits.filter((c) => c.id !== lastClip[moment]);
    const pool = fresh.length ? fresh : fits;
    if (!pool.length) return null;
    const clip = pool[Math.floor(Math.random() * pool.length)];
    last[moment] = lastAny = now;
    lastClip[moment] = clip.id;
    return clip;
  };

  const speak = (clip) => {
    const id = `clip-${++seq}`;
    send('log', { level: 'I', text: `voice: her phrase ${clip.id}` }); // (1.12.0: in her log, to know they play)
    send('voice:say', { id, text: clip.text, lang: locale(), clip: clip.id, kind: 'event' });
    return id;
  };

  // which moment a line of hers is (its pool in lines.js)
  const poolOf = (line) => {
    const t = dev.brain?.t;
    if (!t || !line) return null;
    for (const [moment, paths] of Object.entries(POOLS)) {
      for (const path of paths) {
        const pool = path.split('.').reduce((o, k) => o?.[k], t);
        if (Array.isArray(pool) && pool.includes(line)) return moment;
      }
    }
    return null;
  };

  // her lines: one that is such a moment may become her phrase (shown as she says it)
  const say = panel.say.bind(panel);
  panel.say = (msg = {}) => {
    // (1.11.8) her chat's hello is a moment too (the words in her bubble become the ones she says)
    const pool = !msg.reply && !msg.guide && poolOf(msg.line);
    const moment = msg.chat ? (pool === 'chatStart' && pool) : pool;
    const clip = moment && phrase(moment);
    if (!clip) return say(msg);
    // (her chat's panel stays until you close it: hold null is kept)
    const shown = say({ ...msg, line: clip.text, hold: msg.hold === null ? null : Math.max(msg.hold || 0, clip.ms + 1500) });
    if (shown !== false) speak(clip);
    return shown;
  };

  // (1.11.7) CI only (a debug build's service sends it, CapriService FLOWTEST): one of her lines from that pool
  // of lines.js, said the way she says it (panel.say, so as a moment of hers), to check her phrase plays
  on('debug:moment', ({ pool = '' } = {}) => {
    const list = pool.split('.').reduce((o, k) => o?.[k], dev.brain?.t);
    const line = Array.isArray(list) ? list[0] : null;
    console.log(`[capri] debug moment ${pool} line=${line ? 'yes' : 'no'} catalog=${Object.keys(catalog).join(',')} allowed=${allowed()}`);
    if (line) panel.say({ kind: 'info', face: 'angry', line });
  });

  // (1.11.8) the end of a chat where you talked: her goodbye for it, shown and said
  const chat = dev.chat;
  let talked = false;
  if (chat?.send && chat?.close) {
    const sendIt = chat.send.bind(chat);
    chat.send = function (...args) { talked = true; return sendIt(...args); };
    const closeIt = chat.close.bind(chat);
    chat.close = function (...args) {
      const was = chat.open && talked;
      talked = false;
      const out = closeIt(...args);
      if (was) {
        setTimeout(() => {
          const clip = phrase('chatEnd');
          if (!clip) return;
          const shown = say({ kind: 'info', face: 'smug', line: clip.text, hold: clip.ms + 1500 });
          if (shown !== false) speak(clip);
        }, 600);
      }
      return out;
    };
  }

  // her phrase's own gesture as it starts (the catalog's animationHint): her cut-ins, her wave
  const CUTS = { angry: 'angry', cry: 'cry', love: 'love', sleepy: 'sleepy' };
  on('voice:event', (e = {}) => {
    if (e.state === 'VOICE_STARTED' && e.source === 'clip') {
      dev.voiceTalking = true;
      if (CUTS[e.hint]) cutin(CUTS[e.hint]);
    } else if (['VOICE_FINISHED', 'VOICE_CANCELLED', 'VOICE_ERROR', 'VOICE_UNAVAILABLE'].includes(e.state)) {
      dev.voiceTalking = false;
    }
  });

  // (1.13.0, Emma: "modo Navidad") with the mode on she says her Christmas phrases now and then (xmas.* in her pack:
  // idle, snow, gift, and on the day itself the eve, Christmas, New Year), turning it on or off has its own, and
  // without a pack for this language a few lines of text
  const XMAS_TEXT = {
    es: ['Hace frío en la pantalla… ¿ya tienes chocolate caliente?', 'Me encantan las lucecitas. Brillan casi como yo.', 'Mira cómo cae la nieve. Qué tranquilidad.'],
    en: ['It\'s cold on the screen… got any hot chocolate?', 'I love the little lights. They glow almost like me.', 'Look how the snow falls. So peaceful.'],
    fr: ['Il fait froid sur l\'écran… un chocolat chaud ?', 'J\'adore les petites lumières. Elles brillent presque comme moi.', 'Regarde la neige tomber. Quelle paix.'],
    pt: ['Está frio na tela… já tem chocolate quente?', 'Adoro as luzinhas. Brilham quase como eu.', 'Olha a neve caindo. Que calma.'],
    ru: ['На экране холодно… у тебя есть горячий шоколад?', 'Обожаю огоньки. Светятся почти как я.', 'Смотри, как падает снег. Так спокойно.'],
    vi: ['Màn hình lạnh quá… bạn có sô-cô-la nóng chưa?', 'Mình thích mấy bóng đèn nhỏ. Chúng sáng gần như mình.', 'Nhìn tuyết rơi kìa. Yên bình ghê.'],
    ja: ['画面が寒いね…ホットチョコある？', 'ちいさなライト、好き。私みたいに光ってる。', '雪が降ってるよ。静かだね。'],
    de: ['Auf dem Bildschirm ist es kalt… hast du heiße Schokolade?', 'Ich liebe die kleinen Lichter. Sie leuchten fast wie ich.', 'Sieh, wie der Schnee fällt. So friedlich.'],
    it: ['Fa freddo sullo schermo… hai la cioccolata calda?', 'Adoro le lucine. Brillano quasi come me.', 'Guarda la neve che cade. Che pace.'],
  };
  const xmasClip = (kind) => {
    const loc = locale();
    const list = (loc && catalog[loc] || []).filter((c) => c.eventId.startsWith(`xmas.${kind}.`));
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  };
  const xmasSay = (kind, face = 'happy') => {
    const clip = allowed(true, true) && xmasClip(kind);
    if (!clip) return false;
    last.xmas = lastAny = Date.now();
    const shown = panel.say({ kind: 'info', face, line: clip.text, hold: clip.ms + 1500 });
    if (shown !== false) speak(clip);
    return shown !== false;
  };
  // her Christmas greeting is said once, before the question that offers the mode (MainActivity.xmasAskOnce, her recorded
  // «Feliz Navidad, chum»); turning the mode on says its own phrase
  on('xmas:set', ({ on: is } = {}) => { xmasSay(is ? 'on' : 'off', is ? 'happy' : 'look'); });
  // (1.17) a call is ringing (CapriNotifications.kt): she keeps quiet until it's over (call:ended)
  on('call:incoming', () => { ringingAt = Date.now(); });
  on('call:ended', () => { ringingAt = 0; });

  // (1.17.x, «saluda por su nombre») her name's recorded clip, asked of the phone (voice:hasName) once per name and language:
  // the name is never written anywhere but there
  let nameSeen = { key: '', ok: false };
  const hasName = async (name) => {
    const loc = locale();
    if (!loc || !name) return false;
    const key = `${loc}|${name}`;
    if (nameSeen.key !== key) nameSeen = { key, ok: (await call('voice:hasName', { name, lang: loc }).catch(() => false)) === true };
    return nameSeen.ok;
  };
  const greetingsOf = () => (locale() && catalog[locale()] || []).filter((c) => c.eventId.startsWith('hi.'));
  const myName = () => String(cfg().userName || '').trim().slice(0, 40);
  // her greeting and the name, said by voice:say (kind 'event' for her own moments, 'answer' for the birthday, which speaks even on
  // silent as its old line did); Ears.kt plays the two recordings one after the other, never another voice for them
  const voiceHi = (greeting, name, kind = 'event') => {
    const text = hiLine(greeting, name);
    if (!text) return false;
    const id = `hi-${++seq}`;
    send('log', { level: 'I', text: 'voice: her greeting with a name' }); // (the name itself is never logged)
    send('voice:say', { id, text, lang: locale(), kind });
    return true;
  };
  // now and then (the greeting of this hour): shown and said
  const hiTick = async () => {
    setTimeout(hiTick, (4 + Math.random() * 4) * 60e3);
    const name = myName();
    if (!name || cfg().speak === false || dev.voiceTalking || !greetingsOf().length) return;
    if (!(await hasName(name))) return;
    const hour = new Date().getHours();
    const clip = phrase('hiName', false, (c) => greetingFits(c.text, hour));
    if (!clip || dev.voiceTalking) return;
    const line = hiLine(clip.text, name);
    if (!voiceHi(clip.text, name)) return;
    say({ kind: 'info', face: 'happy', line, hold: clip.ms + 2500 });
  };
  setTimeout(hiTick, (6 + Math.random() * 6) * 60e3);

  const dayKey = () => new Date().toISOString().slice(0, 10);
  const todayKind = () => {
    const d = new Date(); const m = d.getMonth() + 1; const day = d.getDate();
    if (m === 12 && day === 24) return 'eve';
    if (m === 12 && day === 25) return 'day';
    if ((m === 12 && day === 31) || (m === 1 && day === 1)) return 'newyear';
    return null;
  };
  const xmasTick = () => {
    setTimeout(xmasTick, (8 + Math.random() * 8) * 60e3);
    const c = cfg();
    if (!c.xmas || c.speak === false || !allowed(false, false, true) || Date.now() - lastAny < talkFactors(c.talk).gap || dev.focus?.on()) return;
    const special = todayKind();
    let kind = null;
    if (special) {
      try { if (localStorage.getItem(`capri.xmas.${special}`) !== dayKey()) { localStorage.setItem(`capri.xmas.${special}`, dayKey()); kind = special; } } catch {}
    }
    if (!kind) { const r = Math.random(); kind = r < 0.7 ? 'idle' : r < 0.85 ? 'snow' : 'gift'; }
    if (xmasSay(kind)) return;
    if (!locale() || !catalog[locale()]?.length) {
      const lines = XMAS_TEXT[lang()] || XMAS_TEXT.es;
      panel.say({ kind: 'info', face: 'happy', line: lines[Math.floor(Math.random() * lines.length)], hold: 6000 });
    }
  };
  setTimeout(xmasTick, (6 + Math.random() * 6) * 60e3);

  return {
    /** A spoken moment of hers (listen.js: a goodbye, she's back): her phrase for it, or the usual line.
     *  Returns the line to show and, when a phrase plays, true as `spoken`. */
    moment(moment, line) {
      const clip = phrase(moment, true);
      if (!clip) return { line, spoken: false };
      speak(clip);
      return { line: clip.text, spoken: true, ms: clip.ms };
    },
    /** (1.11.8) a notification just came (notes.js): now and then her phrase for it, "a message just came in"
     *  for a chat app's, "you've got a new notification" for the rest. Said only: the card shows it already. */
    notice(isMessage) {
      if (dev.voiceTalking) return false;
      const clip = phrase(isMessage ? 'message' : 'notice');
      if (!clip) return false;
      speak(clip);
      return true;
    },
    /** (1.12.0, Emma: "no he escuchado para nada las frases pregrabadas, solo la respuesta") your message in the
     *  app's Chat tab, while her AI thinks: now and then one of her chat phrases ("¿De qué quieres hablar?"),
     *  said only (her answer cuts it when it starts). */
    waiting() {
      if (dev.voiceTalking) return false;
      const clip = phrase('chatWait');
      if (!clip) return false;
      speak(clip);
      return true;
    },
    /** (1.15.7, Emma: «Emmanuel lanzó novedades, revísalas en la app») new news came: her recorded phrase (news.new in her
     *  pack, es/en), shown and said. Returns the clip's words, or null when she has no phrase (host.js then says the text). */
    news() {
      if (dev.voiceTalking) return null;
      const clip = phrase('news', true);
      if (!clip) return null;
      speak(clip);
      return { line: clip.text, ms: clip.ms };
    },
    /** (1.16.0) her reaction to what she sees («look.scared» … in the 9.4.0 pack): said only, now and then (40 %), so her
     *  recorded voice is heard on top of the AI line; true when one plays (look.js then doesn't speak the AI line too). */
    reaction(tone) {
      const moment = momentFor(tone);
      if (!moment || dev.voiceTalking || Math.random() > 0.4) return false;
      const clip = phrase(moment);
      if (!clip) return false;
      speak(clip);
      return true;
    },
    /** (1.16.0) her concentration timer's recorded lines (9.4.0 pack): the phase of an activity — «start»/«focus» (a focus block
     *  begins), «break» (a pause) or «end» (done). True when one plays, so agenda.js doesn't also say the notification's words. */
    focus(phase) {
      const moment = { start: 'focusStart', focus: 'focusStart', break: 'focusBreak', end: 'focusDone' }[phase];
      if (!moment || dev.voiceTalking) return false;
      const clip = phrase(moment);
      if (!clip) return false;
      speak(clip);
      return true;
    },
    /** (1.17.x, birthday.js) «Feliz cumpleaños, Ana.» said only, when her pack has that greeting and her name's clip. False when it
     *  doesn't (birthday.js then says its usual party line); the card keeps the party words either way. */
    async birthday(name) {
      const who = String(name || '').trim().slice(0, 40);
      const greeting = greetingsOf().find((c) => isBirthdayGreeting(c.text));
      if (!greeting || !(await hasName(who))) return false;
      return voiceHi(greeting.text, who, 'answer');
    },
    /** What she's saying stops (a newer request, she was hidden). */
    stop: () => send('voice:stop', {}),
    has: () => Boolean(catalog[locale()]?.length),
  };
}
