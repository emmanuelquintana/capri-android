import Foundation

/// (1.18) Conversación seguida en iPhone: después de que Capri te conteste en voz alta a algo que le pediste en voz alta,
/// su oído se queda abierto unos segundos, y lo siguiente que digas va para ella sin su nombre. Una petición por ventana.
/// Port puro de app/src/main/java/io/github/emmanuelquintana/capri/FollowUp.kt: mismas reglas, mismos tiempos y las mismas
/// frases para cerrar la ventana en los 9 idiomas (ver FollowUpTests). Sin audio ni reloj aquí: el tiempo llega como parámetro.
public enum FollowUp {
    /// Una ventana abierta por un cambio de tema (BargeIn) dura al menos esto, pase lo que pase con el ajuste.
    public static let changeMinMs = 8_000

    /// Tiempo extra cuando su última frase fue una pregunta: ella espera tu respuesta.
    public static let questionMs = 4_000

    /// Lo que entra en la ventana: al menos estas letras, como mucho estas palabras.
    public static let minLetters = 3
    public static let maxWords = 14

    /// Cuánto dura la ventana tras su voz, según el ajuste (`followUp`): off = 0, corta 5 s, normal 8 s, larga 12 s.
    /// Falta o no se entiende: normal. Si su última frase tiene «?», suma 4 s.
    public static func windowMs(setting: String?, lastSpoken: String) -> Int {
        let base: Int
        switch setting ?? "normal" {
        case "off": return 0
        case "short": base = 5_000
        case "long": base = 12_000
        default: base = 8_000
        }
        return base + (lastSpoken.contains("?") ? questionMs : 0)
    }

    /// La ventana tras una respuesta suya que acaba de decir en voz: 0 si no se abre. Solo para una respuesta a una petición
    /// hecha en voz, y nunca en una llamada en vivo, con la pantalla apagada o en el modo de ahorro o de juego.
    public static func answerMs(setting: String?, lastSpoken: String, answer: Bool, askedByVoice: Bool,
                                live: Bool, screenOn: Bool, restricted: Bool) -> Int {
        if !answer || !askedByVoice || live || !screenOn || restricted { return 0 }
        return windowMs(setting: setting, lastSpoken: lastSpoken)
    }

    /// La ventana tras un cambio de tema (BargeIn): al menos `changeMinMs`, más si el ajuste la pide; 0 en una llamada en
    /// vivo, con la pantalla apagada o restringido.
    public static func changeMs(setting: String?, lastSpoken: String, live: Bool, screenOn: Bool, restricted: Bool) -> Int {
        if live || !screenOn || restricted { return 0 }
        return max(changeMinMs, windowMs(setting: setting, lastSpoken: lastSpoken))
    }

    /// Palabras que cierran la ventana en silencio (gracias, nada, ya…), por idioma. Frase entera, de hasta 4 palabras.
    static let dismissPhrases: [String: [String]] = [
        "es": ["gracias", "nada", "nada más", "eso es todo", "ya", "ok", "vale", "no", "déjalo así"],
        "en": ["thanks", "thank you", "nothing", "that's all", "ok", "no"],
        "fr": ["merci", "rien", "c'est tout"],
        "pt": ["obrigado", "obrigada", "nada", "só isso"],
        "de": ["danke", "nichts", "das wars"],
        "it": ["grazie", "niente", "basta così"],
        "ru": ["спасибо", "ничего"],
        "vi": ["cảm ơn", "không có gì"],
        "ja": ["ありがとう", "なんでもない"],
    ]

    static let dismissAll: Set<String> = Set(dismissPhrases.values.flatMap { $0 }.map { BargeIn.normalize($0) })

    /// Verdadero si lo oído cierra la ventana en silencio (y no se manda como orden).
    public static func isDismiss(_ utterance: String) -> Bool {
        let text = BargeIn.normalize(utterance)
        return !text.isEmpty && text.split(separator: " ").count <= 4 && dismissAll.contains(text)
    }

    /// Lo que se oye en la ventana es una petición para ella: letras suficientes, no demasiado largo, y no es su propia voz
    /// que vuelve.
    public static func accepts(_ heard: String, ownSpoken: String) -> Bool {
        if heard.filter({ $0.isLetter }).count < minLetters { return false }
        if BargeIn.normalize(heard).split(separator: " ").count > maxWords { return false }
        return !ConversationEcho.resemblesOwnVoice(heard, ownSpoken: ownSpoken)
    }
}
