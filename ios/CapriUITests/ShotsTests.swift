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
        }
        if tap(app, ["Mi Capri", "My Capri"]) {
            pause(2)
            shot("03-mi-capri")
        }
        if tap(app, ["Ocio", "Fun"]) {
            pause(2)
            shot("04-ocio")
        }
        if tap(app, ["Ajustes", "Settings"]) {
            pause(2)
            shot("05-ajustes")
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
