import XCTest
@testable import Capri

/// Tus actividades (Activities/ActivityModel.swift, ActivityStore.swift): JSON de Android, momentos, «en marcha»,
/// «siguiente», lo que terminó y los avisos de cada semana. Solo reglas puras y UserDefaults de prueba.
final class ActivityStoreTests: XCTestCase {
    private let calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Europe/Madrid")!
        c.firstWeekday = 2
        return c
    }()

    private func date(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 12, _ minute: Int = 0) -> Date {
        var parts = DateComponents()
        parts.year = year
        parts.month = month
        parts.day = day
        parts.hour = hour
        parts.minute = minute
        return calendar.date(from: parts)!
    }

    /// Un lunes de referencia (2026-12-14 es lunes).
    private var monday: Date { date(2026, 12, 14, 0, 0) }

    // MARK: JSON de Android

    func testLessonJsonKeepsAndroidShapeAndRoundTrips() throws {
        let lesson = Activity(days: [4, 2], hour: 8, minute: 5, name: "Mate")
        let json = lesson.json()
        XCTAssertEqual(json["d"] as? [Int], [2, 4])
        XCTAssertEqual(json["h"] as? Int, 8)
        XCTAssertEqual(json["m"] as? Int, 5)
        XCTAssertEqual(json["n"] as? String, "Mate")
        XCTAssertNil(json["k"], "una clase no escribe k")
        XCTAssertNil(json["pf"])
        XCTAssertEqual(Activity(json: json), lesson)
    }

    func testUnknownKindFallsBackToOther() throws {
        let parsed = try XCTUnwrap(Activity(json: ["d": [2], "h": 9, "m": 0, "n": "", "k": "nadar"]))
        XCTAssertEqual(parsed.kind, .other)
    }

    func testPomodoroIsWrittenOnlyWhenBothLengthsAreSet() {
        let half = Activity(days: [2], hour: 9, minute: 0, kind: .study, focusMinutes: 25, breakMinutes: 0)
        XCTAssertFalse(half.hasPomodoro)
        XCTAssertNil(half.json()["pf"])
        let full = Activity(days: [2], hour: 9, minute: 0, kind: .study, focusMinutes: 25, breakMinutes: 5)
        XCTAssertTrue(full.hasPomodoro)
        XCTAssertEqual(full.json()["pb"] as? Int, 5)
    }

    func testGymNeverHasPomodoro() {
        let gym = Activity(days: [2], hour: 7, minute: 0, kind: .gym, focusMinutes: 25, breakMinutes: 5)
        XCTAssertFalse(gym.hasPomodoro)
    }

    // MARK: Momentos y foco

    func testPomodoroBeatsFollowAndroidRules() {
        let study = Activity(days: [2], hour: 9, minute: 0, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        let beats = study.beats().map { "\($0.phase.rawValue)@\($0.offset)" }
        XCTAssertEqual(beats, ["start@0", "break@25", "focus@30", "break@55", "end@60"])
    }

    func testFocusMinutesCountOnlyFocusBlocks() {
        let study = Activity(days: [2], hour: 9, minute: 0, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        XCTAssertEqual(study.focusTotal, 50)
        let work = Activity(days: [2], hour: 9, minute: 0, kind: .work, durationMinutes: 90)
        XCTAssertEqual(work.focusTotal, 90, "sin pomodoro, todo es foco")
        let gym = Activity(days: [2], hour: 9, minute: 0, kind: .gym, durationMinutes: 60)
        XCTAssertEqual(gym.focusTotal, 0)
    }

    func testClassWithoutDurationHasOnlyItsWarning() {
        let lesson = Activity(days: [2], hour: 10, minute: 0, name: "Cálculo")
        XCTAssertEqual(lesson.beats(), [])
        XCTAssertEqual(lesson.moments().map { $0.phase }, [.soon])
    }

    func testCurrentIsFocusDuringPomodoroFocusBlock() throws {
        let study = Activity(days: [2], hour: 10, minute: 0, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        let now = date(2026, 12, 14, 10, 10)
        let state = try XCTUnwrap(ActivityPlanner.current([study], rush: nil, now: now, calendar: calendar))
        XCTAssertEqual(state.phase, .start)
        XCTAssertTrue(state.focus)
        XCTAssertEqual(state.next, date(2026, 12, 14, 10, 25))
    }

    func testBreakIsNotFocus() throws {
        let study = Activity(days: [2], hour: 10, minute: 0, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        let now = date(2026, 12, 14, 10, 26)
        let state = try XCTUnwrap(ActivityPlanner.current([study], rush: nil, now: now, calendar: calendar))
        XCTAssertEqual(state.phase, .rest)
        XCTAssertFalse(state.focus)
        XCTAssertFalse(ActivityPlanner.focusing([study], rush: nil, now: now, calendar: calendar))
    }

    func testGymAndClassesAreNeverFocus() {
        let gym = Activity(days: [2], hour: 10, minute: 0, kind: .gym, durationMinutes: 60)
        XCTAssertFalse(ActivityPlanner.focusing([gym], rush: nil, now: date(2026, 12, 14, 10, 5), calendar: calendar))
        let lesson = Activity(days: [2], hour: 10, minute: 0, name: "Cálculo", durationMinutes: 60)
        XCTAssertNil(ActivityPlanner.current([lesson], rush: nil, now: date(2026, 12, 14, 10, 5), calendar: calendar))
    }

    func testRushWinsOverProgrammedActivity() throws {
        let rushed = Activity(days: [], hour: 0, minute: 0, kind: .focus, durationMinutes: 120, focusMinutes: 25, breakMinutes: 5)
        let started = date(2026, 12, 14, 18, 0)
        let now = date(2026, 12, 14, 18, 3)
        let state = try XCTUnwrap(ActivityPlanner.current([], rush: (activity: rushed, started: started), now: now, calendar: calendar))
        XCTAssertEqual(state.label, "Concentrarse")
        XCTAssertTrue(state.focus)
    }

    func testNextIsTheEarliestUpcomingStart() throws {
        let late = Activity(days: [2], hour: 18, minute: 0, kind: .work, durationMinutes: 60)
        let early = Activity(days: [2], hour: 9, minute: 0, kind: .gym, durationMinutes: 60)
        let now = date(2026, 12, 14, 8, 0)
        let next = try XCTUnwrap(ActivityPlanner.next([late, early], now: now, calendar: calendar))
        XCTAssertEqual(next.activity, early)
        XCTAssertEqual(next.start, date(2026, 12, 14, 9, 0))
    }

    // MARK: Lo que terminó

    func testEndingsReportActivitiesThatFinishedInTheWindow() {
        let study = Activity(days: [2], hour: 8, minute: 0, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        let found = ActivityPlanner.endings([study], from: date(2026, 12, 14, 8, 30), to: date(2026, 12, 14, 9, 30), calendar: calendar)
        XCTAssertEqual(found, [ActivityEnding(kind: "study", minutes: 50, at: date(2026, 12, 14, 9, 0))])
        let none = ActivityPlanner.endings([study], from: date(2026, 12, 14, 9, 0), to: date(2026, 12, 14, 9, 30), calendar: calendar)
        XCTAssertEqual(none, [], "el final cae justo en el borde de salida, no se cuenta dos veces")
    }

    func testRushEndingIsReportedOnce() {
        let rushed = Activity(days: [], hour: 0, minute: 0, kind: .work, durationMinutes: 120, focusMinutes: 25, breakMinutes: 5)
        let started = date(2026, 12, 14, 18, 0)
        XCTAssertNil(ActivityPlanner.rushEnding(rushed, started: started, from: date(2026, 12, 14, 19, 0), to: date(2026, 12, 14, 19, 30)))
        XCTAssertNotNil(ActivityPlanner.rushEnding(rushed, started: started, from: date(2026, 12, 14, 19, 30), to: date(2026, 12, 14, 20, 30)))
    }

    func testLogKeepsOnlyTheNewest400() {
        let suite = "capri.tests.activitylog"
        let defaults = UserDefaults(suiteName: suite)!
        defaults.removePersistentDomain(forName: suite)
        defer { defaults.removePersistentDomain(forName: suite) }
        let items = (0..<402).map { ActivityEnding(kind: "study", minutes: $0, at: Date(timeIntervalSince1970: Double($0) * 60)) }
        ActivityListStore.append(items, defaults)
        let kept = ActivityListStore.entries(defaults)
        XCTAssertEqual(kept.count, ActivityDefaults.maxLog)
        XCTAssertEqual(kept.first?.minutes, 2, "se borran los dos más viejos")
    }

    // MARK: Avisos semanales

    func testShiftMovesMinutesAcrossMidnight() {
        let before = ActivityPlanner.shift(weekday: 2, minute: -30)
        XCTAssertEqual(before.weekday, 1, "lunes menos media hora es domingo")
        XCTAssertEqual(before.minute, 1410)
        let after = ActivityPlanner.shift(weekday: 1, minute: 1450)
        XCTAssertEqual(after.weekday, 2, "domingo a las 0:10 del día siguiente es lunes")
        XCTAssertEqual(after.minute, 10)
    }

    func testWeeklyMomentsRepeatForEachDay() {
        let study = Activity(days: [2, 4], hour: 9, minute: 0, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        let moments = ActivityPlanner.weeklyMoments([study])
        // dos días, y por día: aviso de una hora antes, inicio, descanso, foco, descanso y final
        XCTAssertEqual(moments.count, 2 * study.moments().count)
        XCTAssertTrue(moments.contains(WeeklyMoment(weekday: 2, hour: 8, minute: 0, phase: .soon, activityIndex: 0)))
        XCTAssertTrue(moments.contains(WeeklyMoment(weekday: 4, hour: 10, minute: 0, phase: .end, activityIndex: 0)))
    }

    func testFocusNotificationsAfterMidnightChangeTheDay() {
        let late = Activity(days: [6], hour: 23, minute: 30, kind: .study, durationMinutes: 60, focusMinutes: 25, breakMinutes: 5)
        let end = ActivityPlanner.weeklyMoments([late]).first { $0.phase == .end }
        XCTAssertEqual(end?.weekday, 7, "viernes 23:30 + 60 min acaba el sábado a las 0:30")
        XCTAssertEqual(end?.hour, 0)
        XCTAssertEqual(end?.minute, 30)
    }
}
