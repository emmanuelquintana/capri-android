// Optional idle conversation. It is off by default (and remains off in the light profile), so
// the microphone and battery are never used just to generate a surprise line. The user's
// manually entered country/city is context only; no GPS permission or background location is used.
export class Spontaneous {
  // quiet(): true while she keeps quiet on her own (Android: a focus block of your activities, Agenda.kt)
  constructor({ cfg, chat, panel, brain, quiet = () => false }) {
    this.cfg = cfg;
    this.chat = chat;
    this.panel = panel;
    this.brain = brain;
    this.quiet = quiet;
    this.last = 0;
    this.running = false;
    this.timer = setInterval(() => this.tick(), 30000);
  }

  stop() { clearInterval(this.timer); }

  async tick() {
    const c = this.cfg();
    if (!c.spontaneous || c.perfMode === 'lite' || this.running || this.chat.open || this.chat.turn || this.quiet()) return;
    const every = Math.max(5, Number(c.spontaneousEvery) || 30) * 60000;
    if (Date.now() - this.last < every) return;
    this.last = Date.now();
    this.running = true;
    try {
      const lang = this.brain.lang || 'en';
      const place = String(c.location || '').trim().slice(0, 80);
      const context = place ? `The user chose this approximate place manually: ${place}. You may mention it, weather or local news only as a suggestion to ask; never invent current facts.` : 'The user did not give a location; do not guess one.';
      const prompt = `Say one short spontaneous comment or question to the user because you have been idle. Keep it natural and warm, not needy, and do not claim that you saw or heard anything. ${context} Answer in ${lang}.`;
      const res = await this.chat.host.chatSend({ id: `spontaneous-${Date.now()}`, messages: [{ role: 'system', content: this.chat.persona() }, { role: 'user', content: prompt }] });
      if (!res?.ok || !res.text || this.chat.open || this.chat.turn) return;
      const line = String(res.text).replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/[*_`#]+/g, '').trim().slice(0, 280);
      if (line) this.panel.say({ kind: 'idle', face: 'look', line, hold: 7000 });
    } catch {
      // An idle thought is optional; a provider/network failure must stay silent.
    } finally {
      this.running = false;
    }
  }
}
