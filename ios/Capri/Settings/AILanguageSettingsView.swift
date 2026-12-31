import CapriCore
import SwiftUI

// La IA de Capri, una sola configuración para la página web (setup.js, host.js) y para el chat nativo:
// `provider`, `customUrl`, `ollamaHost` (en config.json), `apiKeys` (claves selladas por proveedor, separadas por comas)
// y `models` (modelo elegido por proveedor), con las mismas claves que Store.kt y CapriSettings.kt de Android.
// La configuración nativa antigua (CapriSettings / ProviderConfig guardado en UserDefaults) ya no se usa para la IA.

/// Lectura y escritura de la configuración de IA, y la forma de llegar a cada proveedor.
enum UnifiedAI {
    struct Service: Identifiable {
        let id: String
        let name: String
        let url: String
        let keyPage: String
        let fallbackModel: String
    }

    /// Los servicios con clave, en el orden de Android (CapriSettings.KEYED). Groq, Gemini y NVIDIA tienen plan gratis.
    static let keyed: [Service] = [
        Service(id: "groq", name: T("Groq"), url: "https://api.groq.com/openai/v1",
                keyPage: "https://console.groq.com/keys", fallbackModel: "llama-3.3-70b-versatile"),
        Service(id: "gemini", name: T("Gemini"), url: "https://generativelanguage.googleapis.com/v1beta/openai",
                keyPage: "https://aistudio.google.com/apikey", fallbackModel: "gemini-2.5-flash"),
        Service(id: "nvidia", name: "NVIDIA", url: "https://integrate.api.nvidia.com/v1",
                keyPage: "https://build.nvidia.com/settings/api-keys", fallbackModel: "meta/llama-3.1-70b-instruct"),
        Service(id: "openrouter", name: "OpenRouter", url: "https://openrouter.ai/api/v1",
                keyPage: "https://openrouter.ai/keys", fallbackModel: "openai/gpt-4o-mini"),
        Service(id: "openai", name: "OpenAI", url: "https://api.openai.com/v1",
                keyPage: "https://platform.openai.com/api-keys", fallbackModel: "gpt-4o-mini"),
        Service(id: "mistral", name: T("Mistral"), url: "https://api.mistral.ai/v1",
                keyPage: "https://console.mistral.ai/api-keys", fallbackModel: "mistral-small-latest"),
        Service(id: "anthropic", name: T("Claude (Anthropic)"), url: "https://api.anthropic.com/v1",
                keyPage: "https://console.anthropic.com/settings/keys", fallbackModel: "claude-3-5-haiku-latest"),
        Service(id: "deepseek", name: "DeepSeek", url: "https://api.deepseek.com/v1",
                keyPage: "https://platform.deepseek.com/api_keys", fallbackModel: "deepseek-chat"),
    ]

    static let pollinationsURL = "https://text.pollinations.ai/openai"

    /// Modelos que no sirven para chatear (Android: NOT_CHAT).
    private static let notChatPattern = #"whisper|tts|speech|audio|transcri|guard|embed|moderation|image|imagen|dall|search|orpheus|playai|safeguard|rerank|reward|retriever|nvclip|parse|detector|calibration|riva|translate|deplot|diffusion|clip|ocr|\baqa\b|antigravity|computer-use|native-audio|-live|robotics|learnlm"#

    static func service(_ id: String) -> Service? {
        keyed.first { $0.id == id }
    }

    /// config.json tal como lo escribe la página (incluye los objetos anidados apiKeys y models).
    private static var config: [String: Any] {
        BridgeStorage.readConfig()
    }

    /// El proveedor elegido: "pollinations" (gratis), uno de `keyed`, "ollama" o "custom".
    static var provider: String {
        AppConfig.shared.string("provider") ?? "pollinations"
    }

    /// Modelo elegido para un proveedor, o nil si aún no hay ninguno (Android: models[provider]).
    static func model(for provider: String) -> String? {
        guard let models = config["models"] as? [String: Any],
              let name = models[provider] as? String, !name.isEmpty else {
            return nil
        }
        return name
    }

    static func setModel(_ name: String, for provider: String) {
        var models = (config["models"] as? [String: Any]) ?? [:]
        models[provider] = name
        AppConfig.shared.set("models", models)
    }

    /// Las claves guardadas de un proveedor, abiertas (Android: apiKeys[provider], separadas por comas).
    static func savedKeys(_ provider: String) -> [String] {
        let apiKeys = config["apiKeys"] as? [String: Any]
        let sealed = (apiKeys?[provider] as? String) ?? ""
        guard !sealed.isEmpty else { return [] }
        return splitKeys(BridgeStorage.open(sealed))
    }

