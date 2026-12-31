import XCTest
@testable import Capri

/// «Ya lo hice» (Reminders/ReminderDone.swift): la parte pura, sin tocar config.json.
final class ReminderDoneTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    private func config() -> [String: Any] {
        let reminders: [[String: Any]] = [
            ["id": "r1", "text": "Losartán", "at": 1_800_003_600_000.0, "due0": 1_800_003_600_000.0,
             "med": "Losartán", "slot": "mañana"],
            ["id": "r2", "text": "Agua", "at": 1_800_007_200_000.0, "habit": "agua"],
            ["id": "r3", "text": "Pausa", "at": 1_800_010_800_000.0],
        ]
        return ["reminders": reminders]
    }

    private func entries(_ config: [String: Any], _ key: String) -> [[String: Any]] {
        (config[key] as? [Any] ?? []).compactMap { $0 as? [String: Any] }
    }

    func testMedReminderAddsOneMedsDoneEntry() {
        let out = ReminderDone.merged(config: config(), reminderId: "r1", now: now)
        let meds = entries(out, "medsDone")
        XCTAssertEqual(meds.count, 1)
        XCTAssertEqual(meds[0]["m"] as? String, "Losartán")
        XCTAssertEqual(meds[0]["s"] as? String, "mañana")
        XCTAssertEqual(meds[0]["k"] as? String, "r1:1800003600000")
        XCTAssertEqual(meds[0]["t"] as? Int, 1_800_000_000_000)
        XCTAssertNil(out["habitsDone"])
    }

    func testCallingTwiceAddsMedOnce() {
        let once = ReminderDone.merged(config: config(), reminderId: "r1", now: now)
        let twice = ReminderDone.merged(config: once, reminderId: "r1", now: now.addingTimeInterval(300))
        XCTAssertEqual(entries(twice, "medsDone").count, 1)
    }

    func testHabitReminderAddsHabitsDone() {
        let out = ReminderDone.merged(config: config(), reminderId: "r2", now: now)
        let habits = entries(out, "habitsDone")
        XCTAssertEqual(habits.count, 1)
        XCTAssertEqual(habits[0]["h"] as? String, "agua")
        XCTAssertEqual(habits[0]["k"] as? String, "r2:1800007200000")
        XCTAssertNil(out["medsDone"])
    }

    func testUnknownIdChangesNothing() {
        let original = config()
        let out = ReminderDone.merged(config: original, reminderId: "nope", now: now)
        XCTAssertEqual(out.count, original.count)
        XCTAssertNil(out["medsDone"])
        XCTAssertNil(out["habitsDone"])
        XCTAssertEqual((out["reminders"] as? [Any])?.count, 3)
    }

    func testReminderWithoutMedOrHabitChangesNothing() {
        let out = ReminderDone.merged(config: config(), reminderId: "r3", now: now)
        XCTAssertNil(out["medsDone"])
        XCTAssertNil(out["habitsDone"])
    }

    func testExistingEntriesAreKept() {
        var base = config()
        let existing: [[String: Any]] = [["m": "Otra", "s": "noche", "k": "r9:1", "t": 1]]
        base["medsDone"] = existing
        let out = ReminderDone.merged(config: base, reminderId: "r1", now: now)
        let meds = entries(out, "medsDone")
        XCTAssertEqual(meds.count, 2)
        XCTAssertEqual(meds[0]["m"] as? String, "Otra")
    }
}
