import XCTest
@testable import CapriCore

/// Recordatorios: qué avisos salen y cuándo (ReminderPlan), con un «ahora» fijo y calendario UTC.
final class ReminderPlanTests: XCTestCase {
    /// 2026-01-01 00:00 UTC (jueves).
    private let nowSeconds: Double = 1_767_225_600
    private var now: Date { Date(timeIntervalSince1970: nowSeconds) }
    private var nowMs: Double { nowSeconds * 1000 }
    private let minute: Double = 60_000
    private let hour: Double = 3_600_000

    private var utc: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }

    private func fires(_ notices: [PlannedNotice]) -> [Double] {
        notices.map { $0.fire.timeIntervalSince1970 }
    }

    func testSingleFutureReminder() {
        let at = nowMs + hour
        let specs = [ReminderSpec(id: "agua", text: "Toma agua", at: at)]
        let out = ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc)
        XCTAssertEqual(out, [PlannedNotice(identifier: "capri.rem.agua.\(Int64(at))", reminderId: "agua",
                                           fire: Date(timeIntervalSince1970: at / 1000), text: "Toma agua", isNag: false)])
    }

    func testPastReminderWithoutRepeatIsDropped() {
        let specs = [ReminderSpec(id: "viejo", text: "x", at: nowMs - hour)]
        XCTAssertTrue(ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc).isEmpty)
    }

    func testDailyRepeatWithPastAtGivesTwoRounds() {
        // Se dio a las 08:00 del 30 de diciembre; la próxima es mañana 08:00 y la siguiente pasado mañana.
        let at: Double = 1_767_081_600_000 // 2025-12-30 08:00 UTC
        let specs = [ReminderSpec(id: "d", text: "Vitamina", at: at, repKind: "day", repH: 8, repM: 0)]
        let out = ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc)
        XCTAssertEqual(fires(out), [1_767_254_400, 1_767_340_800])
        XCTAssertFalse(out.contains { $0.isNag })
        XCTAssertEqual(out[0].identifier, "capri.rem.d.1767254400000")
    }

    func testDaysFilterSkipsUnlistedWeekdays() {
        // Lunes y miércoles a las 09:00. Desde el jueves 1 de enero, la primera ronda es el lunes 5.
        let at: Double = 1_766_998_800_000 // 2025-12-29 09:00 UTC (lunes)
        let specs = [ReminderSpec(id: "m", text: "Clase", at: at, repKind: "days", repH: 9, repM: 0, repDays: [1, 3])]
        let out = ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc)
        XCTAssertEqual(fires(out), [1_767_603_600, 1_767_776_400]) // lun 5 y mié 7 de enero, 09:00
    }

    func testEveryRepeatUsesFixedInterval() {
        let at = nowMs + 2 * hour
        let specs = [ReminderSpec(id: "e", text: "Estira", at: at, repKind: "every", repMs: hour)]
        let out = ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc)
        XCTAssertEqual(fires(out), [at / 1000, at / 1000 + 3600, at / 1000 + 7200])
    }

    func testInsistGivesNagsSpacedByEveryAndStopsAtThreeHours() {
        let at = nowMs + hour
        let specs = [ReminderSpec(id: "p", text: "Pastilla", at: at, insistEvery: 20, insistMax: 12, nags: 0)]
        let out = ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc)
        let nags = out.filter { $0.isNag }
        // cada 20 min desde el timbre; la última a las 3 h exactas, y ninguna después
        XCTAssertEqual(nags.count, 9)
        XCTAssertEqual(nags.map { $0.fire.timeIntervalSince1970 * 1000 }, (1...9).map { at + Double($0) * 20 * minute })
        XCTAssertTrue(nags.allSatisfy { $0.identifier.hasSuffix(".nag") && $0.identifier.hasPrefix("capri.rem.p.") })
        XCTAssertEqual(out.filter { !$0.isNag }.count, 1)
    }

    func testInsistNagsAlreadyGivenAreSubtracted() {
        let at = nowMs + hour
        let specs = [ReminderSpec(id: "q", text: "Medicina", at: at, insistEvery: 10, insistMax: 6, nags: 4)]
        let nags = ReminderPlan.plan(specs, now: now, cap: 60, calendar: utc).filter { $0.isNag }
        XCTAssertEqual(nags.map { $0.fire.timeIntervalSince1970 * 1000 }, [at + 10 * minute, at + 20 * minute])
    }

    func testCapKeepsTheEarliest() {
        let specs = [
            ReminderSpec(id: "a", at: nowMs + 3 * hour),
            ReminderSpec(id: "b", at: nowMs + hour),
            ReminderSpec(id: "c", at: nowMs + 2 * hour),
        ]
        let out = ReminderPlan.plan(specs, now: now, cap: 2, calendar: utc)
        XCTAssertEqual(fires(out), [nowSeconds + 3600, nowSeconds + 7200])
        XCTAssertEqual(out.map { $0.reminderId }, ["b", "c"])
        XCTAssertTrue(ReminderPlan.plan(specs, now: now, cap: 0, calendar: utc).isEmpty)
    }

    func testParseSkipsJunk() {
        let ok: [String: Any] = ["id": "ok", "at": 1_767_300_000_000.0, "text": "  hola  "]
        let noId: [String: Any] = ["id": "", "at": 5.0]
        let missingId: [String: Any] = ["at": 5.0]
        let zero: [String: Any] = ["id": "zero", "at": 0.0]
        let negative: [String: Any] = ["id": "neg", "at": -1.0]
        let withRep: [String: Any] = [
            "id": "ok2", "at": 1.0,
            "rep": ["k": "day", "h": 8, "m": 0, "days": [1, 2]] as [String: Any],
            "insist": ["every": 15, "max": 4] as [String: Any],
        ]
        let raw: [Any] = [ok, noId, missingId, zero, negative, "junk", 3, withRep]

        let parsed = ReminderSpec.parse(raw)
        XCTAssertEqual(parsed.map { $0.id }, ["ok", "ok2"])
        XCTAssertEqual(parsed[0].text, "hola")
        XCTAssertEqual(parsed[0].at, 1_767_300_000_000.0)
        XCTAssertNil(parsed[0].repKind)
        XCTAssertNil(parsed[0].insistEvery)
        XCTAssertEqual(parsed[1].repKind, "day")
        XCTAssertEqual(parsed[1].repH, 8)
        XCTAssertEqual(parsed[1].repM, 0)
        XCTAssertEqual(parsed[1].repDays, [1, 2])
        XCTAssertEqual(parsed[1].insistEvery, 15)
        XCTAssertEqual(parsed[1].insistMax, 4)
    }

    func testParseOfNonArrayIsEmpty() {
        XCTAssertEqual(ReminderSpec.parse(nil), [])
        XCTAssertEqual(ReminderSpec.parse("nope"), [])
        XCTAssertEqual(ReminderSpec.parse([String: Any]()), [])
    }
}
