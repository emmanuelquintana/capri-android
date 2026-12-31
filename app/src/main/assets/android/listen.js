// "Capri, …": what you say to her out loud (Ears.kt hears it, only while you turned it on in the
// app's Settings and the screen is on). The phone's own quick things first (the time, the date,
// the flashlight, hide, come back, her chat), then whatever her chat already does when you type it
// (music, volume, an app, a timer, a reminder, the battery…), and anything else is a question for
// her AI. She shows her answer in her panel and says it out loud.

import { asksScam, arm, ARM_LINE } from './scam-core.js'; // (1.18)
import { extraAsk } from './asks.js';
import { lockedLine } from './lock.js'; // (1.17) the app lock: what hands something of yours over waits for it
import { ZEN_ASK } from './zen.js'; // (1.17.0) routines: «modo zen» as a step
import { PICK_ASK } from '../capri/src/renderer/js/music-choice.js';
import { NEWS_ASK, newsLine } from './news.js';
import { holdCall, confirmCallsOn } from './call-confirm.js'; // (1.17.0) «¿Llamo a mamá?»: she asks before dialing
import { SELF_ASK, TEST_ASK, selfAsk } from './selfcheck.js'; // (1.17.0) «revísate»: her mic, ears, permissions, internet and AI, with a fix on your «sí»
import { BRIEF_ASK, briefLine } from './briefing.js'; // (1.17.0) «mi resumen del día»: greeting, date, weather and two headlines
import { parse as parseAgenda } from './calendar-core.js'; // (1.17.0) «ponme dentista el jueves a las 5», «qué tengo mañana»: tu agenda (calendar.js)
import { ERRAND_ASK } from './errand-core.js'; // (1.18) «prepárame para mañana»: a whole errand (errand.js)
import { PRACTICE_ASK } from './practice-core.js'; // (1.18) «practiquemos inglés»: a practice session (practice.js)
import { SCHOOL_ASK } from './school-core.js'; // (1.18) tarjetas, ensayos, entrevista, proyectos (school.js)
import { tidy, repair } from '../capri/src/renderer/js/speech-clean.js'; // (1.14.0) politeness and spelled-out names, said plainly
import { snap } from '../capri/src/renderer/js/command-snap.js'; // (1.14.0) a badly written command, brought to the one it was
import { parseCall, decide } from './call-core.js';
import { askedPhone, phoneLine, splitPhoneChain } from './phone-orders-core.js'; // (1.16.0) the phone's instant orders, no AI (volume, battery, clipboard, settings)
import { sizeResult, sizeLine } from './size-order-core.js'; // (1.17) «hazte más grande»: her own size, set by the same setConfig Settings uses
import { parseClock, timeLabel, durationLabel } from './clock-core.js'; // (1.14.0) alarms and timers // (1.14.0) "llama a mamá": who, out of your contacts
import { weatherLine, setCity } from './weather.js'; // (1.14.0) the weather, said (Open-Meteo)
import { offlineGate } from './offline-core.js'; // (1.18) «modo sin internet»: said out loud when there is no internet and no local AI
// (1.12.0) answering a chat from its notification, without opening the app
const REPLY_ASK = /^(?:resp[oó]nde(?:le)?|contesta(?:le)?|reply|answer|r[ée]ponds|responda|responde|ответь|trả lời|返信して|antworte|rispondi)\s+(?:a |à |to |para |an |ae? )?(.{1,40}?)\s*(?:que |that |qu['’]|:|,)\s*(.+)$/iu;
const REPLIED = {
  es: { ok: 'Listo, le contesté a {who}.', no: 'No encontré ese chat en tus notificaciones. Necesito que su mensaje siga ahí (y el acceso a notificaciones).' },
  en: { ok: 'Done, I replied to {who}.', no: 'I couldn’t find that chat in your notifications. Its message has to still be there (and I need notification access).' },
  fr: { ok: 'C’est fait, j’ai répondu à {who}.', no: 'Je n’ai pas trouvé ce chat dans tes notifications. Son message doit encore y être.' },
  pt: { ok: 'Pronto, respondi {who}.', no: 'Não achei essa conversa nas notificações. A mensagem precisa ainda estar lá.' },
  ru: { ok: 'Готово, ответила {who}.', no: 'Не нашла этот чат в уведомлениях. Его сообщение должно быть ещё там.' },
  vi: { ok: 'Xong, mình đã trả lời {who}.', no: 'Mình không thấy cuộc trò chuyện đó trong thông báo. Tin nhắn phải còn ở đó.' },
  ja: { ok: '{who}に返信したよ。', no: '通知にそのチャットが見つからない。メッセージが通知に残っている必要があるよ。' },
  de: { ok: 'Erledigt, ich hab {who} geantwortet.', no: 'Ich finde den Chat nicht in deinen Benachrichtigungen. Die Nachricht muss noch da sein.' },
  it: { ok: 'Fatto, ho risposto a {who}.', no: 'Non trovo quella chat nelle notifiche. Il messaggio deve essere ancora lì.' },
};
// (1.12.0) a song playing near you
// (1.13.0, community: "que escuche el audio de los videos") "escucha este video": she hears what's playing on the phone
const VIDEO_ASK = /(?:escucha|oye|qu[ée] (?:dice|dicen)(?: en)?) (?:este|ese|el) v[ií]deo|listen to (?:this|that|the) video|what(?:'s| is| are) (?:they|he|she) saying in (?:this|that|the) video|[ée]coute (?:cette|la) vid[ée]o|(?:escuta|ouve) (?:esse|este|o) v[ií]deo|послушай (?:это )?видео|nghe (?:video|clip) (?:này|đó)|この動画(?:を)?(?:聞いて|聴いて)|h[öo]r (?:dir )?(?:das|dieses) video an|ascolta (?:questo|il) video|de qu[ée] trata (?:este|ese|el) v[ií]deo|qu[ée] dicen en (?:este|ese|el) v[ií]deo|entiende (?:este|ese|el) v[ií]deo|traduce lo que dicen en (?:este|ese|el) v[ií]deo|qu[ée] dice el v[ií]deo|what(?:'s| is) (?:this|that|the) video about|what do they say in (?:this|that|the) video|understand (?:this|that|the) video|translate what they say|de quoi parle (?:cette|la|ce) vid[ée]o|comprends (?:cette|la|ce) vid[ée]o|traduis ce qu['’]ils disent|sobre o que (?:é|trata) (?:esse|este|o) v[ií]deo|o que (?:eles|elas) dizem (?:no|nesse|neste) v[ií]deo|entende (?:esse|este|o) v[ií]deo|traduz o que (?:eles|elas) (?:dizem|falam)|о чём (?:это )?видео|что (?:говорят|говорит) в (?:этом )?видео|пойми (?:это )?видео|переведи, что (?:говорят|говорит)|video (?:này|đó) (?:nói|kể) (?:về )?gì|(?:họ|người ta) nói gì trong (?:video|clip) (?:này|đó)|hiểu (?:video|clip) (?:này|đó)|dịch (?:những gì|lời) (?:họ|người ta) nói|この動画(?:は|の)?何の話|この動画(?:を)?(?:わかって|理解して|分かって)|言っていること(?:を)?(?:訳して|翻訳して)|worum geht (?:es )?in (?:diesem|dem) Video|was sagen sie in (?:diesem|dem) Video|versteh(?:e)? (?:dieses|das) Video|übersetz(?:e)? was sie sagen|di cosa parla (?:questo|il) video|cosa dicono in (?:questo|il) video|capisci (?:questo|il) video|traduci quello che dicono/iu;
// (1.13.0, community: "Capri, canta") a few little songs of her own, for cheering you up (original lines, no one's lyrics)
// (1.13.0, Emma: "más control del teléfono") the ringer by voice: vibrate or normal sound (Android lets any app do these two)
const RINGER_VIBRATE = /(?:pon(?:te|lo)?|activa|cambia) (?:el (?:tel[ée]fono|celular|m[oó]vil) )?(?:en |a )?(?:modo )?vibraci[oó]n|(?:put|set|switch) (?:the |my )?(?:phone )?(?:to |on )?vibrate|mets? (?:le t[ée]l[ée]phone )?en (?:mode )?vibreur|(?:p[oô]e|coloca) (?:o celular )?(?:no |em )?(?:modo )?vibra[cç][aã]o|поставь на вибрацию|chuyển sang rung|バイブにして|auf vibration|in vibrazione/iu;
const RINGER_NORMAL = /(?:quita(?:r)? la vibraci[oó]n|sonido normal|activa el sonido|pon(?:te)? (?:el )?sonido)|(?:ring|sound) (?:back )?on|turn (?:the )?sound on|son normal|remets? le son|som normal|включи звук|bật chuông|音を戻して|ton an|suoneria normale/iu;
const RINGER_SAY = {
  es: ['Listo, en vibración.', 'Sonido normal otra vez.', 'No pude cambiarlo.'], en: ['Done, on vibrate.', 'Normal sound again.', 'I couldn’t change it.'],
  fr: ['Voilà, en vibreur.', 'Son normal de nouveau.', 'Je n’ai pas pu le changer.'], pt: ['Pronto, em vibração.', 'Som normal de novo.', 'Não consegui mudar.'],
  ru: ['Готово, вибрация.', 'Звук снова включён.', 'Не получилось.'], vi: ['Xong, chế độ rung.', 'Đã bật chuông lại.', 'Mình không đổi được.'],
  ja: ['バイブにしたよ。', '音を戻したよ。', '変えられなかった。'], de: ['Erledigt, Vibration.', 'Wieder normaler Ton.', 'Das ging nicht.'], it: ['Fatto, in vibrazione.', 'Suoneria normale di nuovo.', 'Non ci sono riuscita.'],
};
const SING_ASK = /(?:^|[^\p{L}])(?:c[aá]ntame(?: algo)?|canta(?:me)?(?: algo)?|puedes cantar|sing(?: me)?(?: something| a song)?|chante(?:-moi)?(?: quelque chose)?|canta(?: pra mim| algo)?|спой(?:\s+мне)?(?: что-нибудь)?|hát đi|hát cho mình nghe|歌って|sing(?:e)?(?: mir)? (?:was|etwas|ein lied)|canta(?:mi)?(?: qualcosa)?)(?![\p{L}])/iu;
const SING = {
  es: ['♪ La, la, la… Night City duerme y yo despierta, tú y yo, choom, la noche es nuestra ♪', '♪ Una estrella en el neón, un abrazo de ciudad, si hoy te pesa el corazón, yo te canto, ya verás ♪', '♪ Tararí, tarará, tu día va a mejorar, un paso, otro más, y sonríes sin pensar ♪'],
  en: ['♪ La, la, la… Night City sleeps and I stay up, you and me, choom, the night is ours ♪', '♪ A star in the neon, a hug from the town, if your heart feels heavy, I’ll sing it down ♪', '♪ Tra-la-la, tra-la-la, your day will get better, one step, then another, and you’ll smile without noticing ♪'],
  fr: ['♪ La, la, la… Night City dort et moi je veille, toi et moi, choom, la nuit est à nous ♪', '♪ Une étoile dans le néon, un câlin de la ville, si ton cœur est lourd, je chante pour lui ♪', '♪ Tra-la-la, tra-la-la, ta journée ira mieux, un pas, un autre pas, et tu souris sans y penser ♪'],
  pt: ['♪ Lá, lá, lá… Night City dorme e eu fico acordada, você e eu, choom, a noite é nossa ♪', '♪ Uma estrela no neon, um abraço da cidade, se o coração pesar, eu canto pra você ♪', '♪ Trá-lá-lá, trá-lá-lá, seu dia vai melhorar, um passo, mais um passo, e você sorri sem notar ♪'],
  ru: ['♪ Ла-ла-ла… Найт-Сити спит, а я не сплю, ты и я, чум, эта ночь наша ♪', '♪ Звезда в неоне, объятия города, если на сердце тяжело — я спою тебе ♪', '♪ Тра-ла-ла, тра-ла-ла, день станет лучше, шаг, ещё шаг, и ты улыбнёшься ♪'],
  vi: ['♪ La, la, la… Night City ngủ rồi, mình thức, bạn và mình, choom, đêm nay là của ta ♪', '♪ Một vì sao trong ánh neon, một cái ôm của thành phố, nếu lòng bạn nặng trĩu, mình hát cho bạn nghe ♪', '♪ Tra-la-la, tra-la-la, ngày của bạn sẽ khá hơn, một bước, thêm một bước, rồi bạn mỉm cười ♪'],
  ja: ['♪ ラ・ラ・ラ… ナイトシティは眠って、私は起きてる。あなたと私、チューム、夜は私たちのもの ♪', '♪ ネオンの星、街の抱擁、心が重い日は、私が歌ってあげる ♪', '♪ トラ・ラ・ラ、今日はきっと良くなる。一歩、また一歩、気づけば笑顔 ♪'],
  de: ['♪ La, la, la… Night City schläft und ich bin wach, du und ich, Choom, die Nacht gehört uns ♪', '♪ Ein Stern im Neon, eine Umarmung der Stadt, wenn dein Herz schwer ist, sing ich es leicht ♪', '♪ Tra-la-la, tra-la-la, dein Tag wird besser, ein Schritt, noch ein Schritt, und du lächelst ohne es zu merken ♪'],
  it: ['♪ La, la, la… Night City dorme e io veglio, io e te, choom, la notte è nostra ♪', '♪ Una stella nel neon, un abbraccio della città, se il cuore pesa, canto io per te ♪', '♪ Tra-la-la, tra-la-la, la tua giornata andrà meglio, un passo, un altro passo, e sorridi senza accorgertene ♪'],
};
const SONG_ASK = /qu[ée] canci[oó]n (?:es|suena)|c[oó]mo se llama (?:esta|la) canci[oó]n|what song is (?:this|that|playing)|name (?:this|that) song|quelle (?:est cette )?chanson|que m[uú]sica [ée] essa|qual [ée] essa m[uú]sica|что (?:это )?за песня|bài (?:hát )?gì đây|この曲(?:は)?何|was ist das für ein (?:lied|song)|welches lied|che canzone [èe]/iu;
import { on, send, call } from './native.js';
import { clean, mood } from '../capri/src/renderer/js/chat.js';

const WORDS = {
  es: {
    yes: ['¿Sí?', 'Dime.', 'Aquí estoy.', '¿Qué se te ofrece, choom?'],
    time: ["Son las {time}.", "Son las {time}, choom.", "Mi reloj dice {time}."],
    date: 'Hoy es {date}.',
    torchOn: 'Linterna encendida.',
    torchOff: 'Linterna apagada.',
    noTorch: 'Este teléfono no me deja usar la linterna.',
    back: 'Aquí estoy.',
    iconOn: 'Me hago ícono. Desde aquí te sigo hablando.',
    iconOff: '¡Ya salí!',
    bye: 'Me escondo. Dime «Capri, ven» y regreso.',
    deaf: 'Dejo de escuchar. Lo vuelves a activar en Ajustes.',
    thinking: '…',
    wait: ['Déjame pensarlo…', 'Ya casi, la IA va lenta ahorita.'],
    failed: 'No pude contestarte ahora.',
    late: "Ya es tarde, ¿no deberías dormir?",
    moves: ["¡Mira esto!", "¡Ahí va!", "Tú pediste show."],
    dance: "¡A bailar!",
    sleepy: "Me echo una siestita. Tócame para despertarme.",
    awake: "¡Ya desperté!",
    play: "Le doy play.",
    weather: "Te abro el clima de hoy.",
    shot: "Para una captura: botón de encendido + bajar volumen a la vez. Yo me quito de en medio.",
    radio: "Android no deja que las apps prendan o apaguen eso solas: te abro el panel, es un toque.",
    settings: "Te abro los ajustes.",
    closet: "Te abro mi vestuario. ¿Qué me pongo?",
    call: "Te abro el teléfono{who}.",
    callTo: 'Llamo a {who}: te abro el teléfono con el número listo.',
    callPerm: 'Para llamar por nombre necesito ver tus contactos. Te pedí el permiso en la app; dilo otra vez cuando lo des.',
    callNone: 'No encontré a «{who}» en tus contactos.',
    callMany: '¿A cuál? Tengo {opts}. Dime el nombre completo.',
    alarmSet: 'Listo, te pongo una alarma a las {time}.',
    timerSet: 'Listo, temporizador de {dur}.',
    cant: "Eso no lo pude hacer en tu teléfono.",
    help: "Puedo decirte la hora, poner música, abrir apps, poner temporizadores y recordatorios, mirar tu pantalla, bailar… La lista completa está en la app, pestaña Comunidad.",
    nameFirst: 'Di mi nombre primero, «Capri, …», y lo hago.', // (1.12.0) a request heard without her name
  },
  en: {
    yes: ['Yes?', 'Go on.', 'Right here.', 'What do you need, choom?'],
    time: ["It's {time}.", "It's {time}, choom.", "My clock says {time}."],
    date: 'Today is {date}.',
    torchOn: 'Flashlight on.',
    torchOff: 'Flashlight off.',
    noTorch: "This phone won't let me use the flashlight.",
    back: 'Right here.',
    iconOn: "I'll be an icon. I'll keep talking from here.",
    iconOff: "I'm out!",
    bye: "I'll hide. Say “Capri, come back” and I'm here.",
    deaf: "I'll stop listening. Turn it back on in Settings.",
    thinking: '…',
    wait: ['Let me think…', 'Almost there, the AI is slow right now.'],
    failed: "I couldn't answer you right now.",
    late: "It's late, shouldn't you sleep?",
    moves: ["Watch this!", "Here goes!", "You asked for a show."],
    dance: "Let's dance!",
    sleepy: "Taking a little nap. Tap me to wake me up.",
    awake: "I'm up!",
    play: "Hitting play.",
    weather: "Opening today's weather.",
    shot: "For a screenshot: power + volume down together. I'll get out of the way.",
    radio: "Android doesn't let apps switch that on their own: here's its panel, one tap.",
    settings: "Opening the settings.",
    closet: "Here's my wardrobe. What should I wear?",
    call: "Opening your phone app{who}.",
    callTo: 'Calling {who}: opening your phone with the number ready.',
    callPerm: 'To call by name I need to see your contacts. I asked for the permission in the app; say it again once you allow it.',
    callNone: 'I couldn’t find “{who}” in your contacts.',
    callMany: 'Which one? I have {opts}. Tell me the full name.',
    alarmSet: 'Done, alarm set for {time}.',
    timerSet: 'Done, timer set for {dur}.',
    cant: "I couldn't do that on your phone.",
    help: "I can tell you the time, play music, open apps, set timers and reminders, look at your screen, dance… The full list is in the app, Community tab.",
    nameFirst: 'Say my name first, “Capri, …”, and I\'ll do it.', // (1.12.0) a request heard without her name
  },
  fr: {
    yes: ['Oui ?', 'Je t’écoute.', 'Je suis là.', 'Qu’est-ce qu’il te faut, choom ?'],
    time: ["Il est {time}.", "Il est {time}, choom.", "Mon horloge dit {time}."],
    date: 'On est {date}.',
    torchOn: 'Lampe allumée.',
    torchOff: 'Lampe éteinte.',
    noTorch: 'Ce téléphone ne me laisse pas utiliser la lampe.',
    back: 'Je suis là.',
    iconOn: 'Je me mets en icône. Je continue à te parler d’ici.',
    iconOff: 'Me revoilà !',
    bye: 'Je me cache. Dis « Capri, reviens » et je reviens.',
    deaf: 'J’arrête d’écouter. Tu le réactives dans Réglages.',
    thinking: '…',
    wait: ['Laisse-moi réfléchir…', 'Presque, l’IA est lente en ce moment.'],
    failed: 'Je n’ai pas pu te répondre là.',
    late: "Il est tard, tu ne devrais pas dormir ?",
    moves: ["Regarde ça !", "C’est parti !", "Tu voulais un show."],
    dance: "On danse !",
    sleepy: "Je fais une petite sieste. Touche-moi pour me réveiller.",
    awake: "Je suis réveillée !",
    play: "J’appuie sur play.",
    weather: "Je t’ouvre la météo du jour.",
    shot: "Pour une capture : bouton marche + volume bas en même temps. Je me pousse.",
    radio: "Android ne laisse pas les applis changer ça toutes seules : voilà son panneau, un toucher suffit.",
    settings: "Je t’ouvre les réglages.",
    closet: "Voilà ma garde-robe. Je mets quoi ?",
    call: "Je t’ouvre le téléphone{who}.",
    callTo: 'J’appelle {who} : j’ouvre le téléphone avec le numéro prêt.',
    callPerm: 'Pour appeler par nom, j’ai besoin de voir tes contacts. Je t’ai demandé l’autorisation dans l’appli ; redis-le une fois accordée.',
    callNone: 'Je n’ai pas trouvé « {who} » dans tes contacts.',
    callMany: 'Lequel ? J’ai {opts}. Dis-moi le nom complet.',
    alarmSet: 'C’est fait, réveil réglé à {time}.',
    timerSet: 'C’est fait, minuteur de {dur}.',
    cant: "Je n’ai pas pu le faire sur ton téléphone.",
    help: "Je peux te dire l’heure, mettre de la musique, ouvrir des applis, lancer des minuteurs et des rappels, regarder ton écran, danser… La liste complète est dans l’appli, onglet Communauté.",
    nameFirst: 'Dis mon nom d’abord, « Capri, … », et je le fais.', // (1.12.0) a request heard without her name
  },
  pt: {
    yes: ['Sim?', 'Fala.', 'Tô aqui.', 'O que você precisa, choom?'],
    time: ["São {time}.", "São {time}, choom.", "Meu relógio diz {time}."],
    date: 'Hoje é {date}.',
    torchOn: 'Lanterna ligada.',
    torchOff: 'Lanterna desligada.',
    noTorch: 'Este celular não me deixa usar a lanterna.',
    back: 'Tô aqui.',
    iconOn: 'Virei ícone. Daqui continuo falando com você.',
    iconOff: 'Saí!',
    bye: 'Vou me esconder. Diz “Capri, volta” e eu volto.',
    deaf: 'Parei de escutar. Liga de novo em Ajustes.',
    thinking: '…',
    wait: ['Deixa eu pensar…', 'Quase lá, a IA tá lenta agora.'],
    failed: 'Não consegui te responder agora.',
    late: "Já tá tarde, não devia dormir?",
    moves: ["Olha isso!", "Lá vai!", "Você pediu show."],
    dance: "Bora dançar!",
    sleepy: "Vou tirar um cochilo. Toca em mim pra me acordar.",
    awake: "Acordei!",
    play: "Dando play.",
    weather: "Abrindo o tempo de hoje.",
    shot: "Pra print: botão de ligar + abaixar volume juntos. Eu saio da frente.",
    radio: "O Android não deixa os apps ligarem ou desligarem isso sozinhos: abri o painel, é só um toque.",
    settings: "Abrindo os ajustes.",
    closet: "Abri meu guarda-roupa. O que eu visto?",
    call: "Abrindo o telefone{who}.",
    callTo: 'Ligando para {who}: abro o telefone com o número pronto.',
    callPerm: 'Para ligar pelo nome preciso ver seus contatos. Pedi a permissão no app; diga de novo quando liberar.',
    callNone: 'Não achei «{who}» nos seus contatos.',
    callMany: 'Qual deles? Tenho {opts}. Me diga o nome completo.',
    alarmSet: 'Pronto, alarme para as {time}.',
    timerSet: 'Pronto, temporizador de {dur}.',
    cant: "Não consegui fazer isso no seu celular.",
    help: "Posso dizer as horas, tocar música, abrir apps, pôr timers e lembretes, olhar sua tela, dançar… A lista completa está no app, aba Comunidade.",
    nameFirst: 'Diz meu nome primeiro, “Capri, …”, e eu faço.', // (1.12.0) a request heard without her name
  },
  ru: {
    yes: ['Да?', 'Слушаю.', 'Я здесь.', 'Что нужно, чум?'],
    time: ["Сейчас {time}.", "Сейчас {time}, чум.", "Мои часы говорят {time}."],
    date: 'Сегодня {date}.',
    torchOn: 'Фонарик включён.',
    torchOff: 'Фонарик выключен.',
    noTorch: 'Этот телефон не даёт мне включить фонарик.',
    back: 'Я здесь.',
    iconOn: 'Становлюсь иконкой. Отсюда тоже буду с тобой говорить.',
    iconOff: 'Я вернулась!',
    bye: 'Прячусь. Скажи «Капри, вернись», и я вернусь.',
    deaf: 'Перестаю слушать. Включить снова можно в Настройках.',
    thinking: '…',
    wait: ['Дай подумать…', 'Почти всё, ИИ сейчас медленный.'],
    failed: 'Не смогла ответить сейчас.',
    late: "Уже поздно, тебе не пора спать?",
    moves: ["Смотри!", "Поехали!", "Ты хотел шоу."],
    dance: "Танцуем!",
    sleepy: "Немного вздремну. Коснись, чтобы разбудить.",
    awake: "Я проснулась!",
    play: "Включаю.",
    weather: "Открываю погоду на сегодня.",
    shot: "Для скриншота: кнопка питания + громкость вниз вместе. Я отойду.",
    radio: "Android не даёт приложениям переключать это самим: открыла панель, одно касание.",
    settings: "Открываю настройки.",
    closet: "Открываю гардероб. Что мне надеть?",
    call: "Открываю звонилку{who}.",
    callTo: 'Звоню: {who}. Открываю звонилку с готовым номером.',
    callPerm: 'Чтобы звонить по имени, мне нужны твои контакты. Я запросила разрешение в приложении; скажи ещё раз, когда разрешишь.',
    callNone: 'Не нашла «{who}» в контактах.',
    callMany: 'Кого именно? Есть {opts}. Назови полное имя.',
    alarmSet: 'Готово, будильник на {time}.',
    timerSet: 'Готово, таймер на {dur}.',
    cant: "Не получилось сделать это на телефоне.",
    help: "Могу сказать время, включить музыку, открыть приложения, поставить таймер и напоминание, посмотреть на экран, потанцевать… Полный список в приложении, вкладка «Сообщество».",
    nameFirst: 'Сначала скажи моё имя: «Капри, …», и я сделаю.', // (1.12.0) a request heard without her name
  },
  vi: {
    yes: ['Gì vậy?', 'Nói đi.', 'Mình đây.', 'Bạn cần gì, choom?'],
    time: ['Bây giờ là {time}.', 'Bây giờ là {time}, choom.', 'Đồng hồ của mình chỉ {time}.'],
    date: 'Hôm nay là {date}.',
    torchOn: 'Đã bật đèn pin.',
    torchOff: 'Đã tắt đèn pin.',
    noTorch: 'Điện thoại này không cho mình dùng đèn pin.',
    back: 'Mình đây.',
    iconOn: 'Mình sẽ thành biểu tượng. Mình vẫn nói từ đây.',
    iconOff: 'Mình ra rồi!',
    bye: 'Mình trốn đây. Nói “Capri, quay lại” là mình xuất hiện.',
    deaf: 'Mình ngừng nghe. Bật lại trong Cài đặt nhé.',
    thinking: '…',
    wait: ['Để mình nghĩ…', 'Sắp xong rồi, AI đang chậm một chút.'],
    failed: 'Giờ mình không trả lời bạn được.',
    late: 'Muộn rồi, bạn không ngủ à?',
    moves: ['Xem nè!', 'Bắt đầu nhé!', 'Bạn muốn xem biểu diễn mà.'],
    dance: 'Nhảy thôi!',
    sleepy: 'Mình chợp mắt chút. Chạm để đánh thức mình.',
    awake: 'Mình dậy rồi!',
    play: 'Phát nhạc nhé.',
    weather: 'Mở thời tiết hôm nay.',
    shot: 'Để chụp màn hình: bấm nút nguồn + giảm âm lượng cùng lúc. Mình tránh sang bên.',
    radio: 'Android không cho ứng dụng tự bật cái đó: đây là bảng điều khiển, một chạm thôi.',
    settings: 'Mở cài đặt.',
    closet: 'Đây là tủ đồ của mình. Mình nên mặc gì?',
    call: 'Mở ứng dụng điện thoại{who}.',
    callTo: 'Gọi {who}: mình mở điện thoại với số đã nhập sẵn.',
    callPerm: 'Để gọi theo tên, mình cần xem danh bạ. Mình đã xin quyền trong ứng dụng; bạn nói lại sau khi cho phép nhé.',
    callNone: 'Mình không thấy «{who}» trong danh bạ.',
    callMany: 'Người nào? Mình có {opts}. Bạn nói tên đầy đủ nhé.',
    alarmSet: 'Xong, đã đặt báo thức lúc {time}.',
    timerSet: 'Xong, đã đặt hẹn giờ {dur}.',
    cant: 'Mình không làm được việc đó trên điện thoại của bạn.',
    help: 'Mình có thể nói giờ, phát nhạc, mở ứng dụng, đặt hẹn giờ và nhắc nhở, nhìn màn hình, nhảy… Danh sách đầy đủ ở trong ứng dụng, tab Cộng đồng.',
    nameFirst: 'Gọi tên mình trước, “Capri, …”, rồi mình làm ngay.', // (1.12.0) a request heard without her name
  },
  ja: {
    yes: ['なに？', 'どうぞ。', 'ここだよ。', '何が必要、チューム？'],
    time: ['今は{time}だよ。', '{time}だよ、チューム。', 'わたしの時計では{time}。'],
    date: '今日は{date}だよ。',
    torchOn: 'ライトをつけたよ。',
    torchOff: 'ライトを消したよ。',
    noTorch: 'このスマホはライトを使わせてくれないの。',
    back: 'ここだよ。',
    iconOn: 'アイコンになるね。ここから話し続けるよ。',
    iconOff: '出てきたよ！',
    bye: '隠れるね。「カプリ、戻ってきて」って言えば出てくるよ。',
    deaf: '聞くのをやめるね。設定でまたオンにしてね。',
    thinking: '…',
    wait: ['考えさせて…', 'もうすぐだよ、今AIが遅いの。'],
    failed: '今は答えられなかった。',
    late: 'もう遅いよ、寝なくていいの？',
    moves: ['見てて！', 'いくよ！', 'ショーをご所望ね。'],
    dance: '踊ろう！',
    sleepy: 'ちょっとお昼寝。タップで起こしてね。',
    awake: '起きたよ！',
    play: '再生するね。',
    weather: '今日の天気を開くね。',
    shot: 'スクショは電源＋音量下を同時押し。わたしはどいておくね。',
    radio: 'Androidはアプリが勝手にそれをオンにできないの。パネルを出すから、ワンタップでどうぞ。',
    settings: '設定を開くね。',
    closet: 'わたしのワードローブだよ。何を着ようか？',
    call: '電話アプリを開くね{who}。',
    callTo: '{who}に電話するね。番号を入れて電話アプリを開くよ。',
    callPerm: '名前で電話するには連絡先が必要。アプリで許可をお願いしたから、許可したらもう一度言ってね。',
    callNone: '連絡先に「{who}」は見つからなかったよ。',
    callMany: 'どの人？{opts}がいるよ。フルネームで言ってね。',
    alarmSet: '了解、{time}にアラームをセットしたよ。',
    timerSet: '了解、{dur}のタイマーをセットしたよ。',
    cant: 'あなたのスマホではそれができなかった。',
    help: '時間を教えたり、音楽をかけたり、アプリを開いたり、タイマーやリマインダーをセットしたり、画面を見たり、踊ったりできるよ…全部のリストはアプリの「コミュニティ」タブにあるよ。',
    nameFirst: '先にわたしの名前を呼んで。「カプリ、…」ってね。そしたらやるよ。', // (1.12.0) a request heard without her name
  },
  de: {
    yes: ['Ja?', 'Sag schon.', 'Bin hier.', 'Was brauchst du, Choom?'],
    time: ['Es ist {time}.', 'Es ist {time}, Choom.', 'Meine Uhr sagt {time}.'],
    date: 'Heute ist {date}.',
    torchOn: 'Taschenlampe an.',
    torchOff: 'Taschenlampe aus.',
    noTorch: 'Dieses Handy lässt mich die Taschenlampe nicht benutzen.',
    back: 'Bin hier.',
    iconOn: 'Ich werde ein Icon. Ich rede von hier aus weiter.',
    iconOff: 'Ich bin raus!',
    bye: 'Ich versteck mich. Sag „Capri, komm zurück“ und ich bin da.',
    deaf: 'Ich hör nicht mehr zu. Schalt es in den Einstellungen wieder ein.',
    thinking: '…',
    wait: ['Lass mich nachdenken…', 'Gleich, die KI ist gerade langsam.'],
    failed: 'Ich konnte dir gerade nicht antworten.',
    late: 'Es ist spät, solltest du nicht schlafen?',
    moves: ['Schau her!', 'Los geht’s!', 'Du wolltest eine Show.'],
    dance: 'Lass uns tanzen!',
    sleepy: 'Ich mach ein Nickerchen. Tipp mich an, um mich zu wecken.',
    awake: 'Ich bin wach!',
    play: 'Ich drück auf Play.',
    weather: 'Ich öffne das Wetter für heute.',
    shot: 'Für einen Screenshot: Ein/Aus + Leiser gleichzeitig. Ich geh aus dem Weg.',
    radio: 'Android lässt Apps das nicht selbst einschalten: Hier ist das Panel, ein Tipp.',
    settings: 'Ich öffne die Einstellungen.',
    closet: 'Hier ist mein Kleiderschrank. Was soll ich anziehen?',
    call: 'Ich öffne deine Telefon-App{who}.',
    callTo: 'Ich rufe {who} an: Ich öffne das Telefon mit fertiger Nummer.',
    callPerm: 'Um nach Namen anzurufen, muss ich deine Kontakte sehen. Ich habe die Berechtigung in der App angefragt; sag es nochmal, sobald du sie erteilt hast.',
    callNone: 'Ich habe „{who}“ in deinen Kontakten nicht gefunden.',
    callMany: 'Welche? Ich habe {opts}. Sag mir den vollen Namen.',
    alarmSet: 'Erledigt, Wecker auf {time} gestellt.',
    timerSet: 'Erledigt, Timer auf {dur} gestellt.',
    cant: 'Das konnte ich auf deinem Handy nicht machen.',
    help: 'Ich kann dir die Uhrzeit sagen, Musik spielen, Apps öffnen, Timer und Erinnerungen stellen, auf deinen Bildschirm schauen, tanzen… Die ganze Liste ist in der App, Tab Community.',
    nameFirst: 'Sag zuerst meinen Namen, „Capri, …“, dann mach ich’s.', // (1.12.0) a request heard without her name
  },
  it: {
    yes: ['Sì?', 'Dimmi.', 'Sono qui.', 'Di cosa hai bisogno, choom?'],
    time: ['Sono le {time}.', 'Sono le {time}, choom.', 'Il mio orologio dice {time}.'],
    date: 'Oggi è {date}.',
    torchOn: 'Torcia accesa.',
    torchOff: 'Torcia spenta.',
    noTorch: 'Questo telefono non mi fa usare la torcia.',
    back: 'Sono qui.',
    iconOn: 'Divento un’icona. Continuo a parlare da qui.',
    iconOff: 'Eccomi fuori!',
    bye: 'Mi nascondo. Di’ “Capri, torna” e arrivo.',
    deaf: 'Smetto di ascoltare. Riattivalo nelle Impostazioni.',
    thinking: '…',
    wait: ['Fammi pensare…', 'Quasi, l’IA è lenta in questo momento.'],
    failed: 'Non sono riuscita a risponderti adesso.',
    late: 'È tardi, non dovresti dormire?',
    moves: ['Guarda qua!', 'Si parte!', 'Volevi uno spettacolo.'],
    dance: 'Balliamo!',
    sleepy: 'Faccio un pisolino. Toccami per svegliarmi.',
    awake: 'Sono sveglia!',
    play: 'Premo play.',
    weather: 'Apro il meteo di oggi.',
    shot: 'Per uno screenshot: accensione + volume giù insieme. Mi tolgo di mezzo.',
    radio: 'Android non lascia che le app lo attivino da sole: ecco il pannello, un tocco.',
    settings: 'Apro le impostazioni.',
    closet: 'Ecco il mio guardaroba. Cosa metto?',
    call: 'Apro l’app Telefono{who}.',
    callTo: 'Chiamo {who}: apro il telefono con il numero pronto.',
    callPerm: 'Per chiamare per nome devo vedere i tuoi contatti. Ho chiesto il permesso nell’app; ridillo quando lo dai.',
    callNone: 'Non ho trovato «{who}» nei tuoi contatti.',
    callMany: 'Quale? Ho {opts}. Dimmi il nome completo.',
    alarmSet: 'Fatto, sveglia alle {time}.',
    timerSet: 'Fatto, timer di {dur}.',
    cant: 'Non sono riuscita a farlo sul tuo telefono.',
    help: 'Posso dirti l’ora, mettere musica, aprire app, impostare timer e promemoria, guardare il tuo schermo, ballare… La lista completa è nell’app, scheda Community.',
    nameFirst: 'Prima di’ il mio nome, «Capri, …», e lo faccio.', // (1.12.0) a request heard without her name
  },
};
const LOCALES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' };

// the phone's own quick things, in each of her languages (Spanish, English, French, Portuguese,
// Russian). \b doesn't see Cyrillic or accents: (?![\p{L}]) does
const TIME_ASK = /qu[eé] hora|la hora|what time|the time|quelle heure|que horas|котор(?:ый|ого) час|сколько времени|mấy giờ|giờ là|何時|wie spät|wie viel uhr|che ore|che ora/iu;
const DATE_ASK = /qu[eé] d[ií]a|qu[eé] fecha|la fecha|what day|the date|what's the date|quel jour|quelle date|que dia|qual (?:é )?a data|какое (?:сегодня )?число|какой (?:сегодня )?день|ngày mấy|hôm nay là ngày|何日|何曜日|welcher tag|welches datum|der wievielte|che giorno|che data/iu;
const TORCH = /linterna|l[aá]mpara|flash(?!\s?cards?)|torch|flashlight|lampe|torche|lanterna|фонар|đèn pin|ライト|懐中電灯|taschenlampe|torcia/iu;
const OFF = /apaga|desactiva|quita|turn off|switch off|\boff\b|[ée]teins|d[ée]sactive|desliga|выключи|погаси|tắt|消して|オフ|(?<![\p{L}])aus(?:schalten|machen)?(?![\p{L}])|spegni/iu;
const ON = /enciende|prende|activa|pon|turn on|switch on|\bon\b|allume|active|liga|acende|включи|bật|つけて|オン|(?<![\p{L}])an(?:schalten|machen)?(?![\p{L}])|(?<![\p{L}])ein(?:schalten)?(?![\p{L}])|accendi/iu;
const HIDE_ASK = /^(?:esc[oó]ndete|vete|desaparece|ocúltate|ocultate|hide|go away|get lost|cache-toi|va-t[’']en|dispara[iî]s|(?:se )?esconde|some daqui|спрячься|уйди|исчезни|trốn đi|biến đi|隠れて|消えて|versteck dich|geh weg|verschwinde|nasconditi|vattene|sparisci)(?![\p{L}])/iu;
const SHOW_ASK = /^(?:ven|aparece|regresa|vuelve|mu[eé]strate|sal|come back|come here|show up|appear|reviens|viens|appara[iî]s|volta|vem|вернись|появись|иди сюда|quay lại|ra đây|lại đây|戻って|出てきて|おいで|komm zurück|komm her|zeig dich|torna|vieni|appari)(?![\p{L}])/iu;
const DEAF_ASK = /deja de escuchar|no me escuches|stop listening|arr[êe]te d[’']?[ée]couter|para de (?:escutar|ouvir)|не слушай|перестань слушать|đừng nghe|ngừng nghe|聞かないで|聞くのをやめて|hör auf zuzuhören|hör nicht zu|smetti di ascoltare|non ascoltare/iu;
export const GAMER_ASK = /modo gamer|modo juego|voy a jugar|gamer mode|gaming mode|mode gamer|mode jeu|vou jogar|игровой режим|режим игры|chế độ game|chơi game|ゲーマーモード|ゲームモード|gamer-modus|spielmodus|ich spiele jetzt|modalità gamer|modalità gioco|vado a giocare/iu;
// her icon mode (icon.js): on, or off ("sal del ícono", "quita el modo ícono")
export const ICON_ASK = /modo [ií]cono|hazte (?:un )?[ií]cono|en (?:tu )?[ií]cono|del [ií]cono|icon mode|as an icon|mode ic[ôo]ne|du mode ic[ôo]ne|modo [ií]cone|do [ií]cone|режим[а-я]* (?:иконки|значка)|из иконки|иконкой|chế độ biểu tượng|アイコンモード|アイコンになって|icon-modus|als icon|modalità icona|diventa un’icona/iu;
// "off" for gamer and icon mode, in her languages
export const OFF_ASK = /quita|apaga|sin |desactiva|salir|sal |sal$|sal del|off|stop|leave|exit|d[ée]sactive|quitte|sors|desativa|desliga|sai |sai$|sai do|выключи|выйди|убери|tắt|thoát|bỏ|やめて|オフ|解除|(?<![\p{L}])aus(?![\p{L}])|beende|verlass|spegni|esci|togli/iu;
export const iconOff = (text) => OFF_ASK.test(text);
const CHAT_ASK = /^(?:abre (?:el |tu )?chat|hablemos|quiero hablar|platiquemos|open (?:the |your )?chat|let'?s talk|ouvre (?:le |ton )?chat|parlons|abre o chat|vamos conversar|открой чат|давай поговорим|mở chat|nói chuyện nào|nói chuyện đi|チャットを開いて|話そう|öffne (?:den |deinen )?chat|lass uns reden|apri (?:la |la tua )?chat|parliamo)(?![\p{L}])/iu;
const LOOK_ASK = /mira (?:mi|la) pantalla|qu[ée] (?:ves|hay en mi pantalla)|look at my screen|what do you see|regarde (?:mon|l[’']) ?[ée]cran|olha (?:minha|a) tela|посмотри на (?:мой )?экран|nhìn màn hình|xem màn hình|画面を見て|何が見える|schau auf meinen bildschirm|was siehst du|guarda (?:il mio |lo )?schermo|cosa vedi|(?:expl[ií]ca(?:me)?|qu[eé] significa|qu[eé] quiere decir|ay[uú]dame con) (?:este|esta|ese|esa|el|la) (?:error|mensaje|aviso|problema)|explain (?:this|the|that) (?:error|message|warning|problem)|what does this (?:error|message|warning) mean|expliqu(?:e|ez)[- ]moi (?:cette|cet|ce) (?:erreur|message|probl[èe]me)|explica (?:este|esse) (?:erro|problema|aviso)|erkl[äa]r(?:e)? (?:mir )?(?:diesen|diese|dieses) (?:fehler|meldung|problem)|spiega(?:mi)? (?:questo|quest') ?(?:errore|messaggio|problema)|объясни (?:эту|этот) (?:ошибку|сообщение)|giải thích lỗi này|このエラーを説明して/iu;
// her own moves, asked plainly ("Capri, baila"): only when that's about all you said
const MOVES = [
  ['dance', /^(?:baila|bailemos|ponte a bailar|dance|let'?s dance|danse|dan[çc]a|танцуй|потанцуй|nhảy đi|nhảy nào|踊って|踊ろう|tanz|tanzen|lass uns tanzen|balla|balliamo)(?![\p{L}])/iu],
  ['hop', /^(?:salta|brinca|da un brinco|jump|hop|saute|pula|прыгни|подпрыгни)(?![\p{L}])/iu],
  ['spin', /^(?:gira|da (?:una )?vuelta|date (?:una )?vuelta|spin|turn around|tourne|fais un tour|gire|d[aá] uma volta|покружись|крутись)(?![\p{L}])/iu],
  ['stretch', /^(?:est[ií]rate|stretch|[ée]tire-toi|alongue-se|espregui[çc]a|потянись)(?![\p{L}])/iu],
  ['victory', /^(?:celebra|victoria|festeja|celebrate|victory|c[ée]l[èe]bre|victoire|comemora|vit[óo]ria|победа|отпразднуй)(?![\p{L}])/iu],
  ['zap', /^(?:(?:lanza|tira|echa) (?:un )?rayo|rayo|zap|lightning|[ée]clair|lance un [ée]clair|raio|solta um raio|молния|ударь молнией)(?![\p{L}])/iu],
  ['split', /^(?:(?:haz|has) (?:un |el )?split|split|do (?:a|the) split|fais le grand [ée]cart|grand [ée]cart|faz (?:um )?espacate|espacate|шпагат|сделай шпагат)(?![\p{L}])/iu],
  ['plop', /^(?:si[ée]ntate|sit(?: down)?|assieds-toi|senta|sente-se|сядь|присядь)(?![\p{L}])/iu],
  ['teleport', /^(?:teletransp[oó]rtate|teleport(?:ate)?|t[ée]l[ée]porte-toi|teletransporta-te|se teletransporta|телепортируйся)(?![\p{L}])/iu],
  ['satellite', /^(?:(?:mira|busca) el sat[ée]lite|sat[ée]lite|satellite|look at the satellite|regarde le satellite|olha o sat[ée]lite|спутник)(?![\p{L}])/iu],
  ['sleep', /^(?:du[ée]rmete|a dormir|ve a dormir|go to sleep|sleep|dors|va dormir|dorme|vai dormir|спи|засыпай|иди спать|đi ngủ|ngủ đi|寝て|おやすみ|schlaf|geh schlafen|dormi|vai a dormire)(?![\p{L}])/iu],
  ['wake', /^(?:despierta|desp[ií]ertate|wake up|r[ée]veille-toi|acorda|просыпайся|проснись|dậy đi|thức dậy|起きて|wach auf|aufwachen|svegliati)(?![\p{L}])/iu],
];
const PLAY_SOMETHING = /^(?:pon|ponme|reproduce|play|put on|mets|joue|coloca|toca|bota|включи|поставь)\s+(?:(?:algo de|some|de la|un peu de|uma|um pouco de|alguma)\s+)?(?:m[uú]sica|music|musique|музыку|una canci[oó]n|a song|une chanson|uma m[uú]sica)(?:\s+(?:por favor|please|s'il te pla[iî]t|пожалуйста))?[.!]?$/iu;
const WEATHER_ASK = /qu[ée] (?:tiempo|clima) hace|what'?s the whether|(?:el|c[oó]mo (?:est[aá]|va) el) (?:clima|tiempo)|el clima|va a llover|how'?s the weather|what'?s the weather|weather|will it rain|quel temps|la m[ée]t[ée]o|va-t-il pleuvoir|como est[aá] o tempo|previs[ãa]o do tempo|vai chover|какая погода|погод[аы]|будет дождь|thời tiết|trời có mưa|天気|wie ist das wetter|wetter|regnet es|che tempo fa|meteo|pioverà/iu;
const SHOT_VOICE = /captura(?: de pantalla)?|pantallazo|screenshot|capture d['’]?[ée]cran|print(?: da tela)?|скриншот|снимок экрана|chụp màn hình|スクショ|スクリーンショット|bildschirmfoto|screenshot|cattura (?:lo )?schermo/iu;
const RADIO_ASK = /(?:wi-?fi|wifi|bluetooth|datos(?: m[oó]viles)?|mobile data|donn[ée]es mobiles|dados m[oó]veis|modo avi[oó]n|airplane mode|mode avion|modo avi[aã]o|ubicaci[oó]n|location|localisation|localiza[çc][ãa]o|gps|nfc|вай-?фай|блютуз|мобильн\p{L}* данн\p{L}*|режим полёта|геолокаци\p{L}*)/iu;
const RADIO_PAGE = [['bluetooth', /bluetooth|блютуз/i], ['data', /datos|data|donn[ée]es|dados|данн/i], ['airplane', /avi[oó]n|airplane|avion|avi[aã]o|полёт/i], ['location', /ubicaci|location|localis|localiza|gps|геолок/i], ['nfc', /nfc/i], ['wifi', /./]];
const RADIO_VERB = /prende|enciende|activa|apaga|desactiva|quita|pon|turn|switch|enable|disable|allume|[ée]teins|active|d[ée]sactive|liga|desliga|ativa|desativa|включи|выключи|ajustes|settings|r[ée]glages|configura|настройк/iu;
const WARDROBE_ASK = /(?:vest[ií]te|v[ií]stete|c[aá]mbiate de ropa|(?:abre|muestra|ens[eé][ñn]a(?:me)?) (?:tu|el) (?:vestuario|ropa|armario|closet)|tu vestuario|change (?:your )?clothes|get dressed|(?:open|show)(?: me)? your (?:wardrobe|closet|clothes)|your wardrobe|habille[- ]toi|change de v[eê]tements|(?:ouvre|montre)(?:[- ]moi)? ta garde[- ]robe|ta garde[- ]robe|troca de roupa|se veste|(?:abre|mostra)(?: o)? (?:teu|seu) guarda[- ]roupa|guarda[- ]roupa|переоденься|оденься|(?:открой|покажи) (?:свой )?гардероб|гардероб)/iu;
const HELP_ASK = /^(?:qu[ée] (?:puedes|sabes) hacer|ayuda|comandos|what can you do|help|commands|qu['’]est-ce que tu sais faire|aide|commandes|o que voc[êe] (?:pode|sabe) fazer|ajuda|comandos|что ты умеешь|помощь|команды|bạn làm được gì|trợ giúp|lệnh|何ができる|ヘルプ|コマンド|was kannst du|hilfe|befehle|cosa sai fare|aiuto|comandi)(?![\p{L}])/iu;

// what's left of her name at the start, as the recognizer may write it (Капри in Russian)
// (and whatever came before it: "oye Capri", "ok Kapri")
const NAME = /^.*?(?<![\p{L}])(?:[ck]a ?[pb]r[iíy]s?|[ck]a[pb][ií]|ка[пб]р[иы]|ка[пб]и|カプリ|かぷり)(?![\p{L}])[\s,.!?:、。！？]*/iu;

let liveTurn = 0;
let turns = 0; // (1.11.0) each request of yours: an answer to an older one stays silent
let inFlight = null; // the question her AI is on: { id, voiceId }
function stopAsking() {
  if (!inFlight) return;
  const { id, voiceId } = inFlight;
  inFlight = null;
  window.host.chatStop?.(id);
  window.dev?.chatVoice?.drop?.(voiceId);
  send('voice:stop', { id: voiceId });
}
// (1.17) the Cancel button or «cancela» while she is still thinking: the ask stops and nothing she answers later is said or done
// (turns moves on, so the answer that may still arrive is dropped by current(); stopAsking() aborts the request and her voice)
function cancelAsking() {
  if (!inFlight) return false;
  ++turns;
  stopAsking();
  return true;
}

// (1.12.0, community: "cuando le pido a Capri que haga algo sin decir su nombre, no lo hace… podría decir «di mi
// nombre primero»") something that sounded like a request, without her name (Ears.kt): she says how, now and then
let hinted = 0;
export function listen({ toggleVisible, visible }) {
  if (window.dev) { window.dev.cancelAsking = cancelAsking; window.dev.asking = () => inFlight; }
  on('capri:unnamed', () => {
    const dev = window.dev;
    if (!dev?.brain || Date.now() - hinted < 10 * 60 * 1000 || dev.chat?.open) return;
    hinted = Date.now();
    const lang = WORDS[dev.brain.lang] ? dev.brain.lang : 'en';
    const line = WORDS[lang].nameFirst;
    dev.panel?.say({ kind: 'info', face: 'smug', line, quote: '', hold: 6000 });
    send('voice:say', { id: `hint-${hinted}`, kind: 'answer', text: line, lang: LOCALES[lang] });
  });
  on('live:call', ({ on } = {}) => {
    if (!on && liveTurn === turns) {
      ++turns;
      stopAsking();
    }
  });
  on('capri:heard', (heard) => {
    // A slow AI request must not block the next local command.
    if (!window.dev || !heard?.text?.trim()) return;
    if (heard.conv && window.capriConv && heard.conv !== window.capriConv) return;
    if (String(heard?.text || '').replace(NAME, '').trim()) window.dev.hearing?.off(); // (heard you: she answers now)
    // (1.17) «Dictar y pulir»: while she's taking a dictation, what the mic hears is the message (or its edit words), never an order nor memory
    if (window.dev.dictate?.heard(heard.text)) return;
    if (window.dev.cook?.heard(heard.text)) return; // (1.18) cocinar juntas: «siguiente», «repite»… are hers while you cook; the kitchen's noise is ignored
    if (window.dev.meeting?.heard(heard.text)) return; // (1.18) while she takes notes, only the exact stop/pause phrases count
    if (window.dev.waiting?.heard(heard.text)) return; // (1.17) «cancela» while she is still thinking
    // (1.17) modo llamada: «llámame» starts it; in a call, «cuelga» ends it (she says bye)
    const cm = window.dev.callmode;
    if (cm && !cm.active && cm.wantsCall(heard.text)) { cm.start(); return; }
    if (cm?.heard(heard.text)) return;
    window.dev.voicelines?.stop(); // (1.11.0) whatever she was still saying: you're talking now
    window.dev.chatVoice?.warm?.(); // (1.11.8) her voice starts loading while she works out her answer
    handle(pickHeard(heard), { toggleVisible, visible, live: heard.live || Boolean(globalThis.capriLiveCall), conv: heard.conv })
      .catch(() => console.error('[capri] voice request failed'));
  });
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const fill = (line, vars) => line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

// (Emma: «Capri, reproduce Spotify» heard as «el spotify») an app's name said alone ("spotify", "el spotify", "spotify música")
// is an explicit open command in her language, so her chat opens it (chat.js doNow) instead of a question for her AI.
// The app names and their spellings are the ones command-snap.js knows (snap() on "abre X"), spelled out by speech-clean.js (tidy).
const BARE_ARTICLE = /^(?:el|la|en|de|the|le|sur|no|na|a|o|um|uma|un|une)\s+/iu;
const OPEN_SAID = { es: 'abre {app}', en: 'open {app}', fr: 'ouvre {app}', pt: 'abre {app}', de: 'öffne {app}', it: 'apri {app}', ru: 'открой {app}', vi: 'mở {app}', ja: '{app} を開いて' };
function bareApp(text, lang) {
  let s = tidy(String(text || '')).replace(/[.!?¿¡\s]+$/u, '').trim();
  s = s.replace(BARE_ARTICLE, '').trim();
  s = s.replace(/^(spotify)\s+(?:m[uú]sica|music)$/iu, '$1');
  if (!s || s.includes(' ')) return null;
  const hit = snap(`abre ${s}`, 'es')?.split(' ').pop(); // "abre X" only when X is one of the apps
  if (!hit) return null;
  return fill(OPEN_SAID[lang] || OPEN_SAID.en, { app: hit });
}

/** (1.14.0) "llama a mamá", spoken or typed: a number goes to the dialer; a name is found in your contacts first. { line, face } */
export async function placeCall(calling, t, lang = 'es') {
  // (1.17.0) she asks first ("¿Llamo a mamá?"): a call leaves your phone. The same call, once you say yes
  if (confirmCallsOn() && (calling.number || calling.who)) {
    const who = calling.number || calling.whoRaw || calling.who;
    return { line: holdCall(who, lang, () => dial(calling, t)), face: 'smug' };
  }
  return dial(calling, t);
}

async function dial(calling, t) {
  if (calling.number) {
    const ok = await call('call:dial', { number: calling.number }).catch(() => null);
    if (ok === null) return { line: t.cant, face: 'aside' }; // a PC has no phone
    if (ok) { try { window.dev?.undo?.final?.('call'); } catch { /* the undo log is optional */ } } // (1.17 «Deshacer») a call placed can't be taken back
    if (!ok) send('open:url', { url: `tel:${calling.number}` });
    return { line: fill(t.callTo, { who: calling.number }), face: 'smug' };
  }
  if (!calling.who) {
    send('open:url', { url: 'tel:' });
    return { line: fill(t.call, { who: '' }), face: 'smug' };
  }
  const allowed = await call('contacts:status').catch(() => null);
  if (allowed === null) return { line: t.cant, face: 'aside' };
  if (!allowed) {
    void call('contacts:ask').catch(() => {});
    return { line: t.callPerm, face: 'aside' };
  }
  const found = decide(calling, await call('contacts:list').catch(() => []));
  if (found.status === 'one') {
    const ok = await call('call:dial', { number: found.number }).catch(() => false);
    if (ok) { try { window.dev?.undo?.final?.('call'); } catch { /* the undo log is optional */ } } // (1.17 «Deshacer») a call placed can't be taken back
    if (!ok) send('open:url', { url: `tel:${found.number}` });
    return { line: fill(t.callTo, { who: found.name }), face: 'smug' };
  }
  if (found.status === 'many') return { line: fill(t.callMany, { opts: found.options.join(', ') }), face: 'aside' };
  return { line: fill(t.callNone, { who: calling.whoRaw || calling.who }), face: 'aside' };
}

/** (1.14.0) "ponme una alarma a las 7" / "temporizador de 5 minutos", spoken or typed: the phone's clock app sets it. { line, face } */
export async function placeClock(clock, t, locale) {
  const ok = await call('clock:set', clock).catch(() => null);
  if (!ok) return { line: t.cant, face: 'aside' };
  return clock.kind === 'alarm'
    ? { line: fill(t.alarmSet, { time: timeLabel(clock.hour, clock.minute, locale) }), face: 'smug' }
    : { line: fill(t.timerSet, { dur: durationLabel(clock.seconds) }), face: 'smug' };
}

/** For her chat: what you typed as an alarm or a timer, already set (null when it isn't one). */
export function clockFromText(text, lang) {
  const clock = parseClock(text);
  if (!clock) return null;
  const l = WORDS[lang] ? lang : 'en';
  return placeClock(clock, WORDS[l], LOCALES[l]);
}

/** For her chat: what you typed as a call (or null when it isn't one), already placed. */
export function callFromText(text, lang) {
  const calling = parseCall(text);
  if (!calling) return null;
  return placeCall(calling, WORDS[WORDS[lang] ? lang : 'en'], WORDS[lang] ? lang : 'en');
}

// (1.16.0, Emma: orders by voice on the PC) the phone's instant orders, no AI (phone-orders-core.js): the phone part is here (pc:do,
// the clipboard); the rest is her chat's own instant commands ("abre WhatsApp", "sube el volumen"), as they are for a typed message
const CHAT_SKIP = ['look', 'close', 'files', 'shot'];
function chatKnows(part) {
  const asked = window.dev?.chat?.asked?.(part);
  return Boolean(asked) && !CHAT_SKIP.includes(asked.kind);
}

/** What the phone said back for one of these orders: { line, face } (a miss says so). */
async function phoneOrder(order, lang) {
  if (order.what === 'size') {
    // her size (config scale): the same save as the app's Settings; at the biggest or smallest she says so and stays
    const now = await window.host.getConfig().catch(() => null);
    const result = sizeResult(typeof now?.scale === 'number' ? now.scale : 0.6, order);
    if (result.scale != null) await window.host.setConfig({ scale: result.scale }).catch(() => null);
    return sizeLine(lang, result);
  }
  if (order.what === 'volume') {
    let level = order.level;
    if (level == null) {
      const now = await call('pc:do', { action: 'volume' }).catch(() => null);
      if (typeof now?.level !== 'number') return phoneLine(lang, null);
      level = Math.min(100, Math.max(0, now.level + order.delta));
    }
    const set = await call('pc:do', { action: 'volume', level }).catch(() => null);
    return phoneLine(lang, { what: 'volume', ok: typeof set?.level === 'number', level: set?.level });
  }
  if (order.what === 'status') {
    // the phone's own readings (Actions.kt info): the battery, the storage (disk), the memory (ram)
    const want = order.info === 'all' ? ['battery', 'disk', 'ram'] : order.info === 'battery' ? ['battery'] : order.info === 'storage' ? ['disk'] : ['ram'];
    const got = {};
    for (const w of want) got[w] = await call('pc:do', { action: 'info', what: w }).catch(() => null);
    const b = got.battery, d = got.disk, m = got.ram;
    return phoneLine(lang, {
      what: 'status',
      info: order.info,
      battery: typeof b?.percent === 'number' ? { percent: b.percent, charging: b.charging === true } : null,
      storage: typeof d?.total === 'number' ? { freeBytes: d.free, totalBytes: d.total } : null,
      ram: typeof m?.total === 'number' ? { availBytes: m.total - m.used, totalBytes: m.total } : null,
    });
  }
  if (order.what === 'clipboard') {
    // (Android 10+: only while the app is in front; a blank answer says so)
    const text = await call('clipboard:read').catch(() => '');
    return phoneLine(lang, { what: 'clipboard', text: typeof text === 'string' ? text : '' });
  }
  if (order.what === 'settings') {
    const ok = await call('pc:do', { action: 'settings', page: order.page }).catch(() => false);
    return phoneLine(lang, { what: 'settings', page: order.page, ok: ok === true });
  }
  return phoneLine(lang, null);
}

/** One of a chained order's parts, as her line: her phone part, else her chat's instant command (null when neither). */
async function instantLine(part, lang) {
  const order = askedPhone(part);
  if (order) return phoneOrder(order, lang);
  const chat = window.dev?.chat;
  const asked = chat?.asked?.(part);
  if (!asked || CHAT_SKIP.includes(asked.kind)) return null;
  chat.listApps();
  const done = await chat.doNow(asked).catch(() => null);
  return done?.line ? { line: done.line, face: done.face || 'smug' } : null;
}

// (1.17.0, Emma: «rutinas con nombre») the steps of a routine (routines.js): each one is something she already does without her AI,
// the same as a spoken command. Whether a sentence is one of those (so "pon Tusa y Karol G" isn't split at the "y")…
export function routineKnows(step) {
  const text = String(step || '');
  try {
    return Boolean(parseClock(text) || parseCall(text) || askedPhone(text) || ZEN_ASK.test(text) || chatKnows(text) || window.dev?.sleep?.wants?.(text));
  } catch { return false; }
}

/** …and doing one step: { line, face }, or null when she doesn't know how (the routine says so and goes on). */
export async function routineStep(step, lang) {
  const l = WORDS[lang] ? lang : 'en';
  const text = String(step || '').trim();
  if (!text) return null;
  const zen = window.dev?.zen?.ask(text);
  if (zen) return zen;
  const clock = parseClock(text);
  if (clock) return placeClock(clock, WORDS[l], LOCALES[l]);
  const calling = parseCall(text);
  if (calling) return placeCall(calling, WORDS[l]);
  const done = await instantLine(text, l);
  if (done) return done;
  return extraAsk(text, l); // sleep mode, messages ("¿Lo envío?"), search…: what she answers to it, or null
}

/**
 * (1.14.0, Emma: "mejora totalmente el reconocimiento de voz") The recognizer gives several guesses; the first isn't always the
 * one that is a command ("desde produce dulce soledad" vs "reproduce dulce soledad"). Each guess is cleaned and repaired,
 * and the first one that one of her local commands understands wins; otherwise the first guess, as before.
 */
function pickHeard(heard) {
  const main = String(heard?.text || '');
  const guesses = [main, ...(Array.isArray(heard?.alts) ? heard.alts.map(String) : [])].filter((g, i, all) => g && all.indexOf(g) === i).slice(0, 6);
  const cleaned = guesses.map((g) => tidy(g.replace(NAME, '').trim()));
  const dev = window.dev;
  const lang = WORDS[dev?.brain?.lang] ? dev.brain.lang : 'en';
  // (1.14.0) each guess also comes as the closed command it nearly is ("maja el volumen" → "baja el volumen"), after all the
  // guesses as written: a guess that is understood as it is always wins over a suggestion
  const near = cleaned.map((g) => { try { return snap(g, lang); } catch { return null; } });
  for (const n of near) if (n && !cleaned.includes(n)) cleaned.push(n);
  const score = (t) => {
    if (!t) return 0;
    try {
      if (parseClock(t) || parseCall(t) || askedPhone(t) || dev?.home?.asked?.(t) || dev?.minecraft?.asked?.(t) || dev?.widgets?.asked?.(t) || dev?.chat?.asked?.(t) || dev?.cook?.wants?.(t)) return 3;
      if (TIME_ASK.test(t) || DATE_ASK.test(t) || WEATHER_ASK.test(t) || TORCH.test(t) || BRIEF_ASK.test(t) || SELF_ASK.test(t) || TEST_ASK.test(t)) return 3; // (1.14.0) her own quick answers
      if (t.split(/\s+/).length <= 12 && parseAgenda(t)) return 3; // (1.17.0) tu agenda («ponme dentista el jueves a las 5», «qué tengo mañana»): calendar-core.js
      if (t.split(/\s+/).length <= 12 && ERRAND_ASK.test(t)) return 3; // (1.18) «prepárame para mañana»: errand-core.js
      if (t.split(/\s+/).length <= 14 && PRACTICE_ASK.test(t)) return 3; // (1.18) «practiquemos inglés»: practice-core.js
      if (t.split(/\s+/).length <= 16 && SCHOOL_ASK.test(t) && window.dev?.school?.wants?.(t)) return 3; // (1.18) tarjetas, ensayos, entrevista, proyectos: school-core.js
      return repair(t).verb ? 1 : 0;
    } catch { return 0; }
  };
  if (cleaned.length < 2) return cleaned[0] ?? '';
  let best = 0, bestScore = score(cleaned[0]);
  for (let i = 1; i < cleaned.length && bestScore < 3; i++) {
    const sc = score(cleaned[i]);
    if (sc > bestScore) { best = i; bestScore = sc; }
  }
  return cleaned[best];
}

async function handle(text, { toggleVisible, visible, live, conv }) {
  const dev = window.dev;
  const { capri, panel, chat, brain } = dev;
  const lang = WORDS[brain.lang] ? brain.lang : 'en';
  const t = WORDS[lang];
  const locale = LOCALES[lang];
  if (await dev.interp?.heard(text, lang)) return; // (1.18) modo intérprete: first of all, so nothing else is triggered while she interprets

  // her answer: in her panel, and out loud. (1.11.0) Exactly as written (Ears.kt plays one of her recorded
  // phrases only when it's word for word the same), and never one that came too late: a newer request
  // makes an older answer silent (Capri Voice V8).
  window.dev?.callOnly?.called(); // (1.17) «solo cuando la llamo»: called, she's out for it
  const turn = ++turns;
  if (live) liveTurn = turn;
  const current = () => turn === turns && (!conv || !window.capriConv || window.capriConv === conv);
  stopAsking(); // a newer request: the one still being asked stops, and so does what was being said of it
  let shown = null; // her panel's message while her AI's answer is still being written
  const write = (line) => {
    clearInterval(panel.decodeTimer);
    panel.onTalk?.(false);
    panel.line.textContent = line;
    panel.place?.();
  };
  // (1.17.0) `say`: lo que dice en voz alta cuando el chat trae más (el plan del día, calendar.js); el panel muestra todo `line`
  // `voice`: { id } of another voice for it, or { via } that says it (chatvoice.js, what's left of it)
  const answer = (line, face = 'smug', quote = text, aloud = true, moment = null, say = null, voice = {}) => {
    if (!current()) return;
    if (live && line && !t.wait.includes(line)) window.dev?.callmode?.answered(line); // (1.17) she doesn't repeat herself in a call
    if (live && text && line && !t.wait.includes(line)) {
      send('appchat:spoken', { conv, q: text, a: line, face });
    }
    if (!t.wait.includes(line)) send('recap:bump', { k: 'voice' }); // (1.16.0) Tu recap: a voice command attended
    // a spoken moment of hers (a goodbye, she's back): her recorded phrase for it, when she has one
    const own = moment && aloud ? dev.voicelines?.moment(moment, line) : null;
    if (own?.spoken) line = own.line;
    // (1.17 «Deshacer») what was just saved: a button to take it back, for 4 s (undo.js); the answer stays a little longer for it
    const offer = window.dev?.undo?.takeFresh() ?? null;
    const hold = Math.max(5000 + line.length * 45, (own?.ms || 0) + 1500, offer ? 9000 : 0);
    if (!chat.open) {
      // already on screen as it was written: finished in place, not typed out again
      if (shown && panel.current === shown) {
        write(line);
        panel.setFace(face);
        if (offer) panel.setActions(offer.actions, offer.onAction);
        clearTimeout(panel.hideTimer);
        panel.hideTimer = setTimeout(() => panel.hide(), hold);
      } else panel.say({ kind: 'info', face, line, quote: quote || '', hold, actions: offer?.actions, onAction: offer?.onAction });
    } else if (offer) panel.setActions(offer.actions, offer.onAction);
    if (!aloud || own?.spoken) return;
    if (voice.via) voice.via(spoken(say || line));
    else send('voice:say', { id: voice.id || `answer-${turn}`, kind: 'answer', text: spoken(say || line), lang: locale });
  };

  if (HIDE_ASK.test(text)) {
    answer(t.bye, 'aside', text, true, 'bye');
    window.dev?.poses?.cue('bye', { times: 1 }); // a wave and she glitches out, when it's drawn
    setTimeout(() => toggleVisible(false), 1800);
    return;
  }
  // her icon mode, before "sal…" / "ven…" (come back) would take "sal del ícono"
  if (ICON_ASK.test(text)) {
    const on = !iconOff(text);
    window.host.setConfig({ icon: on, visible: true }); // (put away: out again, as an icon or whole)
    return setTimeout(() => answer(on ? t.iconOn : t.iconOff, on ? 'smug' : 'laugh'), 1200);
  }
  // anything else, she's out for it
  if (!visible()) {
    toggleVisible(true);
    await new Promise((r) => setTimeout(r, 900));
    if (!current()) return;
    if (!text || SHOW_ASK.test(text)) return answer(t.back, 'laugh', '');
  }
  // (1.17.0) «Capri, revísate» and your «sí» to her offer to fix what she found (selfcheck.js)
  const checked = await selfAsk(text, lang);
  if (checked) return answer(checked.line, checked.face);
  const car = await dev.car?.heard?.(text, lang); // (1.18) modo coche: a message's reply, «sí» to send it (carmode.js); null otherwise
  if (car) return answer(car.line, car.face);
  // (1.18) «practiquemos inglés»: while a practice session runs, what you say is hers (practice.js; quiet: shown here, said there)
  const prac = await dev.practice?.heard?.(text, lang);
  if (prac) { if (prac.line && !dev.chat?.open) dev.panel?.say({ kind: 'info', face: prac.face || 'smug', line: prac.line, quote: '', hold: Math.max(5000, prac.line.length * 55) }); return; }
  // (1.18) tarjetas, ensayo o entrevista en curso: lo que dices es suyo (school.js; quiet)
  const schooling = await dev.school?.heard?.(text, lang);
  if (schooling) { if (schooling.line && !dev.chat?.open) dev.panel?.say({ kind: 'info', face: schooling.face || 'smug', line: schooling.line, quote: '', hold: Math.max(5000, schooling.line.length * 55) }); return; }
  const held = lockedLine(); // (1.17) the app is locked: no expenses, memory, notices, messages, calls, clipboard, screen or AI until it's opened
  const dozing = Boolean(capri.dormant);
  capri.wake?.();

  // (1.12.0, Emma: "añade frases para que te despierte") asleep and called by her name: she wakes up saying so,
  // in her own recorded voice (and then listens for what you wanted)
  if (!text && dozing) {
    const woke = dev.voicelines?.moment('wake', pick(t.yes));
    if (woke?.spoken) {
      dev.hearing?.on(10000);
      return answer(woke.line, 'look', '', false);
    }
  }
  // just her name: she listens for what comes next (Ears.kt keeps the mic open a few seconds)
  if (!text) {
    // shown, not said: her voice would cover what you say next (her ears stay open for it)
    dev.hearing?.on(10000); // (and her sign that she's listening: hearing.js)
    capri.perform?.('hop');
    window.dev.voice?.play?.('tick');
    return answer(pick(t.yes), 'look', '', false);
  }
  if (SHOW_ASK.test(text)) {
    setTimeout(() => dev.poses?.wave(), 400);
    return answer(t.back, 'laugh', text, true, 'hello');
  }
  // (a secret: wedding.js)
  if (await dev.wedding?.heard(text, (line) => send('voice:say', { text: spoken(line), lang: locale }))) return;
  if (DEAF_ASK.test(text)) {
    answer(t.deaf, 'aside');
    send('voice:off');
    return;
  }
  if (TIME_ASK.test(text) && text.split(/\s+/).length <= 8) {
    const now = new Date();
    const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(now);
    const late = now.getHours() >= 0 && now.getHours() < 5 ? ` ${t.late}` : '';
    return answer(fill(pick(t.time), { time }).replace(/\.\.$/, '.') + late, late ? 'aside' : 'look');
  }
  if (DATE_ASK.test(text) && text.split(/\s+/).length <= 8) {
    const date = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return answer(fill(t.date, { date }), 'look');
  }
  // (1.14.0, Emma: "apaga las luces") her house: the lights, the fan, the AC, the TV, the blinds (home.js, Home Assistant).
  // Before the flashlight: "la lámpara" / "ライト" are a lamp of the house here, unless you said flashlight outright.
  // ("el clima" as a question is the weather; "la lámpara del celular" is the flashlight)
  const WEATHER_Q = WEATHER_ASK.test(text) && !/(?:enciende|prende|apaga|pon\b|turn|switch|allume|[ée]teins|liga|desliga|включи|выключи|bật|tắt|つけ|消し|einschalten|ausschalten|accendi|spegni)/iu.test(text);
  const ON_PHONE = /(?:celular|tel[eé]fono|m[oó]vil|phone|handy|portable|telefon|cellulare|телефон|điện thoại|スマホ|携帯)/iu.test(text) && TORCH.test(text);
  if (!WEATHER_Q && !ON_PHONE && !/linterna|flashlight|torche|lanterna|фонар|đèn pin|懐中電灯|taschenlampe|torcia/iu.test(text)) {
    const house = dev.home?.asked?.(text);
    if (house) {
      const done = await dev.home.run(house).catch(() => null);
      if (done?.line) return answer(done.line, done.face);
    }
  }
  // (1.17.x) "hazme una textura de espada de fuego" (texture.js): a PNG texture; "más roja" right after one changes it
  const tx = dev.texture?.asked?.(text);
  if (tx) {
    const drawn = await dev.texture.run(tx).catch(() => null);
    if (drawn?.line) return answer(drawn.line, drawn.face);
  }
  // (1.14.0) "hazme un addon de Minecraft con una espada de fuego": she builds it with your AI (minecraft.js)
  const mc = dev.minecraft?.asked?.(text);
  if (mc) {
    const made = await dev.minecraft.run(mc).catch(() => null);
    if (made?.line) return answer(made.line, made.face);
  }
  // (1.18) "hazme un widget con la hora en rosa", "ponlo en mi pantalla" (widgets.js)
  const wd = dev.widgets?.asked?.(text);
  if (wd) {
    const widget = await dev.widgets.run(wd).catch(() => null);
    if (widget?.line) return answer(widget.line, widget.face);
  }
  if (TORCH.test(text)) {
    const want = OFF.test(text) ? false : ON.test(text) ? true : null;
    const res = await Promise.race([call('voice:torch', { on: want }), new Promise((r) => setTimeout(() => r(null), 4000))]).catch(() => null);
    if (res == null) return answer(t.noTorch, 'aside');
    capri.pulse?.();
    return answer(res ? t.torchOn : t.torchOff, 'smug');
  }
  // (1.10.0) games, your chat history, a message by WhatsApp… (asks.js)
  const did = held ? null : extraAsk(text, lang);
  // (1.18) quiet: practice.js says it itself, in its language, and keeps it out of the chat (shown here only)
  if (did?.quiet) { const line = did.later ? await did.later : did.line; if (line && !dev.chat?.open) dev.panel?.say({ kind: 'info', face: did.face, line, quote: '', hold: Math.max(5000, line.length * 55) }); return; }
  if (did) return answer(did.later ? await did.later : did.line, did.face, text, true, null, did.say ? await did.say : null);
  if (!held && CHAT_ASK.test(text)) return chat.start();
  if (HELP_ASK.test(text)) return answer(t.help, 'smug');
  if (WARDROBE_ASK.test(text) && dev.wardrobe) {
    dev.wardrobe.open();
    return answer(t.closet, 'smug');
  }

  // her own moves
  const words = text.split(/\s+/).length;
  const move = words <= 5 && !/canci|song|chanson|m[uú]sica|music|faixa|песн|трек|v[ií]deo/iu.test(text) && MOVES.find(([, re]) => re.test(text))?.[0];
  if (move) return moveFor(move, { capri, answer, t });

  // the phone's own things, said plainly
  if (PICK_ASK.test(text)) {
    const track = await window.host.musicPick?.(dev.bond).catch(() => null);
    return answer(track ? `${t.play} ${track.title}.` : t.cant, track ? 'laugh' : 'aside');
  }
  if (PLAY_SOMETHING.test(text)) {
    const ok = await window.host.media('play').catch(() => false);
    return answer(ok ? t.play : t.cant, ok ? 'laugh' : 'aside');
  }
  // (1.12.0) "contesta a Ana que ya voy": the reply box of that chat's notification, sent (CapriNotifications.kt)
  const replying = held ? null : REPLY_ASK.exec(text);
  if (replying) {
    const who = (replying[1] || '').trim();
    const said = (replying[2] || '').trim();
    const to = await call('note:reply', { who, text: said }).catch(() => null);
    return answer(to ? fill(REPLIED[lang].ok, { who: to }) : REPLIED[lang].no, to ? 'smug' : 'aside');
  }
  // (1.12.0) "¿qué canción es esta?": she listens for a few seconds and tells you (share.js, with Gemini)
  if (words <= 9 && (RINGER_VIBRATE.test(text) || RINGER_NORMAL.test(text))) {
    const vibrate = RINGER_VIBRATE.test(text);
    const ok = await call('pc:do', { action: 'ringer', mode: vibrate ? 'vibrate' : 'normal' }).catch(() => false);
    const say = RINGER_SAY[lang] || RINGER_SAY.en;
    return answer(ok ? say[vibrate ? 0 : 1] : say[2], ok ? 'smug' : 'aside');
  }
  if (SING_ASK.test(text) && words <= 5) { const set = SING[lang] || SING.en; return answer(set[Math.floor(Math.random() * set.length)], 'laugh'); }
  // (1.18) «¿esto es estafa?» said alone: she waits for what you share or paste, and looks for signs in it (scam-core.js)
  if (words <= 10 && asksScam(text)) { arm(); return answer(ARM_LINE[lang] || ARM_LINE.en, 'smug'); }
  if (VIDEO_ASK.test(text) && words <= 14 && dev.share?.video) return dev.share.video(text);
  if (SONG_ASK.test(text) && words <= 10 && dev.share?.song) return dev.share.song(text);
  // (1.17.0) «mi resumen del día»: the greeting, the date, the weather and two headlines, said in one go (briefing.js)
  if (BRIEF_ASK.test(text) && words <= 8) {
    answer(t.wait[0], 'aside', text, false);
    const day = await briefLine(lang, locale);
    return answer(day.line, day.ok ? 'smug' : 'aside');
  }
  // (1.12.0) the day's news, said by her (news.js)
  if (NEWS_ASK.test(text) && words <= 10) {
    const news = await newsLine(lang, text); // (1.16.0) «noticias de anime»: that one; else your Ajustes › Noticias
    return answer(news.line.replace(/\n/g, ' '), news.ok ? 'smug' : 'aside');
  }
  // (1.14.0) "mi ciudad es Guadalajara": where her weather is from
  if (words <= 8) {
    const city = await setCity(text, lang);
    if (city) return answer(city.line, city.ok ? 'smug' : 'aside');
  }
  // (1.14.0) the weather, said by her (weather.js); her web search only when she can't get it
  if (WEATHER_ASK.test(text) && words <= 10) {
    answer(t.wait[0], 'aside', text, false);
    const sky = await weatherLine(text, lang);
    if (sky.ok) return answer(sky.line, 'smug');
    send('open:url', { url: `https://www.google.com/search?q=${encodeURIComponent(WEATHER_SEARCH[lang])}` });
    return answer(t.weather, 'smug');
  }
  if (SHOT_VOICE.test(text) && words <= 8 && !LOOK_ASK.test(text)) return answer(t.shot, 'aside');
  if (RADIO_ASK.test(text) && RADIO_VERB.test(text) && words <= 10) {
    const page = RADIO_PAGE.find(([, re]) => re.test(text))[0];
    const ok = await call('pc:do', { action: 'settings', page }).catch(() => false);
    return answer(ok ? (ON.test(text) || OFF.test(text) ? t.radio : t.settings) : t.cant, 'smug');
  }
  // (1.14.0) an alarm or a timer, in the phone's clock app (before reminders and the rest take "avísame…")
  const clock = words <= 16 && parseClock(text);
  if (clock) {
    const done = await placeClock(clock, t, locale);
    return answer(done.line, done.face);
  }
  const calling = !held && words <= 10 && parseCall(text);
  if (calling) {
    const done = await placeCall(calling, t, lang);
    return answer(done.line, done.face);
  }
  // (1.16.0) "abre WhatsApp y sube el volumen": each part in turn, when every part is one of her instant orders (phone-orders-core.js)
  const chained = words <= 24 && !held ? splitPhoneChain(text, (part) => Boolean(askedPhone(part)) || chatKnows(part)) : null;
  if (chained) {
    const said = [];
    let face = 'smug';
    for (const part of chained) {
      const done = await instantLine(part, lang);
      if (!done) return answer(t.cant, 'aside');
      said.push(done.line);
      if (done.face === 'aside') face = 'aside';
    }
    return answer(said.join(' '), face);
  }
  // (1.16.0) "volumen al 50", "cuánta batería me queda", "qué copié", "abre el wifi": at once, not her AI
  const phone0 = words <= 9 ? askedPhone(text) : null;
  const phone = held && phone0?.what === 'clipboard' ? null : phone0; // what you copied is yours
  if (phone) {
    const done = await phoneOrder(phone, lang);
    return answer(done.line, done.face);
  }
  // gamer mode: she says so herself (host.js gamerMode), and her ears rest until it's off
  if (GAMER_ASK.test(text)) return window.host.setConfig({ gamer: true });
  // streaming mode: her co-hosting your live (stream.js), on or off
  if (dev.stream?.wants(text)) return dev.stream.set(!OFF_ASK.test(text));

  // her chat open: what you said goes into it, as if you typed it
  if (chat.open) return chat.send(text);

  // "Capri, tradúceme esto" / "dame un consejo": in her chat, where it can be read (translate.js, coach.js)
  if (dev.translate?.wants(text) || dev.coach?.wants(text)) {
    await chat.start();
    if (chat.open) chat.send(text);
    return;
  }

  // what her chat does right away when you ask it plainly (music, volume, an app, a timer…)
  // (a bare app name, "el spotify": said as "abre spotify", the open command her chat knows)
  const asking = bareApp(text, lang) || text;
  const asked = chat.asked(asking);
  // "Capri, mira mi pantalla": her look (Android asks first)
  if (!held && (asked?.kind === 'look' || LOOK_ASK.test(text))) {
    return dev.look?.once();
  }
  if (asked && !['look', 'close', 'files', 'shot'].includes(asked.kind)) {
    chat.listApps();
    const done = await chat.doNow(asked).catch(() => null);
    if (done?.line) return answer(done.line, done.face || 'smug');
    // something to do on the phone that didn't work: said so, not a long wait for her AI
    // (an open that found nothing: a question for her AI would only wait for nothing)
    if (['media', 'music', 'youtube', 'pc', 'open'].includes(asked.kind)) return answer(t.cant, 'aside');
  }

  // locked: her AI knows your memory and your chat, so it waits for the lock
  if (held) return answer(held, 'aside');
  // anything else: a question for her AI, answered short, to be said out loud
  const status = await window.host.chatStatus().catch(() => ({ ok: false }));
  if (!current()) return;
  // (1.18) no internet and no local AI: said out loud, what she can't do now and what still works (offline-core.js)
  const gate = offlineGate({ text, lang, local: status.local });
  if (gate) return answer(gate.line, 'aside');
  if (!status.ok) return chat.start(); // nothing to talk with yet: her setup
  panel.say({ kind: 'info', face: 'aside', line: t.thinking, quote: text, hold: null });
  const id = Date.now();
  const house = dev.home?.brainText || ''; // (1.14.0) her house, when it's connected: her AI may end with a [[home: …]] tag
  const note = `(Note for you, never repeat it: this was said out loud and your answer will be read out loud, so answer in one to three short sentences, plain words, no lists. ${chat.languageNote()}${house ? ` ${house}` : ''})`;
  const callNote = live ? dev.callmode?.note() : '';
  const messages = [
    { role: 'system', content: chat.persona() },
    ...chat.history.slice(-20),
    { role: 'user', content: `${text}\n\n${callNote ? `(Note for you, never repeat it: ${callNote} ${chat.languageNote()})` : note}` },
  ];
  // a slow answer (the free AI gives one every 45 s): she says out loud that she heard you
  const waits = [5000, 22000].map((ms, i) => setTimeout(() => answer(t.wait[i], 'aside', text, true, null, null, { id: `wait-${turn}-${i}` }), ms));
  // (Emma: the panel stayed on «…» forever) no answer in 40 s: a failure, and the panel says so
  let guard;
  const timedOut = new Promise((r) => { guard = setTimeout(() => r({ ok: false, error: 'timeout' }), 40000); });
  // her voice starts on her answer's first sentence, and her panel shows it, while her AI writes the rest
  const voiceId = `answer-${turn}`;
  inFlight = { id, voiceId };
  // (not with her house connected: what it did may replace the answer, so that one is said whole, at the end)
  const aloud = !house && dev.chatVoice;
  if (aloud) aloud.follow(id, voiceId, true);
  let written = '';
  const off = on('chat:delta', ({ id: sid, text: piece } = {}) => {
    if (sid !== id || !current()) return;
    written += String(piece || '');
    const now = clean(written).replace(/\[+$/, '').trim(); // (no tag of hers, not even half of one)
    if (!now) return;
    // she's answering: no «let me think» over it, and no 40 s limit (host.js watches an answer that stops)
    clearTimeout(guard);
    waits.forEach(clearTimeout);
    if (chat.open) return;
    if (shown && panel.current === shown) write(now);
    else if (panel.say({ kind: 'info', face: 'aside', line: now, quote: text, hold: null })) shown = panel.current;
  });
  let res = await Promise.race([
    window.host.chatSend({ id, messages }).catch((err) => ({ ok: false, error: err.message })),
    timedOut,
  ]).finally(() => { clearTimeout(guard); waits.forEach(clearTimeout); off?.(); });
  if (res?.error === 'timeout') window.host.chatStop?.(id); // given up on: not left running
  // (another conversation meanwhile: stopped too; a newer request or the call ending already did)
  if (!current()) return inFlight?.id === id ? stopAsking() : undefined;
  if (inFlight?.id === id) inFlight = null;
  // (what she already wrote stays her answer, even if the end of it didn't come)
  if (!res?.ok && clean(written)) res = { ok: true, text: written };
  if (!res?.ok) {
    dev.chatVoice?.end?.(voiceId);
    return answer(t.failed, 'wide');
  }
  // (1.14.0) what her AI turned on or off at home with its tag: done (clean() drops the tag from what's said)
  const acted = house ? await dev.home.fromAnswer(res.text).catch(() => null) : null;
  if (!current()) return;
  if (acted?.line) {
    return answer(acted.line, acted.face);
  }
  const said = clean(res.text) || '…';
  chat.history.push({ role: 'user', content: text });
  window.dev.chatVoiceSkip = true; // (said by answer(), not again by chatvoice.js)
  try { chat.remember({ role: 'assistant', content: said }); } finally { window.dev.chatVoiceSkip = false; }
  answer(said, mood(said), text, true, null, null, { via: aloud && ((line) => aloud.say(line, voiceId)) });
}

const WEATHER_SEARCH = { es: 'clima hoy', en: 'weather today', fr: 'météo aujourd’hui', pt: 'previsão do tempo hoje', ru: 'погода сегодня', vi: 'thời tiết hôm nay', ja: '今日の天気', de: 'Wetter heute', it: 'meteo oggi' };

// one of her moves, by name, with a word about it
async function moveFor(move, { capri, answer, t }) {
  const host = window.host;
  const side = capri.towardCenter?.() || 1;
  if (move === 'teleport' || move === 'satellite') {
    host.command?.(move);
    return;
  }
  if (move === 'sleep') {
    answer(t.sleepy, 'calm');
    setTimeout(() => capri.doze?.(), 2500);
    return;
  }
  if (move === 'wake') {
    await capri.rouse?.();
    return answer(t.awake, 'laugh');
  }
  if (move === 'dance') {
    answer(t.dance, 'laugh');
    // her dance, drawn cel by cel (poses.js), when it's in
    if (window.dev?.poses?.has('dance') && await window.dev.poses.play('dance', { hold: 7000 })) return;
    for (const [act, ms] of [['spin', 0], ['hop', 1300], ['split', 2300], ['victory', 3700]]) setTimeout(() => capri.perform?.(act, side), ms);
    return;
  }
  answer(pick(t.moves), 'laugh', '', false);
  setTimeout(() => capri.perform?.(move, side), 300);
}

// what TTS reads: no tags, no markdown, no emoji
function spoken(line) {
  return String(line)
    .replace(/\[\[[^\]]*\]\]/g, '')
    .replace(/[*_`#>~]/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}
