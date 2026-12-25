import Foundation

/// (1.18) Interrumpirla hablando en iPhone: mientras Capri habla, una frase de parar o de cambiar de tema que digas tú se
/// obedece, con o sin su nombre delante; lo demás no. Port puro de app/src/main/java/io/github/emmanuelquintana/capri/BargeIn.kt:
/// mismas reglas, mismas tablas de frases en los 9 idiomas, misma normalización (ver BargeInTests). Sin audio ni reloj aquí.
/// Las tablas son las mismas que usa el oído del PC (src-tauri/src/followup.rs): si cambian, cámbiense en los tres sitios.
public enum BargeIn {
    public enum Kind: Equatable, Sendable {
        case none
        case stop
        case change
    }

    /// Nada se toma antes de esto tras empezar su voz: los primeros instantes son su propio sonido.
    public static let minMs = 600

    /// Toda la frase, su nombre incluido, tiene como mucho estas palabras.
    public static let maxWords = 4

    static let names: [String] = ["capri", "kapri", "капри", "カプリ"].map { BargeIn.normalize($0) }

    static let stopPhrases: [String: [String]] = [
        "es": ["es para", "detente", "basta", "silencio", "cállate", "ya basta", "ya", "cancela", "alto"],
        "en": ["stop", "stop it", "enough", "quiet", "cancel"],
        "fr": ["arrête", "arrete", "stop", "assez", "tais-toi"],
        "pt": ["para", "pare", "chega", "silêncio"],
        "de": ["stopp", "halt", "genug", "ruhe"],
        "it": ["basta", "fermati", "silenzio", "smettila"],
        "ru": ["стоп", "хватит", "замолчи"],
        "vi": ["dừng lại", "thôi", "im đi"],
        "ja": ["やめて", "ストップ", "止めて", "もういい"],
    ]

    static let changePhrases: [String: [String]] = [
        "es": ["es mejor otra cosa", "otra cosa", "mejor no", "espera", "espera espera", "olvídalo", "cambia de tema"],
        "en": ["never mind", "something else", "wait", "hold on", "forget it"],
        "fr": ["autre chose", "attends", "laisse tomber"],
        "pt": ["outra coisa", "espera", "esquece"],
        "de": ["etwas anderes", "warte", "vergiss es"],
        "it": ["altra cosa", "aspetta", "lascia stare"],
        "ru": ["другое", "подожди", "забудь"],
        "vi": ["cái khác", "đợi đã"],
        "ja": ["別のこと", "ちょっと待って"],
    ]

    static let stopAll: Set<String> = Set(stopPhrases.values.flatMap { $0 }.map { BargeIn.normalize($0) })
    static let changeAll: Set<String> = Set(changePhrases.values.flatMap { $0 }.map { BargeIn.normalize($0) })

    /// Minúsculas, sin acentos ni signos, con espacios sencillos. Ambos lados de cada comparación pasan por aquí.
    /// (Como en Kotlin: la marca de voz japonesa ゛ se queda al descomponer, y luego cuenta como signo; プ y フ son distintos.)
    public static func normalize(_ text: String) -> String {
        let decomposed = text.lowercased().decomposedStringWithCanonicalMapping
        var out = ""
        var pendingSpace = false
        for scalar in decomposed.unicodeScalars {
            if isMark(scalar) && scalar.value != 0x3099 && scalar.value != 0x309A { continue }
            if isWordScalar(scalar) {
                if pendingSpace && !out.isEmpty { out.append(" ") }
                pendingSpace = false
                out.unicodeScalars.append(scalar)
            } else {
                pendingSpace = true
            }
        }
        return out
    }

    /// Qué hacer con [heard], dicho [elapsedMs] después de empezar su voz mientras dice [spoken]. Toda la frase (con su
    /// nombre delante, si lo hay) tiene que ser exactamente una de las frases. Una frase que también es una secuencia de
    /// palabras de su propio texto es su eco, no tú, salvo que su nombre vaya delante.
    public static func classify(_ heard: String, spoken: String, elapsedMs: Int) -> Kind {
        if elapsedMs < minMs { return .none }
        let all = normalize(heard)
        if all.isEmpty || all.split(separator: " ").count > maxWords { return .none }
        // su nombre primero: «Capri, para» (el japonés y el ruso pueden decirlo sin espacio)
        let name = names.first { candidate in
            all.hasPrefix(candidate + " ") || (containsNonAscii(candidate) && all.hasPrefix(candidate))
        }
        let phrase = name.map { String(all.dropFirst($0.count)).trimmingCharacters(in: .whitespaces) } ?? all
        if phrase.isEmpty { return .none }
        let kind: Kind
        if stopAll.contains(phrase) {
            kind = .stop
        } else if changeAll.contains(phrase) {
            kind = .change
        } else {
            return .none
        }
        if name == nil && echoes(phrase, spoken: spoken) { return .none }
        return kind
    }

    /// La frase como secuencia de palabras de su texto (el japonés no tiene espacios: ahí es una subcadena simple).
    private static func echoes(_ phrase: String, spoken: String) -> Bool {
        let said = normalize(spoken)
        if said.isEmpty { return false }
        if phrase.unicodeScalars.contains(where: isCjk) { return said.contains(phrase) }
        return (" " + said + " ").contains(" " + phrase + " ")
    }

    private static func containsNonAscii(_ text: String) -> Bool {
        text.unicodeScalars.contains { $0.value > 127 }
    }

    private static func isMark(_ scalar: Unicode.Scalar) -> Bool {
        switch scalar.properties.generalCategory {
        case .nonspacingMark, .spacingMark, .enclosingMark: return true
        default: return false
        }
    }

    /// Letras y números (\p{L} y \p{N} de Kotlin).
    private static func isWordScalar(_ scalar: Unicode.Scalar) -> Bool {
        switch scalar.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
             .decimalNumber, .letterNumber, .otherNumber:
            return true
        default:
            return false
        }
    }

    private static func isCjk(_ scalar: Unicode.Scalar) -> Bool {
        (0x3040...0x30FF).contains(scalar.value) || (0x4E00...0x9FFF).contains(scalar.value)
    }
}
