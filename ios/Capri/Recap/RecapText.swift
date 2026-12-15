import Foundation

// Los textos nativos de Tu recap (el botón de Novedades, la tarjeta de la campanita y la oferta tras 1.16), en los
// 9 idiomas de la app (los mismos códigos que BridgeLanguage.langs). Lo que está en la página recap.html va en
// words-recap.js. Sin traducción cae a inglés. Sin SwiftUI: se puede probar.

enum RecapText {
    enum Key: String {
        case button
        case cardTitle
        case cardText
        case cardOpen
        case offerTitle
        case offerText
        case offerYes
        case offerLater
    }

    /// El idioma que ve la página (el mismo que PageInfo.json: el de la app, o el del teléfono).
    static func lang() -> String {
        BridgeLanguage.forHer(saved: BridgeStorage.readConfig()["lang"] as? String ?? "auto")
    }

    static func text(_ key: Key, lang: String = RecapText.lang()) -> String {
        guard let row = table[key] else { return "" }
        return row[lang] ?? row["en"] ?? ""
    }

    private static let table: [Key: [String: String]] = [
        .button: [
            "es": "Tu recap", "en": "Your recap", "fr": "Ton récap", "pt": "Seu recap", "ru": "Твой рекап",
            "vi": "Tổng kết của bạn", "ja": "あなたのリキャップ", "de": "Dein Recap", "it": "Il tuo recap",
        ],
        .cardTitle: [
            "es": "Tu año con Capri", "en": "Your year with Capri", "fr": "Ton année avec Capri",
            "pt": "Seu ano com a Capri", "ru": "Твой год с Capri", "vi": "Một năm của bạn với Capri",
            "ja": "Capriと過ごした一年", "de": "Dein Jahr mit Capri", "it": "Il tuo anno con Capri",
        ],
        .cardText: [
            "es": "Mira cuánto hemos hecho juntos y compártelo.",
            "en": "See how much we've done together and share it.",
            "fr": "Vois tout ce qu'on a fait ensemble et partage-le.",
            "pt": "Veja o quanto fizemos juntos e compartilhe.",
            "ru": "Посмотри, сколько мы сделали вместе, и поделись.",
            "vi": "Xem chúng ta đã làm được bao nhiêu điều cùng nhau và chia sẻ nhé.",
            "ja": "一緒にどれだけ過ごしたか見て、シェアしてね。",
            "de": "Sieh dir an, was wir zusammen erlebt haben, und teile es.",
            "it": "Guarda quanto abbiamo fatto insieme e condividilo.",
        ],
        .cardOpen: [
            "es": "VER MI RECAP ›", "en": "SEE MY RECAP ›", "fr": "VOIR MON RÉCAP ›", "pt": "VER MEU RECAP ›",
            "ru": "СМОТРЕТЬ РЕКАП ›", "vi": "XEM TỔNG KẾT ›", "ja": "リキャップを見る ›", "de": "MEIN RECAP ANSEHEN ›",
            "it": "VEDI IL TUO RECAP ›",
        ],
        .offerTitle: [
            "es": "¿Quieres ver tu recap?", "en": "Want to see your recap?", "fr": "Tu veux voir ton récap ?",
            "pt": "Quer ver seu recap?", "ru": "Хочешь посмотреть свой рекап?", "vi": "Bạn muốn xem tổng kết của mình không?",
            "ja": "リキャップを見ますか？", "de": "Dein Recap anschauen?", "it": "Vuoi vedere il tuo recap?",
        ],
        .offerText: [
            "es": "Mira cuánto hemos hecho juntos. Puedes verlo cuando quieras desde Novedades.",
            "en": "See how much we've done together. You can open it anytime from News.",
            "fr": "Vois ce qu'on a fait ensemble. Tu peux le revoir quand tu veux dans Nouveautés.",
            "pt": "Veja o quanto fizemos juntos. Você pode rever quando quiser em Novidades.",
            "ru": "Посмотри, сколько мы сделали вместе. Открыть можно в любой момент в разделе «Новое».",
            "vi": "Xem chúng ta đã làm được bao nhiêu điều cùng nhau. Bạn có thể xem lại bất cứ lúc nào trong Có gì mới.",
            "ja": "一緒にどれだけ過ごしたか見てみて。ニュースからいつでも見られるよ。",
            "de": "Sieh dir an, was wir zusammen erlebt haben. Du kannst es jederzeit unter Neuigkeiten öffnen.",
            "it": "Guarda quanto abbiamo fatto insieme. Puoi rivederlo quando vuoi da Novità.",
        ],
        .offerYes: [
            "es": "Sí", "en": "Yes", "fr": "Oui", "pt": "Sim", "ru": "Да", "vi": "Có", "ja": "はい", "de": "Ja", "it": "Sì",
        ],
        .offerLater: [
            "es": "Luego", "en": "Later", "fr": "Plus tard", "pt": "Depois", "ru": "Позже", "vi": "Để sau",
            "ja": "あとで", "de": "Später", "it": "Dopo",
        ],
    ]
}
