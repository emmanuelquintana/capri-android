import Foundation

// Los textos nuevos de la 1.17 (barra de 5 pestañas, Inicio con Descubre, Ajustes por grupos, la guía de lo nuevo).
// Copiados de strings_ui17.xml y de los textos de la barra de Android (tab_*), en los 9 idiomas de la app
// (los mismos códigos que BridgeLanguage.langs). Sin traducción cae a inglés, y luego a español. Sin SwiftUI: se puede probar.

enum Ui17Text {
    enum Key: String {
        // Barra de pestañas y segmentos (Mi Capri, Ocio)
        case tabChat
        case tabNews
        case tabMine
        case tabFun
        case tabSettings
        case tabStyle
        case tabFuncs
        case tabMusic
        case tabGames
        // (1.17.1) Interruptores: Activado / Desactivado (strings on/off de Android)
        case on
        case off
        // Inicio: Descubre
        case discoverTitle
        case discoverMore
        case discoverLess
        case communityHow
        case dVoice
        case dVoiceHow
        case dAi
        case dAiHow
        case dAccount
        case dAccountHow
        case dNews
        case dNewsHow
        case dStyle
        case dStyleHow
        case dCmds
        case dCmdsHow
        case dGames
        case dGamesHow
        case dHome
        case dHomeHow
        // Ajustes: los siete encabezados y la frase de arriba
        case secYou
        case secVoice
        case secAI
        case secScreen
        case secPhone
        case secConnect
        case secHelp
        case setIntro
        // Vista guiada de lo nuevo
        case guideAgain
        case guideHow
        case tourNext
        case tourSkip
        case tourDone
    }

    /// El idioma de la app (el mismo que RecapText: el que eligió Capri, o el del teléfono).
    static func lang() -> String {
        BridgeLanguage.forHer(saved: BridgeStorage.readConfig()["lang"] as? String ?? "auto")
    }

    static func text(_ key: Key, lang: String = Ui17Text.lang()) -> String {
        guard let row = table[key] else { return "" }
        return row[lang] ?? row["en"] ?? row["es"] ?? ""
    }

