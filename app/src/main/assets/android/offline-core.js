// (1.18) "Modo sin internet": with no internet, she says so plainly, says what still works, and says which
// things need the net. Words and rules only: no window, no imports, so it runs in Node too
// (tools/tests/offline-core.test.mjs). asks.js, appchat.js, listen.js and capri/.../chat.js ask it before they
// send anything to her AI, and only when the phone says it is offline (navigator.onLine === false) and no
// local AI is answering. When online nothing here changes what she does.
//   LANGS:                           the 9 app languages
//   NEEDS:                           what a message can need from the internet ('ai' = a free question for her AI)
//   isOffline(nav):                  true only when nav.onLine === false
//   needOf(text):                    'music' | 'web' | 'news' | 'weather' | 'mail' | 'image' | 'translate' | 'ai'
//   CAN, NO:                         per language: what keeps working offline; the sentence per need that says she can't do it now
//   offlineLine(lang, need):         the NO sentence, then what still works
//   askedOffline(text):              "¿qué puedes hacer sin internet?", "modo sin internet" (short questions only)
//   capabilitiesLine(lang, offline): what she says when asked
//   offlineGate({ text, lang, local, nav }): the line to say instead of asking her AI, or null

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const NEEDS = ['music', 'web', 'news', 'weather', 'mail', 'image', 'translate', 'ai'];

