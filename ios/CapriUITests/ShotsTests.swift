import XCTest

// Capturas de la app en el simulador (workflow ios-shots.yml): cada una se adjunta al resultado y el script
// scripts/ios/print_shots.py las imprime en el registro. Nunca hace fallar la compilación: sin la pestaña Chat
// se salta, y lo que no aparece (Ajustes › Voz › Oídos) se omite sin afirmar nada.
final class ShotsTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = true
    }

    @MainActor
    func testTakeShots() throws {
        let app = XCUIApplication()
        // «-capriShots»: conversación de ejemplo solo en memoria y sin bienvenida (ChatViewModel, OnboardingView)
        app.launchArguments = ["-capriShots"]
        app.launch()

        // las pestañas son botones con nombre (PillTabBar); sin el chat no hay nada que mirar
        guard app.buttons["Chat"].firstMatch.waitForExistence(timeout: 30) else {
            throw XCTSkip("No aparece la pestaña Chat")
        }
        pause(2)
        shot("01-chat")

        if tap(app, ["Inicio", "Home"]) {
            pause(2)
            shot("02-inicio")
            for suffix in ["b", "c", "d"] {
                app.swipeUp()
                pause(1.5)
                shot("02-\(suffix)")
            }
            app.swipeDown(); app.swipeDown(); app.swipeDown()
        }
        if tap(app, ["Mi Capri", "My Capri"]) {
            pause(2)
            shot("03-mi-capri")
            for suffix in ["b", "c", "d"] {
                app.swipeUp()
                pause(1.5)
                shot("03-\(suffix)")
            }
            app.swipeDown(); app.swipeDown(); app.swipeDown()
        }
        if tap(app, ["Ocio", "Fun"]) {
            pause(2)
            shot("04-ocio")
            for suffix in ["b", "c", "d"] {
                app.swipeUp()
                pause(1.5)
                shot("04-\(suffix)")
            }
            app.swipeDown(); app.swipeDown(); app.swipeDown()
        }
        if tap(app, ["Ajustes", "Settings"]) {
            pause(2)
            shot("05-ajustes")
            for suffix in ["b", "c", "d"] {
                app.swipeUp()
                pause(1.5)
                shot("05-\(suffix)")
            }
            app.swipeDown(); app.swipeDown(); app.swipeDown()
            // Ajustes › Ajustes de voz › Sus oídos (si se encuentra cada paso)
            if let voice = element(app, containing: "Ajustes de voz") {
                voice.tap()
                pause(2)
                if let ears = element(app, containing: "Sus oídos") {
                    ears.tap()
                    pause(2)
                    shot("06-ajustes-voz-oidos")
                }
            }
        }
    }

    /// (1.18) Las pantallas nuevas, una por arranque: «-capriShotsOpen nombre» las abre al iniciar (RootView) y se
    /// captura cada una; en Su cuarto además «Más» y «Editar». Lo que no aparece se omite, nunca hace fallar la prueba.
    @MainActor
    func testNewScreens() throws {
        let pages: [(arg: String, shot: String)] = [
            ("room", "10-cuarto"), ("games:breach", "11-intrusion"), ("meds", "12-medicinas"), ("journal", "13-diario"),
            ("friends", "14-amigos"), ("cook", "15-cocina"), ("school", "16-escuela"), ("care", "17-dinero"),
            ("leave", "18-hora-de-salir"), ("mood", "19-animo"),
        ]
        for page in pages {
            let app = XCUIApplication()
            app.launchArguments = ["-capriShots", "-capriShotsOpen", page.arg]
            app.launch()
            pause(9)
            shot(page.shot)
            // (1.18) más abajo en la página y, si hay un campo de texto, con el teclado arriba (se ve si algo queda tapado)
            if page.arg != "room" {
                for suffix in ["-b", "-c"] {
                    app.swipeUp()
                    pause(1.5)
                    shot(page.shot + suffix)
                }
                let field = app.webViews.textViews.firstMatch.exists ? app.webViews.textViews.firstMatch : app.webViews.textFields.firstMatch
                if field.waitForExistence(timeout: 2), field.isHittable {
                    field.tap()
                    pause(2)
                    shot(page.shot + "-teclado")
                }
            }
            // (1.18) Ánimo: elegir una cara y guardar, y luego «Deshacer» (los arreglos de capri-android#292)
            if page.arg == "mood" {
                let web = app.webViews
                for (labels, name) in [(["good", "bien"], "19b-animo-cara"), (["Save", "Guardar"], "19c-animo-guardado"), (["Undo", "Deshacer"], "19d-animo-deshecho")] {
                    for label in labels {
                        let button = web.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", label)).firstMatch
                        if button.waitForExistence(timeout: 3), button.isHittable {
                            button.tap()
                            pause(2)
                            shot(name)
                            break
                        }
                    }
                }
            }
            if page.arg == "room" {
                // «Más» abre la hoja con lo demás; «Editar cuarto» la barra de edición. Se busca por el texto del botón.
                for (labels, name) in [(["More", "Más"], "10b-cuarto-mas"), (["Edit room", "Editar cuarto"], "10c-cuarto-editar")] {
                    for label in labels {
                        // solo dentro de la página web (detrás está Novedades, con botones que también dicen «more»)
                        let button = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
                        if button.waitForExistence(timeout: 4), button.isHittable {
                            button.tap()
                            pause(4)
                            shot(name)
                            break
                        }
                    }
                    // cierra lo abierto para el paso siguiente: vuelve a abrir el cuarto
                    app.terminate()
                    app.launch()
                    pause(9)
                }
            }
            app.terminate()
        }
    }

    /// (1.18) Ánimo guardando y deshaciendo, dentro de la página (guion de DebugShotScripts): el cuadro de arriba dice qué pasó.
    @MainActor
    func testMoodScript() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-capriShots", "-capriShotsOpen", "mood", "-capriShotsScript", "mood"]
        app.launch()
        pause(9)
        shot("40-animo-guion-a")
        pause(8)
        shot("41-animo-guion-b")
    }

    /// (1.18) El Modo fácil: «-capriEasy» lo enciende al iniciar; se ve Novedades con sus tres botones grandes y la barra de tres.
    @MainActor
    func testEasyMode() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-capriShots", "-capriEasy"]
        app.launch()
        guard app.buttons["Chat"].firstMatch.waitForExistence(timeout: 30) else { throw XCTSkip("No aparece la pestaña Chat") }
        pause(4)
        shot("30-facil-chat")
        if tap(app, ["Inicio", "Home"]) {
            pause(2)
            shot("31-facil-inicio")
        }
        if tap(app, ["Ajustes", "Settings"]) {
            pause(2)
            shot("32-facil-ajustes")
        }
    }

    // MARK: - Ayudas

    /// Espera un momento para que la animación de la pestaña termine antes de la captura.
    private func pause(_ seconds: Double) {
        Thread.sleep(forTimeInterval: seconds)
    }

    /// Adjunta una captura de toda la pantalla con ese nombre (se conserva en el resultado .xcresult).
    @MainActor
    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    /// Toca el primer botón que tenga uno de esos nombres (español o inglés). Devuelve false si no hay ninguno.
    @MainActor
    @discardableResult
    private func tap(_ app: XCUIApplication, _ names: [String]) -> Bool {
        for name in names {
            let button = app.buttons[name].firstMatch
            if button.waitForExistence(timeout: 5), button.isHittable {
                button.tap()
                return true
            }
        }
        return false
    }

    /// El primer botón (o texto) cuyo nombre contiene ese texto, sin distinguir mayúsculas. Nil si no aparece.
    @MainActor
    private func element(_ app: XCUIApplication, containing text: String) -> XCUIElement? {
        let predicate = NSPredicate(format: "label CONTAINS[c] %@", text)
        let button = app.buttons.matching(predicate).firstMatch
        if button.waitForExistence(timeout: 5), button.isHittable {
            return button
        }
        let label = app.staticTexts.matching(predicate).firstMatch
        if label.waitForExistence(timeout: 5), label.isHittable {
            return label
        }
        return nil
    }
}
