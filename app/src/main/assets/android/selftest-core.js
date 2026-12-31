// «¿Probamos tu configuración?» (1.17.0): real tests on top of «revísate»: she listens to your microphone for 3 seconds, tries
// your AI key with one tiny request and your Fish key with one word, and tells you what works and what doesn't. Words and verdicts
// only (no window, no bridge), so it runs in Node too (tools/tests/selftest-core.test.mjs). selftest.js does the asking.
//   analyseWav(b64):               { seconds, peak, rms } of the 16-bit WAV the microphone test records
//   micState(rec):                 'ok' | 'quiet' | 'silent' | 'none'
//   aiState(res) / fishState(res): the verdict words used below
//   report(lang, results):         { ok, bad, lines: [{ id, mark, text }], line }
//   offer(lang):                   the popup's words

const PEAK_SILENT = 2;      // a microphone that gives only zeros
const PEAK_QUIET = 1200;    // 3 s of talking that never gets past about -31 dBFS

function bytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 16-bit mono WAV (44-byte header, as Ears.record and ears.rs write it). */
export function analyseWav(b64) {
  let raw;
  try { raw = bytes(b64); } catch { return { seconds: 0, peak: 0, rms: 0 }; }
  const n = Math.max(0, (raw.length - 44) >> 1);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = view.getInt16(44 + i * 2, true);
    const a = Math.abs(v);
    if (a > peak) peak = a;
    sum += v * v;
  }
  const rate = raw.length >= 28 ? view.getUint32(24, true) || 16000 : 16000;
  return { seconds: n / rate, peak, rms: n ? Math.sqrt(sum / n) : 0 };
}

/** [rec]: what hearRecord answered ({ audio } or null) */
export function micState(rec) {
  if (!rec?.audio) return 'none';
  const { seconds, peak } = analyseWav(rec.audio);
  if (seconds < 0.5) return 'none';
  if (peak <= PEAK_SILENT) return 'silent';
  return peak < PEAK_QUIET ? 'quiet' : 'ok';
}

const AUTH = /\b40[13]\b|invalid|unauthor|incorrect|api key|nokey|nourl/i;
const QUOTA = /\b429\b|quota|exhausted|rate.?limit|billing|too many requests/i;

/** [res]: { ok, error, code } of a real chat; [free]: she uses the free AI (it was not spent on). */
export function aiState(res, free = false) {
  if (res?.ok) return free ? 'free' : 'ok';
  const text = `${res?.error || ''} ${res?.code || ''}`;
  if (/offline|network|fetch|timeout|failed to fetch/i.test(text)) return 'offline';
  if (AUTH.test(text)) return 'key';
  if (QUOTA.test(text)) return 'quota';
  return 'down';
}

/** [state]: what the Fish test answered: 'none' | 'ok' | 'badkey' | 'credit' | anything else (the network, a server) */
export function fishState(state) {
  const s = String(state || '');
  return ['none', 'ok', 'badkey', 'credit'].includes(s) ? s : 'net';
}

