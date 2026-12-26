import CapriCore
import XCTest
@testable import Capri

/// (Siri) La petición de Siri o de un atajo: se guarda, se toma una vez y lleva la app al chat.
@MainActor
final class SiriInboxTests: XCTestCase {
    override func setUp() {
        super.setUp()
        _ = SiriInbox.shared.take()
    }

    func testPostKeepsRequestUntilTaken() {
        let inbox = SiriInbox.shared
        inbox.post(SiriRequest.listen)
        XCTAssertEqual(inbox.pending, SiriRequest.listen)
        XCTAssertEqual(inbox.take(), SiriRequest.listen)
        XCTAssertNil(inbox.take())
    }

    func testNewPostReplacesPendingRequest() {
        let inbox = SiriInbox.shared
        inbox.post(SiriRequest.listen)
        inbox.post(SiriRequest.ask("hola"))
        XCTAssertEqual(inbox.take(), SiriRequest.ask("hola"))
        XCTAssertNil(inbox.take())
    }

    func testPostOpensChatAndClosesSheet() {
        AppNavigator.shared.sheet = .voice
        SiriInbox.shared.post(SiriRequest.listen)
        XCTAssertEqual(AppNavigator.shared.requestedTab, .chat)
        XCTAssertNil(AppNavigator.shared.sheet)
        _ = SiriInbox.shared.take()
        AppNavigator.shared.requestedTab = nil
    }

    func testAskIntentOpensApp() {
        XCTAssertTrue(AskCapriIntent.openAppWhenRun)
    }

    func testTalkIntentOpensApp() {
        XCTAssertTrue(TalkToCapriIntent.openAppWhenRun)
    }

    func testShortcutsCount() {
        XCTAssertEqual(CapriShortcuts.appShortcuts.count, 2)
    }
}
