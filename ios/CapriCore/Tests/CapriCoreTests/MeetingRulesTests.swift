import XCTest
@testable import CapriCore

/// Reglas de las notas de clase (como MeetingCoreTest.kt de Android).
final class MeetingRulesTests: XCTestCase {
    func testWindowIsAtMost25SecondsAndTheCutStaysInTheLast3() {
        XCTAssertEqual(MeetingRules.windowSamples, 25 * 16_000)
        let n = MeetingRules.windowSamples
        let pcm = [Float](repeating: 0.5, count: n)
        let cut = MeetingRules.cutAt(pcm, n: n)
        XCTAssertGreaterThanOrEqual(cut, n - MeetingRules.backSamples)
        XCTAssertLessThan(cut, n)
    }

    func testCutGoesToTheQuietestFrame() {
        let n = MeetingRules.windowSamples
        var pcm = [Float](repeating: 0.5, count: n)
        // un trozo callado a 1 s antes del final (dentro de los últimos 3 s)
        let quietStart = n - MeetingRules.rate
        for i in quietStart..<(quietStart + MeetingRules.frameSamples) {
            pcm[i] = 0
        }
        let cut = MeetingRules.cutAt(pcm, n: n)
        XCTAssertEqual(cut, quietStart + MeetingRules.frameSamples / 2)
    }

    func testQuietestReturnsEndWhenNoWholeFrame() {
        let pcm = [Float](repeating: 0.1, count: 100)
        XCTAssertEqual(MeetingRules.quietest(pcm, from: 0, to: 100), 100)
    }

    func testSilenceIsNotVoiced() {
        XCTAssertFalse(MeetingRules.isVoiced([]))
        XCTAssertFalse(MeetingRules.isVoiced([Float](repeating: 0.001, count: 16_000)))
        XCTAssertTrue(MeetingRules.isVoiced([Float](repeating: 0.2, count: 16_000)))
    }

    func testEndsForLimitSilenceAndBattery() {
        XCTAssertNil(MeetingRules.endReason(elapsed: 60, silent: 60, battery: 80))
        XCTAssertEqual(MeetingRules.endReason(elapsed: 3 * 3600, silent: 0, battery: nil), "limit")
        XCTAssertEqual(MeetingRules.endReason(elapsed: 100, silent: 15 * 60, battery: nil), "silence")
        XCTAssertEqual(MeetingRules.endReason(elapsed: 100, silent: 0, battery: 5), "battery")
        XCTAssertNil(MeetingRules.endReason(elapsed: 100, silent: 0, battery: 6))
        XCTAssertNil(MeetingRules.endReason(elapsed: 100, silent: 0, battery: -1))
    }

    func testRefusalsKeepAndroidOrder() {
        XCTAssertEqual(MeetingRules.refusal(busy: true, locked: true, inCall: true, micGranted: false, earsReady: false, inForeground: false), "busy")
        XCTAssertEqual(MeetingRules.refusal(busy: false, locked: true, inCall: true, micGranted: false, earsReady: false, inForeground: false), "locked")
        XCTAssertEqual(MeetingRules.refusal(busy: false, locked: false, inCall: true, micGranted: false, earsReady: false, inForeground: false), "call")
        XCTAssertEqual(MeetingRules.refusal(busy: false, locked: false, inCall: false, micGranted: false, earsReady: false, inForeground: false), "nomic")
        XCTAssertEqual(MeetingRules.refusal(busy: false, locked: false, inCall: false, micGranted: true, earsReady: false, inForeground: false), "noears")
        XCTAssertEqual(MeetingRules.refusal(busy: false, locked: false, inCall: false, micGranted: true, earsReady: true, inForeground: false), "background")
        XCTAssertNil(MeetingRules.refusal(busy: false, locked: false, inCall: false, micGranted: true, earsReady: true, inForeground: true))
    }

    func testQueueBoundSkipsTheNewest() {
        XCTAssertTrue(MeetingRules.shouldAccept(inFlight: 0))
        XCTAssertTrue(MeetingRules.shouldAccept(inFlight: MeetingRules.maxInFlight - 1))
        XCTAssertFalse(MeetingRules.shouldAccept(inFlight: MeetingRules.maxInFlight))
    }

    func testZeroClearsTheWindow() {
        var pcm: [Float] = [0.3, 0.4, 0.5, 0.6]
        MeetingRules.zero(&pcm, 2)
        XCTAssertEqual(pcm, [0, 0, 0.5, 0.6])
        MeetingRules.zero(&pcm, 10)
        XCTAssertEqual(pcm, [0, 0, 0, 0])
    }
}
