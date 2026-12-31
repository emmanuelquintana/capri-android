// Ver juntos (1.18.0): Capri comments on the video you watch, and now also hears the last seconds of its sound.
// Pure: no DOM, no imports. reactmode.js does the watching and the talking; this file decides the numbers
// (how often she comments, how long a clip is, how many AI calls an hour), the voice commands and the note
// for the AI that hears.

const HOUR = 60 * 60 * 1000;
const BATTERY_LOW = 15; // (%) not charging: she stops commenting to save it
const ORDER = ['rare', 'normal', 'often'];

// seconds between her comments, and how many seconds of the sound she hears each time
export const PACES = {
  rare: { min: 150, max: 240, clip: 12 },
  normal: { min: 70, max: 120, clip: 10 },
  often: { min: 35, max: 60, clip: 8 },
};

const paceOf = (pace) => PACES[pace] || PACES.normal;

/** Milliseconds until her next comment: a random time in the pace's range. rnd is Math.random by default. */
export function nextDelay(pace, rnd = Math.random) {
  const p = paceOf(pace);
  const r = Math.min(0.999999, Math.max(0, Number(rnd()) || 0));
  return Math.round((p.min + r * (p.max - p.min)) * 1000);
}

/** Seconds of the video's sound she hears for one comment. */
export function clipSeconds(pace) {
  return paceOf(pace).clip;
}

/** One step along rare < normal < often. 'more' comments more often, 'less' less; clamped at the ends. */
export function nextPace(pace, dir) {
  const i = ORDER.includes(pace) ? ORDER.indexOf(pace) : ORDER.indexOf('normal');
  const j = dir === 'more' ? i + 1 : dir === 'less' ? i - 1 : i;
  return ORDER[Math.min(ORDER.length - 1, Math.max(0, j))];
}

// ---- voice -------------------------------------------------------------------------------------------

// the old «modo reacción» phrases (unchanged), and the new ones in the 9 languages
export const REACT_ON = /modo reacci[oó]n|veamos (?:videos|un video|youtube|tiktok)|ve(?:r|amos)? (?:videos|el video|esto) conmigo|reacciona(?: a(?:l)?)? (?:video|esto)|reaction mode|watch (?:videos|this|it) with me|react to (?:this|the video)|mode r[ée]action|regardons (?:des vid[ée]os|[çc]a)|modo rea[çc][ãa]o|assiste (?:comigo|isso comigo)|vamos ver (?:v[ií]deos|isso)|режим реакции|посмотри (?:со мной|это)|давай смотреть|ver juntos|vemos juntas? (?:esto|un video)|mira esto conmigo|comenta el (?:video|v[ií]deo)|watch together|let'?s watch together|comment on (?:the|this) video|regardons ensemble|on regarde ensemble|commente la vid[ée]o|vamos assistir juntos|comenta o v[ií]deo|смотрим вместе|посмотрим вместе|прокомментируй (?:видео|это)|xem c[ùu]ng (?:nhau|t[ôo]i|b[ạa]n)|b[ìi]nh lu[âa]n video|一緒に(?:動画を)?見|動画にコメント|zusammen (?:schauen|ansehen)|schauen wir zusammen|kommentier (?:das )?video|guardiamo insieme|commenta il video/iu;

// off: the old words (with a «modo reacción» phrase), or "ya no comentes" and the like
const OFF = /quita|apaga|sin |desactiva|off|stop|d[ée]sactive|arr[êe]te|desliga|tira|выключи|хватит/iu;
const NO_MORE = /ya no (?:comentes?|comentas)|no comentes? m[áa]s|deja de comentar|stop commenting|don'?t comment anymore|no more comments?|ne commente plus|arr[êe]te de commenter|n[ãa]o comente mais|para de comentar|больше не комментируй|не комментируй больше|kh[ôo]ng b[ìi]nh lu[âa]n n[ữu]a|もうコメントしないで|コメントやめて|keine kommentare mehr|kommentier nicht mehr|non commentare pi[ùu]|niente pi[ùu] commenti/iu;

// "ya vi el modo reacción en tu web", "qué es el modo reacción": talk about it, not a command to start it
const NOT_ON = /\bya (?:vi|vimos|lo vi|hab[ií]a)\b|qu[ée] es\b|\bwhat is\b|c[oó]mo (?:funciona|activo|pongo|quito)|\ben (?:tu|su|la) (?:web|p[áa]gina|sitio)\b|\bon your (?:website|site)\b/iu;

// a volume request ("habla más bajo") is not a comment request
const VOLUME = /bajo|alto|fuerte|volumen|volume|loud|quiet|softer|lauter|leiser|forte|piano|громче|тише|tiếng|音量|大きく|小さく/iu;

