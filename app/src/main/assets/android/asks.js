// New things to ask her (1.10.0), out loud ("Capri, …", listen.js) or in her chat:
// - "juguemos ajedrez", "play with me": her games screen opens (games.html).
// - "mi historial", "chat history": your chat history (chatlog.html).
// - "mándale a Ana por WhatsApp que ya voy" (1.14.0): she finds Ana in your contacts and opens the chat with the
//   message written; she asks "¿Lo envío?" and only a "sí" taps send (phone-act.js, phone-act-core.js). Other apps,
//   or no name: the app opens and you pick who. Android doesn't let an app send a message for you without you seeing it.
// - "busca zapatos en Amazon", "cómo llego a…" (1.14.0): Maps, Play Store, Wikipedia, Amazon, Instagram, TikTok.
// - "ve atrás", "ve al inicio", "baja", "toca Ajustes", "escribe aquí hola": she uses your phone, if you
//   turned it on in Accessibility (control.js, ControlService.kt).

import { send, call } from './native.js';
import { SPLIT_ASK, MERGE_ASK } from './twin.js';
import { controlAsk, wire as wireControl } from './control.js';
import { messageAsk, confirmAsk, searchAsk } from './phone-act.js';
import { confirmCall } from './call-confirm.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock
import { receiptAsk } from './receipt.js'; // (1.17.0) «foto del ticket»: what she answers while a receipt waits for your yes
import { expenseAsk } from './expenses.js'; // (1.17.0) «gasté 120 en comida»: her expense book, all on the device
import { placeAsk } from './place.js'; // (1.17.0) «guardé el pasaporte en el cajón», «¿dónde dejé…?»: where things are, on the device only
import { listAsk } from './lists.js'; // (1.17) «agrega leche al súper», «¿qué me falta?»: your lists, on the device and in your account copy
import { calendarAsk } from './calendar.js'; // (1.17.0) «ponme dentista el jueves a las 5», «qué tengo mañana», «planea mi día»: tu agenda, solo en este aparato
import { askedFolder, folderLine } from './folders-core.js'; // (1.17.0) «abre mis descargas / fotos / archivos»
import { lookupAsk } from './lookup.js'; // (1.17.0) «busca en Wikipedia…»: reads the answer
import { askedLookup } from './lookup-core.js'; // (1.18) the offline check before the lookup: «busca en Wikipedia…» needs the net
import { askedOffline, capabilitiesLine, offlineLine, isOffline } from './offline-core.js'; // (1.18) «modo sin internet»: what works with no internet
import { quick } from './utility-core.js'; // (1.17.0) cuentas, conversiones, dado y moneda al momento
import { slowAsk } from './slow.js'; // (1.17.0) «¿por qué va lenta mi compu / mi celular?»
import { docAsk } from './docsum.js'; // (1.17.0) «resume el último PDF que bajé» (PC)
import './selection.js'; // (1.17.0) texto seleccionado en cualquier programa: corregir, traducir, resumir, contestar
import { pilotAsk } from './pilot.js'; // (1.17.0) Pilot: she uses your phone step by step (APK only)
import { linkAsk } from './link.js'; // (1.17.0) «manda esto a mi compu» / «vincula mi compu»: phone ↔ PC over your Wi-Fi
import { parseMessage, searchParse } from './phone-act-core.js';

const GAMES_ASK = /juguemos|jugar (?:algo|contigo|conmigo|ajedrez|buscaminas|cartas|al? (?:21|gato|ajedrez|buscaminas|blackjack|tres en raya|ping ?pong|piedra,? papel))|jugar (?:ping ?pong|piedra,? papel)|juega(?:s)? conmigo|quiero jugar (?:contigo|algo|ajedrez|buscaminas|cartas)|tus juegos|let'?s play|play (?:a game|with me|chess|minesweeper|cards|blackjack|tic.?tac.?toe|ping ?pong|rock,? paper)|your games|jouons|on joue|joue avec moi|jouer aux? (?:échecs|cartes|démineur|morpion)|vamos jogar|bora jogar|joga comigo|jogar (?:xadrez|cartas|campo minado|jogo da velha)|давай (?:сыграем|поиграем)|поиграй со мной|сыграем в/iu;
const HISTORY_ASK = /(?:mi|el|nuestro|tu) historial|historial (?:de|del) chat|chat history|our (?:chat|history)|historique|hist[oó]rico (?:do|de) chat|meu hist[oó]rico|история (?:чата|переписки)/iu;

