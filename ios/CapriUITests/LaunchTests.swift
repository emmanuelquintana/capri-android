import XCTest

final class LaunchTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    // En iPhone la barra está abajo (tabBars); en iPad (iOS 18+) flota arriba y no siempre cuenta como tabBar:
    // por eso se buscan las cuatro pestañas como botones en cualquier parte de la pantalla.
    @MainActor
    func testLaunchShowsFourTabs() throws {
        let app = XCUIApplication()
        app.launch()

        let first = app.buttons["Inicio"].firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 20), "No aparece la pestaña Inicio")
        for title in ["Chat", "Trajes", "Ajustes"] {
            XCTAssertTrue(app.buttons[title].firstMatch.exists, "Falta la pestaña \(title)")
        }
    }
}
