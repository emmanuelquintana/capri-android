// New things to ask her (1.10.0), out loud ("Capri, …", listen.js) or in her chat:
// - "juguemos ajedrez", "play with me": her games screen opens (games.html).
// - "mi historial", "chat history": your chat history (chatlog.html).
// - "mándale a Ana por WhatsApp que ya voy": WhatsApp (or Telegram, Messenger, SMS…) opens with the
//   message written; you pick who and tap send. Android doesn't let an app send a message for you
//   (and she never would without you seeing it).
// - "ve atrás", "ve al inicio", "baja", "toca Ajustes", "escribe aquí hola": she uses your phone, if you
//   turned it on in Accessibility (control.js, ControlService.kt).

import { send, call } from './native.js';
import { SPLIT_ASK, MERGE_ASK } from './twin.js';
import { controlAsk, wire as wireControl } from './control.js';

const GAMES_ASK = /juguemos|jugar (?:algo|contigo|conmigo|ajedrez|buscaminas|cartas|al? (?:21|gato|ajedrez|buscaminas|blackjack|tres en raya|ping ?pong|piedra,? papel))|jugar (?:ping ?pong|piedra,? papel)|juega(?:s)? conmigo|quiero jugar (?:contigo|algo|ajedrez|buscaminas|cartas)|tus juegos|let'?s play|play (?:a game|with me|chess|minesweeper|cards|blackjack|tic.?tac.?toe|ping ?pong|rock,? paper)|your games|jouons|on joue|joue avec moi|jouer aux? (?:échecs|cartes|démineur|morpion)|vamos jogar|bora jogar|joga comigo|jogar (?:xadrez|cartas|campo minado|jogo da velha)|давай (?:сыграем|поиграем)|поиграй со мной|сыграем в/iu;
const HISTORY_ASK = /(?:mi|el|nuestro|tu) historial|historial (?:de|del) chat|chat history|our (?:chat|history)|historique|hist[oó]rico (?:do|de) chat|meu hist[oó]rico|история (?:чата|переписки)/iu;
const APPS = [
  ['whatsapp', /whats ?app|wasap|wsp|guasap|ватсап|вотсап/iu, 'com.whatsapp'],
  ['telegram', /telegram|телеграм/iu, 'org.telegram.messenger'],
  ['messenger', /messenger|мессенджер/iu, 'com.facebook.orca'],
  ['instagram', /instagram|insta\b|инстаграм/iu, 'com.instagram.android'],
  ['signal', /\bsignal\b/iu, 'org.thoughtcrime.securesms'],
  ['sms', /\bsms\b|mensaje de texto|text message|texto|смс/iu, null],
];
const MSG_VERB = /m[aá]nd(?:a|ale|ales)|env[ií]a(?:le|les)?|escr[ií]be(?:le|les)?|dile|send|text|message|tell|envoie|[ée]cris|dis(?:-lui)?|envia|escreve|fala|manda|напиши|отправь|скажи|передай/iu;
const MSG_BODY = /(?:\bque\b|diciendo|saying|that|\bque\b|qu['’]|dizendo|falando|что|:)\s*(.+)$/iu;
const MSG_TO = /(?:^|\s)(?:a|to|à|para|pra)\s+((?:(?:mi|my|ma|mon|minha|meu)\s+)?[\p{L}'’-]+)/giu;
const NOT_WHO = /^(?:un|una|a|an|um|uma|un|une|mensaje|message|mensagem|whats ?app|telegram|sms|texto|text)$/iu;
const who = (said) => [...said.matchAll(MSG_TO)].map((m) => m[1]).find((w) => !NOT_WHO.test(w.split(/\s+/).pop())) || '';

const T = {
  es: { games: '¡Va! Elige el juego.', history: 'Aquí está todo lo que hemos hablado.', msg: 'Listo: te abrí {app} con el mensaje. Elige a {to}y toca enviar.', msgNoText: 'Te abrí {app}. ¿Qué le quieres decir? Escríbelo tú, yo no envío nada sin ti.', anyone: '' },
  en: { games: 'Okay! Pick a game.', history: 'Here’s everything we’ve talked about.', msg: 'Done: I opened {app} with the message. Pick {to}and tap send.', msgNoText: 'I opened {app}. Write what you want to say: I never send anything without you.', anyone: '' },
  fr: { games: 'D’accord ! Choisis un jeu.', history: 'Voilà tout ce qu’on s’est dit.', msg: 'C’est prêt : j’ai ouvert {app} avec le message. Choisis {to}et touche envoyer.', msgNoText: 'J’ai ouvert {app}. Écris ce que tu veux dire : je n’envoie jamais rien sans toi.', anyone: '' },
  pt: { games: 'Bora! Escolhe o jogo.', history: 'Aqui está tudo o que a gente conversou.', msg: 'Pronto: abri o {app} com a mensagem. Escolhe {to}e toca em enviar.', msgNoText: 'Abri o {app}. Escreve o que quer dizer: eu nunca envio nada sem você.', anyone: '' },
  ru: { games: 'Давай! Выбирай игру.', history: 'Вот всё, о чём мы говорили.', msg: 'Готово: я открыла {app} с сообщением. Выбери {to}и нажми «отправить».', msgNoText: 'Я открыла {app}. Напиши, что хочешь сказать: я ничего не отправляю без тебя.', anyone: '' },
  vi: { games: 'Được thôi! Chọn một trò đi.', history: 'Đây là mọi thứ chúng ta đã nói.', msg: 'Xong: mình đã mở {app} với tin nhắn. Chọn {to}rồi chạm gửi.', msgNoText: 'Mình đã mở {app}. Viết điều bạn muốn nói: mình không bao giờ gửi gì mà không có bạn.', anyone: '' },
  ja: { games: 'いいよ！ゲームを選んで。', history: 'これが今まで話したこと全部だよ。', msg: '{app}をメッセージ付きで開いたよ。{to}を選んで送信をタップして。', msgNoText: '{app}を開いたよ。言いたいことを書いて。あなたなしで何かを送ることは絶対にないから。', anyone: '' },
  de: { games: 'Okay! Such dir ein Spiel aus.', history: 'Hier ist alles, worüber wir geredet haben.', msg: 'Erledigt: Ich habe {app} mit der Nachricht geöffnet. Wähl {to}und tipp auf Senden.', msgNoText: 'Ich habe {app} geöffnet. Schreib, was du sagen willst: Ich schicke nie etwas ohne dich.', anyone: '' },
  it: { games: 'Va bene! Scegli un gioco.', history: 'Ecco tutto quello che ci siamo detti.', msg: 'Fatto: ho aperto {app} con il messaggio. Scegli {to}e tocca invia.', msgNoText: 'Ho aperto {app}. Scrivi quello che vuoi dire: non invio mai niente senza di te.', anyone: '' },
};
// (1.13.0, community: "cortocircuito") say it and she short-circuits: the screen shakes and she hops from app to app
// (Android) or from screen to screen (PC) until she's back where she started. Only when you ask.
const SHORT_ASK = /cortocircuito|corto circuito|short[- ]?circuit|court[- ]?circuit|curto[- ]?circuito|короткое замыкание|đoản mạch|ショート|kurzschluss/iu;
const SHORT_SAY = {
  es: ['¡Cortocircuito! Agárrate, choom.', 'Y ya volví.'],
  en: ['Short circuit! Hold on, choom.', 'And I’m back.'],
  fr: ['Court-circuit ! Accroche-toi, choom.', 'Et me revoilà.'],
  pt: ['Curto-circuito! Segura firme, choom.', 'E voltei.'],
  ru: ['Короткое замыкание! Держись, чум.', 'И я вернулась.'],
  vi: ['Chập mạch! Giữ chặt nhé, choom.', 'Và mình quay lại rồi.'],
  ja: ['ショート！つかまってて、チューム。', 'はい、戻ったよ。'],
  de: ['Kurzschluss! Halt dich fest, Choom.', 'Und ich bin zurück.'],
  it: ['Cortocircuito! Tieniti forte, choom.', 'Ed eccomi di nuovo.'],
};
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || window.capriLite;
function shortCircuit() {
  if (!still()) {
    const b = document.body;
    for (let i = 0; i < 4; i++) setTimeout(() => {
      b.classList.remove('is-quake');
      void b.offsetWidth;
      b.classList.add('is-quake');
      setTimeout(() => b.classList.remove('is-quake'), 460);
    }, i * 800);
  }
  const host = window.host;
  if (window.capriDesktop) {
    // PC: she hops through your screens and comes back to the first one
    (async () => {
      try {
        const info = (await host?.screens?.()) || {};
        const ids = (info.list || []).map((s) => s.id);
        if (ids.length < 2) return;
        const home = info.current ?? ids[0];
        const order = [...ids.filter((id) => id !== home), home];
        for (const id of order) {
          await new Promise((r) => setTimeout(r, 1100));
          await host.moveScreen?.(id);
        }
      } catch { /* a single screen: only the shake */ }
    })();
  } else {
    send('short:circuit', {});
  }
}

// (1.13.0, community: "que Capri pueda analizar apps y detectar virus") the safe version, Android only: «revisa mis apps» lists the
// apps with the most delicate permissions (and which didn't come from a store) and she tells you; she deletes nothing.
const REVIEW_ASK = /(?:revisa|analiza|escanea|checa)(?:r)? (?:mis )?(?:apps|aplicaciones)|(?:review|scan|check) my apps|virus|(?:v[ée]rifie|analyse) mes apps|(?:revisa|analisa) meus apps|проверь (?:мои )?приложения|kiểm tra ứng dụng|アプリを(?:チェック|確認)|(?:pr[üu]fe|scanne) meine apps|controlla le mie app/iu;
const REVIEW_SAY = {
  es: ['Reviso tus apps…', 'No encontré apps raras. Ojo: no soy un antivirus, solo miro permisos.'],
  en: ['Checking your apps…', 'I found nothing odd. Careful: I’m not an antivirus, I only look at permissions.'],
  fr: ['Je regarde tes apps…', 'Rien d’étrange. Attention : je ne suis pas un antivirus, je regarde seulement les autorisations.'],
  pt: ['Vendo seus apps…', 'Não achei nada estranho. Atenção: não sou antivírus, só olho permissões.'],
  ru: ['Проверяю твои приложения…', 'Ничего странного. Я не антивирус, смотрю только разрешения.'],
  vi: ['Đang xem các ứng dụng của bạn…', 'Mình không thấy gì lạ. Lưu ý: mình không phải phần mềm diệt virus, chỉ xem quyền.'],
  ja: ['アプリを確認するね…', '変なアプリは見つからなかったよ。ウイルス対策ではなく、権限を見ているだけ。'],
  de: ['Ich sehe mir deine Apps an…', 'Nichts Auffälliges. Achtung: Ich bin kein Virenscanner, ich sehe nur Berechtigungen.'],
  it: ['Controllo le tue app…', 'Non ho trovato nulla di strano. Attenzione: non sono un antivirus, guardo solo i permessi.'],
};
async function reviewApps(lang) {
  const list = await call('apps:review').catch(() => null);
  const chat = window.dev?.chat;
  if (!chat) return;
  const none = (REVIEW_SAY[lang] || REVIEW_SAY.en)[1];
  if (!Array.isArray(list) || !list.length) return chat.panel?.stream?.(none, { done: true });
  const facts = list.map((a) => `${a.name} (${a.pkg}): ${a.store ? 'from a store' : 'NOT from a store'}; asks for ${a.perms.join(', ')}`).join('\n');
  chat.send(`(Note for you, never repeat it: these are installed apps with the most delicate permissions. In a few short lines and as yourself, tell the person which ones are worth a second look and why, in plain words; be clear you are not an antivirus and cannot know if an app is malicious, and that they can remove one from Android's Settings › Apps. Never say anything is certainly a virus. The list:\n"""\n${facts}\n""")`);
}

// (1.13.0, community: "tipo Google Lens / círculo para buscar", Android) her look freezes your screen: you circle something with your
// finger, she says what it is, or it goes to Google Lens. On PC it's Ctrl+Alt+S.
const CIRCLE_ASK = /c[ií]rculo (?:para|de) b[uú]squeda|encierra (?:algo|esto)|circle to search|google lens|cercle pour (?:chercher|rechercher)|c[ií]rculo para (?:pesquisar|buscar)|обведи и найди|khoanh (?:để|vùng) tìm|丸で囲んで検索|kreis(?:e)? zum suchen|cerchia per cercare/iu;
const CIRCLE_SAY = {
  es: 'Congelo tu pantalla: encierra con el dedo lo que quieras buscar.',
  en: 'Freezing your screen: circle what you want to search with your finger.',
  fr: 'Je fige ton écran : entoure du doigt ce que tu veux chercher.',
  pt: 'Congelo sua tela: circule com o dedo o que quer pesquisar.',
  ru: 'Замораживаю экран: обведи пальцем то, что хочешь найти.',
  vi: 'Mình đóng băng màn hình: khoanh thứ bạn muốn tìm bằng ngón tay.',
  ja: '画面を止めるね。調べたいものを指で囲んで。',
  de: 'Ich friere deinen Bildschirm ein: Umkreise mit dem Finger, was du suchen willst.',
  it: 'Congelo lo schermo: cerchia col dito ciò che vuoi cercare.',
};
export function circleSearch() { return call('look:circle').catch(() => null); }

// (1.13.0, Emma: "GPT Live con clave") "habla en vivo": a real-time voice chat with OpenAI's Realtime API and the user's own key.
const LIVE_ASK = /habla(?:me|mos)? en vivo|charla en vivo|modo en vivo|gpt live|talk (?:to me )?live|live (?:chat|voice|mode)|parle(?:-moi)? en direct|mode direct|fale (?:comigo )?ao vivo|modo ao vivo|говори (?:со мной )?вживую|живой режим|nói chuyện trực tiếp|ライブで話|ライブモード|sprich live|live-modus|parla dal vivo|modalit[aà] live/iu;
const LIVE_SAY = {
  es: 'Vale, hablemos en vivo. Interrúmpeme cuando quieras.',
  en: "Okay, let's talk live. Cut in whenever you like.",
  fr: "D'accord, parlons en direct. Coupe-moi quand tu veux.",
  pt: 'Certo, vamos falar ao vivo. Me interrompa quando quiser.',
  ru: 'Хорошо, говорим вживую. Перебивай, когда захочешь.',
  vi: 'Được, mình nói chuyện trực tiếp nhé. Cứ ngắt lời mình bất cứ lúc nào.',
  ja: 'いいよ、ライブで話そう。いつでも割り込んでね。',
  de: 'Okay, sprechen wir live. Unterbrich mich, wann du willst.',
  it: 'Va bene, parliamo dal vivo. Interrompimi quando vuoi.',
};
const LIVE_NOKEY = {
  es: 'Para hablar en vivo necesito tu clave de OpenAI: ponla en Ajustes > Voz > GPT Live.',
  en: 'To talk live I need your OpenAI key: add it in Settings > Voice > GPT Live.',
  fr: "Pour parler en direct, il me faut ta clé OpenAI : ajoute-la dans Réglages > Voix > GPT Live.",
  pt: 'Para falar ao vivo preciso da sua chave da OpenAI: coloque em Ajustes > Voz > GPT Live.',
  ru: 'Для живого разговора нужен твой ключ OpenAI: добавь его в Настройки > Голос > GPT Live.',
  vi: 'Để nói chuyện trực tiếp mình cần khóa OpenAI của bạn: thêm ở Cài đặt > Giọng > GPT Live.',
  ja: 'ライブで話すにはOpenAIのキーが必要です。設定 > 声 > GPT Live で追加してね。',
  de: 'Zum Live-Sprechen brauche ich deinen OpenAI-Schlüssel: Einstellungen > Stimme > GPT Live.',
  it: 'Per parlare dal vivo mi serve la tua chiave OpenAI: aggiungila in Impostazioni > Voce > GPT Live.',
};
/** Starts (or ends) the live chat: Android through its bridge, the PC through its own page (gptlive.js). */
export async function liveToggle() {
  if (window.capriDesktop) return window.gptLive ? window.gptLive.toggle() : 'nokey';
  return call('live:toggle', {}).catch(() => 'nokey');
}
// whether a key is saved, known beforehand (extraAsk answers at once): asked again each time she is asked
let liveKey = false;
const liveCheck = () => (window.capriDesktop ? Promise.resolve(!!window.gptLive?.hasKey()) : call('live:status').then(r => !!r?.hasKey)).then(k => { liveKey = k; }).catch(() => {});
liveCheck();

const NAMES = { whatsapp: 'WhatsApp', telegram: 'Telegram', messenger: 'Messenger', instagram: 'Instagram', signal: 'Signal', sms: 'SMS' };

/** What she does for this, or null: { line, face }. */
export function extraAsk(text, lang) {
  const t = T[lang] || T.en;
  const said = String(text || '').trim();
  if (!said) return null;
  const words = said.split(/\s+/).length;
  // (1.10.0) "Capri, divídete" / "júntense": two of her, or one again (twin.js)
  const twin = window.dev?.twin;
  if (twin && words <= 8 && SPLIT_ASK.test(said)) {
    const was = twin.on;
    twin.split();
    return { line: was ? twin.lines().already : twin.lines().split[2], face: 'smug' };
  }
  if (twin && words <= 8 && MERGE_ASK.test(said)) {
    return twin.merge(false) ? { line: twin.lines().merge[0], face: 'laugh' } : { line: twin.lines().alone, face: 'look' };
  }
  // (1.11.0) "Capri, modo reacción": she watches your videos with you (reactmode.js)
  if (words <= 12) {
    const reacting = window.dev?.reactMode?.ask(said);
    if (reacting) return reacting;
  }
  // (1.11.0) "Capri, dame una neurodanza" / "mis neurodanzas" (neuro.js)
  if (words <= 12) {
    const bd = window.dev?.neuro?.ask(said);
    if (bd) return bd;
  }
  // (1.11.0) "Capri, modo sueño", "despiértame a las 7", "ya desperté": her sleep mode (sleep.js)
  if (words <= 14) {
    const slept = window.dev?.sleep?.ask(said);
    if (slept) return slept;
  }
  // (1.12.0) "estoy leyendo Dune", "voy en la página 120", "modo lectura" (reading.js)
  if (words <= 16) {
    const read = window.dev?.reading?.ask(said, lang);
    if (read) return read;
  }
  // (1.10.0) "ve atrás", "baja", "toca Ajustes", "escribe aquí hola": she uses your phone (control.js)
  const acted = controlAsk(said, lang);
  if (acted) return acted;
  if (LIVE_ASK.test(said) && words <= 8) {
    if (!liveKey) { liveCheck(); return { line: LIVE_NOKEY[lang] || LIVE_NOKEY.en, face: 'aside' }; }
    liveToggle().then(liveCheck);
    return { line: LIVE_SAY[lang] || LIVE_SAY.en, face: 'smug' };
  }
  if (!window.capriDesktop && CIRCLE_ASK.test(said) && words <= 8) {
    circleSearch();
    return { line: CIRCLE_SAY[lang] || CIRCLE_SAY.en, face: 'look' };
  }
  if (!window.capriDesktop && REVIEW_ASK.test(said) && words <= 8) {
    reviewApps(lang);
    return { line: (REVIEW_SAY[lang] || REVIEW_SAY.en)[0], face: 'look' };
  }
  if (SHORT_ASK.test(said) && words <= 5) {
    shortCircuit();
    const say = SHORT_SAY[lang] || SHORT_SAY.en;
    return { line: say[0], face: 'laugh' };
  }
  if (GAMES_ASK.test(said) && words <= 10) {
    send('page:open', { page: 'games' });
    if (/ajedrez|chess|échecs|echecs|xadrez|шахмат/i.test(said)) window.dev?.poses?.cue('chess', { times: 2 }); // (1.14) she sets up the board
    return { line: t.games, face: 'laugh' };
  }
  if (HISTORY_ASK.test(said) && words <= 10) {
    send('page:open', { page: 'chatlog' });
    return { line: t.history, face: 'look' };
  }
  const app = APPS.find(([, re]) => re.test(said));
  if (app && MSG_VERB.test(said)) {
    const [id, re, pkg] = app;
    // what to say: after "que", "diciendo", ":"…; else what's after the app's name
    let body = MSG_BODY.exec(said.replace(re, ' '))?.[1] || said.split(re)[1] || '';
    body = body.replace(/^[\s,.:;-]+/, '').replace(/^(?:que|diciendo|saying|that|dizendo|что)\s+/iu, '').trim();
    const to = who(said.split(MSG_BODY)[0] || said);
    send('msg:share', { app: id, pkg, text: body });
    const line = (body ? t.msg : t.msgNoText).replace('{app}', NAMES[id]).replace('{to}', to ? `${to} ` : '');
    return { line, face: 'smug' };
  }
  return null;
}

// her chat: these happen here, not as a question to her AI (which would pretend it sent it)
export function chatAsks({ lang }) {
  wireControl();
  const chat = window.dev?.chat;
  if (!chat) return;
  const ask = chat.send.bind(chat);
  chat.send = async function (text, ...rest) {
    if (this.turn || !this.open || this.agent) return ask(text, ...rest);
    const did = extraAsk(text, lang());
    if (!did) return ask(text, ...rest);
    this.history.push({ role: 'user', content: text });
    this.panel.chatTurn?.({ quote: text, face: did.face });
    this.panel.stream(did.line, { done: true });
    this.panel.setFace(did.face);
    this.remember({ role: 'assistant', content: did.line });
    return undefined;
  };
}
