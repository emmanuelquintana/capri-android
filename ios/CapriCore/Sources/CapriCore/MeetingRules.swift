import Foundation

/// Notas de clase y reuniones (1.18, como MeetingCore.kt de Android). Reglas puras: sin audio, sin reloj y sin iOS.
/// El audio de la grabación vive solo en RAM; aquí solo se mira (dónde cortar, si hay voz) y se pone a cero.
public enum MeetingRules {
    public static let rate = 16_000
    /// Una ventana es como mucho de 25 s: lo que el oído local toma de una vez.
    public static let windowSamples = 25 * rate
    /// El corte es el momento más callado de los últimos 3 s de una ventana llena.
    public static let backSamples = 3 * rate
    /// El momento más callado se busca en tramas de 20 ms.
    public static let frameSamples = 320
    /// Un último trozo de menos de 1 s no vale la pena escribirlo.
    public static let minPieceSamples = rate
    /// Ventanas transcribiéndose o esperando a la vez. Si hay más, la nueva se descarta (y se pone a cero).
    public static let maxInFlight = 4
    public static let limitSeconds = 3 * 60 * 60
    public static let silenceSeconds = 15 * 60
    public static let batteryStop = 5
    /// Nivel medio (RMS, de -1 a 1) por encima del cual una ventana tiene voz. Hay que afinarlo en un iPhone real.
    public static let voiceRMS = 0.015

    /// Dónde cortar una ventana llena de [n] muestras: el momento más callado de sus últimos 3 s. Siempre dentro de [n - back, n).
    public static func cutAt(_ pcm: [Float], n: Int) -> Int {
        quietest(pcm, from: max(0, n - backSamples), to: min(n, pcm.count))
    }

    /// El centro de la trama de 20 ms más callada en [a, b). Si no cabe ninguna trama entera, [b].
    public static func quietest(_ pcm: [Float], from a: Int, to b: Int) -> Int {
        var best = b
        var bestLevel = Double.infinity
        var i = max(0, a)
        while i + frameSamples <= b {
            var sum = 0.0
            for k in 0..<frameSamples {
                sum += Double(abs(pcm[i + k]))
            }
            if sum < bestLevel {
                bestLevel = sum
                best = i + frameSamples / 2
            }
            i += frameSamples
        }
        return best
    }

    /// Una ventana tiene voz si su nivel medio supera el umbral. El silencio no se escribe y cuenta para los 15 min.
    public static func isVoiced(_ pcm: [Float]) -> Bool {
        guard !pcm.isEmpty else { return false }
        var sum = 0.0
        for s in pcm {
            sum += Double(s) * Double(s)
        }
        return (sum / Double(pcm.count)).squareRoot() > voiceRMS
    }

    /// Por qué la sesión se para sola, o nil. [elapsed] cuenta todo (incluida la pausa); [silent] es el silencio seguido;
    /// [battery] es el porcentaje, o nil si iOS no lo dice.
    public static func endReason(elapsed: Int, silent: Int, battery: Int?) -> String? {
        if elapsed >= limitSeconds { return "limit" }
        if silent >= silenceSeconds { return "silence" }
        if let battery, battery >= 0, battery <= batteryStop { return "battery" }
        return nil
    }

    /// Por qué no se puede empezar, en el orden de Android (MeetingRecorder.start), o nil si se puede.
    /// Códigos: busy, locked, call, nomic, noears, background.
    public static func refusal(busy: Bool, locked: Bool, inCall: Bool, micGranted: Bool,
                               earsReady: Bool, inForeground: Bool) -> String? {
        if busy { return "busy" }
        if locked { return "locked" }
        if inCall { return "call" }
        if !micGranted { return "nomic" }
        if !earsReady { return "noears" }
        if !inForeground { return "background" }
        return nil
    }

    /// Si cabe una ventana más en la cola de transcripción.
    public static func shouldAccept(inFlight: Int) -> Bool {
        inFlight < maxInFlight
    }

    /// Pone a cero las primeras [n] muestras (las que ya se usaron).
    public static func zero(_ pcm: inout [Float], _ n: Int) {
        let count = min(max(0, n), pcm.count)
        guard count > 0 else { return }
        pcm.withUnsafeMutableBytes { buffer in
            if let base = buffer.baseAddress {
                memset(base, 0, count * MemoryLayout<Float>.stride)
            }
        }
    }
}
