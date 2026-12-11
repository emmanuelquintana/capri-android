import SwiftUI
import UIKit

/// Personalizar (Android: stylePage() de MainActivity.kt): la tienda comunitaria, el vestuario con una vista previa
/// de sus trajes (de AssetStore), crear tu propia Capri y que se vista sola (la clave autoDress de config.json).
struct StyleTabView: View {
    var openCloset: () -> Void
    var openStore: () -> Void

    @ObservedObject private var cfg = AppConfig.shared
    /// Valores de respaldo (los de la pantalla de Android) hasta leer wardrobe/ y anims/ del bundle.
    @State private var outfitCount = 46
    @State private var accessoryCount = 32
    @State private var animationCount = 51
    @State private var firstImage: UIImage?

    var body: some View {
        HudScreen {
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel("Personalizar")
                        .padding(.top, 12)

                    Text("Su ropa: el vestuario, la tienda comunitaria y tu propia skin.")
                        .font(HudFont.body(14))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)

                    storeCard
                    closetCard
                    skinCard
                    autoDressCard
                }
                .padding(.horizontal)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 100)
            }
        }
        .task {
            loadCatalog()
        }
    }

    // MARK: - Tarjetas

    /// La tienda comunitaria: cyan, con el distintivo «NUEVO» y el botón grande.
    private var storeCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center) {
                HudLabel("Tienda comunitaria", color: Hud.cyan)
                Spacer(minLength: 8)
                badge("NUEVO")
            }
            paragraph("Skins hechas por la comunidad, con el nombre de quien las dibujó. Solo se descarga la que añades.", color: Hud.paper2)
            Button {
                openStore()
            } label: {
                Text(verbatim: "ABRIR LA TIENDA ›")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.main))
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.cyan)
    }

    /// El vestuario: amarillo con eco rojo, vista previa de un traje, cifras y el botón a su pantalla.
    private var closetCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center) {
                HudLabel("Vestuario", color: Hud.yellow)
                Spacer(minLength: 8)
                badge("NUEVO EN 1.13")
            }

            Text(verbatim: "Vístela a tu manera")
                .font(HudFont.head(22))
                .foregroundStyle(Hud.paper)
                .fixedSize(horizontal: false, vertical: true)

            preview

            HStack(spacing: 8) {
                statBox(outfitCount, "conjuntos")
                statBox(accessoryCount, "accesorios")
                statBox(animationCount, "animaciones")
            }

            paragraph("Conjuntos para cada ánimo, de diario, de Cyberpunk: Edgerunners, de Navidad y de la comunidad. Accesorios que se ponen sobre cualquier conjunto, auras y efectos con movimiento (nieve, luces, estrellas…), y filtros por categoría para encontrar lo que buscas. Mientras la vistes se sube encima del panel, así ves cada cambio en ella.", color: Hud.paper2)
            paragraph("Y ahora se mueve cuadro por cuadro, como en el anime: baila, duerme hecha bolita, te ve jugar, escucha tu música contigo, se marea si la avientas…", color: Hud.green)
            paragraph("Ábrelo cuando quieras: mantenla presionada y toca «Vestirla», o dile «Capri, vístete».", color: Hud.yellow)

            Button {
                openCloset()
            } label: {
                Text(verbatim: "ABRIR SU VESTUARIO ›")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.main))
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.yellow, echo: Hud.mane)
    }

    /// Crea tu propia Capri: rojo con eco cyan, solo texto.
    private var skinCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("Crea tu propia Capri", color: Hud.red)
            paragraph("Diséñale un atuendo: baja su diseño en buena calidad, dibuja tu traje sobre ella y envía el PNG.", color: Hud.paper2)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.red, echo: Hud.cyan)
    }

    /// Que se vista sola: el interruptor de la clave autoDress de config.json.
    private var autoDressCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("Que se vista sola", color: Hud.green)
            paragraph("De vez en cuando escoge otro de sus atuendos y te lo presume. Cada uno le dura un buen rato, nunca cada pocos minutos. Sus colores nunca cambian.", color: Hud.paper2)
            HudSettingsToggle("Activado", isOn: cfg.binding("autoDress", default: false))
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.yellow)
    }

    // MARK: - Piezas

    /// Un traje dentro de una caja oscura, con «01 / N» abajo a la derecha.
    private var preview: some View {
        ZStack {
            Rectangle().fill(Hud.ink)
            if let firstImage {
                Image(uiImage: firstImage)
                    .resizable()
                    .scaledToFit()
                    .padding(10)
            }
        }
        .frame(height: 260)
        .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
        .overlay(alignment: .bottomTrailing) {
            Text(verbatim: "01 / \(outfitCount)")
                .font(HudFont.mono(11))
                .foregroundStyle(Hud.paper2)
                .padding(8)
        }
        .accessibilityLabel("Vista previa del vestuario")
    }

    private func badge(_ text: String) -> some View {
        Text(verbatim: text)
            .font(HudFont.mono(11))
            .tracking(1.2)
            .foregroundStyle(Hud.ink)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(Hud.green)
    }

    private func statBox(_ value: Int, _ word: String) -> some View {
        VStack(spacing: 2) {
            Text(verbatim: "\(value)")
                .font(HudFont.head(22))
                .foregroundStyle(Hud.yellow)
            Text(verbatim: word)
                .font(HudFont.mono(11))
                .foregroundStyle(Hud.paper2)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
    }

    private func paragraph(_ text: String, color: Color) -> some View {
        Text(verbatim: text)
            .font(HudFont.body(14))
            .foregroundStyle(color)
            .fixedSize(horizontal: false, vertical: true)
    }

    // MARK: - Datos

    /// Cuenta los trajes (wardrobe/catalog.json, vía AssetStore), los accesorios del mismo catálogo y las animaciones
    /// (anims/anims.json). Si algo no se puede leer, se queda el valor de respaldo.
    private func loadCatalog() {
        let store = AssetStore.shared

        if let outfits = try? store.outfits(), !outfits.isEmpty {
            outfitCount = outfits.count
            if let first = outfits.first, let url = store.silhouetteURL(outfit: first.id) {
                firstImage = UIImage(contentsOfFile: url.path)
            }
        }

        if let url = store.url(for: "wardrobe/catalog.json"),
           let data = try? Data(contentsOf: url),
           let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
           let items = json["accessories"] as? [Any] {
            accessoryCount = items.count
        }

        if let specs = try? store.animSpecs() {
            animationCount = specs.count
        }
    }
}
