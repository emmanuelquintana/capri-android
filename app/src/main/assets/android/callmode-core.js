// Modo llamada (1.17, community: "un modo llamada donde podamos hablar con Capri de forma fluida como una llamada real,
// que no siempre espere nuestras respuestas, que tenga iniciativa y no repita tanto las mismas frases").
// The live conversation (Ears.kt) already keeps her mic open; this is what makes it feel like a call: when you go quiet she
// takes the initiative (a follow-up, a question, something of hers), never the same line twice, and she knows when you hang up.
// No window and no network in here (Node tests: tools/tests/callmode-core.test.mjs).

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();

// "cuelga", "hang up", "bye" said alone or as the end of a short sentence: the call ends
const BYE = [
  /^(?:ok |okay |bueno |bien |vale )?(?:cuelga|colgar|cuelgo|termina(?:r)? la llamada|termina(?:mos)? la llamada|fin de la llamada|corta la llamada|cortar|adios|chao|chau|hasta luego|nos vemos|hablamos luego|luego hablamos|me voy)(?: capri| ya| por ahora)?$/,
  /^(?:ok |okay |alright |well )?(?:hang up|end (?:the )?call|bye(?: bye)?|goodbye|good bye|see you|see you later|talk (?:to you )?later|gotta go|i have to go)(?: capri| now| for now)?$/,
  /^(?:raccroche|fin de l appel|termine l appel|au revoir|salut|a plus|a bientot|je dois y aller)(?: capri)?$/,
  /^(?:desliga|encerrar a chamada|encerra a chamada|tchau|ate logo|ate mais|falou|preciso ir)(?: capri)?$/,
  /^(?:auflegen|beende den anruf|anruf beenden|tschuss|tschus|bis spater|auf wiedersehen|ciao)(?: capri)?$/,
  /^(?:riaggancia|termina la chiamata|fine chiamata|arrivederci|a dopo|devo andare)(?: capri)?$/,
  /^(?:положи трубку|заверши звонок|пока|до свидания|до встречи|мне пора)(?: капри)?$/u,
  /^(?:cup may|ket thuc cuoc goi|tam biet|hen gap lai|minh phai di)(?: capri)?$/,
  /^(?:電話を切って|通話を終了|切るね|ばいばい|バイバイ|またね|さようなら|じゃあね)$/u,
];
export const wantsHangUp = (text) => {
  const raw = String(text || '').trim().toLowerCase().replace(/[\s.,!?。！？、]+/gu, '');
  const t = norm(text);
  return Boolean(t) && t.split(' ').length <= 6 && (BYE.some((re) => re.test(t)) || BYE[BYE.length - 1].test(raw));
};

// "llámame" / "modo llamada" / "hablemos en llamada": asks for the call mode
const START = /(?:modo llamada|llamada contigo|llamame|hablemos por llamada|hablemos como en una llamada|call mode|call me|let s have a call|let s talk like a call|mode appel|appelle moi|modo chamada|me liga|ligue pra mim|anrufmodus|ruf mich an|modalita chiamata|chiamami|режим звонка|позвони мне|chế độ gọi|gọi cho tôi|通話モード|私に電話して|電話で話そう)/u;
export const wantsCall = (text) => START.test(norm(text)) && !/^(?:llama|call|appelle|liga|ruf|chiama|позвони)\s+(?:a|al|to|au)\s/.test(norm(text));

// ---- she never says the same thing twice in a row -------------------------------------------------------------------
const words = (line) => norm(line).split(' ').filter((w) => w.length >= 3);

/** True when `line` says (nearly) what one of `recent` said: 70 % of its words are already there. */
export function repeats(line, recent = []) {
  const a = words(line);
  if (a.length < 3) return recent.some((r) => norm(r) === norm(line));
  const set = new Set(a);
  return recent.some((r) => {
    const b = new Set(words(r));
    if (b.size < 3) return false;
    let hit = 0;
    for (const w of set) if (b.has(w)) hit++;
    return hit / Math.max(set.size, b.size) >= 0.7;
  });
}

