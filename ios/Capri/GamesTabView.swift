import SwiftUI

/// Catálogo de la pestaña Juegos: las mismas 4 secciones y el mismo orden que MainActivity.gamesPage() (Android 1.16)
/// y que GROUPS de app/src/main/assets/android/games.js. Los ids son los de GAMES en games.js (los 26 juegos, con Cobalto e Intrusión de la 1.18), que es
/// lo que games.html abre al recibir `game` (Navigation.swift → GamesPage). NUEVO: los de esta versión (gameFresh).
enum GameCatalog {
    struct Game: Identifiable, Equatable {
        let id: String
        let icon: String
        let name: String
        let isNew: Bool
    }

    struct GameSection: Identifiable, Equatable {
        let id: String
        let title: String
        let games: [Game]
    }

    /// Juegos de esta versión (1.16): llevan NUEVO. Hack, Cable neural y Apagón son de 1.15 y ya no.
    private static let freshIds: Set<String> = ["hangman", "tetris", "pinball", "breakout", "flap", "sudoku", "rpg", "breach"]

    private static func game(_ id: String, _ icon: String, _ name: String) -> Game {
        Game(id: id, icon: icon, name: name, isNew: freshIds.contains(id))
    }

    static let groups: [GameSection] = [
        GameSection(id: "strategy", title: "Estrategia y mesa", games: [
            game("rpg", "shield.lefthalf.filled", "Cobalto"),
            game("chess", "crown", "Ajedrez"),
            game("c4", "circle.grid.2x2", "Conecta 4"),
            game("ttt", "xmark", "Tres en raya"),
            game("cards", "suit.spade", "21"),
            game("merge", "square.grid.2x2", "Fusión"),
        ]),
        GameSection(id: "arcade", title: "Arcade y reflejos", games: [
            game("pong", "figure.table.tennis", "Ping pong"),
            game("snake", "waveform.path", "Cable neural"),
            game("tetris", "rectangle.split.3x1", "Tetris"),
            game("pinball", "circle", "Pinball"),
            game("breakout", "rectangle", "Rompe-muros"),
            game("flap", "wind", "Vuelo neón"),
            game("gifts", "gift", "Atrapa regalos"),
        ]),
        GameSection(id: "mind", title: "Mente y lógica", games: [
            game("mines", "burst", "Buscaminas"),
            game("memo", "rectangle.on.rectangle", "Memorama"),
            game("simon", "circle.grid.cross", "Secuencia neural"),
            game("guess", "number", "Adivina el número"),
            game("hack", "cpu", "Hackeo"),
            game("breach", "lock.open", "Intrusión"),
            game("lights", "sun.max", "Apagón"),
            game("sudoku", "square.grid.3x3", "Sudoku mini"),
            game("hangman", "textformat.abc", "Ahorcado"),
        ]),
        GameSection(id: "quick", title: "Rápidos y azar", games: [
            game("rps", "hand.raised", "Piedra, papel o tijera"),
            game("dice", "die.face.5", "Carrera de dados"),
            game("react", "bolt", "Reflejos"),
            game("hilo", "arrow.up.arrow.down", "Mayor o menor"),
        ]),
    ]

    /// Todos los juegos, en el orden de las secciones (24 en total, los mismos ids que GAMES de games.js).
    static var all: [Game] { groups.flatMap { $0.games } }

    /// Clave de UserDefaults de una sección plegada (Android: prefs «games_groups», clave = id de la sección).
    static func foldKey(_ groupId: String) -> String { "games.groups.\(groupId)" }
}

/// Juegos (Android: gamesPage() de MainActivity.kt). Tocar una ficha llama a openGame(id); el botón grande, a openRoom().
/// Cada sección se pliega con un toque; el estado queda en este teléfono (UserDefaults), como en Android.
struct GamesTabView: View {
    var openGame: (String) -> Void
    var openRoom: () -> Void

    /// Secciones plegadas (id de sección → true si está cerrada). Se lee de UserDefaults al crear la vista.
    @State private var folded: [String: Bool]

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 10), count: 3)

    init(openGame: @escaping (String) -> Void, openRoom: @escaping () -> Void) {
        self.openGame = openGame
        self.openRoom = openRoom
        var initial: [String: Bool] = [:]
        for group in GameCatalog.groups {
            initial[group.id] = UserDefaults.standard.bool(forKey: GameCatalog.foldKey(group.id))
        }
        _folded = State(initialValue: initial)
    }

    var body: some View {
        HudScreen {
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel(T("Juegos"))
                        .padding(.top, 12)

                    Text(T("Ajedrez, buscaminas, 21, tres en raya, ping pong, piedra papel o tijera, Conecta 4, memorama y la secuencia neural, aquí en tu teléfono y sin internet. Ella juega contra ti y te dice lo que piensa. También puedes decirle «Capri, juguemos»."))
                        .font(HudFont.body(14))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)

                    Button {
                        openRoom()
                    } label: {
                        Text(verbatim: T("Abrir la sala de juegos").uppercased())
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(HudButtonStyle(.main))

                    ForEach(GameCatalog.groups) { group in
                        section(group)
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        HudLabel(T("Capri en el juego"), color: Hud.cyan)
                        // iOS: no disponible (Apple no deja a una app flotar sobre otras ni ocultarse en otra app).
                        Text(T("En iPhone Capri no puede flotar sobre otras apps, pero te mira desde la esquina de la sala de juegos."))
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

    /// Una sección: cabecera (título en mayúsculas, número de juegos, flecha ▾/▸) y, abierta, sus fichas de 3 en 3.
    private func section(_ group: GameCatalog.GameSection) -> some View {
        let isShut = folded[group.id] ?? false
        return VStack(alignment: .leading, spacing: 10) {
            Button {
                toggle(group.id)
            } label: {
                HStack(spacing: 10) {
                    Text(verbatim: T(group.title).uppercased())
                        .font(HudFont.mono(12))
                        .tracking(1.2)
                        .foregroundStyle(Hud.cyan)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text(verbatim: String(group.games.count))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.paper2)
                    Text(verbatim: isShut ? "▸" : "▾")
                        .font(HudFont.mono(16))
                        .foregroundStyle(Hud.yellow)
                }
                .frame(minHeight: 40)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(T(group.title))
            .accessibilityHint(isShut ? T("Abrir la sección") : T("Plegar la sección"))

            if !isShut {
                LazyVGrid(columns: columns, spacing: 10) {
                    ForEach(group.games) { game in
                        tile(game)
                    }
                }
            }
        }
    }

    private func toggle(_ groupId: String) {
        let next = !(folded[groupId] ?? false)
        folded[groupId] = next
        UserDefaults.standard.set(next, forKey: GameCatalog.foldKey(groupId))
    }

    /// Una ficha cortada: icono amarillo (verde si es nueva), nombre en mono y, en las nuevas, «NUEVO» en verde.
    private func tile(_ game: GameCatalog.Game) -> some View {
        Button {
            openGame(game.id)
        } label: {
            VStack(spacing: 6) {
                Image(systemName: game.icon)
                    .font(.system(size: 24, weight: .regular))
                    .foregroundStyle(game.isNew ? Hud.green : Hud.yellow)
                    .frame(height: 30)
                    .accessibilityHidden(true)
                Text(verbatim: T(game.name))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.paper)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                if game.isNew {
                    Text(verbatim: T("Nuevo").uppercased())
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
        .accessibilityLabel(T(game.name))
    }
}
