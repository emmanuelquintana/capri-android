// Making her yours, from her menu: what she calls you, how you want her to be (her chat), lines of
// yours she says now and then, and things to remember. Each one a panel of her guide with a line
// to type in; each can be skipped. Her chat also takes "call me Max" and "remember that…" (chat.js).

import { fmt } from './util.js';

const LINES_MAX = 30;
const MEMORIES_MAX = 30;
const TRAITS = ['mandona', 'preguntona', 'sarcastica', 'carinosa', 'celosa', 'bromista', 'dramatica'];
const TRAIT_ALIASES = { mandona: 'mandona', mandón: 'mandona', bossy: 'mandona', preguntona: 'preguntona', curious: 'preguntona', sarcastica: 'sarcastica', sarcástica: 'sarcastica', sarcastic: 'sarcastica', carinosa: 'carinosa', cariñosa: 'carinosa', affectionate: 'carinosa', celosa: 'celosa', jealous: 'celosa', bromista: 'bromista', playful: 'bromista', dramatica: 'dramatica', dramática: 'dramatica', dramatic: 'dramatica' };
const INTENSITY = { baja: 'low', bajo: 'low', low: 'low', media: 'medium', medio: 'medium', medium: 'medium', alta: 'high', alto: 'high', high: 'high' };
const TRAIT_TEXT = {
  es: { title: 'Elige tus personalidades', how: 'Escribe varias separadas por coma, con intensidad opcional (por ejemplo: sarcástica:alta, cariñosa:media).', placeholder: 'mandona:media, bromista:alta', custom: 'Tu personalidad propia (opcional)', customHow: 'Describe cómo quieres que sea Capri. Máximo 500 caracteres.' },
  en: { title: 'Choose your personalities', how: 'Write several separated by commas, with an optional intensity (for example: sarcastic:high, affectionate:medium).', placeholder: 'bossy:medium, playful:high', custom: 'Your own personality (optional)', customHow: 'Describe how you want Capri to be. 500 characters maximum.' },
  fr: { title: 'Choisis tes personnalités', how: 'Écris-en plusieurs séparées par des virgules, avec une intensité facultative.', placeholder: 'sarcastique:forte, affectueuse:moyenne', custom: 'Ta personnalité (facultatif)', customHow: 'Décris Capri comme tu la veux. 500 caractères maximum.' },
  pt: { title: 'Escolha as personalidades', how: 'Escreva várias separadas por vírgulas, com intensidade opcional.', placeholder: 'sarcástica:alta, carinhosa:média', custom: 'Sua personalidade (opcional)', customHow: 'Descreva como quer a Capri. Máximo de 500 caracteres.' },
  ru: { title: 'Выбери характеры', how: 'Напиши несколько через запятую и при желании укажи интенсивность.', placeholder: 'саркастичная:высокая, заботливая:средняя', custom: 'Свой характер (необязательно)', customHow: 'Опиши, какой должна быть Капри. До 500 символов.' },
  vi: { title: 'Chọn tính cách', how: 'Viết nhiều tính cách, ngăn cách bằng dấu phẩy, có thể thêm mức độ.', placeholder: 'mỉa mai:cao, tình cảm:vừa', custom: 'Tính cách riêng (tùy chọn)', customHow: 'Mô tả Capri bạn muốn. Tối đa 500 ký tự.' },
  ja: { title: '性格を選んでね', how: '複数をカンマで区切り、強さも指定できます。', placeholder: '皮肉:高, 優しい:中', custom: '自分だけの性格（任意）', customHow: 'どんなカプリにしたいか書いてね。500文字まで。' },
  de: { title: 'Persönlichkeiten wählen', how: 'Mehrere durch Kommas trennen, Intensität optional.', placeholder: 'sarkastisch:hoch, herzlich:mittel', custom: 'Eigene Persönlichkeit (optional)', customHow: 'Beschreibe deine Capri. Maximal 500 Zeichen.' },
  it: { title: 'Scegli le personalità', how: 'Scrivine diverse separate da virgole, con intensità opzionale.', placeholder: 'sarcastica:alta, affettuosa:media', custom: 'Personalità tua (facoltativa)', customHow: 'Descrivi la Capri che vuoi. Massimo 500 caratteri.' },
};
function parseTraits(text) {
  const out = {};
  for (const raw of String(text || '').split(/[,;]+/)) {
    const bits = raw.trim().split(/\s*[:=]\s*/);
    if (!bits[0]) continue;
    const lower = bits[0].toLowerCase();
    const key = TRAIT_ALIASES[lower] || TRAITS.find((x) => x === lower);
    if (!key) continue;
    out[key] = INTENSITY[(bits[1] || 'media').toLowerCase()] || 'medium';
  }
  return out;
}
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

    const traitText = TRAIT_TEXT[this.brain.lang] || TRAIT_TEXT.en;
    const traits = await this.field({ line: traitText.title, quote: traitText.how, placeholder: traitText.placeholder, clear: Object.keys(custom.personalities || {}).length > 0 });
    if (!traits) return;
    if (traits.action === 'clear') await this.save({ personalities: {} });
    else if (traits.text) await this.save({ personalities: parseTraits(traits.text) });

    const own = await this.field({ line: traitText.custom, quote: traitText.customHow, placeholder: traitText.customHow, clear: Boolean(custom.personalityCustom) });
    if (!own) return;
    if (own.action === 'clear') await this.save({ personalityCustom: '' });
    else if (own.text) await this.save({ personalityCustom: own.text.slice(0, 500) });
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
