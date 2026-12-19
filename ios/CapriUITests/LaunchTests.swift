import XCTest

final class LaunchTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    // (1.17) La barra tiene cinco botones con nombre (PillTabBar): Chat, Inicio, Mi Capri, Ocio y Ajustes. El nombre sigue
    // el idioma del simulador, así que se aceptan el español y el inglés.
    @MainActor
    func testLaunchShowsFiveTabs() throws {
        let app = XCUIApplication()
        app.launch()

        func button(_ names: [String]) -> XCUIElement {
            for n in names where app.buttons[n].firstMatch.exists { return app.buttons[n].firstMatch }
            return app.buttons[names[0]].firstMatch
        }
        XCTAssertTrue(button(["Chat"]).waitForExistence(timeout: 20), "No aparece la pestaña Chat")
        for names in [["Inicio", "Home"], ["Mi Capri", "My Capri"], ["Ocio", "Fun"], ["Ajustes", "Settings"]] {
            XCTAssertTrue(button(names).exists, "Falta la pestaña \(names[0])")
        }
    }
}
