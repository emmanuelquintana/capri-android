import XCTest
@testable import CapriCore

final class CharacterEngineTests: XCTestCase {
    /// Reloj manual para controlar el tiempo en las pruebas.
    private final class Clock {
        var now: Date

        init(start: Date = Date(timeIntervalSince1970: 1_000_000)) {
            self.now = start
        }

        func advance(_ seconds: TimeInterval) {
            now = now.addingTimeInterval(seconds)
        }
    }

    private func spec(_ name: String, n: Int = 4, fps: Double, loop: Bool) -> AnimSpec {
        AnimSpec(name: name, n: n, w: 144, h: 360, fps: fps, loop: loop, kind: "stand")
    }

    /// Mismos nombres, cuadros y fps que `anims.json` para las animaciones que usa el motor.
    private func fullCatalog() -> [String: AnimSpec] {
        let specs = [
            spec("love", fps: 6, loop: true),
            spec("shy", fps: 6, loop: true),
            spec("angry", fps: 8, loop: true),
            spec("wave", fps: 8, loop: true),
            spec("dizzy", fps: 6, loop: true),
            spec("yawn", fps: 6, loop: false),
            spec("stretch", fps: 4, loop: true),
            spec("bye", fps: 8, loop: false),
            spec("wake", fps: 6, loop: false),
            spec("sleep", fps: 3, loop: true),
        ]
        return Dictionary(uniqueKeysWithValues: specs.map { ($0.name, $0) })
    }

    private func makeEngine(
        catalog: [String: AnimSpec]? = nil,
        clock: Clock
    ) -> CharacterEngine {
        CharacterEngine(catalog: catalog ?? fullCatalog(), now: { clock.now })
    }

    func testEventRawValuesMatchContract() {
        XCTAssertEqual(CapriEvent.greetingReturn.rawValue, "greeting.return")
        XCTAssertEqual(CapriEvent.anger.rawValue, "anger")
        XCTAssertEqual(CapriEvent(rawValue: "goodbye"), .goodbye)
        XCTAssertNil(CapriEvent(rawValue: "greetingReturn"))
    }

    func testPetPlaysLoveAndHoldsForInteractionWindow() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        let state = engine.handle(.pet)
        XCTAssertEqual(state.anim, "love")
        XCTAssertEqual(state.mood, .happy)
        XCTAssertFalse(state.asleep)

        clock.advance(5.9)
        XCTAssertEqual(engine.tick(hour: 12).anim, "love")

        clock.advance(0.2)
        let settled = engine.tick(hour: 12)
        XCTAssertNil(settled.anim)
        XCTAssertEqual(settled.mood, .calm)
    }

    func testNonLoopAnimationReturnsToIdleAfterFramesOverFps() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        // bye: 4 cuadros a 8 fps = 0,5 s
        XCTAssertEqual(engine.handle(.goodbye).anim, "bye")

        clock.advance(0.4)
        XCTAssertEqual(engine.handle(.idle).anim, "bye")

        clock.advance(0.2)
        XCTAssertNil(engine.handle(.idle).anim)
    }

    func testAngerUsesAngryAnimationAndMood() {
        let engine = makeEngine(clock: Clock())
        let state = engine.handle(.anger)
        XCTAssertEqual(state.anim, "angry")
        XCTAssertEqual(state.mood, .angry)
    }

    func testDragUsesDizzy() {
        let engine = makeEngine(clock: Clock())
        let state = engine.handle(.drag)
        XCTAssertEqual(state.anim, "dizzy")
        XCTAssertEqual(state.mood, .surprised)
    }

    func testMissingAnimationIsNeverInventedOnlyMoodChanges() {
        var catalog = fullCatalog()
        catalog["wave"] = nil
        let engine = makeEngine(catalog: catalog, clock: Clock())

        let state = engine.handle(.greeting)
        XCTAssertNil(state.anim)
        XCTAssertEqual(state.mood, .happy)
    }

    func testIdleEventDoesNotChangeAnimation() {
        let engine = makeEngine(clock: Clock())
        engine.handle(.anger)
        XCTAssertEqual(engine.handle(.idle).anim, "angry")
    }

    func testDoesNotSleepBeforeInactivityThreshold() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        clock.advance(100)
        XCTAssertFalse(engine.tick(hour: 2).asleep)
    }

    func testSleepsAtNightAfterInactivity() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        clock.advance(CharacterEngine.defaultSleepAfter + 1)
        let state = engine.tick(hour: 23)
        XCTAssertTrue(state.asleep)
        XCTAssertEqual(state.anim, "sleep")
        XCTAssertEqual(state.mood, .sleepy)
    }

    func testDoesNotSleepDuringDaytimeAfterInactivity() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        clock.advance(CharacterEngine.defaultSleepAfter + 1)
        XCTAssertFalse(engine.tick(hour: 14).asleep)
    }

    func testSleepStaysAsleepAtNightRegardlessOfElapsedTime() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        engine.handle(.sleep)
        clock.advance(1000)
        let state = engine.tick(hour: 2)
        XCTAssertTrue(state.asleep)
        XCTAssertEqual(state.anim, "sleep")
    }

    func testInteractionWakesFromSleep() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        engine.handle(.sleep)
        let state = engine.handle(.pet)
        XCTAssertFalse(state.asleep)
        XCTAssertEqual(state.anim, "love")
    }

    func testInteractionResetsInactivityClock() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        clock.advance(200)
        engine.handle(.move)
        clock.advance(200)
        XCTAssertFalse(engine.tick(hour: 2).asleep)
    }

    func testIdleEventDoesNotResetInactivityClock() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        clock.advance(200)
        engine.handle(.idle)
        clock.advance(150)
        XCTAssertTrue(engine.tick(hour: 2).asleep)
    }

    func testMorningTickWakesUpWithWakeAnimation() {
        let clock = Clock()
        let engine = makeEngine(clock: clock)

        clock.advance(CharacterEngine.defaultSleepAfter + 1)
        XCTAssertTrue(engine.tick(hour: 0).asleep)

        let state = engine.tick(hour: 8)
        XCTAssertFalse(state.asleep)
        XCTAssertEqual(state.anim, "wake")
    }

    func testOutfitIsKeptAcrossEvents() {
        let engine = CharacterEngine(catalog: fullCatalog(), now: { Date() }, outfit: "jinete")
        XCTAssertEqual(engine.state.outfit, "jinete")
        XCTAssertEqual(engine.handle(.pet).outfit, "jinete")
    }
}