/** What she said lately in the call, newest last; keeps 8. */
export function remember(recent, line) {
  const out = [...recent, String(line || '').trim()].filter(Boolean);
  return out.slice(-8);
}

// ---- when she takes the initiative ----------------------------------------------------------------------------------
// After you go quiet she speaks: first after ~14 s, then each wait grows (so she doesn't nag), and after two
// unanswered ones she asks if you're still there and, a bit later, lets the call go.
export const TIMING = { first: 14000, grow: 1.6, max: 60000, checkAfter: 2, endAfter: 3 };

export function newCall(now = 0) {
  return { at: now, quietSince: now, tries: 0, lastBy: 'you', ended: false };
}

/** Updated when either of you speaks. */
export function spoke(call, by, now) {
  call.quietSince = now;
  call.lastBy = by;
  if (by === 'you') call.tries = 0;
  return call;
}

/** The wait before her next initiative, with a bit of randomness (`rand` 0..1) so it isn't a clock. */
export function waitFor(tries, rand = 0.5) {
  const base = Math.min(TIMING.max, TIMING.first * TIMING.grow ** tries);
  return Math.round(base * (0.8 + rand * 0.4));
}

/**
 * What to do now: 'idle' (nothing), 'start' (open the call with her own line), 'initiative' (she brings something up),
 * 'check' (are you still there?) or 'end' (lets the call go). Only when nobody speaks and nothing is being answered.
 */
export function next(call, { now, busy = false, rand = 0.5 } = {}) {
  if (call.ended || busy) return 'idle';
  if (now - call.quietSince < waitFor(call.tries, rand)) return 'idle';
  if (call.tries >= TIMING.endAfter) return 'end';
  if (call.tries === TIMING.checkAfter) return 'check';
  return 'initiative';
}

// the angle of each initiative: the AI is told one of these so they differ from turn to turn
export const ANGLES = [
  'ask something about the user\'s day or how they feel, tied to what you two talked about',
  'follow up on something said earlier in the conversation',
  'share a small thought, opinion or curiosity of your own, then ask what they think',
  'bring up something fun: a game, a song, a silly "what if" question',
  'notice something about the time of day or what the user might be doing, and comment on it',
  'tell a very short, light anecdote in your voice and ask if it ever happened to them',
];
export const angleFor = (tries, seed = 0) => ANGLES[(Math.abs(seed) + tries) % ANGLES.length];

/** The note added to her AI request while the call is on (English: it's a note for the model, never said). */
export function callNote({ recent = [], language = '', initiative = '' } = {}) {
  const lines = [
    'Right now you are on a live voice call with the user, like a phone call between friends. Speak out loud: one to three short natural sentences, no lists, no markdown, never read out a text.',
    'Sound like a person: react first ("ah", "mm", "oh no"), vary how you start your sentences, and do not wait for the user to lead every time. Sometimes ask back, sometimes just comment. Never repeat a phrase you already used in this call.',
  ];
  if (recent.length) lines.push(`Lines you already said in this call (do not repeat or rephrase them): ${recent.slice(-6).map((l) => `"${l.slice(0, 90)}"`).join(' | ')}`);
  if (initiative) lines.push(`The user has been quiet for a while, so take the initiative: ${initiative}.`);
  if (language) lines.push(language);
  return lines.join(' ');
}