const S = {
  es: {
    btn: 'Probar mi configuración', title: '¿Probamos tu configuración?', body: 'Voy a escuchar tu micrófono 3 segundos (di algo en voz alta) y probar tu IA y tu voz de Fish con una sola palabra, si tienes claves propias. Casi no gasta nada.',
    go: 'Probar', later: 'Ahora no', running: 'Probando… di algo en voz alta.', close: 'Cerrar', allOk: 'Todo bien: tu configuración funciona.', some: 'Hay {n} cosas por revisar.', one: 'Hay 1 cosa por revisar.',
    mic: 'Micrófono', ears: 'Oídos', ai: 'IA', fish: 'Voz de Fish',
    r: { 'mic.ok': 'te oigo bien.', 'mic.quiet': 'te oí muy bajito: acércate o sube el micrófono.', 'mic.silent': 'solo recibo silencio: otra app lo usa, está silenciado o falta el permiso.', 'mic.none': 'no pude abrirlo (¿permiso, llamada o sin micrófono?).',
      'ears.ok': 'listos.', 'ears.off': 'apagados: actívalos en Ajustes › Voz si quieres que te escuche siempre.',
      'ai.ok': 'tu clave responde bien.', 'ai.free': 'la gratis está conectada (no gasto su turno).', 'ai.key': 'la clave fue rechazada.', 'ai.quota': 'la clave se quedó sin cuota.', 'ai.down': 'no responde ahora.', 'ai.offline': 'sin internet.',
      'fish.ok': 'tu clave funciona.', 'fish.none': 'sin clave: uso otra voz (opcional).', 'fish.badkey': 'la clave fue rechazada.', 'fish.credit': 'sin saldo.', 'fish.net': 'no pude conectar.' },
  },
  en: {
    btn: 'Test my setup', title: 'Shall we test your setup?', body: 'I will listen to your microphone for 3 seconds (say something out loud) and try your AI and your Fish voice with a single word, if you have your own keys. It costs almost nothing.',
    go: 'Test', later: 'Not now', running: 'Testing… say something out loud.', close: 'Close', allOk: 'All good: your setup works.', some: '{n} things to check.', one: '1 thing to check.',
    mic: 'Microphone', ears: 'Ears', ai: 'AI', fish: 'Fish voice',
    r: { 'mic.ok': 'I hear you fine.', 'mic.quiet': 'I heard you very quietly: get closer or turn the microphone up.', 'mic.silent': 'I only get silence: another app has it, it is muted or the permission is missing.', 'mic.none': 'I could not open it (permission, a call or no microphone?).',
      'ears.ok': 'ready.', 'ears.off': 'off: turn them on in Settings › Voice if you want me to always listen.',
      'ai.ok': 'your key answers fine.', 'ai.free': 'the free one is connected (I do not spend its turn).', 'ai.key': 'the key was rejected.', 'ai.quota': 'the key ran out of quota.', 'ai.down': 'it is not answering now.', 'ai.offline': 'no internet.',
      'fish.ok': 'your key works.', 'fish.none': 'no key: I use another voice (optional).', 'fish.badkey': 'the key was rejected.', 'fish.credit': 'no balance.', 'fish.net': 'I could not connect.' },
  },
  fr: {
    btn: 'Tester ma configuration', title: 'On teste ta configuration ?', body: 'Je vais écouter ton micro 3 secondes (dis quelque chose à voix haute) et tester ton IA et ta voix Fish avec un seul mot, si tu as tes propres clés. Ça ne coûte presque rien.',
    go: 'Tester', later: 'Pas maintenant', running: 'Test… dis quelque chose à voix haute.', close: 'Fermer', allOk: 'Tout va bien : ta configuration fonctionne.', some: '{n} points à vérifier.', one: '1 point à vérifier.',
    mic: 'Micro', ears: 'Oreilles', ai: 'IA', fish: 'Voix Fish',
    r: { 'mic.ok': 'je t’entends bien.', 'mic.quiet': 'je t’ai entendu très bas : rapproche-toi ou monte le micro.', 'mic.silent': 'je ne reçois que du silence : une autre appli l’utilise, il est coupé ou l’autorisation manque.', 'mic.none': 'je n’ai pas pu l’ouvrir (autorisation, appel ou pas de micro ?).',
      'ears.ok': 'prêtes.', 'ears.off': 'éteintes : active-les dans Réglages › Voix si tu veux que j’écoute toujours.',
      'ai.ok': 'ta clé répond bien.', 'ai.free': 'la gratuite est connectée (je n’use pas son tour).', 'ai.key': 'la clé a été refusée.', 'ai.quota': 'la clé n’a plus de quota.', 'ai.down': 'elle ne répond pas en ce moment.', 'ai.offline': 'pas d’internet.',
      'fish.ok': 'ta clé fonctionne.', 'fish.none': 'pas de clé : j’utilise une autre voix (facultatif).', 'fish.badkey': 'la clé a été refusée.', 'fish.credit': 'plus de solde.', 'fish.net': 'je n’ai pas pu me connecter.' },
  },
  pt: {
    btn: 'Testar minha configuração', title: 'Testamos sua configuração?', body: 'Vou ouvir seu microfone por 3 segundos (diga algo em voz alta) e testar sua IA e sua voz Fish com uma só palavra, se você tem chaves próprias. Quase não gasta nada.',
    go: 'Testar', later: 'Agora não', running: 'Testando… diga algo em voz alta.', close: 'Fechar', allOk: 'Tudo certo: sua configuração funciona.', some: '{n} coisas para conferir.', one: '1 coisa para conferir.',
    mic: 'Microfone', ears: 'Ouvidos', ai: 'IA', fish: 'Voz Fish',
    r: { 'mic.ok': 'te ouço bem.', 'mic.quiet': 'te ouvi muito baixinho: chegue mais perto ou aumente o microfone.', 'mic.silent': 'só recebo silêncio: outro app usa, está mudo ou falta a permissão.', 'mic.none': 'não consegui abrir (permissão, chamada ou sem microfone?).',
      'ears.ok': 'prontos.', 'ears.off': 'desligados: ligue em Ajustes › Voz se quiser que eu sempre escute.',
      'ai.ok': 'sua chave responde bem.', 'ai.free': 'a grátis está conectada (não gasto a vez dela).', 'ai.key': 'a chave foi recusada.', 'ai.quota': 'a chave ficou sem cota.', 'ai.down': 'não responde agora.', 'ai.offline': 'sem internet.',
      'fish.ok': 'sua chave funciona.', 'fish.none': 'sem chave: uso outra voz (opcional).', 'fish.badkey': 'a chave foi recusada.', 'fish.credit': 'sem saldo.', 'fish.net': 'não consegui conectar.' },
  },
  ru: {
    btn: 'Проверить мою настройку', title: 'Проверим твою настройку?', body: 'Я послушаю микрофон 3 секунды (скажи что-нибудь вслух) и проверю твой ИИ и голос Fish одним словом, если у тебя есть свои ключи. Это почти ничего не стоит.',
    go: 'Проверить', later: 'Не сейчас', running: 'Проверяю… скажи что-нибудь вслух.', close: 'Закрыть', allOk: 'Всё хорошо: твоя настройка работает.', some: 'Нужно проверить: {n}.', one: 'Нужно проверить: 1.',
    mic: 'Микрофон', ears: 'Уши', ai: 'ИИ', fish: 'Голос Fish',
    r: { 'mic.ok': 'я тебя хорошо слышу.', 'mic.quiet': 'я слышу тебя очень тихо: подойди ближе или сделай микрофон громче.', 'mic.silent': 'я получаю только тишину: его занимает другое приложение, он выключен или нет разрешения.', 'mic.none': 'не удалось открыть (разрешение, звонок или нет микрофона?).',
      'ears.ok': 'готовы.', 'ears.off': 'выключены: включи в Настройки › Голос, если хочешь, чтобы я всегда слушала.',
      'ai.ok': 'твой ключ отвечает нормально.', 'ai.free': 'бесплатный подключён (его очередь я не трачу).', 'ai.key': 'ключ отклонён.', 'ai.quota': 'у ключа закончилась квота.', 'ai.down': 'сейчас не отвечает.', 'ai.offline': 'нет интернета.',
      'fish.ok': 'твой ключ работает.', 'fish.none': 'нет ключа: использую другой голос (необязательно).', 'fish.badkey': 'ключ отклонён.', 'fish.credit': 'нет баланса.', 'fish.net': 'не удалось подключиться.' },
  },
  vi: {
    btn: 'Thử cấu hình của tôi', title: 'Mình thử cấu hình của bạn nhé?', body: 'Mình sẽ nghe micro của bạn 3 giây (hãy nói gì đó thành tiếng) và thử AI cùng giọng Fish bằng đúng một từ, nếu bạn có khóa riêng. Gần như không tốn gì.',
    go: 'Thử', later: 'Để sau', running: 'Đang thử… hãy nói gì đó thành tiếng.', close: 'Đóng', allOk: 'Tất cả ổn: cấu hình của bạn hoạt động.', some: 'Có {n} điều cần kiểm tra.', one: 'Có 1 điều cần kiểm tra.',
    mic: 'Micro', ears: 'Đôi tai', ai: 'AI', fish: 'Giọng Fish',
    r: { 'mic.ok': 'mình nghe bạn rõ.', 'mic.quiet': 'mình nghe bạn rất nhỏ: hãy lại gần hoặc tăng micro.', 'mic.silent': 'mình chỉ nhận được im lặng: ứng dụng khác đang dùng, bị tắt tiếng hoặc thiếu quyền.', 'mic.none': 'mình không mở được (quyền, cuộc gọi hay không có micro?).',
      'ears.ok': 'sẵn sàng.', 'ears.off': 'đang tắt: bật trong Cài đặt › Giọng nói nếu muốn mình luôn lắng nghe.',
      'ai.ok': 'khóa của bạn trả lời tốt.', 'ai.free': 'bản miễn phí đã kết nối (mình không tốn lượt của nó).', 'ai.key': 'khóa bị từ chối.', 'ai.quota': 'khóa đã hết hạn mức.', 'ai.down': 'hiện không trả lời.', 'ai.offline': 'không có internet.',
      'fish.ok': 'khóa của bạn dùng được.', 'fish.none': 'không có khóa: mình dùng giọng khác (tùy chọn).', 'fish.badkey': 'khóa bị từ chối.', 'fish.credit': 'hết số dư.', 'fish.net': 'mình không kết nối được.' },
  },
  ja: {
    btn: '設定をテスト', title: '設定をテストする？', body: 'マイクを3秒聞いて（声に出して何か言ってね）、自分のキーがあればAIとFishの声を一言でテストするよ。ほとんどお金はかからないよ。',
    go: 'テスト', later: '今はいい', running: 'テスト中… 声に出して何か言ってね。', close: '閉じる', allOk: '全部だいじょうぶ：設定はちゃんと動いてるよ。', some: '確認することが{n}つあるよ。', one: '確認することが1つあるよ。',
    mic: 'マイク', ears: '耳', ai: 'AI', fish: 'Fishの声',
    r: { 'mic.ok': 'ちゃんと聞こえるよ。', 'mic.quiet': '声がとても小さいよ：近づくかマイクを上げてね。', 'mic.silent': '無音しか届かないよ：ほかのアプリが使ってるか、ミュートか、許可がないよ。', 'mic.none': '開けなかったよ（許可、通話、マイクなし？）。',
      'ears.ok': '準備OK。', 'ears.off': 'オフ：いつも聞いてほしいなら 設定 › 音声 でオンにしてね。',
      'ai.ok': 'キーは問題なく答えてるよ。', 'ai.free': '無料のAIにつながってるよ（順番は使わないよ）。', 'ai.key': 'キーが拒否されたよ。', 'ai.quota': 'キーの割り当てを使い切ったよ。', 'ai.down': '今は答えてないよ。', 'ai.offline': 'インターネットがないよ。',
      'fish.ok': 'キーは使えるよ。', 'fish.none': 'キーなし：別の声を使うよ（任意）。', 'fish.badkey': 'キーが拒否されたよ。', 'fish.credit': '残高がないよ。', 'fish.net': 'つながらなかったよ。' },
  },
  de: {
    btn: 'Meine Einrichtung testen', title: 'Sollen wir deine Einrichtung testen?', body: 'Ich höre 3 Sekunden auf dein Mikrofon (sag etwas laut) und teste deine KI und deine Fish-Stimme mit einem einzigen Wort, falls du eigene Schlüssel hast. Das kostet fast nichts.',
    go: 'Testen', later: 'Jetzt nicht', running: 'Teste… sag etwas laut.', close: 'Schließen', allOk: 'Alles gut: deine Einrichtung funktioniert.', some: '{n} Dinge zu prüfen.', one: '1 Ding zu prüfen.',
    mic: 'Mikrofon', ears: 'Ohren', ai: 'KI', fish: 'Fish-Stimme',
    r: { 'mic.ok': 'ich höre dich gut.', 'mic.quiet': 'ich höre dich sehr leise: komm näher oder dreh das Mikrofon auf.', 'mic.silent': 'ich bekomme nur Stille: eine andere App nutzt es, es ist stumm oder die Berechtigung fehlt.', 'mic.none': 'ich konnte es nicht öffnen (Berechtigung, Anruf oder kein Mikrofon?).',
      'ears.ok': 'bereit.', 'ears.off': 'aus: schalte sie unter Einstellungen › Stimme ein, wenn ich immer zuhören soll.',
      'ai.ok': 'dein Schlüssel antwortet gut.', 'ai.free': 'die kostenlose ist verbunden (ich verbrauche ihren Zug nicht).', 'ai.key': 'der Schlüssel wurde abgelehnt.', 'ai.quota': 'das Kontingent des Schlüssels ist aufgebraucht.', 'ai.down': 'sie antwortet gerade nicht.', 'ai.offline': 'kein Internet.',
      'fish.ok': 'dein Schlüssel funktioniert.', 'fish.none': 'kein Schlüssel: ich nutze eine andere Stimme (optional).', 'fish.badkey': 'der Schlüssel wurde abgelehnt.', 'fish.credit': 'kein Guthaben.', 'fish.net': 'ich konnte mich nicht verbinden.' },
  },
  it: {
    btn: 'Prova la mia configurazione', title: 'Proviamo la tua configurazione?', body: 'Ascolterò il tuo microfono per 3 secondi (di’ qualcosa ad alta voce) e proverò la tua IA e la tua voce Fish con una sola parola, se hai chiavi tue. Non costa quasi nulla.',
    go: 'Prova', later: 'Non ora', running: 'Provo… di’ qualcosa ad alta voce.', close: 'Chiudi', allOk: 'Tutto bene: la tua configurazione funziona.', some: '{n} cose da controllare.', one: '1 cosa da controllare.',
    mic: 'Microfono', ears: 'Orecchie', ai: 'IA', fish: 'Voce Fish',
    r: { 'mic.ok': 'ti sento bene.', 'mic.quiet': 'ti sento molto piano: avvicinati o alza il microfono.', 'mic.silent': 'ricevo solo silenzio: un’altra app lo usa, è disattivato o manca il permesso.', 'mic.none': 'non sono riuscita ad aprirlo (permesso, chiamata o nessun microfono?).',
      'ears.ok': 'pronte.', 'ears.off': 'spente: attivale in Impostazioni › Voce se vuoi che ascolti sempre.',
      'ai.ok': 'la tua chiave risponde bene.', 'ai.free': 'quella gratuita è collegata (non consumo il suo turno).', 'ai.key': 'la chiave è stata rifiutata.', 'ai.quota': 'la chiave ha esaurito la quota.', 'ai.down': 'ora non risponde.', 'ai.offline': 'senza internet.',
      'fish.ok': 'la tua chiave funziona.', 'fish.none': 'nessuna chiave: uso un’altra voce (facoltativo).', 'fish.badkey': 'la chiave è stata rifiutata.', 'fish.credit': 'saldo esaurito.', 'fish.net': 'non sono riuscita a connettermi.' },
  },
};


