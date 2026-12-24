import AVFoundation
import Combine
import CapriCore
import SwiftUI
import UIKit

// Piezas de Ajustes de voz en iOS (portadas de MainActivity.voicePage, fishCard, voiceGetCard y Ears.ACCENTS).
// Los textos son los de values-es/strings.xml de Android. Lo que en iPhone aún no existe va deshabilitado
// con el aviso «próximamente en iPhone». Vista pública: VoiceSettingsView (VoiceSettingsView.swift).

/// Cada pantalla de Ajustes de voz (como los `kid` de Android).
enum VoicePage: Hashable {
    case root, get, cloud, live, sound, ears, advanced
}

/// Textos que se usan en más de un sitio.
enum VoiceText {
    /// La frase de prueba de Android (voice_phone_sample).
    static let sample = "Hola, soy yo, Capri. ¿Te gusta cómo sueno?"
    static let soon = "próximamente en iPhone"
    /// En iPhone aún no hay voz neuronal local: el modo de máxima fidelidad responde por escrito (VoiceSpeaker.answerEngine).
    static let fidelityNote = "En iPhone, su voz neuronal llega pronto: por ahora este modo responde por escrito."
    /// Lo que de verdad hace hoy el motor de iPhone para sus respuestas.
    static let answerNote = "En iPhone hoy dice sus frases grabadas, habla con la voz de la nube si la pones, o con la voz del teléfono."
    static let earsNote = "«Oye Capri» ya funciona en iPhone con el chat abierto. Lo demás de sus oídos (solo mi voz, ruido) llega pronto y por ahora está apagado."
}

/// Una opción de una elección en chips.
struct VoiceOption<Value: Hashable> {
    let value: Value
    let title: String
    var enabled: Bool = true
}

/// Las opciones de cada ajuste, con los mismos valores que Android.
enum VoiceOptions {
    static var onOff: [VoiceOption<Bool>] { [
        VoiceOption(value: false, title: Ui17Text.text(.off)),
        VoiceOption(value: true, title: Ui17Text.text(.on)),
    ] }

    static let modes: [VoiceOption<String>] = [
        VoiceOption(value: "automatic", title: "Automático"),
        VoiceOption(value: "light", title: "Ligero"),
        VoiceOption(value: "balanced", title: "Equilibrado"),
        VoiceOption(value: "fidelity", title: "Máxima fidelidad"),
        VoiceOption(value: "custom", title: "Personalizado"),
    ]

    static let pitches: [VoiceOption<Double>] = [
        VoiceOption(value: 0.8, title: "Más grave"),
        VoiceOption(value: 1.0, title: "Normal"),
        VoiceOption(value: 1.3, title: "Más aguda"),
    ]

    static let rates: [VoiceOption<Double>] = [
        VoiceOption(value: 0.85, title: "Más lento"),
        VoiceOption(value: 1.0, title: "Normal"),
        VoiceOption(value: 1.2, title: "Más rápido"),
    ]

    static let clipVolumes: [VoiceOption<Double>] = [
        VoiceOption(value: 0.5, title: "Bajo"),
        VoiceOption(value: 0.8, title: "Medio"),
        VoiceOption(value: 1.0, title: "Alto"),
    ]

    static let clipSpeeds: [VoiceOption<Double>] = [
        VoiceOption(value: 0.9, title: "Más lento"),
        VoiceOption(value: 1.0, title: "Normal"),
        VoiceOption(value: 1.1, title: "Más rápido"),
    ]

    static let paces: [VoiceOption<String>] = [
        VoiceOption(value: "fast", title: "Rápido"),
        VoiceOption(value: "normal", title: "Normal"),
        VoiceOption(value: "slow", title: "Pausado"),
    ]

    static let filters: [VoiceOption<String>] = [
        VoiceOption(value: "normal", title: "Normal"),
        VoiceOption(value: "strict", title: "Estricto"),
        VoiceOption(value: "strictest", title: "Muy estricto"),
    ]

    static let routes: [VoiceOption<String>] = [
        VoiceOption(value: "auto", title: "Automático"),
        VoiceOption(value: "phone", title: "Teléfono"),
        VoiceOption(value: "headset", title: "Audífonos"),
    ]

