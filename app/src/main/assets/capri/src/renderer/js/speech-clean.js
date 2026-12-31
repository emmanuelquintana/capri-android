// What the recognizer wrote, made easier to understand before any command looks at it (1.14.0, Emma: "mejora todos los
// comandos de voz"): the politeness people put around a request ("oye, ¿puedes abrir Spotify por favor?"), requests said
// with the verb in its infinitive ("puedes abrir" → "abre"), and the app names the recognizer spells out loud
// ("spoti fai", "guasap", "you tube"). Pure text in, text out (no window), so it runs in Node too
// (tools/tests/speech-clean.test.mjs). It never changes what a command means: if nothing here applies, the text is
// returned exactly as it came.

// "can you…", "puedes…": what comes before the verb. Followed by the real request.
const POLITE_LEAD = new RegExp(
  '^(?:(?:ey|eh|hey|ok|okay|vale|bueno|pues|a ver|um|uh|oye(?!\\s+(?:este|ese|el)\\s+v[ií]deo)|' +
  'por favor|porfa|por fis|please|pls|s’il te plaît|s\'il te plaît|s’il vous plaît|por gentileza|bitte|per favore|пожалуйста|làm ơn|お願い|' +
  'me (?:puedes|podr[ií]as|haces el favor de|ayudas a)|(?:puedes|podr[ií]as|puede|podr[ií]a)|hazme el favor de|ten la bondad de|' +
  'quiero que(?: me)?|necesito que(?: me)?|quisiera que(?: me)?|me gustar[ií]a que(?: me)?|' +
  'can you|could you|would you|will you|can u|could u|i want you to|i need you to|i(?:’|\')d like you to|i would like you to|go ahead and|' +
  'peux-tu|peux tu|pourrais-tu|pourrais tu|pouvez-vous|pouvez vous|je veux que tu|' +
  'voc[eê] pode|pode|poderia|pra mim|' +
  'kannst du|k[oö]nntest du|' +
  'puoi|potresti|' +
  'можешь|ты можешь|ты не мог бы|' +
  'bạn có thể|bạn làm ơn)[\\s,]+)+', 'iu');

const POLITE_TAIL = /(?:[\s,]+(?:por favor|porfa|por fis|please|pls|s[’']il te pla[iî]t|s[’']il vous pla[iî]t|bitte|per favore|пожалуйста|làm ơn))+[\s.!?]*$/iu;

// "puedes abrir" → "abre": the infinitive after the polite lead, as the imperative the commands look for
const INF = {
  es: { abrir: 'abre', cerrar: 'cierra', poner: 'pon', ponerme: 'ponme', apagar: 'apaga', encender: 'enciende', prender: 'prende', reproducir: 'reproduce', tocar: 'toca',
    llamar: 'llama', buscar: 'busca', subir: 'sube', bajar: 'baja', activar: 'activa', desactivar: 'desactiva', programar: 'programa', quitar: 'quita', mostrar: 'muestra',
    decir: 'di', cambiar: 'cambia', mandar: 'manda', enviar: 'envía', pausar: 'pausa', parar: 'para', detener: 'detén', continuar: 'continúa', saltar: 'salta', cantar: 'canta',
    avisar: 'avisa', recordar: 'recuerda', cancelar: 'cancela', silenciar: 'silencia', lanzar: 'lanza', iniciar: 'inicia', pongas: 'pon', abras: 'abre', apagues: 'apaga', enciendas: 'enciende', prendas: 'prende', llames: 'llama', busques: 'busca', subas: 'sube', bajes: 'baja', reproduzcas: 'reproduce', cambies: 'cambia', muestres: 'muestra', digas: 'di', mandes: 'manda', pauses: 'pausa', cierres: 'cierra', quites: 'quita', actives: 'activa', desactives: 'desactiva', abrirme: 'ábreme', decirme: 'dime', mostrarme: 'muéstrame' },
  fr: { ouvrir: 'ouvre', fermer: 'ferme', mettre: 'mets', éteindre: 'éteins', allumer: 'allume', lancer: 'lance', jouer: 'joue', appeler: 'appelle', chercher: 'cherche',
    augmenter: 'augmente', baisser: 'baisse', activer: 'active', désactiver: 'désactive', montrer: 'montre', dire: 'dis', changer: 'change', envoyer: 'envoie', arrêter: 'arrête', passer: 'passe' },
  pt: { abrir: 'abre', fechar: 'fecha', colocar: 'coloca', ligar: 'liga', desligar: 'desliga', tocar: 'toca', chamar: 'chama', procurar: 'procura', aumentar: 'aumenta',
    abaixar: 'abaixa', ativar: 'ativa', desativar: 'desativa', mostrar: 'mostra', mudar: 'muda', enviar: 'envia', parar: 'para', pausar: 'pausa', acender: 'acende', apagar: 'apaga' },
};
const INF_ES = new RegExp(`^(${Object.keys(INF.es).join('|')})(?=\\s|$)`, 'iu');
const INF_FR = new RegExp(`^(${Object.keys(INF.fr).join('|')})(?=\\s|$)`, 'iu');
const INF_PT = new RegExp(`^(${Object.keys(INF.pt).join('|')})(?=\\s|$)`, 'iu');