    /// Hay claves guardadas de un proveedor que no se pueden leer en este dispositivo (la Keychain cambió al re-firmar).
    static func keysLost(_ provider: String) -> Bool {
        let apiKeys = config["apiKeys"] as? [String: Any]
        let sealed = (apiKeys?[provider] as? String) ?? ""
        // Un valor sin sellar siempre se puede usar; solo cuenta lo sellado que no abre.
        return !sealed.isEmpty && !BridgeStorage.canOpen(sealed)
    }

    /// Guarda claves nuevas delante de las ya guardadas (hasta 8), selladas como Store.seal en Android.
    static func saveKeys(_ keys: [String], for provider: String) throws {
        let all = Array(unique(keys + savedKeys(provider)).prefix(8))
        guard !all.isEmpty else { return }
        let sealed = try BridgeStorage.seal(all.joined(separator: ","))
        var apiKeys = (config["apiKeys"] as? [String: Any]) ?? [:]
        apiKeys[provider] = sealed
        AppConfig.shared.set("apiKeys", apiKeys)
    }

    /// Quita las claves guardadas de un proveedor (Android: CapriSettings.forgetKeys).
    static func forgetKeys(_ provider: String) {
        var apiKeys = (config["apiKeys"] as? [String: Any]) ?? [:]
        apiKeys.removeValue(forKey: provider)
        AppConfig.shared.set("apiKeys", apiKeys)
    }

    /// Lo que escribe el usuario: claves separadas por espacios, comas, punto y coma o saltos de línea.
    static func splitKeys(_ text: String) -> [String] {
        let separators = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: ",;"))
        return text.components(separatedBy: separators).filter { !$0.isEmpty }
    }

    static func unique(_ list: [String]) -> [String] {
        var seen = Set<String>()
        return list.filter { seen.insert($0).inserted }
    }

    /// Dirección de Ollama: sin esquema se usa http y el puerto 11434 (como CapriSettings.ollama en Android).
    static func normalizeOllama(_ address: String) -> String? {
        let value = address.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty else { return nil }
        let hasScheme = value.contains("://")
        guard let url = URL(string: hasScheme ? value : "http://" + value),
              let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
              let host = url.host, !host.isEmpty,
              url.user == nil, url.query == nil, url.fragment == nil else {
            return nil
        }
        guard url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/")).isEmpty else { return nil }
        var port = url.port
        if port == nil, !hasScheme { port = 11434 }
        let portText = port.map { ":\($0)" } ?? ""
        return "\(scheme)://\(host)\(portText)"
    }

    /// La base de Ollama guardada (o la local por defecto).
    static var ollamaBase: String {
        normalizeOllama(AppConfig.shared.string("ollamaHost") ?? "") ?? "http://127.0.0.1:11434"
    }

    /// El proveedor que usa el chat nativo (ChatViewModel): la misma elección que la página.
    static func chatProvider() -> ProviderConfig {
        let id = provider
        switch id {
        case "ollama":
            let base = URL(string: ollamaBase + "/v1") ?? ProviderConfig.defaultBaseURL
            return ProviderConfig(baseURL: base, model: model(for: id) ?? "llama3.2", keyName: nil)
        case "custom":
            let base = URL(string: AppConfig.shared.string("customUrl") ?? "") ?? ProviderConfig.defaultBaseURL
            return ProviderConfig(baseURL: base, model: model(for: id) ?? "gpt-4o-mini", keyName: id)
        default:
            if let known = UnifiedAI.service(id) {
                let base = URL(string: known.url) ?? ProviderConfig.defaultBaseURL
                return ProviderConfig(baseURL: base, model: model(for: id) ?? known.fallbackModel, keyName: id)
            }
            return ProviderConfig(
                baseURL: URL(string: pollinationsURL) ?? ProviderConfig.defaultBaseURL,
                model: model(for: "pollinations") ?? "openai",
                keyName: nil)
        }
    }

    /// Las claves selladas, como SecretStore, para OpenAICompatibleProvider (el nombre es el id del proveedor).
    static let secrets: SecretStore = UnifiedSecrets()

    // MARK: - Consultas a los servidores

    static func authHeaders(_ provider: String, key: String?) -> [String: String] {
        guard let key, !key.isEmpty else { return [:] }
        var headers = [T("Authorization"): "Bearer \(key)"]
        if provider == "anthropic" {
            headers["x-api-key"] = key
            headers["anthropic-version"] = "2023-06-01"
        }
        return headers
    }

    /// GET con tiempo límite. Un código que no es 2xx lanza `.http(código)`; un fallo de red, `.offline`.
    static func get(_ urlString: String, headers: [String: String]) async throws -> Data {
        guard let url = URL(string: urlString) else { throw UnifiedAIError.badURL }
        var request = URLRequest(url: url)
        request.timeoutInterval = 12
        request.setValue(T("Capri"), forHTTPHeaderField: "User-Agent")
        for (name, value) in headers {
            request.setValue(value, forHTTPHeaderField: name)
        }
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard (200...299).contains(status) else { throw UnifiedAIError.http(status) }
            return data
        } catch let error as UnifiedAIError {
            throw error
        } catch {
            throw UnifiedAIError.offline
        }
    }

    /// Los nombres de modelos de una respuesta de /models (OpenAI-style: data; Ollama: models con name).
    static func parseModels(_ data: Data, provider: String) -> [String] {
        guard let object = try? JSONSerialization.jsonObject(with: data) else { return [] }
        var items: [Any] = []
        if let array = object as? [Any] {
            items = array
        } else if let dict = object as? [String: Any] {
            items = (dict["data"] as? [Any]) ?? (dict["models"] as? [Any]) ?? []
        }
        var names: [String] = []
        for item in items {
            if let text = item as? String {
                names.append(text)
            } else if let dict = item as? [String: Any] {
                let name = (dict["id"] as? String) ?? (dict["name"] as? String) ?? ""
                if !name.isEmpty { names.append(name) }
            }
        }
        var chat = names.filter { name in
            name.range(of: notChatPattern, options: [.regularExpression, .caseInsensitive]) == nil
        }
        if provider == "gemini" {
            chat = chat.filter { $0.contains("gemini") }
        }
        return unique(chat).sorted { $0.lowercased() < $1.lowercased() }
    }

    /// Los modelos de un servicio con clave: también comprueba que la clave sirva.
    static func keyedModels(_ service: Service, key: String) async throws -> [String] {
        if service.id == "nvidia", !key.hasPrefix("nvapi-") { throw UnifiedAIError.badKey }
        let data = try await get(service.url + "/models", headers: authHeaders(service.id, key: key))
        return parseModels(data, provider: service.id)
    }
}