    /// Acentos por idioma (Ears.ACCENTS de Android). El primero es el que se usa si no se elige otro.
    static let accents: [String: [VoiceOption<String>]] = [
        "es": [
            VoiceOption(value: "es-MX", title: "México"),
            VoiceOption(value: "es-ES", title: "España"),
            VoiceOption(value: "es-AR", title: "Argentina"),
            VoiceOption(value: "es-CO", title: "Colombia"),
            VoiceOption(value: "es-US", title: "EE. UU. latino"),
        ],
        "en": [
            VoiceOption(value: "en-US", title: "Estadounidense"),
            VoiceOption(value: "en-GB", title: "Británico"),
            VoiceOption(value: "en-AU", title: "Australiano"),
            VoiceOption(value: "en-IN", title: "Indio"),
        ],
        "pt": [
            VoiceOption(value: "pt-BR", title: "Brasil"),
            VoiceOption(value: "pt-PT", title: "Portugal"),
        ],
        "fr": [
            VoiceOption(value: "fr-FR", title: "Francia"),
            VoiceOption(value: "fr-CA", title: "Quebec"),
        ],
    ]
}

/// Lo único que toca AppConfig (API real: flag/double/string/set/stringBinding, sealedString/setSealed que lanza).
/// Escucha los cambios de AppConfig para volver a dibujar la página cuando cambia un ajuste.
@MainActor
final class VoiceSettingsModel: ObservableObject {
    @Published private(set) var revision = 0
    private var observer: AnyCancellable?

    init() {
        observer = AppConfig.shared.objectWillChange.sink { [weak self] _ in
            Task { @MainActor in
                self?.changed()
            }
        }
    }

    func bool(_ key: String, _ fallback: Bool) -> Bool {
        AppConfig.shared.flag(key, fallback)
    }

    func setBool(_ key: String, _ value: Bool) {
        AppConfig.shared.set(key, value)
    }

    func number(_ key: String, _ fallback: Double) -> Double {
        AppConfig.shared.double(key, fallback)
    }

    func setNumber(_ key: String, _ value: Double) {
        AppConfig.shared.set(key, value)
    }

    /// Texto guardado, o el por defecto si falta o está vacío.
    func text(_ key: String, _ fallback: String) -> String {
        AppConfig.shared.string(key) ?? fallback
    }

    func setText(_ key: String, _ value: String) {
        AppConfig.shared.set(key, value)
    }

    /// Un valor sellado (la clave de la nube). Vacío si no hay o no se puede abrir.
    func sealedText(_ key: String) -> String {
        AppConfig.shared.sealedString(key) ?? ""
    }

    /// Guarda una clave sellada. Falso si la Keychain no pudo sellarla.
    @discardableResult
    func setSealed(_ key: String, _ value: String) -> Bool {
        do {
            try AppConfig.shared.setSealed(key, value)
            return true
        } catch {
            return false
        }
    }

    func changed() {
        revision += 1
    }
}

// MARK: - Bloques visuales (Hud)

/// Tarjeta con marco fino y copia del color de acento (como ui.card de Android).
struct VoiceCard<Content: View>: View {
    private let accent: Color
    private let content: Content

    init(accent: Color = Hud.mane, @ViewBuilder _ content: () -> Content) {
        self.accent = accent
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            content
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.lineStrong, fill: Hud.ink2, echo: accent, cut: 10)
    }
}

/// Título de un ajuste (Chakra Petch).
struct VoiceTitle: View {
    private let text: String

    init(_ text: String) {
        self.text = text
    }

