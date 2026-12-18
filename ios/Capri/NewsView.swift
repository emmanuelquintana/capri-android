import SwiftUI
import UIKit

/// Novedades (pestaña 0), como la pestaña principal de Android: cabecera, comandos, tienda, comunidad, apoyo,
/// historial y «¿CÓMO LE PONGO SU VOZ?». Las actualizaciones, el recorrido y la lista de versiones están en la
/// campanita (NewsPopup.swift). `go` cambia de pestaña: 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes.
struct NewsView: View {
    let go: (Int) -> Void

    @State private var query = ""
    @State private var showCommands = false
    @State private var showLicense = false
    @State private var openReleases: Set<String> = []
    private let releases = NewsChangelog.load()
    private let releasesURL = URL(string: "https://github.com/emmanuelquintana/capri-android/releases")!
    @FocusState private var searchFocused: Bool

    private let storeURL = URL(string: "https://capri-web-sdkn.vercel.app/")!
    private let donateURL = URL(string: "https://paypal.me/Joseemmanuelq")!
    // Los mismos enlaces que la pestaña de novedades de Android (MainActivity.kt: DISCORD, TIKTOK, X).
    private let discordURL = URL(string: "https://discord.gg/hmh783tfn")!
    private let tiktokURL = URL(string: "https://www.tiktok.com/@emma180516_")!
    private let xURL = URL(string: "https://x.com/kiritor23")!

    init(go: @escaping (Int) -> Void) {
        self.go = go
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    // (1.16.3, Emma) Tu recap, justo bajo la cabecera: lo primero que se pulsa (como en Android)
                    Button(RecapText.text(.button).uppercased() + " ›") {
                        AppNavigator.shared.open("recap", extra: [:])
                    }
                    .buttonStyle(HudButtonStyle(.main))
                    .frame(maxWidth: .infinity)
                    // Discord, donar y TikTok siempre arriba, justo bajo la cabecera
                    communityCard
                    #if !STORE
                    donateCard
                    #endif
                    commandsCard
                    storeCard
                    memoriesCard

                    // Igual que la búsqueda de «voz» (pestaña Ajustes).
                    Button("¿CÓMO LE PONGO SU VOZ?") {
                        go(4)
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)

                    // Actualizaciones, recorrido y lo nuevo por versión
                    UpdateBanner()
                    #if !STORE
                    versionCard
                    #endif
                    Button("VER LO NUEVO (RECORRIDO)") {
                        if let newest = releases.first?.id { openReleases.insert(newest) }
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)
                    NewsReleaseList(releases: releases, openReleases: $openReleases)

                    licenseLink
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
        .sheet(isPresented: $showLicense) {
            NewsLicenseView()
        }
    }

    // MARK: - Cabecera

    private var header: some View {
        HStack(spacing: 14) {
            Group {
                if let url = AssetStore.shared.url(for: "capri-face.png"),
                   let image = UIImage(contentsOfFile: url.path) {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    Hud.ink2
                }
            }
            .frame(width: 84, height: 84)
            .clipped()
            .overlay(Rectangle().stroke(Hud.yellow, lineWidth: 2))
            .background(Hud.mane.offset(x: 5, y: 5))
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: "/// PROJECT CAPRICORN")
                    .font(HudFont.mono(12)).tracking(1.4).foregroundStyle(Hud.mane)
                Text(verbatim: "CAPRI")
                    .font(HudFont.head(46)).foregroundStyle(Hud.yellow)
                Text(verbatim: "IOS // v\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?")")
                    .font(HudFont.mono(12)).foregroundStyle(Hud.paper3)
            }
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

    /// Versión y búsqueda de actualización. Solo fuera de la versión de la App Store: ahí la actualiza la tienda.
    @ObservedObject private var updates = UpdateChecker.shared

    private var versionCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("ACTUALIZACIONES")
            Text("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"). Las versiones nuevas están en las releases del proyecto.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
            // (1.15.5) busca en ese momento (sin esperar las 3 horas) y dice qué encontró
            Button("BUSCAR ACTUALIZACIÓN AHORA ›") {
                Task { await updates.check(force: true) }
            }
            .buttonStyle(HudButtonStyle(.line))
            .frame(maxWidth: .infinity)
            .disabled(updates.checking)
            Text(verbatim: updates.status())
                .font(HudFont.mono(12))
                .foregroundStyle(updates.lastError != nil ? Hud.red : (updates.available == nil ? Hud.green : Hud.yellow))
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }

    private var licenseLink: some View {
        Button("Licencia") {
            showLicense = true
        }
        .buttonStyle(.plain)
        .font(HudFont.mono(11))
        .tracking(1.2)
        .foregroundStyle(Hud.paper3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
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
            Button {
                UIApplication.shared.open(donateURL)
            } label: {
                Label("DONAR", systemImage: "heart")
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

/// «Licencia»: el texto de assets/capri/LICENSE del bundle, como en Android.
private struct NewsLicenseView: View {
    @Environment(\.dismiss) private var dismiss

    private var text: String {
        guard let url = Bundle.main.resourceURL?.appendingPathComponent("assets/capri/LICENSE"),
              let body = try? String(contentsOf: url, encoding: .utf8) else {
            return "La licencia no está en esta versión de la app."
        }
        return body
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel("LICENCIA")
                    Text(verbatim: text)
                        .font(HudFont.mono(11))
                        .foregroundStyle(Hud.paper2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button("CERRAR") {
                        dismiss()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)
                }
                .padding(20)
            }
        }
    }
}
