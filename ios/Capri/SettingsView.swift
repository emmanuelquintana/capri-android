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
    @AppStorage("capri.xmas") private var xmas = false
    @State private var baseURLText = ""
    @State private var modelText = ""
    @State private var apiKey = ""
    @State private var keyStored = false
    @State private var providerStatus: String?
    @State private var showMicConsent = false
    @State private var micStatus: String?

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    HudLabel("AJUSTES")
                        .padding(.top, 12)

                    section("IDIOMA") {
                        HStack {
                            Text("Idioma")
                                .font(HudFont.body(16))
                                .foregroundStyle(Hud.paper)
                            Spacer()
                            Picker("Idioma", selection: binding(\.language)) {
                                ForEach(LanguageOption.all) { option in
                                    Text(option.name).tag(option.id)
                                }
                            }
                            .pickerStyle(.menu)
                            .labelsHidden()
                            .tint(Hud.yellow)
                        }
                    }

                    section("PERSONAJE",
                            footer: "Reduce la animación a 30 fotogramas por segundo. Reducir movimiento del sistema tiene el mismo efecto.") {
                        toggleRow("Modo bajo consumo", isOn: binding(\.lowPower))
                    }

                    section("NAVIDAD",
                            footer: "Guirnalda de bombillas y nieve sobre todas las pantallas.") {
                        toggleRow("Modo Navidad", isOn: $xmas)
                    }

                    section("VOZ",
                            footer: "Los paquetes se descargan desde GitHub y se verifican con SHA-256 antes de instalarse.") {
                        toggleRow("Clips de voz", isOn: binding(\.voiceClips))
                        ForEach(VoiceCatalog.packs, id: \.id) { pack in
                            VoicePackRow(pack: pack)
                        }
                        if let error = model.voice.lastError {
                            Text(error)
                                .font(HudFont.body(13))
                                .foregroundStyle(Hud.red)
                        }
                    }

                    section("MICRÓFONO",
                            footer: "Capri solo escucha mientras mantienes pulsado el botón de dictado del chat. No graba en segundo plano.") {
                        toggleRow("Permitir micrófono", isOn: micBinding)
                        if let micStatus {
                            Text(micStatus)
                                .font(HudFont.body(13))
                                .foregroundStyle(Hud.paper2)
                        }
                    }

                    section("INTELIGENCIA ARTIFICIAL",
                            footer: "La clave se guarda en el Llavero del dispositivo, nunca en el proyecto ni en los ajustes.") {
                        TextField("URL base compatible con OpenAI", text: $baseURLText)
                            .font(HudFont.body(16))
                            .foregroundStyle(Hud.paper)
                            .tint(Hud.yellow)
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .underlinedHud()
                        TextField("Modelo", text: $modelText)
                            .font(HudFont.body(16))
                            .foregroundStyle(Hud.paper)
                            .tint(Hud.yellow)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .underlinedHud()
                        SecureField(keyStored ? "Clave guardada (escribe para cambiarla)" : "Clave de API (opcional)",
                                    text: $apiKey)
                            .font(HudFont.body(16))
                            .foregroundStyle(Hud.paper)
                            .tint(Hud.yellow)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .underlinedHud()
                        Button("Guardar IA") {
                            saveProvider()
                        }
                        .buttonStyle(HudButtonStyle(.main))
                        if let providerStatus {
                            Text(providerStatus)
                                .font(HudFont.body(13))
                                .foregroundStyle(Hud.paper2)
                        }
                    }

                    Text(versionText)
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.paper3)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                }
                .padding(.horizontal)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 100)
            }
            .alert("¿Permitir el micrófono?", isPresented: $showMicConsent) {
                Button("Permitir") {
                    grantMicrophone()
                }
                Button("Cancelar", role: .cancel) {}
            } message: {
                Text("Capri usará el micrófono y el reconocimiento de voz solo mientras mantengas pulsado el botón de dictado.")
            }
        }
        .onAppear {
            let provider = model.settings.provider
            baseURLText = provider.baseURL.absoluteString
            modelText = provider.model
            keyStored = (try? model.secrets.get(providerKeyName)) != nil
        }
    }

    /// Versión de la app (CFBundleShortVersionString) al final de la pantalla.
    private var versionText: String {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        return "IOS // v\(version)"
    }

    /// Sección HUD: etiqueta «// TÍTULO», tarjeta de placa con el contenido y pie opcional.
    private func section<Content: View>(
        _ title: String,
        footer: String? = nil,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel(title)
            VStack(alignment: .leading, spacing: 14) {
                content()
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate()
            if let footer {
                Text(footer)
                    .font(HudFont.body(12))
                    .foregroundStyle(Hud.paper3)
            }
        }
    }

    /// Fila con interruptor en verde HUD.
    private func toggleRow(_ title: String, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            Text(title)
                .font(HudFont.body(16))
                .foregroundStyle(Hud.paper)
        }
        .tint(Hud.green)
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

/// Subrayado amarillo de 1 pt bajo un campo de texto.
private extension View {
    func underlinedHud() -> some View {
        self
            .padding(.bottom, 4)
            .overlay(alignment: .bottom) {
                Rectangle()
                    .fill(Hud.yellow)
                    .frame(height: 1)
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
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
                Text(ByteCountFormatter.string(fromByteCount: Int64(pack.bytes), countStyle: .file))
                    .font(HudFont.mono(11))
                    .foregroundStyle(Hud.paper3)
            }
            Spacer()
            if model.voice.isInstalled(pack.id) {
                Button("Eliminar", role: .destructive) {
                    model.voice.uninstall(pack.id)
                }
                .buttonStyle(HudButtonStyle(.line))
            } else if model.voice.installing.contains(pack.id) {
                ProgressView()
                    .tint(Hud.yellow)
            } else {
                Button("Descargar") {
                    Task { await model.voice.download(pack) }
                }
                .buttonStyle(HudButtonStyle(.line))
            }
        }
    }
}
