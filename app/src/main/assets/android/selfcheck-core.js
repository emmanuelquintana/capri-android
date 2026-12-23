// «Capri, revísate» (1.17.0): she looks at her own microphone, ears, permissions, volume, internet and AI, says in plain words
// what is wrong and offers ONE fix at a time that you accept with a «sí». Words only: no window, no bridge, so it runs in Node too
// (tools/tests/selfcheck-core.test.mjs). selfcheck.js gathers the facts (Doctor.kt + her AI) and does the fixes.
//   SELF_ASK:                  what you say ("revísate", "por qué no me escuchas", "check yourself", "run a self check")
//   problems(facts, ai):       [{ id, fix }] in the order that matters; [] when all is well
//   compose(lang, list):       { line, offer: { id, fix } | null }
//   fixLine(lang, kind):       'did' | 'opened' | 'failed' | 'no' | 'again'
//   kindOf(fix):               'opens' (leaves for Android's own page) or 'does' (she does it herself)

export const SELF_ASK = /(?:^|[^\p{L}])(?:rev[ií]sate|chequeate|ch[eé]cate|haz(?:te)? (?:un )?(?:diagn[oó]stico|chequeo|autodiagn[oó]stico)|(?:un )?autodiagn[oó]stico|revisa (?:que )?(?:todo )?(?:funcione|est[eé] bien)|(?:por ?qu[eé]|porque) no (?:me )?(?:escuch|oy|respond|contest|funcion)\w*|no (?:me )?(?:escuchas|oyes|entiendes|respondes|contestas)|check yourself|self[- ]?check|run (?:a )?(?:self[- ]?)?(?:check|diagnostic)s?|diagnose yourself|why (?:can'?t|don'?t|won'?t) you (?:hear|answer|respond|listen)|are you (?:ok|working)|v[ée]rifie[- ]toi|auto[- ]?diagnostic|fais (?:un )?(?:diagnostic|autodiagnostic)|pourquoi tu (?:ne )?(?:m'?[ée]coutes|r[ée]ponds|m'?entends)|verifique-se|se verifica|faz (?:um )?(?:diagn[oó]stico|autodiagn[oó]stico)|por ?que voc[eê] n[aã]o (?:me )?(?:ouve|escuta|responde)|проверь себя|диагностик\w*|почему ты (?:меня )?не (?:слышишь|отвечаешь)|t[ưự] ki[eể]m tra|ki[eể]m tra l[aạ]i b[aạ]n|sao b[aạ]n kh[oô]ng (?:nghe|tr[aả] l[oờ]i)|自己診断|自分をチェック|チェックして|どうして聞こえない|überprüf dich|selbsttest|(?:mach|führ)\w* (?:eine |einen )?(?:diagnose|selbsttest)|warum (?:hörst|antwortest) du (?:mich )?nicht|controllati|fai (?:una )?(?:diagnosi|autodiagnosi)|perch[eé] non (?:mi )?(?:senti|ascolti|rispondi))(?![\p{L}])/iu;

/** «prueba mi configuración» (1.17.0): the real tests (selftest.js), not only a look at what is saved. */
export const TEST_ASK = /(?:^|[^\p{L}])(?:prueba(?:s)? (?:mi|tu|la|el) (?:configuraci[oó]n|micr[oó]fono|mic|setup)|prob(?:ar|emos) (?:mi|tu|la|el) (?:configuraci[oó]n|micr[oó]fono)|pon(?:te)? a prueba (?:mi|tu) (?:configuraci[oó]n)|haz (?:las |unas )?pruebas|test (?:my|your|the) (?:setup|configuration|config|mic(?:rophone)?|keys?)|run (?:the |a )?tests?|teste? ma configuration|teste (?:minha|sua) configura[cç][aã]o|testar (?:minha|a) configura[cç][aã]o|проверь (?:мою )?настройк\p{L}*|протестируй (?:мои )?настройк\p{L}*|ki[eể]m tra c[aấ]u h[iì]nh|設定をテスト|設定をチェック|(?:meine |die )?(?:einstellungen|konfiguration) testen|teste (?:meine )?(?:einstellungen|konfiguration)|prova (?:la mia |la )?configurazione|testa (?:la mia )?configurazione)(?![\p{L}])/iu;

// What each thing is called, in the order she'd mention it. [what she says is wrong, her offer (when she can fix it)]
const S = {
  es: {
    ok: 'Me revisé el micrófono, los permisos, el internet y mi IA: todo está en orden.',
    head: 'Me revisé y encontré esto:',
    again: 'Dime «revísate» otra vez cuando termines.',
    did: 'Listo, ya lo hice.', opened: 'Te abrí la pantalla. Cuando termines, dime «Capri, revísate» otra vez.', failed: 'No pude hacerlo yo sola. Revísalo en los Ajustes del teléfono.', no: 'Está bien, lo dejo así.',
    p: {
      offline: ['No tengo internet.', '¿Te abro los ajustes de Wi-Fi?'],
      mic: ['No tengo permiso para usar el micrófono, por eso no te oigo.', '¿Te abro la pantalla para que me lo des?'],
      nomic: ['No encuentro un micrófono conectado, por eso no te oigo. Revisa que esté conectado y elegido en Ajustes › Voz.', ''],
      model: ['Mi modelo de voz todavía no está descargado, por eso no te oigo. Conéctate a Wi-Fi y bájalo en Ajustes › Voz.', ''],
      silence: ['Mi micrófono solo manda silencio: otra app lo está usando, está silenciado o el sistema no me deja usarlo.', '¿Te abro la pantalla de la app para revisar el permiso?'],
      busy: ['El micrófono está ocupado con una llamada o con el coche, y por eso no te oigo.', ''],
      ears: ['Mis oídos están apagados o se trabaron.', '¿Los vuelvo a encender?'],
      mute: ['El volumen del teléfono está en cero y no te oirías mi voz.', '¿Lo subo un poco?'],
      overlay: ['No puedo aparecer sobre tus apps: me falta ese permiso.', '¿Te abro la pantalla para dármelo?'],
      ai_key: ['Mi IA no tiene una clave que funcione.', '¿Uso la IA gratis mientras tanto?'],
      ai_quota: ['La clave de mi IA se quedó sin cuota por ahora.', '¿Uso la IA gratis mientras tanto?'],
      ai_down: ['Mi IA no está respondiendo ahora.', '¿Uso la IA gratis mientras tanto?'],
      saver: ['El ahorro de batería puede dormirme.', '¿Te abro la pantalla para dejarme sin restricciones?'],
    },
  },
  en: {
    ok: 'I checked my microphone, permissions, internet and AI: everything is fine.',
    head: 'I checked myself and found this:',
    again: 'Say "check yourself" again when you finish.',
    did: 'Done, I did it.', opened: 'I opened the screen. When you finish, say "Capri, check yourself" again.', failed: "I couldn't do it by myself. Check it in your phone's Settings.", no: "Okay, I'll leave it as it is.",
    p: {
      offline: ["I have no internet.", 'Want me to open the Wi-Fi settings?'],
      mic: ["I don't have permission to use the microphone, so I can't hear you.", 'Shall I open the screen so you can give it to me?'],
      nomic: ["I can't find a connected microphone, so I can't hear you. Check it is plugged in and chosen in Settings › Voice.", ''],
      model: ["My voice model isn't downloaded yet, so I can't hear you. Connect to Wi-Fi and download it in Settings › Voice.", ''],
      silence: ['My microphone only sends silence: another app is using it, it is muted or the system will not let me use it.', 'Shall I open the app screen so you can check the permission?'],
      busy: ['The microphone is busy with a call or the car, so I can’t hear you.', ''],
      ears: ['My ears are off or got stuck.', 'Should I turn them back on?'],
      mute: ["The phone's volume is at zero and you wouldn't hear me.", 'Should I turn it up a bit?'],
      overlay: ["I can't show up over your apps: I'm missing that permission.", 'Shall I open the screen so you can give it to me?'],
      ai_key: ["My AI doesn't have a key that works.", 'Should I use the free AI for now?'],
      ai_quota: ['My AI key ran out of quota for now.', 'Should I use the free AI meanwhile?'],
      ai_down: ["My AI isn't answering right now.", 'Should I use the free AI for now?'],
      saver: ['Battery saver can put me to sleep.', 'Shall I open the screen so you can set me to unrestricted?'],
    },
  },
  fr: {
    ok: 'J’ai vérifié le micro, les autorisations, internet et mon IA : tout va bien.',
    head: 'Je me suis vérifiée et j’ai trouvé ça :',
    again: 'Dis « vérifie-toi » à nouveau quand tu as fini.',
    did: 'C’est fait.', opened: 'J’ai ouvert l’écran. Quand tu as fini, redis « Capri, vérifie-toi ».', failed: 'Je n’ai pas pu le faire toute seule. Vérifie dans les Réglages du téléphone.', no: 'D’accord, je laisse comme ça.',
    p: {
      offline: ['Je n’ai pas internet.', 'Je t’ouvre les réglages Wi-Fi ?'],
      mic: ['Je n’ai pas l’autorisation d’utiliser le micro, donc je ne t’entends pas.', 'Je t’ouvre l’écran pour que tu me la donnes ?'],
      nomic: ['Je ne trouve pas de micro branché, donc je ne t’entends pas. Vérifie qu’il est branché et choisi dans Réglages › Voix.', ''],
      model: ['Mon modèle de voix n’est pas encore téléchargé, donc je ne t’entends pas. Connecte-toi au Wi-Fi et télécharge-le dans Réglages › Voix.', ''],
      silence: ['Mon micro n’envoie que du silence : une autre appli l’utilise, il est coupé ou le système ne me laisse pas l’utiliser.', 'Je t’ouvre l’écran de l’appli pour vérifier l’autorisation ?'],
      busy: ['Le micro est occupé par un appel ou la voiture, donc je ne t’entends pas.', ''],
      ears: ['Mes oreilles sont éteintes ou bloquées.', 'Je les rallume ?'],
      mute: ['Le volume du téléphone est à zéro, tu ne m’entendrais pas.', 'Je le monte un peu ?'],
      overlay: ['Je ne peux pas apparaître sur tes applis : il me manque cette autorisation.', 'Je t’ouvre l’écran pour que tu me la donnes ?'],
      ai_key: ['Mon IA n’a pas de clé qui marche.', 'J’utilise l’IA gratuite en attendant ?'],
      ai_quota: ['La clé de mon IA n’a plus de quota pour le moment.', 'J’utilise l’IA gratuite en attendant ?'],
      ai_down: ['Mon IA ne répond pas en ce moment.', 'J’utilise l’IA gratuite en attendant ?'],
      saver: ['L’économiseur de batterie peut m’endormir.', 'Je t’ouvre l’écran pour me mettre sans restriction ?'],
    },
  },
  pt: {
    ok: 'Verifiei o microfone, as permissões, a internet e minha IA: está tudo certo.',
    head: 'Me verifiquei e encontrei isto:',
    again: 'Diga «verifique-se» de novo quando terminar.',
    did: 'Pronto, já fiz.', opened: 'Abri a tela. Quando terminar, diga «Capri, verifique-se» de novo.', failed: 'Não consegui fazer sozinha. Confira nos Ajustes do telefone.', no: 'Tudo bem, deixo assim.',
    p: {
      offline: ['Estou sem internet.', 'Abro os ajustes de Wi-Fi?'],
      mic: ['Não tenho permissão para usar o microfone, por isso não te ouço.', 'Abro a tela para você me dar?'],
      nomic: ['Não encontro um microfone conectado, por isso não te ouço. Confira se está conectado e escolhido em Ajustes › Voz.', ''],
      model: ['Meu modelo de voz ainda não foi baixado, por isso não te ouço. Conecte ao Wi-Fi e baixe em Ajustes › Voz.', ''],
      silence: ['Meu microfone só manda silêncio: outro app está usando, está mudo ou o sistema não me deixa usar.', 'Abro a tela do app para conferir a permissão?'],
      busy: ['O microfone está ocupado com uma chamada ou o carro, por isso não te ouço.', ''],
      ears: ['Meus ouvidos estão desligados ou travaram.', 'Ligo de novo?'],
      mute: ['O volume do telefone está no zero e você não ouviria minha voz.', 'Aumento um pouco?'],
      overlay: ['Não consigo aparecer sobre seus apps: falta essa permissão.', 'Abro a tela para você me dar?'],
      ai_key: ['Minha IA não tem uma chave que funcione.', 'Uso a IA grátis por enquanto?'],
      ai_quota: ['A chave da minha IA ficou sem cota por enquanto.', 'Uso a IA grátis nesse meio tempo?'],
      ai_down: ['Minha IA não está respondendo agora.', 'Uso a IA grátis por enquanto?'],
      saver: ['A economia de bateria pode me adormecer.', 'Abro a tela para me deixar sem restrições?'],
    },
  },
  ru: {
    ok: 'Я проверила микрофон, разрешения, интернет и свой ИИ: всё в порядке.',
    head: 'Я проверила себя и нашла вот что:',
    again: 'Скажи «проверь себя» ещё раз, когда закончишь.',
    did: 'Готово, сделала.', opened: 'Я открыла экран. Когда закончишь, скажи «Капри, проверь себя» ещё раз.', failed: 'Сама не получилось. Проверь в настройках телефона.', no: 'Хорошо, оставлю как есть.',
    p: {
      offline: ['У меня нет интернета.', 'Открыть настройки Wi-Fi?'],
      mic: ['У меня нет разрешения на микрофон, поэтому я тебя не слышу.', 'Открыть экран, чтобы ты мне его дал(а)?'],
      nomic: ['Я не нахожу подключённый микрофон, поэтому не слышу тебя. Проверь, что он подключён и выбран в Настройки › Голос.', ''],
      model: ['Моя голосовая модель ещё не скачана, поэтому я тебя не слышу. Подключись к Wi-Fi и скачай её в Настройки › Голос.', ''],
      silence: ['Мой микрофон передаёт только тишину: его занимает другое приложение, он выключен или система не даёт мне им пользоваться.', 'Открыть экран приложения, чтобы проверить разрешение?'],
      busy: ['Микрофон занят звонком или авто, поэтому я тебя не слышу.', ''],
      ears: ['Мои уши выключены или зависли.', 'Включить их снова?'],
      mute: ['Громкость телефона на нуле, ты бы меня не услышал(а).', 'Сделать погромче?'],
      overlay: ['Я не могу появляться поверх приложений: нет этого разрешения.', 'Открыть экран, чтобы ты мне его дал(а)?'],
      ai_key: ['У моего ИИ нет рабочего ключа.', 'Пока использовать бесплатный ИИ?'],
      ai_quota: ['У ключа моего ИИ закончилась квота.', 'Пока использовать бесплатный ИИ?'],
      ai_down: ['Мой ИИ сейчас не отвечает.', 'Пока использовать бесплатный ИИ?'],
      saver: ['Экономия заряда может меня усыпить.', 'Открыть экран, чтобы снять ограничения?'],
    },
  },
  vi: {
    ok: 'Mình đã kiểm tra micro, quyền, internet và AI: mọi thứ đều ổn.',
    head: 'Mình tự kiểm tra và thấy điều này:',
    again: 'Nói «tự kiểm tra» lần nữa khi bạn xong.',
    did: 'Xong rồi, mình đã làm.', opened: 'Mình đã mở màn hình. Khi xong, hãy nói «Capri, tự kiểm tra» lần nữa.', failed: 'Mình không tự làm được. Hãy kiểm tra trong Cài đặt của điện thoại.', no: 'Được, mình để nguyên.',
    p: {
      offline: ['Mình không có internet.', 'Mình mở cài đặt Wi-Fi nhé?'],
      mic: ['Mình chưa có quyền dùng micro nên không nghe thấy bạn.', 'Mình mở màn hình để bạn cấp quyền nhé?'],
      nomic: ['Mình không tìm thấy micro nào đang kết nối nên không nghe thấy bạn. Hãy kiểm tra micro đã cắm và được chọn trong Cài đặt › Giọng nói.', ''],
      model: ['Mô hình giọng nói của mình chưa được tải nên không nghe thấy bạn. Hãy kết nối Wi-Fi và tải trong Cài đặt › Giọng nói.', ''],
      silence: ['Micro của mình chỉ gửi im lặng: ứng dụng khác đang dùng, bị tắt tiếng hoặc hệ thống không cho mình dùng.', 'Mình mở màn hình ứng dụng để bạn kiểm tra quyền nhé?'],
      busy: ['Micro đang bận vì cuộc gọi hoặc xe hơi nên mình không nghe thấy bạn.', ''],
      ears: ['Tai của mình đang tắt hoặc bị treo.', 'Mình bật lại nhé?'],
      mute: ['Âm lượng điện thoại đang bằng 0, bạn sẽ không nghe thấy mình.', 'Mình tăng lên một chút nhé?'],
      overlay: ['Mình không thể hiện trên các ứng dụng: thiếu quyền đó.', 'Mình mở màn hình để bạn cấp quyền nhé?'],
      ai_key: ['AI của mình không có khóa dùng được.', 'Tạm thời dùng AI miễn phí nhé?'],
      ai_quota: ['Khóa AI của mình tạm hết hạn mức.', 'Tạm thời dùng AI miễn phí nhé?'],
      ai_down: ['AI của mình đang không trả lời.', 'Tạm thời dùng AI miễn phí nhé?'],
      saver: ['Chế độ tiết kiệm pin có thể làm mình ngủ.', 'Mình mở màn hình để đặt không hạn chế nhé?'],
    },
  },
  ja: {
    ok: 'マイク、権限、インターネット、AIを確認したよ。全部だいじょうぶ。',
    head: '自分をチェックして、これが見つかったよ:',
    again: '終わったらもう一度「チェックして」と言ってね。',
    did: 'できたよ。', opened: '画面を開いたよ。終わったらもう一度「カプリ、チェックして」と言ってね。', failed: '自分ではできなかったよ。スマホの設定で確認してね。', no: 'わかった、そのままにするね。',
    p: {
      offline: ['インターネットにつながってないよ。', 'Wi-Fiの設定を開く？'],
      mic: ['マイクの許可がないから、声が聞こえないよ。', '許可してもらうために画面を開く？'],
      nomic: ['つながっているマイクが見つからないから、声が聞こえないよ。マイクが接続されていて、設定 › 音声 で選ばれているか確認してね。', ''],
      model: ['音声モデルがまだダウンロードされてないから、声が聞こえないよ。Wi-Fiにつないで、設定 › 音声 でダウンロードしてね。', ''],
      silence: ['マイクが無音しか送ってこないよ。ほかのアプリが使ってるか、ミュートか、システムが許してないかも。', 'アプリの画面を開いて許可を確認する？'],
      busy: ['マイクが通話か車で使われてるから、声が聞こえないよ。', ''],
      ears: ['耳がオフか、止まってるよ。', 'もう一度オンにする？'],
      mute: ['スマホの音量がゼロで、私の声が聞こえないよ。', '少し上げる？'],
      overlay: ['ほかのアプリの上に出られないよ。その許可がないの。', '許可してもらうために画面を開く？'],
      ai_key: ['私のAIに使えるキーがないよ。', 'とりあえず無料のAIを使う？'],
      ai_quota: ['私のAIのキーは今、割り当てを使い切ったよ。', 'とりあえず無料のAIを使う？'],
      ai_down: ['今、私のAIが答えてないよ。', 'とりあえず無料のAIを使う？'],
      saver: ['バッテリーセーバーで私が眠っちゃうかも。', '制限なしにするために画面を開く？'],
    },
  },
  de: {
    ok: 'Ich habe Mikrofon, Berechtigungen, Internet und meine KI geprüft: alles in Ordnung.',
    head: 'Ich habe mich geprüft und das gefunden:',
    again: 'Sag noch einmal «überprüf dich», wenn du fertig bist.',
    did: 'Erledigt.', opened: 'Ich habe den Bildschirm geöffnet. Wenn du fertig bist, sag noch einmal «Capri, überprüf dich».', failed: 'Das konnte ich nicht allein. Prüf es in den Einstellungen des Handys.', no: 'Okay, ich lasse es so.',
    p: {
      offline: ['Ich habe kein Internet.', 'Soll ich die WLAN-Einstellungen öffnen?'],
      mic: ['Ich darf das Mikrofon nicht benutzen, deshalb höre ich dich nicht.', 'Soll ich den Bildschirm öffnen, damit du es mir erlaubst?'],
      nomic: ['Ich finde kein angeschlossenes Mikrofon, deshalb höre ich dich nicht. Prüf, ob es angeschlossen und unter Einstellungen › Stimme gewählt ist.', ''],
      model: ['Mein Stimmmodell ist noch nicht heruntergeladen, deshalb höre ich dich nicht. Verbinde dich mit WLAN und lade es unter Einstellungen › Stimme herunter.', ''],
      silence: ['Mein Mikrofon sendet nur Stille: Eine andere App nutzt es, es ist stummgeschaltet oder das System lässt mich es nicht nutzen.', 'Soll ich den App-Bildschirm öffnen, damit du die Berechtigung prüfst?'],
      busy: ['Das Mikrofon ist durch einen Anruf oder das Auto belegt, deshalb höre ich dich nicht.', ''],
      ears: ['Meine Ohren sind aus oder hängen.', 'Soll ich sie wieder anschalten?'],
      mute: ['Die Lautstärke des Handys steht auf null, du würdest mich nicht hören.', 'Soll ich sie etwas hochdrehen?'],
      overlay: ['Ich kann nicht über deinen Apps erscheinen: Diese Berechtigung fehlt.', 'Soll ich den Bildschirm öffnen, damit du sie mir gibst?'],
      ai_key: ['Meine KI hat keinen funktionierenden Schlüssel.', 'Soll ich vorerst die kostenlose KI nutzen?'],
      ai_quota: ['Das Kontingent meines KI-Schlüssels ist vorerst aufgebraucht.', 'Soll ich solange die kostenlose KI nutzen?'],
      ai_down: ['Meine KI antwortet gerade nicht.', 'Soll ich vorerst die kostenlose KI nutzen?'],
      saver: ['Der Energiesparmodus kann mich einschlafen lassen.', 'Soll ich den Bildschirm öffnen, um mich uneingeschränkt zu setzen?'],
    },
  },
  it: {
    ok: 'Ho controllato microfono, permessi, internet e la mia IA: è tutto a posto.',
    head: 'Mi sono controllata e ho trovato questo:',
    again: 'Dì «controllati» di nuovo quando hai finito.',
    did: 'Fatto.', opened: 'Ho aperto la schermata. Quando hai finito, dì di nuovo «Capri, controllati».', failed: 'Non ci sono riuscita da sola. Controlla nelle Impostazioni del telefono.', no: 'Va bene, lo lascio così.',
    p: {
      offline: ['Non ho internet.', 'Apro le impostazioni Wi-Fi?'],
      mic: ['Non ho il permesso di usare il microfono, quindi non ti sento.', 'Apro la schermata così me lo dai?'],
      nomic: ['Non trovo un microfono collegato, quindi non ti sento. Controlla che sia collegato e scelto in Impostazioni › Voce.', ''],
      model: ['Il mio modello vocale non è ancora scaricato, quindi non ti sento. Collegati al Wi-Fi e scaricalo in Impostazioni › Voce.', ''],
      silence: ['Il mio microfono manda solo silenzio: un’altra app lo usa, è disattivato o il sistema non me lo lascia usare.', 'Apro la schermata dell’app per controllare il permesso?'],
      busy: ['Il microfono è occupato da una chiamata o dall’auto, quindi non ti sento.', ''],
      ears: ['Le mie orecchie sono spente o bloccate.', 'Le riaccendo?'],
      mute: ['Il volume del telefono è a zero e non mi sentiresti.', 'Lo alzo un po’?'],
      overlay: ['Non posso apparire sopra le tue app: mi manca quel permesso.', 'Apro la schermata così me lo dai?'],
      ai_key: ['La mia IA non ha una chiave che funzioni.', 'Uso l’IA gratuita per ora?'],
      ai_quota: ['La chiave della mia IA ha esaurito la quota per ora.', 'Uso l’IA gratuita nel frattempo?'],
      ai_down: ['La mia IA non risponde in questo momento.', 'Uso l’IA gratuita per ora?'],
      saver: ['Il risparmio batteria può farmi addormentare.', 'Apro la schermata per impostarmi senza restrizioni?'],
    },
  },
};

// the fix each problem asks for (Doctor.kt's closed list, plus «ai_free», which selfcheck.js does)
const FIX = { offline: 'wifi', mic: 'mic', nomic: '', model: '', silence: 'mic', busy: '', ears: 'voice_on', mute: 'volume', overlay: 'overlay', ai_key: 'ai_free', ai_quota: 'ai_free', ai_down: 'ai_free', saver: 'battery' };
const OPENS = new Set(['wifi', 'mic', 'overlay', 'battery']);

export const kindOf = (fix) => (OPENS.has(fix) ? 'opens' : 'does');

const QUOTA = /\b429\b|quota|exhausted|rate.?limit|billing|too many requests|resource.?exhausted/i;
const AUTH = /\b40[13]\b|invalid|unauthor|incorrect|api key|nokey|nourl/i;

/**
 * [facts]: what Doctor.kt saw (mic, voiceOn, ears, busy, volume, online, overlay, saver, unrestricted).
 * [ai]: her AI's answer ({ ok, error, code, provider }) or null when it was not tested.
 */
export function problems(facts = {}, ai = null) {
  const out = [];
  const add = (id) => out.push({ id, fix: FIX[id] });
  const online = facts.online !== false && !(ai && !ai.ok && /offline|network|fetch|timeout/i.test(String(ai.error || '')));
  if (!online) add('offline');
  if (facts.noDevice) add('nomic'); // (PC: no microphone found)
  else if (facts.mic === false) add('mic');
  else if (facts.noModel) add('model'); // (the voice model was never downloaded, e.g. no Wi-Fi)
  else if (facts.busy) add('busy');
  else if (facts.silent || facts.ears === 'silenced') add('silence'); // (the mic gives only zeros: WakeWord.kt «silenced», ears.rs «silent»)
  else if (facts.mic !== false && (facts.voiceOn === false || /^error/.test(String(facts.ears || '')))) add('ears');
  if (typeof facts.volume === 'number' && facts.volume < 0.04) add('mute');
  if (facts.overlay === false) add('overlay');
  if (online && ai && !ai.ok) {
    const free = ai.provider === 'pollinations';
    const text = `${ai.error || ''} ${ai.code || ''}`;
    add(AUTH.test(text) ? 'ai_key' : QUOTA.test(text) ? 'ai_quota' : 'ai_down');
    if (free) out[out.length - 1].fix = ''; // the free AI is already what she uses: nothing to switch to
  }
  if (facts.saver === true && facts.unrestricted === false) add('saver');
  return out;
}

/** Her line, and the one fix she offers (the first that has one). */
export function compose(lang, list = []) {
  const s = S[lang] || S.en;
  if (!list.length) return { line: s.ok, offer: null };
  const withFix = list.find((p) => p.fix);
  const parts = list.map((p) => s.p[p.id][0]);
  // only the thing she offers to fix gets its question; the rest are said, then she asks about that one
  const line = [s.head, ...parts, withFix ? s.p[withFix.id][1] : ''].filter(Boolean).join(' ');
  return { line, offer: withFix ? { id: withFix.id, fix: withFix.fix } : null };
}

/** What she says is wrong for one problem id (no question), for the tests' report. */
export function problemText(lang, id) {
  return ((S[lang] || S.en).p[id] || [''])[0];
}

export function fixLine(lang, kind) {
  const s = S[lang] || S.en;
  return s[kind] || s.did;
}

/** Which languages have words (the test checks every app language is here). */
export const LANGS = Object.keys(S);
