// Visitas y retos (1.18): her words, in the nine languages of the app, and what you say to open the screen. The words of a
// visit are all FIXED lines (the visitor never says anything of their own: the code only carries a number from a short list), and
// the friend's name is the one YOU gave them. No recorded phrase exists for these yet (tools/voz/pendientes-amigos.md): bubbles only.
// Pure (no window): tools/tests/friends-words.test.mjs.

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

// g0..g5 are what the visitor "says" (GREETINGS in friends-core.js, same order); {name} is what you called your friend
export const T = {
  es: {
    arrive: '¡Mira! Llegó la Capri de {name}.', leave: 'La Capri de {name} ya se fue. Qué visita tan linda.', leaveEarly: 'Listo, ya se despidió la Capri de {name}.',
    g0: '¡Hola! Vine de visita.', g1: '¡Te mando un saludo desde la pantalla de {name}!', g2: '¡Te traje un regalito!', g3: '¡Ánimo! Tú puedes con todo.', g4: 'Vengo a echarme una siesta contigo.', g5: '¿Echamos una partida?',
    open: 'Aquí están tus amigos, sus visitas y los retos.', code: 'Eso es un código de Capri de un amigo. Lo abrí en Amigos para que decidas.', none: 'Aún no hay nadie de visita.',
  },
  en: {
    arrive: 'Look! {name}’s Capri just arrived.', leave: '{name}’s Capri has left. What a lovely visit.', leaveEarly: 'Done, {name}’s Capri said goodbye.',
    g0: 'Hi! I came to visit.', g1: 'Sending you a hello from {name}’s screen!', g2: 'I brought you a little gift!', g3: 'Keep going! You can do anything.', g4: 'I came to take a nap with you.', g5: 'Want to play a round?',
    open: 'Here are your friends, their visits and the challenges.', code: 'That is a Capri code from a friend. I opened it in Friends so you can decide.', none: 'Nobody is visiting yet.',
  },
  fr: {
    arrive: 'Regarde ! La Capri de {name} vient d’arriver.', leave: 'La Capri de {name} est repartie. Quelle belle visite.', leaveEarly: 'C’est fait, la Capri de {name} a dit au revoir.',
    g0: 'Salut ! Je suis venue te voir.', g1: 'Je t’envoie un bonjour depuis l’écran de {name} !', g2: 'Je t’ai apporté un petit cadeau !', g3: 'Courage ! Tu peux tout faire.', g4: 'Je viens faire une sieste avec toi.', g5: 'On fait une partie ?',
    open: 'Voici tes amis, leurs visites et les défis.', code: 'C’est un code Capri d’un ami. Je l’ai ouvert dans Amis pour que tu décides.', none: 'Personne ne te rend visite pour l’instant.',
  },
  pt: {
    arrive: 'Olha! A Capri de {name} chegou.', leave: 'A Capri de {name} já foi embora. Que visita linda.', leaveEarly: 'Pronto, a Capri de {name} se despediu.',
    g0: 'Oi! Vim te visitar.', g1: 'Te mando um oi da tela de {name}!', g2: 'Trouxe um presentinho pra você!', g3: 'Força! Você consegue tudo.', g4: 'Vim tirar uma soneca com você.', g5: 'Vamos jogar uma partida?',
    open: 'Aqui estão seus amigos, as visitas e os desafios.', code: 'Isso é um código da Capri de um amigo. Abri em Amigos para você decidir.', none: 'Ninguém está visitando ainda.',
  },
  ru: {
    arrive: 'Смотри! Пришла Capri {name}.', leave: 'Capri {name} ушла. Какой приятный визит.', leaveEarly: 'Готово, Capri {name} попрощалась.',
    g0: 'Привет! Я пришла в гости.', g1: 'Шлю привет с экрана {name}!', g2: 'Я принесла тебе подарочек!', g3: 'Держись! У тебя всё получится.', g4: 'Я пришла вздремнуть с тобой.', g5: 'Сыграем партию?',
    open: 'Вот твои друзья, их визиты и вызовы.', code: 'Это код Capri от друга. Я открыла его в «Друзьях», чтобы ты решила.', none: 'Пока никто не в гостях.',
  },
  vi: {
    arrive: 'Nhìn kìa! Capri của {name} vừa đến.', leave: 'Capri của {name} đã đi rồi. Một chuyến thăm thật dễ thương.', leaveEarly: 'Xong rồi, Capri của {name} đã chào tạm biệt.',
    g0: 'Chào! Mình đến chơi nè.', g1: 'Gửi lời chào từ màn hình của {name}!', g2: 'Mình mang cho bạn một món quà nhỏ!', g3: 'Cố lên! Bạn làm được hết.', g4: 'Mình đến ngủ trưa cùng bạn.', g5: 'Mình chơi một ván nhé?',
    open: 'Đây là bạn bè, các chuyến thăm và thử thách của bạn.', code: 'Đó là mã Capri của một người bạn. Mình đã mở trong Bạn bè để bạn quyết định.', none: 'Chưa có ai đến chơi.',
  },
  ja: {
    arrive: '見て！{name}さんのCapriが来たよ。', leave: '{name}さんのCapriは帰ったよ。すてきな訪問だったね。', leaveEarly: 'はい、{name}さんのCapriはバイバイしたよ。',
    g0: 'こんにちは！遊びに来たよ。', g1: '{name}さんの画面からあいさつを送るよ！', g2: 'ちいさなプレゼントを持ってきたよ！', g3: 'がんばって！あなたならできるよ。', g4: '一緒にお昼寝しに来たよ。', g5: '一勝負しない？',
    open: '友達と、訪問と、チャレンジはここだよ。', code: 'それは友達のCapriコードだよ。「友達」で開いたから、決めてね。', none: 'まだ誰も遊びに来ていないよ。',
  },
  de: {
    arrive: 'Schau! {name}s Capri ist angekommen.', leave: '{name}s Capri ist wieder gegangen. Was für ein schöner Besuch.', leaveEarly: 'Erledigt, {name}s Capri hat sich verabschiedet.',
    g0: 'Hallo! Ich bin zu Besuch.', g1: 'Ich schicke dir einen Gruß vom Bildschirm von {name}!', g2: 'Ich habe dir ein kleines Geschenk mitgebracht!', g3: 'Kopf hoch! Du schaffst alles.', g4: 'Ich komme für ein Nickerchen mit dir.', g5: 'Spielen wir eine Runde?',
    open: 'Hier sind deine Freunde, ihre Besuche und die Herausforderungen.', code: 'Das ist ein Capri-Code von einem Freund. Ich habe ihn in Freunde geöffnet, damit du entscheidest.', none: 'Gerade ist niemand zu Besuch.',
  },
  it: {
    arrive: 'Guarda! È arrivata la Capri di {name}.', leave: 'La Capri di {name} se n’è andata. Che bella visita.', leaveEarly: 'Fatto, la Capri di {name} ha salutato.',
    g0: 'Ciao! Sono venuta a trovarti.', g1: 'Ti mando un saluto dallo schermo di {name}!', g2: 'Ti ho portato un regalino!', g3: 'Forza! Puoi fare tutto.', g4: 'Vengo a farmi un riposino con te.', g5: 'Facciamo una partita?',
    open: 'Ecco i tuoi amici, le loro visite e le sfide.', code: 'Questo è un codice Capri di un amico. L’ho aperto in Amici perché tu decida.', none: 'Per ora nessuno ti fa visita.',
  },
};