    var body: some View {
        Text(verbatim: text)
            .font(HudFont.head(15))
            .foregroundStyle(Hud.paper)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// Explicación de un ajuste.
struct VoiceHow: View {
    private let text: String

    init(_ text: String) {
        self.text = text
    }

    var body: some View {
        Text(verbatim: text)
            .font(HudFont.body(13))
            .foregroundStyle(Hud.paper2)
            .lineSpacing(2)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// Línea de estado en mono.
struct VoiceNote: View {
    private let text: String
    private let color: Color

    init(_ text: String, color: Color = Hud.yellow) {
        self.text = text
        self.color = color
    }

    var body: some View {
        Text(verbatim: text)
            .font(HudFont.mono(12))
            .foregroundStyle(color)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// El aviso «próximamente en iPhone».
struct VoiceSoonTag: View {
    var body: some View {
        Text(verbatim: VoiceText.soon)
            .font(HudFont.mono(12))
            .foregroundStyle(Hud.yellow)
    }
}

/// Un ajuste que aún no existe en iPhone: se ve, con el aviso, y no responde.
struct VoiceSoonBlock<Control: View>: View {
    private let title: String
    private let how: String
    private let control: Control

    init(_ title: String, _ how: String, @ViewBuilder control: () -> Control) {
        self.title = title
        self.how = how
        self.control = control()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            VoiceTitle(title)
            VoiceHow(how)
            VoiceSoonTag()
            control
        }
        .disabled(true)
        .opacity(0.5)
    }
}

/// Elección en chips (como choice() de Android): la elegida, en amarillo lleno.
struct VoiceChoice<Value: Hashable>: View {
    let options: [VoiceOption<Value>]
    let selected: Value
    var enabled: Bool = true
    let pick: (Value) -> Void

    var body: some View {
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 104), spacing: 6, alignment: .leading)],
            alignment: .leading,
            spacing: 6
        ) {
            ForEach(options.indices, id: \.self) { index in
                chip(options[index])
            }
        }
        .opacity(enabled ? 1 : 0.4)
    }

    private func chip(_ option: VoiceOption<Value>) -> some View {
        let isOn = option.value == selected
        return Button {
            pick(option.value)
        } label: {
            Text(verbatim: option.title.uppercased())
                .font(HudFont.mono(12))
                .tracking(0.8)
                .multilineTextAlignment(.center)
                .foregroundStyle(isOn ? Hud.ink : Hud.yellow)
                .frame(maxWidth: .infinity, minHeight: 40)
                .padding(.horizontal, 8)
                .hudPlate(frame: Hud.yellow, fill: isOn ? Hud.yellow : Hud.ink, cut: 8)
        }
        .buttonStyle(.plain)
        .disabled(!enabled || !option.enabled)
        .opacity(option.enabled ? 1 : 0.4)
        .accessibilityLabel(option.title)
        .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    }
}

/// Campo de texto con el aspecto de Hud (para claves y ID de voz).
struct VoiceField<Content: View>: View {
    private let content: Content

    init(@ViewBuilder _ content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        content
            .font(HudFont.mono(13))
            .foregroundStyle(Hud.paper)
            .tint(Hud.yellow)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.lineStrong, fill: Hud.ink, cut: 6)
    }
}

/// Una entrada de la página principal que abre una subpágina.
struct VoiceEntry: View {
    let title: String
    let how: String
    let accent: Color
    var soon: Bool = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 6) {
                Text(verbatim: title)
                    .font(HudFont.head(15))
                    .foregroundStyle(Hud.paper)
                    .fixedSize(horizontal: false, vertical: true)
                Text(verbatim: how)
                    .font(HudFont.body(12))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
                if soon {
                    VoiceSoonTag()
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.lineStrong, fill: Hud.ink2, echo: accent, cut: 10)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityAddTraits(.isButton)
    }
}

/// «‹ AJUSTES DE VOZ»: vuelve a la página principal.
struct VoiceBackRow: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(verbatim: "‹ " + title.uppercased())
                .font(HudFont.mono(13))
                .tracking(1.0)
                .foregroundStyle(Hud.yellow)
                .padding(.vertical, 6)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: - Sistema y archivos

/// Tamaño de una carpeta (suma de sus archivos).
func voiceDirectorySize(_ url: URL) -> Int64 {
    let keys: [URLResourceKey] = [.fileSizeKey, .isRegularFileKey]
    guard let enumerator = FileManager.default.enumerator(at: url, includingPropertiesForKeys: keys) else {
        return 0
    }
    var total: Int64 = 0
    for case let file as URL in enumerator {
        guard let values = try? file.resourceValues(forKeys: Set(keys)), values.isRegularFile == true else {
            continue
        }
        total += Int64(values.fileSize ?? 0)
    }
    return total
}

