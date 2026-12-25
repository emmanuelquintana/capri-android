// Modo coche (1.18): while Capri is in car mode (Kotlin: CarMode.kt turns it on when a chosen Bluetooth device connects)
// she reads each new message aloud, keeps the mic open for a few seconds, and understands «sí / contesta», «dile que X»,
// «no», «léeme los mensajes». She repeats the reply and ASKS before sending: nothing is sent without a spoken «sí»
// while she is in the state «confirming». Waiting states expire after 30 s of silence (dropped quietly).
// No window and no network in here (Node tests: tools/tests/carmode-core.test.mjs).
import { yesNo } from './phone-act-core.js';

export const WINDOW_MS = 30000;
const BODY_MAX = 500;

// The spoken lines, 9 languages. Short: they are heard in a car. {who} {app} {text} {body} are filled in.
export const T = {
  es: {
    start: 'Modo coche. Te leo los mensajes y me los contestas hablando.',
    end: 'Modo coche terminado.',
    said: '{who} te escribió por {app}: {text}. ¿Le contestas?',
    saidNoReply: '{who} te escribió por {app}: {text}.',
    saidHidden: '{who} te escribió por {app}. ¿Quieres que te lo lea?',
    read: '{who} te escribió por {app}: {text}.',
    readHidden: '{who} te escribió por {app}.',
    none: 'No tienes mensajes nuevos.',
    dictate: 'Dime qué le digo.',
    confirm: 'Le digo: «{body}». ¿Lo envío?',
    again: '¿Lo envío? Di sí o no.',
    sent: 'Enviado.',
    failed: 'No pude enviarlo.',
    cancelled: 'Vale, no lo envío.',
    dropped: 'Listo.',
    noText: 'No te lo puedo leer desde aquí. Ábrelo en el teléfono.',
  },
  en: {
    start: 'Car mode. I’ll read your messages, and you can answer me out loud.',
    end: 'Car mode ended.',
    said: '{who} messaged you on {app}: {text}. Do you want to reply?',
    saidNoReply: '{who} messaged you on {app}: {text}.',
    saidHidden: '{who} messaged you on {app}. Want me to read it?',
    read: '{who} messaged you on {app}: {text}.',
    readHidden: '{who} messaged you on {app}.',
    none: 'You have no new messages.',
    dictate: 'Tell me what I should say.',
    confirm: 'I’ll say: “{body}”. Send it?',
    again: 'Send it? Say yes or no.',
    sent: 'Sent.',
    failed: 'I couldn’t send it.',
    cancelled: 'Okay, I won’t send it.',
    dropped: 'Okay.',
    noText: 'I can’t read it to you from here. Open it on your phone.',
  },
  fr: {
    start: 'Mode voiture. Je te lis les messages, et tu me réponds à voix haute.',
    end: 'Mode voiture terminé.',
    said: '{who} t’a écrit sur {app} : {text}. Tu veux répondre ?',
    saidNoReply: '{who} t’a écrit sur {app} : {text}.',
    saidHidden: '{who} t’a écrit sur {app}. Tu veux que je te le lise ?',
    read: '{who} t’a écrit sur {app} : {text}.',
    readHidden: '{who} t’a écrit sur {app}.',
    none: 'Tu n’as pas de nouveaux messages.',
    dictate: 'Dis-moi ce que je lui dis.',
    confirm: 'Je lui dis : « {body} ». Je l’envoie ?',
    again: 'Je l’envoie ? Dis oui ou non.',
    sent: 'Envoyé.',
    failed: 'Je n’ai pas pu l’envoyer.',
    cancelled: 'D’accord, je ne l’envoie pas.',
    dropped: 'Bon.',
    noText: 'Je ne peux pas te le lire d’ici. Ouvre-le sur ton téléphone.',
  },
  pt: {
    start: 'Modo carro. Eu leio suas mensagens, e você me responde falando.',
    end: 'Modo carro encerrado.',
    said: '{who} te escreveu pelo {app}: {text}. Quer responder?',
    saidNoReply: '{who} te escreveu pelo {app}: {text}.',
    saidHidden: '{who} te escreveu pelo {app}. Quer que eu leia?',
    read: '{who} te escreveu pelo {app}: {text}.',
    readHidden: '{who} te escreveu pelo {app}.',
    none: 'Você não tem mensagens novas.',
    dictate: 'Me diga o que eu falo.',
    confirm: 'Vou dizer: «{body}». Eu envio?',
    again: 'Envio? Diga sim ou não.',
    sent: 'Enviado.',
    failed: 'Não consegui enviar.',
    cancelled: 'Certo, não envio.',
    dropped: 'Pronto.',
    noText: 'Não consigo ler pra você daqui. Abra no celular.',
  },
  ru: {
    start: 'Режим машины. Я буду читать сообщения, а ты отвечай голосом.',
    end: 'Режим машины выключен.',
    said: '{who} написал(а) в {app}: {text}. Ответить?',
    saidNoReply: '{who} написал(а) в {app}: {text}.',
    saidHidden: '{who} написал(а) в {app}. Прочитать?',
    read: '{who} написал(а) в {app}: {text}.',
    readHidden: '{who} написал(а) в {app}.',
    none: 'Новых сообщений нет.',
    dictate: 'Скажи, что передать.',
    confirm: 'Передам: «{body}». Отправить?',
    again: 'Отправить? Скажи да или нет.',
    sent: 'Отправлено.',
    failed: 'Не получилось отправить.',
    cancelled: 'Хорошо, не отправляю.',
    dropped: 'Ладно.',
    noText: 'Отсюда я не могу это прочитать. Открой на телефоне.',
  },
  vi: {
    start: 'Chế độ lái xe. Mình đọc tin nhắn cho bạn, bạn trả lời bằng giọng nói nhé.',
    end: 'Đã kết thúc chế độ lái xe.',
    said: '{who} nhắn cho bạn qua {app}: {text}. Bạn có muốn trả lời không?',
    saidNoReply: '{who} nhắn cho bạn qua {app}: {text}.',
    saidHidden: '{who} nhắn cho bạn qua {app}. Bạn có muốn mình đọc không?',
    read: '{who} nhắn cho bạn qua {app}: {text}.',
    readHidden: '{who} nhắn cho bạn qua {app}.',
    none: 'Bạn không có tin nhắn mới.',
    dictate: 'Bạn muốn mình nói gì?',
    confirm: 'Mình sẽ nói: «{body}». Gửi nhé?',
    again: 'Gửi nhé? Nói có hoặc không.',
    sent: 'Đã gửi.',
    failed: 'Mình không gửi được.',
    cancelled: 'Được, mình không gửi.',
    dropped: 'Xong.',
    noText: 'Mình không đọc được từ đây. Bạn mở trên điện thoại nhé.',
  },
  ja: {
    start: 'カーモードだよ。メッセージを読むから、声で返事してね。',
    end: 'カーモードを終了したよ。',
    said: '{who}から{app}で来たよ：{text}。返信する？',
    saidNoReply: '{who}から{app}で来たよ：{text}。',
    saidHidden: '{who}から{app}で来たよ。読もうか？',
    read: '{who}から{app}：{text}。',
    readHidden: '{who}から{app}で来たよ。',
    none: '新しいメッセージはないよ。',
    dictate: '何て伝える？',
    confirm: '「{body}」って伝えるね。送る？',
    again: '送る？はいかいいえで答えてね。',
    sent: '送ったよ。',
    failed: '送れなかった。',
    cancelled: 'わかった、送らないね。',
    dropped: 'わかった。',
    noText: 'ここからは読めないよ。スマホで開いてね。',
  },
  de: {
    start: 'Automodus. Ich lese dir deine Nachrichten vor, und du antwortest mir einfach.',
    end: 'Automodus beendet.',
    said: '{who} hat dir über {app} geschrieben: {text}. Willst du antworten?',
    saidNoReply: '{who} hat dir über {app} geschrieben: {text}.',
    saidHidden: '{who} hat dir über {app} geschrieben. Soll ich es vorlesen?',
    read: '{who} hat dir über {app} geschrieben: {text}.',
    readHidden: '{who} hat dir über {app} geschrieben.',
    none: 'Du hast keine neuen Nachrichten.',
    dictate: 'Sag mir, was ich schreiben soll.',
    confirm: 'Ich sage: „{body}“. Soll ich es senden?',
    again: 'Senden? Sag ja oder nein.',
    sent: 'Gesendet.',
    failed: 'Ich konnte es nicht senden.',
    cancelled: 'Okay, ich sende es nicht.',
    dropped: 'Alles klar.',
    noText: 'Ich kann es dir von hier nicht vorlesen. Öffne es auf dem Handy.',
  },
  it: {
    start: 'Modo auto. Ti leggo i messaggi, e mi rispondi a voce.',
    end: 'Modo auto terminato.',
    said: '{who} ti ha scritto su {app}: {text}. Vuoi rispondere?',
    saidNoReply: '{who} ti ha scritto su {app}: {text}.',
    saidHidden: '{who} ti ha scritto su {app}. Vuoi che te lo legga?',
    read: '{who} ti ha scritto su {app}: {text}.',
    readHidden: '{who} ti ha scritto su {app}.',
    none: 'Non hai messaggi nuovi.',
    dictate: 'Dimmi cosa gli dico.',
    confirm: 'Dico: «{body}». Lo invio?',
    again: 'Lo invio? Dimmi sì o no.',
    sent: 'Inviato.',
    failed: 'Non sono riuscita a inviarlo.',
    cancelled: 'Ok, non lo invio.',
    dropped: 'Fatto.',
    noText: 'Da qui non posso leggerlo. Aprilo sul telefono.',
  },
};

