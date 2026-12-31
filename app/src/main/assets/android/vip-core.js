// «Personas importantes» (1.18, Emma: "avísame solo si escribe mi mamá"): the pure part (no DOM, no host). It reads what
// you say about the people whose messages she announces, and says which change you asked for. vip.js saves it on the
// phone (ImportantPeople.kt, SharedPreferences only). Nothing here sends anything anywhere.
// Node tests: tools/tests/vip-core.test.mjs

// A line that is about the important people at all (a quick check before the full parse).
export const VIP_ASK = /personas importantes|important people|pessoas importantes|personnes importantes|wichtige|persone importanti|важн|大事な人|ng[ưu][ờo]i quan tr[ọo]ng|av[ií]same (?:solo|tambi[eé]n|de todos)|solo (?:av[ií]same|avisos)|only (?:notify|alert|tell) me|also (?:notify|alert|tell) me|notify me about everyone|todos otra vez|ya no filtres|avertis-moi seulement|pr[ée]viens-moi seulement|avvisami solo|avise|s[óo] me avise|nur (?:wenn|falls|bei|von)|benachrichtige mich nur|предупреждай|сообщай|からだけ|ch[ỉi] (?:b[áa]o|nh[ắa]c)/iu;

// Words a name may start with that are not the name: possessives, articles, the «si escribe» / «writes» of the phrase.
const LEAD_WORDS = new Set([
  'mi', 'mis', 'my', 'ma', 'mon', 'mes', 'meu', 'minha', 'meus', 'meine', 'mein', 'mio', 'mia', 'моя', 'мой',
  'a', 'de', 'to', 'si', 'se', 'me', 'cuando', 'quando', 'escribe', 'escriba', 'scrive', 'writes', 'texts', 'schreibt',
  'пишет', 'если', 'когда', 'khi', 'nhắn',
]);
const LEAD_MULTI = ['il mio', 'il mia', 'của tôi'];
// A phrase's verb left alone («si escribe» with nobody after it): not a name.
const VERB_WORDS = new Set(['escribe', 'escriba', 'escriben', 'scrive', 'writes', 'texts', 'schreibt', 'пишет', 'nhắn', 'écrit', 'escrever']);
// Words at the end of a phrase that say what the person does («Ana escribe», «mom texts»).
const TAIL = /\s+(?:texts?|writes?|messages?|messaged|sends?|escribe|escriba|escriben|manda|mande|escrever|escreve|écrit|écrivent|envoie|schreibt|scrive|пишет|nhắn|gửi)$/iu;
const SPLIT = /\s*[,、，]\s*|\s+(?:y|and|e|et|und|и|&)\s+/iu;

