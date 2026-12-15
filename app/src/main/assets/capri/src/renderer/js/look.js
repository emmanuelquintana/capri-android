// She looks at your screen and says something about it: when you ask (her menu › Look at my screen),
// or on her own now and then (her menu, off until you turn it on). The first time, she tells you
// where the picture goes: to the AI behind her chat, on your PC with a local model, else to that
// service. Then: a picture of the screen she's on (main.js keeps it in memory a moment, never on
// disk), her eyes on the window in front while a scanline sweeps it, and one or two sentences from
// her AI, in character. Her chat remembers what she said, for a while.

import { fmt } from './util.js';
import { lookInterval } from '../../../../android/look-interval.js';
import { send } from '../../../../android/native.js';
import { clean, mood } from './chat.js';
import { lookPrompt } from './real-mode.js'; // (1.16.0) realMode: the picture is "in front of you", never "the screen"
import { TONE_NOTE, parseTone, toneMood } from './tone.js'; // (1.16.0) her tone when she sees something

const ACTIVE_MS = 90 * 1000;       // …if you're at your PC (the pointer moved lately)…
// what her AI is asked about the picture
const PROMPT = 'This is a picture of the user\'s screen right now. If you see a small figure with a big red mane, that\'s you: leave it out. Name one concrete thing you really see on it (the app or website, a title, a picture, a word), then react to it in character: curious, playful or teasing. One or two short sentences, talking to them.';
// (1.16.0) her voice for the spoken line: the same locales as the other proactive lines (moods.js, stream.js)
const LOCALES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

export class Look {
  constructor({ capri, panel, brain, chat, guide, host, fx, voice, active }) {
    this.capri = capri;
    this.panel = panel;
    this.brain = brain;
    this.chat = chat;
    this.guide = guide;
    this.host = host;
    this.fx = fx;
    this.voice = voice;
    this.active = active; // () => ms since the pointer last moved
    this.auto = false;    // her menu: Look at my screen now and then
    this.asked = false;   // you've been told what it means, and said yes
    this.looking = false;
    this.nextAt = 0;
    this.lastFg = null;
    this.lastAt = 0;
    this.intervalMs = 300000;
    this.streaming = false;
    this.tickTimer = setInterval(() => this.tick(), 3000);
  }

  get t() {
    return this.brain.t.look;
  }

  configure(config) {
    const { watchScreen, lookAsked, lookIntervalSec, provider, streaming } = config;
    const on = Boolean(watchScreen);
    const oldInterval = this.intervalMs;
    this.intervalMs = lookInterval(lookIntervalSec, provider);
    this.provider = provider;
    this.streaming = Boolean(streaming);
    this.realMode = Boolean(config.realMode); // (1.16.0) Ajustes › Personalidad de Capri
    this.speakOn = config.speak !== false;    // her voice on (the same check as voicelines.js)
    if (on && !this.auto) this.nextAt = Date.now() + this.intervalMs;
    else if (on && oldInterval !== this.intervalMs) this.nextAt = Math.max(Date.now(), this.lastAt + this.intervalMs);
    this.auto = on;
    this.asked = Boolean(lookAsked);
  }

  // What looking means (where the picture goes), before the first time. True if you said yes.
  async ask({ auto = false } = {}) {
    const where = await this.host.lookWhere().catch(() => ({}));
    const t = this.t;
    const model = where.model || '…';
    let yes = false;
    await this.guide.scene(async () => {
      this.capri.perform('curious', this.capri.towardCenter());
      const id = await this.guide.ask({
        face: 'look',
        line: t.ask,
        quote: [fmt(where.local ? t.local : t.online, { model, service: where.provider || '' }), auto ? t.auto : ''].filter(Boolean).join('\n'),
        actions: [{ id: 'yes', label: t.yes, primary: true }, { id: 'no', label: t.no }],
      });
      yes = id === 'yes';
    });
    if (yes) {
      this.asked = true;
      await this.host.setConfig({ lookAsked: true, ...(auto && { watchScreen: true }) });
    }
    return yes;
  }

  // From her menu: turned on (she asks first, the first time) or off.
  async setAuto(on) {
    if (!on) {
      this.host.setConfig({ watchScreen: false });
      return;
    }
    if (!this.asked && !(await this.ask({ auto: true }))) return;
    if (this.asked) await this.host.setConfig({ watchScreen: true });
    this.panel.say({ kind: 'info', face: 'smug', line: this.t.on, hold: 3500 });
  }