// (1.17.0) what the app's own test screen (SelfTest.kt) can also say; the same words for the phone and the PC
const EXTRA = {
  es: { 'mic.busy': 'otra cosa tiene el micrófono (una llamada, el coche o una canción): inténtalo en un momento.', 'mic.perm': 'falta el permiso del micrófono: dáselo en Ajustes del teléfono.', 'ears.model': 'falta descargar su modelo de voz (Ajustes › Voz, con Wi-Fi).', 'ears.busy': 'ocupados: una llamada o el coche tienen el micrófono.', 'ears.err': 'no arrancan: apágalos y vuélvelos a encender en Ajustes › Voz.', 'ai.skip': 'tu IA es local o propia: pruébala hablando conmigo (aquí no gasto nada).' },
  en: { 'mic.busy': 'something else has the microphone (a call, the car or a song): try again in a moment.', 'mic.perm': 'the microphone permission is missing: give it in the phone\'s Settings.', 'ears.model': 'their voice model is not downloaded yet (Settings › Voice, on Wi-Fi).', 'ears.busy': 'busy: a call or the car has the microphone.', 'ears.err': 'they do not start: turn them off and on again in Settings › Voice.', 'ai.skip': 'your AI is local or custom: try it by talking to me (I spend nothing here).' },
  fr: { 'mic.busy': 'autre chose utilise le micro (un appel, la voiture ou une chanson) : réessaie dans un instant.', 'mic.perm': 'l’autorisation du micro manque : donne-la dans les Réglages du téléphone.', 'ears.model': 'leur modèle de voix n’est pas encore téléchargé (Réglages › Voix, en Wi-Fi).', 'ears.busy': 'occupées : un appel ou la voiture ont le micro.', 'ears.err': 'elles ne démarrent pas : éteins-les et rallume-les dans Réglages › Voix.', 'ai.skip': 'ton IA est locale ou perso : essaie-la en me parlant (ici je ne dépense rien).' },
  pt: { 'mic.busy': 'outra coisa está com o microfone (uma chamada, o carro ou uma música): tente de novo em um instante.', 'mic.perm': 'falta a permissão do microfone: dê nos Ajustes do telefone.', 'ears.model': 'falta baixar o modelo de voz (Ajustes › Voz, no Wi-Fi).', 'ears.busy': 'ocupados: uma chamada ou o carro estão com o microfone.', 'ears.err': 'não iniciam: desligue e ligue de novo em Ajustes › Voz.', 'ai.skip': 'sua IA é local ou própria: teste falando comigo (aqui não gasto nada).' },
  ru: { 'mic.busy': 'микрофон занят (звонок, машина или песня): попробуй ещё раз чуть позже.', 'mic.perm': 'нет разрешения на микрофон: дай его в настройках телефона.', 'ears.model': 'не скачана модель голоса (Настройки › Голос, по Wi-Fi).', 'ears.busy': 'заняты: микрофон у звонка или у машины.', 'ears.err': 'не запускаются: выключи и снова включи в Настройки › Голос.', 'ai.skip': 'твой ИИ локальный или свой: проверь, поговорив со мной (здесь я ничего не трачу).' },
  vi: { 'mic.busy': 'có thứ khác đang dùng micro (cuộc gọi, xe hoặc một bài hát): thử lại sau một lát.', 'mic.perm': 'thiếu quyền micro: hãy cấp trong Cài đặt của điện thoại.', 'ears.model': 'chưa tải mô hình giọng nói (Cài đặt › Giọng nói, qua Wi-Fi).', 'ears.busy': 'đang bận: cuộc gọi hoặc xe đang dùng micro.', 'ears.err': 'không khởi động được: tắt rồi bật lại trong Cài đặt › Giọng nói.', 'ai.skip': 'AI của bạn là cục bộ hoặc riêng: hãy thử bằng cách nói chuyện với mình (ở đây mình không tốn gì).' },
  ja: { 'mic.busy': 'ほかのものがマイクを使ってるよ（通話、車、曲）：少ししてからもう一度ね。', 'mic.perm': 'マイクの許可がないよ：スマホの設定で許可してね。', 'ears.model': '音声モデルがまだダウンロードされてないよ（設定 › 音声、Wi-Fiで）。', 'ears.busy': '使用中：通話か車がマイクを使ってるよ。', 'ears.err': '起動しないよ：設定 › 音声 でオフにしてからオンにしてね。', 'ai.skip': 'AIはローカルか独自のものだよ：私と話して試してね（ここでは何も使わないよ）。' },
  de: { 'mic.busy': 'etwas anderes nutzt das Mikrofon (ein Anruf, das Auto oder ein Song): versuch es gleich noch einmal.', 'mic.perm': 'die Mikrofon-Berechtigung fehlt: erteile sie in den Handy-Einstellungen.', 'ears.model': 'ihr Stimmmodell ist noch nicht geladen (Einstellungen › Stimme, per WLAN).', 'ears.busy': 'belegt: ein Anruf oder das Auto hat das Mikrofon.', 'ears.err': 'sie starten nicht: schalte sie unter Einstellungen › Stimme aus und wieder ein.', 'ai.skip': 'deine KI ist lokal oder eigen: probiere sie im Gespräch mit mir (hier verbrauche ich nichts).' },
  it: { 'mic.busy': 'qualcos’altro usa il microfono (una chiamata, l’auto o una canzone): riprova tra un attimo.', 'mic.perm': 'manca il permesso del microfono: dallo nelle Impostazioni del telefono.', 'ears.model': 'manca il modello vocale (Impostazioni › Voce, con il Wi-Fi).', 'ears.busy': 'occupate: una chiamata o l’auto hanno il microfono.', 'ears.err': 'non partono: spegnile e riaccendile in Impostazioni › Voce.', 'ai.skip': 'la tua IA è locale o personale: provala parlando con me (qui non consumo nulla).' },
};
for (const l of Object.keys(EXTRA)) Object.assign(S[l].r, EXTRA[l]);