const fill = (s, name) => String(s).replace(/\{name\}/g, name);
export const line = (lang, key, name = '') => fill((T[lang] || T.en)[key] || T.en[key] || '', name);
export const greetingLine = (lang, i, name = '') => line(lang, `g${Math.max(0, Math.min(5, i | 0))}`, name);

// ---------- what you say to open the screen ----------
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,;«»“”"]+/g, ' ').replace(/\s+/g, ' ').toLowerCase().trim();
const NOUN = {
  es: 'reto|retos|retar|visita|visitas|visitar|amigos|amigas', en: 'challenge|challenges|visit|visits|friends', fr: 'defi|defis|visite|visites|amis', pt: 'desafio|desafios|desafiar|visita|visitas|amigos|amigas',
  ru: 'вызов|вызовы|гости|друзья|друзей', vi: 'thu thach|ban be|khach', ja: 'チャレンジ|友達|ともだち|訪問', de: 'herausforderung|herausforderungen|besuch|besuche|freunde', it: 'sfida|sfide|visita|visite|amici',
};
const VERB = {
  es: 'abre|abrir|muestra|muestrame|ver|quiero|llevame|vamos a|a ver', en: 'open|show|see|take me|i want|let s|lets', fr: 'ouvre|montre|voir|je veux|emmene', pt: 'abre|abrir|mostra|ver|quero|me leva',
  ru: 'открой|покажи|хочу|давай', vi: 'mo|cho xem|muon|xem', ja: '開いて|見せて|やりたい|行きたい', de: 'offne|zeig|zeige|will|sehen', it: 'apri|mostra|voglio|vedere',
};
const folded = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split('|').map(fold).join('|')]));
const NOUN_F = folded(NOUN), VERB_F = folded(VERB);
/** true when this short sentence asks for the screen of friends, visits and challenges (not a story about friends). */
export function asksFriends(text) {
  const t = fold(text);
  if (!t || t.split(' ').length > 6) return false;
  return LANGS.some((l) => new RegExp(`(?:^|\\s)(?:${NOUN_F[l]})(?=\\s|$)`, 'u').test(t) && new RegExp(`(?:^|\\s)(?:${VERB_F[l]})(?=\\s|$)`, 'u').test(t));
}

