import XCTest
@testable import CapriCore

/// Los mismos casos que tools/tests/bugreport-core.test.mjs (la versión de Android).
final class QuickReportCoreTests: XCTestCase {
    func testTheKindsAreTheSevenOfTheSpec() {
        XCTAssertEqual(QuickReportCore.kinds, ["key", "busy", "freebusy", "other", "ears", "crash", "manual"])
    }

    func testAnUnknownKindIsOther() {
        XCTAssertEqual(QuickReportCore.quickText(kind: "nope", code: ""), "[Reporte de un toque] tipo: other")
        XCTAssertEqual(QuickReportCore.quickText(kind: "", code: ""), "[Reporte de un toque] tipo: other")
        XCTAssertEqual(QuickReportCore.quickText(kind: "<script>", code: ""), "[Reporte de un toque] tipo: other")
    }

    func testEachKnownKindGoesInAsItIs() {
        for kind in QuickReportCore.kinds {
            XCTAssertEqual(QuickReportCore.quickText(kind: kind, code: ""), "[Reporte de un toque] tipo: \(kind)")
        }
    }

    func testAShortLowercaseCodeIsKept() {
        XCTAssertEqual(QuickReportCore.quickText(kind: "key", code: "http_401"),
                       "[Reporte de un toque] tipo: key · código: http_401")
        let twenty = String(repeating: "a", count: 20)
        XCTAssertEqual(QuickReportCore.quickText(kind: "busy", code: twenty),
                       "[Reporte de un toque] tipo: busy · código: \(twenty)")
    }

    func testACodeWithSpacesSymbolsEmailsOrKeysIsDropped() {
        let bad = [
            "my code",
            String(repeating: "a", count: 21),
            "Uppercase",
            "juan@correo.com",
            "sk-abcdefghijklmnop",
            "x;rm -rf",
            "line\nbreak",
            "ok?",
            "",
            "código",
            "🙂",
        ]
        for code in bad {
            XCTAssertEqual(QuickReportCore.quickText(kind: "other", code: code),
                           "[Reporte de un toque] tipo: other", code)
        }
    }

    func testTheCodeRuleAcceptsDigitsAndUnderscores() {
        XCTAssertTrue(QuickReportCore.isValidCode("1"))
        XCTAssertTrue(QuickReportCore.isValidCode("_"))
        XCTAssertTrue(QuickReportCore.isValidCode("a_1"))
        XCTAssertFalse(QuickReportCore.isValidCode(""))
        XCTAssertFalse(QuickReportCore.isValidCode("A"))
        XCTAssertFalse(QuickReportCore.isValidCode("a-b"))
    }

    func testTheOutputHasNoFreeText() {
        let samples: [(String, String)] = [
            ("key", "nokey"), ("busy", ""), ("freebusy", "x"), ("ears", "http_500"),
            ("crash", "Mi clave es sk-abcdefghijk"), ("manual", "juan@x.com"), ("zzz", "hola mundo"),
        ]
        for (kind, code) in samples {
            let text = QuickReportCore.quickText(kind: kind, code: code)
            let prefix = "[Reporte de un toque] tipo: "
            XCTAssertTrue(text.hasPrefix(prefix), text)
            let rest = String(text.dropFirst(prefix.count))
            let parts = rest.components(separatedBy: " · código: ")
            XCTAssertTrue(QuickReportCore.kinds.contains(parts[0]), text)
            if parts.count == 2 {
                XCTAssertTrue(QuickReportCore.isValidCode(parts[1]), text)
            } else {
                XCTAssertEqual(parts.count, 1, text)
            }
        }
    }
}