export const WORDS = S;

export const LANGS = Object.keys(S);
export const STEP_IDS = ['mic', 'ears', 'ai', 'fish'];
const GOOD = new Set(['mic.ok', 'ears.ok', 'ai.ok', 'ai.free', 'fish.ok', 'fish.none']);

/** The popup's words. */
export function offer(lang) {
  const s = S[lang] || S.en;
  return { btn: s.btn, title: s.title, body: s.body, go: s.go, later: s.later, running: s.running, close: s.close, mic: s.mic, ears: s.ears, ai: s.ai, fish: s.fish, allOk: s.allOk, some: s.some, one: s.one };
}

/**
 * [results]: [{ id: 'mic' | 'ears' | 'ai' | 'fish', key: 'mic.ok' …, extra?: a sentence of her own to say instead }].
 * ok = nothing to check; lines are for a list, line is one paragraph.
 */
export function report(lang, results = []) {
  const s = S[lang] || S.en;
  const lines = results.map((r) => {
    const good = GOOD.has(r.key);
    const text = r.extra || s.r[r.key] || '';
    return { id: r.id, good, mark: good ? '✓' : '✗', text: `${s[r.id]}: ${text}` };
  });
  const bad = lines.filter((l) => !l.good).length;
  const head = bad ? (bad === 1 ? s.one : s.some).replace('{n}', bad) : s.allOk;
  return { ok: bad === 0, bad, keys: results.map((r) => r.key), lines, line: [head, ...lines.map((l) => `${l.mark} ${l.text}`)].join('\n') };
}