// Each rule: [language, kind, pattern]. The kind's first group is the names (except list and off, which have none).
// Only the core phrases of each language; the patterns are anchored, so a sentence that is not about the list never matches.
const RULES = [
  ['es', 'list', /qui[eé]n(?:es)? son (?:mis |mi )?personas importantes/iu],
  ['es', 'off', /^(?:ya no filtres(?: mis mensajes)?|desactiva(?:r)? (?:las |mis )?personas importantes|apaga (?:las |mis )?personas importantes|av[ií]same de todos(?: otra vez)?|todos otra vez)$/iu],
  ['es', 'remove', /^(?:quita|quitar|saca|sacar|elimina|eliminar|borra|borrar)\s+(.+?)\s+de\s+(?:mis\s+)?personas importantes$/iu],
  ['es', 'add', /^(?:agrega|agregar|a[ñn]ade|a[ñn]adir|mete|meter|pon|poner)\s+(.+?)\s+a\s+(?:mis\s+)?personas importantes$/iu],
  ['es', 'add', /^av[ií]same tambi[eé]n (?:si|cuando)\s+(.+)$/iu],
  ['es', 'only', /^av[ií]same solo (?:si|cuando|de|por)\s+(.+)$/iu],
  ['es', 'only', /^solo av[ií]same (?:si|cuando|de|por)?\s*(.+)$/iu],
  ['es', 'only', /^solo avisos (?:de|por)\s+(.+)$/iu],

  ['en', 'list', /who (?:are|is) (?:my )?important people/iu],
  ['en', 'off', /^(?:notify|alert|tell) me about everyone(?: again)?$|^turn off important people$/iu],
  ['en', 'remove', /^remove\s+(.+?)\s+from\s+(?:my\s+)?important people$/iu],
  ['en', 'add', /^add\s+(.+?)\s+to\s+(?:my\s+)?important people$/iu],
  ['en', 'add', /^also (?:notify|alert|tell) me (?:if|when)\s+(.+)$/iu],
  ['en', 'only', /^only (?:notify|alert|tell) me (?:about |for |of |if |when )?(?:messages? (?:from |by )?)?(.+)$/iu],

  ['fr', 'list', /qui sont mes personnes importantes/iu],
  ['fr', 'off', /^d[ée]sactive (?:les )?personnes importantes$/iu],
  ['fr', 'remove', /^(?:retire|enl[èe]ve)\s+(.+?)\s+(?:de|des) mes personnes importantes$/iu],
  ['fr', 'add', /^ajoute\s+(.+?)\s+(?:à|a) mes personnes importantes$/iu],
  ['fr', 'only', /^(?:pr[ée]viens-moi|avertis-moi|dis-moi) seulement (?:si|quand|de)\s+(.+)$/iu],

  ['pt', 'list', /quem s[ãa]o (?:minhas |as minhas )?pessoas importantes/iu],
  ['pt', 'off', /^desativa (?:as )?pessoas importantes$/iu],
  ['pt', 'remove', /^(?:tira|retira|remove)\s+(.+?)\s+d(?:as|e) minhas pessoas importantes$/iu],
  ['pt', 'add', /^(?:adiciona|adicione)\s+(.+?)\s+(?:à|a|às|as) minhas pessoas importantes$/iu],
  ['pt', 'only', /^(?:s[óo]|somente) (?:me )?avise?(?:-me)? (?:se|quando|de)\s+(.+)$/iu],
  ['pt', 'only', /^avise-me (?:s[óo]|somente) (?:se|quando|de)\s+(.+)$/iu],

  ['de', 'list', /wer sind meine wichtigen (?:personen|kontakte)/iu],
  ['de', 'off', /^wichtige personen (?:deaktivieren|ausschalten)$/iu],
  ['de', 'remove', /^entferne\s+(.+?)\s+aus meinen wichtigen personen$/iu],
  ['de', 'add', /^f[üu]ge\s+(.+?)\s+zu meinen wichtigen personen hinzu$/iu],
  ['de', 'only', /^(?:benachrichtige|informiere|warne) mich nur (?:wenn|falls|bei|von)\s+(.+?)(?:\s+schreibt)?$/iu],

  ['it', 'list', /chi sono le mie persone importanti/iu],
  ['it', 'off', /^disattiva (?:le )?persone importanti$/iu],
  ['it', 'remove', /^(?:rimuovi|togli)\s+(.+?)\s+dalle mie persone importanti$/iu],
  ['it', 'add', /^aggiungi\s+(.+?)\s+alle mie persone importanti$/iu],
  ['it', 'only', /^avvisami solo (?:se|quando|di)\s+(.+)$/iu],

  ['ru', 'list', /кто (?:мои )?важные люди/iu],
  ['ru', 'off', /^(?:выключи|отключи) (?:важных людей|важные люди)$/iu],
  ['ru', 'remove', /^(?:убери|удали)\s+(.+?)\s+из важных людей$/iu],
  ['ru', 'add', /^(?:добавь|добавить)\s+(.+?)\s+в важных людей$/iu],
  ['ru', 'only', /^(?:предупреждай|сообщай|извещай) меня только (?:если|когда|о)\s+(?:пишет\s+)?(.+)$/iu],

  ['ja', 'list', /大事な人.*(?:誰|だれ)/u],
  ['ja', 'off', /^大事な人(?:を)?(?:オフ|解除)(?:にして)?$/u],
  ['ja', 'remove', /^(.+?)を大事な人から(?:外して|削除して|消して)$/u],
  ['ja', 'add', /^(.+?)を大事な人に(?:追加して|入れて)$/u],
  ['ja', 'only', /^(.+?)からだけ(?:知らせて|教えて|通知して)$/u],

  ['vi', 'list', /ng[ưu][ờo]i quan tr[ọo]ng.*l[àa] ai/iu],
  ['vi', 'off', /^(?:t[ắa]t|h[ủu]y) (?:ch[ếe] ?độ )?ng[ưu][ờo]i quan tr[ọo]ng$/iu],
  ['vi', 'remove', /^(?:b[ỏo]|x[óo]a) (.+?) (?:kh[ỏo]i|ra kh[ỏo]i) ng[ưu][ờo]i quan tr[ọo]ng$/iu],
  ['vi', 'add', /^th[êe]m (.+?) v[àa]o ng[ưu][ờo]i quan tr[ọo]ng$/iu],
  ['vi', 'only', /^ch[ỉi] (?:b[áa]o|nh[ắa]c) (?:cho t[ôo]i )?(?:khi|n[ếe]u)\s+(.+)$/iu],
];

