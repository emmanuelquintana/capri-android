// Making her yours, from her menu: what she calls you, how you want her to be (her chat), lines of
// yours she says now and then, and things to remember. Each one a panel of her guide with a line
// to type in; each can be skipped. Her chat also takes "call me Max" and "remember that…" (chat.js).

import { fmt } from './util.js';

const LINES_MAX = 30;
const MEMORIES_MAX = 30;
const LOCATION_TEXT = {
  es: { line: 'Tu zona aproximada (opcional)', how: 'Escribe país o ciudad a mano para sugerencias de clima y noticias. Capri no usa GPS.', placeholder: 'Ciudad, país' },
  en: { line: 'Your approximate area (optional)', how: 'Write a country or city for weather and news suggestions. Capri never uses GPS.', placeholder: 'City, country' },
  fr: { line: 'Ta zone approximative (facultatif)', how: 'Écris un pays ou une ville pour les suggestions météo et infos. Capri n’utilise jamais le GPS.', placeholder: 'Ville, pays' },
  pt: { line: 'Sua região aproximada (opcional)', how: 'Escreva país ou cidade para sugestões de clima e notícias. Capri não usa GPS.', placeholder: 'Cidade, país' },
  ru: { line: 'Твоё примерное место (необязательно)', how: 'Напиши страну или город для погоды и новостей. Капри не использует GPS.', placeholder: 'Город, страна' },
  vi: { line: 'Khu vực gần đúng (tùy chọn)', how: 'Viết quốc gia hoặc thành phố để gợi ý thời tiết và tin tức. Capri không dùng GPS.', placeholder: 'Thành phố, quốc gia' },
  ja: { line: 'おおよその場所（任意）', how: '天気やニュースの提案用に国や都市を手入力してね。GPSは使わないよ。', placeholder: '都市、国' },
  de: { line: 'Dein ungefährer Ort (optional)', how: 'Schreib Land oder Stadt für Wetter- und Nachrichtenvorschläge. Capri nutzt kein GPS.', placeholder: 'Stadt, Land' },
  it: { line: 'La tua zona approssimativa (facoltativo)', how: 'Scrivi paese o città per suggerimenti su meteo e notizie. Capri non usa il GPS.', placeholder: 'Città, paese' },
};

export class Custom {
  constructor({ guide, host, brain, capri, voice }) {
    this.guide = guide;
    this.host = host;
    this.brain = brain;
    this.capri = capri;
    this.voice = voice;
  }

  get t() {
    return this.brain.t.custom;
  }

  // "Make her yours" in her menu
  open() {
    return this.guide.scene(() => this.steps());
  }

  async steps() {
    const t = this.t;
    const { custom } = this.brain;
    this.capri.perform('curious', this.capri.towardCenter());

    const name = await this.field({
      line: t.name,
      quote: custom.userName ? fmt(t.nameNow, { name: custom.userName }) : t.nameHow,
      placeholder: t.namePlaceholder,
    });
    if (!name) return;
    if (name.text) await this.save({ userName: name.text.slice(0, 24) });

    const persona = await this.field({
      line: t.persona,
      quote: custom.persona ? fmt(t.personaNow, { persona: custom.persona }) : t.personaHow,
      placeholder: t.personaPlaceholder,
      clear: Boolean(custom.persona),
    });
    if (!persona) return;
    if (persona.action === 'clear') await this.save({ persona: '' });
    else if (persona.text) await this.save({ persona: persona.text.slice(0, 500) });

    const locationText = LOCATION_TEXT[this.brain.lang] || LOCATION_TEXT.en;
    const location = await this.field({ line: locationText.line, quote: locationText.how, placeholder: locationText.placeholder, clear: Boolean(custom.location) });
    if (!location) return;
    if (location.action === 'clear') await this.save({ location: '' });
    else if (location.text) await this.save({ location: location.text.slice(0, 80) });

    if (!(await this.list('myLines', { line: t.lines, how: t.linesHow, count: t.linesCount, placeholder: t.linePlaceholder, max: LINES_MAX }))) return;
    if (!(await this.list('memories', { line: t.memories, how: t.memoriesHow, count: t.memoriesCount, placeholder: t.memoryPlaceholder, max: MEMORIES_MAX }))) return;

    this.voice.play('hello');
    this.capri.perform('hop');
    await this.guide.ask({ kind: 'done', face: 'laugh', line: t.saved, quote: t.savedHow, actions: [{ id: 'ok', label: t.done, primary: true }] });
  }

  // One line to type in: { text } (trimmed), { action: 'skip' | 'clear' }, or null if it went away.
  async field({ line, quote, placeholder, clear = false }) {
    const t = this.t;
    const got = await this.guide.askText({
      face: 'look', line, quote, placeholder, send: t.save,
      actions: [{ id: 'skip', label: t.skip }, ...(clear ? [{ id: 'clear', label: t.clear }] : [])],
    });
    return got && (got.action ? got : { text: got.text.trim() });
  }

  // A list you add to one at a time (your lines, what she remembers), until "done". False if it went away.
  async list(key, { line, how, count, placeholder, max }) {
    const t = this.t;
    for (;;) {
      const items = this.brain.custom[key] || [];
      const got = await this.guide.askText({
        face: items.length ? 'smug' : 'look',
        line,
        quote: items.length ? fmt(count, { count: items.length, last: items.at(-1) }) : how,
        placeholder,
        send: t.add,
        actions: [{ id: 'done', label: items.length ? t.done : t.skip }, ...(items.length ? [{ id: 'clear', label: t.clear }] : [])],
      });
      if (!got) return false;
      if (got.action === 'done') return true;
      if (got.action === 'clear') {
        await this.save({ [key]: [] });
        continue;
      }
      const text = got.text.trim().slice(0, 200);
      if (text) await this.save({ [key]: [...items.filter((i) => i !== text), text].slice(-max) });
    }
  }

  // Saved, and known right away (brain.custom), before the config comes back around.
  async save(patch) {
    Object.assign(this.brain.custom, patch);
    await this.host.setConfig(patch);
  }
}
