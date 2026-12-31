// "Capri, manda esto a mi compu" (1.17.0): the words of the phone ↔ PC link, no window and no bridge, so it runs in Node too
// (tools/tests/link-core.test.mjs). link.js does the doing (native calls); the transfer itself is Link.kt on the phone and
// link.rs on the PC (same protocol, same Wi-Fi, no server in between, nothing accepted from a device you did not pair).
//   askLink(raw):   { what:'send', to:'pc'|'phone', text } | { what:'pair', to } | { what:'unpair', to }
//                   | { what:'status', to } | { what:'check' } | { what:'code', code } | null
//   normalizeCode(s): the 24-letter pairing code, canonical (Crockford base32, no I L O U), or null
//   formatCode(c):    "ABCDEF-GHJKMN-PQRSTV-WXYZ23"
//   linkLine(lang, key, vars): her words for it

// ---------- the pairing code (what the PC shows, what you type on the phone) ----------
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 24; // 120 bits

/** "abcdef-ghjkmn pqrstv wxyz23", "capri-…" or a code with O/I/L typed by hand → the 24 canonical letters, else null. */
export function normalizeCode(raw) {
  const body = String(raw ?? '').toUpperCase().replace(/^\s*CAPRI[\s:_-]*/, '').trim();
  // spaces only between groups of six ("ABCDEF GHJKMN …"): a sentence of 24 letters is never a code
  if (/\s/.test(body) && !/^(?:\w{6}[\s-]){3}\w{6}$/.test(body)) return null;
  let t = body.replace(/[\s_-]+/g, '');
  t = t.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (t.length !== CODE_LENGTH) return null;
  for (const ch of t) if (!ALPHABET.includes(ch)) return null;
  return t;
}
export const formatCode = (code) => String(code).replace(/(.{6})(?=.)/g, '$1-');
/** The 24 letters back into their 15 bytes (the secret both sides turn into the pairing key). */
export function codeBytes(code) {
  const c = normalizeCode(code);
  if (!c) return null;
  const out = [];
  let bits = 0, acc = 0;
  for (const ch of c) {
    acc = (acc << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); acc &= (1 << bits) - 1; }
  }
  return out;
}

