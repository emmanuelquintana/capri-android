import SpriteKit
import SwiftUI

/// Dueño de la escena para que sobreviva a los redibujados de SwiftUI.
@MainActor
final class SceneHolder: ObservableObject {
    let scene: CapriScene

    init() {
        let scene = CapriScene(size: CGSize(width: 390, height: 640))
        scene.scaleMode = .resizeFill
        self.scene = scene
    }
}

/// Frases de la placa-burbuja de Capri según la hora del día (español).
enum CapriLines {
    static func lines(hour: Int) -> [String] {
        switch hour {
        case 5..<12: return morning
        case 12..<20: return afternoon
        default: return night
        }
    }

    private static let morning = [
        "¡Buenos días! ¿Qué nos ponemos hoy?",
        "Buenos días. Hoy huele a café y a buenas combinaciones.",
        "Temprano es mi momento favorito para elegir look.",
        "¿Ya desayunaste? Yo estoy lista para la moda.",
    ]

    private static let afternoon = [
        "¡Buenas tardes! ¿Cómo va tu día?",
        "Tarde perfecta para probar un traje nuevo.",
        "¿Te ayudo a elegir algo para esta tarde?",
        "¿Ya merendaste? Yo sigo aquí, lista.",
    ]

    private static let night = [
        "Buenas noches. ¿Qué tal te fue hoy?",
        "Noche tranquila. Mañana elegimos algo bonito.",
        "¿Sigues despierto? Te acompaño un ratito.",
        "Es tarde. Descansa, que yo también me voy a dormir.",
    ]
}

/// Pestaña «Capri»: la capa web de Android (el personaje y sus páginas) sobre el mismo fondo.
/// El escenario SpriteKit y su placa-burbuja se conservan detrás de `capri.nativeStage` (por defecto, apagado).
struct HomeView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("capri.nativeStage") private var nativeStage = false
    @StateObject private var holder = SceneHolder()
    @State private var greeted = false
    /// Frase completa de la burbuja y lo ya escrito (escribe letra a letra).
    @State private var line = CapriLines.lines(hour: Calendar.current.component(.hour, from: Date())).first ?? ""
    @State private var typed = ""
    /// Sube en cada toque: reinicia la escritura con la nueva frase.
    @State private var lineID = 0

    var body: some View {
        ZStack(alignment: .top) {
            Hud.ink.ignoresSafeArea()
            if nativeStage {
                nativeScene
            } else {
                CapriWebView(page: .renderer, bridge: CapriBridge.shared)
                    .ignoresSafeArea(edges: .top)
            }
        }
        .onAppear { if nativeStage { setup() } }
        .onChange(of: nativeStage) { _, on in
            if on { setup() }
        }
        .onChange(of: model.settings.outfit) { _, newValue in
            holder.scene.outfitID = newValue
        }
        .onChange(of: model.settings.lowPower) { _, _ in
            applySceneSettings()
        }
        .onChange(of: reduceMotion) { _, _ in
            applySceneSettings()
        }
    }

    /// El escenario SpriteKit con su placa-burbuja (modo anterior, sin la capa web).
    private var nativeScene: some View {
        ZStack(alignment: .top) {
            SpriteView(
                scene: holder.scene,
                preferredFramesPerSecond: frameRate,
                options: [.allowsTransparency]
            )
            .ignoresSafeArea()
            bubble
                .padding(.horizontal, 16)
                .padding(.top, 12)
        }
    }

    /// Placa-burbuja «/// CAPRI»: al tocarla cambia la frase y vibra suave.
    private var bubble: some View {
        Button(action: nextLine) {
            VStack(alignment: .leading, spacing: 6) {
                Text("/// CAPRI")
                    .font(HudFont.mono(12))
                    .tracking(1.2)
                    .foregroundStyle(Hud.cyan)
                // La frase completa reserva el tamaño; lo escrito se superpone.
                Text(T(line))
                    .font(HudFont.body(17))
                    .opacity(0)
                    .overlay(alignment: .topLeading) {
                        Text(typed)
                            .font(HudFont.body(17))
                            .foregroundStyle(Hud.paper)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.cyan, fill: Hud.ink2, echo: Hud.red)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(T("Frase de Capri"))
        .accessibilityValue(T(line))
        .accessibilityHint(T("Toca para oír otra frase"))
        .task(id: lineID) { await typeOut(T(line)) }
    }

    /// Escribe la frase letra a letra; con reducir movimiento aparece entera.
    private func typeOut(_ text: String) async {
        guard !reduceMotion else {
            typed = text
            return
        }
        typed = ""
        for character in text {
            guard !Task.isCancelled else { return }
            typed.append(character)
            try? await Task.sleep(nanoseconds: 30_000_000)
        }
    }

    /// Otra frase de la misma franja horaria, distinta de la actual.
    private func nextLine() {
        let hour = Calendar.current.component(.hour, from: Date())
        let others = CapriLines.lines(hour: hour).filter { $0 != line }
        line = others.randomElement() ?? line
        lineID += 1
        Haptics.tap()
    }

    /// Modo bajo consumo o reducir movimiento: 30 fps en vez de 60.
    private var frameRate: Int {
        (model.settings.lowPower || reduceMotion) ? 30 : 60
    }

    private func setup() {
        let scene = holder.scene
        let app = model
        scene.onEvent = { event in
            Task { @MainActor in
                let settings = app.settings
                guard settings.voiceClips else { return }
                app.voice.speak(event, language: settings.language)
            }
        }
        scene.outfitID = model.settings.outfit
        applySceneSettings()
        if !greeted {
            greeted = true
            scene.trigger(.greeting)
        }
    }

    private func applySceneSettings() {
        holder.scene.configure(lowPower: model.settings.lowPower, reduceMotion: reduceMotion)
    }
}
