import XCTest

final class LaunchTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    // Las pestañas son una píldora propia (PillTabBar) con cada botón etiquetado por su título;
    // se buscan como botones en cualquier parte de la pantalla.
    @MainActor
    func testLaunchShowsFiveTabs() throws {
        let app = XCUIApplication()
        app.launch()

        let first = app.buttons["Novedades"].firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 20), "No aparece la pestaña Novedades")
        for title in ["Capri", "Chat", "Trajes", "Ajustes"] {
            XCTAssertTrue(app.buttons[title].firstMatch.exists, "Falta la pestaña \(title)")
        }
    }
}
