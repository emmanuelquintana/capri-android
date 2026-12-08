import SwiftUI
import UIKit

/// Novedades (pestaña 0): la primera pantalla, como la pestaña principal de Android.
/// `go` cambia de pestaña: 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes.
struct NewsView: View {
    let go: (Int) -> Void

    @State private var query = ""
    @State private var showCommands = false
    @FocusState private var searchFocused: Bool

    private let storeURL = URL(string: "https://capri-web-sdkn.vercel.app/")!
    private let donateURL = URL(string: "https://paypal.me/Joseemmanuelq")!
    // Los mismos enlaces que la pestaña de novedades de Android (MainActivity.kt: DISCORD, TIKTOK, X).
    private let discordURL = URL(string: "https://discord.gg/hmh783tfn")!
    private let tiktokURL = URL(string: "https://www.tiktok.com/@emma180516_")!
    private let xURL = URL(string: "https://x.com/kiritor23")!
    private let releasesURL = URL(string: "https://github.com/emmanuelquintana/capri-android/releases")!

    init(go: @escaping (Int) -> Void) {
        self.go = go
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    searchField
                    header
                    statusPlate
                    Button("HABLAR CON CAPRI") {
                        go(2)
                    }
                    .buttonStyle(HudButtonStyle(.main))
                    .frame(maxWidth: .infinity)

                    communityCard
                    commandsCard
                    memoriesCard
                    storeCard
                    #if !STORE
                    versionCard
                    donateCard
                    #endif
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 120)
            }
        }
        .sheet(isPresented: $showCommands) {
            CommandsSheet()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }

    // MARK: - Búsqueda

    private var searchField: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(Hud.yellow)
                .accessibilityHidden(true)
            TextField("", text: $query, prompt: Text("Busca cualquier cosa en Capri").foregroundColor(Hud.paper3))
                .font(HudFont.body(16))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .focused($searchFocused)
                .submitLabel(.search)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .accessibilityLabel("Buscar en Capri")
                .onChange(of: query) { _, text in
                    route(text)
                }
        }
        .padding(.vertical, 8)
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(Hud.yellow)
                .frame(height: 2)
        }
    }

    /// Lleva a la pestaña que corresponde a lo escrito; si no coincide nada, no hace nada.
    private func route(_ text: String) {
        let q = text.lowercased()
        let target: Int?
        if q.contains("traje") || q.contains("outfit") {
            target = 3
        } else if q.contains("chat") {
            target = 2
        } else if q.contains("voz") || q.contains("ajustes") {
            target = 4
        } else {
            target = nil
        }
        guard let target else { return }
        query = ""
        searchFocused = false
        go(target)
    }

    // MARK: - Cabecera

    private var header: some View {
        HStack(alignment: .center, spacing: 16) {
            faceFrame
            VStack(alignment: .leading, spacing: 4) {
                Text("/// PROJECT CAPRICORN")
                    .font(HudFont.mono(11))
                    .tracking(1.3)
                    .foregroundStyle(Hud.mane)
                Text("CAPRI")
                    .font(HudFont.head(72))
                    .foregroundStyle(Hud.yellow)
                    .lineLimit(1)
                    .minimumScaleFactor(0.4)
                Text("IOS // v\(appVersion)")
                    .font(HudFont.mono(10))
                    .tracking(1)
                    .foregroundStyle(Hud.paper3)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var faceFrame: some View {
        Group {
            if let face = faceImage {
                face
                    .resizable()
                    .scaledToFill()
            } else {
                Hud.ink2
            }
        }
        .frame(width: 84, height: 84)
        .clipped()
        .padding(6)
        .hudPlate(frame: Hud.yellow, fill: Hud.ink2, echo: Hud.mane, cut: 12, stroke: 2)
        .accessibilityHidden(true)
    }

    /// La cara viene del bundle (assets/capri/assets/capri, del proyecto compartido con Android).
    private var faceImage: Image? {
        guard let url = AssetStore.shared.url(for: "capri-face.png"),
              let image = UIImage(contentsOfFile: url.path) else {
            return nil
        }
        return Image(uiImage: image)
    }

    private var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    }

    // MARK: - Estado

    private var statusPlate: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("■ EN LÍNEA")
                .font(HudFont.mono(13))
                .tracking(1.4)
                .foregroundStyle(Hud.green)
            Text("Está lista. Toca a Capri en la pestaña Capri o habla con ella en el chat.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    // MARK: - Tarjetas

    private var commandsCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("COMANDOS")
            Text("Lo que le puedes pedir a Capri: escríbele o dicta en su chat, cambia de traje en Trajes y ajusta el modo bajo consumo y la voz en Ajustes.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("VER TODOS LOS COMANDOS ›") {
                showCommands = true
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Discord, TikTok y X (los textos de Android en español: community_discord, community_tiktok, community_x).
    private var communityCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel("COMUNIDAD")
            Button("Entrar al Discord ↗") {
                UIApplication.shared.open(discordURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Button("Seguir en TikTok ↗") {
                UIApplication.shared.open(tiktokURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Button("Seguir en X (Twitter) ↗") {
                UIApplication.shared.open(xURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Su historial de chat y sus neurodanzas (textos de values-es: p_chatlog_how, p_neuro_how).
    private var memoriesCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("HISTORIAL Y NEURODANZAS")
            Text("Todas tus pláticas con ella.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("HISTORIAL ›") {
                AppNavigator.shared.open("chatlog", extra: [:])
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            Text("Las neurodanzas que graba para ti.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("NEURODANZAS ›") {
                AppNavigator.shared.open("neuro", extra: [:])
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Versión y búsqueda de actualización. Solo fuera de la versión de la App Store: ahí la actualiza la tienda.
    private var versionCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("ACTUALIZACIONES")
            Text("Versión \(appVersion). Las versiones nuevas están en las releases del proyecto.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("BUSCAR ACTUALIZACIÓN ›") {
                UIApplication.shared.open(releasesURL)
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    private var storeCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                HudLabel("TIENDA COMUNITARIA")
                Spacer(minLength: 8)
                Text("NUEVO")
                    .font(HudFont.mono(11))
                    .tracking(1)
                    .foregroundStyle(Hud.ink)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(Hud.green)
            }
            Text("Skins hechas por la comunidad, con el nombre de quien las dibujó. Se abre en tu navegador.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("ABRIR LA TIENDA ›") {
                UIApplication.shared.open(storeURL)
            }
            .buttonStyle(HudButtonStyle(.main))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    /// Solo fuera de la versión de la App Store (ReleaseStore define STORE), como en Android sin Play.
    #if !STORE
    private var donateCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("APOYAR", color: Hud.yellow)
            Text("Capri es gratis, sin anuncios y sin cuenta, y la hago yo. Si te gusta y puedes, una donación me ayuda a seguir mejorándola. Si no, no pasa nada: sigue igualita.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            Button("♥ DONAR") {
                UIApplication.shared.open(donateURL)
            }
            .buttonStyle(HudButtonStyle(.green))
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }
    #endif
}
