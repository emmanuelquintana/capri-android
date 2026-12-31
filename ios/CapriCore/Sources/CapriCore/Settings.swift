import Foundation

/// Configuración del proveedor de IA compatible con OpenAI.
public struct ProviderConfig: Codable, Equatable, Sendable {
    /// Base sin `/chat/completions`, p. ej. `https://text.pollinations.ai/openai`.
    public var baseURL: URL
    public var model: String
    /// Nombre de la clave en `SecretStore` (Keychain). nil = sin autenticación.
    public var keyName: String?

    public init(
        baseURL: URL = ProviderConfig.defaultBaseURL,
        model: String = "openai",
        keyName: String? = nil
    ) {
        self.baseURL = baseURL
        self.model = model
        self.keyName = keyName
    }

    public static let defaultBaseURL = URL(string: "https://text.pollinations.ai/openai")!
}

/// Ajustes de Capri persistidos. Los valores ausentes en disco toman el valor por defecto.
public struct CapriSettings: Codable, Equatable, Sendable {
    /// Idioma de la interfaz y de la voz: es, en, fr, pt, ru, vi, ja, de, it.
    public var language: String
    /// Id del traje activo (`wardrobe/catalog.json`).
    public var outfit: String
    public var voiceClips: Bool
    /// Consentimiento explícito para usar el micrófono. Nunca true por defecto.
    public var micConsent: Bool
    public var lowPower: Bool
    public var provider: ProviderConfig

    public init(
        language: String = "es",
        outfit: String = "default",
        voiceClips: Bool = true,
        micConsent: Bool = false,
        lowPower: Bool = false,
        provider: ProviderConfig = ProviderConfig()
    ) {
        self.language = language
        self.outfit = outfit
        self.voiceClips = voiceClips
        self.micConsent = micConsent
        self.lowPower = lowPower
        self.provider = provider
    }

    /// Decodificación tolerante: una clave que falta no invalida el resto de ajustes guardados.
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let defaults = CapriSettings()
        self.language = try container.decodeIfPresent(String.self, forKey: .language) ?? defaults.language
        self.outfit = try container.decodeIfPresent(String.self, forKey: .outfit) ?? defaults.outfit
        self.voiceClips = try container.decodeIfPresent(Bool.self, forKey: .voiceClips) ?? defaults.voiceClips
        self.micConsent = try container.decodeIfPresent(Bool.self, forKey: .micConsent) ?? defaults.micConsent
        self.lowPower = try container.decodeIfPresent(Bool.self, forKey: .lowPower) ?? defaults.lowPower
        self.provider = try container.decodeIfPresent(ProviderConfig.self, forKey: .provider) ?? defaults.provider
    }
}

/// Guarda y carga `CapriSettings` en `UserDefaults` como JSON.
public final class SettingsStore {
    public static let storageKey = "capri.settings.v1"

    private let defaults: UserDefaults

    public init(defaults: UserDefaults) {
        self.defaults = defaults
    }

    /// Devuelve los ajustes guardados, o los valores por defecto si no hay o no se pueden leer.
    public func load() -> CapriSettings {
        guard
            let data = defaults.data(forKey: Self.storageKey),
            let settings = try? JSONDecoder().decode(CapriSettings.self, from: data)
        else {
            return CapriSettings()
        }
        return settings
    }

    public func save(_ settings: CapriSettings) {
        guard let data = try? JSONEncoder().encode(settings) else { return }
        defaults.set(data, forKey: Self.storageKey)
    }
}