/// «1,2 MB», con el formato de archivos del sistema.
func voiceSizeText(_ bytes: Int64) -> String {
    ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
}

// MARK: - Paquetes de frases (VoiceService / VoiceCatalog)

/// Los paquetes de frases de Capri: bajar, comprobar y borrar (voiceGetCard y CapriVoice de Android).
@MainActor
struct VoicePacksCard: View {
    @ObservedObject var voice: VoiceService

    private var missing: [VoicePack] {
        VoiceCatalog.packs.filter { !voice.isInstalled($0.id) }
    }

    private var installedCount: Int {
        VoiceCatalog.packs.filter { voice.isInstalled($0.id) }.count
    }

    private var installedBytes: Int64 {
        voice.libraries.values.reduce(Int64(0)) { total, library in
            total + voiceDirectorySize(library.directory)
        }
    }

    private var totalBytes: Int64 {
        VoiceCatalog.packs.reduce(Int64(0)) { total, pack in total + Int64(pack.bytes) }
    }

    var body: some View {
        VoiceCard(accent: Hud.yellow) {
            VoiceTitle("Su voz")
            VoiceHow("Sus frases grabadas y su voz en el teléfono, se bajan una vez.")
            VoiceNote("Frases: \(installedCount) de \(VoiceCatalog.packs.count) idiomas", color: Hud.paper2)
            if !missing.isEmpty {
                Button {
                    Task { @MainActor in
                        for pack in missing {
                            await voice.download(pack)
                        }
                    }
                } label: {
                    Text(verbatim: "Bajar su voz (\(voiceSizeText(totalBytes)))")
                }
                .buttonStyle(HudButtonStyle(.main))
                .disabled(!voice.installing.isEmpty)
            }
            if !voice.installing.isEmpty {
                // VoiceService no informa el porcentaje: se muestra que está trabajando.
                HStack(spacing: 10) {
                    ProgressView()
                        .tint(Hud.yellow)
                    VoiceNote("Bajando su voz…")
                }
            }
            ForEach(VoiceCatalog.packs, id: \.id) { pack in
                VoicePackLine(voice: voice, pack: pack)
            }
            if let error = voice.lastError {
                VoiceNote(error, color: Hud.red)
            }
            VoiceNote("Ocupa \(voiceSizeText(installedBytes)) en el teléfono", color: Hud.paper2)
            VoiceHow("Sus paquetes vienen del canal público de Capri en GitHub y se comprueban byte a byte antes de abrirlos.")
        }
    }
}

/// Una fila por idioma: instalado o no, comprobar, borrar o bajar.
@MainActor
private struct VoicePackLine: View {
    @ObservedObject var voice: VoiceService
    let pack: VoicePack
    @State private var result = ""

    private var name: String {
        pack.lang == "es-MX" ? "Español latino" : "Inglés"
    }

    private var library: VoiceClipLibrary? {
        voice.libraries[pack.id]
    }

    private var busy: Bool {
        !voice.installing.isEmpty
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let library {
                Text(verbatim: "\(name) · v\(library.version) · \(library.clips.count) frases")
                    .font(HudFont.head(14))
                    .foregroundStyle(Hud.green)
                    .fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 10) {
                    Button {
                        verify(library)
                    } label: {
                        Text(verbatim: "Verificar")
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .disabled(busy)

                    Button {
                        voice.uninstall(pack.id)
                        result = ""
                    } label: {
                        Text(verbatim: "Eliminar")
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .disabled(busy)
                }
            } else {
                Text(verbatim: "\(name) · no instalado")
                    .font(HudFont.head(14))
                    .foregroundStyle(Hud.paper2)
                Button {
                    Task { @MainActor in
                        await voice.download(pack)
                    }
                } label: {
                    Text(verbatim: "Descargar")
                }
                .buttonStyle(HudButtonStyle(.green))
                .disabled(busy)
            }
            if !result.isEmpty {
                VoiceNote(result, color: Hud.paper2)
            }
        }
    }