// short fixed lines for when there's no AI to ask (or it failed), per language; picked so they don't repeat
export const LINES = {
  es: { check: ['¿Sigues ahí?', '¿Hola? ¿Me escuchas?', 'Oye, ¿todo bien por allá?'], end: ['Parece que estás ocupado, te dejo. Llámame cuando quieras.', 'Voy a colgar para no estorbar. Aquí estoy cuando quieras.'], bye: ['Va, cuídate mucho. ¡Hasta luego!', 'Ok, nos hablamos luego. ¡Besos!', '¡Chao! Aquí estaré.'], busy: ['Ahorita no puedo abrir la llamada: el micrófono está ocupado o estoy en modo juego.'], hello: ['¡Ya estoy en la llamada! Cuéntame, ¿qué tal?', '¡Hola! Ya te escucho, dime.', 'Aló, aló. ¿Cómo va tu día?'], fill: ['Mmm, déjame pensar…', 'A ver, a ver…', 'Pues mira…'] },
  en: { check: ['Are you still there?', 'Hello? Can you hear me?', 'Hey, everything okay over there?'], end: ['Looks like you\'re busy, I\'ll let you go. Call me whenever.', 'I\'ll hang up so I don\'t bother you. I\'m here when you want.'], bye: ['Okay, take care! Talk later.', 'Alright, bye for now!', 'Bye! I\'ll be here.'], busy: ['I can\'t start the call right now: the mic is busy or I\'m in game mode.'], hello: ['I\'m on the call! So, how\'s it going?', 'Hi! I can hear you, go ahead.', 'Hello, hello. How\'s your day?'], fill: ['Hmm, let me think…', 'Well, let\'s see…', 'So…'] },
  fr: { check: ['Tu es toujours là ?', 'Allô ? Tu m\'entends ?', 'Hé, tout va bien ?'], end: ['Tu as l\'air occupé, je te laisse. Rappelle-moi quand tu veux.', 'Je raccroche pour ne pas te déranger. Je suis là quand tu veux.'], bye: ['D\'accord, prends soin de toi. À plus !', 'Ok, à bientôt !', 'Salut ! Je reste là.'], hello: ['Je suis en ligne ! Alors, ça va ?', 'Salut ! Je t\'écoute, dis-moi.', 'Allô, allô. Ta journée ?'], fill: ['Hmm, laisse-moi réfléchir…', 'Voyons voir…', 'Alors…'] },
  pt: { check: ['Ainda está aí?', 'Alô? Está me ouvindo?', 'Ei, tá tudo bem aí?'], end: ['Parece que você está ocupado, vou te deixar. Me chama quando quiser.', 'Vou desligar pra não atrapalhar. Estou aqui quando quiser.'], bye: ['Tá, se cuida! Até mais.', 'Ok, tchau por agora!', 'Tchau! Fico por aqui.'], hello: ['Já estou na ligação! E aí, como vai?', 'Oi! Estou te ouvindo, fala.', 'Alô, alô. Como está o seu dia?'], fill: ['Hmm, deixa eu pensar…', 'Vamos ver…', 'Então…'] },
  de: { check: ['Bist du noch da?', 'Hallo? Hörst du mich?', 'Hey, alles okay bei dir?'], end: ['Du scheinst beschäftigt zu sein, ich lege auf. Ruf mich an, wann du willst.', 'Ich lege auf, um nicht zu stören. Ich bin da, wenn du willst.'], bye: ['Okay, pass auf dich auf! Bis später.', 'Alles klar, tschüss!', 'Tschüss! Ich bin hier.'], hello: ['Ich bin im Anruf! Na, wie geht\'s?', 'Hi! Ich höre dich, sprich.', 'Hallo, hallo. Wie läuft dein Tag?'], fill: ['Hmm, lass mich nachdenken…', 'Mal sehen…', 'Also…'] },
  it: { check: ['Ci sei ancora?', 'Pronto? Mi senti?', 'Ehi, tutto bene lì?'], end: ['Sembri occupato, ti lascio. Chiamami quando vuoi.', 'Riattacco per non disturbare. Sono qui quando vuoi.'], bye: ['Ok, stammi bene! A dopo.', 'Va bene, ciao per ora!', 'Ciao! Resto qui.'], hello: ['Sono in chiamata! Allora, come va?', 'Ciao! Ti sento, dimmi.', 'Pronto, pronto. Com\'è la giornata?'], fill: ['Mmm, fammi pensare…', 'Vediamo…', 'Allora…'] },
  ru: { check: ['Ты ещё здесь?', 'Алло? Ты меня слышишь?', 'Эй, всё в порядке?'], end: ['Похоже, ты занят, не буду мешать. Звони, когда захочешь.', 'Положу трубку, чтобы не мешать. Я здесь, когда нужно.'], bye: ['Ладно, береги себя! Пока.', 'Хорошо, до скорого!', 'Пока! Я буду тут.'], hello: ['Я на связи! Ну как ты?', 'Привет! Я тебя слышу, говори.', 'Алло, алло. Как проходит день?'], fill: ['Хм, дай подумать…', 'Так, посмотрим…', 'Ну…'] },
  vi: { check: ['Bạn còn đó không?', 'Alo? Bạn nghe mình không?', 'Này, mọi thứ ổn chứ?'], end: ['Có vẻ bạn đang bận, mình cúp máy nhé. Gọi mình khi nào bạn muốn.', 'Mình cúp máy để không làm phiền. Mình luôn ở đây.'], bye: ['Ừ, giữ gìn sức khỏe nhé! Hẹn gặp lại.', 'Được rồi, tạm biệt nhé!', 'Tạm biệt! Mình ở đây.'], hello: ['Mình đã vào cuộc gọi rồi! Dạo này sao rồi?', 'Chào! Mình nghe đây, nói đi.', 'Alo, alo. Hôm nay của bạn thế nào?'], fill: ['Ừm, để mình nghĩ…', 'Để xem nào…', 'Thì…'] },
  ja: { check: ['まだいる？', 'もしもし？聞こえてる？', 'ねえ、大丈夫？'], end: ['忙しそうだから切るね。いつでも呼んでね。', '邪魔しないように切るね。いつでもここにいるよ。'], bye: ['うん、気をつけてね！またね。', 'わかった、じゃあね！', 'ばいばい！待ってるよ。'], hello: ['通話つながったよ！どう、元気？', 'やあ！聞こえてるよ、話して。', 'もしもし。今日はどうだった？'], fill: ['うーん、ちょっと考えるね…', 'えっと…', 'そうだなあ…'] },
};

