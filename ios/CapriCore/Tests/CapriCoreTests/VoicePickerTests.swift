import XCTest
@testable import CapriCore

/// Reloj falso: el tiempo solo avanza cuando la prueba lo mueve.
private final class FakeClock {
    var now: Date

    init(_ start: Date) {
        now = start
    }

    func advance(_ seconds: TimeInterval) {
        now = now.addingTimeInterval(seconds)
    }
}

final class VoicePickerTests: XCTestCase {
    private let sha = String(repeating: "a", count: 64)

    private func clip(_ id: String, event: String) -> VoiceClip {
        VoiceClip(
            id: id,
            eventId: event,
            emotion: "happy",
            language: "es-MX",
            asset: "es-MX/\(event)/\(id).opus",
            bytes: 10,
            sha256: sha,
            text: "frase",
            durationMs: 1000,
            animationHint: "wave"
        )
    }

    func testCooldownBlocksThenReleases() {
        let clock = FakeClock(Date(timeIntervalSince1970: 1_000_000))
        let picker = VoicePicker(cooldowns: ["greeting": 60], now: { clock.now })
        let clips = [clip("greeting.a", event: "greeting"), clip("greeting.b", event: "greeting")]

        XCTAssertNotNil(picker.pick(from: clips, eventId: "greeting"))

        clock.advance(30)
        XCTAssertNil(picker.pick(from: clips, eventId: "greeting"), "Dentro del cooldown no debe sonar nada")

        clock.advance(30)
        XCTAssertNotNil(picker.pick(from: clips, eventId: "greeting"), "Al cumplirse el cooldown vuelve a sonar")
    }

    func testNeverRepeatsLastClipOfEvent() {
        let clock = FakeClock(Date(timeIntervalSince1970: 1_000_000))
        let picker = VoicePicker(cooldowns: [:], now: { clock.now })
        let clips = [
            clip("greeting.a", event: "greeting"),
            clip("greeting.b", event: "greeting"),
            clip("greeting.c", event: "greeting"),
        ]

        var previous: String?
        for _ in 0..<200 {
            clock.advance(1)
            guard let chosen = picker.pick(from: clips, eventId: "greeting") else {
                return XCTFail("Con tres clips y sin cooldown siempre debe haber elección")
            }
            if let previous {
                XCTAssertNotEqual(chosen.id, previous)
            }
            previous = chosen.id
        }
    }

    func testSingleClipIsNotRepeated() {
        let clock = FakeClock(Date(timeIntervalSince1970: 1_000_000))
        let picker = VoicePicker(cooldowns: [:], now: { clock.now })
        let clips = [clip("pet.only", event: "pet")]

        XCTAssertEqual(picker.pick(from: clips, eventId: "pet")?.id, "pet.only")
        clock.advance(10)
        XCTAssertNil(picker.pick(from: clips, eventId: "pet"))
    }

    func testCooldownIsPerEvent() {
        let clock = FakeClock(Date(timeIntervalSince1970: 1_000_000))
        let picker = VoicePicker(cooldowns: ["greeting": 60], now: { clock.now })
        let clips = [
            clip("greeting.a", event: "greeting"),
            clip("greeting.b", event: "greeting"),
            clip("morning.a", event: "morning"),
        ]

        XCTAssertNotNil(picker.pick(from: clips, eventId: "greeting"))
        XCTAssertNotNil(picker.pick(from: clips, eventId: "morning"), "Otro evento no está en cooldown")
    }

    func testUnknownEventReturnsNil() {
        let clock = FakeClock(Date(timeIntervalSince1970: 1_000_000))
        let picker = VoicePicker(cooldowns: [:], now: { clock.now })
        let clips = [clip("greeting.a", event: "greeting")]

        XCTAssertNil(picker.pick(from: clips, eventId: "sleep"))
    }
}