/** A name as it is shown (the casing kept): no possessive, article or «writes» in front, no punctuation at the ends. */
export function cleanName(raw) {
  let s = String(raw || '').replace(/^[\s¿¡"«“'.,]+|[\s?!?？！。"»”'.,]+$/g, '').replace(/\s+/g, ' ').trim();
  for (let again = true; again;) {
    again = false;
    const multi = LEAD_MULTI.find((m) => s.toLowerCase().startsWith(`${m} `));
    if (multi) { s = s.slice(multi.length + 1).trim(); again = true; continue; }
    if (s.startsWith('私の') && s.length > 2) { s = s.slice(2).trim(); again = true; continue; }
    const [first, ...rest] = s.split(' ');
    if (rest.length && LEAD_WORDS.has(first.toLowerCase())) { s = rest.join(' '); again = true; }
  }
  return s.slice(0, 40).trim();
}

/** The names said in one phrase: split on commas and «y / and / e / et / und / и», each cleaned, blanks dropped. */
export function splitNames(text) {
  return String(text || '')
    .replace(TAIL, '')
    .split(SPLIT)
    .map((p) => cleanName(p.replace(TAIL, '')))
    .filter((n) => n && !VERB_WORDS.has(n.toLowerCase()));
}

/**
 * What the person asked, or null: { kind: 'only' | 'add' | 'remove', names } | { kind: 'off' } | { kind: 'list' }.
 * The rules of the language she is in are tried first, then the others (people mix languages).
 */
export function parse(text, lang = 'es') {
  const s = String(text || '').replace(/\s+/g, ' ').replace(/^[¿¡\s]+|[\s?？!！.。]+$/g, '').trim();
  if (!s || s.length > 200 || !VIP_ASK.test(s)) return null;
  const ordered = [...RULES.filter((r) => r[0] === lang), ...RULES.filter((r) => r[0] !== lang)];
  for (const [, kind, rx] of ordered) {
    const m = s.match(rx);
    if (!m) continue;
    if (kind === 'list' || kind === 'off') return { kind };
    return { kind, names: splitNames(m[1] || '') };
  }
  return null;
}

/** The phrase kinds that change her settings: she answers them with a happy face. */
export const DONE_KINDS = new Set(['only', 'add', 'remove', 'off']);

// The lines she says, 9 languages. {names} is filled in; {name} is one name.
export const T = {
  es: { only: 'Listo, solo te aviso si escribe {names}. Lo demás lo guardo y me lo pides con «qué me perdí».', add: 'Listo, también te aviso si escribe {names}.', remove: 'Listo, {names} ya no está en tus personas importantes.', off: 'Listo, vuelvo a avisarte de todos.', list: 'Tus personas importantes son {names}.', listNone: 'Todavía no tienes personas importantes. Puedes decir: «avísame solo si escribe mi mamá».', needsAccess: 'Para esto necesito el acceso a las notificaciones, en Ajustes › Notificaciones.', nosys: 'En este sistema no puedo ver los mensajes de otras apps.', none: '{name} no está en tus personas importantes.', empty: '¿Solo de quién? Dime un nombre, por ejemplo «solo avísame si escribe mi mamá».' },
  en: { only: 'Done, I’ll only tell you if {names} writes. The rest I keep for “what did I miss?”.', add: 'Done, I’ll also tell you if {names} writes.', remove: 'Done, {names} is no longer one of your important people.', off: 'Done, I’ll tell you about everyone again.', list: 'Your important people are {names}.', listNone: 'You don’t have any important people yet. You can say: “only notify me if mom texts”.', needsAccess: 'For this I need notification access, in Settings › Notifications.', nosys: 'On this system I can’t see other apps’ messages.', none: '{name} isn’t one of your important people.', empty: 'Only from whom? Tell me a name, for example “only notify me if mom texts”.' },
  fr: { only: 'C’est noté, je ne t’avertis que si {names} écrit. Le reste, je le garde pour « qu’ai-je raté ? ».', add: 'C’est noté, je t’avertis aussi si {names} écrit.', remove: 'C’est noté, {names} n’est plus dans tes personnes importantes.', off: 'C’est noté, je te préviens de tout le monde à nouveau.', list: 'Tes personnes importantes : {names}.', listNone: 'Tu n’as pas encore de personnes importantes. Tu peux dire : « préviens-moi seulement si maman écrit ».', needsAccess: 'Pour ça, il me faut l’accès aux notifications, dans Réglages › Notifications.', nosys: 'Sur ce système, je ne peux pas voir les messages des autres applis.', none: '{name} n’est pas dans tes personnes importantes.', empty: 'Seulement de qui ? Dis-moi un nom, par exemple « préviens-moi seulement si maman écrit ».' },
  pt: { only: 'Pronto, só te aviso se {names} escrever. O resto eu guardo para «o que perdi?».', add: 'Pronto, também te aviso se {names} escrever.', remove: 'Pronto, {names} não está mais nas suas pessoas importantes.', off: 'Pronto, volto a avisar de todos.', list: 'Suas pessoas importantes são {names}.', listNone: 'Você ainda não tem pessoas importantes. Pode dizer: «avise-me só se minha mãe escrever».', needsAccess: 'Para isso preciso do acesso às notificações, em Ajustes › Notificações.', nosys: 'Neste sistema não consigo ver as mensagens de outros apps.', none: '{name} não está nas suas pessoas importantes.', empty: 'Só de quem? Diga um nome, por exemplo «avise-me só se minha mãe escrever».' },
  ru: { only: 'Готово, сообщу только если напишет {names}. Остальное сохраню для «что я пропустил?».', add: 'Готово, сообщу и если напишет {names}.', remove: 'Готово, {names} больше нет в важных людях.', off: 'Готово, снова буду сообщать обо всех.', list: 'Важные люди: {names}.', listNone: 'Пока нет важных людей. Можно сказать: «предупреждай меня только если пишет мама».', needsAccess: 'Для этого нужен доступ к уведомлениям: Настройки › Уведомления.', nosys: 'В этой системе я не вижу сообщений других приложений.', none: '{name} нет в важных людях.', empty: 'Только от кого? Назови имя, например «предупреждай меня только если пишет мама».' },
  vi: { only: 'Được rồi, mình chỉ báo khi {names} nhắn. Phần còn lại mình giữ để bạn hỏi «mình đã bỏ lỡ gì?».', add: 'Được rồi, mình cũng báo khi {names} nhắn.', remove: 'Được rồi, {names} không còn trong những người quan trọng nữa.', off: 'Được rồi, mình sẽ báo về tất cả mọi người như trước.', list: 'Những người quan trọng của bạn là {names}.', listNone: 'Bạn chưa có người quan trọng nào. Bạn có thể nói: «chỉ báo cho tôi khi mẹ nhắn».', needsAccess: 'Việc này cần quyền truy cập thông báo, trong Cài đặt › Thông báo.', nosys: 'Trên hệ thống này mình không xem được tin nhắn của app khác.', none: '{name} không có trong những người quan trọng.', empty: 'Chỉ từ ai? Hãy nói một cái tên, ví dụ «chỉ báo cho tôi khi mẹ nhắn».' },
  ja: { only: 'わかった、{names}が書いてきた時だけ知らせるね。残りは「何を見逃した？」で聞けるように取っておくよ。', add: 'わかった、{names}が書いてきた時も知らせるね。', remove: 'わかった、{names}は大事な人から外したよ。', off: 'わかった、また全員のことを知らせるね。', list: '大事な人は{names}だよ。', listNone: 'まだ大事な人がいないよ。「お母さんからだけ知らせて」と言ってね。', needsAccess: 'これには通知へのアクセスが必要だよ（設定›通知）。', nosys: 'このシステムでは他のアプリのメッセージは見られないよ。', none: '{name}は大事な人にいないよ。', empty: '誰からだけ？名前を教えてね。例えば「お母さんからだけ知らせて」。' },
  de: { only: 'Alles klar, ich sage dir nur etwas, wenn {names} schreibt. Den Rest merke ich mir für „Was habe ich verpasst?“.', add: 'Alles klar, ich sage dir auch etwas, wenn {names} schreibt.', remove: 'Alles klar, {names} ist nicht mehr bei den wichtigen Personen.', off: 'Alles klar, ich sage dir wieder von allen etwas.', list: 'Deine wichtigen Personen sind {names}.', listNone: 'Du hast noch keine wichtigen Personen. Du kannst sagen: „Nur wenn Mama schreibt“.', needsAccess: 'Dafür brauche ich den Zugriff auf Benachrichtigungen, unter Einstellungen › Benachrichtigungen.', nosys: 'Auf diesem System sehe ich die Nachrichten anderer Apps nicht.', none: '{name} ist nicht bei deinen wichtigen Personen.', empty: 'Nur von wem? Sag mir einen Namen, zum Beispiel „Nur wenn Mama schreibt“.' },
  it: { only: 'Fatto, ti avviso solo se scrive {names}. Il resto lo tengo per «cosa mi sono persa?».', add: 'Fatto, ti avviso anche se scrive {names}.', remove: 'Fatto, {names} non è più tra le persone importanti.', off: 'Fatto, ti avviso di nuovo di tutti.', list: 'Le tue persone importanti sono {names}.', listNone: 'Non hai ancora persone importanti. Puoi dire: «avvisami solo se scrive mamma».', needsAccess: 'Per questo mi serve l’accesso alle notifiche, in Impostazioni › Notifiche.', nosys: 'Su questo sistema non posso vedere i messaggi delle altre app.', none: '{name} non è tra le tue persone importanti.', empty: 'Solo di chi? Dimmi un nome, per esempio «avvisami solo se scrive mamma».' },
};

/** The lines of one language (English when it has none). */
export function lines(lang) {
  return T[lang] || T.en;
}