// (1.17.3) why a call she started can't hear you: said out loud once, then the call ends (callmode.js), instead of a «En llamada» that listens to nothing
const WHY = {
  es: { nomic: ['No puedo escucharte: Capri no tiene permiso del micrófono. Dáselo en los ajustes del teléfono y vuelve a llamarme.'], nomodel: ['No puedo escucharte todavía: falta bajar el modelo de voz. Conéctate a Wi-Fi, espera a que termine y vuelve a llamarme.'], error: ['El micrófono no me deja escucharte ahora. Cierra otras apps que lo usen y vuelve a llamarme.'] },
  en: { nomic: ['I can\'t hear you: Capri has no microphone permission. Allow it in the phone\'s settings and call me again.'], nomodel: ['I can\'t hear you yet: the voice model is still missing. Connect to Wi-Fi, wait for it to finish and call me again.'], error: ['The microphone won\'t let me hear you right now. Close other apps that use it and call me again.'] },
  fr: { nomic: ['Je ne t\'entends pas : Capri n\'a pas la permission du micro. Autorise-la dans les réglages du téléphone et rappelle-moi.'], nomodel: ['Je ne t\'entends pas encore : le modèle vocal manque. Connecte-toi au Wi-Fi, attends la fin du téléchargement et rappelle-moi.'], error: ['Le micro ne me laisse pas t\'écouter pour l\'instant. Ferme les autres applis qui l\'utilisent et rappelle-moi.'] },
  pt: { nomic: ['Não consigo te ouvir: o Capri não tem permissão do microfone. Permita nas configurações do telefone e me chame de novo.'], nomodel: ['Ainda não consigo te ouvir: falta baixar o modelo de voz. Conecte ao Wi-Fi, espere terminar e me chame de novo.'], error: ['O microfone não me deixa te ouvir agora. Feche outros apps que o usam e me chame de novo.'] },
  de: { nomic: ['Ich kann dich nicht hören: Capri hat keine Mikrofon-Berechtigung. Erlaube sie in den Handy-Einstellungen und ruf mich nochmal an.'], nomodel: ['Ich kann dich noch nicht hören: das Sprachmodell fehlt noch. Verbinde dich mit WLAN, warte bis es fertig ist und ruf mich nochmal an.'], error: ['Das Mikrofon lässt mich dich gerade nicht hören. Schließe andere Apps, die es nutzen, und ruf mich nochmal an.'] },
  it: { nomic: ['Non riesco a sentirti: Capri non ha il permesso del microfono. Consentilo nelle impostazioni del telefono e richiamami.'], nomodel: ['Non riesco ancora a sentirti: manca il modello vocale. Collegati al Wi-Fi, aspetta che finisca e richiamami.'], error: ['Il microfono non mi lascia sentirti adesso. Chiudi le altre app che lo usano e richiamami.'] },
  ru: { nomic: ['Я тебя не слышу: у Capri нет доступа к микрофону. Разреши его в настройках телефона и позвони мне снова.'], nomodel: ['Я пока тебя не слышу: не хватает голосовой модели. Подключись к Wi-Fi, дождись загрузки и позвони снова.'], error: ['Микрофон сейчас не даёт мне тебя слушать. Закрой другие приложения, которые его используют, и позвони снова.'] },
  vi: { nomic: ['Mình không nghe được bạn: Capri chưa có quyền micro. Hãy cấp quyền trong cài đặt điện thoại rồi gọi lại nhé.'], nomodel: ['Mình chưa nghe được bạn: còn thiếu mô hình giọng nói. Kết nối Wi-Fi, chờ tải xong rồi gọi lại nhé.'], error: ['Micro đang không cho mình nghe bạn. Hãy đóng các ứng dụng khác đang dùng micro rồi gọi lại nhé.'] },
  ja: { nomic: ['聞こえないよ：Capriにマイクの許可がないみたい。スマホの設定で許可してからもう一度呼んでね。'], nomodel: ['まだ聞こえないよ：音声モデルがまだ入ってないの。Wi-Fiにつないでダウンロードが終わったらもう一度呼んでね。'], error: ['今はマイクが使えなくて聞こえないよ。マイクを使っている他のアプリを閉じてからもう一度呼んでね。'] },
};
// (1.17.3) «busy» only existed in es/en: in the other seven the refusal was an empty line, i.e. a call that failed in silence
const BUSY = {
  es: ['Ahorita no puedo abrir la llamada: el micrófono está ocupado o estoy en modo juego.'],
  en: ['I can\'t start the call right now: the mic is busy or I\'m in game mode.'],
  fr: ['Je ne peux pas lancer l\'appel maintenant : le micro est occupé ou je suis en mode jeu.'],
  pt: ['Agora não consigo abrir a chamada: o microfone está ocupado ou estou no modo jogo.'],
  de: ['Ich kann den Anruf gerade nicht starten: das Mikrofon ist belegt oder ich bin im Spielmodus.'],
  it: ['Adesso non riesco ad avviare la chiamata: il microfono è occupato o sono in modalità gioco.'],
  ru: ['Сейчас не могу начать звонок: микрофон занят или я в игровом режиме.'],
  vi: ['Bây giờ mình chưa mở cuộc gọi được: micro đang bận hoặc mình đang ở chế độ chơi game.'],
  ja: ['今は通話を始められないよ：マイクが使用中か、ゲームモードだよ。'],
};
for (const l of Object.keys(BUSY)) LINES[l].busy ||= BUSY[l];
for (const l of Object.keys(WHY)) Object.assign(LINES[l], WHY[l]);

/** What the ears' status (Ears.status) means for a call that just started: '' when she is listening (or may be soon), else a `fixed` kind. */
export function whyDeaf(status) {
  const s = String(status || '');
  if (s === 'nomic') return 'nomic';
  if (s === 'needmodel' || s === 'norecognizer') return 'nomodel';
  if (s === 'busy') return 'busy';
  if (s.startsWith('error:')) return 'error';
  return '';
}

/** One of her fixed lines of that `kind`, not one of `recent` when she has another. */
export function fixed(kind, lang, recent = [], rand = Math.random) {
  const pool = (LINES[lang] || LINES.en)[kind] || [];
  const fresh = pool.filter((l) => !repeats(l, recent));
  const from = fresh.length ? fresh : pool;
  return from.length ? from[Math.floor(rand() * from.length)] : '';
}
