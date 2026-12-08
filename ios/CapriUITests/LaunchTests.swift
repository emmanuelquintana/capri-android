import XCTest

final class LaunchTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    // Las pestañas son una píldora propia (PillTabBar) con cada botón etiquetado por su título;
    // se buscan como botones en cualquier parte de la pantalla. Novedades es la inicial (con su título visible).
    @MainActor
    func testLaunchShowsEightTabs() throws {
        let app = XCUIApplication()
        app.launch()

        let first = app.buttons["Novedades"].firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 20), "No aparece la pestaña Novedades")
        for title in ["Chat", "Capri", "Juegos", "Sueño", "Vestuario", "Música", "Ajustes"] {
            XCTAssertTrue(app.buttons[title].firstMatch.exists, "Falta la pestaña \(title)")
        }
    }
}
