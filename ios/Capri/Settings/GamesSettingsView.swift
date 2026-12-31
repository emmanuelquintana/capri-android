import SwiftUI

/// Ajustes › Juegos (gamesPage de MainActivity.kt): la sala de juegos, cada juego a un toque y si Capri flotante se
/// aparta mientras juegas (clave hideCapri). Los juegos se abren en su hoja (AppNavigator, Navigation.swift).
struct GamesSettingsView: View {
    /// Cada juego: id (el de games.html), icono y si es nuevo (1.13.0).
    private static let games: [(id: String, icon: String, fresh: Bool)] = [
        (id: "chess", icon: "crown", fresh: false),
        (id: "mines", icon: "burst", fresh: false),
        (id: "cards", icon: "suit.spade", fresh: false),
        (id: "ttt", icon: "xmark", fresh: false),
        (id: "pong", icon: "figure.table.tennis", fresh: false),
        (id: "rps", icon: "hand.raised", fresh: false),
        (id: "c4", icon: "circle.grid.2x2", fresh: false),
        (id: "memo", icon: "rectangle.on.rectangle", fresh: false),
        (id: "simon", icon: "circle.grid.cross", fresh: false),
        (id: "react", icon: "bolt", fresh: false),
        (id: "guess", icon: "number", fresh: false),
        (id: "hilo", icon: "arrow.up.arrow.down", fresh: false),
        (id: "gifts", icon: "gift", fresh: true),
        (id: "merge", icon: "square.grid.2x2", fresh: true),
        (id: "dice", icon: "die.face.5", fresh: true),
    ]

    /// Los nombres en el orden de los juegos (string-array game_names).
    private static let names = [
        T("Ajedrez"), T("Buscaminas"), "21", T("Tres en raya"), T("Ping pong"), T("Piedra, papel o tijera"), T("Conecta 4"),
        T("Memorama"), T("Secuencia neural"), T("Reflejos"), T("Adivina el número"), T("Mayor o menor"), T("Atrapa regalos"),
        T("Fusión"), T("Carrera de dados"),
    ]

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 8), count: 3)

    var body: some View {
        SettingsScreen(title: T("Juegos"), intro: T("Ajedrez, buscaminas, 21, tres en raya, ping pong, piedra papel o tijera, Conecta 4, memorama y la secuencia neural, aquí en tu teléfono y sin internet. Ella juega contra ti y te dice lo que piensa.")) {
            Button(T("Abrir la sala de juegos ›")) {
                SettingsKit.open("games")
            }
            .buttonStyle(HudButtonStyle(.main))

            LazyVGrid(columns: columns, spacing: 8) {
                ForEach(Self.games.indices, id: \.self) { index in
                    gameCell(index)
                }
            }

            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Capri flotante mientras juegas"), color: Hud.cyan)
                SettingsBody(text: T("Mientras juegas aquí, la Capri que flota sobre tu pantalla puede apartarse para no tapar el juego. Igual te mira desde la esquina del juego."))
                SettingsChoice(
                    options: [(label: T("Ocultarla"), value: true), (label: T("Dejarla"), value: false)],
                    selection: AppConfig.shared.binding("hideCapri", default: true)
                )
            }
        }
    }

    private func gameCell(_ index: Int) -> some View {
        let game = Self.games[index]
        let name = index < Self.names.count ? Self.names[index] : game.id
        let accent = game.fresh ? Hud.green : Hud.yellow
        return Button {
            SettingsKit.open("games", ["game": game.id])
        } label: {
            VStack(spacing: 6) {
                Image(systemName: game.icon)
                    .font(.system(size: 24, weight: .regular))
                    .foregroundStyle(accent)
                    .frame(height: 30)
                    .accessibilityHidden(true)
                Text(name.uppercased())
                    .font(HudFont.mono(11))
                    .foregroundStyle(Hud.paper)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                if game.fresh {
                    Text("NUEVO")
                        .font(HudFont.mono(9))
                        .tracking(1.2)
                        .foregroundStyle(Hud.green)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 96)
            .padding(.vertical, 8)
            .padding(.horizontal, 4)
            .overlay(Rectangle().stroke(game.fresh ? Hud.green : Hud.lineStrong, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name)
    }
}