/// Claves selladas (config.json) como SecretStore: el chat pide la clave del proveedor por su id.
struct UnifiedSecrets: SecretStore {
    func get(_ name: String) throws -> String? {
        UnifiedAI.savedKeys(name).first
    }

    func set(_ name: String, _ value: String) throws {
        try UnifiedAI.saveKeys([value], for: name)
    }

    func delete(_ name: String) throws {
        UnifiedAI.forgetKeys(name)
    }
}

enum UnifiedAIError: LocalizedError {
    case badURL
    case badKey
    case noKey
    case offline
    case http(Int)

    var errorDescription: String? {
        switch self {
        case .badURL:
            return T("La dirección no es válida.")
        case .badKey:
            return T("Esa clave no funciona.")
        case .noKey:
            return T("Pega una clave primero.")
        case .offline:
            return T("No contesta en esa dirección.")
        case .http(let code):
            return code == 401 || code == 403 ? "Esa clave no funciona." : "El servidor respondió \(code)."
        }
    }
}

/// Su IA (Android: la sección «Idioma y su IA»): el idioma de la app, qué IA te contesta, su clave y su modelo.
/// Escribe las mismas claves que la página web, así que lo que se configura aquí lo ve la página y el chat.
struct AILanguageSettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared
    @Environment(\.openURL) private var openURL

    @State private var pick = "pollinations"
    @State private var keyText = ""
    @State private var addressText = ""
    @State private var models: [String] = []
    @State private var status: String?
    @State private var busy = false

    /// Las opciones en el orden de la página web: gratis, las de clave, Ollama de tu PC y tu propio servidor.
    private var options: [(String, String)] {
        [("pollinations", T("Gratis en línea, sin cuenta"))]
            + UnifiedAI.keyed.map { ($0.id, $0.name) }
            + [("ollama", T("Ollama de tu PC")), ("custom", T("Tu propio servidor"))]
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel(T("Idioma y su IA"))
                        .padding(.top, 12)

                    Text(T("El idioma de la app y el suyo, y qué IA te contesta."))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    HudSettingsSection(T("Idioma · Language"), color: Hud.mane) {
                        HudAppLanguagePicker()
                    }

                    HudSettingsSection("Su IA", color: Hud.green) {
                        Text("Ahora: \(currentName)")
                            .font(HudFont.head(16))
                            .foregroundStyle(Hud.paper)
                        Text(T("Abre su panel sobre tu pantalla: gratis sin cuenta, con una clave (Groq, Gemini y NVIDIA son gratis) o el Ollama de tu PC por Wi-Fi. Sin terminal."))
                            .font(HudFont.body(13))
                            .foregroundStyle(Hud.paper2)
                            .fixedSize(horizontal: false, vertical: true)
                        Text(T("👁 = puede ver tu pantalla. Ven: Gemini, OpenAI, Groq, OpenRouter, Mistral y NVIDIA (ella elige uno de sus modelos que ven). No ven: DeepSeek y la IA gratis. Con Ollama, solo los modelos de visión (llava, gemma3, qwen-vl)."))
                            .font(HudFont.body(13))
                            .foregroundStyle(Hud.green)
                            .fixedSize(horizontal: false, vertical: true)

                        VStack(spacing: 8) {
                            ForEach(0..<options.count, id: \.self) { index in
                                providerButton(options[index])
                            }
                        }

                        configForm

                        if let status {
                            Text(status)
                                .font(HudFont.body(13))
                                .foregroundStyle(Hud.paper2)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle(T("Idioma y su IA"))
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            pick = cfg.string("provider") ?? "pollinations"
            addressText = addressFor(pick)
        }
    }

    /// «Ahora: …» (Android: settings_ai_now con el proveedor guardado).
    private var currentName: String {
        let id = cfg.string("provider") ?? "pollinations"
        switch id {
        case "pollinations":
            return T("Gratis en línea, sin cuenta")
        case "ollama":
            return "Ollama de tu PC · \(UnifiedAI.ollamaBase)"
        case "custom":
            return T("Tu propio servidor")
        default:
            return UnifiedAI.service(id)?.name ?? id
        }
    }

    private func providerButton(_ option: (String, String)) -> some View {
        let selected = pick == option.0
        return Button {
            choose(option.0)
        } label: {
            HStack {
                Text(option.1)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                if selected {
                    Text("●")
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(HudButtonStyle(selected ? .main : .line))
        .accessibilityLabel(option.1)
        .accessibilityValue(selected ? "seleccionada" : "")
    }

    /// Lo que pide cada tipo de IA: una clave, una IP o una dirección, y el modelo cuando ya hay lista.
    @ViewBuilder
    private var configForm: some View {
        switch pick {
        case "pollinations":
            VStack(alignment: .leading, spacing: 12) {
                Button(T("USAR LA IA GRATIS")) {
                    cfg.set("provider", "pollinations")
                    status = T("Listo: usas la IA gratis.")
                }
                .buttonStyle(HudButtonStyle(.main))
            }
        case "ollama":
            VStack(alignment: .leading, spacing: 12) {
                HudSettingsHeading(
                    T("¿Cuál es la IP de tu PC?"),
                    how: T("En tu PC: abre Ollama, en sus ajustes activa «Expose Ollama to the network», y escribe aquí la IP del PC. Los dos en el mismo Wi-Fi. La IP sale en el PC en Configuración › Red. Algo como 192.168.1.20."))
                TextField("192.168.1.20", text: $addressText)
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .hudUnderline()
                connectButton
                modelChoice
            }
        case "custom":
            VStack(alignment: .leading, spacing: 12) {
                HudSettingsHeading(
                    T("Dirección de tu servidor"),
                    how: T("Una dirección compatible con OpenAI, como https://tu-servidor/v1. Si necesita clave, ponla abajo."))
                TextField("https://tu-servidor/v1", text: $addressText)
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .hudUnderline()
                if UnifiedAI.keysLost("custom") {
                    Text(T("No se pudo leer tu clave guardada en este dispositivo. Pégala otra vez."))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.yellow)
                        .fixedSize(horizontal: false, vertical: true)
                }
                SecureField(T("Clave (opcional)"), text: $keyText)
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .hudUnderline()
                connectButton
                modelChoice
            }
        default:
            if let service = UnifiedAI.service(pick) {
                keyedForm(service)
            }
        }
    }

    private func keyedForm(_ service: UnifiedAI.Service) -> some View {
        let saved = !UnifiedAI.savedKeys(service.id).isEmpty
        let lost = UnifiedAI.keysLost(service.id)
        return VStack(alignment: .leading, spacing: 12) {
            HudSettingsHeading(
                "Clave de \(service.name)",
                how: T("Toca «¿Dónde la consigo?», crea la clave en el navegador, cópiala y pégala aquí. La guardo cifrada en este teléfono."))
            if lost {
                Text(T("No se pudo leer tu clave guardada en este dispositivo. Pégala otra vez."))
                    .font(HudFont.body(13))
                    .foregroundStyle(Hud.yellow)
                    .fixedSize(horizontal: false, vertical: true)
            }
            SecureField(saved ? T("Clave guardada (escribe para añadir otra)") : T("Clave de API"),
                        text: $keyText)
                .font(HudFont.body(16))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .hudUnderline()
            Button(T("¿DÓNDE LA CONSIGO?")) {
                if let url = URL(string: service.keyPage) {
                    openURL(url)
                }
            }
            .buttonStyle(HudButtonStyle(.line))
            connectButton
            if saved || lost {
                Button(T("QUITAR CLAVES")) {
                    UnifiedAI.forgetKeys(service.id)
                    if cfg.string("provider") == service.id {
                        cfg.set("provider", "pollinations")
                    }
                    models = []
                    status = T("Claves quitadas.")
                }
                .buttonStyle(HudButtonStyle(.line))
            }
            modelChoice
        }
    }

    private var connectButton: some View {
        Button(T("PROBAR Y USAR")) {
            connect()
        }
        .buttonStyle(HudButtonStyle(.main))
        .disabled(busy)
    }

    /// El modelo que usa esta IA, de la lista que devolvió el servidor.
    @ViewBuilder
    private var modelChoice: some View {
        if !models.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HudSettingsHeading(
                    T("Modelo"),
                    how: T("Elige el que usa Capri con esta IA. Sin elegir, ella escoge."))
                HudSettingsChoice(
                    Array(models.prefix(40)).map { ($0, $0) },
                    selected: UnifiedAI.model(for: pick) ?? ""
                ) { name in
                    UnifiedAI.setModel(name, for: pick)
                }
            }
        }
    }

    // MARK: - Acciones

    private func addressFor(_ id: String) -> String {
        switch id {
        case "ollama":
            return cfg.string("ollamaHost") ?? ""
        case "custom":
            return cfg.string("customUrl") ?? ""
        default:
            return ""
        }
    }

    private func choose(_ id: String) {
        pick = id
        keyText = ""
        models = []
        status = nil
        addressText = addressFor(id)
    }

    /// «Probar y usar»: comprueba la IA (clave, Ollama o servidor) y, si responde, la guarda como la de la página.
    private func connect() {
        let id = pick
        let typed = UnifiedAI.splitKeys(keyText)
        let address = addressText.trimmingCharacters(in: .whitespacesAndNewlines)
        busy = true
        status = nil
        Task { @MainActor in
            defer { busy = false }
            do {
                switch id {
                case "ollama":
                    guard let base = UnifiedAI.normalizeOllama(address) else {
                        throw UnifiedAIError.badURL
                    }
                    let data = try await UnifiedAI.get(base + "/api/tags", headers: [:])
                    let names = UnifiedAI.parseModels(data, provider: id)
                    cfg.set("ollamaHost", base)
                    cfg.set("provider", id)
                    models = names
                    status = names.isEmpty
                        ? T("Ollama responde, pero aún no tiene ningún modelo.")
                        : T("Listo: el Ollama de tu PC responde.")

                case "custom":
                    guard let url = URL(string: address),
                          let scheme = url.scheme?.lowercased(),
                          scheme == "http" || scheme == "https",
                          url.host != nil else {
                        throw UnifiedAIError.badURL
                    }
                    let base = address.hasSuffix("/") ? String(address.dropLast()) : address
                    let headers = UnifiedAI.authHeaders(id, key: typed.first)
                    let data = try await UnifiedAI.get(base + "/models", headers: headers)
                    if !typed.isEmpty {
                        try UnifiedAI.saveKeys(typed, for: id)
                    }
                    cfg.set("customUrl", base)
                    cfg.set("provider", id)
                    models = UnifiedAI.parseModels(data, provider: id)
                    status = T("Listo: tu servidor responde.")

                default:
                    guard let service = UnifiedAI.service(id) else { return }
                    var keys = typed
                    if keys.isEmpty {
                        keys = UnifiedAI.savedKeys(id)
                    }
                    guard !keys.isEmpty else {
                        throw UnifiedAIError.noKey
                    }
                    var good: [String] = []
                    var found: [String] = []
                    var failure: Error?
                    for key in keys.prefix(8) {
                        do {
                            let names = try await UnifiedAI.keyedModels(service, key: key)
                            good.append(key)
                            found.append(contentsOf: names)
                        } catch {
                            failure = error
                        }
                    }
                    guard !good.isEmpty else {
                        throw failure ?? (UnifiedAIError.badKey as Error)
                    }
                    try UnifiedAI.saveKeys(good, for: id)
                    cfg.set("provider", id)
                    models = UnifiedAI.unique(found)
                    keyText = ""
                    status = "Listo: \(service.name) responde."
                }
            } catch {
                status = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
            }
        }
    }
}
