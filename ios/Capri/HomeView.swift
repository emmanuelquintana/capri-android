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

struct HomeView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var holder = SceneHolder()
    @State private var greeted = false

    var body: some View {
        SpriteView(
            scene: holder.scene,
            preferredFramesPerSecond: frameRate,
            options: [.allowsTransparency]
        )
        .ignoresSafeArea()
        .background(Color(.systemBackground))
        .onAppear { setup() }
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
