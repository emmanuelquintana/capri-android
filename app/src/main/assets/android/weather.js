// (1.14.0, Emma: "necesito que evolucione completamente a ser un asistente") "Capri, ¿qué clima hace?": she says it,
// instead of opening a web search. Open-Meteo (free, no account, no key): your city's name, or the one she knows
// ("mi ciudad es Guadalajara"), or roughly where your connection is. Only the city's name or a rough place goes out.

import { nativeFetch } from './fetch.js';

const KEY = 'capri.city';
const CITY_SET = /(?:mi ciudad es|vivo en|estoy en|my city is|i live in|i'?m in|ma ville est|j'habite [àa]|minha cidade [ée]|moro em|я живу в|мой город|tôi sống ở|thành phố của tôi là|私は(.{2,20})に住んで|ich wohne in|meine stadt ist|la mia città è|abito a)\s+([\p{L}][\p{L}\s.'’-]{1,40})$/iu;
const IN_CITY = /(?:\ben\b|\bin\b|\bà\b|\bau\b|\bem\b|\bno\b|\bde\b|\bpara\b|\bдля\b|\bв\b|\bở\b|\bat\b|\bfor\b)\s+([\p{L}][\p{L}\s.'’-]{1,40}?)(?:\s+(?:hoy|today|aujourd['’]hui|hoje|сегодня|hôm nay|ma[nñ]ana|tomorrow|demain|amanh[ãa]|завтра|ngày mai|heute|morgen|oggi|domani))?[.!?]*$/iu;
const TOMORROW = /ma[nñ]ana(?! por la)|tomorrow|demain|amanh[ãa]|завтра|ngày mai|明日|morgen|domani/iu;

const SAY = {
  es: { now: 'Ahora en {city}: {sky}, {t}° (se siente como {a}°). Hoy: máxima {max}°, mínima {min}°{rain}.', tomorrow: 'Mañana en {city}: {sky}, máxima {max}°, mínima {min}°{rain}.', rain: ', {p} % de lluvia', none: 'No pude traer el clima. ¿Tienes internet? Si quieres, dime «mi ciudad es …».', saved: 'Listo, tu ciudad es {city}.', unknown: 'No encontré esa ciudad.' },
  en: { now: 'Right now in {city}: {sky}, {t}° (feels like {a}°). Today: high {max}°, low {min}°{rain}.', tomorrow: 'Tomorrow in {city}: {sky}, high {max}°, low {min}°{rain}.', rain: ', {p}% chance of rain', none: 'I couldn’t get the weather. Are you online? You can tell me “my city is …”.', saved: 'Done, your city is {city}.', unknown: 'I couldn’t find that city.' },
  fr: { now: 'En ce moment à {city} : {sky}, {t}° (ressenti {a}°). Aujourd’hui : max {max}°, min {min}°{rain}.', tomorrow: 'Demain à {city} : {sky}, max {max}°, min {min}°{rain}.', rain: ', {p} % de pluie', none: 'Je n’ai pas pu avoir la météo. Tu as internet ? Tu peux me dire « ma ville est … ».', saved: 'C’est noté, ta ville est {city}.', unknown: 'Je n’ai pas trouvé cette ville.' },
  pt: { now: 'Agora em {city}: {sky}, {t}° (sensação de {a}°). Hoje: máxima {max}°, mínima {min}°{rain}.', tomorrow: 'Amanhã em {city}: {sky}, máxima {max}°, mínima {min}°{rain}.', rain: ', {p}% de chuva', none: 'Não consegui pegar o clima. Você tá com internet? Pode me dizer «minha cidade é …».', saved: 'Pronto, sua cidade é {city}.', unknown: 'Não achei essa cidade.' },
  ru: { now: 'Сейчас в {city}: {sky}, {t}° (ощущается как {a}°). Сегодня: максимум {max}°, минимум {min}°{rain}.', tomorrow: 'Завтра в {city}: {sky}, максимум {max}°, минимум {min}°{rain}.', rain: ', осадки {p} %', none: 'Не получилось узнать погоду. Есть интернет? Скажи «мой город …».', saved: 'Готово, твой город — {city}.', unknown: 'Не нашла такой город.' },
  vi: { now: 'Bây giờ ở {city}: {sky}, {t}° (cảm giác như {a}°). Hôm nay: cao nhất {max}°, thấp nhất {min}°{rain}.', tomorrow: 'Ngày mai ở {city}: {sky}, cao nhất {max}°, thấp nhất {min}°{rain}.', rain: ', khả năng mưa {p}%', none: 'Mình không lấy được thời tiết. Bạn có mạng không? Bạn có thể nói «thành phố của tôi là …».', saved: 'Xong, thành phố của bạn là {city}.', unknown: 'Mình không tìm thấy thành phố đó.' },
  ja: { now: '今の{city}は{sky}、{t}度（体感{a}度）。今日は最高{max}度、最低{min}度{rain}。', tomorrow: '明日の{city}は{sky}、最高{max}度、最低{min}度{rain}。', rain: '、降水確率{p}％', none: '天気を取れなかった。ネットにつながってる？「私は〇〇に住んでる」と教えてね。', saved: '了解、あなたの街は{city}だね。', unknown: 'その街は見つからなかったよ。' },
  de: { now: 'Gerade in {city}: {sky}, {t}° (gefühlt {a}°). Heute: Höchstwert {max}°, Tiefstwert {min}°{rain}.', tomorrow: 'Morgen in {city}: {sky}, Höchstwert {max}°, Tiefstwert {min}°{rain}.', rain: ', {p} % Regenwahrscheinlichkeit', none: 'Ich konnte das Wetter nicht laden. Bist du online? Sag mir „meine Stadt ist …“.', saved: 'Erledigt, deine Stadt ist {city}.', unknown: 'Diese Stadt habe ich nicht gefunden.' },
  it: { now: 'Adesso a {city}: {sky}, {t}° (percepiti {a}°). Oggi: massima {max}°, minima {min}°{rain}.', tomorrow: 'Domani a {city}: {sky}, massima {max}°, minima {min}°{rain}.', rain: ', {p}% di pioggia', none: 'Non sono riuscita a prendere il meteo. Sei online? Puoi dirmi «la mia città è …».', saved: 'Fatto, la tua città è {city}.', unknown: 'Non ho trovato quella città.' },
};

// WMO weather codes, grouped
const SKY = {
  es: ['despejado', 'algo nublado', 'nublado', 'con niebla', 'con llovizna', 'con lluvia', 'con nieve', 'con tormenta'],
  en: ['clear', 'partly cloudy', 'overcast', 'foggy', 'drizzling', 'rainy', 'snowy', 'stormy'],
  fr: ['dégagé', 'partiellement nuageux', 'couvert', 'brumeux', 'bruine', 'pluvieux', 'neigeux', 'orageux'],
  pt: ['limpo', 'parcialmente nublado', 'nublado', 'com neblina', 'com garoa', 'com chuva', 'com neve', 'com tempestade'],
  ru: ['ясно', 'переменная облачность', 'пасмурно', 'туман', 'морось', 'дождь', 'снег', 'гроза'],
  vi: ['trời quang', 'có mây', 'u ám', 'có sương mù', 'mưa phùn', 'có mưa', 'có tuyết', 'có giông'],
  ja: ['晴れ', 'ところにより曇り', '曇り', '霧', '霧雨', '雨', '雪', '雷雨'],
  de: ['klar', 'teils bewölkt', 'bedeckt', 'neblig', 'nieselig', 'regnerisch', 'verschneit', 'gewittrig'],
  it: ['sereno', 'parzialmente nuvoloso', 'coperto', 'nebbioso', 'pioviggine', 'piovoso', 'nevoso', 'temporalesco'],
};
const skyOf = (code) => (code === 0 ? 0 : code <= 2 ? 1 : code === 3 ? 2 : code <= 48 ? 3 : code <= 57 ? 4 : code <= 67 || (code >= 80 && code <= 82) ? 5 : code <= 77 || code === 85 || code === 86 ? 6 : 7);

const fill = (line, vars) => line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* the page's storage is full or blocked: she asks again next time */ } };

async function json(url) {
  const res = await nativeFetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`weather ${res.status}`);
  return res.json();
}