// ---- what she hears, per language. Matched on `plain` (lower case, no accents for Latin letters, no punctuation).
// `reply` has the body as its group (with the `d` flag, so the body is cut from the original spelling, accents kept).
const RX = {
  es: {
    read: /(?:leeme|lee) (?:los |mis |tus )?mensajes|que me escribieron|que me escribio|que mensajes tengo|tengo mensajes/,
    change: /^(?:cambi\p{L}*(?: eso| esto| lo)?|otra cosa|otro mensaje|algo mas)$/u,
    dictate: /^(?:(?:si|ok|vale|bueno)\s+)?(?:contesta(?:le)?|respondele|responde|respondo|dile(?:le)?)$/u,
    reply: /^(?:(?:si|ok|vale|bueno)\s+)?(?:contesta(?:le)?|respondele|responde|dile(?:le)?)(?:\s+a\s+\p{L}+)?\s+(?:que\s+)?(.+)$/ud,
    drop: /^(?:luego|despues|mas tarde|ignoralo|ignora|deja|olvidalo)$/,
  },
  en: {
    read: /read (?:me |my |the |out )*(?:messages|texts)|what (?:did|have) (?:they|people|he|she) (?:write|written|sent|texted)|what messages|any (?:new )?messages/,
    change: /^(?:change (?:it|that|this)|something else|another (?:one|thing)|other thing)$/,
    dictate: /^(?:(?:yes|ok|okay|sure)\s+)?(?:reply|answer|respond|tell (?:him|her|them))$/,
    reply: /^(?:(?:yes|ok|okay|sure)\s+)?(?:tell|reply|answer|respond)(?:\s+(?:him|her|them|to\s+\p{L}+)\s+that|\s+that)?\s+(.+)$/ud,
    drop: /^(?:later|not now|skip it|ignore it|leave it|forget it|never mind)$/,
  },
  fr: {
    read: /lis (?:moi )?(?:mes |les )?messages|qu est ce qu on m a ecrit|quels messages|des nouveaux messages/,
    change: /^(?:change(?: le| la| ca| ce)?|autre chose|autrement|dis autre chose)$/,
    dictate: /^(?:(?:oui|ok)\s+)?(?:reponds(?: lui| leur)?|dis(?: lui| leur)?)$/,
    reply: /^(?:(?:oui|ok|d accord)\s+)?(?:dis lui|dis leur|reponds lui|reponds leur|dis|reponds)(?:\s+(?:a|à)\s+\p{L}+)?\s+(?:que\s+)?(.+)$/ud,
    drop: /^(?:plus tard|tard|laisse tomber|ignore|pas maintenant)$/,
  },
  pt: {
    read: /\ble (?:pra mim |para mim |me |as |minhas )*mensagens|o que me escreveram|quais mensagens|mensagens novas/,
    change: /^(?:muda(?: isso| isto)?|troca(?: isso| isto)?|outra coisa|muda essa)$/,
    dictate: /^(?:(?:sim|ok)\s+)?(?:responde ela|responde ele|responde|responda|diz|fala)$/,
    reply: /^(?:(?:sim|ok)\s+)?(?:responde ela|responde ele|responde|responda|diz|fala)(?:\s+(?:pra|para|pro)\s+\p{L}+)?\s+(?:que\s+)?(.+)$/ud,
    drop: /^(?:depois|mais tarde|deixa|ignora|ignora isso)$/,
  },
  ru: {
    read: /прочитай(?:\s+\p{L}+)*\s+сообщени|что (?:мне )?написали|какие (?:у меня )?сообщени|новые сообщения/u,
    change: /^(?:измени(?:ть)?(?: это| его| её)?|другое|другой вариант|поменяй(?: это)?)$/u,
    dictate: /^(?:(?:да|ок)\s+)?(?:ответь|ответить|скажи|передай|напиши)(?:\s+(?:ему|ей|им))?$/u,
    reply: /^(?:(?:да|ок)\s+)?(?:ответь|ответить|скажи|передай|напиши)(?:\s+\p{L}+)?\s+(?:что\s+)?(.+)$/ud,
    drop: /^(?:потом|позже|не сейчас|забудь|не надо)$/u,
  },
  vi: {
    read: /(?:doc|đoc) (?:cho toi |giup toi )?tin nhan|tin nhan (?:moi|nao)|ai nhan gi/,
    change: /^(?:đoi|doi)(?: lai| cai nay| đi| di)?$|^cai khac$|^noi khac$/,
    dictate: /^(?:(?:u|vang|ok)\s+)?(?:tra loi|nhan|bao|noi)$/,
    reply: /^(?:(?:u|vang|ok)\s+)?(?:nhan|bao|noi|tra loi)(?:\s+(?:cho|voi)\s+\p{L}+)?(?:\s+(?:la|rang))?\s+(.+)$/ud,
    drop: /^(?:lat nua|de sau|bo qua|thoi)$/,
  },
  ja: {
    read: /メッセージ(?:を)?(?:読|よ)|何か(?:来|き)て|何が来た|メッセージ(?:見せ|教え)/u,
    change: /^(?:変えて|かえて|別の(?:こと|の)?|違う(?:の)?)$/u,
    dictate: /^(?:はい|うん)?\s*(?:返信して|返事して|返して|答えて|伝えて|つたえて)$/u,
    reply: /^(?:はい|うん)?\s*(?:[^\s]+?に)?(.+?)(?:って|と)?(?:伝えて|つたえて|返信して|返事して|返して|答えて|こたえて)$/ud,
    drop: /^(?:あとで|後で|また今度|無視して)$/u,
  },
  de: {
    read: /lies (?:mir )?(?:meine |die |alle )?nachrichten|was (?:haben|hat) .*geschrieben|neue nachrichten/,
    change: /^(?:andere(?: es| das)?|anders|etwas anderes|was anderes|nochmal)$/,
    dictate: /^(?:(?:ja|ok)\s+)?(?:sag|antworte|schreib)(?:\s+(?:ihm|ihr|ihnen))?$/,
    reply: /^(?:(?:ja|ok)\s+)?(?:sag|antworte|schreib)(?:\s+(?:ihm|ihr|ihnen))?(?:\s+(?:dass|das))?\s+(.+)$/ud,
    drop: /^(?:spater|nicht jetzt|vergiss es|egal)$/,
  },
  it: {
    read: /legg(?:i|imi|ere)? (?:mi |i |tutti i )*messaggi|cosa mi hanno scritto|che messaggi|messaggi nuovi/,
    change: /^(?:cambialo|cambia(?: questo| quello)?|cambiala|altra cosa|diversamente|un altro modo)$/,
    dictate: /^(?:(?:si|ok)\s+)?(?:rispondi|rispondigli|rispondile|dille|digli|scrivi|scrivigli)$/,
    reply: /^(?:(?:si|ok)\s+)?(?:dille|digli|dillo|rispondi|rispondigli|rispondile|scrivi|scrivigli)(?:\s+(?:a|che)\s+\p{L}+)?\s+(?:che\s+)?(.+)$/ud,
    drop: /^(?:dopo|piu tardi|lascia stare|ignora|niente)$/,
  },
};

