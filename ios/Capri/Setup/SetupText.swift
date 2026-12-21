import Foundation

/// Los textos de la voz fácil y del aviso de ajustes recomendados (1.17), copiados de strings.xml de Android (rec_*, voice_dl_*)
/// en los 9 idiomas de la app. Sin traducción cae a inglés, y luego a español. Sin SwiftUI: se puede probar.
enum SetupText {
    enum Key: String {
        case title, how, warn, apply, keep, openSettings, applied
        case perfLite, perfUltra, perfAuto, earsParakeet, earsApple
        case metered, cont, cancel, dlStart, dlFail
    }

    static func text(_ key: Key, lang: String = Ui17Text.lang()) -> String {
        guard let row = table[key] else { return "" }
        return row[lang] ?? row["en"] ?? row["es"] ?? ""
    }

    /// Los textos con «%d» (los MB).
    static func text(_ key: Key, mb: Int, lang: String = Ui17Text.lang()) -> String {
        text(key, lang: lang).replacingOccurrences(of: "%d", with: String(mb))
    }

    private static let table: [Key: [String: String]] = [
        .title: [
            "es": "Ajustes para tu teléfono", "en": "Settings for your phone", "fr": "Réglages pour ton téléphone",
            "pt": "Ajustes para o seu celular", "ru": "Настройки для вашего телефона", "vi": "Cài đặt cho điện thoại của bạn",
            "ja": "スマホに合わせた設定", "de": "Einstellungen für dein Telefon", "it": "Impostazioni per il tuo telefono",
        ],
        .how: [
            "es": "Revisé tu teléfono y estos son los ajustes que mejor le van para que Capri vaya fluida. Puedes cambiarlos aquí mismo, pero si desmarcas alguno Capri puede ir lenta, trabarse o gastar mucha batería. Cuando quieras cambiarlos a mano los encuentras en Ajustes.",
            "en": "I checked your phone, and these are the settings that suit it best so Capri runs smoothly. You can change them right here, but if you turn one off Capri may run slow, freeze or drain the battery. To change them by hand later, you will find them in Settings.",
            "fr": "J'ai vérifié ton téléphone : voici les réglages qui lui conviennent le mieux pour que Capri soit fluide. Tu peux les changer ici même, mais si tu en décoches un, Capri risque d'être lent, de se bloquer ou de consommer beaucoup de batterie. Pour les modifier à la main, tu les trouveras dans Réglages.",
            "pt": "Verifiquei o seu celular e estes são os ajustes que melhor funcionam nele para a Capri ficar fluida. Você pode mudá-los aqui mesmo, mas se desmarcar algum, a Capri pode ficar lenta, travar ou gastar muita bateria. Para mudar manualmente, você encontra tudo em Ajustes.",
            "ru": "Телефон проверен: вот настройки, которые подходят ему лучше всего, чтобы Capri работала плавно. Их можно изменить прямо здесь, но если отключить какую-то из них, Capri может тормозить, зависать или быстрее разряжать батарею. Изменить всё вручную можно в Настройках.",
            "vi": "Capri đã kiểm tra điện thoại của bạn và đây là những cài đặt phù hợp nhất để Capri chạy mượt. Bạn có thể đổi ngay tại đây, nhưng nếu tắt một mục nào đó, Capri có thể chậm, đơ hoặc tốn pin. Khi muốn đổi thủ công, bạn tìm thấy trong Cài đặt.",
            "ja": "スマホを確認しました。Capriを快適に動かすために、このスマホに最適な設定です。ここで変更できます。ただし一部をオフにすると、Capriが遅くなったり、固まったり、バッテリーを多く消費することがあります。手動で変更したい場合は設定画面にあります。",
            "de": "Ich habe dein Telefon geprüft. Dies sind die Einstellungen, die am besten passen, damit Capri flüssig läuft. Du kannst sie hier direkt ändern, aber wenn du eine ausschaltest, kann Capri langsam werden, hängen bleiben oder viel Akku verbrauchen. Wenn du sie später von Hand ändern willst, findest du sie unter Einstellungen.",
            "it": "Ho controllato il tuo telefono: queste sono le impostazioni più adatte per far funzionare Capri in modo fluido. Puoi cambiarle qui, ma se ne disattivi qualcuna Capri potrebbe rallentare, bloccarsi o consumare molta batteria. Per cambiarle a mano le trovi in Impostazioni.",
        ],
        .warn: [
            "es": "Sin este ajuste Capri puede funcionar mal en este teléfono.", "en": "Without this setting Capri may not work well on this phone.",
            "fr": "Sans ce réglage, Capri risque de mal fonctionner sur ce téléphone.", "pt": "Sem este ajuste, a Capri pode funcionar mal neste celular.",
            "ru": "Без этой настройки Capri может плохо работать на этом телефоне.", "vi": "Nếu không bật cài đặt này, Capri có thể hoạt động không tốt trên điện thoại này.",
            "ja": "この設定をオフにすると、このスマホではCapriが正常に動かないことがあります。", "de": "Ohne diese Einstellung kann Capri auf diesem Telefon schlecht funktionieren.",
            "it": "Senza questa impostazione Capri potrebbe funzionare male su questo telefono.",
        ],
        .apply: [
            "es": "Aplicar", "en": "Apply", "fr": "Appliquer", "pt": "Aplicar", "ru": "Применить", "vi": "Áp dụng",
            "ja": "適用", "de": "Übernehmen", "it": "Applica",
        ],
        .keep: [
            "es": "Dejar como está", "en": "Keep as is", "fr": "Garder tel quel", "pt": "Deixar como está", "ru": "Оставить как есть",
            "vi": "Giữ nguyên", "ja": "このままにする", "de": "So lassen", "it": "Lascia così",
        ],
        .openSettings: [
            "es": "Ir a Ajustes", "en": "Go to Settings", "fr": "Aller aux Réglages", "pt": "Ir para Ajustes", "ru": "Перейти в Настройки",
            "vi": "Đến Cài đặt", "ja": "設定を開く", "de": "Zu den Einstellungen", "it": "Vai alle Impostazioni",
        ],
        .applied: [
            "es": "Ajustes recomendados aplicados", "en": "Recommended settings applied", "fr": "Réglages recommandés appliqués",
            "pt": "Ajustes recomendados aplicados", "ru": "Рекомендуемые настройки применены", "vi": "Đã áp dụng cài đặt được đề xuất",
            "ja": "おすすめの設定を適用しました", "de": "Empfohlene Einstellungen übernommen", "it": "Impostazioni consigliate applicate",
        ],
        .perfLite: [
            "es": "Rendimiento: modo ligero", "en": "Performance: light mode", "fr": "Performances : mode léger", "pt": "Desempenho: modo leve",
            "ru": "Производительность: облегчённый режим", "vi": "Hiệu năng: chế độ nhẹ", "ja": "パフォーマンス: 軽量モード",
            "de": "Leistung: leichter Modus", "it": "Prestazioni: modalità leggera",
        ],
        .perfUltra: [
            "es": "Rendimiento: ultra ligero (sin animaciones)", "en": "Performance: ultra light (no animations)",
            "fr": "Performances : ultra léger (sans animations)", "pt": "Desempenho: ultra leve (sem animações)",
            "ru": "Производительность: сверхлёгкий режим (без анимаций)", "vi": "Hiệu năng: siêu nhẹ (tắt hoạt ảnh)",
            "ja": "パフォーマンス: 超軽量（アニメーションなし）", "de": "Leistung: ultraleicht (ohne Animationen)",
            "it": "Prestazioni: ultra leggera (senza animazioni)",
        ],
        .perfAuto: [
            "es": "Rendimiento: automático", "en": "Performance: automatic", "fr": "Performances : automatique", "pt": "Desempenho: automático",
            "ru": "Производительность: автоматически", "vi": "Hiệu năng: tự động", "ja": "パフォーマンス: 自動",
            "de": "Leistung: automatisch", "it": "Prestazioni: automatiche",
        ],
        .earsParakeet: [
            "es": "Oído: Parakeet (el más preciso)", "en": "Hearing: Parakeet (the most accurate)", "fr": "Ouïe : Parakeet (le plus précis)",
            "pt": "Audição: Parakeet (o mais preciso)", "ru": "Слух: Parakeet (самый точный)", "vi": "Nghe: Parakeet (chính xác nhất)",
            "ja": "聞き取り: Parakeet（最も正確）", "de": "Gehör: Parakeet (am genauesten)", "it": "Ascolto: Parakeet (il più preciso)",
        ],
        .earsApple: [
            "es": "Oído: reconocimiento de Apple (más ligero para tu teléfono)", "en": "Hearing: Apple speech recognition (lighter for your phone)",
            "fr": "Ouïe : reconnaissance d'Apple (plus légère pour ton téléphone)", "pt": "Audição: reconhecimento da Apple (mais leve para o seu celular)",
            "ru": "Слух: распознавание речи Apple (легче для вашего телефона)", "vi": "Nghe: nhận dạng giọng nói của Apple (nhẹ hơn cho điện thoại của bạn)",
            "ja": "聞き取り: Appleの音声認識（このスマホでより軽い）", "de": "Gehör: Apples Spracherkennung (leichter für dein Telefon)",
            "it": "Ascolto: riconoscimento di Apple (più leggero per il tuo telefono)",
        ],
        .metered: [
            "es": "Estás con datos móviles. Capri va a bajar unos %d MB para oírte bien. ¿Continuar?",
            "en": "You are on mobile data. Capri will download about %d MB so it can hear you well. Continue?",
            "fr": "Tu es en données mobiles. Capri va télécharger environ %d Mo pour bien t'entendre. Continuer ?",
            "pt": "Você está usando dados móveis. A Capri vai baixar cerca de %d MB para ouvir você bem. Continuar?",
            "ru": "Вы используете мобильную сеть. Capri загрузит около %d МБ, чтобы хорошо вас слышать. Продолжить?",
            "vi": "Bạn đang dùng dữ liệu di động. Capri sẽ tải khoảng %d MB để nghe bạn tốt hơn. Tiếp tục?",
            "ja": "モバイルデータ通信中です。Capriがよく聞き取れるように、約%d MBをダウンロードします。続けますか？",
            "de": "Du bist im Mobilfunknetz. Capri lädt etwa %d MB herunter, damit es dich gut hört. Fortfahren?",
            "it": "Sei con i dati mobili. Capri scaricherà circa %d MB per sentirti bene. Continuare?",
        ],
        .cont: [
            "es": "Continuar", "en": "Continue", "fr": "Continuer", "pt": "Continuar", "ru": "Продолжить", "vi": "Tiếp tục",
            "ja": "続ける", "de": "Fortfahren", "it": "Continua",
        ],
        .cancel: [
            "es": "Cancelar", "en": "Cancel", "fr": "Annuler", "pt": "Cancelar", "ru": "Отмена", "vi": "Hủy",
            "ja": "キャンセル", "de": "Abbrechen", "it": "Annulla",
        ],
        .dlStart: [
            "es": "Bajando lo necesario para oírte (%d MB)…", "en": "Downloading what it needs to hear you (%d MB)…",
            "fr": "Téléchargement de ce qu'il faut pour t'entendre (%d Mo)…", "pt": "Baixando o necessário para ouvir você (%d MB)…",
            "ru": "Загружаю всё необходимое, чтобы слышать вас (%d МБ)…", "vi": "Đang tải những gì cần thiết để nghe bạn (%d MB)…",
            "ja": "聞き取りに必要なものをダウンロード中（%d MB）…", "de": "Lade herunter, was zum Hören nötig ist (%d MB)…",
            "it": "Scarico quello che serve per sentirti (%d MB)…",
        ],
        .dlFail: [
            "es": "No se pudo bajar todo. Revisa tu conexión e inténtalo otra vez.", "en": "Could not download everything. Check your connection and try again.",
            "fr": "Le téléchargement n'a pas tout réussi. Vérifie ta connexion et réessaie.", "pt": "Não foi possível baixar tudo. Verifique sua conexão e tente de novo.",
            "ru": "Не удалось загрузить всё. Проверьте подключение и попробуйте снова.", "vi": "Không tải được đầy đủ. Hãy kiểm tra kết nối và thử lại.",
            "ja": "すべてをダウンロードできませんでした。接続を確認して、もう一度お試しください。", "de": "Nicht alles konnte geladen werden. Prüfe deine Verbindung und versuche es erneut.",
            "it": "Non è stato possibile scaricare tutto. Controlla la connessione e riprova.",
        ],
    ]
}