  // From her menu: one look, now.
  async once() {
    if (!this.asked && !(await this.ask())) return;
    this.now({ manual: true });
  }

  // On her own: at the selected interval, when you are there and she is free.
  tick() {
    if (!this.auto || !this.asked || this.looking || this.streaming || Date.now() < this.nextAt || Date.now() - this.lastAt < this.intervalMs) return;
    if (this.active() > ACTIVE_MS || !this.free()) return;
    this.nextAt = Date.now() + this.intervalMs;
    this.now();
  }

  free() {
    const { capri, panel } = this;
    if (capri.busy || capri.dragging || capri.stowed || capri.dormant || capri.hidden || capri.act || capri.pointing) return false;
    if (!['stand', 'sit'].includes(capri.stance) || capri.mode === 'alert' || capri.mode === 'sleep') return false;
    return !this.chat.open && !this.guide.running && !panel.visible;
  }

  // her eyes on the window in front (or the whole screen) while a scanline sweeps it
  effect() {
    const { wins, fg } = this.capri.windows;
    const win = wins.find((w) => w.id === fg && !w.max);
    const { w, floor } = this.capri.view;
    const rect = win ? () => this.capri.windows.wins.find((o) => o.id === win.id) || null : () => ({ x: 0, y: 0, w, h: floor });
    const toward = win ? Math.sign(win.x + win.w / 2 - this.capri.pos.x) || 1 : this.capri.towardCenter();
    this.capri.perform('curious', toward);
    this.fx.cutin(...this.capri.cutinAt(-toward), { kind: 'eyes', life: 520 });
    this.fx.scan(rect, { covers: () => (win ? this.capri.coversOf(win.id) : []) });
    this.voice.play('charge');
  }

  async now({ manual = false } = {}) {
    if (this.looking || (!manual && (this.streaming || (this.provider === 'pollinations' && Date.now() - this.lastAt < 45000)))) return;
    this.looking = true;
    const t = this.t;
    try {
      if (manual) {
        if (this.capri.stowed) {
          this.host.setConfig({ visible: true });
          await this.capri.unstow();
        }
        this.capri.wake();
      }
      // (her own looks, not yours: they never bring the screen-capture permission up by themselves, see Eyes.snap)
      const snap = await this.host.lookSnap({ auto: !manual });
      if (!snap.ok) {
        if (manual) this.panel.say({ kind: 'info', face: 'aside', line: fmt(t.failed, { error: snap.error }), hold: 6000 });
        return;
      }
      this.lastFg = this.capri.windows.fg;
      this.lastAt = Date.now();
      this.effect();
      const res = await this.host.lookSay({ id: snap.id, persona: this.chat.lookPersona(), prompt: `${lookPrompt(this.realMode, PROMPT)} ${TONE_NOTE}\n${this.chat.languageNote()}` });
      if (!res.ok) {
        if (res.code === 'novision') {
          // her model can't see: said once, and she stops trying on her own
          this.panel.say({ kind: 'info', face: 'aside', line: fmt(t.noVision, { model: String(res.model || '…').replace(/:latest$/, '') }), hold: 9000 });
          if (this.auto) this.host.setConfig({ watchScreen: false });
        } else if (manual) {
          this.panel.say({ kind: 'info', face: 'aside', line: res.code === 'noai' ? t.noAI : fmt(t.failed, { error: res.error || '…' }), hold: 7000 });
        }
        return;
      }
      // her tone tag first (tone.js), then the rest as always: the tag is never shown or kept
      const { text: said, tone } = parseTone(res.text);
      const text = clean(said).replace(/^["“«]\s*|\s*["”»]$/g, ''); // no quotes around what she says
      if (!text) return;
      this.chat.seen = { text, at: Date.now() };
      this.panel.say({ kind: 'info', badge: 'SCAN', face: toneMood(tone) || mood(text), line: text, hold: Math.min(13000, Math.max(5000, 2500 + text.length * 55)) });
      // (1.16.0) said aloud with her tone, when her voice is on (the Android bridge only)
      // her recorded reaction (9.4.0 pack) now and then instead of reading the AI line; else the AI line with her tone
      const recorded = this.speakOn && window.dev?.voicelines?.reaction?.(tone);
      if (this.speakOn && !recorded && window.CapriNative) {
        send('voice:say', { text: text.replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, ''), lang: LOCALES[this.brain.lang] || 'es-MX', tone });
      }
    } finally {
      this.looking = false;
    }
  }
}

