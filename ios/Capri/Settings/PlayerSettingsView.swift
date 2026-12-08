import SwiftUI
import UIKit

/// Ajustes › Reproductor (Android: playerPage() de MainActivity.kt): la conexión con Spotify (Client ID, conectar,
/// desconectar y la dirección de retorno) y los otros servicios de música, que se abren en su web o en su app.
/// El estado sale de SpotifyClient (SpotifyClient.connected y el UserDefaults «spotify.client», la misma clave que usa él).
struct PlayerSettingsView: View {
    @AppStorage("spotify.client") private var clientID = ""
    @State private var connected = SpotifyClient.connected
    @State private var busy = false
    @State private var problem = ""

    private static let services: [(String, String)] = [
        ("YouTube Music ↗", "https://music.youtube.com"),
        ("Apple Music ↗", "https://music.apple.com"),
        ("Tidal ↗", "https://tidal.com"),
        ("Deezer ↗", "https://www.deezer.com"),
    ]

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel("Reproductor")
                        .padding(.top, 12)

                    Text("Conecta Spotify y elige cómo suena la música.")
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    spotifyCard
                    servicesCard
                }
                .padding(.horizontal)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle("Reproductor")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            connected = SpotifyClient.connected
        }
    }

    /// Tarjeta verde: estado, conectar, desconectar, Client ID y la dirección de retorno.
    private var spotifyCard: some View {
        HudSettingsSection("Spotify", color: Hud.green) {
            Text(connected ? "Conectado" : "No conectado")
                .font(HudFont.mono(15))
                .foregroundStyle(connected ? Hud.green : Hud.paper2)

            if !connected {
                TextField("Client ID de Spotify", text: $clientID)
                    .font(HudFont.mono(13))
                    .foregroundStyle(Hud.paper)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .padding(.vertical, 6)
                    .hudUnderline()
            }

            Button {
                connect()
            } label: {
                Text("Conectar Spotify ›")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.green))
            .disabled(busy)

            Button {
                SpotifyClient.disconnect()
                connected = SpotifyClient.connected
                problem = ""
            } label: {
                Text("Desconectar")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.line))

            if !problem.isEmpty {
                Text(problem)
                    .font(HudFont.body(12))
                    .foregroundStyle(Hud.red)
                    .fixedSize(horizontal: false, vertical: true)
            }

            VStack(alignment: .leading, spacing: 6) {
                Text("Dirección de retorno (Redirect URI)")
                    .font(HudFont.head(14))
                    .foregroundStyle(Hud.paper)
                Text(verbatim: SpotifyClient.redirect)
                    .font(HudFont.mono(13))
                    .foregroundStyle(Hud.cyan)
            }

            Button {
                UIPasteboard.general.string = SpotifyClient.redirect
            } label: {
                Text("Copiar dirección")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.line))
        }
    }

    /// Tarjeta amarilla con los otros servicios: se abren en su web (o en su app, si la tienes).
    private var servicesCard: some View {
        HudSettingsSection("Otros servicios", color: Hud.yellow) {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                ForEach(0..<Self.services.count, id: \.self) { index in
                    Button {
                        if let url = URL(string: Self.services[index].1) {
                            UIApplication.shared.open(url)
                        }
                    } label: {
                        Text(Self.services[index].0)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .accessibilityLabel(Self.services[index].0)
                }
            }
        }
    }

    /// Conecta con Spotify con el Client ID escrito; si falla, avisa sin tocar lo demás.
    private func connect() {
        busy = true
        problem = ""
        Task {
            do {
                try await SpotifyClient.connect(clientID: clientID)
                connected = SpotifyClient.connected
            } catch {
                problem = "No se pudo conectar con Spotify. Revisa el Client ID (32 letras o números) y vuelve a intentarlo."
            }
            busy = false
        }
    }
}
