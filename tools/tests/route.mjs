// Where a request ends up, in the order listen.js and chat.js try them (shared by the bank test and tools/ci/asr_bench).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snap } from '../../app/src/main/assets/capri/src/renderer/js/command-snap.js';
import { tidy } from '../../app/src/main/assets/capri/src/renderer/js/speech-clean.js';
import { parseCall } from '../../app/src/main/assets/android/call-core.js';
import { parseClock } from '../../app/src/main/assets/android/clock-core.js';
import { BRIEF_ASK } from '../../app/src/main/assets/android/briefing-core.js';
import { parse as parseHome } from '../../app/src/main/assets/android/home-core.js';
import { parse as parseAgenda } from '../../app/src/main/assets/android/calendar-core.js';
import { SCHOOL_ASK, schoolWants } from '../../app/src/main/assets/android/school-core.js';
import { ERRAND_ASK } from '../../app/src/main/assets/android/errand-core.js';

const at = (p) => readFileSync(new URL(`../../app/src/main/assets/${p}`, import.meta.url), 'utf8');
const listen = at('android/listen.js'), chat = at('capri/src/renderer/js/chat.js'), news = at('android/news.js'), weather = at('android/weather.js');
const rx = (src, name) => { const m = new RegExp(`^(?:export )?const ${name} = (/.*/[a-z]*);`, 'm').exec(src); assert.ok(m, `no encuentro ${name}`); return (0, eval)(m[1]); };
const arr = (src, name) => { const a = src.indexOf(`const ${name} = [`); const b = src.indexOf('\n];', a); return (0, eval)(src.slice(src.indexOf('[', a), b + 2)); };
const P = {
  play: rx(chat, 'PLAY_ASK'), open: rx(chat, 'OPEN_ASK'), vague: rx(chat, 'VAGUE_SONG'), herPick: rx(chat, 'HER_PICK'), volume: rx(chat, 'VOLUME_ASK'), mute: rx(chat, 'MUTE_ASK'),
  time: rx(listen, 'TIME_ASK'), date: rx(listen, 'DATE_ASK'), torch: rx(listen, 'TORCH'), weather: rx(listen, 'WEATHER_ASK'), news: rx(news, 'NEWS_ASK'), start: rx(chat, 'MUSIC_START'),
  spotify: rx(chat, 'SPOTIFY_ASK'), youtube: rx(chat, 'YOUTUBE_ASK'),
};
const MEDIA = arr(chat, 'MEDIA_ASK');
const NOT_A_SONG = rx(chat, 'NOT_A_SONG'), MUSIC_WORD = rx(chat, 'MUSIC_WORD');

/** Where a request ends up, in the order listen.js and chat.js try them. */
/** As listen.js decides it: the text as written first; a nearby closed command only when that isn't understood. */
export function route(said, lang) {
  const first = routeAsWritten(said, lang);
  if (first !== 'ai') return first;
  const near = snap(tidy(said), lang);
  return near ? routeAsWritten(near, lang) : first;
}

function routeAsWritten(said, lang) {
  const t = tidy(said);
  const words = t.split(/\s+/).length;
  if (parseClock(t)) return 'clock';
  const h = parseHome(t, lang);
  const weatherQ = P.weather.test(t) && !/(?:enciende|prende|apaga|pon\b|turn|switch|allume|[ée]teins|liga|desliga|включи|выключи|bật|tắt|つけ|消し|einschalten|ausschalten|accendi|spegni)/iu.test(t);
  const onPhone = /(?:celular|tel[eé]fono|m[oó]vil|phone|handy|portable|telefon|cellulare|телефон|điện thoại|スマホ|携帯)/iu.test(t) && P.torch.test(t);
  if (h && h.score >= 3 && !weatherQ && !onPhone && !/linterna|flashlight|torche|lanterna|фонар|đèn pin|懐中電灯|taschenlampe|torcia/iu.test(t)) return 'home';
  if (P.time.test(t) && words <= 8) return 'time';
  if (P.date.test(t) && words <= 8) return 'date';
  if (P.torch.test(t)) return 'torch';
  // (1.17.0) tu agenda: listen.js llama a extraAsk (calendar.js) antes del clima y del resumen del día
  if (words <= 12 && parseAgenda(t)) return 'agenda';
  // (1.18) «prepárame para mañana»: errand.js (after the agenda, before the weather and the day's brief)
  if (words <= 12 && ERRAND_ASK.test(t)) return 'errand';
  // (1.18) tarjetas, ensayos, entrevista, proyectos: school.js (after the errands)
  if (words <= 16 && SCHOOL_ASK.test(t) && schoolWants(t)) return 'school';
  if (P.weather.test(t)) return 'weather';
  if (BRIEF_ASK.test(t) && words <= 8) return 'brief';
  if (P.news.test(t)) return 'news';
  if (parseCall(t)) return 'call';
  if (P.volume.test(t) && words <= 10 && /\d/.test(t) && !/musi|canci|song/iu.test(t)) return 'volume';
  const media = MEDIA.find(([name, re]) => re.test(t) && !(['next', 'previous'].includes(name) && NOT_A_SONG.test(t) && !MUSIC_WORD.test(t)))?.[0];
  if (media && words <= 5) return `media:${media}`;
  const m = P.play.exec(t);
  if (m && !P.vague.test(m[1]) && !P.herPick.test(m[1])) return 'play';
  if (P.volume.test(t) && words <= 10) return 'volume';
  if (P.mute.test(t) && words <= 10) return 'mute';
  if (P.open.test(t) && words <= 14) return 'open';
  return 'ai';
}

