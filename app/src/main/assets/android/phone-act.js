// Capri and your phone, the doing part (1.14.0). asks.js calls these from extraAsk (which is sync, so the slow part
// answers later): the line comes at once ("Un momento, busco a Ana…"), then the real answer goes to her chat, or to
// her bubble (panel.say) when the chat is closed. Words: phone-act-core.js.
//   messageAsk:  "mándale a Ana por WhatsApp que ya voy": she finds Ana in your contacts, opens the chat with the message
//                written, and asks "¿Lo envío?". She never sends by herself: the next "sí" makes her tap send (confirmAsk).
//   searchAsk:   "busca zapatos en Amazon": Maps, Play Store, Wikipedia, Amazon, Instagram, TikTok (Android, Kotlin search:do).
import { send, call } from './native.js';
import { parseCall, decide } from './call-core.js';
import { APP_NAMES, yesNo, searchParse } from './phone-act-core.js';
import { offLine, controlOn } from './control.js';

const PENDING_MS = 90000;
const ENGINE_LABEL = { maps: 'Maps', play: 'Play Store', wikipedia: 'Wikipedia', amazon: 'Amazon', instagram: 'Instagram', tiktok: 'TikTok' };

const T = {
  es: {
    busco: 'Un momento, busco a {who}…',
    perm: 'Necesito tus contactos para encontrar a {who}: acepta el permiso. Mientras, te abro {app}.',
    many: 'Hay varios: {options}. Dime el nombre completo y te lo abro.',
    notFound: 'No encuentro a {who} en tus contactos. Te abro {app} y eliges tú.',
    direct: 'Abrí el chat con {name} y escribí: «{body}». ¿Lo envío?',
    directNoBody: 'Abrí el chat con {name}. Escribe tú el mensaje.',
    msg: 'Listo: te abrí {app} con el mensaje. Elige a {to}y toca enviar.',
    msgNoText: 'Te abrí {app}. ¿Qué le quieres decir? Escríbelo tú, yo no envío nada sin ti.',
    sent: 'Enviado.', cancel: 'Vale, no lo envío.',
    searching: 'Buscando «{q}» en {engine}.', searchFail: 'No pude abrir la búsqueda. Android no me dejó.',
  },
  en: {
    busco: 'One sec, looking for {who}…',
    perm: 'I need your contacts to find {who}: allow the permission. Meanwhile I’ll open {app}.',
    many: 'There are several: {options}. Tell me the full name and I’ll open it.',
    notFound: 'I can’t find {who} in your contacts. I’ll open {app} and you pick.',
    direct: 'I opened the chat with {name} and wrote: “{body}”. Send it?',
    directNoBody: 'I opened the chat with {name}. Write the message yourself.',
    msg: 'Done: I opened {app} with the message. Pick {to}and tap send.',
    msgNoText: 'I opened {app}. Write what you want to say: I never send anything without you.',
    sent: 'Sent.', cancel: 'Okay, I won’t send it.',
    searching: 'Searching “{q}” on {engine}.', searchFail: 'I couldn’t open the search. Android didn’t let me.',
  },
  fr: {
    busco: 'Une seconde, je cherche {who}…',
    perm: 'J’ai besoin de tes contacts pour trouver {who} : accepte l’autorisation. En attendant, j’ouvre {app}.',
    many: 'Il y en a plusieurs : {options}. Dis-moi le nom complet et je l’ouvre.',
    notFound: 'Je ne trouve pas {who} dans tes contacts. J’ouvre {app} et tu choisis.',
    direct: 'J’ai ouvert le chat avec {name} et écrit : « {body} ». Je l’envoie ?',
    directNoBody: 'J’ai ouvert le chat avec {name}. Écris le message toi-même.',
    msg: 'C’est prêt : j’ai ouvert {app} avec le message. Choisis {to}et touche envoyer.',
    msgNoText: 'J’ai ouvert {app}. Écris ce que tu veux dire : je n’envoie jamais rien sans toi.',
    sent: 'Envoyé.', cancel: 'D’accord, je ne l’envoie pas.',
    searching: 'Je cherche « {q} » sur {engine}.', searchFail: 'Je n’ai pas pu lancer la recherche. Android ne m’a pas laissée.',
  },
  pt: {
    busco: 'Um momento, procurando {who}…',
    perm: 'Preciso dos seus contatos pra achar {who}: aceita a permissão. Enquanto isso, abro {app}.',
    many: 'Tem vários: {options}. Me fala o nome completo que eu abro.',
    notFound: 'Não achei {who} nos seus contatos. Abro {app} e você escolhe.',
    direct: 'Abri o chat com {name} e escrevi: «{body}». Mando?',
    directNoBody: 'Abri o chat com {name}. Escreve você a mensagem.',
    msg: 'Pronto: abri {app} com a mensagem. Escolhe {to}e toca em enviar.',
    msgNoText: 'Abri {app}. Escreve o que quer dizer: eu nunca envio nada sem você.',
    sent: 'Enviado.', cancel: 'Beleza, não mando.',
    searching: 'Procurando «{q}» no {engine}.', searchFail: 'Não consegui abrir a busca. O Android não deixou.',
  },
  ru: {
    busco: 'Секунду, ищу {who}…',
    perm: 'Мне нужны контакты, чтобы найти {who}: разреши доступ. Пока открою {app}.',
    many: 'Таких несколько: {options}. Скажи полное имя, и я открою.',
    notFound: 'Не нашла {who} в контактах. Открою {app}, выберешь сам(а).',
    direct: 'Открыла чат с {name} и написала: «{body}». Отправить?',
    directNoBody: 'Открыла чат с {name}. Напиши сообщение сам(а).',
    msg: 'Готово: открыла {app} с сообщением. Выбери {to}и нажми «отправить».',
    msgNoText: 'Я открыла {app}. Напиши, что хочешь сказать: я ничего не отправляю без тебя.',
    sent: 'Отправлено.', cancel: 'Ладно, не отправляю.',
    searching: 'Ищу «{q}» в {engine}.', searchFail: 'Не получилось открыть поиск. Android не дал.',
  },
  vi: {
    busco: 'Đợi mình một chút, mình tìm {who}…',
    perm: 'Mình cần danh bạ để tìm {who}: bạn cho phép nhé. Trong lúc đó mình mở {app}.',
    many: 'Có nhiều người: {options}. Bạn nói tên đầy đủ, mình sẽ mở cho.',
    notFound: 'Mình không thấy {who} trong danh bạ. Mình mở {app} và bạn chọn nhé.',
    direct: 'Mình mở chat với {name} và viết: «{body}». Gửi nhé?',
    directNoBody: 'Mình mở chat với {name}. Bạn tự viết tin nhắn nhé.',
    msg: 'Xong: mình đã mở {app} với tin nhắn. Chọn {to}rồi chạm gửi.',
    msgNoText: 'Mình đã mở {app}. Viết điều bạn muốn nói: mình không bao giờ gửi gì mà không có bạn.',
    sent: 'Đã gửi.', cancel: 'Được, mình không gửi.',
    searching: 'Mình tìm “{q}” trên {engine}.', searchFail: 'Mình không mở được tìm kiếm. Android không cho phép.',
  },
  ja: {
    busco: '{who}を探すね…',
    perm: '{who}を探すには連絡先が必要だよ。許可してね。その間に{app}を開くね。',
    many: '候補がいくつかあるよ：{options}。フルネームで言ってくれたら開くね。',
    notFound: '連絡先に{who}が見当たらないよ。{app}を開くから選んでね。',
    direct: '{name}とのチャットを開いて「{body}」と書いたよ。送る？',
    directNoBody: '{name}とのチャットを開いたよ。メッセージは自分で書いてね。',
    msg: '{app}をメッセージ付きで開いたよ。{to}を選んで送信をタップして。',
    msgNoText: '{app}を開いたよ。言いたいことを書いて。あなたなしで何かを送ることは絶対にないから。',
    sent: '送ったよ。', cancel: 'わかった、送らないね。',
    searching: '{engine}で「{q}」を探すね。', searchFail: '検索を開けなかった。Androidが許してくれなかったの。',
  },
  de: {
    busco: 'Moment, ich suche {who}…',
    perm: 'Ich brauche deine Kontakte, um {who} zu finden: Erlaub den Zugriff. Ich öffne in der Zwischenzeit {app}.',
    many: 'Es gibt mehrere: {options}. Sag mir den vollen Namen, dann öffne ich es.',
    notFound: '{who} finde ich nicht in deinen Kontakten. Ich öffne {app}, du wählst.',
    direct: 'Ich habe den Chat mit {name} geöffnet und geschrieben: „{body}“. Soll ich senden?',
    directNoBody: 'Ich habe den Chat mit {name} geöffnet. Schreib die Nachricht selbst.',
    msg: 'Erledigt: Ich habe {app} mit der Nachricht geöffnet. Wähl {to}und tipp auf Senden.',
    msgNoText: 'Ich habe {app} geöffnet. Schreib, was du sagen willst: Ich schicke nie etwas ohne dich.',
    sent: 'Gesendet.', cancel: 'Okay, ich sende es nicht.',
    searching: 'Ich suche „{q}“ auf {engine}.', searchFail: 'Ich konnte die Suche nicht öffnen. Android hat es nicht erlaubt.',
  },
  it: {
    busco: 'Un attimo, cerco {who}…',
    perm: 'Mi servono i tuoi contatti per trovare {who}: concedi il permesso. Intanto apro {app}.',
    many: 'Ce ne sono diversi: {options}. Dimmi il nome completo e lo apro.',
    notFound: 'Non trovo {who} nei tuoi contatti. Apro {app} e scegli tu.',
    direct: 'Ho aperto la chat con {name} e scritto: «{body}». Lo invio?',
    directNoBody: 'Ho aperto la chat con {name}. Scrivi tu il messaggio.',
    msg: 'Fatto: ho aperto {app} con il messaggio. Scegli {to}e tocca invia.',
    msgNoText: 'Ho aperto {app}. Scrivi quello che vuoi dire: non invio mai niente senza di te.',
    sent: 'Inviato.', cancel: 'Va bene, non lo invio.',
    searching: 'Cerco «{q}» su {engine}.', searchFail: 'Non sono riuscita ad aprire la ricerca. Android non me l’ha permesso.',
  },
};
const tr = (lang) => T[lang] || T.en;
const fill = (text, vars) => Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, () => String(v)), text);