    private func verify(_ library: VoiceClipLibrary) {
        result = "Comprobando…"
        Task { @MainActor in
            do {
                try await Task.detached(priority: .utility) {
                    try library.verify()
                }.value
                result = "Listo."
            } catch {
                result = "No se pudo: \(error.localizedDescription)"
            }
        }
    }
}

// MARK: - Voz del teléfono

/// Escucha una voz del sistema (AVSpeechSynthesizer) para elegir la que más se parezca a ella.
@MainActor
final class VoicePreviewer: ObservableObject {
    private let synth = AVSpeechSynthesizer()

    func speak(_ voice: AVSpeechSynthesisVoice) {
        synth.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: VoiceText.sample)
        utterance.voice = voice
        synth.speak(utterance)
    }

    func stop() {
        synth.stopSpeaking(at: .immediate)
    }
}

/// La lista de voces del teléfono para el idioma de la app (Ajustes de voz › Escuchar y elegir).
@MainActor
struct PhoneVoicePicker: View {
    @ObservedObject var vm: VoiceSettingsModel
    let base: String
    @Environment(\.dismiss) private var dismiss
    @StateObject private var preview = VoicePreviewer()

    private var voices: [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.lowercased().hasPrefix(base) }
            .sorted { a, b in
                if a.quality.rawValue != b.quality.rawValue {
                    return a.quality.rawValue > b.quality.rawValue
                }
                return a.name < b.name
            }
    }

    private var savedName: String {
        vm.text("phoneVoice_\(base)", "")
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    HudLabel("Voz del teléfono")
                        .padding(.top, 16)
                    VoiceHow("Cuando habla con la voz del teléfono (su voz no está instalada, u otro idioma), elige la que más se le parezca.")
                    if voices.isEmpty {
                        VoiceNote("Tu teléfono no tiene voces para este idioma.")
                    }
                    ForEach(voices, id: \.identifier) { voice in
                        HStack(spacing: 8) {
                            Button {
                                preview.speak(voice)
                            } label: {
                                Text(verbatim: "\(voice.name) · \(voice.language)")
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .buttonStyle(HudButtonStyle(voice.identifier == savedName ? .green : .line))
                            Button {
                                vm.setText("phoneVoice_\(base)", voice.identifier)
                                preview.stop()
                                dismiss()
                            } label: {
                                Text(verbatim: "Elegir")
                            }
                            .buttonStyle(HudButtonStyle(.green))
                        }
                    }
                    Button {
                        preview.stop()
                        dismiss()
                    } label: {
                        Text(verbatim: "Cancelar")
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .padding(.top, 8)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 40)
            }
        }
        .onDisappear {
            preview.stop()
        }
    }
}

// MARK: - Micrófono de sus oídos

/// Qué micrófono escucha: Automático, o uno de los que iOS tiene conectados (con su tipo y la marca de la elección).
struct MicInputCard: View {
    @State private var ports: [MicPort] = []
    @State private var saved: String? = nil
    @State private var permission: AVAudioApplication.recordPermission = .undetermined
    @State private var current = "Automático"

    private var selected: MicPort? {
        MicChoice.resolve(saved: saved, available: ports)
    }

