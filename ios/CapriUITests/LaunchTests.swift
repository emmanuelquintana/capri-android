import XCTest

final class LaunchTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    @MainActor
    func testLaunchShowsFourTabs() throws {
        let app = XCUIApplication()
        app.launch()

        let tabBar = app.tabBars.firstMatch
        XCTAssertTrue(tabBar.waitForExistence(timeout: 15), "No aparece la barra de pestañas")
        for title in ["Inicio", "Chat", "Trajes", "Ajustes"] {
            XCTAssertTrue(tabBar.buttons[title].exists, "Falta la pestaña \(title)")
        }
    }
}
