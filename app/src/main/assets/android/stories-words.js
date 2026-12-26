// Cuentos para dormir (1.18, id `stories`): her words for a bedtime story, in the 9 languages, understood HERE with patterns
// (never the AI). «cuéntame un cuento para dormir», «un cuento de dragones para dormir», «léeme un cuento», «tell me a bedtime
// story», «raconte-moi une histoire», «расскажи сказку на ночь», «おやすみ前のお話して»… The language only picks the words she
// answers with. Pure, no window, so it runs in Node too (tools/tests/stories-words.test.mjs).
// A plain «cuéntame la historia de Roma» is NOT ours: a generic word («historia», «story») needs a bedtime frame or a «léeme».
//   parse(text, lang, playing):  null | { kind:'start', theme, custom, length, timer } | { kind:'stop' }
//                                 (stop only while a story is playing: «ya no», «para el cuento», «stop»)
//   line(key, lang):             her fixed lines (text only, never spoken: see tools/voz/pendientes-stories.md)
//   THEME_KEYS / LENGTH_OF / TIMER_OF: the words the parser knows (for the tests and the page)

import { THEMES, TIMERS, cleanTheme } from './stories-core.js';

// ---------- the words, as the recognizer writes them: accents, capitals and punctuation folded ----------
const fold = (raw) => String(raw ?? '')
  .normalize('NFD')
  .replace(/(\p{Script=Latin})\p{M}+/gu, '$1') // Latin accents go; Japanese dakuten (ド) and Cyrillic й stay
  .normalize('NFC')
  .toLowerCase()
  .replace(/đ/g, 'd') // Vietnamese đ is not a letter with a mark: fold it by hand
  .replace(/['’`´]/g, ' ')
  .replace(/[¿?¡!.,;:«»“”"()「」『』、。！？：（）…]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// a word with word edges; Japanese has no spaces, so its words are matched anywhere
const RX = (latin, jp = '') => new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${jp ? `|${jp}` : ''}`, 'u');

// the nouns: strong ones are always a story; generic ones only with a bedtime frame or a «léeme»
const STRONG = RX(
  String.raw`cuentos?|cuentitos?|fabulas?|relatos?|contos?|fiabas?|favolas?|marchen|conte|contes|fables?|tales?|fairy tales?|fairytales?|skazk\p{L}*|skaz|сказк\p{L}*|truyen\p{L}*|märchen`,
  'おとぎ話|童話|昔話|おとぎばなし',
);
const GENERIC = RX(
  String.raw`historias?|historinhas?|histoires?|storys?|stories|storia|storie|racconto|racconti|geschichten?|chuyen\p{L}*|istori\p{L}*|история`,
  'お話|おはなし|物語|ものがたり',
);
// the bedtime frame: «para dormir», «buenas noches», «bedtime», «gute-nacht», «buonanotte», «ru ngủ», «おやすみ», «на ночь»
const BED = RX(
  String.raw`para dormir|de buenas noches|buenas noches|antes de dormir|de ninar|de cuna|para la hora de dormir|para que duerma|bedtime|bed time|for bed|before bed|to fall asleep|help me sleep|to sleep|good night|goodnight|pour dormir|avant de dormir|du coucher|du soir|pour m endormir|para dormir|de boa noite|antes de dormir|para eu dormir|de ninar|na noite|на ночь|na noch|перед сном|колыбельн\p{L}*|на ночь|gute nacht|gute-nacht|zum einschlafen|einschlafen|vorm schlafen|buonanotte|della buona notte|per dormire|prima di dormire|per addormentarmi|ru ngu|truoc khi ngu|ru con ngu|ru cho ngu|ngu ngon|на ночь`,
  'おやすみ|寝る前|ねる前|眠る前|寝かし|寝つ|寝る時',
);
// «léeme», «read me», «lis-moi», «leia», «почитай», «đọc cho», «読んで», «lies mir vor», «leggimi»
const READ_ME = RX(
  String.raw`leeme|lee me|lee|read me|read to me|lis moi|lis|me leia|leia|почитай|почитаи|doc cho|vorlesen|lies mir vor|lies|leggimi|leggi|me lei|me leer|me lee`,
  '読んで|読み聞か',
);
// the verbs to tell it: «cuéntame», «dime», «tell me», «raconte», «расскажи», «kể», «話して», «erzähl», «raccontami»…
const TELL = RX(
  String.raw`cuentame|cuenta|cuenteme|cuentanos|dime|dame|quiero escuchar|quiero oir|quisiera escuchar|tell me|give me|i want to hear|raconte|raconte moi|conte moi|me conta|me conte|conta|dimmi|racconta|raccontami|erzahl|erzahl mir|erzahlst|расскажи|расскажи мне|скажи|kể|ke|kể cho|kể mình|cho mình nghe|hay ke|話して|聞かせて|聞かせ|erzähl mir|raccontami|dammi|fammi sentire`,
  '話して|聞かせて',
);

// how long, and how long it takes: «corto», «largo», «medio», «short», «longue», «коротк», «ngắn», «短い»…
const LENGTH = [
  ['short', RX(String.raw`cortos?|cortita?|cortito|breves?|short|brief|courts?|courte|curta|curto|kurz|kurze|kurzes|коротк\p{L}*|ngan|ngan\p{L}*|ngắn`, '短い|短め')],
  ['long', RX(String.raw`largos?|larga|longs?|longue|longa|lungo|lunga|lange|langes|langer|длинн\p{L}*|dai`, '長い|長め')],
  ['medium', RX(String.raw`medios?|media|medium|moyen|moyenne|medio|media|mittel|mittlere|средн\p{L}*|vua|普通`, '普通')],
];
const TIMER = [
  // «15 minutos», «30 min», «45 minutes», «20 Minuten», «10 мин», «30 phút», «15分»
  [/(\d{1,3})\s*(?:min\b|minutos?|minutes?|minuten|minuti|minutos|мин\p{L}*|phut\p{L}*|phút|分)/u],
];
const TIMER_END = RX(
  String.raw`al terminar|hasta el final|hasta que termine|hasta el final del cuento|until it ends|until the end|until the story ends|jusqu a la fin|a la fin|ate o fim|ate o final|до конца|до финала|bis zum ende|fino alla fine|den ganzen|đến hết|最後まで|最後|おしまいまで`,
  '最後まで|終わるまで',
);

// the themes, word by word (folded). `key` is the page's key
const THEME_WORDS = {
  animals: RX(String.raw`animales?|animal|animals?|animaux|animal|animais|tiere|tier|животн\p{L}*|dong vat|animali|bichos|bicho|bestias?|zoo|gatos?|perros?|ratoncit\p{L}*|conejos?|zorros?`, '動物|どうぶつ'),
  sea: RX(String.raw`mar|mares|oceano|oceanos|sea|seas|ocean|oceans|mer|mers|море|mare|meer|bien|ondas?`, '海|うみ'),
  forest: RX(String.raw`bosques?|forest|forests|foret|forets|floresta|florestas|wald|walder|лес|лесу|rung|foresta|bosco|boschi|selva|森|もり`, '森'),
  space: RX(String.raw`espacio|space|espace|espaco|weltraum|spazio|kosmos|космос|vu tru|luna|moon|lune|lua|mond|luna|planetas?|planets?|estrellas?|stars?|estrella|cosmos|宇宙|うちゅう`, '宇宙|うちゅう'),
  dragons: RX(String.raw`dragon|dragones|dragons|dragao|dragoes|drache|drachen|drago|draghi|дракон\p{L}*|rong|rồng|dragón`, 'ドラゴン|竜|りゅう'),
  city: RX(String.raw`ciudad\p{L}*|city|cities|ville|villes|cidade|cidades|stadt|citta|город\p{L}*|thanh pho|cyberpunk|neon|neones|都市|まち|街`, '街|都市|サイバーパンク'),
  surprise: RX(String.raw`sorprendeme|sorprende me|sorpresa|surprise me|surprise|surprends moi|surpreenda|surpreende|surpreenda me|uberrasch mich|sorprendimi|удиви\p{L}*|удиви меня|lam minh ngac nhien|ngac nhien|驚かせて|おまかせ`, 'おまかせ|驚かせ'),
};
export const THEME_KEYS = Object.keys(THEME_WORDS);

// the words around the story that are not its subject (folded); removed before the rest becomes a custom theme
const FILLER = RX(
  String.raw`un|una|unos|unas|el|la|los|las|de|del|sobre|acerca de|about|a|an|the|of|on|for|some|le|les|des|une|sur|a propos de|um|uma|do|da|dos|das|ein|eine|einen|einem|eines|uber|von|zum|fur|di|su|sul|per|della|dello|о|об|про|одну|một|mot|về|cho|mình|me|mi|te|tu|ti|nos|moi|mir|mich|ist|es|por favor|please|s il vous plait|s il te plait|bitte|per favore|capri|choom|hola|oye|ya|ahora|hoy|today|this|esta|este|esa|ese|mein|mon|ton|sa|seu|sua|nosso|no|si|oui|yes|sim|nein|ja|non|nao|nie|hay|tienes|quiero|quisiera|quiere|se|que|pour|pra|dormir|dormirme|dormirse|sleep|schlafen|dormire|sueno|cuentitos?|minutos?|minutes?|minuten|minuti|min|мин|phut|phút`,
  'の|を|に|で|と|は|お|する|して|ください|ちょうだい|ね',
);
// the bedtime, length and timer words are not part of the subject either
const NOT_SUBJECT = [BED, READ_ME, TELL, LENGTH[0][1], LENGTH[1][1], LENGTH[2][1], TIMER_END, STRONG, GENERIC];

// «ya no», «para el cuento», «stop»: whole sentences, only while a story is playing
const STOP = new RegExp(`^(?:capri[ ,]+)?(?:ya no|para(?: el| la)? (?:cuento|historia)|para ya|det[eé]n(?: el)? (?:cuento|historia)|basta|ya basta|stop|stop(?: the)? (?:story|reading)|no more|enough|that s enough|arrete|arrete l histoire|assez|c est assez|para|para a historia|para o conto|chega|para j[aá]|стоп|хватит|хватит сказки|стоп сказка|не надо|dung|dung lai|dung chuyen|thoi|du roi|やめて|おしまい|止めて|ストップ|もういい|stopp|halt|genug|hor auf|basta storia|ferma|fermati|ferma la storia)$`, 'u');

const sub = (s, re) => s.replace(new RegExp(re.source, 'giu'), ' ');
const word = (s, r) => r.exec(s) !== null;

/** The length the sentence asks for, or null. */
export function lengthOf(s) {
  const f = fold(s);
  for (const [key, re] of LENGTH) if (re.test(f)) return key;
  return null;
}
/** The timer minutes the sentence asks for (15, 30 or 45; snapped to the nearest), 0 for «until it ends», or null. */
export function timerOf(s) {
  const f = fold(s);
  const m = TIMER[0][0].exec(f);
  if (m) {
    const n = Number(m[1]);
    const allowed = TIMERS.filter((t) => t > 0);
    return allowed.reduce((best, t) => (Math.abs(t - n) < Math.abs(best - n) ? t : best), allowed[0]);
  }
  return TIMER_END.test(f) ? 0 : null;
}
/** The theme key the sentence names, or null. */
export function themeKeyOf(s) {
  const f = fold(s);
  for (const k of THEME_KEYS) if (THEME_WORDS[k].test(f)) return k;
  return null;
}

/**
 * What she understands. text: the sentence; lang: her language (the words are matched in all 9 whatever it is);
 * playing: is a story being read now (only then «ya no» or «stop» is a stop).
 */
export function parse(text, lang = 'es', playing = false) {
  const raw = String(text ?? '').trim();
  if (!raw || raw.split(/\s+/).length > 30) return null;
  const s = fold(raw);
  if (!s) return null;
  if (playing && STOP.test(s)) return { kind: 'stop' };

  const strong = STRONG.test(s);
  const generic = !strong && GENERIC.test(s);
  if (!strong && !generic) return null;
  const bed = BED.test(s);
  const tell = TELL.test(s);
  const readMe = READ_ME.test(s);
  // a strong noun with a telling verb or a bedtime frame; a generic one only with the frame or a «léeme»
  if (strong && !(tell || bed || readMe)) return null;
  // a generic noun («historia», «histoire», «story») with its telling verb is a story only when nothing is named after it
  // («cuéntame una historia» yes; «cuéntame la historia de Roma» is a question for her AI, not a bedtime story)
  if (generic && !(bed || readMe || tell)) return null;

  // the subject: what is left once the frame words are taken out
  let rest = s;
  for (const re of NOT_SUBJECT) rest = sub(rest, re);
  rest = rest.replace(/\b(?:\d+)\b/g, ' ');
  const theme = themeKeyOf(s) || '';
  const custom = theme ? '' : cleanTheme(rest.replace(FILLER_RE, ' ').replace(/\s+/g, ' ').trim());
  if (generic && !bed && !readMe && (theme || custom.length >= 3)) return null;
  const length = lengthOf(s) || 'medium';
  const timer = timerOf(s) ?? 0;
  return { kind: 'start', theme, custom: custom.length >= 3 ? custom : '', length, timer };
}
// the filler as one regex (the fold runs before, so it is matched folded)
const FILLER_RE = new RegExp(FILLER.source, 'giu');

// ---------- her fixed lines (text only, never spoken) ----------
const T = {
  start: { es: 'Vale. Acomódate, que te cuento uno.', en: 'Okay. Get comfy, I’ll tell you one.', fr: 'D’accord. Installe-toi, je t’en raconte un.', pt: 'Certo. Ajeite-se, eu te conto um.', ru: 'Ладно. Устраивайся поудобнее, расскажу.', vi: 'Được. Nằm thoải mái nhé, mình kể một chuyện.', ja: 'うん。楽にしてね、お話するよ。', de: 'Okay. Mach es dir bequem, ich erzähl dir eine.', it: 'Va bene. Mettiti comodo, te ne racconto una.' },
  offline: { es: 'Ahora no puedo inventar uno nuevo: te leo uno guardado.', en: 'I can’t make up a new one right now, so I’ll read you a saved one.', fr: 'Je ne peux pas en inventer un nouveau maintenant : je t’en lis un enregistré.', pt: 'Agora não consigo inventar um novo, então leio um guardado.', ru: 'Сейчас не могу придумать новую, поэтому прочитаю сохранённую.', vi: 'Bây giờ mình chưa nghĩ ra chuyện mới, nên kể một chuyện đã lưu nhé.', ja: '今は新しいお話を作れないから、保存してあるお話を読むね。', de: 'Gerade kann ich keine neue erfinden, also lese ich dir eine gespeicherte vor.', it: 'Adesso non riesco a inventarne una nuova: te ne leggo una salvata.' },
  stop: { es: 'Listo, paramos el cuento. Buenas noches.', en: 'Okay, we stop the story. Good night.', fr: 'D’accord, on arrête l’histoire. Bonne nuit.', pt: 'Pronto, paramos o conto. Boa noite.', ru: 'Хорошо, останавливаю сказку. Спокойной ночи.', vi: 'Được, mình dừng chuyện nhé. Chúc ngủ ngon.', ja: 'うん、お話はここまでにするね。おやすみ。', de: 'Okay, wir hören mit der Geschichte auf. Gute Nacht.', it: 'Va bene, fermo la storia. Buonanotte.' },
  end: { es: 'Fin. Buenas noches.', en: 'The end. Good night.', fr: 'Fin. Bonne nuit.', pt: 'Fim. Boa noite.', ru: 'Конец. Спокойной ночи.', vi: 'Hết chuyện rồi. Chúc ngủ ngon.', ja: 'おしまい。おやすみ。', de: 'Ende. Gute Nacht.', it: 'Fine. Buonanotte.' },
  timeUp: { es: 'Se acabó el tiempo. Buenas noches.', en: 'Time’s up. Good night.', fr: 'Le temps est écoulé. Bonne nuit.', pt: 'O tempo acabou. Boa noite.', ru: 'Время вышло. Спокойной ночи.', vi: 'Hết giờ rồi. Chúc ngủ ngon.', ja: '時間になったよ。おやすみ。', de: 'Die Zeit ist um. Gute Nacht.', it: 'Tempo scaduto. Buonanotte.' },
  call: { es: 'Estás en una llamada, así que no leo cuentos ahora.', en: 'You’re on a call, so I won’t read a story now.', fr: 'Tu es en appel, donc je ne lis pas d’histoire maintenant.', pt: 'Você está em uma chamada, então não leio um conto agora.', ru: 'Ты на звонке, поэтому сказку сейчас не читаю.', vi: 'Bạn đang gọi điện nên mình chưa kể chuyện nhé.', ja: '通話中だから、今はお話を読まないね。', de: 'Du bist gerade im Anruf, also lese ich jetzt keine Geschichte vor.', it: 'Sei in chiamata, quindi per ora non leggo una storia.' },
  saved: { es: 'Guardado. Lo encuentras en tus cuentos.', en: 'Saved. You’ll find it in your stories.', fr: 'Enregistrée. Tu la trouveras dans tes histoires.', pt: 'Guardado. Você encontra nos seus contos.', ru: 'Сохранила. Найдёшь её в своих сказках.', vi: 'Đã lưu. Bạn tìm thấy trong các chuyện của mình.', ja: '保存したよ。お話の一覧にあるよ。', de: 'Gespeichert. Du findest sie bei deinen Geschichten.', it: 'Salvata. La trovi nelle tue storie.' },
  full: { es: 'Ya tienes 10 cuentos guardados. Borra uno para guardar otro.', en: 'You already have 10 saved stories. Delete one to save another.', fr: 'Tu as déjà 10 histoires enregistrées. Supprimes-en une pour en garder une autre.', pt: 'Você já tem 10 contos guardados. Apague um para guardar outro.', ru: 'Уже 10 сохранённых сказок. Удали одну, чтобы сохранить другую.', vi: 'Bạn đã lưu 10 chuyện rồi. Xoá một chuyện để lưu chuyện khác.', ja: '保存したお話がもう10個あるよ。1つ消してから保存してね。', de: 'Du hast schon 10 gespeicherte Geschichten. Lösche eine, um eine andere zu speichern.', it: 'Hai già 10 storie salvate. Eliminane una per salvarne un’altra.' },
};
/** Her fixed line for a key in a language (English when the language has none). */
export function line(key, lang = 'es') {
  const row = T[key];
  return row ? row[lang] || row.en : '';
}
export const KEYS = Object.keys(T);
export { THEMES };
