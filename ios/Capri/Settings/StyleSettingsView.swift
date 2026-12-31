import SwiftUI
import UIKit

/// Ajustes › Personalizar (stylePage de MainActivity.kt): la tienda comunitaria, el vestuario (con sus trajes animados
/// de wardrobe/catalog.json), crear tu propia skin y que se vista sola.
struct StyleSettingsView: View {
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: T("Personalizar"), intro: T("Su ropa: el vestuario, la tienda comunitaria y tu propia skin.")) {
            StoreCard()
            WardrobeCard()
            SkinCard()
            AutoDressCard()
        }
    }
}

/// La tienda comunitaria, grande y marcada como nueva. Abre la tienda de la pantalla de vestuario en la capa web.
private struct StoreCard: View {
    var body: some View {
        SettingsCard(frame: Hud.yellow, echo: Hud.mane) {
            HStack(alignment: .center) {
                SettingsTitle(text: T("Tienda comunitaria"), color: Hud.cyan)
                Spacer(minLength: 8)
                Text("NUEVO")
                    .font(HudFont.mono(11))
                    .tracking(1.2)
                    .foregroundStyle(Hud.ink)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Hud.green)
            }
            SettingsBody(text: T("Skins hechas por la comunidad, con el nombre de quien las dibujó. Solo se descarga la que añades."))
            Button(T("Abrir la tienda ›")) {
                SettingsKit.open("closet", ["store": "1"])
            }
            .buttonStyle(HudButtonStyle(.main))
        }
    }
}

/// El vestuario: cuántos trajes y animaciones hay, un traje que cambia solo cada 2,2 s y el acceso a su pantalla.
private struct WardrobeCard: View {
    @State private var outfits: [OutfitEntry] = []
    @State private var animationCount = 0
    @State private var index = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private let ticker = Timer.publish(every: 2.2, on: .main, in: .common).autoconnect()

    var body: some View {
        SettingsCard(frame: Hud.yellow, echo: Hud.mane) {
            Text("VESTUARIO")
                .font(HudFont.mono(12))
                .tracking(1.2)
                .foregroundStyle(Hud.yellow)
            SettingsTitle(text: T("Vístela a tu manera"), color: Hud.paper)

            stage

            HStack(spacing: 8) {
                statBox(value: outfits.count, word: "conjuntos")
                statBox(value: animationCount, word: "animaciones")
            }

            SettingsBody(text: T("Conjuntos para cada ánimo, de diario, de Cyberpunk: Edgerunners, de Navidad y de la comunidad. Accesorios que se ponen sobre cualquier conjunto, auras y efectos con movimiento, y filtros por categoría para encontrar lo que buscas."))
            SettingsBody(text: T("Y ahora se mueve cuadro por cuadro, como en el anime: baila, duerme hecha bolita, te ve jugar, escucha tu música contigo, se marea si la avientas…"), color: Hud.green, size: 13)

            Button(T("Abrir su vestuario ›")) {
                SettingsKit.open("closet")
            }
            .buttonStyle(HudButtonStyle(.main))

            SettingsUnavailable(text: T("Vestirla sobre tu pantalla necesita la superposición de Android. En iPhone se viste dentro de la app."))
        }
        .task {
            outfits = (try? AssetStore.shared.outfits()) ?? []
            animationCount = (try? AssetStore.shared.animSpecs())?.count ?? 0
        }
        .onReceive(ticker) { _ in
            guard !reduceMotion, outfits.count > 1 else { return }
            index = (index + 1) % outfits.count
        }
    }

    /// El traje actual; un toque pasa al siguiente.
    private var stage: some View {
        ZStack {
            Rectangle().fill(Hud.ink)
            if let image = currentImage {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .padding(6)
            }
        }
        .frame(height: 250)
        .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
        .contentShape(Rectangle())
        .onTapGesture {
            guard outfits.count > 1 else { return }
            index = (index + 1) % outfits.count
        }
        .accessibilityLabel("Traje \(index + 1) de \(outfits.count)")
    }

    private var currentImage: UIImage? {
        guard outfits.indices.contains(index),
              let url = AssetStore.shared.silhouetteURL(outfit: outfits[index].id) else {
            return nil
        }
        return UIImage(contentsOfFile: url.path)
    }

    private func statBox(value: Int, word: String) -> some View {
        VStack(spacing: 2) {
            Text("\(value)")
                .font(HudFont.head(24))
                .foregroundStyle(Hud.yellow)
            Text(word.uppercased())
                .font(HudFont.mono(11))
                .foregroundStyle(Hud.paper2)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
    }
}

/// Crea tu propia Capri: el diseño se envía por el formulario de la web, y Emma lo aprueba antes de que salga.
private struct SkinCard: View {
    var body: some View {
        SettingsCard(frame: Hud.mane, echo: Hud.cyan) {
            SettingsTitle(text: T("Crea tu propia Capri"), color: Hud.mane)
            SettingsBody(text: T("Diséñale un atuendo: baja su diseño en buena calidad, dibuja tu traje sobre ella y envía el PNG."))
            Button(T("Enviar mi diseño ↗")) {
                SettingsKit.openLink("https://capri-web-sdkn.vercel.app/skins/subir?lang=es")
            }
            .buttonStyle(HudButtonStyle(.line))
            SettingsBody(text: T("Cada diseño se revisa: solo llega a Capri si lo aprueban Emma y el servidor de Discord, con tu nombre."), color: Hud.yellow, size: 12)
            SettingsUnavailable(text: T("La plantilla para descargar su diseño todavía no está en la app de iPhone."))
        }
    }
}

/// Que se vista sola (autoDress / autoDressHours): apagado, o cada 6 h, 12 h o un día.
private struct AutoDressCard: View {
    @ObservedObject private var config = AppConfig.shared

    /// 0 = apagado; si no, las horas entre cambios (se guarda autoDressHours solo cuando está encendido).
    private var hours: Binding<Int> {
        let on = AppConfig.shared.binding("autoDress", default: false)
        let every = SettingsKit.int("autoDressHours", 12)
        return Binding(
            get: { on.wrappedValue ? every.wrappedValue : 0 },
            set: { value in
                if value > 0 {
                    every.wrappedValue = value
                    on.wrappedValue = true
                } else {
                    on.wrappedValue = false
                }
            }
        )
    }

    var body: some View {
        SettingsCard(frame: Hud.yellow) {
            SettingsTitle(text: T("Que se vista sola"))
            SettingsBody(text: T("De vez en cuando escoge otro de sus atuendos y te lo presume. Cada uno le dura un buen rato, nunca cada pocos minutos. Sus colores nunca cambian."))
            SettingsChoice(
                options: [
                    (label: Ui17Text.text(.off), value: 0),
                    (label: "6 h", value: 6),
                    (label: "12 h", value: 12),
                    (label: T("1 día"), value: 24),
                ],
                selection: hours
            )
        }
    }
}