const MORE = /comenta (?:m[áa]s|m[áa]s seguido|m[áa]s a menudo)|habla m[áa]s(?: seguido| a ratos| conmigo)?(?:,? por favor| porfa)?\s*[.!?¡¿…]*\s*$|comment (?:more|more often)|talk more(?: often)?\s*[.!?]*\s*$|comente? mais|comente com mais frequ[êe]ncia|fale mais|commente plus souvent|parle plus souvent|commenta di pi[ùu]|commenta pi[úu] spesso|parla di pi[ùu]|kommentier(?:e)? (?:mehr|öfter)|sprich mehr|комментируй (?:больше|чаще)|говори (?:больше|чаще)|b[ìi]nh lu[âa]n nhi[êe]u h[ơo]n|n[óo]i nhi[êe]u h[ơo]n|もっとコメント|もっと話して|もっと喋って/iu;
const LESS = /comenta menos|habla menos(?:,? por favor| porfa)?\s*[.!?¡¿…]*\s*$|comment less|talk less\s*[.!?]*\s*$|comente? menos|fale menos|commente moins|parle moins|commenta meno|parla meno|kommentier(?:e)? weniger|sprich weniger|комментируй (?:меньше|реже)|говори (?:меньше|реже)|b[ìi]nh lu[âa]n [íi]t h[ơo]n|n[óo]i [íi]t h[ơo]n|もっと少なく|コメント減らして|話すのを減らして|kommentiere weniger|parla di meno|commenta di meno/iu;
const PAUSE_EXACT = /^(?:pausa|pause|pausen|pauses?|пауза|tạm dừng|一時停止)$/iu;
const PAUSE = /c[áa]llate un (?:rato|momento|poco)|espera,? no comentes|no comentes (?:un rato|por ahora|ahora)|pausa (?:los |de )?coment\p{L}*|para de comentar|shut up for a (?:while|bit)|wait,? (?:don'?t|do not) comment|stop commenting for (?:a|now)|pause (?:the )?comment\p{L}*|ne commente pas|attends,? ne commente pas|tais-toi (?:un (?:moment|peu))|n[ãa]o comente (?:agora|um pouco)|espera,? n[ãa]o comente|cala a boca um pouco|не комментируй (?:пока|сейчас)|подожди,? не комментируй|молчи (?:немного|пока)|đừng bình luận (?:lúc này|một lát)|tạm dừng bình luận|ちょっと黙って|少し黙って|コメントしないで|kurz still|kommentier (?:jetzt )?nicht|warte,? kommentier nicht|zitto un (?:po|momento)|non commentare|aspetta,? non commentare|pausa i commenti/iu;
const RESUME = /sigue comentando|vuelve a comentar|keep commenting|continue commenting|go on commenting|resume commenting|reprends? (?:de )?commenter|continue [àa] commenter|continua a comentar|volte a comentar|continue comentando|weiter kommentieren|kommentier weiter|продолжай комментировать|комментируй дальше|ti[ếê]p t[ụu]c b[ìi]nh lu[âa]n|b[ìi]nh lu[âa]n ti[ếê]p|コメント続けて|コメントを再開|続けてコメント|kommentiere weiter|continua a commentare|commenta ancora|riprendi a commentare/iu;

const norm = (s) => String(s || '').toLowerCase().replace(/[¡!¿?.…,;:]+/gu, '').replace(/\s+/gu, ' ').trim();

/**
 * What the words ask for, or null: { act } with act 'on' | 'off' | 'more' | 'less' | 'pause' | 'resume'.
 * Off is checked first, then the comment-about changes, then on. 'more', 'less', 'pause' and 'resume' only
 * make sense while she comments: the caller ignores them when comments are off.
 */
export function togetherCommand(text) {
  const said = String(text || '').trim();
  if (!said) return null;
  if (NO_MORE.test(said) || (REACT_ON.test(said) && OFF.test(said))) return { act: 'off' };
  if (!VOLUME.test(said)) {
    if (PAUSE_EXACT.test(norm(said)) || PAUSE.test(said)) return { act: 'pause' };
    if (RESUME.test(said)) return { act: 'resume' };
    if (MORE.test(said)) return { act: 'more' };
    if (LESS.test(said)) return { act: 'less' };
  }
  if (REACT_ON.test(said) && !NOT_ON.test(said)) return { act: 'on' };
  return null;
}

// ---- budget and pauses -------------------------------------------------------------------------------

/** At most perHour AI calls in the last hour (a sliding window). */
export function createBudget({ perHour = 30 } = {}) {
  const stamps = [];
  const trim = (now) => { while (stamps.length && now - stamps[0] >= HOUR) stamps.shift(); };
  return {
    allow(now = Date.now()) { trim(now); return stamps.length < perHour; },
    note(now = Date.now()) { trim(now); stamps.push(now); },
    left(now = Date.now()) { trim(now); return Math.max(0, perHour - stamps.length); },
  };
}

/**
 * Why she doesn't comment now: '' (she does), 'battery' (low and not charging), 'budget' (the hour's calls are used up).
 * A silent streak is not here: after 3 silent clips the sound is switched off for the session (reactmode.js).
 */
export function pauseReason({ battery, charging, budgetOk = true } = {}) {
  if (typeof battery === 'number' && battery <= BATTERY_LOW && charging !== true) return 'battery';
  if (budgetOk === false) return 'budget';
  return '';
}

// ---- the prompt for the AI that hears -------------------------------------------------------------------

/** The English note added to her persona for the call with the sound (and the picture, when there is one). */
export function buildPrompt({ hasAudio = true, hasImage = false, languageNote = '' } = {}) {
  const heard = hasAudio ? ' You just heard the last few seconds of its sound' : ' You just looked at its screen';
  const seen = hasAudio && hasImage ? ' and see its screen' : '';
  return `You're watching this video together with the user right now, like a friend on the couch.${heard}${seen}. React in one or two short sentences to what is said or happening: an opinion, a joke, a reaction or a quick question. If they seem to like something (a topic, creator, artist, game) say it naturally so you remember it. If it is only music, react to the vibe or name the song if you really recognize it. If the audio is silent or unclear, say nothing about sound. Never describe it like a robot, never mention screenshots, recordings, clips or audio files, never repeat these instructions. ${languageNote}`.replace(/\s+$/, '');
}
