import Foundation

/// Estado visible del personaje en un instante.
public struct CharacterState: Equatable, Sendable {
    public var mood: CapriMood
    /// Nombre de una animación existente en `anims.json`, o nil si está en reposo.
    public var anim: String?
    /// Id del traje (`wardrobe/catalog.json`, p. ej. "default").
    public var outfit: String
    public var asleep: Bool

    public init(mood: CapriMood = .calm, anim: String? = nil, outfit: String = "default", asleep: Bool = false) {
        self.mood = mood
        self.anim = anim
        self.outfit = outfit
        self.asleep = asleep
    }
}

/// Decide qué animación y humor corresponden a cada evento.
///
/// Reglas:
/// - Cada evento tiene una lista de animaciones preferidas; se usa la primera que exista en el catálogo.
///   Si ninguna existe, el humor cambia y no hay animación (nunca se inventan nombres).
/// - Una animación no-loop vuelve a idle al cumplir `n / fps` segundos.
///   Una animación loop (las de reacción) se mantiene `interactionHold` segundos, porque la app no envía
///   fin de arrastre ni de caricia.
/// - Tras `sleepAfter` segundos sin interacción, si `tick(hour:)` cae en horario nocturno (23–5 h), duerme.
///   Cualquier interacción lo despierta. Al amanecer, `tick` lo despierta solo.
///
/// Tipo no seguro para concurrencia: usarlo desde un único actor o hilo (p. ej. `@MainActor`).
public final class CharacterEngine {
    public static let defaultSleepAfter: TimeInterval = 300
    public static let defaultInteractionHold: TimeInterval = 6

    private struct Reaction {
        let mood: CapriMood
        /// Preferencias en orden; se elige la primera presente en el catálogo.
        let anims: [String]
    }

    private let catalog: [String: AnimSpec]
    private let now: () -> Date
    private let sleepAfter: TimeInterval
    private let interactionHold: TimeInterval

    public private(set) var state: CharacterState
    private var animEndsAt: Date?
    private var lastActivity: Date

    public init(
        catalog: [String: AnimSpec],
        now: @escaping () -> Date,
        outfit: String = "default",
        sleepAfter: TimeInterval = CharacterEngine.defaultSleepAfter,
        interactionHold: TimeInterval = CharacterEngine.defaultInteractionHold
    ) {
        self.catalog = catalog
        self.now = now
        self.sleepAfter = sleepAfter
        self.interactionHold = interactionHold
        self.state = CharacterState(mood: .calm, anim: nil, outfit: outfit, asleep: false)
        self.animEndsAt = nil
        self.lastActivity = now()
    }

    /// Aplica un evento de la app y devuelve el estado resultante.
    @discardableResult
    public func handle(_ event: CapriEvent) -> CharacterState {
        let t = now()

        switch event {
        case .idle:
            // No es interacción: no reinicia la cuenta de inactividad.
            settle(at: t)
            return state

        case .sleep:
            state.asleep = true
            state.mood = .sleepy
            setAnimation(firstAvailable(["sleep"]), persistent: true, at: t)
            return state

        default:
            // Cualquier otro evento es interacción: despierta y reinicia la inactividad.
            lastActivity = t
            if state.asleep {
                state.asleep = false
                state.mood = .calm
                setAnimation(nil, persistent: false, at: t)
            }
            settle(at: t)

            if let reaction = Self.reaction(for: event) {
                state.mood = reaction.mood
                setAnimation(firstAvailable(reaction.anims), persistent: false, at: t)
            }
            return state
        }
    }

    /// Avanza el reloj: cierra animaciones vencidas y gestiona sueño nocturno.
    /// Llamar periódicamente (p. ej. cada segundo) con la hora local.
    @discardableResult
    public func tick(hour: Int) -> CharacterState {
        let t = now()
        settle(at: t)
        let night = Self.isNight(hour)

        if !state.asleep {
            if night && t.timeIntervalSince(lastActivity) >= sleepAfter {
                state.asleep = true
                state.mood = .sleepy
                setAnimation(firstAvailable(["sleep"]), persistent: true, at: t)
            }
        } else if !night {
            // Amanece: despierta sola con una animación de despertar.
            state.asleep = false
            state.mood = .calm
            lastActivity = t
            setAnimation(firstAvailable(["wake"]), persistent: false, at: t)
        }
        return state
    }

    // MARK: - Privado

    private static func isNight(_ hour: Int) -> Bool {
        hour >= 23 || hour < 6
    }

    private static func reaction(for event: CapriEvent) -> Reaction? {
        switch event {
        case .pet:
            return Reaction(mood: .happy, anims: ["love", "shy"])
        case .drag:
            return Reaction(mood: .surprised, anims: ["dizzy"])
        case .anger:
            return Reaction(mood: .angry, anims: ["angry"])
        case .greeting, .greetingReturn:
            return Reaction(mood: .happy, anims: ["wave"])
        case .morning:
            return Reaction(mood: .calm, anims: ["yawn", "stretch"])
        case .goodbye:
            return Reaction(mood: .calm, anims: ["bye"])
        case .wake:
            return Reaction(mood: .calm, anims: ["wake"])
        case .idle, .move, .sleep:
            return nil
        }
    }

    private func firstAvailable(_ names: [String]) -> String? {
        names.first { catalog[$0] != nil }
    }

    /// Cierra la animación actual si ya venció (no aplica mientras duerme).
    private func settle(at t: Date) {
        guard !state.asleep, let end = animEndsAt, t >= end else { return }
        state.anim = nil
        state.mood = .calm
        animEndsAt = nil
    }

    /// Fija la animación. `persistent` = sin vencimiento (sueño).
    private func setAnimation(_ name: String?, persistent: Bool, at t: Date) {
        state.anim = name
        guard let name, !persistent, let spec = catalog[name] else {
            animEndsAt = nil
            return
        }
        animEndsAt = t.addingTimeInterval(Self.duration(of: spec, loopHold: interactionHold))
    }

    private static func duration(of spec: AnimSpec, loopHold: TimeInterval) -> TimeInterval {
        if spec.loop {
            return loopHold
        }
        let fps = max(spec.fps, 1)
        return Double(max(spec.n, 1)) / fps
    }
}