const T = {
  es: { games: '¡Va! Elige el juego.', history: 'Aquí está todo lo que hemos hablado.', anyone: '' },
  en: { games: 'Okay! Pick a game.', history: 'Here’s everything we’ve talked about.', anyone: '' },
  fr: { games: 'D’accord ! Choisis un jeu.', history: 'Voilà tout ce qu’on s’est dit.', anyone: '' },
  pt: { games: 'Bora! Escolhe o jogo.', history: 'Aqui está tudo o que a gente conversou.', anyone: '' },
  ru: { games: 'Давай! Выбирай игру.', history: 'Вот всё, о чём мы говорили.', anyone: '' },
  vi: { games: 'Được thôi! Chọn một trò đi.', history: 'Đây là mọi thứ chúng ta đã nói.', anyone: '' },
  ja: { games: 'いいよ！ゲームを選んで。', history: 'これが今まで話したこと全部だよ。', anyone: '' },
  de: { games: 'Okay! Such dir ein Spiel aus.', history: 'Hier ist alles, worüber wir geredet haben.', anyone: '' },
  it: { games: 'Va bene! Scegli un gioco.', history: 'Ecco tutto quello che ci siamo detti.', anyone: '' },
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

/** What she does for this, or null: { line, face }. The changes it makes are recorded for «deshacer» (undo.js). */
export function extraAsk(text, lang) {
  const u = window.dev?.undo;
  if (!u) return extraAskInner(text, lang);
  let token = null;
  try { token = u.begin(); } catch { token = null; }
  const did = extraAskInner(text, lang);
  if (!did) return did;
  const close = () => { try { u.end(token); } catch { /* an undo that can't be kept: the answer stands */ } };
  if (typeof did.later?.then === 'function') {
    did.later = did.later.then((r) => { close(); return r; }, (e) => { close(); throw e; });
  } else close();
  return did;
}

function extraAskInner(text, lang) {
  const t = T[lang] || T.en;
  const said = String(text || '').trim();
  if (!said) return null;
  // (1.14.0) "sí" / "no" to "¿Lo envío?" (phone-act.js): first, so a yes is never read as anything else
  const confirmed = pilotAsk(said, lang) || confirmCall(said, lang) || confirmAsk(said, lang);
  if (confirmed) return confirmed;
  // (1.18) «querido diario» waits for the next thing you say (journal.js): first, so that sentence is never read as a command
  const diaryWait = window.dev?.journal?.pendingAsk(said);
  if (diaryWait) return diaryWait;
  // (1.18) before the agenda, which also reads a bare «borra»: «hazme un widget con la hora en rosa», «ponlo en mi pantalla», «sí» to that: your own widgets (widgets.js; the caller waits for `later`)
  const widget = window.dev?.widgets?.ask(said);
  if (widget) return widget;
  // (1.18) «¿qué puedes hacer sin internet?», «modo sin internet»: what works with no internet, and what needs it (offline-core.js)
  if (askedOffline(said)) return { line: capabilitiesLine(lang, isOffline()), face: 'smug' };
  // (1.17.0) «contesta ese correo»: your «sí» / «no» / «más corto» / «cámbialo: …» after her draft (mail-reply.js); null otherwise
  const replied = window.dev?.mailReply?.answer(said);
  if (replied) return replied;
  // (1.17.0) «dicta un mensaje» / «dicta: …»: she writes it well (dictate.js); what you dictate is never a command nor her memory
  const dictated = window.dev?.dictate?.ask(said);
  if (dictated) return dictated;
  const noted = window.dev?.meeting?.ask(said); // (1.18) «toma notas de la clase»
  if (noted) return noted;
  // (1.17.0) a receipt photo waits for your «sí», or a fix («son 115», «es de comida», «fue ayer»), or you ask how to send one
  const receipt = receiptAsk(said, lang);
  if (receipt) return receipt;
  // (1.17.0 «Deshacer») the bare «deshacer» / «undo»: takes back the last thing she saved (undo.js), before the modules that save
  const undone = window.dev?.undo?.ask(said);
  if (undone) return undone;
  // (1.17.0) «Netflix cobra 199 cada mes el día 5», «qué pagos fijos tengo»: fixed payments (bills.js), before the expenses: they answer only what is theirs
  const fixed = window.dev?.bills?.ask(said);
  if (fixed) return fixed;
  // (1.18) «quiero juntar 3000 para marzo», «la garantía de la lavadora vence el…», «¿qué suscripciones tengo?», «ahorré 200» (care.js): on the device only
  const cared = window.dev?.care?.ask(said);
  if (cared) return cared;
  // (1.17.0) «gasté 120 en comida», «¿cuánto llevo este mes?», «pon mi límite en 3000»: understood here, never sent to an AI
  const spent = expenseAsk(said, lang);
  if (spent) return spent;
  // (1.17.0) tu agenda: «ponme dentista el jueves a las 5», «muévelo al viernes», «cancela…», «¿estoy libre…?», «planea mi día»
  // (calendar.js; el mismo archivo en la PC). Va antes que las rutinas; la casa, la hora y la linterna se preguntan antes (listen.js)
  const agenda = calendarAsk(said, lang);
  if (agenda) return agenda;
  // (1.18) «prepárame para mañana»: she gathers your day, proposes the steps and waits for your «sí» (errand.js); its yes/no is read
  // before the routines (below), so «sí» is never taken by them
  // (1.18) «Capri, practiquemos inglés»: a practice session (practice.js); its lines are shown by listen.js (quiet)
  const practiced = window.dev?.practice?.ask(said);
  if (practiced) return practiced;
  // (1.18) «hazme tarjetas de mis apuntes», «ensayemos mi exposición», «entrevista de práctica», «divide mi proyecto…» (school.js; quiet)
  const schooled = window.dev?.school?.ask(said);
  if (schooled) return schooled;
  const errand = window.dev?.errands?.ask(said);
  if (errand) return errand;
  // (1.17.0) "guardé el pasaporte en el cajón", "¿dónde dejé el pasaporte?": where things are (place.js), before her memory's "recuerda que…" (memory.js)
  const placed = placeAsk(said, lang);
  if (placed) return placed;
  // (1.17) your lists by voice: «agrega leche al súper», «¿qué me falta?», «ya compré la leche» (lists.js)
  const listed = listAsk(said, lang);
  if (listed) return listed;
  // (1.17.0) «manda esto a mi compu», «vincula mi compu» and the 24-letter code it shows: the link to your other device (link.js)
  const linked = linkAsk(said, lang);
  if (linked) return linked;
  const words = said.split(/\s+/).length;
  // (1.17.0) «cuánto es el 15% de 340», «convierte 10 millas a km», «tira un dado»: answered here, never by her AI
  const folder = askedFolder(said);
  if (folder) {
    call('pc:do', { action: 'folder', name: folder })
      .then((r) => { if (!r) window.dev?.panel?.say({ kind: 'info', face: 'aside', line: folderLine(lang, false), hold: 6000 }); })
      .catch(() => window.dev?.panel?.say({ kind: 'info', face: 'aside', line: folderLine(lang, false), hold: 6000 }));
    return { line: folderLine(lang, true), face: 'smug' };
  }
  // (1.18) offline: the lookup needs the net, so she says so (and what she can do) instead of trying
  if (isOffline() && askedLookup(said)) return { line: offlineLine(lang, 'web'), face: 'aside' };
  const looked = lookupAsk(said, lang);
  if (looked) return looked;
  const fast = quick(said, lang);
  if (fast) return { line: fast.line, face: 'smug' };
  const slow = slowAsk(said, lang);
  if (slow) return slow;
  const doc = docAsk(said, lang);
  if (doc) return doc;
  // (1.18.0, Emma: «automatizaciones con tu voz») «cuando conecte los audífonos, pon mi música»: a rule (automations.js), before routines
  if (words <= 40) {
    const auto = window.dev?.automations?.ask(said);
    if (auto) return auto;
  }
  // (1.17.0) your own routines by name: "crea la rutina modo estudio: …", "modo estudio", "mis rutinas", "para" (routines.js)
  if (words <= 40) {
    const routine = window.dev?.routines?.ask(said);
    if (routine) return routine;
  }
  // (1.18) medicines first («tomé mi pastilla con agua» is a medicine, not the water habit), then «a qué hora salgo» and active breaks
  if (words <= 30) {
    const care = window.dev?.meds?.ask(said) || window.dev?.breaks?.ask(said) || window.dev?.leave?.ask(said);
    if (care) return care;
  }
  // (1.17.0) «tomé un vaso de agua», «hice ejercicio», «mis hábitos», «deshaz el hábito»: your habits and streaks (habits.js, private)
  if (words <= 30) {
    const habit = window.dev?.habits?.ask(said);
    if (habit) return habit;
  }
  // (1.18) «querido diario, hoy…», «mi diario», «hoy me siento bien», «respiremos», «cuéntame un cuento para dormir» (journal.js, mood.js, breathe.js, stories.js; all private)
  if (words <= 40) {
    const care = window.dev?.mood?.ask(said) || window.dev?.journal?.ask(said) || window.dev?.breathe?.ask(said) || window.dev?.stories?.ask(said);
    if (care) return care;
  }
  // (1.18) «cocinemos tacos», «¿qué cocino?», and the cooking words while she cooks with you (cook.js; the caller waits for `later`)
  if (words <= 40) {
    const cooked = window.dev?.cook?.ask(said);
    if (cooked) return cooked;
  }
  // (1.18) «guarda este momento», «apunta una fecha especial», «mi álbum», «¿cuándo es nuestro aniversario?» (moments.js, private)
  if (words <= 30) {
    const moment = window.dev?.moments?.ask(said);
    if (moment) return moment;
  }
  // (1.18) «muéstrame tu cuarto», «¿qué me falta por desbloquear?», «vístete según el clima» (room.js)
  if (words <= 18) {
    const roomAsk = window.dev?.room?.ask(said);
    if (roomAsk) return roomAsk;
  }
  // (1.18) a friend's code («CAPRI-AMIGOS-…») pasted in the chat, or «abre mis amigos / los retos»: the Amigos screen (friends.js, private)
  if (words <= 40) {
    const friend = window.dev?.friends?.ask(said);
    if (friend) return friend;
  }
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
  // (zen) "Capri, modo zen", "modo concentración", "focus mode", "apaga el modo zen": her focus mode (zen.js, Zen.kt)
  if (words <= 14) {
    const zen = window.dev?.zen?.ask(said);
    if (zen) return zen;
  }
  // (1.12.0) "estoy leyendo Dune", "voy en la página 120", "modo lectura" (reading.js)
  if (words <= 16) {
    const read = window.dev?.reading?.ask(said, lang);
    if (read) return read;
  }
  // (1.17.0) "¿qué me perdí?": the notices that came while you were away, summed up (missed.js; the caller waits for `later`)
  if (words <= 12) {
    const missed = window.dev?.missed?.ask(said);
    if (missed) return missed;
  }
  // (1.18) "avísame solo si escribe mi mamá", "quiénes son mis personas importantes": the people whose messages she announces (vip.js; the caller waits for `later`)
  if (words <= 16) {
    const vip = window.dev?.vip?.ask(said);
    if (vip) return vip;
  }
  // (1.18) "dame ideas para un video de Minecraft", "hazme un guion de 1 minuto", "mi canal es de…": ideas for your videos in your style (creator.js; the caller waits for `later`)
  if (words <= 70) {
    const creator = window.dev?.creator?.ask(said);
    if (creator) return creator;
  }
  // (1.18) "ponle subtítulos a un video": you pick it, she listens to its sound and saves .srt and .vtt (subtitles.js)
  if (words <= 16) {
    const subs = window.dev?.subtitles?.ask(said);
    if (subs) return subs;
  }
  // (1.18) "resumen de mi partida", "¿cuánto jugué esta semana?", "¿puedes ver mis FPS?": her gamer-mode recap (gamesession.js)
  if (words <= 14) {
    const played = window.dev?.gameSession?.ask(said);
    if (played) return played;
  }
  // (1.18) "¿qué paquetes me llegan?": the shipping notices kept on the phone, as a status list (parcels.js; the caller waits for `later`)
  if (words <= 12) {
    const parcels = window.dev?.parcels?.ask(said);
    if (parcels) return parcels;
  }
  // (1.17.0) "contesta ese correo", "responde al correo de Ana que sí": she drafts it and leaves it in your mail app (mail-reply.js; the caller waits for `later`)
  if (words <= 14) {
    const mailAsk = window.dev?.mailReply?.ask(said);
    if (mailAsk) return mailAsk;
  }
  // (1.10.0) "ve atrás", "baja", "toca Ajustes", "escribe aquí hola": she uses your phone (control.js)
  const acted = controlAsk(said, lang);
  if (acted) return acted;
  // (1.14.0) "busca zapatos en Amazon", "cómo llego a…": the phone's own search engines (phone-act.js)
  // (1.18) offline: opening a search engine needs the net; searchParse is the same pure parser searchAsk uses
  if (isOffline() && searchParse(said)) return { line: offlineLine(lang, 'web'), face: 'aside' };
  const searched = searchAsk(said, lang);
  if (searched) return searched;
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
  // (1.10.0, 1.14.0) "mándale a Ana por WhatsApp que ya voy" (phone-act.js: contacts, the draft, "¿Lo envío?")
  const msg = parseMessage(said);
  if (msg) return messageAsk(msg, lang);
  return null;
}

// her chat: these happen here, not as a question to her AI (which would pretend it sent it)
export function chatAsks({ lang }) {
  wireControl();
  const chat = window.dev?.chat;
  if (!chat) return;
  const ask = chat.send.bind(chat);
  // (1.17) locked: tapping «Hablar» says so instead of opening her chat and its history; what is typed or said to it waits too
  const start = chat.start?.bind(chat);
  if (start) chat.start = function (...a) {
    const held = lockedLine();
    if (!held) return start(...a);
    this.panel?.say?.({ kind: 'info', face: 'aside', line: held, quote: '', hold: 6000 });
    return undefined;
  };
  chat.send = async function (text, ...rest) {
    const held = lockedLine();
    if (held) {
      this.panel.chatTurn?.({ quote: text, face: 'aside' });
      this.panel.stream(held, { done: true });
      this.panel.setFace('aside');
      return undefined;
    }
    if (this.turn || !this.open || this.agent) return ask(text, ...rest);
    const did = extraAsk(text, lang());
    if (!did) return ask(text, ...rest);
    if (did.later) { did.line = await did.later; delete did.later; did.private = true; } // «¿qué me perdí?»: what your notices said stays out of her AI's context and the account copy
    if (did.private) { // (1.17.0) expenses: shown here and kept in this device's history only; never her AI's context nor the account copy
      this.panel.chatTurn?.({ quote: text, face: did.face });
      this.panel.stream(did.line, { done: true });
      const offer = window.dev?.undo?.takeFresh(); // (1.17 «Deshacer») the button for what was just saved, for 4 s
      if (offer) this.panel.setActions(offer.actions, offer.onAction);
      this.panel.setFace(did.face);
      send('chatlog:add', { q: text, a: did.line, at: Date.now(), c: window.capriConv, p: true });
      return undefined;
    }
    this.history.push({ role: 'user', content: text });
    this.panel.chatTurn?.({ quote: text, face: did.face });
    this.panel.stream(did.line, { done: true });
    const offer = window.dev?.undo?.takeFresh(); // (1.17 «Deshacer») the button for what was just saved, for 4 s
    if (offer) this.panel.setActions(offer.actions, offer.onAction);
    this.panel.setFace(did.face);
    this.remember({ role: 'assistant', content: did.line });
    return undefined;
  };
}
