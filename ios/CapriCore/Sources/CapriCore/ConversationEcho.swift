import Foundation

/// (1.18) Un control de texto conservador para la conversación seguida: lo que el oído oye después de que ella habla
/// puede ser su propia voz que vuelve. No sustituye a la cancelación de eco del micro (ver FollowUp).
/// Port de app/src/main/java/io/github/emmanuelquintana/capri/ConversationEcho.kt (resemblesOwnVoice).
enum ConversationEcho {
    /// Verdadero cuando lo oído (3 palabras o más) son, casi todas (el 80 %), palabras de lo que ella dijo.
    static func resemblesOwnVoice(_ heard: String, ownSpoken: String) -> Bool {
        let input = words(heard)
        if input.count < 3 { return false }
        let output = Set(words(ownSpoken))
        return input.filter { output.contains($0) }.count * 5 >= input.count * 4
    }

    /// Palabras de dos letras o más, sin acentos ni signos (las marcas de diacrítico se quitan al descomponer).
    private static func words(_ text: String) -> [String] {
        let decomposed = text.lowercased().decomposedStringWithCanonicalMapping
        let unmarked = String(decomposed.unicodeScalars.filter { !isMark($0) }.map(Character.init))
        return unmarked
            .split(whereSeparator: { !($0.isLetter || $0.isNumber) })
            .map(String.init)
            .filter { $0.count >= 2 }
    }

    private static func isMark(_ scalar: Unicode.Scalar) -> Bool {
        switch scalar.properties.generalCategory {
        case .nonspacingMark, .spacingMark, .enclosingMark: return true
        default: return false
        }
    }
}