// the one thing waiting for a "sí": the draft in the chat app, ready to send
let pending = null;

/** Says it in her chat when it is open, else in her bubble (the same as control.js's misses). */
function deliver(line, face) {
  const chat = window.dev?.chat;
  if (chat?.open) {
    chat.panel?.stream?.(line, { done: true });
    chat.panel?.setFace?.(face);
    chat.remember?.({ role: 'assistant', content: line });
    return;
  }
  window.dev?.panel?.say({ kind: 'info', face, line, hold: 8000 });
}

// "Ana" → what call-core's decide() expects (the same words as "llama a Ana", so "mi mamá" and "mamá" work too)
function whoParsed(who) {
  const p = parseCall(`llama a ${who}`);
  return p?.who ? p : { who, whoRaw: who, number: '', kind: null };
}

// the old way: the app opens with the text, you pick who and tap send
function openShare(p) {
  send('msg:share', { app: p.app, pkg: p.pkg, text: p.body });
}
function shareLine(p, lang, to) {
  const t = tr(lang);
  return fill(p.body ? t.msg : t.msgNoText, { app: APP_NAMES[p.app] || p.app, to: to ? `${to} ` : '' });
}

async function findAndOpen(p, lang) {
  const t = tr(lang);
  const name = APP_NAMES[p.app] || p.app;
  const status = await call('contacts:status').catch(() => null);
  if (status == null) {
    openShare(p);
    return deliver(shareLine(p, lang, p.who), 'smug');
  }
  if (status === false) {
    call('contacts:ask').catch(() => {});
    deliver(fill(t.perm, { who: p.who, app: name }), 'aside');
    return openShare(p);
  }
  const list = await call('contacts:list').catch(() => []);
  const r = decide(whoParsed(p.who), Array.isArray(list) ? list : []);
  if (r.status === 'many') return deliver(fill(t.many, { options: r.options.join(', ') }), 'look');
  if (r.status === 'none') {
    openShare(p);
    return deliver(fill(t.notFound, { who: p.who, app: name }), 'aside');
  }
  // 'direct': the chat is open with the text typed in it (not sent). 'share': the share sheet has it. 'none': nothing opened.
  const res = await call('msg:compose', { app: p.app, pkg: p.pkg, number: r.number, text: p.body }).catch(() => 'none');
  if (res === 'direct') {
    if (!p.body) return deliver(fill(t.directNoBody, { name: r.name }), 'smug');
    pending = { until: Date.now() + PENDING_MS };
    return deliver(fill(t.direct, { name: r.name, body: p.body }), 'smug');
  }
  if (res !== 'share') openShare(p);
  return deliver(shareLine(p, lang, r.name), 'smug');
}