const D = {
  es: {
    can: 'recordatorios, alarmas y temporizadores, tus listas, gastos y pagos fijos, tu agenda, tus hábitos, abrir apps, el volumen y la linterna, calculadoras y conversiones, y mi voz grabada',
    see: 'Sí puedo seguir con:', yes: 'Sí tengo internet ahora.', now: 'Ahora mismo no tengo internet.',
    without: 'Sin internet sigo con: {can}.', needs: 'Lo que sí necesita internet: música en línea, búsquedas, noticias, clima, correos, imágenes con IA y mi IA para charlar.',
    no: {
      music: 'Ahora no tengo internet, así que no puedo poner música en línea.',
      web: 'Ahora no tengo internet, así que no puedo buscar en internet.',
      news: 'Ahora no tengo internet, así que no puedo leer las noticias.',
      weather: 'Ahora no tengo internet, así que no puedo consultar el clima.',
      mail: 'Ahora no tengo internet, así que no puedo contestar correos.',
      image: 'Ahora no tengo internet, así que no puedo crear imágenes con IA.',
      translate: 'Ahora no tengo internet, así que no puedo traducir eso.',
      ai: 'Ahora no tengo internet, así que no puedo pensar con mi IA.',
    },
  },
  en: {
    can: 'reminders, alarms and timers, your lists, expenses and fixed payments, your calendar, your habits, opening apps, the volume and the flashlight, calculators and conversions, and my recorded voice',
    see: 'I can still do:', yes: 'I have internet right now.', now: 'Right now I have no internet.',
    without: 'Without internet I still do: {can}.', needs: 'What needs internet: online music, searches, news, weather, emails, AI images and my AI for chatting.',
    no: {
      music: 'I have no internet right now, so I can’t play online music.',
      web: 'I have no internet right now, so I can’t search the internet.',
      news: 'I have no internet right now, so I can’t read the news.',
      weather: 'I have no internet right now, so I can’t check the weather.',
      mail: 'I have no internet right now, so I can’t answer emails.',
      image: 'I have no internet right now, so I can’t make AI images.',
      translate: 'I have no internet right now, so I can’t translate that.',
      ai: 'I have no internet right now, so I can’t think with my AI.',
    },
  },
  fr: {
    can: 'les rappels, les alarmes et minuteurs, tes listes, tes dépenses et paiements fixes, ton agenda, tes habitudes, ouvrir les applis, le volume et la lampe torche, les calculs et conversions, et ma voix enregistrée',
    see: 'Je peux continuer avec :', yes: 'J’ai internet maintenant.', now: 'Là, tout de suite, je n’ai pas internet.',
    without: 'Sans internet, je continue avec : {can}.', needs: 'Ce qui a besoin d’internet : la musique en ligne, les recherches, les infos, la météo, les mails, les images IA et mon IA pour discuter.',
    no: {
      music: 'Là, je n’ai pas internet, donc je ne peux pas mettre de musique en ligne.',
      web: 'Là, je n’ai pas internet, donc je ne peux pas chercher sur internet.',
      news: 'Là, je n’ai pas internet, donc je ne peux pas lire les infos.',
      weather: 'Là, je n’ai pas internet, donc je ne peux pas voir la météo.',
      mail: 'Là, je n’ai pas internet, donc je ne peux pas répondre aux mails.',
      image: 'Là, je n’ai pas internet, donc je ne peux pas créer d’images avec l’IA.',
      translate: 'Là, je n’ai pas internet, donc je ne peux pas traduire ça.',
      ai: 'Là, je n’ai pas internet, donc je ne peux pas réfléchir avec mon IA.',
    },
  },
  pt: {
    can: 'lembretes, alarmes e temporizadores, suas listas, gastos e pagamentos fixos, sua agenda, seus hábitos, abrir apps, o volume e a lanterna, calculadoras e conversões, e minha voz gravada',
    see: 'Ainda consigo:', yes: 'Tenho internet agora.', now: 'Agora estou sem internet.',
    without: 'Sem internet, eu sigo com: {can}.', needs: 'O que precisa de internet: música online, buscas, notícias, clima, e-mails, imagens com IA e minha IA para conversar.',
    no: {
      music: 'Agora não tenho internet, então não consigo pôr música online.',
      web: 'Agora não tenho internet, então não consigo pesquisar na internet.',
      news: 'Agora não tenho internet, então não consigo ler as notícias.',
      weather: 'Agora não tenho internet, então não consigo ver o clima.',
      mail: 'Agora não tenho internet, então não consigo responder e-mails.',
      image: 'Agora não tenho internet, então não consigo criar imagens com IA.',
      translate: 'Agora não tenho internet, então não consigo traduzir isso.',
      ai: 'Agora não tenho internet, então não consigo pensar com a minha IA.',
    },
  },
  ru: {
    can: 'напоминания, будильники и таймеры, твои списки, траты и регулярные платежи, твой календарь, твои привычки, открытие приложений, громкость и фонарик, калькулятор и перевод единиц, и мой записанный голос',
    see: 'Могу продолжать:', yes: 'Сейчас интернет у меня есть.', now: 'Сейчас у меня нет интернета.',
    without: 'Без интернета я могу: {can}.', needs: 'Что требует интернета: музыка онлайн, поиск, новости, погода, письма, картинки с ИИ и мой ИИ для разговора.',
    no: {
      music: 'Сейчас у меня нет интернета, так что я не могу включить музыку онлайн.',
      web: 'Сейчас у меня нет интернета, так что я не могу искать в интернете.',
      news: 'Сейчас у меня нет интернета, так что я не могу почитать новости.',
      weather: 'Сейчас у меня нет интернета, так что я не могу узнать погоду.',
      mail: 'Сейчас у меня нет интернета, так что я не могу отвечать на письма.',
      image: 'Сейчас у меня нет интернета, так что я не могу создать картинку с ИИ.',
      translate: 'Сейчас у меня нет интернета, так что я не могу это перевести.',
      ai: 'Сейчас у меня нет интернета, так что я не могу думать с помощью моего ИИ.',
    },
  },
  vi: {
    can: 'nhắc việc, báo thức và hẹn giờ, danh sách của bạn, chi tiêu và khoản thanh toán cố định, lịch của bạn, thói quen của bạn, mở ứng dụng, âm lượng và đèn pin, máy tính và đổi đơn vị, và giọng nói mình đã ghi',
    see: 'Mình vẫn làm được:', yes: 'Bây giờ mình có mạng.', now: 'Bây giờ mình không có mạng.',
    without: 'Không có mạng, mình vẫn làm được: {can}.', needs: 'Những thứ cần mạng: nhạc trực tuyến, tìm kiếm, tin tức, thời tiết, email, ảnh bằng AI và AI của mình để trò chuyện.',
    no: {
      music: 'Bây giờ mình không có mạng, nên không thể mở nhạc trực tuyến.',
      web: 'Bây giờ mình không có mạng, nên không thể tìm kiếm trên internet.',
      news: 'Bây giờ mình không có mạng, nên không thể đọc tin tức.',
      weather: 'Bây giờ mình không có mạng, nên không thể xem thời tiết.',
      mail: 'Bây giờ mình không có mạng, nên không thể trả lời email.',
      image: 'Bây giờ mình không có mạng, nên không thể tạo ảnh bằng AI.',
      translate: 'Bây giờ mình không có mạng, nên không thể dịch cái đó.',
      ai: 'Bây giờ mình không có mạng, nên không thể suy nghĩ cùng AI của mình.',
    },
  },
  ja: {
    can: 'リマインダー、アラームとタイマー、あなたのリスト、支出と固定の支払い、予定、習慣、アプリを開くこと、音量と懐中電灯、電卓と単位変換、それに録音した私の声',
    see: 'でも、これは続けられるよ:', yes: '今はインターネットにつながってるよ。', now: '今はインターネットにつながってないよ。',
    without: 'インターネットがなくても続けられるのは: {can}。', needs: 'インターネットが必要なのは、オンラインの音楽、検索、ニュース、天気、メール、AIの画像、そして私とのAIチャットだよ。',
    no: {
      music: '今はインターネットがないから、オンラインの音楽はかけられないよ。',
      web: '今はインターネットがないから、ネットで検索できないよ。',
      news: '今はインターネットがないから、ニュースは読めないよ。',
      weather: '今はインターネットがないから、天気は調べられないよ。',
      mail: '今はインターネットがないから、メールには返信できないよ。',
      image: '今はインターネットがないから、AIで画像は作れないよ。',
      translate: '今はインターネットがないから、それは翻訳できないよ。',
      ai: '今はインターネットがないから、私のAIで考えることはできないよ。',
    },
  },
  de: {
    can: 'Erinnerungen, Wecker und Timer, deine Listen, Ausgaben und feste Zahlungen, dein Kalender, deine Gewohnheiten, Apps öffnen, Lautstärke und Taschenlampe, Rechner und Umrechnungen und meine aufgenommene Stimme',
    see: 'Ich kann trotzdem:', yes: 'Ich habe gerade Internet.', now: 'Gerade habe ich kein Internet.',
    without: 'Ohne Internet mache ich weiter: {can}.', needs: 'Was Internet braucht: Musik online, Suchen, Nachrichten, Wetter, E-Mails, KI-Bilder und meine KI zum Plaudern.',
    no: {
      music: 'Gerade habe ich kein Internet, also kann ich keine Musik online abspielen.',
      web: 'Gerade habe ich kein Internet, also kann ich nicht im Internet suchen.',
      news: 'Gerade habe ich kein Internet, also kann ich keine Nachrichten lesen.',
      weather: 'Gerade habe ich kein Internet, also kann ich das Wetter nicht abrufen.',
      mail: 'Gerade habe ich kein Internet, also kann ich keine E-Mails beantworten.',
      image: 'Gerade habe ich kein Internet, also kann ich keine KI-Bilder erstellen.',
      translate: 'Gerade habe ich kein Internet, also kann ich das nicht übersetzen.',
      ai: 'Gerade habe ich kein Internet, also kann ich nicht mit meiner KI denken.',
    },
  },
  it: {
    can: 'promemoria, sveglie e timer, le tue liste, spese e pagamenti fissi, la tua agenda, le tue abitudini, aprire le app, il volume e la torcia, calcolatrici e conversioni, e la mia voce registrata',
    see: 'Posso comunque:', yes: 'Ora ho internet.', now: 'Adesso non ho internet.',
    without: 'Senza internet continuo con: {can}.', needs: 'Ciò che richiede internet: musica online, ricerche, notizie, meteo, email, immagini con IA e la mia IA per chiacchierare.',
    no: {
      music: 'Adesso non ho internet, quindi non posso mettere musica online.',
      web: 'Adesso non ho internet, quindi non posso cercare su internet.',
      news: 'Adesso non ho internet, quindi non posso leggere le notizie.',
      weather: 'Adesso non ho internet, quindi non posso vedere il meteo.',
      mail: 'Adesso non ho internet, quindi non posso rispondere alle email.',
      image: 'Adesso non ho internet, quindi non posso creare immagini con l’IA.',
      translate: 'Adesso non ho internet, quindi non posso tradurlo.',
      ai: 'Adesso non ho internet, quindi non posso pensare con la mia IA.',
    },
  },
};