const prep = (s) => String(s ?? '').toLowerCase()
  .replace(/[¿?¡!.,;:"“”„«»'’‘`()\-–—。、！？「」『』]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/^capri\s+/u, '');
// accents off for Latin letters only (Cyrillic and kana keep their spelling, the body is cut from the original anyway)
const base = (ch) => (/\p{Script=Latin}/u.test(ch) ? ch.normalize('NFD').replace(/\p{M}/gu, '') : ch);
const plainOf = (s) => [...s].map(base).join('');
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanBody = (s) => clip(s, BODY_MAX).replace(/^que\s+/i, '');

/** The line of `key` in `lang` (es fallback: English), with {vars} filled in. */
export function line(lang, key, vars = {}) {
  const pack = T[lang] || T.en;
  return String(pack[key] ?? T.en[key] ?? '').replace(/\{(\w+)\}/g, (_, k) => clip(vars[k], BODY_MAX) || '');
}

/**
 * What she heard, in the middle of a flow: { kind, body? }. kind: 'read' | 'change' | 'dictate' (the reply words, with no
 * text yet) | 'reply-with' (the text is in body) | 'yes' | 'no' | 'none' (anything else; body = what was said).
 * `state.phase === 'offered'` makes a yes into dictate: «sí» = yes, I'll tell you what.
 */
export function parseTurn(state, said, lang) {
  const t = prep(said);
  if (!t) return { kind: 'none', body: '' };
  const L = RX[lang] || RX.en;
  const plain = plainOf(t);
  if (plain.length !== t.length) return { kind: 'none', body: cleanBody(t) };
  if (L.read.test(plain)) return { kind: 'read' };
  if (L.change.test(plain)) return { kind: 'change' };
  if (L.dictate.test(plain)) return { kind: 'dictate' };
  const m = L.reply.exec(plain);
  if (m && m.indices?.[1]) {
    const body = cleanBody(t.slice(m.indices[1][0], m.indices[1][1]));
    if (body) return { kind: 'reply-with', body };
  }
  const yn = yesNo(said);
  if (yn === 'yes') return { kind: state?.phase === 'offered' ? 'dictate' : 'yes' };
  if (yn === 'no' || L.drop.test(plain)) return { kind: 'no' };
  return { kind: 'none', body: cleanBody(t) };
}

// ---- the state machine -----------------------------------------------------------------------------------------------
export const idle = () => ({ phase: 'idle', until: 0 });

const stay = (state, extra = {}) => ({ state, say: '', face: 'smug', send: null, read: false, ignored: false, expired: false, ...extra });
const speak = (state, say, face = 'smug', extra = {}) => stay(state, { say, face, ...extra });
const open = (phase, now, fields = {}) => ({ ...fields, phase, until: now + WINDOW_MS });

/** Reads the kept messages, oldest first (Kotlin gives them in that order, max 10), as one line. */
export function readAloud(items = [], lang) {
  const list = (Array.isArray(items) ? items : []).slice(0, 10);
  if (!list.length) return line(lang, 'none');
  return list.map((i) => (i?.text
    ? line(lang, 'read', { who: i.who, app: i.app, text: i.text })
    : line(lang, 'readHidden', { who: i?.who, app: i?.app }))).join(' ');
}

/**
 * The one state step. events:
 *  { type: 'message', item: { who, app, text, canReply }, locked }  a new message (car on)
 *  { type: 'heard', said, lang, carOn }                              what the mic heard
 *  { type: 'tick' }                                                  silence: expiry
 * Returns { state, say, face, send, read, ignored, expired }. `send` ({who, text}) is only ever set by a yes in 'confirming'.
 */
export function next(state, event = {}, now = 0) {
  const s0 = state?.phase ? state : idle();
  if (event.type === 'tick') {
    return s0.phase !== 'idle' && now >= s0.until ? stay(idle(), { expired: true }) : stay(s0);
  }
  if (event.type === 'message') return message(event, now);
  if (event.type !== 'heard') return stay(s0);

  const expired = s0.phase !== 'idle' && now >= s0.until;
  const s = expired ? idle() : s0;
  const res = (out) => ({ ...out, expired });
  const turn = parseTurn(s, event.said, event.lang || 'en');
  const lang = event.lang || 'en';

  if (s.phase === 'idle') {
    if (turn.kind === 'read' && event.carOn) return res(stay(idle(), { read: true }));
    return res(stay(s, { ignored: true }));
  }
  if (turn.kind === 'read') return res(stay(idle(), { read: true }));

  if (s.phase === 'offered') {
    if (turn.kind === 'no') return res(speak(idle(), line(lang, 'dropped')));
    if (s.locked) return res(speak(idle(), line(lang, 'noText'), 'aside'));
    if (turn.kind === 'dictate' || turn.kind === 'yes') {
      if (s.hidden) return res(speak(idle(), line(lang, 'noText'), 'aside'));
      return res(speak(open('dictating', now, { who: s.who, app: s.app, canReply: s.canReply }), line(lang, 'dictate')));
    }
    if (turn.kind === 'reply-with') return res(speak(open('confirming', now, { who: s.who, app: s.app, body: turn.body, retried: false }), line(lang, 'confirm', { body: turn.body }), 'smug'));
    return res(stay(s, { ignored: true }));
  }

  if (s.phase === 'dictating') {
    if (turn.kind === 'no') return res(speak(idle(), line(lang, 'dropped')));
    if (turn.kind === 'yes' || turn.kind === 'dictate' || turn.kind === 'change') {
      return res(speak(open('dictating', now, s), line(lang, 'dictate')));
    }
    const body = turn.body ?? '';
    if (!body) return res(speak(open('dictating', now, s), line(lang, 'dictate')));
    return res(speak(open('confirming', now, { who: s.who, app: s.app, body, retried: false }), line(lang, 'confirm', { body })));
  }

  // confirming: the only place a send can come from, and only on a yes
  if (turn.kind === 'yes') return res(stay(idle(), { send: { who: s.who, text: s.body } }));
  if (turn.kind === 'no') return res(speak(idle(), line(lang, 'cancelled')));
  if (turn.kind === 'change' || turn.kind === 'dictate') return res(speak(open('dictating', now, s), line(lang, 'dictate')));
  if (turn.kind === 'reply-with') return res(speak(open('confirming', now, { ...s, body: turn.body, retried: false }), line(lang, 'confirm', { body: turn.body })));
  if (s.retried) return res(speak(idle(), line(lang, 'dropped')));
  return res(speak(open('confirming', now, { ...s, retried: true }), line(lang, 'again')));
}

function message(event, now) {
  const item = event.item || {};
  const who = clip(item.who, 60);
  const app = clip(item.app, 40);
  const text = clip(item.text, 300);
  const lang = event.lang || 'en';
  const canReply = Boolean(item.canReply);
  if (event.locked) return speak(idle(), line(lang, 'readHidden', { who, app }), 'aside'); // the app is locked: no text, no reply
  if (!text) return speak(open('offered', now, { who, app, text, canReply, hidden: true, locked: false }), line(lang, 'saidHidden', { who, app }));
  if (!canReply) return speak(idle(), line(lang, 'saidNoReply', { who, app, text }));
  return speak(open('offered', now, { who, app, text, canReply, hidden: false, locked: false }), line(lang, 'said', { who, app, text }));
}
