// Quick answers that need no AI and no network (1.17.0): "cuánto es el 15% de 340", "12 por 8", "convierte 10 millas a kilómetros",
// "tira un dado", "cara o cruz". Pure: no window, no bridge, so it runs in Node too (tools/tests/utility-core.test.mjs).
//   quick(text, lang, rnd): { line, kind } or null when the sentence is not one of these. Only short sentences count.

const IS = { es: 'es', en: 'is', fr: 'fait', pt: 'é', de: 'ist', it: 'è', ru: '—', vi: 'là', ja: 'は' };
const COIN = { es: ['Cara.', 'Cruz.'], en: ['Heads.', 'Tails.'], fr: ['Face.', 'Pile.'], pt: ['Cara.', 'Coroa.'], de: ['Kopf.', 'Zahl.'], it: ['Testa.', 'Croce.'], ru: ['Орёл.', 'Решка.'], vi: ['Mặt ngửa.', 'Mặt sấp.'], ja: ['表だよ。', '裏だよ。'] };
const DIE = { es: 'Salió {n}.', en: 'You rolled {n}.', fr: 'Ça fait {n}.', pt: 'Saiu {n}.', de: 'Es ist eine {n}.', it: 'È uscito {n}.', ru: 'Выпало {n}.', vi: 'Ra số {n}.', ja: '{n}が出たよ。' };
const DIV0 = { es: 'No se puede dividir entre cero.', en: "You can't divide by zero.", fr: 'On ne peut pas diviser par zéro.', pt: 'Não dá para dividir por zero.', de: 'Durch null kann man nicht teilen.', it: 'Non si può dividere per zero.', ru: 'На ноль делить нельзя.', vi: 'Không thể chia cho không.', ja: '0では割れないよ。' };