// how the recognizer spells the names of things said aloud → what they're called
const SPELLED = [
  [/(?<![\p{L}\p{N}])(?:spoti fai|spoty fai|espoti fai|espotifai|spotifay|spotifi|spoti)(?![\p{L}\p{N}])/giu, 'spotify'],
  [/(?<![\p{L}\p{N}])(?:you ?tube|yutub|yutube|iutub|ютуб|ю туб)(?![\p{L}\p{N}])/giu, 'youtube'],
  [/(?<![\p{L}\p{N}])(?:guasap|wasap|guatsap|whats app|what's app|watsap|whatsap|ватсап|вацап)(?![\p{L}\p{N}])/giu, 'whatsapp'],
  [/(?<![\p{L}\p{N}])(?:face ?book|feisbuk|фейсбук)(?![\p{L}\p{N}])/giu, 'facebook'],
  [/(?<![\p{L}\p{N}])(?:insta gram|instagran|инстаграм)(?![\p{L}\p{N}])/giu, 'instagram'],
  [/(?<![\p{L}\p{N}])(?:tik ?tok|tic ?toc|tiktoc|тикток)(?![\p{L}\p{N}])/giu, 'tiktok'],
  [/(?<![\p{L}\p{N}])(?:dis ?cord|discor|дискорд)(?![\p{L}\p{N}])/giu, 'discord'],
  [/(?<![\p{L}\p{N}])(?:tele ?gram|telegran|телеграм)(?![\p{L}\p{N}])/giu, 'telegram'],
  [/(?<![\p{L}\p{N}])(?:net ?flix|netflis|нетфликс)(?![\p{L}\p{N}])/giu, 'netflix'],
  [/(?<![\p{L}\p{N}])(?:crom|cromo)(?![\p{L}\p{N}])/giu, 'chrome'],
  [/(?<![\p{L}\p{N}])(?:j?imeil|gee ?mail|g mail|джимейл)(?![\p{L}\p{N}])/giu, 'gmail'],
  [/(?<![\p{L}\p{N}])(?:google maps|gugul maps)(?![\p{L}\p{N}])/giu, 'maps'],
  [/(?<![\p{L}\p{N}])(?:twich|tuich|twitch tv)(?![\p{L}\p{N}])/giu, 'twitch'],
  [/(?<![\p{L}\p{N}])(?:play ?store|plei stor)(?![\p{L}\p{N}])/giu, 'play store'],
];

/** The same request, said plainly. */
export function tidy(text) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return t;
  const before = t;
  t = t.replace(POLITE_LEAD, '').replace(POLITE_TAIL, '').trim();
  if (!t) return before; // it was only politeness ("por favor"): leave it, her name alone has its own meaning
  if (t !== before) {
    // "puedes abrir spotify" → "abre spotify"
    const m = INF_ES.exec(t) || INF_FR.exec(t) || INF_PT.exec(t);
    if (m) {
      const w = m[1].toLowerCase();
      const to = INF.es[w] || INF.fr[w] || INF.pt[w];
      if (to) t = to + t.slice(m[1].length);
    }
  }
  // (1.17 audit) «no pongas música» / «no apagues la luz» is the opposite order: its «no» is not stray noise, so it is left as said
  if (/^no\s+\p{L}{2,}(?:as|es)(?![\p{L}])/iu.test(t) && !/^no\s+(?:es|hay|ves|sé)\b/iu.test(t)) return t;
  for (const [re, to] of SPELLED) t = t.replace(re, to);
  // "pon pon música": the recognizer said a word twice in a row
  t = t.replace(/(?<![\p{L}])(\p{L}{2,})\s+\1(?![\p{L}])/giu, '$1');
  return repair(t).text;
}

// ---------- the verb, even when the recognizer mangled it (1.14.0, Emma: "reproduce dulce soledad" → "desde produce dulce soledad") ----------
// Commands begin with a verb. The recognizer drops its first syllable ("produce" for "reproduce"), adds a stray word in
// front ("desde", "pues", "ya"), or writes a near miss ("toka", "yama", "abri"). Here the first words are repaired to
// the verb the commands look for, never touching the rest of the sentence (the song, the contact, the app).
const CANON = {
  // español
  reproduce: ['reproduce', 'reproducir', 'reproduces', 'reproduzca', 'reproduzcas', 'reproducime', 'produce', 'produces', 'roduce', 'reproduse', 'repoduce', 'reprodusca', 'reproduci', 'reproducelo', 'reproducela'],
  pon: ['pon', 'pone', 'pom', 'ponme', 'ponga', 'poner', 'ponle', 'ponlo', 'ponla', 'pónme', 'ponmelo', 'ponmela'],
  toca: ['toca', 'tocar', 'toka', 'tocame', 'tocá', 'tocas'],
  abre: ['abre', 'abri', 'abrir', 'abra', 'abrime', 'abreme', 'abres', 'habre', 'abe'],
  cierra: ['cierra', 'cerrar', 'cierre', 'sierra', 'cierrame'],
  llama: ['llama', 'llamar', 'llame', 'yama', 'llamale', 'llamame', 'llamá', 'llamas'],
  marca: ['marca', 'marcar', 'marque', 'marcale'],
  apaga: ['apaga', 'apagar', 'apague', 'apaja', 'apagame', 'apagalo', 'apagala', 'apaca', 'apagas'],
  enciende: ['enciende', 'encender', 'encienda', 'ensiende', 'prende', 'prender', 'prenda', 'prendelo', 'prendela', 'enciendelo', 'enciendela', 'ensender', 'encendé'],
  busca: ['busca', 'buscar', 'busque', 'buska', 'buscame', 'buscalo', 'buscas'],
  sube: ['sube', 'subir', 'suba', 'subele', 'subes'],
  baja: ['baja', 'bajar', 'baje', 'bajale', 'bajas', 'vaja'],
  pausa: ['pausa', 'pausar', 'pausas', 'pauza'],
  continua: ['continua', 'continuar', 'continúa', 'sigue', 'seguir'],
  salta: ['salta', 'saltar', 'salte', 'cambia', 'cambiar'],
  silencia: ['silencia', 'silenciar', 'mutea', 'mutear'],
  dime: ['dime', 'decir', 'dime', 'dimelo'],
  recuerdame: ['recuerdame', 'recuérdame', 'recordame', 'recuerda', 'avisame', 'avísame'],
  despiertame: ['despiertame', 'despiértame', 'despertame', 'despierta'],
  // English
  play: ['play', 'plays', 'plei', 'pley', 'plae', 'blay'],
  open: ['open', 'opens', 'opan', 'oppen'],
  call: ['call', 'calls', 'cal', 'col'],
  search: ['search', 'surch', 'serch', 'seach', 'sirch'],
  turn: ['turn', 'tern', 'torn'],
  stop: ['stop', 'stap', 'stob'],
  pause: ['pause', 'paws', 'pawse'],
  // français
  joue: ['joue', 'jouer', 'jou', 'jouez'],
  mets: ['mets', 'met', 'mettre', 'mais'],
  ouvre: ['ouvre', 'ouvrir', 'ouvres', 'ouvr'],
  appelle: ['appelle', 'appeler', 'appel', 'apelle'],
  // português
  toque: ['toque', 'tocar'],
  coloca: ['coloca', 'colocar', 'coloque', 'colocar'],
  liga: ['liga', 'ligar', 'ligue'],
  procura: ['procura', 'procurar', 'procure'],
};
// forms the commands know as they are (kept when said)
const KEEP = new Set(['reproduce', 'pon', 'ponme', 'ponle', 'toca', 'abre', 'cierra', 'llama', 'llamale', 'llamame', 'marca', 'marcale', 'apaga', 'enciende', 'prende', 'busca', 'sube', 'baja', 'pausa', 'continua', 'sigue', 'salta', 'cambia', 'silencia', 'dime', 'recuerdame', 'avisame', 'despiertame', 'play', 'open', 'call', 'search', 'turn', 'stop', 'pause', 'joue', 'mets', 'met', 'ouvre', 'appelle', 'toque', 'coloca', 'liga', 'procura']);
const FORM = new Map();
for (const [canon, forms] of Object.entries(CANON)) for (const f of forms) if (!FORM.has(f)) FORM.set(f, canon);
const FORMS_BY_LEN = [...FORM.entries()];
// words that are only noise before a command (never a verb): the recognizer's stray starts
const JUNK = new Set(['desde', 'de', 'y', 'e', 'o', 'pues', 'ya', 'a', 'ver', 'entonces', 'oye', 'oiga', 'hey', 'ey', 'eh', 'ok', 'okay', 'okey', 'este', 'esto', 'mira', 'mm', 'mmm', 'um', 'uh', 'ah', 'bueno', 'vale', 'bien', 'pero', 'que', 'si', 'sí', 'no', 'ahora', 'ahorita', 'capri', 'chat', 'and', 'so', 'then', 'now', 'well', 'uh', 'hmm', 'the', 'et', 'alors', 'bon', 'ben', 'e', 'então', 'agora', 'olha', 'ahí', 'ahi', 'la', 'el', 'lo', 'un', 'una']);
// near a verb but not one ("la llamada de ayer", "un apagón")
const NOT_VERB = new Set(['llamada', 'llamadas', 'llamado', 'subida', 'bajada', 'tocado', 'marcas', 'marcos', 'apagon', 'apagones', 'ponencia', 'buscador', 'abrazo', 'abrigo', 'cerrado', 'cierres', 'opened', 'called', 'plays', 'turned', 'turns',
  // (1.16.7, «recupera» salía «recuérdame») verbs and words that sit a letter or two from a command verb and mean something else
  'recupera', 'recuperar', 'recuperas', 'recupere', 'recuperen', 'recuperalo', 'recuperala', 'recuperame', 'recuperado', 'recuerdo', 'recuerdos', 'recorta', 'recortar', 'recoge', 'recoger', 'recorre', 'repara', 'reparar', 'reparame', 'reproche', 'repasa', 'repasar', 'repite', 'repetir', 'rebusca', 'rebuscar', 'toco', 'tocino', 'subo', 'bajo', 'apago', 'abro', 'cierro', 'llamo', 'busco', 'pongo', 'marco', 'sigo', 'salto', 'cambio', 'despierto', 'avisa', 'avisar', 'despide', 'despedir', 'pautas', 'pausado', 'pausada']);
const plainWord = (w) => w.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** The canonical verb a word is (or nearly is), or null. */
export function verbOf(word) {
  const w = plainWord(word);
  if (!w) return null;
  const exact = FORM.get(w);
  if (exact) return exact;
  if (NOT_VERB.has(w)) return null;
  if (w.length < 6) return null; // shorter words only count when they are exactly a known form ("passe" is not "pause")
  let best = null, bestD = 99;
  for (const [form, canon] of FORMS_BY_LEN) {
    const f = plainWord(form);
    // the same start, and few edits for the length of the shorter word
    const shorter = Math.min(w.length, f.length);
    const max = shorter >= 7 ? 2 : shorter >= 5 ? 1 : 0;
    if (w[0] === f[0] && max) {
      const d = lev(w, f, max);
      if (d <= max && d < bestD) { best = canon; bestD = d; }
    }
    // the first syllable lost: "produce" for "reproduce", "roduce"
    if (f.length > w.length && f.endsWith(w) && f.length - w.length <= 3 && bestD > 1) { best = canon; bestD = 1; }
  }
  return best;
}

/**
 * Repairs the start of a request: stray words dropped, the verb written the way the commands look for it.
 * { text, verb }: verb = the canonical verb it starts with now (or null when it doesn't start with one).
 */
export function repair(text) {
  const tokens = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return { text: '', verb: null };
  // the first of the first three words that is a verb; only noise words in front of it are dropped
  for (let i = 0; i < Math.min(3, tokens.length); i++) {
    const clean = tokens[i].replace(/[.,;:!?¿¡]+/g, '');
    if (i > 0 && !tokens.slice(0, i).every((t) => JUNK.has(plainWord(t.replace(/[.,;:!?¿¡]+/g, ''))))) break;
    const v = verbOf(clean);
    if (v) {
      const keep = tokens.slice(i + 1);
      // the verb as the commands know it (the infinitive and the mangled spellings become it), except the forms they know too
      const out = [KEEP.has(plainWord(clean)) ? clean : v, ...keep].join(' ');
      return { text: out, verb: v };
    }
  }
  return { text: tokens.join(' '), verb: null };
}