export const CAN = Object.fromEntries(LANGS.map((l) => [l, D[l].can]));
export const NO = Object.fromEntries(LANGS.map((l) => [l, D[l].no]));

const data = (lang) => D[lang] || D.en;

/** true only when the phone says it has no connection (navigator.onLine === false) */
export function isOffline(nav = globalThis.navigator) {
  return Boolean(nav) && nav.onLine === false;
}

// what a message needs from the internet, first match wins (translate and image before the words they share with news and web)
const NEED_RE = [
  ['translate', /tradu|translat|übersetz|переве|dịch|翻訳|訳して/iu],
  ['image', /dibuj|\bdraw|imagen|\bimage|\bpicture|\bphotos?(?!\p{L})|\bfotos?(?!\p{L})|dessin|\bbild|zeichn|disegn|immagin|рису|картин|изображени|\bvẽ|ảnh|tranh|絵|描いて|画像|イラスト/iu],
  ['music', /spotify|youtube|you tube|soundcloud|\bpon(?:me|le|ga|i)?\b[^.?!]{0,20}\b(?:m[uú]sica|canci[oó]n|canciones|disco)|\breproduce\b|\bplay (?:music|a song|some music|something)\b|mets?\b[^.?!]{0,12}\b(?:musique|chanson)|joue\b[^.?!]{0,12}\b(?:musique|chanson)|\btoca\b[^.?!]{0,12}\b(?:m[uú]sica|canci[oó]n)|toque\b[^.?!]{0,12}\b(?:m[uú]sica|can[cç][aã]o)|\bmetti\b[^.?!]{0,12}\b(?:musica|canzone)|\bsuona\b|spiel(?:e)?\b[^.?!]{0,12}\b(?:musik|lied)|включи[^.?!]{0,12}музык|поставь[^.?!]{0,12}(?:музык|песн)|(?:bật|mở|phát)[^.?!]{0,12}(?:nhạc|bài hát)|音楽|曲をかけ/iu],
  ['mail', /correo|e-?mail|gmail|\bmails?\b|courriel|correio|\bposta\b|письм|почт|thư điện tử|メール/iu],
  ['weather', /clima|\bweather\b|lluvi|llover|llueve|pron[oó]stico|temperatura|qu[eé] tiempo|tiempo (?:hace|va a hacer|har[aá]|est[aá]|de hoy|de ma[nñ]ana)|\bmeteo\b|\bmétéo\b|il fera|fait (?:chaud|froid|beau)|quel temps|hace (?:calor|fr[ií]o|fresco)|wetter|regen\b|temperatur|погод|дожд|температур|thời tiết|\bmưa\b|天気|気温|雨が|piove|previs[aã]o|tempo (?:vai|faz|est[aá])|chuva/iu],
  ['news', /not[ií]cia|notizi|nachricht|новост|tin tức|ニュース|\bnews\b|actualit|nouvelles|headline|titular|manchet|titoli/iu],
  ['web', /busca(?:r|me)?\s+(?:en|sobre)\s+(?:internet|la web|la red|google|wikipedia)|\bgoogle\b|wikipedia|wikipédia|\binvestiga|search (?:the|online)|\bsearch for\b|look (?:it )?up|on the (?:web|internet)|\bcherche\b|\brecherche\b|\bpesquis|\bprocura (?:na|no)|\bsuche\b|\brecherchier|\bcerca (?:su|online|in rete)|\bricerca\b|поищи|найди в интернете|в интернете|tìm (?:trên|kiếm)|tra cứu|ネットで|調べて|検索して|インターネットで/iu],
];