// ---------- the words, as the recognizer writes them (accents and capitals folded away; Japanese kept as it is) ----------
const clean = (raw) => {
  let t = String(raw ?? '')
    .normalize('NFD')
    .replace(/([\u0000-ɏЀ-ӿḀ-ỿ])\p{M}+/gu, '$1')
    .normalize('NFC') // kana with their marks back together
    .replace(/[’`´]/g, "'")
    .replace(/[¿?¡!.,;«»“”"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
  for (;;) {
    const next = t.replace(LEAD, '').trim();
    if (next === t) return t;
    t = next;
  }
};
const LEAD = /^(?:(?:capri|kapri|капри|カプリ|oye|hey|ey|ok|okay|ya|bueno|porfa|por favor|please|pls|s'il te plait|bitte|пожалуйста|puedes|podrias|puedes|can you|could you|peux tu|pode|voce pode|kannst du|puoi|ты можешь|ban co the)\s+)/u;

const WORDS = {
  pc: 'compu|computadora|computador|ordenador|pc|laptop|portatil|computer|desktop|ordi|ordinateur|notebook|rechner|computer|portatile|компьютер|комп|пк|ноутбук|may tinh|may vi tinh',
  phone: 'celular|cel|telefono|movil|phone|cellphone|mobile|smartphone|tel|telefone|handy|telefon|mobiltelefon|cellulare|телефон|смартфон|dien thoai|di dong',
  send: 'manda|mandame|mandalo|mandala|mandar|envia|enviame|enviar|enviarlo|pasa|pasalo|pasala|pasar|send|transfer|push|beam|share|envoie|envoyer|transfere|passe|balance|envia|mandar|passa|отправь|отправить|пошли|скинь|перекинь|передай|кинь|gui|chuyen|schick|schicke|sende|senden|schicken|ubertrage|uberspiel|invia|inviare|trasferisci|spedisci|mandare',
  pair: 'vincula|vincular|empareja|emparejar|conecta|conectar|enlaza|enlazar|conecte|pair|link|connect|couple|connecte|associe|relie|vincule|conectar|emparelha|свяжи|привяжи|подключи|ket noi|lien ket|verbinde|koppel|koppeln|verbinden|collega|associa|abbina',
  unpair: 'desvincula|desvincular|desconecta|desconectar|desenlaza|olvida|unpair|unlink|disconnect|forget|deconnecte|dissocie|desvincule|desconecte|отвяжи|отключи|huy lien ket|ngat ket noi|trenne|entkopple|scollega|dissocia',
  check: 'revisa|checa|mira|hay algo|check|anything|did you get|je regarde|verifie|y a t il|confira|ha algo|проверь|есть ли|kiem tra|pruf|schau|ist was|controlla|c e qualcosa',
  status: 'esta conectada|esta conectado|esta vinculada|esta vinculado|conectada|conectado|vinculada|connected|paired|linked|reachable|est elle connectee|connectee|vinculado|conectada|подключен|подключена|ket noi chua|verbunden|collegato|collegata',
};
// Japanese has no spaces: each is matched as a piece of the sentence
const JA = {
  pc: ['パソコン', 'ＰＣ', 'pc', 'コンピューター', 'コンピュータ', 'パソコン'],
  phone: ['スマホ', '携帯', 'スマートフォン', '電話', 'ケータイ'],
  send: ['送って', '送る', '送信', '転送', 'おくって', '送り'],
  pair: ['連携', 'ペアリング', 'つないで', '接続して'],
  unpair: ['連携解除', 'ペアリング解除', '切断', '接続解除'],
  check: ['確認', 'チェック'],
  status: ['つながって', '接続されて', '連携されて'],
};
const rx = (list) => new RegExp(`(?:^|\\s)(?:${list})(?=\\s|$)`, 'u');
const RX = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, rx(v)]));
const jaHas = (key, t) => JA[key].some((w) => t.includes(w));
const has = (key, t) => RX[key].test(t) || jaHas(key, t);

const PAYLOAD_LEAD = /\b(?:que diga|que dice|that says|saying|que dit|que diz|der sagt|che dice)\b|[:：]|と書いて/u;

/** What the sentence asks of the link, or null when it is anything else. */
export function askLink(raw) {
  const original = String(raw ?? '').trim();
  if (!original || original.length > 4000) return null;
  const code = normalizeCode(original);
  if (code) return { what: 'code', code };
  // "código CAPRI-ABCDEF-…" and "mi código es …": the code inside a short sentence
  const inside = original.match(/(?:[0-9A-Za-z]{6}[\s-]){3}[0-9A-Za-z]{6}/);
  if (inside && original.split(/\s+/).length <= 8 && /c[oó]d|code|код|mã|コード|kod|codice|capri/i.test(original) && normalizeCode(inside[0])) {
    return { what: 'code', code: normalizeCode(inside[0]) };
  }
  // what comes after the colon is the thing to send; it is never read as a command
  const cut = original.search(PAYLOAD_LEAD);
  const head = cut >= 0 ? original.slice(0, cut) : original;
  const payload = cut >= 0 ? original.slice(cut).replace(PAYLOAD_LEAD, '').trim().replace(/^["“«]|["”»]$/g, '').trim() : '';
  const t = clean(head);
  if (!t || t.split(' ').length > 16) return null;
  const pc = has('pc', t), phone = has('phone', t);
  if (!pc && !phone) return null;
  const to = pc && (!phone || t.search(rx(WORDS.pc)) > t.search(rx(WORDS.phone))) ? 'pc' : phone ? 'phone' : 'pc';
  if (has('unpair', t)) return { what: 'unpair', to };
  if (has('pair', t) && !has('send', t)) return { what: 'pair', to };
  if (has('status', t)) return { what: 'status', to };
  if (has('send', t)) return { what: 'send', to, text: payload.slice(0, 20000) };
  if (has('check', t) && !payload) return { what: 'check', to };
  return null;
}

// ---------- her words ----------
const LINES = {
  askCode: {
    es: 'Vale. En tu compu abre Ajustes › Celular, toca «Vincular» y escríbeme aquí el código de 24 letras que te muestra.',
    en: 'Okay. On your PC open Settings › Phone, tap “Pair” and type the 24-letter code it shows right here.',
    fr: 'D’accord. Sur ton PC, ouvre Réglages › Téléphone, touche « Associer » et écris ici le code de 24 lettres.',
    pt: 'Certo. No seu PC abra Ajustes › Celular, toque em «Vincular» e escreva aqui o código de 24 letras.',
    ru: 'Хорошо. На компьютере открой Настройки › Телефон, нажми «Связать» и напиши мне здесь код из 24 букв.',
    vi: 'Được. Trên máy tính, mở Cài đặt › Điện thoại, bấm «Liên kết» rồi gõ mã 24 ký tự vào đây.',
    ja: 'わかった。PCで 設定 › スマホ を開いて「連携」を押し、出てくる24文字のコードをここに書いてね。',
    de: 'Okay. Öffne am PC Einstellungen › Handy, tippe auf „Koppeln“ und schreib den 24-stelligen Code hierher.',
    it: 'Va bene. Sul PC apri Impostazioni › Telefono, tocca «Collega» e scrivi qui il codice di 24 lettere.',
  },
  askCodePc: {
    es: 'Vale. Toca «Vincular» aquí en Ajustes › Celular y escribe el código que sale en Capri de tu teléfono (di «vincula mi compu» allá).',
    en: 'Okay. Tap “Pair” here in Settings › Phone and type the code into Capri on your phone (say “pair my PC” there).',
    fr: 'D’accord. Touche « Associer » ici dans Réglages › Téléphone et écris le code dans Capri sur ton téléphone.',
    pt: 'Certo. Toque em «Vincular» aqui em Ajustes › Celular e escreva o código no Capri do seu celular.',
    ru: 'Хорошо. Нажми «Связать» здесь в Настройки › Телефон и введи код в Capri на телефоне.',
    vi: 'Được. Bấm «Liên kết» ở Cài đặt › Điện thoại và nhập mã vào Capri trên điện thoại.',
    ja: 'わかった。ここの 設定 › スマホ で「連携」を押して、スマホのCapriにコードを入力してね。',
    de: 'Okay. Tippe hier in Einstellungen › Handy auf „Koppeln“ und gib den Code in Capri auf dem Handy ein.',
    it: 'Va bene. Tocca «Collega» qui in Impostazioni › Telefono e scrivi il codice in Capri sul telefono.',
  },
  paired: {
    es: 'Listo, «{name}» quedó vinculada. Di «manda esto a mi compu» cuando quieras.',
    en: 'Done, “{name}” is paired. Say “send this to my PC” whenever you like.',
    fr: 'C’est fait, « {name} » est associé. Dis « envoie ça à mon PC » quand tu veux.',
    pt: 'Pronto, «{name}» foi vinculado. Diga «manda isso pro meu PC» quando quiser.',
    ru: 'Готово, «{name}» связан. Скажи «отправь это на мой компьютер», когда захочешь.',
    vi: 'Xong, «{name}» đã được liên kết. Cứ nói «gửi cái này sang máy tính» khi cần.',
    ja: 'できた、「{name}」と連携したよ。「これをPCに送って」と言ってね。',
    de: 'Fertig, „{name}“ ist gekoppelt. Sag „schick das an meinen PC“, wann du willst.',
    it: 'Fatto, «{name}» è collegato. Di’ «manda questo al mio PC» quando vuoi.',
  },
  badCode: {
    es: 'Ese código no sirve: ya venció o está mal escrito. Genera uno nuevo en la compu (dura 3 minutos).',
    en: 'That code doesn’t work: it expired or has a typo. Make a new one on the PC (it lasts 3 minutes).',
    fr: 'Ce code ne marche pas : il a expiré ou il y a une faute. Génère-en un autre sur le PC (3 minutes).',
    pt: 'Esse código não serve: venceu ou está errado. Gere outro no PC (dura 3 minutos).',
    ru: 'Этот код не подходит: он истёк или с опечаткой. Создай новый на компьютере (действует 3 минуты).',
    vi: 'Mã này không dùng được: hết hạn hoặc gõ sai. Hãy tạo mã mới trên máy tính (3 phút).',
    ja: 'そのコードは使えないよ。期限切れか打ち間違い。PCで作り直してね（3分間有効）。',
    de: 'Der Code funktioniert nicht: abgelaufen oder vertippt. Erzeuge am PC einen neuen (3 Minuten gültig).',
    it: 'Quel codice non va: scaduto o scritto male. Generane uno nuovo sul PC (dura 3 minuti).',
  },
  notFound: {
    es: 'No encuentro tu compu en este Wi-Fi. Revisa que esté prendida, con Capri abierta y en la misma red.',
    en: 'I can’t find your PC on this Wi-Fi. Check it is on, with Capri open, and on the same network.',
    fr: 'Je ne trouve pas ton PC sur ce Wi-Fi. Vérifie qu’il est allumé, avec Capri ouverte, sur le même réseau.',
    pt: 'Não encontro seu PC neste Wi-Fi. Veja se está ligado, com o Capri aberto e na mesma rede.',
    ru: 'Не нахожу компьютер в этом Wi-Fi. Проверь, что он включён, Capri открыта и сеть та же.',
    vi: 'Mình không thấy máy tính trong Wi-Fi này. Hãy kiểm tra máy đang bật, mở Capri và cùng mạng.',
    ja: 'このWi-FiでPCが見つからないよ。電源とCapriが開いていて、同じネットワークか確認してね。',
    de: 'Ich finde deinen PC in diesem WLAN nicht. Prüfe, ob er an ist, Capri offen und im selben Netz.',
    it: 'Non trovo il tuo PC su questo Wi-Fi. Controlla che sia acceso, con Capri aperta e nella stessa rete.',
  },
  needPair: {
    es: 'Primero vincula tu compu: di «vincula mi compu» y sigue los pasos. Sin eso no envío nada.',
    en: 'Pair your PC first: say “pair my PC” and follow the steps. Until then I send nothing.',
    fr: 'Associe d’abord ton PC : dis « associe mon PC » et suis les étapes. Sinon je n’envoie rien.',
    pt: 'Vincule seu PC primeiro: diga «vincula meu PC» e siga os passos. Sem isso não envio nada.',
    ru: 'Сначала свяжи компьютер: скажи «свяжи мой компьютер» и следуй шагам. Без этого я ничего не отправляю.',
    vi: 'Hãy liên kết máy tính trước: nói «liên kết máy tính» và làm theo. Chưa liên kết thì mình không gửi gì.',
    ja: 'まずPCと連携してね。「PCと連携して」と言って手順に従ってね。それまでは何も送らないよ。',
    de: 'Koppel zuerst deinen PC: sag „koppel meinen PC“ und folge den Schritten. Vorher sende ich nichts.',
    it: 'Prima collega il tuo PC: di’ «collega il mio PC» e segui i passi. Finché non lo fai non invio nulla.',
  },
  needPairPc: {
    es: 'Primero vincula tu celular: en Ajustes › Celular toca «Vincular» y escribe el código en Capri del teléfono. Sin eso no envío nada.',
    en: 'Pair your phone first: in Settings › Phone tap “Pair” and type the code into Capri on your phone. Until then I send nothing.',
    fr: 'Associe d’abord ton téléphone : Réglages › Téléphone › « Associer », puis le code dans Capri sur le téléphone.',
    pt: 'Vincule seu celular primeiro: Ajustes › Celular › «Vincular» e o código no Capri do celular.',
    ru: 'Сначала свяжи телефон: Настройки › Телефон › «Связать», затем код в Capri на телефоне.',
    vi: 'Hãy liên kết điện thoại trước: Cài đặt › Điện thoại › «Liên kết», rồi nhập mã vào Capri trên điện thoại.',
    ja: 'まずスマホと連携してね。設定 › スマホ › 「連携」を押して、スマホのCapriにコードを入力してね。',
    de: 'Koppel zuerst dein Handy: Einstellungen › Handy › „Koppeln“, dann den Code in Capri auf dem Handy eingeben.',
    it: 'Prima collega il telefono: Impostazioni › Telefono › «Collega» e il codice in Capri sul telefono.',
  },
  sent: {
    es: 'Enviado a «{name}». Le llegó por tu Wi-Fi, cifrado.',
    en: 'Sent to “{name}”. It went over your Wi-Fi, encrypted.',
    fr: 'Envoyé à « {name} ». C’est passé par ton Wi-Fi, chiffré.',
    pt: 'Enviado para «{name}». Foi pelo seu Wi-Fi, criptografado.',
    ru: 'Отправлено на «{name}» по твоему Wi-Fi, с шифрованием.',
    vi: 'Đã gửi tới «{name}» qua Wi-Fi của bạn, có mã hóa.',
    ja: '「{name}」に送ったよ。Wi-Fi経由で、暗号化されてるよ。',
    de: 'An „{name}“ gesendet. Über dein WLAN, verschlüsselt.',
    it: 'Inviato a «{name}». È passato dal tuo Wi-Fi, cifrato.',
  },
  queued: {
    es: 'Listo, «{name}» lo recibe en cuanto Capri esté abierta en su Wi-Fi (se guarda 24 horas).',
    en: 'Done, “{name}” gets it as soon as Capri is open on its Wi-Fi (kept for 24 hours).',
    fr: 'C’est prêt, « {name} » le reçoit dès que Capri est ouverte sur son Wi-Fi (gardé 24 h).',
    pt: 'Pronto, «{name}» recebe assim que o Capri estiver aberto no Wi-Fi (guardado por 24 horas).',
    ru: 'Готово, «{name}» получит это, как только Capri откроется в его Wi-Fi (хранится 24 часа).',
    vi: 'Xong, «{name}» sẽ nhận ngay khi Capri mở trong Wi-Fi (giữ 24 giờ).',
    ja: 'できた。「{name}」のCapriがWi-Fiで開いたら届くよ（24時間保管）。',
    de: 'Erledigt, „{name}“ bekommt es, sobald Capri im WLAN offen ist (24 Stunden gespeichert).',
    it: 'Fatto, «{name}» lo riceve appena Capri è aperta sul suo Wi-Fi (conservato 24 ore).',
  },
  noText: {
    es: 'No sé qué mandar. Escríbelo así: «manda a mi compu: el texto o enlace», o usa Compartir › Enviar a mi compu desde cualquier app.',
    en: 'I don’t know what to send. Write it like “send to my PC: the text or link”, or use Share › Send to my PC from any app.',
    fr: 'Je ne sais pas quoi envoyer. Écris « envoie à mon PC : le texte ou lien », ou utilise Partager › Envoyer à mon PC.',
    pt: 'Não sei o que mandar. Escreva «manda pro meu PC: o texto ou link» ou use Compartilhar › Enviar ao meu PC.',
    ru: 'Не знаю, что отправить. Напиши «отправь на компьютер: текст или ссылка» или «Поделиться › На мой компьютер».',
    vi: 'Mình không biết gửi gì. Hãy viết «gửi sang máy tính: nội dung hoặc liên kết», hoặc dùng Chia sẻ › Gửi sang máy tính.',
    ja: '何を送るかわからないよ。「PCに送って：テキストかリンク」と書くか、共有 › PCに送る を使ってね。',
    de: 'Ich weiß nicht, was ich senden soll. Schreib „schick an meinen PC: Text oder Link“ oder nutze Teilen › An meinen PC.',
    it: 'Non so cosa inviare. Scrivi «manda al mio PC: testo o link» oppure usa Condividi › Invia al mio PC.',
  },
  noTextPc: {
    es: 'No sé qué mandar. Escribe «manda a mi celular: el texto o enlace», copia algo y repítelo, o usa «Enviar al celular» en Ajustes › Celular.',
    en: 'I don’t know what to send. Write “send to my phone: the text or link”, copy something and repeat, or use “Send to phone” in Settings › Phone.',
    fr: 'Je ne sais pas quoi envoyer. Écris « envoie à mon téléphone : texte ou lien », ou « Envoyer au téléphone » dans Réglages › Téléphone.',
    pt: 'Não sei o que mandar. Escreva «manda pro meu celular: texto ou link» ou use «Enviar ao celular» em Ajustes › Celular.',
    ru: 'Не знаю, что отправить. Напиши «отправь на телефон: текст или ссылка» или «Отправить на телефон» в Настройки › Телефон.',
    vi: 'Mình không biết gửi gì. Viết «gửi sang điện thoại: nội dung» hoặc dùng «Gửi tới điện thoại» ở Cài đặt › Điện thoại.',
    ja: '何を送るかわからないよ。「スマホに送って：テキスト」か、設定 › スマホ の「スマホに送る」を使ってね。',
    de: 'Ich weiß nicht, was ich senden soll. Schreib „schick an mein Handy: Text“ oder nutze „An Handy senden“ in Einstellungen › Handy.',
    it: 'Non so cosa inviare. Scrivi «manda al mio telefono: testo» oppure usa «Invia al telefono» in Impostazioni › Telefono.',
  },
  failed: {
    es: 'No pude enviarlo: {why}',
    en: 'I couldn’t send it: {why}',
    fr: 'Je n’ai pas pu l’envoyer : {why}',
    pt: 'Não consegui enviar: {why}',
    ru: 'Не удалось отправить: {why}',
    vi: 'Mình không gửi được: {why}',
    ja: '送れなかったよ：{why}',
    de: 'Ich konnte es nicht senden: {why}',
    it: 'Non sono riuscita a inviarlo: {why}',
  },
  unpaired: {
    es: 'Listo, ya no estoy vinculada con tu {device}. Para volver a hacerlo genera un código nuevo.',
    en: 'Done, I’m no longer paired with your {device}. To pair again, make a new code.',
    fr: 'C’est fait, je ne suis plus associée à ton {device}. Pour recommencer, génère un nouveau code.',
    pt: 'Pronto, não estou mais vinculada ao seu {device}. Para vincular de novo, gere um código novo.',
    ru: 'Готово, я больше не связана с твоим устройством ({device}). Чтобы связать снова, создай новый код.',
    vi: 'Xong, mình không còn liên kết với {device} của bạn. Muốn liên kết lại hãy tạo mã mới.',
    ja: 'できた、{device}との連携を解除したよ。もう一度するには新しいコードを作ってね。',
    de: 'Erledigt, ich bin nicht mehr mit deinem {device} gekoppelt. Zum erneuten Koppeln einen neuen Code erzeugen.',
    it: 'Fatto, non sono più collegata al tuo {device}. Per ricollegarlo genera un nuovo codice.',
  },
  statusOn: {
    es: '«{name}» está vinculada y la veo en el Wi-Fi.',
    en: '“{name}” is paired and I can see it on the Wi-Fi.',
    fr: '« {name} » est associé et je le vois sur le Wi-Fi.',
    pt: '«{name}» está vinculado e eu o vejo no Wi-Fi.',
    ru: '«{name}» связан, и я вижу его в Wi-Fi.',
    vi: '«{name}» đã liên kết và mình thấy nó trong Wi-Fi.',
    ja: '「{name}」は連携済みで、Wi-Fiで見えてるよ。',
    de: '„{name}“ ist gekoppelt und ich sehe es im WLAN.',
    it: '«{name}» è collegato e lo vedo sul Wi-Fi.',
  },
  statusOff: {
    es: '«{name}» está vinculada, pero ahora no la encuentro en este Wi-Fi.',
    en: '“{name}” is paired, but I can’t find it on this Wi-Fi right now.',
    fr: '« {name} » est associé, mais je ne le trouve pas sur ce Wi-Fi.',
    pt: '«{name}» está vinculado, mas agora não o encontro neste Wi-Fi.',
    ru: '«{name}» связан, но сейчас я не нахожу его в этом Wi-Fi.',
    vi: '«{name}» đã liên kết nhưng giờ mình không thấy trong Wi-Fi này.',
    ja: '「{name}」は連携済みだけど、今このWi-Fiで見つからないよ。',
    de: '„{name}“ ist gekoppelt, aber ich finde es gerade nicht in diesem WLAN.',
    it: '«{name}» è collegato, ma ora non lo trovo su questo Wi-Fi.',
  },
  statusNone: {
    es: 'Todavía no hay nada vinculado. Di «vincula mi compu» para empezar.',
    en: 'Nothing is paired yet. Say “pair my PC” to start.',
    fr: 'Rien n’est encore associé. Dis « associe mon PC » pour commencer.',
    pt: 'Ainda não há nada vinculado. Diga «vincula meu PC» para começar.',
    ru: 'Пока ничего не связано. Скажи «свяжи мой компьютер», чтобы начать.',
    vi: 'Chưa liên kết gì cả. Nói «liên kết máy tính» để bắt đầu.',
    ja: 'まだ何も連携してないよ。「PCと連携して」と言って始めてね。',
    de: 'Noch nichts gekoppelt. Sag „koppel meinen PC“, um zu starten.',
    it: 'Non c’è ancora nulla di collegato. Di’ «collega il mio PC» per iniziare.',
  },
  got: {
    es: 'Tu {device} te mandó algo: {what}. Lo tienes en las notificaciones.',
    en: 'Your {device} sent you something: {what}. It is in your notifications.',
    fr: 'Ton {device} t’a envoyé quelque chose : {what}. C’est dans tes notifications.',
    pt: 'Seu {device} te mandou algo: {what}. Está nas notificações.',
    ru: 'Твоё устройство ({device}) прислало: {what}. Это в уведомлениях.',
    vi: '{device} của bạn vừa gửi: {what}. Có trong thông báo.',
    ja: '{device}から届いたよ：{what}。通知にあるよ。',
    de: 'Dein {device} hat dir etwas geschickt: {what}. Es ist in den Benachrichtigungen.',
    it: 'Il tuo {device} ti ha mandato qualcosa: {what}. È nelle notifiche.',
  },
  gotPc: {
    es: 'Tu {device} te mandó algo: {what}. Míralo en Ajustes › Celular.',
    en: 'Your {device} sent you something: {what}. See it in Settings › Phone.',
    fr: 'Ton {device} t’a envoyé quelque chose : {what}. Regarde dans Réglages › Téléphone.',
    pt: 'Seu {device} te mandou algo: {what}. Veja em Ajustes › Celular.',
    ru: 'Твоё устройство ({device}) прислало: {what}. Смотри в Настройки › Телефон.',
    vi: '{device} của bạn vừa gửi: {what}. Xem ở Cài đặt › Điện thoại.',
    ja: '{device}から届いたよ：{what}。設定 › スマホ で見られるよ。',
    de: 'Dein {device} hat dir etwas geschickt: {what}. Sieh es in Einstellungen › Handy.',
    it: 'Il tuo {device} ti ha mandato qualcosa: {what}. Guarda in Impostazioni › Telefono.',
  },
  working: {
    es: 'Un momento…',
    en: 'One moment…',
    fr: 'Un instant…',
    pt: 'Um momento…',
    ru: 'Секунду…',
    vi: 'Đợi một chút…',
    ja: 'ちょっと待ってね…',
    de: 'Einen Moment…',
    it: 'Un attimo…',
  },
  statusPaired: {
    es: '«{name}» está vinculado.',
    en: '“{name}” is paired.',
    fr: '« {name} » est associé.',
    pt: '«{name}» está vinculado.',
    ru: '«{name}» связан.',
    vi: '«{name}» đã được liên kết.',
    ja: '「{name}」は連携済みだよ。',
    de: '„{name}“ ist gekoppelt.',
    it: '«{name}» è collegato.',
  },
  nothing: {
    es: 'No hay nada nuevo de tu compu.',
    en: 'Nothing new from your PC.',
    fr: 'Rien de nouveau de ton PC.',
    pt: 'Nada novo do seu PC.',
    ru: 'От компьютера ничего нового.',
    vi: 'Không có gì mới từ máy tính.',
    ja: 'PCから新しいものはないよ。',
    de: 'Nichts Neues von deinem PC.',
    it: 'Niente di nuovo dal tuo PC.',
  },
};
const DEVICE = {
  pc: { es: 'compu', en: 'PC', fr: 'PC', pt: 'PC', ru: 'компьютер', vi: 'máy tính', ja: 'PC', de: 'PC', it: 'PC' },
  phone: { es: 'celular', en: 'phone', fr: 'téléphone', pt: 'celular', ru: 'телефон', vi: 'điện thoại', ja: 'スマホ', de: 'Handy', it: 'telefono' },
};
export const deviceWord = (lang, which) => DEVICE[which]?.[lang] || DEVICE[which]?.en || which;

/** Her words for [key] in [lang] (English when the language is not one of the nine), with {name}, {why}, {device}, {what} filled. */
export function linkLine(lang, key, vars = {}) {
  const t = LINES[key];
  if (!t) return '';
  const text = t[lang] || t.en;
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}
export const LINE_KEYS = Object.keys(LINES);
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const lineIn = (key, lang) => LINES[key]?.[lang];

/** A short name for what arrived, for her line and the notification: "un enlace", "foto.jpg"… from {k, name, text}. */
export function describeItem(item, lang) {
  const kinds = {
    text: { es: 'un texto', en: 'a text', fr: 'un texte', pt: 'um texto', ru: 'текст', vi: 'một đoạn văn bản', ja: 'テキスト', de: 'ein Text', it: 'un testo' },
    link: { es: 'un enlace', en: 'a link', fr: 'un lien', pt: 'um link', ru: 'ссылка', vi: 'một liên kết', ja: 'リンク', de: 'ein Link', it: 'un link' },
  };
  if (item?.k === 'file') return String(item.name || 'file').slice(0, 60);
  const k = item?.k === 'link' ? 'link' : 'text';
  return kinds[k][lang] || kinds[k].en;
}

/** "text" for a plain sentence, "link" when it is only one http(s) address. */
export function kindOfText(text) {
  const t = String(text ?? '').trim();
  return /^https?:\/\/\S+$/i.test(t) ? 'link' : 'text';
}

// why a send failed, by the code Link.kt / link.rs gives (short, to go after «No pude enviarlo: …»)
const REASONS = {
  'too-big': { es: 'pasa de 25 MB.', en: 'it is over 25 MB.', fr: 'dépasse 25 Mo.', pt: 'passa de 25 MB.', ru: 'больше 25 МБ.', vi: 'quá 25 MB.', ja: '25MBを超えてるよ。', de: 'mehr als 25 MB.', it: 'supera i 25 MB.' },
  'too-long': { es: 'el texto es demasiado largo.', en: 'the text is too long.', fr: 'le texte est trop long.', pt: 'o texto é longo demais.', ru: 'текст слишком длинный.', vi: 'văn bản quá dài.', ja: 'テキストが長すぎるよ。', de: 'der Text ist zu lang.', it: 'il testo è troppo lungo.' },
  empty: { es: 'no hay nada que enviar.', en: 'there is nothing to send.', fr: 'il n’y a rien à envoyer.', pt: 'não há nada para enviar.', ru: 'нечего отправлять.', vi: 'không có gì để gửi.', ja: '送るものがないよ。', de: 'es gibt nichts zu senden.', it: 'non c’è nulla da inviare.' },
  disk: { es: 'el otro lado no pudo guardarlo.', en: 'the other side could not save it.', fr: 'l’autre appareil n’a pas pu l’enregistrer.', pt: 'o outro lado não conseguiu salvar.', ru: 'другое устройство не смогло сохранить.', vi: 'thiết bị kia không lưu được.', ja: '相手が保存できなかったよ。', de: 'die Gegenseite konnte es nicht speichern.', it: 'l’altro dispositivo non ha potuto salvarlo.' },
  refused: { es: 'el otro lado lo rechazó.', en: 'the other side refused it.', fr: 'l’autre appareil l’a refusé.', pt: 'o outro lado recusou.', ru: 'другое устройство отклонило.', vi: 'thiết bị kia từ chối.', ja: '相手が受け取らなかったよ。', de: 'die Gegenseite hat es abgelehnt.', it: 'l’altro dispositivo l’ha rifiutato.' },
  full: { es: 'la compu ya tiene 5 celulares vinculados.', en: 'the PC already has 5 phones paired.', fr: 'le PC a déjà 5 téléphones associés.', pt: 'o PC já tem 5 celulares vinculados.', ru: 'к компьютеру уже привязано 5 телефонов.', vi: 'máy tính đã liên kết 5 điện thoại.', ja: 'PCにはすでに5台連携されてるよ。', de: 'am PC sind schon 5 Handys gekoppelt.', it: 'il PC ha già 5 telefoni collegati.' },
  unreadable: { es: 'no pude leer ese archivo.', en: 'I could not read that file.', fr: 'je n’ai pas pu lire ce fichier.', pt: 'não consegui ler esse arquivo.', ru: 'не удалось прочитать файл.', vi: 'không đọc được tệp này.', ja: 'そのファイルを読めなかったよ。', de: 'ich konnte die Datei nicht lesen.', it: 'non sono riuscita a leggere il file.' },
  'bad-answer': { es: 'la compu contestó algo raro.', en: 'the other side answered something odd.', fr: 'l’autre appareil a répondu bizarrement.', pt: 'o outro lado respondeu algo estranho.', ru: 'ответ был странным.', vi: 'phản hồi lạ.', ja: '変な返事が来たよ。', de: 'die Antwort war seltsam.', it: 'la risposta era strana.' },
  other: { es: 'algo falló.', en: 'something went wrong.', fr: 'quelque chose a échoué.', pt: 'algo deu errado.', ru: 'что-то пошло не так.', vi: 'có lỗi xảy ra.', ja: '何かうまくいかなかったよ。', de: 'etwas ist schiefgelaufen.', it: 'qualcosa è andato storto.' },
};
export const REASON_CODES = Object.keys(REASONS);
export const reasonIn = (code, lang) => REASONS[code]?.[lang];
/** [code] (or any other text) → a short reason in her language. */
export const reasonLine = (lang, code) => (REASONS[code] || REASONS.other)[lang] || (REASONS[code] || REASONS.other).en;
