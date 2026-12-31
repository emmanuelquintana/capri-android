import XCTest
@testable import CapriCore

/// Los mismos casos que tools/tests/callmode-core.test.mjs (la versión de Android).
final class CallModeTests: XCTestCase {
    func testHangUpInSeveralLanguagesButNotInsideLongTalk() {
        for s in ["cuelga", "Adiós Capri", "hasta luego", "hang up", "bye bye", "tchau", "au revoir", "tschüss", "пока", "バイバイ"] {
            XCTAssertTrue(CallMode.wantsHangUp(s), s)
        }
        XCTAssertFalse(CallMode.wantsHangUp("dile adiós a mi mamá cuando llegue a la casa"))
        XCTAssertFalse(CallMode.wantsHangUp("cuéntame un chiste"))
    }

    func testAsksForTheCallModeNotAPhoneCall() {
        XCTAssertTrue(CallMode.wantsCall("Capri, modo llamada"))
        XCTAssertTrue(CallMode.wantsCall("llámame"))
        XCTAssertTrue(CallMode.wantsCall("call me"))
        XCTAssertFalse(CallMode.wantsCall("llama a mamá"))
    }

    func testRepeatsSameLineOrNearly() {
        let r = ["¿Cómo va tu día hoy, todo bien?"]
        XCTAssertTrue(CallMode.repeats("¿cómo va tu día hoy? todo bien", recent: r))
        XCTAssertFalse(CallMode.repeats("Oye, ¿viste algo bueno en la tele?", recent: r))
        XCTAssertTrue(CallMode.repeats("Hola", recent: ["hola"]))
        XCTAssertEqual(CallMode.remember(Array(repeating: "x", count: 8), "y").count, 8)
    }

    func testInitiativeGrowsThenChecksThenEnds() {
        var c = CallMode.newCall(now: 0)
        XCTAssertEqual(CallMode.next(c, now: 5000), .idle)
        XCTAssertEqual(CallMode.next(c, now: 20000), .initiative)
        XCTAssertEqual(CallMode.next(c, now: 20000, busy: true), .idle)
        c.tries = 2
        XCTAssertEqual(CallMode.next(c, now: 200000), .check)
        c.tries = 3
        XCTAssertEqual(CallMode.next(c, now: 400000), .end)
        CallMode.spoke(&c, by: .you, now: 500000)
        XCTAssertEqual(c.tries, 0)
        XCTAssertTrue(CallMode.waitFor(tries: 0) < CallMode.waitFor(tries: 1) && CallMode.waitFor(tries: 9) <= CallMode.Timing.maxWait * 1.2)
    }

    func testNoteCarriesRecentLinesAndInitiativeFixedLinesAvoidRepeats() {
        let n = CallMode.callNote(recent: ["Hola qué tal"], initiative: CallMode.angle(for: 1))
        XCTAssertTrue(n.contains("Hola qué tal"))
        XCTAssertTrue(n.contains("take the initiative"))
        for (lang, kinds) in CallMode.lines {
            for k in ["check", "end", "bye", "hello", "fill"] {
                XCTAssertGreaterThanOrEqual(kinds[k]?.count ?? 0, 2, "\(lang).\(k)")
            }
        }
        let check = CallMode.lines["es"]?["check"] ?? []
        let a = CallMode.fixed("check", lang: "es", recent: [check[0], check[1]], rand: { 0.5 })
        XCTAssertEqual(a, check[2])
    }
}
