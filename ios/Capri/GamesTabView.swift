import SwiftUI

/// Juegos (Android: gamesPage() de MainActivity.kt). Los ids son los de app/src/main/assets/android/games.js (GAMES),
/// que son los que abre Navigation.swift con `game`. Tocar una ficha llama a openGame(id); el botón grande, a openRoom().
struct GamesTabView: View {
    var openGame: (String) -> Void
    var openRoom: () -> Void

    private struct GameTile: Identifiable {
        let id: String
        let icon: String
        let name: String
        let isNew: Bool
    }

    private static let games: [GameTile] = [
        GameTile(id: "chess", icon: "♞", name: "Ajedrez", isNew: false),
        GameTile(id: "mines", icon: "✹", name: "Buscaminas", isNew: false),
        GameTile(id: "cards", icon: "♠", name: "21", isNew: false),
        GameTile(id: "ttt", icon: "✕", name: "Tres en raya", isNew: false),
        GameTile(id: "pong", icon: "◐", name: "Ping pong", isNew: false),
        GameTile(id: "rps", icon: "✊", name: "Piedra, papel o tijera", isNew: false),
        GameTile(id: "c4", icon: "◉", name: "Conecta 4", isNew: false),
        GameTile(id: "memo", icon: "▣", name: "Memorama", isNew: false),
        GameTile(id: "simon", icon: "◈", name: "Secuencia neural", isNew: false),
        GameTile(id: "react", icon: "⚡", name: "Reflejos", isNew: false),
        GameTile(id: "guess", icon: "#", name: "Adivina el número", isNew: false),
        GameTile(id: "hilo", icon: "⇅", name: "Mayor o menor", isNew: false),
        GameTile(id: "gifts", icon: "✦", name: "Atrapa regalos", isNew: true),
        GameTile(id: "merge", icon: "▦", name: "Fusión", isNew: true),
        GameTile(id: "dice", icon: "⚄", name: "Carrera de dados", isNew: true),
        GameTile(id: "snake", icon: "⌇", name: "Serpiente", isNew: true),
        GameTile(id: "breakout", icon: "▤", name: "Rompe-ladrillos", isNew: true),
        GameTile(id: "whack", icon: "✺", name: "Topos", isNew: true),
    ]

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 10), count: 3)

    var body: some View {
        HudScreen {
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel("Juegos")
                        .padding(.top, 12)

                    Text("Ajedrez, buscaminas, 21, tres en raya, ping pong, piedra papel o tijera, Conecta 4, memorama y la secuencia neural, aquí en tu teléfono y sin internet. Ella juega contra ti y te dice lo que piensa. También puedes decirle «Capri, juguemos».")
                        .font(HudFont.body(14))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)

                    Button {
                        openRoom()
                    } label: {
                        Text(verbatim: "ABRIR LA SALA DE JUEGOS")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(HudButtonStyle(.main))

                    LazyVGrid(columns: columns, spacing: 10) {
                        ForEach(Self.games) { game in
                            tile(game)
                        }
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        HudLabel("Capri en el juego", color: Hud.cyan)
                        Text("En iPhone Capri no puede flotar sobre otras apps, pero te mira desde la esquina de la sala de juegos.")
                            .font(HudFont.body(13))
                            .foregroundStyle(Hud.paper2)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .hudPlate(frame: Hud.cyan)
                }
                .padding(.horizontal)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 100)
            }
        }
    }

    /// Una ficha cortada: icono amarillo (verde si es nueva), nombre en mono y, en las nuevas, «NUEVO» en verde.
    private func tile(_ game: GameTile) -> some View {
        Button {
            openGame(game.id)
        } label: {
            VStack(spacing: 6) {
                Text(verbatim: game.icon)
                    .font(.system(size: 26))
                    .foregroundStyle(game.isNew ? Hud.green : Hud.yellow)
                Text(verbatim: game.name)
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.paper)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                if game.isNew {
                    Text(verbatim: "NUEVO")
                        .font(HudFont.mono(11))
                        .tracking(1.2)
                        .foregroundStyle(Hud.green)
                }
            }
            .padding(.vertical, 12)
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: 112)
            .contentShape(Rectangle())
            .hudPlate(frame: game.isNew ? Hud.green : Hud.lineStrong, fill: Hud.ink2)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(game.name)
    }
}
