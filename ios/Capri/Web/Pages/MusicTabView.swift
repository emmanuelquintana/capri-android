import SwiftUI

/// La pestaña Música: la página de música (biblioteca, reproductor y Spotify) y, arriba, el acceso a Spotify.
/// Sin Client ID el botón avisa «necesita configuración»: cada uno pone el suyo (como en Android), no hay ninguno en la app.
struct MusicTabView: View {
    @AppStorage("spotify.client") private var clientID = ""
    @State private var showSpotify = false

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Spacer()
                Button(spotifyLabel) { showSpotify = true }
                    .buttonStyle(HudButtonStyle(.line))
                    .accessibilityLabel("Spotify")
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)

            PageScreen(page: .music)
        }
        .onReceive(NotificationCenter.default.publisher(for: .capriOpenSpotifySetup)) { _ in
            showSpotify = true
        }
        .sheet(isPresented: $showSpotify) {
            SpotifySetupSheet()
        }
    }

    private var spotifyLabel: String {
        if SpotifyClient.connected { return "Spotify · conectado" }
        return clientID.trimmingCharacters(in: .whitespaces).isEmpty ? "Spotify · necesita configuración" : "Spotify ›"
    }
}

/// Conectar Spotify (Spotify.kt): el Client ID de tu app de Spotify for Developers y la autorización en el navegador.
struct SpotifySetupSheet: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage("spotify.client") private var clientID = ""
    @State private var message: String?
    @State private var busy = false

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel("SPOTIFY")
                        .padding(.top, 12)

                    Text("Escucha tus listas y tus canciones de Spotify. Hace falta Spotify Premium.")
                        .font(HudFont.body(15))
                        .foregroundStyle(Hud.paper2)

                    if clientID.trimmingCharacters(in: .whitespaces).isEmpty {
                        Text("NECESITA CONFIGURACIÓN: crea una app en developer.spotify.com, añade capri://spotify-callback como Redirect URI y pega aquí su Client ID.")
                            .font(HudFont.mono(12))
                            .foregroundStyle(Hud.yellow)
                    }

                    TextField("Client ID", text: $clientID)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(HudFont.mono(14))
                        .foregroundStyle(Hud.paper)
                        .padding(12)
                        .hudPlate(frame: Hud.yellow, fill: Hud.ink2)

                    Button(busy ? "Conectando…" : "Conectar Spotify") { connect() }
                        .buttonStyle(HudButtonStyle(.main))
                        .disabled(busy || clientID.trimmingCharacters(in: .whitespaces).isEmpty)

                    if SpotifyClient.connected {
                        Button("Desconectar") {
                            SpotifyClient.disconnect()
                            message = "Spotify desconectado."
                        }
                        .buttonStyle(HudButtonStyle(.line))
                    }

                    if let message {
                        Text(message)
                            .font(HudFont.body(14))
                            .foregroundStyle(Hud.paper)
                    }

                    Button("Cerrar") { dismiss() }
                        .buttonStyle(HudButtonStyle(.line))
                }
                .padding(20)
            }
        }
    }

    private func connect() {
        busy = true
        message = nil
        Task {
            do {
                try await SpotifyClient.connect(clientID: clientID)
                message = "Spotify conectado."
            } catch let error as SpotifyError {
                message = Self.text(for: error.code)
            } catch {
                message = error.localizedDescription
            }
            busy = false
        }
    }

    /// Los códigos de Spotify.kt, en español.
    private static func text(for code: String) -> String {
        switch code {
        case "client": return "El Client ID tiene 32 caracteres hexadecimales."
        case "denied": return "Cancelaste la autorización."
        case "premium": return "Spotify pide Premium para reproducir aquí."
        case "scope": return "Spotify pide permisos nuevos: conecta otra vez."
        case "device": return "No encuentro un dispositivo de Spotify. Abre la app de Spotify y vuelve a intentarlo."
        case "rate": return "Spotify pide esperar un poco."
        case "account": return "La cuenta no está autorizada para esta app."
        default: return "No se pudo conectar. Revisa tu conexión."
        }
    }
}