/**
 * A message she was asked to write (parseMessage's result). Returns her line at once; for WhatsApp and SMS to a person
 * she looks in your contacts and the answer follows (deliver). Other apps, or no name: the old share, at once.
 */
export function messageAsk(parsed, lang) {
  const p = parsed;
  pending = null;
  const contacts = (p.app === 'whatsapp' || p.app === 'sms') && p.who && !window.capriDesktop;
  if (!contacts) {
    openShare(p);
    return { line: shareLine(p, lang, p.who), face: 'smug' };
  }
  findAndOpen(p, lang).catch(() => {
    openShare(p);
    deliver(shareLine(p, lang, p.who), 'smug');
  });
  return { line: fill(tr(lang).busco, { who: p.who }), face: 'look' };
}

/**
 * "Sí" / "no" after she opened a draft (90 s). Anything else clears it and returns null (normal chat goes on).
 * "Sí" taps send in the app (control:do what:'send'); off → she says where to turn it on (the same as control.js).
 */
export function confirmAsk(said, lang) {
  if (!pending) return null;
  const waiting = pending;
  pending = null;
  if (Date.now() > waiting.until) return null;
  const answer = yesNo(said);
  if (!answer) return null;
  const t = tr(lang);
  if (answer === 'no') return { line: t.cancel, face: 'aside' };
  if (!controlOn()) {
    send('control:settings');
    return { line: offLine(lang), face: 'aside' };
  }
  // her chat is in front of the app: it closes first (as controlAsk does), so the send button is the one she taps
  const chat = window.dev?.chat;
  const wasOpen = Boolean(chat?.open);
  if (wasOpen) setTimeout(() => { try { chat.close(); } catch { /* closed already */ } }, 900);
  try { window.dev?.undo?.final?.('message'); } catch { /* the undo log is optional */ } // (1.17 «Deshacer») a sent message can't be taken back
  setTimeout(() => send('control:do', { what: 'send', text: '' }), wasOpen ? 1700 : 600);
  return { line: t.sent, face: 'laugh' };
}

/** "busca zapatos en Amazon" → her line now; the search opens on the phone (search:do). Same on the PC (opens in the browser). */
export function searchAsk(said, lang) {
  const q = searchParse(said);
  if (!q) return null;
  const t = tr(lang);
  call('search:do', { engine: q.engine, query: q.query, lang })
    .then((ok) => { if (!ok) deliver(t.searchFail, 'aside'); })
    .catch(() => deliver(t.searchFail, 'aside'));
  return {
    line: fill(t.searching, { q: q.query, engine: ENGINE_LABEL[q.engine] || q.engine }),
    face: 'look',
  };
}