async function geocode(name, lang) {
  const out = await json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=${lang}`);
  const r = out?.results?.[0];
  return r ? { name: r.name, lat: r.latitude, lon: r.longitude } : null;
}

/** Your city when you didn't say one: the one you told her, else roughly where your connection is (and kept). */
async function whereAmI(lang) {
  const known = read();
  if (known?.lat != null) return known;
  const g = await json('https://get.geojs.io/v1/ip/geo.json');
  if (!g?.latitude) return null;
  const here = { name: g.city || g.region || '', lat: Number(g.latitude), lon: Number(g.longitude) };
  void lang;
  write(here);
  return here;
}

/** Say the city once ("mi ciudad es …"): { line } or null when it isn't that. */
export async function setCity(text, lang) {
  const m = CITY_SET.exec(String(text).trim());
  const name = (m?.[2] || m?.[1] || '').replace(/[.!?]+$/, '').trim();
  if (!name) return null;
  const s = SAY[lang] || SAY.en;
  try {
    const found = await geocode(name, lang);
    if (!found) return { line: s.unknown, ok: false };
    write(found);
    return { line: fill(s.saved, { city: found.name }), ok: true };
  } catch {
    return { line: s.none, ok: false };
  }
}

/** The weather, said: { line, ok }. `text` may name a city ("el clima en Madrid") and say "mañana". */
export async function weatherLine(text, lang) {
  const s = SAY[lang] || SAY.en;
  try {
    const named = IN_CITY.exec(String(text).trim().replace(/[.!?]+$/, ''))?.[1]?.trim();
    let place = null;
    if (named && !/^(?:el|la|los|las|the|mi|my|casa|home|hoy|today|ahora|now)\b/i.test(named)) place = await geocode(named, lang);
    place = place || (await whereAmI(lang));
    if (!place) return { ok: false, line: s.none };
    const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`);
    const sky = SKY[lang] || SKY.en;
    const tomorrow = TOMORROW.test(text);
    const d = tomorrow ? 1 : 0;
    const p = Math.round(w.daily?.precipitation_probability_max?.[d] ?? 0);
    const vars = {
      city: place.name || '', sky: sky[skyOf(tomorrow ? w.daily.weather_code[1] : w.current.weather_code)],
      t: Math.round(w.current.temperature_2m), a: Math.round(w.current.apparent_temperature),
      max: Math.round(w.daily.temperature_2m_max[d]), min: Math.round(w.daily.temperature_2m_min[d]),
      rain: p >= 20 ? fill(s.rain, { p }) : '',
    };
    return { ok: true, line: fill(tomorrow ? s.tomorrow : s.now, vars) };
  } catch {
    return { ok: false, line: s.none };
  }
}