    var body: some View {
        VoiceCard(accent: Hud.green) {
            VoiceTitle("Micrófono")
            VoiceHow("Qué micrófono usan sus oídos. Automático usa los audífonos si hay unos conectados.")
            micRow("Automático (recomendado)", kind: "", isOn: selected == nil) {
                MicInput.choose(nil)
            }
            ForEach(ports, id: \.uid) { port in
                micRow(port.name, kind: port.kind, isOn: selected == port) {
                    MicInput.choose(port.uid)
                }
            }
            VoiceNote("Ahora oye por: \(current)", color: Hud.paper2)
            if permission == .denied {
                VoiceNote("Capri no tiene permiso del micrófono. Actívalo en Ajustes de iPhone › Capri.")
                Button {
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        UIApplication.shared.open(url)
                    }
                } label: {
                    Text(verbatim: "Abrir Ajustes")
                }
                .buttonStyle(HudButtonStyle(.line))
            }
        }
        .onAppear { reload() }
        .onReceive(NotificationCenter.default.publisher(for: MicInput.changed)) { _ in reload() }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.routeChangeNotification)) { _ in reload() }
    }

    private func reload() {
        ports = MicInput.ports()
        saved = MicInput.savedUID
        permission = MicInput.permission()
        current = MicInput.currentName()
    }

    private func micRow(_ title: String, kind: String, isOn: Bool, pick: @escaping () -> Void) -> some View {
        Button {
            pick()
            reload()
        } label: {
            HStack(spacing: 8) {
                Text(verbatim: isOn ? "✓" : " ")
                    .font(HudFont.mono(13))
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: title)
                        .font(HudFont.head(14))
                    if !kind.isEmpty {
                        Text(verbatim: kind)
                            .font(HudFont.mono(11))
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(HudButtonStyle(isOn ? .green : .line))
        .accessibilityLabel(title)
        .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    }
}

// MARK: - Voz en la nube (Fish Audio / ElevenLabs)

/// Su voz en la nube con tu clave (fishCard de Android). La clave se guarda sellada (AppConfig.setSealed).
@MainActor
struct VoiceCloudCard: View {
    @ObservedObject var vm: VoiceSettingsModel
    let language: String
    @Environment(\.openURL) private var openURL
    @State private var keyDraft = ""
    @State private var voiceDraft = ""
    @State private var note = ""

    private var eleven: Bool {
        vm.text("fishProvider", "fish") == "eleven"
    }

    private var hasKey: Bool {
        !vm.sealedText("fishKey").isEmpty
    }

    private var voiceKey: String {
        eleven ? "elevenVoice" : "fishVoice"
    }

    private var customVoice: String {
        vm.text(voiceKey, "")
    }

    private var hasCapriVoice: Bool {
        CloudVoiceClient.capriVoices[language] != nil
    }

    private var keyURL: URL? {
        URL(string: eleven ? "https://elevenlabs.io/app/settings/api-keys" : "https://fish.audio/app/api-keys/")
    }

    private var howText: String {
        eleven
            ? "Con tu propia clave de ElevenLabs y el ID de una voz de tu cuenta, habla con esa voz en tiempo real en cada respuesta. Necesita internet; si falla o se acaba tu crédito, vuelve a su voz del teléfono. Tu clave se queda en este teléfono."
            : "Con tu propia clave de Fish Audio, habla con su voz en tiempo real en cada respuesta: empieza a sonar en medio segundo, mientras su IA todavía escribe. Necesita internet; sin él, o si tu clave se queda sin saldo, usa su voz del teléfono. Tu clave se guarda solo en este teléfono, cifrada."
    }

    private var stateText: String {
        if !hasKey {
            return "Sin clave: pon la tuya para usarla."
        }
        if !vm.bool("fishOn", true) {
            return "Apagada: usa su voz del teléfono."
        }
        let hasVoice = !customVoice.isEmpty || (!eleven && hasCapriVoice)
        if !hasVoice {
            return eleven
                ? "Falta el ID de una voz de tu cuenta de ElevenLabs (botón de abajo)."
                : "Su voz en Fish llega pronto. Mientras, puedes poner el ID de otra voz de Fish."
        }
        var text = "Encendida: sus respuestas suenan con su voz en la nube."
        if !customVoice.isEmpty {
            text += " · con otra voz"
        }
        if !eleven && !hasCapriVoice {
            text += " · en este idioma usa su voz de otro idioma"
        }
        return text
    }

    var body: some View {
        VoiceCard {
            VoiceTitle("Su voz en la nube (Fish Audio / ElevenLabs)")
            VoiceHow(howText)
            VoiceTitle("Servicio")
            VoiceChoice(
                options: [
                    VoiceOption<String>(value: "fish", title: "Fish Audio"),
                    VoiceOption<String>(value: "eleven", title: "ElevenLabs"),
                ],
                selected: eleven ? "eleven" : "fish"
            ) { value in
                vm.setText("fishProvider", value)
            }
            VoiceNote(stateText, color: Hud.paper2)
            if hasKey {
                keyActions
            } else {
                keyEntry
            }
            if !note.isEmpty {
                VoiceNote(note, color: Hud.paper2)
            }
        }
        .onAppear {
            voiceDraft = customVoice
        }
    }

    private var keyEntry: some View {
        VStack(alignment: .leading, spacing: 10) {
            VoiceField {
                SecureField(eleven ? "Tu clave de API de ElevenLabs" : "Tu clave de API de Fish Audio", text: $keyDraft)
            }
            HStack(spacing: 10) {
                Button {
                    keyDraft = (UIPasteboard.general.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                } label: {
                    Text(verbatim: "Pegar")
                }
                .buttonStyle(HudButtonStyle(.line))

                Button {
                    saveKey()
                } label: {
                    Text(verbatim: "Guardar")
                }
                .buttonStyle(HudButtonStyle(.green))
                .disabled(keyDraft.isEmpty)
            }
            Button {
                if let url = keyURL {
                    openURL(url)
                }
            } label: {
                Text(verbatim: "Conseguir una clave ↗")
            }
            .buttonStyle(HudButtonStyle(.line))
        }
    }

    private var keyActions: some View {
        VStack(alignment: .leading, spacing: 10) {
            VoiceChoice(options: VoiceOptions.onOff, selected: vm.bool("fishOn", true)) { value in
                vm.setBool("fishOn", value)
            }
            if !eleven {
                VoiceTitle("Modelo de voz")
                VoiceChoice(
                    options: [
                        VoiceOption<String>(value: "s2.1-pro-free", title: "Gratis"),
                        VoiceOption<String>(value: "s2.1-pro", title: "Pro (usa tu saldo)"),
                    ],
                    selected: vm.text("fishModel", "s2.1-pro-free")
                ) { value in
                    vm.setText("fishModel", value)
                }
            }
            Button {
                testVoice()
            } label: {
                Text(verbatim: "Probar")
            }
            .buttonStyle(HudButtonStyle(.green))

            VoiceTitle(eleven ? "Voz de ElevenLabs" : "Otra voz de Fish")
            VoiceHow(eleven
                ? "Pega el ID de una voz de tu cuenta de ElevenLabs (en tu biblioteca de voces, «ID»)."
                : "Pega el ID o el enlace de una voz de fish.audio. Vacío: su propia voz.")
            VoiceField {
                TextField(eleven ? "ID de la voz" : "ID o enlace de la voz", text: $voiceDraft)
            }
            HStack(spacing: 10) {
                Button {
                    saveVoice()
                } label: {
                    Text(verbatim: "Guardar voz")
                }
                .buttonStyle(HudButtonStyle(.line))

                if !eleven {
                    Button {
                        voiceDraft = ""
                        vm.setText("fishVoice", "")
                    } label: {
                        Text(verbatim: "Su voz")
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
            }
            Button {
                vm.setSealed("fishKey", "")
                note = ""
            } label: {
                Text(verbatim: "Quitar mi clave")
            }
            .buttonStyle(HudButtonStyle(.line))
        }
    }

    private func saveKey() {
        let key = keyDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        // Sin comprobarla en la red (no hay FishVoice en iPhone): solo que tenga forma de clave.
        guard key.count >= 8, !key.contains(where: { $0.isWhitespace }) else {
            note = "Esa clave no funciona. Revisa que la copiaste completa."
            return
        }
        guard vm.setSealed("fishKey", key) else {
            note = "No se pudo guardar la clave en este iPhone."
            return
        }
        keyDraft = ""
        note = "Listo: su voz en la nube está encendida."
    }

    private func saveVoice() {
        let raw = voiceDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        // Vale también un enlace: el ID es la última parte.
        let last = raw.components(separatedBy: "/").last ?? ""
        let id = last.components(separatedBy: "?").first ?? ""
        let valid = id.range(of: "^[A-Za-z0-9_-]{6,64}$", options: .regularExpression) != nil
        vm.setText(voiceKey, valid ? id : "")
        voiceDraft = valid ? id : ""
        note = (!valid && !raw.isEmpty) ? "Ese ID no parece válido." : ""
    }

    private func testVoice() {
        let lang = language
        Task { @MainActor in
            VoiceHandlers.speaker.say([
                "text": VoiceText.sample,
                "lang": lang,
                "kind": "test",
                "id": "fish-test",
            ])
        }
    }
}
