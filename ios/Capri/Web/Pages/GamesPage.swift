import Foundation

/// Juegos (games.html, PageActivity «games»): el puente `window.CapriPage` con info() y played().
/// `game` es el juego que se abre directo (EXTRA_GAME en Android, que lo lee la página en info().game).
enum GamesPage {
    static func setUp(_ session: PageSession, game: String = "") {
        session.text("info", PageInfo.json(game: game))

        // El último resultado (Android: SharedPreferences «games»). Lo muestra luego la app si hace falta.
        session.forward("played") { args in
            UserDefaults.standard.set(String(PageArgs.string(args, 0).prefix(400)), forKey: "games.last")
            return NSNull()
        }
    }
}
