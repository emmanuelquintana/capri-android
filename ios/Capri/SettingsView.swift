import CapriCore
import SwiftUI

private struct LanguageOption: Identifiable {
    let id: String
    let name: String

    static let all: [LanguageOption] = [
        LanguageOption(id: "es", name: "Español"),
        LanguageOption(id: "en", name: "English"),
        LanguageOption(id: "fr", name: "Français"),
        LanguageOption(id: "pt", name: "Português"),
        LanguageOption(id: "ru", name: "Русский"),
        LanguageOption(id: "vi", name: "Tiếng Việt"),
        LanguageOption(id: "ja", name: "日本語"),
        LanguageOption(id: "de", name: "Deutsch"),
        LanguageOption(id: "it", name: "Italiano"),
    ]
}

struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @State private var baseURLText = ""
    @State private var modelText = ""
    @State private var apiKey = ""
    @State private var keyStored = false
    @State private var providerStatus: String?
    @State private var showMicConsent = false
    @State private var micStatus: String?

    var body: some View {
        Form {
            Section("Idioma") {
                Picker("Idioma", selection: binding(\.language)) {
                    ForEach(LanguageOption.all) { option in
                        Text(option.name).tag(option.id)
                    }
                }
            }

            Section {
                Toggle("Modo bajo consumo", isOn: binding(\.lowPower))
            } header: {
                Text("Personaje")
            } footer: {
                Text("Reduce la animación a 30 fotogramas por segundo. Reducir movimiento del sistema tiene el mismo efecto.")
            }

            Section {
                Toggle("Clips de voz", isOn: binding(\.voiceClips))
                ForEach(VoiceCatalog.packs, id: \.id) { pack in
                    VoicePackRow(pack: pack)
                }
                if let error = model.voice.lastError {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
            } header: {
                Text("Voz")
            } footer: {
                Text("Los paquetes se descargan desde GitHub y se verifican con SHA-256 antes de instalarse.")
            }

            Section {
                Toggle("Permitir micrófono", isOn: micBinding)
                if let micStatus {
                    Text(micStatus)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            } header: {
                Text("Micrófono")
            } footer: {
                Text("Capri solo escucha mientras mantienes pulsado el botón de dictado del chat. No graba en segundo plano.")
            }

            Section {
                TextField("URL base compatible con OpenAI", text: $baseURLText)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                TextField("Modelo", text: $modelText)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                SecureField(keyStored ? "Clave guardada (escribe para cambiarla)" : "Clave de API (opcional)",
                            text: $apiKey)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                Button("Guardar IA") {
                    saveProvider()
                }
                if let providerStatus {
                    Text(providerStatus)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            } header: {
                Text("Inteligencia artificial")
            } footer: {
                Text("La clave se guarda en el Llavero del dispositivo, nunca en el proyecto ni en los ajustes.")
            }
        }
        .navigationTitle("Ajustes")
        .alert("¿Permitir el micrófono?", isPresented: $showMicConsent) {
            Button("Permitir") {
                grantMicrophone()
            }
            Button("Cancelar", role: .cancel) {}
        } message: {
            Text("Capri usará el micrófono y el reconocimiento de voz solo mientras mantengas pulsado el botón de dictado.")
        }
        .onAppear {
            let provider = model.settings.provider
            baseURLText = provider.baseURL.absoluteString
            modelText = provider.model
            keyStored = (try? model.secrets.get(providerKeyName)) != nil
        }
    }

    private var providerKeyName: String {
        model.settings.provider.keyName ?? "capri.chat.key"
    }

    /// Enlaza un campo de CapriSettings con el modelo y lo guarda al cambiar.
    private func binding<Value>(_ keyPath: WritableKeyPath<CapriSettings, Value>) -> Binding<Value> {
        Binding(
            get: { model.settings[keyPath: keyPath] },
            set: { newValue in
                model.update { $0[keyPath: keyPath] = newValue }
            })
    }

    /// Activar el micrófono pide confirmación explícita antes de solicitar permisos del sistema.
    private var micBinding: Binding<Bool> {
        Binding(
            get: { model.settings.micConsent },
            set: { newValue in
                if newValue {
                    showMicConsent = true
                } else {
                    model.update { $0.micConsent = false }
                }
            })
    }

    private func grantMicrophone() {
        Task {
            let speech = await AppleSpeechRecognizer.requestSpeechAuthorization()
            let mic = await AppleSpeechRecognizer.requestMicrophoneAuthorization()
            model.update { $0.micConsent = true }
            micStatus = (speech && mic)
                ? nil
                : "Falta algún permiso del sistema. Puedes cambiarlo en Ajustes del iPhone o iPad."
        }
    }

    private func saveProvider() {
        let trimmed = baseURLText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme, scheme == "https" || scheme == "http",
              url.host != nil else {
            providerStatus = "La URL base no es válida."
            return
        }
        let keyName = providerKeyName
        let modelName = modelText.trimmingCharacters(in: .whitespacesAndNewlines)
        model.update {
            $0.provider = ProviderConfig(baseURL: url, model: modelName, keyName: keyName)
        }
        do {
            if !apiKey.isEmpty {
                try model.secrets.set(keyName, apiKey)
                apiKey = ""
                keyStored = true
            }
            providerStatus = "Ajustes de IA guardados."
        } catch {
            providerStatus = "No se pudo guardar la clave: \(error.localizedDescription)"
        }
    }
}

private struct VoicePackRow: View {
    @EnvironmentObject private var model: AppModel
    let pack: VoicePack

    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(pack.lang)
                Text(ByteCountFormatter.string(fromByteCount: Int64(pack.bytes), countStyle: .file))
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            if model.voice.isInstalled(pack.id) {
                Button("Eliminar", role: .destructive) {
                    model.voice.uninstall(pack.id)
                }
            } else if model.voice.installing.contains(pack.id) {
                ProgressView()
            } else {
                Button("Descargar") {
                    Task { await model.voice.download(pack) }
                }
            }
        }
    }
}
