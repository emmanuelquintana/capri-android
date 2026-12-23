// (1.17.0, Emma: «rutinas con nombre») Your own routines: you give one a name and some steps, and saying it ("Capri, modo estudio")
// does the steps one after another: lower the volume, play music, start a timer… The words only (no window, no bridge), so it
// runs in Node too (tools/tests/routines-core.test.mjs). routines.js keeps them and runs them; each step is one of her instant
// commands (phone-orders-core.js, her chat's commands, the clock, her modes), never her AI.
//   parseCreate(raw, knows):   { name, steps[] } | null   "crea la rutina modo estudio: baja el volumen y pon música"
//   matchRoutine(raw, list):   the routine said by name, or null   "modo estudio", "activa la rutina de estudio"
//   parseManage(raw):          { what:'list' } | { what:'delete'|'describe', key } | { what:'stop' } | null
//   splitSteps(text, knows):   the steps of a sentence; a plain "y" splits only when both sides are commands
//   isRisky(step):             sends, calls, deletes, buys, installs: asks "¿lo hago?" first, every time
//   reservedName(name):        true when the name is one of her own modes (zen, sueño, lectura…)

export const MAX_ROUTINES = 12;
export const MAX_STEPS = 8;
export const MAX_NAME = 30;

// ---------- words, as the recognizer writes them: accents and capitals folded (Latin, Cyrillic, Vietnamese); length kept ----------
export const fold = (raw) => Array.from(String(raw ?? ''), (c) => (/[\u0000-ɏЀ-ӿḀ-ỿ]/u.test(c) ? c.normalize('NFD')[0] : c)).join('').toLowerCase().replace(/[’`´]/g, "'");
const L = (latin) => `(?<![\\p{L}])(?:${latin})(?![\\p{L}])`;
const re = (src, flags = 'u') => new RegExp(src, flags);

const LEAD = re(`^(?:(?:capri|kapri|капри|カプリ|oye|hey|ey|ok|okay|ya|bueno|porfa|por favor|please|pls|s'il te plait|bitte)[\\s,]+)+`);
const TAIL = re(`[\\s,]+(?:por favor|porfa|please|pls|s'il te plait|bitte|ya|ahora|now|maintenant|agora|jetzt|adesso|сейчас)\\s*$`);
const strip = (t) => {
  let s = fold(t).replace(/[¿?¡!.;:«»“”"()]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (;;) {
    const next = s.replace(LEAD, '').replace(TAIL, '').trim();
    if (next === s) return s;
    s = next;
  }
};

// the word for a routine, and the words that make "modo estudio" a routine called estudio
const ROUTINE_W = L('rutinas?|routines?|rotinas?|rituals?|ritual|рутин\\p{L}*|рутина|ルーティン|quy trinh');
const MODE_W = L('modo|mode|modalite|modalita|modus|режим\\p{L}*|chế độ|che do') + '|モード';
const FILLER = re(`(?:^|\\s)(?:de|del|la|el|los|las|mi|mis|tu|tus|un|una|the|my|your|a|an|of|le|les|du|des|mon|ma|mes|ton|ta|o|os|as|meu|minha|der|die|das|dem|den|mein|meine|il|lo|gli|le|mio|mia|di|della|мой|моя|мою)(?=\\s|$)`, 'gu');

/** The name as a key to compare: "Modo Estudio" and "la rutina de estudio" both give "estudio". */
export function nameKey(name) {
  let s = fold(name).replace(/[¿?¡!.,;:«»“”"()]+/g, ' ');
  s = s.replace(new RegExp(ROUTINE_W, 'gu'), ' ').replace(new RegExp(MODE_W, 'gu'), ' ');
  for (let i = 0; i < 3; i++) s = s.replace(FILLER, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- her own modes: a routine can't take their names ----------
const RESERVED = [
  'zen', 'concentracion', 'concentration', 'concentrazione', 'focus', 'foco', 'enfoque', 'fokus', 'konzentration', 'sueno', 'sleep', 'dormir', 'sommeil', 'schlaf', 'sonno',
  'lectura', 'reading', 'lecture', 'leitura', 'lesen', 'lettura', 'reaccion', 'reaction', 'reacao', 'reaktion', 'reazione', 'gamer', 'juego', 'game', 'jeu', 'spiel', 'gioco',
  'streaming', 'stream', 'directo', 'piloto', 'pilot', 'navidad', 'christmas', 'noel', 'natal', 'weihnachten', 'natale', 'icono', 'icon', 'icone', 'en vivo', 'live', 'rutina', 'routine',
  'musica', 'music', 'volumen', 'volume', 'alarma', 'alarm', 'temporizador', 'timer',
];
/** True when a name is already one of her own modes or commands ("zen", "sueño", "música"). */
export function reservedName(name) {
  const k = nameKey(name);
  return !k || RESERVED.includes(k);
}

// ---------- the steps ----------
const STRONG = /\s*(?:[,;\n]|\s+(?:y luego|y después|y despues|y entonces|y a continuaci[oó]n|and then|then|luego|después|despues|entonces|ensuite|puis|et ensuite|e depois|depois|dann|danach|und dann|poi|dopo|e poi|потом|затем|а потом|そして|それから)\s+)\s*/iu;
const WEAK = /\s+(?:y|e|and|et|und|и)\s+/iu;
const trimStep = (s) => s.trim().replace(/^(?:primero|first|d'abord|primeiro|zuerst|prima|сначала)\s+/iu, '').replace(/[.!?¡¿]+$/u, '').trim();

/**
 * The steps in a sentence. A comma or "luego" always splits; a plain "y" splits only when both sides are commands
 * (knows(step) says so), so "pon Tusa y Karol G" stays one step. At most MAX_STEPS.
 */
export function splitSteps(text, knows = null) {
  const out = [];
  for (const part of String(text ?? '').split(STRONG).map(trimStep).filter(Boolean)) {
    const weak = part.split(WEAK).map(trimStep).filter(Boolean);
    if (weak.length > 1 && knows && weak.every((p) => knows(p))) out.push(...weak);
    else out.push(part);
  }
  return out.slice(0, MAX_STEPS);
}

// a step that sends, calls, deletes, buys, pays or installs: never done without a yes, even inside a routine
const RISKY = re(L('llama\\p{L}*|llamar|call|calls|ring|appelle\\p{L}*|ligue|liga|ruf\\p{L}*|chiama\\p{L}*|позвони\\p{L}*|manda\\p{L}*|mandale|envia\\p{L}*|enviar|send|text|escribe\\p{L}*|mensaje\\p{L}*|message|messages|nachricht|mensagem|messaggio|envoie\\p{L}*|schick\\p{L}*|invia\\p{L}*|отправ\\p{L}*|borra\\p{L}*|elimina\\p{L}*|delete|remove|erase|supprime\\p{L}*|apaga os dados|loesch\\p{L}*|lösch\\p{L}*|cancella\\p{L}*|удали\\p{L}*|compra\\p{L}*|comprar|buy|purchase|order|acheter|achete|kauf\\p{L}*|acquista\\p{L}*|купи\\p{L}*|paga\\p{L}*|pagar|pay|payer|zahl\\p{L}*|paga|оплати\\p{L}*|transfer\\p{L}*|instala\\p{L}*|install\\p{L}*|desinstala\\p{L}*|uninstall|formatea\\p{L}*|restablece\\p{L}*|factory reset|reset') + '|送って|電話|削除|購入|支払い');
/** True when a step must be confirmed before it runs. */
export const isRisky = (step) => RISKY.test(fold(step));

// ---------- creating ----------
const CREATE_V = re(L("crea(?:r|me)?|haz(?:me)?|arma|nueva|nuevo|agrega|agregar|anade|anadir|guarda\\p{L}*|programa|prepara|configura|create|make|add|new|save|set up|setup|build|cree|creer|ajoute\\p{L}*|enregistre|cr[ée]e|cria|criar|crie|adiciona|adicione|salva|erstell\\p{L}*|mach|neue|neues|fuge|speichere|aggiungi|crea|salva|создай|добавь|сохрани") + '|作って|追加');
const AFTER_ROUTINE = re(`^[\\s,]*(?:(?:llamada|llamado|que se llame|que se llama|de nombre|nombrada|con (?:el )?nombre|con el nombre de|named|called|that'?s called|appel[ée]e?|nomm[ée]e?|chamada|chamado|que se chama|genannt|namens|mit dem namen|chiamata|intitolata|che si chiama|под названием|по имени|называется)\\s+)?[\\s:：-]*`, 'u');
const NAME_END = re(`\\s*[:：]\\s*|\\s+(?:que haga|que hace|que ejecute|que incluya|que tenga|que primero|para que|y que|que|con|donde|that does|that will|that|which|to|with|where|qui fait|qui|qu'elle|avec|que faca|que faz|com|der|die|mit|che|который|чтобы|になって|で)\\s+`, 'u');

function trailing(t) {
  return t.replace(/^(?:haga|hace|hagas|do|does|ejecute|runs?|run|incluya|tenga|has|have|first|primero)\s+/iu, '').trim();
}

/** "crea la rutina modo estudio: baja el volumen y pon música" → { name:'modo estudio', steps:[…] } (steps empty when only the name came) */
export function parseCreate(raw, knows = null) {
  const src = String(raw ?? '').trim().replace(/\s+/g, ' ');
  const f = fold(src);
  const word = new RegExp(ROUTINE_W, 'u').exec(f);
  if (!word) return null;
  const before = f.slice(0, word.index);
  if (!CREATE_V.test(before) || before.trim().split(' ').length > 7) return null;
  // not "qué rutinas tengo" / "borra la rutina": the create verb came first and the rest is the name
  let rest = src.slice(word.index + word[0].length);
  rest = rest.replace(AFTER_ROUTINE, '').trim();
  rest = rest.replace(/^(?:de|of|para|for|pour|für|per)\s+/iu, (m) => m); // "rutina de estudio" keeps "de" in the name
  const cut = NAME_END.exec(rest);
  let name = (cut ? rest.slice(0, cut.index) : rest).trim();
  const body = cut ? trailing(rest.slice(cut.index + cut[0].length)) : '';
  name = name.replace(/^[«"“'(]+|[»"”')]+$/gu, '').replace(/[.,;:!?¡¿]+$/u, '').trim();
  if (!name || name.split(' ').length > 5) return null;
  return { name: name.slice(0, MAX_NAME), steps: splitSteps(body, knows) };
}

// ---------- running it by name ----------
const RUN_V = re(`^(?:(?:activa|activar|activame|ejecuta|ejecutar|ejecutame|inicia|iniciar|empieza|empezar|lanza|lanzar|arranca|corre|pon|ponme|poner|haz|hazme|hacer|prende|enciende|vamos a|vamos con|run|start|launch|activate|begin|do|play|turn on|switch to|go to|let'?s do|let'?s start|lance|lancer|d[ée]marre|active|ex[ée]cute|fais|mets|inicia|come[cç]a|executa|coloca|liga|starte|aktiviere|starten|f[uü]hre aus|mach|avvia|attiva|esegui|metti|запусти|включи|начни)\\s+)+`);
const ROUTINE_ANY = re(`${ROUTINE_W}|${MODE_W}`);

/** The routine said by its name: "modo estudio", "activa la rutina de estudio", "start study routine". Null when none. */
export function matchRoutine(raw, list) {
  if (!Array.isArray(list) || !list.length) return null;
  const plain = strip(raw);
  let s = plain.replace(RUN_V, '').trim();
  const verbed = s !== plain; // "pon relax": a verb without "rutina"/"modo" is more likely a plain command than the routine
  if (!s || s.split(' ').length > 7) return null;
  // the words "rutina" / "modo" in what was said, or the whole name as it was said
  const said = nameKey(s);
  if (!said) return null;
  const marked = ROUTINE_ANY.test(s);
  const whole = s.replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  for (const r of list) {
    if (nameKey(r.name) !== said) continue;
    if (marked || (!verbed && fold(r.name).replace(FILLER, ' ').replace(/\s+/g, ' ').trim() === whole)) return r;
  }
  return null;
}

// ---------- managing them ----------
const LIST_RE = re(`^(?:(?:abre|abrir|muestra\\p{L}*|ensename|ensenia|dime|dame|lista|listar|ver|revisa|open|show|list|see|tell me|what are|what)\\s+)*(?:(?:mis|todas mis|todas las|las|my|all my|all the|the|mes|toutes mes|minhas|todas as|meine|alle meine|le mie|tutte le|мои|все мои)\\s+)?${ROUTINE_W}(?:\\s+(?:tengo|hay|existen|que tengo|que hay|have i|do i have|i have|are there|exist))?$|^(?:que|cuales|cuantas|what|which|how many|quelles|quais|welche|quali|какие)\\s+${ROUTINE_W}\\s+(?:tengo|hay|tienes|have i|do i have|are there|j'ai|ai-je|tenho|habe ich|ho|есть)$`);
const DEL_RE = re(`^(?:(?:borra|borrar|elimina|eliminar|quita|quitar|delete|remove|erase|supprime|supprimer|efface|apaga|apague|exclui|excluir|l[öo]sche|l[öo]schen|entferne|cancella|elimina|rimuovi|удали|удалить)\\s+)(?:(?:la|mi|mis|el|the|my|la|ma|minha|meine|la mia|мою)\\s+)?${ROUTINE_W}\\s+(?:(?:de|del|llamada|called|named)\\s+)?(.+)$`);
const DESC_RE = re(`^(?:(?:que|qu[eé] pasos|que hace|qu[eé] hace|cu[aá]les son los pasos de|what|what'?s in|what are the steps of|what does|what is in|que fait|quels sont les etapes de|o que faz|quais sao os passos de|was macht|was ist in|cosa fa|che cosa fa|что делает)\\s+)+(?:la\\s+|mi\\s+|my\\s+|the\\s+|ma\\s+|minha\\s+|meine\\s+|la mia\\s+)?${ROUTINE_W}\\s+(?:(?:de|del|llamada|called|named)\\s+)?(.+?)(?:\\s+(?:hace|has|do|does|fait|faz|macht|fa))?$|^(?:pasos|steps|etapes|passos|schritte|passi) (?:de|of|del|von|di|du|da) (?:la )?${ROUTINE_W}\\s+(.+)$`);
const STOP_RE = re(`^(?:para|parar|detente|detener|cancela|cancelar|stop|cancel|basta|alto|arr[êe]te|arrete|annule|pare|cancele|halt|stopp|abbrechen|ferma|annulla|стоп|хватит)(?:\\s+(?:(?:la|esa|esta|the|that|this|cette|a|die)\\s+)?${ROUTINE_W})?$`);

/** What is asked about your routines: { what:'list' } | { what:'delete'|'describe', key } | { what:'stop' } | null */
export function parseManage(raw, { running = false } = {}) {
  const s = strip(raw);
  if (!s || s.split(' ').length > 9) return null;
  if (LIST_RE.test(s)) return { what: 'list' };
  const del = DEL_RE.exec(s);
  if (del) return { what: 'delete', key: nameKey(del[1]) };
  const desc = DESC_RE.exec(s);
  if (desc) return { what: 'describe', key: nameKey(desc[1] || desc[2] || '') };
  // "para" alone only means this while a routine is running
  if (STOP_RE.test(s) && (running || ROUTINE_ANY.test(s))) return { what: 'stop' };
  return null;
}

// ---------- yes / no ----------
const YES = re(`^(?:si|sí|sip|sep|claro|dale|va|vale|ok|okay|yes|yeah|yep|sure|go|do it|go ahead|oui|ouais|d'accord|sim|claro|ja|jawohl|certo|certamente|да|давай|ага|はい|うん|co|có)(?:[\\s,]|$)`);
const NO = re(`^(?:no|nop|nel|nope|nada|mejor no|cancela|cancelar|para|stop|non|nao|não|nein|нет|いいえ|やめて|khong|không)(?:[\\s,]|$)`);
/** 'yes' | 'no' | null */
export function yesNo(raw) {
  const s = strip(raw);
  if (!s) return null;
  if (NO.test(s)) return 'no';
  if (YES.test(s)) return 'yes';
  return null;
}

// ---------- her lines ----------
export const LINES = {
  es: {
    go: 'Va.',
    created: 'Listo, guardé la rutina «{name}» con {n} pasos. Para usarla di: «Capri, {name}».',
    createdOne: 'Listo, guardé la rutina «{name}» con 1 paso. Para usarla di: «Capri, {name}».',
    needSteps: 'Va, la rutina se llamará «{name}». ¿Qué hago en ella? Dime los pasos seguidos, por ejemplo: «baja el volumen al 20, pon música y un temporizador de 25 minutos».',
    unknown: 'No entendí bien: {steps}. Los guardé igual; si no salen, cámbialos en Rutinas.',
    run: 'Rutina «{name}»: {n} pasos.',
    done: 'Listo, terminé la rutina «{name}».',
    doneSome: 'Terminé la rutina «{name}», pero no pude con: {steps}.',
    stepFail: 'No pude con «{step}».',
    ask: 'El paso «{step}» envía, llama, borra o compra algo. ¿Lo hago?',
    skipped: 'Vale, me salto ese paso.',
    stopped: 'Paré la rutina «{name}».',
    nothing: 'No estoy haciendo ninguna rutina.',
    busy: 'Ya estoy con la rutina «{name}». Di «para» si quieres cortarla.',
    notFound: 'No tengo una rutina que se llame «{name}».',
    deleteAsk: '¿Borro la rutina «{name}»?',
    deleted: 'Borré la rutina «{name}».',
    kept: 'Vale, la dejo.',
    list: 'Tus rutinas: {names}. Dime una por su nombre y la hago.',
    listEmpty: 'Aún no tienes rutinas. Dime: «Capri, crea la rutina modo estudio» y los pasos.',
    describe: '«{name}» hace esto: {steps}.',
    reserved: '«{name}» ya es un modo mío. Elige otro nombre para tu rutina.',
    exists: 'Ya tienes una rutina «{name}». Bórrala o elige otro nombre.',
    tooMany: 'Ya tienes {n} rutinas, el máximo. Borra una para hacer otra.',
    noSteps: 'No me dijiste ningún paso, así que no guardé la rutina «{name}».',
  },
  en: {
    go: 'On it.',
    created: 'Done, I saved the routine “{name}” with {n} steps. To use it say: “Capri, {name}”.',
    createdOne: 'Done, I saved the routine “{name}” with 1 step. To use it say: “Capri, {name}”.',
    needSteps: 'Okay, the routine will be called “{name}”. What should it do? Tell me the steps in a row, like: “lower the volume to 20, play music and set a 25 minute timer”.',
    unknown: 'I didn’t quite get: {steps}. I saved them anyway; if they don’t work, change them in Routines.',
    run: 'Routine “{name}”: {n} steps.',
    done: 'Done, I finished the routine “{name}”.',
    doneSome: 'I finished the routine “{name}”, but I couldn’t do: {steps}.',
    stepFail: 'I couldn’t do “{step}”.',
    ask: 'The step “{step}” sends, calls, deletes or buys something. Shall I do it?',
    skipped: 'Okay, I’ll skip that step.',
    stopped: 'I stopped the routine “{name}”.',
    nothing: 'I’m not running any routine.',
    busy: 'I’m already on the routine “{name}”. Say “stop” to cut it.',
    notFound: 'I don’t have a routine called “{name}”.',
    deleteAsk: 'Delete the routine “{name}”?',
    deleted: 'I deleted the routine “{name}”.',
    kept: 'Okay, I’ll keep it.',
    list: 'Your routines: {names}. Say one by its name and I’ll do it.',
    listEmpty: 'You have no routines yet. Say: “Capri, create the routine study mode” and the steps.',
    describe: '“{name}” does this: {steps}.',
    reserved: '“{name}” is already one of my modes. Pick another name for your routine.',
    exists: 'You already have a routine “{name}”. Delete it or pick another name.',
    tooMany: 'You already have {n} routines, the maximum. Delete one to make another.',
    noSteps: 'You gave me no steps, so I didn’t save the routine “{name}”.',
  },
  fr: {
    go: 'Je m’en occupe.',
    created: 'C’est fait, j’ai enregistré la routine « {name} » avec {n} étapes. Pour l’utiliser, dis : « Capri, {name} ».',
    createdOne: 'C’est fait, j’ai enregistré la routine « {name} » avec 1 étape. Pour l’utiliser, dis : « Capri, {name} ».',
    needSteps: 'D’accord, la routine s’appellera « {name} ». Que dois-je y faire ? Dis-moi les étapes à la suite, par exemple : « baisse le volume à 20, mets de la musique et un minuteur de 25 minutes ».',
    unknown: 'Je n’ai pas bien compris : {steps}. Je les ai gardées quand même ; si elles ne marchent pas, change-les dans Routines.',
    run: 'Routine « {name} » : {n} étapes.',
    done: 'Voilà, j’ai terminé la routine « {name} ».',
    doneSome: 'J’ai terminé la routine « {name} », mais je n’ai pas pu faire : {steps}.',
    stepFail: 'Je n’ai pas pu faire « {step} ».',
    ask: 'L’étape « {step} » envoie, appelle, supprime ou achète quelque chose. Je le fais ?',
    skipped: 'D’accord, je saute cette étape.',
    stopped: 'J’ai arrêté la routine « {name} ».',
    nothing: 'Je ne fais aucune routine.',
    busy: 'Je suis déjà sur la routine « {name} ». Dis « stop » pour la couper.',
    notFound: 'Je n’ai pas de routine « {name} ».',
    deleteAsk: 'Je supprime la routine « {name} » ?',
    deleted: 'J’ai supprimé la routine « {name} ».',
    kept: 'D’accord, je la garde.',
    list: 'Tes routines : {names}. Dis-m’en une par son nom et je la fais.',
    listEmpty: 'Tu n’as pas encore de routines. Dis : « Capri, crée la routine mode étude » puis les étapes.',
    describe: '« {name} » fait ceci : {steps}.',
    reserved: '« {name} » est déjà un de mes modes. Choisis un autre nom.',
    exists: 'Tu as déjà une routine « {name} ». Supprime-la ou change de nom.',
    tooMany: 'Tu as déjà {n} routines, le maximum. Supprime-en une.',
    noSteps: 'Tu ne m’as donné aucune étape, je n’ai pas enregistré la routine « {name} ».',
  },
  pt: {
    go: 'Vou nessa.',
    created: 'Pronto, salvei a rotina «{name}» com {n} passos. Para usar diga: «Capri, {name}».',
    createdOne: 'Pronto, salvei a rotina «{name}» com 1 passo. Para usar diga: «Capri, {name}».',
    needSteps: 'Certo, a rotina vai se chamar «{name}». O que eu faço nela? Diga os passos em sequência, por exemplo: «abaixa o volume para 20, toca música e um timer de 25 minutos».',
    unknown: 'Não entendi bem: {steps}. Salvei mesmo assim; se não funcionarem, mude em Rotinas.',
    run: 'Rotina «{name}»: {n} passos.',
    done: 'Pronto, terminei a rotina «{name}».',
    doneSome: 'Terminei a rotina «{name}», mas não consegui: {steps}.',
    stepFail: 'Não consegui «{step}».',
    ask: 'O passo «{step}» envia, liga, apaga ou compra algo. Eu faço?',
    skipped: 'Certo, pulo esse passo.',
    stopped: 'Parei a rotina «{name}».',
    nothing: 'Não estou fazendo nenhuma rotina.',
    busy: 'Já estou na rotina «{name}». Diga «pare» para cortar.',
    notFound: 'Não tenho uma rotina chamada «{name}».',
    deleteAsk: 'Apago a rotina «{name}»?',
    deleted: 'Apaguei a rotina «{name}».',
    kept: 'Certo, deixo ela.',
    list: 'Suas rotinas: {names}. Diga uma pelo nome e eu faço.',
    listEmpty: 'Você ainda não tem rotinas. Diga: «Capri, crie a rotina modo estudo» e os passos.',
    describe: '«{name}» faz isto: {steps}.',
    reserved: '«{name}» já é um modo meu. Escolha outro nome.',
    exists: 'Você já tem uma rotina «{name}». Apague-a ou escolha outro nome.',
    tooMany: 'Você já tem {n} rotinas, o máximo. Apague uma.',
    noSteps: 'Você não deu nenhum passo, então não salvei a rotina «{name}».',
  },
  de: {
    go: 'Mach ich.',
    created: 'Fertig, ich habe die Routine „{name}“ mit {n} Schritten gespeichert. Sag zum Starten: „Capri, {name}“.',
    createdOne: 'Fertig, ich habe die Routine „{name}“ mit 1 Schritt gespeichert. Sag zum Starten: „Capri, {name}“.',
    needSteps: 'Okay, die Routine heißt „{name}“. Was soll ich darin tun? Sag mir die Schritte nacheinander, zum Beispiel: „Lautstärke auf 20, Musik abspielen und einen 25-Minuten-Timer“.',
    unknown: 'Das habe ich nicht ganz verstanden: {steps}. Ich habe es trotzdem gespeichert; ändere es sonst unter Routinen.',
    run: 'Routine „{name}“: {n} Schritte.',
    done: 'Fertig, die Routine „{name}“ ist durch.',
    doneSome: 'Die Routine „{name}“ ist durch, aber das ging nicht: {steps}.',
    stepFail: '„{step}“ ging nicht.',
    ask: 'Der Schritt „{step}“ sendet, ruft an, löscht oder kauft etwas. Soll ich ihn machen?',
    skipped: 'Okay, ich überspringe den Schritt.',
    stopped: 'Ich habe die Routine „{name}“ gestoppt.',
    nothing: 'Ich führe gerade keine Routine aus.',
    busy: 'Ich bin schon bei der Routine „{name}“. Sag „stopp“, um sie abzubrechen.',
    notFound: 'Ich habe keine Routine namens „{name}“.',
    deleteAsk: 'Soll ich die Routine „{name}“ löschen?',
    deleted: 'Ich habe die Routine „{name}“ gelöscht.',
    kept: 'Okay, ich behalte sie.',
    list: 'Deine Routinen: {names}. Sag mir eine beim Namen und ich mache sie.',
    listEmpty: 'Du hast noch keine Routinen. Sag: „Capri, erstelle die Routine Lernmodus“ und die Schritte.',
    describe: '„{name}“ macht Folgendes: {steps}.',
    reserved: '„{name}“ ist schon einer meiner Modi. Wähle einen anderen Namen.',
    exists: 'Du hast schon eine Routine „{name}“. Lösche sie oder wähle einen anderen Namen.',
    tooMany: 'Du hast schon {n} Routinen, das Maximum. Lösche eine.',
    noSteps: 'Du hast keine Schritte genannt, deshalb habe ich die Routine „{name}“ nicht gespeichert.',
  },
  it: {
    go: 'Ci penso io.',
    created: 'Fatto, ho salvato la routine «{name}» con {n} passi. Per usarla di’: «Capri, {name}».',
    createdOne: 'Fatto, ho salvato la routine «{name}» con 1 passo. Per usarla di’: «Capri, {name}».',
    needSteps: 'Va bene, la routine si chiamerà «{name}». Cosa faccio? Dimmi i passi di seguito, per esempio: «abbassa il volume a 20, metti musica e un timer di 25 minuti».',
    unknown: 'Non ho capito bene: {steps}. Li ho salvati comunque; se non funzionano, cambiali in Routine.',
    run: 'Routine «{name}»: {n} passi.',
    done: 'Fatto, ho finito la routine «{name}».',
    doneSome: 'Ho finito la routine «{name}», ma non sono riuscita a: {steps}.',
    stepFail: 'Non sono riuscita a «{step}».',
    ask: 'Il passo «{step}» invia, chiama, cancella o compra qualcosa. Lo faccio?',
    skipped: 'Va bene, salto quel passo.',
    stopped: 'Ho fermato la routine «{name}».',
    nothing: 'Non sto facendo nessuna routine.',
    busy: 'Sono già sulla routine «{name}». Di’ «stop» per fermarla.',
    notFound: 'Non ho una routine chiamata «{name}».',
    deleteAsk: 'Cancello la routine «{name}»?',
    deleted: 'Ho cancellato la routine «{name}».',
    kept: 'Va bene, la tengo.',
    list: 'Le tue routine: {names}. Dimmene una per nome e la faccio.',
    listEmpty: 'Non hai ancora routine. Di’: «Capri, crea la routine modalità studio» e i passi.',
    describe: '«{name}» fa questo: {steps}.',
    reserved: '«{name}» è già una mia modalità. Scegli un altro nome.',
    exists: 'Hai già una routine «{name}». Cancellala o scegli un altro nome.',
    tooMany: 'Hai già {n} routine, il massimo. Cancellane una.',
    noSteps: 'Non mi hai dato nessun passo, quindi non ho salvato la routine «{name}».',
  },
  ru: {
    go: 'Делаю.',
    created: 'Готово, сохранила рутину «{name}» из {n} шагов. Чтобы запустить, скажи: «Капри, {name}».',
    createdOne: 'Готово, сохранила рутину «{name}» из 1 шага. Чтобы запустить, скажи: «Капри, {name}».',
    needSteps: 'Хорошо, рутина будет называться «{name}». Что в ней делать? Назови шаги подряд, например: «сделай громкость 20, включи музыку и таймер на 25 минут».',
    unknown: 'Не совсем поняла: {steps}. Всё равно сохранила; если не сработает, поменяй в Рутинах.',
    run: 'Рутина «{name}»: шагов {n}.',
    done: 'Готово, рутина «{name}» выполнена.',
    doneSome: 'Рутина «{name}» выполнена, но не получилось: {steps}.',
    stepFail: 'Не получилось «{step}».',
    ask: 'Шаг «{step}» отправляет, звонит, удаляет или покупает. Выполнить?',
    skipped: 'Хорошо, пропускаю этот шаг.',
    stopped: 'Остановила рутину «{name}».',
    nothing: 'Сейчас я не выполняю рутину.',
    busy: 'Я уже делаю рутину «{name}». Скажи «стоп», чтобы прервать.',
    notFound: 'У меня нет рутины «{name}».',
    deleteAsk: 'Удалить рутину «{name}»?',
    deleted: 'Удалила рутину «{name}».',
    kept: 'Хорошо, оставляю.',
    list: 'Твои рутины: {names}. Назови одну по имени, и я её выполню.',
    listEmpty: 'Рутин пока нет. Скажи: «Капри, создай рутину режим учёбы» и шаги.',
    describe: '«{name}» делает так: {steps}.',
    reserved: '«{name}» — уже мой режим. Выбери другое имя.',
    exists: 'Рутина «{name}» уже есть. Удали её или выбери другое имя.',
    tooMany: 'У тебя уже {n} рутин, это максимум. Удали одну.',
    noSteps: 'Ты не назвал(а) шагов, поэтому рутину «{name}» я не сохранила.',
  },
  vi: {
    go: 'Làm ngay.',
    created: 'Xong, mình đã lưu quy trình «{name}» với {n} bước. Để dùng hãy nói: «Capri, {name}».',
    createdOne: 'Xong, mình đã lưu quy trình «{name}» với 1 bước. Để dùng hãy nói: «Capri, {name}».',
    needSteps: 'Được, quy trình sẽ tên là «{name}». Mình làm gì trong đó? Hãy nói các bước liền nhau, ví dụ: «giảm âm lượng xuống 20, mở nhạc và hẹn giờ 25 phút».',
    unknown: 'Mình chưa hiểu rõ: {steps}. Mình vẫn lưu; nếu không chạy, hãy sửa trong Quy trình.',
    run: 'Quy trình «{name}»: {n} bước.',
    done: 'Xong, mình đã làm xong quy trình «{name}».',
    doneSome: 'Mình làm xong quy trình «{name}», nhưng không làm được: {steps}.',
    stepFail: 'Mình không làm được «{step}».',
    ask: 'Bước «{step}» gửi, gọi, xoá hoặc mua thứ gì đó. Mình làm nhé?',
    skipped: 'Được, mình bỏ qua bước đó.',
    stopped: 'Mình đã dừng quy trình «{name}».',
    nothing: 'Mình không đang chạy quy trình nào.',
    busy: 'Mình đang chạy quy trình «{name}». Nói «dừng» để cắt.',
    notFound: 'Mình không có quy trình tên «{name}».',
    deleteAsk: 'Xoá quy trình «{name}» nhé?',
    deleted: 'Mình đã xoá quy trình «{name}».',
    kept: 'Được, mình giữ lại.',
    list: 'Các quy trình của bạn: {names}. Nói tên một cái, mình sẽ làm.',
    listEmpty: 'Bạn chưa có quy trình nào. Hãy nói: «Capri, tạo quy trình chế độ học» rồi các bước.',
    describe: '«{name}» làm thế này: {steps}.',
    reserved: '«{name}» đã là một chế độ của mình. Chọn tên khác nhé.',
    exists: 'Bạn đã có quy trình «{name}». Xoá nó hoặc chọn tên khác.',
    tooMany: 'Bạn đã có {n} quy trình, tối đa rồi. Hãy xoá một cái.',
    noSteps: 'Bạn chưa nói bước nào nên mình không lưu quy trình «{name}».',
  },
  ja: {
    go: 'やるね。',
    created: 'できたよ。ルーティン「{name}」を{n}ステップで保存したよ。使うときは「Capri、{name}」って言ってね。',
    createdOne: 'できたよ。ルーティン「{name}」を1ステップで保存したよ。使うときは「Capri、{name}」って言ってね。',
    needSteps: 'いいよ、ルーティンの名前は「{name}」だね。何をする？ ステップを続けて言って。例：「音量を20に、音楽をかけて、25分のタイマー」。',
    unknown: 'よく分からなかった：{steps}。とりあえず保存したよ。動かなければルーティンで直してね。',
    run: 'ルーティン「{name}」：{n}ステップ。',
    done: 'できたよ。ルーティン「{name}」が終わったよ。',
    doneSome: 'ルーティン「{name}」は終わったけど、これはできなかった：{steps}。',
    stepFail: '「{step}」はできなかったよ。',
    ask: '「{step}」は送信・通話・削除・購入をするステップだよ。やっていい？',
    skipped: 'わかった、そのステップは飛ばすね。',
    stopped: 'ルーティン「{name}」を止めたよ。',
    nothing: '今、ルーティンは動かしてないよ。',
    busy: 'もうルーティン「{name}」をやってるよ。止めるなら「ストップ」って言ってね。',
    notFound: '「{name}」っていうルーティンはないよ。',
    deleteAsk: 'ルーティン「{name}」を消していい？',
    deleted: 'ルーティン「{name}」を消したよ。',
    kept: 'わかった、残しておくね。',
    list: 'あなたのルーティン：{names}。名前を言ってくれたらやるよ。',
    listEmpty: 'まだルーティンがないよ。「Capri、勉強モードのルーティンを作って」って言ってからステップを教えてね。',
    describe: '「{name}」はこれをするよ：{steps}。',
    reserved: '「{name}」はもう私のモードだよ。別の名前にしてね。',
    exists: '「{name}」というルーティンはもうあるよ。消すか、別の名前にしてね。',
    tooMany: 'ルーティンはもう{n}個で上限だよ。1つ消してね。',
    noSteps: 'ステップがなかったから、ルーティン「{name}」は保存しなかったよ。',
  },
};

export const fill = (line, vars) => String(line).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