/** what a message needs from the internet: one of NEEDS; 'ai' when none of them (a free question for her AI) */
export function needOf(text) {
  const t = String(text || '');
  for (const [need, re] of NEED_RE) if (re.test(t)) return need;
  return 'ai';
}

/** the sentence that says she has no internet for this need, then what still works */
export function offlineLine(lang, need = 'ai') {
  const d = data(lang);
  const no = d.no[need] || d.no.ai;
  return `${no} ${d.see} ${d.can}.`;
}

// short questions about working without internet, in the 9 languages (max 12 words, see askedOffline)
const ASK_OFFLINE = [
  /(?:^|[\s¿¡])(?:qu[eé]|que)\s.*\bsin\s+(?:internet|conexi[oó]n|wi-?fi)|\bmodo\s+(?:sin\s+(?:internet|conexi[oó]n)|offline)|\b(?:funcionas|trabajas|sirves|puedes)\s+sin\s+(?:internet|conexi[oó]n|wi-?fi)/iu,
  /\bwhat\b.*\b(?:without|offline)\b|\b(?:do|can|does) you (?:work|function|run)\b.*\b(?:without|offline)\b|\boffline mode\b|\bwork offline\b/iu,
  /(?:^|[\s¿¡])(?:que|quoi)\s.*\bsans\s+(?:internet|connexion|wi-?fi)|\b(?:fonctionnes|marches|travailles|peux)\s+sans\s+(?:internet|connexion|wi-?fi)|\bmode\s+(?:hors[- ]ligne|sans\s+internet)|\bhors[- ]ligne\b/iu,
  /(?:^|[\s¿¡])(?:o que|que)\s.*\bsem\s+(?:internet|conex[aã]o|wi-?fi)|\b(?:funciona|funcionas|trabalha|trabalhas|consegue|consegues)\s+sem\s+(?:internet|conex[aã]o|wi-?fi)|\bmodo\s+(?:sem\s+internet|offline)|\boff-?line\b/iu,
  /(?:что|чем)[^?]*без\s+(?:интернета|интернет|сети|связи|соединения)|работаешь без|работаете без|режим[ае]? без|офлайн|оффлайн/iu,
  /(?:^|[\s¿¡])(?:bạn|mình)[^?]*không\s+(?:có\s+)?(?:internet|mạng|kết nối)|chế độ\s+(?:không\s+(?:có\s+)?(?:internet|mạng)|offline)|offline/iu,
  /(?:インターネット|ネット|通信|Wi-?Fi)(?:なし|無し|がなくても|がない)|オフライン/iu,
  /(?:^|[\s¿¡])(?:was|wie)\b[^?]*\bohne\s+(?:internet|verbindung|netz|wlan|wifi|wi-fi)|\bohne\s+(?:internet|verbindung)\b[^?]*\b(?:kannst|funktionierst|geht)|offline-?modus|\boffline\b/iu,
  /(?:^|[\s¿¡])(?:cosa|che)\s[^?]*\bsenza\s+(?:internet|connessione|rete|wi-?fi)|\bmodalit[aà]\s+(?:senza\s+internet|offline)|\boffline\b/iu,
];

/** true for «¿qué puedes hacer sin internet?», «modo sin internet», «what can you do offline»… (short questions) */
export function askedOffline(text) {
  const t = String(text || '').trim();
  if (!t || t.split(/\s+/).length > 12) return false;
  return ASK_OFFLINE.some((re) => re.test(t));
}

/** what she says when asked what she can do without internet; offline: whether the phone has none right now */
export function capabilitiesLine(lang, offline) {
  const d = data(lang);
  const head = offline ? d.now : d.yes;
  return `${head} ${d.without.replace('{can}', d.can)} ${d.needs}`;
}

/** the line to say instead of asking her AI, or null (online, or a local AI answers, or nothing to do with the net) */
export function offlineGate({ text, lang, local, nav } = {}) {
  if (local || !isOffline(nav)) return null;
  const need = needOf(text);
  return { need, line: offlineLine(lang, need) };
}
