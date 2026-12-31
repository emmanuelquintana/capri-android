import SwiftUI

// La vista guiada de lo nuevo (como Tour.kt en Android). Los pasos son los de app/src/main/assets/android/tour.json,
// la misma carpeta compartida que el resto de assets (en el bundle: assets/android/tour.json). Se muestra una vez por
// id del archivo (UserDefaults «tourSeen»); Ajustes › Ayuda la vuelve a abrir. La voz de cada paso no está en iOS.

enum Tour {
    /// La clave de UserDefaults: guarda el id del tour ya visto («1.17.0»).
    static let seenKey = "tourSeen"

    struct Step: Decodable {
        let target: String
        /// Título y texto por idioma («es», «en», …). Si falta el de la app, va en español.
        let title: [String: String]
        let text: [String: String]
    }

    struct Document: Decodable {
        let id: String
        let steps: [Step]
    }

    /// Lee tour.json del bundle; nil si no está (o no se puede leer).
    static func load() -> Document? {
        guard let url = Bundle.main.resourceURL?.appendingPathComponent("assets/android/tour.json"),
              let data = try? Data(contentsOf: url) else {
            return nil
        }
        return try? JSONDecoder().decode(Document.self, from: data)
    }

    /// Verdadero si hay pasos y su id aún no se ha visto.
    static func due() -> Bool {
        guard let document = load(), !document.steps.isEmpty else { return false }
        return UserDefaults.standard.string(forKey: seenKey) != document.id
    }

    /// Marca el tour actual como visto (al cerrarlo, por el botón o deslizando).
    static func markSeen() {
        guard let id = load()?.id else { return }
        UserDefaults.standard.set(id, forKey: seenKey)
    }

    /// El texto de un paso en el idioma de la app; sin traducción, español.
    static func localized(_ values: [String: String]) -> String {
        let lang = Ui17Text.lang()
        return values[lang] ?? values["es"] ?? values["en"] ?? ""
    }
}

/// La guía a pantalla casi completa: tarjetas que se deslizan, con «Siguiente» y «Saltar» en el estilo de los botones HUD.
struct TourView: View {
    /// Cierra la hoja (RootView la quita; Tour.markSeen() se llama al desaparecer).
    let onClose: () -> Void

    @State private var index = 0
    private let steps: [Tour.Step] = Tour.load()?.steps ?? []

    var body: some View {
        HudScreen {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text(verbatim: "\(min(index + 1, max(steps.count, 1))) / \(steps.count)")
                        .font(HudFont.mono(12))
                        .tracking(1.4)
                        .foregroundStyle(Hud.cyan)
                    Spacer()
                    Button(Ui17Text.text(.tourSkip)) {
                        onClose()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
                .padding(.top, 16)

                TabView(selection: $index) {
                    ForEach(0..<steps.count, id: \.self) { i in
                        TourCard(step: steps[i])
                            .tag(i)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .always))

                Button(isLast ? Ui17Text.text(.tourDone) : Ui17Text.text(.tourNext)) {
                    if isLast {
                        onClose()
                    } else {
                        withAnimation { index += 1 }
                    }
                }
                .buttonStyle(HudButtonStyle(.main))
                .frame(maxWidth: .infinity)
                .padding(.bottom, 16)
            }
            .padding(.horizontal, 20)
        }
        .onDisappear {
            Tour.markSeen()
        }
    }

    /// Verdadero en la última tarjeta (y si no hay ninguna).
    private var isLast: Bool {
        index >= steps.count - 1
    }
}

/// Una tarjeta de la guía: el título en amarillo y el texto debajo, en una placa HUD.
private struct TourCard: View {
    let step: Tour.Step

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(verbatim: Tour.localized(step.title))
                    .font(HudFont.head(28))
                    .foregroundStyle(Hud.yellow)
                    .fixedSize(horizontal: false, vertical: true)
                Text(verbatim: Tour.localized(step.text))
                    .font(HudFont.body(17))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.cyan, echo: Hud.mane)
            .padding(.horizontal, 2)
            .padding(.bottom, 8)
        }
    }
}