// ---------- the challenge result panel (games.js) and the Amigos screen's share texts ----------
export const U = {
  es: { title: 'Reto con un amigo', you: 'Tú', them: 'Tu amigo', won: 'Ganó', lost: 'No lo logró', detail: '{n} jugadas · {s} s', wonMe: '¡Ganaste el reto!', wonThem: 'Tu amigo ganó este reto.', drawn: 'Empate.', waiting: 'Ahora mándale el reto: cuando te conteste, verás quién ganó.', shareChallenge: 'Mandar el reto', shareReply: 'Mandar mi resultado', copy: 'Copiar', copied: 'Copiado.', seeFriends: 'Ver amigos', msgChallenge: 'Te reto en Capri a «{game}». Copia todo este mensaje y pégalo en Capri › Amigos: {code}', msgReply: 'Mi resultado del reto de Capri. Pégalo en Capri › Amigos: {code}', withVisitor: 'Jugando con la Capri de {name}' },
  en: { title: 'Challenge with a friend', you: 'You', them: 'Your friend', won: 'Won', lost: 'Did not make it', detail: '{n} moves · {s} s', wonMe: 'You won the challenge!', wonThem: 'Your friend won this one.', drawn: 'A draw.', waiting: 'Now send it: when they answer, you will see who won.', shareChallenge: 'Send the challenge', shareReply: 'Send my result', copy: 'Copy', copied: 'Copied.', seeFriends: 'See friends', msgChallenge: 'I challenge you in Capri to “{game}”. Copy this whole message and paste it in Capri › Friends: {code}', msgReply: 'My result for the Capri challenge. Paste it in Capri › Friends: {code}', withVisitor: 'Playing with {name}’s Capri' },
  fr: { title: 'Défi avec un ami', you: 'Toi', them: 'Ton ami', won: 'Gagné', lost: 'Raté', detail: '{n} coups · {s} s', wonMe: 'Tu as gagné le défi !', wonThem: 'Ton ami a gagné celui-ci.', drawn: 'Égalité.', waiting: 'Envoie-le maintenant : quand il répondra, tu verras qui a gagné.', shareChallenge: 'Envoyer le défi', shareReply: 'Envoyer mon résultat', copy: 'Copier', copied: 'Copié.', seeFriends: 'Voir les amis', msgChallenge: 'Je te défie dans Capri à « {game} ». Copie tout ce message et colle-le dans Capri › Amis : {code}', msgReply: 'Mon résultat du défi Capri. Colle-le dans Capri › Amis : {code}', withVisitor: 'Tu joues avec la Capri de {name}' },
  pt: { title: 'Desafio com um amigo', you: 'Você', them: 'Seu amigo', won: 'Ganhou', lost: 'Não conseguiu', detail: '{n} jogadas · {s} s', wonMe: 'Você ganhou o desafio!', wonThem: 'Seu amigo ganhou este.', drawn: 'Empate.', waiting: 'Agora mande: quando ele responder, você verá quem ganhou.', shareChallenge: 'Mandar o desafio', shareReply: 'Mandar meu resultado', copy: 'Copiar', copied: 'Copiado.', seeFriends: 'Ver amigos', msgChallenge: 'Te desafio na Capri em «{game}». Copie esta mensagem inteira e cole em Capri › Amigos: {code}', msgReply: 'Meu resultado do desafio da Capri. Cole em Capri › Amigos: {code}', withVisitor: 'Jogando com a Capri de {name}' },
  ru: { title: 'Вызов другу', you: 'Ты', them: 'Твой друг', won: 'Победа', lost: 'Не вышло', detail: 'ходов: {n} · {s} с', wonMe: 'Ты выиграла вызов!', wonThem: 'Этот вызов выиграл друг.', drawn: 'Ничья.', waiting: 'Теперь отправь: когда друг ответит, ты увидишь, кто выиграл.', shareChallenge: 'Отправить вызов', shareReply: 'Отправить мой результат', copy: 'Копировать', copied: 'Скопировано.', seeFriends: 'К друзьям', msgChallenge: 'Бросаю тебе вызов в Capri: «{game}». Скопируй всё сообщение и вставь в Capri › Друзья: {code}', msgReply: 'Мой результат в вызове Capri. Вставь в Capri › Друзья: {code}', withVisitor: 'Играешь с Capri {name}' },
  vi: { title: 'Thử thách với bạn', you: 'Bạn', them: 'Bạn của bạn', won: 'Thắng', lost: 'Không được', detail: '{n} lượt · {s} giây', wonMe: 'Bạn đã thắng thử thách!', wonThem: 'Bạn của bạn thắng lần này.', drawn: 'Hoà.', waiting: 'Giờ hãy gửi đi: khi họ trả lời, bạn sẽ thấy ai thắng.', shareChallenge: 'Gửi thử thách', shareReply: 'Gửi kết quả của mình', copy: 'Sao chép', copied: 'Đã sao chép.', seeFriends: 'Xem bạn bè', msgChallenge: 'Mình thách bạn trong Capri chơi «{game}». Sao chép cả tin nhắn này và dán vào Capri › Bạn bè: {code}', msgReply: 'Kết quả thử thách Capri của mình. Dán vào Capri › Bạn bè: {code}', withVisitor: 'Đang chơi với Capri của {name}' },
  ja: { title: '友達とチャレンジ', you: 'あなた', them: '友達', won: '勝ち', lost: '失敗', detail: '{n}手 · {s}秒', wonMe: 'チャレンジに勝ったよ！', wonThem: '今回は友達の勝ち。', drawn: '引き分け。', waiting: '送ってみよう。返事が来たら勝敗が見られるよ。', shareChallenge: 'チャレンジを送る', shareReply: '結果を送る', copy: 'コピー', copied: 'コピーしたよ。', seeFriends: '友達を見る', msgChallenge: 'Capriで「{game}」を挑戦するよ。このメッセージ全体をコピーして、Capri › 友達 に貼ってね：{code}', msgReply: 'Capriチャレンジの結果だよ。Capri › 友達 に貼ってね：{code}', withVisitor: '{name}さんのCapriと遊んでいるよ' },
  de: { title: 'Herausforderung mit einem Freund', you: 'Du', them: 'Dein Freund', won: 'Gewonnen', lost: 'Nicht geschafft', detail: '{n} Züge · {s} s', wonMe: 'Du hast die Herausforderung gewonnen!', wonThem: 'Diesmal hat dein Freund gewonnen.', drawn: 'Unentschieden.', waiting: 'Schick es jetzt ab: Wenn er antwortet, siehst du, wer gewonnen hat.', shareChallenge: 'Herausforderung senden', shareReply: 'Mein Ergebnis senden', copy: 'Kopieren', copied: 'Kopiert.', seeFriends: 'Freunde ansehen', msgChallenge: 'Ich fordere dich in Capri zu „{game}“ heraus. Kopiere die ganze Nachricht und füge sie in Capri › Freunde ein: {code}', msgReply: 'Mein Ergebnis der Capri-Herausforderung. Füge es in Capri › Freunde ein: {code}', withVisitor: 'Du spielst mit {name}s Capri' },
  it: { title: 'Sfida con un amico', you: 'Tu', them: 'Il tuo amico', won: 'Vinto', lost: 'Non ce l’ha fatta', detail: '{n} mosse · {s} s', wonMe: 'Hai vinto la sfida!', wonThem: 'Questa l’ha vinta il tuo amico.', drawn: 'Pareggio.', waiting: 'Ora mandala: quando risponderà, vedrai chi ha vinto.', shareChallenge: 'Manda la sfida', shareReply: 'Manda il mio risultato', copy: 'Copia', copied: 'Copiato.', seeFriends: 'Vedi gli amici', msgChallenge: 'Ti sfido in Capri a «{game}». Copia tutto questo messaggio e incollalo in Capri › Amici: {code}', msgReply: 'Il mio risultato della sfida Capri. Incollalo in Capri › Amici: {code}', withVisitor: 'Giochi con la Capri di {name}' },
};
export const ui = (lang, key, vars = {}) => String((U[lang] || U.en)[key] ?? U.en[key] ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
