import AVFoundation
import CapriCore
import SwiftUI

// Ajustes de voz de Capri en iOS: la misma página que «Ajustes de voz» de Android (MainActivity.voicePage).
// Una pantalla por cada cosa, como en Android: bajar su voz, la nube, GPT Live, cómo suena, sus oídos y los avanzados.
// Lo que en iPhone aún no existe (oído, voz neuronal, GPT Live) se ve, con el aviso «próximamente en iPhone», y no responde.
// Las piezas están en VoiceSettingsParts.swift.

@MainActor
struct VoiceSettingsView: View {
    @EnvironmentObject private var model: AppModel
    @StateObject private var vm = VoiceSettingsModel()
    @State private var page: VoicePage = .root
    @State private var showPhoneVoices = false
    @State private var note = ""

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if page != .root {
                        VoiceBackRow(title: "Ajustes de voz") {
                            note = ""
                            page = .root
                        }
                    }
                    pageContent
                }
                .padding(.horizontal, 16)
                .padding(.top, 12)
                // Espacio para la píldora de pestañas, que flota abajo.
                .padding(.bottom, 110)
            }
        }
    }

    @ViewBuilder
    private var pageContent: some View {
        switch page {
        case .root:
            rootPage
        case .get:
            getPage
        case .cloud:
            cloudPage
        case .live:
            livePage
        case .sound:
            soundPage
        case .ears:
            earsPage
        case .advanced:
            advancedPage
        }
    }

    // MARK: - Estado derivado

    private var language: String {
        model.settings.language
    }

    /// El idioma base (es, en…) para las claves por idioma, como baseLanguage de VoiceSpeaker.
    private var base: String {
        String(language.prefix { $0 != "-" }).lowercased()
    }

    private var cloud: Bool {
        vm.bool("voiceCloud", true)
    }

    private var hasKey: Bool {
        !vm.sealedText("fishKey").isEmpty
    }

    private var whereText: String {
        if cloud && !hasKey {
            return "Elegiste la nube, pero falta tu clave: ponla en «Voz en la nube»."
        }
        return cloud ? "Sus respuestas: en la nube (Fish Audio)." : "Sus respuestas: local, en este teléfono."
    }

    private var accents: [VoiceOption<String>] {
        VoiceOptions.accents[base] ?? []
    }

    private var accentDefault: String {
        accents.first?.value ?? ""
    }

    private var modeWhy: String {
        switch vm.text("voiceMode", "automatic") {
        case "fidelity":
            return "Máxima fidelidad: solo su voz. Las respuestas nuevas con su voz si tienes uno de sus motores; si no, por escrito.\n" + VoiceText.fidelityNote
        case "custom":
            return "Personalizado: tú eliges el motor abajo.\n" + VoiceText.answerNote
        case "light":
            return "Ligero: nunca se carga un modelo. Sus frases (sin modelo) y la voz del teléfono."
        default:
            return "Automático/Equilibrado: sus frases para sus momentos; las respuestas nuevas con la voz de la nube si la tienes puesta, si no con la voz del teléfono.\n" + VoiceText.answerNote
        }
    }

    /// Los motores de respuesta: el neuronal aún no existe en iPhone.
    private var engineOptions: [VoiceOption<String>] {
        [
            VoiceOption(value: "system", title: "Voz del teléfono"),
            VoiceOption(value: "neural", title: "Su voz (próximamente en iPhone)", enabled: false),
            VoiceOption(value: "text", title: "Solo texto"),
        ]
    }

    // MARK: - Acciones

    /// Rendimiento: como setVoiceMode de Android (fuera de «personalizado», las frases quedan encendidas).
    private func setMode(_ mode: String) {
        vm.setText("voiceMode", mode)
        if mode != "custom" {
            vm.setBool("voiceClips", true)
        }
    }

    /// Un motor de respuestas concreto: pasa a «personalizado», como pickEngine de Android.
    private func pickEngine(_ engine: String) {
        guard engine != "neural" else { return }
        vm.setText("voiceEngine", engine)
        vm.setText("voiceMode", "custom")
    }

    /// Escucha una de sus frases (como testVoice de Android), con los mismos avisos.
    private func testClip() {
        note = ""
        guard vm.bool("voiceClips", true) else {
            note = "«Frases con su voz» está apagado: préndelo para oírla."
            return
        }
        guard vm.bool("speak", true) else {
            note = "Su voz está apagada (Su voz › Activado)."
            return
        }
        guard AVAudioSession.sharedInstance().outputVolume > 0 else {
            note = "Tu volumen multimedia está en 0: súbelo y prueba otra vez."
            return
        }
        let tag = VoiceService.voiceLanguage(for: language) ?? "es-MX"
        guard let library = model.voice.libraries.values.first(where: { $0.language == tag }) else {
            note = "Aún no están sus frases: primero toca «Bajar su voz»."
            return
        }
        let greetings = library.clips.filter { $0.eventId.hasPrefix("greeting") }
        let pool = greetings.isEmpty ? library.clips : greetings
        guard let clip = pool.randomElement() else {
            note = "Aún no están sus frases: primero toca «Bajar su voz»."
            return
        }
        let lang = language
        Task { @MainActor in
            VoiceHandlers.speaker.say([
                "text": clip.text,
                "lang": lang,
                "clip": clip.id,
                "kind": "answer",
                "id": "settings-test",
            ])
        }
    }

    // MARK: - Cabeceras

    private func pageHeader(_ title: String, _ how: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(verbatim: title)
                .font(HudFont.head(22))
                .foregroundStyle(Hud.yellow)
                .fixedSize(horizontal: false, vertical: true)
            VoiceHow(how)
        }
    }

    // MARK: - Página principal

    private var rootPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            HudLabel("Ajustes de voz")
            VoiceHow("Su voz: bajarla, sus motores para respuestas nuevas, sus frases, sus oídos y la voz del teléfono.")

            // Igual que el botón «¿CÓMO LE PONGO SU VOZ?» de Android: lleva a la pantalla de bajar su voz.
            Button {
                page = .get
            } label: {
                Text("¿Cómo le pongo su voz?")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.line))

            VoiceCard {
                HudLabel("Su voz")
                VoiceTitle("Su voz")
                VoiceHow("Apagada: te sigue escuchando y respondiendo, pero solo por escrito.")
                VoiceChoice(options: VoiceOptions.onOff, selected: vm.bool("speak", true)) { value in
                    vm.setBool("speak", value)
                }
                VoiceTitle("Leer en voz alta lo que responde en el chat")
                VoiceHow("Lo que te contesta en su chat (su burbuja y la pestaña Chat) también lo dice en voz alta, no solo cuando le hablas. Si la respuesta es larga, dice sus primeras frases.")
                VoiceChoice(options: VoiceOptions.onOff, selected: vm.bool("speakChat", true)) { value in
                    vm.setBool("speakChat", value)
                }
            }

            VoiceCard(accent: Hud.yellow) {
                VoiceTitle("Voz: en la nube o local")
                VoiceHow("En la nube responde con Fish Audio (tu clave, necesita internet). Local usa su voz en este teléfono. Sin internet siempre usa la local.")
                VoiceChoice(
                    options: [
                        VoiceOption<Bool>(value: false, title: "Local"),
                        VoiceOption<Bool>(value: true, title: "En la nube"),
                    ],
                    selected: cloud
                ) { value in
                    vm.setBool("voiceCloud", value)
                    if value && !hasKey {
                        page = .cloud
                    }
                }
                VoiceNote(whereText, color: Hud.yellow)
            }

            VoiceEntry(
                title: "Bajar su voz",
                how: "Sus frases grabadas y su voz en el teléfono, se bajan una vez.",
                accent: Hud.yellow
            ) {
                page = .get
            }
            VoiceEntry(
                title: "Voz en la nube: ElevenLabs o Fish Audio (clave API)",
                how: "Tu clave de ElevenLabs o Fish Audio: una voz natural en cada respuesta.",
                accent: Hud.cyan
            ) {
                page = .cloud
            }
            VoiceEntry(
                title: "GPT Live (voz en tiempo real)",
                how: "Habla en tiempo real con OpenAI, con tu propia clave.",
                accent: Hud.yellow,
                soon: true
            ) {
                page = .live
            }
            VoiceEntry(
                title: "Cómo suena",
                how: "Tono, velocidad, acento y la voz del teléfono.",
                accent: Hud.mane
            ) {
                page = .sound
            }
            VoiceEntry(
                title: "Sus oídos",
                how: "«Capri, …», solo tu voz y el ruido de tu alrededor.",
                accent: Hud.green,
                soon: true
            ) {
                page = .ears
            }
            if !cloud {
                VoiceEntry(
                    title: "Ajustes avanzados",
                    how: "Su voz local: frases, modos, motores y paquetes.",
                    accent: Hud.mane
                ) {
                    page = .advanced
                }
            }
        }
    }

    // MARK: - Bajar su voz (paquetes de frases)

    private var getPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            pageHeader("Bajar su voz", "Sus frases grabadas y su voz en el teléfono, se bajan una vez.")
            VoicePacksCard(voice: model.voice)
        }
    }

    // MARK: - Voz en la nube

    private var cloudPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            pageHeader("Voz en la nube: ElevenLabs o Fish Audio (clave API)", "Tu clave de ElevenLabs o Fish Audio: una voz natural en cada respuesta.")
            VoiceCloudCard(vm: vm, language: language)
        }
    }

    // MARK: - GPT Live

    private var livePage: some View {
        VStack(alignment: .leading, spacing: 18) {
            pageHeader("GPT Live (voz en tiempo real)", "Habla con ella en voz alta y en tiempo real (API Realtime de OpenAI) y interrúmpela cuando quieras. Usa tu propia clave de OpenAI.")
            VoiceCard(accent: Hud.yellow) {
                VoiceSoonTag()
            }
            .disabled(true)
            .opacity(0.5)
        }
    }

    // MARK: - Cómo suena

    private var soundPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            pageHeader("Cómo suena", "Tono, velocidad, acento y la voz del teléfono.")
            VoiceCard {
                VoiceTitle("Su voz")
                VoiceChoice(options: VoiceOptions.pitches, selected: vm.number("voicePitch", 1.0)) { value in
                    vm.setNumber("voicePitch", value)
                }
                VoiceTitle("Qué tan rápido habla")
                VoiceChoice(options: VoiceOptions.rates, selected: vm.number("voiceRate", 1.0)) { value in
                    vm.setNumber("voiceRate", value)
                }
                if !accents.isEmpty {
                    VoiceTitle("Su acento")
                    VoiceHow("Cómo suena en este idioma, como se habla en cada lugar (también le ayuda a entenderte). Si tu teléfono no tiene voz para alguno, usa la de siempre de ese idioma; el motor de voz de Google tiene casi todos.")
                    VoiceChoice(options: accents, selected: vm.text("voiceAccent_\(base)", accentDefault)) { value in
                        vm.setText("voiceAccent_\(base)", value)
                    }
                }
                VoiceTitle("Voz del teléfono")
                VoiceHow("Cuando habla con la voz del teléfono (su voz no está instalada, u otro idioma), elige la que más se le parezca.")
                Button {
                    showPhoneVoices = true
                } label: {
                    Text(verbatim: "Escuchar y elegir ›")
                }
                .buttonStyle(HudButtonStyle(.line))
            }
            .sheet(isPresented: $showPhoneVoices) {
                PhoneVoicePicker(vm: vm, base: base)
            }
        }
    }

    // MARK: - Sus oídos (todavía no existen en iPhone)

    private var earsPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            pageHeader("Sus oídos", "«Capri, …», solo tu voz y el ruido de tu alrededor.")
            VoiceCard(accent: Hud.green) {
                VoiceHow(VoiceText.earsNote)
                VoiceSoonBlock("Escucha pasiva («Oye Capri»)", "Un modelo pequeño en tu teléfono escucha solo su nombre: sin pitidos y sin que el micrófono se prenda y se apague. Se descarga una vez por idioma (unos 40 MB) con Wi-Fi.") {
                    EmptyView()
                }
                VoiceSoonBlock("Solo mi voz", "Al activarlo aprende tu voz: dile «Capri, hola» 3 veces, cerca del teléfono y sin tele ni videos sonando. Hasta que te conozca, ignora a todos. Se queda en tu teléfono.") {
                    EmptyView()
                }
                VoiceSoonBlock("Recordar mi voz en mis otros teléfonos", "Tu huella de voz (solo una lista de números, nunca grabaciones) se guarda con tu cuenta. Apagado por defecto.") {
                    VoiceChoice(options: VoiceOptions.onOff, selected: false) { _ in }
                }
                VoiceSoonBlock("Micrófono", "Qué micrófono usan sus oídos. Automático usa los audífonos si hay unos conectados.") {
                    VoiceChoice(options: VoiceOptions.routes, selected: "auto") { _ in }
                }
                VoiceSoonBlock("Salida de su voz", "Por dónde suena su voz: automático (lo decide el sistema), la bocina del teléfono o los audífonos.") {
                    VoiceChoice(options: VoiceOptions.routes, selected: "auto") { _ in }
                }
                VoiceSoonBlock("Conversación continua (experimental)", "Mientras esté activa, Capri escucha sin esperar su nombre. Puede haber activaciones por su propia voz o por ruido. Apágala cuando termines.") {
                    VoiceChoice(options: VoiceOptions.onOff, selected: false) { _ in }
                }
                VoiceSoonBlock("Proyectar a otra pantalla", "Su cara, en grande: con cable HDMI/USB-C o pantalla inalámbrica va a esa pantalla; si tu tele solo duplica el teléfono (Smart View, Chromecast), ocupa la pantalla del teléfono y la tele la muestra. Capri tiene que estar encendida.") {
                    EmptyView()
                }
                VoiceSoonBlock("Filtro de ruido", "Con gente o la tele de fondo, puede creer que oyó su nombre. Más estricto: solo te contesta si «Capri» es lo primero que dices y se oye claro. En estricto tampoco cuenta lo que oye mientras mueves el teléfono.") {
                    VoiceChoice(options: VoiceOptions.filters, selected: vm.text("voiceFilter", "normal")) { _ in }
                }
                VoiceSoonBlock("Cómo hablas", "El ritmo con el que hablas, para que sus oídos te entiendan mejor.") {
                    VoiceChoice(options: VoiceOptions.paces, selected: vm.text("voicePace", "normal")) { _ in }
                }
                VoiceSoonBlock("Oído más fino con tu propia clave", "Después de decir su nombre, lo que le pides lo escribe un modelo Whisper en la nube, con tu clave de Groq (gratis) o de OpenAI. Solo se envía el sonido de esa petición, y solo después de su nombre.") {
                    VoiceChoice(options: VoiceOptions.onOff, selected: vm.bool("cloudEars", false)) { _ in }
                }
                VoiceSoonBlock("Oído neuronal opcional", "El modelo pequeño de sus oídos, que escucha su nombre sin conexión. Se baja una vez por idioma, si lo quieres.") {
                    EmptyView()
                }
            }
        }
    }

    // MARK: - Ajustes avanzados (su voz local)

    private var advancedPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            pageHeader("Ajustes avanzados", "Su voz local: frases, modos, motores y paquetes.")
            VoiceCard {
                VoiceTitle("Frases con su voz")
                VoiceChoice(options: VoiceOptions.onOff, selected: vm.bool("voiceClips", true)) { value in
                    vm.setBool("voiceClips", value)
                }
                VoiceTitle("Rendimiento")
                VoiceChoice(options: VoiceOptions.modes, selected: vm.text("voiceMode", "automatic")) { mode in
                    setMode(mode)
                }
                VoiceNote(modeWhy, color: Hud.paper2)
                VoiceTitle("Sus respuestas nuevas")
                VoiceHow("Las respuestas de su IA (Gemini, Grok…) siempre se dicen tal cual: con la voz del teléfono o solo por escrito.")
                VoiceChoice(options: engineOptions, selected: vm.text("voiceEngine", "system")) { engine in
                    pickEngine(engine)
                }
                VoiceTitle("Volumen de sus frases")
                VoiceChoice(options: VoiceOptions.clipVolumes, selected: vm.number("voiceClipVolume", 1.0)) { value in
                    vm.setNumber("voiceClipVolume", value)
                }
                VoiceTitle("Velocidad de sus frases")
                VoiceChoice(options: VoiceOptions.clipSpeeds, selected: vm.number("voiceClipSpeed", 1.0)) { value in
                    vm.setNumber("voiceClipSpeed", value)
                }
                VoiceHow("Acabado SIGNATURE V7.2: ya viene dentro de sus frases en español (nunca se aplica dos veces). En inglés va sin efecto, como se aprobó.")
                Button {
                    testClip()
                } label: {
                    Text(verbatim: "Probar su voz")
                }
                .buttonStyle(HudButtonStyle(.line))
                if !note.isEmpty {
                    VoiceNote(note, color: Hud.paper2)
                }
            }
            VoiceCard(accent: Hud.yellow) {
                VoiceSoonBlock("Sus motores (voz neuronal)", "Para que diga todo con su voz, también las respuestas de su IA, sin internet. Se bajan de Hugging Face y se comprueban por SHA-256.") {
                    EmptyView()
                }
            }
        }
    }
}
