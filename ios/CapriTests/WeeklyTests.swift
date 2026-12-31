import XCTest
@testable import Capri

/// «Tu semana con Capri» (Activities/WeeklyLogic.swift): el mismo cálculo que assets/android/weekly-core.js.
final class WeeklyTests: XCTestCase {
    private let calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Europe/Madrid")!
        c.firstWeekday = 2
        return c
    }()

    private func date(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 12) -> Date {
        var parts = DateComponents()
        parts.year = year
        parts.month = month
        parts.day = day
        parts.hour = hour
        return calendar.date(from: parts)!
    }

    /// Hoy: martes 2026-12-15 al mediodía.
    private var now: Date { date(2026, 12, 15) }

    private var today: String { "2026-12-15" }

    // MARK: Días

    func testDayKeysMoveAcrossMonthAndYearBoundaries() {
        XCTAssertEqual(WeeklyLogic.addDays("2026-12-31", 1, calendar: calendar), "2027-01-01")
        XCTAssertEqual(WeeklyLogic.addDays("2027-01-01", -1, calendar: calendar), "2026-12-31")
        XCTAssertEqual(WeeklyLogic.addDays("2026-03-01", -1, calendar: calendar), "2026-02-28")
    }

    func testDayStreakCountsFromTodayOrFromYesterday() {
        let days: Set<String> = ["2026-12-13", "2026-12-14", "2026-12-15"]
        XCTAssertEqual(WeeklyLogic.dayStreak(days, today: today, calendar: calendar), 3)
        // hoy aún no tiene nada: la racha cuenta desde ayer
        let untilYesterday: Set<String> = ["2026-12-13", "2026-12-14"]
        XCTAssertEqual(WeeklyLogic.dayStreak(untilYesterday, today: today, calendar: calendar), 2)
        XCTAssertEqual(WeeklyLogic.dayStreak(["2026-12-10"], today: today, calendar: calendar), 0)
    }

    func testCleanStreakStopsAtTheFirstSessionWithOpenings() {
        let sessions = [
            WeekZenSession(end: date(2026, 12, 10), clean: true),
            WeekZenSession(end: date(2026, 12, 11), clean: false),
            WeekZenSession(end: date(2026, 12, 12), clean: true),
            WeekZenSession(end: date(2026, 12, 13), clean: true),
        ]
        XCTAssertEqual(WeeklyLogic.cleanStreak(sessions), 2)
    }

    // MARK: Resumen

    func testSleepAverageBestAndWorstNightOfTheWeek() {
        let nights = [
            WeekNight(start: date(2026, 12, 12, 23), end: date(2026, 12, 13, 5), awake: 0),   // 6 h
            WeekNight(start: date(2026, 12, 13, 23), end: date(2026, 12, 14, 7), awake: 0),   // 8 h
        ]
        let summary = WeeklyLogic.summarize(now: now, nights: nights, zenDays: [:], sessions: [], activities: [],
                                            best: WeekBest(), calendar: calendar)
        XCTAssertEqual(summary.sleepCount, 2)
        XCTAssertEqual(try XCTUnwrap(summary.avgHours), 7, accuracy: 0.001)
        XCTAssertEqual(summary.bestNight?.key, "2026-12-14")
        XCTAssertEqual(summary.worstNight?.key, "2026-12-13")
        XCTAssertEqual(summary.tone, .low, "dos días activos o menos: semana tranquila")
    }

    func testAwakeTimeIsNotSleep() {
        let night = WeekNight(start: date(2026, 12, 14, 23), end: date(2026, 12, 15, 7), awake: 3600)
        let summary = WeeklyLogic.summarize(now: now, nights: [night], zenDays: [:], sessions: [], activities: [],
                                            best: WeekBest(), calendar: calendar)
        XCTAssertEqual(try XCTUnwrap(summary.avgHours), 7, accuracy: 0.001)
    }

    func testActivitiesOutsideTheWeekDoNotCountButKeepTheStreak() {
        let activities = [
            ActivityEnding(kind: "study", minutes: 40, at: date(2026, 12, 15, 10)),
            ActivityEnding(kind: "work", minutes: 25, at: date(2026, 12, 10, 10)),
            ActivityEnding(kind: "work", minutes: 99, at: date(2026, 11, 1, 10)),
        ]
        let summary = WeeklyLogic.summarize(now: now, nights: [], zenDays: [:], sessions: [], activities: activities,
                                            best: WeekBest(), calendar: calendar)
        XCTAssertEqual(summary.done, 2)
        XCTAssertEqual(summary.minutes, 65)
        XCTAssertEqual(summary.byKind["study"], 40)
        XCTAssertEqual(summary.byKind["work"], 25)
        XCTAssertEqual(summary.streakActivity, 1, "hoy cuenta; el 10 ya no es racha seguida")
        XCTAssertEqual(summary.days.last?.focusMinutes, 40)
    }

    func testZenOpeningsAndCleanSessionsOfTheWeek() {
        let zenDays = [
            "2026-12-14": WeekZenDay(unlocks: 0, opens: 2),
            "2026-11-01": WeekZenDay(unlocks: 0, opens: 9),
        ]
        let sessions = [
            WeekZenSession(end: date(2026, 12, 14), clean: true),
            WeekZenSession(end: date(2026, 12, 15), clean: false),
        ]
        let summary = WeeklyLogic.summarize(now: now, nights: [], zenDays: zenDays, sessions: sessions, activities: [],
                                            best: WeekBest(), calendar: calendar)
        XCTAssertEqual(summary.opens, 2, "el día de noviembre queda fuera de la semana")
        XCTAssertEqual(summary.sessions, 2)
        XCTAssertEqual(summary.clean, 1)
        XCTAssertEqual(summary.zenStreak, 0, "la última sesión tuvo aperturas")
    }

    func testBestStreaksOnlyGoUp() {
        let summary = WeeklyLogic.summarize(now: now, nights: [], zenDays: [:], sessions: [], activities: [],
                                            best: WeekBest(activity: 5, sleep: 0, zen: 2), calendar: calendar)
        XCTAssertEqual(summary.best, WeekBest(activity: 5, sleep: 0, zen: 2))
    }

    func testGoodToneNeedsFiveActiveDaysAndEnoughSleep() {
        var activities: [ActivityEnding] = []
        for offset in 0..<5 {
            activities.append(ActivityEnding(kind: "study", minutes: 30, at: date(2026, 12, 15 - offset, 10)))
        }
        let nights = (10...14).map { day in
            WeekNight(start: date(2026, 12, day - 1, 23), end: date(2026, 12, day, 6), awake: 0) // 7 h
        }
        let summary = WeeklyLogic.summarize(now: now, nights: nights, zenDays: [:], sessions: [], activities: activities,
                                            best: WeekBest(), calendar: calendar)
        // sueño del 10 al 14 y actividad del 11 al 15: seis días activos
        XCTAssertEqual(summary.activeDays, 6)
        XCTAssertEqual(summary.tone, .good)
    }
}