const norm = (s) => String(s || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[¿?¡!]+/g, ' ').replace(/\s+/g, ' ').trim();
const NUM = '(-?\\d+(?:[.,]\\d+)?)';
const num = (s) => Number(String(s).replace(',', '.'));
const fmt = (n, lang) => {
  const r = Math.round(n * 1e6) / 1e6;
  try { return new Intl.NumberFormat({ es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', de: 'de-DE', it: 'it-IT', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP' }[lang] || 'en-US', { maximumFractionDigits: 4 }).format(r); } catch { return String(r); }
};
const LEAD = /^(?:capri\s+)?(?:cuanto es|cuanto son|cuanto da|calcula|dime cuanto es|what is|what's|whats|how much is|calculate|combien font?|combien fait|calcule|quanto e|quanto sao|quanto da|calcula|wie viel ist|wieviel ist|was ist|berechne|quanto fa|quanto fanno|calcola|сколько будет|посчитай|bao nhieu|計算して|いくつ)\s+/u;
const OPS = [
  [/\s(?:mas|plus|mais|und|piu|плюс|cong)\s|\+/u, (a, b) => a + b],
  [/\s(?:menos|minus|moins|weniger|meno|минус|tru)\s|[−–-]/u, (a, b) => a - b],
  [/\s(?:por|multiplicado por|times|multiplied by|fois|multiplie par|vezes|mal|x|per|умножить на|nhan)\s|[×*]|\sx\s/u, (a, b) => a * b],
  [/\s(?:entre|dividido entre|dividido por|divided by|over|divise par|divise|dividido|geteilt durch|durch|diviso|diviso per|diviso|делить на|chia)\s|[÷/]/u, (a, b) => a / b],
];

const UNITS = [
  // [names, group, factor to the group's base]
  [['km', 'kilometro', 'kilometros', 'kilometer', 'kilometre', 'kilometres', 'kilometers', 'kilometre', 'километр', 'километров'], 'len', 1000],
  [['m', 'metro', 'metros', 'meter', 'meters', 'metre', 'metres', 'метр', 'метров'], 'len', 1],
  [['cm', 'centimetro', 'centimetros', 'centimeter', 'centimeters', 'centimetre', 'centimetres'], 'len', 0.01],
  [['mi', 'milla', 'millas', 'mile', 'miles', 'mille', 'milles', 'milha', 'milhas', 'meile', 'meilen', 'miglio', 'miglia'], 'len', 1609.344],
  [['ft', 'pie', 'pies', 'foot', 'feet', 'pied', 'pieds', 'pe', 'fuss', 'piede', 'piedi'], 'len', 0.3048],
  [['in', 'pulgada', 'pulgadas', 'inch', 'inches', 'pouce', 'pouces', 'polegada', 'polegadas', 'zoll', 'pollice', 'pollici'], 'len', 0.0254],
  [['kg', 'kilo', 'kilos', 'kilogramo', 'kilogramos', 'kilogram', 'kilograms', 'kilogramme', 'kilogrammes', 'quilo', 'quilos'], 'mass', 1000],
  [['g', 'gramo', 'gramos', 'gram', 'grams', 'gramme', 'grammes', 'grama', 'gramas'], 'mass', 1],
  [['lb', 'libra', 'libras', 'pound', 'pounds', 'livre', 'livres', 'pfund', 'libbra', 'libbre'], 'mass', 453.59237],
  [['oz', 'onza', 'onzas', 'ounce', 'ounces', 'once', 'onces', 'unze', 'unzen', 'oncia', 'once'], 'mass', 28.349523],
  [['l', 'litro', 'litros', 'liter', 'liters', 'litre', 'litres'], 'vol', 1000],
  [['ml', 'mililitro', 'mililitros', 'milliliter', 'milliliters', 'millilitre', 'millilitres'], 'vol', 1],
  [['gal', 'galon', 'galones', 'gallon', 'gallons', 'galao', 'galoes'], 'vol', 3785.41],
  [['c', 'celsius', 'grados celsius', 'centigrados'], 'temp', 'c'],
  [['f', 'fahrenheit', 'grados fahrenheit'], 'temp', 'f'],
];
const unit = (w) => { const k = norm(w).replace(/^(?:de |of |en |in |to )/u, '').trim(); return UNITS.find(([names]) => names.includes(k)) || null; };
const BY = '(?:a|to|en|em|in|zu|nach|au|ai|al|в|sang|に)';

function convert(v, from, to) {
  if (from[1] !== to[1]) return null;
  if (from[1] === 'temp') {
    const c = from[2] === 'c' ? v : (v - 32) * 5 / 9;
    return to[2] === 'c' ? c : c * 9 / 5 + 32;
  }
  return v * from[2] / to[2];
}
const label = (u, n) => {
  const names = u[0];
  const pretty = { len: 'km', mass: 'kg', vol: 'l' };
  void pretty; void n;
  return names[0];
};

/** { line, kind } or null. [rnd] is Math.random (tests pass their own). */
export function quick(raw, lang = 'en', rnd = Math.random) {
  const text = norm(raw).replace(/^capri[, ]+/u, '').replace(/[.,]+$/u, '');
  if (!text || text.split(' ').length > 14) return null;
  const L = IS[lang] ? lang : 'en';
  // a coin, a die
  if (/^(?:tira|lanza|tirar|lanzar|tira un|lanza un|roll|toss|flip|lance|jette|joga|lança|wirf|werfe|lancia|brosok|бросай|брось|tung|振って|サイコロ)\b.*(?:dado|die|dice|de|dé|wuerfel|würfel|dadi|кубик|xuc xac|サイコロ)/u.test(text) || /^(?:roll a (?:die|dice)|tira un dado|lanza un dado|lance un dé|joga um dado|würfle|tira un dado)$/u.test(text)) {
    return { kind: 'die', line: DIE[L].replace('{n}', String(1 + Math.floor(rnd() * 6))) };
  }
  if (/(?:moneda|coin|piece|pi[eè]ce|moeda|muenze|münze|moneta|монет|đồng xu|コイン)/u.test(text) && /(?:tira|lanza|echa|flip|toss|lance|jette|joga|wirf|lancia|брось|подбрось|tung|投げ)/u.test(text) || /^(?:cara o cruz|heads or tails|pile ou face|cara ou coroa|kopf oder zahl|testa o croce)$/u.test(text)) {
    return { kind: 'coin', line: COIN[L][rnd() < 0.5 ? 0 : 1] };
  }
  const body = text.replace(LEAD, '');
  // a percentage: "el 15% de 340", "15 percent of 340"
  let m = new RegExp(`^(?:el |the |le |o |der |il )?${NUM}\\s*(?:%|por ?ciento|percent|pour ?cent|por ?cento|prozent|per ?cento|процент\\w*|phan tram|パーセント)\\s*(?:de la |de |of |du |von |от |cua |の)\\s*${NUM}$`, 'u').exec(body);
  if (m) {
    const r = num(m[1]) * num(m[2]) / 100;
    return { kind: 'percent', line: `${fmt(num(m[1]), L)}% ${L === 'es' ? 'de' : L === 'en' ? 'of' : '·'} ${fmt(num(m[2]), L)} ${IS[L]} ${fmt(r, L)}.` };
  }
  // a conversion: "convierte 10 millas a kilómetros", "5 km in miles"
  m = new RegExp(`^(?:convierte|convertir|convert|convertis|convertir|converter|converte|umrechnen|rechne|converti|переведи|chuyen doi)?\\s*${NUM}\\s*([\\p{L}°]+(?: [\\p{L}]+)?)\\s+${BY}\\s+([\\p{L}°]+(?: [\\p{L}]+)?)$`, 'u').exec(body.replace(/\s+(?:cuantos|cuantas|how many)\s+\w+/u, ''));
  if (m) {
    const from = unit(m[2]), to = unit(m[3]);
    const r = from && to ? convert(num(m[1]), from, to) : null;
    if (r != null) return { kind: 'unit', line: `${fmt(num(m[1]), L)} ${label(from)} ${IS[L]} ${fmt(r, L)} ${label(to)}.` };
  }
  // arithmetic with two numbers
  const padded = ` ${body} `;
  if (new RegExp(`^ ?${NUM}`).test(body) || LEAD.test(text)) {
    for (const [op, fn] of OPS) {
      const hit = op.exec(padded);
      if (!hit) continue;
      const a = padded.slice(0, hit.index), b = padded.slice(hit.index + hit[0].length);
      const x = new RegExp(`^\\s*${NUM}\\s*$`, 'u').exec(a), y = new RegExp(`^\\s*${NUM}\\s*$`, 'u').exec(b);
      if (!x || !y) continue;
      if (fn === OPS[3][1] && num(y[1]) === 0) return { kind: 'calc', line: DIV0[L] };
      const r = fn(num(x[1]), num(y[1]));
      if (!Number.isFinite(r)) return null;
      return { kind: 'calc', line: `${fmt(num(x[1]), L)} ${hit[0].trim()} ${fmt(num(y[1]), L)} ${IS[L]} ${fmt(r, L)}.` };
    }
  }
  return null;
}