/**
 * (1.18) The chance of rain on a day ahead (0 today, 1 tomorrow, 2 the day after), for «prepárame para mañana» (errand.js):
 * { p, max, min, city } or null on any failure (no connection, no place, no day). Same Open-Meteo host as weatherLine; no key.
 */
export async function rainChance(dayOffset = 0, lang = 'en') {
  try {
    const d = Math.max(0, Math.min(2, Math.round(Number(dayOffset) || 0)));
    const place = await whereAmI(lang);
    if (!place) return null;
    const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`);
    const p = w?.daily?.precipitation_probability_max?.[d];
    const max = w?.daily?.temperature_2m_max?.[d];
    const min = w?.daily?.temperature_2m_min?.[d];
    if (![p, max, min].every(Number.isFinite)) return null;
    return { p: Math.round(p), max: Math.round(max), min: Math.round(min), city: place.name || '' };
  } catch {
    return null;
  }
}

/**
 * (1.18, «Su cuarto») What the weather is like right now where you are, for Capri's clothes and her window:
 * { code, t, a, p, city } or null on any failure. Same Open-Meteo host and the same place as weatherLine; nothing else leaves.
 */
export async function currentWeather(lang = 'en') {
  try {
    const place = await whereAmI(lang);
    if (!place) return null;
    const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,apparent_temperature,weather_code&daily=precipitation_probability_max&timezone=auto&forecast_days=1`);
    const out = { code: Number(w?.current?.weather_code), t: Number(w?.current?.temperature_2m), a: Number(w?.current?.apparent_temperature), p: Number(w?.daily?.precipitation_probability_max?.[0] ?? 0), city: place.name || '' };
    return [out.code, out.t, out.a].every(Number.isFinite) ? out : null;
  } catch {
    return null;
  }
}