    private static let table: [Key: [String: String]] = [
        .on: [
            "es": "Activado", "en": "On", "fr": "Activé", "pt": "Ligado", "ru": "Вкл.", "vi": "Bật",
            "ja": "オン", "de": "An", "it": "Attivo",
        ],
        .off: [
            "es": "Desactivado", "en": "Off", "fr": "Désactivé", "pt": "Desligado", "ru": "Выкл.", "vi": "Tắt",
            "ja": "オフ", "de": "Aus", "it": "Spento",
        ],
        .tabChat: [
            "es": "Chat", "en": "Chat", "fr": "Chat", "pt": "Chat", "ru": "Чат", "vi": "Chat",
            "ja": "チャット", "de": "Chat", "it": "Chat",
        ],
        .tabNews: [
            "es": "Inicio", "en": "Home", "fr": "Accueil", "pt": "Início", "ru": "Главная", "vi": "Trang chủ",
            "ja": "ホーム", "de": "Start", "it": "Home",
        ],
        .tabMine: [
            "es": "Mi Capri", "en": "My Capri", "fr": "Mon Capri", "pt": "Meu Capri", "ru": "Мой Capri", "vi": "Capri của tôi",
            "ja": "マイCapri", "de": "Mein Capri", "it": "Il mio Capri",
        ],
        .tabFun: [
            "es": "Ocio", "en": "Fun", "fr": "Loisirs", "pt": "Lazer", "ru": "Досуг", "vi": "Giải trí",
            "ja": "娯楽", "de": "Freizeit", "it": "Svago",
        ],
        .tabSettings: [
            "es": "Ajustes", "en": "Settings", "fr": "Réglages", "pt": "Ajustes", "ru": "Настройки", "vi": "Cài đặt",
            "ja": "設定", "de": "Einstellungen", "it": "Impostazioni",
        ],
        .tabStyle: [
            "es": "Personalizar", "en": "Customize", "fr": "Personnaliser", "pt": "Personalizar", "ru": "Облик", "vi": "Tùy chỉnh",
            "ja": "カスタマイズ", "de": "Anpassen", "it": "Personalizza",
        ],
        .tabFuncs: [
            "es": "Funciones", "en": "Functions", "fr": "Fonctions", "pt": "Funções", "ru": "Функции", "vi": "Chức năng",
            "ja": "機能", "de": "Funktionen", "it": "Funzioni",
        ],
        .tabMusic: [
            "es": "Música", "en": "Music", "fr": "Musique", "pt": "Música", "ru": "Музыка", "vi": "Nhạc",
            "ja": "音楽", "de": "Musik", "it": "Musica",
        ],
        .tabGames: [
            "es": "Juegos", "en": "Games", "fr": "Jeux", "pt": "Jogos", "ru": "Игры", "vi": "Trò chơi",
            "ja": "ゲーム", "de": "Spiele", "it": "Giochi",
        ],
        .discoverTitle: [
            "es": "Descubre", "en": "Discover", "fr": "Découvrir", "pt": "Descubra", "ru": "Открыть для себя", "vi": "Khám phá",
            "ja": "見つける", "de": "Entdecken", "it": "Scopri",
        ],
        .discoverMore: [
            "es": "Ver todo", "en": "See all 8", "fr": "Voir les 8", "pt": "Ver todas as 8", "ru": "Показать все 8", "vi": "Xem cả 8",
            "ja": "8つすべて見る", "de": "Alle 8 anzeigen", "it": "Vedi tutte le 8",
        ],
        .discoverLess: [
            "es": "Ver menos", "en": "Show less", "fr": "Voir moins", "pt": "Ver menos", "ru": "Свернуть", "vi": "Thu gọn",
            "ja": "閉じる", "de": "Weniger anzeigen", "it": "Mostra meno",
        ],
        .communityHow: [
            "es": "Discord, TikTok, X y formas de apoyar a Capri.", "en": "Discord, TikTok, X and ways to support Capri.",
            "fr": "Discord, TikTok, X et les façons de soutenir Capri.", "pt": "Discord, TikTok, X e formas de apoiar a Capri.",
            "ru": "Discord, TikTok, X и способы поддержать Capri.", "vi": "Discord, TikTok, X và các cách ủng hộ Capri.",
            "ja": "Discord、TikTok、X、そして Capri を応援する方法。", "de": "Discord, TikTok, X und Wege, Capri zu unterstützen.",
            "it": "Discord, TikTok, X e i modi per sostenere Capri.",
        ],
        .dVoice: [
            "es": "Háblale sin tocar nada", "en": "Talk to her without touching anything",
            "fr": "Parle-lui sans rien toucher", "pt": "Fale com ela sem tocar em nada", "ru": "Говорите с ней без касаний",
            "vi": "Nói chuyện với cô ấy mà không cần chạm", "ja": "触らずに話しかける",
            "de": "Sprich mit ihr, ohne etwas zu berühren", "it": "Parlale senza toccare nulla",
        ],
        .dVoiceHow: [
            "es": "Di «Oye Capri» y pídele lo que quieras.", "en": "Say her name and ask for whatever you want.",
            "fr": "Dis son nom et demande ce que tu veux.", "pt": "Diga o nome dela e peça o que quiser.",
            "ru": "Назовите её по имени и попросите что угодно.", "vi": "Gọi tên cô ấy và nhờ bất cứ việc gì bạn muốn.",
            "ja": "名前を呼んで、頼みたいことを話すだけ。", "de": "Sag ihren Namen und sag, was du brauchst.",
            "it": "Dille il suo nome e chiedile quello che vuoi.",
        ],
        .dAi: [
            "es": "Elige su IA y su voz", "en": "Pick her AI and her voice", "fr": "Choisis son IA et sa voix",
            "pt": "Escolha a IA e a voz dela", "ru": "Выберите её ИИ и голос", "vi": "Chọn AI và giọng nói của cô ấy",
            "ja": "AIと声を選ぶ", "de": "Wähle ihre KI und ihre Stimme", "it": "Scegli la sua IA e la sua voce",
        ],
        .dAiHow: [
            "es": "IA gratis o con tu propia clave: tú decides.", "en": "Free AI or your own key: you decide.",
            "fr": "IA gratuite ou ta propre clé : c'est toi qui décides.", "pt": "IA grátis ou com a sua própria chave: você decide.",
            "ru": "Бесплатный ИИ или свой ключ: решаете вы.", "vi": "AI miễn phí hoặc khóa riêng của bạn: bạn quyết định.",
            "ja": "無料のAI、または自分のキーで。決めるのはあなた。", "de": "Kostenlose KI oder dein eigener Schlüssel: du entscheidest.",
            "it": "IA gratis o con la tua chiave: decidi tu.",
        ],
        .dAccount: [
            "es": "Tu cuenta y tus copias", "en": "Your account and your backups", "fr": "Ton compte et tes sauvegardes",
            "pt": "Sua conta e suas cópias", "ru": "Ваш аккаунт и копии", "vi": "Tài khoản và bản sao lưu",
            "ja": "アカウントとバックアップ", "de": "Dein Konto und deine Sicherungen", "it": "Il tuo account e i tuoi backup",
        ],
        .dAccountHow: [
            "es": "Guarda tu progreso y llévalo a otro teléfono.", "en": "Save your progress and take it to another phone.",
            "fr": "Garde ta progression et emporte-la sur un autre téléphone.", "pt": "Guarde seu progresso e leve para outro celular.",
            "ru": "Сохраните прогресс и перенесите его на другой телефон.", "vi": "Lưu tiến trình và chuyển sang điện thoại khác.",
            "ja": "進行状況を保存して、別の端末へ移せます。", "de": "Speichere deinen Fortschritt und nimm ihn mit auf ein anderes Handy.",
            "it": "Salva i tuoi progressi e portali su un altro telefono.",
        ],
        .dNews: [
            "es": "Noticias a tu gusto", "en": "News your way", "fr": "Des actus à ton goût", "pt": "Notícias do seu jeito",
            "ru": "Новости по вашему вкусу", "vi": "Tin tức theo ý bạn", "ja": "好みのニュース", "de": "Nachrichten nach deinem Geschmack",
            "it": "Notizie a modo tuo",
        ],
        .dNewsHow: [
            "es": "Elige temas y fuentes; ella te las cuenta.", "en": "Pick topics and sources; she tells them to you.",
            "fr": "Choisis les sujets et les sources ; elle te les raconte.", "pt": "Escolha temas e fontes; ela conta para você.",
            "ru": "Выберите темы и источники, а она расскажет.", "vi": "Chọn chủ đề và nguồn; cô ấy sẽ kể cho bạn nghe.",
            "ja": "トピックと情報源を選ぶと、彼女が伝えてくれます。", "de": "Wähle Themen und Quellen; sie erzählt sie dir.",
            "it": "Scegli temi e fonti; lei te le racconta.",
        ],
        .dStyle: [
            "es": "Cámbiale de ropa", "en": "Change her outfit", "fr": "Change-lui de tenue", "pt": "Troque a roupa dela",
            "ru": "Смените ей наряд", "vi": "Thay trang phục cho cô ấy", "ja": "服を着替える", "de": "Zieh sie anders an",
            "it": "Cambiale vestito",
        ],
        .dStyleHow: [
            "es": "Vestuario, skins de la comunidad y su tienda.", "en": "Wardrobe, community skins and her shop.",
            "fr": "Garde-robe, skins de la communauté et sa boutique.", "pt": "Guarda-roupa, skins da comunidade e a loja dela.",
            "ru": "Гардероб, скины сообщества и её магазин.", "vi": "Tủ đồ, skin của cộng đồng và cửa hàng của cô ấy.",
            "ja": "衣装、コミュニティのスキン、ショップ。", "de": "Kleiderschrank, Community-Skins und ihr Shop.",
            "it": "Guardaroba, skin della comunità e il suo negozio.",
        ],
        .dCmds: [
            "es": "Todo lo que le puedes pedir", "en": "Everything you can ask her", "fr": "Tout ce que tu peux lui demander",
            "pt": "Tudo o que você pode pedir a ela", "ru": "Всё, что можно у неё попросить", "vi": "Mọi thứ bạn có thể nhờ cô ấy",
            "ja": "頼めることすべて", "de": "Alles, was du sie fragen kannst", "it": "Tutto quello che puoi chiederle",
        ],
        .dCmdsHow: [
            "es": "Abrir apps, música, timers, tu casa y más.", "en": "Open apps, music, timers, your home and more.",
            "fr": "Ouvrir des apps, la musique, des minuteurs, ta maison et plus.", "pt": "Abrir apps, música, timers, sua casa e mais.",
            "ru": "Открыть приложения, музыку, таймеры, ваш дом и не только.", "vi": "Mở ứng dụng, nhạc, hẹn giờ, nhà của bạn và nhiều hơn.",
            "ja": "アプリ起動、音楽、タイマー、家の操作など。", "de": "Apps öffnen, Musik, Timer, dein Zuhause und mehr.",
            "it": "Aprire app, musica, timer, la tua casa e altro.",
        ],
        .dGames: [
            "es": "Juega con ella", "en": "Play with her", "fr": "Joue avec elle", "pt": "Jogue com ela",
            "ru": "Играйте с ней", "vi": "Chơi cùng cô ấy", "ja": "一緒にゲーム", "de": "Spiel mit ihr", "it": "Gioca con lei",
        ],
        .dGamesHow: [
            "es": "Más de 20 juegos, sin internet.", "en": "More than 20 games, no internet needed.",
            "fr": "Plus de 20 jeux, sans internet.", "pt": "Mais de 20 jogos, sem internet.",
            "ru": "Более 20 игр, без интернета.", "vi": "Hơn 20 trò chơi, không cần internet.",
            "ja": "20以上のゲーム、インターネット不要。", "de": "Über 20 Spiele, ohne Internet.", "it": "Più di 20 giochi, senza internet.",
        ],
        .dHome: [
            "es": "Controla tu casa", "en": "Control your home", "fr": "Contrôle ta maison", "pt": "Controle sua casa",
            "ru": "Управляйте домом", "vi": "Điều khiển ngôi nhà", "ja": "家を操作する", "de": "Steuere dein Zuhause",
            "it": "Controlla la tua casa",
        ],
        .dHomeHow: [
            "es": "Luces, aire y más con Home Assistant.", "en": "Lights, AC and more with Home Assistant.",
            "fr": "Lumières, climatisation et plus avec Home Assistant.", "pt": "Luzes, ar-condicionado e mais com o Home Assistant.",
            "ru": "Свет, кондиционер и не только через Home Assistant.", "vi": "Đèn, điều hòa và nhiều thứ khác với Home Assistant.",
            "ja": "Home Assistantで照明やエアコンなどを操作。", "de": "Licht, Klima und mehr mit Home Assistant.",
            "it": "Luci, aria condizionata e altro con Home Assistant.",
        ],
        .secYou: [
            "es": "Tú", "en": "You", "fr": "Toi", "pt": "Você", "ru": "Вы", "vi": "Bạn", "ja": "あなた", "de": "Du", "it": "Tu",
        ],
        .secVoice: [
            "es": "Voz y oídos", "en": "Voice & ears", "fr": "Voix et oreilles", "pt": "Voz e ouvidos", "ru": "Голос и уши",
            "vi": "Giọng nói & thính giác", "ja": "声と耳", "de": "Stimme & Ohren", "it": "Voce e orecchie",
        ],
        .secAI: [
            "es": "Idioma, IA y personalidad", "en": "Language, AI & personality", "fr": "Langue, IA et personnalité",
            "pt": "Idioma, IA e personalidade", "ru": "Язык, ИИ и личность", "vi": "Ngôn ngữ, AI & tính cách",
            "ja": "言語・AI・性格", "de": "Sprache, KI & Persönlichkeit", "it": "Lingua, IA e personalità",
        ],
        .secScreen: [
            "es": "Capri en pantalla", "en": "Capri on screen", "fr": "Capri à l'écran", "pt": "Capri na tela",
            "ru": "Capri на экране", "vi": "Capri trên màn hình", "ja": "画面のCapri", "de": "Capri auf dem Bildschirm",
            "it": "Capri sullo schermo",
        ],
        .secPhone: [
            "es": "Teléfono y permisos", "en": "Phone & permissions", "fr": "Téléphone et autorisations", "pt": "Celular e permissões",
            "ru": "Телефон и разрешения", "vi": "Điện thoại & quyền", "ja": "電話と許可", "de": "Telefon & Berechtigungen",
            "it": "Telefono e permessi",
        ],
        .secConnect: [
            "es": "Conexiones", "en": "Connections", "fr": "Connexions", "pt": "Conexões", "ru": "Подключения", "vi": "Kết nối",
            "ja": "連携", "de": "Verbindungen", "it": "Connessioni",
        ],
        .secHelp: [
            "es": "Ayuda", "en": "Help", "fr": "Aide", "pt": "Ajuda", "ru": "Помощь", "vi": "Trợ giúp", "ja": "ヘルプ",
            "de": "Hilfe", "it": "Aiuto",
        ],
        .setIntro: [
            "es": "Todo, agrupado por lo que quieres hacer. Tip: busca arriba.",
            "en": "Everything, grouped by what you want to do. Tip: search above.",
            "fr": "Tout, groupé selon ce que tu veux faire. Astuce : cherche en haut.",
            "pt": "Tudo, agrupado pelo que você quer fazer. Dica: pesquise acima.",
            "ru": "Всё, сгруппировано по тому, что вы хотите сделать. Совет: ищите сверху.",
            "vi": "Mọi thứ, nhóm theo điều bạn muốn làm. Mẹo: tìm kiếm ở trên.",
            "ja": "やりたいことごとにまとめてあります。ヒント：上で検索できます。",
            "de": "Alles, gruppiert nach dem, was du tun willst. Tipp: oben suchen.",
            "it": "Tutto, raggruppato per ciò che vuoi fare. Suggerimento: cerca in alto.",
        ],
        .guideAgain: [
            "es": "Ver la guía de nuevo", "en": "See the guide again", "fr": "Revoir le guide", "pt": "Ver o guia de novo",
            "ru": "Смотреть обзор снова", "vi": "Xem lại hướng dẫn", "ja": "ガイドをもう一度見る", "de": "Anleitung noch einmal ansehen",
            "it": "Rivedi la guida",
        ],
        .guideHow: [
            "es": "Lo nuevo de esta versión, paso a paso.", "en": "What's new in this version, step by step.",
            "fr": "Les nouveautés de cette version, pas à pas.", "pt": "O que é novo nesta versão, passo a passo.",
            "ru": "Что нового в этой версии, по шагам.", "vi": "Có gì mới trong bản này, từng bước.",
            "ja": "このバージョンの新機能を順番に。", "de": "Was in dieser Version neu ist, Schritt für Schritt.",
            "it": "Le novità di questa versione, passo passo.",
        ],
        .tourNext: [
            "es": "Siguiente", "en": "Next", "fr": "Suivant", "pt": "Próximo", "ru": "Далее", "vi": "Tiếp", "ja": "次へ",
            "de": "Weiter", "it": "Avanti",
        ],
        .tourSkip: [
            "es": "Saltar", "en": "Skip", "fr": "Passer", "pt": "Pular", "ru": "Пропустить", "vi": "Bỏ qua", "ja": "スキップ",
            "de": "Überspringen", "it": "Salta",
        ],
        .tourDone: [
            "es": "Listo", "en": "Done", "fr": "Terminé", "pt": "Pronto", "ru": "Готово", "vi": "Xong", "ja": "完了",
            "de": "Fertig", "it": "Fatto",
        ],
    ]
}
